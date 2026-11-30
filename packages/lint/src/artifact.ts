import path from 'node:path';
import { readFile } from 'node:fs/promises';
import fg from 'fast-glob';
import type { Root } from 'mdast';
import { toString } from 'mdast-util-to-string';
import frontmatter from 'remark-frontmatter';
import parse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { parseDocument } from 'yaml';
import { createSlugger } from './slug';
import type { Artifact, ArtifactFile, LinkRef } from './types';

const processor = unified().use(parse).use(frontmatter);
export const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const readFrontmatter = (tree: Root): Record<string, unknown> | undefined => {
  const node = tree.children[0];
  if (node?.type !== 'yaml') return;
  const doc = parseDocument(node.value);
  if (doc.errors.length) return;
  const value: unknown = doc.toJS();
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
};

const collectLinks = (tree: Root) => {
  const links: LinkRef[] = [];
  visit(tree, ['link', 'image', 'definition'] as const, (node) => {
    const start = node.position!.start;
    links.push({ url: node.url, line: start.line, column: start.column });
  });
  return links;
};

const collectSlugs = (tree: Root) => {
  const slugs: string[] = [];
  const slug = createSlugger();
  visit(tree, 'heading', (node) => {
    slugs.push(slug(toString(node, { includeHtml: false })));
  });
  return slugs;
};

const createFile = (file: string, bytes: Buffer): ArtifactFile => {
  const size = bytes.length;
  if (!/\.md$/i.test(file)) return { path: file, kind: 'asset', size };

  const text = bytes.toString('utf8');
  const parseTree = () => (tree ??= processor.parse(text));
  let tree: Root | undefined;
  let links: LinkRef[] | undefined;
  let slugs: string[] | undefined;
  let metadata: Record<string, unknown> | undefined;
  let readMetadata = false;
  return {
    path: file,
    kind: 'markdown',
    size,
    text,
    get tree() {
      return parseTree();
    },
    get frontmatter() {
      if (!readMetadata) {
        metadata = readFrontmatter(parseTree());
        readMetadata = true;
      }
      return metadata;
    },
    get links() {
      return (links ??= collectLinks(parseTree()));
    },
    get headingSlugs() {
      return (slugs ??= collectSlugs(parseTree()));
    },
  };
};

export const loadArtifactFromFiles = (
  name: string,
  input: ReadonlyMap<string, Buffer>,
): Artifact => {
  const files = new Map(
    [...input]
      .sort(([a], [b]) => compareText(a, b))
      .map(([file, bytes]) => [file, createFile(file, bytes)]),
  );
  const entry = files.get('SKILL.md');
  if (!entry) throw new Error('Artifact is missing SKILL.md');
  return { name, dir: '<memory>', entry, files };
};

export const loadArtifact = async (dir: string, name?: string): Promise<Artifact> => {
  const root = path.resolve(dir);
  const paths = await fg('**/*', { cwd: root, dot: true, followSymbolicLinks: false });
  const files = await Promise.all(
    paths.map(async (file) => [file, await readFile(path.join(root, file))] as const),
  );
  return { ...loadArtifactFromFiles(name ?? path.basename(root), new Map(files)), dir: root };
};
