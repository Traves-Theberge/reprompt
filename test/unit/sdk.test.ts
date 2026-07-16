import { describe, it, expect, vi, beforeEach } from 'vitest';

const { rewriteLocal, rewriteLlm } = vi.hoisted(() => ({
  rewriteLocal: vi.fn(() => ({
    original: 'x', improved: 'local result', lens: null, mode: 'local', provider: null, model: null,
  })),
  rewriteLlm: vi.fn(async () => ({
    original: 'x', improved: 'llm result', lens: 'clarity', mode: 'llm', provider: 'anthropic', model: 'claude-opus-4-6',
  })),
}));

vi.mock('../../src/rewrite/local.js', () => ({ rewriteLocal }));
vi.mock('../../src/rewrite/llm.js', () => ({ rewriteLlm }));

import { rewrite, listLenses } from '../../src/sdk.js';

beforeEach(() => vi.clearAllMocks());

describe('rewrite', () => {
  it('uses the local engine when config mode is "local"', async () => {
    const result = await rewrite({ prompt: 'x', cwd: '/does/not/matter', flags: { mode: 'local' } });
    expect(rewriteLocal).toHaveBeenCalledWith('x');
    expect(result.improved).toBe('local result');
  });

  it('uses the LLM engine and resolves the requested lens when config mode is "llm"', async () => {
    const result = await rewrite({
      prompt: 'x',
      cwd: '/does/not/matter',
      lensName: 'clarity',
      flags: { mode: 'llm' },
    });
    expect(rewriteLlm).toHaveBeenCalled();
    const [promptArg, lensArg] = rewriteLlm.mock.calls[0];
    expect(promptArg).toBe('x');
    expect(lensArg.name).toBe('clarity');
    expect(result.improved).toBe('llm result');
  });

  it('throws a descriptive error for an unknown lens in llm mode', async () => {
    await expect(
      rewrite({ prompt: 'x', cwd: '/does/not/matter', lensName: 'nope', flags: { mode: 'llm' } })
    ).rejects.toThrow(/unknown lens/i);
  });
});

describe('listLenses', () => {
  it('returns the merged builtin lens set', () => {
    const lenses = listLenses('/does/not/matter/.reprompt/lenses');
    expect(lenses.map((l) => l.name)).toContain('clarity');
  });
});
