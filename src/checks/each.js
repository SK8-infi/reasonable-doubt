// "500,000 units ... The price is $6.00 per unit, for a total value of $2.75 million." The price and the total stand in
// one sentence, the number of pieces in another one, or in the definition of "Shares".
import { figuresOf } from '../quantity.js';
import { bySentence, rounded, sum, remember } from './passage.js';

const PIECE = '(?:share|unit|warrant|option|ads|ton|barrel|acre|square\\s+foot|licen[cs]e|seat)';
const PIECES = '(?:shares|units|warrants|options|adss|tons|barrels|acres|square\\s+feet|licen[cs]es|seats)';
const EACH = new RegExp(`^\\s*(?:/|(?:per|a|an|each|for\\s+each)\\s+)\\s*(?:[\\w-]+\\s+){0,2}?(?<piece>${PIECE})\\b`, 'i');
const TOTAL =
  /\b(?:for|with|in|at|or|being|representing)\s+(?:an?\s+|the\s+)?(?:aggregate|total)\s+(?:[\w-]+\s+){0,4}?(?:of\s+)?(?:approximately\s+|about\s+)?$/i;
// a price that is not paid for all of them, or not only that
const OTHER =
  /\b(?:plus|less|except|exclud\w+|includ\w+|increas\w+|adjust\w+|thereafter|initial|premium|discount|minimum|maximum|up\s+to|exceed|greater|lesser|average|enterprise|excess|difference|spread|exercise|cancel\w*|tranche|first|second|remaining|balance|installments?)\b/i;
const FAR = 0.12; // totals further away belong to another number

/** The numbers of pieces that a paper names, by their value. */
function counts(file, piece) {
  const stem = piece.toLowerCase().replace(/\s+/g, ' ').replace('foot', 'feet');
  const many = new RegExp(`^\\)?\\s*(?:[\\w-]+\\s+){0,2}?${stem.replace(/feet$|ads$/, (x) => `${x}`)}s?\\b`, 'i');
  const out = new Map();
  for (const b of file.blocks) {
    if (b.cells || !new RegExp(PIECES, 'i').test(b.text)) continue;
    for (const q of figuresOf(b)) {
      if (q.kind !== 'number' || q.rough || q.value < 10 || !Number.isInteger(q.value) || !many.test(b.text.slice(q.end, q.end + 60)))
        continue;
      (out.get(q.value) ?? out.set(q.value, []).get(q.value)).push({ ...q, block: b });
    }
  }
  return out;
}

export function* pricedPieces(file, files, tally) {
  for (const b of file.blocks) {
    if (b.cells || !/\b(?:per|each|a|an)\s+(?:[\w-]+\s+)?(?:share|unit|warrant|option|ads|ton|barrel|acre|square|licen|seat)/i.test(b.text)) continue;
    const all = figuresOf(b).filter((q) => q.kind !== 'date');
    for (const [from, to, q] of bySentence(b.text, all)) {
      const money = q.filter((x) => x.kind === 'money');
      const prices = money.filter((x) => EACH.test(b.text.slice(x.end, x.end + 40)));
      const totals = money.filter(
        (x) => !prices.includes(x) && TOTAL.test(b.text.slice(Math.max(from, x.start - 90), x.start))
      );
      if (money.length !== 2 || prices.length !== 1 || totals.length !== 1 || OTHER.test(b.text.slice(from, to))) continue;
      const [[p], [t]] = [prices, totals];
      const { piece } = EACH.exec(b.text.slice(p.end, p.end + 40)).groups;
      const many = new RegExp(`^\\)?\\s*(?:[\\w-]+\\s+){0,2}?${PIECES}\\b`, 'i');
      if (q.some((x) => x.kind === 'number' && many.test(b.text.slice(x.end, x.end + 60)))) continue; // read in prose.js
      const found = counts(file, piece);
      const fits = [...found.keys()].filter(
        (n) => (n * p.lo <= t.hi && n * p.hi >= t.lo) || rounded(n * p.value, t.value)
      );
      if (fits.length) {
        remember(tally, file, b, t);
        tally.sums++;
        continue;
      }
      const close = [...found].filter(([n]) => Math.abs(n * p.value - t.value) <= FAR * t.value);
      if (close.length !== 1) continue;
      const [[, places]] = close;
      const here = places.find((x) => x.block === b);
      // a number that the paper names once, far from the price, may belong to something else
      if (!here && places.length < 2) continue;
      remember(tally, file, b, t);
      const n = here ?? places.find((x) => /["\u201d]\s+(?:shall\s+)?means?\b/i.test(x.block.text)) ?? places[0];
      yield sum(file, b, t, 'b*c', { b: n, c: p }, ['b'], 'The total is the price of all of them.');
    }
  }
}

const VALUED = /\bpre-money\s+valuation\b(?:\s+of)?(?:\s+the\s+company)?(?:\s+(?:of|equal\s+to))?\s*$/i;
const DILUTED = /\bfully[\s-]+diluted\b[^,.;$]{0,40}$/i;
/** "The price of $5.7143 per share is based on a pre-money valuation of $200,000,000 and 17,500,000 fully diluted shares." */
export function* valuedShares(file, files, tally) {
  for (const b of file.blocks) {
    if (b.cells || !/\bpre-money\b/i.test(b.text) || !/\bfully[\s-]+diluted\b/i.test(b.text)) continue;
    const all = figuresOf(b).filter((q) => q.kind !== 'date');
    for (const [from, to, q] of bySentence(b.text, all)) {
      const before = (x) => b.text.slice(Math.max(from, x.start - 90), x.start);
      const after = (x) => b.text.slice(x.end, x.end + 40);
      const money = q.filter((x) => x.kind === 'money');
      const values = money.filter((x) => VALUED.test(before(x)));
      const counts = q.filter((x) => x.kind === 'number' && x.value >= 1000);
      const prices = money.filter((x) => x.value < 10000 && !x.scale && (EACH.test(after(x)) || /\bper\s+share\b/i.test(before(x))));
      if (money.length !== 2 || [values, counts, prices].some((x) => x.length !== 1) || values[0] === prices[0]) continue;
      if (!/^\s*(?:fully[\s-]+diluted\s+)?shares\b/i.test(after(counts[0])) || !(DILUTED.test(before(counts[0])) || /^\s*fully/i.test(after(counts[0])))) continue;
      if (/\bpost-money\b/i.test(b.text.slice(from, to))) continue;
      const [[v], [n], [p]] = [values, counts, prices];
      tally.sums++;
      remember(tally, file, b, p);
      if (v.lo / n.hi <= p.hi && v.hi / n.lo >= p.lo) continue;
      yield sum(file, b, p, 'b/c', { b: v, c: n }, ['c'], 'The price of a share is the valuation divided by the number of shares.');
    }
  }
}
