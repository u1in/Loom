# Loom

Loom 将 Markdown 源码构建为可独立安装的 Agent Skills。你可以在多个 Skill 中复用说明和资源，为不同项目替换变量，并在分发前检查最终产物。

## Loom 能做什么

- **复用 Markdown**，把通用步骤展开到指定位置，或随 Skill 打包成按需阅读的引用文件。
- **自定义产物**，用 TypeScript 配置变量、替换规则和元数据，也可以用插件统一添加头尾内容。
- **检查构建结果**，发现未替换的占位符、失效的本地链接、超出预算的内容和未被引用的文档。
- **生成独立 Skill**，将标准的 `SKILL.md`、安装说明和资源打包成可通过 `npx skills` 安装的目录。

## 快速开始

需要 Node.js 20 或更高版本。在你的 Skill 项目中安装 Loom。

```bash
pnpm add -D @u1in/loom-core
```

在项目根目录创建 `loom.config.ts`，设置输出目录和项目名称。

```ts
import { defineConfig } from '@u1in/loom-core';

export default defineConfig({
  output: 'dist',
  variables: { PROJECT_NAME: 'MyProject' },
});
```

将 Skill 源码保存为 `src/skills/pr-review/SKILL.source.md`。

```md
---
name: pr-review
description: Review changes for correctness and regressions.
metadata:
  version: 0.1.0
---

# PR Review

Inspect the changes in {{PROJECT_NAME}} and report actionable findings.
```

运行构建命令。

```bash
pnpm exec loom build
```

生成的 `dist/skills/pr-review/` 包含 `SKILL.md` 和 `INSTALL.md`。`INSTALL.md` 是通用安装流程；如果 Skill 自己带了 `README.md`，构建还会在这份 README 头部插入一句话安装指令。同一源码目录下的 `references/`、脚本和其他资源也会随包复制。

可以直接安装这个本地产物。

```bash
npx skills add ./dist/skills/pr-review
```

## 复用共享内容

在 Skill 正文中写下 `<import>` 指令，位置由作者决定。文件路径相对于 Loom 配置目录。

```md
<!-- <import src="./partials/preflight.md" /> -->

<!-- <import src="./partials/windows-wsl.md" when="遇到 Windows 或 WSL 路径问题时" /> -->
```

第一条在原位展开正文。第二条把指南打包到 `references/loom/`，并生成一条带阅读条件的相对链接，供 agent 按需读取。需要统一添加开场说明或结束步骤时，可分别使用独立的头尾插件。

## 构建与检查

| 命令 | 用途 |
| --- | --- |
| `loom build` | 构建全部 Skill |
| `loom build --skill pr-review` | 构建指定 Skill |
| `loom build --check` | 比较现有产物与当前源码 |
| `loom build --check-determinism` | 连续构建两次并比较产物 |

占位符残留和失效的本地文件或锚点链接会阻断构建。预算超限和未引用文档默认只报告，可用 `lint.gate` 启用检查门槛。

## 官方包

| 包 | 用途 | 如何使用 |
| --- | --- | --- |
| [@u1in/loom-core](packages/core/README.md) | 提供 `loom` 命令、TypeScript 配置、Skill 构建和插件 API。 | 安装此包即可开始构建。 |
| [@u1in/loom-lint](packages/lint/README.md) | 检查占位符、失效链接、字节预算和未引用的文档，并提供结构化诊断 API。 | Core 构建时默认启用，也可通过 API 独立检查已有产物。 |
| [@u1in/loom-plugin-install-doc](packages/plugin-install-doc/README.md) | 生成通用安装流程 `INSTALL.md`，并把一句话安装指令插进 Skill 已有的 `README.md`，支持配置安装来源和模板。 | Core 默认启用，通过 `installDoc` 配置。 |
| [@u1in/loom-plugin-prefix](packages/plugin-prefix/README.md) | 在 Skill 正文首个标题后插入预检或公共说明。 | 按需安装，在 `plugins` 中注册 `prefixPlugin()`。 |
| [@u1in/loom-plugin-suffix](packages/plugin-suffix/README.md) | 在 Skill 正文末尾添加汇报要求或收尾步骤。 | 按需安装，在 `plugins` 中注册 `suffixPlugin()`。 |

构建配置和产物示例见 [完整示例项目](examples/demo-repo/README.md)。
