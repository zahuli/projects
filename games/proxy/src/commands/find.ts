import type { Command, FsNode } from '../types';
import { globRegex } from '../shell/shell';
import { modeOf } from '../shell/vfs';
import { fail, message, unlines } from './util';

export default {
  name: 'find',
  async run(args, ctx) {
    const paths: string[] = [];
    const tests: ((path: string, n: FsNode) => boolean)[] = [];
    let i = 0;
    while (i < args.length && !args[i].startsWith('-')) paths.push(args[i++]);
    for (; i < args.length; i++) {
      const a = args[i];
      const v = args[++i];
      if (!['-name', '-iname', '-type', '-perm'].includes(a)) return fail(`find: unknown predicate '${a}'`);
      if (v === undefined) return fail(`find: missing argument to '${a}'`);
      if (a === '-type') {
        if (v !== 'f' && v !== 'd') return fail(`find: Unknown argument to -type: ${v}`);
        tests.push((_p, n) => (v === 'f' ? n.type === 'file' : n.type === 'dir'));
      } else if (a === '-perm') {
        if (!/^(-o[+=]w|-0*2)$/.test(v)) return fail(`find: only '-perm -o+w' is supported in this simulation`);
        tests.push((_p, n) => modeOf(n)[8] === 'w');
      } else {
        const re = new RegExp(globRegex(v).source, a === '-iname' ? 'i' : '');
        tests.push((p) => re.test(p.replace(/\/+$/, '').split('/').pop() || '/'));
      }
    }
    const out: string[] = [];
    let err = '';
    for (const p of paths.length ? paths : ['.']) {
      try {
        ctx.fs.walk(p, (q, n) => { if (tests.every((t) => t(q, n))) out.push(q); }, (q) => { err += `find: '${q}': Permission denied\n`; });
      } catch (e) { err += `find: '${p}': ${message(e)}\n`; }
    }
    return { out: unlines(out), err, code: err ? 1 : 0 };
  },
} satisfies Command;
