import { describe, it, expect } from 'vitest';
import { LensSchema } from '../../src/types/lens.js';
import { ProjectConfigSchema } from '../../src/types/config.js';
import { RewriteResultSchema } from '../../src/types/result.js';

describe('LensSchema', () => {
  it('applies defaults for optional fields', () => {
    const lens = LensSchema.parse({ name: 'clarity', description: 'test', systemPrompt: 'do it' });
    expect(lens.temperature).toBe(0.3);
    expect(lens.model).toBeNull();
    expect(lens.maxTokens).toBeNull();
    expect(lens.requirements).toEqual([]);
  });

  it('rejects a lens missing systemPrompt', () => {
    expect(() => LensSchema.parse({ name: 'x', description: 'y' })).toThrow();
  });
});

describe('ProjectConfigSchema', () => {
  it('applies defaults for a fully empty config', () => {
    const config = ProjectConfigSchema.parse({});
    expect(config.mode).toBe('local');
    expect(config.provider).toBe('anthropic');
    expect(config.model).toBe('claude-opus-4-6');
    expect(config.defaultLens).toBe('clarity');
    expect(config.customProvider).toBeUndefined();
  });

  it('rejects an invalid mode', () => {
    expect(() => ProjectConfigSchema.parse({ mode: 'bogus' })).toThrow();
  });

  it('validates customProvider.baseURL as a URL', () => {
    expect(() =>
      ProjectConfigSchema.parse({ customProvider: { baseURL: 'not-a-url' } })
    ).toThrow();
  });
});

describe('RewriteResultSchema', () => {
  it('accepts a local-mode result', () => {
    const result = RewriteResultSchema.parse({
      original: 'x',
      improved: 'y',
      lens: null,
      mode: 'local',
      provider: null,
      model: null,
    });
    expect(result.mode).toBe('local');
  });
});
