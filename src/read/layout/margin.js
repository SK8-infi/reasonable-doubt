// The numbers of the lines beside the text, as on the paper of many US courts, in the records of hearings and in
// drafts. They are no part of the text, but everybody cites by them: "page 3, line 5".

import { linesOf } from './line.js';

const MANY = { 1: 20, 5: 5 }; // so many numbers it takes on one page, if every line has one or every fifth line

/** The numbers that stand alone, from top to bottom. Some programs draw every digit on its own. */
function numbersOf(runs) {
  const out = [];
  for (const r of runs.filter((x) => /^\s*\d{1,3}\s*$/.test(x.t)).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const last = out.at(-1);
    if (last?.y === r.y && r.t.length === 1 && Math.abs(r.x - last.end) < 0.1 * r.size) {
      last.n = 10 * last.n + Number(r.t);
      last.end = r.x + r.w;
      last.runs.push(r);
    } else out.push({ n: Number(r.t), x: r.x, end: r.x + r.w, y: r.y, runs: [r] });
  }
  return out;
}

/** The numbers that stand under each other and count up `by` one or five: [{ by, lines, x, end }]. */
function countsOf(numbers, by) {
  const named = new Map();
  for (const x of numbers) named.has(x.n) ? named.get(x.n).push(x) : named.set(x.n, [x]);
  const close = (a, b) => Math.abs(a - b) < 2;
  const under = (a, b) => b.y < a.y && (close(a.x, b.x) || close(a.end, b.end) || close(a.x + a.end, b.x + b.end));
  const used = new Set();
  const out = [];
  for (const first of numbers) {
    if (used.has(first) || !first.n || first.n % by) continue;
    const lines = [first];
    const after = (a) => named.get(a.n + by)?.find((x) => !used.has(x) && under(a, x));
    for (let next = after(first); next; next = after(next)) lines.push(next);
    for (const l of lines) used.add(l);
    out.push({ by, lines, x: Math.min(...lines.map((l) => l.x)), end: Math.max(...lines.map((l) => l.end)) });
  }
  return out;
}

const isLong = (c) => c.lines.length >= MANY[c.by];
const first = (c) => c.lines[0].n;
const last = (c) => c.lines.at(-1).n;
const samePlace = (a, b) => a.by === b.by && (Math.abs(a.x - b.x) < 3 || Math.abs(a.end - b.end) < 3);
const step = ({ lines }) => (lines.length < 2 ? 12 : (lines[0].y - lines.at(-1).y) / (lines.length - 1));

/** Every line has a number, or every fifth one. */
function countsOn({ runs }) {
  const numbers = numbersOf(runs);
  const ones = countsOf(numbers, 1);
  const taken = new Set(ones.filter(isLong).flatMap((c) => c.lines));
  return [...ones, ...countsOf(numbers.filter((x) => !taken.has(x)), 5)];
}

/** Is there an upright line between the numbers and the text? */
const isParted = ({ marks }, { lines, end }) =>
  marks.some((m) => !m.level && m.at > end && m.at < end + 40 && m.from < lines.at(-1).y + 9 && m.to > lines[0].y - 9);

/** Does another page, or another small page on the same sheet, have the same numbers, or does it count on? */
const isRepeated = (a, b) =>
  a !== b &&
  a.by === b.by &&
  (
    (first(a) === first(b) && last(a) === last(b)) ||
    (samePlace(a, b) && [first(a), last(a) + a.by].includes(first(b)))
  );

/**
 * The first column of a table can hold such numbers too. But then it has a heading, or lines between the rows. In the
 * margin of a page there is nothing else: nothing above the numbers, nothing further to the left.
 */
function isColumn({ runs, marks }, count, others) {
  const { by, lines, x, end } = count;
  const [high, low] = [lines[0].y + Math.min(36, 2.5 * step(count)), lines.at(-1).y - 0.5 * step(count)];
  const known = new Set(others.flatMap((o) => o.lines.flatMap((l) => l.runs)));
  // Text further to the left is no hint if the numbers stand between two columns of text, as in a patent, or if it is
  // another small page on the same sheet.
  const patent = by === 5 && lines.length >= 10;
  const nextTo = (r) => r.x + r.w < x + 1 && (patent || others.some((o) => o !== count && o.end < r.x + 1));
  return (
    runs.some((r) => r.x < end && r.y < high && r.y > low && !known.has(r) && r.t.trim() && !nextTo(r)) ||
    marks.some((m) => m.level && m.from < x + 1 && m.to > end - 1 && m.at < lines[0].y && m.at > low)
  );
}

/** The number beside a height, if there is one. */
function beside(count, y) {
  const far = (l) => Math.abs(l.y - y);
  const near = count.lines.reduce((a, b) => (far(b) < far(a) ? b : a));
  return far(near) < 0.6 * step(count) ? near.n : null;
}

/** Which text belongs to these numbers? On a sheet with small pages it ends where the next numbers begin. */
function belongsTo(count, others, above) {
  const high = (c) => c.lines[0].y + above * step(c);
  const low = (c) => c.lines.at(-1).y - 0.6 * step(c);
  const next = others.filter((o) => o.x > count.end && low(o) < high(count) && high(o) > low(count));
  const right = Math.min(...next.map((o) => o.x));
  return (r) => r.x >= count.x && r.x < right && r.y < high(count) && r.y > low(count);
}

const SPEAKER = /^(?:[QA]\.?|(?:BY |THE |M[RS]S?\.? )*\p{Lu}[\p{Lu}'’-]+:)$/u; // "Q.", "THE WITNESS:"

/** Do these numbers stand beside running text? The rows of a table have cells, and some of them more lines than one. */
function isText(place) {
  let all = 0;
  let odd = 0;
  for (const { page, count, others } of place) {
    const known = new Set(others.flatMap((o) => o.lines.flatMap((l) => l.runs)));
    const own = belongsTo(count, others, 0.6);
    for (const l of linesOf(page.runs.filter((r) => own(r) && !known.has(r)))) {
      const bare = count.by === 1 && !count.lines.some((x) => Math.abs(x.y - l.y) < 3); // no number stands beside it
      if (bare || (l.cells.length > 1 && !SPEAKER.test(l.cells[0].text))) odd++;
      all++;
    }
  }
  return odd < 0.35 * all;
}

/** Several small pages on one sheet, each with its own numbers: the text of each, after what stands around them. */
function sheet(runs, marks, counts) {
  const rest = new Set(runs);
  const parts = counts.sort((a, b) => (samePlace(a, b) ? b.lines[0].y - a.lines[0].y : a.x - b.x)).map((c) => {
    const own = [...rest].filter(belongsTo(c, counts, 3)); // with a title like "Page 12"
    for (const r of own) rest.delete(r);
    return { runs: own, marks: [] };
  });
  return [{ runs: [...rest], marks }, ...parts];
}

/**
 * Takes the numbers of the lines out of the text. `pages` are [{ runs, marks }]. Returns for each page its `parts`, one
 * if it is no sheet with small pages, and if every line has its own number a `lineAt` that tells it for a height.
 */
export function withoutLineNumbers(pages) {
  const found = pages.map(countsOn);
  const all = found.flat().filter((c) => c.lines.length >= MANY[c.by] / 4);
  // The numbers of one page alone can be anything, unless a line parts them from the text.
  const sure = found.flatMap((counts, i) =>
    counts.filter((a) => isLong(a) && (isParted(pages[i], a) || all.some((b) => isRepeated(a, b)))));
  const places = []; // the counts at the same place on all pages: [[{ page, count, others }]]
  let reached = 0; // drafts often count on from page to page
  if (sure.length)
    found.forEach((counts, i) => {
      const starts = (c) => isLong(c) || first(c) === c.by || first(c) === reached + c.by;
      const others = counts.filter((c) => starts(c) && sure.some((s) => samePlace(s, c)));
      if (others.length) reached = last(others[0]);
      for (const count of others) {
        const one = { page: pages[i], count, others };
        const place = places.find((p) => samePlace(p[0].count, count));
        if (place) place.push(one);
        else places.push([one]);
      }
    });
  const good = places.filter(
    (place) =>
      !place.some((x) => isColumn(x.page, x.count, x.others)) &&
      (place.some((x) => isParted(x.page, x.count)) || isText(place))
  );
  return pages.map((page) => {
    const counts = good.flatMap((place) => place.filter((x) => x.page === page).map((x) => x.count));
    if (!counts.length) return { parts: [page] };
    const gone = new Set(counts.flatMap((c) => c.lines.flatMap((l) => l.runs)));
    const runs = page.runs.filter((r) => !gone.has(r));
    if (counts.length > 1) return { parts: sheet(runs, page.marks, counts) };
    const [{ by, x, lines }] = counts;
    const before = (r) => r.x < x && r.t.trim() && r.y < lines[0].y + 9 && r.y > lines.at(-1).y - 9;
    const plain = by === 1 && !runs.some(before);
    return { parts: [{ runs, marks: page.marks }], lineAt: plain ? (y) => beside(counts[0], y) : null };
  });
}
