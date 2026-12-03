import noticeTemplate from './notice.md?raw';
import type { Root } from 'mdast';
import frontmatter from 'remark-frontmatter';
import parse from 'remark-parse';
import { unified } from 'unified';
import { z } from 'zod';
import { renderRuntime } from './runtime';

export interface CheckUpdatesOptions {
  /** 只作用于列出的 Skill，省略时作用于本次构建的全部 Skill。 */
  skills?: string[];
  /** 检查脚本在产物里的路径，必须是 .mjs 或 .js。 */
  file?: string;
  /** 上游 SKILL.md 的原文地址，省略时由 baseUrl 推导。 */
  source?: string;
  /** 替换入口里的提示语，false 表示只发脚本不插入提示。 */
  notice?: string | false;
  /** 上游版本的缓存小时数，0 表示每次都请求。 */
  ttlHours?: number;
  /** 单次请求超时毫秒数。 */
  timeoutMs?: number;
}

/** 与 Core 的 EmitContext 对齐的最小子集，避免包间循环依赖。 */
export interface CheckUpdatesEmitContext {
  readonly skillName: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly baseUrl?: string;
  hasOutputFile(path: string): boolean;
  emit(path: string, content: string | Buffer): void;
}

/** 与 Core 的 PluginAPI 对齐的最小子集。 */
export interface CheckUpdatesAPI {
  readonly ctx: {
    readonly config: { skills: readonly { name: string; entry?: string }[] };
    logger: { warn(message: string): void };
  };
  addTransform(
    fn: (tree: Root, ctx: { skillName: string }) => Root,
    options?: { phase?: 'before-replace' | 'after-replace' },
  ): void;
  onEmitFiles(fn: (ctx: CheckUpdatesEmitContext) => void | Promise<void>): void;
}

const DEFAULT_FILE = 'scripts/check-updates.mjs';
const DEFAULT_TTL_HOURS = 24;
const DEFAULT_TIMEOUT_MS = 3000;

export const CHECK_UPDATES_PLUGIN_NAME = 'loom:check-updates';

export const checkUpdatesOptionsSchema = z
  .object({
    skills: z.array(z.string()).optional(),
    file: z
      .string()
      .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*\.(?:mjs|js)$/, 'file must be a .mjs or .js path')
      .optional(),
    source: z.string().min(1).optional(),
    notice: z.union([z.literal(false), z.string().min(1)]).optional(),
    ttlHours: z.number().int().min(0).max(8760).optional(),
    timeoutMs: z.number().int().min(100).max(60000).optional(),
  })
  .strict();

const processor = unified().use(parse).use(frontmatter);

const defaultNotice = (file: string, seconds: number): string =>
  noticeTemplate
    .trimEnd()
    .replace('{{file}}', () => file)
    .replace('{{seconds}}', () => String(seconds));

const parseOptions = (input: CheckUpdatesOptions) => {
  const parsed = checkUpdatesOptionsSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  const problems = parsed.error.issues
    .map((issue) => (issue.path.join('.') || 'options') + ': ' + issue.message)
    .join('; ');
  throw new Error('checkUpdates ' + problems);
};

/** 上游地址优先取显式配置，其次由发布地址补齐 SKILL.md。 */
export const resolveUpstream = (baseUrl?: string, source?: string): string | undefined => {
  if (source) return source;
  if (!baseUrl) return undefined;
  return (baseUrl.endsWith('/') ? baseUrl : baseUrl + '/') + 'SKILL.md';
};

/**
 * 构建期把一个只读的更新检查脚本写进产物，并在入口插入一句执行提示。
 * 插件本身不检查更新；真正的比较发生在技能执行时。
 */
export const checkUpdates = (input: CheckUpdatesOptions = {}) => {
  const options = parseOptions(input);
  const file = options.file ?? DEFAULT_FILE;
  const ttlHours = options.ttlHours ?? DEFAULT_TTL_HOURS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const seconds = Math.max(1, Math.round(timeoutMs / 1000));
  const noticeText =
    options.notice === false ? undefined : (options.notice ?? defaultNotice(file, seconds));
  const depth = file.split('/').length - 1;

  return {
    name: CHECK_UPDATES_PLUGIN_NAME,
    // 先插入的提示语会被后插入的公共指引顶到下方，因此这一档由本插件固定。
    priority: 'early' as const,
    apply: (api: CheckUpdatesAPI) => {
      const { config, logger } = api.ctx;
      const names = new Set(config.skills.map((skill) => skill.name));
      for (const name of options.skills ?? [])
        if (!names.has(name)) throw new Error('Unknown skill: ' + name);

      if (noticeText) {
        // 插在首个标题之后，排在所有公共指引之前；自定义提示语参与插值与替换。
        api.addTransform((tree, { skillName }) => {
          if (options.skills && !options.skills.includes(skillName)) return tree;
          const children = (processor.parse(noticeText) as Root).children.filter(
            (node) => node.type !== 'yaml',
          );
          const heading = tree.children.findIndex((node) => node.type === 'heading');
          const frontmatterAt = tree.children.findIndex((node) => node.type === 'yaml');
          tree.children.splice(heading >= 0 ? heading + 1 : frontmatterAt + 1, 0, ...children);
          return tree;
        });
      }

      api.onEmitFiles((ctx) => {
        if (options.skills && !options.skills.includes(ctx.skillName)) return;
        const upstream = resolveUpstream(ctx.baseUrl, options.source);
        if (!upstream)
          throw new Error(
            ctx.skillName + ': check-updates source is unknown, set baseUrl or checkUpdates.source',
          );
        if (ctx.hasOutputFile(file)) {
          logger.warn(ctx.skillName + ': ' + file + ' exists in source or output, skipped');
          return;
        }
        ctx.emit(
          file,
          renderRuntime({ name: ctx.skillName, upstream, ttlHours, timeoutMs, depth }),
        );
      });
    },
  };
};
