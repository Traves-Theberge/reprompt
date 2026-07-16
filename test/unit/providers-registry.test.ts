import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  createProviderRegistry,
  createAnthropic,
  createOpenAI,
  createAzure,
  createAmazonBedrock,
  createVertex,
  createOpenAICompatible,
} = vi.hoisted(() => ({
  createProviderRegistry: vi.fn((providers) => ({ __providers: providers })),
  createAnthropic: vi.fn((opts) => ({ __kind: 'anthropic', ...opts })),
  createOpenAI: vi.fn((opts) => ({ __kind: 'openai', ...opts })),
  createAzure: vi.fn((opts) => ({ __kind: 'azure', ...opts })),
  createAmazonBedrock: vi.fn((opts) => ({ __kind: 'bedrock', ...opts })),
  createVertex: vi.fn((opts) => ({ __kind: 'vertex', ...opts })),
  createOpenAICompatible: vi.fn((opts) => ({ __kind: 'custom', ...opts })),
}));

vi.mock('ai', () => ({ createProviderRegistry }));
vi.mock('@ai-sdk/anthropic', () => ({ createAnthropic }));
vi.mock('@ai-sdk/openai', () => ({ createOpenAI }));
vi.mock('@ai-sdk/azure', () => ({ createAzure }));
vi.mock('@ai-sdk/amazon-bedrock', () => ({ createAmazonBedrock }));
vi.mock('@ai-sdk/google-vertex', () => ({ createVertex }));
vi.mock('@ai-sdk/openai-compatible', () => ({ createOpenAICompatible }));

import { buildRegistry } from '../../src/providers/registry.js';
import { ProjectConfigSchema } from '../../src/types/config.js';

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.REPROMPT_CUSTOM_API_KEY;
});

describe('buildRegistry', () => {
  it('wires anthropic with the ANTHROPIC_API_KEY env var', () => {
    process.env.ANTHROPIC_API_KEY = 'sk-test-123';
    const config = ProjectConfigSchema.parse({});
    buildRegistry(config);
    expect(createAnthropic).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'sk-test-123' }));
  });

  it('registers all six providers with separator ":"', () => {
    const config = ProjectConfigSchema.parse({});
    buildRegistry(config);
    const [providers, opts] = createProviderRegistry.mock.calls[0];
    expect(Object.keys(providers).sort()).toEqual(
      ['anthropic', 'azure', 'bedrock', 'custom', 'openai', 'vertex'].sort()
    );
    expect(opts).toEqual({ separator: ':' });
  });

  it('wires the custom provider from config.customProvider', () => {
    process.env.INTERNAL_LLM_API_KEY = 'internal-key';
    const config = ProjectConfigSchema.parse({
      customProvider: {
        name: 'internal-gateway',
        baseURL: 'https://llm.internal.corp/v1',
        apiKeyEnv: 'INTERNAL_LLM_API_KEY',
      },
    });
    buildRegistry(config);
    expect(createOpenAICompatible).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'internal-gateway',
        apiKey: 'internal-key',
        baseURL: 'https://llm.internal.corp/v1',
      })
    );
    delete process.env.INTERNAL_LLM_API_KEY;
  });
});
