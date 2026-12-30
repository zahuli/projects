import type { Command } from '../types';
import { inputs, missingOperand } from './util';

export default {
  name: 'strings',
  async run(args, ctx) {
    if (!args.length && !ctx.piped) return missingOperand('strings');
    const { list, err } = inputs('strings', args, ctx);
    const out = list.flatMap((f) => f.text.match(/[^\x00-\x08\x0a-\x1f\x7f-\x9f\ufffd]{4,}/g) ?? []).map((s) => s + '\n').join('');
    return { out, err, code: err ? 1 : 0 };
  },
} satisfies Command;
