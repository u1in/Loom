import { sortDiagnostics } from './lint';
import type { Diagnostic, Severity } from './types';

export const format = (
  diagnostics: readonly Diagnostic[],
  style: 'pretty' | 'json' = 'pretty',
): string => {
  const sorted = sortDiagnostics(diagnostics);
  if (style === 'json') {
    return JSON.stringify(
      sorted.map(({ code, severity, file, line, column, message, hint, data, mandatory }) => ({
        code,
        severity,
        file,
        line,
        column,
        message,
        hint,
        data,
        mandatory,
      })),
    );
  }
  const counts: Record<Severity, number> = { error: 0, warn: 0, hint: 0 };
  const lines = sorted.map(({ code, severity, file, line, column, message, hint }) => {
    counts[severity]++;
    const location =
      line === undefined ? file : [file, line, column].filter((v) => v !== undefined).join(':');
    return location + ' ' + severity + ' ' + code + ' ' + message + (hint ? '\n  ' + hint : '');
  });
  lines.push(
    Object.entries(counts)
      .map(([severity, count]) => count + ' ' + severity)
      .join(', '),
  );
  return lines.join('\n');
};
