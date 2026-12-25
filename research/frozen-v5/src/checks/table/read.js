// Reads a table into figures and names. It never assumes a layout.
import { quantities } from '../../quantity.js';

export const TOTAL =
  /^\W*(?:(?:grand|revised|adjusted|final|interim|running|overall|aggregate|combined|net|section|category)\s+)*(?:sub[-\s]?)?totals?\b|\bsub[-\s]?totals?\b|\(total\)\W*$/i;
/** "Total suspended solids" and "Total phosphorus" are measured, not added up. */
const MEASURED =
  /\btotal\s+(?:\w+\s+)?(?:suspended|dissolved|organic|settleable|volatile|kjeldahl|coliforms?|recoverable|petroleum|residual|solids|hardness|alkalinity|phosphor\w*|nitrogen|ammonia|chlorine|cyanides?|fluorides?|chlorides?|sul(?:f|ph)(?:ate|ide)s?|nitrates?|nitrites?|benzene|toluene|naphthalene|copper|lead|zinc|mercury|arsenic|cadmium|chromium|iron|nickel|selenium|silver|metals|protein|bilirubin|cholesterol|xylenes?|voc|pah|pcb|pfas)s?\b/i;
/** "TY 2021 Total Deficiency", "Phase 2 Total": a total that names its period or its part first. */
const OF_ONE =
  /^\W*(?:(?:(?:TY|FY|CY|PY|tax\s+year|fiscal\s+year|calendar\s+year|year)\s*)?(?:19|20)\d\d|(?:Q[1-4]|H[12])(?:\s+(?:19|20)\d\d)?|(?:phase|part|section|schedule|tranche|class|group|tier|building|unit|lot|month|week)\s+[\w.-]{1,4})\s+(?:sub-?)?totals?\b/i;
/** Lines that repeat amounts already listed, by their own words or by convention. */
export const MEMO =
  /^\W*(?:combined|memo|of\s+which|thereof|incl(?:uding|udes|\.)|qualified\s+dividends|tax-exempt\s+interest)|\b(?:subset\s+of|included\s+(?:above|in\s+(?:the\s+)?(?:above|line|total))|non-?add|for\s+reference)\b/i;
/** The headings of a bill: a number of things, the price of one, and what they cost. */
const OF =
  '(?:hours?|hrs?\\.?|units?|days?|weeks?|months?|nights?|shares?|pieces?|items?|pages?|persons?|sq\\.?\\s*ft\\.?)';
// "Item" names the lines, "Items" counts them
const MANY =
  '(?:hours|hrs\\.?|units|days|weeks|months|nights|shares|pieces|items|pages|persons|people|guests|tickets|copies|sq\\.?\\s*ft\\.?)';
export const COUNT = new RegExp(
  `^(?:qty\\.?|quantity|(?:billable\\s+|billed\\s+)?${MANY}(?:\\s+(?:worked|billed|sold|ordered|shipped|purchased|issued))?|pcs\\.?|seats|licen[cs]es|(?:no\\.?|number)\\s+of\\s+\\w+|shares\\s+(?:to\\s+be\\s+)?(?:issued|sold|purchased))$`,
  'i'
);
export const PRICE = new RegExp(
  `^(?:(?:hourly|unit|daily|billing|weekly|nightly)\\s+)?(?:rate|price|cost|fee)(?:\\s*(?:per|/|an?)\\s*${OF})?$|^(?:price|cost|rate)\\s+each$|^each$`,
  'i'
);
export const AMOUNT =
  /^(?:(?:line|net|total|extended|gross|aggregate)\s+)?(?:amount|total|cost|price|value|fees?|charges?|sum|consideration|purchase\s+price)(?:\s+(?:due|payable|billed))?$/i;
/** A heading without its unit or currency in brackets: "Amount ($)", "Rate (per hour)". */
export const plainHeading = (s) =>
  s.replace(/\([^()]*\)/g, ' ').replace(/[*_:$€£₹#]/g, ' ').replace(/\s+/g, ' ').trim();
export const STATISTIC =
  /\b(?:mean|median|min(?:imum)?|max(?:imum)?|average|avg|low|high|quartile|percentile|range|stub|partial|pro[-\s]?rat\w*|totals?|sum)\b/i;
/** Cells that stand in the place of a figure and name nothing. */
const PLACEHOLDER =
  /^\W*(?:n\/?a|t\.?b\.?[da]\.?|nil|none|yes|no|unknown|pending|open|varies|various)\b[^\p{L}]*(?:\([^)]*\))?\W*$/iu;
export const NOTHING = /^[\s\u2010-\u2015-]*$|^(?:n\/?a|nil|none|0)$/i;

export const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
export const letter = (i) => (i < 26 ? 'abcdefghijklmnopqrstuvwxyz'[i] : `a${i}`);
export const meets = (a, b) => a.lo <= b.hi + 1e-9 * Math.abs(b.hi) && b.lo <= a.hi + 1e-9 * Math.abs(a.hi);
/** The product of two figures, with the room that their rounding leaves. */
export const times = (a, b) => {
  const ends = [a.lo * b.lo, a.lo * b.hi, a.hi * b.lo, a.hi * b.hi];
  return { value: a.value * b.value, lo: Math.min(...ends), hi: Math.max(...ends) };
};
export const add = (list) =>
  list.reduce((s, x) => ({ lo: s.lo + x.lo, hi: s.hi + x.hi, value: s.value + x.value }), { lo: 0, hi: 0, value: 0 });
const unitOf = (v) => {
  let u = 1;
  const n = Math.round(Math.abs(v));
  if (!n) return 1;
  while (n % (u * 10) === 0) u *= 10;
  return u;
};
/** A total such as 9,176,000 over lines such as 9,175,800 is rounded, not wrong. */
export function rounded(total, sum, lines) {
  const u = unitOf(total.value);
  const gap = Math.abs(sum.value - total.value);
  return u >= 100 &&
    gap <= u / 2 &&
    gap <= 0.0035 * Math.abs(total.value) &&
    lines.some((q) => unitOf(q.value) * 10 <= u);
}

/**
 * True when a stated figure looks like a slip of the pen: one digit, or two neighbours swapped, away from the right
 * one.
 */
export function slipped(stated, right) {
  const a = stated.raw.replace(/\D/g, '');
  const unit = Math.abs(stated.value) / Number(a);
  const b = String(Math.round(Math.abs(right) / unit));
  const off = [...a].map((x, i) => (x !== b[i] ? i : -1)).filter((i) => i >= 0);
  return a.length === b.length &&
    (
      off.length === 1 ||
      (off.length === 2 && off[1] === off[0] + 1 && a[off[0]] === b[off[1]] && a[off[1]] === b[off[0]])
    );
}

/** A figure as a reader sees it, with the minus that stands outside the digits. */
export const said = (q) => (q.value < 0 && !/[-(\u2212]/.test(q.raw) ? '-' : '') + q.raw.trim();

/** The one figure of a cell, or null. "$8,550,000 (est.; 5 years x $1,710,000)" counts as $8,550,000. */
export function single(cell) {
  let t = cell?.text ?? '';
  const lead = /^([^()A-Za-z]{1,30}(?:thousand|million|billion|crore|lakh|mm|bn|[KMB])?)\s*\((?=[^)]*[A-Za-z%])[^)]{2,}\)\W*$/i.exec(
    t
  );
  if (lead && /\d/.test(lead[1])) t = lead[1];
  if (/^\s*\d{1,2}\s*\)\s*$/.test(t)) return null; // "1)" is a footnote mark
  if (/^\W*(?:[CSI]?GST|UTGST|VAT|TDS|HST|PST|QST|tax|tip)\b.*%/i.test(t)) return null; // "GST (18%)" is a name
  // "2x ACV" and "2x TCV" are multiples of different things, and "$10.00 + interest" is no figure
  if (/\d\s?[x\u00d7]\s*\p{L}|\d\s*\+\s*\p{L}/iu.test(t)) return null;
  // "---$75,000,000" is three empty cells and an amount
  if (/^\s*[-\u2010-\u2015](?:\s*[-\u2010-\u2015])+\s*[$€£₹\d]/.test(t)) return null;
  if (!t || t.length > 40 || /[A-Za-z]{4,}/.test(t.replace(/thousand|million|billion|crore|lakh|percent/gi, '')))
    return null;
  const q = quantities(t, { table: true });
  return q.length === 1 && q[0].kind !== 'date' ? q[0] : null;
}

export function readTable(file, rows) {
  const width = Math.max(...rows.map((r) => r.cells.length));
  const grid = rows.map((r) => range(0, width).map((c) => single(r.cells[c])));
  // a heading row of years
  for (const g of grid)
    if (g.every((q) => !q || (q.kind === 'number' && /^\s*(?:19|20)\d\d\s*$/.test(q.raw)))) g.fill(null);
  // the numbers of the weeks, or of the columns: 1, 2, 3
  for (const g of grid.slice(0, 4)) {
    const n = g.filter(Boolean);
    if (n.length > 1 && n.every((q, i) => /^\s*\d{1,2}\s*$/.test(q.raw) && (!i || q.value === n[i - 1].value + 1)))
      g.fill(null);
  }
  const textAt = (r, c) => rows[r].cells[c]?.text ?? '';
  const words = rows.map(() => []);
  const heads = range(0, width).map((c) => textAt(0, c));
  const middle = heads.some((h) => /\b(?:mean|median|average|avg)\b/i.test(h));
  const t = {
    file,
    rows,
    grid,
    width,
    textAt,
    // the same without capitals and outer spaces, kept because every subtotal looks through all names
    wordsAt: (r, c) => (words[r][c] ??= textAt(r, c).trim().toLowerCase()),
    // Columns of statistics, such as "Low | Median | High", have no totals.
    statistic: heads.map(
      (h) =>
        /\b(?:mean|median|average|avg|percentile|quartile|rank)\b/i.test(h) ||
        (middle && /\b(?:low|high|min|max|minimum|maximum|range)\w*\b/i.test(h))
    ),
    // The words that name a figure: the first text of the nearest run of text cells to its left.
    label(r, c = width) {
      const words = (k) => !grid[r][k] && /[A-Za-z]{2}/.test(textAt(r, k)) && !(k && PLACEHOLDER.test(textAt(r, k)));
      let k = c - 1;
      while (k >= 0 && !words(k)) k--;
      let at = k;
      for (; k >= 0 && !grid[r][k]; k--) if (words(k)) at = k;
      return (at >= 0 ? textAt(r, at) : rows[r].cells.find((x) => x.text)?.text ?? rows[r].at).slice(0, 70);
    },
    name: (r) =>
      (rows[r].cells.find((x, k) => !grid[r][k] && /[A-Za-z]/.test(x.text))?.text ?? rows[r].at).slice(0, 70),
    // A row with figures this reader cannot make sense of, as opposed to a heading such as "FY2022 ($M)".
    illegible: (r) =>
      r > 0 &&
      rows[r].cells.some(
        (x, c) =>
          c > 0 &&
          !grid[r][c] &&
          /\d/.test(x.text) &&
          (
            /[$€£₹]\s?\d|\d,\d{3}/.test(x.text) ||
            !/\b(?:FY|CY|Q[1-4]|H[12]|(?:19|20)\d\d|years?|quarters?|periods?|months?|series|class|section|tab|notes?)/i.test(
              x.text
            )
          )
      ),
    unreadable: (r, c) => !grid[r][c] && /\d/.test(textAt(r, c)),
    // an empty spreadsheet row
    gapAbove: (r) => r > 0 && typeof rows[r].table === 'string' && rows[r].row - rows[r - 1].row > 1
  };
  // A column that only counts the lines: 1, 2, 3.
  t.counter = range(0, width).find((c) => {
    const n = grid.map((g) => g[c]).filter(Boolean);
    return n.length > 4 &&
      n.every((q) => q.kind === 'number' && /^\D{0,2}\d{1,3}\D{0,2}$/.test(q.raw.trim())) &&
      n.slice(1).filter((q, i) => q.value - n[i].value === 1).length >= 0.8 * (n.length - 1);
  });
  // "33 | Air Line Installation (Total)" is a line with a number of its own.
  t.isTotal = (r, c) => {
    const s = t.label(r, c);
    return (TOTAL.test(s) || (r === rows.length - 1 && OF_ONE.test(s))) &&
      !MEASURED.test(s) &&
      !(t.counter !== undefined && grid[r][t.counter] && /\(total\)\W*$/i.test(s));
  };
  // Only the words before the first figure name a line. A note such as "Includes tips" further right does not.
  t.isMemo = (r) => {
    const first = grid[r].findIndex(Boolean);
    return rows[r].cells.slice(0, first < 0 ? undefined : first).some((x) => MEMO.test(x.text.slice(0, 120)));
  };
  return t;
}

/** Builds the proposal: the stated figure is "a", the figures it is compared with are b, c, d... */
export function proposal(t, [r, c], parts, formula, rest) {
  const used = [...new Set([r, ...parts.map((p) => p[0])])];
  const place = new Map(used.map((y, i) => [y, i]));
  const figures = {};
  const exhibits = used.map((y) => ({ file: t.file.name, at: t.rows[y].at, quote: t.rows[y].text, mark: [] }));
  [[r, c], ...parts].forEach(([y, x], i) => {
    // Count which occurrence of the same figure this is, reading the row from left to right.
    const raw = t.grid[y][x].raw.trim();
    const before = t.rows[y].cells.slice(0, x).map((k) => k?.text ?? '').join(' | ');
    const nth = quantities(before, { table: true }).filter((q) => q.raw.trim() === raw).length;
    const exhibit = place.get(y);
    const at = quantities(t.rows[y].text, { table: true }).filter((q) => q.raw.trim() === raw)[nth];
    figures[letter(i)] = { exhibit, raw, ...(nth && { nth }) };
    if (at) exhibits[exhibit].mark.push([at.start, at.end]);
  });
  return { rule: 'formula', exhibits, proof: { stated: 'a', formula, figures }, ...rest };
}
