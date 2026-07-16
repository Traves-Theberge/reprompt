import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { load as parseYaml } from 'js-yaml';
import { ProjectConfigSchema, type ProjectConfig } from '../types/config.js';

function readYamlIfExists(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {};
  try {
    const raw = parseYaml(readFileSync(path, 'utf8'));
    return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`invalid config at ${path}: ${message}`);
  }
}

export function resolveConfig(opts: {
  cwd: string;
  homeDir?: string;
  flags?: Partial<ProjectConfig>;
}): ProjectConfig {
  const home = opts.homeDir ?? process.env.HOME ?? '';
  const globalConfig = readYamlIfExists(join(home, '.config', 'reprompt', 'config.yaml'));
  const projectConfig = readYamlIfExists(join(opts.cwd, '.reprompt', 'config.yaml'));
  const flags = opts.flags ?? {};

  // Filter out undefined values from flags so they don't override project config
  const definedFlags = Object.fromEntries(
    Object.entries(flags).filter(([, v]) => v !== undefined)
  );

  const merged = {
    ...globalConfig,
    ...projectConfig,
    ...definedFlags,
  };

  return ProjectConfigSchema.parse(merged);
}
