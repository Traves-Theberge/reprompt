import { z } from 'zod';

export const RewriteResultSchema = z.object({
  original: z.string(),
  improved: z.string(),
  lens: z.string().nullable(),
  mode: z.enum(['local', 'llm']),
  provider: z.string().nullable(),
  model: z.string().nullable(),
});

export type RewriteResult = z.infer<typeof RewriteResultSchema>;
