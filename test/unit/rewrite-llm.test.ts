import { describe, it, expect, vi, beforeEach } from 'vitest';

const { generateText, resolveModel } = vi.hoisted(() => {
  const generateText = vi.fn(async () => ({ text: '  rewritten prompt text  ' }));
  const resolveModel = vi.fn(() => ({ __modelId: 'fake-model' }));
  return { generateText, resolveModel };
});

vi.mock('ai', () => ({ generateText }));
vi.mock('../../src/providers/resolve.js', () => ({ resolveModel }));

import { rewriteLlm } from '../../src/rewrite/llm.js';
import { ProjectConfigSchema } from '../../src/types/config.js';
import { LensSchema } from '../../src/types/lens.js';

beforeEach(() => vi.clearAllMocks());

describe('rewriteLlm', () => {
  it('calls generateText with the lens systemPrompt and temperature, trims the result', async () => {
    const config = ProjectConfigSchema.parse({ provider: 'anthropic', model: 'claude-opus-4-6' });
    const lens = LensSchema.parse({
      name: 'clarity',
      description: 'test',
      systemPrompt: 'rewrite for clarity',
      temperature: 0.3,
    });

    const result = await rewriteLlm('rough prompt', { ...lens, source: 'builtin', filePath: 'x' }, config);

    expect(generateText).toHaveBeenCalledWith(
      expect.objectContaining({
        system: 'rewrite for clarity',
        prompt: 'rough prompt',
        temperature: 0.3,
      })
    );
    expect(result.improved).toBe('rewritten prompt text');
    expect(result.mode).toBe('llm');
    expect(result.lens).toBe('clarity');
    expect(result.provider).toBe('anthropic');
    expect(result.model).toBe('claude-opus-4-6');
  });

  it('uses the lens-specific model override when set', async () => {
    const config = ProjectConfigSchema.parse({ provider: 'anthropic', model: 'claude-opus-4-6' });
    const lens = LensSchema.parse({
      name: 'clarity',
      description: 'test',
      systemPrompt: 'rewrite for clarity',
      model: 'claude-haiku-4-5',
    });

    const result = await rewriteLlm('rough prompt', { ...lens, source: 'builtin', filePath: 'x' }, config);

    expect(resolveModel).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'claude-haiku-4-5' })
    );
    expect(result.model).toBe('claude-haiku-4-5');
  });
});
