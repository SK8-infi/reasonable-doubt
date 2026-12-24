// What the checks of sentences share: where a sentence ends, and how a doubt about its figures is put together.
import { quantities, readQuantity, show } from '../quantity.js';
import { WORDS } from '../words.js';
import { evaluate } from '../kernel.js';
import { excerpt } from '../excerpt.js';

/** The sentences of a passage, as [from, to]. */
export function sentences(t) {
  const out = [];
  let from = 0;
  for (const m of t.matchAll(/(?<=[a-z\d)"\u201d%]{2})[.;](?=\s+["\u201c(]?[A-Z(])/g)) {
    out.push([from, m.index + 1]);
    from = m.index + 1;
  }
  out.push([from, t.length]);
  return out;
}

const read = new WeakMap();
/** The figures of a passage. Several checks need them, so they are read once. */
export function figuresOf(b) {
  if (!read.has(b)) read.set(b, quantities(b.text));
  return read.get(b);
}

export const near = (x, y) => Math.abs(x - y) <= 0.0035 * Math.abs(y);
/** "$26,800,000" stands for $26,771,800 when the text rounds. */
export const rounded = (x, y) => {
  let u = 1;
  while (y && Math.abs(y) % (u * 10) === 0) u *= 10;
  return near(x, y) && Math.abs(x - y) <= u / 2;
};
/** Two figures that are too far apart to be meant as one amount. A slip of the decimal point is not. */
export const apart = (x, y, most) => {
  const [r, power] = [Math.max(x / y, y / x), Math.log10(Math.max(x / y, y / x))];
  return !(r <= most) && !(Math.abs(power - Math.round(power)) < 0.0015);
};
const CURRENCIES = [
  ['E', /\u20ac|EUR/i],
  ['P', /\u00a3|GBP/i],
  ['R', /\u20b9|Rs|INR/i],
  ['C', /C\$|CAD/i],
  ['A', /A\$|AUD/i],
  ['F', /CHF/i],
  ['Y', /\u00a5|JPY|CNY|RMB/i]
];
export const currency = (q) => CURRENCIES.find(([, re]) => re.test(q.raw))?.[0] ?? '$';
/** True when the amounts among some figures are in one currency. */
export const oneCurrency = (list) => new Set(list.filter((q) => q.kind === 'money').map(currency)).size < 2;

/** What the figures of a formula give as they are printed, without the room that rounding leaves. */
export const calculate = (formula, parts) =>
  evaluate(formula, Object.fromEntries(Object.entries(parts).map(([n, q]) => [n, { lo: q.value, hi: q.value }]))).lo;

/** Builds a doubt that `stated` ought to be the formula of the other figures of one passage. */
export function sum(file, b, stated, formula, parts, whole, premise) {
  const all = [stated, ...Object.values(parts)];
  const from = Math.min(...all.map((q) => q.start));
  const to = Math.max(...all.map((q) => q.end));
  const quote = excerpt(file, b, from, to, 90);
  const seen = quantities(quote.quote);
  const shift = quote.mark[0][0] - from;
  const figures = {};
  for (const [name, q] of Object.entries({ a: stated, ...parts })) {
    const same = seen.filter((x) => x.raw.trim() === q.raw.trim());
    const nth = same.findIndex((x) => x.start === q.start + shift);
    figures[name] = { exhibit: 0, raw: q.raw.trim(), ...(nth > 0 && { nth }) };
  }
  const value = calculate(formula, parts);
  const working = formula
    .replace(/[a-z]/g, (n) => parts[n].raw.trim())
    .replace(/\*/g, ' \u00d7 ')
    .replace(/(?<=\S)([-+/])(?=\S)/g, ' $1 ');
  return {
    rule: 'formula',
    weight: 82,
    title: `${working} is ${show(value, stated.kind)}, not ${stated.raw.trim()}`,
    exhibits: [quote],
    proof: { stated: 'a', formula, figures, whole },
    premise,
    ask: 'Which of these figures is wrong?'
  };
}

const SIGN = { money: '$', percent: '%', number: '#', multiple: 'x', date: 'd' };
const COUNTED =
  '(?:equal|consecutive|successive|monthly|quarterly|weekly|daily|annual|yearly|semi-?annual|installments?|instalments?|payments?|tranches|days?|weeks?|months?|years?|hours?)';
const WORD = new RegExp(`(?<![\\p{L}\\d-])(?:${WORDS})(?=\\s+(?:\\([^)]{1,30}\\)\\s+)?${COUNTED}\\b|\\s+of\\s)`, 'giu');

/**
 * A sentence with its figures taken out, and the figures: "10% of $2,000,000, or $250,000" becomes "<%0> of <$1>, or
 * <$2>". What reads it only has to know the words between the figures.
 */
export function skeleton(text) {
  const figures = quantities(text);
  const free = (from, to) => !figures.some((q) => q.start < to && from < q.end);
  for (const m of text.matchAll(WORD)) {
    const q = free(m.index, m.index + m[0].length) && readQuantity(m[0]);
    if (q) figures.push({ ...q, raw: m[0], start: m.index, end: m.index + m[0].length });
  }
  // `quantities` leaves out small numbers without a unit
  for (const m of text.matchAll(/(?<![\w.,$€£%:/(-])\d(?![\w,:/%)-]|\.\d)/g))
    if (free(m.index, m.index + 1)) figures.push({ ...readQuantity(m[0]), start: m.index, end: m.index + 1 });
  figures.sort((a, b) => a.start - b.start);
  let words = '';
  let at = 0;
  figures.forEach((q, i) => {
    words += `${text.slice(at, q.start)}<${SIGN[q.kind]}${i}>`;
    at = q.end;
  });
  return { words: (words + text.slice(at)).replace(/\s+/g, ' '), figures };
}
