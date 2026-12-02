export interface RuntimeInput {
  /** Skill 名，用作缓存文件名。 */
  name: string;
  /** 上游 SKILL.md 的原文地址，构建期确定，写死在脚本里。 */
  upstream: string;
  /** 缓存有效期，0 表示每次都向上游请求。 */
  ttlHours: number;
  timeoutMs: number;
  /** 脚本目录到 Skill 根的层级，用来定位同级的 SKILL.md。 */
  depth: number;
}

/**
 * 随产物发出的检查脚本。零依赖、只读、失败一律降级为 status=unknown。
 * 这里用占位符拼装，避免与 TypeScript 的模板插值混淆。
 */
const RUNTIME = `#!/usr/bin/env node
// 由 @u1in/loom-plugin-check-updates 生成，请勿手改。
// 读取同级 SKILL.md 的 metadata.version，与上游副本比较，向 stdout 输出一行 JSON。
// 退出码：0 表示检查完成（含 outdated），2 表示无法判断。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CONFIG = {
  name: {{name}},
  upstream: {{upstream}},
  ttlHours: {{ttlHours}},
  timeoutMs: {{timeoutMs}},
  skillMd: {{skillMd}},
};

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILL_MD = path.join(SCRIPT_DIR, CONFIG.skillMd);
const SEMVER = /^v?(\\d+)\\.(\\d+)\\.(\\d+)(?:-([0-9A-Za-z.-]+))?(?:\\+([0-9A-Za-z.-]+))?$/;

const unquote = (value) => {
  const match = /^(['"])(.*)\\1$/.exec(value);
  return match ? match[2] : value;
};

// 只认块式 frontmatter 里的 metadata.version，与 Loom 写出的格式一致。
const versionFromSkillMd = (text) => {
  const block = /^---\\r?\\n([\\s\\S]*?)\\r?\\n---/.exec(text);
  if (!block) return null;
  let inside = false;
  let fieldIndent = -1;
  for (const line of block[1].split(/\\r?\\n/)) {
    if (/^metadata:\\s*$/.test(line)) {
      inside = true;
      fieldIndent = -1;
      continue;
    }
    if (!inside || !line.trim()) continue;
    const indent = /^[ \\t]*/.exec(line)[0].length;
    if (indent === 0) {
      inside = false;
      continue;
    }
    if (fieldIndent < 0) fieldIndent = indent;
    if (indent !== fieldIndent) continue;
    const field = /^version:\\s*(.+?)\\s*$/.exec(line.trim());
    if (field) return unquote(field[1]);
  }
  return null;
};

const parseVersion = (value) => {
  if (typeof value !== 'string') return null;
  const match = SEMVER.exec(value.trim());
  if (!match) return null;
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    pre: match[4] ? match[4].split('.') : [],
  };
};

// 按 SemVer 比较：先比数值，再比预发布标识，正式版高于同号预发布版。
const compareVersions = (left, right) => {
  for (let index = 0; index < 3; index += 1)
    if (left.core[index] !== right.core[index]) return left.core[index] < right.core[index] ? -1 : 1;
  if (!left.pre.length && !right.pre.length) return 0;
  if (!left.pre.length) return 1;
  if (!right.pre.length) return -1;
  const length = Math.max(left.pre.length, right.pre.length);
  for (let index = 0; index < length; index += 1) {
    const a = left.pre[index];
    const b = right.pre[index];
    if (a === undefined) return -1;
    if (b === undefined) return 1;
    const numericA = /^\\d+$/.test(a);
    const numericB = /^\\d+$/.test(b);
    if (numericA && numericB) {
      if (Number(a) !== Number(b)) return Number(a) < Number(b) ? -1 : 1;
      continue;
    }
    if (numericA !== numericB) return numericA ? -1 : 1;
    if (a !== b) return a < b ? -1 : 1;
  }
  return 0;
};

// 缓存写在用户缓存目录，不落安装目录，避免污染产物。
const cacheFile = () => {
  const base =
    process.env.XDG_CACHE_HOME ||
    (process.platform === 'win32' ? process.env.LOCALAPPDATA : undefined) ||
    path.join(homedir(), '.cache');
  return path.join(base, 'loom', 'updates', CONFIG.name + '.json');
};

const readCache = async () => {
  try {
    const value = JSON.parse(await readFile(cacheFile(), 'utf8'));
    if (value && value.upstream === CONFIG.upstream && typeof value.version === 'string' && typeof value.at === 'number')
      return value;
  } catch {
    // 缓存不可用不影响结论。
  }
  return null;
};

const writeCache = async (version) => {
  try {
    await mkdir(path.dirname(cacheFile()), { recursive: true });
    await writeFile(
      cacheFile(),
      JSON.stringify({ upstream: CONFIG.upstream, version, at: Date.now() }) + '\\n',
    );
  } catch {
    // 写不进缓存不影响本轮结论。
  }
};

const remoteVersion = async (useCache) => {
  if (useCache && CONFIG.ttlHours > 0) {
    const cached = await readCache();
    if (cached && Date.now() - cached.at < CONFIG.ttlHours * 3600000)
      return { version: cached.version, cached: true };
  }
  const response = await fetch(CONFIG.upstream, {
    signal: AbortSignal.timeout(CONFIG.timeoutMs),
    redirect: 'follow',
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const version = versionFromSkillMd(await response.text());
  if (!version) throw new Error('upstream SKILL.md has no metadata.version');
  await writeCache(version);
  return { version, cached: false };
};

const finish = (result, code, explain) => {
  process.stdout.write(JSON.stringify(result) + '\\n');
  if (explain)
    process.stderr.write(
      'local=' + result.local + ' remote=' + result.remote + ' upstream=' + result.upstream + ' cached=' + result.cached + '\\n',
    );
  process.exitCode = code;
};

const main = async () => {
  const args = process.argv.slice(2);
  const explain = args.includes('--explain');
  const useCache = !args.includes('--no-cache');
  const result = {
    name: CONFIG.name,
    status: 'unknown',
    local: null,
    remote: null,
    upstream: CONFIG.upstream,
    cached: false,
    checked: Date.now(),
  };

  const text = await readFile(SKILL_MD, 'utf8').catch(() => null);
  if (text === null) {
    result.reason = 'cannot read ' + path.basename(SKILL_MD);
    return finish(result, 2, explain);
  }

  result.local = versionFromSkillMd(text);
  const local = parseVersion(result.local);
  if (!local) {
    result.reason = 'local version missing or unreadable';
    return finish(result, 2, explain);
  }

  let remote;
  try {
    remote = await remoteVersion(useCache);
  } catch (error) {
    result.reason = 'upstream unavailable: ' + (error && error.message ? error.message : String(error));
    return finish(result, 2, explain);
  }

  result.remote = remote.version;
  result.cached = remote.cached;
  const upstream = parseVersion(remote.version);
  if (!upstream) {
    result.reason = 'upstream version unreadable';
    return finish(result, 2, explain);
  }

  const order = compareVersions(upstream, local);
  result.status = order > 0 ? 'outdated' : order < 0 ? 'ahead' : 'current';
  return finish(result, 0, explain);
};

main().catch((error) => {
  process.stdout.write(
    JSON.stringify({
      name: CONFIG.name,
      status: 'unknown',
      upstream: CONFIG.upstream,
      reason: String((error && error.message) || error),
    }) + '\\n',
  );
  process.exitCode = 2;
});
`;

export const renderRuntime = (input: RuntimeInput): string => {
  const skillMd = input.depth > 0 ? '../'.repeat(input.depth) + 'SKILL.md' : 'SKILL.md';
  const values: Record<string, string> = {
    name: JSON.stringify(input.name),
    upstream: JSON.stringify(input.upstream),
    ttlHours: String(input.ttlHours),
    timeoutMs: String(input.timeoutMs),
    skillMd: JSON.stringify(skillMd),
  };
  const source = RUNTIME.replace(/\{\{([A-Za-z]+)\}\}/g, (match, key: string) =>
    Object.hasOwn(values, key) ? (values[key] ?? match) : match,
  );
  return source.endsWith('\n') ? source : source + '\n';
};
