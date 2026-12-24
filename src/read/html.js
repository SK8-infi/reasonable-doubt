import { scan, tidy } from './xml.js';
import { SIGN, DONE } from '../currency.js';

const BLOCK = new Set(
  'p div li h1 h2 h3 h4 h5 h6 blockquote center dd dt pre section article header footer ul ol hr body title'.split(' ')
);
const VOID = new Set('br hr img input meta link col wbr area base'.split(' '));
export const LABEL =
  /^(?:[-•·*o§–—]|[([]?(?:\d{1,3}(?:\.\d{1,3})*|[a-z]{1,2}|[ivxlc]{1,6})[)\].]{0,2}|(?:section|article|clause)\s+[\dIVXLC.]+)$/i;

// "$" and "(" stand before the amount in the next cell. A lone "-" and "$-" are amounts of nothing.
const PREFIX = new RegExp(`^(?:[(-]*${SIGN}\\(?|\\()$`);
const FIGURE = new RegExp(`^[\\s([]*(?:[A-Z]{1,3}\\s?)?${SIGN}?\\s*[(-]?\\s*${SIGN}?\\s*\\.?\\d[\\d,.\\s]*[%)\\]\\s]*${DONE}?(?:\\(\\w\\))?$`);
/**
 * Puts the cells of a table under each other. Pages leave cells empty and let others span several columns, and "$"
 * often has a cell of its own. Figures belong to one column when their places overlap, and all other cells join the
 * column they stand in.
 */
function line_up(rows = []) {
  const widths = rows.map((b) => b.span);
  const usual = Math.max(0, ...widths.map((w) => widths.filter((x) => x === w).length));
  const cells = rows.flatMap((b, y) => b.cells.map((c) => ({ c, y })));
  const clean = () => {
    for (const { c } of cells) {
      delete c.from;
      delete c.to;
    }
  };
  if (rows.length < 2 || usual < 0.6 * rows.length) return clean(); // cells were left out, so their places say nothing
  const columns = [];
  for (const { c, y } of cells
    .filter(({ c }) => FIGURE.test(c.text))
    .sort((p, q) => p.c.to - q.c.to || p.c.from - q.c.from)) {
    const k = columns.findLast((k) => k.from <= c.to && c.from <= k.to && !k.rows.has(y));
    if (k) {
      k.from = Math.min(k.from, c.from);
      k.to = Math.max(k.to, c.to);
      k.rows.add(y);
      k.cells.push(c);
    } else columns.push({ from: c.from, to: c.to, rows: new Set([y]), cells: [c] });
  }
  for (const { c, y } of cells.filter(({ c }) => !FIGURE.test(c.text))) {
    const k = columns.find(
      (k) => k.from <= c.to && c.from <= k.to && !k.rows.has(y) && (!k.words || k.from === c.from)
    );
    if (k) {
      k.rows.add(y);
      k.cells.push(c);
    } else columns.push({ from: c.from, to: c.from, rows: new Set([y]), cells: [c], words: true });
  }
  columns.sort((a, b) => a.from - b.from || a.to - b.to);
  const place = new Map(columns.flatMap((k, i) => k.cells.map((c) => [c, i])));
  if (rows.every((b) => b.cells.every((c, i) => !i || place.get(c) > place.get(b.cells[i - 1]))))
    for (const b of rows) {
      const own = b.cells;
      b.cells = columns.map(() => ({ text: '' }));
      for (const c of own) b.cells[place.get(c)] = c;
    }
  clean();
}

/** Web pages, including the contracts companies file with the SEC. */
export function html(source) {
  const blocks = [];
  const rows = [];
  // `struck` is the open element whose text is crossed out
  let text = '';
  let skip = 0;
  let table = 0;
  let line = 0;
  let breaks = 0;
  let struck = null;
  // Old filings mark the first column of a table with <S> and never close it. Only a tag that is closed every time
  // crosses text out.
  const times = (re) => (source.match(re) ?? []).length;
  const crosses = new Set(
    ['s', 'strike', 'del'].filter(
      (x) => times(new RegExp(`<${x}(?=[\\s>])`, 'gi')) === times(new RegExp(`</${x}\\s*>`, 'gi'))
    )
  );
  const flush = () => {
    const t = tidy(text);
    text = '';
    breaks = 0;
    if (!t) return;
    const r = rows.at(-1);
    if (r?.cell) r.cell.text += (r.cell.text ? ' ' : '') + t;
    else blocks.push({ at: `paragraph ${++line}`, text: t });
  };
  for (const [kind, name, raw] of scan(source)) {
    if (kind === 'text') {
      if (!skip && !struck) {
        if (name.trim()) breaks = 0;
        text += name;
      } else if (struck && name.trim() && rows.at(-1)?.cell) rows.at(-1).cell.crossed = true;
      continue;
    }
    const tag = name.toLowerCase();
    const open = kind === 'open';
    if (VOID.has(tag) && !open) continue;
    if (tag === 'script' || tag === 'style' || tag === 'head') {
      skip = Math.max(0, skip + (open ? 1 : -1));
      continue;
    }
    if (skip) continue;
    // A marked-up agreement still contains the words it deletes. They are no longer part of it.
    if (struck) {
      if (tag === struck.tag) {
        struck.depth += open ? 1 : -1;
        if (!struck.depth) struck = null;
      } else if (struck.styled && (BLOCK.has(tag) || tag === 'td' || tag === 'tr')) struck = null;
    } else if (open && !VOID.has(tag) && (crosses.has(tag) || (!BLOCK.has(tag) && /line-through/i.test(raw ?? ''))))
      struck = { tag, depth: 1, styled: !crosses.has(tag) };
    if (tag === 'br') {
      text += ' ';
      if (++breaks > 1) flush();
    } else if (tag === 'table') {
      flush();
      if (open) rows.push({ n: ++table, r: 0, cells: null, cell: null, col: 0, busy: [], out: [] });
      else line_up(rows.pop()?.out);
    } else if (tag === 'tr' && rows.length) {
      flush();
      const r = rows.at(-1);
      if (open) {
        r.r++;
        r.cells = [];
        r.cell = null;
        r.col = 0;
        r.busy = r.busy.map((n) => Math.max(0, n - 1));
      } else if (r.cells) {
        closeRow(r);
        r.cells = null;
      }
    } else if ((tag === 'td' || tag === 'th') && rows.length) {
      flush();
      const r = rows.at(-1);
      if (open) {
        // Where the cell stands in the grid: cells to its left may span several columns, and cells above it several
        // rows.
        const span = (name) =>
          Math.min(60, +(new RegExp(`\\b${name}\\s*=\\s*["']?\\s*(\\d+)`, 'i').exec(raw ?? '')?.[1] ?? 1) || 1);
        const wide = span('colspan');
        const deep = span('rowspan');
        while (r.busy[r.col]) r.col++;
        r.cells ??= [];
        r.cells.push((r.cell = { text: '', from: r.col, to: r.col + wide - 1 }));
        if (deep > 1) for (let c = r.col; c < r.col + wide; c++) r.busy[c] = deep;
        r.col += wide;
      } else r.cell = null;
    } else if (BLOCK.has(tag)) flush();
  }
  flush();
  for (const r of rows) line_up(r.out);
  function closeRow(r) {
    // Filers put "$" and "%" in cells of their own, and use tables to indent ordinary paragraphs.
    const cells = [];
    for (const c of r.cells) {
      // a crossed-out cell keeps its place in the row
      if (!c.text && !(c.crossed && cells.at(-1)?.text !== '')) continue;
      if (/^[%)]+$/.test(c.text) && cells.length) cells.at(-1).text += c.text;
      else if (cells.at(-1)?.text && PREFIX.test(cells.at(-1).text)) {
        cells.at(-1).text += c.text;
        cells.at(-1).to = c.to;
      } else cells.push({ text: c.text, from: c.from, to: c.to });
    }
    if (!cells.some((c) => c.text)) return;
    const outer = rows.length > 1 && rows.at(-2).cell;
    if (outer) {
      outer.text += `${outer.text ? ' ' : ''}${cells.map((c) => c.text).join(' ')}`;
      return;
    }
    if (cells.length === 1 || (cells.length === 2 && LABEL.test(cells[0].text) && /[A-Za-z]{3}/.test(cells[1].text)))
      blocks.push({ at: `paragraph ${++line}`, text: cells.map((c) => c.text).join(' ') });
    else {
      blocks.push({
        at: `table ${r.n}, row ${r.r}`,
        table: r.n,
        row: r.r,
        cells,
        span: r.col,
        text: cells.map((c) => c.text).join(' | ')
      });
      r.out.push(blocks.at(-1));
    }
  }
  return { blocks, facts: {} };
}
