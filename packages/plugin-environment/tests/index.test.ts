import { describe, expect, it } from 'vitest';
import type { Root } from 'mdast';
import { environmentPlugin, ENVIRONMENT_PLUGIN_NAME } from '../src/index';
import { ENVIRONMENT_GUIDE } from '../src/guide';

const capture = () => {
  const transforms: ((tree: Root, ctx: { skillName: string }) => Root)[] = [];
  const api = {
    ctx: { config: { rootDir: '.', skills: [{ name: 'demo' }, { name: 'other' }] } },
    addTransform: (fn: (tree: Root, ctx: { skillName: string }) => Root) => {
      transforms.push(fn);
    },
  };
  return { api, transforms };
};

const document = () =>
  ({
    type: 'root',
    children: [
      { type: 'yaml', value: 'name: demo' },
      { type: 'heading', depth: 1, children: [{ type: 'text', value: 'Demo' }] },
      { type: 'paragraph', children: [{ type: 'text', value: '业务第一步。' }] },
    ],
  }) as unknown as Root;

describe('environmentPlugin', () => {
  it('declares its name and the late level', () => {
    const plugin = environmentPlugin();
    expect(plugin.name).toBe(ENVIRONMENT_PLUGIN_NAME);
    expect(plugin.priority).toBe('early');
  });

  it('inserts the guide right after the first heading', async () => {
    const { api, transforms } = capture();
    await environmentPlugin().apply(api);
    const tree = document();
    const children = transforms[0]?.(tree, { skillName: 'demo' })?.children ?? [];
    expect(children[0]).toMatchObject({ type: 'yaml' });
    expect(children[1]).toMatchObject({ type: 'heading' });
    expect(JSON.stringify(children[2])).toContain('确认执行环境');
    expect(JSON.stringify(children.at(-1))).toContain('业务第一步。');
    expect(children.length).toBeGreaterThan(3);
  });

  it('takes custom content', async () => {
    const { api, transforms } = capture();
    await environmentPlugin({ content: '## 自定义环境段\n\n正文。' }).apply(api);
    const result = transforms[0]?.(document(), { skillName: 'demo' });
    expect(JSON.stringify(result?.children[2])).toContain('自定义环境段');
  });

  it('rejects an unknown skill in scope', async () => {
    const { api } = capture();
    await expect(environmentPlugin({ skills: ['missing'] }).apply(api)).rejects.toThrow(
      /Unknown skill/,
    );
  });

  it('keeps the commands the guide relies on', () => {
    expect(ENVIRONMENT_GUIDE).toContain('uname -s');
    expect(ENVIRONMENT_GUIDE).toContain('WSL_DISTRO_NAME');
    expect(ENVIRONMENT_GUIDE).toContain('wsl.exe --list --verbose');
    expect(ENVIRONMENT_GUIDE).toContain('OSVersion.Platform');
    expect(ENVIRONMENT_GUIDE).not.toContain('{{');
  });
});
