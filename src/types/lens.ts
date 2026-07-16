import { z } from 'zod';

export const LensSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  model: z.string().nullable().default(null),
  temperature: z.number().min(0).max(2).default(0.3),
  maxTokens: z.number().int().positive().nullable().default(null),
  systemPrompt: z.string().min(1),
  requirements: z.array(z.string()).default([]),
});

export type Lens = z.infer<typeof LensSchema>;
