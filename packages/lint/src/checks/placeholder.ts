import { visit } from 'unist-util-visit';
import { codes } from '../codes';
import type { Check } from '../types';

const patterns = [
  // Loom only interpolates identifier-shaped variables.
  { kind: 'interpolation', pattern: /\{\{[A-Za-z_][A-Za-z0-9_]*\}\}/g },
  { kind: 'unfinished task', pattern: /\b(?:TODO|FIXME)\b/g },
  { kind: 'repository', pattern: /\bOWNER\/REPO\b/g },
  { kind: 'example domain', pattern: /(?<![\w-])example\.com(?![\w-]|\.[\w-])/gi },
  { kind: 'organization', pattern: /<your[-_ ]?org>/g },
];
const ignoreComment = /^<!--\s*loom-lint-ignore LOOM101\s*-->$/;

export const placeholder: Check = {
  code: 'LOOM101',
  ...codes.LOOM101,
  run: ({ artifact, options, emit }) => {
    const allowed = new Set(options.allowPlaceholder);
    for (const file of artifact.files.values()) {
      if (!file.tree) continue;
      const ignored = new Set<number>();
      visit(file.tree, 'html', (node) => {
        if (ignoreComment.test(node.value.trim())) ignored.add(node.position!.end.line + 1);
      });
      const sourceLines = file.text!.split(/\r\n?|\n/);
      visit(file.tree, ['text', 'inlineCode', 'code', 'yaml', 'html'] as const, (node) => {
        const start = node.position!.start;
        const fenced =
          node.type === 'code' &&
          /^(\x60{3,}|~{3,})/.test(sourceLines[start.line - 1]!.slice(start.column - 1));
        const firstLine = start.line + Number(fenced || node.type === 'yaml');
        const value =
          node.type === 'html'
            ? node.value.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\r\n]/g, ''))
            : node.value;
        for (const { kind, pattern } of patterns) {
          // A literal <your-org> is an HTML node in CommonMark.
          if (node.type === 'html' && kind !== 'organization') continue;
          let offset = 0;
          let line = firstLine;
          for (const match of value.matchAll(pattern)) {
            line += value.slice(offset, match.index).split(/\r\n?|\n/).length - 1;
            offset = match.index;
            if (ignored.has(line) || allowed.has(match[0])) continue;
            emit({
              file: file.path,
              line,
              message: 'Unresolved placeholder (' + kind + ')',
              hint: 'Replace the placeholder or explicitly allow the literal.',
              data: { pattern: kind },
            });
          }
        }
      });
    }
  },
};
