import type { Command } from '../types';
import { modeOf } from '../shell/vfs';
import { fail, message, missingOperand } from './util';

function apply(mode: string, spec: string): string | null {
  const bits = mode.slice(1).split('');
  if (/^[0-7]{3,4}$/.test(spec)) {
    return mode[0] + [...spec.slice(-3)].map((d) => ['r', 'w', 'x'].map((c, i) => (+d & (4 >> i) ? c : '-')).join('')).join('');
  }
  for (const part of spec.split(',')) {
    const m = /^([ugoa]*)([+=-])([rwx]*)$/.exec(part);
    if (!m) return null;
    const who = !m[1] || m[1].includes('a') ? 'ugo' : m[1];
    for (const w of who) {
      const off = 'ugo'.indexOf(w) * 3;
      'rwx'.split('').forEach((c, i) => {
        if (m[2] === '=') bits[off + i] = m[3].includes(c) ? c : '-';
        else if (m[3].includes(c)) bits[off + i] = m[2] === '+' ? c : '-';
      });
    }
  }
  return mode[0] + bits.join('');
}

export default {
  name: 'chmod',
  async run(args, ctx) {
    const recursive = args[0] === '-R';
    const [spec, ...files] = recursive ? args.slice(1) : args;
    if (!spec || !files.length) return missingOperand('chmod');
    let err = '';
    for (const f of files) {
      try {
        const change = (path: string) => {
          const n = ctx.fs.stat(path);
          if (ctx.user !== 'root' && n.owner !== ctx.user) { err += `chmod: changing permissions of '${path}': Operation not permitted\n`; return; }
          const mode = apply(modeOf(n), spec);
          if (mode) n.mode = mode;
        };
        if (!apply('-rw-r--r--', spec)) return fail(`chmod: invalid mode: '${spec}'`);
        if (recursive) ctx.fs.walk(f, (p) => change(p));
        else change(f);
      } catch (e) { err += `chmod: cannot access '${f}': ${message(e)}\n`; }
    }
    return { out: '', err, code: err ? 1 : 0 };
  },
} satisfies Command;
