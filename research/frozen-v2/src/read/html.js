import { scan, tidy } from './xml.js';

const BLOCK = new Set('p div li h1 h2 h3 h4 h5 h6 blockquote center dd dt pre section article header footer ul ol hr body title'.split(' '));
const VOID = new Set('br hr img input meta link col wbr area base'.split(' '));
export const LABEL = /^(?:[-•·*o§–—]|[([]?(?:\d{1,3}(?:\.\d{1,3})*|[a-z]{1,2}|[ivxlc]{1,6})[)\].]{0,2}|(?:section|article|clause)\s+[\dIVXLC.]+)$/i;

/** Web pages, including the contracts companies file with the SEC. */
export function html(source) {
  const blocks = [], rows = [];
  let text = '', skip = 0, table = 0, line = 0, breaks = 0, struck = null; // `struck` is the open element whose text is crossed out
  // Old filings mark the first column of a table with <S> and never close it. Only a tag that is closed every time crosses text out.
  const times = (re) => (source.match(re) ?? []).length, crosses = new Set(['s', 'strike', 'del'].filter((x) => times(new RegExp(`<${x}(?=[\\s>])`, 'gi')) === times(new RegExp(`</${x}\\s*>`, 'gi'))));
  const flush = () => {
    const t = tidy(text);
    text = ''; breaks = 0;
    if (!t) return;
    const r = rows.at(-1);
    if (r?.cell) r.cell.text += (r.cell.text ? ' ' : '') + t; else blocks.push({ at: `paragraph ${++line}`, text: t });
  };
  for (const [kind, name, raw] of scan(source)) {
    if (kind === 'text') { if (!skip && !struck) { if (name.trim()) breaks = 0; text += name; } else if (struck && name.trim() && rows.at(-1)?.cell) rows.at(-1).cell.crossed = true; continue; }
    const tag = name.toLowerCase(), open = kind === 'open';
    if (VOID.has(tag) && !open) continue;
    if (tag === 'script' || tag === 'style' || tag === 'head') { skip = Math.max(0, skip + (open ? 1 : -1)); continue; }
    if (skip) continue;
    // A marked-up agreement still contains the words it deletes. They are no longer part of it.
    if (struck) {
      if (tag === struck.tag) { struck.depth += open ? 1 : -1; if (!struck.depth) struck = null; } else if (struck.styled && (BLOCK.has(tag) || tag === 'td' || tag === 'tr')) struck = null;
    } else if (open && !VOID.has(tag) && (crosses.has(tag) || (!BLOCK.has(tag) && /line-through/i.test(raw ?? '')))) struck = { tag, depth: 1, styled: !crosses.has(tag) };
    if (tag === 'br') { text += ' '; if (++breaks > 1) flush(); } else if (tag === 'table') { flush(); if (open) rows.push({ n: ++table, r: 0, cells: null, cell: null }); else rows.pop(); } else if (tag === 'tr' && rows.length) {
      flush();
      const r = rows.at(-1);
      if (open) { r.r++; r.cells = []; r.cell = null; } else if (r.cells) { closeRow(r); r.cells = null; }
    } else if ((tag === 'td' || tag === 'th') && rows.length) {
      flush();
      const r = rows.at(-1);
      if (open) { r.cells ??= []; r.cells.push((r.cell = { text: '' })); } else r.cell = null;
    } else if (BLOCK.has(tag)) flush();
  }
  flush();
  function closeRow(r) {
    // Filers put "$" and "%" in cells of their own, and use tables to indent ordinary paragraphs.
    const cells = [];
    for (const c of r.cells) {
      if (!c.text && !(c.crossed && cells.at(-1)?.text !== '')) continue; // a crossed-out cell keeps its place in the row
      if (/^[%)]+$/.test(c.text) && cells.length) cells.at(-1).text += c.text; else if (cells.at(-1)?.text && /^[(-]*(?:(?:US|C|CDN|A|AU|HK|S)?\$|[€£₹¥]|USD|EUR|GBP|INR)?[(-]*$/.test(cells.at(-1).text)) cells.at(-1).text += c.text; else cells.push({ text: c.text });
    }
    if (!cells.some((c) => c.text)) return;
    const outer = rows.length > 1 && rows.at(-2).cell;
    if (outer) { outer.text += `${outer.text ? ' ' : ''}${cells.map((c) => c.text).join(' ')}`; return; }
    if (cells.length === 1 || (cells.length === 2 && LABEL.test(cells[0].text) && /[A-Za-z]{3}/.test(cells[1].text))) blocks.push({ at: `paragraph ${++line}`, text: cells.map((c) => c.text).join(' ') });
    else blocks.push({ at: `table ${r.n}, row ${r.r}`, table: r.n, row: r.r, cells, text: cells.map((c) => c.text).join(' | ') });
  }
  return { blocks, facts: {} };
}
