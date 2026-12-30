import type { Command } from '../types';
import { fail, ok } from './util';

export default {
  name: 'dig',
  async run(args, ctx) {
    const short = args.includes('+short');
    const name = args.find((a) => !a.startsWith('+') && !a.startsWith('-') && a.toUpperCase() !== 'A')?.toLowerCase();
    if (args.some((a) => a.startsWith('-') || (a.startsWith('+') && a !== '+short'))) return fail('dig: option not supported in this simulation');
    if (!name) return fail('Usage: dig [+short] <domain>');
    const domains = ctx.game.state.world.domains;
    const a = Object.hasOwn(domains, name) ? domains[name].a : null;
    if (short) return ok(a ? a + '\n' : '');
    const id = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 65536, 7);
    return ok(
      `; <<>> DiG 9.18.12 <<>> ${name}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${a ? 'NOERROR' : 'NXDOMAIN'}, id: ${id}\n` +
      `;; flags: qr rd ra; QUERY: 1, ANSWER: ${a ? 1 : 0}, AUTHORITY: 0, ADDITIONAL: 1\n\n;; QUESTION SECTION:\n;${name}.\t\tIN\tA\n\n` +
      (a ? `;; ANSWER SECTION:\n${name}.\t300\tIN\tA\t${a}\n\n` : '') + ';; Query time: 24 msec\n;; SERVER: 127.0.0.53#53(127.0.0.53) (UDP)\n');
  },
} satisfies Command;
