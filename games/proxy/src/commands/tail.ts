import type { Command, CommandResult } from '../types';
import type { Ctx } from '../shell/shell';
import { fail, inputs, lines, noInput, options, unlines } from './util';

export async function slice(cmd: string, args: string[], ctx: Ctx, cut: (l: string[], n: number) => string[]): Promise<CommandResult> {
  const o = options(cmd, args.flatMap((a) => (/^-\d+$/.test(a) ? ['-n', a.slice(1)] : [a])), '', 'n');
  if (o.error) return o.error;
  const n = o.values.n === undefined ? 10 : Number(o.values.n);
  if (!Number.isInteger(n) || n < 0) return fail(`${cmd}: invalid number of lines: '${o.values.n}'`);
  const none = noInput(cmd, o.rest, ctx);
  if (none) return none;
  const { list, err } = inputs(cmd, o.rest, ctx);
  const out = list.map((f) => (o.rest.length > 1 ? `==> ${f.name} <==\n` : '') + unlines(cut(lines(f.text), n))).join('\n'.repeat(+(o.rest.length > 1)));
  return { out, err, code: err ? 1 : 0 };
}

export default { name: 'tail', run: (args, ctx) => slice('tail', args, ctx, (l, n) => (n ? l.slice(-n) : [])) } satisfies Command;
