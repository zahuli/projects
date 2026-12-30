import type { Command, CommandResult, GameEvent, Machine, Session } from '../types';
import type { Game } from '../engine/game';
import { COMMANDS } from '../commands';
import { Fs, FsError, NOENT, join } from './vfs';
import { SyntaxErr, parse, type Pipeline, type SimpleCommand, type Word } from './tokenizer';
import { closest } from './completion';

/** Igrač je prekinuo komandu (Ctrl+C) ili je nivo promenjen. */
export class Interrupt extends Error {}

export interface Ctx {
  stdin: string;
  /** Da li komanda uopšte ima ulaz iz cevi. */
  piped: boolean;
  /** Da li izlaz ide pravo na ekran. */
  tty: boolean;
  host: Machine;
  user: string;
  cwd: string;
  level: number;
  fs: Fs;
  session: Session;
  game: Game;
  script: boolean;
  emit(e: GameEvent): void;
  prompt(q: string, hidden?: boolean): Promise<string>;
  /** Trenutni ispis, za interaktivne komande. */
  print(text: string): void;
  delay(ms: number): Promise<void>;
}

export interface ExecOptions {
  session: Session;
  /** Skripta (bash, cron): preskače zaključavanje komandi i ne traži unos. */
  script?: boolean;
  /** Ako je zadato, sav izlaz ide ovde umesto na ekran. */
  capture?: string[];
}

export function openFs(game: Game, s: Session): Fs {
  return new Fs(game.state.world.machines[s.host], s.user, s.cwd, game.env);
}

function expand(w: Word, fs: Fs): string[] {
  let text = w.text;
  if (w.tilde) text = fs.home + text.slice(1);
  if (!w.glob) return [text];
  const slash = text.lastIndexOf('/');
  const dir = slash < 0 ? '' : text.slice(0, slash + 1);
  const pat = text.slice(slash + 1);
  if (dir.includes('*') || !pat.includes('*')) return [text];
  const re = globRegex(pat);
  try {
    const hits = fs.list(dir || '.').map(([n]) => n)
      .filter((n) => re.test(n) && (pat.startsWith('.') || !n.startsWith('.')));
    return hits.length ? hits.map((n) => dir + n) : [text];
  } catch { return [text]; }
}

export function globRegex(pat: string): RegExp {
  return new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
}

function lookup(game: Game, name: string, script: boolean): Command | string {
  const cmd = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (cmd) {
    if (script || game.isUnlocked(name)) return cmd;
    return `${name}: you don't know how to use this tool yet.`;
  }
  const near = closest(name, game.unlockedCommands());
  return `bash: ${name}: command not found` + (near ? `\nDid you mean: ${near}` : '');
}

async function runPipeline(game: Game, p: Pipeline, opt: ExecOptions): Promise<number> {
  const { session, capture, script = false } = opt;
  const print = (text: string, cls: 'out' | 'err' = 'out') => {
    if (!text) return;
    if (capture) capture.push(text);
    else game.ui.print(text, cls);
  };
  let stdin = '';
  let code = 0;
  let shown = '';
  const names: string[] = [];
  const events: GameEvent[] = [];
  const line = p.commands.map((c) => c.raw).join(' | ');

  for (let i = 0; i < p.commands.length; i++) {
    const cmd: SimpleCommand = p.commands[i];
    const last = i === p.commands.length - 1;
    const fs = openFs(game, session);
    const argv = cmd.words.flatMap((w) => expand(w, fs));
    let res: CommandResult = { out: '', code: 0 };
    let target: string | null = null;

    if (cmd.out) {
      const [path] = expand(cmd.out.word, fs);
      if (path !== '/dev/null') {
        try { fs.write(path, '', cmd.out.append); target = path; }
        catch (e) {
          const text = `bash: ${path}: ${(e as Error).message}\n`;
          if (!cmd.errNull) print(text, 'err');
          game.emit({ type: 'error', text });
          stdin = '';
          code = 1;
          continue;
        }
      }
    }
    if (argv.length) {
      const [name, ...args] = argv;
      const found = lookup(game, name, script);
      if (typeof found === 'string') res = { out: '', err: found + '\n', code: 127 };
      else {
        const ctx: Ctx = {
          stdin, piped: i > 0, tty: last && !cmd.out && !capture,
          host: game.state.world.machines[session.host], user: session.user, cwd: session.cwd,
          level: game.state.level, fs, session, game, script,
          emit: (e) => game.emit(e),
          prompt: (q, hidden) => {
            if (script) return Promise.reject(new Interrupt());
            return game.ui.prompt(q, !!hidden);
          },
          print: (text) => {
            print(text);
            game.emit({ type: 'output', text, names: [name] });
          },
          delay: (ms) => (script ? Promise.resolve() : game.ui.delay(ms)),
        };
        try { res = args[0] === '--help' ? await COMMANDS.help.run([name], ctx) : await found.run(args, ctx); }
        catch (e) {
          if (e instanceof FsError) res = { out: '', err: `${name}: ${e.message}\n`, code: 1 };
          else throw e;
        }
        names.push(name);
        events.push({ type: 'command', name, args, line, host: session.host, user: session.user, code: res.code });
      }
    }
    if (res.err && !cmd.errNull) print(res.err, 'err');
    if (res.err) game.emit({ type: 'error', text: res.err });
    code = res.code;
    if (cmd.out) {
      if (target && res.out) openFs(game, session).write(target, res.out, true);
      stdin = '';
    } else if (last) {
      print(res.out);
      shown = res.out;
    } else stdin = res.out;
  }
  for (const e of events) game.emit(e);
  // Izlaz skripti se ne broji kao nešto što je igrač video, osim kroz komandu bash.
  if (shown && !capture) game.emit({ type: 'output', text: shown, names });
  return code;
}

/** Izvršava jedan red. Vraća izlazni kod poslednje komande. */
export async function execLine(game: Game, line: string, opt: ExecOptions): Promise<number> {
  let list: Pipeline[];
  try { list = parse(line); }
  catch (e) {
    if (!(e instanceof SyntaxErr)) throw e;
    const text = e.message + '\n';
    if (opt.capture) opt.capture.push(text);
    else game.ui.print(text, 'err');
    game.emit({ type: 'error', text });
    return 2;
  }
  let code = 0;
  for (const p of list) {
    if (p.op === '&&' && code !== 0) continue;
    code = await runPipeline(game, p, opt);
  }
  return code;
}

/** Izvršava skriptu red po red i vraća njen izlaz. */
export async function execScript(game: Game, text: string, session: Session): Promise<string> {
  const capture: string[] = [];
  const own = { ...session };
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    await execLine(game, line, { session: own, script: true, capture });
  }
  return capture.join('');
}

/** Odredište za cp/mv/scp: ako je folder, dodaje ime izvora. */
export function intoDir(fs: Fs, src: string, dst: string): string {
  const node = fs.exists(dst);
  if (node?.type === 'dir') return join(dst, src.replace(/\/+$/, '').split('/').pop() || src);
  if (dst.endsWith('/')) throw new FsError(NOENT);
  return dst;
}
