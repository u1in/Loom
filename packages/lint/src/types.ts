import type { Root } from 'mdast';

export type Severity = 'error' | 'warn' | 'hint';

export interface LinkRef {
  url: string;
  line: number;
  column: number;
}

export interface ArtifactFile {
  path: string;
  kind: 'markdown' | 'asset';
  size: number;
  text?: string;
  readonly tree?: Root;
  readonly frontmatter?: Record<string, unknown>;
  readonly links?: readonly LinkRef[];
  readonly headingSlugs?: readonly string[];
}

export interface Artifact {
  name: string;
  dir: string;
  entry: ArtifactFile;
  files: ReadonlyMap<string, ArtifactFile>;
}

export interface BudgetConfig {
  unit?: 'bytes';
  entry?: number;
  reference?: number;
  total?: number;
}

export interface LintConfig {
  gate?: boolean;
  failOn?: Severity;
  budget?: BudgetConfig;
  checks?: Record<string, Severity | 'off'>;
  allowPlaceholder?: string[];
}

export interface LintOptions extends LintConfig {
  /** Allowed counts indexed by diagnosticFingerprint(). */
  baseline?: Readonly<Record<string, number>>;
  /** Publishing URL for this artifact, used when matching rewritten references. */
  baseUrl?: string;
}

export interface DiagnosticInput {
  file: string;
  line?: number;
  column?: number;
  message: string;
  hint?: string;
  data?: Record<string, unknown>;
}

export interface Diagnostic extends DiagnosticInput {
  code: string;
  severity: Severity;
  mandatory?: true;
}

export interface CheckContext {
  artifact: Artifact;
  options: LintOptions;
  emit(diagnostic: DiagnosticInput): void;
}

export interface Check {
  code: string;
  defaultSeverity: Severity;
  defaultEnabled: boolean;
  mandatory?: true;
  run(ctx: CheckContext): void | Promise<void>;
}
