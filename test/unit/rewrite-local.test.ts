import { describe, it, expect } from 'vitest';
import { rewriteLocal } from '../../src/rewrite/local.js';

describe('rewriteLocal', () => {
  it('appends a checklist of missing elements for a vague prompt', () => {
    const result = rewriteLocal('write me a blog post');
    expect(result.mode).toBe('local');
    expect(result.lens).toBeNull();
    expect(result.provider).toBeNull();
    expect(result.original).toBe('write me a blog post');
    expect(result.improved).toContain('Consider specifying');
    expect(result.improved).toContain('target audience');
    expect(result.improved).toContain('length');
  });

  it('does not append a checklist item already covered by the prompt', () => {
    const result = rewriteLocal(
      'write a 500 word blog post for beginner developers in a friendly tone, formatted as markdown'
    );
    expect(result.improved).not.toContain('Consider specifying');
  });

  it('returns the trimmed original unchanged when nothing is missing', () => {
    const prompt =
      'write a 500 word blog post for beginner developers in a friendly tone, formatted as markdown';
    const result = rewriteLocal(prompt);
    expect(result.improved).toBe(prompt);
  });
});
