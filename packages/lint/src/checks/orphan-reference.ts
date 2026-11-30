import path from 'node:path';
import { visit } from 'unist-util-visit';
import { codes } from '../codes';
import { isReference, resolveLink } from '../links';
import type { Check } from '../types';

const pathMention =
  /(?:^|[\s("'“‘：:|])((?:[\p{L}\p{M}\p{N}_.@%+-]+\/)*(?:[\p{L}\p{M}\p{N}_.@%+-]+\.md|[\p{L}\p{M}\p{N}_.@%+-]+\/))(?=$|[\s.,!?;:#)\]}'"|”’，。！？；：、])(?!\.[\p{L}\p{M}\p{N}_-])/giu;

export const orphanReference: Check = {
  code: 'LOOM103',
  ...codes.LOOM103,
  run: ({ artifact, options, emit }) => {
    const references = [...artifact.files.keys()].filter(isReference);
    if (!references.length) return;
    const directories = new Set(['references']);
    for (const file of references) {
      for (let dir = path.posix.dirname(file); !directories.has(dir); dir = path.posix.dirname(dir))
        directories.add(dir);
    }
    const referencedFiles = new Set<string>();
    const referencedDirs = new Set<string>();
    const base = options.baseUrl
      ? new URL(options.baseUrl.endsWith('/') ? options.baseUrl : options.baseUrl + '/').href
      : undefined;
    for (const file of artifact.files.values()) {
      const markReference = (target: string | undefined) => {
        if (!target) return false;
        if (directories.has(target)) {
          referencedDirs.add(target);
          return true;
        }
        if (!artifact.files.has(target)) return false;
        if (target !== file.path && isReference(target)) referencedFiles.add(target);
        return true;
      };
      for (const { url } of file.links ?? []) {
        const published = base && url.startsWith(base);
        const resolved = published
          ? resolveLink(artifact.entry.path, url.slice(base.length))
          : resolveLink(file.path, url);
        markReference(resolved?.target);
      }
      if (!file.tree) continue;
      const markMention = (value: string) => {
        const local = resolveLink(file.path, value)?.target;
        if (markReference(local)) return;
        // Skill instructions can name references relative to the skill root from any document.
        if (value.startsWith('references/'))
          markReference(resolveLink(artifact.entry.path, value)?.target);
      };
      visit(file.tree, ['text', 'inlineCode'] as const, (node, _index, parent) => {
        if (parent?.type === 'link' || parent?.type === 'linkReference') return;
        if (node.type === 'inlineCode') markMention(node.value.trim());
        for (const match of node.value.matchAll(pathMention)) markMention(match[1]!);
      });
    }
    const reachedByDirectory = (file: string) => {
      for (let dir = path.posix.dirname(file); dir !== '.'; dir = path.posix.dirname(dir))
        if (referencedDirs.has(dir)) return true;
      return false;
    };
    for (const file of references) {
      if (!referencedFiles.has(file) && !reachedByDirectory(file)) {
        emit({
          file,
          message: 'Unreferenced Markdown file',
          hint: 'Link to or name this reference from another Markdown file.',
        });
      }
    }
  },
};
