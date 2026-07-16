import { buildRegistry } from './registry.js';
import type { ProjectConfig } from '../types/config.js';

type ModelId = Parameters<ReturnType<typeof buildRegistry>['languageModel']>[0];

export function resolveModel(config: ProjectConfig) {
  const registry = buildRegistry(config);
  return registry.languageModel(`${config.provider}:${config.model}` as ModelId);
}
