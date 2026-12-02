# Changelog

## 0.14.1

- `loom build --publish` 支持省略 `publish` 配置块或整个配置文件，默认将 Skill 产物提交到本地 `skill-release` 分支。可通过 `branch` 和 `commitMessage` 覆盖默认值。

## 0.14.0

- `loom build` 支持无配置构建。Loom 从当前目录读取 `SKILL.source.md`，其次选择 `SKILL.md`，使用默认配置生成 `skills/<name>/`。

## 0.13.1

- 缺少 `baseUrl` 和安装来源时静默跳过安装文档生成，最简配置可以使用空对象。

## 0.13.0

- `loom build --publish` 从本地 `HEAD` 构建并校验，在本地发布分支提交快照，随后提示推送。发布配置仅接受 `branch` 和 `commitMessage`。

## 0.12.0

- 新增 `loom build --publish`。从已推送的源码提交构建和校验后，将完整的 `skills/` 快照发布到配置的 Git 分支。

## 0.11.0

- 默认启用环境探测和交互指引。提供 `baseUrl` 时也默认生成只读更新检查脚本。将对应配置项设为 `false` 即可关闭。

## 0.10.0

- 支持在 Loom 配置中用 `checkUpdates: true` 开启只读更新检查，也可传入选项对象。显式注册的同名插件优先。

## 0.9.0

- 支持 `loom.config.json` 和 `loom build --config <path>`。用 `npx --yes @u1in/loom-core build` 即可构建，JSON 支持官方插件和自定义模块。
- 默认在配置文件同级优先读取 `SKILL.source.md`，其次是 `SKILL.md`，并生成 `skills/<name>/SKILL.md`。原先依赖 `src/skills/` 自动扫描的项目可显式设置 `"skillsPath": "src/skills/*/SKILL.source.md"`。

## 0.8.0

- 插件支持 `early`、`normal` 和 `late` 执行档位，并提供只读的版本检查插件。
- 新增默认关闭的环境探测和交互规则插件，可通过 Core 或独立包使用。

## 0.7.1

- 安装文档插件生成通用安装流程，并可在已有 README 中插入安装指令；支持配置安装来源及关闭 README 处理。

## 0.7.0

- 安装文档支持通过 `installDoc.branch` 配置 Skill 发布分支，默认使用 `skill-release`。

## 0.6.0

- 新增 Skill 产物检查，覆盖占位符、字节预算、未引用资源和失效链接。构建和 `--check` 共用诊断逻辑。
- 新增 `<import>` 指令，可原位展开共享 Markdown，或将其随 Skill 打包为按需阅读的引用。
- 将固定头尾注入拆为独立的 `@u1in/loom-plugin-prefix` 和 `@u1in/loom-plugin-suffix`，统一使用 `content` 配置。

## 0.5.0

- 发布独立的官方安装文档插件 @u1in/loom-plugin-install-doc 0.1.0。Core 自动注册或显式注册均使用该包。
- 退役三个测试用子包。端到端示例改用本地自定义插件。

## 0.4.0

- 支持按目录约定或 skillsPath glob 发现 Skill，也可显式列出源码入口。
- 默认生成一句话安装指引，并从 GitHub 或 GitLab 发布地址推导安装链接。
- 支持使用 exclude 过滤开发文件。配置文件直接声明构建选项。

## 0.1.0

- 首次发布 Loom Skill 预编译框架，包括核心构建管线、CLI、插件 API 和内置注入。
- 提供 preflight、env-probe 官方插件及插件测试工具。
- 提供 TypeScript 配置、示例项目和确定性构建检查。
