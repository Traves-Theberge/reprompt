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
