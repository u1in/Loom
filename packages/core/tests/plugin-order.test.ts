import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkUpdates } from '@u1in/loom-plugin-check-updates';
import { build } from '../src/pipeline';
import { orderPlugins, validatePlugins } from '../src/plugin';
import type { LoadedConfig, LoomPlugin, PluginPriority } from '../src/types';

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const stub = (name: string, priority?: PluginPriority): LoomPlugin =>
  priority === undefined ? { name, apply: () => {} } : { name, priority, apply: () => {} };

describe('orderPlugins', () => {
  it('sorts by level inside each group and keeps array order for ties', () => {
    const ordered = orderPlugins(
      [stub('builtin')],
      [stub('late', 'late'), stub('a'), stub('early', 'early'), stub('b')],
    );
    expect(ordered.map((plugin) => plugin.name)).toEqual(['builtin', 'early', 'a', 'b', 'late']);
  });

  it('keeps builtins ahead of custom plugins whatever level they ask for', () => {
    const ordered = orderPlugins([stub('builtin')], [stub('early', 'early'), stub('late', 'late')]);
    expect(ordered.map((plugin) => plugin.name)).toEqual(['builtin', 'early', 'late']);
  });

  it('sorts builtins among themselves without moving them after custom plugins', () => {
    const ordered = orderPlugins(
      [stub('builtin-late', 'late'), stub('builtin-early', 'early')],
      [stub('custom', 'early')],
    );
    expect(ordered.map((plugin) => plugin.name)).toEqual([
      'builtin-early',
      'builtin-late',
      'custom',
    ]);
  });
});

describe('validatePlugins', () => {
  it('accepts the three named levels and the omitted default', () => {
    expect(() =>
      validatePlugins([stub('a'), stub('b', 'early'), stub('c', 'normal'), stub('d', 'late')]),
    ).not.toThrow();
  });

  it('rejects an unknown level with the plugin name', () => {
    const invalid = { name: 'legacy', apply: () => {}, priority: 'first' } as unknown as LoomPlugin;
    expect(() => validatePlugins([invalid])).toThrow(/legacy.*priority must be one of/);
  });

  it('rejects numeric priorities', () => {
    const invalid = { name: 'numeric', apply: () => {}, priority: -1000 } as unknown as LoomPlugin;
    expect(() => validatePlugins([invalid])).toThrow(/numeric.*priority must be one of/);
  });
});

const fixture = async (plugins: LoomPlugin[]) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'loom-order-'));
  dirs.push(root);
  await mkdir(path.join(root, 'src'));
  await writeFile(
    path.join(root, 'src', 'SKILL.md'),
    '---\nname: demo\nmetadata:\n  version: 1.0.0\n---\n\n# Demo\n\n正文。\n',
  );
  const config: LoadedConfig = {
    rootDir: root,
    output: 'dist',
    skills: [{ name: 'demo', source: 'src' }],
    installDoc: false,
    lint: false,
    plugins,
  };
  return { root, config, output: path.join(root, 'dist/skills/demo/SKILL.md') };
};

const marker = (label: string, priority?: PluginPriority): LoomPlugin => ({
  name: 'mark-' + label,
  ...(priority === undefined ? {} : { priority }),
  apply: (api) => {
    api.addTransform((tree) => {
      tree.children.push({
        type: 'heading',
        depth: 2,
        children: [{ type: 'text', value: label }],
      });
      return tree;
    });
  },
});

describe('build with priorities', () => {
  it('runs a late plugin after an early one regardless of array order', async () => {
    const { config, output } = await fixture([
      marker('后执行', 'late'),
      marker('先执行', 'early'),
      marker('默认'),
    ]);
    await build(config);
    const md = await readFile(output, 'utf8');
    expect(md.indexOf('## 先执行')).toBeLessThan(md.indexOf('## 默认'));
    expect(md.indexOf('## 默认')).toBeLessThan(md.indexOf('## 后执行'));
  });

  it('allows the default content plugins to be disabled', async () => {
    const { config, output } = await fixture([]);
    config.baseUrl = 'https://example.test/skills/{{name}}/';
    config.environment = false;
    config.interaction = false;
    config.checkUpdates = false;
    await build(config);
    const md = await readFile(output, 'utf8');
    expect(md).not.toContain('确认执行环境');
    expect(md).not.toContain('等待用户答复');
    expect(md).not.toContain('scripts/check-updates.mjs');
    await expect(
      readFile(path.join(path.dirname(output), 'scripts/check-updates.mjs')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('puts the default content guides ahead of the business steps', async () => {
    const { config, output } = await fixture([]);
    config.baseUrl = 'https://example.test/skills/{{name}}/';
    await build(config);
    const md = await readFile(output, 'utf8');
    expect(md.indexOf('等待用户答复')).toBeGreaterThan(-1);
    expect(md.indexOf('等待用户答复')).toBeLessThan(md.indexOf('确认执行环境'));
    expect(md.indexOf('确认执行环境')).toBeLessThan(md.indexOf('scripts/check-updates.mjs'));
    expect(md.indexOf('scripts/check-updates.mjs')).toBeLessThan(md.indexOf('正文。'));
    await expect(
      readFile(path.join(path.dirname(output), 'scripts/check-updates.mjs'), 'utf8'),
    ).resolves.toContain('https://example.test/skills/demo/SKILL.md');
    await build({ ...config, checkUpdates: false });
    await expect(
      readFile(path.join(path.dirname(output), 'scripts/check-updates.mjs')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('builds without update checking when the default has no upstream', async () => {
    const { config, output } = await fixture([]);
    await build(config);
    const md = await readFile(output, 'utf8');
    expect(md).toContain('等待用户答复');
    expect(md).toContain('确认执行环境');
    expect(md).not.toContain('scripts/check-updates.mjs');
    await expect(build({ ...config, checkUpdates: true })).rejects.toThrow(
      'set baseUrl or checkUpdates.source',
    );
  });

  it('uses the explicitly registered update plugin when both forms are configured', async () => {
    const { config, output } = await fixture([
      checkUpdates({
        source: 'https://example.test/explicit/SKILL.md',
        notice: 'Explicit notice.',
      }),
    ]);
    await build({ ...config, checkUpdates: true });
    await expect(readFile(output, 'utf8')).resolves.toContain('Explicit notice.');
    await expect(
      readFile(path.join(path.dirname(output), 'scripts/check-updates.mjs'), 'utf8'),
    ).resolves.toContain('https://example.test/explicit/SKILL.md');
  });
});
