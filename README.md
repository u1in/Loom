<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/loom-logo-dark.svg" />
    <img src="brand/loom-logo-light.svg" width="144" height="144" alt="Loom Logo" />
  </picture>
</p>

<h1 align="center">织机·Loom</h1>

[![npm version](https://img.shields.io/npm/v/%40u1in%2Floom-core?logo=npm)](https://www.npmjs.com/package/@u1in/loom-core)
[![npm downloads](https://img.shields.io/npm/dm/%40u1in%2Floom-core?logo=npm)](https://www.npmjs.com/package/@u1in/loom-core)
[![GitHub stars](https://img.shields.io/github/stars/u1in/loom?logo=github)](https://github.com/u1in/loom/stargazers)
[![GitHub issues](https://img.shields.io/github/issues/u1in/loom)](https://github.com/u1in/loom/issues)
[![MIT License](https://img.shields.io/github/license/u1in/loom)](LICENSE)
[![CI status](https://github.com/u1in/loom/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/u1in/loom/actions/workflows/ci.yml)
[![Node.js 20 or higher](https://img.shields.io/badge/Node.js-%3E%3D20-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)

Loom 把 Markdown 源码构建成可独立安装的 Agent Skills。说明和资源可以在多个 Skill 之间复用，变量按项目替换，产物在分发前统一检查。

## Loom 能做什么

- **复用 Markdown**：把通用步骤原位展开到指定位置，或随 Skill 打包成按需阅读的引用文件。
- **自定义产物**：配置变量、替换规则和元数据，也可以用插件统一添加头尾内容。
- **检查构建结果**：发现未替换的占位符、失效的本地链接、超出预算的内容和未被引用的文档。
- **生成独立 Skill**：把标准的 `SKILL.md`、安装说明和资源打包成可直接交给 `npx skills` 安装的目录。

## 快速开始

需要 Node.js 20 或更高版本和 npm。可以直接用 `npx` 运行 Loom，项目无需添加依赖或创建 `package.json`。

在项目根目录创建 `loom.config.json`。

```json
{
  "variables": { "PROJECT_NAME": "MyProject" },
  "installDoc": false
}
```

将 Skill 源码保存为与配置同级的 `SKILL.source.md` 或 `SKILL.md`。两个文件都存在时，Loom 优先读取 `SKILL.source.md`。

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
npx --yes @u1in/loom-core build
```

默认在配置文件所在目录生成 `skills/pr-review/SKILL.md`。同一源码目录下的 `references/`、脚本和其他资源也会一并复制。

用 `skill-release` 分支分发时，将生成的 `skills/` 发布到该分支。源码和产物可以都叫 `SKILL.md`，由目录和分支区分。

可以直接安装这个本地产物。

```bash
npx skills add ./skills/pr-review
```

准备好发布地址后，把 `installDoc: false` 换成 `baseUrl`（或直接配 `installDoc.source`），构建会在同一目录额外生成 `INSTALL.md`；如果 Skill 自带 `README.md`，构建还会在这份 README 的首个标题后插入一句话安装指令。

## CLI 和配置

`loom build` 会在运行命令的当前目录依次查找 `loom.config.json`、`loom.config.ts`、`loom.config.mts`、`loom.config.js` 和 `loom.config.mjs`，使用找到的第一份配置。配置位于其他目录，或使用自定义文件名时，可以显式指定。

```bash
npx --yes @u1in/loom-core build --config ./authoring/build.json
```

`--config` 的路径相对于当前目录。上例会在 `authoring/` 查找默认 Skill 入口，并在省略 `output` 时写入 `authoring/skills/<name>/SKILL.md`。配置内的相对路径和 `--out` 都以配置文件所在目录为基准。

- 源码在其他目录时，可将 `skillsPath` 设为单个文件路径或 glob。原先依赖自动扫描 `src/skills/` 的项目可显式设置 `"skillsPath": "src/skills/*/SKILL.source.md"`。
- 需要分别指定多个 Skill 的源码目录和入口时，使用 `skills` 列表。可用字段和 JSON 插件写法见 [Core 配置](packages/core/README.md#配置)。

## 复用共享内容

在 Skill 正文中写一条独立的 HTML 注释作为指令，位置由作者决定。注释要独占一个 Markdown 块，不能夹在段落文字里；`src` 相对于 Loom 配置目录，只能指向项目内的 `.md` 文件。

```md
<!-- <import src="./partials/preflight.md" /> -->

<!-- <import src="./partials/windows-wsl.md" when="遇到 Windows 或 WSL 路径问题时" /> -->
```

第一条在原位展开正文。第二条把指南打包到 `references/loom/`，并生成一条带阅读条件的相对链接，供 agent 按需读取；同一个文件被多次引用只打包一份。需要统一添加开场说明或结束步骤时，可分别使用独立的头尾插件。

## 构建与检查

表中的 `loom` 是 CLI 命令名。直接运行时，可将它换成 `npx --yes @u1in/loom-core`。通过 pnpm 安装到项目后，可用 `pnpm exec loom`。

| 命令 | 用途 |
| --- | --- |
| `loom build` | 构建全部 Skill |
| `loom build --config ./build.json` | 使用指定的配置文件 |
| `loom build --skill pr-review` | 只构建指定 Skill |
| `loom build --out ./dist` | 输出到配置文件所在目录的 `dist/skills/` |
| `loom build --check` | 不写盘，比较现有产物与当前源码 |
| `loom build --check-determinism` | 连续构建两次并比较产物哈希 |
| `loom build --publish` | 构建并校验全部 Skill，再把 `skills/` 快照推送到配置的 Git 分支 |

占位符残留和失效的本地文件或锚点链接会阻断构建。字节预算（需显式声明才检查）和未被引用的文档默认只报告，设了 `lint.gate: true` 才按 `failOn` 决定是否阻断。

## 发布到 Git 分支

在 Loom 配置中加入 `"publish": { "remote": "origin", "branch": "skill-release" }`。提交源码并推送到 `origin/main` 后，在干净的工作区运行：

```bash
npx --yes @u1in/loom-core build --publish
```

Loom 在临时 worktree 构建并校验已推送的源码，发布分支只包含这次构建生成的 `skills/`。常规 `loom build` 仍在本地构建。[配置和发布规则](packages/core/README.md#发布到-git-分支)

## 官方包

| 包 | 用途 | 如何使用 |
| --- | --- | --- |
| [@u1in/loom-core](packages/core/README.md) | 提供 `loom` 命令、JSON/JS/TS 配置、Skill 构建和插件 API。 | 直接用 `npx` 运行，或安装到项目。 |
| [@u1in/loom-lint](packages/lint/README.md) | 检查占位符、失效链接、字节预算和未引用的文档，并提供结构化诊断 API。 | Core 构建时默认启用，也可通过 API 独立检查已有产物。 |
| [@u1in/loom-plugin-install-doc](packages/plugin-install-doc/README.md) | 生成通用安装流程 `INSTALL.md`，并把一句话安装指令插进 Skill 已有的 `README.md`，支持配置安装来源和模板。 | Core 默认启用，通过 `installDoc` 配置；需要能从 `baseUrl` 推导或显式提供 `source`。 |
| [@u1in/loom-plugin-check-updates](packages/plugin-check-updates/README.md) | 构建期在产物里写入只读的版本检查脚本，并在入口提示执行前比对上游版本。 | 配置 `baseUrl` 后默认开启，可用 `checkUpdates: false` 关闭。 |
| [@u1in/loom-plugin-environment](packages/plugin-environment/README.md) | 在入口插入环境探测指引，涵盖系统、发行版、shell 与路径根。 | 默认开启，可用 `environment: false` 关闭。 |
| [@u1in/loom-plugin-interaction](packages/plugin-interaction/README.md) | 在入口插入交互规则，说明何时提问以及如何等待答复。 | 默认开启，可用 `interaction: false` 关闭。 |
| [@u1in/loom-plugin-prefix](packages/plugin-prefix/README.md) | 在 Skill 正文首个标题后插入预检或公共说明。 | 在 JSON 的 `plugins` 中声明 `prefix`。 |
| [@u1in/loom-plugin-suffix](packages/plugin-suffix/README.md) | 在 Skill 正文末尾添加汇报要求或收尾步骤。 | 在 JSON 的 `plugins` 中声明 `suffix`。 |

构建配置和产物示例见 [完整示例项目](examples/demo-repo/README.md)。
