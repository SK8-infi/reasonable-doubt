// "Reported EBITDA 12,100 | ... | Total Adjustments 4,700 | Adjusted EBITDA 17,100": the last line is the first one with
// the total of the changes in between. And "Purchase Price as % of NAV" is the one line divided by the other.
import { show } from '../../quantity.js';
import { range, meets, rounded, said, slipped, proposal } from './read.js';

const CHANGES =
  /^\W*(?:sub-?\s?)?(?:total|net|aggregate)\s+(?:[\w-]+\s+){0,3}?(?:adjustments?|add-?\s?backs?|normali[sz]ations?)\W*$/i;
const AFTER =
  /^\W*(?:(?:pro\s?-?forma|management|diligence|seller|company)\s+)?(?:adjusted|normali[sz]ed)\s+(?<thing>\p{L}[^():]*)/iu;
const BACK = 16; // lines between the two results
const FAR = 0.35;
/** The words of a name without its notes: "EBITDA (as reported)" is "ebitda". */
const bare = (s) =>
  s.toLowerCase().replace(/\([^()]*\)?/g, ' ').replace(/[^\p{L}\p{N}%&/ ]+/gu, ' ').replace(/\s+/g, ' ').trim();

/** The result before the changes, their total and the result after them. */
export function adjusted(t, done) {
  const out = [];
  for (const c of range(1, t.width)) {
    if (t.statistic[c]) continue;
    const rows = range(0, t.rows.length).filter((r) => t.grid[r][c]);
    for (const [i, r] of rows.entries()) {
      const thing = bare(AFTER.exec(t.name(r))?.groups.thing ?? '');
      const by = rows[i - 1];
      if (!thing || i < 2 || !CHANGES.test(t.name(by)) || done.has(`${r},${c}`)) continue;
      const from = rows
        .slice(Math.max(0, i - BACK), i - 1)
        .findLast((y) => bare(t.name(y)).endsWith(thing) && !AFTER.test(t.name(y)));
      if (from === undefined) continue;
      const [a, b, x] = [from, by, r].map((y) => t.grid[y][c]);
      if ([a, b].some((q) => q.kind !== x.kind) || !x.value || ['percent', 'multiple'].includes(x.kind)) continue;
      const sum = { value: a.value + b.value, lo: a.lo + b.lo, hi: a.hi + b.hi };
      const less = { value: a.value - b.value, lo: a.lo - b.hi, hi: a.hi - b.lo };
      t.tally.sums++;
      if (meets(sum, x) || meets(less, x) || rounded(x, sum, [a, b])) continue;
      const gap = sum.value - x.value;
      const share = Math.abs(gap / x.value);
      if (share < 0.0005 || (share > FAR && !slipped(x, sum.value))) continue;
      done.add(`${r},${c}`);
      out.push({
        r,
        c,
        gap,
        ...proposal(t, [r, c], [[from, c], [by, c]], 'b+c', {
          title: `${said(a)} + ${said(b)} is ${show(sum.value, x.kind, x.raw)}, not ${said(x)}`,
          premise: `"${t.name(r)}" is "${t.name(from)}" with the total of the adjustments.`,
          ask: 'Which of the three figures is wrong?',
          weight: 84
        })
      });
    }
  }
  return out;
}

const SHARE = /^\W*(?<a>\p{L}.{2,60}?)\s+as\s+(?:an?\s+)?(?:%|percent(?:age)?|share|multiple)\s+of\s+(?<b>\p{L}.{2,60}?)\W*$/iu;
/** "Purchase Price as % of NAV: 133%", where the table has a line for the price and one for the value. */
export function shares(t, done) {
  const out = [];
  const names = range(0, t.rows.length).map((r) => bare(t.name(r)));
  for (const c of range(1, t.width))
    for (const r of range(0, t.rows.length)) {
      const q = t.grid[r][c];
      const { a, b } = SHARE.exec(t.name(r).trim())?.groups ?? {};
      if (!a || !['percent', 'multiple'].includes(q?.kind) || !q.value || done.has(`${r},${c}`)) continue;
      const [of, by] = [a, b].map((s) => {
        const all = range(0, names.length).filter((y) => y !== r && names[y] === bare(s) && t.grid[y][c]);
        return all.length === 1 ? all[0] : undefined;
      });
      if (of === undefined || by === undefined) continue;
      const [x, y] = [t.grid[of][c], t.grid[by][c]];
      if (x.kind !== y.kind || x.value <= 0 || y.value <= 0) continue;
      const right = { value: x.value / y.value, lo: x.lo / y.hi, hi: x.hi / y.lo };
      t.tally.sums++;
      if (meets(right, q) || Math.abs(right.value - q.value) < 0.002 * q.value) continue;
      done.add(`${r},${c}`);
      out.push({
        r,
        c,
        gap: right.value - q.value,
        ...proposal(t, [r, c], [[of, c], [by, c]], 'b/c', {
          title: `${said(x)} is ${show(right.value, q.kind, q.raw)} of ${said(y)}, not ${said(q)}`,
          premise: `The line says that it is "${t.name(of)}" divided by "${t.name(by)}".`,
          ask: 'Which of the three figures is wrong?',
          weight: 86
        })
      });
    }
  return out;
}
