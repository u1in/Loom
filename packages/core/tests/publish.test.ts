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
  spawnSync(process.execPath, [cli, 'build', '--publish', ...args], { cwd, encoding: 'utf8' });

it.each([false, true])(
  'uses publish defaults with config file present: %s',
  async (hasConfig) => {
    const root = await mkdtemp(path.join(tmpdir(), 'loom-publish-default-'));
    roots.push(root);
    const project = path.join(root, 'authoring');
    await mkdir(project);
    git(root, 'init', '-b', 'authors');
    git(root, 'config', 'user.name', 'Loom Test');
    git(root, 'config', 'user.email', 'loom@example.test');
    await writeFile(
      path.join(project, 'SKILL.md'),
      '---\nname: demo\nmetadata:\n  version: 0.1.0\n---\n\n# Demo\n',
    );
    if (hasConfig) await writeFile(path.join(project, 'loom.config.json'), '{}\n');
    git(root, 'add', '.');
    git(root, 'commit', '-m', 'Source');

    const result = publish(project);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Push the local branch skill-release');
    expect(git(root, 'ls-tree', '-r', '--name-only', 'skill-release')).toBe('skills/demo/SKILL.md');
    expect(git(root, 'show', '-s', '--format=%s', 'skill-release')).toBe(
      'chore(release): publish skills',
    );
  },
  20_000,
);

it('commits a complete local snapshot without a remote and skips an identical repeat', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'loom-publish-test-'));
  roots.push(root);
  const source = path.join(root, 'source');
  await mkdir(path.join(source, 'authoring', 'demo'), { recursive: true });
  git(source, 'init', '-b', 'authors');
  git(source, 'config', 'user.name', 'Loom Test');
  git(source, 'config', 'user.email', 'loom@example.test');
  await writeFile(
    path.join(source, 'authoring', 'build.json'),
    JSON.stringify({
      skillsPath: '*/SKILL.source.md',
      publish: {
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
  await writeFile(path.join(source, '.gitignore'), '/authoring/skills/\n/authoring/.loom-cache/\n');
  git(source, 'add', '.');
  git(source, 'commit', '-m', 'Source');
  const publishFromConfig = (...args: string[]) =>
    publish(source, '--config', 'authoring/build.json', ...args);
  expect(publishFromConfig('--check').stderr).toContain('--publish cannot be combined');
  const localBuild = spawnSync(
    process.execPath,
    [cli, 'build', '--config', 'authoring/build.json'],
    { cwd: source, encoding: 'utf8' },
  );
  expect(localBuild.status, localBuild.stderr).toBe(0);
  expect(localBuild.stdout).toContain('then push the local branch published/skills');
  expect(git(source, 'branch', '--list', 'published/skills')).toBe('');

  const first = publishFromConfig();
  expect(first.status, first.stderr).toBe(0);
  expect(first.stdout).toContain('Push the local branch published/skills');
  const release = git(source, 'rev-parse', 'refs/heads/published/skills');
  expect(git(source, 'ls-tree', '-r', '--name-only', release)).toBe('skills/demo/SKILL.md');
  expect(git(source, 'show', '-s', '--format=%B', release)).toContain(
    'Build source: ' + git(source, 'rev-parse', 'HEAD'),
  );
  expect(git(source, 'show', '-s', '--format=%s', release)).toBe('Publish fixture');
  const repeated = publishFromConfig();
  expect(repeated.status, repeated.stderr).toBe(0);
  expect(repeated.stdout).toContain('already up to date');
  expect(repeated.stdout).toContain('Push the local branch published/skills');
  expect(git(source, 'rev-parse', 'refs/heads/published/skills')).toBe(release);
  expect(git(source, 'status', '--porcelain')).toBe('');
  expect(git(source, 'branch', '--show-current')).toBe('authors');

  const releaseCheckout = path.join(root, 'release');
  git(source, 'worktree', 'add', releaseCheckout, 'published/skills');
  const checkedOut = publishFromConfig();
  expect(checkedOut.status).toBe(1);
  expect(checkedOut.stderr).toContain('Publish branch is checked out');
  git(source, 'worktree', 'remove', releaseCheckout);

  await writeFile(
    path.join(source, 'authoring', 'demo', 'SKILL.source.md'),
    '---\nname: demo\nmetadata:\n  version: 0.1.1\n---\n\n# Updated\n',
  );
  git(source, 'commit', '-am', 'Updated source');
  const updated = publishFromConfig();
  expect(updated.status, updated.stderr).toBe(0);
  const nextRelease = git(source, 'rev-parse', 'refs/heads/published/skills');
  expect(git(source, 'rev-parse', nextRelease + '^')).toBe(release);

  await writeFile(path.join(source, 'authoring', 'demo', 'SKILL.source.md'), '# Invalid Skill\n');
  git(source, 'commit', '-am', 'Broken source');
  const failed = publishFromConfig();
  expect(failed.status).toBe(1);
  expect(failed.stdout).not.toContain('Push the local branch');
  expect(git(source, 'rev-parse', 'refs/heads/published/skills')).toBe(nextRelease);
  expect(git(source, 'worktree', 'list', '--porcelain').match(/^worktree /gm)).toHaveLength(1);
}, 20_000);
