import type { Command } from '../types';
import { NOENT, Fs, FsError, basename, byteLength, join } from '../shell/vfs';
import { intoDir } from '../shell/shell';
import { evidenceIn } from '../engine/evidence';
import { fail, message, options, sshLogin } from './util';

const remote = (s: string) => /^((?:[^\s/:@]+@)?[^\s/:@]+):(.*)$/.exec(s);

export default {
  name: 'scp',
  async run(args, ctx) {
    const o = options('scp', args, 'r');
    if (o.error) return o.error;
    const dst = o.rest.pop();
    if (!dst || !o.rest.length) return fail('usage: scp <file> user@host:<path>  or  scp user@host:<path> <file>');
    const to = remote(dst);
    const from = o.rest.map(remote);
    if (from.some(Boolean) && (to || new Set(from.map((f) => f?.[1])).size > 1)) return fail('scp: copying between two remote hosts is not supported in this simulation');
    const address = (to ?? from[0])?.[1];
    if (!address) return fail('scp: at least one path must be remote (user@host:path)');
    if (to) for (const f of o.rest) if (!ctx.fs.exists(f)) return fail(`scp: ${f}: ${NOENT}`);
    const auth = await sshLogin(ctx, address);
    if ('error' in auth) return fail(auth.error.err + 'scp: Connection closed');
    const { machine, user } = auth;
    const far = new Fs(machine, user, machine.users[user].home, ctx.fs.env);
    const farPath = (p: string) => (p ? p.replace(/^~(?=\/|$)/, far.home) : '.');
    const [src, dest] = to ? [ctx.fs, far] : [far, ctx.fs];
    const target = to ? farPath(to[2]) : dst;
    let out = '';
    let err = '';
    if (o.rest.length > 1 && dest.exists(target)?.type !== 'dir') return fail(`scp: ${target}: No such directory`);
    const show = (path: string) => {
      const n = src.stat(path);
      if (n.type === 'dir') { for (const [c] of src.list(path)) show(join(path, c)); return; }
      const size = n.size ?? byteLength(src.env.content(n));
      out += `${basename(path).padEnd(28)} 100% ${size > 1024 ? `${Math.round(size / 1024)}KB` : `${size}`.padStart(4)}   1.2MB/s   00:00\n`;
    };
    for (let i = 0; i < o.rest.length; i++) {
      const s = to ? o.rest[i] : farPath(from[i]![2]);
      try {
        if (src.stat(s).type === 'dir' && !o.flags.has('r')) { err += `scp: ${s}: not a regular file\n`; continue; }
        for (const m of src.copy(s, intoDir(dest, s, target), dest)) err += `scp: ${m}\n`;
        show(s);
      } catch (e) {
        if (!(e instanceof FsError)) throw e;
        err += `scp: ${s}: ${message(e)}\n`;
      }
    }
    if (to && out) {
      // Kraj se računa po svemu što je do sada stiglo na server, a sadrži dokaz ili otisak.
      const files: { name: string; content: string }[] = [];
      dest.walk('/', (path, n) => { if (n.type === 'file' && n.owner === user) files.push({ name: path, content: dest.env.content(n) }); });
      if (files.some((f) => evidenceIn(f.content).size) || machine.hostname === 'peric-drop') ctx.emit({ type: 'delivery', host: machine.hostname, files });
    }
    return { out, err, code: err ? 1 : 0 };
  },
} satisfies Command;
