# Loom 0.6 检查规范草案

## §1 LOOM101 占位符残留

**产物契约。** 检查 Markdown 的正文文本、行内代码、代码块和 YAML frontmatter。匹配未解析的 Loom 插值 `{{identifier}}`、独立的 `TODO` 或 `FIXME`、`OWNER/REPO`、`example.com` 和 `<your-org>`（也接受空格、下划线或无分隔符）。变量名与 Core 的插值规则一致。最后一类也检查解析为 HTML 的字面量。诊断指向命中的产物行。

`lint.allowPlaceholder` 按匹配到的字面量豁免。`<!-- loom-lint-ignore LOOM101 -->` 豁免紧随的产物行。合法的模板教学示例也需要明确豁免。占位符判定属于 Loom 的产物契约。Agent Skills 规范定义了 frontmatter 与 Markdown 正文的范围。[Agent Skills 规范](https://agentskills.io/specification#skillmd-format)

## §2 LOOM102 上下文预算

**建议。** 只检查显式设置的档位。使用最终产物的 UTF-8 字节数，分别比较 `SKILL.md`、最大的单个 `references/**/*.md`、全部 Markdown。包含 frontmatter 与 `INSTALL.md`，资产不计入。每个超出的档位发一条诊断，附确定性的 token 估算。估算按 CJK 字符计 1，其余 Unicode 码点计 1/4，每个文件向上取整。Skill 的 `metadata.loom.budget` 单独覆盖对应配置档位。

Agent Skills 建议将入口控制在 500 行以内、正文约 5,000 token 以下，并按需加载小型引用文件。它提供了拆分原则。Loom 的字节预算取自下述样本。[Agent Skills 的渐进披露建议](https://agentskills.io/specification#progressive-disclosure)

### 字节预算标定

用以下提交的 Git 跟踪文件测量。有独立 `SKILL.md` 的嵌套目录按最近的 Skill 根分组。各数字为 P50 / P90，使用 nearest-rank。单引用档仅纳入含 `references/**/*.md` 的 Skill，每个 Skill 使用最大引用文件。

| 仓库与提交                                                                                                            | Skill 数 | 入口 P50 / P90 | 单引用样本数 | 单引用 P50 / P90 |   总量 P50 / P90 |
| --------------------------------------------------------------------------------------------------------------------- | -------: | -------------: | -----------: | ---------------: | ---------------: |
| [anthropics/skills](https://github.com/anthropics/skills/tree/e4bb5d960d87126ff3b3a8af1a104b7db67560ba)               |       20 | 8,058 / 28,365 |            1 |  12,061 / 12,061 |   9,770 / 71,941 |
| [openai/skills](https://github.com/openai/skills/tree/49f948faa9258a0c61caceaf225e179651397431)                       |       44 | 7,011 / 18,747 |           26 |   6,012 / 28,598 |  19,883 / 80,167 |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/5a37a6329fbad3666c3207392a6a7c0110e92efb) |        9 | 7,251 / 17,311 |            3 |  11,941 / 20,925 | 49,809 / 229,462 |

三个仓库合并后的 P75 为 15,815 / 14,338 / 46,352 bytes。取 P75 并向上取整到 KiB，得到示例预算 **16,384 / 15,360 / 47,104 bytes**。该选择把精简建议放在样本的上四分位附近，由项目作者按需要采用。

## §3 LOOM103 孤儿 reference

**建议。** Markdown 中没有其他文档的 link、image、definition 或明确的路径提及指向某个 `references/**/*.md` 时，报告该文件。明确引用的 reference 目录可用于发现其下级文件。文本路径优先相对于所在文档解析，以 `references/` 开头时也可从 Skill 根解析。移除查询串和锚点，再对路径解码。配置发布地址时也识别该地址内已改写的目标。可通过 `lint.checks.LOOM103` 调整严重度或关闭。Agent Skills 建议以相对路径组织引用，且避免引用链过深。[Agent Skills 文件引用](https://agentskills.io/specification#file-references)

## §4 LOOM104 文件或标题锚点失效

**产物契约。** 检查最终 Markdown 中的相对链接、图片和引用定义。目标必须是产物里的文件或目录。目标为 Markdown 时，以 GitHub 风格标题 slug 验证解码后的 fragment。空 fragment 与 `#top` 合法。绝对 URL 和站点根路径由发布网站负责。默认阻断构建，保留 `broken link` 错误文案。[GitHub 章节链接与相对链接](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#section-links)

## 外部验收

`examples` 的构建、`--check` 和确定性测试通过。使用 `npx skills add` 将构建后的 `lint-demo` 安装到临时 Codex 项目，确认入口、安装说明和引用的 `references/scratch.md` 与构建产物逐字节一致。

复测 [mattpocock/skills](https://github.com/mattpocock/skills/tree/255351f0a1d3a3a1b6fcf87200c1110f5e8c5777) 的全部 39 个 Git 跟踪入口。在临时副本补齐 Loom 要求的 `metadata.version: 0.1.0` 并启用三档示例预算。仅为 `teach` 使用 `allowPlaceholder: ['example.com']`，对应 `RESOURCES-FORMAT.md` 的两条格式示例链接。全部 Skill 通过 `loom build`、`--check` 和 `--check-determinism`，四种诊断均为零。两次磁盘诊断报告的 SHA-256 均为 `7ee8114c760e15023d556cb593391ea14357058728263389ee1df2c51f54a8d7`。

额外用 §2 中 73 个 Skill 的原始目录复测默认检查。下列计数是诊断条数，包含原本存在的断链、作者有意保留的示例和动态路径。LOOM102 没有配置预算，因此这次兼容性扫描未触发预算检查。

| 诊断    | 修正前 | 修正后 | 仍需项目作者判断的例子                                           |
| ------- | -----: | -----: | ---------------------------------------------------------------- |
| LOOM101 |    536 |    352 | 明确保留的示例域名或模板字面量                                   |
| LOOM103 |    169 |     44 | 由程序根据清单或动态路径选择的文档                               |
| LOOM104 |     67 |     67 | 例如在独立 Skill 目录中指向相邻 Skill 的链接，或标题已改名的锚点 |
