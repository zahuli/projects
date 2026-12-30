import type { Game } from '../engine/game';
import { openFs } from './shell';

export function levenshtein(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** Najbliža otključana komanda na rastojanju 1 ili 2. */
export function closest(name: string, commands: string[]): string | null {
  let best: string | null = null;
  let dist = 3;
  for (const c of commands) {
    const d = levenshtein(name, c);
    if (d < dist && d < Math.max(name.length, c.length)) { best = c; dist = d; }
  }
  return best;
}

export interface Completion { line: string; options: string[] }

/** Dopunjava poslednju reč reda: prva reč je komanda, ostale su putanje. */
export function complete(game: Game, line: string): Completion {
  const word = /(?:[^\s|;&>\\]|\\.)*$/.exec(line)![0];
  const head = line.slice(0, line.length - word.length);
  const isCommand = !head.trim() || /(\||;|&&)\s*$/.test(head);
  let options: string[];
  let base = '';
  if (isCommand && !word.includes('/')) {
    options = game.unlockedCommands().filter((c) => c.startsWith(word)).map((c) => c + ' ');
  } else {
    const slash = word.lastIndexOf('/');
    base = word.slice(0, slash + 1);
    const part = word.slice(slash + 1);
    const fs = openFs(game, game.session);
    try {
      options = fs.list(base.replace(/^~(?=\/)/, fs.home).replace(/\\(.)/g, '$1') || '.')
        .filter(([n]) => n.startsWith(part) && (part.startsWith('.') || !n.startsWith('.')))
        .map(([n, node]) => n.replace(/([\s'"|;&])/g, '\\$1') + (node.type === 'dir' ? '/' : ' '));
    } catch { options = []; }
  }
  if (!options.length) return { line, options: [] };
  let common = options[0];
  for (const o of options) while (!o.startsWith(common)) common = common.slice(0, -1);
  return { line: head + base + common, options: options.length > 1 ? options.map((o) => o.trim()) : [] };
}
