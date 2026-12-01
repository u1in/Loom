# 安装 release-notes

把这个技能装到你自己身上，装完确认它能用：https://github.com/u1in/loom/tree/main/examples/demo-repo/skills/release-notes

`release-notes` 的版本是 0.1.0。安装的目标只有一个：让当前 harness 把这个目录当成一个技能加载，并且能在技能列表里找到它。

## 目录里有什么

- `SKILL.md` 是入口，harness 通过它识别技能名、描述和正文。
- 随包的引用文档、脚本和其他资源由技能按需读取，不要只复制 `SKILL.md`。
- 安装时整个目录原样保留，不要改文件名。

## 通用流程

1. 拿到完整目录：从 https://github.com/u1in/loom/tree/main/examples/demo-repo/skills/release-notes 获取，或直接使用手上的本地副本。
2. 交给 harness：优先走它自己的安装入口，不行再手动放置。
3. 确认加载：让 harness 列出已加载的技能，确认 `release-notes` 在其中。

## 怎么交给 harness

各 harness 的技能目录和安装命令并不统一，也会随版本变化。这里不写死路径和命令，按下面的顺序选一条：

1. **让 Agent 自己装**：把本文件和目录位置一起交给 Agent，要求它按当前 harness 的技能安装约定完成安装，并说明改了哪些文件。信息最少，也最不容易写错。
2. **用 skills CLI**：环境里有 `skills` 命令时，`npx skills add <目录或链接>` 会按 harness 的约定放置文件。
3. **手动放置**：先确认 harness 的技能目录位置，再复制整个目录。位置以该 harness 的官方文档为准，不要凭印象猜。

Claude Code、Codex、Cursor、WorkBuddy 这类工具都有自己的技能目录和安装方式，具体做法查各自的文档。文档没写清楚时，让 harness 读它自己的配置或帮助信息，再把结论补进下面的清单。

## 确认清单

- [ ] harness 能列出 `release-notes`
- [ ] harness 加载到的 `SKILL.md` 与本目录一致，版本为 0.1.0
- [ ] 触发一次该技能，输出符合预期

任何一项不通过就换一种交付方式重试，并记录失败原因。不要把猜到的路径和命令当成结论写进项目文档。
