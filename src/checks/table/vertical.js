// "Billing Rate: $625/hour | Hours Billed: 618 | Total Fees Billed: $387,500", one below the other: a price for each piece,
// the number of pieces, and what they come to.
import { quantities, show } from '../../quantity.js';
import { range, times, meets, rounded, said } from './read.js';

const EACH = /^\s*(?:\/|per\s+|an?\s+|each\s+)\s*(?<piece>hour|hr|day|week|month|share|unit|acre|seat|user|licen[cs]e|ton|barrel|page|visit|session|square\s+foot|sf|sq\.?\s?ft)\b/i;
const NEAR = 4; // rows between the first and the last of the three
const AMOUNT = /\b(?:total|amount|fees?|cost|price|value|charges?|billed|proceeds|consideration|payable|due)\b/i;
// a figure that something else goes into
const OTHER =
  /\b(?:remaining|balance|budget\w*|estimat\w*|approx\w*|cap|max\w*|min\w*|net|less|plus|incl\w*|excl\w*|paid|retainer|deposit|discount\w*|annual|per)\b/i;
const FAR = 0.35;
const many = (piece) =>
  new RegExp(`\\b${{ hr: 'hours?|hrs?', hour: 'hours?|hrs?', sf: 'sf|square\\s+f(?:oo|ee)t' }[piece] ?? `${piece.replace(/\s+/g, '\\s+')}s?`}\\b`, 'i');

export function stacked(t, done) {
  if (t.width < 2) return [];
  const rows = t.rows.map((row, r) => {
    const { text } = row;
    const name = row.cells[0]?.text ?? '';
    const all = quantities(text, { table: true }).filter((q) => q.kind !== 'date' && q.start >= name.length);
    return { r, name, text, q: all.length === 1 ? all[0] : null };
  });
  const out = [];
  for (const price of rows) {
    const piece = price.q?.kind === 'money' && EACH.exec(price.text.slice(price.q.end))?.groups.piece.toLowerCase();
    if (!piece || price.q.rough) continue;
    const near = rows.filter((x) => x !== price && x.q && Math.abs(x.r - price.r) <= NEAR);
    const counts = near.filter((x) => x.q.kind === 'number' && !x.q.rough && many(piece).test(x.name) && !/\bper\b/i.test(x.name));
    if (counts.length !== 1) continue;
    const [count] = counts;
    const after = Math.max(price.r, count.r);
    const sums = near.filter((x) => x.r > after && x.q.kind === 'money' && AMOUNT.test(x.name) && !EACH.test(x.text.slice(x.q.end)));
    if (sums.length !== 1 || OTHER.test(sums[0].name) || range(Math.min(price.r, count.r), sums[0].r).length > NEAR) continue;
    const [sum] = sums;
    const x = times(count.q, price.q);
    const gap = x.value - sum.q.value;
    const share = Math.abs(gap / sum.q.value);
    t.tally.sums++;
    if (meets(x, sum.q) || rounded(sum.q, x, [count.q, price.q]) || share < 0.0005 || share > FAR || done.has(`v${sum.r}`)) continue;
    done.add(`v${sum.r}`);
    const three = { a: sum, b: count, c: price };
    const exhibits = Object.values(three).map(({ r, text, q }) => ({
      file: t.file.name,
      at: t.rows[r].at,
      quote: text,
      mark: [[q.start, q.end]]
    }));
    out.push({
      r: sum.r,
      c: 1,
      gap,
      rule: 'formula',
      exhibits,
      proof: {
        stated: 'a',
        formula: 'b*c',
        figures: Object.fromEntries(Object.entries(three).map(([n, { q }], i) => [n, { exhibit: i, raw: q.raw.trim() }])),
        whole: ['b']
      },
      title: `${said(count.q)} \u00d7 ${said(price.q)} is ${show(x.value, 'money', sum.q.raw)}, not ${said(sum.q)}`,
      premise: `"${sum.name.replace(/\W+$/, '')}" is the price times the number.`,
      ask: 'Which of the three figures is wrong?',
      weight: 82
    });
  }
  return out;
}
