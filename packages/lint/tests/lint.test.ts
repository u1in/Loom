import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  diagnosticFingerprint,
  format,
  hasBlockingDiagnostics,
  lint,
  loadArtifact,
  loadArtifactFromFiles,
} from '../src';
import type { LintOptions } from '../src';

const fixtures = ['LOOM101', 'LOOM102', 'LOOM103', 'LOOM104'];
const memory = (files: Record<string, string>) =>
  loadArtifactFromFiles(
    'fixture',
    new Map(Object.entries(files).map(([file, value]) => [file, Buffer.from(value)])),
  );

describe('artifact checks', () => {
  it.each(fixtures)('matches fixture %s', async (code) => {
    const dir = new URL('./fixtures/' + code + '/', import.meta.url);
    const artifact = await loadArtifact(fileURLToPath(new URL('input/', dir)));
    const options = await readFile(new URL('options.json', dir), 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
        return '{}';
      },
    );
    const expected = await readFile(new URL('expected.json', dir), 'utf8');
    const diagnostics = await lint(artifact, JSON.parse(options) as LintOptions);
    expect(
      diagnostics.map(({ code, severity, file, line, data }) => ({
        code,
        severity,
        file,
        line,
        data,
      })),
    ).toEqual(JSON.parse(expected));
  });

  it('shares parsing and sorting between disk and memory', async () => {
    const dir = new URL('./fixtures/LOOM104/input/', import.meta.url);
    const disk = await loadArtifact(fileURLToPath(dir), 'fixture');
    const files = await Promise.all(
      [...disk.files.keys()]
        .reverse()
        .map(async (file) => [file, await readFile(new URL(file, dir))] as const),
    );
    const inMemory = loadArtifactFromFiles('fixture', new Map(files));

    expect([...disk.files]).toEqual([...inMemory.files]);
    expect(disk.dir).not.toBe(inMemory.dir);
    expect(inMemory.entry.tree).toBe(inMemory.entry.tree);
    expect(inMemory.entry.links).toBe(inMemory.entry.links);
    expect(format(await lint(disk), 'json')).toBe(format(await lint(inMemory), 'json'));
  });

  it('reports no budget without a declaration and accepts equal limits', async () => {
    const artifact = memory({
      'SKILL.md': '# 中文',
      'assets/file.bin': 'this asset is longer than the budget',
    });
    expect(await lint(artifact)).toEqual([]);
    expect(await lint(artifact, { budget: { entry: 8, reference: 0, total: 8 } })).toEqual([]);
    expect(await lint(artifact, { budget: { entry: 7 } })).toMatchObject([
      { code: 'LOOM102', data: { bytes: 8, tokens: 3 } },
    ]);
  });

  it('distinguishes Loom variables from code syntax and matches only the example domain', async () => {
    const artifact = memory({
      'SKILL.md': [
        '# Demo',
        '',
        'Use JSX with `style={{ color: "red" }}` or Go with `[]Item{{Key: value}}`.',
        'Run the workflow with `${{ secrets.API_TOKEN }}`.',
        'These hosts are unrelated: not-example.com and example.com.au.',
        '',
        'Resolve {{LOOM_VAR}} before using example.COM.',
      ].join('\n'),
    });
    expect(await lint(artifact)).toMatchObject([
      { code: 'LOOM101', line: 7, data: { pattern: 'example domain' } },
      { code: 'LOOM101', line: 7, data: { pattern: 'interpolation' } },
    ]);
  });

  it('resolves literal reference paths in instructions without treating prose as broken links', async () => {
    const artifact = memory({
      'SKILL.md': [
        '# Demo',
        '',
        'Read references/启动.md. Use `references/get started.md` for an introduction.',
        'Read references/path%20with%20spaces.md?version=1 and references/absent.md if available.',
        'Explore references/recipes/ and [appendices](references/appendices).',
        'This URL is external: https://docs.test/references/orphan.md.',
        'The generated artifact is references/backup.md.json.',
      ].join('\n'),
      'references/启动.md': [
        '# Start',
        '',
        '| Next | `local.md` |',
        '| Other | `references/shared.md` |',
      ].join('\n'),
      'references/get started.md': '# Introduction',
      'references/path with spaces.md': '# Path',
      'references/local.md': '# Local',
      'references/shared.md': '# Shared',
      'references/recipes/example.md': '# Example',
      'references/appendices/category/index.md': '# Category',
      'references/orphan.md': '# Orphan',
      'references/backup.md': '# Backup',
    });
    expect(await lint(artifact)).toMatchObject([
      { code: 'LOOM103', file: 'references/backup.md' },
      { code: 'LOOM103', file: 'references/orphan.md' },
    ]);
  });

  it('validates options and applies baseline counts and gate in deterministic order', async () => {
    const artifact = memory({
      'SKILL.md': 'TODO',
      'references/unlinked.md': 'Content',
    });
    const invalid: LintOptions[] = [
      { checks: { LOOM104: 'off' } },
      { checks: { LOOM101: 'hint' } },
      { checks: { LOOM999: 'warn' } },
    ];
    for (const config of invalid)
      await expect(lint(artifact, config)).rejects.toThrow(/mandatory|Unknown check code/);

    const options = { budget: { entry: 2, total: 3 }, checks: { LOOM103: 'hint' } } as const;
    const baseline = { 'LOOM101|SKILL.md': 4, 'LOOM102|SKILL.md': 1 };
    const diagnostics = await lint(artifact, { ...options, baseline });
    expect(diagnostics.map(diagnosticFingerprint)).toEqual([
      'LOOM102|SKILL.md',
      'LOOM101|SKILL.md',
      'LOOM103|references/unlinked.md',
    ]);
    expect(format(await lint(artifact, { ...options, baseline }), 'json')).toBe(
      format(diagnostics, 'json'),
    );
    expect(hasBlockingDiagnostics(diagnostics)).toBe(true);
    const advisory = diagnostics.filter(({ mandatory }) => !mandatory);
    expect(hasBlockingDiagnostics(advisory)).toBe(false);
    expect(hasBlockingDiagnostics(advisory, { gate: true })).toBe(true);
    expect(hasBlockingDiagnostics(advisory.slice(1), { gate: true, failOn: 'warn' })).toBe(false);
    expect(hasBlockingDiagnostics(advisory.slice(1), { gate: true, failOn: 'hint' })).toBe(true);
  });
});
