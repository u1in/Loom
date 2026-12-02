# @u1in/loom-plugin-install-doc

## 0.3.2

### Patch Changes

- 5d2412a: 本地构建无需设置 `installDoc: false`。缺少 `baseUrl` 和安装来源时，安装文档插件静默跳过。已配置的发布地址或显式安装来源继续用于生成安装文档。

## 0.3.1

### Patch Changes

- 21d5bce: 插件可以用 `priority` 声明执行档位，取 `early`、`normal`、`late`，省略为 `normal`。内置插件恒排在自定义插件之前，同档按 `plugins` 数组顺序执行；`installDoc()` 显式注册时声明为 `early`。新增的 `@u1in/loom-plugin-check-updates` 固定 `early`，让提示语排在其它插件注入的公共指引之后。

## 0.3.0

### Minor Changes

- 210dbaf: 安装文档改为以 `INSTALL.md` 为主：生成不写死路径和命令的通用安装流程，并在 Skill 已有的 `README.md` 首个标题后插入一句话安装指令（`text` 代码块，方便复制）；没有 README 就跳过，不替作者生成。推导不出安装来源时构建直接报错，可用 `installDoc.source` 指定；新增 `readme` 选项，设为 `false` 关闭 README 处理。

## 0.2.0

### Minor Changes

- 3b3ccfc: 安装文档支持通过 `installDoc.branch` 指定 Skill 发布分支。自动推导的安装链接默认使用 `skill-release`，显式配置的 `source` 优先。

## 0.1.0

- 发布独立的官方安装文档插件，支持默认文案、自定义模板和发布地址推导。
