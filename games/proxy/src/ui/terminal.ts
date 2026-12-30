import type { Game, PrintClass } from '../engine/game';
import { complete } from '../shell/completion';
import { Interrupt } from '../shell/shell';
import { h, rich } from './dom';

const MAX_LINES = 1000;
const MAX_BLOCKS = 400;

interface Question { text: string; hidden: boolean; resolve(v: string): void; reject(e: Error): void }

/** Prikaz terminala: izlaz, pravo polje za unos, istorija, Tab i pomoćni tasteri. */
export class Terminal {
  readonly el: HTMLElement;
  private out = h('div', { class: 'out', role: 'log', 'aria-live': 'polite' });
  private ps1 = h('label', { class: 'ps1', for: 'cli' });
  private input = h('input', { id: 'cli', type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'send' });
  private form = h('form', { class: 'line' }, this.ps1, this.input);
  private scroll = h('div', { class: 'scroll' }, this.out, this.form);
  private keys = h('div', { class: 'keys', role: 'toolbar' });
  private question: Question | null = null;
  private busy = false;
  private at: number | null = null;
  private draft = '';

  constructor(private game: () => Game) {
    this.el = h('section', { class: 'terminal' }, this.scroll, this.keys);
    this.form.addEventListener('submit', (e) => { e.preventDefault(); void this.submit(); });
    this.input.addEventListener('keydown', (e) => this.key(e));
    this.scroll.addEventListener('click', (e) => {
      if (window.getSelection()?.toString() || (e.target as Element).closest('.cmd')) return;
      this.focus();
    });
    this.longPress();
  }

  /** Tekst koji zavisi od jezika. */
  localize(): void {
    const g = this.game();
    this.out.setAttribute('aria-label', g.t('output.label'));
    this.keys.setAttribute('aria-label', g.t('keys.label'));
    const key = (label: string, act: () => void, name = label) => h('button', {
      type: 'button', 'aria-label': name,
      onpointerdown: (e: Event) => e.preventDefault(), // unos zadržava fokus, pa tastatura ostaje otvorena
      onclick: () => { act(); this.focus(); },
    }, label);
    const insert = (c: string) => key(c, () => this.insert(c));
    this.keys.replaceChildren(
      key('Tab', () => this.tab()), key('↑', () => this.recall(-1), g.t('key.up')), key('↓', () => this.recall(1), g.t('key.down')),
      insert('|'), insert('-'), insert('/'), insert('~'), key('^C', () => this.interrupt(), 'Ctrl+C'));
    this.refresh();
  }

  refresh(): void {
    const g = this.game();
    const q = this.question;
    this.ps1.textContent = q ? q.text : g.state ? g.prompt() + ' ' : '';
    this.ps1.classList.toggle('ask', !!q);
    this.input.classList.toggle('secret', !!q?.hidden);
    this.input.setAttribute('aria-label', g.t(q?.hidden ? 'input.hidden' : 'input.label'));
    this.form.classList.toggle('busy', this.busy && !q);
  }

  focus(): void { this.input.focus({ preventScroll: true }); }

  print(text: string, cls: PrintClass | 'echo' | 'head'): void {
    if (!text) return;
    let body = text.replace(/\n$/, '');
    const total = body.split('\n').length;
    if (total > MAX_LINES) {
      const g = this.game();
      this.append(g.t('trimmed', { n: total - MAX_LINES }), 'sys');
      body = body.split('\n').slice(-MAX_LINES).join('\n');
    }
    this.append(cls === 'sys' || cls === 'ok' || cls === 'head' || /^Hint \d/.test(body) ? rich(body) : body, cls);
  }
  private append(body: string | Node, cls: string): void {
    const el = h('div', { class: cls }, body);
    this.out.append(el);
    if (typeof body === 'string' && body.startsWith('+-')) this.fitTable(el, body);
    while (this.out.childElementCount > MAX_BLOCKS) this.out.firstElementChild!.remove();
    this.toEnd();
  }
  /** Na uskom ekranu smanjuje slova SQL tabele ako tako može da stane bez preloma. */
  private fitTable(el: HTMLElement, text: string): void {
    const size = parseFloat(getComputedStyle(el).fontSize);
    const fit = Math.floor((el.clientWidth / (text.indexOf('\n') * 0.6)) * 10) / 10;
    if (fit < size && fit >= 11) el.style.fontSize = `${fit}px`;
  }
  toEnd(): void { this.scroll.scrollTop = this.scroll.scrollHeight; }
  clear(): void { this.out.replaceChildren(); }

  private echo(value: string): void {
    this.out.append(h('div', { class: 'echo' }, h('span', { class: this.question ? 'ask' : 'ps1' }, this.ps1.textContent ?? ''),
      value && !this.question ? h('span', { class: 'cmd', 'data-cmd': value }, value) : value));
    this.toEnd();
  }

  private async submit(): Promise<void> {
    const value = this.input.value;
    this.at = null;
    const q = this.question;
    if (q) {
      this.echo(q.hidden ? '' : value);
      this.input.value = '';
      this.question = null;
      this.refresh();
      q.resolve(value);
      return;
    }
    if (this.busy) return;
    this.echo(value);
    this.input.value = '';
    this.busy = true;
    this.refresh();
    try { await this.game().run(value); }
    catch (e) {
      console.error(e);
      this.print('proxy-sh: internal error', 'err');
    }
    this.busy = false;
    this.refresh();
    this.toEnd();
    if (document.activeElement === document.body) this.focus();
  }

  ask(text: string, hidden: boolean): Promise<string> {
    return new Promise((resolve, reject) => {
      this.question = { text, hidden, resolve, reject };
      this.refresh();
      this.toEnd();
    });
  }

  /** Prekida komandu koja čeka unos (Ctrl+C ili promena nivoa). */
  abort(): void {
    const q = this.question;
    this.question = null;
    this.input.value = '';
    q?.reject(new Interrupt());
    this.refresh();
  }
  private interrupt(): void {
    if (this.busy && !this.question) return;
    this.echo((this.question?.hidden ? '' : this.input.value) + '^C');
    this.abort();
  }

  /** Ubacuje komandu iz izlaza, hinta ili četa. */
  fill(cmd: string): void {
    if (this.question?.hidden) return;
    this.input.value = cmd;
    this.focus();
    this.input.setSelectionRange(cmd.length, cmd.length);
    this.toEnd();
  }
  private insert(c: string): void {
    const { selectionStart: a, selectionEnd: b, value } = this.input;
    this.input.setRangeText(c, a ?? value.length, b ?? value.length, 'end');
  }

  private recall(step: number): void {
    if (this.question?.hidden) return;
    const list = this.game().state.history;
    if (this.at === null) {
      if (step > 0) return;
      this.draft = this.input.value;
      this.at = list.length;
    }
    this.at = Math.max(0, this.at + step);
    if (this.at >= list.length) { this.at = null; this.fill(this.draft); } else this.fill(list[this.at]);
  }

  private tab(): void {
    if (this.question || this.busy) return;
    const pos = this.input.selectionStart ?? this.input.value.length;
    const rest = this.input.value.slice(pos);
    const c = complete(this.game(), this.input.value.slice(0, pos));
    this.input.value = c.line + rest;
    this.input.setSelectionRange(c.line.length, c.line.length);
    if (c.options.length) {
      this.echo(this.input.value);
      this.print(c.options.join('  '), 'out');
    }
  }

  private key(e: KeyboardEvent): void {
    const ctrl = e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); this.recall(e.key === 'ArrowUp' ? -1 : 1); }
    // Prazan red pušta Tab da premesti fokus, da tastatura ne ostane zarobljena u terminalu.
    else if (e.key === 'Tab' && !e.shiftKey && this.input.value) { e.preventDefault(); this.tab(); }
    else if (ctrl && e.key.toLowerCase() === 'l') { e.preventDefault(); this.clear(); }
    else if (ctrl && e.key.toLowerCase() === 'c' && !window.getSelection()?.toString() && this.input.selectionStart === this.input.selectionEnd) { e.preventDefault(); this.interrupt(); }
  }

  /** Dug pritisak na poznatu komandu bilo gde u izlazu ubacuje je u unos. */
  private longPress(): void {
    let timer = 0;
    let start = [0, 0];
    const stop = () => window.clearTimeout(timer);
    this.out.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      start = [e.clientX, e.clientY];
      stop();
      timer = window.setTimeout(() => {
        const cmd = (e.target as Element).closest<HTMLElement>('.cmd')?.dataset.cmd ?? this.wordAt(e.clientX, e.clientY);
        if (!cmd) return;
        window.getSelection()?.removeAllRanges();
        this.fill(cmd);
      }, 450);
    });
    this.out.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10) stop(); });
    for (const n of ['pointerup', 'pointercancel']) this.out.addEventListener(n, stop);
  }
  private wordAt(x: number, y: number): string | null {
    const doc = document as Document & { caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null };
    const pos = doc.caretPositionFromPoint?.(x, y);
    const range = pos ? null : document.caretRangeFromPoint?.(x, y);
    const node = pos?.offsetNode ?? range?.startContainer;
    const at = pos?.offset ?? range?.startOffset ?? 0;
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const text = node.textContent ?? '';
    const word = /[\w-]*$/.exec(text.slice(0, at))![0] + /^[\w-]*/.exec(text.slice(at))![0];
    return this.game().isUnlocked(word) ? word + ' ' : null;
  }
}
