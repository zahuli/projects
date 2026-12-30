import type { Command } from '../types';
import { machineAt, resolve } from '../shell/network';
import { fail, options } from './util';

export default {
  name: 'ping',
  async run(args, ctx) {
    const o = options('ping', args, '', 'c');
    if (o.error) return o.error;
    const host = o.rest[0];
    if (!host) return fail('ping: usage error: Destination address required');
    const n = o.values.c === undefined ? 4 : Number(o.values.c);
    if (!Number.isInteger(n) || n < 1) return fail(`ping: invalid argument: '${o.values.c}'`);
    const count = Math.min(n, 20);
    const ip = resolve(ctx.game.state.world, ctx.host, host);
    if (!ip) return fail(`ping: ${host}: Name or service not known`, 2);
    const m = machineAt(ctx.game.state.world, ctx.host, ip);
    const head = `PING ${host} (${ip}) 56(84) bytes of data.\n`;
    const time = (count - 1) * 1001;
    if (!m) return { out: `${head}\n--- ${host} ping statistics ---\n${count} packets transmitted, 0 received, 100% packet loss, time ${time}ms\n`, code: 1 };
    const base = parseFloat(m.latency ?? '0.0001') * 1000;
    const times = Array.from({ length: count }, (_, i) => base * (1 + ((i * 7) % 5) / 20));
    const f = (x: number) => x.toFixed(x < 10 ? 2 : 1);
    const avg = times.reduce((a, b) => a + b, 0) / count;
    return {
      out: head + times.map((t, i) => `64 bytes from ${ip}: icmp_seq=${i + 1} ttl=64 time=${f(t)} ms\n`).join('') +
        `\n--- ${host} ping statistics ---\n${count} packets transmitted, ${count} received, 0% packet loss, time ${time}ms\n` +
        `rtt min/avg/max = ${f(Math.min(...times))}/${f(avg)}/${f(Math.max(...times))} ms\n`,
      code: 0,
    };
  },
} satisfies Command;
