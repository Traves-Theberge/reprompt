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
