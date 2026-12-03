import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { renderRuntime, type RuntimeInput } from '../src/runtime';

const cleanup: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
});

const skillMd = (version: string) =>
  ['---', 'name: demo', 'metadata:', '  version: ' + version, '---', '', '# Demo', ''].join('\n');

interface Upstream {
  url: string;
  close(): Promise<void>;
}

/** 起一个只服务一个 SKILL.md 的本地上游，测试里用它替掉真实发布地址。 */
const serve = async (
  handler: (request: IncomingMessage, response: ServerResponse) => void,
): Promise<Upstream> => {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  cleanup.push(close);
  return { url: 'http://127.0.0.1:' + port + '/SKILL.md', close };
};

const serveVersion = (version: string) =>
  serve((_request, response) => {
    response.setHeader('content-type', 'text/markdown; charset=utf-8');
    response.end(skillMd(version));
  });

const setup = async (localVersion: string, upstream: string, extra: Partial<RuntimeInput> = {}) => {
  const root = await mkdtemp(path.join(tmpdir(), 'loom-check-updates-'));
  cleanup.push(() => rm(root, { recursive: true, force: true }));
  const skill = path.join(root, 'skill');
  await mkdir(path.join(skill, 'scripts'), { recursive: true });
  await writeFile(path.join(skill, 'SKILL.md'), skillMd(localVersion));
  const runtime = renderRuntime({
    name: 'demo',
    upstream,
    ttlHours: 1,
    timeoutMs: 3000,
    depth: 1,
    ...extra,
  });
  await writeFile(path.join(skill, 'scripts', 'check-updates.mjs'), runtime);
  const env = { ...process.env, XDG_CACHE_HOME: path.join(root, 'cache') };
  return { skill, env };
};

interface RunResult {
  code: number;
  output: Record<string, unknown>;
  stderr: string;
}

const run = (skill: string, env: NodeJS.ProcessEnv, args: string[] = []) =>
  new Promise<RunResult>((resolve, reject) => {
    const child = spawn(process.execPath, [path.join('scripts', 'check-updates.mjs'), ...args], {
      cwd: skill,
      env,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      try {
        resolve({ code: code ?? -1, output: JSON.parse(stdout.trim()), stderr });
      } catch {
        reject(new Error('stdout is not JSON: ' + stdout));
      }
    });
  });

describe('check-updates runtime', () => {
  it('reports outdated when upstream is newer', async () => {
    const upstream = await serveVersion('0.2.0');
    const { skill, env } = await setup('0.1.0', upstream.url);
    const result = await run(skill, env);
    expect(result.code).toBe(0);
    expect(result.output).toMatchObject({
      name: 'demo',
      status: 'outdated',
      local: '0.1.0',
      remote: '0.2.0',
    });
  });

  it('reports current when versions match', async () => {
    const upstream = await serveVersion('0.1.0');
    const { skill, env } = await setup('0.1.0', upstream.url);
    const result = await run(skill, env);
    expect(result.code).toBe(0);
    expect(result.output.status).toBe('current');
  });

  it('treats a release as newer than its prerelease', async () => {
    const upstream = await serveVersion('0.2.0-beta.1');
    const { skill, env } = await setup('0.2.0', upstream.url);
    const result = await run(skill, env);
    expect(result.code).toBe(0);
    expect(result.output.status).toBe('ahead');
  });

  it('reports outdated when local is a prerelease of the upstream release', async () => {
    const upstream = await serveVersion('0.2.0');
    const { skill, env } = await setup('0.2.0-beta.1', upstream.url);
    const result = await run(skill, env);
    expect(result.code).toBe(0);
    expect(result.output.status).toBe('outdated');
  });

  it('exits 2 when upstream is unreachable', async () => {
    const upstream = await serveVersion('0.2.0');
    const { skill, env } = await setup('0.1.0', upstream.url);
    await upstream.close();
    const result = await run(skill, env);
    expect(result.code).toBe(2);
    expect(result.output).toMatchObject({ status: 'unknown', local: '0.1.0' });
  });

  it('exits 2 when the local version is missing', async () => {
    const upstream = await serveVersion('0.2.0');
    const { skill, env } = await setup('', upstream.url);
    await writeFile(path.join(skill, 'SKILL.md'), '# Demo\n');
    const result = await run(skill, env);
    expect(result.code).toBe(2);
    expect(result.output.status).toBe('unknown');
  });

  it('reuses the cache inside the TTL', async () => {
    const upstream = await serveVersion('0.2.0');
    const { skill, env } = await setup('0.1.0', upstream.url);
    const first = await run(skill, env);
    expect(first.output).toMatchObject({ status: 'outdated', cached: false });
    await upstream.close();
    const second = await run(skill, env);
    expect(second.code).toBe(0);
    expect(second.output).toMatchObject({ status: 'outdated', remote: '0.2.0', cached: true });
  });

  it('refreshes the cache after one hour', async () => {
    const upstream = await serveVersion('0.2.0');
    const { skill, env } = await setup('0.1.0', upstream.url);
    const cacheFile = path.join(env.XDG_CACHE_HOME, 'loom', 'updates', 'demo.json');
    const writeCache = (ageMinutes: number) =>
      writeFile(
        cacheFile,
        JSON.stringify({
          upstream: upstream.url,
          version: '0.1.0',
          at: Date.now() - ageMinutes * 60000,
        }),
      );

    await run(skill, env);
    await writeCache(59);
    expect((await run(skill, env)).output).toMatchObject({ remote: '0.1.0', cached: true });
    await writeCache(61);
    expect((await run(skill, env)).output).toMatchObject({ remote: '0.2.0', cached: false });
  });

  it('gives up when upstream does not answer in time', async () => {
    const hanging = await serve(() => {});
    const { skill, env } = await setup('0.1.0', hanging.url, { timeoutMs: 200 });
    const result = await run(skill, env);
    expect(result.code).toBe(2);
    expect(String(result.output.reason)).toContain('upstream unavailable');
  });
});
