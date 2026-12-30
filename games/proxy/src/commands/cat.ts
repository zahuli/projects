import type { Command } from '../types';
import { inputs, noInput, options } from './util';

export default {
  name: 'cat',
  async run(args, ctx) {
    const o = options('cat', args, 'n');
    if (o.error) return o.error;
    const none = noInput('cat', o.rest, ctx);
    if (none) return none;
    let { list, err } = inputs('cat', o.rest, ctx);
    let out = '';
    for (const f of list) {
      if (f.binary && ctx.tty) err += `cat: ${f.name}: binary file, not shown (try 'strings' or 'exiftool')\n`;
      else out += f.text;
    }
    if (o.flags.has('n')) out = out.replace(/\n$/, '').split('\n').map((l, i) => `${String(i + 1).padStart(6)}  ${l}`).join('\n') + '\n';
    if (ctx.tty && out && !out.endsWith('\n')) out += '\n';
    return { out, err, code: err ? 1 : 0 };
  },
} satisfies Command;
