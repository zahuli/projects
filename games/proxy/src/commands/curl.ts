import type { Command } from '../types';
import { pick } from '../engine/i18n';
import { httpGet } from '../shell/network';
import { byteLength } from '../shell/vfs';
import { fail, message, ok, options } from './util';

const STATUS: Record<number, string> = { 200: 'OK', 301: 'Moved Permanently', 403: 'Forbidden', 404: 'Not Found' };

export default {
  name: 'curl',
  async run(args, ctx) {
    const o = options('curl', args, 'Is', 'oT');
    if (o.error) return fail(o.error.err!.replace(/^curl: invalid option -- '(.)'/, "curl: option -$1: is unknown"), 2);
    if (o.flags.has('I') && !ctx.script && !ctx.game.isUnlocked('curl -I')) return fail("curl: you don't know how to use option '-I' yet.", 2);
    const url = o.rest[0];
    if (!url) return fail("curl: try 'curl --help' for more information", 2);
    const r = httpGet(ctx.game.state.world, ctx.host, url);
    if ('error' in r) return fail(r.error, r.code);
    // Slanje fajla (-T) postoji samo da bi se videlo šta bi zlonamerna skripta uradila.
    if (o.values.T !== undefined) return ctx.fs.exists(o.values.T) ? ok() : fail(`curl: Can't open '${o.values.T}'!`, 26);
    const body = pick(r.route.body, ctx.game.lang);
    ctx.emit({ type: 'http', host: r.machine.hostname, name: r.host, path: r.path, status: r.route.status });
    if (o.flags.has('I')) {
      const headers: Record<string, string> = {
        Server: r.service.version.split(' ')[0], 'Content-Type': 'text/html; charset=UTF-8',
        'Content-Length': String(byteLength(body)), Connection: 'keep-alive', ...r.route.headers,
      };
      return ok(`HTTP/1.1 ${r.route.status} ${STATUS[r.route.status] ?? ''}\n${Object.entries(headers).map(([k, v]) => `${k}: ${v}\n`).join('')}\n`);
    }
    if (o.values.o !== undefined) {
      try { ctx.fs.write(o.values.o, body); }
      catch (e) { return fail(`curl: (23) Failure writing output to destination: ${o.values.o}: ${message(e)}`, 23); }
      return ok(o.flags.has('s') ? '' : `100  ${byteLength(body)}  100  ${byteLength(body)}    0     0  --:--:-- --:--:-- --:--:--\n`);
    }
    return ok(body);
  },
} satisfies Command;
