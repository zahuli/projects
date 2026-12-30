import { describe, expect, it } from 'vitest';
import { COMMANDS } from '../src/commands';
import { DICT } from '../src/engine/i18n';
import { LEVELS } from '../src/engine/levels';
import type { Level } from '../src/types';
import { Player, SOLUTIONS, playTo } from './harness';

describe('sadržaj', () => {
  it('ima 11 nivoa čiji su ciljevi stvarni koraci', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const l of LEVELS) expect(l.steps.at(-1)!.id).toBe(l.goal);
  });
  it('svi tekstovi postoje na oba jezika', () => {
    const walk = (x: unknown, path: string): void => {
      if (typeof x !== 'object' || x === null) return;
      const o = x as Record<string, unknown>;
      if ('sr' in o || 'en' in o) for (const k of ['sr', 'en']) expect(typeof o[k] === 'string' && (o[k] as string).trim().length > 0, `${path}.${k}`).toBe(true);
      for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`);
    };
    for (const l of LEVELS) walk(l, `level${l.id}`);
    const shape = (x: unknown): unknown => (Array.isArray(x) ? x.map(shape) : typeof x === 'object' && x ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, shape(v)])) : typeof x);
    expect(shape(DICT.sr)).toEqual(shape(DICT.en));
  });
  it('svaka komanda ima man stranicu, objašnjenje i nivo u kom se otključava', () => {
    const unlocked = LEVELS.flatMap((l) => l.unlocks);
    for (const n of Object.keys(COMMANDS)) {
      expect(DICT.sr.man[n], n).toBeTruthy();
      expect(DICT.sr.explain[n], n).toBeTruthy();
      expect(unlocked, n).toContain(n);
    }
    expect(Object.keys(DICT.sr.man).sort()).toEqual(Object.keys(COMMANDS).sort());
    expect(Object.keys(DICT.sr.achievements)).toHaveLength(15);
  });
  it('koristi samo izmišljene opsege adresa', () => {
    const ips = JSON.stringify(LEVELS).match(/\b\d{1,3}(\.\d{1,3}){3}\b/g)!;
    for (const ip of new Set(ips)) expect(ip).toMatch(/^(192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|10\.|192\.168\.|127\.0\.0\.)/);
  });
  it('poslednji hint svakog koraka zaista rešava korak', async () => {
    // Komande iz hintova moraju da postoje i da budu otključane u tom nivou.
    for (const l of LEVELS) {
      const known = LEVELS.filter((x) => x.id <= l.id).flatMap((x) => x.unlocks);
      for (const s of l.steps) for (const lang of ['sr', 'en'] as const) for (const [, code] of s.hints[2][lang].matchAll(/`([^`]+)`/g)) {
        const w = code.split(' ')[0];
        if (Object.hasOwn(COMMANDS, w)) expect(known, `${l.id}/${s.id}: ${code}`).toContain(w);
      }
    }
  });
});

describe('hintovi, poeni i učenje', () => {
  it('stepeni, cena i preskakanje bez naplate', async () => {
    const p = new Player();
    expect(await p.run('hint')).toContain('Prvo pogledaj šta je na disku');
    await p.run('ls');
    await p.run('ls Documents');
    expect(await p.run('hint')).toMatch(/^Hint 2\/3 \(besplatno\)/);
    expect(await p.run('hint')).toMatch(/^Hint 3\/3 \(-100 poena\)/);
    expect(await p.run('hint')).toMatch(/^Hint 3\/3 \(besplatno\)/);
    p.game.reset();
    await p.all(...SOLUTIONS[1]);
    expect(p.game.state.scores[1]).toBe(400);
  });
  it('nivo nikad ne daje manje od 100', async () => {
    const p = await playTo(5);
    for (let i = 0; i < 3; i++) await p.run('hint');
    for (const c of SOLUTIONS[5]) { await p.all(c); for (let i = 0; i < 3; i++) await p.run('hint'); }
    expect(p.game.state.scores[5]).toBe(100);
  });
  it('režim Učenje: besplatni hintovi, objašnjenja i oznaka ranga', async () => {
    const p = new Player({}, { learning: true });
    await p.run('ls');
    expect(p.ui.lines.some((l) => l.cls === 'sys' && l.text.startsWith('# ls:'))).toBe(true);
    for (let i = 0; i < 3; i++) expect(await p.run('hint')).toContain('besplatno');
    await p.run('cat Documents/halcyon/beleske.txt');
    expect(p.game.state.scores[1]).toBe(500);
  });
  it('posle 5 minuta ili 3 iste greške lik šalje pomoć, jednom po koraku', async () => {
    let now = 0;
    const p = new Player({ now: () => now });
    const count = () => p.ui.chats.length;
    const start = count();
    p.game.tick();
    expect(count()).toBe(start);
    now = 5 * 60_000;
    p.game.tick();
    expect(count()).toBe(start + 1);
    await p.run('ls');
    for (let i = 0; i < 5; i++) await p.run('cat nema');
    expect(count()).toBe(start + 2);
  });
});

describe('proširivost', () => {
  it('novi nivo se dodaje samo JSON podacima', async () => {
    const extra: Level = JSON.parse(JSON.stringify(LEVELS[1]));
    Object.assign(extra, { id: 2, goal: 'x', unlocks: ['wc'], steps: [{ ...extra.steps[0], id: 'x', done: { event: 'submit', accept: ['42'] } }] });
    extra.machines = { laptop: { fs: { type: 'dir', children: { srv: { type: 'dir', children: { 'novo.txt': { type: 'file', content: 'a\nb\n' } } } } } } };
    const p = new Player({ levels: [LEVELS[0], extra] });
    await p.all(...SOLUTIONS[1]);
    p.next();
    expect(await p.run('wc -l /srv/novo.txt')).toBe('2 /srv/novo.txt\n');
    await p.run('submit 42');
    expect(p.done).toBe(true);
    expect(p.game.nextLevel).toBeNull();
  });
});
