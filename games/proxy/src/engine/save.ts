import type { GameState, World } from '../types';

export const SAVE_VERSION = 1;
const KEY = 'proxy.save';
const SNAP = 'proxy.snap.';

/** Migracije: MIGRATIONS[n] prevodi stanje iz verzije n u n+1. */
const MIGRATIONS: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {};

export function safeStorage(): Storage | null {
  try {
    const s = window.localStorage;
    s.setItem('proxy.test', '1');
    s.removeItem('proxy.test');
    return s;
  } catch { return null; }
}

/** Čuvanje sa rezervom u memoriji, pa igra radi i bez localStorage. */
export class SaveStore {
  private memory = new Map<string, string>();
  failed = false;
  constructor(private storage: Storage | null) { this.failed = !storage; }

  private set(key: string, value: string): void {
    this.memory.set(key, value);
    try { this.storage?.setItem(key, value); this.failed = !this.storage; } catch { this.failed = true; }
  }
  private get(key: string): string | null {
    if (this.memory.has(key)) return this.memory.get(key)!;
    try { return this.storage?.getItem(key) ?? null; } catch { return null; }
  }

  save(state: GameState): void { this.set(KEY, JSON.stringify(state)); }

  load(): GameState | null {
    try {
      let s = JSON.parse(this.get(KEY) ?? 'null') as Record<string, unknown> | null;
      while (s && (s.version as number) < SAVE_VERSION) {
        const step = MIGRATIONS[s.version as number];
        if (!step) return null;
        s = step(s);
      }
      return s && s.version === SAVE_VERSION ? (s as unknown as GameState) : null;
    } catch { return null; }
  }

  saveSnapshot(level: number, world: World): void { this.set(SNAP + level, JSON.stringify(world)); }
  loadSnapshot(level: number): World | null {
    try { return JSON.parse(this.get(SNAP + level) ?? 'null'); } catch { return null; }
  }

  clear(): void {
    this.memory.clear();
    if (!this.storage) return;
    const keys = Array.from({ length: this.storage.length }, (_, i) => this.storage!.key(i)!);
    for (const k of keys) if (k === KEY || k.startsWith(SNAP)) this.storage.removeItem(k);
  }
}
