/** Reč komande. `glob` i `tilde` važe samo za delove van navodnika. */
export interface Word { text: string; glob: boolean; tilde: boolean }
export interface Redirect { word: Word; append: boolean }
export interface SimpleCommand { words: Word[]; out?: Redirect; errNull: boolean; raw: string }
export interface Pipeline { commands: SimpleCommand[]; op: ';' | '&&' }

export class SyntaxErr extends Error {}
const unsupported = () => new SyntaxErr('proxy-sh: syntax not supported in this simulation');

const KEYWORDS = new Set(['if', 'for', 'while', 'until', 'case', 'function', 'select', '[[', '((', '{', '!']);

export function parse(line: string): Pipeline[] {
  const result: Pipeline[] = [];
  let pipe: SimpleCommand[] = [];
  let op: ';' | '&&' = ';';
  let cmd: SimpleCommand = { words: [], errNull: false, raw: '' };
  let word: Word | null = null;
  let start = 0;
  let redirect: { append: boolean; err: boolean } | null = null;
  let i = 0;

  const endWord = () => {
    if (!word) return;
    if (redirect) {
      if (redirect.err) {
        if (word.text !== '/dev/null') throw unsupported();
        cmd.errNull = true;
      } else cmd.out = { word, append: redirect.append };
      redirect = null;
    } else {
      if (!cmd.words.length && (KEYWORDS.has(word.text) || /^[A-Za-z_]\w*=/.test(word.text))) throw unsupported();
      cmd.words.push(word);
    }
    word = null;
  };
  const endCmd = (token: string) => {
    endWord();
    if (redirect) throw new SyntaxErr(`bash: syntax error near unexpected token \`${token}'`);
    if (!cmd.words.length && !cmd.out) throw new SyntaxErr(`bash: syntax error near unexpected token \`${token}'`);
    cmd.raw = line.slice(start, i).trim();
    pipe.push(cmd);
    cmd = { words: [], errNull: false, raw: '' };
  };
  const push = (s: string) => {
    word ??= { text: '', glob: false, tilde: false };
    word.text += s;
  };

  while (i < line.length) {
    const c = line[i];
    if (c === "'") {
      const j = line.indexOf("'", i + 1);
      if (j < 0) throw new SyntaxErr("bash: unexpected EOF while looking for matching `''");
      push(line.slice(i + 1, j));
      i = j + 1;
    } else if (c === '"') {
      push('');
      i++;
      while (i < line.length && line[i] !== '"') {
        if (line[i] === '\\' && '"\\$`'.includes(line[i + 1] ?? ' ')) { push(line[i + 1]); i += 2; continue; }
        if (line[i] === '`' || (line[i] === '$' && /[\w({?@*#]/.test(line[i + 1] ?? ''))) throw unsupported();
        push(line[i++]);
      }
      if (i >= line.length) throw new SyntaxErr('bash: unexpected EOF while looking for matching `"\'');
      i++;
    } else if (c === '\\') {
      if (i + 1 < line.length) push(line[i + 1]);
      i += 2;
    } else if (/\s/.test(c)) {
      endWord();
      i++;
    } else if (c === '#' && !word) {
      break;
    } else if (c === '|') {
      if (line[i + 1] === '|' || line[i + 1] === '&') throw unsupported();
      endCmd('|');
      i++;
      start = i;
      if (!line.slice(i).trim()) throw new SyntaxErr('bash: syntax error: unexpected end of file');
    } else if (c === ';') {
      if (line[i + 1] === ';') throw new SyntaxErr("bash: syntax error near unexpected token `;;'");
      endCmd(';');
      result.push({ commands: pipe, op });
      pipe = [];
      op = ';';
      i++;
      start = i;
    } else if (c === '&') {
      if (line[i + 1] !== '&') throw unsupported();
      endCmd('&&');
      result.push({ commands: pipe, op });
      pipe = [];
      op = '&&';
      i += 2;
      start = i;
      if (!line.slice(i).trim()) throw new SyntaxErr('bash: syntax error: unexpected end of file');
    } else if (c === '>') {
      let err = false;
      const w = word as Word | null;
      if (w && w.text === '2') { err = true; word = null; }
      else if (w && w.text === '1') word = null;
      else endWord();
      if (redirect) throw new SyntaxErr("bash: syntax error near unexpected token `>'");
      const append = line[i + 1] === '>';
      i += append ? 2 : 1;
      if (line[i] === '&' || line[i] === '|') throw unsupported();
      redirect = { append, err };
    } else if ('<`()'.includes(c) || (c === '$' && /[\w({'"?@*#]/.test(line[i + 1] ?? ''))) {
      throw unsupported();
    } else {
      const fresh: boolean = !word;
      push(c);
      if (c === '~' && fresh) word!.tilde = /^(\/|\s|$|[|;&>])/.test(line.slice(i + 1));
      if (c === '*') word!.glob = true;
      i++;
    }
  }
  endWord();
  if (redirect) throw new SyntaxErr("bash: syntax error near unexpected token `newline'");
  if (cmd.words.length || cmd.out || pipe.length) {
    endCmd('newline');
    result.push({ commands: pipe, op });
  }
  return result;
}
