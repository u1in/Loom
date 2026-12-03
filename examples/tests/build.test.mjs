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
const root = fileURLToPath(new URL('../', import.meta.url));
const run = (args, cwd = root) =>
  spawnSync(process.execPath, [cli, 'build', ...args], { cwd, encoding: 'utf8' });

test('build wraps the skill body with the injected checklists', async () => {
  const result = run(['--check']);
  assert.equal(result.status, 0, result.stderr);
  const entry = await readFile(path.join(root, 'skills/git-commit/SKILL.md'), 'utf8');
  assert.match(entry, /Loom 的提交约定/);
  assert.match(entry, /category: git/);
  assert.match(entry, /owner: devx/);
  assert.deepEqual(
    [...entry.matchAll(/^## (.+)$/gm)].map((match) => match[1]),
    ['提交前检查', '何时使用', '步骤', '提交信息格式', '输出', '提交后', '类型速查'],
  );
});

test('markdown imports expand inline and ship a conditional reference', async () => {
  const entry = await readFile(path.join(root, 'skills/git-commit/SKILL.md'), 'utf8');
  assert.match(entry, /## 提交信息格式\n\n标题一行/);
  assert.match(
    entry,
    /已推送的历史需要改写，或分支与远端分叉时，阅读 \[改写历史前的确认\]\(references\/loom\/rewrite-history\.md\)。/,
  );
  const reference = await readFile(
    path.join(root, 'skills/git-commit/references/loom/rewrite-history.md'),
    'utf8',
  );
  assert.match(reference, /^# 改写历史前的确认\n/);
});

test('the injected content trips the declared entry budget', () => {
  const result = run(['--check']);
  assert.match(result.stderr, /error LOOM102 entry budget exceeded: \d+ bytes \(limit 1536\)/);
});

test('install doc is emitted and README gains an install section', async () => {
  const readme = await readFile(path.join(root, 'skills/git-commit/README.md'), 'utf8');
  assert.match(readme, /## 安装/);
  const install = await readFile(path.join(root, 'skills/git-commit/INSTALL.md'), 'utf8');
  assert.match(install, /github\.com\/u1in\/loom\/tree\/main\/examples\/skills\/git-commit/);
});

test('artifact diagnostics are byte-for-byte reproducible', async () => {
  const artifact = await loadArtifact(path.join(root, 'skills/git-commit'));
  const diagnostics = await lint(artifact);
  assert.deepEqual(
    diagnostics.map(({ code }) => code),
    ['LOOM102'],
  );
  assert.equal(
    createHash('sha256').update(format(diagnostics, 'json')).digest('hex'),
    createHash('sha256')
      .update(format(await lint(artifact), 'json'))
      .digest('hex'),
  );
});

test('build rejects a placeholder and a broken anchor', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'loom-example-lint-'));
  try {
    await mkdir(path.join(temp, 'source'));
    await writeFile(
      path.join(temp, 'loom.config.mjs'),
      "export default { skills: [{ name: 'lint-failure', source: 'source' }], installDoc: false };\n",
    );
    await writeFile(
      path.join(temp, 'source/SKILL.md'),
      '---\nname: lint-failure\nmetadata:\n  version: 0.1.0\n---\n\nTODO [details](#missing)\n',
    );
    const result = run([], temp);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /error LOOM101/);
    assert.match(result.stderr, /error LOOM104/);
    await assert.rejects(readFile(path.join(temp, 'skills/lint-failure/SKILL.md')), {
      code: 'ENOENT',
    });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
