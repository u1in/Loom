import { prefixPlugin } from '@u1in/loom-plugin-prefix';
import { z } from 'zod';
import { INTERACTION_GUIDE } from './guide';

export const INTERACTION_PLUGIN_NAME = 'loom:interaction';

export const interactionPluginOptionsSchema = z
  .object({
    skills: z.array(z.string()).optional(),
    content: z.string().min(1).optional(),
  })
  .strict();

export type InteractionPluginOptions = z.infer<typeof interactionPluginOptionsSchema>;

/**
 * 在入口首个标题后插入交互规则：哪些情况必须问、提问后要阻塞到拿到答复、
 * 超时与弹窗收起都按未答复处理。
 */
export const interactionPlugin = (input: InteractionPluginOptions = {}) => {
  const { skills, content } = interactionPluginOptionsSchema.parse(input);
  return {
    ...prefixPlugin({ skills, content: [content ?? INTERACTION_GUIDE] }),
    name: INTERACTION_PLUGIN_NAME,
    // 与 prefixPlugin 共享插入游标：先执行的排在前面，早档让内置指引位于作者内容之前。
    priority: 'early' as const,
  };
};
