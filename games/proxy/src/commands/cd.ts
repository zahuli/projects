import type { Command } from '../types';
import { DENIED, NOTDIR, can } from '../shell/vfs';
import { fail, message, ok } from './util';

export default {
  name: 'cd',
  async run(args, ctx) {
    if (args.length > 1) return fail('bash: cd: too many arguments');
    let to = args[0] ?? ctx.fs.home;
    let out = '';
    if (to === '-') {
      if (!ctx.session.prev) return fail('bash: cd: OLDPWD not set');
      to = ctx.session.prev;
      out = to + '\n';
    }
    try {
      const n = ctx.fs.stat(to);
      if (n.type !== 'dir') return fail(`cd: ${to}: ${NOTDIR}`);
      if (!can(ctx.host, ctx.user, n, 'x')) return fail(`cd: ${to}: ${DENIED}`);
    } catch (e) { return fail(`cd: ${to}: ${message(e)}`); }
    ctx.session.prev = ctx.cwd;
    ctx.session.cwd = ctx.fs.abs(to);
    return ok(out);
  },
} satisfies Command;
