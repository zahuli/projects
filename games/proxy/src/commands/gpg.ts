import type { Command } from '../types';
import { makeGpg } from '../engine/evidence';
import { sha256 } from '../shell/sha256';
import { fail, message, ok } from './util';

/** Javni ključ u igri je ASCII armor čiji sadržaj nosi samo UID. */
function uidOf(armor: string): string | null {
  const m = /-----BEGIN PGP PUBLIC KEY BLOCK-----\s+([\s\S]+?)\s+-----END PGP PUBLIC KEY BLOCK-----/.exec(armor);
  if (!m) return null;
  try { return /UID:([^\n]+<[^>\n]+>)/.exec(atob(m[1].replace(/\s+/g, '')))?.[1] ?? null; } catch { return null; }
}
const keyId = (uid: string) => sha256(uid).slice(0, 40).toUpperCase();

export default {
  name: 'gpg',
  async run(args, ctx) {
    const world = ctx.game.state.world;
    const owner = `${ctx.host.hostname}:${ctx.user}:`;
    const keys = world.keyring.filter((k) => k.startsWith(owner)).map((k) => k.slice(owner.length));
    if (args[0] === '--import') {
      if (!args[1]) return fail('gpg: no key file given', 2);
      let text: string;
      try { text = ctx.fs.read(args[1]); } catch (e) { return fail(`gpg: can't open '${args[1]}': ${message(e)}`, 2); }
      const uid = uidOf(text);
      if (!uid) return fail('gpg: no valid OpenPGP data found.\ngpg: Total number processed: 0', 2);
      const known = keys.includes(uid);
      if (!known) world.keyring.push(owner + uid);
      return ok(`gpg: key ${keyId(uid).slice(-16)}: ${known ? `"${uid}" not changed` : `public key "${uid}" imported`}\n` +
        `gpg: Total number processed: 1\ngpg:              ${known ? 'unchanged' : ' imported'}: 1\n`);
    }
    if (args[0] === '--list-keys' || args[0] === '-k') {
      return ok(keys.map((k) => `pub   rsa4096 2024-02-19 [SC]\n      ${keyId(k)}\nuid           [ unknown] ${k}\nsub   rsa4096 2024-02-19 [E]\n\n`).join(''));
    }
    let to: string | undefined;
    let out: string | undefined;
    let encrypt = false;
    const files: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-e' || a === '--encrypt') encrypt = true;
      else if (a === '-r' || a === '--recipient') to = args[++i];
      else if (a === '-er') { encrypt = true; to = args[++i]; }
      else if (a === '-o' || a === '--output') out = args[++i];
      else if (a === '-d' || a === '--decrypt') return fail('gpg: decryption failed: No secret key', 2);
      else if (a.startsWith('-')) return fail(`gpg: invalid option "${a}"`, 2);
      else files.push(a);
    }
    if (!encrypt || files.length !== 1) return fail('usage: gpg -e -r <recipient> <file>', 2);
    const [file] = files;
    if (!to) return fail('gpg: no recipient given (use -r)', 2);
    const key = keys.find((k) => k.toLowerCase().includes(to!.toLowerCase()));
    if (!key) return fail(`gpg: ${to}: skipped: No public key\ngpg: ${file}: encryption failed: No public key`, 2);
    try {
      ctx.fs.write(out ?? file + '.gpg', makeGpg(/<([^>]+)>/.exec(key)![1], ctx.fs.read(file)), false, { binary: true });
    } catch (e) { return fail(`gpg: can't open '${file}': ${message(e)}\ngpg: ${file}: encryption failed: ${message(e)}`, 2); }
    return ok();
  },
} satisfies Command;
