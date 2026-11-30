import { codes } from '../codes';
import { budgetConfigSchema } from '../config';
import { isReference } from '../links';
import type { ArtifactFile, Check } from '../types';

const readField = (value: unknown, key: string): unknown =>
  value && typeof value === 'object' && Object.hasOwn(value, key)
    ? (value as Record<string, unknown>)[key]
    : undefined;

export const estimateTokens = (text: string): number => {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if ((cp >= 0x2e80 && cp <= 0x9fff) || (cp >= 0xf900 && cp <= 0xfaff)) cjk++;
    else other++;
  }
  return Math.ceil(cjk + other / 4);
};

export const budget: Check = {
  code: 'LOOM102',
  ...codes.LOOM102,
  run: ({ artifact, options, emit }) => {
    const metadata = artifact.entry.frontmatter?.metadata;
    const override = readField(readField(metadata, 'loom'), 'budget');
    const parsed = budgetConfigSchema.optional().safeParse(override);
    if (!parsed.success)
      throw new Error('SKILL.md: invalid metadata.loom.budget', { cause: parsed.error });

    const limits = { ...options.budget, ...parsed.data };
    if (limits.entry === undefined && limits.reference === undefined && limits.total === undefined)
      return;

    let largestRef: ArtifactFile | undefined;
    const markdown: ArtifactFile[] = [];
    for (const file of artifact.files.values()) {
      if (file.kind !== 'markdown') continue;
      markdown.push(file);
      if (isReference(file.path) && (!largestRef || largestRef.size < file.size)) largestRef = file;
    }

    const report = (
      tier: 'entry' | 'reference' | 'total',
      file: string,
      bytes: number,
      getTokens: () => number,
    ) => {
      const limit = limits[tier];
      if (limit === undefined || bytes <= limit) return;
      emit({
        file,
        message: tier + ' budget exceeded: ' + bytes + ' bytes (limit ' + limit + ')',
        hint: 'Reduce the Markdown content or revise the declared budget.',
        data: { tier, bytes, limit, tokens: getTokens() },
      });
    };

    const { entry } = artifact;
    report('entry', entry.path, entry.size, () => estimateTokens(entry.text!));
    if (largestRef) {
      const { path, size, text } = largestRef;
      report('reference', path, size, () => estimateTokens(text!));
    }
    report(
      'total',
      entry.path,
      markdown.reduce((sum, file) => sum + file.size, 0),
      () => markdown.reduce((sum, file) => sum + estimateTokens(file.text!), 0),
    );
  },
};
