import type { EndingId, Speaker, Text } from '../types';
import { Game, type GameUI, type PrintClass } from '../engine/game';
import { hintsUsed } from '../engine/hints';
import { safeStorage } from '../engine/save';
import { totalScore } from '../engine/score';
import { ChatPanel } from './chat';
import * as dialogs from './dialogs';
import { h } from './dom';
import { applySettings, loadSettings, type Settings } from './settings';
import { Terminal } from './terminal';

type Tab = 'terminal' | 'chat';

/** Povezuje igru sa ekranom: početni meni, raspored, statusnu traku i dijaloge. */
export class App implements GameUI, dialogs.Actions {
  settings: Settings = loadSettings();
  private game = new Game(this, { storage: safeStorage(), lang: this.settings.lang });
  private term = new Terminal(() => this.game);
  private chatPanel = new ChatPanel(() => this.game);
  private statusBar = h('header', { class: 'status' });
  private tabs = h('nav', { class: 'tabs' });
  private main = h('main', { class: 'game' }, this.statusBar, this.tabs, this.term.el, this.chatPanel.el);
  private tab: Tab = 'terminal';
  private unread = 0;
  private playing = false;
  private pendingEnding: EndingId | null = null;
  private doneTimer = 0;

  constructor(private root: HTMLElement) {
    applySettings(this.settings);
    document.addEventListener('click', (e) => this.pickCommand(e));
    document.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') this.pickCommand(e); });
    window.setInterval(() => { if (this.playing && !document.hidden && !dialogs.dialogOpen()) this.game.tick(); }, 10_000);
    const fit = () => {
      const v = window.visualViewport;
      if (v) document.documentElement.style.setProperty('--vh', `${v.height}px`);
      this.term.toEnd();
    };
    window.visualViewport?.addEventListener('resize', fit);
    fit();
    this.home();
    if (!this.settings.ethics) dialogs.ethics(this.game, this);
  }

  // ---- ekrani ----

  home(): void {
    this.playing = false;
    const g = this.game;
    const saved = g.store.load();
    const b = (label: string, act: () => void, cls = '') => h('button', { type: 'button', class: cls, onclick: act }, label);
    const level = saved && g.levels.find((l) => l.id === saved.level);
    this.root.replaceChildren(h('main', { class: 'home' },
      h('h1', {}, 'PROXY', h('span', { class: 'cursor', 'aria-hidden': 'true' })),
      h('p', { class: 'tagline' }, g.t('tagline')),
      h('div', { class: 'stack' },
        level && b(`${g.t('menu.continue')}: ${level.id}. ${level.title[g.lang]}`, () => this.play(), 'primary'),
        b(g.t('menu.new'), () => dialogs.newGame(g, this, !!saved), level ? '' : 'primary'),
        b(g.t('menu.settings'), () => dialogs.settings(g, this)),
        b(g.t('ethics.show'), () => dialogs.ethics(g, this)),
        b(this.settings.lang === 'sr' ? 'English' : 'Srpski', () => this.changeSettings({ lang: this.settings.lang === 'sr' ? 'en' : 'sr' }), 'plain')),
      g.store.failed && h('p', { class: 'warn' }, g.t('save.off'))));
  }
  private enter(): void {
    this.playing = true;
    this.root.replaceChildren(this.main);
    this.setTab('terminal');
    this.localize();
    this.term.focus();
  }
  play(): void {
    if (!this.game.resume()) { this.home(); return; }
    this.term.print(this.game.t('resumed'), 'sys');
    this.enter();
    if (this.game.state.levelComplete) this.showResult();
  }
  startNew(nick: string, learning: boolean): void {
    this.game.newGame(nick, learning);
    this.enter();
  }
  goLevel(id: number): void { this.game.startLevel(id); this.localize(); this.term.focus(); }
  resetLevel(): void { this.game.reset(); this.term.focus(); }
  erase(): void { this.term.abort(); this.game.store.clear(); this.home(); }

  changeSettings(patch: Partial<Settings>): void {
    Object.assign(this.settings, patch);
    applySettings(this.settings);
    if (patch.lang === undefined) return;
    this.game.lang = patch.lang;
    if (this.playing) { this.localize(); dialogs.menu(this.game, this); }
    else {
      const inDialog = dialogs.dialogOpen();
      this.home();
      if (inDialog) dialogs.settings(this.game, this);
    }
  }
  private localize(): void {
    this.term.localize();
    this.chatPanel.localize();
    this.changed();
  }

  // ---- statusna traka i kartice ----

  changed(): void {
    const g = this.game;
    const s = g.state;
    if (!s || !this.playing) return;
    const stat = (label: string, value: string | number) => h('span', { class: 'stat' }, h('span', { class: 'dim' }, label + ' '), String(value));
    this.statusBar.replaceChildren(
      h('div', { class: 'where' },
        h('strong', {}, `${g.t('level.n', { n: g.level.id })}: ${g.level.title[g.lang]}`),
        h('span', { class: 'goal', title: g.level.objective[g.lang] }, g.level.objective[g.lang].replaceAll('`', ''))),
      stat(g.t('status.score'), totalScore(s)), stat(g.t('status.hints'), hintsUsed(s)),
      s.levelComplete && h('button', { type: 'button', class: 'primary', onclick: () => this.showResult() }, g.nextLevel && !s.ending ? g.t('done.next') : g.t('done.title')) || '',
      h('button', { type: 'button', class: 'menu-button', onclick: () => dialogs.menu(g, this) }, g.t('menu')));
    this.renderTabs();
    this.term.refresh();
  }
  private renderTabs(): void {
    const g = this.game;
    const tab = (id: Tab, badge = 0) => h('button', { type: 'button', 'aria-pressed': String(this.tab === id), onclick: () => this.setTab(id) },
      g.t('tab.' + id), badge > 0 && h('span', { class: 'badge', 'aria-label': g.t('chat.unread', { n: badge }) }, String(badge)));
    this.tabs.replaceChildren(tab('terminal'), tab('chat', this.unread));
  }
  private setTab(id: Tab): void {
    this.tab = id;
    this.main.dataset.tab = id;
    if (id === 'chat') { this.unread = 0; this.chatPanel.toEnd(); } else { this.term.toEnd(); this.term.focus(); }
    this.renderTabs();
  }
  private pickCommand(e: Event): void {
    const el = (e.target as Element).closest?.<HTMLElement>('.cmd');
    if (!el?.dataset.cmd || !this.playing || window.getSelection()?.toString()) return;
    e.preventDefault();
    if (this.tab !== 'terminal') this.setTab('terminal');
    this.term.fill(el.dataset.cmd);
  }

  // ---- GameUI ----

  print(text: string, cls: PrintClass): void { this.term.print(text, cls); }
  clear(): void { this.term.clear(); }
  prompt(q: string, hidden: boolean): Promise<string> { return this.term.ask(q, hidden); }
  delay(ms: number): Promise<void> { return new Promise((r) => { window.setTimeout(r, ms); }); }
  chat(m: { from: Speaker; text: Text }): void {
    this.chatPanel.add(m);
    if (this.tab !== 'chat' && this.playing) { this.unread++; this.renderTabs(); }
  }
  typing(from: Speaker | null): void { this.chatPanel.typing(from); }
  chatIdle(): void {
    if (!this.pendingEnding) return;
    const id = this.pendingEnding;
    this.pendingEnding = null;
    // Tek pošto igrač stigne da pročita poslednju poruku.
    this.doneTimer = window.setTimeout(() => {
      this.root.classList.remove('dark');
      if (this.playing && this.game.state.ending === id) dialogs.ending(this.game, this, id);
    }, 2500);
  }
  levelStarted(): void {
    window.clearTimeout(this.doneTimer);
    this.pendingEnding = null;
    this.root.classList.remove('dark');
    this.term.abort();
    this.term.clear();
    this.chatPanel.localize();
    this.chatPanel.typing(null);
    // Baza od 40.000 redova se pravi unapred, da prvi upit odgovori odmah.
    window.setTimeout(() => this.game.warmUp(), 600);
    const { level } = this.game;
    const l = this.game.lang;
    this.term.print(`${this.game.t('act', { n: 'I'.repeat(level.act).replace('IIII', 'IV') })} · ${this.game.t('level.n', { n: level.id })}: ${level.title[l]}`, 'head');
    this.term.print(level.objective[l], 'sys');
  }
  levelDone(): void {
    this.doneTimer = window.setTimeout(() => { if (this.playing && this.game.state.levelComplete && !dialogs.dialogOpen()) dialogs.levelDone(this.game, this); }, 2200);
  }
  ending(id: EndingId): void {
    this.pendingEnding = id;
    if (id === 'bad') this.root.classList.add('dark');
    if (!this.game.state.pending.length) this.chatIdle();
  }
  achievement(): void { /* poruka je već u terminalu */ }
  private showResult(): void {
    const s = this.game.state;
    if (s.ending && this.game.level.endings) dialogs.ending(this.game, this, s.ending);
    else dialogs.levelDone(this.game, this);
  }
}
