import { COMMANDS } from './commands.js';

export function renderSkill(): string {
  const commandList = COMMANDS.map((c) => `- \`${c.usage}\` — ${c.description}`).join('\n');

  return `---
name: reprompt
description: Rewrite rough prompts into clearer ones, locally or via any LLM provider. Use when the user wants to improve, clarify, or restructure a prompt before sending it to an LLM or coding agent.
---

## How it works

reprompt takes a rough prompt and rewrites it, either with local heuristics
(no network) or via a configured LLM provider using a named "lens"
(rewrite perspective: clarity, structure, agent-instructions, few-shot, or
a custom project-local lens).

## Commands

${commandList}

## Rules

- Default to local mode (no API calls) unless the user asks for LLM-powered rewriting or a specific lens.
- Prefer the \`agent-instructions\` lens when rewriting a prompt intended for a coding agent.
- Never fabricate provider API keys; they must come from environment variables.

## Output contract

stdout carries data only. stderr carries diagnostics. Exit code 0 = success, 1 = user error, 2 = runtime error.
`;
}
