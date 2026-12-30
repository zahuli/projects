import type { Command } from '../types';
import { fail, inputs, lines, noInput, options, unlines } from './util';

export default {
  name: 'awk',
  async run(args, ctx) {
    const o = options('awk', args, '', 'F');
    if (o.error) return o.error;
    const [program, ...files] = o.rest;
    if (program === undefined) return fail("usage: awk [-F fs] 'prog' [file ...]", 2);
    const m = /^\s*\{\s*print\s+(\$\d+(?:\s*,\s*\$\d+)*)\s*;?\s*\}\s*$/.exec(program);
    if (!m) return fail("awk: only '{print $N}' and '{print $N, $M}' are supported in this simulation", 2);
    const fields = m[1].split(',').map((f) => +f.trim().slice(1));
    const none = noInput('awk', files, ctx);
    if (none) return none;
    const { list, err } = inputs('awk', files, ctx);
    const sep = o.values.F === '\\t' ? '\t' : o.values.F;
    const out = list.flatMap((f) => lines(f.text)).map((l) => {
      const parts = sep !== undefined && sep !== ' ' ? l.split(sep) : l.trim().split(/\s+/);
      return fields.map((n) => (n === 0 ? l : parts[n - 1] ?? '')).join(' ');
    });
    return { out: unlines(out), err, code: err ? 2 : 0 };
  },
} satisfies Command;
