import type { Command } from '../types';
import { ok } from './util';

export default { name: 'whoami', run: async (_args, ctx) => ok(ctx.user + '\n') } satisfies Command;
