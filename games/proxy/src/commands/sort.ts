import type { Command } from '../types';
import { inputs, lines, noInput, options, unlines } from './util';

export default {
  name: 'sort',
  async run(args, ctx) {
    const o = options('sort', args, 'nru');
    if (o.error) return o.error;
    const none = noInput('sort', o.rest, ctx);
    if (none) return none;
    const { list, err } = inputs('sort', o.rest, ctx);
    const num = (s: string) => parseFloat(s) || 0;
    const text = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
    let all = list.flatMap((f) => lines(f.text));
    all.sort((a, b) => (o.flags.has('n') ? num(a) - num(b) : 0) || text(a, b));
    if (o.flags.has('u')) all = all.filter((l, i) => !i || l !== all[i - 1]);
    if (o.flags.has('r')) all.reverse();
    return { out: unlines(all), err, code: err ? 2 : 0 };
  },
} satisfies Command;
