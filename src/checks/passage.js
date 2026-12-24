// What the checks of sentences share: where a sentence ends, and how a doubt about its figures is put together.
import { quantities, readQuantity, show } from '../quantity.js';
import { WORDS } from '../words.js';
import { evaluate } from '../kernel.js';
import { excerpt } from '../excerpt.js';

const FEW = 12; // paragraphs
const SHORT = 8000; // characters
/** A text of a few sentences, such as a clause that somebody types. Everything it has to say stands in it. */
export const brief = (file) =>
  file.blocks.length <= FEW &&
  !file.blocks.some((b) => b.cells) &&
  file.blocks.reduce((n, b) => n + b.text.length, 0) <= SHORT;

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
/** The sentences of a passage, each with those of its figures that stand in it. The figures come in their order. */
export function* bySentence(text, figures) {
  let first = 0;
  for (const [from, to] of sentences(text)) {
    while (figures[first]?.start < from) first++;
    let last = first;
    while (figures[last]?.end <= to) last++;
    yield [from, to, figures.slice(first, last)];
  }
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

const place = (file, b, q) => `${file.name}|${b.at}|${q.start}`;
/** Remembers that a check has worked out a figure or a date, so that the checks of short texts leave it alone. */
export const remember = (tally, file, b, q) => (tally.known ??= new Set()).add(place(file, b, q));
export const known = (tally, file, b, q) => !!tally.known?.has(place(file, b, q));

/** "Twenty-four" payments are 24 in a sum; "one third" stays as it is. */
export const inDigits = (q) => (Number.isInteger(q.value) && !/\d/.test(q.raw) ? String(q.value) : q.raw.trim());

/** Builds a doubt that `stated` ought to be the formula of other figures, of the same passage or of others. */
export function sum(file, b, stated, formula, parts, whole, premise) {
  const all = Object.entries({ a: stated, ...parts }).map(([name, q]) => ({ name, block: b, ...q }));
  const blocks = [...new Set(all.map((q) => q.block))].sort((x, y) => file.blocks.indexOf(x) - file.blocks.indexOf(y));
  const figures = {};
  const exhibits = blocks.map((block, exhibit) => {
    const here = all.filter((q) => q.block === block);
    const from = Math.min(...here.map((q) => q.start));
    const quote = excerpt(file, block, from, Math.max(...here.map((q) => q.end)), 90);
    const seen = quantities(quote.quote);
    const shift = quote.mark[0][0] - from;
    for (const q of here) {
      const same = seen.filter((x) => x.raw.trim() === q.raw.trim());
      const nth = same.findIndex((x) => x.start === q.start + shift);
      figures[q.name] = { exhibit, raw: q.raw.trim(), ...(nth > 0 && { nth }) };
    }
    return quote;
  });
  const value = calculate(formula, parts);
  const working = formula
    .replace(/[a-z]/g, (n) => inDigits(parts[n]))
    .replace(/\*/g, ' \u00d7 ')
    .replace(/(?<=\S)([-+/])(?=\S)/g, ' $1 ');
  // "$2 million" may be any amount that rounds to it. In a text of a few sentences it is two million.
  const room = evaluate(formula, parts);
  const exact = brief(file) && room.lo <= stated.hi && stated.lo <= room.hi;
  const rounded = exact && all.some((q) => q.kind !== 'percent' && q.hi - q.lo > 1);
  return {
    rule: 'formula',
    weight: 82,
    title: `${working} is ${show(value, stated.kind)}, not ${stated.raw.trim()}`,
    exhibits,
    proof: { stated: 'a', formula, figures, whole, ...(exact && { exact }) },
    premise: rounded ? `${premise.replace(/\.$/, '')}, and none of them is rounded.` : premise,
    ask: 'Which of these figures is wrong?'
  };
}

const SIGN = { money: '$', percent: '%', number: '#', multiple: 'x', date: 'd' };
const COUNTED =
  '(?:equal|consecutive|successive|monthly|quarterly|weekly|daily|annual|yearly|semi-?annual|installments?|instalments?|payments?|tranches|days?|weeks?|months?|years?|hours?)';
const WORD = new RegExp(`(?<![\\p{L}\\d-])(?:${WORDS})(?=\\s+(?:\\([^)]{1,30}\\)\\s+)?${COUNTED}\\b|\\s+of\\s)`, 'giu');

/** Says of one place after the other whether it lies in none of the figures. Both run from left to right. */
function outside(figures) {
  let i = 0;
  return (from, to) => {
    while (figures[i]?.end <= from) i++;
    return !(figures[i]?.start < to);
  };
}

/**
 * A sentence with its figures taken out, and the figures: "10% of $2,000,000, or $250,000" becomes "<%0> of <$1>, or
 * <$2>". What reads it only has to know the words between the figures.
 */
export function skeleton(text) {
  const read = quantities(text);
  const written = [];
  let free = outside(read);
  for (const m of text.matchAll(WORD)) {
    const q = free(m.index, m.index + m[0].length) && readQuantity(m[0]);
    if (q) written.push({ ...q, raw: m[0], start: m.index, end: m.index + m[0].length });
  }
  const figures = [...read, ...written].sort((a, b) => a.start - b.start);
  free = outside([...figures]);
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
