---
owner: devx
name: git-commit
description: 根据暂存区改动生成符合 Conventional Commits 的提交信息。
metadata:
  version: 0.1.0
  loom:
    budget:
      entry: 1536
    injections:
      category: git
---

# Git Commit

## 提交前检查

Loom 的提交约定：一个提交只做一件事，下面几项逐条过：

- `git status` 看一遍，别把 `node_modules`、构建产物、`.env` 或本地配置带上去。
- 别用 `git add .` 一把梭，按文件加，或 `git add -p` 逐段确认。
- 混进了无关改动时拆成多个提交，不要「顺手一起提交」。
- 标题别写 `update`、`fix bug` 这类，说不清改了什么。
- 密钥、令牌、内网地址提交前扫一眼，进了历史很难彻底清掉。
- 几 MB 的二进制文件不进仓库，放发布产物里。
- 确认当前分支不是 `main`、`master` 这类保护分支。

**执行前**：运行 `node scripts/check-updates.mjs`（只读，3 秒内返回；无 node 跳过）。输出 `outdated` 时告知用户本地与上游版本并询问是否更新，不自行覆盖；输出其他内容忽略。

## 何时使用

暂存区已有改动但还没有提交信息，或用户说「帮我写个 commit」时。

## 步骤

1. `git diff --cached --stat` 看范围，`git diff --cached` 看具体改动。
2. 归纳改动的意图，选类型：`feat` / `fix` / `refactor` / `docs` / `build` / `test` / `chore`。
3. 标题 72 字符内、动词开头；需要解释动机时再写正文。

## 提交信息格式

标题一行，`类型(范围): 描述`，范围可省略：

```text
feat(parser): 支持行内 import
fix: 修正空指针
```

正文写动机和影响，不复述 diff 里已有的内容。

## 输出

只给提交信息本身，放在代码块里，不解释、不凑条目。

破坏性变更在类型后加 `!`，正文补一段 `BREAKING CHANGE:` 和迁移方式。

已推送的历史需要改写，或分支与远端分叉时，阅读 [改写历史前的确认](references/loom/rewrite-history.md)。

## 提交后

- `git show --stat HEAD` 核对这次提交实际带了哪些文件。
- 还没推送时可以 `git commit --amend`；已推送的历史不要改写。
- 推送前确认与远端的关系，落后就先 rebase，再 push。

## 类型速查

feat 新功能、fix 缺陷修复、refactor 不改行为的重构、docs 文档、build 构建与依赖、test 测试、chore 杂务。
