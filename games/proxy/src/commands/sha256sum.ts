import type { Command } from '../types';
import { sha256 } from '../shell/sha256';
import { inputs, noInput, options } from './util';

export default {
  name: 'sha256sum',
  async run(args, ctx) {
    const o = options('sha256sum', args, '');
    if (o.error) return o.error;
    const none = noInput('sha256sum', o.rest, ctx);
    if (none) return none;
    const { list, err } = inputs('sha256sum', o.rest, ctx);
    return { out: list.map((f) => `${sha256(f.text)}  ${f.name}\n`).join(''), err, code: err ? 1 : 0 };
  },
} satisfies Command;
