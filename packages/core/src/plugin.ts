export type {
  LoomPlugin,
  PluginAPI,
  Transform,
  MetadataTransform,
  TransformContext,
  BuildContext,
  SkillContext,
  EmitContext,
  ArtifactContext,
  LoomDiagnostic,
  BuildEnv,
  InstallDocOptions,
  PluginPriority,
} from './types';
import type { LoomPlugin, PluginPriority } from './types';

const RANK: Record<PluginPriority, number> = { early: 0, normal: 1, late: 2 };
const NAMES = Object.keys(RANK).join(', ');

const rankOf = (plugin: LoomPlugin): number =>
  plugin.priority === undefined ? RANK.normal : RANK[plugin.priority];

export const validatePlugins = (plugins: LoomPlugin[]): LoomPlugin[] => {
  for (const p of plugins) {
    if (!p || typeof p.name !== 'string' || !p.name || typeof p.apply !== 'function')
      throw new Error('Invalid plugin: expected { name: string, apply: function }');
    if (p.priority !== undefined && !Object.hasOwn(RANK, p.priority))
      throw new Error('Invalid plugin ' + p.name + ': priority must be one of ' + NAMES);
  }
  return plugins;
};

/**
 * 内置插件恒排在自定义插件之前，各自组内按档位排序，同档保持传入顺序。
 * 档位表达意图（先/后），同档的微调靠 `plugins` 数组顺序。
 */
export const orderPlugins = (builtin: LoomPlugin[], plugins: LoomPlugin[]): LoomPlugin[] => {
  const sort = (list: LoomPlugin[]) =>
    list
      .map((plugin, index) => ({ plugin, index }))
      .sort((a, b) => rankOf(a.plugin) - rankOf(b.plugin) || a.index - b.index)
      .map(({ plugin }) => plugin);
  return [...sort(builtin), ...sort(plugins)];
};
