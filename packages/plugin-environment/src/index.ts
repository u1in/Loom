import { prefixPlugin } from '@u1in/loom-plugin-prefix';
import { z } from 'zod';
import { ENVIRONMENT_GUIDE } from './guide';

export const ENVIRONMENT_PLUGIN_NAME = 'loom:environment';

export const environmentPluginOptionsSchema = z
  .object({
    skills: z.array(z.string()).optional(),
    content: z.string().min(1).optional(),
  })
  .strict();

export type EnvironmentPluginOptions = z.infer<typeof environmentPluginOptionsSchema>;

/**
 * 在入口首个标题后插入环境探测指引：先确认系统、发行版、shell 与路径根，
 * 再执行后续命令，避免在 PowerShell 里跑 Linux 命令这类跨环境混用。
 */
export const environmentPlugin = (input: EnvironmentPluginOptions = {}) => {
  const { skills, content } = environmentPluginOptionsSchema.parse(input);
  return {
    ...prefixPlugin({ skills, content: [content ?? ENVIRONMENT_GUIDE] }),
    name: ENVIRONMENT_PLUGIN_NAME,
    // 与 prefixPlugin 共享插入游标：先执行的排在前面，早档让内置指引位于作者内容之前。
    priority: 'early' as const,
  };
};
