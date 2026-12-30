import type { Command } from '../types';
import { ok } from './util';

export default {
  name: 'objective',
  async run(_args, ctx) {
    const { level, lang } = ctx.game;
    return ok(`${ctx.game.t('level.n', { n: level.id })}: ${level.title[lang]}\n${level.objective[lang]}\n`);
  },
} satisfies Command;
