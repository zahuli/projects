import { Game, type GameOptions, type GameUI, type PrintClass } from '../src/engine/game';
import { Interrupt } from '../src/shell/shell';

/** Skriptovan interfejs: odgovori na upite (lozinke, SQL) se zadaju unapred. */
export class FakeUI implements GameUI {
  lines: { text: string; cls: PrintClass }[] = [];
  answers: string[] = [];
  questions: string[] = [];
  events: string[] = [];
  chats: string[] = [];
  print(text: string, cls: PrintClass) { this.lines.push({ text, cls }); }
  clear() { this.lines = []; }
  prompt(q: string) {
    this.questions.push(q);
    const a = this.answers.shift();
    return a === undefined ? Promise.reject(new Interrupt()) : Promise.resolve(a);
  }
  delay() { return Promise.resolve(); }
  chat(m: { from: string; text: { sr: string } }) { this.chats.push(`${m.from}: ${m.text.sr}`); }
  typing() {}
  chatIdle() {}
  levelStarted() { this.events.push('started'); }
  levelDone() { this.events.push('done'); }
  ending(id: string) { this.events.push('ending:' + id); }
  achievement(id: string) { this.events.push('ach:' + id); }
  changed() {}
}

export class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

export class Player {
  ui = new FakeUI();
  game: Game;
  constructor(opt: GameOptions = {}, start: { nick?: string; learning?: boolean } | null = {}) {
    this.game = new Game(this.ui, { instant: true, ...opt });
    if (start) this.game.newGame(start.nick ?? 'ghost', start.learning ?? false);
  }
  /** Izvršava komandu i vraća sve što je ispisala. */
  async run(line: string, ...answers: string[]): Promise<string> {
    const from = this.ui.lines.length;
    this.ui.answers = answers;
    await this.game.run(line);
    return this.ui.lines.slice(from).filter((l) => l.cls === 'out' || l.cls === 'err').map((l) => l.text).join('');
  }
  async all(...cmds: (string | [string, ...string[]])[]) {
    for (const c of cmds) await (Array.isArray(c) ? this.run(...c) : this.run(c));
  }
  next() { this.game.startLevel(this.game.nextLevel!.id); }
  get done() { return this.game.state.levelComplete; }
}

export const DB_PW = 'Halcyon_R3p0rt!';
type Script = (string | [string, ...string[]])[];
/** Rešenja iz briefa, nivo po nivo. */
export const SOLUTIONS: Record<number, Script> = {
  1: ['ls', 'cd Documents', 'ls', 'cat halcyon/beleske.txt'],
  2: ['ls -a', 'grep ssh .bash_history'],
  3: [['login ana.kovac@posta.example', 'nesto'], 'exiftool Pictures/bobi_ada.jpg', ['login ana.kovac@posta.example', 'bobi2019'], 'mail', 'mail 1'],
  4: ['ip a', 'nmap -sn 10.0.9.0/24', 'nmap -sV 10.0.9.14', 'nmap -sV 10.0.9.22'],
  5: ['curl http://10.0.9.22/jobs', 'curl http://10.0.9.22/jobs/1043', ['ssh ana@10.0.9.14', 'Sava!Most88'], 'whoami'],
  6: ['cat ~/sumnjivo/hub9_pravila.eml', 'base64 -d ~/sumnjivo/prilog.b64', 'whois hub9-coworking.co', 'dig +short hub9-coworking.co', 'submit halcyon-data.net'],
  7: ['curl -I http://halcyon-data.net/', 'curl http://halcyon-data.net/robots.txt', 'curl http://halcyon-data.net/backup/config.php.bak'],
  8: [['mysql -h 203.0.113.50 -u reporting -p', DB_PW, 'USE halcyon_prod;', 'SHOW TABLES;', "SELECT * FROM devices WHERE owner_name = 'Ana Kovač';",
    "SELECT ts, lat, lon FROM tracking WHERE device_id = 'a7f3-22c1' ORDER BY ts DESC LIMIT 10;", 'exit']],
  9: [['ssh reporting@203.0.113.50', DB_PW], 'cat /etc/crontab', 'ls -l /opt/reports/nightly.sh',
    'echo "cp /var/log/auth.log /tmp/auth.log; chmod 644 /tmp/auth.log" >> /opt/reports/nightly.sh', 'sleep 300'],
  10: ["grep Accepted /tmp/auth.log | awk '{print $9, $11}' | sort | uniq -c", 'grep 198.51.100.77 /tmp/auth.log', 'grep d.ilic /etc/passwd', 'submit d.ilic'],
};
export const COLLECT: Script = [
  'exit', 'mkdir -p ~/dokazi',
  ['scp reporting@203.0.113.50:/tmp/auth.log ~/dokazi/', DB_PW],
  [`mysql -h 203.0.113.50 -u reporting -p -e "SELECT * FROM tracking WHERE device_id='a7f3-22c1'" halcyon_prod > ~/dokazi/tracking_ana.csv`, DB_PW],
  'tar czf dokazi.tar.gz dokazi/',
];
export const GOOD: Script = [
  ...COLLECT, 'cat /mnt/ana-backup/.proxy/procitaj.txt', 'sha256sum dokazi.tar.gz > dokazi.sha256',
  'gpg --import /mnt/ana-backup/.proxy/peric.asc', 'gpg -e -r jelena.peric@policija.example dokazi.tar.gz',
  ['scp dokazi.tar.gz.gpg dokazi.sha256 predaja@192.0.2.66:/inbox/', 'PROXY'],
];

/** Rešava nivoe redom i zaustavlja se na početku nivoa `level`. */
export async function playTo(level: number, opt: GameOptions = {}, start?: { nick?: string; learning?: boolean }): Promise<Player> {
  const p = new Player(opt, start);
  while (p.game.state.level < level) {
    await p.all(...SOLUTIONS[p.game.state.level]);
    if (!p.done) throw new Error(`level ${p.game.state.level} not solved; done: ${p.game.state.done}`);
    p.next();
  }
  return p;
}
