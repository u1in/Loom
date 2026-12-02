---
'@u1in/loom-core': minor
---

`loom build --publish` 改为从本地 `HEAD` 构建和校验，只在本地发布分支创建快照提交。配置只接受 `branch` 和 `commitMessage`，推送由调用方处理。
