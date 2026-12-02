# @u1in/loom-lint

Loom 在写入或比对 Skill 之前自动运行四条产物检查。插件与直接调用的 API 共用同一份检查实现。

| 诊断码 | 检查 | 默认严重度 |
| --- | --- | --- |
| LOOM101 | Markdown 中的占位符残留 | error，始终阻断构建 |
| LOOM102 | 超过显式声明的字节预算 | error |
| LOOM103 | `references/` 下未被链接或点名的 Markdown | warn |
| LOOM104 | 相对链接文件缺失或 Markdown 标题锚点失效 | error，始终阻断构建 |

`error` 只是默认严重度，不等于一定阻断：`LOOM101` 和 `LOOM104` 带强制标记，任何配置下都以 error 阻断；其余诊断要等 `gate: true` 才会按 `failOn` 决定成败。`LOOM102` 只在声明了预算档位时才可能报出。

## 从已有 Skill 目录读取诊断

```ts
import { format, hasBlockingDiagnostics, lint, loadArtifact } from '@u1in/loom-lint';

const artifact = await loadArtifact('./skills/example');
const diagnostics = await lint(artifact);
console.log(format(diagnostics, 'json'));
if (hasBlockingDiagnostics(diagnostics)) process.exitCode = 1;
```

已有文件缓冲区时，可以调用 `loadArtifactFromFiles(name, files)`。两种加载方式共用同一个 Markdown 解析器，文件路径统一使用相对于 Skill 目录的 POSIX 分隔符。设置了发布地址的产物可以传入 `lint(artifact, { baseUrl })`，让孤儿检查识别发布地址下的引用。

如需在 Loom 配置里显式注册官方适配器，可从 `@u1in/loom-lint/plugin` 导入 `loomChecks`。自定义检查通过 Core 的 `onArtifact` 和 `report` 接入。
