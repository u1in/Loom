# @u1in/loom-plugin-interaction

把交互规则插到 Skill 入口的最前面，统一各 harness 的提问行为：什么时候必须问、提问后要阻塞到拿到答复、超时和弹窗收起都按未答复处理。

```ts
import { defineConfig } from '@u1in/loom-core';
import { interactionPlugin } from '@u1in/loom-plugin-interaction';

export default defineConfig({
  plugins: [interactionPlugin()],
});
```

Core 默认自动注册。可以用配置限定适用范围：

```ts
export default defineConfig({ interaction: { skills: ['deploy'] } });
```

## 覆盖的内容

| 段落 | 内容 |
| --- | --- |
| 目的 | 拿到真实答复；默认选项、超时、弹窗收起都不是答复 |
| 判断 | 必须问的三类（不可逆或影响超范围、缺关键输入、取舍取决于偏好）与不必问的三类；一组问题一次问完，标明哪项不可逆 |
| 执行 | 用会等待答复的工具，不用自写的「回复 Y/N」；答复未到达时结束本轮；超时、取消、弹窗收起记为未答复；宿主没有交互工具时把问题写清并结束本轮 |
| 结论与降级 | 按答复继续，无答复保持待定；用户改主意以最新答复为准；答复与事实矛盾时指出并问一次；部分作答就按已答部分继续 |

阻塞语义是这份指引的核心：提问后不并行推进其他步骤，也不拿默认值当答复继续跑。这条规则解决的是「弹窗被收起后 agent 自行选了一个选项」这类静默偏离。

## 选项

| 字段 | 说明 |
| --- | --- |
| `skills` | 只作用于列出的 Skill，省略时作用于本次构建的全部 Skill。 |
| `content` | 替换默认正文，仍是 Markdown，插在同一位置。 |

## 注意

- 默认开启，给每个入口增加约 1.6 KB 正文。用 `interaction: false` 关闭自动注册。
- 插件声明 `priority: 'early'`，与 `prefixPlugin()` 共用插入游标：自动注册时它排在最前，随后才是环境探测与作者内容。
- 与 `@u1in/loom-plugin-check-updates` 一起用时，提示语会落在这两份指引之后。
