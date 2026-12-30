import type { Command, Machine, Service } from '../types';
import { isIp, lastOctet, machineAt, net24, reachable, resolve } from '../shell/network';
import { fail, ok, options } from './util';

function report(m: Machine, ip: string, self: boolean): string {
  return `Nmap scan report for ${m.hostname} (${ip})\nHost is up${self || !m.latency ? '.' : ` (${m.latency}s latency).`}\n`;
}

function portTable(m: Machine, versions: boolean, only: number[] | null): string {
  const rows: [string, string, string, string][] = [];
  const add = (port: number, s?: Service) => rows.push([`${port}/tcp`, s ? 'open' : 'closed', s?.name ?? 'unknown', s?.version ?? '']);
  if (only) only.forEach((p) => add(p, m.services.find((s) => s.port === p)));
  else m.services.slice().sort((a, b) => a.port - b.port).forEach((s) => add(s.port, s));
  if (!rows.length) return `All 1000 scanned ports on ${m.hostname} are in ignored states.\nNot shown: 1000 closed tcp ports (conn-refused)\n`;
  const w0 = Math.max(4, ...rows.map((r) => r[0].length)), w2 = Math.max(7, ...rows.map((r) => r[2].length));
  const w1 = Math.max(5, ...rows.map((r) => r[1].length));
  const fmt = (r: string[]) => `${r[0].padEnd(w0)} ${r[1].padEnd(w1)} ${versions ? `${r[2].padEnd(w2)} ${r[3]}` : r[2]}`.trimEnd() + '\n';
  return (only ? '' : `Not shown: ${1000 - rows.length} closed tcp ports (conn-refused)\n`) + fmt(['PORT', 'STATE', 'SERVICE', 'VERSION']) + rows.map(fmt).join('');
}

export default {
  name: 'nmap',
  async run(args, ctx) {
    const o = options('nmap', args, '', 'p', ['-sn', '-sV']);
    if (o.error) return o.error;
    if (!o.rest.length) return fail('Nmap 7.94 ( https://nmap.org )\nUsage: nmap [Scan Type(s)] [Options] {target specification}');
    const versions = o.flags.has('sV');
    const discover = o.flags.has('sn');
    let ports: number[] | null = null;
    if (o.values.p !== undefined) {
      ports = o.values.p.split(',').map(Number);
      if (ports.some((p) => !Number.isInteger(p) || p < 1 || p > 65535)) return fail('Your port specifications are illegal. Example of proper form: "-p 22,80"');
    }
    const world = ctx.game.state.world;
    let out = 'Starting Nmap 7.94 ( https://nmap.org )\n';
    let err = '';
    let total = 0;
    const up: [Machine, string][] = [];
    for (const target of o.rest) {
      const [name, bits] = target.split('/');
      if (bits !== undefined) {
        if (bits !== '24' || !isIp(name)) return fail('nmap: only /24 networks are supported in this simulation');
        total += 256;
        for (const m of Object.values(world.machines)) for (const ip of m.ips) if (net24(ip) === net24(name) && reachable(ctx.host, ip)) up.push([m, ip]);
      } else {
        const ip = resolve(world, ctx.host, name);
        if (!ip) { err += `Failed to resolve "${name}".\n`; continue; }
        total++;
        const m = machineAt(world, ctx.host, ip);
        if (m) up.push([m, ip]);
      }
    }
    if (err && !total) return fail(err + 'WARNING: No targets were specified, so 0 hosts scanned.', 1, out);
    await ctx.delay(discover ? 600 : 800);
    up.sort((a, b) => (net24(a[1]) === net24(b[1]) ? lastOctet(a[1]) - lastOctet(b[1]) : a[1] < b[1] ? -1 : 1));
    out += up.map(([m, ip]) => report(m, ip, m === ctx.host) + (discover ? '' : portTable(m, versions, ports) + '\n')).join('');
    for (const [m] of up) ctx.emit({ type: 'scan', host: m.hostname, versions });
    if (!up.length) out += 'Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn\n';
    if (versions && up.length) out += 'Service detection performed. Please report any incorrect results at https://nmap.org/submit/ .\n';
    const secs = total >= 256 ? (discover ? '2.41' : '18.73') : versions ? '6.52' : '0.31';
    out += `Nmap done: ${total} IP address${total === 1 ? '' : 'es'} (${up.length} host${up.length === 1 ? '' : 's'} up) scanned in ${secs} seconds\n`;
    return err ? fail(err, 1, out) : ok(out);
  },
} satisfies Command;
