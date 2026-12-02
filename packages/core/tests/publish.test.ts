import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const publish = (cwd: string, ...args: string[]) =>
  spawnSync(
    process.execPath,
    [cli, 'build', '--publish', '--config', 'authoring/build.json', ...args],
    { cwd, encoding: 'utf8' },
  );

it('publishes a complete snapshot from the configured source and skips an identical repeat', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'loom-publish-test-'));
  roots.push(root);
  const source = path.join(root, 'source');
  const remote = path.join(root, 'remote.git');
  await mkdir(path.join(source, 'authoring', 'demo'), { recursive: true });
  git(root, 'init', '--bare', remote);
  git(source, 'init', '-b', 'authors');
  git(source, 'config', 'user.name', 'Loom Test');
  git(source, 'config', 'user.email', 'loom@example.test');
  git(source, 'remote', 'add', 'releases', remote);
  await writeFile(
    path.join(source, 'authoring', 'build.json'),
    JSON.stringify({
      skillsPath: '*/SKILL.source.md',
      publish: {
        remote: 'releases',
        sourceBranch: 'authors',
        branch: 'published/skills',
        commitMessage: 'Publish fixture',
      },
      installDoc: false,
    }),
  );
  await writeFile(
    path.join(source, 'authoring', 'demo', 'SKILL.source.md'),
    '---\nname: demo\nmetadata:\n  version: 0.1.0\n---\n\n# Demo\n',
  );
  await writeFile(path.join(source, '.gitignore'), '/authoring/skills/\n');
  git(source, 'add', '.');
  git(source, 'commit', '-m', 'Source');
  expect(publish(source, '--check').stderr).toContain('--publish cannot be combined');
  const unpushed = publish(source);
  expect(unpushed.status).toBe(1);
  expect(unpushed.stderr).toContain('Sync HEAD');
  git(source, 'push', 'releases', 'authors');

  const first = publish(source);
  expect(first.status, first.stderr).toBe(0);
  const release = git(remote, 'rev-parse', 'refs/heads/published/skills');
  expect(git(remote, 'ls-tree', '-r', '--name-only', release)).toBe('skills/demo/SKILL.md');
  expect(git(remote, 'show', '-s', '--format=%B', release)).toContain(
    'Build source: ' + git(source, 'rev-parse', 'HEAD'),
  );
  expect(git(remote, 'show', '-s', '--format=%s', release)).toBe('Publish fixture');
  const repeated = publish(source);
  expect(repeated.status, repeated.stderr).toBe(0);
  expect(repeated.stdout).toContain('already up to date');
  expect(git(remote, 'rev-parse', 'refs/heads/published/skills')).toBe(release);
  expect(git(source, 'status', '--porcelain')).toBe('');
  expect(git(source, 'branch', '--show-current')).toBe('authors');

  await writeFile(path.join(source, 'authoring', 'demo', 'SKILL.source.md'), '# Invalid Skill\n');
  git(source, 'commit', '-am', 'Broken source');
  git(source, 'push', 'releases', 'authors');
  const failed = publish(source);
  expect(failed.status).toBe(1);
  expect(git(remote, 'rev-parse', 'refs/heads/published/skills')).toBe(release);
  expect(git(source, 'worktree', 'list', '--porcelain').match(/^worktree /gm)).toHaveLength(1);
}, 20_000);
