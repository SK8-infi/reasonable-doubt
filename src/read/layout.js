// Puts the text of PDF pages in order: lines, columns, tables, paragraphs. A PDF does not say what belongs together. It
// only says where each piece of text stands and where lines and areas are drawn.
//
// A piece of text ("run") is { t, x, y, w, size }, a drawn line ("mark") is { level, at, from, to }. Heights are counted
// from the bottom of the page.
import { tidy } from './xml.js';

/** Puts pieces of text into lines, each cut into cells where the gaps are wide. */
function linesOf(runs) {
  const sizes = runs
    .filter((r) => r.t.trim())
    .flatMap((r) => Array(Math.min(r.t.length, 200)).fill(r.size))
    .sort((a, b) => a - b);
  const usual = sizes[sizes.length >> 1] ?? 10;
  const lines = [];
  const down = (a, b) => b.y - a.y || a.x - b.x;
  // Small raised marks are placed after the ordinary text, so that they join the line they belong to.
  for (const r of runs.filter((x) => x.size >= 0.8 * usual).sort(down)) {
    const l = lines.findLast((x) => Math.abs(x.y - r.y) < 0.45 * Math.min(x.size, r.size));
    if (l) {
      l.runs.push(r);
      l.size = Math.max(l.size, r.size);
      l.end = Math.max(l.end, r.x + r.w);
    } else lines.push({ y: r.y, size: r.size, runs: [r], x: r.x, end: r.x + r.w });
  }
  for (const r of runs.filter((x) => x.size < 0.8 * usual).sort(down)) {
    const raised = (x) =>
      x.size > 1.25 * r.size &&
      r.y - x.y < 0.62 * x.size &&
      r.y - x.y > -0.3 * x.size &&
      r.x < x.end + x.size &&
      r.x > x.x - x.size;
    const l =
      lines.find((x) => Math.abs(x.y - r.y) < 0.12 * x.size) ??
      lines.find(raised) ??
      lines.find((x) => x.size <= 1.25 * r.size && Math.abs(x.y - r.y) < 0.45 * Math.min(x.size, r.size));
    if (l) {
      if (l.size > 1.25 * r.size && r.y - l.y > 0.12 * l.size && /^\s*\d{1,3}\s*$/.test(r.t)) r.t = ` [${r.t.trim()}] `;
      l.runs.push(r);
      l.end = Math.max(l.end, r.x + r.w);
    } else lines.push({ y: r.y, size: r.size, runs: [r], x: r.x, end: r.x + r.w });
  }
  const done = lines
    .sort((a, b) => b.y - a.y)
    .map((l) => {
      const cells = cellsOf(l.runs, l.size, (gap) => gap > 1.7 * l.size);
      const text = cells.map((c) => c.text).join(' ');
      return { y: l.y, size: l.size, x: cells[0]?.x ?? 0, end: cells.at(-1)?.end ?? 0, cells, text };
    })
    .filter((l) => l.text);
  close(done);
  const left = Math.min(...done.map((l) => l.x));
  const right = Math.max(...done.map((l) => l.end));
  return done.map((l) => ({ ...l, left, right }));
}

/**
 * Cuts lines also at narrower gaps, where a table has its columns close together: in at least three lines under each
 * other the text behind the gap begins, or ends, at the same place.
 */
function close(lines) {
  let above = [];
  const cuts = new Map();
  lines.forEach((l, i) => {
    const parts = covered(l);
    const near = i && lines[i - 1].y - l.y < 2.6 * l.size;
    const gaps = parts.slice(1).map(([x, end], k) => ({ from: parts[k][1], x, end, l, n: 1 })).filter((g) => g.x - g.from > 0.8 * l.size);
    for (const g of near ? gaps : []) {
      g.up = above.find((o) => (Math.abs(o.x - g.x) < 1.5 || Math.abs(o.end - g.end) < 1.5) && Math.min(o.x, g.x) - Math.max(o.from, g.from) > 0.5 * l.size);
      if (g.up) g.n = g.up.n + 1;
      if (g.n >= 3) for (let o = g; o && !cuts.get(o.l)?.has(o.x); o = o.up) (cuts.get(o.l) ?? cuts.set(o.l, new Set()).get(o.l)).add(o.x);
    }
    above = gaps;
  });
  for (const [l, places] of cuts)
    l.cells = cellsOf(runsOf(l), l.size, (gap, _, x) => gap > 1.7 * l.size || [...places].some((p) => Math.abs(p - x) < 1));
}

/** Joins the pieces of one line. `apart` says at which gaps a new cell begins. */
function cellsOf(runs, size, apart) {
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

/**
 * Finds the empty strip between columns of running text. A table has such strips too, but its cells do not fill their
 * columns line after line.
 */
function gutter(lines) {
  if (lines.length < 12) return null;
  const { left, right } = lines[0];
  const width = right - left;
  const wide = (cells) => cells.reduce((n, c) => n + c.end - c.x, 0);
  const words = (cells) => cells.reduce((n, c) => n + c.text.split(' ').length, 0);
  let best = null;
  for (let g = left + 0.2 * width; g < left + 0.8 * width; g += width / 120) {
    const none = { both: 0, l: 0, r: 0, fl: 0, fr: 0, cl: 0, cr: 0, wl: 0, wr: 0 };
    let t = { ...none };
    const close = () => { // a stretch of lines that leaves the strip empty has ended
      const score = t.both + Math.min(t.l, t.r);
      const fill = Math.min(t.fl / (t.both + t.l || 1) / (g - left), t.fr / (t.both + t.r || 1) / (right - g));
      const text = Math.min(t.wl / (t.cl || 1), t.wr / (t.cr || 1)) > 2.5; // a cell of a table often has only one word
      if (score >= 12 && fill > 0.68 && text && !(best?.score >= score)) best = { g, score };
      t = { ...none };
    };
    for (const l of lines) {
      const a = l.cells.filter((c) => c.end <= g + 1);
      const b = l.cells.filter((c) => c.x >= g - 1);
      if (a.length + b.length < l.cells.length) {
        close();
        continue;
      }
      t.fl += wide(a);
      t.fr += wide(b);
      t.cl += a.length;
      t.cr += b.length;
      t.wl += words(a);
      t.wr += words(b);
      t[a.length && b.length ? 'both' : a.length ? 'l' : 'r']++;
    }
    close();
  }
  return best?.g ?? null;
}

function inOrder(runs, deep = 0) {
  const lines = linesOf(runs);
  const g = deep < 3 ? gutter(lines) : null;
  if (!g) return lines;
  const out = [];
  let band = [];
  const close = () => { // the lines between two that cross the strip are read column by column
    if (!band.length) return;
    const top = Math.max(...band.map((l) => l.y + 0.5 * l.size));
    const low = Math.min(...band.map((l) => l.y - 0.3 * l.size));
    const own = runs.filter((r) => r.y < top && r.y > low);
    out.push(...inOrder(own.filter((r) => r.x < g - 1), deep + 1), ...inOrder(own.filter((r) => r.x >= g - 1), deep + 1));
    band = [];
  };
  for (const l of lines)
    if (l.cells.some((c) => c.x < g - 2 && c.end > g + 2)) {
      close();
      out.push(l);
    } else band.push(l);
  close();
  return out;
}

// A cell that says all it has to say in one line: a figure, a date, a dash
const WHOLE =
  /^(?:[\s$€£₹(+\u2013\u2212-]*\d(?:[\d,./:-]*\d)?\s*(?:%|x|[KMB]|mm|bn|million|billion|days?|years?|months?)?\)?\*?|[-\u2013\u2014]+|n\/?a|tbd|yes|no)$/i;
// "(a)", "12." or a bullet before a paragraph. That is no column of a table.
const LABEL = /^(?:\(?(?:\d{1,3}(?:\.\d{1,3})*|[a-zA-Z]|[ivxlc]{1,6}|[IVXLC]{1,6})[).:]?|\(?[a-z]{2}[).]|[•·–-])$/;
// A cell with a figure and nothing else. A year can also be a heading.
const isFigure = (text) => WHOLE.test(text) && /\d/.test(text) && !/^\W*(?:19|20)\d\d\W*$/.test(text);
const TOTAL = /^\W*(?:\p{L}+\s+){0,2}(?:sub[-\s]?)?totals?\b/iu;
const FIELD = /^[\s_☐☑☒✓✔]+$/; // a box to tick or a line to write on
const isRow = (l) => {
  const cells = l.cells.filter((c) => !FIELD.test(c.text));
  if (cells.length === 2) return !LABEL.test(cells[0].text) || /^[\s$€£₹(]*[\d,.]+/.test(cells[1].text);
  return cells.length > 2;
};
const runsOf = (l) => l.cells.flatMap((c) => c.runs);
const middle = (r) => r.x + r.w / 2;

/** The stretches of a line that its text covers. */
function covered(l) {
  const out = [];
  for (const r of runsOf(l).filter((x) => x.t.trim()).sort((a, b) => a.x - b.x)) {
    const blank = (t) => 0.25 * r.size * (r.t.length - t.length); // spaces at the ends cover nothing
    const from = r.x + blank(r.t.trimStart());
    const to = r.x + r.w - blank(r.t.trimEnd());
    if (out.length && from - out.at(-1)[1] < 0.35 * l.size) out.at(-1)[1] = Math.max(out.at(-1)[1], to);
    else out.push([from, to]);
  }
  return out;
}

/**
 * The empty strips that run down through all these lines. Up to `may` lines are allowed to run over a strip, as the text
 * of a cell does that is joined with its neighbours.
 */
const strips = (lines, least, may) => between(lines.flatMap((l, i) => covered(l).map(([a, b]) => [a, b, i])), least, may);
function between(all, least, may = 0) {
  const ends = all.flatMap(([a, b]) => [[a, 1], [b, -1]]).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out = [];
  let deep = 0;
  let from = null;
  let first = null; // where the text of the columns that most rows have begins
  for (const [x, step] of ends) {
    if (step > 0 && deep === may) {
      if (from !== null && x - from >= least) out.push({ from, to: x });
      first ??= x;
      from = null;
    }
    deep += step;
    if (step < 0 && deep === may) from = x;
  }
  if (!may) return out;
  if (first === null) return between(all, least);
  // The first and the last columns can have text in only a few rows. Such text stands beside that of the next column. If
  // not, it is a heading above figures that keep to the other side of their column.
  const beside = (own, x, y) => own.some(([, , i]) => all.some(([a, b, j]) => i === j && a < y && b > x));
  const before = all.filter(([, b]) => b <= first - least);
  const after = all.filter(([a]) => a >= from + least);
  const start = beside(before, first, out[0]?.from ?? from)
    ? [...between(before, least), { from: Math.max(...before.map(([, b]) => b)), to: first }]
    : [];
  const end = beside(after, out.at(-1)?.to ?? first, from)
    ? [{ from, to: Math.min(...after.map(([a]) => a)) }, ...between(after, least)]
    : [];
  // Text that only reaches into a strip makes it narrower, and text in the middle of it is a column of its own.
  const inner = out.flatMap((s) => {
    const parts = [];
    let end = s.from;
    const own = all.filter(([a, b]) => b > s.from && a < s.to && (a > s.from || b < s.to)).sort((a, b) => a[0] - b[0]);
    for (const [a, b] of [...own, [s.to, s.to]]) {
      if (a - end >= least) parts.push({ from: end, to: a });
      end = Math.max(end, b);
    }
    return parts.length || own.some(([a, b]) => a > s.from && b < s.to) ? parts : [s];
  });
  return [...start, ...inner, ...end];
}

/**
 * Joins the text of lines that follow each other. A hyphen at the end of a line can belong to the word, as in
 * "long-term", or only cut it. `words` are all words of the document, and `words.cuts` says that it often cuts words.
 */
function flow(texts, words) {
  return texts.reduce((all, t) => {
    const a = /(?:^|[^\p{L}\d-])((?:[\p{L}\d]+-)*?)([\p{L}\d]+)-$/u.exec(all);
    if (!a) return `${all} ${t}`;
    const b = /^\p{Ll}+(-?)/u.exec(t);
    if (!b || !/\p{Ll}$/u.test(a[2])) return /^[\p{L}\d]/u.test(t) ? all + t : `${all} ${t}`;
    const [x, y] = [a[2].toLowerCase(), b[0].replace('-', '')];
    const part = words.has(`${x}-${y}`) || !words.cuts || a[1] || b[1] || (words.has(y) && words.has(x));
    return (words.has(x + y) || !part ? all.slice(0, -1) : all) + t;
  });
}

// ---- Tables
//
// A table is kept as a list of bands until all its pages are known. A band is what stands between two drawn lines, or a
// part of the page without such lines: { page, lines, walls, one }. `walls` are the places of upright lines, `one` says
// that drawn lines enclose it, so that it should be one row, and `cut` that the page ended inside of it.

/** Lines without those that may be titles: text that stands alone can run over the columns. */
const inCells = (lines) => (lines.filter(isRow).length > 1 ? lines.filter((l) => l.cells.length > 1) : lines);

/** The empty strips between the columns of a table. */
function columnsOf(bands) {
  const size = bands[0].lines[0].size;
  const open = inCells(bands.filter((b) => !b.walls.length && !b.title).flatMap((b) => b.lines.filter((l) => !l.title)));
  const rows = open.filter(isRow).length;
  const free = strips(open, 0.4 * size, rows < 4 ? 0 : Math.ceil(rows / 12));
  const walls = [];
  for (const w of bands.flatMap((b) => b.walls)) if (!walls.some((v) => Math.abs(v - w) < 3)) walls.push(w);
  // Rows without upright lines can leave several columns empty beside each other. The lines of other rows part them.
  const own = (s) => walls.filter((w) => s.from <= w + 2 && s.to >= w - 2);
  const one = free.filter((s) => own(s).length < 2);
  const rest = walls.filter((w) => !one.some((s) => own(s).includes(w))).map((w) => ({ from: w - 1, to: w + 1 }));
  return [...one, ...rest].sort((a, b) => a.from - b.from);
}

/** Does the text of a line run over a strip? */
const over = (s, l) => covered(l).some(([a, b]) => a < s.from + 1 && b > s.to - 1);
/** How many of these lines run over a strip? */
const crossed = (s, lines) => lines.filter((l) => over(s, l)).length;
/** Does the text of a line stay inside the columns? In a table with many columns not every strip has to be real. */
const within = (columns, l) => columns.filter((s) => over(s, l)).length <= columns.length / 8;
const same = (a, b) => a.length === b.length && a.every((w, k) => Math.abs(w - b[k]) < 4);

/** Do these two groups of bands have the same columns, so that they can be one table? */
function alike(a, b) {
  const [p, q] = [a, b].map((x) => ({ strips: columnsOf(x), lines: x.flatMap((y) => y.lines).filter((l) => !l.title) }));
  // The text of one leaves the columns of the other free, and has no column of its own between them.
  const keeps = (x, y) => {
    const few = y.lines.length / 4;
    const rich = x.strips.length >= y.strips.length && x.lines.filter(isRow).length > 2;
    const inside = (s) => y.lines.filter((l) => covered(l).some(([c, d]) => c > s.from + 3 && d < s.to - 3)).length;
    const good = x.strips.filter((s) => crossed(s, y.lines) <= few && !(rich && inside(s) > few));
    return good.length >= (y.lines.length < 4 ? 0.4 : 0.7) * x.strips.length;
  };
  return keeps(p, q) && keeps(q, p) && !loses(p.lines, q.lines);
}

/** Would the rows of two groups of lines lose cells if both had the same columns? Then they are two tables. */
function loses(a, b) {
  const size = a[0].size;
  const both = strips([a, b].flatMap(inCells), 0.5 * size);
  const cells = (l, columns) => new Set(covered(l).map(([x, y]) => columns.filter((s) => s.from + s.to < x + y).length)).size;
  return [a, b].some((lines) => {
    const own = strips(inCells(lines), 0.8 * size);
    const lost = lines.map((l) => cells(l, own) - cells(l, both)).filter((n, i) => n > 0 || isRow(lines[i]));
    return lost.length > 1 && lost.reduce((n, x) => n + x, 0) > 0.6 * lost.length;
  });
}

/** Sorts the text of a line into the columns of a table. */
function split(line, columns, walls) {
  const parts = new Map();
  const own = runsOf(line);
  const put = (c, k) => parts.set(k, parts.has(k) ? { ...parts.get(k), end: c.end, text: `${parts.get(k).text} ${c.text}` } : c);
  if (walls.length)
    for (let k = 0; k <= walls.length; k++) {
      const cell = own.filter((r) => walls.filter((w) => w < middle(r)).length === k);
      const at = k && columns.findIndex((s) => s.from <= walls[k - 1] + 2 && s.to >= walls[k - 1] - 2) + 1;
      for (const c of cellsOf(cell, line.size, () => false)) put(c, at);
    }
  else {
    const apart = (gap, end, x) => gap > 0.3 * line.size && columns.some((s) => s.from < x && s.to > end);
    for (const c of cellsOf(own, line.size, apart)) put(c, columns.filter((s) => (s.from + s.to) / 2 < c.x + 1).length);
  }
  return { y: line.y, size: line.size, page: line.page, parts };
}

/** How wide the text of each column is, apart from lines that run into the next one. */
function widest(lines, columns) {
  const out = [];
  for (const l of lines)
    for (const [k, c] of l.parts)
      if (!(c.end > columns[k]?.from + 1)) out[k] = Math.max(out[k] ?? 0, c.end - c.x);
  return Array.from({ length: columns.length + 1 }, (_, k) => out[k] ?? 0);
}
function firstWord(c, size) {
  let end = c.x;
  for (const r of c.runs) {
    if (end > c.x && (r.x - end > 0.16 * size || /^\s/.test(r.t))) break;
    const word = /^\s*\S+/.exec(r.t)?.[0] ?? '';
    end = r.x + (r.w * word.length) / r.t.length;
    if (word.length < r.t.length) break;
  }
  return end - c.x;
}
/** How much room is left in a line of a cell after the first word of the next line? Below zero, the line was full. */
const left = (c, next, room, size) => room - (c.end - c.x) - 0.25 * size - firstWord(next, size);
/** Are these two figures? Not if they are the two ends of a period: "06/15/2019", "– 11/15/2019". */
const twoFigures = (a, b) =>
  WHOLE.test(a) && WHOLE.test(b) && !/^\W+$/.test(a) && !/^\W+$/.test(b) && !/[–—-]$/.test(a) && !/^[–—-]\s*\d+\/\d/.test(b);
/** Does one of these cells go on in the middle of a sentence? At the top of a page only this tells a row from the next. */
const midway = (cells) => cells.some((c) => !/^\W*[\p{Lu}\d]/u.test(c.text));
/** Do two figures stand under each other, or two numbers of rows? */
const clash = (above, parts) =>
  parts.some(([k, c]) => {
    const old = above.get(k)?.text;
    return old && (twoFigures(old, c.text) || (!k && parts.length > 1 && LABEL.test(old) && LABEL.test(c.text)));
  });

/** Which lines of a table form one row? Long text in a cell goes on in the next line. */
function rowsOf(lines, room) {
  const last = [];
  const steps = [];
  for (const l of lines)
    for (const k of l.parts.keys()) {
      if (last[k] && last[k].page === l.page) steps.push(last[k].y - l.y);
      last[k] = l;
    }
  if (!steps.length) return lines.map((l) => [l]);
  steps.sort((a, b) => a - b);
  const tight = steps[Math.floor(0.05 * steps.length)];
  const loose = Math.max(1.1, 0.1 * lines[0].size); // so much can the distance of the lines in one cell differ
  const attempt = (slack) => {
    const rows = [];
    let row = null;
    let clashes = 0;
    let on = 0; // lines that go on in the cells of the line before
    let early = 0; // ... although the next word would still have fitted into the line before
    let full = 0; // ... with text in as many columns as the first line of the row
    let torn = 0; // rows that look as if they went on in the cells of the row before
    const joins = (l) => {
      const parts = [...l.parts];
      const two = clash(row.parts, parts);
      const goes = ([k, c]) => row.parts.has(k) && c.end - c.x < room[k] + 1 && left(row.parts.get(k), c, room[k], l.size) < 0.2 * l.size;
      const title = parts.length === 1 && !parts[0][0] && /:$|^[–—*=-]+ .*[–—*=-]$/.test(parts[0][1].text);
      const follows = !two && !title && parts.length < row.width && parts.every(goes);
      if (row.page !== l.page) return follows && midway([...l.parts.values()]);
      const gap = row.y - l.y;
      if (gap < 0.8 * tight) return !two; // beside the line above it, as in cells that are centred
      if (gap > tight + (slack || loose)) {
        torn += follows;
        return false;
      }
      if (!slack) return follows;
      clashes += two;
      on++;
      full += parts.length >= row.width;
      early += parts.some(([k, c]) => row.parts.has(k) && left(row.parts.get(k), c, room[k], l.size) > l.size);
      return !two;
    };
    for (const l of lines) {
      if (row && joins(l)) row.lines.push(l);
      else rows.push((row = { lines: [l], parts: new Map(), width: l.parts.size }));
      row.y = l.y;
      row.page = l.page;
      for (const [k, c] of l.parts) row.parts.set(k, c);
    }
    const share = (n) => n / (on || 1);
    return { rows: rows.map((r) => r.lines), clashes: clashes / rows.length, torn: torn / rows.length, early: share(early), full: share(full) };
  };
  // Do rows stand further apart than the lines of a cell? Then there is a gap between these two distances. A wrong one
  // would put two figures into one cell. The widest gap is tried first. A narrow one can come from rounded places, so
  // that it has to be certain.
  const near = lines
    .slice(1)
    .map((l, i) => (l.page === lines[i].page ? lines[i].y - l.y : 0))
    .filter((s) => s > tight - 0.8 && s < tight + 0.6 * lines[0].size)
    .sort((a, b) => b - a);
  const gaps = near.slice(1).map((s, i) => ({ wide: near[i] - s, slack: (near[i] + s) / 2 - tight }));
  const widest = gaps.reduce((best, g) => (g.wide > best.wide ? g : best), { wide: 0.9 });
  const narrow = gaps.filter((g) => g !== widest && g.wide > 0.4 && g.slack < loose);
  const good = (a) => a.clashes <= 0.1 && a.early < 0.5;
  const sure = (a) => !a.clashes && a.early < 0.1 && a.full < 0.2 && a.torn < 0.1;
  for (const [slack, fits] of [[widest.slack, good], [loose, good], ...narrow.map((g) => [g.slack, sure])]) {
    if (!(slack > 0) || steps.filter((s) => s > tight + slack).length < 0.15 * steps.length) continue;
    const found = attempt(slack);
    if (fits(found)) return found.rows;
  }
  return attempt(0).rows;
}

/**
 * Do several rows stand between two drawn lines? Then figures stand under each other, and beside them names that did
 * not have to end where they end. In one row with long text every line but the last is full.
 */
function severalRows(lines, room) {
  const above = new Map();
  let two = 0;
  let named = 0;
  for (const l of lines) {
    const parts = [...l.parts];
    if (clash(above, parts)) {
      two++;
      named += parts.some(([k, c]) => above.has(k) && !WHOLE.test(c.text) && left(above.get(k), c, room[k], l.size) > 0.5 * l.size);
    }
    for (const [k, c] of parts) above.set(k, c);
  }
  return named > 0 && named >= 0.5 * two;
}

/** Takes out columns that hold only "$" or ")" and belong to the figure beside them, and columns without any text. */
function plain(rows) {
  const drop = (k) => rows.forEach((r) => r.splice(k, 1));
  const lone = (k, sign) => rows.some((r) => sign.test(r[k]));
  for (let k = rows[0].length - 2; k >= 0; k--)
    if (lone(k, /^[$€£₹(]+$/) && rows.every((r) => !r[k] || !r[k + 1] || /^[$€£₹(]+$/.test(r[k]))) {
      rows.forEach((r) => (r[k + 1] = r[k] + r[k + 1]));
      drop(k);
    }
  for (let k = rows[0].length - 1; k > 0; k--)
    if (lone(k, /^[)%*]+$/) && rows.every((r) => !r[k] || !r[k - 1] || /^[)%*]+$/.test(r[k]))) {
      rows.forEach((r) => (r[k - 1] += r[k]));
      drop(k);
    }
  for (let k = rows[0].length - 1; k >= 0; k--) if (rows.every((r) => !r[k])) drop(k);
}

/**
 * Makes the rows of a table: [{ page, cells, blank, first }]. `blank` says that an empty row stands above, and `first`
 * that another table with the same heading begins.
 */
function rowsOfTable(bands, words) {
  const columns = columnsOf(bands);
  const width = columns.length + 1;
  const rows = [];
  let first = 0; // where the heading of the table stands
  let before = {};
  let heading = { page: bands[0].lines[0].page, rows: 0 };
  const lined = bands.filter((b) => b.top).length > 1;
  const add = (lines, b) => {
    const cells = Array.from({ length: width }, (_, k) => {
      const texts = lines.map((l) => l.parts.get(k)?.text).filter(Boolean);
      return texts.length ? flow(texts, words) : '';
    });
    const page = lines[0].page;
    const old = rows.at(-1);
    const goOn = () => {
      old.cells = old.cells.map((t, k) => (t && cells[k] ? flow([t, cells[k]], words) : t || cells[k]));
      old.lines.push(...lines);
    };
    if (b.rest) return goOn();
    if (page !== heading.page) heading = { page, rows: 0, open: true };
    // The heading of a table is often printed again on every page. In the middle of a page, or after a total, the same
    // heading begins another table: every sheet of a workbook has its own page.
    const again = (k) => cells.join('|') === rows[first + k]?.cells.join('|');
    if (heading.open && heading.rows < 3 && again(heading.rows)) {
      heading.rows++;
      if (heading.rows > 1 || !TOTAL.test(old.cells.find(Boolean))) return true;
      first = rows.length;
    } else if (rows.length > first + 1 && cells.filter(Boolean).length > 1 && !cells.some(isFigure) && again(0))
      first = rows.length;
    if (first && first === rows.length) {
      heading.open = false;
      const title = old.cells.filter(Boolean).length === 1 && !old.first; // a title between the two tables
      if (title) old.first = true;
      rows.push({ page, cells, lines, first: !title });
      return;
    }
    // The page ended inside a row: what follows belongs to its cells. A figure in the middle of its cell stands on only
    // one of the two pages. If lines close the row on both pages, the text has to show that it goes on.
    const cut = before.cut && (b.cut || heading.rows > 0);
    const full = ([k, c]) => {
      const above = old.lines.findLast((l) => l.parts.has(k));
      return above && left(above.parts.get(k), c, room[k], above.size) < 0.2 * above.size;
    };
    const on = heading.open && (cut || (!cells[0] && [...lines[0].parts].every(full))) &&
      cells.every((t, k) => !t || (old.cells[k] ? !twoFigures(old.cells[k], t) : cut && lined));
    // An empty row between two pages cannot be seen. It is assumed above a grand total and above a title.
    const hidden = heading.open && (/^\W*grand\s+total/i.test(cells[0]) || (cells[0] && !cells.slice(1).some(Boolean)));
    heading.open = false;
    if (on) goOn();
    else rows.push({ page, cells, lines, blank: (b.blank || hidden) && rows.length > 0 });
  };
  const cut = bands.map((b) => b.lines.map((l) => split(l, columns, b.walls)));
  const room = widest(cut.filter((_, i) => !bands[i].title).flat(), columns);
  // Between drawn lines stands one row. Other lines, also those of several pages, are sorted into rows by their distances.
  const parts = [];
  bands.forEach((b, i) => {
    if (b.rest || (b.one && !severalRows(cut[i], room))) parts.push({ band: b, lines: cut[i] });
    else if (parts.length && !parts.at(-1).band) parts.at(-1).lines.push(...cut[i]);
    else parts.push({ lines: [...cut[i]] });
  });
  const open = parts.filter((p) => !p.band);
  for (const p of open) {
    p.rows = rowsOf(p.lines, room);
    p.steps = p.rows.map((r, i) => (i && p.rows[i - 1][0].page === r[0].page ? p.rows[i - 1].at(-1).y - r[0].y : 0));
  }
  const steps = open.flatMap((p) => p.steps).filter((s) => s > 0).sort((a, b) => a - b);
  const usual = steps[Math.floor(0.3 * steps.length)]; // how far two rows stand apart that have no empty row between them
  for (const p of parts)
    if (p.band) {
      if (!add(p.lines, p.band)) before = p.band;
    } else p.rows.forEach((r, i) => add(r, { blank: p.steps[i] > 1.8 * usual }));
  // Dashes on the left and figures on the right of one column look like two columns. But no row has both, and there is
  // only one heading.
  const texts = bands.flatMap((b) => b.lines).flatMap(covered);
  for (let k = columns.length - 1; k >= 0; k--) {
    if (rows.some(({ cells }) => cells[k] && cells[k + 1])) continue;
    const [from, to] = [(columns[k - 1]?.to ?? -Infinity) - 3, (columns[k + 1]?.from ?? Infinity) + 3];
    const above = texts.some(([a, b]) => a > from && a < columns[k].from + 1 && b > columns[k].to - 1 && b < to);
    const signs = [k, k + 1].some((j) => rows.every(({ cells }) => /^\W*$/.test(cells[j])));
    const one = rows.length > 2 && !rows[0].cells[k] !== !rows[0].cells[k + 1];
    if (above || signs || one) for (const { cells } of rows) cells.splice(k, 2, cells[k] || cells[k + 1]);
  }
  plain(rows.map((r) => r.cells));
  return rows;
}

/** Joins the pieces of drawn lines that touch each other or lie on one another. */
function joined(marks) {
  const out = [];
  let same = [];
  const close = () => {
    let last = null;
    for (const p of same.sort((a, b) => a.from - b.from))
      if (last && p.from <= last.to + 2) last.to = Math.max(last.to, p.to);
      else out.push((last = { ...p }));
    same = [];
  };
  for (const p of marks.sort((a, b) => a.at - b.at)) {
    if (same.length && p.at - same[0].at > 2) close();
    same.push(p);
  }
  close();
  return out;
}

/**
 * Sorts drawn lines into groups: those that touch, and level ones of the same length that stand under each other. `part`
 * says which lines touch.
 */
function groups(level, upright) {
  const all = [...level, ...upright];
  const up = all.map((_, i) => i);
  const top = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  const near = (a, b) => Math.abs(a - b) < 3;
  const bare = new Set(level);
  level.forEach((h, i) =>
    upright.forEach((v, k) => {
      if (v.at < h.from - 3 || v.at > h.to + 3 || h.at < v.from - 3 || h.at > v.to + 3) return;
      up[top(level.length + k)] = top(i);
      bare.delete(h);
    })
  );
  all.forEach((r, i) => (r.part = top(i)));
  level.forEach((r) => (r.bare = bare.has(r)));
  level.forEach((h, i) =>
    level.slice(0, i).forEach((o, k) => {
      if ((bare.has(h) || bare.has(o)) && near(h.from, o.from) && near(h.to, o.to)) up[top(i)] = top(k);
    })
  );
  const sorted = () => {
    const out = new Map();
    all.forEach((r, i) => (out.get(top(i)) ?? out.set(top(i), []).get(top(i))).push(r));
    return [...out.values()];
  };
  // In a row with fewer cells the line is shorter than in the others.
  for (const g of sorted().filter((x) => x.length > 1 && bare.has(x[0]))) {
    const [from, to] = [g[0].from, g[0].to];
    const [high, low] = [Math.max(...g.map((r) => r.at)), Math.min(...g.map((r) => r.at))];
    level.forEach((h, i) => {
      if (!bare.has(h) || !(near(h.from, from) || near(h.to, to))) return;
      const part = (Math.min(h.to, to) - Math.max(h.from, from)) / Math.max(h.to - h.from, to - from);
      const slack = part > 0.4 ? 30 : 0;
      if (h.at < high + slack && h.at > low - slack) up[top(i)] = top(level.indexOf(g[0]));
    });
  }
  return sorted();
}

/** Finds the tables that are drawn with lines or shaded areas. Returns them, and the text outside. */
function ruled(runs, marks) {
  const level = joined(marks.filter((m) => m.level)).filter((r) => r.to - r.from > 12);
  const upright = joined(marks.filter((m) => !m.level)).filter((r) => r.to - r.from > 5);
  const tables = [];
  const weak = [];
  let rest = runs;
  if (level.length < 2 || level.length * (level.length + upright.length) > 4e6) return { tables, rest, weak };
  const size = (g) => {
    const xs = g.flatMap((r) => (r.level ? [r.from, r.to] : [r.at]));
    const ys = g.flatMap((r) => (r.level ? [r.at] : [r.from, r.to]));
    return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  };
  const heights = runs.map((r) => r.y);
  const pageHeight = heights.reduce((a, b) => Math.max(a, b), 0) - heights.reduce((a, b) => Math.min(a, b), Infinity);
  // A table inside a cell of another one comes first.
  for (const g of groups(level, upright).sort((a, b) => size(a) - size(b)))
    for (const t of drawn(g.filter((r) => r.level), g.filter((r) => !r.level), rest, pageHeight)) {
      if (t.weak) weak.push(t);
      else {
        rest = without(rest, t);
        tables.push(t);
      }
    }
  return { tables, rest, weak };
}
function without(runs, table) {
  const own = new Set(table.bands.flatMap((b) => b.runs));
  return runs.filter((r) => !own.has(r));
}

function drawn(level, upright, runs, pageHeight) {
  if (level.length < 2) return [];
  const west = Math.min(...level.map((r) => r.from));
  const east = Math.max(...level.map((r) => r.to));
  // the heights at which a line goes through most of the table
  const lines = [];
  for (const r of level.sort((a, b) => b.at - a.at)) {
    const h = lines.at(-1);
    const long = r.bare && (Math.abs(r.from - west) < 3 || Math.abs(r.to - east) < 3) ? east - west : r.to - r.from;
    if (h && h.at - r.at < 2.5) {
      h.sum += long;
      h.parts.push(r);
    } else lines.push({ at: r.at, sum: long, parts: [r] });
  }
  const height = (r) => r.y + 0.3 * r.size;
  const inside = runs.filter((r) => middle(r) > west - 3 && middle(r) < east + 3);
  const all = lines.filter((h) => h.sum > 0.4 * (east - west)).map((h) => h.at);
  // Between rows with only a few cells the line is short. It counts if no cell beside it reaches over both rows.
  const short = lines.filter((h) => !all.includes(h.at) && !h.parts.some((r) => r.bare));
  for (const r of short.length ? inside.filter((x) => x.t.trim()) : []) {
    const own = level.filter((m) => m.from < middle(r) && m.to > middle(r)).map((m) => m.at);
    const [top, low] = [own.findLast((y) => y > height(r)), own.find((y) => y <= height(r))];
    for (let k = short.length - 1; k >= 0; k--) if (short[k].at < top - 2 && short[k].at > low + 2) short.splice(k, 1);
  }
  const ys = [...all, ...short.map((h) => h.at)].sort((a, b) => b - a);
  if (!ys.length) return [];
  // Upright lines that go on where the last level line has been drawn: the page ended inside a row.
  const [low, high] = [Math.min(...upright.map((v) => v.from)), Math.max(...upright.map((v) => v.to))];
  const cut = new Set();
  if (high > ys[0] + 4) {
    ys.unshift(high);
    cut.add(1);
  }
  if (low < ys.at(-1) - 4) cut.add(ys.push(low) - 1);
  const bands = ys.slice(1).map((y, i) => {
    const own = inside.filter((r) => height(r) < ys[i] && height(r) > y);
    const walls = [];
    let part = null;
    let boxed = false;
    for (const v of upright.sort((a, b) => a.at - b.at)) {
      const share = (Math.min(v.to, ys[i]) - Math.max(v.from, y)) / (ys[i] - y);
      if (share < 0.7) continue;
      boxed = true;
      if (v.at < west + 3 || v.at > east - 3) continue;
      if (!walls.length || v.at - walls.at(-1) > 2.5) walls.push(v.at);
      part = v.part;
    }
    const text = linesOf(own);
    const open = !walls.length && (text.length > 1 || text.some(isRow)) && strips(text, 0.9 * text[0].size).length > 0;
    return { top: ys[i], low: y, runs: own, lines: text, walls, part, boxed, open, one: true, cut: cut.has(i + 1) };
  });
  const out = [];
  const parts = []; // of the page
  let some = [];
  let gap = false;
  let blank = false; // an empty row stands above
  let roof = null; // where the empty rows above begin
  const close = () => {
    while (some.at(-1)?.title && !some.at(-1).boxed) some.pop(); // text below the table
    const rows = some.filter((b) => b.open).length;
    if (some.some((b) => b.walls.length) || rows) out.push(some);
    some = [];
  };
  // Two tables of the same width can stand under each other.
  const other = (b) => {
    const old = some.findLast((x) => x.walls.length);
    if (b.walls.length && old) return old.part !== b.part && !same(old.walls, b.walls);
    if (!gap || b.title || !some.some((x) => x.open)) return false;
    if (b.walls.length && !b.lines.some((l) => l.cells.some((c) => isFigure(c.text)))) return true; // a shaded heading
    const strip = columnsOf(some);
    if (b.walls.length)
      return b.walls.length !== strip.length || !b.walls.every((w) => strip.some((s) => s.from <= w + 2 && s.to >= w - 2));
    return strip.filter((s) => crossed(s, b.lines)).length > 0.4 * strip.length;
  };
  for (const b of bands) {
    if (!b.lines.length) {
      gap ||= !b.walls.length;
      blank = true;
      roof ??= b.top;
      if (some.length) some.at(-1).floor = b.low;
      continue;
    }
    b.title = !b.walls.length && !b.open;
    if (isPart(b, bands, pageHeight)) {
      close();
      const sides = [west, ...b.walls, east];
      const cells = b.walls.concat(east).map((_, k) => ({ from: sides[k], to: sides[k + 1] }));
      parts.push({ part: true, bands: [b], cells, y: b.top, low: b.low, x: west, end: east });
      continue;
    }
    // Running text between two lines that happen to be equally long is no part of the table.
    if (b.title && b.lines.length > 2) {
      const columns = some.length ? columnsOf(some) : [];
      if (!columns.length || !b.lines.every((l) => within(columns, l))) {
        close();
        continue;
      }
    }
    if (other(b)) close();
    Object.assign(b, { blank, roof: roof ?? b.top, floor: b.low }); // with the empty rows above and below
    some.push(b);
    blank = false;
    roof = null;
    gap = b.title;
  }
  close();
  const tables = out
    .filter((x) => columnsOf(x).length)
    .map((x) => {
      const weak = x.filter((b) => b.open).length < 2 && !x.some((b) => b.walls.length); // one row between two lines
      return { bands: x, y: x[0].top, low: x.at(-1).low, x: west, end: east, weak };
    });
  return [...tables, ...parts];
}

/** Lines can also divide a page, as in a flyer. A box that takes up most of the page is no row of a table. */
const isPart = (b, bands, pageHeight) =>
  b.lines.length > 40 &&
  b.top - b.low > 0.5 * pageHeight &&
  !b.cut &&
  !bands.some((o) => o !== b && o.walls.length && same(o.walls, b.walls));

/**
 * Adds the rows above the first and below the last drawn line of a table. A table with lines only between its rows has
 * them, and so has one that goes on over the end of a page.
 */
function completed(items) {
  const out = [...items];
  for (const t of items.filter((x) => x.bands?.length === 1 || x.bands?.some((b) => !b.walls.length))) {
    const columns = columnsOf(t.bands);
    const fits = (l) => l && !l.bands && l.x > t.x - 3 && l.end < t.end + 3 && within(columns, l);
    for (const way of [-1, 1]) {
      const edge = t.bands.at(way < 0 ? 0 : -1);
      if (edge.walls.length && (way < 0 || t.bands.length > 1)) continue; // only a shaded heading can have rows below it
      const at = out.indexOf(t);
      const lines = [];
      let y = way < 0 ? edge.roof : edge.floor;
      const pads = t.bands.filter((b) => b.top).map((b) => (way < 0 ? b.lines.at(-1).y - b.low : b.top - b.lines[0].y));
      const first = out[at + way];
      if (!fits(first) || Math.abs(first.y - y) > Math.min(...pads) + (isRow(first) ? first.size : 3)) continue;
      // Notes under a table keep a distance from each other, as its rows do. They are no rows.
      const near = (l) => !lines.length || Math.abs(l.y - y) < (lines.some(isRow) ? 2.6 : 1.7) * l.size;
      for (let k = at + way; fits(out[k]) && near(out[k]); k += way) {
        lines.push(out[k]);
        y = out[k].y;
      }
      const all = way < 0 ? lines.length === at : at + lines.length === out.length - 1;
      if (!lines.length || !(all || lines.some(isRow) && !edge.walls.length)) continue;
      if (way < 0) lines.reverse();
      out.splice(way < 0 ? at - lines.length : at + 1, lines.length);
      const band = { lines, walls: [], one: true, cut: all, blank: way > 0 && edge.floor < edge.low };
      if (way < 0) {
        t.bands.unshift(band);
        t.y = lines[0].y + lines[0].size;
      } else {
        t.bands.push(band);
        t.low = lines.at(-1).y;
      }
    }
  }
  return out;
}

/** Finds the tables that show their columns only by empty space, and puts them in the place of their lines. */
function withTables(items) {
  const out = [];
  for (let i = 0; i < items.length;) {
    const n = items[i].bands ? 0 : spaced(items, i);
    if (n) {
      const own = items.slice(i, i + n);
      if (out.length && isHeading(out.at(-1), own)) own.unshift(out.pop());
      out.push({
        bands: [{ lines: own, walls: [] }],
        y: own[0].y + own[0].size,
        low: own.at(-1).y,
        x: Math.min(...own.map((l) => l.x)),
        end: Math.max(...own.map((l) => l.end))
      });
      i += n;
    } else out.push(items[i++]);
  }
  return out;
}

/**
 * Is this line above a table its heading? In a heading the gaps can be nearly as narrow as those between words. But every
 * part of it begins, or ends, where a column does.
 */
function isHeading(l, lines) {
  if (l.bands || l.y - lines[0].y > 2.2 * l.size || l.cells.length > 1) return false;
  const columns = columnsOf([{ lines, walls: [] }]);
  const rows = lines.map((x) => split(x, columns, []).parts);
  const parts = split(l, columns, []).parts;
  const fits = ([k, c]) => rows.some((r) => r.has(k) && (Math.abs(r.get(k).x - c.x) < 2 || Math.abs(r.get(k).end - c.end) < 2));
  return columns.length > 0 && parts.size === columns.length + 1 && [...parts].every(fits);
}

/** Does the text of a line only go on in the cells of the line above it? */
const under = (l, above) => l.cells.every((c) => above.cells.some((o) => Math.abs(o.x - c.x) < 2));

/** How many lines from here on form a table without drawn lines? */
function spaced(items, start) {
  if (!isRow(items[start])) return 0;
  const lines = [items[start]];
  const free = (more) => strips([...lines.filter((l) => !l.title), ...more], 0.5 * items[start].size).length;
  const steps = [];
  let rows = 1;
  let good = 1; // how many of the lines are sure to belong to the table
  let idle = 0; // lines since the last row that do not just go on in the same column
  for (let i = start + 1; i < items.length && idle < 12; i++) {
    const l = items[i];
    const prev = items[i - 1];
    const step = prev.y - l.y;
    const sorted = steps.toSorted((a, b) => a - b);
    const usual = sorted[steps.length >> 1] ?? 0;
    if (l.bands || prev.bands || step < 0 || step > Math.max(3.2 * l.size, 2.6 * usual)) break;
    steps.push(step);
    // Another table can follow closely. A wider gap shows where it may begin.
    const lone = l.cells.length === 1;
    const empty = step > 3.2 * l.size; // as if an empty row stood here
    if (empty && rows < 2) break;
    if (step > 1.25 * usual && rows > 1) {
      const next = [];
      for (let k = i + lone; k < items.length && !items[k].bands && next.length < 8; k++) {
        // The text of a cell can go on in a line that stands alone. If not, it may be a title. A wide gap may be the end.
        const down = items[k - 1].y - items[k].y;
        const on = under(items[k], items[k - 1]) && down < sorted[Math.floor(0.05 * sorted.length)] + 0.8;
        if (next.some(isRow) && (down > 1.25 * usual || (items[k].cells.length === 1 && !on))) break;
        next.push(items[k]);
      }
      const first = next.find(isRow);
      // After an empty row a table goes on with figures. A new one begins with a heading.
      if (empty && !first?.cells.some((c) => isFigure(c.text))) break;
      if (first && !alike([{ lines: lines.slice(-40), walls: [] }], [{ lines: next, walls: [] }])) break;
    }
    if (!free([l])) {
      // A heading or a note inside the table runs over its columns. Right below it the rows go on.
      let k = i + 1;
      while (k < i + 5 && items[k] && !items[k].bands && !(isRow(items[k]) && free([items[k]]))) k++;
      if (k === i + 5 || !items[k] || items[k].bands) break;
      const tight = items.slice(i, k + 1).every((x, j) => items[i + j - 1].y - x.y < 1.25 * usual);
      if (!tight && (k > i + 1 || l.cells.length > 1)) break;
      l.title = true;
    }
    lines.push(l);
    if (isRow(l)) {
      rows++;
      good = lines.length;
      idle = 0;
    } else if (!lone || !under(l, prev) || step > 1.1 * usual) idle++;
  }
  if (rows < 2) {
    // A single row with a figure, and the lines in which its cells go on.
    if (!/[$€£₹%]|\d[\d,.]*$/.test(lines[0].text)) return 0;
    const [first, second] = lines[0].cells;
    const goes = (l) => under(l, lines[0]) && (l.x > first.x + 2 || l.cells[0].end < second.x - 0.5 * l.size);
    let n = 1;
    while (n < lines.length && goes(lines[n]) && lines[n - 1].y - lines[n].y < 1.7 * lines[n].size) n++;
    return n;
  }
  // Lines below the last row belong to it only if its text goes on in them.
  const columns = columnsOf([{ lines: lines.slice(0, good), walls: [] }]);
  const cut = lines.map((l) => split(l, columns, []));
  let n = 0;
  for (const r of rowsOf(cut, widest(cut, columns))) if (n < good) n += r.length;
  return n;
}

/** The lines and tables of a page, in the order in which they are read. */
export function layOut(runs, marks = []) {
  const { tables, rest, weak } = ruled(runs, marks);
  const boxed = (t, c) => {
    const own = t.bands[0].runs.filter((r) => middle(r) > c.from && middle(r) < c.to);
    const lines = marks.filter((m) =>
      m.level
        ? m.at > t.low + 3 && m.at < t.y - 3 && m.from > c.from - 3 && m.to < c.to + 3
        : m.at > c.from + 3 && m.at < c.to - 3 && m.from > t.low - 3 && m.to < t.y + 3
    );
    return own.length ? layOut(own, lines) : [];
  };
  const place = (own, text) => {
    const items = inOrder(text);
    for (const t of own.sort((a, b) => b.y - a.y)) {
      const below = items.findIndex((l) => l.y < t.y && l.x < t.end && l.end > t.x);
      items.splice(below < 0 ? items.length : below, 0, ...(t.part ? t.cells.flatMap((c) => boxed(t, c)) : [t]));
    }
    return items;
  };
  const items = place(tables, rest);
  // One row between two lines at the top of a page can be the last row of a table that began on the page before.
  const last = weak.sort((a, b) => b.y - a.y)[0];
  if (last && !tables.some((t) => t.y > last.y))
    items.other = place([last, ...tables].map((t) => ({ ...t, bands: [...t.bands] })), without(rest, last));
  items.line = marks.reduce((top, m) => (m.level ? Math.max(top, m.at) : top), -Infinity); // the highest drawn line
  return items;
}

/**
 * How many lines at the top of a page are the rest of the last row of a table without drawn lines? They stand under the
 * text of its cells, as close to each other as the lines of a cell, and the first column is empty.
 */
function restOf(table, columns, items) {
  const own = table.bands.at(-1).lines;
  const above = { cells: own.slice(-3).flatMap((l) => l.cells) };
  const cut = own.map((l) => split(l, columns, []));
  const last = rowsOf(cut, widest(cut, columns)).at(-1).flatMap((l) => [...l.parts.values()].map((c) => c.x));
  const start = Math.max(columns[0]?.from, Math.min(...last) + 1.5 * own[0].size);
  const fits = (l) => l && !l.bands && l.x > start && within(columns, l) && under(l, above);
  if (!fits(items[0]) || TOTAL.test(items[0].text) || items[0].cells.every((c) => isFigure(c.text))) return 0;
  let n = 1;
  while (fits(items[n]) && items[n - 1].y - items[n].y < tightOf(own) + 1) n++;
  return n;
}
/** The last row of a table without drawn lines, at the top of a page: its first cell can go on below the others. */
function moreOf(table, items, top) {
  const own = items[top].bands.at(-1);
  if (own.one || !continues(table, items[top])) return;
  const first = { cells: own.lines[0].cells.slice(0, 1) };
  const end = columnsOf(table.bands)[0]?.from + 1;
  const near = tightOf(table.bands.at(-1).lines) + 1;
  const fits = (l) => l && !l.bands && l.end < end && under(l, first) && own.lines.at(-1).y - l.y < near;
  while (fits(items[top + 1])) own.lines.push(...items.splice(top + 1, 1));
}
/** How close to each other do the lines of a cell stand? */
function tightOf(lines) {
  const steps = lines.slice(1).map((l, i) => lines[i].y - l.y).filter((s) => s > 0.8 * lines[0].size).sort((a, b) => a - b);
  return steps[Math.floor(0.05 * steps.length)] ?? 0;
}

/** Does the table at the end of a page go on at the top of the next one? */
function continues(table, next) {
  // A shaded heading has walls too. Below other rows it can belong to the table after this one.
  const k = next.bands.findIndex((b) => b.walls.length);
  if (k > 0 && next.bands.slice(0, k).some((b) => !b.title)) next = { ...next, bands: next.bands.slice(0, k) };
  const walls = (bands) => bands.map((b) => b.walls).sort((a, b) => b.length - a.length)[0];
  const [a, b] = [table.bands, next.bands].map(walls).sort((x, y) => x.length - y.length);
  if (a.length) return a.length >= 0.6 * b.length && a.every((w) => b.some((v) => Math.abs(v - w) < 4));
  if (Math.min(table.end, next.end) - Math.max(table.x, next.x) < 0.5 * (table.end - table.x)) return false;
  return alike(table.bands, next.bands);
}

const START =
  /^(?:[-•·*–]\s|[([]?(?:\d{1,3}(?:\.\d{1,3})*|[a-zA-Z]|[ivxlcIVXLC]{1,5})[)\].]\s|(?:section|article|clause|schedule|exhibit|annex)\s+[\dA-Z])/i;

const SIGNED = /^(?:by|name|title|its|date|dated|signature|address|attention|attn|phone|telephone|fax|facsimile|e-?mail)\s*:/i;

/** All words of a document, without the pieces of words that are cut at the end of a line. */
function vocabulary(pages) {
  const words = new Set();
  const pairs = []; // what stands before a hyphen at the end of a line, and what comes after it
  let last = null;
  for (const l of pages.flat().flatMap((x) => x.bands?.flatMap((b) => b.lines) ?? [x])) {
    const cut = last?.cells.filter((c) => c.text.endsWith('-')) ?? [];
    for (const c of l.cells) {
      const before = cut.find((x) => Math.abs(x.x - c.x) < 3) ?? (l.cells.length === 1 && cut.at(-1));
      const a = before && /(\p{L}*\p{Ll})-$/u.exec(before.text);
      const b = /^\p{Ll}+/u.exec(c.text);
      if (a && b) pairs.push([a[1].toLowerCase(), b[0]]);
      const whole = c.text.replace(cut.length ? /^[\p{L}-]+|\p{L}+-$/gu : /\p{L}+-$/u, ' ').toLowerCase();
      for (const [w] of whole.matchAll(/\p{L}{3,}(?:-\p{L}+)*/gu)) words.add(w);
    }
    last = l;
  }
  // Half of a cut word is seldom a word itself.
  const cut = ([x, y]) => (words.has(x + y) ? 1 : words.has(y) || words.has(`${x}-${y}`) ? -1 : words.has(x) ? -0.5 : 0.5);
  words.cuts = pairs.reduce((n, p) => n + cut(p), 0) > 0;
  return words;
}

/** Notes for each line how far the text around it goes to the right. It can stand beside a picture or a box. */
function measure(items) {
  for (let i = 0; i < items.length;) {
    let k = i + 1;
    const next = (a, b) => !a.bands && !b.bands && a.y > b.y && a.y - b.y < 2 * b.size && Math.abs(a.x - b.x) < 60;
    while (k < items.length && next(items[k - 1], items[k])) k++;
    const own = items.slice(i, k);
    const ends = own.map((l) => l.end).sort((a, b) => b - a);
    // Three lines that end at nearly the same place show an edge.
    const edge = ends.find((e, j) => ends[j + 2] > e - 3 * own[0].size) ?? Infinity;
    for (const l of own) l.edge = edge;
    i = k;
  }
}
const rightOf = (l) => Math.min(l.right, Math.max(l.edge ?? Infinity, l.end));

/** Joins the lines of all pages to paragraphs and tables, each with its address. */
export function blocksOf(pages) {
  // Lines that return on most pages at the same height are headers and footers. "Page 3 of 12" counts as the same line
  // every time.
  const key = (l) => (l.bands ? '' : `${l.text.replace(/\d+/g, '#')}@${Math.round(l.y / 6)}`);
  const count = new Map();
  const blocks = [];
  if (pages.length > 2)
    for (const p of pages)
      for (const k of new Set([...p.slice(0, 3), ...p.slice(-3)].map(key))) count.set(k, (count.get(k) ?? 0) + 1);
  // How far apart are the lines of a paragraph? A page with only a few lines does not tell.
  const stepsOf = (items) =>
    items.slice(1).map((l, i) => (l.bands || items[i].bands ? 0 : (items[i].y - l.y) / l.size)).filter((v) => v > 0.6 && v < 3);
  const usual = (steps) => steps.sort((a, b) => a - b)[Math.floor(steps.length * 0.3)] ?? 1.2;
  const overall = usual(pages.flatMap(stepsOf));
  const words = vocabulary(pages);
  let tables = 0;
  let buf = null; // the paragraph that is being read
  let table = null; // the table that is being read
  let title = null; // text below a table that may be a title inside of it: { table, tables, lines, blocks, x, y, low }
  const flush = () => {
    if (buf) blocks.push({ at: `page ${buf.page}, paragraph ${buf.n}`, text: tidy(buf.text) });
    if (table) {
      let n = ++tables;
      let row = 0;
      for (const { page, cells, blank, first } of rowsOfTable(table.bands, words)) {
        if (first) [n, row] = [++tables, 0];
        row += blank ? 2 : 1;
        blocks.push({
          at: `page ${page}, table ${n}, row ${row}`,
          table: `p${n}`,
          row,
          cells: cells.map((text) => ({ text })),
          text: cells.join(' | ')
        });
      }
    }
    buf = table = null;
  };
  // A title stands inside the table above it if that table goes on below it with figures.
  const inside = (next) => {
    const rows = next.bands[0].one ? next.bands[0].lines : next.bands[0].lines.filter(isRow).slice(0, 1);
    if (!title || !rows.some((l) => l.cells.some((c) => isFigure(c.text))) || !continues(title.table, next)) return false;
    const { lines, low } = title;
    ({ table, tables } = title);
    blocks.length = title.blocks;
    buf = title = null;
    const band = { lines, walls: [], title: true, blank: low - lines[0].y > 2.2 * lines[0].size };
    table.bands.push(table.bands.at(-1).one ? { ...band, one: true } : band);
    return true;
  };
  const itemsOf = (all) => completed(all.filter(
    (l) =>
      l.bands ||
      !(count.get(key(l)) > Math.max(2, pages.length * 0.5)) &&
      !/^(?:page\s+)?\W*\d{1,4}\W*(?:of\s+\d+)?$/i.test(l === all[0] || l === all.at(-1) ? l.text : 'x')
  ));
  pages.forEach((all, pi) => {
    const page = pi + 1;
    let items = all.other && table ? itemsOf(all.other) : [];
    if (!items[0]?.weak || !continues(table, items[0])) items = itemsOf(all);
    for (const t of items) for (const l of t.bands?.flatMap((b) => b.lines) ?? [t]) l.page = page;
    // The page before ended inside a row, which goes on here.
    if (table && items[0] && !items[0].bands) {
      const columns = columnsOf(table.bands);
      if (table.bands.at(-1).cut) {
        const n = items.findIndex((l) => l.bands || l.y < all.line); // down to the first drawn line
        if (n > 0 && items.slice(0, n).every((l) => within(columns, l)))
          table.bands.push({ lines: items.splice(0, n), walls: [], one: true, cut: true });
      } else if (!table.bands.at(-1).one) {
        const n = restOf(table, columns, items);
        if (n) table.bands.push({ lines: items.splice(0, n), walls: [], rest: true });
      }
    }
    items = withTables(items);
    if (items[0]?.bands) inside(items[0]);
    title = null;
    const top = items.findIndex((l) => l.bands);
    if (table && top >= 0 && top < 15) moreOf(table, items, top);
    const steps = stepsOf(items);
    const step = steps.length < 8 ? Math.min(usual(steps), overall) : usual(steps);
    // The text of a cell can go on at the top of the next page, and so can the last row of a table.
    if (table && top > 0 && top < 15) {
      const columns = columnsOf(table.bands);
      const lines = items.slice(0, top);
      if (lines.every((l) => within(columns, l))) {
        const band = { lines, walls: [] };
        if (continues(table, items[top])) items.splice(0, top + 1, { ...items[top], bands: [band, ...items[top].bands] });
        else if (lines.some((l) => isRow(l) && l.cells.some((c) => isFigure(c.text)))) {
          table.bands.push(band);
          items.splice(0, top);
        }
      }
    }
    measure(items);
    let n = 0;
    items.forEach((l, i) => {
      if (l.bands) {
        if (inside(l) || (i === 0 && table && continues(table, l))) table.bands.push(...l.bands);
        else {
          flush();
          table = l;
        }
        title = null;
        return;
      }
      if (table) {
        const { x, low } = items[i - 1] ?? {};
        title = { table, tables, lines: [], blocks: blocks.length, x, y: low, low };
        flush();
      }
      if (title && title.lines.push(l) < 3 && l.cells.length === 1 && Math.abs(l.x - title.x) < 9 && title.y - l.y < 5 * l.size)
        title.y = l.y;
      else title = null;
      const prev = items[i - 1]?.bands ? null : items[i - 1];
      const text = l.text;
      const old = buf?.last;
      const short = old && old.end < rightOf(old) - 0.25 * (rightOf(old) - old.left);
      const gap = prev ? (prev.y - l.y) / l.size : 9;
      const turn = i === 0 || gap < -1; // a new page or a new column
      // A line that still had room for the next word was the last one of its paragraph.
      const full = old && rightOf(old) - old.end - 0.25 * l.size - firstWord(l.cells[0], l.size) < 0.5 * l.size;
      const chance = full && Math.abs(old.x - l.x) < 2 && !START.test(old.text); // "(b)" that only happens to begin a line
      const signed = SIGNED.test(text) && (/_{3}/.test(text) || old?.end < old?.right - 2 * l.size);
      const line = /^[_\s]+$/.test(text) && /[.:;]$/.test(buf?.text); // a line to write on, below a sentence
      const heading = !full && START.test(text) && /^\W*\p{Lu}{2}/u.test(text); // "EXHIBIT C"
      const ended = old && /^[^\p{Ll}]/u.test(text) && (short || signed || line || heading || /_{3}\W*$/.test(old.text));
      // A paragraph goes on when the line follows closely, or over a page break when the sentence has not ended.
      const goes =
        buf &&
        !ended &&
        !/\.{4,}\s*[\divxlc]+$/i.test(buf.text) &&
        (
          turn
            ? (full || !/[.:;!?]["”)]?$/.test(buf.text)) && !(START.test(text) && !chance)
            : gap < step * 1.35 &&
                Math.abs(prev.size - l.size) < 0.12 * l.size &&
                !(START.test(text) && (gap > step * 1.12 || (!chance && /[.:;,!?)"”]$/.test(buf.text)))) &&
                !(!full && /[.:;!?]["”)]?$/.test(buf.text))
        );
      if (goes) {
        buf.text = flow([buf.text, text], words);
        buf.last = l;
      } else {
        flush();
        if (i === 0) n = 0;
        buf = { page, n: ++n, text, last: l };
      }
    });
  });
  flush();
  return blocks;
}
