import { createHash } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { sha256 } from '../src/shell/sha256';
import { parse } from '../src/shell/tokenizer';
import { complete } from '../src/shell/completion';
import { DB_PW, Player, playTo } from './harness';

describe('sha256', () => {
  it('daje isto što i node:crypto', () => {
    for (const s of ['', 'abc', 'č'.repeat(55), 'x'.repeat(64), 'y'.repeat(1000)]) expect(sha256(s)).toBe(createHash('sha256').update(s).digest('hex'));
  });
});

describe('parser', () => {
  it('deli navodnike, cevi i preusmeravanja', () => {
    const [a, b] = parse(`grep "a | b" f 2>/dev/null | awk '{print $1, $2}' >> out && ls ; `);
    expect(a.commands.map((c) => c.words.map((w) => w.text))).toEqual([['grep', 'a | b', 'f'], ['awk', '{print $1, $2}']]);
    expect(a.commands[0].errNull).toBe(true);
    expect(a.commands[1].out).toMatchObject({ append: true, word: { text: 'out' } });
    expect(b.op).toBe('&&');
  });
  for (const s of ['echo $HOME', 'echo $(ls)', 'ls || pwd', 'ls &', 'for x in a; do ls; done', 'A=1', 'cat < x', 'ls 2>&1'])
    it(`odbija: ${s}`, () => expect(() => parse(s)).toThrow('proxy-sh: syntax not supported in this simulation'));
  for (const s of ['ls |', '| ls', 'echo "a', 'ls >', '&& ls']) it(`sintaksna greška: ${s}`, () => expect(() => parse(s)).toThrow(/^bash: /));
});

describe('standardne greške', () => {
  let p: Player;
  beforeAll(async () => { p = await playTo(9); await p.run('ssh reporting@203.0.113.50', DB_PW); });
  const cases: [string, string][] = [
    ['nmpa', 'bash: nmpa: command not found\nDid you mean: nmap\n'],
    ['cat tajno.txt', 'cat: tajno.txt: No such file or directory\n'],
    ['cat /var/log/auth.log', 'cat: /var/log/auth.log: Permission denied\n'],
    ['cd todo.txt', 'cd: todo.txt: Not a directory\n'],
    ['ls -z', "ls: invalid option -- 'z'\n"],
    ['tar czf a b', "tar: you don't know how to use this tool yet.\n"],
    ['sudo -l', 'Sorry, user reporting may not run sudo on halcyon-app.\n'],
    ['echo x > /etc/passwd', 'bash: /etc/passwd: Permission denied\n'],
    ['constructor', 'bash: constructor: command not found\n'],
    ['ls -l /opt/reports/nightly.sh', '-rwxrwxrwx 1 root root 214 Oct 30 02:10 /opt/reports/nightly.sh\n'],
    ['grep d.ilic /etc/passwd', 'd.ilic:x:1004:1004:Dejan Ilic,Security Ops,,:/home/d.ilic:/bin/bash\n'],
    ['uname -a', 'Linux halcyon-app 5.15.0-91-generic #101-Ubuntu SMP x86_64 GNU/Linux\n'],
  ];
  for (const [line, out] of cases) it(line, async () => expect(await p.run(line)).toBe(out));
  it('find sa 2>/dev/null krije greške i nalazi skriptu', async () => {
    const out = await p.run('find / -perm -o+w -type f 2>/dev/null');
    expect(out.split('\n')).toContain('/opt/reports/nightly.sh');
    expect(out).not.toContain('denied');
    expect(await p.run('find / -perm -o+w -type f')).toContain("find: '/root': Permission denied");
  });
});

describe('format izlaza iz briefa', () => {
  it('nmap -sn', async () => {
    const p = await playTo(4);
    expect(await p.run('nmap -sn 10.0.9.0/24')).toBe(`Starting Nmap 7.94 ( https://nmap.org )
Nmap scan report for hub9-router (10.0.9.1)
Host is up (0.0021s latency).
Nmap scan report for hub9-srv (10.0.9.14)
Host is up (0.0043s latency).
Nmap scan report for hub9-printer (10.0.9.22)
Host is up (0.0061s latency).
Nmap scan report for laptop (10.0.9.37)
Host is up.
Nmap scan report for marija-phone (10.0.9.51)
Host is up (0.031s latency).
Nmap done: 256 IP addresses (5 hosts up) scanned in 2.41 seconds
`);
    expect(await p.run('nmap -sV 10.0.9.14')).toMatch(/22\/tcp +open +ssh +OpenSSH 8\.9p1 Ubuntu 3ubuntu0\.6/);
  });
  it('baza ima brojeve redova iz briefa', async () => {
    const p = await playTo(8);
    const q = async (sql: string) => (await p.run(`mysql -h 203.0.113.50 -u reporting -p -e "${sql}" halcyon_prod`, DB_PW)).trim();
    const count = async (rest: string) => +/\| +(\d+) \|/.exec(await q(`SELECT COUNT(*) FROM ${rest}`))![1];
    expect(await count('devices')).toBe(1200);
    expect(await count('tracking')).toBe(40000);
    expect(await count("tracking WHERE device_id = 'a7f3-22c1'")).toBe(168);
    expect(await count('clients')).toBe(12);
    expect(await count('requests')).toBe(30);
    expect(await q("SELECT ts, lat, lon FROM tracking WHERE device_id = 'a7f3-22c1' ORDER BY ts DESC LIMIT 3")).toContain(
      '| 2026-11-09 23:41:00 | 44.8536 | 20.3912 |\n| 2026-11-09 22:41:00 | 44.8536 | 20.3912 |\n| 2026-11-09 21:41:00 | 44.8536 | 20.3912 |');
    expect(await q("SELECT device_id FROM devices WHERE owner_name = 'ana kovac'")).toContain('a7f3-22c1');
    expect(await q('SELECT * FROM requests WHERE id = 27')).toContain('v.lazic');
    expect(await q('DROP TABLE devices')).toContain("command denied to user 'reporting'");
  });
  it('auth.log: 14 prijava d.ilic, 3 u minutu posle igračeve', async () => {
    const p = await playTo(10);
    const log = await p.run('cat /tmp/auth.log');
    expect(log.trim().split('\n').length).toBeGreaterThan(380);
    expect(log).toContain('Nov 12 21:04:11 halcyon-app sshd[20431]: Accepted password for reporting from 10.0.9.37 port 51522 ssh2\n');
    expect(log).toContain('Nov 12 21:04:58 halcyon-app sshd[20460]: Accepted publickey for d.ilic from 198.51.100.77 port 50112 ssh2\n');
    expect(await p.run('grep -c "Accepted publickey for d.ilic" /tmp/auth.log')).toBe('14\n');
    expect(await p.run(`grep Accepted /tmp/auth.log | awk '{print $9, $11}' | sort | uniq -c`)).toBe('     14 d.ilic 198.51.100.77\n      1 reporting 10.0.9.37\n     12 v.lazic 192.0.2.10\n');
  });
});

describe('ostalo', () => {
  it('Tab dopunjava komande i putanje', () => {
    const { game } = new Player();
    expect(complete(game, 'obj').line).toBe('objective ');
    expect(complete(game, 'cat Doc').line).toBe('cat Documents/');
    expect(complete(game, 'cat Documents/halcyon/b').line).toBe('cat Documents/halcyon/beleske.txt ');
    expect(complete(game, 'cd D').options).toEqual(['Documents/', 'Downloads/']);
    expect(complete(game, 'cat nema').line).toBe('cat nema');
  });
  it('svaka komanda preživljava čudne argumente i odgovara brzo', async () => {
    const p = await playTo(11);
    const { COMMANDS } = await import('../src/commands');
    let worst = 0;
    for (const name of Object.keys(COMMANDS)) {
      if (['reset', 'exit', 'sleep'].includes(name)) continue;
      for (const args of ['', '--help', '-', '--', '-q', '""', '/', '/nema/ovoga', 'a b c d', '*', '-n', '-r x', '~']) {
        const t = performance.now();
        await p.run(`${name} ${args}`);
        await p.run(`echo x | ${name} ${args}`);
        worst = Math.max(worst, (performance.now() - t) / 2);
      }
    }
    expect(p.done).toBe(false);
    expect(worst).toBeLessThan(150);
  });
  it('lozinka, istorija i Ctrl+C', async () => {
    const p = await playTo(5);
    expect(await p.run('ssh ana@10.0.9.14', 'a', 'b', 'c')).toContain('Permission denied (publickey,password)');
    expect(p.ui.chats.filter((c) => c.includes('Ako štampač ima web stranicu')).length).toBe(1);
    await p.run('ssh ana@10.0.9.14');
    expect(p.game.prompt()).toBe('ghost@laptop:~$');
    expect(await p.run('ssh ana@192.168.1.99')).toContain('Connection timed out');
    expect(await p.run('ping -c 1 192.168.1.23')).toContain('100% packet loss');
  });
});
