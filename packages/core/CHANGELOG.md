# @u1in/loom-core

## 0.15.0

### Minor Changes

- 5ec91be: 移除 `.loom-cache` 源码版本告警机制和 `build()` 的 `skipCache` 选项。

## 0.14.1

### Patch Changes

- 39a142d: `loom build --publish` 支持省略 `publish` 配置块或整个配置文件，默认提交到本地 `skill-release` 分支。仍可通过 `branch` 和 `commitMessage` 覆盖默认值。

## 0.14.0

### Minor Changes

- 8b8a796: 没有配置文件时，`loom build` 和 `loadConfig()` 可直接从当前目录读取 `SKILL.source.md` 或 `SKILL.md`，并使用默认配置构建。

## 0.13.1

### Patch Changes

- 5d2412a: 本地构建无需设置 `installDoc: false`。缺少 `baseUrl` 和安装来源时，安装文档插件静默跳过。已配置的发布地址或显式安装来源继续用于生成安装文档。
- Updated dependencies [5d2412a]
  - @u1in/loom-plugin-install-doc@0.3.2

## 0.13.0

### Minor Changes

- b6d4ea2: `loom build --publish` 改为从本地 `HEAD` 构建和校验，只在本地发布分支创建快照提交。配置只接受 `branch` 和 `commitMessage`，推送由调用方处理。

## 0.12.0

### Minor Changes

- db30ae9: 新增 `loom build --publish`。使用已推送的源码提交，在临时 worktree 完整构建和校验 Skill 后，把 `skills/` 快照推送到配置的 Git 发布分支。相同产物会跳过提交。

## 0.11.0

### Minor Changes

- 504dc25: Loom 默认启用环境探测和交互指引。配置 `baseUrl` 时也默认生成只读更新检查脚本。三个功能均可通过各自的顶层字段设为 `false` 来关闭。

## 0.10.0

### Minor Changes

- 1c595d1: Core 支持顶层 `checkUpdates` 配置，接受布尔值或更新检查选项对象。检查默认关闭，显式注册的同名插件优先。更新检查插件公开名称和选项校验供 Core 复用。

### Patch Changes

- Updated dependencies [1c595d1]
  - @u1in/loom-plugin-check-updates@0.1.1

## 0.9.0

### Minor Changes

- 0d78264: 支持 `loom.config.json` 和 `loom build --config <path>`，可在 JSON 中配置官方插件或引用自定义插件模块。默认优先读取配置同级的 `SKILL.source.md`，其次是 `SKILL.md`。继续使用原默认布局的项目可设置 `skillsPath` 为 `src/skills/*/SKILL.source.md`。

## 0.8.0

### Minor Changes

- 445b2b5: 新增两个默认关闭的内容插件：`environment` 在每个 Skill 入口插入环境探测指引（系统、发行版、shell、路径根），`interaction` 插入交互规则（何时必须问、提问后阻塞到拿到答复）。两者都由 Core 自动注册、按插件名去重，也可单独安装 [@u1in/loom-plugin-environment](../packages/plugin-environment/README.md) 与 [@u1in/loom-plugin-interaction](../packages/plugin-interaction/README.md) 显式注册。

  `@u1in/loom-plugin-prefix` 导出 `PrefixPluginAPI`：派生插件在公开类型里需要命名这个接口，否则生成声明文件时会报 TS4023。

- 21d5bce: 插件可以用 `priority` 声明执行档位，取 `early`、`normal`、`late`，省略为 `normal`。内置插件恒排在自定义插件之前，同档按 `plugins` 数组顺序执行；`installDoc()` 显式注册时声明为 `early`。新增的 `@u1in/loom-plugin-check-updates` 固定 `early`，让提示语排在其它插件注入的公共指引之后。

### Patch Changes

- Updated dependencies [21d5bce]
  - @u1in/loom-plugin-install-doc@0.3.1

## 0.7.1

### Patch Changes

- 210dbaf: 安装文档改为以 `INSTALL.md` 为主：生成不写死路径和命令的通用安装流程，并在 Skill 已有的 `README.md` 首个标题后插入一句话安装指令（`text` 代码块，方便复制）；没有 README 就跳过，不替作者生成。推导不出安装来源时构建直接报错，可用 `installDoc.source` 指定；新增 `readme` 选项，设为 `false` 关闭 README 处理。
- Updated dependencies [210dbaf]
  - @u1in/loom-plugin-install-doc@0.3.0

## 0.7.0

### Minor Changes

- 3b3ccfc: 安装文档支持通过 `installDoc.branch` 指定 Skill 发布分支。自动推导的安装链接默认使用 `skill-release`，显式配置的 `source` 优先。

### Patch Changes

- Updated dependencies [3b3ccfc]
  - @u1in/loom-plugin-install-doc@0.2.0

## 0.6.0

### Minor Changes

- a8df293: Run static checks on final in-memory Skill artifacts before writing or comparing output. Expose the artifact hook and structured diagnostics to plugins.
- b026dae: Move fixed prefix and suffix placement into independent plugins with a shared content option.
- e21aedb: Add Markdown import directives that inline shared fragments or bundle them as references for progressive disclosure.

### Patch Changes

- Updated dependencies [a8df293]
  - @u1in/loom-lint@0.1.0

## 0.5.0

### Minor Changes

- 将安装文档抽为独立的 `@u1in/loom-plugin-install-doc` 官方插件，支持通过 `installDoc` 配置或在 `plugins` 中显式注册。示例改用自定义插件，移除三个测试用子包。

## 0.4.0

### Minor Changes

- b4b3b2c: 构建时默认生成 `INSTALL.md`，可通过 `installDoc: false` 关闭。
- 03fbfd3: 省略 `skills` 配置时，自动发现 `src/skills/*/SKILL.source.md`，按子目录名构建到默认的 `skills/` 目录。
- 8307e65: 新增 `exclude` 配置，复制 Skill 资源和计算源码哈希时排除匹配的开发文件。
- 7575c38: 移除 Loom 配置的 `version` 字段，直接使用配置项定义构建行为。
- b2c217d: 新增 `skillsPath` 配置，通过 glob 发现工作区或其他目录中的 Skill 入口。
- d8a2445: 新增 `installDoc` 配置，按 Skill 生成面向当前 harness 的一句话安装指引。安装来源可从 GitHub 或 GitLab 的发布地址推导，保留分支和目录，支持显式指定来源及覆盖模板。

## 0.3.0

### Minor Changes

- 公共说明标题默认根据 Skill 的首个标题自动对齐。
- 支持为各 Skill 指定源码入口文件。
- 支持通过 baseUrl 将 Markdown 相对链接转换为绝对地址。
- 公共说明默认插在 Skill 的第一个标题之后。
- 默认将产物写入仓库根目录的 skills，并阻止源码与产物目录重叠。

## 0.2.0

### Minor Changes

- 支持按顺序批量织入公共说明、调整标题层级以及插值链接目标。

## 0.1.0

### Minor Changes

- 首次发布 Skill AST 构建管线、TypeScript 配置、CLI 和插件 API。
- 支持公共说明、文本及 metadata 注入、变量插值、资源替换、产物校验和确定性检查。
- 支持暂存产物，并在替换失败时尝试恢复旧产物。
