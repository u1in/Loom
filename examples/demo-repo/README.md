# demo-repo

Loom 的端到端示例，同时是 workspace 成员。它用同一份配置演示公共说明、变量插值、注入、替换、安装文档和最终产物检查。

```bash
pnpm --filter demo-repo build   # loom build
pnpm --filter demo-repo test    # 确定性与产物诊断
```

## 文件

```text
demo-repo/
├── loom.config.ts
├── artifact-check.ts
├── src/
│   ├── partials/notice.md
│   └── skills/
│       ├── budget-demo/
│       │   ├── SKILL.md
│       │   └── references/
│       ├── pr-review/
│       │   ├── README.md
│       │   └── SKILL.md
│       └── release-notes/SKILL.md
├── tests/
└── skills/            # 纳入版本管理的示例构建产物
```

`skills/` 是供查看的示例产物，源码或配置变更后请重新构建并一同更新；不要手动修改产物。`.loom-cache/` 仍被 Git 忽略。

`budget-demo` 刻意超出声明的入口预算并保留一份未链接的草稿。默认构建会输出 `LOOM102` 和 `LOOM103`，仍能写出产物。自定义文件名检查通过 `onArtifact` 读取最终文件并调用 `report`。[自定义检查插件](artifact-check.ts)

## 配置演示了什么

```ts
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
    installDoc({ source: 'https://github.com/u1in/loom/tree/main/examples/demo-repo/skills/{{name}}' }),
    artifactCheck,
  ],
  replacements: [{ search: 'EXAMPLE_PROJECT', replace: 'Loom Demo' }],
});
```

| 能力 | 观察点 |
|---|---|
| 版本注入 | 产物 `metadata.version` 与源码一致（`1.0.0` / `0.1.0`） |
| 公共说明 | `pr-review` 和 `budget-demo` 的标题后是 `This skill belongs to Loom Demo.` |
| 公共说明范围 | `prefixPlugin()` 的 `skills` 指定启用公共说明的 Skill，`release-notes` 不在范围内 |
| 内容插件开关 | 本例显式关闭默认的环境探测和交互指引，便于观察自定义注入顺序和入口预算 |
| 变量插值 | 公共说明、正文里的 `{{PROJECT_NAME}}` 都变成 `Loom Demo` |
| 文本注入 | `suffixPlugin()` 向末尾插入 `Built for Loom Demo.` |
| metadata 注入 | 三个 Skill 都有 `metadata.loom.injections.category: demo` |
| 字符串替换 | `release-notes` 正文的 `EXAMPLE_PROJECT` 被替换 |
| 自定义插件 | `gitCheck` 注册 AST 变换，在末尾追加 `## 使用前检查` |
| 产物检查钩子 | `artifactCheck` 通过 `onArtifact` 读取最终文件快照并报告 `DEMO001`（本示例不出现小写 `readme.md`，所以不触发） |
| 官方安装文档插件 | 生成 `INSTALL.md`；`pr-review` 自己写了 README，产物里被插入一句话安装指令，另外两个没有 README 就跳过 |
| 无注释标记 | 产物中不存在 `<!-- loom:... -->`；作者自写注释会保留 |

这个示例在 TS 配置中直接定义插件函数，并用显式 `skills` 声明源码目录。JSON 配置也可以用 `skillsPath` 指定入口路径或 glob，用模块引用加载自定义插件。详见 [Core 配置](../../packages/core/README.md#配置)。

## 预期产物

```text
skills/pr-review/SKILL.md
skills/pr-review/README.md
skills/pr-review/INSTALL.md
skills/release-notes/SKILL.md
skills/release-notes/INSTALL.md
skills/budget-demo/SKILL.md
skills/budget-demo/INSTALL.md
skills/budget-demo/references/draft.md
skills/budget-demo/references/linked.md
```

`pr-review/README.md` 来自 `src/skills/pr-review/README.md`，构建时在标题后插入「安装」小节；`budget-demo` 和 `release-notes` 没有 README，插件不会凭空生成。

`pr-review` 的产物结构：

```markdown
---
name: pr-review
description: Review changes for correctness and regressions.
metadata:
  version: 1.0.0
  loom:
    injections:
      category: demo
---

# PR Review

This skill belongs to Loom Demo.

Inspect the changes in Loom Demo and report actionable findings.

Built for Loom Demo.

## 使用前检查

请确认已安装 Git 2.30 或更新版本。
```

上述配置依次输出作者标题、公共说明、作者正文、尾部文本和 `gitCheck` 追加的内容。

## 确定性

`pnpm --filter demo-repo test` 会连续构建两次并比较文件哈希。这份配置不含时间戳、随机值和环境读取，因此必须通过。如果你新增的插件或配置让这条命令失败，问题在新增内容，而不在示例本身。
