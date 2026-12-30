import type { Command } from '../types';
import { message, missingOperand, options } from './util';

export default {
  name: 'mkdir',
  async run(args, ctx) {
    const o = options('mkdir', args, 'p');
    if (o.error) return o.error;
    if (!o.rest.length) return missingOperand('mkdir');
    let err = '';
    for (const d of o.rest) {
      try {
        if (!o.flags.has('p')) { ctx.fs.mkdir(d); continue; }
        let path = '';
        for (const part of ctx.fs.abs(d).split('/').filter(Boolean)) {
          path += '/' + part;
          if (ctx.fs.exists(path)?.type !== 'dir') ctx.fs.mkdir(path);
        }
      } catch (e) { err += `mkdir: cannot create directory '${d}': ${message(e)}\n`; }
    }
    return { out: '', err, code: err ? 1 : 0 };
  },
} satisfies Command;
