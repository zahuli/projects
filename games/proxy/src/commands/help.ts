import type { Command } from '../types';
import { DICT } from '../engine/i18n';
import { fail, ok } from './util';

export default {
  name: 'help',
  async run(args, ctx) {
    const man = DICT[ctx.game.lang].man;
    const names = ctx.game.unlockedCommands();
    if (args.length) {
      const n = args[0];
      if (!names.includes(n)) return fail(`help: no help topics match '${n}'`);
      return ok(`${n} - ${man[n].short}\n\n${man[n].usage.map((u) => '    ' + u).join('\n')}\n\n${ctx.game.t('help.more', { cmd: n })}\n`);
    }
    return ok(`${ctx.game.t('help.title')}\n\n${names.map((n) => `  ${n.padEnd(10)} ${man[n].short}`).join('\n')}\n\n${ctx.game.t('help.footer')}\n`);
  },
} satisfies Command;
