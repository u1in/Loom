export const codes = {
  LOOM101: {
    title: 'Unresolved placeholder',
    defaultSeverity: 'error',
    defaultEnabled: true,
    mandatory: true,
    rationale: 'An unresolved template or example value can make an artifact unusable.',
  },
  LOOM102: {
    title: 'Context budget exceeded',
    defaultSeverity: 'error',
    defaultEnabled: true,
    rationale: 'An explicit budget limits the amount of context a skill consumes.',
  },
  LOOM103: {
    title: 'Unreferenced Markdown',
    defaultSeverity: 'warn',
    defaultEnabled: true,
    rationale: 'A reference can be missed by users reading the skill documents.',
  },
  LOOM104: {
    title: 'Broken link or heading anchor',
    defaultSeverity: 'error',
    defaultEnabled: true,
    mandatory: true,
    rationale: 'A local link needs a valid destination in the artifact.',
  },
} as const;

export type DiagnosticCode = keyof typeof codes;
