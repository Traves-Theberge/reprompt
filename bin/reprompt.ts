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
