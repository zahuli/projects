import type { Command } from '../types';
import { fail } from './util';

export default {
  name: 'crontab',
  async run(args, ctx) {
    if (args[0] !== '-l') return fail('crontab: only "crontab -l" is supported in this simulation');
    return { ...fail(`no crontab for ${ctx.user}`), code: 1 };
  },
} satisfies Command;
