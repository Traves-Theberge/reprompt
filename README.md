# reprompt

Rewrite rough prompts into clearer ones — locally with zero-network
heuristics, or via any LLM provider (including enterprise ones like Azure
OpenAI, AWS Bedrock, and Google Vertex).

```
$ reprompt "write me a blog post"
write me a blog post

Consider specifying:
- target audience
- tone/style
- length
- output format
```

## Features

- **Two rewrite modes.** `local` (default) applies fast, offline heuristics — no API key, no network call. `--llm` sends the prompt to a configured provider through a named "lens."
- **Lenses.** A lens is a YAML file defining a rewrite perspective: a system prompt plus generation tunables (model, temperature, max tokens). Four ship built-in — `clarity`, `structure`, `agent-instructions`, `few-shot` — and you can add your own in `.reprompt/lenses/`. See [Authoring lenses](#authoring-lenses) below.
- **Any provider, including enterprise.** Built on [Vercel AI SDK v5](https://ai-sdk.dev)'s `createProviderRegistry`: first-class support for Anthropic, OpenAI, Azure OpenAI, AWS Bedrock, and Google Vertex, plus an OpenAI-compatible catch-all for internal gateways, self-hosted models, or anything else with an OpenAI-shaped API.
- **Agent-friendly.** `reprompt --agent` prints a full plain-text operating manual for an AI agent to read. `reprompt --skill` prints a ready-to-install Claude Code `SKILL.md`. Both are generated from one source of truth, so they can't drift from the real CLI.
- **Scriptable output.** stdout carries data only, stderr carries diagnostics, exit codes are `0`/`1`/`2`. `--json` gives structured output for any command.
- **Clean architecture.** Interface/Model/Service layering — a thin CLI (`bin/reprompt.ts`) over a programmatic SDK (`src/sdk.ts`), so you can embed reprompt in other tools instead of shelling out.

## Install

```bash
npm install -g reprompt
```

Or run without installing:

```bash
npx reprompt "write me a blog post"
```

### From source

```bash
git clone <this-repo>
cd reprompt
npm install
npm run build
node dist/bin/reprompt.js "write me a blog post"
```

## Usage

### Rewrite a prompt

```bash
reprompt "write me a blog post"           # from an argument
echo "write me a blog post" | reprompt    # from stdin
reprompt -f prompt.txt                    # from a file
```

By default this uses **local mode** — no network call, no API key required.
The output is the original prompt plus a checklist of what's missing
(audience, tone, length, format).

### Rewrite with an LLM

```bash
reprompt --llm "write me a blog post"
reprompt --llm --lens structure "write me a blog post"
reprompt --llm --provider anthropic --model claude-opus-4-6 "write me a blog post"
```

`--llm` mode sends the prompt to a configured provider using a lens's system
prompt. The lens determines *how* the rewrite happens (perspective, tone,
tunables); `--provider`/`--model` (or your config file) determine *which
model* runs it.

### Lenses

```bash
reprompt lenses list          # show every lens reprompt currently sees
reprompt lenses show clarity  # print a lens's fully-parsed configuration
```

| Lens | What it does |
|---|---|
| `clarity` | Rewrites for clarity, specificity, and unambiguous scope |
| `structure` | Adds explicit sections: context, constraints, output format |
| `agent-instructions` | Splits a prompt into WHAT (goal) and HOW (constraints, verification) — optimized for a coding agent |
| `few-shot` | Adds illustrative examples where they'd clarify the desired output shape |

Add your own in `.reprompt/lenses/*.lens.yaml` — see
[Authoring lenses](#authoring-lenses).

### Configuration

```bash
reprompt init   # scaffolds .reprompt/config.yaml and .reprompt/lenses/
```

`.reprompt/config.yaml` (project) or `~/.config/reprompt/config.yaml`
(global):

```yaml
mode: local            # local | llm
provider: anthropic
model: claude-opus-4-6
defaultLens: clarity
customProvider:         # optional — for enterprise/internal endpoints
  name: internal-gateway
  baseURL: https://llm.internal.corp/v1
  apiKeyEnv: INTERNAL_LLM_API_KEY
```

Precedence: **CLI flags > project config > global config > built-in
defaults**. API keys are always read from environment variables — never
stored in a config file.

| Provider | Env var |
|---|---|
| `anthropic` | `ANTHROPIC_API_KEY` |
| `openai` | `OPENAI_API_KEY` |
| `azure` | `AZURE_API_KEY`, `AZURE_RESOURCE_NAME` |
| `bedrock` | standard AWS credentials (`AWS_REGION`, etc.) |
| `vertex` | `GOOGLE_VERTEX_PROJECT` + standard Google credentials |
| `custom` | whatever env var you set as `customProvider.apiKeyEnv` |

### Agent integration

```bash
reprompt --agent                                    # print the operating manual
reprompt --skill > .claude/skills/reprompt/SKILL.md  # install as a Claude Code skill
```

### JSON output

Any command accepts `--json` for structured output instead of plain text:

```bash
reprompt --json "write me a blog post"
reprompt lenses list --json
```

### Output contract

- stdout carries data only (the rewritten prompt, JSON, lens lists).
- stderr carries diagnostics, warnings, and progress.
- Exit codes: `0` success, `1` user error (missing prompt, invalid lens name), `2` runtime error (provider/network failure).

## Authoring lenses

A lens is a YAML file at `.reprompt/lenses/<name>.lens.yaml`:

```yaml
name: code-review
description: Rewrite a prompt into review criteria for an automated code-review agent
temperature: 0.2
systemPrompt: |
  You rewrite rough prompts into explicit code-review criteria: what to check
  (correctness, security, style), what severity each check should carry, and
  what format the findings should be reported in. Preserve intent.
  Output only the rewritten prompt, no commentary.
requirements:
  - Separate checks by category (correctness / security / style)
  - Specify a findings output format (e.g. file:line + severity + description)
```

A project-local lens whose `name` matches a builtin **overrides** it; a new
`name` is added alongside the builtins. `model` (if set) is a bare model
name that overrides the model used for that lens only — it cannot switch
providers, only the model within your configured provider.

This repo ships a Claude Code skill for authoring lenses interactively —
**`.claude/skills/author-lens/SKILL.md`**. If you're working in this repo
with Claude Code, just ask it to help you write a lens and the skill loads
automatically. It covers the full schema, good `systemPrompt` practice,
validation (`reprompt lenses list`/`show`), and common mistakes.

## Architecture

```
bin/reprompt.ts       # thin CLI entry (commander) over the SDK
src/
  sdk.ts              # programmatic API — rewrite(), listLenses(), resolveConfig()
  types/              # Model layer: Zod schemas (Lens, ProjectConfig, RewriteResult)
  lenses/              # lens registry: builtin + project-local, override by name
  providers/           # AI SDK v5 provider registry + model resolution
  rewrite/              # local heuristic engine + LLM rewrite engine
  reporter/             # Reporter interface + plain-text/JSON implementations
  config/               # config loader (precedence) + init scaffold
  agent-docs/           # --agent manual + --skill generator, one source of truth
```

`bin/reprompt.ts` is the only file that touches `commander` — everything
else is a plain, independently unit-testable module with no CLI
dependency. `src/sdk.ts` is a full programmatic API; the CLI is just one
consumer of it.

Full design rationale: [`docs/superpowers/specs/2026-07-15-reprompt-cli-design.md`](docs/superpowers/specs/2026-07-15-reprompt-cli-design.md).

## Development

```bash
npm install
npm test          # builds, then runs the full unit + integration suite
npm run test:watch
```

See [`CLAUDE.md`](CLAUDE.md) for the project's TDD workflow and release
hygiene rules, and [`CHANGELOG.md`](CHANGELOG.md) for what's shipped.

## License

Unlicensed — set your own before publishing.
