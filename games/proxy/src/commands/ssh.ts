import type { Command } from '../types';
import { syslogTime } from '../engine/time';
import { fail, ok, options, sourceIp, sshLogin } from './util';

export default {
  name: 'ssh',
  async run(args, ctx) {
    const o = options('ssh', args, '', 'p');
    if (o.error) return o.error;
    if (!o.rest.length) return fail('usage: ssh [-p port] user@host', 255);
    if (o.values.p && o.values.p !== '22') return fail(`ssh: connect to host ${o.rest[0].split('@').pop()} port ${o.values.p}: Connection refused`, 255);
    if (o.rest.length > 1) return fail('ssh: running remote commands is not supported in this simulation', 255);
    if (ctx.script || !ctx.tty) return fail('Pseudo-terminal will not be allocated because stdin is not a terminal.', 255);
    const a = await sshLogin(ctx, o.rest[0]);
    if ('error' in a) return a.error;
    const { machine, user } = a;
    const world = ctx.game.state.world;
    world.sessions.push({ host: machine.hostname, user, cwd: machine.users[user].home });
    return ok(`Welcome to ${machine.os.includes('Ubuntu') ? 'Ubuntu 22.04.3 LTS' : 'Linux'} (${machine.os.split(' ').slice(0, 1)} ${machine.os.split(' ')[2]} x86_64)\n\nLast login: ${syslogTime(world.clock)} from ${sourceIp(ctx.host)}\n`);
  },
} satisfies Command;
