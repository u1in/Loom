---
'@u1in/loom-core': minor
'@u1in/loom-plugin-install-doc': patch
---

插件可以用 `priority` 声明执行档位，取 `early`、`normal`、`late`，省略为 `normal`。内置插件恒排在自定义插件之前，同档按 `plugins` 数组顺序执行；`installDoc()` 显式注册时声明为 `early`。新增的 `@u1in/loom-plugin-check-updates` 固定 `early`，让提示语排在其它插件注入的公共指引之后。
