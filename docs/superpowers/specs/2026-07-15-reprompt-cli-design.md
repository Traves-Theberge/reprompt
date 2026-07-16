# reprompt CLI — Design Spec

Date: 2026-07-15
Status: Approved (pending final user sign-off on written spec)

## Purpose

`reprompt` is a Node/TypeScript CLI that rewrites/improves rough prompts into
clearer, more effective ones. It supports two rewrite mechanisms (local
rule-based heuristics, and LLM-powered rewriting via any provider — including
enterprise providers), a "lens" system for different rewrite perspectives
borrowed from `docwright`, and agent-facing self-documentation (`--agent`,
`--skill`) borrowed from `redeploy`.

## Non-goals (v1)

- No prompt history/versioning/journal (may come later as a separate feature).
- No interactive REPL mode.
- No hosted service / web UI — CLI only, plus a programmatic SDK.

## Architecture

Interface / Model / Service layering, "harness engineered" — thin CLI entry,
fat SDK, swappable providers and reporters via explicit interfaces.

```
reprompt/
├── bin/
│   └── reprompt.ts              # thin CLI entry: parses argv (commander), calls sdk, exits with contract codes
├── src/
│   ├── sdk.ts                   # programmatic API: rewrite(), listLenses(), resolveConfig() — CLI is just one consumer
│   ├── types/                   # MODEL layer — Zod schemas + inferred types
│   │   ├── lens.ts              # Lens schema (name, description, systemPrompt, model, temperature, maxTokens, requirements[])
│   │   ├── config.ts            # ProjectConfig schema (provider, model, mode, lens default, custom endpoints)
│   │   └── result.ts            # RewriteResult schema (original, improved, lens, provider, model, tokensUsed?)
│   ├── providers/                # SERVICE — provider abstraction (AI SDK v5)
│   │   ├── registry.ts          # createProviderRegistry({anthropic, openai, azure, bedrock, vertex, custom}, {separator: ':'})
│   │   └── resolve.ts           # resolveModel(config): string -> LanguageModel, reads API keys from env
│   ├── lenses/                   # SERVICE — rewrite perspectives
│   │   ├── registry.ts          # loads builtin/*.lens.yaml + .reprompt/lenses/*.lens.yaml, Zod-validates, user overrides by name (skip+warn on invalid)
│   │   └── builtin/
│   │       ├── clarity.lens.yaml
│   │       ├── structure.lens.yaml
│   │       ├── agent-instructions.lens.yaml
│   │       └── few-shot.lens.yaml
│   ├── rewrite/                  # SERVICE — the two rewrite mechanisms
│   │   ├── local.ts             # rule-based heuristic engine, no network, no API key required
│   │   └── llm.ts               # generateText() via provider registry + lens systemPrompt
│   ├── reporter/                 # INTERFACE — output boundary
│   │   ├── interface.ts         # Reporter { emitResult(), emitError(), emitList() }
│   │   ├── plain.ts             # default: plain text to stdout, diagnostics to stderr
│   │   └── json.ts              # --json: structured JSON to stdout
│   ├── config/
│   │   └── loader.ts            # precedence: flags > ./.reprompt/config.yaml > ~/.config/reprompt/config.yaml > builtin defaults
│   └── agent-docs/               # agent-facing self-documentation
│       ├── manual.ts            # --agent: plain-text operating manual (contract, commands, config precedence)
│       └── skill.ts             # --skill: emits a ready-to-install SKILL.md (frontmatter + rules + output contract)
└── test/
    ├── unit/                     # lenses registry, provider resolve (mocked), local heuristics
    └── integration/              # spawns built bin, asserts stdout/exit codes, mocks provider network calls
```

## CLI surface

```
reprompt "<prompt text>"                  # rewrite via arg, local mode by default
echo "prompt" | reprompt                  # rewrite via stdin
reprompt -f prompt.txt                    # rewrite via file

reprompt --llm "<prompt>"                 # use LLM-powered rewrite instead of local heuristics
reprompt --provider anthropic --model claude-opus-4-6 --llm "<prompt>"
reprompt --lens structure --llm "<prompt>"

reprompt lenses list                      # list available lenses (builtin + project-local)
reprompt lenses show <name>               # print a lens's config

reprompt init                             # scaffold .reprompt/config.yaml + .reprompt/lenses/ in cwd

reprompt --agent                          # print full operating manual for AI agents (plain text)
reprompt --skill > .claude/skills/reprompt/SKILL.md   # emit installable SKILL.md

reprompt help <command>                   # per-command help
reprompt --json ...                       # structured JSON output instead of plain text (any command)
```

Output contract (matches redeploy's convention): stdout = data only, stderr =
diagnostics/progress, exit codes `0` success / `1` user error (bad input,
missing prompt, invalid lens) / `2` runtime error (network/provider failure).

## Lens system

A lens is a YAML file defining a rewrite perspective:

```yaml
# src/lenses/builtin/clarity.lens.yaml
name: clarity
description: Rewrite for clarity, specificity, and unambiguous scope
model: null            # falls back to config/provider default if unset
temperature: 0.3
systemPrompt: |
  You rewrite rough prompts into clear, specific, unambiguous prompts...
requirements:
  - Preserve the original intent
  - Make implicit assumptions explicit
```

Builtins ship in `src/lenses/builtin/`. Project-local lenses in
`.reprompt/lenses/*.lens.yaml` are loaded on top and **override by name** —
same mechanism as docwright. Invalid lens files are skipped with a stderr
warning, not a hard failure. `reprompt lenses list` shows the merged set with
provenance (builtin vs. project).

Default builtin set: `clarity`, `structure`, `agent-instructions`, `few-shot`.

## Provider abstraction (Vercel AI SDK v5)

Built on `ai` v5 + `createProviderRegistry`, replacing a hand-rolled
switch-statement resolver:

```ts
// src/providers/registry.ts
import { createProviderRegistry } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { createAzure } from '@ai-sdk/azure';
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { createVertex } from '@ai-sdk/google-vertex';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';

export function buildRegistry(config: ProjectConfig) {
  return createProviderRegistry({
    anthropic: createAnthropic({ apiKey: env('ANTHROPIC_API_KEY') }),
    openai: createOpenAI({ apiKey: env('OPENAI_API_KEY') }),
    azure: createAzure({ apiKey: env('AZURE_API_KEY'), resourceName: env('AZURE_RESOURCE_NAME') }),
    bedrock: createAmazonBedrock({ region: env('AWS_REGION') }),
    vertex: createVertex({ project: env('GOOGLE_VERTEX_PROJECT') }),
    // arbitrary/enterprise OpenAI-compatible endpoints (self-hosted, LiteLLM, internal gateways)
    custom: createOpenAICompatible({
      name: config.customProvider?.name ?? 'custom',
      apiKey: env(config.customProvider?.apiKeyEnv ?? 'REPROMPT_CUSTOM_API_KEY'),
      baseURL: config.customProvider?.baseURL,
    }),
  }, { separator: ':' });
}
```

Model strings resolve as `"<provider>:<model>"` (e.g.
`anthropic:claude-opus-4-6`, `custom:internal-llm-v3`) from config or
`--provider`/`--model` flags. This is the "any provider including enterprise"
requirement: the five first-class packages cover the major clouds, and
`custom` (openai-compatible) covers anything else with an OpenAI-shaped API,
which is the common denominator for internal enterprise LLM gateways.

## Config

`.reprompt/config.yaml` (project) / `~/.config/reprompt/config.yaml`
(global), precedence `flags > project > global > builtin defaults`:

```yaml
mode: local            # local | llm
provider: anthropic
model: claude-opus-4-6
defaultLens: clarity
customProvider:
  name: internal-gateway
  baseURL: https://llm.internal.corp/v1
  apiKeyEnv: INTERNAL_LLM_API_KEY
```

API keys are never stored in config — always read from env vars, named per
provider (or `apiKeyEnv`-configurable for `custom`).

## Agent-facing docs (`--agent`, `--skill`)

- `--agent` prints a plain-text operating manual: output contract, full
  command/flag list, config precedence, exit codes — meant to be pasted into
  an agent's context or read via `reprompt --agent | less`.
- `--skill` prints a ready-to-install Claude Code `SKILL.md`: YAML
  frontmatter (`name`, `description` with trigger phrases), "How it works",
  "Rules", output contract — designed to be piped straight to
  `.claude/skills/reprompt/SKILL.md`.

Both are generated from the same source-of-truth command/flag registry (not
hand-duplicated strings), so they can't drift from the real CLI behavior.

## Error handling

- Missing prompt input (no arg, no stdin, no `-f`) → exit `1`, stderr usage
  hint.
- Invalid lens name → exit `1`, stderr lists available lenses.
- Provider/network failure in `--llm` mode → exit `2`, stderr shows
  provider-reported error; local mode never hits this path.
- Malformed user lens YAML → warning to stderr, that lens is skipped, run
  continues with the remaining valid lenses.

## Testing

- Unit (vitest): lens registry merge/override/validation, local heuristic
  engine, config precedence resolution, provider registry model-string
  resolution (network mocked).
- Integration: spawn the built `bin/reprompt.js`, assert stdout/stderr/exit
  codes for arg/stdin/file input, `--json` shape, `--agent`/`--skill` output,
  `lenses list`. LLM-mode integration tests mock the AI SDK provider calls —
  no real network/API keys in CI.

## Distribution

npm package, `bin: { reprompt: "./bin/reprompt.js" }`, installable via
`npm install -g reprompt` or `npx reprompt`.
