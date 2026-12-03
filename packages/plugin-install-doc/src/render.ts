import defaultGuide from './install-guide.md?raw';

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
