import type { Root } from 'mdast';
import frontmatter from 'remark-frontmatter';
import parse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';
import {
  checkUpdates,
  resolveUpstream,
  type CheckUpdatesAPI,
  type CheckUpdatesEmitContext,
} from '../src/index';
import { renderRuntime } from '../src/runtime';

const processor = unified().use(parse).use(frontmatter);

const createHarness = (names: string[]) => {
  const transforms: {
    run: (tree: Root, ctx: { skillName: string }) => Root;
    phase?: 'before-replace' | 'after-replace';
  }[] = [];
  const emitters: ((ctx: CheckUpdatesEmitContext) => void | Promise<void>)[] = [];
  const warnings: string[] = [];
  const api: CheckUpdatesAPI = {
    ctx: {
      config: { skills: names.map((name) => ({ name })) },
      logger: {
        warn: (message: string) => {
          warnings.push(message);
        },
      },
    },
    addTransform: (fn, options) => {
      transforms.push({ run: fn, phase: options?.phase });
    },
    onEmitFiles: (fn) => {
      emitters.push(fn);
    },
  };
  return { api, transforms, emitters, warnings };
};

const emitFrom = async (
  emitters: ((ctx: CheckUpdatesEmitContext) => void | Promise<void>)[],
  skillName: string,
  options: { baseUrl?: string; existing?: string[] } = {},
) => {
  const emitted = new Map<string, string>();
  const ctx: CheckUpdatesEmitContext = {
    skillName,
    metadata: {},
    baseUrl: options.baseUrl,
    hasOutputFile: (file) => (options.existing ?? []).includes(file),
    emit: (file, content) => {
      emitted.set(file, String(content));
    },
  };
  for (const fn of emitters) await fn(ctx);
  return emitted;
};

const onlyTransform = (harness: ReturnType<typeof createHarness>) => {
  const [transform] = harness.transforms;
  if (!transform) throw new Error('no transform registered');
  return transform;
};

describe('resolveUpstream', () => {
  it('appends SKILL.md to the publish URL', () => {
    expect(resolveUpstream('https://git.example/skills/foo')).toBe(
      'https://git.example/skills/foo/SKILL.md',
    );
    expect(resolveUpstream('https://git.example/skills/foo/')).toBe(
      'https://git.example/skills/foo/SKILL.md',
    );
  });

  it('prefers an explicit source and returns nothing without one', () => {
    expect(resolveUpstream('https://git.example/skills/foo/', 'https://raw/x/SKILL.md')).toBe(
      'https://raw/x/SKILL.md',
    );
    expect(resolveUpstream(undefined)).toBeUndefined();
  });
});

describe('checkUpdates', () => {
  it('emits the script and injects one notice paragraph', async () => {
    const harness = createHarness(['demo']);
    checkUpdates().apply(harness.api);
    const emitted = await emitFrom(harness.emitters, 'demo', {
      baseUrl: 'https://git.example/skills/demo/',
    });
    const runtime = emitted.get('scripts/check-updates.mjs');
    expect(runtime).toContain('https://git.example/skills/demo/SKILL.md');
    expect(runtime).not.toContain('{{');
    expect(runtime).toContain('ttlHours: 1,');

    expect(harness.transforms).toHaveLength(1);
    const tree = processor.parse(
      ['---', 'name: demo', '---', '', '# Demo', '', '第一步。', ''].join('\n'),
    );
    const result = onlyTransform(harness).run(tree, { skillName: 'demo' });
    expect(result.children[2]?.type).toBe('paragraph');
    expect(JSON.stringify(result.children[2])).toContain('scripts/check-updates.mjs');
    expect(JSON.stringify(result.children[3])).toContain('第一步。');
  });

  it('honours a custom file path and an explicit source', async () => {
    const harness = createHarness(['demo']);
    checkUpdates({
      file: 'tools/update.js',
      source: 'https://raw.example/demo/SKILL.md',
      ttlHours: 24,
      notice: '先跑一下 `node tools/update.js`。',
    }).apply(harness.api);
    const emitted = await emitFrom(harness.emitters, 'demo');
    expect([...emitted.keys()]).toEqual(['tools/update.js']);
    expect(emitted.get('tools/update.js')).toContain('https://raw.example/demo/SKILL.md');
    expect(emitted.get('tools/update.js')).toContain('ttlHours: 24,');
    const tree = processor.parse(['---', 'name: demo', '---', '', '# Demo', ''].join('\n'));
    const result = onlyTransform(harness).run(tree, { skillName: 'demo' });
    expect(result.children[1]?.type).toBe('heading');
    expect(JSON.stringify(result.children[2])).toContain('tools/update.js');
  });

  it('skips the notice when asked to', () => {
    const harness = createHarness(['demo']);
    checkUpdates({ notice: false }).apply(harness.api);
    expect(harness.transforms).toHaveLength(0);
  });

  it('only touches the listed skills', async () => {
    const harness = createHarness(['demo', 'other']);
    checkUpdates({ skills: ['other'] }).apply(harness.api);
    const emitted = await emitFrom(harness.emitters, 'demo', {
      baseUrl: 'https://git.example/skills/demo/',
    });
    expect(emitted.size).toBe(0);
    const tree = processor.parse(['---', 'name: demo', '---', '', '# Demo', ''].join('\n'));
    const result = onlyTransform(harness).run(tree, { skillName: 'demo' });
    expect(result.children).toHaveLength(2);
  });

  it('fails the build when no upstream can be resolved', () => {
    const harness = createHarness(['demo']);
    checkUpdates().apply(harness.api);
    return expect(emitFrom(harness.emitters, 'demo')).rejects.toThrow(/source is unknown/);
  });

  it('keeps an existing file and warns', async () => {
    const harness = createHarness(['demo']);
    checkUpdates().apply(harness.api);
    const emitted = await emitFrom(harness.emitters, 'demo', {
      baseUrl: 'https://git.example/skills/demo/',
      existing: ['scripts/check-updates.mjs'],
    });
    expect(emitted.size).toBe(0);
    expect(harness.warnings[0]).toContain('scripts/check-updates.mjs');
  });

  it('rejects unknown skills and unusable file paths', () => {
    expect(() => checkUpdates({ skills: ['missing'] }).apply(createHarness(['demo']).api)).toThrow(
      /Unknown skill/,
    );
    expect(() => checkUpdates({ file: 'SKILL.md' })).toThrow(/\.mjs or \.js/);
    expect(() => checkUpdates({ ttlHours: -1 })).toThrow();
  });
});

describe('renderRuntime', () => {
  it('is byte-stable and resolves SKILL.md from the script depth', () => {
    const input = {
      name: 'demo',
      upstream: 'https://git.example/skills/demo/SKILL.md',
      ttlHours: 24,
      timeoutMs: 3000,
      depth: 2,
    };
    const first = renderRuntime(input);
    expect(renderRuntime(input)).toBe(first);
    expect(first).toContain('"../../SKILL.md"');
  });
});
