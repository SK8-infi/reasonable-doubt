// Presumption of innocence. Before a total or a row is called wrong, this file looks for a harmless explanation.
// Every function returns a short reason when it finds one, or null.
import { quantities } from '../../quantity.js';
import { range, meets, add, times } from './read.js';
import { ADDED } from './rates.js';

/** Totals that say they leave something out. */
export const PARTIAL =
  /\b(?:excl\w*|basic|net\s+of|other\s+than|without|before|only|existing|if\s+any|per|end\s+of|beginning|balance|average|remaining|available|cap|unduplicated|de-?dup\w*|unique|eliminations?|overlap\w*)\b/i;
const CHOICE = [
  /\b(?:mandatory|scheduled|required|committed|recurring|fixed)\b/i,
  /\b(?:voluntary|optional|discretionary|unscheduled|uncommitted|non-?recurring|one-time|variable)\b/i
];
const DEDUCTED =
  /\b(?:less|treasury|accumulated|contra|deduct\w*|discount|allowance|depreciation|amorti[sz]ation|reduction|credit)\b/i;
const MAX_GROUPS = 8;
const MAX_GROUP = 2000; // the most lines a breakdown may have
// "Number of investments: 14" is no line of a sum of money, and "Selected items" are not all the items.
const COUNTED =
  /^\W*(?:number|no\.|nos\.|#|count|average|avg|median|vintage|years?|rate|ratio|term(?!\s+(?:loans?|debts?|notes?|facilit\w*|credits?)\b)|duration|tenor|multiple|age)\b(?!\s*\d)/i;
const SELECTION =
  /\b(?:select(?:ed|ion)?|excerpts?|extracts?|highlights?|key|principal|main|certain|top\s+(?:\d+|\w+))\b(?=[^.|]{0,40}\b(?:items?|figures?|metrics?|lines?|accounts?|balances?|data|terms|financials?|information|customers|holdings|tenants|assets)\b)|\bselected\b/i;

/** True when some of the amounts add up to `gap`. */
function some(amounts, gap, slack) {
  const list = amounts.slice(0, MAX_GROUPS);
  for (let bits = 1; bits < 1 << list.length; bits++)
    if (Math.abs(list.reduce((s, a, i) => s + (bits & (1 << i) ? a : 0), 0) - gap) <= slack) return true;
  return false;
}

/**
 * Amounts that stand in the table twice: a line and, right above or below it, the lines it is made of. They may be
 * written as deductions.
 */
function repeated(values) {
  const out = [];
  for (let i = 0; i < values.length; i++)
    for (const step of [1, -1]) {
      const line = values[i];
      const same = (s) => Math.abs(Math.abs(s) - Math.abs(line.value)) <= 1e-9 * Math.abs(s) + (line.hi - line.lo) / 2;
      let sum = 0;
      let size = 0;
      let n = 0;
      for (let k = i + step; k >= 0 && k < values.length && Math.abs(k - i) <= MAX_GROUP; k += step) {
        sum += values[k].value;
        size += Math.abs(values[k].value);
        if (values[k].value) n++;
        if (n > 1 && line.value && (same(sum) || same(size))) {
          out.push(sum);
          break;
        }
      }
    }
  return [...new Set(out)];
}

/** A line whose name begins with a dash or a bullet, as the parts of a line often do. */
export const dashed = (t, y) => /^[\s*_]*[\u2010-\u2015\u2022\u21b3>-]\s*\p{L}/u.test(t.name(y));

/**
 * The lines of a list without those that only break down the line above or below them. A sum can match a line by
 * chance, so this counts only when the line has enough digits, when it names the others ("Liquid assets (retirement +
 * brokerage)"), or when the whole list falls into such groups.
 */
export function withoutBreakdown(t, c, parts, total) {
  const sumOf = (list) => add(list.map(([y]) => t.grid[y][c]));
  const off = (list) => Math.abs(sumOf(list).value - total.value);
  // Lines that begin with a dash while others do not may be parts of the line above them. They are, when the total fits
  // without them or when they add up to that line. Otherwise they count like any other line.
  const under = parts.map(([y]) => dashed(t, y));
  const outer = parts.filter((_, i) => !under[i]);
  const group = (i) => {
    const n = under.findIndex((u, k) => k > i && !u);
    return parts.slice(i + 1, n < 0 ? undefined : n);
  };
  if (
    outer.length > 1 &&
    outer.length < parts.length &&
    (
      meets(sumOf(outer), total) ||
      (!under[0] && parts.every(([y], i) => under[i] || !group(i).length || meets(sumOf(group(i)), t.grid[y][c])))
    )
  )
    return outer;
  const v = parts.map(([y]) => t.grid[y][c]);
  const digits = (q) => q.raw.replace(/\D/g, '').replace(/^0+|0+$/g, '').length;
  const heads = [];
  const taken = new Set();
  for (const step of [1, -1])
    for (let i = 0; i < v.length; i++) {
      if (!v[i].value || taken.has(i)) continue;
      let sum = 0;
      let n = 0;
      for (let k = i + step; k >= 0 && k < v.length && !taken.has(k) && Math.abs(k - i) <= MAX_GROUP; k += step) {
        sum += v[k].value;
        if (v[k].value) n++;
        if (n > 1 && Math.abs(sum - v[i].value) <= 1e-9 * Math.abs(sum) + (v[i].hi - v[i].lo) / 2) {
          const own = range(0, Math.abs(k - i)).map((x) => i + step * (x + 1));
          heads.push({ i, own });
          for (const x of [i, ...own]) taken.add(x);
          break;
        }
      }
    }
  const all = heads.length > 1 && taken.size === v.length;
  const words = (n) => t.name(parts[n][0]).toLowerCase().match(/\p{L}{5,}/gu) ?? [];
  const named = (h) => h.own.every((n) => words(n).some((w) => words(h.i).includes(w)));
  const sure = all ? heads : heads.filter((h) => v.length ** 2 <= 10 ** (digits(v[h.i]) - 1) || named(h));
  const gone = new Set(sure.flatMap((h) => h.own));
  // the subtotal of a single line repeats it
  let above = -1;
  if (gone.size)
    v.forEach((q, n) => {
      if (above >= 0 && q.value === v[above].value && !gone.has(n) && !gone.has(above)) gone.add(n);
      if (q.value) above = n;
    });
  const kept = parts.filter((_, n) => !gone.has(n));
  // it has to bring the sum closer to the total
  return gone.size && kept.length > 1 && (all || off(kept) < off(parts)) ? kept : null;
}

/**
 * A total that does not match its lines.
 *   parts   the lines [row, column] that were added up,   sum    what they add up to
 *   memo    lines that were left aside because they repeat others
 *   off     earlier totals of this column that do not match their own lines
 *   before  totals of the tables just before this one
 *   closers earlier totals that match nothing above them
 */
export function totalExplained(t, r, c, { parts, sum, memo = [], off = [], before = [], closers = [] }) {
  const total = t.grid[r][c];
  const gap = sum.value - total.value;
  const slack = (sum.hi - sum.lo) / 2 + (total.hi - total.lo) / 2 + 1e-9 * Math.abs(total.value);
  const near = (a, b) => Math.abs(a - b) <= slack;
  if (total.kind === 'percent' && Math.abs(gap) < 0.0015) return 'percentages are rounded';
  if (some(repeated(parts.map(([y]) => t.grid[y][c])), gap, slack))
    return 'a line is listed together with its own breakdown';
  const said = (y) => new Set(t.name(y).toLowerCase().match(/\p{L}{5,}/gu));
  const both = (a, b) => [...said(a)].some((w) => !/^(?:sub-?)?total$/.test(w) && said(b).has(w));
  const minus = parts.filter(([y]) => t.grid[y][c].value > 0 && DEDUCTED.test(t.label(y, c)));
  if (bothWays(t, r, c, parts)) return 'it adds up purchases or sales, and the lines are both';
  if (minus.length && minus.length < parts.length && near(2 * add(minus.map(([y]) => t.grid[y][c])).value, gap))
    return 'a line that is meant to be taken off';
  if (
    parts.every(([y]) => t.isTotal(y, c)) &&
    parts.some(([y]) => /\s\+\s/.test(t.name(y)) && parts.some(([z]) => z !== y && both(y, z)))
  )
    return 'the subtotals overlap';
  if (fromEarlier(t, r, c, parts, total)) return 'it is worked out from an earlier total';
  if (some(memo.filter((y) => t.grid[y][c]).map((y) => t.grid[y][c].value), -gap, slack))
    return 'the total includes a memo line';
  if (some(off.filter((o) => o.c === c).map((o) => o.gap), gap, slack)) return 'it carries an earlier total forward';
  if (gap < 0 && before.some((b) => near(b, -gap))) return 'it includes a total of the table before';
  if (closers.some((k) => k.r < r && t.grid[k.r][c] && near(t.grid[k.r][c].value, -gap)))
    return 'a line calls itself a subtotal';
  if (r && t.isTotal(r - 1, c) && /\b(?:non|other|remaining)\b/i.test(t.label(r, c)))
    return 'its own lines are not in the table';
  // a remark between the lines and their total
  const remark = range(Math.max(0, r - 3), r)
    .filter((y) => !t.grid[y].some(Boolean) && !parts.some(([p]) => p > y))
    .flatMap((y) => t.rows[y].cells);
  const notes = [...t.rows[r].cells.filter((x, k) => !t.grid[r][k]), ...remark]
    .map((x) => x.text)
    .filter((x) => (x.match(/\p{L}{2,}/gu) ?? []).length > 3)
    .join(' | ');
  if (quantities(notes, { table: true }).some((q) => q.value && near(Math.abs(q.value), Math.abs(gap))))
    return 'a note next to the total names the difference';
  const own = t.textAt(r, c);
  const mark = [own, t.label(r, c)]
    .map((s) => /(?<=[\p{L}\d%)])\s?\\?([*\u2020\u2021]|\(\d\))\W*$/u.exec(s)?.[1])
    .find(Boolean);
  const below = t.tail ?? '';
  if (/\((?:[^)]*\b)?(?:excl|incl|net\s+of|before|after|without|other\s+than)/i.test(own))
    return 'the total itself says what it leaves out or includes';
  if (
    mark &&
    below
      .split('\n')
      .some(
        (s) =>
          s.replace(/\\/g, '').trim().startsWith(mark) &&
          /\b(?:excl\w*|incl\w*|reflect\w*|round\w*|does\s+not|not\s+includ\w*|net\s+of|adjust\w*|differ\w*)\b/i.test(s)
      )
  )
    return 'a footnote explains the total';
  // A group may end in a row of amounts that has no name, and only those rows count in the grand total.
  const right = t.rows[r].cells.length - c;
  const bare = range(0, r)
    .filter((y) => t.grid[y].some(Boolean) && !t.rows[y].cells.some((x) => /\p{L}/u.test(x.text)))
    .map((y) => t.grid[y][t.rows[y].cells.length - right])
    .filter((q) => q?.kind === total.kind);
  if (bare.length > 1 && bare.length < 12 && near(add(bare).value, total.value))
    return 'it adds up the subtotals that carry no name';
  const names = below
    .split(/(?<=[.;])\s+|\n/)
    .filter((s) =>
      /\b(?:differ\w*|round(?:ed|ing)|exclud\w*|not\s+includ\w*|reconcil\w*|adjust(?:ment|ed)s?|varianc\w*|overlap\w*|duplicat\w*|twice)\b/i.test(
        s
      ))
    .join(' ');
  if (
    quantities(names).some(
      (q) =>
        q.value &&
        q.kind !== 'date' &&
        [1, 1e3, 1e6, 1e9].some(
          (k) => near(Math.abs(q.value) / k, Math.abs(gap)) || near(Math.abs(q.value) / k, Math.abs(sum.value))
        )
    )
  )
    return 'a note below the table names the difference';
  // Scans read a comma as a point: "6.573" among "5,919" and "13,984".
  if (
    parts.some(([y]) => {
      const q = t.grid[y][c];
      return /^\D*\d{1,3}\.\d{3}\D*$/.test(q.raw.trim()) && near(sum.value + 999 * q.value, total.value);
    })
  )
    return 'one amount has a point where the others have a comma';
  const from = startsAt(t);
  if (from) return `the list starts at line ${from}, so its first lines stand elsewhere`;
  if (total.kind === 'money' && parts.some(([y]) => COUNTED.test(t.name(y))))
    return 'the rows are different kinds of things';
  if (SELECTION.test(t.lead) && !t.agrees) return 'the table shows a selection of the items';
  if (otherUnit(t, c, parts, total)) return 'one line is measured in another unit';
  if (worked(t, r, total, parts.map(([y]) => t.grid[y][c].value))) return 'the table says how the total is worked out';
  // A row of totals with fewer cells than the lines stands under the wrong columns, and one total may cover two
  // columns.
  const beside = range(0, t.width)
    .filter((k) => k !== c)
    .map((k) => parts.map(([y]) => t.grid[y][k]).filter((q) => q?.kind === total.kind))
    .filter((q) => q.length > 1)
    .map((q) => add(q).value);
  if (beside.some((b) => near(b, total.value))) return 'it fits the lines of another column';
  // Every cell of a spreadsheet or a CSV file has its address, so there an empty cell moves nothing. A web page says
  // how wide a row is.
  const cells = (y) => (/^[sc]\d+$/.test(t.rows[y].table) ? t.width : t.rows[y].span ?? t.rows[y].cells.length);
  const uneven = parts.filter(([y]) => cells(y) !== cells(parts[0][0])).length;
  const same = t.grid[r].some((q, k) => k !== c && q?.kind === total.kind && near(q.value, sum.value));
  if (same && cells(r) !== cells(parts[0][0])) return 'the row of totals stands under the wrong columns';
  const usual = commonest(parts.map(([y]) => cells(y)));
  const figures = t.grid[r].filter(Boolean).length;
  if (!t.agrees && figures > 1 && (cells(r) < usual || underNumbers(t, r, parts)))
    return 'the row of totals has a cell less than its lines, so it stands under the wrong columns';
  if (uneven > 0.2 * parts.length && new Set(parts.map(([y]) => cells(y))).size > 1 && t.width > 3)
    return 'cells are missing, so the columns do not line up';
  const first = Math.min(...parts.map(([y]) => y));
  const around = range(Math.max(0, first - 3), r);
  if (
    around.some(
      (y) =>
        cells(y) < Math.max(usual, cells(r)) &&
        t.grid[y].some((q) => q?.value && near(Math.abs(q.value), Math.abs(gap)))
    )
  )
    return 'a line with fewer cells than the others stands under the wrong columns';
  if (around.some((y) => t.rows[y].cells.some((x) => GLUED.test(x.text))))
    return 'empty cells ran together with the next amount, so the columns do not line up';
  // Another figure of a line with more cells than the others is the one that belongs here.
  if (
    parts.some(
      ([y]) =>
        cells(y) !== usual &&
        t.grid[y].some(
          (q, k) =>
            k !== c &&
            q?.kind === t.grid[y][c].kind &&
            Math.abs(sum.value - t.grid[y][c].value + q.value - total.value) <= slack + 1
        )
    )
  )
    return 'a line with more cells than the others stands under the wrong columns';
  if (
    range(first, r).some(
      (y) =>
        t.grid[y][c]?.value &&
        t.grid[y][c].kind !== total.kind &&
        (total.kind === 'percent' || t.grid[y][c].kind === 'percent')
    )
  )
    return 'some lines are written without the percent sign';
  if (beside.some((b) => b && near(b, -gap))) return 'it covers two columns';
  // The rows right below a smaller total often show the full one, or the amount that was set apart.
  if (
    gap > 0 &&
    range(r + 1, Math.min(t.rows.length, r + 5))
      .map((y) => t.grid[y][c])
      .some((q) => q && (near(q.value, sum.value) || near(q.value, gap)))
  )
    return 'the rows below show what was left out';
  return null;
}

/** The value that occurs most often, and of several the one that comes first. */
function commonest(list) {
  const count = new Map();
  for (const x of list) count.set(x, (count.get(x) ?? 0) + 1);
  const most = Math.max(...count.values());
  return list.find((x) => count.get(x) === most);
}

/** "Total Shares Purchased" over a list in which one column says "Buy" and "Sell". */
function bothWays(t, r, c, parts) {
  const ways = [
    /^\W*(?:buy|bought|purchased?|acquired|deposits?|inflows?|debits?|received|in)\W*$/i,
    /^\W*(?:sell|sold|sales?|disposed|withdrawals?|outflows?|credits?|paid|out)\W*$/i
  ];
  const word =
    /\b(?:buy|bought|purchase[sd]?|acquired|deposits?|inflows?|debits?|received|sell|sold|sales?|disposed|withdrawals?|outflows?|credits?|paid)\b/i;
  return word.test(t.label(r, c)) &&
    range(0, t.width).some((k) => ways.every((w) => parts.some(([y]) => !t.grid[y][k] && w.test(t.textAt(y, k)))));
}

/**
 * "Total net debt" is the total debt further up less the cash in between, and "Total distributions" the preferred
 * return plus the cash that is left.
 */
function fromEarlier(t, r, c, parts, total) {
  const first = Math.min(...parts.map(([y]) => y));
  const mine = new Set(parts.map(([y]) => y));
  const earlier = range(0, r).filter((y) => t.grid[y][c]?.value && t.isTotal(y, c) && !mine.has(y)).slice(-4);
  const lines = [...parts.map(([y]) => y), ...range(Math.max(0, first - 3), first)]
    .filter((y) => t.grid[y][c]?.value && !earlier.includes(y))
    .slice(0, 12)
    .map((y) => t.grid[y][c]);
  const minus = (q) => ({ lo: -q.hi, hi: -q.lo, value: -q.value });
  const rest = parts.filter(([y]) => !t.isTotal(y, c));
  const own = parts.length > 2 &&
    rest.every(([y]) => /^\W*(?:net|balance|surplus|deficit|excess|cash\s+flow)\b/i.test(t.name(y)))
    ? parts.filter(([y]) => t.isTotal(y, c)).slice(-6).map(([y]) => t.grid[y][c])
    : [];
  // two of the totals above it, without the net figure between them
  if (own.some((a, i) => own.slice(i + 1).some((b) => [add([a, b]), add([a, minus(b)])].some((x) => meets(x, total)))))
    return true;
  return earlier.some((y) =>
    lines.some(
      (q, i) =>
        [q, minus(q)].some((x) => meets(add([t.grid[y][c], x]), total)) ||
        lines.slice(i + 1).some((p) => meets(add([t.grid[y][c], minus(q), minus(p)]), total))
    ));
}

/**
 * "-----------15,590,434": empty cells of a scan or of a plain-text table that ran together with the amount after them.
 */
const GLUED = /^\s*[\u2010-\u2015-](?:\s*[\u2010-\u2015-])+\s*\(?\s*[$€£₹]?\s*\d/;

/**
 * An amount of money under the numbers of the lines, 1, 2, 3: the row of totals has no number of its own, so all its
 * cells moved to the left.
 */
function underNumbers(t, r, parts) {
  return range(0, t.width).some((k) => {
    const n = parts
      .map(([y]) => t.grid[y][k])
      .filter((q) => q?.kind === 'number' && Number.isInteger(q.value) && q.value > 0 && q.value < 1000)
      .map((q) => q.value);
    return t.grid[r][k]?.kind === 'money' &&
      n.length > 1 &&
      n.length >= 0.6 * parts.length &&
      n.slice(1).every((v, i) => v > n[i] && v - n[i] < 4);
  });
}

/**
 * The number of the first line of a schedule of payments that begins in the middle, such as with payment 20 on 1
 * September.
 */
function startsAt(t) {
  const lines = range(0, t.rows.length).filter((y) => /^\W*\d{1,3}\W*$/.test(t.textAt(y, 0)));
  const n = lines.map((y) => Number(t.textAt(y, 0).replace(/\D/g, '')));
  return n.length > 2 &&
    n[0] > 2 &&
    n.every((x, k) => x === n[0] + k) &&
    lines.every((y) => quantities(t.textAt(y, 1))[0]?.kind === 'date')
    ? n[0]
    : 0;
}

/**
 * A column such as "mol%, mol%, ppm": leaves out the lines that are measured in something else, and looks whether the
 * rest fits.
 */
function otherUnit(t, c, parts, total) {
  return range(0, t.width).some((k) => {
    const units = parts.map(([y]) => (t.grid[y][k] ? '' : t.textAt(y, k).trim()));
    const most = commonest(units.filter((u) => u && u.length <= 14));
    if (k === c || !most || units.filter((u) => u === most).length < 0.6 * units.length) return false;
    const same = parts.filter((_, n) => units[n] === most);
    return same.length > 1 && same.length < parts.length && meets(add(same.map(([y]) => t.grid[y][c])), total);
  });
}

/**
 * "Implementation fee + 5 years at the base rate = $1,200,000 + $13,550,000", written next to the total. A note that
 * adds up the lines of the table itself, with one of them changed, explains nothing: then the note and the table
 * disagree.
 */
function worked(t, r, total, lines) {
  // "PA ($87,500) + SI ($1,245,000)"
  const note = t.rows[r].cells.map((x) => x.text).filter((x) => x.includes('+')).join(' | ');
  const q = quantities(note, { table: true }).map(
    (x) => (x.value < 0 ? { ...x, value: -x.value, lo: -x.hi, hi: -x.lo } : x)
  );
  for (let a = 0; a < q.length; a++) {
    const run = [q[a]];
    for (
      let b = a + 1;
      b < q.length && /^[^+|;=]{0,45}\+[^+|;=\d]{0,25}$/.test(note.slice(q[b - 1].end, q[b].start));
      b++
    ) {
      run.push(q[b]);
      if (meets(add(run), total))
        return run.filter((x) => lines.includes(x.value)).length < Math.max(2, 0.6 * run.length);
    }
  }
  return false;
}

/** One line whose absence, or whose sign, would make the total right: is there a reason for it in the names? */
export function lineExplained(t, r, c, y, others, flipped) {
  const name = t.name(y);
  const label = t.label(r, c);
  if (flipped)
    return DEDUCTED.test(t.label(y, c))
      ? 'a line that is meant to be taken off'
      : t.isTotal(y, c) && others.every((k) => t.isTotal(k, c))
        ? 'it is the difference between two totals'
        : null;
  if (CHOICE[0].test(label) && CHOICE[1].test(name)) return 'the total names a narrower group';
  // "GST (18%)" of 180 within a price of 1,180
  const rate = ADDED.test(name) ? Number(/(?<![\d.])(\d{1,2}(?:\.\d+)?)\s?%/.exec(name)?.[1] ?? 0) / 100 : 0;
  const [part, whole] = [t.grid[y][c], t.grid[r][c]].map((q) => Math.abs(q.value));
  if (rate && Math.abs((whole * rate) / (1 + rate) - part) <= Math.max(1, 0.002 * part))
    return 'the other amounts contain it';
  const span = /\b(?:FY|CY)?\s?((?:19|20)\d\d)\s*(?:[\u2013\u2014-]|to|through)\s*(?:FY|CY)?\s?((?:19|20)\d\d)\b/i.exec(
    label
  );
  const year = /\b(?:FY|CY)?((?:19|20)\d\d)\b/i.exec(name)?.[1];
  // "TOTAL FY2019-FY2022" and a line for FY2023
  if (span && year && (year < span[1] || year > span[2])) return 'the total names the years it covers';
  if (joins(t, y, others)) return 'the line puts two other lines together';
  if (
    /\b(?:pro\s?forma|to\s+be\s+issued|new\s+money|post-?(?:closing|money)|proposed|hypothetical|if\s+exercised|as[-\s]converted)\b/i.test(
      name
    )
  )
    return 'the line belongs to a later state of things';
  // "Scope 2 (location-based)" and "Scope 2 (market-based)" are two measures of one thing. A total uses one of them.
  const base = (k) => {
    const [, a, b] = /^(.{3,}?)\s*[([\u2013\u2014:-]\s*(.+?)\W*$/.exec(t.name(k)) ?? [];
    return b && a.toLowerCase();
  };
  const mine = base(y);
  return mine && others.some((k) => k !== y && base(k) === mine) ? 'two measures of one thing' : null;
}

/** "Meridian + Lakeshore (Combined)" repeats the lines of Meridian and of Lakeshore. */
export function joins(t, y, others) {
  const name = t.name(y);
  const names = name
    .replace(/\([^)]*\)/g, '')
    .split(/\s*(?:\+|&|\band\b)\s*/i)
    .map((s) => s.replace(/^\W+|\W+$/g, '').toLowerCase())
    .filter((s) => s.length > 2);
  return /\b(?:combined|together|merged)\b/i.test(name) ||
    (names.length > 1 && names.every((s) => others.some((k) => k !== y && t.name(k).toLowerCase().includes(s))));
}

/** A row that breaks the rule of its table. `bad` and `good` are lists of rows with { r, x: what the rule gives }. */
export function rowExplained(t, k, parts, { r, x }, good, bad, op) {
  const total = t.grid[r][k];
  const gap = x.value - total.value;
  const half = (x.hi - x.lo) / 2;
  if (Math.abs(gap) - half - (total.hi - total.lo) / 2 < half / 4) return 'only the rounding differs';
  if (bad.filter((b) => b.r !== r && Math.abs(b.x.value - t.grid[b.r][k].value - gap) <= 1e-6 * Math.abs(gap)).length)
    return 'other rows differ by the same amount, so they follow another rule';
  // An entry in a column that is empty wherever the rule holds means the rule was never tested on such a row.
  const filled = (y, c) => !!t.grid[y][c]?.value;
  if (
    range(0, t.width).some(
      (c) =>
        c !== k &&
        t.grid[r][c]?.kind === total.kind &&
        filled(r, c) &&
        t.rows.length > 4 &&
        good.every((g) => !filled(g.r, c))
    )
  )
    return 'it has an entry the other rows do not have';
  // One more column makes this row fit, and the rows that fit already still do: "scheduled hours - maintenance -
  // downtime".
  const with_ = (y, v, c, s) => {
    const g = t.grid[y][c];
    return g
      ? { lo: v.lo + (s > 0 ? g.lo : -g.hi), hi: v.hi + (s > 0 ? g.hi : -g.lo), value: v.value + s * g.value }
      : v;
  };
  if (
    op !== '*' &&
    range(0, t.width).some(
      (c) =>
        c !== k &&
        !parts.includes(c) &&
        t.grid[r][c]?.value &&
        t.grid[r][c].kind === total.kind &&
        [1, -1].some(
          (s) => meets(with_(r, x, c, s), total) && good.every((g) => meets(with_(g.r, g.x, c, s), t.grid[g.r][k]))
        )
    )
  )
    return 'another column explains it';
  // "Share at 65%" stays 65% of the revenue in every row, also in the one row whose effective share is 60%.
  const ratio = (y, o) => (t.grid[y][o]?.value ? t.grid[y][k].value / t.grid[y][o].value : NaN);
  if (op === '*' && parts.some((o) => good.every((g) => Math.abs(ratio(g.r, o) / ratio(r, o) - 1) < 1e-4)))
    return 'the column is a fixed share of another one';
  const rest = range(0, t.width).filter((c) => c !== k && !parts.includes(c) && t.grid[r][c]?.value);
  const equal = (a, b) => !a?.value || (b && Math.abs(a.value - b.value) <= 1e-9 * Math.abs(a.value));
  const run = {
    '*': times,
    '+': (u, v) => ({ lo: u.lo + v.lo, hi: u.hi + v.hi }),
    '-': (u, v) => ({ lo: u.lo - v.hi, hi: u.hi - v.lo })
  }[op];
  const order = (v) => ({ lo: Math.min(v.lo, v.hi), hi: Math.max(v.lo, v.hi) });
  // The other rows cannot tell two columns apart, and the second one makes this row fit.
  if (
    parts.length === 2 &&
    rest.some((c) =>
      parts.some((p, n) => {
        const pair = parts.map((q, m) => t.grid[r][m === n ? c : q]);
        return t.grid[r][c].kind === t.grid[r][p]?.kind &&
          pair.every(Boolean) &&
          meets(order(run(...pair)), total) &&
          good.every((g) => equal(t.grid[g.r][c], t.grid[g.r][p]));
      }))
  )
    return 'another column holds the figure that fits';
  // 24.97% written as 24.9%: the last digit was cut off instead of rounded.
  if (op === '*' && parts.some((c) => t.grid[r][c]?.kind === 'percent') && Math.abs(gap) <= 2.2 * half)
    return 'a percentage was cut off instead of rounded';
  // A row right next to it shows the difference, such as a transfer between two classes of assets.
  if (
    range(Math.max(0, r - 3), Math.min(t.rows.length, r + 4)).some(
      (y) =>
        y !== r &&
        t.grid[y].filter(Boolean).length <= 2 &&
        t.grid[y].some((q) => q && Math.abs(Math.abs(q.value) - Math.abs(gap)) <= 1e-6 * Math.abs(gap))
    )
  )
    return 'the difference is shown next to it';
  // Another span of columns gives the stated figure.
  return range(0, k - 1).some((a) => {
    const wide = add(range(a, k).map((c) => t.grid[r][c]).filter((v) => v?.kind === total.kind));
    return meets(wide, total) || meets({ lo: -wide.hi, hi: -wide.lo }, total);
  })
    ? 'another span of columns explains it'
    : null;
}
