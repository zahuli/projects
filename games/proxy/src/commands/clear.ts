import type { Command } from '../types';
import { ok } from './util';

export default {
  name: 'clear',
  async run(_args, ctx) {
    if (ctx.tty) ctx.game.ui.clear();
    return ok();
  },
} satisfies Command;
