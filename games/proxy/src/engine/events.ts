import type { GameEvent } from '../types';

/** Red događaja: komande ih šalju, a obrađuju se tek kad je izlaz već na ekranu. */
export class EventBus {
  private queue: GameEvent[] = [];
  emit(e: GameEvent): void { this.queue.push(e); }
  drain(): GameEvent[] {
    const q = this.queue;
    this.queue = [];
    return q;
  }
}
