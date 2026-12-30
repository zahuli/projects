import type { Speaker, Text } from '../types';
import type { Game } from '../engine/game';
import { h, rich } from './dom';

/** Čet panel. Poruke su dvojezične, pa se pri promeni jezika ponovo iscrtavaju. */
export class ChatPanel {
  readonly el: HTMLElement;
  private title = h('h2');
  private list = h('div', { class: 'messages', role: 'log', 'aria-live': 'polite', tabindex: 0 });
  private status = h('p', { class: 'typing' });
  private last: Speaker | null = null;

  constructor(private game: () => Game) {
    this.el = h('section', { class: 'chat' }, this.title, this.list, this.status);
  }
  localize(): void {
    this.title.textContent = this.game().t('tab.chat');
    this.list.setAttribute('aria-label', this.game().t('tab.chat'));
    this.list.replaceChildren();
    this.last = null;
    for (const m of this.game().state?.chat ?? []) this.add(m);
  }
  add(m: { from: Speaker; text: Text }): void {
    const g = this.game();
    this.list.append(h('div', { class: `msg ${m.from}` },
      m.from !== this.last && m.from !== 'Sistem' && h('span', { class: 'who' }, g.t('speaker.' + m.from)),
      h('p', {}, rich(m.text[g.lang]))));
    this.last = m.from;
    this.toEnd();
  }
  toEnd(): void { this.list.scrollTop = this.list.scrollHeight; }
  typing(from: Speaker | null): void {
    const g = this.game();
    this.status.textContent = from ? g.t('chat.typing', { name: g.t('speaker.' + from) }) : '';
  }
}
