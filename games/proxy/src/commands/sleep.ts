import type { Command } from '../types';
import { fail, ok } from './util';

export default {
  name: 'sleep',
  async run(args, ctx) {
    const m = /^(\d+(?:\.\d+)?)([sm]?)$/.exec(args[0] ?? '');
    if (!m) return fail(args.length ? `sleep: invalid time interval '${args[0]}'` : 'sleep: missing operand');
    const secs = +m[1] * (m[2] === 'm' ? 60 : 1);
    if (secs > 3600) return fail('sleep: at most 3600 seconds in this simulation');
    if (!ctx.script) await ctx.game.advance(secs);
    return ok();
  },
} satisfies Command;
