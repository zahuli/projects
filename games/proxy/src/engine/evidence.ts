import type { EndingId, FileNode, FsNode, GameState } from '../types';
import { sha256 } from '../shell/sha256';
import { can } from '../shell/vfs';

/** Arhive i šifrovani fajlovi su samodovoljan tekst, pa ih cp, scp i sha256sum ne razlikuju od ostalih. */
const TAR = '\x1f\x8b\x08\0PROXY-TAR\n';
const GPG = '\x85\x02\x0c\0PROXY-GPG\n';
export type TarEntry = [path: string, content: string, dir?: boolean];

const pack = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let b = '';
  for (const x of bytes) b += String.fromCharCode(x);
  return btoa(b);
};
const unpack = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

export const makeTar = (entries: TarEntry[]) => TAR + pack(JSON.stringify(entries));
export function readTar(content: string): TarEntry[] | null {
  if (!content.startsWith(TAR)) return null;
  try { return JSON.parse(unpack(content.slice(TAR.length))); } catch { return null; }
}
export const makeGpg = (to: string, content: string) => GPG + pack(JSON.stringify([to, content]));
export function readGpg(content: string): { to: string; content: string } | null {
  if (!content.startsWith(GPG)) return null;
  try {
    const [to, inner] = JSON.parse(unpack(content.slice(GPG.length)));
    return { to, content: inner };
  } catch { return null; }
}

export const PERIC = 'jelena.peric@policija.example';
export type Evidence = 'auth' | 'tracking' | 'requests';

/** Prepoznaje dokaze po sadržaju, bez obzira na ime fajla i pakovanje. */
export function evidenceIn(content: string): Set<Evidence> {
  const found = new Set<Evidence>();
  const gpg = readGpg(content);
  if (gpg) return evidenceIn(gpg.content);
  const tar = readTar(content);
  if (tar) {
    for (const [, c] of tar) for (const e of evidenceIn(c)) found.add(e);
    return found;
  }
  if (content.includes('Accepted publickey for d.ilic from 198.51.100.77')) found.add('auth');
  if (content.includes('2026-11-09 23:41:00') && content.includes('44.8536')) found.add('tracking');
  if (content.includes('v.lazic') && content.includes('a7f3-22c1')) found.add('requests');
  return found;
}

export interface NamedFile { name: string; content: string }

/** Kraj posle slanja dokaza, ili null ako poslato nije dokaz. */
export function judgeDelivery(received: NamedFile[], host: string): EndingId | null {
  const useful = received.filter((f) => evidenceIn(f.content).size > 0);
  if (!useful.length) return null;
  if (host !== 'peric-drop') return 'grey';
  const sealed = received.filter((f) => readGpg(f.content)?.to === PERIC && evidenceIn(f.content).size >= 2);
  const good = sealed.some((f) => {
    const hashes = [sha256(f.content), sha256(readGpg(f.content)!.content)];
    return received.some((x) => x !== f && hashes.some((h) => x.content.includes(h)));
  });
  return good ? 'good' : 'grey';
}

function findNode(root: FsNode, path: string): FsNode | null {
  let n: FsNode | undefined = root;
  for (const p of path.split('/').filter(Boolean)) n = n?.type === 'dir' ? n.children[p] : undefined;
  return n ?? null;
}
function filesUnder(node: FsNode | null, out: FileNode[] = []): FileNode[] {
  if (!node) return out;
  if (node.type === 'file') out.push(node);
  else for (const c of Object.values(node.children)) filesUnder(c, out);
  return out;
}

type Predicate = (s: GameState, content: (f: FileNode) => string) => boolean;
const laptopFiles = (s: GameState) => filesUnder(findNode(s.world.machines.laptop.fs, `/home/${s.nick}`));

/** Uslovi { event: 'custom' }, proveravaju se posle svake komande. */
export const PREDICATES: Record<string, Predicate> = {
  'read-instructions': (s) => s.world.read.includes('laptop:/mnt/ana-backup/.proxy/procitaj.txt'),
  'nightly-hooked': (s, content) => {
    const f = findNode(s.world.machines['halcyon-app'].fs, '/opt/reports/nightly.sh');
    return f?.type === 'file' && /auth\.log|\/var\/log/.test(content(f));
  },
  'authlog-readable': (s, content) => {
    const m = s.world.machines['halcyon-app'];
    const search = (n: FsNode): boolean => {
      if (n.type === 'file') return can(m, 'reporting', n, 'r') && content(n).includes('Accepted publickey for d.ilic');
      return can(m, 'reporting', n, 'x') && can(m, 'reporting', n, 'r') && Object.values(n.children).some(search);
    };
    return search(m.fs);
  },
  'evidence-collected': (s, content) => {
    const found = new Set<Evidence>();
    for (const f of filesUnder(findNode(s.world.machines.laptop.fs, `/home/${s.nick}/dokazi`))) for (const e of evidenceIn(content(f))) found.add(e);
    return found.size >= 2;
  },
  'evidence-packed': (s, content) => laptopFiles(s).some((f) => {
    const c = content(f);
    return readTar(readGpg(c)?.content ?? c) !== null && evidenceIn(c).size >= 2;
  }),
  'evidence-hashed': (s, content) => {
    const all = laptopFiles(s).map(content);
    const hashes = all.filter((c) => readTar(c) || readGpg(c)).map(sha256);
    return all.some((c) => hashes.some((h) => c.includes(h)));
  },
  'evidence-sealed': (s, content) => laptopFiles(s).some((f) => {
    const c = content(f);
    return readGpg(c)?.to === PERIC && evidenceIn(c).size >= 2;
  }),
  'evidence-sent': (s) => s.ending !== null,
};

/** Da li je log na Halcyonovom serveru obrisan ili prepisan. */
export function logsDestroyed(s: GameState): boolean {
  const f = findNode(s.world.machines['halcyon-app']?.fs, '/var/log/auth.log');
  return !(f?.type === 'file' && f.gen === 'authlog');
}
