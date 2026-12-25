// "Qty | Rate | Amount": the headings themselves say that the amount is the product of the other two. So one row can be
// checked without three others that prove the rule, which is what src/checks/table/rules.js needs.
import { show } from '../../quantity.js';
import {
  range, meets, times, rounded, said, slipped, proposal, plainHeading, TOTAL, COUNT, PRICE, AMOUNT
} from './read.js';
import { rowExplained } from './innocent.js';

// a line with terms of its own
const SPECIAL =
  /\b(?:discount\w*|cap(?:ped)?|flat|fixed|min(?:imum)?|max(?:imum)?|waived?|free|n\/c|no\s+charge|courtesy|pro-?\s?rat\w*|blended|average|avg|half|partial|write-?\s?off|written\s+off|adjust\w*|estimat\w*|est\.|credit|less|incl\w*|excl\w*|plus|tax|vat|gst|markup)\b/i;

/** The columns whose headings name a number, a price and an amount, as [count, price, amount], or null. */
function named(t) {
  const first = t.grid.findIndex((g) => g.filter(Boolean).length > 1);
  if (first < 1) return null;
  const heads = range(0, t.width).map((c) => plainHeading(t.textAt(first - 1, c)));
  const of = (re) => range(0, t.width).filter((c) => re.test(heads[c]));
  const [counts, amounts] = [of(COUNT), of(AMOUNT)];
  if (counts.length !== 1) return perPiece(heads, first);
  const [count] = counts;
  const amount = amounts.at(-1);
  const prices = of(PRICE).filter((c) => c !== amount && c < amount);
  return prices.length === 1 && count < amount ? { first, count, price: prices[0], amount } : null;
}

const PER = /^(?:(?:rate|price|cost|fee|fine|penalty|amount|charge|payment)s?\s+)?per[\s-](?<piece>[a-z]+)(?:\s+(?:rate|price|cost|fee|fine|penalty|amount|charge|payment))?$/i;
const RESULT = /^(?:sub-?\s?totals?|(?:total|aggregate|extended|gross)(?:\s+[a-z]+)?|amount|penalty|penalties|fine|cost|fee|value|proceeds)$/i;
/** "Violations | Per-Violation Rate | Subtotal": the price names what the other column counts. */
function perPiece(heads, first) {
  const prices = range(0, heads.length).filter((c) => PER.test(heads[c]));
  if (prices.length !== 1) return null;
  const [price] = prices;
  const { piece } = PER.exec(heads[price]).groups;
  const counted = new RegExp(`^(?:(?:no\\.?|number|count)\\s+of\\s+)?${piece.replace(/y$/i, '(?:y|ie)')}s$`, 'i');
  const counts = range(0, heads.length).filter((c) => counted.test(heads[c]));
  const amounts = range(price + 1, heads.length).filter((c) => RESULT.test(heads[c]));
  return counts.length === 1 && amounts.length === 1 && counts[0] < amounts[0]
    ? { first, count: counts[0], price, amount: amounts[0] }
    : null;
}

/** The rows of a table with such headings whose amount is not the number times the price. */
export function priced(t, done, found) {
  const by = named(t);
  if (!by) return [];
  const { first, count, price, amount } = by;
  const good = [];
  const bad = [];
  for (const r of range(first, t.rows.length)) {
    const [n, p, a] = [count, price, amount].map((c) => t.grid[r][c]);
    if (!n?.value || !p?.value || !a?.value || TOTAL.test(t.name(r))) continue;
    if (n.kind === 'money' || [n, p, a].some((q) => ['percent', 'multiple'].includes(q.kind))) return [];
    const x = times(n, p);
    (meets(x, a) || rounded(a, x, [n, p]) ? good : bad).push({ r, x });
  }
  // the headings mean something else when most rows do not follow them
  if (!bad.length || bad.length > Math.max(1, good.length / 2)) return [];
  return bad.flatMap(({ r, x }) => {
    const stated = t.grid[r][amount];
    const gap = x.value - stated.value;
    const share = Math.abs(gap / stated.value);
    const others = t.grid[r].filter((q, c) => q && ![count, price, amount].includes(c));
    if (
      share < 0.001 ||
      share > 0.9 ||
      done.has(`${r},${amount}`) ||
      found.some((d) => d.r === r) ||
      SPECIAL.test(t.rows[r].text) ||
      others.some((q) => explains(q, x.value, stated)) ||
      (good.length && rowExplained(t, amount, [count, price], { r, x }, good, bad, '*'))
    )
      return [];
    done.add(`${r},${amount}`);
    const [n, p] = [count, price].map((c) => said(t.grid[r][c]));
    return [
      {
        r,
        c: amount,
        gap,
        ...proposal(t, [r, amount], [[r, count], [r, price]], 'b*c', {
          title: `${n} × ${p} is ${show(x.value, stated.kind, stated.raw)}, not ${said(stated)}`,
          premise: `The headings name a number, a price and an amount${good.length ? ', and the other rows follow them' : ''}.`,
          ask: 'Which of these figures is wrong?',
          weight: 82,
          loose: !good.length && !slipped(stated, x.value) && share > 0.35
        })
      }
    ];
  });
}

/** Whether another figure of the row makes up for the difference: a discount, a tax, an amount paid before. */
function explains(q, product, stated) {
  const near = (v) => Math.abs(v - stated.value) <= Math.max(0.01, (stated.hi - stated.lo) / 2) + 1e-9 * Math.abs(v);
  if (q.kind === 'percent')
    return near(product * (1 - q.value)) || near(product * (1 + q.value)) || near(product * q.value);
  return near(product - q.value) ||
    near(product + q.value) ||
    near(product * q.value) ||
    (q.value && near(product / q.value));
}
