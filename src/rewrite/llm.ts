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
    model: effectiveConfig.model,
  };
}
