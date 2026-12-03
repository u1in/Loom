---
name: git-commit
description: 根据暂存区改动生成符合 Conventional Commits 的提交信息。
metadata:
  version: 0.1.0
  loom:
    budget:
      entry: 1536
---

# Git Commit

## 何时使用

暂存区已有改动但还没有提交信息，或用户说「帮我写个 commit」时。

## 步骤

1. `git diff --cached --stat` 看范围，`git diff --cached` 看具体改动。
2. 归纳改动的意图，选类型：`feat` / `fix` / `refactor` / `docs` / `build` / `test` / `chore`。
3. 标题 72 字符内、动词开头；需要解释动机时再写正文。

<!-- <import src="./partials/commit-format.md" /> -->

## 输出

只给提交信息本身，放在代码块里，不解释、不凑条目。

破坏性变更在类型后加 `!`，正文补一段 `BREAKING CHANGE:` 和迁移方式。

<!-- <import src="./partials/rewrite-history.md" when="已推送的历史需要改写，或分支与远端分叉时" /> -->
