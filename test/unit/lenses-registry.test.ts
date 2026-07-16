import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadLenses, getLens } from '../../src/lenses/registry.js';

let tmpDir: string | undefined;

afterEach(() => {
  if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
  tmpDir = undefined;
});

describe('loadLenses', () => {
  it('loads all four builtin lenses when no project dir is given', () => {
    const lenses = loadLenses();
    const names = lenses.map((l) => l.name).sort();
    expect(names).toEqual(['agent-instructions', 'clarity', 'few-shot', 'structure']);
    expect(lenses.every((l) => l.source === 'builtin')).toBe(true);
  });

  it('overrides a builtin lens by name with a project-local one', () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'reprompt-lenses-'));
    writeFileSync(
      join(tmpDir, 'clarity.lens.yaml'),
      'name: clarity\ndescription: custom override\nsystemPrompt: custom prompt\n'
    );
    const lenses = loadLenses(tmpDir);
    const clarity = lenses.find((l) => l.name === 'clarity');
    expect(clarity?.source).toBe('project');
    expect(clarity?.description).toBe('custom override');
    expect(lenses.length).toBe(4);
  });

  it('adds a new project-local lens without removing builtins', () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'reprompt-lenses-'));
    writeFileSync(
      join(tmpDir, 'custom.lens.yaml'),
      'name: custom\ndescription: a custom lens\nsystemPrompt: custom prompt\n'
    );
    const lenses = loadLenses(tmpDir);
    expect(lenses.length).toBe(5);
    expect(lenses.some((l) => l.name === 'custom')).toBe(true);
  });

  it('skips an invalid lens file with a warning, not a throw', () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'reprompt-lenses-'));
    writeFileSync(join(tmpDir, 'broken.lens.yaml'), 'name: broken\n');
    expect(() => loadLenses(tmpDir)).not.toThrow();
    const lenses = loadLenses(tmpDir);
    expect(lenses.some((l) => l.name === 'broken')).toBe(false);
    expect(lenses.length).toBe(4);
  });
});

describe('getLens', () => {
  it('returns undefined for an unknown lens name', () => {
    expect(getLens('does-not-exist')).toBeUndefined();
  });

  it('returns the matching lens', () => {
    expect(getLens('structure')?.name).toBe('structure');
  });
});
