import { compareText } from './artifact';
import { CHECKS } from './checks';
import { lintConfigSchema } from './config';
import type { Artifact, Diagnostic, LintOptions, Severity } from './types';

const severityOrder: Record<Severity, number> = { hint: 0, warn: 1, error: 2 };

export const sortDiagnostics = (diagnostics: readonly Diagnostic[]): Diagnostic[] =>
  [...diagnostics].sort(
    (a, b) =>
      compareText(a.file, b.file) ||
      (a.line ?? 0) - (b.line ?? 0) ||
      compareText(a.code, b.code) ||
      compareText(a.message, b.message),
  );

export const diagnosticFingerprint = ({ code, file }: Diagnostic): string => code + '|' + file;

export const hasBlockingDiagnostics = (
  diagnostics: readonly Diagnostic[],
  { gate = false, failOn = 'error' }: { gate?: boolean; failOn?: Severity } = {},
): boolean =>
  diagnostics.some(
    ({ mandatory, severity }) =>
      (mandatory && severity === 'error') ||
      (gate && severityOrder[severity] >= severityOrder[failOn]),
  );

export const lint = async (
  artifact: Artifact,
  options: LintOptions = {},
): Promise<Diagnostic[]> => {
  const { baseline, baseUrl, ...config } = options;
  const validated = lintConfigSchema.parse(config);
  const diagnostics: Diagnostic[] = [];
  for (const check of CHECKS) {
    const setting = validated.checks?.[check.code];
    if (setting === 'off' || (!setting && !check.defaultEnabled)) continue;
    const severity = setting ?? check.defaultSeverity;
    await check.run({
      artifact,
      options: { ...validated, baseline, baseUrl },
      emit: (input) => {
        diagnostics.push({
          ...input,
          code: check.code,
          severity,
          ...(check.mandatory && { mandatory: true }),
        });
      },
    });
  }

  const sorted = sortDiagnostics(diagnostics);
  if (!baseline) return sorted;
  const remaining = new Map(Object.entries(baseline));
  return sorted.filter((diagnostic) => {
    if (diagnostic.mandatory) return true;
    const key = diagnosticFingerprint(diagnostic);
    const count = remaining.get(key) ?? 0;
    if (count <= 0) return true;
    remaining.set(key, count - 1);
    return false;
  });
};
