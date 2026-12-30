import type { Command } from '../types';
import { isBinary } from '../shell/vfs';
import { fail, inputs, lines, noInput, options, unlines, type Input } from './util';

/** Osnovni regex (BRE) u JavaScript: + ? { } ( ) | su obični znakovi dok nisu iza \. */
function toRegex(p: string, extended: boolean): string {
  if (extended) return p;
  let r = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '\\' && i + 1 < p.length) {
      const n = p[++i];
      r += '+?{}()|'.includes(n) ? n : '\\' + n;
    } else if (c === '[') {
      const end = p.indexOf(']', i + 2);
      if (end < 0) throw new Error('unmatched [');
      r += p.slice(i, end + 1).replace(/\\/g, '\\\\');
      i = end;
    } else if (c === '*' && (i === 0 || (i === 1 && p[0] === '^'))) r += '\\*';
    else r += '+?{}()|'.includes(c) ? '\\' + c : c;
  }
  return r;
}

export default {
  name: 'grep',
  async run(args, ctx) {
    const o = options('grep', args, 'invcrE', 'A');
    if (o.error) return o.error;
    const [pattern, ...files] = o.rest;
    if (pattern === undefined) return fail('Usage: grep [OPTION]... PATTERN [FILE]...', 2);
    let re: RegExp;
    try { re = new RegExp(toRegex(pattern, o.flags.has('E')), o.flags.has('i') ? 'i' : ''); }
    catch { return fail(`grep: invalid regular expression: ${pattern}`, 2); }
    const recursive = o.flags.has('r');
    let err = '';
    let list: Input[] = [];
    if (recursive) {
      for (const f of files.length ? files : ['.']) {
        try {
          ctx.fs.walk(f, (p, n) => {
            if (n.type !== 'file') return;
            try {
              const text = ctx.fs.env.content(ctx.fs.file(p));
              list.push({ name: files.length ? p : p.replace(/^\.\//, ''), text, binary: isBinary(n, text) });
            } catch (e) { err += `grep: ${p}: ${(e as Error).message}\n`; }
          }, (p) => { err += `grep: ${p}: Permission denied\n`; });
        } catch (e) { err += `grep: ${f}: ${(e as Error).message}\n`; }
      }
    } else {
      const none = noInput('grep', files, ctx);
      if (none) return none;
      ({ list, err } = inputs('grep', files, ctx, false));
    }
    const prefix = recursive || files.length > 1;
    const after = o.values.A ? +o.values.A : 0;
    const out: string[] = [];
    let hits = 0;
    for (const f of list) {
      const src = lines(f.text);
      const found = src.flatMap((l, i) => (re.test(l) !== o.flags.has('v') ? [i] : []));
      hits += found.length;
      if (o.flags.has('c')) { out.push((prefix ? f.name + ':' : '') + found.length); continue; }
      if (f.binary) { if (found.length) out.push(`Binary file ${f.name} matches`); continue; }
      const show = new Map<number, string>();
      for (const i of found) {
        show.set(i, ':');
        for (let k = i + 1; k <= i + after && k < src.length; k++) if (!show.has(k)) show.set(k, '-');
      }
      let prev = -1;
      for (const [i, sep] of [...show].sort((a, b) => a[0] - b[0])) {
        if (after && prev >= 0 && i > prev + 1) out.push('--');
        out.push((prefix ? f.name + sep : '') + (o.flags.has('n') ? i + 1 + sep : '') + src[i]);
        prev = i;
      }
    }
    return { out: unlines(out), err, code: err ? 2 : hits ? 0 : 1 };
  },
} satisfies Command;
