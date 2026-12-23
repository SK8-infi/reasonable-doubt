import { tidy } from './xml.js';

const LISTY =
  /^\s*(?:[-*•·]\s|[([]?(?:\d{1,3}(?:\.\d{1,3})*|[a-zA-Z]|[ivxlc]{1,5})[)\].]\s|#{1,6}\s|(?:section|article|clause|schedule|exhibit)\s+[\dIVXLC]+)/i;

/**
 * The cells of a line laid out in columns. Long pieces with wide gaps between them are a wrapped paragraph, not a
 * table.
 */
function columns(line) {
  const cells = line.trim().split(/ {3,}|\t+/);
  return cells.length > 1 && cells.reduce((n, c) => n + c.length, 0) / cells.length > 45 ? null : cells;
}

/**
 * Plain text and Markdown. Hard-wrapped lines are joined back into paragraphs, and anything laid out in columns becomes
 * table rows.
 */
export function text(source) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  const long = lines.filter((l) => l.length > 110).length;
  const wrapped = long < lines.length * 0.05;
  let buf = [];
  let from = 0;
  let table = 0;
  let row = 0;
  let inTable = false;
  const flush = () => {
    const t = tidy(buf.join(' '));
    if (t)
      blocks.push({
        at: `line ${from}`,
        text: t.replace(/^#{1,6}\s+/, ''),
        ...(/^#{1,6}\s/.test(t) && { heading: true })
      });
    buf = [];
  };
  lines.forEach((l, i) => {
    const piped = /^\s*\|.*\|\s*$/.test(l);
    const cells = piped ? l.trim().slice(1, -1).split('|') : /\S(?: {3,}|\t+)\S/.test(l) ? columns(l) : null;
    if (piped && /^[\s|:-]+$/.test(l)) return;
    if (cells && (piped || cells.length > 2 || (cells.length === 2 && /\d[\d,.%)]*$/.test(cells[1].trim())))) {
      flush();
      if (!inTable) {
        table++;
        row = 0;
        inTable = true;
      }
      const c = cells.map((x) => ({ text: tidy(x.replace(/\*\*/g, '')) }));
      blocks.push({
        at: `line ${i + 1}`,
        table: `t${table}`,
        row: ++row,
        cells: c,
        text: c.map((x) => x.text).join(' | ')
      });
      return;
    }
    if (!l.trim()) {
      flush();
      if (!lines[i + 1]?.trim()) inTable = false;
      return;
    }
    inTable = false;
    if (buf.length && (!wrapped || LISTY.test(l))) flush();
    if (!buf.length) from = i + 1;
    buf.push(l);
  });
  flush();
  return { blocks, facts: {} };
}

export function csv(source, sep = source.split('\n', 1)[0].includes('\t') ? '\t' : ',') {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      rows.at(-1).push(cell);
      cell = '';
    } else if (c === '\n') {
      rows.at(-1).push(cell);
      cell = '';
      rows.push([]);
    } else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return {
    facts: {},
    blocks: rows.map((r, i) => ({
      at: `row ${i + 1}`,
      table: 'c1',
      row: i + 1,
      cells: r.map((x) => ({ text: tidy(x) })),
      text: r.map(tidy).filter(Boolean).join(' | ')
    })).filter((b) => b.text)
  };
}
