import type { Root } from 'mdast';
import type { InstallDocOptions } from '@u1in/loom-plugin-install-doc';
import type { CheckUpdatesOptions } from '@u1in/loom-plugin-check-updates';
import type { EnvironmentPluginOptions } from '@u1in/loom-plugin-environment';
import type { InteractionPluginOptions } from '@u1in/loom-plugin-interaction';
import type { Diagnostic as LoomDiagnostic, LintConfig } from '@u1in/loom-lint';
export type { InstallDocOptions } from '@u1in/loom-plugin-install-doc';
export type { CheckUpdatesOptions } from '@u1in/loom-plugin-check-updates';
export type { EnvironmentPluginOptions } from '@u1in/loom-plugin-environment';
export type { InteractionPluginOptions } from '@u1in/loom-plugin-interaction';
export type { LoomDiagnostic, LintConfig };
export interface LoomConfig {
  skills?: { name: string; source: string; entry?: string }[];
  skillsPath?: string;
  exclude?: string[];
  output?: string;
  publish?: { branch?: string; commitMessage?: string };
  baseUrl?: string;
  variables?: Record<string, string>;
  /** 配置 baseUrl 时默认注册安装文档插件，可用 false 关闭。 */
  installDoc?: boolean | InstallDocOptions;
  /** 默认开启；设为 false 时关闭自动插入环境探测指引。 */
  environment?: boolean | EnvironmentPluginOptions;
  /** 默认开启；设为 false 时关闭自动插入交互规则。 */
  interaction?: boolean | InteractionPluginOptions;
  /** 配置 baseUrl 时默认开启；显式启用时需提供 baseUrl 或 source。 */
  checkUpdates?: boolean | CheckUpdatesOptions;
  lint?: false | LintConfig;
  injections?: {
    metadata?: { skills?: string[]; path: string; value: unknown }[];
  };
  plugins?: LoomPlugin[];
  replacements?: {
    search: string;
    replace: string;
    flags?: 'g' | 'i' | 'gi' | 'ig';
    skills?: string[];
    files?: string[];
  }[];
}
export type LoadedConfig = LoomConfig & {
  skills: NonNullable<LoomConfig['skills']>;
  output: string;
  rootDir: string;
  configFile?: string;
};
export interface Logger {
  info(message: string): void;
  warn(message: string): void;
}
export interface BuildEnv {
  nodeVersion: string;
  platform: NodeJS.Platform;
  arch: string;
  cwd: string;
  loomVersion: string;
}
export interface BuildContext {
  config: LoadedConfig;
  env: BuildEnv;
  variables: Record<string, string>;
  logger: Logger;
  loomVersion: string;
}
export interface TransformContext {
  skillName: string;
  version: string;
  variables: Record<string, string>;
  config: LoadedConfig;
  logger: Logger;
  interpolate(text: string): string;
}
export interface SkillContext {
  skillName: string;
  version: string;
  sourceDir: string;
  outputDir: string;
  readonly tree: Root;
  readonly metadata: Record<string, unknown>;
  readSource(path: string): Promise<string>;
}
export interface EmitContext {
  skillName: string;
  version: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly baseUrl?: string;
  interpolate(text: string): string;
  hasOutputFile(path: string): boolean;
  emit(path: string, content: string | Buffer): void;
  readSource(path: string): Promise<string>;
  readonly build: BuildContext;
}
export interface ArtifactContext {
  readonly skillName: string;
  readonly files: ReadonlyMap<string, Buffer>;
  readonly baseUrl?: string;
  report(diagnostic: LoomDiagnostic): void;
}
export type Transform = (tree: Root, ctx: TransformContext) => Root | Promise<Root>;
export type MetadataTransform = (
  metadata: Record<string, unknown>,
  ctx: TransformContext,
) => Record<string, unknown> | Promise<Record<string, unknown>>;
export interface PluginAPI {
  readonly ctx: BuildContext;
  addTransform(t: Transform, options?: { phase?: 'before-replace' | 'after-replace' }): void;
  addMetadataTransform(t: MetadataTransform): void;
  onEmitFiles(fn: (ctx: EmitContext) => void | Promise<void>): void;
  onArtifact(fn: (ctx: ArtifactContext) => void | Promise<void>): void;
  report(diagnostic: LoomDiagnostic): void;
  onBuildStart(fn: (ctx: BuildContext) => void | Promise<void>): void;
  onSkillStart(fn: (ctx: SkillContext) => void | Promise<void>): void;
  onSkillEnd(fn: (ctx: SkillContext) => void | Promise<void>): void;
  onBuildEnd(fn: (ctx: BuildContext) => void | Promise<void>): void;
}
/** 插件执行档位：`early` 先执行，`late` 后执行，默认 `normal`。 */
export type PluginPriority = 'early' | 'normal' | 'late';
export interface LoomPlugin {
  name: string;
  /**
   * 执行档位，省略时按 `normal`。同档按 `plugins` 数组顺序决定先后，
   * 内置插件（安装文档、产物检查）恒排在自定义插件之前，与档位无关。
   */
  priority?: PluginPriority;
  apply(api: PluginAPI): void | Promise<void>;
}
