// "GST (18%): 13,500" under a subtotal of 85,000. A tax, a tip or a discount says in its own name how much it is, and
// the total below shows which amount it is taken on. This file works out both: the line, and the total.
import { quantities, show } from '../../quantity.js';
import { range, letter, meets, add, said, proposal, TOTAL } from './read.js';

export const ADDED =
  /\b(?:(?:sales|service|value[-\s]added|excise|luxury|state|city|local|provincial)\s+tax|tax|vat|gst|[csi]gst|utgst|hst|pst|qst|cess|service\s+charge|surcharge|tip|gratuity|mark-?up|contingency)\b/i;
const TAKEN = /\b(?:discount|rebate|tds|withh\w+|retention|retainage)\b/i;
// a rate that needs more than its amount, or that is a share of something else
const OTHER =
  /\b(?:income|profits?|corporate|deferred|effective|marginal|blended|payroll|property|estate|capital\s+gains|per\s+(?:annum|year|month)|p\.?a\.?|annual\w*|monthly|interest|incl\w*|of\s+which|thereof|approx\w*|about|est\w*|up\s+to|max\w*|min\w*|avg|average|reverse|exempt)\b|[~\u2248<>\u2264\u2265]/i;
const CLOSES = /\b(?:totals?|payable|due|balance|to\s+pay|you\s+pay|net|final|sum|amount|price|invoice|bill)\b/i;
const RATE = /(?<![\d.,])(\d{1,2}(?:\.\d{1,3})?)\s?%/g;
const FEW = 12; // lines whose every combination is tried
const MOST = 60; // lines above and below a tax that it may be counted on

/** The rate that a line names, as { value, raw, off }, or null. It may have a cell of its own: "GST | 18% | 13,500". */
function rateOf(t, r, c) {
  const words = t.rows[r].cells
    .filter((x, k) => k < c || (k > c && /^\W*\d[\d.]*\s?%\W*$/.test(x.text)))
    .map((x) => x.text)
    .join(' ')
    .trim();
  const all = [...words.matchAll(RATE)];
  const off = TAKEN.test(words);
  if (all.length !== 1 || words.length > 60 || off === ADDED.test(words) || OTHER.test(words)) return null;
  // "GST (18% for 3 months)", "Discount 2 (10%)"
  if (/\d/.test(words.replace(all[0][0], ''))) return null;
  const places = all[0][1].split('.')[1]?.length ?? 0;
  return { value: Number(all[0][1]) / 100, raw: all[0][0], off, room: 10 ** -(places + 2) / 2 };
}

/** Whether some of the amounts add up to one that `fits`. */
function anySum(values, fits) {
  let run = 0;
  for (const v of [...values].reverse()) if (fits((run += v))) return true;
  if (values.length > FEW) return true;
  return range(1, 1 << values.length).some((bits) =>
    fits(values.reduce((n, v, i) => (bits & (1 << i) ? n + v : n), 0)));
}

/**
 * The doubts about such lines and the totals below them. A bill of two lines has no total: "Fee: $4,000", "VAT (20%):
 * $900". It is read only if it is `alone`, because in a longer paper the tax may belong to something else.
 */
export function rates(t, done, alone = false) {
  const out = [];
  const { grid, rows, width } = t;
  // the figures of a row, also those of a cell with two of them
  const stated = [];
  const figures = (r) =>
    (stated[r] ??= quantities(rows[r].text, { table: true }).filter((q) => !['date', 'percent'].includes(q.kind)));
  for (const c of range(1, width)) {
    const amounts = range(0, rows.length).filter(
      (r) => grid[r][c] && !['percent', 'multiple'].includes(grid[r][c].kind)
    );
    const at = (r) => grid[r][c];
    for (let i = 1; i < amounts.length; i++) {
      if (!rateOf(t, amounts[i], c)) continue;
      const first = i;
      while (i + 1 < amounts.length && rateOf(t, amounts[i + 1], c)) i++;
      const lines = amounts.slice(first, i + 1).map((r) => ({ r, ...rateOf(t, r, c), q: at(r) }));
      const end = amounts[i + 1];
      const above = amounts.slice(Math.max(0, first - MOST), first);
      const short = alone && end === undefined && above.length === 1;
      if (!short && (end === undefined || !CLOSES.test(t.label(end, c)) || !at(end).value)) continue;
      const [last, total] = [above.at(-1), short ? null : at(end)];
      // the lines since the last heading
      let from = amounts[first] - 1;
      while (from >= 0 && grid[from].some(Boolean)) from--;
      const list = above.filter((r) => r > from && !TOTAL.test(t.label(r, c)));
      // the amount right above, or all the lines above it
      const bases = [[last], ...(TOTAL.test(t.label(last, c)) || list.length < 2 ? [] : [list])];
      // in a credit note every amount is less than nothing
      const way = at(last).value < 0 && (short || at(end).value < 0) ? -1 : 1;
      const sign = (x) => (x.off ? -way : way);
      const signed = lines.map((x) => ({ ...at(x.r), ...bounds(x.q, sign(x)) }));
      const everything = [...above, ...lines.map((x) => x.r)].map((r) => Math.abs(at(r).value));

      const closing = short ? [last] : bases.find((b) => meets(add([...b.map(at), ...signed]), total));
      if (closing) {
        t.tally.sums++;
        const base = add(closing.map(at));
        for (const [n, x] of lines.entries()) {
          const size = Math.abs(x.q.value);
          const unit = /\.\d/.test(x.q.raw) ? 0.01 : 1;
          // rounded to the unit, up or down
          const fits = (b) =>
            Math.abs(Math.abs(b) * x.value - size) <
            Math.max(0.999 * unit, x.q.scale ? x.q.hi - x.q.lo : 0);
          if (fits(base.value)) {
            t.tally.sums++;
            continue;
          }
          const due = Math.abs(base.value * x.value);
          const gap = due - size;
          if (Math.abs(gap) < 0.005 * size || Math.abs(gap) > 0.6 * size || done.has(`${x.r},${c}`)) continue;
          // "₹241.7M (₹238.2M)": the row gives the right amount as well
          if (figures(x.r).some((q) => Math.abs(Math.abs(q.value) - due) <= Math.max(unit, q.hi - q.lo))) continue;
          // a tax on some of the lines only, on a figure that stands elsewhere, or on a price that contains it
          const others = everything.filter((_, k) => k !== above.length + n);
          const elsewhere = range(Math.max(0, x.r - MOST), Math.min(rows.length, x.r + MOST))
            .flatMap(figures)
            .filter((q) => q.raw.trim() !== x.q.raw.trim())
            .map((q) => q.value);
          const share = (v) => Math.abs(size / Math.abs(v) - x.value) <= x.room; // "2.54%" of the total, rounded
          if (elsewhere.some((v) => fits(v) || fits(v / (1 + x.value)) || (v && share(v))) || anySum(others, fits))
            continue;
          out.push(line(x, closing, base, gap));
          done.add(`${x.r},${c}`);
        }
        continue;
      }
      // the lines are right, and the total is not
      const right = bases.find((b) => {
        const base = Math.abs(add(b.map(at)).value);
        return lines.every(
          (x) => Math.abs(Math.abs(x.q.value) - base * x.value) <= Math.max(0.01, (x.q.hi - x.q.lo) / 2)
        );
      });
      if (!right || done.has(`${end},${c}`)) continue;
      const sum = add([...right.map(at), ...signed]);
      const gap = sum.value - total.value;
      const is = (v) => Math.abs(Math.abs(v) - Math.abs(total.value)) <= (total.hi - total.lo) / 2 + 0.01;
      const flipped = add([...right.map(at), ...lines.map((x) => bounds(x.q, -sign(x)))]);
      const share = Math.abs(gap / total.value);
      if (share < 0.001 || share > 0.6) continue;
      if (is(flipped.value) || anySum(everything, is)) continue;
      const parts = [...right, ...lines.map((x) => x.r)];
      const formula = parts
        .map(
          (r, k) =>
            k < right.length || at(r).value * signed[k - right.length].value > 0
              ? `+${letter(k + 1)}`
              : `-${letter(k + 1)}`
        )
        .join('')
        .slice(1);
      const written = formula
        .replace(/([+-])/g, ' $1 ')
        .replace(/[a-z]\d*/g, (n) => said(at(parts[n.charCodeAt(0) - 98])))
        .replace(/\+ -/g, '- ');
      done.add(`${end},${c}`);
      out.push({
        r: end,
        c,
        gap,
        ...proposal(t, [end, c], parts.map((r) => [r, c]), formula, {
          title: `${written} is ${show(sum.value, total.kind, total.raw)}, not ${said(total)}`,
          premise: 'Nothing else was added or taken off.',
          ask: 'Which of these figures is wrong?',
          weight: 82
        })
      });
    }

    /** The doubt about a line whose amount is not the rate of the base. */
    function line(x, closing, base, gap) {
      const parts = closing.map((r) => [r, c]);
      const names = parts.map((_, k) => letter(k + 1));
      const b = names.length > 1 ? `(${names.join('+')})` : names[0];
      const p = letter(parts.length + 1);
      const d = proposal(t, [x.r, c], parts, `${x.q.value * base.value < 0 ? '-' : ''}${p}*${b}`, {
        title: `${x.raw} of ${show(Math.abs(base.value), x.q.kind, x.q.raw)} is ${show(Math.abs(base.value * x.value), x.q.kind, x.q.raw)}, not ${said(x.q).replace(/^-/, '')}`,
        premise: `The ${x.raw.replace(/\s/g, '')} is taken on the amount that this line is ${x.off ? 'taken off from' : 'added to'}.`,
        ask: 'Which figure is wrong, the rate or the amount?',
        weight: 82
      });
      const quote = d.exhibits[0].quote;
      const place = quantities(quote, { table: true }).find((q) => q.kind === 'percent');
      d.proof.figures[p] = { exhibit: 0, raw: place?.raw.trim() ?? x.raw };
      d.proof.rate = true;
      if (place) d.exhibits[0].mark.push([place.start, place.end]);
      return { r: x.r, c, gap, ...d };
    }
  }
  return out;
}

/** An amount with the sign it has in a sum, however it is printed. */
function bounds(q, sign) {
  const [lo, hi] = [Math.abs(q.value) - (q.hi - q.lo) / 2, Math.abs(q.value) + (q.hi - q.lo) / 2];
  return sign < 0 ? { value: -Math.abs(q.value), lo: -hi, hi: -lo } : { value: Math.abs(q.value), lo, hi };
}
