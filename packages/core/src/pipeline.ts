import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import {
  access,
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import fg from 'fast-glob';
import picomatch from 'picomatch';
import { visit } from 'unist-util-visit';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { version as loomVersion } from '../package.json';
import { format, hasBlockingDiagnostics, sortDiagnostics } from '@u1in/loom-lint';
import { isLoomChecksPlugin, LOOM_CHECKS_PLUGIN_NAME, loomChecks } from '@u1in/loom-lint/plugin';
import type {
  ArtifactContext,
  BuildContext,
  Content,
  EmitContext,
  LoadedConfig,
  LoomDiagnostic,
  LoomPlugin,
  MetadataTransform,
  PluginAPI,
  SkillContext,
  Transform,
  TransformContext,
} from './types';
import { validatePlugins } from './plugin';
import { INSTALL_DOC_PLUGIN_NAME, installDoc } from '@u1in/loom-plugin-install-doc';
import { parseSkillDocument, processor } from './markdown';
import { expandImports, isImportLink, rebaseImportLinks } from './imports';

const normalize = (s: string) => s.replace(/\r\n?/g, '\n');
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const safePath = (p: string) => {
  if (!p || path.isAbsolute(p) || p.split(/[\\/]/).includes('..') || /^[A-Za-z]:/.test(p))
    throw new Error('Invalid relative path: ' + p);
  const normalized = path.posix.normalize(p.replaceAll('\\\\', '/'));
  if (normalized === '.') throw new Error('Invalid relative path: ' + p);
  return normalized;
};
const readContent = async (content: Content, root: string) =>
  normalize(
    typeof content === 'string'
      ? content
      : await readFile(path.resolve(root, content.file), 'utf8'),
  );
const applies = (skills: string[] | undefined, name: string) => !skills || skills.includes(name);
const globMatch = (file: string, patterns?: string[]) =>
  !patterns || picomatch(patterns, { dot: true })(file);
const reserved = (fm: Record<string, unknown>) => {
  const metadata = obj(fm.metadata);
  return JSON.stringify([fm.name, metadata.version, obj(metadata.loom).commonNotice]);
};
const setNested = (o: Record<string, unknown>, key: string, value: unknown) => {
  const parts = key.split('.');
  let target = o;
  for (const part of parts.slice(0, -1)) {
    target[part] = obj(target[part]);
    target = target[part] as Record<string, unknown>;
  }
  target[parts.at(-1)!] = value;
};
type Entry<T> = { name: string; fn: T };
export interface BuildOptions {
  skill?: string;
  out?: string;
  check?: boolean;
  checkDeterminism?: boolean;
  reloadConfig?: () => Promise<LoadedConfig>;
  skipCache?: boolean;
  onDiagnostics?: (diagnostics: readonly LoomDiagnostic[], skillName?: string) => void;
}
export const build = async (config: LoadedConfig, options: BuildOptions = {}): Promise<void> => {
  if (options.checkDeterminism) {
    const temp = await mkdtemp(path.join(os.tmpdir(), 'loom-'));
    try {
      await build(options.reloadConfig ? await options.reloadConfig() : config, {
        ...options,
        checkDeterminism: false,
        check: false,
        skipCache: true,
        out: path.join(temp, 'a'),
      });
      await build(options.reloadConfig ? await options.reloadConfig() : config, {
        ...options,
        checkDeterminism: false,
        check: false,
        skipCache: true,
        out: path.join(temp, 'b'),
      });
      const a = await hashFiles(path.join(temp, 'a')),
        b = await hashFiles(path.join(temp, 'b'));
      const diff = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
        (k) => a[k] !== b[k],
      );
      if (diff.length) throw new Error('Non-deterministic output: ' + diff.join(', '));
      console.log('Determinism check passed');
      return;
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
  const output = path.resolve(config.rootDir, options.out ?? config.output);
  const plugins = validatePlugins(config.plugins ?? []);
  const logger = {
    info: (m: string) => console.log(m),
    warn: (m: string) => console.warn('Warning: ' + m),
  };
  const ctx: BuildContext = {
    config,
    env: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      cwd: config.rootDir,
      loomVersion,
    },
    variables: config.variables ?? {},
    logger,
    loomVersion,
  };
  const before: Entry<Transform>[] = [],
    after: Entry<Transform>[] = [],
    metadataTransforms: Entry<MetadataTransform>[] = [];
  const emitHooks: Entry<(c: EmitContext) => void | Promise<void>>[] = [];
  const artifactHooks: Entry<(c: Omit<ArtifactContext, 'report'>) => void | Promise<void>>[] = [];
  const buildStart: Entry<(c: BuildContext) => void | Promise<void>>[] = [],
    buildEnd: typeof buildStart = [];
  const skillStart: Entry<(c: SkillContext) => void | Promise<void>>[] = [],
    skillEnd: typeof skillStart = [];
  const diagnostics: LoomDiagnostic[] = [];
  const lintConfig = config.lint || undefined;
  const flushDiagnostics = (skillName?: string) => {
    if (!diagnostics.length) return;
    const sorted = sortDiagnostics(diagnostics.splice(0));
    const report = (skillName ? skillName + ':\n' : '') + format(sorted);
    const blocked = hasBlockingDiagnostics(sorted, lintConfig);
    options.onDiagnostics?.(sorted, skillName);
    if (blocked) throw new Error(report);
    logger.warn(report);
  };
  const apiFor = (plugin: LoomPlugin): PluginAPI => {
    const { name } = plugin;
    const official = isLoomChecksPlugin(plugin);
    const report: PluginAPI['report'] = ({ mandatory, ...diagnostic }) => {
      diagnostics.push({ ...diagnostic, ...(official && mandatory && { mandatory }) });
    };
    return {
      ctx,
      report,
      addTransform: (fn, opts) => {
        (opts?.phase === 'after-replace' ? after : before).push({ name, fn });
      },
      addMetadataTransform: (fn) => {
        metadataTransforms.push({ name, fn });
      },
      onEmitFiles: (fn) => {
        emitHooks.push({ name, fn });
      },
      onArtifact: (fn) => {
        artifactHooks.push({
          name,
          fn: (artifact) =>
            fn({
              ...artifact,
              files: new Map([...artifact.files].map(([file, data]) => [file, Buffer.from(data)])),
              report,
            }),
        });
      },
      onBuildStart: (fn) => {
        buildStart.push({ name, fn });
      },
      onBuildEnd: (fn) => {
        buildEnd.push({ name, fn });
      },
      onSkillStart: (fn) => {
        skillStart.push({ name, fn });
      },
      onSkillEnd: (fn) => {
        skillEnd.push({ name, fn });
      },
    };
  };
  const topPositions = new WeakMap<TransformContext, number>();
  const builtin: LoomPlugin = {
    name: 'loom:injections',
    apply: async (api) => {
      for (const item of config.injections?.text ?? []) {
        const content = await readContent(item.content, config.rootDir);
        api.addTransform((tree, c) => {
          if (!applies(item.skills, c.skillName)) return tree;
          const nodes = processor.parse(content).children;
          if (item.position === 'bottom') tree.children.push(...nodes);
          else {
            const index = topPositions.get(c) ?? 1;
            tree.children.splice(index, 0, ...nodes);
            topPositions.set(c, index + nodes.length);
          }
          return tree;
        });
      }
      for (const item of config.injections?.metadata ?? [])
        api.addMetadataTransform((fm, c) => {
          if (applies(item.skills, c.skillName)) {
            const m = obj(fm.metadata);
            const loom = obj(m.loom);
            const injections = obj(loom.injections);
            setNested(injections, item.path, item.value);
            loom.injections = injections;
            m.loom = loom;
            fm.metadata = m;
          }
          return fm;
        });
    },
  };
  const builtinPlugins = [builtin];
  const installOptions = config.installDoc ?? true;
  if (
    installOptions !== false &&
    !plugins.some((plugin) => plugin.name === INSTALL_DOC_PLUGIN_NAME)
  )
    builtinPlugins.push(installDoc(installOptions === true ? undefined : installOptions));
  if (config.lint !== false && !plugins.some((plugin) => plugin.name === LOOM_CHECKS_PLUGIN_NAME))
    builtinPlugins.push(loomChecks(lintConfig));
  for (const plugin of [...builtinPlugins, ...plugins])
    try {
      await plugin.apply(apiFor(plugin));
    } catch (e) {
      throw new Error('Plugin ' + plugin.name + ' apply: ' + String(e), { cause: e });
    }
  const runHooks = async <T>(
    entries: Entry<(x: T) => void | Promise<void>>[],
    arg: T,
    label: string,
  ) => {
    for (const e of entries)
      try {
        await e.fn(arg);
      } catch (err) {
        throw new Error('Plugin ' + e.name + ' ' + label + ': ' + String(err), { cause: err });
      }
  };
  await runHooks(buildStart, ctx, 'onBuildStart');
  flushDiagnostics();
  const skills = options.skill
    ? config.skills.filter((s) => s.name === options.skill)
    : config.skills;
  if (!skills.length) throw new Error('Unknown skill: ' + options.skill);
  for (const skill of skills) {
    const source = path.resolve(config.rootDir, skill.source),
      target = path.join(output, 'skills', skill.name);
    const entry = skill.entry ?? 'SKILL.md';
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.md$/.test(entry))
      throw new Error(skill.name + ': invalid source entry: ' + entry);
    const sourceRelative = path.relative(source, target);
    const targetRelative = path.relative(target, source);
    if (
      !options.check &&
      (!sourceRelative ||
        (!sourceRelative.startsWith('..' + path.sep) &&
          sourceRelative !== '..' &&
          !path.isAbsolute(sourceRelative)) ||
        !targetRelative ||
        (!targetRelative.startsWith('..' + path.sep) &&
          targetRelative !== '..' &&
          !path.isAbsolute(targetRelative)))
    ) {
      throw new Error(skill.name + ': source and output directories overlap');
    }
    const raw = normalize(await readFile(path.join(source, entry), 'utf8'));
    const document = parseSkillDocument(raw, skill.name);
    let tree = document.tree;
    let fm = obj(document.frontmatter);
    const version = obj(fm.metadata).version;
    if (fm.name !== skill.name)
      throw new Error(skill.name + ': frontmatter name does not match configuration');
    if (
      typeof version !== 'string' ||
      !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[\da-z-]+(?:\.[\da-z-]+)*)?(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?$/.test(
        version,
      )
    )
      throw new Error(skill.name + ': invalid metadata.version');
    const vars = { ...config.variables, version, name: skill.name, skill: skill.name };
    const interpolate = (text: string) =>
      text.replace(/\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}/g, (match, key: string) => {
        if (!(key in vars)) {
          logger.warn(skill.name + ': unknown variable ' + key);
          return match;
        }
        return vars[key as keyof typeof vars];
      });
    const tctx: TransformContext = {
      skillName: skill.name,
      version,
      variables: vars,
      config,
      logger,
      interpolate,
    };
    const readSource = async (p: string) => readFile(path.join(source, safePath(p)), 'utf8');
    const skillCtx: SkillContext = {
      skillName: skill.name,
      version,
      sourceDir: source,
      outputDir: target,
      get tree() {
        return tree;
      },
      get metadata() {
        return fm;
      },
      readSource,
    };
    await runHooks(skillStart, skillCtx, 'onSkillStart');
    let topPosition = 1;
    if (config.commonNotice && obj(obj(fm.metadata).loom).commonNotice !== false) {
      const notices = Array.isArray(config.commonNotice)
        ? config.commonNotice
        : [config.commonNotice];
      const firstHeadingIndex = tree.children.findIndex((node) => node.type === 'heading');
      const firstHeading = tree.children[firstHeadingIndex];
      if (notices.length && firstHeadingIndex !== -1) topPosition = firstHeadingIndex + 1;
      for (const item of notices) {
        const noticeTree = processor.parse(await readContent(item, config.rootDir));
        const headings: number[] = [];
        visit(noticeTree, 'heading', (node) => {
          headings.push(node.depth);
        });
        const automaticShift =
          firstHeading?.type === 'heading' && headings.length
            ? firstHeading.depth + 1 - Math.min(...headings)
            : 0;
        const shift =
          typeof item === 'string' ? automaticShift : (item.headingShift ?? automaticShift);
        visit(noticeTree, 'heading', (node) => {
          const depth = node.depth + shift;
          if (depth < 1 || depth > 6)
            throw new Error(skill.name + ': common notice heading exceeds valid levels 1–6');
          node.depth = depth as typeof node.depth;
        });
        tree.children.splice(topPosition, 0, ...noticeTree.children);
        topPosition += noticeTree.children.length;
      }
    }
    topPositions.set(tctx, topPosition);
    const transform = async (entries: Entry<Transform>[], phase: string) => {
      for (const entry of entries)
        try {
          tree = await entry.fn(tree, tctx);
        } catch (e) {
          throw new Error(
            'Plugin ' + entry.name + ' ' + skill.name + ' ' + phase + ': ' + String(e),
            { cause: e },
          );
        }
    };
    await transform(before, 'before-replace');
    const imports = await expandImports(tree, config.rootDir, skill.name + '/' + entry);
    const replace = (text: string, file: string) => {
      let result = interpolate(text);
      for (const rule of config.replacements ?? [])
        if (applies(rule.skills, skill.name) && globMatch(file, rule.files)) {
          const replacement = interpolate(rule.replace);
          result = rule.flags
            ? result.replace(new RegExp(rule.search, rule.flags), replacement)
            : result.split(rule.search).join(replacement);
        }
      return result;
    };
    visit(tree, (node) => {
      if (node.type === 'text' || node.type === 'inlineCode' || node.type === 'code')
        node.value = replace(node.value, 'SKILL.md');
      if (node.type === 'link' || node.type === 'image' || node.type === 'definition')
        node.url = interpolate(node.url);
    });
    await transform(after, 'after-replace');
    for (const entry of metadataTransforms) {
      const old = reserved(fm);
      try {
        fm = await entry.fn(fm, tctx);
      } catch (e) {
        throw new Error('Plugin ' + entry.name + ' ' + skill.name + ' metadata: ' + String(e), {
          cause: e,
        });
      }
      if (reserved(fm) !== old)
        throw new Error('Plugin ' + entry.name + ' modified a reserved field');
    }
    const yamlNode = tree.children[0];
    if (yamlNode?.type !== 'yaml') throw new Error('Plugin removed frontmatter');
    yamlNode.value = stringifyYaml(fm, { lineWidth: 0, sortMapEntries: false }).trimEnd();
    const expectedReserved = reserved(fm);
    const files = new Map<string, { data: Buffer; mode?: number }>();
    files.set('SKILL.md', { data: Buffer.from(String(processor.stringify(tree))) });
    const sourceFiles = (
      await fg('**/*', {
        cwd: source,
        onlyFiles: true,
        dot: true,
        followSymbolicLinks: false,
        ignore: config.exclude,
      })
    )
      .filter((file) => file !== entry && file !== 'SKILL.md')
      .sort();
    for (const file of sourceFiles) {
      const bytes = await readFile(path.join(source, file));
      const data = bytes.includes(0)
        ? bytes
        : Buffer.from(replace(normalize(bytes.toString('utf8')), file));
      files.set(file, { data, mode: (await stat(path.join(source, file))).mode });
    }
    const importedPaths = [...imports.keys()].map((file) => file.toLowerCase());
    const hasImportCollision = (file: string) => {
      const normalized = file.toLowerCase();
      return importedPaths.some(
        (imported) =>
          normalized === imported ||
          normalized.startsWith(imported + '/') ||
          imported.startsWith(normalized + '/'),
      );
    };
    for (const file of files.keys())
      if (hasImportCollision(file))
        throw new Error(skill.name + ': import conflicts with source output ' + file);
    if (new Set(importedPaths).size !== importedPaths.length)
      throw new Error(skill.name + ': Markdown imports share a case-insensitive output path');
    for (const [file, { text }] of imports)
      files.set(file, { data: Buffer.from(rebaseImportLinks(replace(text, file), file)) });

    const baseUrl = config.baseUrl && interpolate(config.baseUrl);
    const emitCtx: EmitContext = {
      skillName: skill.name,
      version,
      baseUrl,
      interpolate,
      get metadata() {
        return fm;
      },
      hasOutputFile: (p) => files.has(safePath(p)),
      readSource,
      build: ctx,
      emit: (p, data) => {
        const file = safePath(p);
        if (hasImportCollision(file))
          throw new Error(skill.name + ': import conflicts with emitted output ' + file);
        files.set(file, { data: Buffer.isBuffer(data) ? data : Buffer.from(data) });
      },
    };
    await runHooks(emitHooks, emitCtx, 'onEmitFiles');
    if (baseUrl) {
      const directoryUrl = new URL(baseUrl.endsWith('/') ? baseUrl : baseUrl + '/');
      for (const [file, value] of files) {
        if (!/\.md$/i.test(file) || imports.has(file)) continue;
        const links = processor.parse(value.data.toString('utf8'));
        const documentUrl = new URL(
          file.split('/').map(encodeURIComponent).join('/'),
          directoryUrl,
        );
        let changed = false;
        visit(links, (node) => {
          if (
            (node.type === 'link' || node.type === 'image' || node.type === 'definition') &&
            node.url &&
            !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(node.url) &&
            !isImportLink(file, node.url, imports)
          ) {
            node.url = new URL(node.url, documentUrl).href;
            changed = true;
          }
        });
        if (changed) value.data = Buffer.from(String(processor.stringify(links)));
      }
    }
    const emittedSkill = files.get('SKILL.md');
    const outputTree = emittedSkill && processor.parse(emittedSkill.data.toString('utf8'));
    const outputYaml = outputTree?.children[0];
    if (outputYaml?.type !== 'yaml') throw new Error(skill.name + ': output has no frontmatter');
    const outputFm = obj(parseYaml(outputYaml.value));
    if (reserved(outputFm) !== expectedReserved) {
      throw new Error(skill.name + ': output changed reserved fields');
    }
    if (artifactHooks.length) {
      await runHooks(
        artifactHooks,
        {
          skillName: skill.name,
          baseUrl,
          files: new Map([...files].map(([file, { data }]) => [file, data])),
        },
        'onArtifact',
      );
    }
    flushDiagnostics(skill.name);
    if (options.check) {
      const existing = await hashFiles(target);
      const expected = Object.fromEntries(
        [...files].map(([p, v]) => [p, createHash('sha256').update(v.data).digest('hex')]),
      );
      if (
        JSON.stringify(
          Object.keys(existing)
            .sort()
            .map((k) => [k, existing[k]]),
        ) !==
        JSON.stringify(
          Object.keys(expected)
            .sort()
            .map((k) => [k, expected[k]]),
        )
      )
        throw new Error(skill.name + ': output missing or out of date');
    } else {
      const sourceHash = JSON.stringify(await hashFileList(source, [entry, ...sourceFiles].sort()));
      const cacheFile = path.join(config.rootDir, '.loom-cache', skill.name + '.json');
      if (!options.skipCache) {
        try {
          const old = JSON.parse(await readFile(cacheFile, 'utf8')) as {
            version: string;
            hash: string;
          };
          if (old.version === version && old.hash !== sourceHash)
            logger.warn(skill.name + ': source changed but version unchanged (' + version + ')');
        } catch {
          // Missing or invalid cache is treated as a first build.
        }
      }
      const parent = path.dirname(target),
        tmp = path.join(parent, '.' + skill.name + '.tmp');
      await mkdir(parent, { recursive: true });
      await rm(tmp, { recursive: true, force: true });
      await mkdir(tmp, { recursive: true });
      try {
        for (const [file, value] of files) {
          const dest = path.join(tmp, safePath(file));
          await mkdir(path.dirname(dest), { recursive: true });
          await writeFile(dest, value.data);
          if (value.mode !== undefined) await chmod(dest, value.mode);
        }
        const backup = path.join(parent, '.' + skill.name + '.bak');
        let hasTarget = false;
        try {
          await access(backup);
          throw new Error('Backup already exists; resolve it before building: ' + backup);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        try {
          await rename(target, backup);
          hasTarget = true;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        try {
          await rename(tmp, target);
        } catch (error) {
          if (hasTarget) {
            try {
              await rename(backup, target);
            } catch (restoreError) {
              throw new AggregateError(
                [error, restoreError],
                'Could not restore previous output; backup remains at ' + backup,
              );
            }
          }
          throw error;
        }
        if (hasTarget) await rm(backup, { recursive: true, force: true });
      } catch (e) {
        await rm(tmp, { recursive: true, force: true });
        throw e;
      }
      if (!options.skipCache) {
        await mkdir(path.dirname(cacheFile), { recursive: true });
        await writeFile(cacheFile, JSON.stringify({ version, hash: sourceHash }) + '\n');
      }
      logger.info('✔ ' + skill.name + '@' + version + ' → ' + target);
    }
    await runHooks(skillEnd, skillCtx, 'onSkillEnd');
    flushDiagnostics(skill.name);
  }
  await runHooks(buildEnd, ctx, 'onBuildEnd');
  flushDiagnostics();
};
const hashFileList = async (dir: string, files: string[]): Promise<Record<string, string>> => {
  const result: Record<string, string> = {};
  for (const file of files)
    result[file] = createHash('sha256')
      .update(await readFile(path.join(dir, file)))
      .digest('hex');
  return result;
};
export const hashFiles = async (dir: string): Promise<Record<string, string>> => {
  try {
    await access(dir);
  } catch {
    return {};
  }
  const files = await fg('**/*', { cwd: dir, onlyFiles: true, dot: true });
  return hashFileList(dir, files.sort());
};
