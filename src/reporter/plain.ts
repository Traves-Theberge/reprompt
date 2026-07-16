import type { Reporter, LensListItem } from './interface.js';
import type { RewriteResult } from '../types/result.js';

export class PlainReporter implements Reporter {
  emitResult(result: RewriteResult): void {
    process.stdout.write(`${result.improved}\n`);
  }

  emitError(message: string, _code: 1 | 2): void {
    process.stderr.write(`error: ${message}\n`);
  }

  emitList(items: LensListItem[]): void {
    for (const item of items) {
      process.stdout.write(`${item.name} (${item.source}) - ${item.description}\n`);
    }
  }
}
