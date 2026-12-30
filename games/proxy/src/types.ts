export type Lang = 'sr' | 'en';
export type Text = Record<Lang, string>;
/** Sadržaj fajla je ili isti na oba jezika ili dvojezičan (priča). */
export type Content = string | Text;

export interface FileNode {
  type: 'file';
  content: Content;
  /** Ime generatora (engine/generators.ts) za velike determinističke fajlove. */
  gen?: string;
  mode?: string;
  owner?: string;
  group?: string;
  exif?: Record<string, string>;
  binary?: boolean;
  mtime?: string;
  /** Prikazana veličina, za slike čiji sadržaj nije stvarno u igri. */
  size?: number;
  /** Pri spajanju sveta: ne prepisuj postojeći fajl. */
  ifMissing?: boolean;
  /** Pri spajanju sveta: dodaj samo ako je zastavica postavljena. */
  ifFlag?: string;
}
export interface DirNode {
  type: 'dir';
  children: Record<string, FsNode>;
  mode?: string;
  owner?: string;
  group?: string;
  mtime?: string;
}
export type FsNode = FileNode | DirNode;

export interface HttpRoute { status: number; headers?: Record<string, string>; body: Content }
export interface Service {
  port: number;
  proto: 'tcp';
  name: string;
  version: string;
  http?: Record<string, HttpRoute>;
  /** Rute po domenu, kad više sajtova deli istu adresu. */
  vhosts?: Record<string, Record<string, HttpRoute>>;
}
export interface MachineUser { password?: string; uid: number; home: string; groups: string[]; gecos?: string }
export interface Mail { date: string; from: string; subject: Text; headers: string; body: Text }
export interface Mailbox { passwords: string[]; reminder: Text; messages: Mail[] }
export interface Machine {
  hostname: string;
  ips: string[];
  os: string;
  users: Record<string, MachineUser>;
  fs: DirNode;
  services: Service[];
  crontab?: { schedule: string; user: string; command: string }[];
  /** Ime generatora baze. */
  db?: string;
  mailboxes?: Record<string, Mailbox>;
  latency?: string;
  ps?: string;
}
export interface Domain { a: string; whois: string }

export type Condition =
  | { event: 'command'; name: string; argIncludes?: string | string[]; lineIncludes?: string; host?: string; anyCode?: boolean }
  | { event: 'fileRead'; host: string; path: string }
  | { event: 'outputIncludes'; text: string; cmd?: string }
  | { event: 'login'; host: string; user: string; service?: string }
  | { event: 'submit'; accept: string[] }
  | { event: 'sql'; tableIncludes?: string; textIncludes?: string | string[] }
  | { event: 'scan'; host: string; versions?: boolean }
  | { event: 'http'; host: string; path?: string }
  | { event: 'script'; textIncludes: string }
  | { event: 'custom'; id: string }
  | { any: Condition[] }
  | { all: Condition[] };

export type Speaker = 'Marko' | 'Echo' | 'Ana' | 'Peric' | 'Sistem';
export interface ChatMsg { from: Speaker; text: Text; delayMs?: number; ifFlag?: string }
export interface Step {
  id: string;
  done: Condition;
  hints: [Text, Text, Text];
  /** Uslov pod kojim je prvi stepen hinta već ispunjen, pa se preskače. */
  hint1Done?: Condition;
  /** Besplatna poruka u četu kad igrač zapne. */
  nudge: ChatMsg;
  onDone?: { chat?: ChatMsg[]; notes?: Text[]; unlock?: string[] };
}
export type EndingId = 'good' | 'grey' | 'bad';
export interface Ending { title: Text; text: Text; chat: ChatMsg[] }
export interface Discovery { match: string; note: Text }
export interface Level {
  id: number;
  title: Text;
  act: 1 | 2 | 3 | 4;
  objective: Text;
  start: { host: string; user: string; cwd: string };
  /** Vreme u igri na početku nivoa (ISO bez zone). */
  clock: string;
  unlocks: string[];
  machines: Record<string, Partial<Machine>>;
  domains?: Record<string, Domain>;
  discoveries?: Discovery[];
  intro: ChatMsg[];
  steps: Step[];
  goal: string;
  outro?: ChatMsg[];
  /** Finale: nivo ima više krajeva umesto jednog cilja. */
  endings?: Record<EndingId, Ending>;
  lesson: { did: Text; real: Text; defend: Text };
}

export interface Session { host: string; user: string; cwd: string; prev?: string }

export type GameEvent =
  | { type: 'command'; name: string; args: string[]; line: string; host: string; user: string; code: number }
  | { type: 'output'; text: string; names: string[] }
  | { type: 'fileRead'; host: string; path: string }
  | { type: 'login'; host: string; user: string; service: string; firstTry: boolean }
  | { type: 'submit'; answer: string }
  | { type: 'sql'; table: string; sql: string }
  | { type: 'scan'; host: string; versions: boolean }
  | { type: 'http'; host: string; name: string; path: string; status: number }
  | { type: 'script'; text: string }
  | { type: 'error'; text: string }
  | { type: 'delivery'; host: string; files: { name: string; content: string }[] };

export interface LoginRecord { ts: number; user: string; ip: string }

/** Deo stanja koji se vraća komandom reset i izborom nivoa. */
export interface World {
  machines: Record<string, Machine>;
  domains: Record<string, Domain>;
  sessions: Session[];
  clock: number;
  mailUser: string | null;
  keyring: string[];
  logins: LoginRecord[];
  notes: Text[];
  flags: Record<string, boolean>;
  counters: Record<string, number>;
  read: string[];
  unlocked: string[];
}
export interface HintUse { stage: number; cost: number }
export interface GameState {
  version: number;
  nick: string;
  learning: boolean;
  usedLearning: boolean;
  level: number;
  maxLevel: number;
  world: World;
  done: string[];
  partial: string[];
  levelComplete: boolean;
  hintUse: Record<number, Record<string, HintUse>>;
  scores: Record<number, number>;
  ending: EndingId | null;
  endingsSeen: EndingId[];
  achievements: string[];
  chat: { from: Speaker; text: Text }[];
  pending: ChatMsg[];
  /** Dužina četa na početku svakog nivoa, da ponovno igranje ne ponavlja stare poruke. */
  chatAt: Record<number, number>;
  history: string[];
  manRead: string[];
}

export interface CommandResult { out: string; code: number; err?: string }
export interface Command { name: string; run(args: string[], ctx: import('./shell/shell').Ctx): Promise<CommandResult> }
