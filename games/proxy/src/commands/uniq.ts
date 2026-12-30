import type { Command } from '../types';
import { inputs, lines, noInput, options, unlines } from './util';

export default {
  name: 'uniq',
  async run(args, ctx) {
    const o = options('uniq', args, 'c');
    if (o.error) return o.error;
    const none = noInput('uniq', o.rest, ctx);
    if (none) return none;
    const { list, err } = inputs('uniq', o.rest.slice(0, 1), ctx);
    const groups: [string, number][] = [];
    for (const l of list.flatMap((f) => lines(f.text))) {
      const last = groups.at(-1);
      if (last && last[0] === l) last[1]++;
      else groups.push([l, 1]);
    }
    return { out: unlines(groups.map(([l, n]) => (o.flags.has('c') ? `${String(n).padStart(7)} ${l}` : l))), err, code: err ? 1 : 0 };
  },
} satisfies Command;
