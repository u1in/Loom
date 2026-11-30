---
name: budget-demo
description: 演示 Loom 如何报告产物预算超限。
metadata:
  version: 0.1.0
  loom:
    budget:
      entry: 128
    injections:
      category: demo
---

# 预算演示

This skill belongs to Loom Demo.

Loom 会用注入与替换后的最终 Markdown 计算预算。这个示例刻意声明了一个偏小的正文上限，用来展示 `LOOM102` 的诊断位置、实际字节数和配置值。

[背景资料](references/linked.md)

Built for Loom Demo.

## 使用前检查

请确认已安装 Git 2.30 或更新版本。
