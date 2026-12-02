import { defineConfig } from '@u1in/loom-core';
import { prefixPlugin } from '@u1in/loom-plugin-prefix';
import { suffixPlugin } from '@u1in/loom-plugin-suffix';
import { installDoc } from '@u1in/loom-plugin-install-doc';
import type { LoomPlugin } from '@u1in/loom-core';
import { artifactCheck } from './artifact-check';

const gitCheck: LoomPlugin = {
  name: 'demo-git-check',
  apply: (api) => {
    api.addTransform((tree) => {
      tree.children.push(
        { type: 'heading', depth: 2, children: [{ type: 'text', value: '使用前检查' }] },
        {
          type: 'paragraph',
          children: [{ type: 'text', value: '请确认已安装 Git 2.30 或更新版本。' }],
        },
      );
      return tree;
    });
  },
};

export default defineConfig({
  environment: false,
  interaction: false,
  skills: [
    { name: 'pr-review', source: 'src/skills/pr-review' },
    { name: 'release-notes', source: 'src/skills/release-notes' },
    { name: 'budget-demo', source: 'src/skills/budget-demo' },
  ],
  variables: { PROJECT_NAME: 'Loom Demo' },
  injections: {
    metadata: [{ path: 'category', value: 'demo' }],
  },
  plugins: [
    prefixPlugin({
      skills: ['pr-review', 'budget-demo'],
      content: [{ file: 'src/partials/notice.md' }],
    }),
    suffixPlugin({ content: ['Built for {{PROJECT_NAME}}.'] }),
    gitCheck,
    installDoc({
      source: 'https://github.com/u1in/loom/tree/main/examples/demo-repo/skills/{{name}}',
    }),
    artifactCheck,
  ],
  replacements: [{ search: 'EXAMPLE_PROJECT', replace: 'Loom Demo' }],
});
