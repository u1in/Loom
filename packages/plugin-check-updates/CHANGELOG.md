# @u1in/loom-plugin-check-updates

## 0.1.2

### Patch Changes

- 2bed4db: 将更新检查脚本的默认上游版本缓存时间从 24 小时缩短为 1 小时。

## 0.1.1

### Patch Changes

- 1c595d1: Core 支持顶层 `checkUpdates` 配置，接受布尔值或更新检查选项对象。检查默认关闭，显式注册的同名插件优先。更新检查插件公开名称和选项校验供 Core 复用。
