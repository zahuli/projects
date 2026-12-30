import type { Command } from '../types';
import { intoDir } from '../shell/shell';
import { fail, message, missingOperand, options } from './util';

export default {
  name: 'mv',
  async run(args, ctx) {
    const o = options('mv', args, 'f');
    if (o.error) return o.error;
    const dst = o.rest.pop();
    if (!dst || !o.rest.length) return missingOperand('mv');
    if (o.rest.length > 1 && ctx.fs.exists(dst)?.type !== 'dir') return fail(`mv: target '${dst}' is not a directory`);
    let err = '';
    for (const src of o.rest) {
      try {
        ctx.fs.stat(src);
        const to = intoDir(ctx.fs, src, dst);
        const [a, b] = [ctx.fs.abs(src), ctx.fs.abs(to)];
        if (a === b) err += `mv: '${src}' and '${to}' are the same file\n`;
        else if (b.startsWith(a + '/')) err += `mv: cannot move '${src}' to a subdirectory of itself, '${to}'\n`;
        else ctx.fs.move(src, to);
      } catch (e) { err += `mv: cannot move '${src}' to '${dst}': ${message(e)}\n`; }
    }
    return { out: '', err, code: err ? 1 : 0 };
  },
} satisfies Command;
