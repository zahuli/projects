/** Vreme u igri je broj milisekundi bez vremenske zone. */
export const fromIso = (iso: string) => Date.parse(iso.length === 10 ? iso + 'T00:00:00Z' : iso.replace(' ', 'T').replace(/Z?$/, 'Z'));
export const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 19);
export const sqlTime = (ms: number) => toIso(ms).replace('T', ' ');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'Nov 12 21:04:11' kao u syslogu. */
export function syslogTime(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${toIso(ms).slice(11)}`;
}
/** Datum u ls -l: vreme za poslednjih šest meseci, inače godina. */
export function lsTime(ms: number, now: number): string {
  const d = new Date(ms);
  const tail = Math.abs(now - ms) > 182 * 864e5 ? ` ${d.getUTCFullYear()}` : toIso(ms).slice(11, 16);
  return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${tail}`;
}
