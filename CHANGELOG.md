# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [0.1.0] - 2026-07-15

### Added
- Project scaffolding (TypeScript, vitest, npm) and Model-layer Zod schemas (`Lens`, `ProjectConfig`, `RewriteResult`).
- Lens registry: builtin lenses (`clarity`, `structure`, `agent-instructions`, `few-shot`) with project-local override support.
- Config loader and `reprompt init` scaffold for `.reprompt/config.yaml` and `.reprompt/lenses/`.
- Local heuristic rewrite engine (`--mode local`, the default — no API key or network call required).
- Multi-provider AI SDK v5 provider registry, including enterprise providers (Anthropic, OpenAI, Azure, Bedrock, Vertex, and a custom OpenAI-compatible endpoint).
- LLM rewrite engine (`--llm`) that runs a lens's system prompt against the configured provider/model.
- Plain-text and JSON reporters for consistent CLI output.
- Programmatic SDK (`src/sdk.ts`) exposing `rewrite`, `listLenses`, and `resolveConfig` for embedding reprompt in other tools.
- Agent-facing docs: `--agent` prints an operating manual, `--skill` prints an installable `SKILL.md`.
- `reprompt` CLI (`bin/reprompt.ts`): rewrite a prompt from an argument, `--file`, or stdin; `lenses list`/`lenses show <name>`; `init`; `--llm`, `--lens`, `--provider`/`--model` overrides, and `--json` output.
- End-to-end integration tests covering the CLI surface (`test/integration/cli.test.ts`).
- `CLAUDE.md` project-rules doc and the `.claude/skills/author-lens/SKILL.md` skill for authoring custom lenses.
