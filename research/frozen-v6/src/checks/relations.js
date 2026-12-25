// Figures that a sentence explains by its other figures, and shares of an amount that the paper names elsewhere.
import { figuresOf, show } from '../quantity.js';
import { excerpt } from '../excerpt.js';
import { amounts } from '../amounts.js';
import { brief, plain, sentences, bySentence, near, apart, sum, remember } from './passage.js';
import { relations } from './forms.js';

const WHOLE = 90; // characters of a cell that is read like a paragraph
/** The sentences in the long cells of a row, each with those of its figures that stand in it. */
function* inCells(b, all) {
  let at = 0;
  for (const { text } of b.cells) {
    const start = b.text.indexOf(text, at);
    if (start < 0) return;
    at = start + text.length;
    if (text.length < WHOLE) continue;
    const own = all.filter((q) => q.start >= start && q.end <= at);
    for (const [from, to, q] of bySentence(text, own.map((q) => ({ ...q, start: q.start - start, end: q.end - start }))))
      yield [from + start, to + start, q];
  }
}
const WORKED = /\d\s?(?:[+*\u00d7\u00f7\u2212x-]|plus|minus|times|divided\s+by)\s?\d/i;

/** Amounts, payments, prices and changes that a sentence explains by its other figures. */
export function* relatedFigures(file, files, tally) {
  const short = brief(file);
  for (const b of file.blocks) {
    if (!/\d/.test(b.text)) continue;
    const all = figuresOf(b).filter((q) => q.kind !== 'date');
    for (const [from, to, { length: n }] of b.cells ? inCells(b, all) : bySentence(b.text, all)) {
      const s = b.text.slice(from, to);
      // small numbers without a unit are not among them: "2 + 2 is 5", "from 5 to 7, an increase of 50%"
      if (n < 2 && !(n && /\bfrom\s/i.test(s)) && !WORKED.test(s)) continue;
      for (const r of relations(s, short || plain(s))) {
        const at = (q) => ({ ...q, start: q.start + from, end: q.end + from });
        if (r.ok) {
          remember(tally, file, b, at(r.stated));
          tally.sums++;
          continue;
        }
        if (r.loose) continue;
        remember(tally, file, b, at(r.stated));
        const parts = Object.fromEntries(Object.entries(r.parts).map(([n, q]) => [n, at(q)]));
        const rate = r.whole.some((n) => parts[n]?.kind === 'percent');
        const d = sum(file, b, at(r.stated), r.formula, parts, r.whole, r.premise, rate);
        yield { ...d, title: titleOf(r) ?? d.title };
      }
    }
  }
}
function titleOf(r) {
  const is = `${show(r.value, r.stated.kind, r.stated.raw)}, not ${r.stated.raw.trim()}`;
  if (r.name === 'sign') return null;
  if (r.title) return `${r.title[0].toUpperCase()}${r.title.slice(1)} ${is}`;
  const { b, c } = r.parts;
  const word = c.value < b.value ? 'fall' : 'rise';
  return `From ${b.raw.trim()} to ${c.raw.trim()} is a ${word} of ${show(Math.abs(r.value), r.stated.kind, r.stated.raw)}, not ${r.stated.raw.trim()}`;
}

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
/** "10% of the Purchase Price ($250,000)", when the paper says elsewhere what the Purchase Price is. */
export function* sharesOfNamed(file, files, tally) {
  const named = amounts(file);
  if (!named.size) return;
  let all;
  const names = [...named.keys()].sort((a, b) => b.length - a.length).map(escaped).join('|');
  // "the Purchase Price Adjustment" is another thing
  const use = new RegExp(
    `(?<=\\b(?:of|half)\\s+(?:(?:the|such|said|its|our)\\s+)?)(?:${names})(?![\\p{L}\\d'\u2019-]|\\s+\\p{Lu})`,
    'gu'
  );
  for (const b of file.blocks) {
    if (b.cells || !/%|percent|per cent|half|third|quarter/i.test(b.text)) continue;
    for (const [from, to] of sentences(b.text)) {
      const s = b.text.slice(from, to);
      for (const m of s.matchAll(use)) {
        const x = named.get(m[0].replace(/\s+/g, ' '));
        const raw = x.q.raw.trim();
        // "10% of the Cash Consideration of $38.65M" says itself how much that is
        if (/^\s+of\s+[$\u20ac\u00a3\u20b9]/.test(s.slice(m.index + m[0].length))) continue;
        for (const r of relations(s.slice(0, m.index) + raw + s.slice(m.index + m[0].length))) {
          if (r.stated.start < m.index && /^\s*\(\s*[$\u20ac\u00a3\u20b9]/.test(s.slice(m.index + m[0].length)))
            continue;
          if (r.parts.c.start !== m.index || (x.block === b && x.q.start >= from && x.q.end <= to)) continue;
          const moved = r.stated.start > m.index ? m[0].length - raw.length : 0;
          const stated = { start: r.stated.start + from + moved };
          if (r.ok) {
            remember(tally, file, b, stated);
            tally.sums++;
            continue;
          }
          if (r.loose || apart(r.value, r.stated.value, 2)) continue;
          remember(tally, file, b, stated);
          // a share of another amount of the paper: perhaps the name stands for that one here
          const amount = r.parts.b ? r.stated.value / r.parts.b.value : 2 * r.stated.value;
          all ??= file.blocks.flatMap((y) => figuresOf(y).filter((q) => q.kind === 'money').map((q) => q.value));
          const back = (q) =>
            q.start > m.index
              ? { ...q, start: q.start + from + m[0].length - raw.length }
              : { ...q, start: q.start + from };
          const here = Object
            .entries({ a: r.stated, ...r.parts })
            .filter(([n]) => n !== 'c')
            .map(([n, q]) => [n, back(q)]);
          const first = Math.min(from + m.index, ...here.map(([, q]) => q.start));
          const last = Math.max(from + m.index + m[0].length, ...here.map(([, q]) => q.start + q.raw.length));
          const passage = excerpt(file, b, first, last, 90);
          const figures = Object.fromEntries(here.map(([n, q]) => [n, { exhibit: 0, raw: q.raw.trim() }]));
          yield {
            rule: 'formula',
            weight: 80,
            loose: all.some((v) => v !== x.q.value && near(v, amount)),
            title: `${r.parts.b ? `${r.parts.b.raw.trim()} of` : 'Half of'} the ${x.name} (${raw}) is ${show(r.value, 'money', r.stated.raw)}, not ${r.stated.raw.trim()}`,
            exhibits: [passage, excerpt(file, x.block, x.q.start, x.q.end, 90)],
            proof: {
              stated: 'a',
              formula: r.formula,
              figures: { ...figures, c: { exhibit: 1, raw } },
              whole: r.whole,
              ...(r.strict && { rate: true })
            },
            premise: `The ${x.name} is the one in the second passage.`,
            ask: `Which is wrong, the share or the ${x.name}?`
          };
        }
      }
    }
  }
}
