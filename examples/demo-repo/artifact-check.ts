import type { LoomPlugin } from '@u1in/loom-core/plugin';

export const artifactCheck: LoomPlugin = {
  name: 'demo:artifact-check',
  apply: (api) => {
    api.onArtifact(({ files, report }) => {
      if (files.has('readme.md')) {
        report({
          code: 'DEMO001',
          severity: 'warn',
          file: 'readme.md',
          message: 'Use uppercase README.md for repository documentation.',
          hint: 'Rename the source file to README.md.',
        });
      }
    });
  },
};
