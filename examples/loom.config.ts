import { defineConfig, type LoomPlugin } from '@u1in/loom-core';
import { prefixPlugin } from '@u1in/loom-plugin-prefix';
import { suffixPlugin } from '@u1in/loom-plugin-suffix';

// 自定义插件：frontmatter 补维护者，末尾追加类型速查（这一段不参与变量替换）
const commitTypes: LoomPlugin = {
  name: 'demo:commit-types',
  priority: 'late',
  apply: (api) => {
    api.addMetadataTransform((metadata) => ({ owner: 'devx', ...metadata }));
    api.addTransform(
      (tree) => {
        tree.children.push(
          { type: 'heading', depth: 2, children: [{ type: 'text', value: '类型速查' }] },
          {
            type: 'paragraph',
            children: [
              {
                type: 'text',
                value:
                  'feat 新功能、fix 缺陷修复、refactor 不改行为的重构、docs 文档、build 构建与依赖、test 测试、chore 杂务。',
              },
            ],
          },
        );
        return tree;
      },
      { phase: 'after-replace' },
    );
  },
};

export default defineConfig({
  // 目录约定：src/skills/<name>/SKILL.source.md
  skillsPath: 'src/skills/*/SKILL.source.md',
  // 产物写回示例目录，构建完直接能看到 skills/
  output: '.',
  // 发布地址：安装文档和更新检查都由它推导来源
  baseUrl: 'https://raw.githubusercontent.com/u1in/loom/main/examples/skills/{{name}}/',
  variables: { PROJECT_NAME: 'Loom' },
  // 技能发布在 main 分支，安装链接要指回这里
  installDoc: { branch: 'main' },
  // 这个技能不依赖系统差异，关掉默认注入的两份指引
  environment: false,
  interaction: false,
  lint: {
    // 示例故意把入口预算调小以展示 LOOM102，所以不开启阻断
    gate: false,
    budget: { entry: 16384, reference: 4096, total: 32768 },
  },
  injections: {
    metadata: [{ path: 'category', value: 'git' }],
  },
  plugins: [
    // 提交前：把常踩的坑补在正文前面（插件与 <import> 的路径都相对项目根）
    prefixPlugin({ content: [{ file: 'partials/before-commit.md' }] }),
    // 提交后：补齐善后步骤
    suffixPlugin({ content: [{ file: 'partials/after-commit.md' }] }),
    commitTypes,
  ],
});
