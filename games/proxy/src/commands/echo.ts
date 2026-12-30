import type { Command } from '../types';
import { ok } from './util';

export default {
  name: 'echo',
  async run(args) {
    const n = args[0] === '-n';
    return ok((n ? args.slice(1) : args).join(' ') + (n ? '' : '\n'));
  },
} satisfies Command;
