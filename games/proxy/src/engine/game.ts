import type { ChatMsg, EndingId, FileNode, GameEvent, GameState, Lang, Level, Machine, Session, Speaker, Text } from '../types';
import { COMMANDS } from '../commands';
import { Interrupt, execLine, execScript } from '../shell/shell';
import type { FsEnv } from '../shell/vfs';
import { checkAchievements } from './achievements';
import { EventBus } from './events';
import { judgeDelivery, logsDestroyed } from './evidence';
import { database, generate } from './generators';
import { nextHint, type HintResult } from './hints';
import { DICT, pick, t } from './i18n';
import { LevelRunner } from './level-runner';
import { LEVELS, applyLevel, emptyWorld, levelById, personalize } from './levels';
import { SAVE_VERSION, SaveStore } from './save';
import { levelScore } from './score';
import { toIso } from './time';

export type PrintClass = 'out' | 'err' | 'sys' | 'ok';
export interface GameUI {
  print(text: string, cls: PrintClass): void;
  clear(): void;
  prompt(question: string, hidden: boolean): Promise<string>;
  delay(ms: number): Promise<void>;
  chat(msg: { from: Speaker; text: Text }): void;
  typing(from: Speaker | null): void;
  chatIdle(): void;
  levelStarted(): void;
  levelDone(): void;
  ending(id: EndingId): void;
  achievement(id: string): void;
  changed(): void;
}
export interface GameOptions {
  storage?: Storage | null;
  lang?: Lang;
  levels?: Level[];
  /** Bez čekanja između poruka u četu, za testove. */
  instant?: boolean;
  now?: () => number;
}

const IDLE_MS = 5 * 60_000;
const CRON_MS = 5 * 60_000;
export const RESERVED_NICKS = ['root', 'ana', 'marko', 'reporting', 'echo', 'bash', 'predaja', 'admin'];

export class Game {
  state!: GameState;
  level!: Level;
  lang: Lang;
  readonly levels: Level[];
  readonly store: SaveStore;
  readonly env: FsEnv;
  private runner!: LevelRunner;
  private bus = new EventBus();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastProgress = 0;
  private lastError = '';
  private errorStreak = 0;
  private nudged = new Set<string>();
  private now: () => number;

  constructor(readonly ui: GameUI, private opt: GameOptions = {}) {
    this.lang = opt.lang ?? 'sr';
    this.levels = opt.levels ?? LEVELS;
    this.store = new SaveStore(opt.storage ?? null);
    this.now = opt.now ?? (() => Date.now());
    this.env = {
      content: (f: FileNode) => (f.gen ? generate(f.gen, this.state.world.clock, this.state.world.logins) : pick(f.content, this.lang)),
      now: () => toIso(this.state.world.clock),
    };
  }

  // ---- početak, nastavak i nivoi ----

  newGame(nick: string, learning: boolean): void {
    this.stopChat();
    this.store.clear();
    this.state = {
      version: SAVE_VERSION, nick, learning, usedLearning: learning, level: 0, maxLevel: 0, world: emptyWorld(),
      done: [], partial: [], levelComplete: false, hintUse: {}, scores: {}, ending: null, endingsSeen: [],
      achievements: [], chat: [], pending: [], chatAt: {}, history: [], manRead: [],
    };
    this.startLevel(this.levels[0].id);
  }

  /** Učitava sačuvanu igru; poruke koje su čekale isporučuje odmah. */
  resume(): boolean {
    const s = this.store.load();
    if (!s || !this.levels.some((l) => l.id === s.level)) return false;
    this.stopChat();
    this.state = s;
    s.chat.push(...s.pending.splice(0).map(({ from, text }) => ({ from, text })));
    this.bind();
    this.ui.levelStarted();
    return true;
  }

  private bind(): void {
    this.level = personalize(levelById(this.state.level, this.levels), this.state.nick);
    this.runner = new LevelRunner(this.state, this.level, (f) => this.env.content(f));
    this.lastProgress = this.now();
    this.lastError = '';
    this.errorStreak = 0;
    this.nudged.clear();
    this.bus.drain();
  }

  startLevel(id: number): void {
    const s = this.state;
    const snap = id <= s.maxLevel ? this.store.loadSnapshot(id) : null;
    s.level = id;
    s.done = [];
    s.partial = [];
    s.levelComplete = false;
    this.bind();
    if (snap) {
      s.world = snap;
      s.chat.length = Math.min(s.chat.length, s.chatAt[id] ?? s.chat.length);
      s.pending = [];
    } else {
      applyLevel(s.world, this.level);
      s.maxLevel = Math.max(s.maxLevel, id);
      this.store.saveSnapshot(id, s.world);
    }
    if (this.level.endings) {
      // Log koji je igrač sam uništio ranije ne sme da završi finale čim počne.
      s.ending = null;
      s.world.flags.logsGone = logsDestroyed(s);
    }
    this.stopChat();
    // Šta nije stiglo iz prethodnog nivoa isporučuje se odmah, da uvod ide po redu.
    s.chat.push(...s.pending.splice(0).map(({ from, text }) => ({ from, text })));
    s.chatAt[id] = s.chat.length;
    this.ui.levelStarted();
    this.say(this.level.intro);
    this.finishSteps(this.runner.process([]), true);
    this.save();
    this.ui.changed();
  }

  reset(): void { this.startLevel(this.state.level); }
  get nextLevel(): Level | null { return this.levels.find((l) => l.id > this.state.level) ?? null; }
  warmUp(): void {
    for (const m of Object.values(this.state.world.machines)) if (m.db) database(m.db, this.lang);
    if (this.isUnlocked('ssh')) generate('izvod', 0, []);
  }
  setLearning(on: boolean): void {
    this.state.learning = on;
    this.state.usedLearning ||= on;
    this.save();
    this.ui.changed();
  }

  // ---- komande ----

  get session(): Session { return this.state.world.sessions.at(-1)!; }
  get machine(): Machine { return this.state.world.machines[this.session.host]; }
  prompt(): string {
    const { host, user, cwd } = this.session;
    const home = this.state.world.machines[host].users[user]?.home;
    const path = home && (cwd === home || cwd.startsWith(home + '/')) ? '~' + cwd.slice(home.length) : cwd;
    return `${user}@${host}:${path}${user === 'root' ? '#' : '$'}`;
  }
  isUnlocked(name: string): boolean { return this.state.world.unlocked.includes(name); }
  unlockedCommands(): string[] { return this.state.world.unlocked.filter((c) => Object.hasOwn(COMMANDS, c)).sort(); }

  async run(line: string): Promise<void> {
    if (!line.trim()) return;
    const h = this.state.history;
    h.push(line);
    if (h.length > 500) h.shift();
    try { await execLine(this, line, { session: this.session }); }
    catch (e) {
      if (!(e instanceof Interrupt)) throw e;
    }
    this.settle();
  }

  emit(e: GameEvent): void { this.bus.emit(e); }
  sys(text: string, cls: PrintClass = 'sys'): void { this.ui.print(text.endsWith('\n') ? text : text + '\n', cls); }
  t(key: string, params?: Record<string, string | number>): string { return t(this.lang, key, params); }

  /** Obrađuje skupljene događaje. Zove se posle svake komande i svakog SQL upita. */
  settle(): void {
    const events = this.bus.drain();
    const s = this.state;
    for (const e of events) {
      if (e.type === 'fileRead') {
        const key = `${e.host}:${e.path}`;
        if (!s.world.read.includes(key)) s.world.read.push(key);
      }
      if (e.type === 'script' && e.text.includes('198.51.100.77/collect')) s.world.flags.ranEchoTool = true;
      if (e.type === 'output') this.discover(e.text);
    }
    if (this.level.endings && !s.ending) this.checkEnding(events);
    if (!s.levelComplete) this.finishSteps(this.runner.process(events));
    if (!s.levelComplete) this.countErrors(events);
    this.explain(events);
    for (const a of checkAchievements(s, events)) {
      s.achievements.push(a);
      this.sys(this.t('achievement', { name: DICT[this.lang].achievements[a][0] }), 'ok');
      this.ui.achievement(a);
    }
    this.save();
    this.ui.changed();
  }

  private finishSteps(steps: { onDone?: Level['steps'][number]['onDone'] }[], silent = false): void {
    const s = this.state;
    const apply = (list: typeof steps, chat: boolean) => {
      for (const { onDone } of list) {
        if (onDone?.chat && chat) this.say(onDone.chat);
        for (const n of onDone?.notes ?? []) this.addNote(n);
        for (const u of onDone?.unlock ?? []) if (!s.world.unlocked.includes(u)) s.world.unlocked.push(u);
      }
    };
    apply(steps, !silent);
    if (steps.length) {
      this.lastProgress = this.now();
      this.errorStreak = 0;
    }
    if (!this.runner.goalReached || s.levelComplete) return;
    const rest = this.level.steps.filter((x) => !s.done.includes(x.id));
    s.done.push(...rest.map((x) => x.id));
    apply(rest, false);
    s.levelComplete = true;
    s.scores[s.level] = levelScore(s, s.level);
    if (s.ending) {
      // Zaostale poruke ne smeju da razvuku završnu scenu.
      s.pending.forEach((m) => { m.delayMs = 150; });
      this.say(this.level.endings![s.ending].chat);
      this.ui.ending(s.ending);
    } else {
      this.say(this.level.outro ?? []);
      this.sys(this.t('level.done', { n: s.level, points: s.scores[s.level] }), 'ok');
      this.ui.levelDone();
    }
  }

  private checkEnding(events: GameEvent[]): void {
    const s = this.state;
    let end: EndingId | null = null;
    if (events.some((e) => e.type === 'script' && e.text.includes('198.51.100.77/wipe')) || (logsDestroyed(s) && !s.world.flags.logsGone)) end = 'bad';
    for (const e of events) {
      if (end || e.type !== 'delivery' || (e.host !== 'peric-drop' && e.host !== 'marko-blog')) continue;
      end = judgeDelivery(e.files, e.host);
      if (!end && e.host === 'peric-drop') this.sys(this.t('delivery.useless'));
    }
    if (!end) return;
    s.ending = end;
    if (!s.endingsSeen.includes(end)) s.endingsSeen.push(end);
  }

  // ---- beleške, hintovi, objašnjenja ----

  addNote(note: Text): void {
    if (this.state.world.notes.some((n) => n.sr === note.sr)) return;
    this.state.world.notes.push(note);
    this.sys(this.t('note.added', { note: note[this.lang] }));
  }
  private discover(text: string): void {
    for (const l of this.levels) {
      if (l.id > this.state.level) break;
      for (const d of l.discoveries ?? []) if (text.includes(d.match)) this.addNote(d.note);
    }
  }
  hint(): HintResult | null { return this.state.levelComplete ? null : nextHint(this.state, this.runner); }

  private explain(events: GameEvent[]): void {
    if (!this.state.learning) return;
    const seen = new Set<string>();
    for (const e of events) {
      if (e.type !== 'command' || e.code !== 0 || seen.has(e.name)) continue;
      seen.add(e.name);
      const text = DICT[this.lang].explain[e.name];
      if (text) this.sys(`# ${e.name}: ${text}`);
    }
  }

  private countErrors(events: GameEvent[]): void {
    let any = false;
    for (const e of events) {
      if (e.type !== 'error') continue;
      any = true;
      this.errorStreak = e.text === this.lastError ? this.errorStreak + 1 : 1;
      this.lastError = e.text;
      if (this.errorStreak === 3) this.nudge();
    }
    if (!any && events.some((e) => e.type === 'command')) this.errorStreak = 0;
  }
  /** Zove ga interfejs dok je stranica vidljiva. */
  tick(): void {
    if (this.state.levelComplete || this.now() - this.lastProgress < IDLE_MS) return;
    this.lastProgress = this.now();
    this.nudge();
  }
  private nudge(): void {
    const step = this.runner.current();
    if (!step || this.nudged.has(step.id)) return;
    this.nudged.add(step.id);
    this.say([step.nudge]);
  }

  // ---- vreme i cron ----

  async advance(seconds: number): Promise<void> {
    const w = this.state.world;
    const end = w.clock + seconds * 1000;
    for (let at = (Math.floor(w.clock / CRON_MS) + 1) * CRON_MS; at <= end; at += CRON_MS) {
      w.clock = at;
      for (const m of Object.values(w.machines)) {
        for (const job of m.crontab ?? []) {
          if (job.schedule !== '*/5 * * * *') continue;
          const node = this.fileOn(m, job.command);
          if (!node) continue;
          await execScript(this, this.env.content(node), { host: m.hostname, user: job.user, cwd: m.users[job.user]?.home ?? '/' });
          this.sys(this.t('cron.ran', { job: job.command }));
        }
      }
    }
    w.clock = end;
  }
  private fileOn(m: Machine, path: string): FileNode | null {
    let n: Machine['fs'] | FileNode | undefined = m.fs;
    for (const p of path.split('/').filter(Boolean)) n = n?.type === 'dir' ? n.children[p] : undefined;
    return n?.type === 'file' ? n : null;
  }

  // ---- čet ----

  say(msgs: ChatMsg[]): void {
    const w = this.state.world;
    const note = w.notes.at(-1) ?? { sr: '', en: '' };
    for (const m of msgs) {
      if (m.ifFlag && !w.flags[m.ifFlag]) continue;
      const text = { sr: m.text.sr.replace('{{note}}', note.sr), en: m.text.en.replace('{{note}}', note.en) };
      this.state.pending.push({ from: m.from, text, delayMs: m.delayMs });
    }
    this.pump();
  }
  private pump(): void {
    if (this.timer) return;
    const next = this.state.pending[0];
    if (!next) {
      this.ui.typing(null);
      this.ui.chatIdle();
      return;
    }
    const deliver = () => {
      this.timer = null;
      this.state.pending.shift();
      const msg = { from: next.from, text: next.text };
      this.state.chat.push(msg);
      this.ui.chat(msg);
      this.pump();
    };
    if (this.opt.instant) { deliver(); return; }
    const wait = next.delayMs ?? 700 + Math.min(1800, next.text[this.lang].length * 14);
    this.ui.typing(next.from === 'Sistem' || wait > 5000 ? null : next.from);
    this.timer = setTimeout(() => { deliver(); this.save(); }, wait);
  }
  private stopChat(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  save(): void { this.store.save(this.state); }
}
