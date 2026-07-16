# CLAUDE.md

Rules for working on `reprompt` — a Node/TypeScript CLI that rewrites rough
prompts into clearer ones, locally or via any LLM provider.

Design spec: `docs/superpowers/specs/2026-07-15-reprompt-cli-design.md`
Implementation plan: `docs/superpowers/plans/2026-07-15-reprompt-cli.md`

## Stack

- Node.js (ESM, `"type": "module"`), TypeScript (strict mode), `NodeNext` module resolution — imports use explicit `.js` extensions.
- Package manager: `npm`.
- Test runner: `vitest` (`npm test` runs build + full suite).
- CLI parsing: `commander`. Schema validation: `zod`. Config/lens files: `js-yaml`.
- LLM provider abstraction: `ai` (Vercel AI SDK v5) + `@ai-sdk/*` provider packages, via `createProviderRegistry`.

## Architecture

Interface/Model/Service layering — see the design spec for the full source
tree. In short:

- `src/types/` — Model layer: Zod schemas (`Lens`, `ProjectConfig`, `RewriteResult`). Every later module imports these; field names/types/defaults are load-bearing and must not drift.
- `src/lenses/`, `src/providers/`, `src/rewrite/`, `src/config/` — Service layer: pure, independently unit-testable modules. No module under `src/` may require spawning the CLI process to test.
- `src/reporter/` — explicit `Reporter` interface with swappable `plain`/`json` implementations.
- `bin/reprompt.ts` — thin CLI entry over `src/sdk.ts`, the programmatic API. The CLI is one consumer of the SDK, not the other way around.

Follow this layering for any new code: schema changes go in `src/types/`,
business logic in a service module, CLI wiring only in `bin/reprompt.ts`.

## Development workflow (TDD)

Every behavior change follows red → green → commit:

1. Write the failing test first.
2. Run it and confirm it fails for the expected reason.
3. Write the minimal implementation to pass.
4. Run it and confirm it passes.
5. Commit.

No BDD/Gherkin outer loop — this project uses `vitest` unit tests plus a
CLI-level integration suite (`test/integration/`) that spawns the built
binary and asserts stdout/stderr/exit codes. That integration suite is the
acceptance layer; there is no separate feature-file layer.

Run: `npm test` (builds then runs the full suite), `npx vitest run <file>` for a single test file.

## Output contract (binding, do not change casually)

- stdout carries data only (rewritten prompt, JSON, lens lists).
- stderr carries diagnostics, warnings, and progress.
- Exit codes: `0` success, `1` user error (bad input, missing prompt, invalid lens), `2` runtime error (provider/network failure).

## Config & secrets

- Precedence: CLI flags > `./.reprompt/config.yaml` (project) > `~/.config/reprompt/config.yaml` (global) > schema defaults.
- API keys are always read from environment variables — never written to or read from config files.

## Release hygiene

Required for every substantive change (a feature, a fix, a schema/API
change, a behavior change) in the same change, not as a follow-up:

- **CHANGELOG.md** — add an entry under a dated version section (Keep a Changelog format: Added / Changed / Fixed / Removed).
- **package.json version** — bump it. Default to a patch bump unless the change clearly warrants more (e.g. a breaking CLI flag change). Keep the CHANGELOG's top version and `package.json` in lockstep.
- Trivial exception: pure non-shipping changes (comment, typo, test-only tweak) don't need a version bump or changelog entry.

## Completion reports

When finishing a substantive task, close with:

```
## Report
<one-line summary: what was implemented, branch, commit ref>

### Files created
- `path` — what it does

### Files modified
- `path` — what changed

### Key implementation notes
- load-bearing decisions, patterns followed, non-obvious choices

### Gate results
- `npm test` — pass/fail, N tests

Note: caveats, deferred work, intentional omissions and why.
```

A trivial change doesn't need the full report — a sentence is fine.
