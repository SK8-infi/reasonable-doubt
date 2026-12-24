// A list such as "Rent: $2,000", line by line, is a table without lines around it. This file reads such lists and hands
// them to the checks of tables, which know when a total may differ from its lines.
import { quantities, show } from '../quantity.js';
import { entry } from '../entry.js';
import { readTable, proposal, meets, plainHeading, TOTAL, COUNT, PRICE, AMOUNT } from './table/read.js';
import { totals } from './table/totals.js';
import { rates } from './table/rates.js';
import { LONGEST, brief, known, near, remember } from './passage.js';

const MOST = 400; // lines of a list
const PLAIN =
  /^(?:(?:grand|overall)\s+)?total(?:\s+(?:amount|due|payable|costs?|price|sum|bill|to\s+pay|expenses|fees))*$/i;

const row = (block, start, text, is) => ({
  at: block.at,
  text,
  cells: is ? [{ text: is.name }, { text: is.amount }] : [{ text }],
  ...is,
  table: 0,
  block,
  start
});
/** The lists of a paper, each as rows with two cells. A line without an amount is a heading in between. */
export function* listsOf(file) {
  let rows = [];
  const close = function* () {
    // a long run of bills is cut behind each total
    const lists = [[]];
    for (const x of rows) {
      lists.at(-1).push(x);
      if (rows.length > MOST && x.cells.length > 1 && PLAIN.test(x.name.trim())) lists.push([]);
    }
    rows = [];
    for (const list of lists) {
      while (list.length && list.at(-1).cells.length < 2) list.pop();
      if (list.length <= MOST && list.filter((x) => x.cells.length > 1).length > 1) yield list;
    }
  };
  for (const block of file.blocks) {
    if (block.cells) {
      yield* close();
      continue;
    }
    let from = 0;
    for (const line of block.text.split('\n')) {
      const start = from;
      from += line.length + 1;
      if (!line.trim()) continue;
      const is = entry(line);
      const heads = !is && !/\d/.test(line) && line.length <= 80 && !/[.!?;,]\s*$/.test(line);
      if (is || (heads && rows.length)) rows.push(row(block, start, line, is));
      else if (!heads) yield* close();
    }
  }
  yield* close();
}

// "which is $500" and "The deposit is 50% of $1,000" name nothing
const NO_NAME =
  /\b(?:is|are|was|were|be|has|have|had|will|which|that|this|it|we|you|they|he|she|i|who|what|if|when|for|from|to|by|but|not|because|pays?|paid|costs?)\b/i;
// "The net price is $4,000", "GST at 18% comes to 9,000"
const SAYS =
  /^(?:(?:the|our|your|this|a|an|and|so|then|plus|less|with|in)\s+)*(?<name>[^:]*?)\s+(?:is|are|was|were|of|equals|(?:comes|amounts|adds\s+up)\s+to)\s+(?<amount>\S+(?:\s\S+)?)$/i;
/**
 * A bill in one line or in a few sentences: "Subtotal $80, tip 20% $18, total $98", or "The net price is $4,000. VAT is
 * $900 (20%). The total is $4,900." Every piece with a figure has to be a name with an amount.
 */
function* inOneLine(file) {
  for (const block of file.blocks) {
    const t = block.text;
    if (block.cells || t.length > LONGEST || !/\d\s?%/.test(t)) continue;
    const rows = [];
    let from = 0;
    let other = false;
    for (const m of [...t.matchAll(/[.;,]\s+|\n|[.;,]?\s*$/g)]) {
      const piece = t.slice(from, m.index);
      const start = from;
      from = m.index + m[0].length;
      if (!/\d/.test(piece)) continue;
      const said = SAYS.exec(piece)?.groups;
      const is = entry(piece) ?? (said && entry(`${said.name}: ${said.amount}`));
      if (!is || NO_NAME.test(is.name)) other = true;
      else rows.push(row(block, start, piece, { ...is, mark: '' }));
    }
    if (!other && rows.length > 1) yield Object.assign(rows, { oneLine: true });
  }
}

/** Puts the lines of one paragraph into one quotation. */
function gathered(d, rows) {
  const exhibits = [];
  const used = new Set();
  const places = d.exhibits.map((e) => {
    const same = rows.filter((x) => x.text === e.quote);
    const row = same.find((x) => x.at === e.at && !used.has(x)) ?? same[0];
    used.add(row);
    return row;
  });
  const figures = Object.fromEntries(Object.entries(d.proof.figures).map(([k, f]) => [k, { ...f }]));
  for (const block of new Set(places.map((x) => x.block))) {
    const mine = places.filter((x) => x.block === block);
    const from = Math.min(...mine.map((x) => x.start));
    const to = Math.max(...mine.map((x) => x.start + x.text.length));
    const quote = block.text.slice(from, to);
    const all = quantities(quote);
    const exhibit = exhibits.length;
    exhibits.push({ file: d.exhibits[0].file, at: block.at, quote });
    for (const [k, f] of Object.entries(d.proof.figures)) {
      const row = places[f.exhibit];
      if (row.block !== block) continue;
      const own = quantities(row.text, { table: true }).filter((q) => q.raw.trim() === f.raw)[f.nth ?? 0];
      const nth = all.filter((q) => q.raw.trim() === f.raw && q.start < row.start - from + own.start).length;
      figures[k] = { exhibit, raw: f.raw, ...(nth && { nth }) };
    }
  }
  return { ...d, exhibits, proof: { ...d.proof, figures } };
}

const NUMBERED = /\d|[a-z][.)]/i;
/**
 * Whether a total has a reason of its own: "Total: 156 + 38 = 194" is worked out in its line, "Total Equity: $6 million
 * (Enterprise Value minus Debt)" says so in its note, and "3. Total Equity" goes on with a list whose "2." has bullets.
 */
function own({ name, note, mark }, total, parts) {
  if (/\bbase\b/i.test(name)) return true;
  if (/\d\s*[+\u00d7]/.test(name) || /\b(?:minus|less|net|times|multiplied|excl\w*|incl\w*)\b|[\u00d7+]/i.test(note))
    return true;
  const told = quantities(note).filter((q) => q.kind === total.kind);
  if (told.length > 1 && near(told.reduce((n, q) => n + q.value, 0), total.value)) return true;
  return NUMBERED.test(mark) && parts.length > 0 && !parts.some((x) => NUMBERED.test(x.mark));
}

/** The figures of a list and of the passages beside it. A discount or a tax may stand there. */
function beside(file, rows) {
  const [first, last] = [rows[0], rows.at(-1)].map((x) => file.blocks.indexOf(x.block));
  return file.blocks.slice(Math.max(0, first - 2), last + 4).flatMap((b) => (b.cells ? [] : quantities(b.text)));
}

/** "Quantity: 12", "Unit price: $250", "Total: $3,200", one below the other. */
function* product(t) {
  const names = t.rows.map((x, r) => (t.grid[r][1] ? plainHeading(x.cells[0].text) : ''));
  for (let r = 2; r < names.length; r++) {
    const [count, price] = COUNT.test(names[r - 2]) ? [r - 2, r - 1] : [r - 1, r - 2];
    if (!COUNT.test(names[count]) || !PRICE.test(names[price]) || !AMOUNT.test(names[r])) continue;
    const [n, p, a] = [count, price, r].map((i) => t.grid[i][1]);
    if (n.kind !== 'number' || p.kind !== a.kind || p.kind === 'percent' || !a.value) continue;
    const x = { lo: n.lo * p.lo, hi: n.hi * p.hi, value: n.value * p.value };
    const gap = Math.abs(x.value - a.value);
    t.tally.sums++;
    if (meets(x, a) || gap < 0.001 * a.value || gap > 0.9 * a.value) continue;
    // a discount, a tax or a fee
    const changed = (q) =>
      q.kind === 'percent'
        ? [x.value * (1 - q.value), x.value * (1 + q.value)]
        : [x.value - q.value, x.value + q.value];
    if (beside(t.file, t.rows).some((q) => changed(q).some((v) => near(v, a.value)))) continue;
    yield {
      r,
      c: 1,
      gap,
      ...proposal(t, [r, 1], [[count, 1], [price, 1]], 'b*c', {
        title: `${n.raw.trim()} \u00d7 ${p.raw.trim()} is ${show(x.value, a.kind, a.raw)}, not ${a.raw.trim()}`,
        premise: 'The three lines name a number, a price and what they come to.',
        ask: 'Which of these figures is wrong?',
        weight: 82
      })
    };
  }
}

export function* listArithmetic(file, files, tally) {
  const short = brief(file);
  for (const rows of [...listsOf(file), ...inOneLine(file)]) {
    const t = { ...readTable(file, rows), tally, lead: '', tail: '' };
    t.excuse = () => {};
    for (const g of t.grid) g[0] = null; // "2024: $1.6 million" is the amount of a year
    const done = new Set();
    // the sums of a sentence are the business of other checks
    const adds = !rows.oneLine && rows.slice(2).some((x) => x.cells.length > 1 && TOTAL.test(x.cells[0].text));
    for (const { r, c, slack, ...d } of [...rates(t, done, short), ...(adds ? totals(t, done) : []), ...product(t)]) {
      const { block, start, text } = rows[r];
      const parts = rows.filter((x) => x !== rows[r] && d.exhibits.some((e) => e.quote === x.text && e.at === x.at));
      if (own(rows[r], t.grid[r][c], parts)) continue;
      // Nothing shows that the lines of a list belong together, as the frame of a table does. So a wide gap is no doubt
      // here, unless the list is all there is.
      if (d.loose && !(short && PLAIN.test(rows[r].name.trim()))) continue;
      const q = { start: start + text.lastIndexOf(t.grid[r][c].raw.trim()) };
      if (known(tally, file, block, q)) continue;
      remember(tally, file, block, q);
      yield { ...gathered(d, rows), gap: Math.abs(d.gap), loose: false };
    }
  }
}
