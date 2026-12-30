import type { Command } from '../types';
import { ok } from './util';

export default { name: 'hostname', run: async (_args, ctx) => ok(ctx.host.hostname + '\n') } satisfies Command;
