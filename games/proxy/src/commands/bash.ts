import type { Command } from '../types';
import { execScript } from '../shell/shell';
import { fail, inputs, message, ok } from './util';

export default {
  name: 'bash',
  async run(args, ctx) {
    if (!args.length && !ctx.piped) return fail('bash: give me a script: bash <file>, or <command> | bash');
    let text = ctx.stdin;
    if (args.length) {
      try { text = ctx.fs.read(args[0]); } catch (e) { return fail(`bash: ${args[0]}: ${message(e)}`, 127); }
      inputs('bash', [args[0]], ctx);
    }
    ctx.emit({ type: 'script', text });
    return ok(await execScript(ctx.game, text, ctx.session));
  },
} satisfies Command;
