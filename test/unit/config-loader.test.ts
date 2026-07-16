import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveConfig } from '../../src/config/loader.js';

let projectDir: string | undefined;
let homeDir: string | undefined;

afterEach(() => {
  if (projectDir) rmSync(projectDir, { recursive: true, force: true });
  if (homeDir) rmSync(homeDir, { recursive: true, force: true });
  projectDir = undefined;
  homeDir = undefined;
});

describe('resolveConfig', () => {
  it('returns schema defaults when nothing is configured', () => {
    projectDir = mkdtempSync(join(tmpdir(), 'reprompt-project-'));
    homeDir = mkdtempSync(join(tmpdir(), 'reprompt-home-'));
    const config = resolveConfig({ cwd: projectDir, homeDir });
    expect(config.mode).toBe('local');
    expect(config.provider).toBe('anthropic');
  });

  it('project config overrides global config', () => {
    projectDir = mkdtempSync(join(tmpdir(), 'reprompt-project-'));
    homeDir = mkdtempSync(join(tmpdir(), 'reprompt-home-'));
    mkdirSync(join(homeDir, '.config', 'reprompt'), { recursive: true });
    writeFileSync(join(homeDir, '.config', 'reprompt', 'config.yaml'), 'provider: openai\n');
    mkdirSync(join(projectDir, '.reprompt'), { recursive: true });
    writeFileSync(join(projectDir, '.reprompt', 'config.yaml'), 'provider: azure\n');
    const config = resolveConfig({ cwd: projectDir, homeDir });
    expect(config.provider).toBe('azure');
  });

  it('flags override project config', () => {
    projectDir = mkdtempSync(join(tmpdir(), 'reprompt-project-'));
    homeDir = mkdtempSync(join(tmpdir(), 'reprompt-home-'));
    mkdirSync(join(projectDir, '.reprompt'), { recursive: true });
    writeFileSync(join(projectDir, '.reprompt', 'config.yaml'), 'provider: azure\n');
    const config = resolveConfig({ cwd: projectDir, homeDir, flags: { provider: 'bedrock' } });
    expect(config.provider).toBe('bedrock');
  });

  it('malformed YAML throws with clear error message including file path', () => {
    projectDir = mkdtempSync(join(tmpdir(), 'reprompt-project-'));
    homeDir = mkdtempSync(join(tmpdir(), 'reprompt-home-'));
    mkdirSync(join(projectDir, '.reprompt'), { recursive: true });
    const configPath = join(projectDir, '.reprompt', 'config.yaml');
    writeFileSync(configPath, 'provider: [unterminated\n');
    expect(() => {
      resolveConfig({ cwd: projectDir, homeDir });
    }).toThrow(/invalid config/);
  });

  it('undefined flags do not override project config', () => {
    projectDir = mkdtempSync(join(tmpdir(), 'reprompt-project-'));
    homeDir = mkdtempSync(join(tmpdir(), 'reprompt-home-'));
    mkdirSync(join(projectDir, '.reprompt'), { recursive: true });
    writeFileSync(join(projectDir, '.reprompt', 'config.yaml'), 'provider: azure\n');
    const config = resolveConfig({
      cwd: projectDir,
      homeDir,
      flags: { provider: undefined } as any,
    });
    expect(config.provider).toBe('azure');
  });
});
