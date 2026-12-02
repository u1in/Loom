import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { defineConfig, loadConfig } from '../src/config';
import { build, hashFiles } from '../src/pipeline';
const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});
describe('configuration', () => {
  it('loads TypeScript, JavaScript, and asynchronous configs relative to their directory', async () => {
    for (const ext of ['ts', 'mts', 'js', 'mjs']) {
      const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
      roots.push(root);
      await writeFile(
        path.join(root, 'loom.config.' + ext),
        "export default async () => ({skills: [{name:'demo',source:'src'}]});",
      );
      const config = await loadConfig(root);
      expect(config.rootDir).toBe(root);
      expect(config.output).toBe('.');
    }
  });
  it.each([true, false])('builds the conventional entry (with config: %s)', async (withConfig) => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    const configFile = path.join(root, 'loom.config.json');
    if (withConfig) await writeFile(configFile, '{}');
    for (const [entry, title] of [
      ['SKILL.source.md', 'Preferred'],
      ['SKILL.md', 'Fallback'],
    ] as const) {
      await writeFile(
        path.join(root, entry),
        '---\nname: alpha\nmetadata:\n  version: 1.0.0\n---\n\n# ' + title + '\n',
      );
    }
    for (const file of ['.git/config', 'node_modules/helper/index.js', 'references/notes.txt']) {
      const location = path.join(root, file);
      await mkdir(path.dirname(location), { recursive: true });
      await writeFile(location, 'Example');
    }
    const config = await loadConfig(root);
    expect(config.rootDir).toBe(root);
    expect(config.configFile).toBe(withConfig ? configFile : undefined);
    expect(config.skills).toEqual([{ name: 'alpha', source: '.', entry: 'SKILL.source.md' }]);
    const output = path.join(root, 'skills', 'alpha');
    await build(config);
    expect(Object.keys(await hashFiles(output)).sort()).toEqual([
      'SKILL.md',
      'references/notes.txt',
    ]);
    await expect(readFile(path.join(output, 'SKILL.md'), 'utf8')).resolves.toContain('# Preferred');
    await build(config);
    await build(config, { check: true });
    expect(Object.keys(await hashFiles(output)).sort()).toEqual([
      'SKILL.md',
      'references/notes.txt',
    ]);
    await rm(path.join(root, 'SKILL.source.md'));
    const fallback = await loadConfig(root);
    expect(fallback.skills).toEqual([{ name: 'alpha', source: '.', entry: 'SKILL.md' }]);
    await build(fallback);
    await expect(readFile(path.join(output, 'SKILL.md'), 'utf8')).resolves.toContain('# Fallback');
    await expect(readFile(path.join(root, 'SKILL.md'), 'utf8')).resolves.toContain('# Fallback');

    const out = 'output [custom]';
    await build(fallback, { out });
    await build(fallback, { out, check: true });
  });
  it('reports missing conventional sources and validates scopes after discovery', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    await writeFile(
      path.join(root, 'loom.config.mjs'),
      "export default {installDoc: {skills: ['missing']}};",
    );
    const source = path.join(root, 'src/skills/demo');
    await mkdir(source, { recursive: true });
    await writeFile(path.join(source, 'SKILL.source.md'), '# Skill');
    await expect(loadConfig(root)).rejects.toThrow(
      'Expected SKILL.source.md or SKILL.md in ' + root,
    );
    await writeFile(path.join(root, 'SKILL.source.md'), '---\nname: 42\n---\n\n# Skill\n');
    await writeFile(path.join(root, 'SKILL.md'), '---\nname: demo\n---\n\n# Skill\n');
    await expect(loadConfig(root)).rejects.toThrow(
      'SKILL.source.md: invalid or missing frontmatter name',
    );
    await rm(path.join(root, 'SKILL.source.md'));
    await expect(loadConfig(root)).rejects.toThrow('Unknown skill: missing');
  });
  it('builds skillsPath matches using each entry name and source directory', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    const skillsPath = 'packages/{first,second}/src/SKILL.source.md';
    await writeFile(
      path.join(root, 'loom.config.mjs'),
      'export default ' +
        JSON.stringify({
          skillsPath,
          installDoc: { skills: ['review'], source: 'https://example.test/skills/{{name}}' },
        }),
    );
    for (const [directory, name] of [
      ['second', 'release'],
      ['ignored', 'ignored'],
      ['first', 'review'],
    ] as const) {
      const source = path.join(root, 'packages', directory, 'src');
      await mkdir(source, { recursive: true });
      await writeFile(
        path.join(source, 'SKILL.source.md'),
        '---\r\nname: ' + name + '\r\nmetadata:\r\n  version: 1.0.0\r\n---\r\n\r\n# Skill\r\n',
      );
      await writeFile(path.join(source, 'asset.txt'), name);
    }

    const config = await loadConfig(root);
    expect(config.skills).toEqual([
      { name: 'review', source: 'packages/first/src', entry: 'SKILL.source.md' },
      { name: 'release', source: 'packages/second/src', entry: 'SKILL.source.md' },
    ]);
    await build(config, { skill: 'review' });
    await expect(readFile(path.join(root, 'skills/review/asset.txt'), 'utf8')).resolves.toBe(
      'review',
    );
    await expect(readFile(path.join(root, 'skills/review/SKILL.md'), 'utf8')).resolves.toContain(
      'name: review',
    );
  });
  it('reports unmatched globs, invalid matches, and conflicting discovery settings', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    const skillsPath = 'packages/*/src/SKILL.source.md';
    await writeFile(
      path.join(root, 'loom.config.mjs'),
      'export default ' + JSON.stringify({ skillsPath }),
    );
    await expect(loadConfig(root)).rejects.toThrow('No skills found for skillsPath: ' + skillsPath);
    const source = path.join(root, 'packages/demo/src');
    await mkdir(source, { recursive: true });
    await writeFile(path.join(source, 'SKILL.source.md'), '---\nname: 42\n---\n\n# Skill\n');
    await expect(loadConfig(root)).rejects.toThrow(
      'packages/demo/src/SKILL.source.md: invalid or missing frontmatter name',
    );
    expect(() => defineConfig({ skillsPath, skills: [{ name: 'demo', source: 'demo' }] })).toThrow(
      'skills and skillsPath are mutually exclusive',
    );
  });
  it('accepts safe custom entries and rejects paths outside the skill', () => {
    expect(
      defineConfig({
        skills: [{ name: 'demo', source: 'src', entry: 'SKILL.source.md' }],
      }),
    ).toMatchObject({ skills: [{ entry: 'SKILL.source.md' }] });
    expect(() =>
      defineConfig({ skills: [{ name: 'demo', source: 'src', entry: '../SKILL.md' }] }),
    ).toThrow();
  });
  it('validates baseUrl as an HTTP URL without a query or fragment', () => {
    const skills = [{ name: 'demo', source: 'src' }];
    expect(defineConfig({ skills, baseUrl: 'https://example.com/skills/{{name}}/' })).toMatchObject(
      { baseUrl: 'https://example.com/skills/{{name}}/' },
    );
    for (const baseUrl of [
      'relative/path',
      'file:///tmp/',
      'https://example.com/?q=1',
      'https://example.com/#part',
    ]) {
      expect(() => defineConfig({ skills, baseUrl })).toThrow();
    }
  });
  it('reloads mjs configuration for determinism checks', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    await writeFile(
      path.join(root, 'loom.config.mjs'),
      "export default {skills: [{name:'demo',source:'src'}], variables: {VALUE: String(Math.random())}};",
    );
    const first = await loadConfig(root);
    const second = await loadConfig(root);
    expect(first.variables?.VALUE).not.toBe(second.variables?.VALUE);
  });
  it('reports invalid files and plugin shapes with useful context', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    await expect(loadConfig(root)).rejects.toThrow(
      'Expected SKILL.source.md or SKILL.md in ' + root,
    );
    await expect(loadConfig(root, 'missing.json')).rejects.toThrow(/missing\.json.*ENOENT/);
    await writeFile(path.join(root, 'loom.config.ts'), 'export default {version: 1};');
    await expect(loadConfig(root)).rejects.toThrow(
      /Failed to load config[\s\S]*Unrecognized key.*version/,
    );
    expect(() =>
      defineConfig({
        skills: [
          { name: 'demo', source: 'src' },
          { name: 'demo', source: 'src' },
        ],
      }),
    ).toThrow('unique');
  });
  it('prefers JSON by default and accepts an explicit config path', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    await writeFile(
      path.join(root, 'loom.config.mjs'),
      "export default { skills: [{ name: 'demo', source: 'src' }], output: 'js' };",
    );
    const json = path.join(root, 'loom.config.json');
    await writeFile(json, '{"skills":[{"name":"demo","source":"src"}],"output":"json"}');
    await expect(loadConfig(root)).resolves.toMatchObject({ output: 'json' });
    await expect(loadConfig(root, 'loom.config.mjs')).resolves.toMatchObject({ output: 'js' });
    await writeFile(json, '{');
    await expect(loadConfig(root)).rejects.toThrow(/loom\.config\.json.*SyntaxError/);
  });
  it('builds from an explicit JSON file with official and local plugin declarations', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    const configDir = path.join(root, 'config');
    const source = path.join(root, 'authoring', 'draft');
    await mkdir(configDir);
    await mkdir(source, { recursive: true });
    const file = path.join(source, 'SKILL.md');
    const markdown = '---\nname: demo\nmetadata:\n  version: 1.0.0\n---\n\n# Demo\n\nOld.\n';
    await writeFile(file, markdown);
    await writeFile(path.join(source, 'draft.txt'), 'Excluded');
    await writeFile(
      path.join(configDir, 'local.ts'),
      `export const create = async (options: { text: string }) => ({
        name: 'local',
        apply: (api) => api.onEmitFiles((ctx) => ctx.emit('result.txt', options.text)),
      });`,
    );
    await writeFile(
      path.join(configDir, 'build.json'),
      JSON.stringify({
        skillsPath: '../authoring/draft/SKILL.md',
        output: 'dist',
        baseUrl: 'https://example.test/skills/{{name}}/',
        exclude: ['draft.txt'],
        variables: { PROJECT: 'Loom' },
        installDoc: false,
        environment: { skills: ['demo'], content: 'Detect the environment.' },
        interaction: { skills: ['demo'], content: 'Wait for an answer.' },
        checkUpdates: { skills: ['demo'], file: 'scripts/version.mjs' },
        injections: { metadata: [{ path: 'section', value: ['demo'] }] },
        lint: false,
        plugins: [
          { name: 'prefix', options: { content: ['First prefix.'] } },
          { name: 'prefix', options: { content: ['Second prefix.'] } },
          { name: 'suffix', options: { content: ['Final note.'] } },
          { module: './local.ts', export: 'create', options: { text: 'A local plugin ran.' } },
        ],
        replacements: [{ search: 'Old', replace: '{{PROJECT}}' }],
      }),
    );

    const config = await loadConfig(root, 'config/build.json');
    expect(config.rootDir).toBe(configDir);
    expect(config.skills).toEqual([
      { name: 'demo', source: '../authoring/draft', entry: 'SKILL.md' },
    ]);
    await build(config);
    const output = path.join(configDir, 'dist', 'skills', 'demo');
    const result = await readFile(path.join(output, 'SKILL.md'), 'utf8');
    expect(result).toMatch(/First prefix\.[\s\S]*Second prefix\./);
    expect(result).toContain('Final note.');
    expect(result).toContain('Detect the environment.');
    expect(result).toContain('Wait for an answer.');
    expect(result).toContain('Loom.');
    expect(result).toContain('section:');
    await expect(readFile(path.join(output, 'scripts/version.mjs'), 'utf8')).resolves.toBeTruthy();
    await expect(readFile(path.join(output, 'result.txt'), 'utf8')).resolves.toBe(
      'A local plugin ran.',
    );
    await expect(readFile(path.join(output, 'draft.txt'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    await expect(readFile(file, 'utf8')).resolves.toBe(markdown);
  });
  it('reports invalid JSON plugin declarations and missing exports', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    const file = path.join(root, 'loom.config.json');
    const config = { skills: [{ name: 'demo', source: 'src' }] };
    await writeFile(file, JSON.stringify({ ...config, plugins: [{ name: 'unknown' }] }));
    await expect(loadConfig(root)).rejects.toThrow(/loom\.config\.json[\s\S]*"plugins"/);
    await writeFile(path.join(root, 'local.mjs'), 'export default { name: "local", apply() {} };');
    await writeFile(
      file,
      JSON.stringify({ ...config, plugins: [{ module: './local.mjs', export: 'missing' }] }),
    );
    await expect(loadConfig(root)).rejects.toThrow(
      'plugins[0] (./local.mjs): Error: Missing plugin export: missing',
    );
  });
  it('rejects fixed placement settings outside plugins', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'loom-config-'));
    roots.push(root);
    await writeFile(
      path.join(root, 'loom.config.mjs'),
      "export default { commonNotice: 'Notice', injections: { text: [] } };",
    );
    await expect(loadConfig(root)).rejects.toThrow(
      /Unrecognized key.*text[\s\S]*Unrecognized key.*commonNotice/,
    );
  });
});
