import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { format, lint, loadArtifact } from '@u1in/loom-lint';

const cli = fileURLToPath(new URL('cli.js', import.meta.resolve('@u1in/loom-core')));
const demo = fileURLToPath(new URL('../', import.meta.url));
const run = (args, cwd = demo) =>
  spawnSync(process.execPath, [cli, 'build', ...args], { cwd, encoding: 'utf8' });

test('build --check reports the demo budget and orphan reference', async () => {
  const expected = await readFile(new URL('./budget-report.txt', import.meta.url), 'utf8');
  const result = run(['--skill', 'budget-demo', '--check']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr.replaceAll('\r\n', '\n'), expected.replaceAll('\r\n', '\n'));
});

test('lint diagnostics from the built demo are byte-for-byte reproducible', async () => {
  const hash = async () => {
    const artifact = await loadArtifact(path.join(demo, 'skills/budget-demo'));
    const diagnostics = await lint(artifact);
    assert.deepEqual(
      diagnostics.map(({ code }) => code),
      ['LOOM102', 'LOOM103'],
    );
    return createHash('sha256').update(format(diagnostics, 'json')).digest('hex');
  };
  assert.equal(await hash(), await hash());
});

test('build rejects a placeholder and broken anchor in a disposable source', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'loom-demo-lint-'));
  try {
    await mkdir(path.join(root, 'source'));
    await writeFile(
      path.join(root, 'loom.config.mjs'),
      "export default { skills: [{ name: 'lint-failure', source: 'source' }], installDoc: false };\n",
    );
    await writeFile(
      path.join(root, 'source/SKILL.md'),
      '---\nname: lint-failure\nmetadata:\n  version: 0.1.0\n---\n\nTODO [details](#missing)\n',
    );
    const result = run([], root);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /error LOOM101/);
    assert.match(result.stderr, /error LOOM104/);
    await assert.rejects(readFile(path.join(root, 'skills/lint-failure/SKILL.md')), {
      code: 'ENOENT',
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
