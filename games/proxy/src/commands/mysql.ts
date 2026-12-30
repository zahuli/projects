import type { Command, CommandResult } from '../types';
import type { Ctx } from '../shell/shell';
import { database } from '../engine/generators';
import { machineAt, resolve, service } from '../shell/network';
import { SqlError, asciiTable, runSql, type Database } from '../shell/sql';
import { fail, ok, sourceIp } from './util';

const rowsText = (n: number) => (n ? `${n} row${n === 1 ? '' : 's'} in set (0.00 sec)\n` : 'Empty set (0.00 sec)\n');

/** Deli unos na naredbe po tačka-zarezu van navodnika; poslednji deo je nedovršen. */
function split(sql: string): string[] {
  return (sql.match(/(?:'[^']*'?|"[^"]*"?|[^;'"])*(?:;|$)/g) ?? []).filter((s, i, a) => s !== '' || i < a.length - 1);
}

function execute(ctx: Ctx, db: Database, current: string | null, sql: string, interactive: boolean): { out: string; use?: string } {
  const r = runSql(db, current, sql);
  ctx.emit({ type: 'sql', table: r.table, sql });
  if (r.use) return { out: interactive ? 'Database changed\n' : '', use: r.use };
  if (!interactive && !ctx.tty) return { out: [r.columns, ...r.rows].map((x) => x.join('\t') + '\n').join('') };
  return { out: (r.rows.length ? asciiTable(r) : '') + (interactive ? rowsText(r.rows.length) + '\n' : '') };
}

export default {
  name: 'mysql',
  async run(args, ctx): Promise<CommandResult> {
    let host = '', user = ctx.user, sql: string | null = null, current: string | null = null, ask = false, pw = '';
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      const value = () => a.slice(2) || args[++i];
      if (a.startsWith('-h')) host = value() ?? '';
      else if (a.startsWith('-u')) user = value() ?? '';
      else if (a.startsWith('-e')) {
        sql = value() ?? null;
        if (sql === null) return fail("mysql: option '-e' requires an argument");
      } else if (a.startsWith('-p')) { ask = a === '-p'; pw = a.slice(2); }
      else if (a.startsWith('-')) return fail(`mysql: unknown option '${a}'`, 7);
      else current = a;
    }
    host ||= 'localhost';
    const world = ctx.game.state.world;
    const ip = resolve(world, ctx.host, host);
    if (!ip) return fail(`ERROR 2005 (HY000): Unknown MySQL server host '${host}' (-2)`);
    const m = machineAt(world, ctx.host, ip);
    if (!m?.db || !service(m, 3306)) return fail(`ERROR 2003 (HY000): Can't connect to MySQL server on '${host}:3306' (${m ? 111 : 110})`);
    if (ask) pw = await ctx.prompt('Enter password: ', true);
    const account = Object.hasOwn(m.users, user) ? m.users[user] : undefined;
    if (user !== 'reporting' || account?.password !== pw) {
      return fail(`ERROR 1045 (28000): Access denied for user '${user}'@'${sourceIp(ctx.host)}' (using password: ${pw ? 'YES' : 'NO'})`);
    }
    const db = database(m.db, ctx.game.lang);
    if (current && current !== db.name) return fail(`ERROR 1049 (42000): Unknown database '${current}'`);
    ctx.emit({ type: 'login', host: m.hostname, user, service: 'mysql', firstTry: true });

    if (sql !== null || ctx.piped || !ctx.tty) {
      let out = '';
      for (const s of split(sql ?? ctx.stdin)) {
        if (!s.replace(/;/g, '').trim()) continue;
        try {
          const r = execute(ctx, db, current, s, false);
          out += r.out;
          current = r.use ?? current;
        } catch (e) {
          if (e instanceof SqlError) return fail(e.message.replace(':', ' at line 1:'), 1, out);
          throw e;
        }
      }
      return ok(out);
    }

    ctx.print(`Welcome to the MySQL monitor.  Commands end with ;\nYour MySQL connection id is 4127\nServer version: 8.0.35 MySQL Community Server - GPL\n\nType 'exit' to leave.\n\n`);
    ctx.game.settle();
    let buffer = '';
    for (;;) {
      const line = await ctx.prompt(buffer ? '    -> ' : 'mysql> ');
      if (line.trim()) ctx.game.state.history.push(line);
      if (!buffer && /^\s*(exit|quit|\\q)\s*;?\s*$/i.test(line)) break;
      buffer += (buffer ? '\n' : '') + line;
      if (/^\s*use\s+\w+\s*$/i.test(buffer)) buffer += ';';
      const parts = split(buffer);
      buffer = parts.length && !parts.at(-1)!.endsWith(';') ? parts.pop()! : '';
      if (!buffer.trim()) buffer = '';
      for (const s of parts) {
        if (!s.replace(/;/g, '').trim()) { ctx.game.ui.print('ERROR: No query specified\n\n', 'err'); continue; }
        try {
          const r = execute(ctx, db, current, s, true);
          current = r.use ?? current;
          ctx.print(r.out);
        } catch (e) {
          if (!(e instanceof SqlError)) throw e;
          ctx.game.ui.print(e.message + '\n', 'err');
          ctx.emit({ type: 'error', text: e.message });
        }
      }
      ctx.game.settle();
    }
    return ok('Bye\n');
  },
} satisfies Command;
