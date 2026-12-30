import type { Lang, LoginRecord } from '../types';
import type { Cell, Database } from '../shell/sql';
import { rng } from './rng';
import { fromIso, sqlTime, syslogTime } from './time';

export const ANA_DEVICE = 'a7f3-22c1';
const WAREHOUSE: [string, string] = ['44.8536', '20.3912'];
const HOUR = 36e5;

/** 168 tačaka, svaki sat u :41, od 3. do 9. novembra. */
function anaTrack(): [number, string, string][] {
  const r = rng(1102);
  const near = (lat: number, lon: number): [string, string] =>
    [(lat + (r.next() - 0.5) * 0.0006).toFixed(4), (lon + (r.next() - 0.5) * 0.0006).toFixed(4)];
  const start = fromIso('2026-11-03T00:41:00');
  return Array.from({ length: 168 }, (_, i) => {
    const ts = start + i * HOUR;
    const day = Math.floor(i / 24) + 3;
    const h = i % 24;
    const weekend = day === 7 || day === 8;
    let p: [string, string];
    if (day === 9 && h >= 21) p = WAREHOUSE;
    else if (day === 9 && h >= 19) p = near(44.8245, 20.4631);
    else if (day === 5 && h >= 18 && h <= 21) p = near(44.8245, 20.4631);
    else if (!weekend && h >= 9 && h <= 17) p = near(44.8125, 20.4612);
    else if (weekend && h >= 11 && h <= 14) p = near(44.7872, 20.4008);
    else p = near(44.8003, 20.4785);
    return [ts, ...p];
  });
}

const FIRST = ['Milan', 'Jovana', 'Petar', 'Ivana', 'Nikola', 'Marija', 'Stefan', 'Teodora', 'Luka', 'Milica', 'Vuk', 'Sara', 'Uroš', 'Jelena', 'Filip', 'Katarina', 'Ognjen', 'Sofija', 'Đorđe', 'Tamara', 'Ana', 'Goran', 'Dunja', 'Relja'];
const LAST = ['Petrović', 'Jovanović', 'Marković', 'Nikolić', 'Stojanović', 'Pavlović', 'Ristić', 'Simić', 'Tomić', 'Popović', 'Savić', 'Kostić', 'Živković', 'Đurić', 'Lukić', 'Matić', 'Babić', 'Vasić', 'Filipović', 'Gajić'];
const MODELS = ['Nova X2', 'Nova X3 Lite', 'Orbis 7', 'Orbis 8 Pro', 'Tessa M1', 'Kite 5G', 'Kite Mini'];
const APPS = ['VremeDanas', 'BaterijaPlus', 'LampaPro', 'KompasLite', 'RadarKiše', 'BrziSkener', 'TrkaDnevnik'];

function requestRows(lang: Lang): Cell[][] {
  const r = rng(27);
  const reasons = lang === 'sr'
    ? ['provera kvaliteta uzorka', 'zahtev klijenta', 'duplirani uređaj', 'test izveštaja', 'reklamacija klijenta']
    : ['sample quality check', 'client request', 'duplicate device', 'report test', 'client complaint'];
  const who = ['m.savic', 'd.ilic', 'reporting', 'k.tosic'];
  const ids = halcyonDevices().slice(0, 200);
  return Array.from({ length: 30 }, (_, i): Cell[] => {
    const id = i + 1;
    if (id === 27) {
      const reason = lang === 'sr' ? 'novinarka - prioritet, javljati Ops timu' : 'journalist - priority, report to Ops team';
      return [27, 'v.lazic', ANA_DEVICE, reason, '2026-10-28'];
    }
    const day = id < 27 ? 1 + i : 28 + (id - 27);
    return [id, r.pick(who), String(r.pick(ids)[0]), r.pick(reasons), `2026-10-${String(day).padStart(2, '0')}`];
  });
}

let devicesCache: Cell[][] | null = null;
function halcyonDevices(): Cell[][] {
  if (devicesCache) return devicesCache;
  const r = rng(1200);
  const seen = new Set([ANA_DEVICE]);
  const rows: Cell[][] = [];
  while (rows.length < 1200) {
    if (rows.length === 743) {
      rows.push([ANA_DEVICE, 'Ana Kovač', 'Nova X2', 'VremeDanas']);
      continue;
    }
    const id = `${r.hex(4)}-${r.hex(4)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push([id, `${r.pick(FIRST)} ${r.pick(LAST)}`, r.pick(MODELS), r.pick(APPS)]);
  }
  return (devicesCache = rows);
}

let trackingCache: Cell[][] | null = null;
function tracking(): Cell[][] {
  if (trackingCache) return trackingCache;
  const r = rng(40000);
  const ids = halcyonDevices().map((d) => String(d[0])).filter((d) => d !== ANA_DEVICE);
  const start = fromIso('2026-11-03T00:00:00');
  const rows: [number, string, string, string][] = anaTrack().map(([ts, lat, lon]) => [ts, ANA_DEVICE, lat, lon]);
  while (rows.length < 40000) {
    rows.push([start + r.int(0, 167 * 60 + 40) * 60000, r.pick(ids), (44.7 + r.next() * 0.2).toFixed(4), (20.3 + r.next() * 0.25).toFixed(4)]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  return (trackingCache = rows.map(([ts, id, lat, lon], i) => [i + 1, id, sqlTime(ts), lat, lon]));
}

function clients(): Cell[][] {
  const names = ['Veltrona Media', 'Ordelis Group', 'Kvadrant Oglasi', 'Mirelta Retail', 'Suntra Osiguranje', 'Pellavio Digital', 'Brenik Nekretnine', 'Ostrovia Research', 'Talveno Mobility', 'Grenalda Finance', 'Zorvik Security', 'Lumetra Ads'];
  const r = rng(12);
  return names.map((n, i) => [i + 1, n, r.int(18, 240) * 1000]);
}

const dbCache: Partial<Record<string, Database>> = {};
export function database(name: string, lang: Lang): Database {
  if (name !== 'halcyon') throw new Error(`unknown database generator: ${name}`);
  const c = (...cols: [string, string][]) => cols.map(([n, type]) => ({ name: n, type }));
  return (dbCache[lang] ??= {
    name: 'halcyon_prod',
    tables: {
      clients: { columns: c(['id', 'int'], ['name', 'varchar(80)'], ['contract_value_eur', 'int']), rows: clients() },
      devices: { columns: c(['device_id', 'char(9)'], ['owner_name', 'varchar(80)'], ['phone_model', 'varchar(40)'], ['source_app', 'varchar(40)']), rows: halcyonDevices() },
      requests: { columns: c(['id', 'int'], ['requested_by', 'varchar(40)'], ['device_id', 'char(9)'], ['reason', 'varchar(120)'], ['created_at', 'date']), rows: requestRows(lang) },
      tracking: { columns: c(['id', 'int'], ['device_id', 'char(9)'], ['ts', 'datetime'], ['lat', 'decimal(7,4)'], ['lon', 'decimal(7,4)']), rows: tracking() },
    },
  });
}

/** Izvod koji je V. dao Ani: prvih 500 redova tabele tracking. */
function izvod(): string {
  return 'device_id,ts,lat,lon\n' + tracking().slice(0, 500).map((r) => r.slice(1).join(',')).join('\n') + '\n';
}

/** ~400 redova sshd loga; igračeve prijave i Echove provere zavise od vremena u igri. */
function authlog(clock: number, logins: LoginRecord[]): string {
  const r = rng(511);
  const start = fromIso('2026-11-10T00:12:00');
  const end = fromIso('2026-11-12T20:58:00');
  const rows: [number, string][] = [];
  const add = (ts: number, pid: number, text: string) => rows.push([ts, `${syslogTime(ts)} halcyon-app sshd[${pid}]: ${text}`]);
  const at = () => start + Math.floor(r.next() * (end - start));
  const pidAt = (ts: number) => 9000 + Math.floor(((ts - start) / (end - start)) * 11400);
  const noiseIp = () => `203.0.113.${r.pick([7, 12, 19, 88, 91, 134, 177, 201, 233])}`;
  for (let i = 0; i < 300; i++) {
    const ts = at();
    add(ts, pidAt(ts), `Failed password for invalid user admin from ${noiseIp()} port ${r.int(32768, 60999)} ssh2`);
  }
  for (let i = 0; i < 74; i++) {
    const ts = at();
    add(ts, pidAt(ts), `Connection closed by invalid user admin ${noiseIp()} port ${r.int(32768, 60999)} [preauth]`);
  }
  for (let i = 0; i < 12; i++) {
    const ts = at();
    add(ts, pidAt(ts), `Accepted password for v.lazic from 192.0.2.10 port ${r.int(50000, 59999)} ssh2`);
  }
  const echo = (ts: number, pid: number, port: number) => add(ts, pid, `Accepted publickey for d.ilic from 198.51.100.77 port ${port} ssh2`);
  for (let i = 0; i < 11; i++) {
    const ts = at();
    echo(ts, pidAt(ts), r.int(50000, 59999));
  }
  logins.forEach((l, i) => add(l.ts, 20431 + i * 37, `Accepted password for ${l.user} from ${l.ip} port ${51522 + i * 6} ssh2`));
  if (logins.length) {
    const t = logins[0].ts;
    echo(t + 19e3, 20440, 50096);
    echo(t + 33e3, 20449, 50104);
    echo(t + 47e3, 20460, 50112);
  }
  return rows.filter(([ts]) => ts <= clock).sort((a, b) => a[0] - b[0]).map(([, s]) => s).join('\n') + '\n';
}

export function generate(name: string, clock: number, logins: LoginRecord[]): string {
  if (name === 'izvod') return izvod();
  if (name === 'authlog') return authlog(clock, logins);
  throw new Error(`unknown file generator: ${name}`);
}
