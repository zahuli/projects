import type { Command } from '../types';
import { makeTar, readTar, type TarEntry } from '../engine/evidence';
import { fail, message, ok } from './util';

export default {
  name: 'tar',
  async run(args, ctx) {
    const [mode, archive, ...paths] = args;
    const m = mode?.replace(/^-/, '').split('').sort().join('');
    if (m !== 'cfz' && m !== 'cf' && m !== 'ftz' && m !== 'ft') return fail('tar: only "tar czf <archive> <paths>" and "tar tzf <archive>" are supported in this simulation', 2);
    if (!archive) return fail("tar: option requires an argument -- 'f'", 2);
    if (m.includes('t')) {
      let entries: TarEntry[] | null;
      try { entries = readTar(ctx.fs.read(archive)); }
      catch (e) { return fail(`tar: ${archive}: Cannot open: ${message(e)}`, 2); }
      return entries ? ok(entries.map(([p]) => p + '\n').join('')) : fail('tar: This does not look like a tar archive', 2);
    }
    if (!paths.length) return fail('tar: Cowardly refusing to create an empty archive', 2);
    const entries: TarEntry[] = [];
    let err = '';
    for (const p of paths) {
      try {
        ctx.fs.walk(p.replace(/(.)\/+$/, '$1'), (q, n) => {
          const name = q.replace(/^\/+/, '');
          if (n.type === 'dir') { entries.push([name + '/', '', true]); return; }
          if (ctx.fs.abs(q) === ctx.fs.abs(archive)) return;
          try { entries.push([name, ctx.fs.read(q)]); } catch (e) { err += `tar: ${q}: Cannot open: ${message(e)}\n`; }
        }, (q) => { err += `tar: ${q}: Cannot open: Permission denied\n`; });
      } catch (e) { err += `tar: ${p}: Cannot stat: ${message(e)}\n`; }
    }
    try { ctx.fs.write(archive, makeTar(entries), false, { binary: true }); }
    catch (e) { return fail(`tar: ${archive}: Cannot open: ${message(e)}`, 2); }
    if (err) err += 'tar: Exiting with failure status due to previous errors\n';
    return { out: '', err, code: err ? 2 : 0 };
  },
} satisfies Command;
