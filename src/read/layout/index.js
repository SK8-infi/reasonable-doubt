// Puts the text of PDF pages in order: lines, columns, tables, paragraphs. A PDF does not say what belongs together. It
// only says where each piece of text stands and where lines and areas are drawn.
//
// One page: margin.js takes out the numbers of the lines, line.js makes lines and cells, order.js finds columns of
// running text, drawn.js and spaced.js find tables, and page.js puts all of it in order. Then the pages are joined:
// turn.js follows tables over the end of a page, columns.js and rows.js sort their text into cells, paragraphs.js and
// words.js join lines to sentences.
import { tidy } from '../xml.js';
import { completed } from './drawn.js';
import { isFigure, isRow } from './line.js';
import { withoutLineNumbers } from './margin.js';
import { layOut } from './page.js';
import { goesOn, measure, stepsOf, usualStep } from './paragraphs.js';
import { rowsOfTable } from './rows.js';
import { withSpaced } from './spaced.js';
import { continues, takeFirstCell, takeRest, takeTop } from './turn.js';
import { flow, vocabulary } from './words.js';

/**
 * Finds headers, footers and page numbers. Headers and footers return on most pages at the same height. "Page 3 of 12"
 * counts as the same line every time.
 */
function repeatedLines(pages) {
  const key = (l) => (l.bands ? '' : `${l.text.replace(/\d+/g, '#')}@${Math.round(l.y / 6)}`);
  const count = new Map();
  if (pages.length > 2)
    for (const p of pages)
      for (const k of new Set([...p.slice(0, 3), ...p.slice(-3)].map(key))) count.set(k, (count.get(k) ?? 0) + 1);
  // "12", "Page 3 of 9", "- 4 -", but not "$500"
  const isNumber = (l) => /^(?:page\s+)?[\s([|–—-]*\d{1,4}[\s)\]|.–—-]*(?:(?:of|\/)\s*\d+)?$/i.test(l.text);
  // The last word of a sentence can stand alone in the first or last line too: "in accordance with this Article / 13."
  const isText = (l, next) =>
    next &&
    !next.bands &&
    Math.abs(next.x - l.x) < 2 &&
    (/\d\.$/.test(l.text) || Math.abs(next.y - l.y) < 1.5 * l.size);
  return (l, page) =>
    count.get(key(l)) > Math.max(2, pages.length * 0.5) ||
    (l === page[0] && isNumber(l) && !isText(l, page[1])) ||
    (l === page.at(-1) && isNumber(l) && !isText(l, page.at(-2)));
}

/** Collects paragraphs and tables. Both can go on over the end of a page. */
class Blocks {
  all = [];
  tables = 0;
  table = null; // the table that is being read
  paragraph = null; // the paragraph that is being read: { at, text, last }
  title = null; // text below a table that may be a title inside of it: { table, tables, lines, blocks, x, y, low }

  constructor(pages) {
    this.words = vocabulary(pages.flat());
    const steps = pages.map(stepsOf);
    this.step = usualStep({ all: steps.flatMap((s) => s.all), sure: steps.flatMap((s) => s.sure) });
    this.repeated = repeatedLines(pages);
  }

  /** The paragraph or the table has ended. */
  end() {
    const { all, paragraph, table } = this;
    if (paragraph) all.push({ at: paragraph.at, text: tidy(paragraph.text) });
    if (table) {
      let n = ++this.tables;
      let row = 0;
      for (const { page, cells, blank, first } of rowsOfTable(table.bands, this.words)) {
        if (first) [n, row] = [++this.tables, 0];
        row += blank ? 2 : 1;
        const at = `page ${page}, table ${n}, row ${row}`;
        all.push({ at, table: `p${n}`, row, cells: cells.map((text) => ({ text })), text: cells.join(' | ') });
      }
    }
    this.paragraph = this.table = null;
  }

  /** A title stands inside the table above it if that table goes on below it with figures. */
  joinsTitle(next) {
    const { title } = this;
    const [band] = next.bands;
    const rows = band.one ? band.lines : band.lines.filter(isRow).slice(0, 1);
    if (!title || !rows.some((l) => l.cells.some((c) => isFigure(c.text))) || !continues(title.table, next))
      return false;
    const { lines, low, table } = title;
    this.all.length = title.blocks; // the title is no paragraph
    Object.assign(this, { table, tables: title.tables, paragraph: null, title: null });
    const one = table.bands.at(-1).one;
    table.bands.push({ lines, walls: [], title: true, one, blank: low - lines[0].y > 2.2 * lines[0].size });
    return true;
  }

  read(page, number) {
    const itemsOf = (all) => completed(all.filter((l) => l.bands || !this.repeated(l, all)));
    let items = page.other && this.table ? itemsOf(page.other) : [];
    if (!items[0]?.weak || !continues(this.table, items[0])) items = itemsOf(page);
    for (const x of items) for (const l of x.bands?.flatMap((b) => b.lines) ?? [x]) l.page = number;
    if (this.table) takeRest(this.table, items, page.line);
    items = withSpaced(items);
    if (items[0]?.bands) this.joinsTitle(items[0]);
    this.title = null;
    if (this.table) takeFirstCell(this.table, items);
    const step = usualStep(stepsOf(items), this.step);
    if (this.table) takeTop(this.table, items);
    measure(items);
    let n = 0; // paragraphs on this page
    const used = new Set(); // two boxes side by side can begin at the same line
    const place = (line) => {
      n++;
      const beside = page.lineAt?.(line.y);
      const at = beside && !used.has(beside) ? `line ${beside}` : `paragraph ${n}`;
      used.add(beside);
      return `page ${number}, ${at}`;
    };
    items.forEach((x, i) => {
      if (x.bands) this.addTable(x, i === 0);
      else if (this.addLine(x, items[i - 1], step)) {
        this.end();
        this.paragraph = { at: place(x), text: x.text, last: x };
      }
    });
  }

  addTable(next, first) {
    if (this.joinsTitle(next) || (first && this.table && continues(this.table, next)))
      this.table.bands.push(...next.bands);
    else {
      this.end();
      this.table = next;
    }
    this.title = null;
  }

  /** Adds a line to the paragraph that is being read. Returns whether a new one begins instead. */
  addLine(line, above, step) {
    if (this.table) {
      const { x, low } = above ?? {};
      this.title = { table: this.table, tables: this.tables, lines: [], blocks: this.all.length, x, y: low, low };
      this.end();
    }
    const { paragraph, title } = this;
    if (title) {
      const few = title.lines.push(line) < 3;
      const under = line.cells.length === 1 && Math.abs(line.x - title.x) < 9 && title.y - line.y < 5 * line.size;
      if (few && under) title.y = line.y;
      else this.title = null;
    }
    if (!paragraph || !goesOn(paragraph, line, above?.bands ? null : above, step)) return true;
    paragraph.text = flow([paragraph.text, line.text], this.words);
    paragraph.last = line;
    return false;
  }
}

/**
 * The paragraphs and tables of all pages, each with its address. `pages` are [{ runs, marks }]. A piece of text ("run")
 * is { t, x, y, w, size }, a drawn line ("mark") is { level, at, from, to }. Heights are counted from the bottom.
 */
export function blocksOf(pages) {
  const all = withoutLineNumbers(pages).map(({ parts, lineAt }) => {
    const [page, ...small] = parts.map((p) => layOut(p.runs, p.marks));
    return small.length ? Object.assign([page, ...small].flat(), { line: page.line }) : Object.assign(page, { lineAt });
  });
  const blocks = new Blocks(all);
  all.forEach((page, i) => blocks.read(page, i + 1));
  blocks.end();
  return blocks.all;
}
