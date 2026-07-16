import type { Reporter, LensListItem } from './interface.js';
import type { RewriteResult } from '../types/result.js';

export class JsonReporter implements Reporter {
  emitResult(result: RewriteResult): void {
    process.stdout.write(JSON.stringify(result) + '\n');
  }

  emitError(message: string, code: 1 | 2): void {
    process.stdout.write(JSON.stringify({ error: message, code }) + '\n');
  }

  emitList(items: LensListItem[]): void {
    process.stdout.write(JSON.stringify(items) + '\n');
  }
}
