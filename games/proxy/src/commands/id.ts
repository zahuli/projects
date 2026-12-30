import type { Command } from '../types';
import { fail, ok } from './util';

export default {
  name: 'id',
  async run(args, ctx) {
    const name = args[0] ?? ctx.user;
    const u = Object.hasOwn(ctx.host.users, name) ? ctx.host.users[name] : undefined;
    if (!u) return fail(`id: '${name}': no such user`);
    const gid = (g: string) => ctx.host.users[g]?.uid ?? ({ sudo: 27, adm: 4 } as Record<string, number>)[g] ?? 1000;
    const groups = u.groups.length ? u.groups : [name];
    return ok(`uid=${u.uid}(${name}) gid=${gid(groups[0])}(${groups[0]}) groups=${groups.map((g) => `${gid(g)}(${g})`).join(',')}\n`);
  },
} satisfies Command;
