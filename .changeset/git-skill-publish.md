---
'@u1in/loom-core': minor
---

新增 `loom build --publish`。使用已推送的源码提交，在临时 worktree 完整构建和校验 Skill 后，把 `skills/` 快照推送到配置的 Git 发布分支。相同产物会跳过提交。
