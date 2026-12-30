import { expect, it } from 'vitest';
import { DB_PW, GOOD, SOLUTIONS, playTo } from './harness';

it('komande odgovaraju za manje od 50 ms', async () => {
  const slow: string[] = [];
  const time = async (p: Awaited<ReturnType<typeof playTo>>, c: string | [string, ...string[]]) => {
    // Upiti nemaju posledica, pa se meri najbolji od tri pokušaja; tako opterećen računar ne obara test.
    let ms = Infinity;
    for (let i = 0; i < (Array.isArray(c) && c[0].includes('SELECT') ? 3 : 1); i++) {
      const t = performance.now();
      await p.all(c);
      ms = Math.min(ms, performance.now() - t);
    }
    if (process.env.TIMING) console.log(ms.toFixed(1), c);
    if (ms > 50) slow.push(`${Array.isArray(c) ? c[0] : c}: ${ms.toFixed(0)} ms`);
  };
  for (const n of [5, 8, 9, 10]) {
    const p = await playTo(n);
    p.game.warmUp();
    for (const c of SOLUTIONS[n]) await time(p, c);
  }
  const p = await playTo(11);
  for (const c of GOOD) await time(p, c);
  for (const sql of ['SELECT * FROM tracking', 'SELECT * FROM tracking ORDER BY lat DESC'])
    await time(p, [`mysql -h 203.0.113.50 -u reporting -p -e "${sql}" halcyon_prod`, DB_PW]);
  expect(slow).toEqual([]);
});
