import type { Command } from '../types';
import { fail, ok } from './util';

export default {
  name: 'sudo',
  async run(args, ctx) {
    if (ctx.user === 'root' && args.length && args[0] !== '-l') return fail('sudo: running commands is not supported in this simulation');
    const allowed = ctx.host.users[ctx.user]?.groups.includes('sudo');
    if (!allowed) return fail(`Sorry, user ${ctx.user} may not run sudo on ${ctx.host.hostname}.`);
    if (args[0] === '-l') return ok(`User ${ctx.user} may run the following commands on ${ctx.host.hostname}:\n    (ALL : ALL) ALL\n`);
    return fail('sudo: running commands is not supported in this simulation');
  },
} satisfies Command;
