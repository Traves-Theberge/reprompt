import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BIN = join(process.cwd(), 'dist', 'bin', 'reprompt.js');

// Note: Node's async `child_process.exec`/`execFile` do NOT support an
// `input` option (only the *Sync variants do); passing one is silently
// ignored, leaving the child's stdin open and any `for await (const chunk
// of process.stdin)` read hanging forever. We use `spawn` directly and
// write+end stdin ourselves so piped-input tests behave deterministically.
function run(args: string[], opts: { cwd?: string; input?: string } = {}): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve) => {
    const child = spawn('node', [BIN, ...args], {
      cwd: opts.cwd ?? process.cwd(),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (code) => resolve({ stdout, stderr, code: code ?? 1 }));
    child.stdin.end(opts.input ?? '');
  });
}

describe('reprompt CLI', () => {
  it('rewrites a prompt passed as an argument (local mode)', async () => {
    const { stdout, code } = await run(['write me a blog post']);
    expect(code).toBe(0);
    expect(stdout).toContain('Consider specifying');
  });

  it('rewrites a prompt piped via stdin', async () => {
    const { stdout, code } = await run([], { input: 'write me a blog post' });
    expect(code).toBe(0);
    expect(stdout).toContain('Consider specifying');
  });

  it('rewrites a prompt read from a file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'reprompt-e2e-'));
    const filePath = join(dir, 'prompt.txt');
    writeFileSync(filePath, 'write me a blog post');
    const { stdout, code } = await run(['-f', filePath]);
    expect(code).toBe(0);
    expect(stdout).toContain('Consider specifying');
    rmSync(dir, { recursive: true, force: true });
  });

  it('exits 1 with no input at all', async () => {
    const { code, stderr } = await run([], { input: '' });
    expect(code).toBe(1);
    expect(stderr).toContain('no prompt');
  });

  it('emits JSON with --json', async () => {
    const { stdout, code } = await run(['--json', 'a fully specified 100 word friendly markdown post for beginners']);
    expect(code).toBe(0);
    const parsed = JSON.parse(stdout.trim());
    expect(parsed.mode).toBe('local');
  });

  it('lists lenses', async () => {
    const { stdout, code } = await run(['lenses', 'list']);
    expect(code).toBe(0);
    expect(stdout).toContain('clarity (builtin)');
    expect(stdout).toContain('structure (builtin)');
    expect(stdout).toContain('agent-instructions (builtin)');
    expect(stdout).toContain('few-shot (builtin)');
  });

  it('prints the agent manual with --agent', async () => {
    const { stdout, code } = await run(['--agent']);
    expect(code).toBe(0);
    expect(stdout).toContain('OUTPUT CONTRACT');
    expect(stdout).toContain('reprompt "<prompt text>"');
  });

  it('prints an installable SKILL.md with --skill', async () => {
    const { stdout, code } = await run(['--skill']);
    expect(code).toBe(0);
    expect(stdout.startsWith('---\n')).toBe(true);
    expect(stdout).toContain('name: reprompt');
  });

  it('scaffolds .reprompt/config.yaml and lenses dir with init', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'reprompt-e2e-init-'));
    const { stdout, code } = await run(['init'], { cwd: dir });
    expect(code).toBe(0);
    expect(stdout).toContain('created');
    expect(stdout).toContain(join(dir, '.reprompt', 'config.yaml'));
    rmSync(dir, { recursive: true, force: true });
  });
});
