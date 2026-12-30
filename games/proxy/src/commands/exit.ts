import type { Command } from '../types';
import { fail, ok } from './util';

export default {
  name: 'exit',
  async run(_args, ctx) {
    const s = ctx.game.state.world.sessions;
    if (ctx.script) return ok();
    if (s.length < 2) return fail(ctx.game.t('exit.last'));
    s.pop();
    return ok(`logout\nConnection to ${ctx.host.hostname} closed.\n`);
  },
} satisfies Command;
