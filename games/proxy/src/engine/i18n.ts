import type { Content, Lang, Text } from '../types';
import sr from '../content/i18n/sr.json';
import en from '../content/i18n/en.json';

export interface ManPage { short: string; usage: string[]; options: [string, string][]; examples: string[]; reality: string }
export interface Dictionary {
  ui: Record<string, string>;
  man: Record<string, ManPage>;
  explain: Record<string, string>;
  achievements: Record<string, [string, string]>;
}
export const DICT = { sr, en } as unknown as Record<Lang, Dictionary>;

export function t(lang: Lang, key: string, params: Record<string, string | number> = {}): string {
  const s = DICT[lang].ui[key];
  if (s === undefined) throw new Error(`missing i18n key: ${key}`);
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}
export const pick = (c: Content | Text, lang: Lang): string => (typeof c === 'string' ? c : c[lang]);
