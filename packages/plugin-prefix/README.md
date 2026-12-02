# @u1in/loom-plugin-prefix

Loom 的 JSON 配置可在 `plugins` 中使用 `{ "name": "prefix", "options": { "content": ["先确认项目约定。"] } }`。

在 Skill 入口的第一个标题后注入 Markdown。没有标题时，内容紧跟 frontmatter。

```ts
import { defineConfig } from '@u1in/loom-core';
import { prefixPlugin } from '@u1in/loom-plugin-prefix';

export default defineConfig({
  plugins: [
    prefixPlugin({
      skills: ['pr-review'],
      content: [{ file: 'partials/preflight.md' }, '请先确认当前仓库。'],
    }),
  ],
});
```

`content` 按数组顺序插入，支持字符串和 `{ file }`。文件路径相对 Loom 配置目录，内容参与插值与替换。`skills` 限定整组内容的适用范围，省略时作用于本次构建的所有 Skill。默认保留标题级别，文件项可用 `headingShift` 指定 `0`–`5` 的偏移；取值越界，或偏移后超过六级，构建直接失败。
