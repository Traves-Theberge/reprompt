import { COMMANDS } from './commands.js';

export function renderManual(): string {
  const commandLines = COMMANDS.map((c) => `  ${c.usage}\n    ${c.description}`).join('\n\n');

  return `reprompt — agent operating manual

OUTPUT CONTRACT
  stdout carries data only (the rewritten prompt, JSON, lens lists).
  stderr carries diagnostics, warnings, and progress.
  exit code 0 = success
  exit code 1 = user error (bad input, missing prompt, invalid lens name)
  exit code 2 = runtime error (provider/network failure)

CONFIG PRECEDENCE
  CLI flags > ./.reprompt/config.yaml (project) > ~/.config/reprompt/config.yaml (global) > builtin defaults

COMMANDS
${commandLines}
`;
}
