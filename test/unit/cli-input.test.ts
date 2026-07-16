import { describe, it, expect } from 'vitest';
import { Readable } from 'node:stream';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPromptInput } from '../../bin/reprompt.js';

describe('readPromptInput', () => {
  it('returns the arg when provided', async () => {
    const result = await readPromptInput({ arg: 'from arg', stdin: Readable.from([]) });
    expect(result).toBe('from arg');
  });

  it('reads from a file when --file is provided', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'reprompt-cli-'));
    const filePath = join(dir, 'prompt.txt');
    writeFileSync(filePath, 'from file\n');
    const result = await readPromptInput({ file: filePath, stdin: Readable.from([]) });
    expect(result).toBe('from file');
    rmSync(dir, { recursive: true, force: true });
  });

  it('reads from stdin when neither arg nor file is provided', async () => {
    const stdin = Readable.from(['from ', 'stdin\n']);
    const result = await readPromptInput({ stdin });
    expect(result).toBe('from stdin');
  });

  it('throws a user-facing error when there is no input at all', async () => {
    await expect(readPromptInput({ stdin: Readable.from([]) })).rejects.toThrow(/no prompt/i);
  });
});
