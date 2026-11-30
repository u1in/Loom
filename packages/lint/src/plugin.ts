import { loadArtifactFromFiles } from './artifact';
import { lintConfigSchema } from './config';
import { lint } from './lint';
import type { Diagnostic, LintConfig } from './types';

interface LintPluginAPI {
  onArtifact(
    fn: (ctx: {
      skillName: string;
      files: ReadonlyMap<string, Buffer>;
      baseUrl?: string;
      report(diagnostic: Diagnostic): void;
    }) => void | Promise<void>,
  ): void;
}

export const LOOM_CHECKS_PLUGIN_NAME = 'loom:checks';
const officialPlugins = new WeakSet<object>();

export const isLoomChecksPlugin = (plugin: object): boolean => officialPlugins.has(plugin);

export const loomChecks = (input: LintConfig = {}) => {
  const options = lintConfigSchema.parse(input);
  const plugin = {
    name: LOOM_CHECKS_PLUGIN_NAME,
    apply: (api: LintPluginAPI) => {
      api.onArtifact(async ({ skillName, files, baseUrl, report }) => {
        const artifact = loadArtifactFromFiles(skillName, files);
        for (const diagnostic of await lint(artifact, { ...options, baseUrl })) report(diagnostic);
      });
    },
  };
  officialPlugins.add(plugin);
  return plugin;
};
