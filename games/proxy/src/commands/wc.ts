import type { Command } from '../types';
import { byteLength } from '../shell/vfs';
import { inputs, noInput, options } from './util';

export default {
  name: 'wc',
  async run(args, ctx) {
    const o = options('wc', args, 'l');
    if (o.error) return o.error;
    const none = noInput('wc', o.rest, ctx);
    if (none) return none;
    const { list, err } = inputs('wc', o.rest, ctx);
    const count = (s: string) => {
      const nl = s.split('\n').length - 1;
      return o.flags.has('l') ? [nl] : [nl, s.split(/\s+/).filter(Boolean).length, byteLength(s)];
    };
    const rows: [number[], string][] = list.map((f) => [count(f.text), f.name === '-' ? '' : f.name]);
    if (rows.length > 1) rows.push([rows[0][0].map((_, i) => rows.reduce((s, r) => s + r[0][i], 0)), 'total']);
    const w = rows.length === 1 && rows[0][0].length === 1 ? 0 : 7;
    return { out: rows.map(([n, name]) => `${n.map((x) => String(x).padStart(w)).join(' ')}${name && ' ' + name}\n`).join(''), err, code: err ? 1 : 0 };
  },
} satisfies Command;
