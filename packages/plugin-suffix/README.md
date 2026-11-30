# @u1in/loom-plugin-suffix

按声明顺序在 Skill 入口末尾注入 Markdown。可以按 Skill 限定作用范围。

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
