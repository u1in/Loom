# @u1in/loom-plugin-environment

把环境探测指引插到 Skill 入口的最前面：先确认系统、发行版、shell 和路径根，再跑后续命令。用来挡住两类常见错位——在 PowerShell 里执行 Linux 命令，以及项目在 WSL 里却拿 Windows 侧的路径和工具链做检查。

```ts
import { defineConfig } from '@u1in/loom-core';
import { environmentPlugin } from '@u1in/loom-plugin-environment';

export default defineConfig({
  plugins: [environmentPlugin()],
});
```

也可以只用配置开关，由 Core 自动注册：

```ts
export default defineConfig({ environment: true });
```

## 覆盖的内容

分四段，插在入口首个标题之后：

| 段落 | 内容 |
| --- | --- |
| 目的 | 结论只对当前会话有效，换主机、WSL 发行版或用户后重做 |
| 判断 | 系统信号表（Windows / WSL / Linux / macOS）、Windows 侧的 `[System.Environment]::OSVersion.Platform`、WSL 发行版确认、什么时候问一次 |
| 执行 | 主目录来源、shell 与启动文件对照表、单次调用内的初始化、跨系统路径换算、项目固定在一侧执行 |
| 结论与降级 | 只留三项结论（系统与发行版、用户、路径根），信息不足时问一次或按保守假设继续并标注 |

判定规则彼此独立：路径写法、工具名、`$SHELL` 都不能单独判定系统；`$SHELL` 只表示用户默认 shell，不代表当前执行工具的 shell。

## 选项

| 字段 | 说明 |
| --- | --- |
| `skills` | 只作用于列出的 Skill，省略时作用于本次构建的全部 Skill。 |
| `content` | 替换默认正文，仍是 Markdown，插在同一位置。 |

## 注意

- 默认关闭。它会给每个入口增加约 3.8 KB 正文，直接占用上下文预算，是否开启应由作者声明；关闭时传 `environment: false` 或删掉该字段。
- 插件声明 `priority: 'early'`，与 `prefixPlugin()` 共用插入游标，因此排在作者注入的公共指引之前。
- 正文以中文写成，面向中文 Skill；需要其他语言用 `content` 覆盖。
