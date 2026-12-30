import type { Command } from '../types';
import { DICT } from '../engine/i18n';
import { fail, ok } from './util';

export function manPage(name: string, lang: 'sr' | 'en', t: (k: string) => string): string {
  const p = DICT[lang].man[name];
  const title = `${name.toUpperCase()}(1)`;
  const mid = t('man.title');
  const gap = Math.max(1, Math.floor((72 - mid.length) / 2) - title.length);
  const head = title + ' '.repeat(gap) + mid + ' '.repeat(gap) + title;
  const body = (xs: string[]) => xs.map((x) => '    ' + x).join('\n');
  const parts = [head, `${t('man.name')}\n    ${name} - ${p.short}`, `${t('man.usage')}\n${body(p.usage)}`];
  if (p.options.length) {
    const w = Math.max(8, ...p.options.map(([o]) => o.length)) + 1;
    parts.push(`${t('man.options')}\n${body(p.options.map(([o, d]) => o.padEnd(w) + d))}`);
  }
  if (p.examples.length) parts.push(`${t('man.examples')}\n${body(p.examples)}`);
  parts.push(`${t('man.reality')}\n    ${p.reality}`);
  return parts.join('\n\n') + '\n';
}

export default {
  name: 'man',
  async run(args, ctx) {
    if (!args.length) return fail('What manual page do you want?');
    const n = args[0];
    if (!Object.hasOwn(DICT.sr.man, n)) return fail(`No manual entry for ${n}`, 16);
    if (!ctx.game.isUnlocked(n)) return fail(`${n}: you don't know how to use this tool yet.`, 16);
    if (!ctx.game.state.manRead.includes(n)) ctx.game.state.manRead.push(n);
    return ok(manPage(n, ctx.game.lang, (k) => ctx.game.t(k)));
  },
} satisfies Command;
