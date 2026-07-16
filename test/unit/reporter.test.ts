import { describe, it, expect, vi, afterEach } from 'vitest';
import { PlainReporter } from '../../src/reporter/plain.js';
import { JsonReporter } from '../../src/reporter/json.js';
import type { RewriteResult } from '../../src/types/result.js';

const result: RewriteResult = {
  original: 'x',
  improved: 'y',
  lens: 'clarity',
  mode: 'llm',
  provider: 'anthropic',
  model: 'claude-opus-4-6',
};

afterEach(() => vi.restoreAllMocks());

describe('PlainReporter', () => {
  it('writes only the improved text to stdout', () => {
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    new PlainReporter().emitResult(result);
    expect(stdout).toHaveBeenCalledWith('y\n');
  });

  it('writes error messages to stderr', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    new PlainReporter().emitError('bad input', 1);
    expect(stderr).toHaveBeenCalledWith('error: bad input\n');
  });

  it('writes a lens list to stdout, one per line', () => {
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    new PlainReporter().emitList([{ name: 'clarity', description: 'd', source: 'builtin' }]);
    expect(stdout).toHaveBeenCalledWith('clarity (builtin) - d\n');
  });
});

describe('JsonReporter', () => {
  it('writes the full result as JSON to stdout', () => {
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    new JsonReporter().emitResult(result);
    expect(stdout).toHaveBeenCalledWith(JSON.stringify(result) + '\n');
  });

  it('writes errors as JSON to stdout', () => {
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    new JsonReporter().emitError('bad input', 1);
    expect(stdout).toHaveBeenCalledWith(JSON.stringify({ error: 'bad input', code: 1 }) + '\n');
  });
});
