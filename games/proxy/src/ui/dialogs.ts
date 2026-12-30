import type { EndingId } from '../types';
import type { Game } from '../engine/game';
import { RESERVED_NICKS } from '../engine/game';
import { ACHIEVEMENTS } from '../engine/achievements';
import { DICT } from '../engine/i18n';
import { rank, totalScore } from '../engine/score';
import { h, rich } from './dom';
import { FONT_MAX, FONT_MIN, type Settings } from './settings';

export interface Actions {
  settings: Settings;
  changeSettings(patch: Partial<Settings>): void;
  play(): void;
  startNew(nick: string, learning: boolean): void;
  goLevel(id: number): void;
  resetLevel(): void;
  erase(): void;
  home(): void;
}

let open: HTMLDialogElement | null = null;
export const dialogOpen = () => open !== null;

/** Prikazuje modalni dijalog; prethodni se zatvara. `modal` dijalog se ne zatvara tasterom Escape. */
export function show(cls: string, title: string, body: (Node | string)[], opts: { sticky?: boolean; onClose?: () => void } = {}): HTMLDialogElement {
  close();
  const d = h('dialog', { class: cls, 'aria-labelledby': 'dialog-title' }, h('h2', { id: 'dialog-title' }, title), ...body);
  if (opts.sticky) d.addEventListener('cancel', (e) => e.preventDefault());
  d.addEventListener('close', () => {
    d.remove();
    if (open === d) { open = null; opts.onClose?.(); }
  });
  document.body.append(d);
  open = d;
  d.showModal();
  d.scrollTop = 0; // fokus na dugme pri dnu ne sme da sakrije početak teksta
  return d;
}
export function close(): void { const d = open; open = null; d?.close(); }

const button = (label: string, onclick: () => void, cls = '') => h('button', { type: 'button', class: cls, onclick }, label);

export function ethics(g: Game, a: Actions): void {
  show('note', g.t('ethics.title'), [
    h('p', {}, g.t('ethics.text')),
    h('div', { class: 'actions' }, button(g.t('ethics.ok'), () => { a.changeSettings({ ethics: true }); close(); }, 'primary')),
  ], { sticky: !a.settings.ethics });
}

export function confirm(g: Game, text: string, yes: string, act: () => void, back: () => void): void {
  show('note', 'PROXY', [h('p', {}, text), h('div', { class: 'actions' }, button(yes, () => { close(); act(); }, 'danger'), button(g.t('cancel'), back))]);
}

export function newGame(g: Game, a: Actions, hasSave: boolean): void {
  const nick = h('input', { id: 'nick', type: 'text', value: 'ghost', maxlength: 16, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-describedby': 'nick-help' });
  const learning = h('input', { id: 'learning', type: 'checkbox' });
  const error = h('p', { class: 'error', role: 'alert' });
  const form = h('form', {}, 
    h('label', { for: 'nick' }, g.t('new.nick')), nick, h('p', { id: 'nick-help', class: 'help' }, g.t('new.nick.help')), error,
    h('div', { class: 'check' }, learning, h('label', { for: 'learning' }, g.t('set.learning'))), h('p', { class: 'help' }, g.t('set.learning.help')),
    hasSave && h('p', { class: 'warn' }, g.t('new.overwrite')),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'primary' }, g.t('new.start')), button(g.t('cancel'), close)));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = nick.value.trim();
    if (!/^[a-z][a-z0-9_-]{0,15}$/.test(n)) error.textContent = g.t('new.nick.bad');
    else if (RESERVED_NICKS.includes(n)) error.textContent = g.t('new.nick.taken');
    else { close(); a.startNew(n, learning.checked); return; }
    nick.focus();
  });
  show('new', g.t('menu.new'), [form]);
}

function settingsBlock(g: Game, a: Actions): HTMLElement {
  const s = a.settings;
  const lang = h('select', { id: 'lang', onchange: (e: Event) => a.changeSettings({ lang: (e.target as HTMLSelectElement).value as 'sr' | 'en' }) },
    h('option', { value: 'sr', selected: s.lang === 'sr' }, 'Srpski'), h('option', { value: 'en', selected: s.lang === 'en' }, 'English'));
  const size = h('output', { for: 'font' }, `${s.font}px`);
  const font = h('input', { id: 'font', type: 'range', min: FONT_MIN, max: FONT_MAX, step: 1, value: s.font, oninput: (e: Event) => {
    const v = +(e.target as HTMLInputElement).value;
    size.textContent = `${v}px`;
    a.changeSettings({ font: v });
  } });
  const check = (id: string, label: string, on: boolean, f: (v: boolean) => void) => h('div', { class: 'check' },
    h('input', { id, type: 'checkbox', checked: on, onchange: (e: Event) => f((e.target as HTMLInputElement).checked) }), h('label', { for: id }, label));
  return h('div', { class: 'settings' },
    h('div', { class: 'row' }, h('label', { for: 'lang' }, g.t('set.language')), lang),
    h('div', { class: 'row' }, h('label', { for: 'font' }, g.t('set.font')), font, size),
    check('contrast', g.t('set.contrast'), s.contrast, (v) => a.changeSettings({ contrast: v })),
    g.state && check('learn', g.t('set.learning'), g.state.learning, (v) => g.setLearning(v)),
    g.state && h('p', { class: 'help' }, g.t('set.learning.help')));
}

export function settings(g: Game, a: Actions): void {
  show('settings-dialog', g.t('menu.settings'), [settingsBlock(g, a), h('div', { class: 'actions' }, button(g.t('close'), close, 'primary'))]);
}

export function levels(g: Game, a: Actions, back: () => void): void {
  const s = g.state;
  const items = g.levels.filter((l) => s.scores[l.id] !== undefined || l.id === s.maxLevel).map((l) => {
    const pts = s.scores[l.id];
    const go = () => confirm(g, g.t('confirm.replay', { n: l.id }), g.t('yes.replay'), () => a.goLevel(l.id), back);
    return h('li', {}, h('button', { type: 'button', onclick: go }, h('span', {}, `${l.id}. ${l.title[g.lang]}`), h('span', { class: 'dim' }, pts === undefined ? g.t('levels.current') : String(pts))));
  });
  show('levels', g.t('menu.levels'), [
    Object.keys(s.scores).length ? '' : h('p', { class: 'help' }, g.t('levels.empty')),
    h('ul', { class: 'list' }, ...items), h('div', { class: 'actions' }, button(g.t('close'), back)),
  ]);
}

export function achievements(g: Game, back: () => void): void {
  const got = new Set(g.state?.achievements);
  show('achievements', `${g.t('menu.achievements')} ${got.size}/${ACHIEVEMENTS.length}`, [
    h('ul', { class: 'list' }, ...ACHIEVEMENTS.map((id) => {
      const [name, how] = DICT[g.lang].achievements[id];
      return h('li', { class: got.has(id) ? 'got' : 'locked' }, h('strong', {}, `${got.has(id) ? '★' : '☆'} ${name}`), h('span', { class: 'dim' }, how));
    })), h('div', { class: 'actions' }, button(g.t('close'), back)),
  ]);
}

/** Meni unutar igre. */
export function menu(g: Game, a: Actions): void {
  const back = () => menu(g, a);
  show('menu', g.t('menu'), [
    h('div', { class: 'stack' },
      button(g.t('menu.back'), close, 'primary'),
      button(g.t('menu.levels'), () => levels(g, a, back)),
      button(g.t('menu.achievements'), () => achievements(g, back)),
      button(g.t('menu.reset'), () => confirm(g, g.t('confirm.reset', { n: g.state.level }), g.t('yes.reset'), a.resetLevel, back)),
      button(g.t('ethics.show'), () => ethics(g, a)),
      button(g.t('end.menu'), () => { close(); a.home(); })),
    settingsBlock(g, a),
    h('div', { class: 'actions' }, button(g.t('menu.erase'), () => confirm(g, g.t('confirm.erase'), g.t('yes.erase'), a.erase, back), 'danger')),
  ]);
}

const lesson = (g: Game) => (['did', 'real', 'defend'] as const).flatMap((k) => [h('h3', {}, g.t('done.' + k)), h('p', {}, rich(g.level.lesson[k][g.lang], false))]);

export function levelDone(g: Game, a: Actions): void {
  const next = g.nextLevel;
  show('done', g.t('done.title'), [
    h('p', { class: 'points' }, `${g.t('level.n', { n: g.state.level })}: ${g.level.title[g.lang]}. ${g.t('done.points', { points: g.state.scores[g.state.level] })}`),
    ...lesson(g),
    h('div', { class: 'actions' }, next && button(g.t('done.next'), () => { close(); a.goLevel(next.id); }, 'primary'), button(g.t('done.stay'), close)) as HTMLElement,
  ]);
}

export function ending(g: Game, a: Actions, id: EndingId): void {
  const e = g.level.endings![id];
  const next = g.nextLevel;
  show(`ending ${id}`, e.title[g.lang], [
    h('p', {}, e.text[g.lang]),
    h('dl', {}, h('dt', {}, g.t('end.score')), h('dd', {}, String(totalScore(g.state))), h('dt', {}, g.t('end.rank')), h('dd', {}, g.t('rank.' + rank(g.state))),
      h('dt', {}, g.t('menu.achievements')), h('dd', {}, `${g.state.achievements.length}/${ACHIEVEMENTS.length}`)),
    ...lesson(g),
    h('div', { class: 'actions' },
      next && button(g.t('done.next'), () => { close(); a.goLevel(next.id); }, 'primary'),
      button(g.t('end.replay', { n: g.state.level }), () => { close(); a.goLevel(g.state.level); }, next ? '' : 'primary'),
      button(g.t('end.menu'), () => { close(); a.home(); }), button(g.t('done.stay'), close)),
  ]);
}
