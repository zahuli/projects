import type { CommandResult, Machine } from '../types';
import type { Ctx } from '../shell/shell';
import { machineAt, reachable, resolve, service } from '../shell/network';
import { ISDIR, isBinary } from '../shell/vfs';

export const ok = (out = ''): CommandResult => ({ out, code: 0 });
export const fail = (err: string, code = 1, out = ''): CommandResult => ({ out, err: err.endsWith('\n') ? err : err + '\n', code });
export const message = (e: unknown) => (e as Error).message;

export interface Parsed { flags: Set<string>; values: Record<string, string>; rest: string[]; error?: CommandResult }

/** Kratke opcije kao u getopt-u: -la, -n 5, -n5. `long` su opcije od više slova (npr. -sV). */
export function options(cmd: string, args: string[], flags: string, withValue = '', long: string[] = []): Parsed {
  const r: Parsed = { flags: new Set(), values: {}, rest: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { r.rest.push(...args.slice(i + 1)); break; }
    if (long.includes(a)) { r.flags.add(a.replace(/^-+/, '')); continue; }
    if (a.length < 2 || a[0] !== '-') { r.rest.push(a); continue; }
    if (a.startsWith('--')) { r.error = fail(`${cmd}: unrecognized option '${a}'`, 2); return r; }
    for (let j = 1; j < a.length; j++) {
      const c = a[j];
      if (withValue.includes(c)) {
        const v = a.slice(j + 1) || args[++i];
        if (v === undefined) { r.error = fail(`${cmd}: option requires an argument -- '${c}'`, 2); return r; }
        r.values[c] = v;
        break;
      }
      if (!flags.includes(c)) { r.error = fail(`${cmd}: invalid option -- '${c}'`, 2); return r; }
      r.flags.add(c);
    }
  }
  return r;
}

export interface Input { name: string; text: string; binary: boolean }

/** Čita navedene fajlove, ili stdin kad fajlova nema. */
export function inputs(cmd: string, files: string[], ctx: Ctx, track = true): { list: Input[]; err: string } {
  if (!files.length) return { list: [{ name: '-', text: ctx.stdin, binary: ctx.stdin.includes('\0') }], err: '' };
  const list: Input[] = [];
  let err = '';
  for (const f of files) {
    if (f === '-') { list.push({ name: '-', text: ctx.stdin, binary: false }); continue; }
    try {
      const node = ctx.fs.file(f);
      const text = ctx.fs.env.content(node);
      list.push({ name: f, text, binary: isBinary(node, text) });
      if (track) ctx.emit({ type: 'fileRead', host: ctx.host.hostname, path: ctx.fs.abs(f) });
    } catch (e) {
      err += message(e) === ISDIR && cmd !== 'cat' && cmd !== 'grep' ? `${cmd}: error reading '${f}': ${ISDIR}\n` : `${cmd}: ${f}: ${message(e)}\n`;
    }
  }
  return { list, err };
}
export const missingOperand = (cmd: string) => fail(`${cmd}: missing operand`);
/** Komanda bez fajla i bez cevi bi u pravom terminalu čekala unos. */
export const noInput = (cmd: string, files: string[], ctx: Ctx) =>
  !files.length && !ctx.piped ? fail(`${cmd}: missing file operand`) : null;

export const lines = (text: string): string[] => {
  const l = text.split('\n');
  if (l.at(-1) === '') l.pop();
  return l;
};
export const unlines = (l: string[]) => (l.length ? l.join('\n') + '\n' : '');

/** Adresa sa koje se mašina javlja drugoj mašini. */
export const sourceIp = (m: Machine) => m.ips[0];

export type Auth = { machine: Machine; user: string } | { error: CommandResult };

/** Zajednička SSH prijava za ssh i scp: tri pokušaja, bez prikaza lozinke. */
export async function sshLogin(ctx: Ctx, target: string): Promise<Auth> {
  const at = target.lastIndexOf('@');
  const user = at < 0 ? ctx.user : target.slice(0, at);
  const host = target.slice(at + 1);
  const world = ctx.game.state.world;
  const ip = resolve(world, ctx.host, host);
  if (!ip) return { error: fail(`ssh: Could not resolve hostname ${host}: Name or service not known`, 255) };
  await ctx.delay(500);
  const machine = reachable(ctx.host, ip) ? machineAt(world, ctx.host, ip) : null;
  if (!machine) return { error: fail(`ssh: connect to host ${host} port 22: Connection timed out`, 255) };
  if (!service(machine, 22)) return { error: fail(`ssh: connect to host ${host} port 22: Connection refused`, 255) };
  const account = Object.hasOwn(machine.users, user) ? machine.users[user] : undefined;
  for (let i = 0; i < 3; i++) {
    const pw = await ctx.prompt(`${user}@${host}'s password: `, true);
    if (account?.password !== undefined && account.password === pw) {
      if (machine.hostname === 'halcyon-app') world.logins.push({ ts: world.clock, user, ip: sourceIp(ctx.host) });
      ctx.emit({ type: 'login', host: machine.hostname, user, service: 'ssh', firstTry: i === 0 });
      return { machine, user };
    }
    ctx.emit({ type: 'error', text: `auth ${user}@${host}` });
    if (i < 2) ctx.game.ui.print('Permission denied, please try again.\n', 'err');
  }
  return { error: fail(`${user}@${host}: Permission denied (publickey,password).`, 255) };
}
