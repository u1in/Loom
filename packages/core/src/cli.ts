#!/usr/bin/env node
import { cac } from 'cac';
import { version } from '../package.json';
import { loadConfig } from './config';
import { build } from './pipeline';
import { publishSkills } from './publish';
const cli = cac('loom');
cli
  .command('build', 'Build configured skills')
  .option('--config <path>', 'Use a specific configuration file')
  .option('--skill <name>', 'Build one skill')
  .option('--out <dir>', 'Override output directory')
  .option('--check', 'Check existing output')
  .option('--check-determinism', 'Build twice and compare output')
  .option('--publish', 'Build and commit the complete skills snapshot to a local Git branch')
  .action(async ({ config, publish, ...options }) => {
    try {
      if (publish) {
        if (
          options.skill !== undefined ||
          options.out !== undefined ||
          options.check ||
          options.checkDeterminism
        )
          throw new Error(
            '--publish cannot be combined with --skill, --out, --check or --check-determinism',
          );
        await publishSkills(process.cwd(), config);
        return;
      }
      const reloadConfig = () => loadConfig(process.cwd(), config);
      const loaded = await reloadConfig();
      await build(loaded, { ...options, reloadConfig });
      if (loaded.publish && !options.skill && !options.check && !options.checkDeterminism)
        console.log(
          'To release these skills, run loom build --publish with the same config, then push the local branch ' +
            (loaded.publish.branch ?? 'skill-release') +
            ' to your Git remote.',
        );
    } catch (e) {
      console.error(e instanceof Error ? e.message : e);
      process.exitCode = 1;
    }
  });
cli.help();
cli.version(version);
try {
  cli.parse();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 2;
}
