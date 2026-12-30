import type { GameEvent, GameState } from '../types';
import { hintsUsed } from './hints';
import { DICT } from './i18n';

export const ACHIEVEMENTS = Object.keys(DICT.sr.achievements);

const BACKUP = '/mnt/ana-backup/';
const BACKUP_FILES = [
  'Documents/clanci/gradski-budzet.txt', 'Documents/clanci/zagadjenje-reke.txt', 'Documents/halcyon/beleske.txt',
  'Documents/recepti.txt', 'Pictures/bobi_ada.jpg', 'Pictures/more_2022.jpg', '.bash_history',
  '.proxy/procitaj.txt', '.proxy/peric.asc',
];

/** Vraća tek osvojena dostignuća. Brojači se čuvaju u stanju sveta. */
export function checkAchievements(s: GameState, events: GameEvent[]): string[] {
  const w = s.world;
  const count = (k: string) => (w.counters[k] = (w.counters[k] ?? 0) + 1);
  const got = new Set<string>();
  for (const e of events) {
    if (e.type === 'command') {
      if (e.name === 'nmap' && s.level === 4) count('nmap4');
      if (e.name === 'rm' && s.level === 11) count('rm11');
      if (e.name === 'uniq' && e.line.split('|').length >= 4) got.add('pipeline');
      if (e.name === 'whois' && e.code === 0) w.flags['whois:' + e.args[0]?.toLowerCase()] = true;
    }
    if (e.type === 'login' && e.service === 'mail' && e.firstTry && !w.flags.mailFailed) got.add('good-dog');
    if (e.type === 'error' && e.text.startsWith('Login failed')) w.flags.mailFailed = true;
    if (e.type === 'http' && e.host === 'echo-host' && e.path === '/alat.sh') w.flags.sawEchoTool = true;
    if (e.type === 'sql' && e.table === 'requests' && /^\s*select/i.test(e.sql)) got.add('who-ordered');
  }
  if (BACKUP_FILES.every((f) => w.read.includes('laptop:' + BACKUP + f))) got.add('archaeologist');
  if (s.level === 4 && s.levelComplete && w.counters.nmap4 === 1) got.add('one-command');
  if (w.flags.ranEchoTool) got.add('strangers-script');
  if (w.flags.sawEchoTool && !w.flags.ranEchoTool && s.level === 5 && s.levelComplete) got.add('read-first');
  if (w.flags['whois:hub9-coworking.co'] && w.flags['whois:hub9.example']) got.add('domain-check');
  if (s.manRead.length >= 10) got.add('manual');
  if (w.read.includes('laptop:/mnt/ana-backup/.proxy/procitaj.txt') && s.level < 11) got.add('curious');
  if (s.ending) {
    if (s.ending !== 'bad' && !w.counters.rm11) got.add('no-traces');
    if (s.ending === 'good') got.add('custodian');
    if (s.endingsSeen.length === 3) got.add('three-truths');
    if (Object.keys(s.scores).every((l) => hintsUsed(s, +l) === 0)) got.add('clean-work');
  }
  if (s.levelComplete && s.level === 1) got.add('first-step');
  return [...got].filter((a) => !s.achievements.includes(a));
}
