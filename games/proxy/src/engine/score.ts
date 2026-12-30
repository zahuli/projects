import type { EndingId, GameState } from '../types';
import { hintsUsed } from './hints';

export const ENDING_POINTS: Record<EndingId, number> = { good: 500, grey: 0, bad: -500 };

export function levelScore(state: GameState, level: number): number {
  const cost = Object.values(state.hintUse[level] ?? {}).reduce((n, h) => n + h.cost, 0);
  return Math.max(100, 500 - cost) + (hintsUsed(state, level) === 0 ? 200 : 0);
}
export function totalScore(state: GameState): number {
  const sum = Object.values(state.scores).reduce((a, b) => a + b, 0);
  return Math.max(0, sum + (state.ending ? ENDING_POINTS[state.ending] : 0));
}
export function rank(state: GameState): string {
  if (state.learning || state.usedLearning) return 'learning';
  const p = totalScore(state);
  return p >= 7000 ? 'lead' : p >= 5000 ? 'senior' : p >= 2500 ? 'junior' : 'kiddie';
}
