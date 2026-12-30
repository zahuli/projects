import type { HttpRoute, Machine, Service, World } from '../types';

const isPrivate = (ip: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
export const isIp = (s: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split('.').every((n) => +n <= 255);
export const net24 = (ip: string) => ip.split('.').slice(0, 3).join('.');
export const lastOctet = (ip: string) => +ip.split('.')[3];

/** Ime ili adresa u IP. Lokalna imena važe samo u istoj mreži. */
export function resolve(world: World, from: Machine, name: string): string | null {
  const n = name.toLowerCase();
  if (isIp(n)) return n;
  if (n === 'localhost' || n === from.hostname) return from.ips[0];
  if (world.domains[n]) return world.domains[n].a;
  const m = world.machines[n];
  return m && m.ips.some((ip) => reachable(from, ip)) ? m.ips[0] : null;
}

/** Privatne adrese se vide samo iz iste /24 mreže, javne odasvud. */
export function reachable(from: Machine, ip: string): boolean {
  if (from.ips.includes(ip)) return true;
  return !isPrivate(ip) || from.ips.some((own) => net24(own) === net24(ip));
}

export function machineAt(world: World, from: Machine, ip: string): Machine | null {
  if (!reachable(from, ip)) return null;
  return Object.values(world.machines).find((m) => m.ips.includes(ip)) ?? null;
}

export function service(m: Machine, port: number): Service | undefined {
  return m.services.find((s) => s.port === port);
}

export interface HttpResult { route: HttpRoute; service: Service; machine: Machine; path: string; host: string }

export function httpGet(world: World, from: Machine, url: string): HttpResult | { error: string; code: number } {
  const m = /^(?:(https?):\/\/)?([^/:?#]+)(?::(\d+))?([^?#]*)/i.exec(url);
  if (!m) return { error: 'curl: (3) URL using bad/illegal format or missing URL', code: 3 };
  const [, scheme = 'http', host, portText, rawPath] = m;
  const port = portText ? +portText : scheme.toLowerCase() === 'https' ? 443 : 80;
  const ip = resolve(world, from, host);
  if (!ip) return { error: `curl: (6) Could not resolve host: ${host}`, code: 6 };
  const machine = machineAt(world, from, ip);
  if (!machine) return { error: `curl: (28) Failed to connect to ${host} port ${port}: Connection timed out`, code: 28 };
  const svc = service(machine, port);
  if (!svc) return { error: `curl: (7) Failed to connect to ${host} port ${port}: Connection refused`, code: 7 };
  if (!svc.http) return { error: 'curl: (1) Received HTTP/0.9 when not allowed', code: 1 };
  const path = rawPath || '/';
  const routes = svc.vhosts?.[host.toLowerCase()] ?? svc.http;
  const page = (status: number, title: string): HttpRoute => ({
    status,
    body: `<html>\n<head><title>${title}</title></head>\n<body>\n<center><h1>${title}</h1></center>\n<hr><center>${svc.version.split(' ')[0]}</center>\n</body>\n</html>\n`,
  });
  let route = Object.hasOwn(routes, path) ? routes[path] : undefined;
  if (!route && Object.hasOwn(routes, path + '/')) {
    route = page(301, '301 Moved Permanently');
    route.headers = { Location: `http://${host}${path}/` };
    route.body = (route.body as string).replace('</body>', `<p>Location: ${path}/</p>\n</body>`);
  }
  return { route: route ?? page(404, '404 Not Found'), service: svc, machine, path, host: host.toLowerCase() };
}
