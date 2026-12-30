import type { GameState, Text } from '../types';
import type { LevelRunner } from './level-runner';

export const HINT_COST = [0, 50, 100] as const;
export interface HintResult { text: Text; stage: number; cost: number }

/** Sledeći stepen hinta za prvi nezavršen korak. Isti stepen se naplaćuje samo jednom. */
export function nextHint(state: GameState, runner: LevelRunner): HintResult | null {
  const step = runner.current();
  if (!step) return null;
  const used = ((state.hintUse[state.level] ??= {})[step.id] ??= { stage: 0, cost: 0 });
  if (used.stage >= 3) return { text: step.hints[2], stage: 3, cost: 0 };
  let stage = used.stage + 1;
  let free = false;
  if (stage === 1 && runner.hint1Done(step)) { stage = 2; free = true; }
  const cost = state.learning || free ? 0 : HINT_COST[stage - 1];
  used.stage = stage;
  used.cost += cost;
  return { text: step.hints[stage - 1], stage, cost };
}

/** Vraćanje nivoa kreće hintove ispočetka, ali već plaćeno ostaje plaćeno. */
export function hintsUsed(state: GameState, level = state.level): number {
  return Object.values(state.hintUse[level] ?? {}).reduce((n, h) => n + h.stage, 0);
}
