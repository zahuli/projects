import type { Command } from '../types';
import { intoDir } from '../shell/shell';
import { fail, message, missingOperand, options } from './util';

export default {
  name: 'cp',
  async run(args, ctx) {
    const o = options('cp', args, 'rfp');
    if (o.error) return o.error;
    const dst = o.rest.pop();
    if (!dst || !o.rest.length) return missingOperand('cp');
    if (o.rest.length > 1 && ctx.fs.exists(dst)?.type !== 'dir') return fail(`cp: target '${dst}' is not a directory`);
    let err = '';
    for (const src of o.rest) {
      try {
        const n = ctx.fs.stat(src);
        if (n.type === 'dir' && !o.flags.has('r')) { err += `cp: -r not specified; omitting directory '${src}'\n`; continue; }
        const to = intoDir(ctx.fs, src, dst);
        const from = ctx.fs.abs(src);
        if (ctx.fs.abs(to) === from) { err += `cp: '${src}' and '${to}' are the same file\n`; continue; }
        if (n.type === 'dir' && ctx.fs.abs(to).startsWith(from + '/')) { err += `cp: cannot copy a directory, '${src}', into itself, '${to}'\n`; continue; }
        for (const m of ctx.fs.copy(src, to)) err += `cp: ${m}\n`;
      } catch (e) {
        const m = message(e);
        err += m === 'Permission denied' ? `cp: cannot open '${src}' for reading or write to '${dst}': ${m}\n` : `cp: cannot stat '${src}': ${m}\n`;
      }
    }
    return { out: '', err, code: err ? 1 : 0 };
  },
} satisfies Command;
