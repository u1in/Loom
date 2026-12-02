# @u1in/loom-plugin-check-updates

在构建期把一个只读的更新检查脚本写进产物，并在入口插一句执行提示。插件本身不查更新——真正的比较发生在技能执行时，对着该技能自己的发布地址做一次。

```ts
import { defineConfig } from '@u1in/loom-core';
import { checkUpdates } from '@u1in/loom-plugin-check-updates';

export default defineConfig({
  baseUrl: 'https://git.example.com/org/skills/-/raw/skill-release/skills/{{name}}/',
  plugins: [checkUpdates()],
});
```

默认生成 `scripts/check-updates.mjs`，并在第一个标题后插入一段：

> **执行前**：运行 `node scripts/check-updates.mjs`（只读，3 秒内返回；无 node 跳过）。输出 `outdated` 时告知用户本地与上游版本并询问是否更新，不自行覆盖；输出其他内容忽略。

## 脚本行为

脚本读同级 `SKILL.md` 的 `metadata.version`，向上游取同一字段，比一次，向 stdout 输出一行 JSON。

| `status` | 含义 | 退出码 |
| --- | --- | --- |
| `current` | 版本相同 | 0 |
| `outdated` | 上游更高 | 0 |
| `ahead` | 本地更高，通常是本地改过版本 | 0 |
| `unknown` | 取不到本地或上游版本，`reason` 说明原因 | 2 |

- 版本按 SemVer 比较，含预发布标识：`0.2.0` 高于 `0.2.0-beta.1`。
- 上游版本缓存在用户缓存目录（`XDG_CACHE_HOME`、`LOCALAPPDATA` 或 `~/.cache` 下的 `loom/updates/`），不写安装目录。
- `--explain` 把本地版本、上游版本和来源地址打到 stderr；`--no-cache` 跳过缓存重新请求。
- 只读：不下载、不覆盖、不改安装目录里的任何文件。更新与否仍由用户决定。
- 上游不可达、超时、本地版本缺失都只输出 `unknown` 并退出 2，不阻塞技能。

## 选项

| 字段 | 说明 |
| --- | --- |
| `skills` | 只作用于列出的 Skill，省略时作用于本次构建的全部 Skill。 |
| `file` | 脚本在产物里的路径，默认 `scripts/check-updates.mjs`，必须是 `.mjs` 或 `.js`。 |
| `source` | 上游 `SKILL.md` 的原文地址。省略时由 `baseUrl` 补上 `SKILL.md`。 |
| `notice` | 替换入口提示语，`false` 表示只发脚本不插提示。 |
| `ttlHours` | 上游版本缓存小时数，默认 `24`，`0` 表示每次都请求。 |
| `timeoutMs` | 单次请求超时，默认 `3000`。 |

## 注意

- 插件由作者显式启用。使用 Loom 的 JSON 配置时，可在 `plugins` 中加入 `{ "name": "check-updates" }`，并用 `options` 传入上表选项。JS/TS 配置可以安装此包并导入 `checkUpdates()`。
- 插件固定声明 `priority: 'early'`。它自己把提示语插在首个标题后，不参与 `prefixPlugin()` 的插入游标，所以先执行、随后被公共指引顶到下方，最终排在它们之后。
- 靠 `<import>` 展开的公共指引在变换之后才展开，无法用档位把它们排到提示语前面；需要那个顺序时把公共指引改成插件注入，或把 `notice` 设为 `false` 自己写一行。
- 自定义提示语照常参与插值与替换，可以写 `{{name}}`、`{{version}}`。
- 产物里已有同名文件时跳过并告警，作者自己的脚本优先。
- 没有 `baseUrl` 也没有 `source` 时构建失败——上游地址必须能在构建期确定，否则脚本无从比对。
