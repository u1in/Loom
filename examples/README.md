# examples

一个三十行左右的 `git-commit` 技能，其余内容都由 Loom 补齐：提交前检查、公共提交格式、按需展开的排查文档、提交后收尾、安装说明、更新检查。构建产物就在 `skills/`，可以直接翻。

```bash
pnpm --filter examples build                     # 写出 skills/
pnpm --filter examples test                      # 确定性检查 + node --test
pnpm --filter examples exec loom build --check   # 产物是否与源码一致
```

## 目录

```text
examples/
├── loom.config.ts                 # 全部配置项 + 一个自定义插件
├── partials/                      # 共享 Markdown，路径相对项目根
│   ├── before-commit.md           # 提交前踩坑清单 → prefixPlugin
│   ├── commit-format.md           # 提交信息格式 → <import>（原位展开）
│   ├── rewrite-history.md         # 改写历史的确认清单 → <import when="…">（打包成引用）
│   └── after-commit.md            # 提交后善后 → suffixPlugin
├── src/skills/git-commit/
│   ├── README.md                  # 构建时插入安装指令
│   └── SKILL.source.md            # 技能本体
├── skills/                        # 构建产物，纳入版本管理
└── tests/build.test.mjs
```

## 技能与补充内容

| 位置 | 内容 | 来源 |
| --- | --- | --- |
| 提交前检查 | 7 条 git 常踩的坑：`git add .` 一把梭、误提交密钥、二进制文件、保护分支等 | `prefixPlugin` + `partials/before-commit.md` |
| 何时使用 / 步骤 / 输出 | 技能本体，只讲怎么从 diff 归纳出提交信息 | `src/skills/git-commit/SKILL.source.md` |
| 提交信息格式 | 标题写法与两个示例 | `<import src="./partials/commit-format.md" />`，原位展开到入口 |
| 改写历史的确认 | 一句话链接到打包好的引用文件 | `<import … when="…" />`，产出 `references/loom/rewrite-history.md` |
| 提交后 | 核对 `git show --stat`、什么时候能 `--amend`、推送前先 rebase | `suffixPlugin` + `partials/after-commit.md` |
| 执行前检查更新 | 产物里带 `scripts/check-updates.mjs` 和一句提示 | 配置 `baseUrl` 后 `checkUpdates` 自动启用 |
| 安装说明 | `INSTALL.md`，以及 README 里插入的一句话安装指令 | `installDoc`（来源由 `baseUrl` 推导） |
| 类型速查 + `owner` | 末尾追加一行类型对照，frontmatter 补 `owner: devx` | `loom.config.ts` 里的 `commitTypes`：`addTransform`（`after-replace`）+ `addMetadataTransform` |

清单里的 `{{PROJECT_NAME}}` 会替换成 `Loom`，产物 frontmatter 的 `loom.injections.category` 来自 `injections.metadata`。

`<import>` 的 `src`、`prefixPlugin` / `suffixPlugin` 的 `file` 都相对项目根解析，所以共享段落放在 `partials/` 而不是技能目录里；这样它们也不会被「整个源码目录复制」带进产物。只有带 `when` 的那种才会进产物，落在 `references/loom/`。

## 配置

| 字段 | 值 | 作用 |
| --- | --- | --- |
| `skillsPath` | `src/skills/*/SKILL.source.md` | 按目录约定发现技能 |
| `output` | `.` | 产物写回 `examples/skills/` |
| `baseUrl` | `raw.githubusercontent.com/.../examples/skills/{{name}}/` | 相对链接改写成绝对地址，并推导安装来源 |
| `installDoc` | `{ branch: 'main' }` | 技能在 `main` 上，安装链接要指回这里 |
| `environment` / `interaction` | `false` | 这个技能不依赖系统差异，关掉默认注入的两份指引 |
| `lint` | `gate: false`，全局入口预算 16384 | 示例故意让入口超预算，所以不阻断 |
| `injections.metadata` | `category: git` | 产物 frontmatter 多一个分类 |
| `plugins` | `prefixPlugin` + `suffixPlugin` + 配置内定义的 `commitTypes` | 前补检查清单、后接收尾步骤，再追加类型速查 |

## 产物

```text
skills/git-commit/
├── INSTALL.md                       # 通用安装流程
├── README.md                        # 首个标题后插入了安装指令
├── SKILL.md                         # 提交前检查 → 本体（含展开的公共段落）→ 提交后
├── references/loom/
│   └── rewrite-history.md           # <import when="…"> 打包的按需阅读文件
└── scripts/check-updates.mjs        # 只读的版本比对脚本
```

`skills/` 是给使用者看的结果，源码或配置改动后重新构建并一起提交，不要手改。

## 检查

`loom build` 会报一条 `LOOM102`，退出码仍是 `0`：

```text
SKILL.md error LOOM102 entry budget exceeded: … bytes (limit 1536)
```

这是故意留的：技能声明了 1536 字节的入口预算，而插件注入的检查清单、更新提示和类型速查，加上 `<import>` 展开的公共段落，把入口推到约 2.4 KB（准确值 `2437`）。它顺便演示了一个容易忽略的点——**注入内容和展开的公共段落也计入入口预算**。想消掉这条诊断，把 `metadata.loom.budget.entry` 调大即可；`lint.gate` 默认 `false`，所以它不会中断构建。

`LOOM101`（占位符残留）和 `LOOM104`（链接或锚点失效）会阻断构建，由 `tests/build.test.mjs` 在临时项目里演示：构建失败且不写出产物。

测试还会核对产物结构（章节顺序、`category: git`、README 里的安装小节）、两条 `<import>` 的结果（展开后的段落与 `references/loom/` 下的引用文件），以及两次 lint 诊断的哈希是否一致。`pnpm --filter examples test` 先跑 `--check-determinism`，两次构建必须逐字节相同。
