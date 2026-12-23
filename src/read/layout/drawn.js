// Tables that are drawn with lines or shaded areas.
//
// A drawn line ("mark") is { level, at, from, to }: a level one lies at the height `at` and goes from left to right, an
// upright one stands at the place `at` and goes from the bottom to the top.
import { at, columnsOf, crossed, sameWalls, strips, within } from './columns.js';
import { isFigure, isRow, linesOf, middle } from './line.js';

const near = (a, b, far = 3) => Math.abs(a - b) < far;

// ---- Which lines belong together?

/** Joins the pieces of drawn lines that touch each other or lie on one another. */
function whole(marks) {
  const out = [];
  let same = []; // pieces at the same place
  const end = () => {
    let last = null;
    for (const p of same.sort((a, b) => a.from - b.from))
      if (last && p.from <= last.to + 2) last.to = Math.max(last.to, p.to);
      else out.push((last = { ...p }));
    same = [];
  };
  for (const p of marks.sort((a, b) => a.at - b.at)) {
    if (same.length && p.at - same[0].at > 2) end();
    same.push(p);
  }
  end();
  return out;
}

/** Groups of numbered things. `join` puts the groups of two things together, `top` gives the number of a group. */
function grouping(n) {
  const up = Array.from({ length: n }, (_, i) => i);
  const top = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  const join = (i, k) => (up[top(i)] = top(k));
  return { top, join };
}

/**
 * Sorts drawn lines into groups: those that touch, and level ones of the same length that stand under each other. Notes
 * for each line which lines touch it (`part`), and whether a level one touches no upright line (`bare`).
 */
function groupsOf(level, upright) {
  const all = [...level, ...upright];
  const { top, join } = grouping(all.length);
  level.forEach((h, i) => {
    h.bare = true;
    upright.forEach((v, k) => {
      if (v.at < h.from - 3 || v.at > h.to + 3 || h.at < v.from - 3 || h.at > v.to + 3) return;
      join(level.length + k, i);
      h.bare = false;
    });
  });
  all.forEach((r, i) => (r.part = top(i)));
  level.forEach((h, i) =>
    level.slice(0, i).forEach((o, k) => {
      if ((h.bare || o.bare) && near(h.from, o.from) && near(h.to, o.to)) join(i, k);
    })
  );
  const groups = () => {
    const out = new Map();
    all.forEach((r, i) => {
      if (!out.has(top(i))) out.set(top(i), []);
      out.get(top(i)).push(r);
    });
    return [...out.values()];
  };
  // In a row with fewer cells the line is shorter than in the others.
  for (const g of groups().filter((x) => x.length > 1 && x[0].bare)) {
    const [{ from, to }] = g;
    const [high, low] = [Math.max(...g.map((r) => r.at)), Math.min(...g.map((r) => r.at))];
    level.forEach((h, i) => {
      if (!h.bare || !(near(h.from, from) || near(h.to, to))) return;
      const part = (Math.min(h.to, to) - Math.max(h.from, from)) / Math.max(h.to - h.from, to - from);
      const slack = part > 0.4 ? 30 : 0;
      if (h.at < high + slack && h.at > low - slack) join(i, level.indexOf(g[0]));
    });
  }
  return groups();
}

// ---- From lines to bands

const height = (run) => run.y + 0.3 * run.size; // the middle of its letters

/** The heights at which a line ends a row, from top to bottom. */
function rowLines(level, inside, west, east) {
  const heights = []; // { at, sum, parts }: level lines at the same height, and how long they are together
  for (const r of level) {
    const last = heights.at(-1);
    const touches = near(r.from, west) || near(r.to, east);
    const long = r.bare && touches ? east - west : r.to - r.from;
    if (last && last.at - r.at < 2.5) {
      last.sum += long;
      last.parts.push(r);
    } else heights.push({ at: r.at, sum: long, parts: [r] });
  }
  const through = heights.filter((h) => h.sum > 0.4 * (east - west));
  // Between rows with only a few cells the line is short. It counts if no cell beside it reaches over both rows.
  let short = heights.filter((h) => !through.includes(h) && !h.parts.some((r) => r.bare));
  for (const r of short.length ? inside.filter((x) => x.t.trim()) : []) {
    const own = level.filter((m) => m.from < middle(r) && m.to > middle(r)).map((m) => m.at);
    const [top, low] = [own.findLast((y) => y > height(r)), own.find((y) => y <= height(r))];
    short = short.filter((h) => !(h.at < top - 2 && h.at > low + 2));
  }
  return [...through, ...short].map((h) => h.at).sort((a, b) => b - a);
}

/** The band between two heights: its text, and the upright lines that run through it. */
function bandOf(top, low, inside, upright, west, east) {
  const runs = inside.filter((r) => height(r) < top && height(r) > low);
  const walls = [];
  let part = null;
  let boxed = false;
  for (const v of upright) {
    if ((Math.min(v.to, top) - Math.max(v.from, low)) / (top - low) < 0.7) continue;
    boxed = true;
    if (v.at < west + 3 || v.at > east - 3) continue;
    if (!walls.length || v.at - walls.at(-1) > 2.5) walls.push(v.at);
    part = v.part;
  }
  const lines = linesOf(runs);
  const cells = !walls.length && (lines.length > 1 || lines.some(isRow)) && strips(lines, 0.9 * lines[0].size);
  // `open` says that only empty space shows the cells of this band
  return { top, low, runs, lines, walls, part, boxed, open: cells && cells.length > 0, one: true };
}

/** Cuts the area of a group of lines into bands. */
function bandsOf(level, upright, inside, west, east) {
  const ys = rowLines(level, inside, west, east);
  if (!ys.length) return [];
  // Upright lines that go on where the last level line has been drawn: the page ended inside a row.
  const [low, high] = [Math.min(...upright.map((v) => v.from)), Math.max(...upright.map((v) => v.to))];
  const above = high > ys[0] + 4;
  const below = low < ys.at(-1) - 4;
  if (above) ys.unshift(high);
  if (below) ys.push(low);
  const bands = ys.slice(1).map((y, i) => bandOf(ys[i], y, inside, upright, west, east));
  if (above) bands[0].cut = true;
  if (below) bands.at(-1).cut = true;
  return bands;
}

// ---- From bands to tables

/** Lines can also divide a page, as in a flyer. A box that takes up most of the page is no row of a table. */
const isPart = (b, bands, pageHeight) =>
  b.lines.length > 40 &&
  b.top - b.low > 0.5 * pageHeight &&
  !b.cut &&
  !bands.some((o) => o !== b && o.walls.length && sameWalls(o.walls, b.walls));

/** Two tables of the same width can stand under each other. Does another one begin with this band? */
function begins(b, table, gap) {
  const old = table.findLast((x) => x.walls.length);
  if (b.walls.length && old) return old.part !== b.part && !sameWalls(old.walls, b.walls);
  if (!gap || b.title || !table.some((x) => x.open)) return false;
  if (b.walls.length && !b.lines.some((l) => l.cells.some((c) => isFigure(c.text)))) return true; // a shaded heading
  const columns = columnsOf(table);
  if (b.walls.length) return b.walls.length !== columns.length || !b.walls.every((w) => columns.some((s) => at(s, w)));
  return columns.filter((s) => crossed(s, b.lines)).length > 0.4 * columns.length;
}

/** Sorts the bands of a group of lines into tables, and parts of a divided page. */
function tablesOf(bands, west, east, pageHeight) {
  const tables = [];
  const parts = [];
  let some = []; // the bands of the table that is being read
  let gap = false;
  let blank = false; // an empty row stands above
  let roof = null; // where the empty rows above begin
  const end = () => {
    while (some.at(-1)?.title && !some.at(-1).boxed) some.pop(); // text below the table
    if (some.some((b) => b.walls.length || b.open)) tables.push(some);
    some = [];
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
      end();
      const sides = [west, ...b.walls, east];
      const cells = sides.slice(1).map((to, k) => ({ from: sides[k], to }));
      parts.push({ part: true, bands: [b], cells, y: b.top, low: b.low, x: west, end: east });
      continue;
    }
    // Running text between two lines that happen to be equally long is no part of the table.
    if (b.title && b.lines.length > 2) {
      const columns = some.length ? columnsOf(some) : [];
      if (!columns.length || !b.lines.every((l) => within(columns, l))) {
        end();
        continue;
      }
    }
    if (begins(b, some, gap)) end();
    Object.assign(b, { blank, roof: roof ?? b.top, floor: b.low }); // with the empty rows above and below
    some.push(b);
    blank = false;
    roof = null;
    gap = b.title;
  }
  end();
  const done = tables
    .filter((x) => columnsOf(x).length)
    .map((x) => {
      const weak = x.filter((b) => b.open).length < 2 && !x.some((b) => b.walls.length); // one row between two lines
      return { bands: x, y: x[0].top, low: x.at(-1).low, x: west, end: east, weak };
    });
  return [...done, ...parts];
}

/** The text of a page without that of a table. */
export function without(runs, table) {
  const own = new Set(table.bands.flatMap((b) => b.runs));
  return runs.filter((r) => !own.has(r));
}

/**
 * Finds the tables that are drawn with lines or shaded areas: { tables, rest, weak }. `rest` is the text outside, and
 * `weak` are single rows between two lines, which can be a table only together with what stands on the page before.
 */
export function drawnTables(runs, marks) {
  const level = whole(marks.filter((m) => m.level)).filter((r) => r.to - r.from > 12);
  const upright = whole(marks.filter((m) => !m.level)).filter((r) => r.to - r.from > 5);
  const tables = [];
  const weak = [];
  let rest = runs;
  if (!level.length || level.length * (level.length + upright.length) > 4e6) return { tables, rest, weak };
  const size = (group) => {
    const xs = group.flatMap((r) => (r.level ? [r.from, r.to] : [r.at]));
    const ys = group.flatMap((r) => (r.level ? [r.at] : [r.from, r.to]));
    return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  };
  const [high, low] = runs.reduce(([a, b], r) => [Math.max(a, r.y), Math.min(b, r.y)], [0, Infinity]);
  // A table inside a cell of another one comes first.
  for (const g of groupsOf(level, upright).sort((a, b) => size(a) - size(b))) {
    const own = g.filter((r) => r.level).sort((a, b) => b.at - a.at);
    // One level line can close a row that began on the page before, if upright lines stand on it.
    if (own.length < 2 && g.filter((r) => !r.level && near(r.from, own[0]?.at)).length < 3) continue;
    const west = Math.min(...own.map((r) => r.from));
    const east = Math.max(...own.map((r) => r.to));
    const inside = rest.filter((r) => middle(r) > west - 3 && middle(r) < east + 3);
    const walls = g.filter((r) => !r.level).sort((a, b) => a.at - b.at);
    for (const t of tablesOf(bandsOf(own, walls, inside, west, east), west, east, high - low)) {
      if (t.weak) weak.push(t);
      else {
        rest = without(rest, t);
        tables.push(t);
      }
    }
  }
  return { tables, rest, weak };
}

/**
 * Adds the rows above the first and below the last drawn line of a table. A table with lines only between its rows has
 * them, and so has one that goes on over the end of a page. `items` are the lines and tables of a page.
 */
export function completed(items) {
  const out = [...items];
  for (const t of items.filter((x) => x.bands?.length === 1 || x.bands?.some((b) => !b.walls.length))) {
    const columns = columnsOf(t.bands);
    const fits = (l) => l && !l.bands && l.x > t.x - 3 && l.end < t.end + 3 && within(columns, l);
    for (const way of [-1, 1]) {
      const edge = t.bands.at(way < 0 ? 0 : -1);
      if (edge.walls.length && (way < 0 || t.bands.length > 1)) continue; // only a shaded heading can have rows below it
      const own = out.indexOf(t);
      const lines = [];
      let y = way < 0 ? edge.roof : edge.floor;
      const pads = t.bands.filter((b) => b.top).map((b) => (way < 0 ? b.lines.at(-1).y - b.low : b.top - b.lines[0].y));
      const first = out[own + way];
      if (!fits(first) || Math.abs(first.y - y) > Math.min(...pads) + (isRow(first) ? first.size : 3)) continue;
      // Notes under a table keep a distance from each other, as its rows do. They are no rows.
      const close = (l) => !lines.length || Math.abs(l.y - y) < (lines.some(isRow) ? 2.6 : 1.7) * l.size;
      for (let k = own + way; fits(out[k]) && close(out[k]); k += way) {
        lines.push(out[k]);
        y = out[k].y;
      }
      const all = way < 0 ? lines.length === own : own + lines.length === out.length - 1; // to the edge of the page
      if (!lines.length || !(all || (lines.some(isRow) && !edge.walls.length))) continue;
      if (way < 0) lines.reverse();
      out.splice(way < 0 ? own - lines.length : own + 1, lines.length);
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
