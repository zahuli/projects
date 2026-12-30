import type { Command } from '../types';
import { ok } from './util';

export default {
  name: 'reset',
  async run(_args, ctx) {
    const a = (await ctx.prompt(ctx.game.t('reset.confirm') + ' ')).trim().toLowerCase();
    if (!['y', 'yes', 'd', 'da'].includes(a)) return ok(ctx.game.t('reset.cancelled') + '\n');
    ctx.game.reset();
    return ok();
  },
} satisfies Command;
