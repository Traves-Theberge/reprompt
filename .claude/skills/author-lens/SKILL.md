---
name: author-lens
description: Guide for authoring custom reprompt lenses (rewrite perspectives). Use when the user wants to create, edit, or debug a `.reprompt/lenses/*.lens.yaml` file, or asks how to customize how reprompt rewrites prompts for a specific use case.
---

# Authoring a reprompt Lens

A **lens** is a named rewrite perspective for `reprompt`'s LLM mode
(`reprompt --llm --lens <name> "..."`). It's a single YAML file that defines
a system prompt plus generation tunables. reprompt ships four built-in
lenses (`clarity`, `structure`, `agent-instructions`, `few-shot`) — this
skill is for writing your own.

## Where lens files live

- Builtins ship in the package at `src/lenses/builtin/*.lens.yaml` — don't edit these.
- Project-local lenses go in `.reprompt/lenses/*.lens.yaml` in the current working directory.
- A project-local lens whose `name` matches a builtin **overrides** it. A project-local lens with a new `name` is added alongside the builtins.
- Run `reprompt init` to scaffold `.reprompt/lenses/` if it doesn't exist yet.

## File format

One lens per file, named `<name>.lens.yaml` (the filename convention is for
humans — the `name` field inside the file is what reprompt actually keys
on). Schema (defined in `src/types/lens.ts`):

```yaml
name: my-lens                # required, non-empty string — the lens's identity
description: One-line summary of what this lens does   # required, non-empty string
model: null                  # optional — a bare model name (e.g.
                              # claude-haiku-4-5, NOT "anthropic:claude-haiku-4-5")
                              # to override the model used for this lens only.
                              # Leave null/omit to use the config's default model.
                              # NOTE: this can only override the model name — it
                              # always resolves under the project's already-
                              # configured `provider`; a lens cannot switch providers.
temperature: 0.3             # optional, 0-2, default 0.3
maxTokens: null               # optional, positive integer, or omit/null for no limit
systemPrompt: |                # required, non-empty — the instruction sent
  You rewrite rough prompts by...
  Output only the rewritten prompt, no commentary.
requirements:                 # optional list of strings, default [] — a
  - Preserve the original intent    # human-readable checklist documenting
  - ...                             # what the systemPrompt is supposed to enforce
```

Only `name`, `description`, and `systemPrompt` are required. Everything
else has a sensible default (see `LensSchema` in `src/types/lens.ts` for the
authoritative defaults).

## Writing a good `systemPrompt`

- End with an explicit output instruction: `Output only the rewritten prompt, no commentary.` — without this, models tend to add preamble ("Here's the rewritten prompt:") that pollutes stdout, since reprompt's plain reporter writes the model's raw output straight to stdout.
- State "Preserve the original intent" explicitly — otherwise rewrites can drift into solving a different problem than the user asked.
- Keep it focused on ONE perspective. If you're tempted to cover multiple concerns (clarity AND structure AND examples), consider whether you actually want two separate lenses instead — lenses are meant to be composable choices, not a single do-everything prompt.
- Look at the four builtins (`src/lenses/builtin/*.lens.yaml`) for the house style before writing your own.

## Example: a new lens

A lens for rewriting prompts destined for a code-review agent:

```yaml
# .reprompt/lenses/code-review.lens.yaml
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

## Example: overriding a builtin

To change the built-in `clarity` lens's temperature without forking the
package, create `.reprompt/lenses/clarity.lens.yaml` with the same `name:
clarity` and your preferred settings — it fully replaces the builtin
(the registry keys on `name`, last-loaded wins; project lenses load after
builtins).

## Validating your lens

- `reprompt lenses list` — shows every lens reprompt currently sees, with `(builtin)` or `(project)` provenance. Confirm your lens appears with the source you expect.
- `reprompt lenses show <name>` — prints the fully-parsed lens (after Zod validation and defaulting) as JSON. Use this to confirm your YAML parsed the way you intended, especially defaults you left unset.
- If a lens file is malformed (invalid YAML, or fails `LensSchema` validation — e.g. missing `systemPrompt`), reprompt skips it and prints a warning to stderr rather than failing the whole run. If your lens doesn't show up in `lenses list`, run reprompt with stderr visible and check for a `warning: skipping invalid lens file ...` line naming your file and the parse/validation error.
- Try it end to end: `reprompt --llm --lens <name> "some rough prompt"`.

## Common mistakes

- Forgetting the `.lens.yaml` suffix — files without it are ignored by the loader.
- An empty or missing `systemPrompt` — this is a required field; the file will be skipped with a validation warning, not silently accepted with a blank prompt.
- Setting `temperature` outside `0-2` or `maxTokens` to a non-positive number — both are enforced by the schema and will fail validation.
- Expecting a project lens with a *different* `name` to override a builtin — override only happens on an exact `name` match; a typo just adds a new, separate lens instead of replacing the one you meant to replace.
