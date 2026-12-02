import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Root, RootContent } from 'mdast';
import { visit } from 'unist-util-visit';
import frontmatter from 'remark-frontmatter';
import parse from 'remark-parse';
import { unified } from 'unified';

export interface PrefixPluginOptions {
  skills?: string[];
  content: (string | { file: string; headingShift?: number })[];
}

/** 与 Core 的 PluginAPI 对齐的最小子集；派生插件需要在自己的声明里命名它。 */
export interface PrefixPluginAPI {
  readonly ctx: { config: { rootDir: string; skills: readonly { name: string }[] } };
  addTransform(fn: (tree: Root, ctx: { skillName: string }) => Root): void;
}

const processor = unified().use(parse).use(frontmatter);
// Keep overlapping prefix registrations in order for each document.
const lastPrefix = new WeakMap<Root, RootContent>();

export const prefixPlugin = ({ skills, content }: PrefixPluginOptions) => ({
  name: 'loom:prefix',
  apply: async (api: PrefixPluginAPI) => {
    const { rootDir, skills: configuredSkills } = api.ctx.config;
    const names = new Set(configuredSkills.map(({ name }) => name));
    for (const name of skills ?? [])
      if (!names.has(name)) throw new Error('Unknown skill: ' + name);
    if (!Array.isArray(content)) throw new Error('content must be an array of Markdown fragments');
    const items = await Promise.all(
      content.map(async (item) => {
        const shift = typeof item === 'string' ? 0 : (item.headingShift ?? 0);
        if (!Number.isInteger(shift) || shift < 0 || shift > 5)
          throw new Error('headingShift must be an integer from 0 to 5');
        const source =
          typeof item === 'string'
            ? item
            : await readFile(path.resolve(rootDir, item.file), 'utf8');
        return { source: source.replace(/\r\n?/g, '\n'), shift };
      }),
    );
    api.addTransform((tree, { skillName }) => {
      if (skills && !skills.includes(skillName)) return tree;
      const children = items.flatMap(({ source, shift }) => {
        const fragment = processor.parse(source);
        if (shift)
          visit(fragment, 'heading', (node) => {
            const depth = node.depth + shift;
            if (depth > 6) throw new Error(skillName + ': prefix heading exceeds valid levels 1–6');
            node.depth = depth as typeof node.depth;
          });
        return fragment.children;
      });
      const last = children.at(-1);
      if (!last) return tree;
      const previous = lastPrefix.get(tree);
      const previousIndex = previous ? tree.children.indexOf(previous) : -1;
      const anchor =
        previousIndex >= 0
          ? previousIndex
          : tree.children.findIndex((node) => node.type === 'heading');
      tree.children.splice(Math.max(1, anchor + 1), 0, ...children);
      lastPrefix.set(tree, last);
      return tree;
    });
  },
});
