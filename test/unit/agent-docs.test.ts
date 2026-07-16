import { describe, it, expect } from 'vitest';
import { COMMANDS } from '../../src/agent-docs/commands.js';
import { renderManual } from '../../src/agent-docs/manual.js';
import { renderSkill } from '../../src/agent-docs/skill.js';

describe('renderManual', () => {
  it('includes the output contract, every command, and exit codes', () => {
    const manual = renderManual();
    expect(manual).toContain('stdout');
    expect(manual).toContain('stderr');
    expect(manual).toContain('exit code');
    for (const cmd of COMMANDS) {
      expect(manual).toContain(cmd.usage);
    }
  });
});

describe('renderSkill', () => {
  it('produces valid SKILL.md frontmatter with name and description', () => {
    const skill = renderSkill();
    expect(skill.startsWith('---\n')).toBe(true);
    expect(skill).toContain('name: reprompt');
    expect(skill).toContain('description:');
    expect(skill).toContain('## How it works');
    expect(skill).toContain('## Output contract');
  });
});
