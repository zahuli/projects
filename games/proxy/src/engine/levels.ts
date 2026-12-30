import type { DirNode, FsNode, Level, Machine, World } from '../types';
import { fromIso } from './time';

const files = import.meta.glob<{ default: unknown }>('../content/levels/*.json', { eager: true });
/** Svi nivoi iz foldera content/levels; novi nivo je samo novi JSON fajl. */
export const LEVELS: Level[] = Object.values(files).map((f) => f.default as Level).sort((a, b) => a.id - b.id);

export const levelById = (id: number, levels = LEVELS): Level => {
  const l = levels.find((x) => x.id === id);
  if (!l) throw new Error(`unknown level ${id}`);
  return l;
};
/** Zamenjuje {{nick}} igračevim nadimkom u celom nivou. */
export const personalize = (l: Level, nick: string): Level => JSON.parse(JSON.stringify(l).replaceAll('{{nick}}', nick));

function setDefaults(node: FsNode, owner: string, mtime: string): void {
  node.owner ??= owner;
  node.mtime ??= mtime;
  if (node.type === 'dir') for (const c of Object.values(node.children)) setDefaults(c, node.owner, node.mtime);
}

function mergeDir(into: DirNode, from: DirNode, flags: Record<string, boolean>): void {
  if (from.mode) into.mode = from.mode;
  if (from.owner) into.owner = from.owner;
  for (const [name, node] of Object.entries(from.children)) {
    const old = Object.hasOwn(into.children, name) ? into.children[name] : undefined;
    if (node.type === 'dir') {
      if (old?.type === 'dir') mergeDir(old, node, flags);
      else {
        const dir: DirNode = { ...node, children: {} };
        into.children[name] = dir;
        mergeDir(dir, node, flags);
      }
    } else {
      if ((node.ifMissing && old) || (node.ifFlag && !flags[node.ifFlag])) continue;
      into.children[name] = { ...node };
    }
  }
}

/** Dodaje sadržaj nivoa na svet nasleđen iz prethodnog nivoa. */
export function applyLevel(world: World, level: Level): void {
  for (const [host, patch] of Object.entries(level.machines)) {
    const m: Machine = (world.machines[host] ??= {
      hostname: host, ips: [], os: '', users: {}, fs: { type: 'dir', children: {}, owner: 'root' }, services: [],
    });
    const { fs, users, services, mailboxes, ...rest } = structuredClone(patch);
    Object.assign(m, rest);
    Object.assign(m.users, users);
    if (mailboxes) m.mailboxes = { ...m.mailboxes, ...mailboxes };
    for (const s of services ?? []) {
      const i = m.services.findIndex((x) => x.port === s.port);
      if (i < 0) m.services.push(s);
      else m.services[i] = { ...m.services[i], ...s, http: { ...m.services[i].http, ...s.http } };
    }
    if (fs) mergeDir(m.fs, fs, world.flags);
    for (const [name, u] of Object.entries(m.users)) {
      let node: FsNode | undefined = m.fs;
      for (const part of u.home.split('/').filter(Boolean)) node = node?.type === 'dir' ? node.children[part] : undefined;
      if (node && node !== m.fs) node.owner ??= name;
    }
    setDefaults(m.fs, 'root', '2026-10-30T02:10:00');
  }
  Object.assign(world.domains, level.domains);
  world.clock = Math.max(world.clock, fromIso(level.clock));
  world.sessions = [];
  const laptop = Object.keys(world.machines)[0];
  if (level.start.host !== laptop) {
    const [user, u] = Object.entries(world.machines[laptop].users).find(([n]) => n !== 'root')!;
    world.sessions.push({ host: laptop, user, cwd: u.home });
  }
  world.sessions.push({ ...level.start });
  for (const c of level.unlocks) if (!world.unlocked.includes(c)) world.unlocked.push(c);
}

export const emptyWorld = (): World => ({
  machines: {}, domains: {}, sessions: [], clock: 0, mailUser: null, keyring: [], logins: [],
  notes: [], flags: {}, counters: {}, read: [], unlocked: [],
});
