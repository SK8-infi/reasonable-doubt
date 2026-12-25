// "December 15, 2024 | January 31, 2025 | 46": a table with two dates and the days between them. Other rows of the same
// table show how it counts.
import { quantities, showDate } from '../../quantity.js';
import { range } from './read.js';

const DAYS = /\b(?:days?|day\s+count)\b/i;
const OTHER = /\b(?:business|working|trading|court|banking|notice|grace|cure|max\w*|min\w*|limit|allowed|permitted|past\s+due|overdue|late|remaining|target)\b/i;
const FAR = 0.1; // a count further off means other dates
const FEW = 5; // days a count may be off in any case

export function days(t, done) {
  const { rows, width } = t;
  // the heading may stand below a title or two
  const first = Math.max(1, t.grid.findIndex((g) => g.filter(Boolean).length > 1));
  const heads = range(0, width).map((c) =>
    range(Math.max(0, first - 3), first).map((r) => t.textAt(r, c)).filter((s) => s.length < 60).join(' '));
  const counts = range(1, width).filter(
    (c) => DAYS.test(heads[c]) && !OTHER.test(heads[c]) && t.grid.filter((g) => g[c]?.kind === 'number').length > 1
  );
  if (counts.length !== 1 || rows.length < 3) return [];
  const [n] = counts;
  const date = (r, c) => {
    const q = quantities(t.textAt(r, c), { table: true });
    return q.length === 1 && q[0].kind === 'date' && q[0].lo === q[0].hi ? q[0] : null;
  };
  const dated = range(0, width).filter((c) => c !== n && range(1, rows.length).filter((r) => date(r, c)).length > 1);
  if (dated.length < 2) return [];
  const pairs = dated.flatMap((a, i) => dated.slice(i + 1).map((b) => [a, b])).map(([a, b]) => {
    const good = [];
    const bad = [];
    for (const r of range(1, rows.length)) {
      const [from, to, q] = [date(r, a), date(r, b), t.grid[r][n]];
      if (!from || !to || q?.kind !== 'number' || !Number.isInteger(q.value) || q.rough) continue;
      const real = to.value - from.value;
      (real > 0 && (q.value === real || q.value === real + 1) ? good : bad).push({ r, from, to, q, real });
    }
    return { a, b, good, bad };
  });
  // the pair of dates that the count belongs to: the one that most rows follow, and of several the nearest
  const [best] = pairs.sort((x, y) => y.good.length - x.good.length || Math.abs(n - y.b) - Math.abs(n - x.b) ||
    Math.abs(x.b - x.a) - Math.abs(y.b - y.a));
  if (!best.good.length || !best.bad.length) return [];
  t.tally.dates += best.good.length;
  const groups = new Map();
  for (const x of best.bad) {
    const off = Math.abs(x.q.value - x.real);
    if (x.real <= 0 || off > Math.max(FEW, FAR * x.real) || done.has(`${x.r},${n}`)) continue;
    done.add(`${x.r},${n}`);
    const key = `${x.from.value}|${x.to.value}|${x.q.value}`;
    (groups.get(key) ?? groups.set(key, []).get(key)).push(x);
  }
  return [...groups.values()].map(([x, ...same]) => {
    const { text, at } = rows[x.r];
    const figure = (q) => {
      const all = quantities(text, { table: true }).filter((y) => y.raw.trim() === q.raw.trim());
      // the same date may stand in the row twice, and either one will do; the count is the last such number
      const nth = q === x.q ? all.length - 1 : 0;
      return { exhibit: 0, raw: q.raw.trim(), ...(nth > 0 && { nth }) };
    };
    return {
      r: x.r,
      c: n,
      gap: x.real - x.q.value,
      rule: 'day-count',
      weight: 84,
      title: `From ${showDate(x.from.value)} to ${showDate(x.to.value)} is ${x.real} days, not ${x.q.raw.trim()}`,
      exhibits: [{ file: t.file.name, at, quote: text, mark: [] }],
      proof: { figures: { from: figure(x.from), to: figure(x.to), n: figure(x.q) } },
      premise: `The table counts the days between the two dates, as ${best.good.length} other row${best.good.length > 1 ? 's do' : ' does'}.`,
      ask: 'Is a date wrong, or the number of days?',
      ...(same.length && { note: `The same count stands in ${same.length} other row${same.length > 1 ? 's' : ''}.` })
    };
  });
}
