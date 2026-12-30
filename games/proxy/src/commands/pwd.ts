import type { Command } from '../types';
import { ok } from './util';

export default { name: 'pwd', run: async (_args, ctx) => ok(ctx.cwd + '\n') } satisfies Command;
