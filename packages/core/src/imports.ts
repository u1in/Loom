import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { Heading, Html, Root, RootContent } from 'mdast';
import { visit } from 'unist-util-visit';
import { processor } from './markdown';

const importStart = /^<!--\s*<import\b/;
const importDirective =
  /^<!--\s*<import\s+src="([^"\r\n]+)"(?:\s+when="([^"\r\n]+)")?\s*\/>\s*-->$/;
const linkNodes = ['link', 'image', 'definition'] as const;

const headingLabel = (heading: Heading) => {
  const text: string[] = [];
  visit(heading, ['text', 'inlineCode', 'image'] as const, (node) => {
    text.push(node.type === 'image' ? (node.alt ?? '') : node.value);
  });
  return text.join('').trim();
};

const isOutside = (relative: string) =>
  relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative);

export const expandImports = async (tree: Root, root: string, entry: string) => {
  const references = new Map<string, { source: string; text: string }>();
  const directives: { node: Html; children: RootContent[] }[] = [];
  visit(tree, 'html', (node, _index, parent) => {
    if (!importStart.test(node.value)) return;
    if (
      parent?.type !== 'root' &&
      parent?.type !== 'blockquote' &&
      parent?.type !== 'listItem' &&
      parent?.type !== 'footnoteDefinition'
    )
      throw new Error(
        entry + ': import must be a standalone Markdown block at line ' + node.position?.start.line,
      );
    directives.push({ node, children: parent.children });
  });

  let canonicalRoot: string | undefined;
  for (const { node, children } of directives) {
    const position = children.indexOf(node);
    const [, rawSrc, rawWhen] = importDirective.exec(node.value) ?? [];
    const location = entry + ':' + (node.position?.start.line ?? '?');
    const src = rawSrc?.trim();
    const when = rawWhen?.trim();
    if (!src || (rawWhen !== undefined && !when))
      throw new Error(location + ': expected <import src="file.md" [when="condition"] />');
    const source = path.resolve(root, src);
    if (
      path.isAbsolute(src) ||
      /[:\\]/.test(src) ||
      !/\.md$/i.test(src) ||
      isOutside(path.relative(root, source))
    )
      throw new Error(location + ': import src must be a project-relative Markdown path: ' + src);
    canonicalRoot ??= await realpath(root);
    const canonicalSource = await realpath(source).catch((cause: unknown) => {
      throw new Error(location + ': cannot read Markdown import ' + src, { cause });
    });
    if (isOutside(path.relative(canonicalRoot, canonicalSource)))
      throw new Error(location + ': import src resolves outside the project: ' + src);
    const text = (await readFile(canonicalSource, 'utf8')).replace(/\r\n?/g, '\n');
    const partial = processor.parse(text);
    visit(partial, 'html', (html) => {
      if (importStart.test(html.value))
        throw new Error(location + ': imported Markdown cannot contain import directives: ' + src);
    });

    if (!when) {
      children.splice(position, 1, ...partial.children.filter(({ type }) => type !== 'yaml'));
      continue;
    }
    const file = 'references/loom/' + path.basename(source);
    const existing = references.get(file);
    if (existing && existing.source !== canonicalSource)
      throw new Error(location + ': Markdown imports share output path ' + file);
    references.set(file, { source: canonicalSource, text });
    const heading = partial.children.find((child) => child.type === 'heading' && child.depth === 1);
    const label =
      (heading?.type === 'heading' && headingLabel(heading)) ||
      path.basename(source, path.extname(source));
    children.splice(position, 1, {
      type: 'paragraph',
      children: [
        { type: 'text', value: when + '，阅读 ' },
        {
          type: 'link',
          url: file.split('/').map(encodeURIComponent).join('/'),
          children: [{ type: 'text', value: label }],
        },
        { type: 'text', value: '。' },
      ],
    });
  }
  return references;
};

const isRelativePath = (url: string) =>
  Boolean(url) && !/^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(url);

export const rebaseImportLinks = (text: string, file: string): string => {
  const tree = processor.parse(text);
  const prefix = path.posix.relative(path.posix.dirname(file), '.') + '/';
  let changed = false;
  visit(tree, linkNodes, (node) => {
    if (isRelativePath(node.url)) {
      node.url = prefix + node.url.replace(/^\.\//, '');
      changed = true;
    }
  });
  return changed ? String(processor.stringify(tree)) : text;
};

export const isImportLink = (
  file: string,
  url: string,
  references: ReadonlyMap<string, unknown>,
) => {
  if (!references.size || !isRelativePath(url)) return false;
  try {
    const target = decodeURIComponent(url.split(/[?#]/, 1)[0]!);
    return references.has(path.posix.join(path.posix.dirname(file), target));
  } catch {
    return false;
  }
};
