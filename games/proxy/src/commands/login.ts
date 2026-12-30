import type { Command } from '../types';
import { fail, ok } from './util';

export default {
  name: 'login',
  async run(args, ctx) {
    const address = args[0]?.toLowerCase();
    if (!address?.includes('@')) return fail('Usage: login user@mail.server');
    const domain = address.split('@')[1];
    const host = Object.values(ctx.game.state.world.machines).find((m) => m.mailboxes && m.hostname === `mail.${domain}`);
    if (!host) return fail(`login: ${domain}: mail server not found`);
    const box = Object.hasOwn(host.mailboxes!, address) ? host.mailboxes![address] : undefined;
    const pw = await ctx.prompt('Password: ', true);
    if (!box) return fail('Login failed.');
    if (!box.passwords.includes(pw)) return fail(`Login failed. Password reminder: "${box.reminder[ctx.game.lang]}"`);
    ctx.game.state.world.mailUser = address;
    ctx.emit({ type: 'login', host: host.hostname, user: address.split('@')[0], service: 'mail', firstTry: true });
    return ok(`Login successful. ${box.messages.length} messages. Type 'mail' to read them.\n`);
  },
} satisfies Command;
