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

把 Markdown 源码编织成可独立安装的 Agent Skills：说明和资源在多份 Skill 之间复用，变量按项目替换，产物在分发前统一检查。

## 一、特性

- **一份源码，多处复用**：`<import>` 指令把公共 Markdown 原位展开，或随 Skill 打包成按需阅读的引用文件；同一文件多次引用只打包一份。
- **产物可定制**：变量插值、字符串替换、metadata 注入，加上头尾注入与自定义插件，产物结构由配置决定。
- **构建即检查**：占位符残留、失效的相对链接与锚点会阻断构建；字节预算和未被引用的文档按配置报告或阻断。
- **发布内容自动生成**：配置 `baseUrl` 后自动产出 `INSTALL.md`、更新检查脚本，并把一句话安装指令写进 Skill 的 `README.md`；环境探测和交互规则默认注入每个入口。`--publish` 再把 `skills/` 快照提交到发布分支。
- **确定性构建**：相同源码、配置与版本，产物逐字节一致，`--check` 和 `--check-determinism` 可直接进 CI。
- **扩展点清晰**：插件 API 覆盖 AST 变换、metadata、产物发射与诊断，官方插件都在同一套 API 上实现。

## 二、快速开始

需要 Node.js 20 或更高版本。两个例子用的是同一份 `git-commit` 技能——也就是 [examples](examples/README.md) 里那份，差别只在文件放在哪儿、配了什么。例子里的技能没声明 `metadata.loom.budget`，examples 那份声明了，用来演示入口预算诊断。字段含义见「三、配置」，构建与产物见「四、构建」，发布流程见「五、发布」。

### 1. CLI 方式：最简

用 `npx` 直接运行，项目不需要安装依赖，也不需要配置文件。在运行命令的目录里创建 `SKILL.md` 即可；也可以用 `SKILL.source.md`，两个文件都存在时优先读取它。公共段落用 `<import>` 复用，`src` 相对于配置文件所在目录解析，没有配置文件时就是当前目录。

`git-commit/SKILL.md`
```md
---
name: git-commit
description: 根据暂存区改动生成符合 Conventional Commits 的提交信息。
metadata:
  version: 0.1.0
---

# Git Commit

## 何时使用

暂存区已有改动但还没有提交信息，或用户说「帮我写个 commit」时。

## 步骤

1. `git diff --cached --stat` 看范围，`git diff --cached` 看具体改动。
2. 归纳改动的意图，选类型：`feat` / `fix` / `refactor` / `docs` / `build` / `test` / `chore`。
3. 标题 72 字符内、动词开头；需要解释动机时再写正文。

<!-- <import src="./partials/commit-format.md" /> -->

## 输出

只给提交信息本身，放在代码块里，不解释、不凑条目。

破坏性变更在类型后加 `!`，正文补一段 `BREAKING CHANGE:` 和迁移方式。

<!-- <import src="./partials/rewrite-history.md" when="已推送的历史需要改写，或分支与远端分叉时" /> -->
```

`git-commit/partials/commit-format.md`
````md
## 提交信息格式

标题一行，`类型(范围): 描述`，范围可省略：

```text
feat(parser): 支持行内 import
fix: 修正空指针
```

正文写动机和影响，不复述 diff 里已有的内容。
````

`git-commit/partials/rewrite-history.md`
```md
# 改写历史前的确认

- 只改还没推送的提交，已经推送的用 `git revert` 再提一次。
- 必须改写时先 `git branch backup`，改完确认没问题再删。
- 改写后即使还没推送，也通知协作者，避免他们基于旧提交继续改。
```

```bash
cd git-commit
npx --yes @u1in/loom-core build
```

两条 `<import>` 是公共 Markdown 的两种用法：只写 `src` 的把文件原位展开进入口，展开内容计入入口体积；带 `when` 的不展开，只在入口留一句话和链接，文件随产物打包到 `references/loom/`，`when` 的文案就是给 agent 的阅读条件。同一个文件被多处引用只打包一份，代码块里的指令示例保持原样，导入文件里不能再写 `<import>`。

产物写在 `skills/git-commit/`，可以直接安装这份产物：

```bash
npx skills add ./skills/git-commit
```

源码目录会被整体复制，所以 `partials/` 也进了产物。下一节把技能放进 `src/skills/`、共享 Markdown 留在项目根，产物里就只剩实际用到的文件。

### 2. npm 方式：完整配置

安装到项目，用一份完整的 `loom.config.js` 演示全部字段，并带一个自定义插件。源码还是上面那份技能，按 `skillsPath` 的约定放在 `src/skills/git-commit/SKILL.source.md`，文件名用 `.source.md` 以便和产物里的 `SKILL.md` 区分；`partials/` 留在项目根，两条 `<import>` 一个字都不用改。

```bash
npm install -D @u1in/loom-core @u1in/loom-plugin-prefix
npm pkg set scripts.build="loom build"
```

`loom.config.js`
```js
import { prefixPlugin } from '@u1in/loom-plugin-prefix';

// 自定义插件：给每个 Skill 末尾追加团队统一的复查项
const commitChecklist = {
  name: 'commit-checklist',
  priority: 'late',
  apply: (api) => {
    api.addTransform((tree) => {
      tree.children.push(
        { type: 'heading', depth: 2, children: [{ type: 'text', value: '团队检查项' }] },
        {
          type: 'paragraph',
          children: [
            {
              type: 'text',
              value: '依赖升级有没有说明原因、接口改动有没有同步调用方、破坏性变更有没有写迁移方式。',
            },
          ],
        },
      );
      return tree;
    });
  },
};

export default {
  skillsPath: 'src/skills/*/SKILL.source.md',
  exclude: ['**/node_modules/**'],
  output: 'dist',
  baseUrl: 'https://raw.githubusercontent.com/you/repo/skill-release/skills/{{name}}/',
  publish: { branch: 'skill-release', commitMessage: 'chore(release): publish skills' },
  variables: { PROJECT_NAME: 'MyProject' },
  installDoc: { branch: 'skill-release', readme: 'README.md' },
  environment: { skills: ['git-commit'] },
  interaction: { skills: ['git-commit'] },
  checkUpdates: { ttlHours: 24, timeoutMs: 3000 },
  lint: {
    gate: true,
    failOn: 'error',
    budget: { entry: 16384, reference: 15360, total: 47104 },
    checks: { LOOM103: 'warn' },
    allowPlaceholder: ['{{sample}}'],
  },
  injections: {
    metadata: [{ skills: ['git-commit'], path: 'category', value: 'git' }],
  },
  replacements: [
    { search: 'TODO', replace: '{{PROJECT_NAME}}', skills: ['git-commit'], files: ['**/*.md'] },
  ],
  plugins: [
    prefixPlugin({ content: ['{{PROJECT_NAME}} 的提交约定：只提交本次改动，不夹带无关修改。'] }),
    commitChecklist,
  ],
};
```

`loom.config.js` 用 `export default` 导出配置，由 jiti 转译，项目不需要声明 `type: "module"`。

自定义插件的写法要点：

- `name` 用于去重和报错定位，`priority` 取 `early` / `normal` / `late`，决定 `apply()` 的执行先后。
- `apply(api)` 里注册钩子。`addTransform` 改 AST，默认在替换前执行，传 `{ phase: 'after-replace' }` 可拿到替换后的正文；`onEmitFiles` 往产物里发文件；`onArtifact` 读最终文件快照并 `report` 诊断。
- 执行顺序：先按 `priority` 分档（`early` → `normal` → `late`），同档内按 `plugins` 数组顺序串行执行。

这份配置对 CLI 方式同样有效：把它放进项目根目录，`npx --yes @u1in/loom-core build` 读的就是它。

产物在 `dist/skills/git-commit/`。`variables` 和 `replacements` 作用在正文上：`prefixPlugin` 注入的那句里的 `{{PROJECT_NAME}}` 换成 `MyProject`，`metadata.loom.injections.category` 出现在产物 frontmatter 里；这份技能的正文里没有 `TODO`，那条替换规则不会改动任何文件，想验证它就在正文里写一个。`<import>` 与 `prefixPlugin` 的 `file` 都相对项目根解析，所以共享 Markdown 放在 `partials/` 而不是技能目录里，也就不必担心被源码目录整体复制进产物。

## 三、配置

### 1. 配置文件查找

`loom` 在当前目录按 `loom.config.json`、`.ts`、`.mts`、`.js`、`.mjs` 的顺序取第一份配置，用 `--config <path>` 可以指定别的文件；没有配置文件时取当前目录并使用默认配置。项目根目录取配置文件所在目录，配置内的相对路径、`--out` 和产物位置都相对它。

### 2. 字段说明

下表说明各字段的含义与默认值：

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `skills` / `skillsPath` | 读取项目根目录的 `SKILL.source.md`，其次 `SKILL.md` | 二者互斥；`skillsPath` 支持单文件或 glob |
| `output` | `.` | 产物位于 `<output>/skills/<name>/` |
| `exclude` | 空 | 复制资源时排除的 glob，相对于每个 Skill 源码目录 |
| `baseUrl` | 无 | 发布地址；设置后改写产物中的相对链接，并作为安装来源与更新检查来源 |
| `publish` | 分支 `skill-release`，提交标题 `chore(release): publish skills` | 可选，用 `branch` 和 `commitMessage` 覆盖发布默认值 |
| `variables` | 空 | 自定义变量，保留字 `name`、`skill`、`version` |
| `installDoc` | 配置 `baseUrl` 时开启 | 生成 `INSTALL.md` 并处理 Skill 的 `README.md`，也可用选项对象指定 `source` |
| `environment` | **开启** | 每个入口插入环境探测指引，约 3.8 KB |
| `interaction` | **开启** | 每个入口插入交互规则，约 1.6 KB |
| `checkUpdates` | 配置 `baseUrl` 时 **开启** | 写入只读更新检查脚本与入口提示 |
| `lint` | **开启**；`gate` 默认 `false` | 产物检查；`gate: true` 时按 `failOn` 决定是否阻断 |
| `injections.metadata` | 空 | `{ skills?, path, value }[]`，写入 `metadata.loom.injections` |
| `replacements` | 空 | `{ search, replace, flags?, skills?, files? }[]`，`flags` 为 `g` / `i` / `gi` / `ig` 时按正则解释 |
| `plugins` | 空 | JSON 用 `{ name, options }` 或 `{ module, export?, options? }`；JS/TS 用插件实例 |

配置是 `strict` 校验：**未知字段直接报错**，拼错的选项不会静默忽略。字段细节与发布规则见 [Core 配置](packages/core/README.md#配置)，`<import>` 的写法见 [在正文中引入共享 Markdown](packages/core/README.md#在正文中引入共享-markdown)。

`skillsPath` 的每个匹配文件算一个 Skill，以文件所在目录为源码目录，产物目录名取 frontmatter 的 `name`。它与 `skills` 互斥，需要显式指定源码目录和入口时改用列表：

```json
"skills": [{ "name": "git-commit", "source": "src/skills/git-commit", "entry": "SKILL.source.md" }]
```

`plugins` 里的 `prefix`、`suffix`、`install-doc`、`check-updates` 等是固定的官方插件名，也可以用 `{ "module": "./plugins/checklist.mjs", "export": "checklist" }` 引用自定义模块。显式注册的插件优先于自动注册，同名插件不会再自动加一份。上面的 `loom.config.js` 就是直接写插件实例；换成 `loom.config.ts` 时再用 `defineConfig` 包一层，可以拿到完整的类型检查。

### 3. 默认打开的设置

| 设置 | 默认行为 | 关闭方式 |
| --- | --- | --- |
| `installDoc` | 配置 `baseUrl` 时生成 `INSTALL.md`，并在 Skill 已有 `README.md` 的首个标题后插入安装指令 | `"installDoc": false` |
| `environment` | 在入口标题后插入环境探测指引（系统、发行版、shell、路径根） | `"environment": false` |
| `interaction` | 在入口标题后插入交互规则（何时提问、如何等待答复） | `"interaction": false` |
| `checkUpdates` | 仅在配置了 `baseUrl` 时开启，写入 `scripts/check-updates.mjs` 与执行前提示 | `"checkUpdates": false` |
| `lint` | 写盘前检查产物：`LOOM101` 占位符残留、`LOOM104` 链接失效始终阻断 | `"lint": false` |

`installDoc` 和 `checkUpdates` 都依赖发布地址：没有 `baseUrl` 时两者整体跳过，既不生成 `INSTALL.md`，也不写更新检查脚本，构建照常成功。准备发布时把 GitHub 或 GitLab 的 raw 地址配成 `baseUrl`，或用 `installDoc.source` 直接给出安装链接。

`environment` 和 `interaction` 会占掉入口约 5.4 KB，声明入口字节预算时要把它算进去。注入顺序固定为交互规则、环境探测、作者内容，再往后是更新检查提示。

## 四、构建

配置就位后，两种方式跑的是同一个构建：

```bash
npx --yes @u1in/loom-core build   # 零安装
npm run build                     # 已安装到项目
```

产物写到 `<output>/skills/<name>/`，上面示例里落在 `dist/skills/git-commit/`，含 `SKILL.md`、`INSTALL.md`、改写为绝对地址的链接、按需引用的 `references/loom/rewrite-history.md`，以及 `scripts/check-updates.mjs`。源码目录里的 `references/`、脚本和其他资源会一并复制。

常用参数如下，完整列表见「六、CLI 命令」：

- `--check`：不写盘，比较现有产物与当前源码，适合放进 CI
- `--check-determinism`：连续构建两次并比对哈希，兜住不确定性
- `--skill git-commit`：只构建指定的 Skill
- `--out ./dist`：临时覆盖输出目录

需要把构建嵌进自己的脚本时，直接调 API：

```ts
import { build, loadConfig } from '@u1in/loom-core';

await build(await loadConfig(), { check: true });
```

`build()` 还接受 `skill`、`out`、`checkDeterminism`、`reloadConfig`、`skipCache`。完整签名见 [Core 程序化 API](packages/core/README.md#程序化-api)。

## 五、发布

`publish` 是 Loom 的分发通道：它把构建产物提交进一个专门的 Git 分支，安装方拿一个分支地址就能取到全部 Skill，产物不混进源码历史，也不用另外找托管。

第 2 步的配置示例里，`publish` 配置块可省略，也可以只覆盖其中一个字段。

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `branch` | `skill-release` | 发布分支名，产物快照提交到这里 |
| `commitMessage` | `chore(release): publish skills` | 发布提交的标题 |

`--publish` 也支持省略配置文件，按普通构建的默认规则查找当前目录里的 Skill 入口。提交源码后，在干净的工作区运行：

CLI 方式：

```bash
npx --yes @u1in/loom-core build --publish
```

npm 方式：

```bash
npm pkg set scripts.release="loom build --publish"
npm run release
```

脚本别命名成 `publish`，那个名字和 npm 自己的生命周期重名，容易和执行 `npm publish` 混在一起。

一次 `--publish` 会完成四步：

1. 从本地 `HEAD` 拉一个临时 worktree，构建全部 Skill，再用 `--check` 校验一遍，产物对不上就中止；
2. 只把 `skills/` 快照写进发布提交，源码、配置和 `dist/` 都不进这个分支；
3. 快照与分支上次一致时直接报 up to date，不产生空提交；否则以旧提交为父节点新建提交，正文记录构建用的源码 SHA；
4. 更新本地分支并提示推送，推送由你完成：`git push origin skill-release`。

发布的约束：工作区必须干净（未跟踪文件也算）、发布分支不能在任何 worktree 里被检出、`--publish` 不能与 `--skill`、`--out`、`--check`、`--check-determinism` 同时使用。日常 `loom build` 在配置了 `publish` 时会顺便提示这条命令。

发布后记得让 `baseUrl` 指向这个分支上的 `skills/<name>/`，安装指令和文档链接才会落到实际产物上。

## 六、CLI 命令

| 命令 | 用途 |
| --- | --- |
| `loom build` | 构建全部 Skill |
| `loom build --config ./build.json` | 使用指定的配置文件 |
| `loom build --skill git-commit` | 只构建指定 Skill |
| `loom build --out ./dist` | 输出到项目根目录的 `dist/skills/` |
| `loom build --check` | 不写盘，比较现有产物与当前源码 |
| `loom build --check-determinism` | 连续构建两次并比较产物哈希 |
| `loom build --publish` | 构建并校验，再把 `skills/` 快照提交到本地 Git 分支 |

直接运行时把 `loom` 换成 `npx --yes @u1in/loom-core`；安装到项目后用 `npm exec loom` 或 `pnpm exec loom`。退出码：`0` 成功，`1` 构建失败，`2` 参数解析错误。

## 七、官方插件

Core 默认注册产物检查、环境探测和交互插件。有 `baseUrl` 时，也会注册安装文档和更新检查插件。

| 包 | 用途 | 启用方式 |
| --- | --- | --- |
| [@u1in/loom-core](packages/core/README.md) | `loom` 命令、配置加载、Markdown 构建管线、PluginAPI | 安装或直接 `npx` |
| [@u1in/loom-lint](packages/lint/README.md) | 占位符、字节预算、孤儿文档和链接锚点检查，含结构化诊断 API | 构建时默认启用；`lint: false` 关闭 |
| [@u1in/loom-plugin-install-doc](packages/plugin-install-doc/README.md) | 生成 `INSTALL.md`，并往 Skill 的 `README.md` 插入一句话安装指令 | 有 `baseUrl` 时自动启用，也可设置 `installDoc.source` |
| [@u1in/loom-plugin-environment](packages/plugin-environment/README.md) | 入口插入环境探测指引，挡住 Windows / WSL 错位 | 默认启用，`environment: false` 关闭 |
| [@u1in/loom-plugin-interaction](packages/plugin-interaction/README.md) | 入口插入交互规则，统一提问时机与阻塞语义 | 默认启用，`interaction: false` 关闭 |
| [@u1in/loom-plugin-check-updates](packages/plugin-check-updates/README.md) | 写入只读更新检查脚本，产物执行前比对上游版本 | 配置 `baseUrl` 时默认开启，`checkUpdates: false` 关闭 |
| [@u1in/loom-plugin-prefix](packages/plugin-prefix/README.md) | 在首个标题后插入预检或公共说明 | `plugins` 中声明 `prefix` |
| [@u1in/loom-plugin-suffix](packages/plugin-suffix/README.md) | 在正文末尾追加汇报要求或收尾步骤 | `plugins` 中声明 `suffix` |

插件的执行档位（`early` / `normal` / `late`）和插入顺序规则见 [插件顺序](packages/core/README.md#插件顺序)。完整可运行示例见 [examples](examples/README.md)。

## 八、注意事项

- **`baseUrl` 是发布后的目录地址**：用 `--publish` 时快照只有 `skills/`，写 `.../skills/{{name}}/`；直接发布 `dist` 目录则写 `.../dist/skills/{{name}}/`。写错不会报错，但安装指令和文档链接会指向 404。
- **安装来源只能从 GitHub / GitLab 的 raw 地址推导**：自定义域名或自建 Git 服务的 `baseUrl` 推导不出安装链接，构建会报错并提示配置 `installDoc.source`。想彻底不生成安装文档就设 `"installDoc": false`。
- **占位符残留会阻断构建**：未定义的 `{{VAR}}` 只告警并原样保留，但最终产物里剩余的占位符会触发 `LOOM101`。
- **`--publish` 要求干净工作区**：从本地 `HEAD` 构建，发布分支需处于未检出状态，且不能与 `--skill`、`--out`、`--check`、`--check-determinism` 同时使用。
- **源码目录会被整个复制**：与入口同级、未命中 `exclude` 的文件（`README.md`、`package.json`、脚本等）都会进产物。把 `SKILL.md` 放进独立目录，或用 `exclude` 过滤掉开发文件。共享 Markdown 放在技能目录外，就不会被带上。
- **`<import>` 只能指向项目内**：`src` 必须是项目相对的 `.md` 路径，绝对路径、盘符、`..` 越出项目根都直接报错；指令要单独成段，导入文件里也不能再写 `<import>`，要多段公共内容就在入口各写一条。
- **不要手改产物**：`skills/` 由构建生成，改动会被下一次构建覆盖，`--check` 也会判为过期。
- **源码变化但版本未变只告警**：该判断依赖 `.loom-cache/`，缓存不参与增量构建。
- **插件无沙箱**：自定义插件运行在本机进程内，只引入可信模块。
- **JSON 配置不能写注释**：需要注释、函数或插件实例时改用 `loom.config.js`，要类型检查再换成 `loom.config.ts`。

## 九、贡献

```bash
pnpm install          # Node.js 20+，包管理器为 pnpm 9
pnpm build            # 构建 packages/*
pnpm check            # eslint + prettier + typecheck
pnpm test             # 全部包的 vitest
pnpm --filter examples build     # 重新生成示例产物
```

- 版本用 Changesets 管理：改动完成后执行 `pnpm changeset`，发布走 `pnpm version-packages` 与 `pnpm release`。
- 所有包在开发阶段保持 `0.x`，不为任何包选择 major 升级。
- 修改功能、配置项、CLI 参数或产物结构后，同步根 `README.md`、`packages/*/README.md` 与 `examples/*/README.md`，示例要能照抄运行。
- 涉及 UI 或文档插图时先读 [品牌规范](brand/BRAND_GUIDELINES.md)，并按其中的审查清单逐项核对。
- 更细的约定见 [AGENTS.md](AGENTS.md)，目标与设计取舍见 [ROADMAP.md](ROADMAP.md) 和 [SPEC.md](SPEC.md)。

问题与建议走 [GitHub Issues](https://github.com/u1in/loom/issues)。

## 十、协议与版本

- 许可证：[MIT](LICENSE)，Copyright (c) 2026 u1in。
- 版本：所有包处于 `0.x` 开发阶段，遵循 SemVer 的 0.x 语义，`1.0.0` 之前不承诺 API 稳定；破坏性变更会在 [CHANGELOG](CHANGELOG.md) 中说明。
- 运行时：Node.js 20 或更高版本，CI 覆盖 Node 20 / 22 / 24。
