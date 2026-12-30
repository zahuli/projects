import type { Command } from '../types';
import { ok } from './util';

export default {
  name: 'history',
  run: async (_args, ctx) => ok(ctx.game.state.history.map((l, i) => `${String(i + 1).padStart(5)}  ${l}\n`).join('')),
} satisfies Command;
