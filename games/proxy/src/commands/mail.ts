import type { Command } from '../types';
import { fail, ok, options } from './util';

export default {
  name: 'mail',
  async run(args, ctx) {
    const user = ctx.game.state.world.mailUser;
    if (!user) return fail("mail: not logged in (use 'login <address>')");
    const o = options('mail', args, 'H');
    if (o.error) return o.error;
    const lang = ctx.game.lang;
    const host = Object.values(ctx.game.state.world.machines).find((m) => m.mailboxes?.[user])!;
    const list = host.mailboxes![user].messages;
    if (!o.rest.length) {
      const w = Math.max(...list.map((m) => m.from.length));
      const head = `  N  ${ctx.game.t('mail.date').padEnd(12)}${ctx.game.t('mail.from').padEnd(w + 2)}${ctx.game.t('mail.subject')}`;
      return ok([head, ...list.map((m, i) => `  ${i + 1}  ${m.date.slice(0, 10)}  ${m.from.padEnd(w + 2)}${m.subject[lang]}`)].join('\n') + '\n');
    }
    const n = Number(o.rest[0]);
    const m = Number.isInteger(n) ? list[n - 1] : undefined;
    if (!m) return fail(`mail: ${o.rest[0]}: no such message`);
    ctx.emit({ type: 'fileRead', host: host.hostname, path: `/${user}/${n}` });
    const head = o.flags.has('H') ? m.headers + '\n' : '';
    return ok(`${head}From: ${m.from}\nDate: ${m.date}\nSubject: ${m.subject[lang]}\n\n${m.body[lang]}\n`);
  },
} satisfies Command;
