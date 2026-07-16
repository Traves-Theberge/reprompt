import type { RewriteResult } from '../types/result.js';

interface ChecklistItem {
  pattern: RegExp;
  hint: string;
}

const CHECKLIST: ChecklistItem[] = [
  { pattern: /audience|reader|beginner|expert|for\s+\w+\s+developers?/i, hint: 'target audience' },
  { pattern: /tone|style|friendly|formal|casual/i, hint: 'tone/style' },
  { pattern: /\d+\s*(word|words|line|lines|paragraph|paragraphs)/i, hint: 'length' },
  { pattern: /format|structure|markdown|json|bullet|table/i, hint: 'output format' },
];

export function rewriteLocal(prompt: string): RewriteResult {
  const trimmed = prompt.trim();
  const missing = CHECKLIST.filter((item) => !item.pattern.test(trimmed)).map((item) => item.hint);

  const improved =
    missing.length === 0
      ? trimmed
      : `${trimmed}\n\nConsider specifying:\n${missing.map((hint) => `- ${hint}`).join('\n')}`;

  return {
    original: prompt,
    improved,
    lens: null,
    mode: 'local',
    provider: null,
    model: null,
  };
}
