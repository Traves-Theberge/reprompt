import { join } from 'node:path';
import { rewriteLocal } from './rewrite/local.js';
import { rewriteLlm } from './rewrite/llm.js';
import { loadLenses, getLens, type LoadedLens } from './lenses/registry.js';
import { resolveConfig as resolveConfigImpl } from './config/loader.js';
import type { ProjectConfig } from './types/config.js';
import type { RewriteResult } from './types/result.js';

export interface RewriteInput {
  prompt: string;
  cwd: string;
  lensName?: string;
  flags?: Partial<ProjectConfig>;
}

function projectLensDir(cwd: string): string {
  return join(cwd, '.reprompt', 'lenses');
}

export async function rewrite(input: RewriteInput): Promise<RewriteResult> {
  const config = resolveConfigImpl({ cwd: input.cwd, flags: input.flags });

  if (config.mode === 'local') {
    return rewriteLocal(input.prompt);
  }

  const lensName = input.lensName ?? config.defaultLens;
  const lens = getLens(lensName, projectLensDir(input.cwd));
  if (!lens) {
    throw new Error(`unknown lens "${lensName}"`);
  }

  return rewriteLlm(input.prompt, lens, config);
}

export function listLenses(cwd?: string): LoadedLens[] {
  return loadLenses(cwd ? projectLensDir(cwd) : undefined);
}

export const resolveConfig = resolveConfigImpl;
export type { ProjectConfig, RewriteResult, LoadedLens };
