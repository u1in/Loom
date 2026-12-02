<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/loom-logo-dark.svg" />
    <img src="brand/loom-logo-light.svg" width="128" height="128" alt="Loom Logo" />
  </picture>
</p>

<h1 align="center">Loom</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/@u1in/loom-core"><img alt="npm version" src="https://img.shields.io/npm/v/%40u1in%2Floom-core?style=flat-square&amp;logo=npm&amp;logoColor=FF6B35&amp;labelColor=18181B&amp;color=52525B" /></a>
  <a href="https://www.npmjs.com/package/@u1in/loom-core"><img alt="npm downloads" src="https://img.shields.io/npm/dm/%40u1in%2Floom-core?style=flat-square&amp;labelColor=18181B&amp;color=52525B" /></a>
  <a href="https://github.com/u1in/loom/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/u1in/loom?style=flat-square&amp;logo=github&amp;labelColor=18181B&amp;color=52525B" /></a>
  <a href="https://github.com/u1in/loom/issues"><img alt="GitHub issues" src="https://img.shields.io/github/issues/u1in/loom?style=flat-square&amp;labelColor=18181B&amp;color=52525B" /></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/github/license/u1in/loom?style=flat-square&amp;labelColor=18181B&amp;color=52525B" /></a>
  <a href="https://github.com/u1in/loom/actions/workflows/ci.yml"><img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/u1in/loom/ci.yml?branch=main&amp;style=flat-square&amp;logo=githubactions&amp;label=CI&amp;labelColor=18181B&amp;color=52525B" /></a>
  <a href="https://nodejs.org/"><img alt="Node.js 20 or higher" src="https://img.shields.io/badge/Node.js-%3E%3D20-52525B?style=flat-square&amp;logo=nodedotjs&amp;labelColor=18181B" /></a>
</p>

Loom 把 Markdown 源码构建成可独立安装的 Agent Skills。说明和资源可以在多个 Skill 之间复用，变量按项目替换，产物在分发前统一检查。

## Loom 能做什么

- **复用 Markdown**：把通用步骤原位展开到指定位置，或随 Skill 打包成按需阅读的引用文件。
- **自定义产物**：用 TypeScript 配置变量、替换规则和元数据，也可以用插件统一添加头尾内容。
- **检查构建结果**：发现未替换的占位符、失效的本地链接、超出预算的内容和未被引用的文档。
- **生成独立 Skill**：把标准的 `SKILL.md`、安装说明和资源打包成可直接交给 `npx skills` 安装的目录。

## 快速开始

需要 Node.js 20 或更高版本。在你的 Skill 项目中安装 Loom：

```bash
pnpm add -D @u1in/loom-core
```

在项目根目录创建 `loom.config.ts`，设置输出目录和项目名称。

```ts
import { defineConfig } from '@u1in/loom-core';

export default defineConfig({
  output: 'dist',
  variables: { PROJECT_NAME: 'MyProject' },
  installDoc: false, // 还没有发布地址，先不生成 INSTALL.md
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

生成的 `dist/skills/pr-review/` 里是处理好的 `SKILL.md`。同一源码目录下的 `references/`、脚本和其他资源也会一并复制。

可以直接安装这个本地产物。

```bash
npx skills add ./dist/skills/pr-review
```

准备好发布地址后，把 `installDoc: false` 换成 `baseUrl`（或直接配 `installDoc.source`），构建会在同一目录额外生成 `INSTALL.md`；如果 Skill 自带 `README.md`，构建还会在这份 README 的首个标题后插入一句话安装指令。

## 复用共享内容

在 Skill 正文中写一条独立的 HTML 注释作为指令，位置由作者决定。注释要独占一个 Markdown 块，不能夹在段落文字里；`src` 相对于 Loom 配置目录，只能指向项目内的 `.md` 文件。

```md
<!-- <import src="./partials/preflight.md" /> -->

<!-- <import src="./partials/windows-wsl.md" when="遇到 Windows 或 WSL 路径问题时" /> -->
```

第一条在原位展开正文。第二条把指南打包到 `references/loom/`，并生成一条带阅读条件的相对链接，供 agent 按需读取；同一个文件被多次引用只打包一份。需要统一添加开场说明或结束步骤时，可分别使用独立的头尾插件。

## 构建与检查

| 命令 | 用途 |
| --- | --- |
| `loom build` | 构建全部 Skill |
| `loom build --skill pr-review` | 只构建指定 Skill |
| `loom build --check` | 不写盘，比较现有产物与当前源码 |
| `loom build --check-determinism` | 连续构建两次并比较产物哈希 |

占位符残留和失效的本地文件或锚点链接会阻断构建。字节预算（需显式声明才检查）和未被引用的文档默认只报告，设了 `lint.gate: true` 才按 `failOn` 决定是否阻断。

## 官方包

| 包 | 用途 | 如何使用 |
| --- | --- | --- |
| [@u1in/loom-core](packages/core/README.md) | 提供 `loom` 命令、TypeScript 配置、Skill 构建和插件 API。 | 安装此包即可开始构建。 |
| [@u1in/loom-lint](packages/lint/README.md) | 检查占位符、失效链接、字节预算和未引用的文档，并提供结构化诊断 API。 | Core 构建时默认启用，也可通过 API 独立检查已有产物。 |
| [@u1in/loom-plugin-install-doc](packages/plugin-install-doc/README.md) | 生成通用安装流程 `INSTALL.md`，并把一句话安装指令插进 Skill 已有的 `README.md`，支持配置安装来源和模板。 | Core 默认启用，通过 `installDoc` 配置；需要能从 `baseUrl` 推导或显式提供 `source`。 |
| [@u1in/loom-plugin-prefix](packages/plugin-prefix/README.md) | 在 Skill 正文首个标题后插入预检或公共说明。 | 按需安装，在 `plugins` 中注册 `prefixPlugin()`。 |
| [@u1in/loom-plugin-suffix](packages/plugin-suffix/README.md) | 在 Skill 正文末尾添加汇报要求或收尾步骤。 | 按需安装，在 `plugins` 中注册 `suffixPlugin()`。 |

构建配置和产物示例见 [完整示例项目](examples/demo-repo/README.md)。
