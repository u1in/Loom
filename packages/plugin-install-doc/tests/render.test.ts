import { describe, it, expect, vi } from 'vitest';
import {
  deriveSource,
  renderInstallDoc,
  renderInstallPrompt,
  renderInstallReadme,
} from '../src/render';

describe('deriveSource', () => {
  it('uses a custom GitLab branch and preserves the repository subgroups and Skill directory', () => {
    expect(
      deriveSource(
        'https://gitlab.example.com/group/subgroup/repo/-/raw/main/skills/demo/',
        'publish/skills',
      ),
    ).toBe('https://gitlab.example.com/group/subgroup/repo/-/tree/publish/skills/skills/demo');
  });

  it('uses the configured branch when it is already present in the raw URL', () => {
    expect(
      deriveSource(
        'https://raw.githubusercontent.com/u1in/Loom/refs/heads/publish/skills/skills/demo/',
        'publish/skills',
      ),
    ).toBe('https://github.com/u1in/Loom/tree/publish/skills/skills/demo');
  });

  it('defaults to skill-release in GitHub tree links from raw and blob addresses', () => {
    const tree = 'https://github.com/u1in/Loom/tree/skill-release/skills/demo';
    expect(deriveSource('https://raw.githubusercontent.com/u1in/Loom/v1/skills/demo/')).toBe(tree);
    expect(
      deriveSource('https://raw.githubusercontent.com/u1in/Loom/refs/tags/v1/skills/demo/'),
    ).toBe(tree);
    expect(deriveSource('https://github.com/u1in/Loom/raw/v1/skills/demo/')).toBe(tree);
    expect(deriveSource('https://github.com/u1in/Loom/raw/refs/heads/main/skills/demo/')).toBe(
      tree,
    );
    expect(deriveSource('https://github.com/u1in/Loom/raw/archive%2Fold/skills/demo/')).toBe(tree);
    expect(deriveSource('https://github.com/u1in/Loom/blob/v1/skills/demo/')).toBe(tree);
  });

  it('returns undefined for unknown hosts and missing baseUrl', () => {
    expect(deriveSource('https://cdn.example.com/skills/{{name}}/')).toBeUndefined();
    expect(deriveSource(undefined)).toBeUndefined();
    expect(deriveSource('not a url')).toBeUndefined();
  });
});

const source = 'https://gitlab.example.com/group/repo.git';
const base = { name: 'demo', version: '1.0.0', description: '演示用 Skill', source };

describe('renderInstallPrompt', () => {
  it('asks the harness to install the skill and verify it', () => {
    expect(renderInstallPrompt(source)).toBe('把这个技能装到你自己身上，装完确认它能用：' + source);
  });
});

describe('renderInstallDoc', () => {
  it('renders a harness-agnostic guide without inventing paths or commands', () => {
    const doc = renderInstallDoc(base);
    expect(
      doc.startsWith('# 安装 demo\n\n把这个技能装到你自己身上，装完确认它能用：' + source),
    ).toBe(true);
    expect(doc).toContain('Claude Code、Codex、Cursor、WorkBuddy');
    expect(doc).toContain('不要凭印象猜');
    expect(doc).toContain('让 harness 读它自己的配置或帮助信息');
    expect(doc).toContain('- [ ] harness 能列出 `demo`');
    expect(doc).not.toContain('{{');
    expect(doc).not.toMatch(/~\/\.|\/Library\/|AppData/);
    expect(doc.endsWith('\n')).toBe(true);
  });

  it('interpolates templates and keeps unknown variables', () => {
    const warn = vi.fn();
    const doc = renderInstallDoc({
      ...base,
      template: '{{name}}@{{version}} {{description}} {{EXTRA}} {{source}}\n',
      variables: { EXTRA: 'extra' },
      warn,
    });
    expect(doc).toBe('demo@1.0.0 演示用 Skill extra https://gitlab.example.com/group/repo.git\n');
    const unknown = renderInstallDoc({ ...base, template: '{{MISSING}}', warn });
    expect(unknown).toBe('{{MISSING}}\n');
    expect(warn).toHaveBeenCalledWith('install doc: unknown variable MISSING');
  });
});

describe('renderInstallReadme', () => {
  const file = 'INSTALL.md';
  const block = ['```text', '把这个技能装到你自己身上，装完确认它能用：' + source, '```'].join(
    '\n',
  );
  const section = ['## 安装', '', block, '', '完整安装流程见 [INSTALL.md](INSTALL.md)。'].join(
    '\n',
  );

  it('inserts the prompt after the title of the readme the author wrote', () => {
    expect(renderInstallReadme({ source, file, existing: '# demo\n\n作者写的说明。\n' })).toBe(
      '# demo\n\n' + section + '\n\n作者写的说明。\n',
    );
    expect(renderInstallReadme({ source, file, existing: '# demo\n' })).toBe(
      '# demo\n\n' + section + '\n',
    );
  });

  it('inserts the prompt at the very top when the readme has no title', () => {
    expect(renderInstallReadme({ source, file, existing: '作者写的说明。\n' })).toBe(
      section + '\n\n作者写的说明。\n',
    );
  });

  it('does not insert the prompt twice', () => {
    const existing = '# demo\n\n作者写的说明。\n';
    const once = renderInstallReadme({ source, file, existing });
    expect(renderInstallReadme({ source, file, existing: once })).toBe(once);
  });

  it('links the custom install document name', () => {
    expect(
      renderInstallReadme({ source, file: 'SETUP.md', existing: '# demo\n\n作者写的说明。\n' }),
    ).toContain('完整安装流程见 [SETUP.md](SETUP.md)。');
  });
});
