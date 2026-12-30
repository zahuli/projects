import type { DirNode, FileNode, FsNode, Machine } from '../types';

export class FsError extends Error {}
export const NOENT = 'No such file or directory';
export const DENIED = 'Permission denied';
export const NOTDIR = 'Not a directory';
export const ISDIR = 'Is a directory';

/** Šta fajl sistem mora da zna o igri: jezik, vreme i generatore sadržaja. */
export interface FsEnv {
  content(node: FileNode): string;
  now(): string;
}

export const modeOf = (n: FsNode) => n.mode ?? (n.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--');
export const byteLength = (s: string) => new TextEncoder().encode(s).length;
export const isBinary = (node: FileNode, content: string) => !!node.binary || content.includes('\0');

export function normalize(path: string): string {
  const parts: string[] = [];
  for (const p of path.split('/')) {
    if (!p || p === '.') continue;
    if (p === '..') parts.pop();
    else parts.push(p);
  }
  return '/' + parts.join('/');
}
export const basename = (p: string) => normalize(p).split('/').pop() || '/';
export const dirname = (p: string) => normalize(p).split('/').slice(0, -1).join('/') || '/';
export const join = (a: string, b: string) => (a.endsWith('/') ? a + b : `${a}/${b}`);

export function can(m: Machine, user: string, node: FsNode, bit: 'r' | 'w' | 'x'): boolean {
  if (user === 'root') return true;
  const mode = modeOf(node);
  const owner = node.owner ?? 'root';
  const off = owner === user ? 1 : (m.users[user]?.groups ?? []).includes(node.group ?? owner) ? 4 : 7;
  const c = mode[off + 'rwx'.indexOf(bit)];
  return bit === 'x' ? c === 'x' || c === 't' || c === 's' : c === bit;
}

/** Pogled na fajl sistem jedne mašine očima jednog korisnika. */
export class Fs {
  constructor(readonly machine: Machine, readonly user: string, readonly cwd: string, readonly env: FsEnv) {}

  get home(): string { return this.machine.users[this.user]?.home ?? '/'; }

  abs(path: string): string {
    return normalize(path.startsWith('/') ? path : join(this.cwd, path));
  }

  stat(path: string): FsNode {
    const abs = this.abs(path);
    let node: FsNode = this.machine.fs;
    for (const part of abs.split('/').filter(Boolean)) {
      if (node.type !== 'dir') throw new FsError(NOTDIR);
      if (!can(this.machine, this.user, node, 'x')) throw new FsError(DENIED);
      const next: FsNode | undefined = Object.hasOwn(node.children, part) ? node.children[part] : undefined;
      if (!next) throw new FsError(NOENT);
      node = next;
    }
    if (path.length > 1 && path.endsWith('/') && node.type !== 'dir') throw new FsError(NOTDIR);
    return node;
  }

  exists(path: string): FsNode | null {
    try { return this.stat(path); } catch { return null; }
  }

  file(path: string): FileNode {
    const n = this.stat(path);
    if (n.type === 'dir') throw new FsError(ISDIR);
    if (!can(this.machine, this.user, n, 'r')) throw new FsError(DENIED);
    return n;
  }

  read(path: string): string { return this.env.content(this.file(path)); }

  list(path: string): [string, FsNode][] {
    const n = this.stat(path);
    if (n.type !== 'dir') throw new FsError(NOTDIR);
    if (!can(this.machine, this.user, n, 'r')) throw new FsError(DENIED);
    return Object.entries(n.children).sort(([a], [b]) => {
      const x = a.replace(/^\./, '').toLowerCase(), y = b.replace(/^\./, '').toLowerCase();
      return x < y ? -1 : x > y ? 1 : 0;
    });
  }

  private parent(path: string): [DirNode, string] {
    const abs = this.abs(path);
    const dir = this.stat(dirname(abs));
    if (dir.type !== 'dir') throw new FsError(NOTDIR);
    return [dir, basename(abs)];
  }

  private newOwner() {
    return { owner: this.user, group: this.machine.users[this.user]?.groups[0] ?? this.user, mtime: this.env.now() };
  }

  /** Proverava pravo upisa i pravi ili menja fajl. */
  write(path: string, content: string, append = false, extra: Partial<FileNode> = {}): FileNode {
    if (path.endsWith('/')) throw new FsError(this.exists(path) ? ISDIR : NOENT);
    const [dir, name] = this.parent(path);
    const old = Object.hasOwn(dir.children, name) ? dir.children[name] : undefined;
    if (old?.type === 'dir') throw new FsError(ISDIR);
    if (old) {
      if (!can(this.machine, this.user, old, 'w')) throw new FsError(DENIED);
      old.content = append ? this.env.content(old) + content : content;
      if (!append || content) delete old.gen;
      old.mtime = this.env.now();
      delete old.size;
      delete old.exif;
      delete old.binary;
      if (extra.exif) old.exif = extra.exif;
      if (extra.binary) old.binary = extra.binary;
      if (extra.size) old.size = extra.size;
      return old;
    }
    if (!can(this.machine, this.user, dir, 'w')) throw new FsError(DENIED);
    const node: FileNode = { type: 'file', content, mode: '-rw-r--r--', ...this.newOwner(), ...extra };
    dir.children[name] = node;
    return node;
  }

  mkdir(path: string): void {
    const [dir, name] = this.parent(path);
    if (Object.hasOwn(dir.children, name)) throw new FsError('File exists');
    if (!can(this.machine, this.user, dir, 'w')) throw new FsError(DENIED);
    dir.children[name] = { type: 'dir', children: {}, mode: 'drwxr-xr-x', ...this.newOwner() };
  }

  remove(path: string): void {
    const [dir, name] = this.parent(path);
    const node = Object.hasOwn(dir.children, name) ? dir.children[name] : undefined;
    if (!node) throw new FsError(NOENT);
    const sticky = modeOf(dir).endsWith('t') && this.user !== 'root' && node.owner !== this.user && dir.owner !== this.user;
    if (sticky || !can(this.machine, this.user, dir, 'w')) throw new FsError(DENIED);
    delete dir.children[name];
  }

  /** Kopira fajl ili folder; vraća poruke o greškama u formatu alata cp. */
  copy(src: string, dst: string, target: Fs = this): string[] {
    const errors: string[] = [];
    const node = this.stat(src);
    if (node.type === 'dir') {
      if (!target.exists(dst)) target.mkdir(dst);
      for (const [name] of this.list(src)) {
        try { errors.push(...this.copy(join(src, name), join(dst, name), target)); }
        catch (e) { errors.push(`cannot open '${join(src, name)}' for reading: ${(e as Error).message}`); }
      }
      return errors;
    }
    const f = this.file(src);
    target.write(dst, this.env.content(f), false, { mode: modeOf(f), exif: f.exif, binary: f.binary, size: f.size });
    return errors;
  }

  move(src: string, dst: string): void {
    const node = this.stat(src);
    const [dir, name] = this.parent(dst);
    if (!can(this.machine, this.user, dir, 'w')) throw new FsError(DENIED);
    this.remove(src);
    dir.children[name] = node;
  }

  /** Obilazi stablo; preskače foldere bez prava čitanja i prijavljuje ih. */
  walk(path: string, visit: (path: string, node: FsNode) => void, denied?: (path: string) => void): void {
    const node = this.stat(path);
    visit(path, node);
    if (node.type !== 'dir') return;
    if (!can(this.machine, this.user, node, 'r') || !can(this.machine, this.user, node, 'x')) { denied?.(path); return; }
    for (const [name] of this.list(path)) this.walk(join(path, name), visit, denied);
  }
}
