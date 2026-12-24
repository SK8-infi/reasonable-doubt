// What a few plain sentences have to come to: "The fee is $300 per hour. For 10 hours that is $3,500."
//
// The other checks wait for words that leave no choice. Here the units decide what belongs together, see src/units.js.
// That takes sentences that explain themselves. So a paragraph is read as a whole if it is short, and each run of one
// to three plain sentences is read on its own. A result is doubted only when the units leave one way to work it out,
// when no figure beside it is left over, when no other run gives it, and when no other way of reckoning with the
// figures of its paragraph leads to it either.
import { readQuantity, show } from '../quantity.js';
import { alike, measured, working, reached, near, clock } from '../units.js';
import {
  brief, plain, typed, paragraphs, cut, calculate, apart, oneCurrency, sum, known, remember
} from './passage.js';
import { ENDS, LONGEST, UNSURE } from './plain.js';

const MOST = 8; // figures in one reading
const RUN = 3; // sentences in a row
const BESIDE = 9; // figures of the paragraph that may explain an odd result
const NUMBER =
  /\d[\d.,]*|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter|\w+(?:teen|ty)|hundred|thousand)\b/gi;

// what stands around the text of a message: "On 3 December at 10:14 Tom wrote:", "350 Fifth Avenue, Suite 4200"
const AROUND = [
  /\bwrote:\s*$|^\W*(?:tel|phone|ph|fax|mobile|cell|direct|office|sent)\b\.?\s*:/i,
  /^\W*\d{1,5}\w?\s+(?:[A-Z][\w.]*\s+){1,4}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Square|Plaza)\b(?:[\s,.]+(?:\d{1,6}(?:st|nd|rd|th)?|[A-Z][\w.]*))*\W*$/,
  /^\W*(?:[A-Z][\w.]*[\s,]+){1,4}[A-Z]{2}\s+\d{5}(?:-\d{4})?\W*$/
];

/** The runs of plain sentences in a paragraph that have two figures or more, as [from, to]. */
function* runs(t) {
  const all = cut(t, ENDS).map(([from, to]) => {
    const s = t.slice(from, to);
    return { from, to, figures: plain(s) ? (s.match(NUMBER) ?? []).length : Number.NaN };
  });
  if (all.length < 2) return;
  for (let size = 1; size <= RUN; size++)
    for (let i = 0; i + size <= all.length; i++) {
      const run = all.slice(i, i + size);
      const [{ from }, { to }] = [run[0], run.at(-1)];
      if (to - from <= LONGEST && run.reduce((n, s) => n + s.figures, 0) > 1) yield [from, to];
    }
}
/** A text without the source behind it: "(Source: engagement letter, Section 4.2)". */
const unsourced = (t) => t.replace(/\([^()]*\)[\s.;,]*$/, (s) => (measured(s).length ? s : ''));
/**
 * The paragraphs of a paper with all their readings, each a list of { block, from, to }. The lines of a short text are
 * taken together when they are as short as "Rent: $2,000".
 */
function* texts(file) {
  const short = brief(file);
  const lines = paragraphs(file).filter(
    (b) =>
      !AROUND.some((re) => re.test(b.text)) &&
      // a line such as "Tom Weber | Partner" says nothing about the figures
      (
        !short ||
        typed(unsourced(b.text)) ||
        measured(b.text).length
      )
  );
  const together = short && lines.length > 1 && lines.every((b) => b.text.length < 90);
  for (const blocks of together ? [lines] : lines.map((b) => [b])) {
    const whole = blocks.map((block) => ({ block, from: 0, to: block.text.length }));
    const text = blocks.map((b) => b.text).join('\n');
    const own = blocks.flatMap((block) => [...runs(block.text)].map(([from, to]) => [{ block, from, to }]));
    const fits = (t) => t.length <= LONGEST && (short ? typed(unsourced(t)) : plain(t));
    const all = [...(fits(text) ? [whole] : []), ...own];
    // the hours of a shift stand in one line
    const single = [...whole.filter((x) => fits(x.block.text)).map((x) => [x]), ...own];
    if (single.length) yield { blocks, all, single };
  }
}
/** The figures of a reading, each with its place in the paper. */
const figuresOf = (reading) =>
  reading.flatMap((piece, line) => measured(textOf([piece])).map((q) => ({ ...moved(q, piece), line })));
const textOf = (reading) => reading.map(({ block, from, to }) => block.text.slice(from, to)).join('\n');
const moved = (q, { block, from }) => ({ ...q, start: q.start + from, end: q.end + from, block });
const sentenceOf = (q) => {
  const [from, to] = cut(q.block.text, ENDS).find(([, end]) => q.start < end) ?? [0];
  return q.block.text.slice(from, to);
};

/** Every figure that plain sentences call a total, a result or a rest, against the way in which they say so. */
export function* plainResults(file, files, tally) {
  for (const { blocks, all, single } of texts(file)) {
    const seen = new Map();
    const see = (reading, results) => {
      for (const y of results) {
        const key = `${blocks.indexOf(y.x.block)}|${y.x.start}`;
        // one reading that explains a figure is enough
        if (y.fits || !seen.has(key)) seen.set(key, { ...y, reading });
      }
    };
    for (const r of single) see(r, [...hours(r[0]), ...ages(r[0])]);
    for (const r of all) see(r, results(r, (x) => known(tally, file, x.block, x)));
    for (const { x, fits, parts, doubt, reading } of seen.values()) {
      if (known(tally, file, x.block, x)) continue;
      if (parts && reading[0].block.text !== textOf(reading) && explained(x, parts, blocks)) continue;
      remember(tally, file, x.block, x);
      if (fits) tally.sums++;
      else yield doubt(file);
    }
  }
}

/**
 * Whether the other figures of the same kind in a paragraph lead to a result after all: "There is a filing fee of
 * $500."
 */
function explained(x, parts, blocks) {
  const all = blocks.flatMap((block) => measured(block.text).map((q) => ({ ...q, block })));
  const far = (q) => (q.block === x.block ? Math.abs(q.start - x.start) : Number.MAX_SAFE_INTEGER);
  const isPart = (q) => parts.some((p) => p.block === q.block && p.start === q.start);
  const others = all.filter((q) => far(q) && !isPart(q) && alike(q, x)).sort((a, b) => far(a) - far(b));
  const beside = [...parts, ...others.slice(0, BESIDE - parts.length)];
  return reached(x, beside, textOf(blocks.map((block) => ({ block, from: 0 }))), x.kind === 'number');
}

const OVER = /^[^.;,:]{0,30}\b(?:over|in|during|within|across)\s+(?:(?:the|these|those|last|past|first)\s+){0,2}$/i;
// "over two months" is a time and no limit
const SPELL = /\bover(?=\s+(?:the\s+)?(?:[\w-]+\s+){0,2}(?:days?|weeks?|months?|years?|hours?|weekend)\b)/gi;
/**
 * The results of one reading. The odd ones count only if every figure takes part: one that does not may be the reason.
 */
function results(reading, elsewhere) {
  const text = textOf(reading);
  const all = figuresOf(reading);
  if (all.length < 2 || all.length > MOST) return [];
  const between = (a, b) =>
    a.block === b.block
      ? a.block.text.slice(Math.min(a.end, b.end), Math.max(a.start, b.start))
      : `${a.block.text.slice(a.end)}\n${b.block.text.slice(0, b.start)}`;
  // what a result was worked out from does not count again in the next one
  let open = [];
  const used = new Set(all.filter((q) => q.limit));
  const out = [];
  for (const x of all) {
    const before = open;
    open = [...open, x];
    if (!(x.total || x.equals || x.rest || x.so || x.each) || x.rough || x.limit) continue;
    const after = all.slice(all.indexOf(x) + 1).filter((q) => !(q.total || q.rest));
    for (const others of [before, [...before, ...after]]) {
      if (!others.length || !oneCurrency([x, ...others])) continue;
      const r = working(x, others, between, text);
      const parts = Object.values(r?.parts ?? {});
      // what stands behind a figure explains it only as a price or a rate: "$1,500 in total. Each ticket costs $8."
      if (!r || (others !== before && !(r.formula.includes('*') && parts.some((q) => q.per)))) continue;
      open = open.filter((q) => !parts.includes(q));
      for (const q of [x, ...parts]) used.add(q);
      if (elsewhere(x)) break;
      const value = calculate(r.formula, r.parts);
      if (near(value, x.value)) out.push({ x, fits: true });
      else if (
        !apart(value, x.value, 2) &&
        !others.some((q) => q.rough) &&
        ![x, others.at(-1)].some((q) => UNSURE.test(sentenceOf(q).replace(SPELL, ''))) &&
        !reached(x, all.filter((q) => q !== x), text, x.kind === 'number' && !/[*/]/.test(r.formula))
      )
        out.push({ x, parts, doubt: (file) => told(file, x, r, value) });
      break;
    }
  }
  // "That's 22 motions over two months"
  const spell = (q) => q.time && all.some((x) => used.has(x) && x.end < q.start && OVER.test(between(x, q)));
  return all.every((q) => used.has(q) || spell(q)) ? out : out.filter((y) => y.fits);
}
function told(file, x, r, value) {
  const d = sum(file, x.block, x, r.formula, r.parts, [], r.premise);
  const [base, p] = Object.values(r.parts).map((q) => q.raw.trim());
  if (r.percent && Object.keys(r.parts).length === 2)
    d.title = `${r.percent === 'of' ? `${p} of ${base}` : `${base} ${r.percent} ${p}`} is ${show(value, x.kind)}, not ${x.raw.trim()}`;
  return d;
}

const PAUSE = /\b(?:break|lunch|pause|rest|work\w*|shift|open\w*|clos\w*|stud\w+|bill\w*)\b/i;
const ENDING = /\b(?:so|thus|therefore|ends?|ending|finish\w*|over|until)\b/i;
const MINUTES = /^\s*(?:hours?|hrs?|h)\.?,?\s*(?:and\s+)?(\d{1,2})\s*min/i;
/** "The meeting starts at 9 am and ends at 10 am, so it lasts two hours." */
function* hours(piece) {
  const t = textOf([piece]);
  for (const x of measured(t)) {
    if (x.rough || UNSURE.test(sentenceOf(moved(x, piece)))) continue;
    if (/\b(?:hours?|hrs?|h)\.?,?\s*(?:and\s+)?$/i.test(t.slice(0, x.start))) continue;
    if (
      /^\s*[\w-]+['\u2019]?\s+(?:(?:prior|advance|written)\s+)*(?:notice|in\s+advance|before|prior)\b/i.test(
        t.slice(x.end)
      )
    )
      continue;
    const r = clock(t, x);
    if (!r) continue;
    const last = r.parts.c;
    const says =
      x.total ||
      x.equals ||
      x.so ||
      x.has ||
      // "starts at 6 pm and is 90 minutes long, so it ends at 7 pm"
      (
        x.start < last.start &&
        ENDING.test(t.slice(x.end, last.start))
      ) ||
      (last.end < x.start && !/[.;!?]\s/.test(t.slice(last.end, x.start)));
    if (!says) continue;
    const value = calculate(r.formula, r.parts);
    const more = MINUTES.exec(t.slice(x.end));
    const result = moved(x, piece);
    if (near(value, x.value + (more ? more[1] / 60 : 0))) yield { x: result, fits: true };
    // a break may be left out
    else if (!more && (value < x.value || !PAUSE.test(t))) {
      const parts = Object.fromEntries(Object.entries(r.parts).map(([name, q]) => [name, moved(q, piece)]));
      const [from, to] = Object.values(r.parts).map((q) => q.raw);
      const title = `From ${from} to ${to} is ${show(value)} ${x.time}${value === 1 ? '' : 's'}, not ${show(x.value)}`;
      const doubt = (file) => ({ ...sum(file, piece.block, result, r.formula, parts, [], r.premise), title });
      yield { x: result, doubt };
    }
  }
}

const YEAR = '(?<year>(?:18|19|20)\\d\\d)';
const SINCE = new RegExp(
  `\\b(?:born|founded|established|built|opened|incorporated|formed|started|married|since)\\b[^.;!?\\d]{0,40}?${YEAR}(?!\\d)`,
  'giu'
);
const AGE =
  /(?<![\d.,$])(?<n>\d{1,3})(?:\s+years?\s+old|(?:st|nd|rd|th)\s+(?:anniversary|birthday)|(?=\s+in\s+(?:19|20)\d\d))/giu;
/** "He was born in 1990 and is 40 years old in 2025", "founded in 2010, its 20th anniversary in 2025". */
function* ages(piece) {
  const t = textOf([piece]);
  const [born, ...more] = t.matchAll(SINCE);
  if (!born || more.length) return;
  const said = [...t.matchAll(AGE)].filter(
    (m) => /\s(?:old|anniversary|birthday)$/i.test(m[0]) || /\bturn(?:s|ed|ing)?\s*$/i.test(t.slice(0, m.index))
  );
  const years = [...t.matchAll(/(?<!\d)(?:18|19|20)\d\d(?!\d)/g)];
  if (said.length !== 1 || years.length !== 2 || UNSURE.test(t)) return;
  const place = (raw, start) => moved({ ...readQuantity(raw), raw, start, end: start + raw.length }, piece);
  const [first, last] = years.map((m) => place(m[0], m.index));
  const x = place(said[0].groups.n, said[0].index);
  if (years[0].index !== born.index + born[0].length - 4 || last.value <= first.value) return;
  const age = last.value - first.value;
  // before the birthday of that year
  if (x.value === age || (x.value === age - 1 && /old$/i.test(said[0][0]))) yield { x, fits: true };
  else {
    const parts = { b: first, c: last };
    yield { x, doubt: (file) => sum(file, piece.block, x, 'c-b', parts, [], 'Both years belong to the same story.') };
  }
}
