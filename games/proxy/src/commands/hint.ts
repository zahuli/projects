import type { Command } from '../types';
import { ok } from './util';

export default {
  name: 'hint',
  async run(_args, ctx) {
    const h = ctx.game.hint();
    if (!h) return ok(ctx.game.t('hint.none') + '\n');
    const cost = h.cost ? ctx.game.t('hint.cost', { cost: h.cost }) : ctx.game.t('hint.free');
    return ok(`${ctx.game.t('hint.label', { stage: h.stage })} (${cost}): ${h.text[ctx.game.lang]}\n`);
  },
} satisfies Command;
