import type { Command } from '../types';
import { fail, ok } from './util';

export default {
  name: 'ps',
  async run(args, ctx) {
    if (args[0] && !['aux', '-aux', '-ef'].includes(args[0])) return fail('ps: only "ps aux" is supported in this simulation');
    const base = [
      ['root', '1', '0.0', '0.3', '/sbin/init'], ['root', '412', '0.0', '0.1', '/usr/sbin/cron -f'],
      ...(ctx.host.ps ?? '').split('\n').filter(Boolean).map((l) => l.split('|')),
      [ctx.user, '20502', '0.0', '0.1', '-bash'], [ctx.user, '20519', '0.0', '0.0', 'ps aux'],
    ];
    const fmt = (r: string[]) => `${r[0].padEnd(10)} ${r[1].padStart(6)} ${r[2].padStart(4)} ${r[3].padStart(4)} ${r[4]}\n`;
    return ok(fmt(['USER', 'PID', '%CPU', '%MEM', 'COMMAND']) + base.map(fmt).join(''));
  },
} satisfies Command;
