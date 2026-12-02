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
  .option('--publish', 'Build and publish the complete skills snapshot to Git')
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
      await build(await reloadConfig(), { ...options, reloadConfig });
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
