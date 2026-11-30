# @u1in/loom-plugin-install-doc

Loom 的官方安装文档插件，支持为各 Skill 生成 `INSTALL.md`。

使用 Loom Core 0.5 时，`installDoc: true` 或省略该配置均会自动启用插件。要将插件显式加入 `plugins`，先安装：

```bash
pnpm add -D @u1in/loom-plugin-install-doc
```

```ts
import { defineConfig } from '@u1in/loom-core';
import { installDoc } from '@u1in/loom-plugin-install-doc';

export default defineConfig({
  plugins: [installDoc({ branch: 'publish/skills' })],
});
```

显式插件优先于自动注册。插件选项与 Core 的 `installDoc` 配置对象一致，包含 `file`、`branch`、`source`、`template`、`text` 和 `skills`。

`branch` 设置 Skill 发布分支，默认是 `skill-release`。插件从 GitHub 或 GitLab 的 raw `baseUrl` 读取仓库和 Skill 目录，再用该分支生成安装链接。显式配置的 `source` 优先。

如果 `baseUrl` 使用另一个带 `/` 的分支，可在 `baseUrl` 中将分支名里的 `/` 编码为 `%2F`，以便插件识别 Skill 目录的起点。

模板支持 `{{name}}`、`{{skill}}`、`{{version}}`、`{{description}}`、`{{source}}` 和配置的自定义变量。`template` 与 `text` 二选一。
