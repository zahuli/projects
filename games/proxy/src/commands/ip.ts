import type { Command } from '../types';
import { net24 } from '../shell/network';
import { fail, ok } from './util';

export default {
  name: 'ip',
  async run(args, ctx) {
    if (!['a', 'addr', 'address'].includes(args[0])) return fail('Usage: ip a');
    const dev = ctx.host.hostname === 'laptop' ? 'wlan0' : 'eth0';
    const nets = ctx.host.ips.map((ip, i) =>
      `${i + 2}: ${dev}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP group default qlen 1000\n` +
      `    link/ether 3c:52:82:1a:${ip.split('.').slice(2).map((x) => (+x).toString(16).padStart(2, '0')).join(':')} brd ff:ff:ff:ff:ff:ff\n` +
      `    inet ${ip}/24 brd ${net24(ip)}.255 scope global dynamic ${dev}\n       valid_lft 85912sec preferred_lft 85912sec\n`);
    return ok(
      '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n' +
      '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n' + nets.join(''));
  },
} satisfies Command;
