import type { Command } from '../types';
import { fail, ok } from './util';

export default {
  name: 'whois',
  async run(args, ctx) {
    const name = args[0]?.toLowerCase();
    if (!name) return fail('Usage: whois <domain>');
    const domains = ctx.game.state.world.domains;
    if (!Object.hasOwn(domains, name)) return fail(`No match for domain "${name.toUpperCase()}".`);
    return ok(domains[name].whois);
  },
} satisfies Command;
