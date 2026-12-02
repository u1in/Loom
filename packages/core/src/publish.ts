import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findConfigFile, loadConfig } from './config';
import { build } from './pipeline';

const git = (cwd: string, args: string[], env = process.env): string =>
  execFileSync('git', args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();

const projectRelativePath = (root: string, file: string): string => {
  const relative = path.relative(root, file);
  if (
    !relative ||
    path.isAbsolute(relative) ||
    relative === '..' ||
    relative.startsWith('..' + path.sep)
  )
    throw new Error('Publishing requires a config file inside the Git repository');
  return relative;
};

const ensureBranchAvailable = (root: string, ref: string, branch: string): void => {
  const worktrees = git(root, ['worktree', 'list', '--porcelain']).split(/\r?\n/);
  if (worktrees.includes('branch ' + ref))
    throw new Error('Publish branch is checked out in a worktree: ' + branch);
};

export const publishSkills = async (cwd: string, configPath?: string): Promise<void> => {
  const root = await realpath(git(cwd, ['rev-parse', '--show-toplevel']));
  const source = git(root, ['rev-parse', 'HEAD']);
  if (git(root, ['status', '--porcelain', '--untracked-files=normal']))
    throw new Error('Commit your changes before publishing skills');

  const projectDir = await realpath(cwd);
  const file = await findConfigFile(projectDir, configPath);
  const relativeConfig = file === undefined ? undefined : projectRelativePath(root, file);
  const temp = await mkdtemp(path.join(tmpdir(), 'loom-publish-'));
  const checkout = path.join(temp, 'source');
  const originalCwd = process.cwd();
  try {
    git(root, ['worktree', 'add', '--quiet', '--detach', checkout, source]);
    try {
      const project = path.resolve(checkout, path.relative(root, projectDir));
      const configFile =
        relativeConfig === undefined ? undefined : path.resolve(checkout, relativeConfig);
      if (configFile) projectRelativePath(await realpath(checkout), await realpath(configFile));
      process.chdir(checkout);
      const reloadConfig = () => loadConfig(project, configFile);
      const config = await reloadConfig();

      const { branch = 'skill-release', commitMessage = 'chore(release): publish skills' } =
        config.publish ?? {};
      const releaseRef = 'refs/heads/' + branch;
      git(root, ['check-ref-format', releaseRef]);
      ensureBranchAvailable(root, releaseRef, branch);
      const parent = git(root, ['for-each-ref', '--format=%(refname)%00%(objectname)', releaseRef])
        .split('\n')
        .map((line) => line.split('\0'))
        .find(([ref]) => ref === releaseRef)?.[1];

      const output = path.join(temp, 'output');
      await build(config, { out: output, skipCache: true });
      await build(await reloadConfig(), { out: output, check: true });
      const snapshotEnv = {
        ...process.env,
        GIT_DIR: git(checkout, ['rev-parse', '--absolute-git-dir']),
        GIT_WORK_TREE: output,
        GIT_INDEX_FILE: path.join(temp, 'index'),
      };
      git(output, ['read-tree', '--empty'], snapshotEnv);
      git(output, ['add', '--force', '--', 'skills/'], snapshotEnv);
      const tree = git(output, ['write-tree'], snapshotEnv);
      if (parent && tree === git(root, ['rev-parse', parent + '^{tree}'])) {
        console.log('Published skills are already up to date');
      } else {
        const commit = git(root, [
          'commit-tree',
          tree,
          ...(parent ? ['-p', parent] : []),
          '-m',
          commitMessage,
          '-m',
          'Build source: ' + source,
        ]);
        ensureBranchAvailable(root, releaseRef, branch);
        git(root, ['update-ref', '-m', commitMessage, releaseRef, commit, parent ?? '']);
        console.log('Committed skills to local branch ' + branch + ' at ' + commit);
      }
      console.log('Push the local branch ' + branch + ' to your Git remote when ready.');
    } finally {
      process.chdir(originalCwd);
      git(root, ['worktree', 'remove', '--force', checkout]);
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
};
