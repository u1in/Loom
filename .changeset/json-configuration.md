---
'@u1in/loom-core': minor
---

支持 `loom.config.json` 和 `loom build --config <path>`，可在 JSON 中配置官方插件或引用自定义插件模块。默认优先读取配置同级的 `SKILL.source.md`，其次是 `SKILL.md`。继续使用原默认布局的项目可设置 `skillsPath` 为 `src/skills/*/SKILL.source.md`。
