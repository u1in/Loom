# @u1in/loom-plugin-prefix

## 0.1.1

### Patch Changes

- 445b2b5: 新增两个默认关闭的内容插件：`environment` 在每个 Skill 入口插入环境探测指引（系统、发行版、shell、路径根），`interaction` 插入交互规则（何时必须问、提问后阻塞到拿到答复）。两者都由 Core 自动注册、按插件名去重，也可单独安装 [@u1in/loom-plugin-environment](../packages/plugin-environment/README.md) 与 [@u1in/loom-plugin-interaction](../packages/plugin-interaction/README.md) 显式注册。

  `@u1in/loom-plugin-prefix` 导出 `PrefixPluginAPI`：派生插件在公开类型里需要命名这个接口，否则生成声明文件时会报 TS4023。

## 0.1.0

### Minor Changes

- b026dae: Move fixed prefix and suffix placement into independent plugins with a shared content option.
