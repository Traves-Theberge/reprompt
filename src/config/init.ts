import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULT_CONFIG = `mode: local
provider: anthropic
model: claude-opus-4-6
defaultLens: clarity
`;

export function scaffoldProject(cwd: string): { created: string[] } {
  const created: string[] = [];
  const repromptDir = join(cwd, '.reprompt');
  const lensesDir = join(repromptDir, 'lenses');
  const configPath = join(repromptDir, 'config.yaml');

  if (!existsSync(lensesDir)) {
    mkdirSync(lensesDir, { recursive: true });
  }

  if (!existsSync(configPath)) {
    writeFileSync(configPath, DEFAULT_CONFIG);
    created.push(configPath);
  }

  return { created };
}
