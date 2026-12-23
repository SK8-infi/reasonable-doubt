// One page: its lines and tables, in the order in which they are read.
import { drawnTables, without } from './drawn.js';
import { middle } from './line.js';
import { inOrder } from './order.js';

/** The text in a box of a divided page. It is a small page of its own, with the lines that are drawn inside. */
function inside(box, table, marks) {
  // Text on the edge of the table belongs to its first or last box.
  const holds = (x) => (x >= box.from || box.from === table.x) && (x < box.to || box.to === table.end);
  const runs = table.bands[0].runs.filter((r) => holds(middle(r)));
  const own = marks.filter(
    (m) =>
      m.level
        ? m.at > table.low + 3 && m.at < table.y - 3 && m.from > box.from - 3 && m.to < box.to + 3
        : m.at > box.from + 3 && m.at < box.to - 3 && m.from > table.low - 3 && m.to < table.y + 3
  );
  return runs.length ? layOut(runs, own) : [];
}

/** The lines and tables of a page, from pieces of text and drawn lines. */
export function layOut(runs, marks = []) {
  const { tables, rest, weak } = drawnTables(runs, marks);
  const place = (own, text) => {
    const items = inOrder(text);
    for (const t of own.sort((a, b) => b.y - a.y)) {
      const below = items.findIndex((l) => l.y < t.y && l.x < t.end && l.end > t.x);
      const parts = t.part ? t.cells.flatMap((box) => inside(box, t, marks)) : [t];
      items.splice(below < 0 ? items.length : below, 0, ...parts);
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
