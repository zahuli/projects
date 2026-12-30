import type { Command } from '../types';
import { ok } from './util';

export default {
  name: 'notes',
  async run(_args, ctx) {
    const notes = ctx.game.state.world.notes;
    if (!notes.length) return ok(ctx.game.t('notes.empty') + '\n');
    return ok(notes.map((n, i) => `${String(i + 1).padStart(3)}. ${n[ctx.game.lang]}`).join('\n') + '\n');
  },
} satisfies Command;
