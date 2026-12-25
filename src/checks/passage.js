// What the checks of sentences share: where a sentence ends, and how a doubt about its figures is put together.
import { quantities, readQuantity, show, lead, asides, unmarked } from '../quantity.js';
import { bare, currencyOf } from '../currency.js';
import { WORDS } from '../words.js';
import { evaluate } from '../kernel.js';
import { excerpt } from '../excerpt.js';
import { once } from '../once.js';

const FEW = 12; // paragraphs
const SHORT = 8000; // characters
/** A text of a few sentences, such as a clause that somebody types. Everything it has to say stands in it. */
export const brief = (file) =>
  file.blocks.length <= FEW &&
  !file.blocks.some((b) => b.cells) &&
  file.blocks.reduce((n, b) => n + b.text.length, 0) <= SHORT;
// brackets, dashes, lists and marks; the colons of "7:30" and "Total: 5" are none of them
const NOTES = /[()[\]{}*_|/=<>"\u201c\u201d\u2013\u2014\u2190-\u21ff\u2022@+~]|#(?!\d)|(?<!\btotal):(?!\d\d)/i;
// `(the "Fee")` only gives a thing its name
const NAMED =
  /\s*\((?:(?:the|an?|each,?(?:\s+an?)?|collectively,?(?:\s+the)?|together,?(?:\s+the)?)\s+)?["\u201c][^"\u201c\u201d()]{1,60}["\u201d]\)/giu;
/** A passage without its own number, the marks of sources and the "/-" of rupees: "4.2 (a) The fee is $350. [1]" */
const own = (t) => bare(unmarked(t.slice(lead(t)))).replace(NAMED, '');
/**
 * Whole sentences, as in a letter. A long paper is full of notes as well, such as "Cap: 5% (or $29,166)", and how the
 * figures of a note belong together is known only to its writer.
 */
export const plain = (t, opens = false, ends = false) =>
  (ends ? /[^,:\s]\s*$/ : /[.!?](?:\s*\[\d+\])?\s*$/).test(t) &&
  (opens ? /^[\p{L}\d$\u20ac\u00a3\u20b9\u00a5]/u : /^[\p{Lu}\d$\u20ac\u00a3\u20b9\u00a5]/u).test(own(t)) &&
  !NOTES.test(own(t).replace(/;(?:\s*(?:and|or))?\s*$/i, ''));
/**
 * Whether a stretch of a passage is a plain sentence. The first one of a list item needs no capital, and the last one
 * no full stop: "(a) the fee is $500; and".
 */
export const reads = (block, from = 0, to = block.text.length, simpler = (s) => s) => {
  const { text } = block;
  const item = lead(text);
  const last = !/[\p{L}\d]{3}/u.test(text.slice(to));
  return plain(simpler(text.slice(from, to)), item > 0 && from <= item, last && (item > 0 || block.cell >= 0));
};
/** A message or a line that somebody typed: no capital and no full stop, but no brackets and no dashes either. */
export const typed = (t) =>
  !/[()[\]{}|<>=~\u2013\u2014\u2190-\u21ff\u2022]|\s\/\s/.test(own(t).replace(/^\s*[\d.]*\s?(?:\(?\w{1,4}\))+\s/, ''));
const WORDS_IN_A_CELL = /\p{Ll}{2,}\s+(?:\S+\s+)?\p{Ll}{2,}/u;
const CELL = 30; // characters of a cell that may be a sentence
/** The paper with the sentences in its tables as paragraphs of their own, each behind the row that it stands in. */
export const withCells = once((file) => {
  const blocks = file.blocks.flatMap((b) => {
    if (!b.cells) return [b];
    // "<br>" is a new line in a cell of a Markdown table
    const said = b.cells
      .flatMap(({ text }, c) => text.split(/<br\s*\/?>/i).map((line, i) => ({ at: b.at, text: line, cell: 100 * c + i })))
      .filter(({ text }) => text.length >= CELL && /\d/.test(text) && WORDS_IN_A_CELL.test(text) && b.text.includes(text));
    return [b, ...said];
  });
  return blocks.length > file.blocks.length ? { ...file, paper: file, blocks } : file;
});
/** The paragraphs of a paper that can be read like such a text. */
export const paragraphs = (file) => file.blocks.filter((b) => !b.cells && b.text.length <= SHORT && b.text.trim());

// "Claim No. 247", "Dkt. No. 489" and "Mr. Weber" go on; and in "... on June 1. 4.3 The deposit" a paragraph begins
const END =
  /(?<=[a-z\d)\]"\u201d%]{2}|\/-)(?<!\b(?:Nos?|Dkt|Mrs?|Ms|Dr|vs|Sec|Art|Exh?|Cf|Dept|Fig|Vol|Para))[.;?!](?=[*_]*\s+(?:["\u201c(*_]*[A-Z(]|\d{1,3}(?:\.\d{1,3})+\s+[A-Z]))/g;
/** Cuts a passage at its ends, as [from, to]. In "(Data Center $375,000; Network $87,500)" the sentence goes on. */
export function cut(t, ends) {
  const out = [];
  let from = lead(t);
  let seen = from;
  let open = 0;
  for (const m of t.matchAll(ends)) {
    if (m.index < from) continue;
    for (; seen < m.index; seen++) open += t[seen] === '(' ? 1 : t[seen] === ')' ? -1 : 0;
    if (m[0] === ';' && open > 0) continue;
    out.push([from, m.index + 1]);
    from = m.index + 1 + lead(t.slice(m.index + 1, m.index + 80));
    seen = from;
    open = 0;
  }
  out.push([from, t.length - /["\u201d'*_\s]*$/.exec(t.slice(-20))[0].length]);
  return out;
}
export const LONGEST = 260; // characters that are read as one thought
const RUN = 3; // sentences in a row
const NUMBER =
  /\d[\d.,]*|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter|\w+(?:teen|ty)|hundred|thousand)\b/gi;
// the sentences of a short text end also after "in Q2." and "Total: 5?"
export const ENDS =
  /(?<=[\p{L}\d)\]"\u201d%]{2}|\/-)(?<!\b(?:No|Mr|Mrs|Ms|Dr|Inc|Ltd|Co|Corp|St|vs|U\.S))[.;!?](?=[*_]*\s+["\u201c(*_]*[\p{Lu}(])/gu;
/** The runs of up to three plain sentences in a paragraph of several, as [from, to], if they hold enough figures. */
export function* runs(block, least) {
  const all = cut(block.text, ENDS).map(([from, to]) => {
    const s = block.text.slice(from, to);
    return { from, to, figures: reads(block, from, to) ? (s.match(NUMBER) ?? []).length : Number.NaN };
  });
  if (all.length < 2) return;
  for (let size = 1; size <= RUN; size++)
    for (let i = 0; i + size <= all.length; i++) {
      const run = all.slice(i, i + size);
      const [{ from }, { to }] = [run[0], run.at(-1)];
      if (to - from <= LONGEST && run.reduce((n, s) => n + s.figures, 0) >= least) yield [from, to];
    }
}
/** The sentences of a passage, as [from, to]. */
export const sentences = (t) => cut(t, END);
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
  // thousands for millions, but nobody is wrong by a hundred million times
  return !(r <= most) && !(Math.abs(power - Math.round(power)) < 0.0015 && power < 6.5);
};
/** True when the amounts among some figures are in one currency. */
export const oneCurrency = (list) =>
  new Set(list.filter((q) => q.kind === 'money').map((q) => currencyOf(q.raw) ?? 'USD')).size <
  2;

/** What the figures of a formula give as they are printed, without the room that rounding leaves. */
export const calculate = (formula, parts) =>
  evaluate(formula, Object.fromEntries(Object.entries(parts).map(([n, q]) => [n, { lo: q.value, hi: q.value }]))).lo;

const place = (b, q) => `${b.at}|${b.cell ?? ''}|${q.start}`;
/** Remembers that a check has worked out a figure or a date, so that the checks of short texts leave it alone. */
export const remember = (tally, file, b, q) => {
  tally.known ??= new Map();
  const of = file.paper ?? file;
  if (!tally.known.has(of)) tally.known.set(of, new Set());
  tally.known.get(of).add(place(b, q));
};
export const known = (tally, file, b, q) => !!tally.known?.get(file.paper ?? file)?.has(place(b, q));

/** "Twenty-four" payments are 24 in a sum; "one third" stays as it is. */
export const inDigits = (q) =>
  Number.isInteger(q.value) && !/\d/.test(q.raw) ? String(q.value) : q.raw.trim().replace(/\s?[x\u00d7]$/, '');

/**
 * Builds a doubt that `stated` ought to be the formula of other figures, of the same passage or of others. A percentage
 * may be a rounded result, unless it is the `rate` of a fee or a tax.
 */
export function sum(file, b, stated, formula, parts, whole, premise, rate = false) {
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
    .replace(/\*/g, ' \u00d7 ')
    .replace(/(?<=\S)([-+/])(?=\S)/g, ' $1 ')
    .replace(/[a-z]/g, (n) => inDigits(parts[n]));
  // "$2 million" may be any amount that rounds to it. In a text of a few sentences it is two million, and five miles
  // are five miles in every plain sentence.
  const room = evaluate(formula, parts);
  const counted = () =>
    all.every((q) => q.kind === 'percent' ? rate : Number.isInteger(q.value) && !q.scale && !/\.\d/.test(q.raw)) &&
    blocks.every((x) => reads(x));
  const exact = room.lo <= stated.hi && stated.lo <= room.hi && (brief(file) || counted());
  const rounded = exact && all.some((q) => q.kind !== 'percent' && q.hi - q.lo > 1);
  return {
    rule: 'formula',
    weight: 82,
    title: `${working} is ${show(value, stated.kind, stated.raw)}, not ${stated.raw.trim()}`,
    exhibits,
    proof: { stated: 'a', formula, figures, whole, ...(exact && { exact }), ...(rate && { rate }) },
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
  const aside = asides(text);
  for (const m of text.matchAll(/(?<![\w.,$€£%:/(-])\d(?![\w,:/%)-]|\.\d)/g))
    if (!aside(m.index) && free(m.index, m.index + 1))
      figures.push({ ...readQuantity(m[0]), start: m.index, end: m.index + 1 });
  figures.sort((a, b) => a.start - b.start);
  let words = '';
  let at = 0;
  figures.forEach((q, i) => {
    words += `${text.slice(at, q.start)}<${SIGN[q.kind]}${i}>`;
    at = q.end;
  });
  return { words: unmarked(words + text.slice(at)).replace(/\s+/g, ' '), figures };
}
