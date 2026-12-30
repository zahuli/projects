import type { Command } from '../types';
import { slice } from './tail';

export default { name: 'head', run: (args, ctx) => slice('head', args, ctx, (l, n) => l.slice(0, n)) } satisfies Command;
