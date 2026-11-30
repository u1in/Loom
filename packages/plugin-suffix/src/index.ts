import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Root } from 'mdast';
import frontmatter from 'remark-frontmatter';
import parse from 'remark-parse';
import { unified } from 'unified';

export interface SuffixPluginOptions {
  skills?: string[];
  content: (string | { file: string })[];
}

interface SuffixPluginAPI {
  readonly ctx: { config: { rootDir: string; skills: readonly { name: string }[] } };
  addTransform(fn: (tree: Root, ctx: { skillName: string }) => Root): void;
}

const processor = unified().use(parse).use(frontmatter);

export const suffixPlugin = ({ skills, content }: SuffixPluginOptions) => ({
  name: 'loom:suffix',
  apply: async (api: SuffixPluginAPI) => {
    const { rootDir, skills: configuredSkills } = api.ctx.config;
    const names = new Set(configuredSkills.map(({ name }) => name));
    for (const name of skills ?? [])
      if (!names.has(name)) throw new Error('Unknown skill: ' + name);
    if (!Array.isArray(content)) throw new Error('content must be an array of Markdown fragments');
    const items = await Promise.all(
      content.map(async (item) => {
        const source =
          typeof item === 'string'
            ? item
            : await readFile(path.resolve(rootDir, item.file), 'utf8');
        return source.replace(/\r\n?/g, '\n');
      }),
    );
    api.addTransform((tree, { skillName }) => {
      if (skills && !skills.includes(skillName)) return tree;
      const children = items.flatMap((source) => processor.parse(source).children);
      tree.children.push(...children);
      return tree;
    });
  },
});
