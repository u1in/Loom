import { createJiti } from 'jiti';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { loomChecks } from '@u1in/loom-lint/plugin';
import { checkUpdates } from '@u1in/loom-plugin-check-updates';
import { environmentPlugin } from '@u1in/loom-plugin-environment';
import { installDoc } from '@u1in/loom-plugin-install-doc';
import { interactionPlugin } from '@u1in/loom-plugin-interaction';
import { prefixPlugin } from '@u1in/loom-plugin-prefix';
import { suffixPlugin } from '@u1in/loom-plugin-suffix';
import { validatePlugins } from './plugin';
import type { LoomPlugin } from './types';

const officialPlugins = {
  'check-updates': checkUpdates,
  environment: environmentPlugin,
  'install-doc': installDoc,
  interaction: interactionPlugin,
  lint: loomChecks,
  prefix: prefixPlugin,
  suffix: suffixPlugin,
};
const descriptorSchema = z.union([
  z
    .object({
      name: z.enum([
        'check-updates',
        'environment',
        'install-doc',
        'interaction',
        'lint',
        'prefix',
        'suffix',
      ]),
      options: z.unknown().optional(),
    })
    .strict(),
  z
    .object({
      module: z.string().min(1),
      export: z.string().min(1).optional(),
      options: z.unknown().optional(),
    })
    .strict(),
]);

export const loadJsonPlugins = async (input: unknown, file: string): Promise<LoomPlugin[]> => {
  const { plugins } = z.object({ plugins: z.array(descriptorSchema) }).parse({ plugins: input });
  const jiti = createJiti(pathToFileURL(file).href, { moduleCache: false });
  const loaded: LoomPlugin[] = [];
  for (const [index, descriptor] of plugins.entries()) {
    const label = 'name' in descriptor ? descriptor.name : descriptor.module;
    try {
      let plugin: unknown;
      if ('name' in descriptor) {
        plugin = officialPlugins[descriptor.name];
      } else {
        const module = await jiti.import<Record<string, unknown>>(descriptor.module);
        const exportName = descriptor.export ?? 'default';
        if (!Object.hasOwn(module, exportName))
          throw new Error('Missing plugin export: ' + exportName);
        plugin = module[exportName];
      }
      if (typeof plugin === 'function') {
        plugin = await plugin(descriptor.options);
      } else if (descriptor.options !== undefined) {
        throw new Error('Plugin options require a factory export');
      }
      loaded.push(...validatePlugins([plugin as LoomPlugin]));
    } catch (e) {
      throw new Error('plugins[' + index + '] (' + label + '): ' + String(e), { cause: e });
    }
  }
  return loaded;
};
