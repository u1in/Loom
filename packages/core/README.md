# @u1in/loom-core

Loom 的核心包：配置加载与校验、Markdown AST 构建管线、PluginAPI、CLI，以及内置注入和对官方安装文档插件的自动注册。

```bash
pnpm add -D @u1in/loom-core
```

安装后可用 `pnpm exec loom` 调用本地 CLI，也可用 `npx --yes @u1in/loom-core` 直接运行。

## 快速开始

`loom.config.json`：

```json
{
  "variables": { "PROJECT_NAME": "MyProject" },
  "installDoc": false
}
```

```bash
npx --yes @u1in/loom-core build
# ✔ pr-review@1.0.0 → /path/to/project/skills/pr-review
```

`installDoc: false` 关掉了安装文档生成：省略该字段时 Loom 会尝试产出 `INSTALL.md`，而这一步要求能从 `baseUrl` 推导或显式配置 `installDoc.source`，否则构建直接报错。

将源码保存为与配置同级的 `SKILL.md` 或 `SKILL.source.md`。Loom 以 frontmatter 中的 `name` 命名产物目录，`metadata.version` 必须是合法 SemVer：

```markdown
---
name: pr-review
description: Review changes for correctness and regressions.
metadata:
  version: 1.0.0
---

# PR Review

Inspect the changes in {{PROJECT_NAME}}.
```

## CLI

```bash
loom build                      # 构建全部 Skill
loom build --config build.json  # 使用指定配置
loom build --skill pr-review    # 只构建一个
loom build --out ./custom-dist  # 覆盖输出目录
loom build --check              # 只校验现有产物，不写盘
loom build --check-determinism  # 连续构建两次并比较哈希
loom build --publish            # 构建并发布全部 Skill
loom --version
loom --help
```

| 退出码 | 含义 |
|---|---|
| `0` | 成功 |
| `1` | 构建失败（配置、插件、产物校验任一环节） |
| `2` | 参数解析错误 |

`--check-determinism` 会把两次构建分别输出到系统临时目录的两个子目录，比较「相对路径 + 内容哈希」的映射；不一致时报出差异文件列表并以 `1` 退出。该模式会跳过缓存读写，不影响 `.loom-cache`。

## 配置

默认在当前目录按 `loom.config.json`、`loom.config.ts`、`loom.config.mts`、`loom.config.js`、`loom.config.mjs` 的顺序选择第一份配置。用 `--config <path>` 可指定任意受支持的配置文件名，参数相对于当前目录。源码路径、输出目录、`--out` 和其他配置内的相对路径以配置文件所在目录为基准。

| 字段 | 必填 | 说明 |
|---|---|---|
| `skills` | | 显式列出非空 `{ name, source, entry? }[]`，`name` 唯一且匹配 `^[a-z0-9][a-z0-9-]*$` |
| `skillsPath` | | Skill 入口文件路径或 glob，以配置目录为基准，与 `skills` 互斥 |
| `exclude` | | 复制资源时排除的 glob 列表，路径相对于每个 Skill 源码目录 |
| `output` | | 相对于配置文件所在目录，默认 `.`，产物位于 `<output>/skills/<name>/` |
| `publish` | | `{ branch?, commitMessage? }`，供 `build --publish` 使用 |
| `baseUrl` | | 发布地址，用于补全产物链接并推导安装来源，见 [Markdown 链接地址](#markdown-链接地址) |
| `variables` | | 自定义变量，键不可为 `name` / `skill` / `version` |
| `installDoc` | | 默认 `true`，自动注册安装文档插件；`false` 关闭自动注册，也可传配置对象 |
| `environment` | | 默认开启，每个入口插入环境探测指引。可传 `{ skills?, content? }` 或用 `false` 关闭 |
| `interaction` | | 默认开启，每个入口插入交互规则。可传 `{ skills?, content? }` 或用 `false` 关闭 |
| `checkUpdates` | | 配置 `baseUrl` 时默认生成只读更新检查脚本和入口提示。可传[选项对象](../plugin-check-updates/README.md#选项)设置 `source` 等字段，或用 `false` 关闭 |
| `injections.metadata` | | `{ skills?, path, value }[]`，`value` 必须可 JSON 序列化 |
| `lint` | | 默认启用产物检查，可传检查选项或用 `false` 关闭 |
| `plugins` | | JSON 使用[插件声明](#json-插件)，JS/TS 使用 `LoomPlugin` 实例数组 |
| `replacements` | | `{ search, replace, flags?, skills?, files? }[]` |

校验由 zod 完成，根对象与各配置项均为 `strict`——**未知字段直接报错**，配置拼写错误不会静默通过。`defineConfig` 同时支持同步配置、`Promise` 和返回二者的函数（异步配置为实验性能力）。

省略 `skills` 和 `skillsPath` 时，Loom 只检查配置文件所在目录。优先选择 `SKILL.source.md`，缺少该文件时读取 `SKILL.md`，并以 frontmatter 的 `name` 作为 Skill 名。`--config` 指向其他目录时，也按该配置文件所在目录查找。

`skillsPath` 可以指定单个文件（如 `authoring/review/SKILL.md`）或 glob（如 `packages/*/SKILL.md`）。Loom 从匹配文件的 frontmatter 获取 `name`，以文件所在目录作为源码目录。也可用 `skills` 显式列出多个源码目录，`entry` 省略时读取 `SKILL.md`。配置中引用的 Skill 名必须出现在最终列表中。

原先依赖默认扫描 `src/skills/` 的项目可以设置 `"skillsPath": "src/skills/*/SKILL.source.md"`。

`exclude` 的 glob 相对于每个 Skill 源码目录。命中的资源会从产物和源码哈希中排除，适合过滤子包的 `package.json` 和 `**/node_modules/**`。Loom 仍会读取入口文件并生成 `SKILL.md`，插件可通过 `onEmitFiles` 生成文件。

入口与配置同级时，Loom 还会跳过配置文件本身、`.git`、`.loom-cache`、`node_modules` 和目录内的构建输出。使用默认输出时，`skills/` 目录用于存放产物。

`replacements.flags` 可设置为 `g`、`i`、`gi` 或 `ig`；设置后 `search` 按正则表达式解释。未设置时按普通字符串替换。

`injections.metadata` 将 JSON 值按点号路径写入 `metadata.loom.injections`，值原样写入。

### JSON 插件

用 `name` 和 `options` 调用 Loom 自带的插件工厂。可用名称为 `check-updates`、`environment`、`install-doc`、`interaction`、`lint`、`prefix` 和 `suffix`。选项与对应 JS/TS 工厂的入参一致。

显式注册 `check-updates` 时优先使用该实例。`checkUpdates: false` 关闭 Core 的自动注册。

```json
{
  "skillsPath": "authoring/*/SKILL.md",
  "output": "dist",
  "installDoc": false,
  "plugins": [
    { "name": "prefix", "options": { "content": ["先确认项目约定。"] } }
  ]
}
```

自定义插件可用 `{ "module": "./plugins/review.mjs", "export": "review", "options": { "strict": true } }` 引用。模块路径相对于配置文件，也可填写已安装且能从配置目录解析的 npm 包名。省略 `export` 时使用默认导出。导出可以是插件实例，也可以是返回插件实例的同步或异步工厂。工厂接收 `options`，插件实例直接注册。构建会执行这些模块中的代码，请仅引用信任的模块。

## 发布到 Git 分支

设置 `publish` 后，可以用 `loom build --publish` 创建本地发布提交。默认分支为 `skill-release`。

```json
{
  "skillsPath": "src/*/SKILL.source.md",
  "baseUrl": "https://raw.githubusercontent.com/example/project/skill-release/skills/{{name}}/",
  "publish": { "branch": "skill-release", "commitMessage": "chore(release): publish skills" }
}
```

运行前提交改动，确保工作区干净。Loom 从本地 `HEAD` 构建。可用 `--config` 指定仓库内已提交的配置。构建只使用临时 worktree 中的源码，项目自定义插件所需的模块和依赖也必须能从该检出中解析。发布分支需要处于未检出状态。

Loom 在临时目录构建全部 Skill 并运行产物比对，在发布提交中记录源码 SHA。提交标题默认是 `chore(release): publish skills`，可通过 `publish.commitMessage` 设置。快照只包含新产物的 `skills/`，已移除的 Skill 会随快照更新。产物相同则复用现有提交，首次发布会创建本地分支。如果远端已有发布历史，请在发布前将本地发布分支同步到目标远端。

成功后，Loom 会提示你把本地发布分支推送到所选远端。配置过 `publish` 的常规完整构建也会提示如何创建和推送发布提交。

`--publish` 与 `--skill`、`--out`、`--check`、`--check-determinism` 互斥。发布使用独立输出目录，当前分支和本地产物目录由日常构建维护。`baseUrl` 仍用于生成安装地址，需要指向对应发布位置。

## 安装文档

Loom 默认启用官方安装文档插件。它生成 `INSTALL.md` 承载通用安装流程，并在 Skill 已有的 `README.md` 头部插入一句话安装指令（包在语言标注为 `text` 的代码块里，方便直接复制）；没有 README 就跳过，不替作者生成。`installDoc: true` 显式启用，`installDoc: false` 关闭自动注册。也可以安装并从 [@u1in/loom-plugin-install-doc](../plugin-install-doc/README.md) 导入 `installDoc()`：

```ts
import { defineConfig } from '@u1in/loom-core';
import { installDoc } from '@u1in/loom-plugin-install-doc';

export default defineConfig({
  baseUrl: 'https://raw.githubusercontent.com/you/repo/main/skills/{{name}}/',
  plugins: [installDoc({ branch: 'publish/skills' })],
});
```

显式插件优先于自动注册。插件工厂和顶层配置对象共用以下选项：

- `branch` 设置 Skill 发布分支，默认是 `skill-release`。使用自动注册时可写 `installDoc: { branch: 'publish/skills' }`。Loom 从 GitLab 或 GitHub 的 raw `baseUrl` 读取仓库和 Skill 目录，再用该分支生成安装链接。
- `source` 可覆盖推导结果，支持 `{{name}}` 等变量。**推导不出安装来源且没有显式配置 `source` 时，构建直接报错**，一句话指令必须带链接。
- `file` 改 `INSTALL.md` 的文件名，`readme` 改要处理的 README 文件名，都必须是 Skill 根目录下的 `.md` 文件名；`readme: false` 关闭 README 处理。
- `template` 指定 `INSTALL.md` 的模板文件，`text` 直接内联模板，二者互斥。模板支持 `{{name}}`、`{{skill}}`、`{{version}}`、`{{description}}`、`{{source}}` 与 `variables`。未定义变量原样保留并告警。
- `skills` 限定生效范围。

生成的文档与其他 Markdown 一样参与 `baseUrl` 链接补全和 `--check`。`INSTALL.md` 在源码或构建产物已有同名文件时跳过并告警；README 则把带代码块的安装小节插到首个标题之后，不动原有正文，重复构建不会插第二次。两者都在构建写出产物时完成，产物即最终版本，不需要事后脚本再改文件。

## 内容插件：环境探测与交互

环境探测和交互规则默认插入每个 Skill 的入口。可以用选项限定适用范围或替换正文，也可以把对应字段设为 `false`。

```ts
export default defineConfig({
  environment: { skills: ['deploy'] },
  interaction: false,
});
```

| 插件 | 作用 | 正文体量 |
| --- | --- | --- |
| [@u1in/loom-plugin-environment](../plugin-environment/README.md) | 先确认系统、发行版、shell 与路径根，避免在 Windows 侧执行 Linux 命令，或项目在 WSL 却用另一侧做检查 | 约 3.8 KB |
| [@u1in/loom-plugin-interaction](../plugin-interaction/README.md) | 统一提问时机与阻塞语义，超时、取消、弹窗收起都按未答复处理 | 约 1.6 KB |

两者都通过 `prefixPlugin` 插在入口首个标题之后，共享同一插入游标并声明 `priority: 'early'`：先于作者的公共指引插入，文档顺序为交互规则、环境探测、作者内容。它们与安装文档、产物检查一样按插件名去重——配置里已有同名插件时自动注册会跳过。

提供 `baseUrl` 时，默认还会在这两份指引之后插入只读更新检查提示。显式启用 `checkUpdates` 时，需配置 `baseUrl` 或 `checkUpdates.source`。

## 构建管线

每个 Skill 的处理顺序是固定的：

```text
loadConfig（加载配置、发现入口并验证 Skill 列表）
  → validatePlugins
  → 注册内置插件、内容插件与配置中显式声明的插件 → 按档位排序 → 逐个 await plugin.apply(api)
  → onBuildStart
  → for each skill:
      读取入口文件（\r\n / \r 规范化为 \n）→ 解析 AST + frontmatter
      校验 name 与 metadata.version
      onSkillStart
      [transforms，before-replace，按档位与数组顺序]
      原位展开 import 指令，收集按需引用
      applyReplacements（含变量插值）
      [transforms，after-replace]
      [metadata transforms] → 每次执行后校验保留字段
      YAML 回写（lineWidth: 0，sortMapEntries: false）→ 序列化 Markdown
      复制资源文件及按需引用（文本执行替换，二进制直接复制，保留权限位）
      onEmitFiles（默认安装文档插件在此发射 INSTALL.md）
      baseUrl 链接补全
      onArtifact 与产物检查（LOOM101–104，阻断性诊断在此中断构建）
      --check 比较哈希 / 否则写入 .<name>.tmp 后整体替换
      onSkillEnd
  → onBuildEnd
```

几个容易踩的细节：

- **`prefixPlugin()` 把内容插在正文首个标题之后**。无标题时紧跟 frontmatter。`suffixPlugin()` 把内容插到正文末尾。
- **替换只作用于 `text` / `inlineCode` / `code` 节点**与文本资源，不碰 `html` 节点；`files` 用 picomatch 匹配 Skill 内的相对路径（含点文件），文本资源的匹配路径是它在 Skill 目录下的相对路径。
- **`replace` 的值也会做变量插值**，但不会被后续规则再次替换。
- **未定义的 `{{VAR}}` 原样保留并告警**，不阻断构建。
- **`after-replace` 阶段注入的内容不参与替换**，适合写入必须逐字保留的文本。
- **资源写入先落到 `.tmp`**，替换前将旧目录移到备份位置，若新目录重命名失败则尝试恢复旧目录。切换期间目标路径可能短暂不存在，进程意外中断时可能留下备份目录。

## 变量插值

内置变量：`version`（当前 Skill 版本）、`name` 与 `skill`（Skill 名，二者等价）。自定义变量来自 `variables`。

语法为 `{{变量名}}`，区分大小写，变量名需匹配 `^[A-Za-z_][A-Za-z0-9_]*$`。插值发生在公共说明、头尾注入、正文文本节点、`replace` 的替换值，以及文本资源中。

## 保留字段

插件执行完 metadata transform 后，Loom 会校验 `name` 和 `metadata.version`。`injections.metadata[].path` 禁用 `name`、`version`、`__proto__`、`constructor` 和 `prototype` 路径段。

## 程序化 API

```ts
import { build, hashFiles, loadConfig, defineConfig, validatePlugins } from '@u1in/loom-core';

const config = await loadConfig();          // 返回已解析 Skill 列表的 LoadedConfig
await build(config, { skill: 'pr-review' });

const hashes = await hashFiles('dist');     // { 相对路径: sha256 }
```

用 `loadConfig(cwd, configPath)` 加载指定配置文件，`configPath` 相对于 `cwd`。

`build(config, options)` 的选项：

| 选项 | 说明 |
|---|---|
| `skill` | 只构建指定 Skill，未匹配到时报错 |
| `out` | 覆盖输出目录（相对 `config.rootDir`） |
| `check` | 只校验现有产物，与期望哈希不一致时抛错 |
| `checkDeterminism` | 连续构建两次到临时目录并比较 |
| `reloadConfig` | 配合确定性检查使用，每次构建前重新加载配置 |
| `skipCache` | 跳过 `.loom-cache` 的读取与写入 |

也可以从子路径导入：`@u1in/loom-core/config`（`defineConfig`、`loadConfig`）与 `@u1in/loom-core/plugin`（`validatePlugins` 与插件相关类型）。

## PluginAPI

```ts
import type { LoomPlugin } from '@u1in/loom-core';

const plugin: LoomPlugin = {
  name: 'my-plugin',
  priority: 'early',                                            // 省略时为 normal
  apply: (api) => {
    api.addTransform((tree, ctx) => tree);                      // 默认 before-replace
    api.addTransform((tree) => tree, { phase: 'after-replace' });
    api.addMetadataTransform((frontmatter, ctx) => frontmatter); // 拿到完整 frontmatter
    api.onEmitFiles((ctx) => ctx.emit('scripts/check.js', '...'));
    api.onBuildStart((ctx) => {});
    api.onSkillStart((ctx) => {});
    api.onSkillEnd((ctx) => {});
    api.onBuildEnd((ctx) => {});
  },
};
```

约束：

- `apply()` 只调用一次，插件应在此完成全部注册；抛错时错误信息带上插件名。
- 四个生命周期钩子事件式执行，按注册顺序串行 `await`，没有环绕语义；`onBuildEnd` 在构建失败时不执行。
- `emit()` 的路径必须是 Skill 内相对路径，绝对路径、盘符、含 `..` 的路径直接失败。
- 变换应为纯函数，除 `ctx.env` 的环境快照外不读取其他外部状态。
- 第三方插件无沙箱，运行在本机进程内。

### 插件顺序

`priority` 取 `early`、`normal`、`late` 三档，省略为 `normal`。排序只决定 `apply()` 的先后，各钩子仍按注册顺序串行，所以它等价于「所有钩子数组里的先后」。

| 规则 | 说明 |
| --- | --- |
| 内置优先 | 安装文档与产物检查两个内置插件恒排在自定义插件之前，与档位无关；要换掉它们得显式注册同名插件。 |
| 内容前置 | 环境探测与交互两个内容插件取 `early` 档，先于作者的公共指引插入，顺序为交互规则、环境探测、作者内容。 |
| 档位表意图 | `early` 先、`late` 后。别用档位表达「我比某个插件更早」这种点对点关系。 |
| 同档看数组 | 同一档内按 `plugins` 数组顺序执行，这是唯一的微调手段。 |
| 注入最先 | `injections.metadata` 的变换在插件之前就位，不受档位影响。 |

插入位置有两条不同的机制，混用时顺序会出乎意料：

- **`prefixPlugin()` 及其派生插件共享一个插入游标**，按执行顺序向后追加：先执行的排在文档前面，后执行的紧接其后。环境探测、交互都走这条路。
- **直接调用 `addTransform` 把段落插到首个标题后的插件不受游标约束**，它会占住游标起点、把已有内容整体推下去。`check-updates` 就属于这一类，因此它声明 `early`：先插入，随后被三份指引顶到它们下方。

`<import>` 展开的公共指引在 `before-replace` 变换之后才展开，且展开位置在首个标题附近，因此无法靠档位让内容排到导入段落之后；需要这个顺序时，把公共指引写成插件注入而不是 `import`。

`TransformContext` 提供 `skillName`、`version`、`variables`、`config`、`logger` 和 `interpolate(text)`；`SkillContext` 的 `tree` / `metadata` 是实时 getter，指向当前构建状态。`EmitContext` 提供完成 metadata transform 后的 `metadata`、插值后的 `baseUrl`、`interpolate(text)` 和 `hasOutputFile(path)`。

### 插件类型与分发

`@u1in/loom-core` 和 `@u1in/loom-core/plugin` 导出 `LoomPlugin`、`PluginPriority`、`PluginAPI`、`Transform`、`MetadataTransform`、`BuildContext`、`TransformContext`、`SkillContext`、`EmitContext` 与 `BuildEnv`。钩子可异步执行，按注册顺序串行调用。

独立插件可以只声明它所需的结构化插件接口。若直接导入 Core，则用兼容版本范围声明 `peerDependencies`，并在 workspace 中声明 Core 开发依赖。可通过核心的 `build()` 在临时项目里测试插件。 [自定义插件示例](../../examples/demo-repo/README.md)

## 错误与告警

| 场景 | 行为 |
|---|---|
| 找不到配置文件 | 失败，退出码 1 |
| 配置加载或校验失败 | 失败，错误含文件路径 / 字段路径 |
| 插件形状非法 | `validatePlugins` 抛错 |
| 插件 `priority` 不是 `early` / `normal` / `late` | `validatePlugins` 抛错，提示可选值与插件名 |
| 插件 `apply` / transform / 钩子抛错 | 失败，错误含插件名、Skill 名与阶段 |
| 插件修改保留字段 | 失败，提示被修改字段 |
| `metadata.version` 非法 | 失败 |
| 推导不出安装来源且没有 `installDoc.source` | 失败，提示配置 `source` 或关闭 `installDoc` |
| 产物 Markdown 相对链接断开 | 失败，报出文件与链接 |
| 源码变化但版本未变 | **仅告警**，退出码仍为 0 |
| 未定义变量 | 仅告警，占位符原样保留 |

这里的“源码变化”由 `.loom-cache/<skill>.json` 记录的源码哈希判断，缓存只用于这条告警，不参与增量构建。

## 确定性

相同源码、相同配置、相同 Loom 版本，产物逐字节一致。实现手段：不写时间戳与随机值、不保留 mtime、所有 glob 结果按路径排序、文本换行统一为 `\n`、`remark-stringify` 固定 `bullet: '-'` / `emphasis: '*'` / `fences: true`、`yaml.stringify` 固定 `lineWidth: 0` 与 `sortMapEntries: false`、替换与变换顺序写死、写入采用临时目录、备份和失败回滚。

确定性只覆盖核心与内置能力；配置里的随机值、时间戳，以及会读取环境的插件都可能破坏它，请用 `loom build --check-determinism` 在 CI 中兜底。

### 在正文中引入共享 Markdown

在希望出现正文或链接的位置写下一条独立的 Markdown 注释。`src` 相对于 Loom 配置文件目录，指向项目内的 `.md` 文件。

```md
## 执行前

<!-- <import src="./partials/preflight.md" /> -->

<!-- <import src="./partials/windows-wsl.md" when="遇到 Windows 或 WSL 路径问题时" /> -->
```

只有 `src` 时，Loom 在原位展开 Markdown 正文。带 `when` 时，Loom 把文件随当前 Skill 打包到 `references/loom/windows-wsl.md`，在原位生成下列链接。链接使用文件的第一个一级标题，缺少一级标题时使用文件名。

```md
遇到 Windows 或 WSL 路径问题时，阅读 [Windows / WSL 排查指南](references/loom/windows-wsl.md)。
```

`when` 是给 agent 的阅读条件。同一个 Skill 多次引用同一文件时只打包一份。按需文件的相对链接按 `SKILL.md` 所在目录编写，Loom 会随文件位置调整链接。生成的本地链接在配置 `baseUrl` 时也保持相对。代码块中的指令示例保留原样。导入文件可以包含普通 Markdown 和相对链接，当前版本只从入口展开 import 指令。

### 固定头尾注入

可以按需安装两个独立插件：

```bash
pnpm add -D @u1in/loom-plugin-prefix @u1in/loom-plugin-suffix
```

```ts
import { prefixPlugin } from '@u1in/loom-plugin-prefix';
import { suffixPlugin } from '@u1in/loom-plugin-suffix';

plugins: [
  prefixPlugin({
    skills: ['pr-review'],
    content: [{ file: 'partials/preflight.md' }, '请先确认当前仓库。'],
  }),
  suffixPlugin({
    skills: ['pr-review'],
    content: ['完成后汇报结果。', { file: 'partials/footer.md' }],
  }),
],
```

`content` 按数组顺序插入，可混用字符串和 `{ file }`。文件路径相对配置目录，内容参与插值和替换。`skills` 指定整组内容的适用范围，省略时作用于本次构建的所有 Skill。

`prefixPlugin()` 默认保留内容的标题级别。文件项可用 `headingShift` 显式指定 0 到 5 的偏移量，例如 `{ file: 'partials/preflight.md', headingShift: 1 }` 把文件里的一级标题调整为二级。偏移后超出六级会导致构建失败。

### 自定义源码入口

每个 Skill 可使用 `entry` 指定源码目录内的 Markdown 文件名：

```ts
skills: [{ name: 'demo', source: 'src/skills/demo', entry: 'SKILL.source.md' }],
```

省略时读取 `SKILL.md`。入口文件不直接复制到产物，Loom 将处理后的内容写成标准的 `SKILL.md`。文件名不允许包含目录或路径穿越。

### Markdown 链接地址

设置 `baseUrl` 后，Skill 产物中 Markdown 文件的相对链接、图片和引用链接会解析为绝对地址：

```ts
baseUrl: 'https://docs.test/skills/{{name}}/',
```

`baseUrl` 是每个 Skill 发布目录的 HTTP(S) 地址，可使用 `{{name}}` 等变量。子目录中的 Markdown 链接相对于该文件解析，查询参数和章节锚点保留。仅含 `#锚点` 的链接、带协议的地址以及以 `//` 开头的地址保持原样。根路径链接按网站根目录解析。未设置时保留原链接并继续检查本地相对链接。

链接转为绝对地址后，访问引用内容需要访问对应网站，包括链接到随 Skill 分发资源的情况。

## 产物检查

官方检查默认注册。检查发生在所有 `onEmitFiles`、`baseUrl` 改写和保留字段校验完成之后，在写盘或 `--check` 比对前执行。

```ts
lint: {
  gate: true,
  failOn: 'error',
  budget: { entry: 16384, reference: 15360, total: 47104 },
  checks: { LOOM103: 'off' },
  allowPlaceholder: ['{{sample}}'],
},
```

预算按最终 Markdown 的字节数计算，未声明的档位不检查；`reference` 档位只看最大的那份引用文档，`total` 累计所有 Markdown 文件。Skill frontmatter 中的 `metadata.loom.budget` 可按档位覆盖全局预算。默认 `gate: false`，`gate: true` 时达到 `failOn` 的诊断会失败。官方 `LOOM101` 和 `LOOM104` 始终以 error 阻断构建。用 `<!-- loom-lint-ignore LOOM101 -->` 可豁免紧随的一行。

`lint: false` 可取消自动注册，显式注册同名插件 `loom:checks` 可以接管。自定义插件可用 `api.onArtifact(({ files, report }) => { … })` 读取最终文件快照并报告结构化诊断。`api.report()` 也能在其他生命周期中报告诊断。插件报告使用项目的 `gate` 和 `failOn`。调用 `build()` 时可用 `onDiagnostics` 收集排序后的结构化结果。[诊断码与 API](../lint/README.md)
