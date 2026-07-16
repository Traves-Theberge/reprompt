import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scaffoldProject } from '../../src/config/init.js';

let dir: string | undefined;

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

describe('scaffoldProject', () => {
  it('creates .reprompt/config.yaml and .reprompt/lenses/', () => {
    dir = mkdtempSync(join(tmpdir(), 'reprompt-init-'));
    const { created } = scaffoldProject(dir);
    expect(existsSync(join(dir, '.reprompt', 'config.yaml'))).toBe(true);
    expect(existsSync(join(dir, '.reprompt', 'lenses'))).toBe(true);
    expect(created).toContain(join(dir, '.reprompt', 'config.yaml'));
  });

  it('is idempotent: does not overwrite an existing config', () => {
    dir = mkdtempSync(join(tmpdir(), 'reprompt-init-'));
    scaffoldProject(dir);
    const configPath = join(dir, '.reprompt', 'config.yaml');
    const before = readFileSync(configPath, 'utf8');
    const { created } = scaffoldProject(dir);
    const after = readFileSync(configPath, 'utf8');
    expect(after).toBe(before);
    expect(created).toEqual([]);
  });
});
