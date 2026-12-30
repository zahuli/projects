import type { Command } from '../types';
import { NOENT } from '../shell/vfs';
import { message, missingOperand, options } from './util';

export default {
  name: 'rm',
  async run(args, ctx) {
    const o = options('rm', args, 'rf');
    if (o.error) return o.error;
    if (!o.rest.length) return missingOperand('rm');
    let err = '';
    for (const f of o.rest) {
      if (ctx.fs.abs(f) === '/') { err += "rm: it is dangerous to operate recursively on '/'\n"; continue; }
      try {
        if (ctx.fs.stat(f).type === 'dir' && !o.flags.has('r')) { err += `rm: cannot remove '${f}': Is a directory\n`; continue; }
        ctx.fs.remove(f);
      } catch (e) {
        if (message(e) !== NOENT || !o.flags.has('f')) err += `rm: cannot remove '${f}': ${message(e)}\n`;
      }
    }
    return { out: '', err, code: err ? 1 : 0 };
  },
} satisfies Command;
