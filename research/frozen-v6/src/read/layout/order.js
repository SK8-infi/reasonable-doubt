// The order in which the text of a page is read. Two columns of running text can stand side by side on it.
import { linesOf } from './line.js';

/** The text on one side of an empty strip. */
class Side {
  lines = 0;
  cells = 0;
  words = 0;
  wide = 0;

  add(cells) {
    if (cells.length) this.lines++;
    this.cells += cells.length;
    for (const c of cells) {
      this.words += c.text.split(' ').length;
      this.wide += c.end - c.x;
    }
  }

  /** Is this running text? Its lines fill the column, while a cell of a table often has only one word. */
  isText(room) {
    return this.lines >= 12 && this.wide / this.lines > 0.68 * room && this.words > 2.5 * this.cells;
  }
}

/** Finds the empty strip between two columns of running text. */
function gutter(lines) {
  if (lines.length < 12) return null;
  const { left, right } = lines[0];
  const width = right - left;
  let best = null;
  for (let x = left + 0.2 * width; x < left + 0.8 * width; x += width / 120) {
    let sides = [new Side(), new Side()];
    const end = () => { // a stretch of lines that leaves the strip empty has ended
      const [a, b] = sides;
      const score = Math.min(a.lines, b.lines);
      if (a.isText(x - left) && b.isText(right - x) && !(best?.score >= score)) best = { x, score };
      sides = [new Side(), new Side()];
    };
    for (const l of lines) {
      const before = l.cells.filter((c) => c.end <= x + 1);
      const after = l.cells.filter((c) => c.x >= x - 1);
      if (before.length + after.length < l.cells.length) end();
      else {
        sides[0].add(before);
        sides[1].add(after);
      }
    }
    end();
  }
  return best?.x ?? null;
}

/** The lines of a page in the order in which they are read. */
export function inOrder(runs, deep = 0) {
  const lines = linesOf(runs);
  const x = deep < 3 ? gutter(lines) : null;
  if (!x) return lines;
  const out = [];
  let some = [];
  const end = () => { // the lines between two that run over the strip are read column by column
    if (!some.length) return;
    const top = Math.max(...some.map((l) => l.y + 0.5 * l.size));
    const low = Math.min(...some.map((l) => l.y - 0.3 * l.size));
    const own = runs.filter((r) => r.y < top && r.y > low);
    for (const side of [own.filter((r) => r.x < x - 1), own.filter((r) => r.x >= x - 1)])
      out.push(...inOrder(side, deep + 1));
    some = [];
  };
  for (const l of lines)
    if (l.cells.some((c) => c.x < x - 2 && c.end > x + 2)) {
      end();
      out.push(l);
    } else some.push(l);
  end();
  return out;
}
