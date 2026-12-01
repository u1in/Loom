const useBranch = (refAndDirectory: string, branch: string): string => {
  const encodedBranch = encodeURIComponent(branch)
    .replaceAll('%2F', '/')
    .replaceAll('(', '%28')
    .replaceAll(')', '%29');
  if (refAndDirectory === encodedBranch || refAndDirectory.startsWith(encodedBranch + '/'))
    return refAndDirectory;
  return refAndDirectory.replace(/^[^/]+/, () => encodedBranch);
};

export const deriveSource = (baseUrl?: string, branch = 'skill-release'): string | undefined => {
  if (!baseUrl || !URL.canParse(baseUrl)) return undefined;
  const url = new URL(baseUrl);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  const pathname = url.pathname.replace(/\/+$/, '');
  const gitlab = /^\/(.+?)\/-\/raw\/(.+)$/.exec(pathname);
  if (gitlab?.[2]) return url.origin + '/' + gitlab[1] + '/-/tree/' + useBranch(gitlab[2], branch);

  if (url.hostname === 'raw.githubusercontent.com') {
    const github = /^\/([^/]+\/[^/]+)\/(?:refs\/(?:heads|tags)\/)?(.+)$/.exec(pathname);
    if (github?.[2])
      return 'https://github.com/' + github[1] + '/tree/' + useBranch(github[2], branch);
  }
  if (url.hostname === 'github.com' || url.hostname === 'www.github.com') {
    const github = /^\/([^/]+\/[^/]+)\/(?:raw|blob)\/(?:refs\/(?:heads|tags)\/)?(.+)$/.exec(
      pathname,
    );
    if (github?.[2])
      return 'https://github.com/' + github[1] + '/tree/' + useBranch(github[2], branch);
  }
  return undefined;
};

const normalize = (value: string) => value.replace(/\r\n?/g, '\n');

const withTrailingNewline = (value: string) => (value.endsWith('\n') ? value : value + '\n');

/** 一句话交给 harness 的安装指令，直接复制就能用。 */
export const renderInstallPrompt = (source: string): string =>
  '把这个技能装到你自己身上，装完确认它能用：' + source;

const defaultGuide = [
  '# 安装 {{name}}',
  '',
  renderInstallPrompt('{{source}}'),
  '',
  '`{{name}}` 的版本是 {{version}}。安装的目标只有一个：让当前 harness 把这个目录当成一个技能加载，并且能在技能列表里找到它。',
  '',
  '## 目录里有什么',
  '',
  '- `SKILL.md` 是入口，harness 通过它识别技能名、描述和正文。',
  '- 随包的引用文档、脚本和其他资源由技能按需读取，不要只复制 `SKILL.md`。',
  '- 安装时整个目录原样保留，不要改文件名。',
  '',
  '## 通用流程',
  '',
  '1. 拿到完整目录：从 {{source}} 获取，或直接使用手上的本地副本。',
  '2. 交给 harness：优先走它自己的安装入口，不行再手动放置。',
  '3. 确认加载：让 harness 列出已加载的技能，确认 `{{name}}` 在其中。',
  '',
  '## 怎么交给 harness',
  '',
  '各 harness 的技能目录和安装命令并不统一，也会随版本变化。这里不写死路径和命令，按下面的顺序选一条：',
  '',
  '1. **让 Agent 自己装**：把本文件和目录位置一起交给 Agent，要求它按当前 harness 的技能安装约定完成安装，并说明改了哪些文件。信息最少，也最不容易写错。',
  '2. **用 skills CLI**：环境里有 `skills` 命令时，`npx skills add <目录或链接>` 会按 harness 的约定放置文件。',
  '3. **手动放置**：先确认 harness 的技能目录位置，再复制整个目录。位置以该 harness 的官方文档为准，不要凭印象猜。',
  '',
  'Claude Code、Codex、Cursor、WorkBuddy 这类工具都有自己的技能目录和安装方式，具体做法查各自的文档。文档没写清楚时，让 harness 读它自己的配置或帮助信息，再把结论补进下面的清单。',
  '',
  '## 确认清单',
  '',
  '- [ ] harness 能列出 `{{name}}`',
  '- [ ] harness 加载到的 `SKILL.md` 与本目录一致，版本为 {{version}}',
  '- [ ] 触发一次该技能，输出符合预期',
  '',
  '任何一项不通过就换一种交付方式重试，并记录失败原因。不要把猜到的路径和命令当成结论写进项目文档。',
].join('\n');

const fill = (template: string, vars: Record<string, string>, warn?: (m: string) => void) =>
  normalize(template).replace(/\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}/g, (match, key: string) => {
    const value = Object.hasOwn(vars, key) ? vars[key] : undefined;
    if (value !== undefined) return value;
    warn?.('install doc: unknown variable ' + key);
    return match;
  });

export interface InstallDocInput {
  name: string;
  version: string;
  description?: string;
  source: string;
  template?: string;
  variables?: Record<string, string>;
  warn?: (message: string) => void;
}

const guideVars = (input: InstallDocInput): Record<string, string> => ({
  ...input.variables,
  name: input.name,
  skill: input.name,
  version: input.version,
  description: input.description ?? '',
  source: input.source,
});

/** 生成详细的通用安装流程，覆盖多种 harness，不写死路径和命令。 */
export const renderInstallDoc = (input: InstallDocInput): string =>
  withTrailingNewline(fill(input.template ?? defaultGuide, guideVars(input), input.warn));

export interface InstallReadmeInput {
  source: string;
  /** INSTALL.md 的文件名，README 里用它做链接。 */
  file: string;
  /** 作者写的 README 内容，插件只在头部插一节，不改动正文。 */
  existing: string;
}

const promptBlock = (source: string): string =>
  ['```text', renderInstallPrompt(source), '```'].join('\n');

const readmeSection = (source: string, file: string): string =>
  ['## 安装', '', promptBlock(source), '', '完整安装流程见 [' + file + '](' + file + ')。'].join(
    '\n',
  );

/** 在作者写好的 README 头部插入安装指令：插在首个标题之后，没有标题就插最前面。 */
export const renderInstallReadme = (input: InstallReadmeInput): string => {
  const prompt = renderInstallPrompt(input.source);
  const existing = normalize(input.existing).replace(/^\s+/, '');
  if (!existing) return withTrailingNewline(readmeSection(input.source, input.file));
  if (existing.includes(prompt)) return withTrailingNewline(existing);
  const section = readmeSection(input.source, input.file);
  const title = /^#[^\n]*\n/.exec(existing);
  if (!title) return withTrailingNewline(section + '\n\n' + existing);
  const body = existing.slice(title[0].length).replace(/^\s+/, '');
  return withTrailingNewline(title[0] + '\n' + section + (body ? '\n\n' + body : ''));
};
