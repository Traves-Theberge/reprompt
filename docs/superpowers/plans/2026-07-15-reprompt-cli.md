# reprompt CLI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the `reprompt` CLI — a Node/TypeScript tool that rewrites rough prompts into clearer ones, locally or via any LLM provider, using an extensible "lens" system and self-documenting agent integration (`--agent`, `--skill`).

**Architecture:** Interface/Model/Service layering. `bin/reprompt.ts` is a thin CLI entry over `src/sdk.ts`, the programmatic API. Model = Zod schemas in `src/types/`. Services = `src/lenses/`, `src/providers/`, `src/rewrite/`, `src/config/` — each a pure, independently testable module. `src/reporter/` is an explicit interface with swappable plain-text/JSON implementations.

**Tech Stack:** TypeScript, Node.js (ESM), `commander` (CLI parsing), `zod` (schema validation), `js-yaml` (config/lens files), `ai` v5 + `@ai-sdk/anthropic`/`@ai-sdk/openai`/`@ai-sdk/azure`/`@ai-sdk/amazon-bedrock`/`@ai-sdk/google-vertex`/`@ai-sdk/openai-compatible` (provider abstraction), `vitest` (tests).

## Global Constraints

- Package name `reprompt`, npm `bin` field maps `reprompt` → `./dist/bin/reprompt.js`.
- Output contract: stdout = data only, stderr = diagnostics/warnings/progress.
- Exit codes: `0` success, `1` user error (bad input, missing prompt, invalid lens name), `2` runtime error (provider/network failure).
- Config precedence: CLI flags > `./.reprompt/config.yaml` (project) > `~/.config/reprompt/config.yaml` (global) > schema defaults.
- API keys are always read from environment variables, never stored in config files.
- Lenses: builtins ship in the package under `src/lenses/builtin/*.lens.yaml`; project-local lenses in `./.reprompt/lenses/*.lens.yaml` override a builtin of the same `name`. An invalid lens file is skipped with a stderr warning — it must never abort the run.
- Provider model strings resolve as `"<provider>:<model>"` via `createProviderRegistry` with separator `:`.
- Every module under `src/` must be unit-testable without spawning the CLI process; only Task 11 spawns the built binary.

---

### Task 1: Project scaffolding + Model layer (Zod schemas)

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `src/types/lens.ts`
- Create: `src/types/config.ts`
- Create: `src/types/result.ts`
- Test: `test/unit/types.test.ts`

**Interfaces:**
- Produces: `LensSchema`, `Lens` (from `src/types/lens.ts`); `ProjectConfigSchema`, `ProjectConfig`, `CustomProviderSchema`, `CustomProviderConfig` (from `src/types/config.ts`); `RewriteResultSchema`, `RewriteResult` (from `src/types/result.ts`). All later tasks import these.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "reprompt",
  "version": "0.1.0",
  "description": "Rewrite rough prompts into clearer ones, locally or via any LLM provider.",
  "type": "module",
  "bin": {
    "reprompt": "./dist/bin/reprompt.js"
  },
  "main": "./dist/sdk.js",
  "types": "./dist/sdk.d.ts",
  "scripts": {
    "build": "tsc && mkdir -p dist/lenses/builtin && cp src/lenses/builtin/*.lens.yaml dist/lenses/builtin/",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "ai": "^5.0.36",
    "@ai-sdk/anthropic": "^2.0.0",
    "@ai-sdk/openai": "^2.0.0",
    "@ai-sdk/azure": "^2.0.0",
    "@ai-sdk/amazon-bedrock": "^2.0.0",
    "@ai-sdk/google-vertex": "^2.0.0",
    "@ai-sdk/openai-compatible": "^1.0.0",
    "commander": "^12.1.0",
    "js-yaml": "^4.1.0",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/js-yaml": "^4.0.9",
    "@types/node": "^20.14.0",
    "typescript": "^5.5.4",
    "vitest": "^2.0.5"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["src", "bin"]
}
```

- [ ] **Step 3: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
  },
});
```

- [ ] **Step 4: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created, `package-lock.json` written, no errors.

- [ ] **Step 5: Write the failing test for the Model layer**

```ts
// test/unit/types.test.ts
import { describe, it, expect } from 'vitest';
import { LensSchema } from '../../src/types/lens.js';
import { ProjectConfigSchema } from '../../src/types/config.js';
import { RewriteResultSchema } from '../../src/types/result.js';

describe('LensSchema', () => {
  it('applies defaults for optional fields', () => {
    const lens = LensSchema.parse({ name: 'clarity', description: 'test', systemPrompt: 'do it' });
    expect(lens.temperature).toBe(0.3);
    expect(lens.model).toBeNull();
    expect(lens.maxTokens).toBeNull();
    expect(lens.requirements).toEqual([]);
  });

  it('rejects a lens missing systemPrompt', () => {
    expect(() => LensSchema.parse({ name: 'x', description: 'y' })).toThrow();
  });
});

describe('ProjectConfigSchema', () => {
  it('applies defaults for a fully empty config', () => {
    const config = ProjectConfigSchema.parse({});
    expect(config.mode).toBe('local');
    expect(config.provider).toBe('anthropic');
    expect(config.model).toBe('claude-opus-4-6');
    expect(config.defaultLens).toBe('clarity');
    expect(config.customProvider).toBeUndefined();
  });

  it('rejects an invalid mode', () => {
    expect(() => ProjectConfigSchema.parse({ mode: 'bogus' })).toThrow();
  });

  it('validates customProvider.baseURL as a URL', () => {
    expect(() =>
      ProjectConfigSchema.parse({ customProvider: { baseURL: 'not-a-url' } })
    ).toThrow();
  });
});

describe('RewriteResultSchema', () => {
  it('accepts a local-mode result', () => {
    const result = RewriteResultSchema.parse({
      original: 'x',
      improved: 'y',
      lens: null,
      mode: 'local',
      provider: null,
      model: null,
    });
    expect(result.mode).toBe('local');
  });
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx vitest run test/unit/types.test.ts`
Expected: FAIL — cannot find module `../../src/types/lens.js` (files don't exist yet).

- [ ] **Step 7: Implement `src/types/lens.ts`**

```ts
import { z } from 'zod';

export const LensSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  model: z.string().nullable().default(null),
  temperature: z.number().min(0).max(2).default(0.3),
  maxTokens: z.number().int().positive().nullable().default(null),
  systemPrompt: z.string().min(1),
  requirements: z.array(z.string()).default([]),
});

export type Lens = z.infer<typeof LensSchema>;
```

- [ ] **Step 8: Implement `src/types/config.ts`**

```ts
import { z } from 'zod';

export const CustomProviderSchema = z.object({
  name: z.string().default('custom'),
  baseURL: z.string().url(),
  apiKeyEnv: z.string().default('REPROMPT_CUSTOM_API_KEY'),
});

export const ProjectConfigSchema = z.object({
  mode: z.enum(['local', 'llm']).default('local'),
  provider: z.string().default('anthropic'),
  model: z.string().default('claude-opus-4-6'),
  defaultLens: z.string().default('clarity'),
  customProvider: CustomProviderSchema.optional(),
});

export type CustomProviderConfig = z.infer<typeof CustomProviderSchema>;
export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;
```

- [ ] **Step 9: Implement `src/types/result.ts`**

```ts
import { z } from 'zod';

export const RewriteResultSchema = z.object({
  original: z.string(),
  improved: z.string(),
  lens: z.string().nullable(),
  mode: z.enum(['local', 'llm']),
  provider: z.string().nullable(),
  model: z.string().nullable(),
});

export type RewriteResult = z.infer<typeof RewriteResultSchema>;
```

- [ ] **Step 10: Run test to verify it passes**

Run: `npx vitest run test/unit/types.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 11: Commit**

```bash
git add package.json tsconfig.json vitest.config.ts src/types test/unit/types.test.ts package-lock.json
git commit -m "feat: scaffold project and add Model-layer Zod schemas"
```

---

### Task 2: Lens registry (builtin + project-local, override by name)

**Files:**
- Create: `src/lenses/builtin/clarity.lens.yaml`
- Create: `src/lenses/builtin/structure.lens.yaml`
- Create: `src/lenses/builtin/agent-instructions.lens.yaml`
- Create: `src/lenses/builtin/few-shot.lens.yaml`
- Create: `src/lenses/registry.ts`
- Test: `test/unit/lenses-registry.test.ts`

**Interfaces:**
- Consumes: `LensSchema`, `Lens` from `src/types/lens.ts` (Task 1).
- Produces: `LoadedLens` type (`Lens & { source: 'builtin' | 'project'; filePath: string }`), `loadLenses(projectLensDir?: string): LoadedLens[]`, `getLens(name: string, projectLensDir?: string): LoadedLens | undefined` from `src/lenses/registry.ts`. Later tasks (SDK, CLI) call these.

- [ ] **Step 1: Create the four builtin lens files**

```yaml
# src/lenses/builtin/clarity.lens.yaml
name: clarity
description: Rewrite for clarity, specificity, and unambiguous scope
temperature: 0.3
systemPrompt: |
  You rewrite rough prompts into clear, specific, unambiguous prompts.
  Preserve the original intent. Make implicit assumptions explicit.
  Output only the rewritten prompt, no commentary.
requirements:
  - Preserve the original intent
  - Make implicit assumptions explicit
  - Remove ambiguous pronouns and vague qualifiers
```

```yaml
# src/lenses/builtin/structure.lens.yaml
name: structure
description: Add sections, constraints, and an explicit output format
temperature: 0.3
systemPrompt: |
  You rewrite rough prompts to add explicit structure: sections for
  context, constraints, and desired output format. Preserve intent.
  Output only the rewritten prompt, no commentary.
requirements:
  - Add an explicit output format section if none is specified
  - Add a constraints section for any implied limits (length, scope, tone)
```

```yaml
# src/lenses/builtin/agent-instructions.lens.yaml
name: agent-instructions
description: Optimize a prompt for consumption by a coding agent
temperature: 0.2
systemPrompt: |
  You rewrite rough prompts into instructions optimized for an autonomous
  coding agent: a WHAT (goal, acceptance criteria) and a HOW (constraints,
  files/areas to touch, verification steps). Preserve intent.
  Output only the rewritten prompt, no commentary.
requirements:
  - Separate WHAT (goal) from HOW (approach/constraints)
  - Include a verification/acceptance step
```

```yaml
# src/lenses/builtin/few-shot.lens.yaml
name: few-shot
description: Add illustrative examples to guide the model's output
temperature: 0.4
systemPrompt: |
  You rewrite rough prompts by adding 1-2 concise illustrative examples
  of the desired input/output shape, when the task benefits from them.
  Preserve intent. Output only the rewritten prompt, no commentary.
requirements:
  - Only add examples when they clarify an otherwise ambiguous output shape
  - Keep examples short
```

- [ ] **Step 2: Write the failing test**

```ts
// test/unit/lenses-registry.test.ts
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
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run test/unit/lenses-registry.test.ts`
Expected: FAIL — cannot find module `../../src/lenses/registry.js`.

- [ ] **Step 4: Implement `src/lenses/registry.ts`**

```ts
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
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run test/unit/lenses-registry.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 6: Commit**

```bash
git add src/lenses test/unit/lenses-registry.test.ts
git commit -m "feat: add lens registry with builtin + project-local override"
```

---

### Task 3: Config loader (precedence resolution) + init scaffold

**Files:**
- Create: `src/config/loader.ts`
- Create: `src/config/init.ts`
- Test: `test/unit/config-loader.test.ts`
- Test: `test/unit/config-init.test.ts`

**Interfaces:**
- Consumes: `ProjectConfigSchema`, `ProjectConfig` from `src/types/config.ts` (Task 1).
- Produces: `resolveConfig(opts: { cwd: string; homeDir?: string; flags?: Partial<ProjectConfig> }): ProjectConfig` from `src/config/loader.ts`; `scaffoldProject(cwd: string): { created: string[] }` from `src/config/init.ts`. Later tasks (SDK, CLI) call both.

- [ ] **Step 1: Write the failing test for the loader**

```ts
// test/unit/config-loader.test.ts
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/unit/config-loader.test.ts`
Expected: FAIL — cannot find module `../../src/config/loader.js`.

- [ ] **Step 3: Implement `src/config/loader.ts`**

```ts
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { load as parseYaml } from 'js-yaml';
import { ProjectConfigSchema, type ProjectConfig } from '../types/config.js';

function readYamlIfExists(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {};
  const raw = parseYaml(readFileSync(path, 'utf8'));
  return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
}

export function resolveConfig(opts: {
  cwd: string;
  homeDir?: string;
  flags?: Partial<ProjectConfig>;
}): ProjectConfig {
  const home = opts.homeDir ?? process.env.HOME ?? '';
  const globalConfig = readYamlIfExists(join(home, '.config', 'reprompt', 'config.yaml'));
  const projectConfig = readYamlIfExists(join(opts.cwd, '.reprompt', 'config.yaml'));
  const flags = opts.flags ?? {};

  const merged = {
    ...globalConfig,
    ...projectConfig,
    ...flags,
  };

  return ProjectConfigSchema.parse(merged);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/unit/config-loader.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Write the failing test for init scaffold**

```ts
// test/unit/config-init.test.ts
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
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx vitest run test/unit/config-init.test.ts`
Expected: FAIL — cannot find module `../../src/config/init.js`.

- [ ] **Step 7: Implement `src/config/init.ts`**

```ts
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
```

- [ ] **Step 8: Run test to verify it passes**

Run: `npx vitest run test/unit/config-init.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 9: Commit**

```bash
git add src/config test/unit/config-loader.test.ts test/unit/config-init.test.ts
git commit -m "feat: add config loader with precedence resolution and init scaffold"
```

---

### Task 4: Local heuristic rewrite engine

**Files:**
- Create: `src/rewrite/local.ts`
- Test: `test/unit/rewrite-local.test.ts`

**Interfaces:**
- Consumes: `RewriteResult` from `src/types/result.ts` (Task 1).
- Produces: `rewriteLocal(prompt: string): RewriteResult` from `src/rewrite/local.ts`. Later tasks (SDK) call this for `mode: 'local'`.

- [ ] **Step 1: Write the failing test**

```ts
// test/unit/rewrite-local.test.ts
import { describe, it, expect } from 'vitest';
import { rewriteLocal } from '../../src/rewrite/local.js';

describe('rewriteLocal', () => {
  it('appends a checklist of missing elements for a vague prompt', () => {
    const result = rewriteLocal('write me a blog post');
    expect(result.mode).toBe('local');
    expect(result.lens).toBeNull();
    expect(result.provider).toBeNull();
    expect(result.original).toBe('write me a blog post');
    expect(result.improved).toContain('Consider specifying');
    expect(result.improved).toContain('target audience');
    expect(result.improved).toContain('length');
  });

  it('does not append a checklist item already covered by the prompt', () => {
    const result = rewriteLocal(
      'write a 500 word blog post for beginner developers in a friendly tone, formatted as markdown'
    );
    expect(result.improved).not.toContain('Consider specifying');
  });

  it('returns the trimmed original unchanged when nothing is missing', () => {
    const prompt =
      'write a 500 word blog post for beginner developers in a friendly tone, formatted as markdown';
    const result = rewriteLocal(prompt);
    expect(result.improved).toBe(prompt);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/unit/rewrite-local.test.ts`
Expected: FAIL — cannot find module `../../src/rewrite/local.js`.

- [ ] **Step 3: Implement `src/rewrite/local.ts`**

```ts
import type { RewriteResult } from '../types/result.js';

interface ChecklistItem {
  pattern: RegExp;
  hint: string;
}

const CHECKLIST: ChecklistItem[] = [
  { pattern: /audience|reader|beginner|expert|for\s+\w+\s+developers?/i, hint: 'target audience' },
  { pattern: /tone|style|friendly|formal|casual/i, hint: 'tone/style' },
  { pattern: /\d+\s*(word|words|line|lines|paragraph|paragraphs)/i, hint: 'length' },
  { pattern: /format|structure|markdown|json|bullet|table/i, hint: 'output format' },
];

export function rewriteLocal(prompt: string): RewriteResult {
  const trimmed = prompt.trim();
  const missing = CHECKLIST.filter((item) => !item.pattern.test(trimmed)).map((item) => item.hint);

  const improved =
    missing.length === 0
      ? trimmed
      : `${trimmed}\n\nConsider specifying:\n${missing.map((hint) => `- ${hint}`).join('\n')}`;

  return {
    original: prompt,
    improved,
    lens: null,
    mode: 'local',
    provider: null,
    model: null,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/unit/rewrite-local.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/rewrite/local.ts test/unit/rewrite-local.test.ts
git commit -m "feat: add local heuristic rewrite engine"
```

---

### Task 5: Provider registry (AI SDK v5 wiring)

**Files:**
- Create: `src/providers/registry.ts`
- Create: `src/providers/resolve.ts`
- Test: `test/unit/providers-registry.test.ts`
- Test: `test/unit/providers-resolve.test.ts`

**Interfaces:**
- Consumes: `ProjectConfig` from `src/types/config.ts` (Task 1).
- Produces: `buildRegistry(config: ProjectConfig): ProviderRegistry` from `src/providers/registry.ts`; `resolveModel(config: ProjectConfig): LanguageModel` from `src/providers/resolve.ts`. Later tasks (`rewrite/llm.ts`) call `resolveModel`.

- [ ] **Step 1: Write the failing test for the registry, mocking the AI SDK packages**

```ts
// test/unit/providers-registry.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const createProviderRegistry = vi.fn((providers) => ({ __providers: providers }));
const createAnthropic = vi.fn((opts) => ({ __kind: 'anthropic', ...opts }));
const createOpenAI = vi.fn((opts) => ({ __kind: 'openai', ...opts }));
const createAzure = vi.fn((opts) => ({ __kind: 'azure', ...opts }));
const createAmazonBedrock = vi.fn((opts) => ({ __kind: 'bedrock', ...opts }));
const createVertex = vi.fn((opts) => ({ __kind: 'vertex', ...opts }));
const createOpenAICompatible = vi.fn((opts) => ({ __kind: 'custom', ...opts }));

vi.mock('ai', () => ({ createProviderRegistry }));
vi.mock('@ai-sdk/anthropic', () => ({ createAnthropic }));
vi.mock('@ai-sdk/openai', () => ({ createOpenAI }));
vi.mock('@ai-sdk/azure', () => ({ createAzure }));
vi.mock('@ai-sdk/amazon-bedrock', () => ({ createAmazonBedrock }));
vi.mock('@ai-sdk/google-vertex', () => ({ createVertex }));
vi.mock('@ai-sdk/openai-compatible', () => ({ createOpenAICompatible }));

import { buildRegistry } from '../../src/providers/registry.js';
import { ProjectConfigSchema } from '../../src/types/config.js';

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.REPROMPT_CUSTOM_API_KEY;
});

describe('buildRegistry', () => {
  it('wires anthropic with the ANTHROPIC_API_KEY env var', () => {
    process.env.ANTHROPIC_API_KEY = 'sk-test-123';
    const config = ProjectConfigSchema.parse({});
    buildRegistry(config);
    expect(createAnthropic).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'sk-test-123' }));
  });

  it('registers all six providers with separator ":"', () => {
    const config = ProjectConfigSchema.parse({});
    buildRegistry(config);
    const [providers, opts] = createProviderRegistry.mock.calls[0];
    expect(Object.keys(providers).sort()).toEqual(
      ['anthropic', 'azure', 'bedrock', 'custom', 'openai', 'vertex'].sort()
    );
    expect(opts).toEqual({ separator: ':' });
  });

  it('wires the custom provider from config.customProvider', () => {
    process.env.INTERNAL_LLM_API_KEY = 'internal-key';
    const config = ProjectConfigSchema.parse({
      customProvider: {
        name: 'internal-gateway',
        baseURL: 'https://llm.internal.corp/v1',
        apiKeyEnv: 'INTERNAL_LLM_API_KEY',
      },
    });
    buildRegistry(config);
    expect(createOpenAICompatible).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'internal-gateway',
        apiKey: 'internal-key',
        baseURL: 'https://llm.internal.corp/v1',
      })
    );
    delete process.env.INTERNAL_LLM_API_KEY;
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/unit/providers-registry.test.ts`
Expected: FAIL — cannot find module `../../src/providers/registry.js`.

- [ ] **Step 3: Implement `src/providers/registry.ts`**

```ts
import { createProviderRegistry } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { createAzure } from '@ai-sdk/azure';
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { createVertex } from '@ai-sdk/google-vertex';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { ProjectConfig } from '../types/config.js';

function env(name: string): string | undefined {
  return process.env[name];
}

export function buildRegistry(config: ProjectConfig) {
  const customName = config.customProvider?.name ?? 'custom';
  const customApiKeyEnv = config.customProvider?.apiKeyEnv ?? 'REPROMPT_CUSTOM_API_KEY';

  return createProviderRegistry(
    {
      anthropic: createAnthropic({ apiKey: env('ANTHROPIC_API_KEY') }),
      openai: createOpenAI({ apiKey: env('OPENAI_API_KEY') }),
      azure: createAzure({ apiKey: env('AZURE_API_KEY'), resourceName: env('AZURE_RESOURCE_NAME') }),
      bedrock: createAmazonBedrock({ region: env('AWS_REGION') }),
      vertex: createVertex({ project: env('GOOGLE_VERTEX_PROJECT') }),
      custom: createOpenAICompatible({
        name: customName,
        apiKey: env(customApiKeyEnv),
        baseURL: config.customProvider?.baseURL ?? 'https://example.invalid/v1',
      }),
    },
    { separator: ':' }
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/unit/providers-registry.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Write the failing test for `resolveModel`**

```ts
// test/unit/providers-resolve.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const languageModel = vi.fn((modelString: string) => ({ __modelString: modelString }));
const buildRegistry = vi.fn(() => ({ languageModel }));

vi.mock('../../src/providers/registry.js', () => ({ buildRegistry }));

import { resolveModel } from '../../src/providers/resolve.js';
import { ProjectConfigSchema } from '../../src/types/config.js';

beforeEach(() => vi.clearAllMocks());

describe('resolveModel', () => {
  it('resolves "<provider>:<model>" from config', () => {
    const config = ProjectConfigSchema.parse({ provider: 'anthropic', model: 'claude-opus-4-6' });
    resolveModel(config);
    expect(languageModel).toHaveBeenCalledWith('anthropic:claude-opus-4-6');
  });
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx vitest run test/unit/providers-resolve.test.ts`
Expected: FAIL — cannot find module `../../src/providers/resolve.js`.

- [ ] **Step 7: Implement `src/providers/resolve.ts`**

```ts
import { buildRegistry } from './registry.js';
import type { ProjectConfig } from '../types/config.js';

export function resolveModel(config: ProjectConfig) {
  const registry = buildRegistry(config);
  return registry.languageModel(`${config.provider}:${config.model}`);
}
```

- [ ] **Step 8: Run test to verify it passes**

Run: `npx vitest run test/unit/providers-resolve.test.ts`
Expected: PASS (1 test)

- [ ] **Step 9: Commit**

```bash
git add src/providers test/unit/providers-registry.test.ts test/unit/providers-resolve.test.ts
git commit -m "feat: add AI SDK v5 provider registry and model resolution"
```

---

### Task 6: LLM rewrite engine

**Files:**
- Create: `src/rewrite/llm.ts`
- Test: `test/unit/rewrite-llm.test.ts`

**Interfaces:**
- Consumes: `resolveModel` from `src/providers/resolve.ts` (Task 5); `LoadedLens` from `src/lenses/registry.ts` (Task 2); `ProjectConfig` from `src/types/config.ts`; `RewriteResult` from `src/types/result.ts`.
- Produces: `rewriteLlm(prompt: string, lens: LoadedLens, config: ProjectConfig): Promise<RewriteResult>` from `src/rewrite/llm.ts`. Later tasks (SDK) call this for `mode: 'llm'`.

- [ ] **Step 1: Write the failing test, mocking `ai` and the resolver**

```ts
// test/unit/rewrite-llm.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const generateText = vi.fn(async () => ({ text: '  rewritten prompt text  ' }));
const resolveModel = vi.fn(() => ({ __modelId: 'fake-model' }));

vi.mock('ai', () => ({ generateText }));
vi.mock('../../src/providers/resolve.js', () => ({ resolveModel }));

import { rewriteLlm } from '../../src/rewrite/llm.js';
import { ProjectConfigSchema } from '../../src/types/config.js';
import { LensSchema } from '../../src/types/lens.js';

beforeEach(() => vi.clearAllMocks());

describe('rewriteLlm', () => {
  it('calls generateText with the lens systemPrompt and temperature, trims the result', async () => {
    const config = ProjectConfigSchema.parse({ provider: 'anthropic', model: 'claude-opus-4-6' });
    const lens = LensSchema.parse({
      name: 'clarity',
      description: 'test',
      systemPrompt: 'rewrite for clarity',
      temperature: 0.3,
    });

    const result = await rewriteLlm('rough prompt', { ...lens, source: 'builtin', filePath: 'x' }, config);

    expect(generateText).toHaveBeenCalledWith(
      expect.objectContaining({
        system: 'rewrite for clarity',
        prompt: 'rough prompt',
        temperature: 0.3,
      })
    );
    expect(result.improved).toBe('rewritten prompt text');
    expect(result.mode).toBe('llm');
    expect(result.lens).toBe('clarity');
    expect(result.provider).toBe('anthropic');
    expect(result.model).toBe('claude-opus-4-6');
  });

  it('uses the lens-specific model override when set', async () => {
    const config = ProjectConfigSchema.parse({ provider: 'anthropic', model: 'claude-opus-4-6' });
    const lens = LensSchema.parse({
      name: 'clarity',
      description: 'test',
      systemPrompt: 'rewrite for clarity',
      model: 'claude-haiku-4-5',
    });

    await rewriteLlm('rough prompt', { ...lens, source: 'builtin', filePath: 'x' }, config);

    expect(resolveModel).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'claude-haiku-4-5' })
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/unit/rewrite-llm.test.ts`
Expected: FAIL — cannot find module `../../src/rewrite/llm.js`.

- [ ] **Step 3: Implement `src/rewrite/llm.ts`**

```ts
import { generateText } from 'ai';
import { resolveModel } from '../providers/resolve.js';
import type { LoadedLens } from '../lenses/registry.js';
import type { ProjectConfig } from '../types/config.js';
import type { RewriteResult } from '../types/result.js';

export async function rewriteLlm(
  prompt: string,
  lens: LoadedLens,
  config: ProjectConfig
): Promise<RewriteResult> {
  const effectiveConfig: ProjectConfig = {
    ...config,
    model: lens.model ?? config.model,
  };
  const model = resolveModel(effectiveConfig);

  const { text } = await generateText({
    model,
    system: lens.systemPrompt,
    prompt,
    temperature: lens.temperature,
    ...(lens.maxTokens ? { maxOutputTokens: lens.maxTokens } : {}),
  });

  return {
    original: prompt,
    improved: text.trim(),
    lens: lens.name,
    mode: 'llm',
    provider: config.provider,
    model: config.model,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/unit/rewrite-llm.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/rewrite/llm.ts test/unit/rewrite-llm.test.ts
git commit -m "feat: add LLM-powered rewrite engine using lens + provider registry"
```

---

### Task 7: Reporter (interface + plain + JSON implementations)

**Files:**
- Create: `src/reporter/interface.ts`
- Create: `src/reporter/plain.ts`
- Create: `src/reporter/json.ts`
- Test: `test/unit/reporter.test.ts`

**Interfaces:**
- Consumes: `RewriteResult` from `src/types/result.ts` (Task 1); `LoadedLens` from `src/lenses/registry.ts` (Task 2).
- Produces: `Reporter` interface, `PlainReporter`, `JsonReporter` classes from `src/reporter/*.ts`. Later tasks (CLI) instantiate one of these based on `--json`.

- [ ] **Step 1: Write the failing test**

```ts
// test/unit/reporter.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { PlainReporter } from '../../src/reporter/plain.js';
import { JsonReporter } from '../../src/reporter/json.js';
import type { RewriteResult } from '../../src/types/result.js';

const result: RewriteResult = {
  original: 'x',
  improved: 'y',
  lens: 'clarity',
  mode: 'llm',
  provider: 'anthropic',
  model: 'claude-opus-4-6',
};

afterEach(() => vi.restoreAllMocks());

describe('PlainReporter', () => {
  it('writes only the improved text to stdout', () => {
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    new PlainReporter().emitResult(result);
    expect(stdout).toHaveBeenCalledWith('y\n');
  });

  it('writes error messages to stderr', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    new PlainReporter().emitError('bad input', 1);
    expect(stderr).toHaveBeenCalledWith('error: bad input\n');
  });

  it('writes a lens list to stdout, one per line', () => {
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    new PlainReporter().emitList([{ name: 'clarity', description: 'd', source: 'builtin' }]);
    expect(stdout).toHaveBeenCalledWith('clarity (builtin) - d\n');
  });
});

describe('JsonReporter', () => {
  it('writes the full result as JSON to stdout', () => {
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    new JsonReporter().emitResult(result);
    expect(stdout).toHaveBeenCalledWith(JSON.stringify(result) + '\n');
  });

  it('writes errors as JSON to stdout', () => {
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    new JsonReporter().emitError('bad input', 1);
    expect(stdout).toHaveBeenCalledWith(JSON.stringify({ error: 'bad input', code: 1 }) + '\n');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/unit/reporter.test.ts`
Expected: FAIL — cannot find module `../../src/reporter/plain.js`.

- [ ] **Step 3: Implement `src/reporter/interface.ts`**

```ts
import type { RewriteResult } from '../types/result.js';

export interface LensListItem {
  name: string;
  description: string;
  source: string;
}

export interface Reporter {
  emitResult(result: RewriteResult): void;
  emitError(message: string, code: 1 | 2): void;
  emitList(items: LensListItem[]): void;
}
```

- [ ] **Step 4: Implement `src/reporter/plain.ts`**

```ts
import type { Reporter, LensListItem } from './interface.js';
import type { RewriteResult } from '../types/result.js';

export class PlainReporter implements Reporter {
  emitResult(result: RewriteResult): void {
    process.stdout.write(`${result.improved}\n`);
  }

  emitError(message: string, _code: 1 | 2): void {
    process.stderr.write(`error: ${message}\n`);
  }

  emitList(items: LensListItem[]): void {
    for (const item of items) {
      process.stdout.write(`${item.name} (${item.source}) - ${item.description}\n`);
    }
  }
}
```

- [ ] **Step 5: Implement `src/reporter/json.ts`**

```ts
import type { Reporter, LensListItem } from './interface.js';
import type { RewriteResult } from '../types/result.js';

export class JsonReporter implements Reporter {
  emitResult(result: RewriteResult): void {
    process.stdout.write(JSON.stringify(result) + '\n');
  }

  emitError(message: string, code: 1 | 2): void {
    process.stdout.write(JSON.stringify({ error: message, code }) + '\n');
  }

  emitList(items: LensListItem[]): void {
    process.stdout.write(JSON.stringify(items) + '\n');
  }
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run test/unit/reporter.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 7: Commit**

```bash
git add src/reporter test/unit/reporter.test.ts
git commit -m "feat: add Reporter interface with plain-text and JSON implementations"
```

---

### Task 8: SDK (programmatic API tying modules together)

**Files:**
- Create: `src/sdk.ts`
- Test: `test/unit/sdk.test.ts`

**Interfaces:**
- Consumes: `rewriteLocal` (`src/rewrite/local.ts`), `rewriteLlm` (`src/rewrite/llm.ts`), `loadLenses`/`getLens` (`src/lenses/registry.ts`), `resolveConfig` (`src/config/loader.ts`), `ProjectConfig` (`src/types/config.ts`), `RewriteResult` (`src/types/result.ts`).
- Produces: `rewrite(input: RewriteInput): Promise<RewriteResult>`, `listLenses(cwd?: string): LoadedLens[]`, `resolveConfig` (re-exported) from `src/sdk.ts`. Later tasks (CLI) call all three; `RewriteInput = { prompt: string; cwd: string; lensName?: string; flags?: Partial<ProjectConfig> }`.

- [ ] **Step 1: Write the failing test**

```ts
// test/unit/sdk.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const rewriteLocal = vi.fn(() => ({
  original: 'x', improved: 'local result', lens: null, mode: 'local', provider: null, model: null,
}));
const rewriteLlm = vi.fn(async () => ({
  original: 'x', improved: 'llm result', lens: 'clarity', mode: 'llm', provider: 'anthropic', model: 'claude-opus-4-6',
}));

vi.mock('../../src/rewrite/local.js', () => ({ rewriteLocal }));
vi.mock('../../src/rewrite/llm.js', () => ({ rewriteLlm }));

import { rewrite, listLenses } from '../../src/sdk.js';

beforeEach(() => vi.clearAllMocks());

describe('rewrite', () => {
  it('uses the local engine when config mode is "local"', async () => {
    const result = await rewrite({ prompt: 'x', cwd: '/does/not/matter', flags: { mode: 'local' } });
    expect(rewriteLocal).toHaveBeenCalledWith('x');
    expect(result.improved).toBe('local result');
  });

  it('uses the LLM engine and resolves the requested lens when config mode is "llm"', async () => {
    const result = await rewrite({
      prompt: 'x',
      cwd: '/does/not/matter',
      lensName: 'clarity',
      flags: { mode: 'llm' },
    });
    expect(rewriteLlm).toHaveBeenCalled();
    const [promptArg, lensArg] = rewriteLlm.mock.calls[0];
    expect(promptArg).toBe('x');
    expect(lensArg.name).toBe('clarity');
    expect(result.improved).toBe('llm result');
  });

  it('throws a descriptive error for an unknown lens in llm mode', async () => {
    await expect(
      rewrite({ prompt: 'x', cwd: '/does/not/matter', lensName: 'nope', flags: { mode: 'llm' } })
    ).rejects.toThrow(/unknown lens/i);
  });
});

describe('listLenses', () => {
  it('returns the merged builtin lens set', () => {
    const lenses = listLenses('/does/not/matter/.reprompt/lenses');
    expect(lenses.map((l) => l.name)).toContain('clarity');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/unit/sdk.test.ts`
Expected: FAIL — cannot find module `../../src/sdk.js`.

- [ ] **Step 3: Implement `src/sdk.ts`**

```ts
import { join } from 'node:path';
import { rewriteLocal } from './rewrite/local.js';
import { rewriteLlm } from './rewrite/llm.js';
import { loadLenses, getLens, type LoadedLens } from './lenses/registry.js';
import { resolveConfig as resolveConfigImpl } from './config/loader.js';
import type { ProjectConfig } from './types/config.js';
import type { RewriteResult } from './types/result.js';

export interface RewriteInput {
  prompt: string;
  cwd: string;
  lensName?: string;
  flags?: Partial<ProjectConfig>;
}

function projectLensDir(cwd: string): string {
  return join(cwd, '.reprompt', 'lenses');
}

export async function rewrite(input: RewriteInput): Promise<RewriteResult> {
  const config = resolveConfigImpl({ cwd: input.cwd, flags: input.flags });

  if (config.mode === 'local') {
    return rewriteLocal(input.prompt);
  }

  const lensName = input.lensName ?? config.defaultLens;
  const lens = getLens(lensName, projectLensDir(input.cwd));
  if (!lens) {
    throw new Error(`unknown lens "${lensName}"`);
  }

  return rewriteLlm(input.prompt, lens, config);
}

export function listLenses(cwd?: string): LoadedLens[] {
  return loadLenses(cwd ? projectLensDir(cwd) : undefined);
}

export const resolveConfig = resolveConfigImpl;
export type { ProjectConfig, RewriteResult, LoadedLens };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/unit/sdk.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/sdk.ts test/unit/sdk.test.ts
git commit -m "feat: add programmatic SDK tying rewrite engines, lenses, and config together"
```

---

### Task 9: Agent-facing docs (`--agent` manual, `--skill` generator)

**Files:**
- Create: `src/agent-docs/commands.ts`
- Create: `src/agent-docs/manual.ts`
- Create: `src/agent-docs/skill.ts`
- Test: `test/unit/agent-docs.test.ts`

**Interfaces:**
- Produces: `COMMANDS: CommandDoc[]` from `src/agent-docs/commands.ts` (`CommandDoc = { name: string; usage: string; description: string }`); `renderManual(): string` from `src/agent-docs/manual.ts`; `renderSkill(): string` from `src/agent-docs/skill.ts`. Later tasks (CLI) call `renderManual`/`renderSkill` for `--agent`/`--skill`.

- [ ] **Step 1: Write the failing test**

```ts
// test/unit/agent-docs.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/unit/agent-docs.test.ts`
Expected: FAIL — cannot find module `../../src/agent-docs/commands.js`.

- [ ] **Step 3: Implement `src/agent-docs/commands.ts`**

```ts
export interface CommandDoc {
  name: string;
  usage: string;
  description: string;
}

export const COMMANDS: CommandDoc[] = [
  { name: 'rewrite', usage: 'reprompt "<prompt text>"', description: 'Rewrite a prompt passed as an argument (local mode by default).' },
  { name: 'rewrite-stdin', usage: 'echo "prompt" | reprompt', description: 'Rewrite a prompt piped via stdin.' },
  { name: 'rewrite-file', usage: 'reprompt -f prompt.txt', description: 'Rewrite a prompt read from a file.' },
  { name: 'llm-flag', usage: 'reprompt --llm "<prompt>"', description: 'Use LLM-powered rewriting instead of local heuristics.' },
  { name: 'lens-flag', usage: 'reprompt --lens <name> --llm "<prompt>"', description: 'Select a rewrite lens (perspective) for LLM mode.' },
  { name: 'provider-flags', usage: 'reprompt --provider <name> --model <name> --llm "<prompt>"', description: 'Override the configured provider/model for this run.' },
  { name: 'lenses-list', usage: 'reprompt lenses list', description: 'List available lenses (builtin and project-local).' },
  { name: 'lenses-show', usage: 'reprompt lenses show <name>', description: "Print a lens's configuration." },
  { name: 'init', usage: 'reprompt init', description: 'Scaffold .reprompt/config.yaml and .reprompt/lenses/ in the current directory.' },
  { name: 'agent', usage: 'reprompt --agent', description: 'Print the full operating manual for AI agents.' },
  { name: 'skill', usage: 'reprompt --skill', description: 'Print an installable Claude Code SKILL.md to stdout.' },
  { name: 'help', usage: 'reprompt help <command>', description: 'Print help for a specific command.' },
  { name: 'json-flag', usage: 'reprompt --json ...', description: 'Emit structured JSON instead of plain text (any command).' },
];
```

- [ ] **Step 4: Implement `src/agent-docs/manual.ts`**

```ts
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
```

- [ ] **Step 5: Implement `src/agent-docs/skill.ts`**

```ts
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
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run test/unit/agent-docs.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 7: Commit**

```bash
git add src/agent-docs test/unit/agent-docs.test.ts
git commit -m "feat: add agent-facing operating manual and SKILL.md generator"
```

---

### Task 10: CLI entry (`bin/reprompt.ts`)

**Files:**
- Create: `bin/reprompt.ts`
- Test: `test/unit/cli-input.test.ts`

**Interfaces:**
- Consumes: `rewrite`, `listLenses`, `resolveConfig` (`src/sdk.ts`, Task 8); `scaffoldProject` (`src/config/init.ts`, Task 3); `PlainReporter`, `JsonReporter` (`src/reporter/*.ts`, Task 7); `renderManual` (`src/agent-docs/manual.ts`, Task 9); `renderSkill` (`src/agent-docs/skill.ts`, Task 9).
- Produces: `readPromptInput(opts: { arg?: string; file?: string; stdin: NodeJS.ReadableStream }): Promise<string>` — extracted as a standalone testable function in `bin/reprompt.ts` (exported for the unit test); the rest of the file wires `commander` and is covered by Task 11's integration tests.

- [ ] **Step 1: Write the failing test for input resolution**

```ts
// test/unit/cli-input.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/unit/cli-input.test.ts`
Expected: FAIL — cannot find module `../../bin/reprompt.js`.

- [ ] **Step 3: Implement `bin/reprompt.ts`**

```ts
#!/usr/bin/env node
import { Command } from 'commander';
import { readFileSync } from 'node:fs';
import { rewrite, listLenses } from '../src/sdk.js';
import { scaffoldProject } from '../src/config/init.js';
import { PlainReporter } from '../src/reporter/plain.js';
import { JsonReporter } from '../src/reporter/json.js';
import { renderManual } from '../src/agent-docs/manual.js';
import { renderSkill } from '../src/agent-docs/skill.js';
import type { Reporter } from '../src/reporter/interface.js';

export async function readPromptInput(opts: {
  arg?: string;
  file?: string;
  stdin: NodeJS.ReadableStream;
}): Promise<string> {
  if (opts.arg) return opts.arg;
  if (opts.file) return readFileSync(opts.file, 'utf8').trim();

  const chunks: Buffer[] = [];
  for await (const chunk of opts.stdin) {
    chunks.push(Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) {
    throw new Error('no prompt provided (pass an argument, --file, or pipe stdin)');
  }
  return text;
}

function makeReporter(json: boolean): Reporter {
  return json ? new JsonReporter() : new PlainReporter();
}

async function main(): Promise<void> {
  const program = new Command();
  program.name('reprompt').description('Rewrite rough prompts into clearer ones.');

  program
    .argument('[prompt]', 'prompt text to rewrite')
    .option('-f, --file <path>', 'read the prompt from a file')
    .option('--llm', 'use LLM-powered rewriting instead of local heuristics')
    .option('--lens <name>', 'rewrite lens to use in LLM mode')
    .option('--provider <name>', 'override the configured provider')
    .option('--model <name>', 'override the configured model')
    .option('--json', 'emit structured JSON instead of plain text')
    .option('--agent', 'print the agent operating manual and exit')
    .option('--skill', 'print an installable SKILL.md and exit')
    .action(async (promptArg, opts) => {
      const reporter = makeReporter(Boolean(opts.json));

      if (opts.agent) {
        process.stdout.write(renderManual());
        return;
      }
      if (opts.skill) {
        process.stdout.write(renderSkill());
        return;
      }

      let prompt: string;
      try {
        prompt = await readPromptInput({ arg: promptArg, file: opts.file, stdin: process.stdin });
      } catch (err) {
        reporter.emitError(err instanceof Error ? err.message : String(err), 1);
        process.exitCode = 1;
        return;
      }

      try {
        const result = await rewrite({
          prompt,
          cwd: process.cwd(),
          lensName: opts.lens,
          flags: {
            ...(opts.llm ? { mode: 'llm' as const } : {}),
            ...(opts.provider ? { provider: opts.provider } : {}),
            ...(opts.model ? { model: opts.model } : {}),
          },
        });
        reporter.emitResult(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const code = /unknown lens/i.test(message) ? 1 : 2;
        reporter.emitError(message, code);
        process.exitCode = code;
      }
    });

  const lenses = program.command('lenses').description('Work with rewrite lenses');
  lenses
    .command('list')
    .description('List available lenses')
    .option('--json', 'emit structured JSON instead of plain text')
    .action((opts) => {
      const reporter = makeReporter(Boolean(opts.json));
      const items = listLenses(process.cwd()).map((l) => ({
        name: l.name,
        description: l.description,
        source: l.source,
      }));
      reporter.emitList(items);
    });

  lenses
    .command('show <name>')
    .description("Print a lens's configuration")
    .action((name) => {
      const lens = listLenses(process.cwd()).find((l) => l.name === name);
      if (!lens) {
        process.stderr.write(`error: unknown lens "${name}"\n`);
        process.exitCode = 1;
        return;
      }
      process.stdout.write(JSON.stringify(lens, null, 2) + '\n');
    });

  program
    .command('init')
    .description('Scaffold .reprompt/config.yaml and .reprompt/lenses/ in the current directory')
    .action(() => {
      const { created } = scaffoldProject(process.cwd());
      for (const path of created) {
        process.stdout.write(`created ${path}\n`);
      }
    });

  await program.parseAsync(process.argv);
}

const isMain = process.argv[1]?.endsWith('reprompt.js') || process.argv[1]?.endsWith('reprompt.ts');
if (isMain) {
  main().catch((err) => {
    process.stderr.write(`error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 2;
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/unit/cli-input.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add bin/reprompt.ts test/unit/cli-input.test.ts
git commit -m "feat: add CLI entry wiring rewrite, lenses, init, agent, and skill commands"
```

---

### Task 11: Build + end-to-end integration tests

**Files:**
- Test: `test/integration/cli.test.ts`
- Modify: `package.json:scripts.test` (add pretest build step)

**Interfaces:**
- Consumes: the built `dist/bin/reprompt.js` (produced by `npm run build` from Tasks 1–10).
- Produces: none (leaf task — verifies the whole system end-to-end).

- [ ] **Step 1: Update `package.json` test script to build first**

Change the `"test"` script from `"vitest run"` to `"npm run build && vitest run"`.

- [ ] **Step 2: Write the integration test**

```ts
// test/integration/cli.test.ts
import { describe, it, expect } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const execFileAsync = promisify(execFile);
const BIN = join(process.cwd(), 'dist', 'bin', 'reprompt.js');

async function run(args: string[], opts: { cwd?: string; input?: string } = {}) {
  try {
    const { stdout, stderr } = await execFileAsync('node', [BIN, ...args], {
      cwd: opts.cwd ?? process.cwd(),
      input: opts.input,
    });
    return { stdout, stderr, code: 0 };
  } catch (err: any) {
    return { stdout: err.stdout ?? '', stderr: err.stderr ?? '', code: err.code ?? 1 };
  }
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
```

- [ ] **Step 3: Run the full test suite (build + unit + integration)**

Run: `npm test`
Expected: PASS — all unit test files from Tasks 1–10 plus `test/integration/cli.test.ts` (9 tests) pass; build completes without TypeScript errors.

- [ ] **Step 4: Commit**

```bash
git add package.json test/integration/cli.test.ts
git commit -m "test: add end-to-end CLI integration tests and wire build into test script"
```

---

## Self-Review Notes

- **Spec coverage:** local + LLM rewrite (Tasks 4, 6), lens system with builtin/override/extensibility (Task 2), any-provider incl. enterprise via AI SDK v5 registry + openai-compatible catch-all (Task 5), Interface/Model/Service layering (Tasks 1, 2, 3, 5, 7, 8), `--agent`/`--skill` (Task 9), config precedence (Task 3), reporter/output contract incl. `--json` (Task 7), CLI surface — arg/stdin/file, `lenses list/show`, `init`, `help` (Tasks 10–11), testing strategy with mocked provider network calls (Tasks 5, 6, all unit tasks) — all covered.
- **Placeholder scan:** no TBD/TODO markers; every step has runnable code and exact commands.
- **Type consistency:** `RewriteResult`, `ProjectConfig`, `Lens`/`LoadedLens` shapes are defined once in Task 1/2 and reused verbatim (same field names) through Tasks 4, 6, 7, 8, 10 — checked for drift.
