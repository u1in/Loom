import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { format, lint, loadArtifact, loadArtifactFromFiles } from '@u1in/loom-lint';
import { LOOM_CHECKS_PLUGIN_NAME, loomChecks } from '@u1in/loom-lint/plugin';
import { defineConfig } from '../src/config';
import { build } from '../src/pipeline';
import type { LintConfig, LoadedConfig, LoomDiagnostic, LoomPlugin } from '../src/types';

const dirs: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const entry = '---\nname: demo\nmetadata:\n  version: 0.1.0\n---\n\n# Demo\n';
const fixture = async (body = '') => {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'loom-lint-test-'));
  dirs.push(rootDir);
  const source = path.join(rootDir, 'source');
  const output = path.join(rootDir, 'out/skills/demo');
  await mkdir(path.join(source, 'references'), { recursive: true });
  await writeFile(path.join(source, 'SKILL.md'), entry + body);
  const config: LoadedConfig = {
    rootDir,
    output: 'out',
    skills: [{ name: 'demo', source: 'source' }],
    installDoc: false,
  };
  return { config, source, output };
};

describe('artifact diagnostics in build', () => {
  it('checks rewritten and emitted output before writing and on --check', async () => {
    const { config, source, output } = await fixture(
      '\n<!-- loom-lint-ignore LOOM101 -->\nTODO\n\n[Ref](references/guide.md)\n',
    );
    await writeFile(path.join(source, 'references/guide.md'), '# Guide\n');
    config.baseUrl = 'https://docs.test/skills/demo';
    config.installDoc = { source: 'https://repo.test/skills/demo' };
    const contents: string[] = [];
    const inspect: LoomPlugin = {
      name: 'inspect',
      apply: (api) =>
        api.onArtifact(({ files }) => {
          expect(files.has('INSTALL.md')).toBe(true);
          expect(files.get('references/emitted.md')?.toString()).toContain('/guide.md');
          const skill = files.get('SKILL.md')!;
          contents.push(skill.toString());
          skill.fill(0);
        }),
    };
    config.plugins = [
      inspect,
      {
        name: 'emit',
        apply: (api) =>
          api.onEmitFiles((ctx) => ctx.emit('references/emitted.md', '[Guide](./guide.md)')),
      },
    ];
    const reports: LoomDiagnostic[] = [];
    const onDiagnostics = (diagnostics: readonly LoomDiagnostic[]) => reports.push(...diagnostics);
    await build(config, { onDiagnostics });
    await build(config, { check: true, onDiagnostics });
    expect(contents[0]).toBe(contents[1]);
    expect(contents[0]).toContain('https://docs.test/skills/demo/references/guide.md');
    expect(contents[0]).toContain('<!-- loom-lint-ignore LOOM101 -->\nTODO');
    expect(await readFile(path.join(output, 'SKILL.md'), 'utf8')).toBe(contents[0]);
    expect(reports).toMatchObject([
      { code: 'LOOM103', file: 'references/emitted.md' },
      { code: 'LOOM103', file: 'references/emitted.md' },
    ]);

    await writeFile(path.join(source, 'SKILL.md'), entry + '\n{{missing}}\n');
    await expect(build(config, { check: true })).rejects.toThrow('LOOM101');
    expect(await readFile(path.join(output, 'SKILL.md'), 'utf8')).toBe(contents[0]);
  });

  it('validates reserved output before running any artifact hook', async () => {
    const { config } = await fixture();
    const hook = vi.fn();
    config.plugins = [
      {
        name: 'bad-emit',
        apply: (api) => {
          api.onEmitFiles((ctx) =>
            ctx.emit('SKILL.md', entry.replace('name: demo', 'name: other')),
          );
          api.onArtifact(hook);
        },
      },
    ];
    await expect(build(config)).rejects.toThrow('output changed reserved fields');
    expect(hook).not.toHaveBeenCalled();
  });

  it('shares stable reports with the disk and memory lint APIs and gates third-party reports', async () => {
    const { config, source, output } = await fixture();
    await writeFile(path.join(source, 'references/orphan.md'), '# Orphan\n');
    config.lint = { budget: { entry: 1 } };
    const capture = vi.fn();
    await build(config, { onDiagnostics: capture });
    const disk = await loadArtifact(output);
    const official = format(await lint(disk, config.lint), 'json');
    expect(format(capture.mock.calls[0]![0], 'json')).toBe(official);

    config.plugins = [
      {
        name: 'custom',
        apply: (api) => {
          api.onArtifact(() => {
            api.report({
              code: 'CUSTOM100',
              file: 'SKILL.md',
              severity: 'error',
              message: 'Policy issue',
              mandatory: true,
            });
          });
        },
      },
    ];
    await build(config, { onDiagnostics: capture });
    const reports = capture.mock.calls[1]![0] as LoomDiagnostic[];
    expect(
      format(
        reports.filter(({ code }) => code !== 'CUSTOM100'),
        'json',
      ),
    ).toBe(official);
    expect(reports.find(({ code }) => code === 'CUSTOM100')?.mandatory).toBeUndefined();
    config.lint = { gate: true };
    await expect(build(config, { check: true })).rejects.toThrow('CUSTOM100');

    config.plugins.push({
      name: 'test-emit',
      apply: (api) =>
        api.onEmitFiles((ctx) => ctx.emit('SKILL.md', entry + '\nTODO and [bad](#bad)\n')),
    });
    await expect(build(config, { onDiagnostics: capture })).rejects.toThrow('LOOM104');
    const legacy = loadArtifactFromFiles(
      'demo',
      new Map([
        ['SKILL.md', Buffer.from(entry + '\nTODO and [bad](#bad)\n')],
        ['references/orphan.md', Buffer.from('# Orphan\n')],
      ]),
    );
    const failed = capture.mock.calls[2]![0] as LoomDiagnostic[];
    expect(
      format(
        failed.filter(({ code }) => code !== 'CUSTOM100'),
        'json',
      ),
    ).toBe(format(await lint(legacy), 'json'));
  });

  it('supports disabling automatic registration, a same-name override and an explicit official plugin', async () => {
    const { config } = await fixture('\n[Missing](missing.md)\n');
    await expect(build(config)).rejects.toThrow('broken link missing.md in SKILL.md');
    config.lint = false;
    await build(config);
    config.lint = undefined;
    config.plugins = [{ name: LOOM_CHECKS_PLUGIN_NAME, apply: () => {} }];
    await build(config, { check: true });
    config.lint = false;
    config.plugins = [loomChecks()];
    await expect(build(config, { check: true })).rejects.toThrow('LOOM104');
  });

  it('validates check settings and bytes budgets through defineConfig', () => {
    const invalid: LintConfig[] = [
      { checks: { LOOM101: 'off' } },
      { checks: { LOOM104: 'warn' } },
      { checks: { LOOM999: 'off' } },
      { budget: { entry: -1 } },
    ];
    for (const lint of invalid) expect(() => defineConfig({ lint })).toThrow();
    expect(
      defineConfig({ lint: { checks: { LOOM103: 'off' }, budget: { total: 0 } } }).lint,
    ).toEqual({
      checks: { LOOM103: 'off' },
      budget: { total: 0 },
    });
  });
});
