import type { Command, FsNode } from '../types';
import { fromIso, lsTime } from '../engine/time';
import { byteLength, modeOf } from '../shell/vfs';
import { fail, message, options } from './util';

export default {
  name: 'ls',
  async run(args, ctx) {
    const o = options('ls', args, 'la');
    if (o.error) return o.error;
    if (o.flags.has('a') && !ctx.script && !ctx.game.isUnlocked('ls -a')) return fail("ls: you don't know how to use option '-a' yet.");
    const size = (n: FsNode) => (n.type === 'dir' ? 4096 : n.size ?? byteLength(ctx.fs.env.content(n)));
    const show = (items: [string, FsNode][], total: boolean): string => {
      if (!o.flags.has('l')) return items.length ? items.map(([n]) => n).join(ctx.tty ? '  ' : '\n') + '\n' : '';
      const rows = items.map(([name, n]) => ({
        mode: modeOf(n), links: String(n.type === 'dir' ? 2 + Object.values(n.children).filter((c) => c.type === 'dir').length : 1),
        owner: n.owner ?? 'root', group: n.group ?? n.owner ?? 'root', size: String(size(n)),
        time: lsTime(fromIso(n.mtime ?? '2026-10-30T02:10:00'), ctx.game.state.world.clock), name,
      }));
      const w = (k: 'links' | 'owner' | 'group' | 'size') => Math.max(0, ...rows.map((r) => r[k].length));
      const [wl, wo, wg, ws] = [w('links'), w('owner'), w('group'), w('size')];
      const head = total ? `total ${items.reduce((s, [, n]) => s + Math.ceil(size(n) / 4096) * 4, 0)}\n` : '';
      return head + rows.map((r) => `${r.mode} ${r.links.padStart(wl)} ${r.owner.padEnd(wo)} ${r.group.padEnd(wg)} ${r.size.padStart(ws)} ${r.time} ${r.name}\n`).join('');
    };
    const files: [string, FsNode][] = [];
    const dirs: [string, string][] = [];
    let err = '';
    const targets = o.rest.length ? o.rest : ['.'];
    for (const p of targets) {
      try {
        const n = ctx.fs.stat(p);
        if (n.type === 'file') { files.push([p, n]); continue; }
        let items = ctx.fs.list(p);
        if (o.flags.has('a')) {
          const parent = ctx.fs.exists(ctx.fs.abs(p) + '/..') ?? n;
          items = [['.', n], ['..', parent], ...items];
        } else items = items.filter(([x]) => !x.startsWith('.'));
        dirs.push([p, show(items, true)]);
      } catch (e) {
        const m = message(e);
        err += m === 'Permission denied' ? `ls: cannot open directory '${p}': ${m}\n` : `ls: cannot access '${p}': ${m}\n`;
      }
    }
    const parts = files.length ? [show(files, false)] : [];
    parts.push(...dirs.map(([p, text]) => (targets.length > 1 ? `${p}:\n${text}` : text)));
    return { out: parts.join('\n'), err, code: err ? 2 : 0 };
  },
} satisfies Command;
