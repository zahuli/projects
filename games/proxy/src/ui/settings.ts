import type { Lang } from '../types';
import { safeStorage } from '../engine/save';

export interface Settings { lang: Lang; font: number; contrast: boolean; ethics: boolean }
const KEY = 'proxy.settings';
const DEFAULTS: Settings = { lang: 'sr', font: 15, contrast: false, ethics: false };
export const FONT_MIN = 14;
export const FONT_MAX = 22;

export function loadSettings(): Settings {
  try {
    const s = { ...DEFAULTS, ...JSON.parse(safeStorage()?.getItem(KEY) ?? '{}') } as Settings;
    s.lang = s.lang === 'en' ? 'en' : 'sr';
    s.font = Math.min(FONT_MAX, Math.max(FONT_MIN, Number(s.font) || DEFAULTS.font));
    return s;
  } catch { return { ...DEFAULTS }; }
}
export function applySettings(s: Settings): void {
  try { safeStorage()?.setItem(KEY, JSON.stringify(s)); } catch { /* bez čuvanja */ }
  const root = document.documentElement;
  root.lang = s.lang === 'sr' ? 'sr-Latn' : 'en';
  root.style.setProperty('--font', `${s.font}px`);
  root.classList.toggle('contrast', s.contrast);
}
