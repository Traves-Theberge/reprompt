import { describe, it, expect, vi, beforeEach } from 'vitest';

const { languageModel, buildRegistry } = vi.hoisted(() => {
  const languageModel = vi.fn((modelString: string) => ({ __modelString: modelString }));
  const buildRegistry = vi.fn(() => ({ languageModel }));
  return { languageModel, buildRegistry };
});

vi.mock('../../src/providers/registry.js', () => ({ buildRegistry }));

import { resolveModel } from '../../src/providers/resolve.js';
import { ProjectConfigSchema } from '../../src/types/config.js';

beforeEach(() => vi.clearAllMocks());

describe('resolveModel', () => {
  it('resolves "<provider>:<model>" from config', () => {
    const config = ProjectConfigSchema.parse({ provider: 'anthropic', model: 'claude-opus-4-6' });
    resolveModel(config);
    expect(languageModel).toHaveBeenCalledWith('anthropic:claude-opus-4-6');
  });
});
