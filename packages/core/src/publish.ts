import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadConfig, resolveConfigFile } from './config';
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

export const publishSkills = async (cwd: string, configPath?: string): Promise<void> => {
  const root = await realpath(git(cwd, ['rev-parse', '--show-toplevel']));
  const source = git(root, ['rev-parse', 'HEAD']);
  if (git(root, ['status', '--porcelain', '--untracked-files=normal']))
    throw new Error('Commit your changes before publishing skills');

  const configFile = projectRelativePath(
    root,
    await resolveConfigFile(await realpath(cwd), configPath),
  );
  const temp = await mkdtemp(path.join(tmpdir(), 'loom-publish-'));
  const checkout = path.join(temp, 'source');
  const originalCwd = process.cwd();
  try {
    git(root, ['worktree', 'add', '--quiet', '--detach', checkout, source]);
    try {
      projectRelativePath(
        await realpath(checkout),
        await realpath(path.resolve(checkout, configFile)),
      );
      process.chdir(checkout);
      const config = await loadConfig(checkout, configFile);
      if (!config.publish) throw new Error('Set publish in the Loom config before using --publish');

      const {
        remote = 'origin',
        sourceBranch = 'main',
        branch = 'skill-release',
        commitMessage = 'chore(release): publish skills',
      } = config.publish;
      if (!git(root, ['remote']).split('\n').includes(remote))
        throw new Error('Unknown Git remote: ' + remote);
      const sourceRef = 'refs/heads/' + sourceBranch;
      const releaseRef = 'refs/heads/' + branch;
      if (sourceRef === releaseRef)
        throw new Error('Publish branch must differ from the source branch');
      git(root, ['check-ref-format', sourceRef]);
      git(root, ['check-ref-format', releaseRef]);
      const refs = new Map(
        git(root, ['ls-remote', '--refs', '--', remote, sourceRef, releaseRef])
          .split('\n')
          .map((line) => line.split('\t'))
          .map(([sha, ref]) => [ref, sha]),
      );
      if (refs.get(sourceRef) !== source)
        throw new Error(
          'Sync HEAD with ' + remote + '/' + sourceBranch + ' before publishing skills',
        );
      const parent = refs.get(releaseRef);
      if (parent) git(root, ['fetch', '--quiet', '--no-tags', '--', remote, parent]);

      const output = path.join(temp, 'output');
      await build(config, { out: output, skipCache: true });
      await build(await loadConfig(checkout, configFile), { out: output, check: true });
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
        return;
      }
      const commit = git(root, [
        'commit-tree',
        tree,
        ...(parent ? ['-p', parent] : []),
        '-m',
        commitMessage,
        '-m',
        'Build source: ' + source,
      ]);
      git(root, ['push', '--', remote, commit + ':' + releaseRef]);
      console.log('Published skills to ' + remote + '/' + branch + ' at ' + commit);
    } finally {
      process.chdir(originalCwd);
      git(root, ['worktree', 'remove', '--force', checkout]);
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
};
