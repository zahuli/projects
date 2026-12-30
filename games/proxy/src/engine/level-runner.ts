import type { Condition, FileNode, GameEvent, GameState, Level, Step } from '../types';
import { fold } from '../shell/sql';
import { PREDICATES } from './evidence';

const list = (x: string | string[] | undefined) => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
export const foldAnswer = (s: string) => fold(s).replace(/\s+/g, ' ').trim();

type Leaf = Exclude<Condition, { any: Condition[] } | { all: Condition[] } | { event: 'custom' }>;

function matches(c: Leaf, e: GameEvent): boolean {
  switch (c.event) {
    case 'command':
      return e.type === 'command' && e.name === c.name && (c.anyCode || e.code === 0) && (!c.host || e.host === c.host)
        && list(c.argIncludes).every((a) => e.args.some((x) => x.includes(a))) && (!c.lineIncludes || e.line.includes(c.lineIncludes));
    case 'fileRead': return e.type === 'fileRead' && e.host === c.host && e.path === c.path;
    case 'outputIncludes': return e.type === 'output' && e.text.includes(c.text) && (!c.cmd || e.names.includes(c.cmd));
    case 'login': return e.type === 'login' && e.host === c.host && e.user === c.user && (!c.service || e.service === c.service);
    case 'submit': return e.type === 'submit' && c.accept.some((a) => foldAnswer(a) === foldAnswer(e.answer));
    case 'sql':
      return e.type === 'sql' && (!c.tableIncludes || e.table.includes(c.tableIncludes))
        && (c.textIncludes === undefined || list(c.textIncludes).some((x) => fold(e.sql).replace(/\s+/g, ' ').includes(fold(x))));
    case 'scan': return e.type === 'scan' && e.host === c.host && (!c.versions || e.versions);
    case 'http': return e.type === 'http' && e.host === c.host && (!c.path || e.path === c.path);
    case 'script': return e.type === 'script' && e.text.includes(c.textIncludes);
  }
}

/** Prati korake nivoa. Delimično ispunjeni uslovi se pamte u state.partial. */
export class LevelRunner {
  constructor(private state: GameState, private level: Level, private content: (f: FileNode) => string) {}

  private met(c: Condition, key: string, e: GameEvent | null): boolean {
    if ('any' in c) return c.any.map((x, i) => this.met(x, `${key}.${i}`, e)).some(Boolean);
    if ('all' in c) return c.all.map((x, i) => this.met(x, `${key}.${i}`, e)).every(Boolean);
    if (this.state.partial.includes(key)) return true;
    const ok = c.event === 'custom' ? PREDICATES[c.id](this.state, this.content) : e !== null && matches(c, e);
    if (ok) this.state.partial.push(key);
    return ok;
  }

  current(): Step | null {
    return this.level.steps.find((s) => !this.state.done.includes(s.id)) ?? null;
  }

  hint1Done(step: Step): boolean { return this.state.partial.includes(`${step.id}#hint1`); }

  /** Obrađuje događaje i vraća korake koji su upravo završeni. */
  process(events: GameEvent[]): Step[] {
    const finished: Step[] = [];
    for (const e of [...events, null]) {
      for (const step of this.level.steps) {
        if (this.state.done.includes(step.id)) continue;
        if (step.hint1Done && this.met(step.hint1Done, `${step.id}#hint1.c`, e) && !this.hint1Done(step)) this.state.partial.push(`${step.id}#hint1`);
        if (this.met(step.done, step.id, e)) {
          this.state.done.push(step.id);
          finished.push(step);
        }
      }
    }
    return finished;
  }

  get goalReached(): boolean { return this.state.done.includes(this.level.goal); }
}
