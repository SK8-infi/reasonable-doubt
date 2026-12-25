// Lines of a page: which pieces of text stand on one line, where a line is cut into cells, and what a cell can hold.
//
// A piece of text ("run") is { t, x, y, w, size }. Heights are counted from the bottom of the page.
import { tidy } from '../xml.js';

// ---- What a cell can hold

// All that it has to say in one line: a figure, a date, a dash
const WHOLE =
  /^(?:[\s$€£₹(+\u2013\u2212-]*\d(?:[\d,./:-]*\d)?\s*(?:%|x|[KMB]|mm|bn|million|billion|days?|years?|months?)?\)?\*?|[-\u2013\u2014]+|n\/?a|tbd|yes|no)$/i;
// "(a)", "12." or a bullet before a paragraph. That is no column of a table.
const LABEL = /^(?:\(?(?:\d{1,3}(?:\.\d{1,3})*|[a-zA-Z]|[ivxlc]{1,6}|[IVXLC]{1,6})[).:]?|\(?[a-z]{2}[).]|[•·–-])$/;
const TOTAL = /^\W*(?:\p{L}+\s+){0,2}(?:sub[-\s]?)?totals?\b/iu;
const FIELD = /^[\s_☐☑☒✓✔]+$/; // a box to tick or a line to write on

export const isWhole = (text) => WHOLE.test(text);
export const isLabel = (text) => LABEL.test(text);
export const isTotal = (text) => TOTAL.test(text);
/** A figure and nothing else. A year can also be a heading. */
export const isFigure = (text) => WHOLE.test(text) && /\d/.test(text) && !/^\W*(?:19|20)\d\d\W*$/.test(text);

/** Does this line have cells side by side, as a row of a table has? */
export function isRow(line) {
  const cells = line.cells.filter((c) => !FIELD.test(c.text));
  if (cells.length === 2) return !LABEL.test(cells[0].text) || /^[\s$€£₹(]*[\d,.]+/.test(cells[1].text);
  return cells.length > 2;
}

// ---- The pieces of text in a line

export const runsOf = (line) => line.cells.flatMap((c) => c.runs);
export const middle = (run) => run.x + run.w / 2;

/** The stretches of a line that its text covers, as [from, to]. */
export function covered(line) {
  const out = [];
  for (const r of runsOf(line).filter((x) => x.t.trim()).sort((a, b) => a.x - b.x)) {
    const blank = (t) => 0.25 * r.size * (r.t.length - t.length); // spaces at the ends cover nothing
    const from = r.x + blank(r.t.trimStart());
    const to = r.x + r.w - blank(r.t.trimEnd());
    if (out.length && from - out.at(-1)[1] < 0.35 * line.size) out.at(-1)[1] = Math.max(out.at(-1)[1], to);
    else out.push([from, to]);
  }
  return out;
}

/** How wide is the first word of a cell? */
export function firstWord(cell, size) {
  let end = cell.x;
  for (const r of cell.runs) {
    if (end > cell.x && (r.x - end > 0.16 * size || /^\s/.test(r.t))) break;
    const word = /^\s*\S+/.exec(r.t)?.[0] ?? '';
    end = r.x + (r.w * word.length) / r.t.length;
    if (word.length < r.t.length) break;
  }
  return end - cell.x;
}

/** Joins the pieces of one line to cells. `apart(gap, end, x)` says at which gaps a new cell begins. */
export function cellsOf(runs, size, apart) {
  const cells = [];
  let end = null;
  for (const r of runs.sort((a, b) => a.x - b.x)) {
    const c = cells.at(-1);
    const gap = end === null ? 0 : r.x - end;
    const last = c?.runs.at(-1);
    // letters drawn twice to look bold
    if (last && last.t === r.t && Math.abs(r.x - last.x) < 0.08 * r.size) continue;
    if (!c || (r.t.trim() && apart(gap, end, r.x))) cells.push({ x: r.x, end: r.x + r.w, text: r.t, runs: [r] });
    else {
      c.text += (gap > 0.16 * size && !c.text.endsWith(' ') && !r.t.startsWith(' ') ? ' ' : '') + r.t;
      c.runs.push(r);
      if (r.t.trim()) c.end = r.x + r.w;
    }
    if (r.t.trim()) end = r.x + r.w;
  }
  return cells.map((c) => ({ ...c, text: tidy(c.text) })).filter((c) => c.text);
}

// ---- From pieces to lines

const WIDE = 1.7; // a gap that is wider than this part of the letters cuts a line into cells

/** The size of most letters. */
function usualSize(runs) {
  const sizes = runs
    .filter((r) => r.t.trim())
    .flatMap((r) => Array(Math.min(r.t.length, 200)).fill(r.size))
    .sort((a, b) => a - b);
  return sizes[sizes.length >> 1] ?? 10;
}

/** Is this small piece of text raised or lowered beside the text of a line, as the number of a footnote is? */
const raised = (r, line) =>
  line.size > 1.25 * r.size &&
  r.y - line.y < 0.62 * line.size &&
  r.y - line.y > -0.3 * line.size &&
  r.x < line.end + line.size &&
  r.x > line.x - line.size;

/** Which pieces of text stand on one line? */
function together(runs) {
  const usual = usualSize(runs);
  const lines = [];
  const down = (a, b) => b.y - a.y || a.x - b.x;
  const level = (r, line) => Math.abs(line.y - r.y) < 0.45 * Math.min(line.size, r.size);
  const place = (r, line) => {
    if (!line) return lines.push({ y: r.y, size: r.size, runs: [r], x: r.x, end: r.x + r.w });
    line.runs.push(r);
    line.end = Math.max(line.end, r.x + r.w);
  };
  for (const r of runs.filter((x) => x.size >= 0.8 * usual).sort(down)) {
    const line = lines.findLast((l) => level(r, l));
    place(r, line);
    if (line) line.size = Math.max(line.size, r.size);
  }
  // Small raised marks come after the ordinary text, so that they join the line they belong to.
  for (const r of runs.filter((x) => x.size < 0.8 * usual).sort(down)) {
    const line =
      lines.find((l) => Math.abs(l.y - r.y) < 0.12 * l.size) ??
      lines.find((l) => raised(r, l)) ??
      lines.find((l) => l.size <= 1.25 * r.size && level(r, l));
    const above = line && line.size > 1.25 * r.size && r.y - line.y > 0.12 * line.size;
    if (above && /^\s*\d{1,3}\s*$/.test(r.t)) r.t = ` [${r.t.trim()}] `; // a footnote
    place(r, line);
  }
  return lines.sort((a, b) => b.y - a.y);
}

/**
 * Puts pieces of text into lines from top to bottom, each cut into cells: { y, size, x, end, cells, text, left, right }
 */
export function linesOf(runs) {
  const lines = together(runs)
    .map((l) => {
      const cells = cellsOf(l.runs, l.size, (gap) => gap > WIDE * l.size);
      const text = cells.map((c) => c.text).join(' ');
      return { y: l.y, size: l.size, x: cells[0]?.x ?? 0, end: cells.at(-1)?.end ?? 0, cells, text };
    })
    .filter((l) => l.text);
  cutNarrow(lines);
  const left = Math.min(...lines.map((l) => l.x));
  const right = Math.max(...lines.map((l) => l.end));
  return lines.map((l) => ({ ...l, left, right }));
}

/**
 * Cuts lines also at narrower gaps, where a table has its columns close together: the text behind the gap begins, or
 * ends, at the same place in three lines under each other, or below or above a gap that is wide.
 */
function cutNarrow(lines) {
  const cuts = new Map(); // the places at which each line is cut
  let above = []; // the last gaps above: { from, x, end, line, wide, up, n }
  lines.forEach((line, i) => {
    const parts = covered(line);
    const near = i && lines[i - 1].y - line.y < 2.6 * line.size;
    const all = parts.slice(1).map(([x, end], k) => ({ from: parts[k][1], x, end, line, wide: x - parts[k][1] }));
    const wide = all.map((g) => g.wide);
    // stretched to fill the line
    const even = all.length > 1 && Math.max(...wide) - Math.min(...wide) < 0.1 * line.size;
    const gaps = all.filter((g) => g.wide > 0.8 * line.size);
    for (const g of gaps) g.n = g.wide > WIDE * line.size && !even ? 2 : 1;
    for (const g of near ? gaps : []) {
      g.up = above.find(
        (o) =>
          (Math.abs(o.x - g.x) < 1.5 || Math.abs(o.end - g.end) < 1.5) &&
          Math.min(o.x, g.x) - Math.max(o.from, g.from) > 0.5 * line.size
      );
      if (g.up) g.n += g.up.n;
      if (g.n < 3) continue;
      for (let o = g; o && !cuts.get(o.line)?.has(o.x); o = o.up) {
        if (!cuts.has(o.line)) cuts.set(o.line, new Set());
        cuts.get(o.line).add(o.x);
      }
    }
    const inside = (g) => parts.some(([x, end]) => x < g.x && end > g.from); // text where the gap was above
    above = gaps.length ? gaps : above.filter((g) => near && !inside(g));
  });
  for (const [line, places] of cuts) {
    const at = (x) => [...places].some((p) => Math.abs(p - x) < 1);
    line.cells = cellsOf(runsOf(line), line.size, (gap, _, x) => gap > WIDE * line.size || at(x));
  }
}
