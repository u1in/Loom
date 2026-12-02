#!/usr/bin/env node
import { cac } from 'cac';
import { version } from '../package.json';
import { loadConfig } from './config';
import { build } from './pipeline';
const cli = cac('loom');
cli
  .command('build', 'Build configured skills')
  .option('--config <path>', 'Use a specific configuration file')
  .option('--skill <name>', 'Build one skill')
  .option('--out <dir>', 'Override output directory')
  .option('--check', 'Check existing output')
  .option('--check-determinism', 'Build twice and compare output')
  .action(async ({ config, ...options }) => {
    try {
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
