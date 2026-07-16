import type { RewriteResult } from '../types/result.js';

export interface LensListItem {
  name: string;
  description: string;
  source: string;
}

export interface Reporter {
  emitResult(result: RewriteResult): void;
  emitError(message: string, code: 1 | 2): void;
  emitList(items: LensListItem[]): void;
}
