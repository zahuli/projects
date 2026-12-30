import type { Command, Condition } from '../types';
import { foldAnswer } from '../engine/level-runner';
import { fail, ok } from './util';

function answers(c: Condition): string[] {
  if ('any' in c) return c.any.flatMap(answers);
  if ('all' in c) return c.all.flatMap(answers);
  return c.event === 'submit' ? c.accept : [];
}

export default {
  name: 'submit',
  async run(args, ctx) {
    const g = ctx.game;
    const accepted = g.level.steps.flatMap((s) => answers(s.done)).map(foldAnswer);
    if (!accepted.length) return fail(g.t('submit.unused'));
    if (!args.length) return fail(g.t('submit.usage'));
    const answer = args.join(' ');
    ctx.emit({ type: 'submit', answer });
    return accepted.includes(foldAnswer(answer)) ? ok(g.t('submit.right') + '\n') : fail(g.t('submit.wrong'));
  },
} satisfies Command;
