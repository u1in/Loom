import path from 'node:path';
import { codes } from '../codes';
import { decode, resolveLink } from '../links';
import type { Check } from '../types';

export const anchor: Check = {
  code: 'LOOM104',
  ...codes.LOOM104,
  run: ({ artifact, emit }) => {
    const directories = new Set(['.']);
    for (const file of artifact.files.keys()) {
      for (let dir = path.posix.dirname(file); !directories.has(dir); dir = path.posix.dirname(dir))
        directories.add(dir);
    }
    for (const file of artifact.files.values()) {
      for (const { url, line, column } of file.links ?? []) {
        const resolved = resolveLink(file.path, url);
        if (!resolved) continue;
        const location = { file: file.path, line, column };
        if (resolved.invalid) {
          emit({ ...location, message: 'broken link has an invalid relative path' });
          continue;
        }
        const { target, fragment } = resolved;
        const destination = artifact.files.get(target);
        if (!destination && !directories.has(target)) {
          emit({ ...location, message: 'broken link ' + target + ' in ' + file.path });
          continue;
        }
        if (!fragment || destination?.kind !== 'markdown') continue;
        const slug = decode(fragment);
        if (slug !== 'top' && (slug === undefined || !destination.headingSlugs?.includes(slug))) {
          emit({
            ...location,
            message: 'broken link: missing heading anchor in ' + target,
            hint: 'Link to a heading in the destination Markdown file.',
          });
        }
      }
    }
  },
};
