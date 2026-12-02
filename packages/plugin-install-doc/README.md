# @u1in/loom-plugin-install-doc

Loom 的官方安装文档插件。它生成 `INSTALL.md`，并在作者已经写好的 `README.md` 里插入一句话安装指令：

- `INSTALL.md`：通用安装流程。覆盖目录结构、交给 harness 的几条路径和确认清单，点名 Claude Code、Codex、Cursor、WorkBuddy 这类常见工具，但**不写死路径和命令**——查不到的信息让 harness 自己查文档，避免写出过时的安装步骤。
- `README.md`：只在 Skill 源码里已有 README 时处理。在首个标题之后插入「安装」小节，一句话指令包在语言标注为 `text` 的代码块里，方便直接复制给 harness，下面一行指向 `INSTALL.md`。原有正文一个字不动；没有 README 就跳过，不替作者凭空造一个。

在 Loom 中，配置 `baseUrl` 时默认注册本插件。也可通过 `installDoc: true` 或选项对象启用。`plugins` 里显式注册的实例优先。显式注册需要安装此包。

```bash
pnpm add -D @u1in/loom-plugin-install-doc
```

```ts
import { defineConfig } from '@u1in/loom-core';
import { installDoc } from '@u1in/loom-plugin-install-doc';

export default defineConfig({
  baseUrl: 'https://raw.githubusercontent.com/you/repo/main/skills/{{name}}/',
  plugins: [installDoc({ branch: 'publish/skills' })],
});
```

显式插件优先于自动注册。插件选项与 Core 的 `installDoc` 配置对象一致，包含 `file`、`readme`、`branch`、`source`、`template`、`text` 和 `skills`。

`branch` 设置 Skill 发布分支，默认是 `skill-release`。插件从 GitHub 或 GitLab 的 raw `baseUrl` 推导安装链接，显式配置的 `source` 优先。省略 `baseUrl` 和 `source` 时静默跳过生成。已提供 `baseUrl` 但无法推导安装链接时，构建会提示配置 `source`。

如果 `baseUrl` 使用另一个带 `/` 的分支，可在 `baseUrl` 中将分支名里的 `/` 编码为 `%2F`，以便插件识别 Skill 目录的起点。

`file` 和 `readme` 分别指定两个文件名，默认 `INSTALL.md` 与 `README.md`；`readme: false` 关闭 README 处理。两者不能同名。

`INSTALL.md` 的模板支持 `{{name}}`、`{{skill}}`、`{{version}}`、`{{description}}`、`{{source}}` 和配置的自定义变量。`template` 与 `text` 二选一，只影响 `INSTALL.md`；README 里的那一节始终用内置文案。

已有文件的处理方式不同：`INSTALL.md` 在源码或产物中已存在时跳过并告警，留给作者手写；`README.md` 把安装小节插到首个标题之后（没有标题就插最前面），重复构建不会插第二次。

README 的修改在构建写出产物时完成，不需要事后脚本再改一遍文件。这样产物目录里的 README 就是最终版本，`--check`、`--check-determinism` 与产物字节始终一致；如果改成写盘后再改文件，下一次 `--check` 会把它判成 out of date。
