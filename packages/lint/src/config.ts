import { z } from 'zod';
import { codes } from './codes';
import type { DiagnosticCode } from './codes';

const severitySchema = z.enum(['error', 'warn', 'hint']);
const bytesSchema = z.number().int().nonnegative().safe().optional();

export const budgetConfigSchema = z
  .object({
    unit: z.literal('bytes').optional(),
    entry: bytesSchema,
    reference: bytesSchema,
    total: bytesSchema,
  })
  .strict();

export const lintConfigSchema = z
  .object({
    gate: z.boolean().optional(),
    failOn: severitySchema.optional(),
    budget: budgetConfigSchema.optional(),
    checks: z.record(severitySchema.or(z.literal('off'))).optional(),
    allowPlaceholder: z.array(z.string().min(1)).optional(),
  })
  .strict()
  .superRefine(({ checks }, ctx) => {
    for (const [code, severity] of Object.entries(checks ?? {})) {
      const definition = Object.hasOwn(codes, code) ? codes[code as DiagnosticCode] : undefined;
      const path = ['checks', code];
      if (!definition) {
        ctx.addIssue({ code: 'custom', path, message: 'Unknown check code: ' + code });
      } else if ('mandatory' in definition && severity !== 'error') {
        ctx.addIssue({ code: 'custom', path, message: code + ' is mandatory and must be error' });
      }
    }
  });
