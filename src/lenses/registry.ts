import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load as parseYaml } from 'js-yaml';
import { LensSchema, type Lens } from '../types/lens.js';

export interface LoadedLens extends Lens {
  source: 'builtin' | 'project';
  filePath: string;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const BUILTIN_DIR = join(__dirname, 'builtin');

function loadLensFilesFrom(dir: string, source: 'builtin' | 'project'): LoadedLens[] {
  if (!existsSync(dir)) return [];
  const results: LoadedLens[] = [];
  for (const entry of readdirSync(dir)) {
    if (!entry.endsWith('.lens.yaml')) continue;
    const filePath = join(dir, entry);
    try {
      const raw = parseYaml(readFileSync(filePath, 'utf8'));
      const lens = LensSchema.parse(raw);
      results.push({ ...lens, source, filePath });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      process.stderr.write(`warning: skipping invalid lens file ${filePath}: ${message}\n`);
    }
  }
  return results;
}

export function loadLenses(projectLensDir?: string): LoadedLens[] {
  const builtins = loadLensFilesFrom(BUILTIN_DIR, 'builtin');
  const projectLenses = projectLensDir ? loadLensFilesFrom(projectLensDir, 'project') : [];

  const byName = new Map<string, LoadedLens>();
  for (const lens of builtins) byName.set(lens.name, lens);
  for (const lens of projectLenses) byName.set(lens.name, lens);

  return [...byName.values()];
}

export function getLens(name: string, projectLensDir?: string): LoadedLens | undefined {
  return loadLenses(projectLensDir).find((l) => l.name === name);
}
