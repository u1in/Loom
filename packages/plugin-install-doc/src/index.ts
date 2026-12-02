import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { deriveSource, renderInstallDoc, renderInstallReadme } from './render';

export interface InstallDocOptions {
  file?: string;
  readme?: string | false;
  branch?: string;
  source?: string;
  template?: string;
  text?: string;
  skills?: string[];
}

interface InstallDocEmitContext {
  skillName: string;
  version: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly baseUrl?: string;
  interpolate(text: string): string;
  hasOutputFile(path: string): boolean;
  emit(path: string, content: string): void;
  readSource(path: string): Promise<string>;
}

interface InstallDocPluginAPI {
  readonly ctx: {
    config: {
      rootDir: string;
      skills: readonly { name: string; entry?: string }[];
    };
    logger: { warn(message: string): void };
    variables: Record<string, string>;
  };
  onEmitFiles(fn: (ctx: InstallDocEmitContext) => void | Promise<void>): void;
}

export const INSTALL_DOC_PLUGIN_NAME = 'loom:install-doc';

const markdownFile = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]*\.md$/);

export const installDocOptionsSchema = z
  .object({
    file: markdownFile.optional(),
    readme: z.union([z.literal(false), markdownFile]).optional(),
    branch: z.string().trim().min(1).optional(),
    source: z.string().min(1).optional(),
    template: z.string().min(1).optional(),
    text: z.string().min(1).optional(),
    skills: z.array(z.string()).optional(),
  })
  .strict()
  .refine(
    (options) => !(options.template && options.text),
    'template and text are mutually exclusive',
  )
  .refine(
    (options) =>
      options.readme === false ||
      (options.readme ?? 'README.md') !== (options.file ?? 'INSTALL.md'),
    'readme and file must be different files',
  );

export const installDoc = (input: InstallDocOptions = {}) => {
  const options = installDocOptionsSchema.parse(input);
  const file = options.file ?? 'INSTALL.md';
  const readme = options.readme === false ? undefined : (options.readme ?? 'README.md');

  return {
    name: INSTALL_DOC_PLUGIN_NAME,
    priority: 'early' as const,
    apply: (api: InstallDocPluginAPI) => {
      const { config, logger, variables } = api.ctx;
      const entries = new Map(config.skills.map((skill) => [skill.name, skill.entry]));
      for (const name of options.skills ?? [])
        if (!entries.has(name)) throw new Error('Unknown skill: ' + name);
      api.onEmitFiles(async (ctx) => {
        if (options.skills && !options.skills.includes(ctx.skillName)) return;
        const source = options.source
          ? ctx.interpolate(options.source)
          : deriveSource(ctx.baseUrl, options.branch);
        if (!source && !ctx.baseUrl) return;
        if (!source)
          throw new Error(
            ctx.skillName + ': install source is unknown, set installDoc.source to provide it',
          );
        const entry = entries.get(ctx.skillName);
        const description =
          typeof ctx.metadata.description === 'string' ? ctx.metadata.description : undefined;
        const template = options.template
          ? await readFile(path.resolve(config.rootDir, options.template), 'utf8')
          : options.text;
        if (file === entry || ctx.hasOutputFile(file))
          logger.warn(
            ctx.skillName + ': ' + file + ' exists in source or output, install doc skipped',
          );
        else
          ctx.emit(
            file,
            renderInstallDoc({
              name: ctx.skillName,
              version: ctx.version,
              description,
              source,
              template,
              variables,
              warn: logger.warn,
            }),
          );
        if (!readme) return;
        if (readme === entry)
          throw new Error(
            ctx.skillName + ': ' + readme + ' is the skill entry, fix installDoc.readme',
          );
        if (!ctx.hasOutputFile(readme)) return;
        const existing = await ctx.readSource(readme).catch(() => undefined);
        if (existing === undefined) {
          logger.warn(ctx.skillName + ': ' + readme + ' unreadable, install prompt skipped');
          return;
        }
        ctx.emit(readme, renderInstallReadme({ source, file, existing }));
      });
    },
  };
};
