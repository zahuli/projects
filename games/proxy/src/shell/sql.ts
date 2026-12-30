export type Cell = string | number;
export interface Table { columns: { name: string; type: string }[]; rows: Cell[][] }
export interface Database { name: string; tables: Record<string, Table> }

export class SqlError extends Error {}
export interface SqlResult { columns: string[]; rows: Cell[][]; table: string; use?: string }

const denied = () => new SqlError("ERROR 1142 (42000): command denied to user 'reporting'");

/** Poređenje kao utf8mb4_general_ci: bez razlike u veličini slova i dijakriticima. */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export function runSql(db: Database, current: string | null, input: string): SqlResult {
  const sql = input.trim().replace(/;+\s*$/, '').trim();
  let m: RegExpExecArray | null;
  const result = (columns: string[], rows: Cell[][], table = ''): SqlResult => ({ columns, rows, table });

  if (/^show\s+databases$/i.test(sql)) return result(['Database'], [[db.name], ['information_schema']]);
  if ((m = /^use\s+`?(\w+)`?$/i.exec(sql))) {
    if (m[1] !== db.name) throw new SqlError(`ERROR 1049 (42000): Unknown database '${m[1]}'`);
    return { ...result([], []), use: m[1] };
  }
  const tableOf = (name: string): Table => {
    let n = name;
    let base = current;
    if (n.includes('.')) [base, n] = n.split('.');
    if (!base) throw new SqlError('ERROR 1046 (3D000): No database selected');
    if (base !== db.name || !Object.hasOwn(db.tables, n)) throw new SqlError(`ERROR 1146 (42S02): Table '${base}.${n}' doesn't exist`);
    return db.tables[n];
  };
  const bare = (n: string) => n.split('.').pop()!;

  if (/^show\s+tables$/i.test(sql)) {
    if (!current) throw new SqlError('ERROR 1046 (3D000): No database selected');
    return result([`Tables_in_${db.name}`], Object.keys(db.tables).sort().map((t) => [t]));
  }
  if ((m = /^(?:describe|desc)\s+`?([\w.]+)`?$/i.exec(sql))) {
    const t = tableOf(m[1]);
    return result(['Field', 'Type', 'Null', 'Key'], t.columns.map((c, i) => [c.name, c.type, 'NO', i === 0 ? 'PRI' : '']), bare(m[1]));
  }
  m = /^select\s+(.+?)\s+from\s+`?([\w.]+)`?(?:\s+where\s+(.+?))?(?:\s+order\s+by\s+`?(\w+)`?(?:\s+(asc|desc))?)?(?:\s+limit\s+(\d+))?$/is.exec(sql);
  if (!m) throw denied();
  const [, colText, tableName, where, order, dir, limit] = m;
  const t = tableOf(tableName);
  const col = (name: string, clause: string): number => {
    const i = t.columns.findIndex((c) => c.name.toLowerCase() === name.toLowerCase());
    if (i < 0) throw new SqlError(`ERROR 1054 (42S22): Unknown column '${name}' in '${clause}'`);
    return i;
  };
  let rows = t.rows;
  if (where) {
    let rest = where.trim();
    const tests: [number, string][] = [];
    for (;;) {
      const c = /^`?(\w+)`?\s*=\s*(?:'((?:[^']|'')*)'|"([^"]*)"|(-?\d+(?:\.\d+)?))\s*/.exec(rest);
      if (!c) throw denied();
      tests.push([col(c[1], 'where clause'), fold((c[2]?.replace(/''/g, "'")) ?? c[3] ?? c[4])]);
      rest = rest.slice(c[0].length);
      if (!rest) break;
      const and = /^and\s+/i.exec(rest);
      if (!and) throw denied();
      rest = rest.slice(and[0].length);
    }
    rows = rows.filter((r) => tests.every(([i, v]) => {
      const cell = r[i];
      return typeof cell === 'number' ? cell === Number(v) : fold(cell) === v;
    }));
  }
  if (/^count\s*\(\s*\*\s*\)$/i.test(colText.trim())) return result(['COUNT(*)'], [[rows.length]], bare(tableName));
  const names = colText.trim() === '*'
    ? t.columns.map((c) => c.name)
    : colText.split(',').map((c) => {
        const n = /^\s*`?(\w+)`?\s*$/.exec(c);
        if (!n) throw denied();
        return t.columns[col(n[1], 'field list')].name;
      });
  if (order) {
    const i = col(order, 'order clause');
    const sign = dir?.toLowerCase() === 'desc' ? -1 : 1;
    rows = rows.slice().sort((a, b) => (a[i] < b[i] ? -sign : a[i] > b[i] ? sign : 0));
  }
  if (limit !== undefined) rows = rows.slice(0, +limit);
  const idx = names.map((n) => t.columns.findIndex((c) => c.name === n));
  return result(names, rows.map((r) => idx.map((i) => r[i])), bare(tableName));
}

export function asciiTable(r: SqlResult): string {
  const { columns, rows } = r;
  const w = columns.map((c) => c.length);
  for (const row of rows) for (let i = 0; i < w.length; i++) {
    const n = String(row[i]).length;
    if (n > w[i]) w[i] = n;
  }
  const line = '+' + w.map((n) => '-'.repeat(n + 2)).join('+') + '+\n';
  const numeric = columns.map((_, i) => rows.length > 0 && typeof rows[0][i] === 'number');
  let out = line + '|' + columns.map((c, i) => ` ${c.padEnd(w[i])} |`).join('') + '\n' + line;
  // Jedna petlja bez međunizova: upit nad tabelom tracking ispisuje 40.000 redova.
  for (const row of rows) {
    out += '|';
    for (let i = 0; i < w.length; i++) {
      const c = String(row[i]);
      out += ' ' + (numeric[i] ? c.padStart(w[i]) : c.padEnd(w[i])) + ' |';
    }
    out += '\n';
  }
  return out + line;
}
