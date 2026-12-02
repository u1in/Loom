import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build, hashFiles } from '../src/pipeline';
import { prefixPlugin } from '../../plugin-prefix/src';
import { suffixPlugin } from '../../plugin-suffix/src';
import type { LoadedConfig } from '../src/types';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const fixture = async (body: string) => {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'loom-import-test-'));
  roots.push(rootDir);
  const write = async (file: string, content: string) => {
    const target = path.join(rootDir, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  };
  const writeSkill = (name: string, body: string) =>
    write(
      'src/' + name + '/SKILL.md',
      '---\nname: ' + name + '\nmetadata:\n  version: 0.1.0\n---\n\n' + body,
    );
  await writeSkill('demo', body);
  const config: LoadedConfig = {
    rootDir,
    output: 'out',
    skills: [{ name: 'demo', source: 'src/demo' }],
    installDoc: false,
  };
  return {
    config,
    output: path.join(rootDir, 'out/skills/demo'),
    write,
    writeSkill,
  };
};

describe('Markdown imports', () => {
  it('expands a partial at the author-selected position and bundles references per skill', async () => {
    const { config, output, write, writeSkill } = await fixture(
      [
        '# Demo',
        '',
        'Before preflight.',
        '',
        '<!-- <import src="./partials/preflight.md" /> -->',
        '',
        'After preflight.',
        '',
        '<!-- <import src="./partials/windows wsl.md" when="遇到 {{ENV}} 路径问题时" /> -->',
        '',
        '<!-- <import src="./partials/windows wsl.md" when="遇到权限问题时" /> -->',
        '',
        '[Published doc](other.md)',
        '',
        '```md',
        '<!-- <import src="./partials/not-present.md" /> -->',
        '```',
      ].join('\n'),
    );
    config.variables = { ENV: 'WSL' };
    config.baseUrl = 'https://docs.test/skills/{{name}}/';
    config.installDoc = false;
    config.skills.push({ name: 'another', source: 'src/another' });
    await writeSkill('another', '# Another');
    await write('partials/preflight.md', '## Preflight\n\nCheck {{name}}.\n');
    await write(
      'partials/windows wsl.md',
      '# Windows / WSL\n\nGuide content for {{name}}.\n\n[Local doc](other.md#details)\n',
    );
    await write('src/demo/other.md', '# Details\n');

    await build(config);
    const actual = await readFile(path.join(output, 'SKILL.md'), 'utf8');
    expect(actual).toContain(
      'Before preflight.\n\n## Preflight\n\nCheck demo.\n\nAfter preflight.',
    );
    for (const condition of ['遇到 WSL 路径问题时', '遇到权限问题时'])
      expect(actual).toContain(
        condition + '，阅读 [Windows / WSL](references/loom/windows%20wsl.md)。',
      );
    expect(actual).toContain('[Published doc](https://docs.test/skills/demo/other.md)');
    expect(actual).toContain('<!-- <import src="./partials/not-present.md" /> -->');
    expect(actual).not.toContain('Guide content');
    const guide = await readFile(path.join(output, 'references/loom/windows wsl.md'), 'utf8');
    expect(guide).toContain('Guide content for demo.');
    expect(guide).toContain('[Local doc](../../other.md#details)');
    expect(Object.keys(await hashFiles(output))).toEqual([
      'SKILL.md',
      'other.md',
      'references/loom/windows wsl.md',
      'scripts/check-updates.mjs',
    ]);
    expect(Object.keys(await hashFiles(path.join(output, '../another')))).toEqual([
      'SKILL.md',
      'scripts/check-updates.mjs',
    ]);
    await build(config, { check: true });
    await build(config, { checkDeterminism: true });
    await write('partials/windows wsl.md', '# Updated\n');
    await expect(build(config, { check: true })).rejects.toThrow('out of date');
  });

  it.each([
    ['<!-- <import src="missing.md" /> -->', 'cannot read Markdown import'],
    ['<!-- <import src="../outside.md" /> -->', 'project-relative Markdown path'],
    ['<!-- <import src="guide.md" when=" " /> -->', 'expected <import'],
    ['Paragraph <!-- <import src="guide.md" /> -->', 'standalone Markdown block'],
  ])('validates directive %s', async (body, message) => {
    const { config } = await fixture(body);
    await expect(build(config)).rejects.toThrow(message);
  });

  it('rejects shared references that would overwrite an existing file', async () => {
    const { config, write } = await fixture(
      '<!-- <import src="shared/guide.md" when="需要时" /> -->',
    );
    await write('shared/guide.md', '# Guide\n');
    await write('src/demo/references/loom/guide.md', '# Existing guide\n');
    await expect(build(config)).rejects.toThrow('import conflicts with source output');
  });

  it('preserves the location of a standalone import in a list item', async () => {
    const { config, output, write } = await fixture(
      '- First step.\n\n  <!-- <import src="shared/guide.md" when="需要时" /> -->\n\n- Next step.\n',
    );
    await write('shared/guide.md', 'Details.\n');
    await build(config);
    const actual = await readFile(path.join(output, 'SKILL.md'), 'utf8');
    expect(actual).toMatch(
      /([-*]) First step\.\n\n +需要时，阅读 \[guide\]\(references\/loom\/guide\.md\)。\n\n\1 Next step\./,
    );
  });
});

describe('fixed placement plugins', () => {
  it('places plugin content in registration order and scopes it to the configured skills', async () => {
    const { config, output, write, writeSkill } = await fixture('# Demo\n\nSkill body.\n');
    config.environment = false;
    config.interaction = false;
    config.skills.push({ name: 'other', source: 'src/other' });
    await writeSkill('other', '# Other\n\nOther body.\n');
    await write('shared/prefix.md', 'File prefix.\n');
    await write('shared/suffix.md', 'File suffix.\n');
    config.plugins = [
      prefixPlugin({ content: ['Global prefix.'] }),
      prefixPlugin({
        skills: ['demo'],
        content: [{ file: 'shared/prefix.md' }, 'Plugin top.'],
      }),
      suffixPlugin({ skills: ['demo'], content: ['Plugin bottom.', { file: 'shared/suffix.md' }] }),
    ];
    await build(config);
    const actual = await readFile(path.join(output, 'SKILL.md'), 'utf8');
    expect(actual).toContain(
      '# Demo\n\nGlobal prefix.\n\nFile prefix.\n\nPlugin top.\n\nSkill body.\n\nPlugin bottom.\n\nFile suffix.\n',
    );
    const other = await readFile(path.join(output, '../other/SKILL.md'), 'utf8');
    expect(other).toContain('# Other\n\nGlobal prefix.\n\nOther body.\n');
    expect(other).not.toContain('Plugin');
    expect(other).not.toContain('File');
  });
});
