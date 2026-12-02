import { z } from 'zod';
import { createJiti } from 'jiti';
import fg from 'fast-glob';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LoomConfig, LoadedConfig } from './types';
import { loadJsonPlugins } from './config-plugins';
import { parseSkillDocument } from './markdown';
import { installDocOptionsSchema } from '@u1in/loom-plugin-install-doc';
import { checkUpdatesOptionsSchema } from '@u1in/loom-plugin-check-updates';
import { environmentPluginOptionsSchema } from '@u1in/loom-plugin-environment';
import { interactionPluginOptionsSchema } from '@u1in/loom-plugin-interaction';
import { lintConfigSchema } from '@u1in/loom-lint';
const skillName = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);
const skillFrontmatter = z.object({ name: skillName });
const scope = z.array(z.string()).optional();
const schema = z
  .object({
    skills: z
      .array(
        z
          .object({
            name: skillName,
            source: z.string().min(1),
            entry: z
              .string()
              .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*\.md$/)
              .optional(),
          })
          .strict(),
      )
      .min(1)
      .optional(),
    skillsPath: z.string().min(1).optional(),
    exclude: z.array(z.string().min(1)).optional(),
    output: z.string().min(1).default('.'),
    publish: z
      .object({
        branch: z.string().min(1).optional(),
        commitMessage: z.string().trim().min(1).optional(),
      })
      .strict()
      .optional(),
    baseUrl: z
      .string()
      .url()
      .refine((value) => {
        if (!URL.canParse(value)) return false;
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) && !url.search && !url.hash;
      }, 'baseUrl must be an HTTP(S) URL without query or fragment')
      .optional(),
    variables: z.record(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/), z.string()).optional(),
    installDoc: z.union([z.boolean(), installDocOptionsSchema]).optional(),
    environment: z.union([z.boolean(), environmentPluginOptionsSchema]).optional(),
    interaction: z.union([z.boolean(), interactionPluginOptionsSchema]).optional(),
    checkUpdates: z.union([z.boolean(), checkUpdatesOptionsSchema]).optional(),
    lint: z.union([z.literal(false), lintConfigSchema]).optional(),
    injections: z
      .object({
        metadata: z
          .array(
            z
              .object({
                skills: scope,
                path: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)*$/),
                value: z.unknown(),
              })
              .strict(),
          )
          .optional(),
      })
      .strict()
      .optional(),
    plugins: z.array(z.unknown()).optional(),
    replacements: z
      .array(
        z
          .object({
            search: z.string().min(1),
            replace: z.string(),
            flags: z.enum(['g', 'i', 'gi', 'ig']).optional(),
            skills: scope,
            files: scope,
          })
          .strict(),
      )
      .optional(),
  })
  .strict()
  .superRefine((c, ctx) => {
    if (c.skills && c.skillsPath)
      ctx.addIssue({
        code: 'custom',
        path: ['skillsPath'],
        message: 'skills and skillsPath are mutually exclusive',
      });
    const names = new Set(c.skills?.map((s) => s.name));
    if (c.skills && names.size !== c.skills.length)
      ctx.addIssue({ code: 'custom', path: ['skills'], message: 'Skill names must be unique' });
    for (const k of Object.keys(c.variables ?? {}))
      if (['name', 'skill', 'version'].includes(k))
        ctx.addIssue({ code: 'custom', path: ['variables', k], message: 'Reserved variable' });
    for (const [i, item] of (c.injections?.metadata ?? []).entries()) {
      if (
        ['version', 'name', '__proto__', 'constructor', 'prototype'].some((k) =>
          item.path.split('.').includes(k),
        )
      )
        ctx.addIssue({
          code: 'custom',
          path: ['injections', 'metadata', i, 'path'],
          message: 'Reserved path',
        });
      try {
        if (JSON.stringify(item.value) === undefined) throw Error();
      } catch {
        ctx.addIssue({
          code: 'custom',
          path: ['injections', 'metadata', i, 'value'],
          message: 'Value must be JSON serializable',
        });
      }
    }
    if (!c.skills) return;
    for (const item of [
      ...(c.injections?.metadata ?? []),
      ...(c.replacements ?? []),
      ...(typeof c.installDoc === 'object' ? [c.installDoc] : []),
      ...(typeof c.environment === 'object' ? [c.environment] : []),
      ...(typeof c.interaction === 'object' ? [c.interaction] : []),
      ...(typeof c.checkUpdates === 'object' ? [c.checkUpdates] : []),
    ])
      for (const name of item.skills ?? [])
        if (!names.has(name)) ctx.addIssue({ code: 'custom', message: 'Unknown skill: ' + name });
  });
export const defineConfig = ((
  input: LoomConfig | Promise<LoomConfig> | (() => LoomConfig | Promise<LoomConfig>),
): LoomConfig | Promise<LoomConfig> => {
  const value = typeof input === 'function' ? input() : input;
  return value instanceof Promise
    ? value.then((v) => schema.parse(v) as LoomConfig)
    : (schema.parse(value) as LoomConfig);
}) as {
  (input: LoomConfig): LoomConfig;
  (
    input: Promise<LoomConfig> | (() => LoomConfig | Promise<LoomConfig>),
  ): LoomConfig | Promise<LoomConfig>;
};
const readSkillName = async (rootDir: string, file: string): Promise<string> => {
  const raw = await readFile(path.resolve(rootDir, file), 'utf8');
  const { frontmatter } = parseSkillDocument(raw, file);
  const result = skillFrontmatter.safeParse(frontmatter);
  if (!result.success) throw new Error(file + ': invalid or missing frontmatter name');
  return result.data.name;
};

const discoverSkills = async (
  rootDir: string,
  skillsPath?: string,
): Promise<LoadedConfig['skills']> => {
  const preferred = 'SKILL.source.md';
  const fallback = 'SKILL.md';
  const defaultEntries = [preferred, fallback];
  const entries = await fg(skillsPath ?? defaultEntries, {
    cwd: rootDir,
    onlyFiles: true,
    followSymbolicLinks: false,
  });
  if (!entries.length)
    throw new Error(
      skillsPath
        ? 'No skills found for skillsPath: ' + skillsPath
        : 'No skills found. Expected SKILL.source.md or SKILL.md in ' + rootDir,
    );
  const selected = skillsPath
    ? entries.sort()
    : [entries.includes(preferred) ? preferred : fallback];
  return Promise.all(
    selected.map(async (file) => {
      const source = path.posix.dirname(file);
      const entry = path.posix.basename(file);
      const name = await readSkillName(rootDir, file);
      return { name, source, entry };
    }),
  );
};

const configExtensions = ['.json', '.ts', '.mts', '.js', '.mjs'];
export const findConfigFile = async (
  cwd: string,
  configPath?: string,
): Promise<string | undefined> => {
  if (configPath !== undefined) return path.resolve(cwd, configPath);
  for (const ext of configExtensions) {
    const file = path.resolve(cwd, 'loom.config' + ext);
    try {
      await access(file);
      return file;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
};

export const resolveConfigFile = async (cwd: string, configPath?: string): Promise<string> => {
  const file = await findConfigFile(cwd, configPath);
  if (file) return file;
  throw new Error('No loom.config.json, .ts, .mts, .js or .mjs found in ' + cwd);
};

let configImportCounter = 0;
const loadScriptConfig = async (file: string): Promise<LoomConfig> => {
  // Native ESM imports are cached independently of jiti's moduleCache.
  const mod = (
    file.endsWith('.mjs')
      ? await import(pathToFileURL(file).href + '?loom=' + configImportCounter++)
      : await createJiti(import.meta.url, { moduleCache: false }).import(file)
  ) as {
    default: LoomConfig | Promise<LoomConfig> | (() => LoomConfig | Promise<LoomConfig>);
  };
  const input = typeof mod.default === 'function' ? mod.default() : mod.default;
  return defineConfig(await input);
};

export const loadConfig = async (
  cwd = process.cwd(),
  configPath?: string,
): Promise<LoadedConfig> => {
  const file = await findConfigFile(cwd, configPath);
  if (!file) {
    const rootDir = path.resolve(cwd);
    const defaults = defineConfig({});
    return {
      ...defaults,
      rootDir,
      output: defaults.output ?? '.',
      skills: await discoverSkills(rootDir),
    };
  }
  try {
    const extension = path.extname(file);
    if (!configExtensions.includes(extension))
      throw new Error('Expected one of the following extensions: ' + configExtensions.join(', '));
    const isJson = extension === '.json';
    const config = isJson
      ? (schema.parse(
          JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')),
        ) as LoomConfig)
      : await loadScriptConfig(file);
    const rootDir = path.dirname(file);
    const skills = config.skills ?? (await discoverSkills(rootDir, config.skillsPath));
    if (!config.skills) schema.parse({ ...config, skillsPath: undefined, skills });
    if (isJson && config.plugins) config.plugins = await loadJsonPlugins(config.plugins, file);
    return { ...config, skills, output: config.output ?? '.', rootDir, configFile: file };
  } catch (e) {
    throw new Error('Failed to load config ' + file + ': ' + String(e), { cause: e });
  }
};
