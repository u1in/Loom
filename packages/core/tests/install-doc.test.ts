import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build, hashFiles } from '../src/pipeline';
import { installDoc } from '@u1in/loom-plugin-install-doc';
import type { LoadedConfig } from '../src/types';

const dirs: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

const skillSource =
  '---\nname: demo\ndescription: 演示用 Skill\nmetadata:\n  version: 1.0.0\n---\n\n# Demo\n';

const prompt = (url: string) => '把这个技能装到你自己身上，装完确认它能用：' + url;

const promptBlock = (url: string) => ['```text', prompt(url), '```'].join('\n');

const fixture = async (installDoc?: LoadedConfig['installDoc']) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'loom-install-'));
  dirs.push(root);
  await mkdir(path.join(root, 'src'));
  await writeFile(path.join(root, 'src', 'SKILL.md'), skillSource);
  const config: LoadedConfig = {
    rootDir: root,
    output: 'dist',
    skills: [{ name: 'demo', source: 'src' }],
    baseUrl: 'https://gitlab.example.test/group/repo/-/raw/main/skills/{{name}}/',
    installDoc,
  };
  return { root, config };
};

describe('installDoc build', () => {
  it.each([
    [undefined, 'skill-release'],
    [true, 'skill-release'],
    [{ branch: 'publish/skills' }, 'publish/skills'],
  ] as const)(
    'emits INSTALL.md and prefixes the readme with the branch configured by %j',
    async (options, branch) => {
      const { root, config } = await fixture(options);
      config.baseUrl = 'https://gitlab.example.test/group/repo/-/raw/{{REF}}/skills/{{name}}/';
      config.variables = { REF: 'main' };
      await writeFile(path.join(root, 'src/README.md'), '# demo\n\n作者写的说明。\n');
      await build(config);
      const url = `https://gitlab.example.test/group/repo/-/tree/${branch}/skills/demo`;
      const doc = await readFile(path.join(root, 'dist/skills/demo/INSTALL.md'), 'utf8');
      expect(doc.startsWith('# 安装 demo\n\n' + prompt(url))).toBe(true);
      expect(doc).toContain('Claude Code、Codex、Cursor、WorkBuddy');
      const readme = await readFile(path.join(root, 'dist/skills/demo/README.md'), 'utf8');
      expect(readme).toBe(
        '# demo\n\n## 安装\n\n' +
          promptBlock(url) +
          '\n\n完整安装流程见 [INSTALL.md](https://gitlab.example.test/group/repo/-/raw/main/skills/demo/INSTALL.md)。\n\n作者写的说明。\n',
      );
      await build(config, { check: true });
      const first = await hashFiles(path.join(root, 'dist'));
      await build(config);
      expect(await hashFiles(path.join(root, 'dist'))).toEqual(first);
    },
  );

  it.each([undefined, true, { skills: ['demo'] }])(
    'silently skips install docs without an install source (%j)',
    async (options) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { root, config } = await fixture(options);
      config.baseUrl = undefined;
      const readme = '# demo\n\n作者写的说明。\n';
      await writeFile(path.join(root, 'src/README.md'), readme);
      await build(config);
      const output = path.join(root, 'dist/skills/demo');
      await expect(readFile(path.join(output, 'SKILL.md'), 'utf8')).resolves.toContain('# Demo');
      await expect(readFile(path.join(output, 'INSTALL.md'))).rejects.toMatchObject({
        code: 'ENOENT',
      });
      await expect(readFile(path.join(output, 'README.md'), 'utf8')).resolves.toBe(readme);
      expect(warn).not.toHaveBeenCalled();
    },
  );

  it('omits the generated document after disabling installDoc', async () => {
    const { root, config } = await fixture(true);
    const file = path.join(root, 'dist/skills/demo/INSTALL.md');
    const readme = path.join(root, 'dist/skills/demo/README.md');
    await writeFile(path.join(root, 'src/README.md'), '# demo\n\n作者写的说明。\n');
    await build(config);
    await expect(readFile(file, 'utf8')).resolves.toContain('把这个技能装到你自己身上');
    await expect(readFile(readme, 'utf8')).resolves.toContain('把这个技能装到你自己身上');
    config.installDoc = false;
    await build(config);
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readFile(readme, 'utf8')).toBe('# demo\n\n作者写的说明。\n');
    await build(config, { check: true });
  });

  it('reports a configured baseUrl that cannot be used to derive the install source', async () => {
    const { config } = await fixture({ skills: ['demo'] });
    config.baseUrl = 'https://cdn.example.test/skills/{{name}}/';
    await expect(build(config)).rejects.toThrow(
      'demo: install source is unknown, set installDoc.source to provide it',
    );
  });

  it('generates an install doc from installDoc.source without baseUrl', async () => {
    const { root, config } = await fixture({ source: 'https://example.test/skills/{{name}}' });
    config.baseUrl = undefined;
    await build(config);
    await expect(
      readFile(path.join(root, 'dist/skills/demo/INSTALL.md'), 'utf8'),
    ).resolves.toContain(prompt('https://example.test/skills/demo'));
  });

  it.each([undefined, true, false])(
    'uses the explicit installDoc plugin in place of automatic registration (%s)',
    async (automatic) => {
      const { root, config } = await fixture(automatic);
      config.plugins = [
        {
          name: 'test-description',
          apply: (api) => {
            api.addMetadataTransform((frontmatter) => ({ ...frontmatter, description: 'Updated' }));
          },
        },
        installDoc({
          file: 'SETUP.md',
          branch: 'publish/skills',
          source: 'https://example.test/{{name}}',
          text: '{{description}} {{source}}\n',
        }),
      ];
      await writeFile(path.join(root, 'src/README.md'), '# demo\n\n作者写的说明。\n');
      await build(config);
      const output = path.join(root, 'dist/skills/demo');
      await expect(readFile(path.join(output, 'SETUP.md'), 'utf8')).resolves.toBe(
        'Updated https://example.test/demo\n',
      );
      const readme = await readFile(path.join(output, 'README.md'), 'utf8');
      expect(readme).toBe(
        '# demo\n\n## 安装\n\n' +
          promptBlock('https://example.test/demo') +
          '\n\n完整安装流程见 [SETUP.md](https://gitlab.example.test/group/repo/-/raw/main/skills/demo/SETUP.md)。\n\n作者写的说明。\n',
      );
      await expect(readFile(path.join(output, 'INSTALL.md'))).rejects.toMatchObject({
        code: 'ENOENT',
      });
      await build(config, { check: true });
    },
  );

  it('applies a template with variables and skill scoping', async () => {
    const { root, config } = await fixture({
      template: 'partials/install.md',
      skills: ['demo'],
      file: 'SETUP.md',
      source: 'https://example.test/skills/{{name}}',
    });
    await mkdir(path.join(root, 'partials'));
    await writeFile(
      path.join(root, 'partials/install.md'),
      '# {{name}}\n\n{{version}} · {{PROJECT}} · [docs](SKILL.md) · {{source}}\n',
    );
    config.variables = { PROJECT: 'Loom' };
    config.skills.push({ name: 'other', source: 'other' });
    await mkdir(path.join(root, 'other'));
    await writeFile(
      path.join(root, 'other/SKILL.md'),
      skillSource.replace('name: demo', 'name: other'),
    );
    await build(config);
    const doc = await readFile(path.join(root, 'dist/skills/demo/SETUP.md'), 'utf8');
    expect(doc).toBe(
      '# demo\n\n1.0.0 · Loom · [docs](https://gitlab.example.test/group/repo/-/raw/main/skills/demo/SKILL.md) · https://example.test/skills/demo\n',
    );
    await expect(readFile(path.join(root, 'dist/skills/other/SETUP.md'), 'utf8')).rejects.toThrow();
    await expect(
      readFile(path.join(root, 'dist/skills/other/README.md'), 'utf8'),
    ).rejects.toThrow();
  });

  it('prefixes the readme the author wrote and stays idempotent', async () => {
    const { root, config } = await fixture(true);
    await writeFile(path.join(root, 'src/README.md'), '# demo\n\n手写说明。\n');
    await build(config);
    const file = path.join(root, 'dist/skills/demo/README.md');
    const url = 'https://gitlab.example.test/group/repo/-/tree/skill-release/skills/demo';
    const readme = await readFile(file, 'utf8');
    expect(readme).toBe(
      '# demo\n\n## 安装\n\n' +
        promptBlock(url) +
        '\n\n完整安装流程见 [INSTALL.md](https://gitlab.example.test/group/repo/-/raw/main/skills/demo/INSTALL.md)。\n\n手写说明。\n',
    );
    await build(config);
    expect(await readFile(file, 'utf8')).toBe(readme);
    await build(config, { check: true });
  });

  it('leaves a skill without a readme alone', async () => {
    const { root, config } = await fixture(true);
    await build(config);
    await expect(readFile(path.join(root, 'dist/skills/demo/README.md'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    await expect(
      readFile(path.join(root, 'dist/skills/demo/INSTALL.md'), 'utf8'),
    ).resolves.toContain('# 安装 demo');
  });

  it('skips the readme when it is disabled', async () => {
    const { root, config } = await fixture({ readme: false });
    await writeFile(path.join(root, 'src/README.md'), '# demo\n\n作者写的说明。\n');
    await build(config);
    expect(await readFile(path.join(root, 'dist/skills/demo/README.md'), 'utf8')).toBe(
      '# demo\n\n作者写的说明。\n',
    );
    await expect(
      readFile(path.join(root, 'dist/skills/demo/INSTALL.md'), 'utf8'),
    ).resolves.toContain('# 安装 demo');
  });

  it('keeps a hand-written INSTALL.md from the source directory', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { root, config } = await fixture(true);
    await writeFile(path.join(root, 'src/INSTALL.md'), '# 手写安装说明\n');
    await build(config);
    expect(await readFile(path.join(root, 'dist/skills/demo/INSTALL.md'), 'utf8')).toBe(
      '# 手写安装说明\n',
    );
    expect(warn).toHaveBeenCalledWith(
      'Warning: demo: INSTALL.md exists in source or output, install doc skipped',
    );
  });
});
