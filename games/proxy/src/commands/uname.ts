import type { Command } from '../types';
import { ok, options } from './util';

export default {
  name: 'uname',
  async run(args, ctx) {
    const o = options('uname', args, 'arn');
    if (o.error) return o.error;
    const parts = ctx.host.os.split(' ');
    if (o.flags.has('a')) return ok(ctx.host.os + '\n');
    return ok((o.flags.has('r') ? parts[2] : o.flags.has('n') ? parts[1] : parts[0]) + '\n');
  },
} satisfies Command;
