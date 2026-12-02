# @u1in/loom-plugin-suffix

Loom 的 JSON 配置可在 `plugins` 中使用 `{ "name": "suffix", "options": { "content": ["完成后汇报结果。"] } }`。

按 `content` 的声明顺序，把 Markdown 追加到 Skill 入口末尾。可以按 Skill 限定作用范围；与 `@u1in/loom-plugin-prefix` 不同，这里不提供 `headingShift`，标题层级按原样保留。

```ts
import { defineConfig } from '@u1in/loom-core';
import { suffixPlugin } from '@u1in/loom-plugin-suffix';

export default defineConfig({
  plugins: [
    suffixPlugin({
      skills: ['pr-review'],
      content: ['完成后汇报结果。', { file: 'partials/footer.md' }],
    }),
  ],
});
```

`content` 按数组顺序插入，支持字符串和 `{ file }`。文件路径相对 Loom 配置目录，内容参与插值与替换。`skills` 限定整组内容的适用范围，省略时作用于本次构建的所有 Skill。
