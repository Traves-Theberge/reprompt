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
