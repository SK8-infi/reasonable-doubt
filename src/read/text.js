import { tidy } from './xml.js';
import { entry, heads } from '../entry.js';

const LISTY =
  /^\s*(?:[-*•·]\s|[*_]*[([]?(?:\d{1,3}(?:\.\d{1,3})*|[a-zA-Z]|[ivxlc]{1,5})[)\].][*_]*\s|#{1,6}\s|(?:section|article|clause|schedule|exhibit)\s+[\dIVXLC]+)/i;
// "4.2 The fee", but not "as set out in Section / 4.2 The fee"
const CLAUSE = /^\s*[*_]*\d{1,3}(?:\.\d{1,3})+[*_]*\s+["“*_]*[A-Z]/;
const GOES_ON = /(?:,|\b(?:sections?|articles?|clauses?|paragraphs?|and|or|to|of|in|under|by|with|than|about))\s*$/i;
// what a page says about itself
const PAGE = /^\W*(?:page\s+\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?|\d{1,4}\s+of\s+\d{1,4})\W*$/i;

// The number that stands before a paragraph, as Word copies it, with a tab behind it: "4.2", "(a)", "•"
const NUMBERED =
  /^\s*(?:[-*•·▪–]|[([]?(?:\d{1,3}(?:\.\d{1,3})*|[a-z]|[ivxlc]{1,5})[)\].]+|\d{1,3}(?:\.\d{1,3})+|(?:section|article|clause)\s+[\dIVXLC.]+)\s*$/i;
// "$1,250.00", "(40%)", "12 days", "USD 5.0M"
const FIGURE = /^\W{0,4}(?:[A-Z]{1,3}\W{0,2})?\d[\d,.]*\W{0,3}(?:\p{L}{1,8}\W?)?$/u;
/** "4.2", "The fee is $500." or "IV.", "FEES": a paragraph or a heading with its number, not a row of a table. */
const paragraph = ([first, ...rest]) =>
  NUMBERED.test(first) &&
  !rest.some((c) => FIGURE.test(c.trim())) &&
  (rest.length === 1 || /(?:\p{L}{2,}\P{L}+){3}/u.test(rest.at(-1)));
const length = (cells) => cells.reduce((n, c) => n + c.trim().length, 0) / cells.length;

/**
 * The cells of a line laid out in columns. Long pieces with wide gaps between them are a wrapped paragraph, not a
 * table.
 */
function columns(line) {
  const cells = line.trim().split(/ {3,}/);
  return cells.length < 2 || paragraph(cells) || length(cells) > 45 ? null : cells;
}

// "The rent is $700 per month."
const SENTENCE = /(?:\p{L}{2,}\P{L}+){4}\p{L}[^]*[.;:]\s*$/u;
/** A column of figures makes a table, and so do rows with the same number of cells that are not sentences. */
function isTable(rows) {
  const most = (test) => rows.filter(test).length >= rows.length / 2;
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0);
  for (let c = 1; c < width; c++) if (most((r) => FIGURE.test(r[c]?.trim()))) return true;
  if (rows.length < 2 || width < 2 || alike(rows) < rows.length / 2 || most(paragraph)) return false;
  return width > 2 || !most((r) => SENTENCE.test(r.at(-1)));
}
const HEADING = /^[^.:;?!]{0,60}$/;
// "2025", "FY 2025", "Q1"
const YEAR = /^(?:(?:FY|CY|Q[1-4]|H[12])\W*)*(?:(?:19|20)\d\d\w?)?$/;
/** The first row of a table: names of columns, and no figure. */
const isFirst = (cells) =>
  cells.slice(1).every((c) => YEAR.test(c.trim()) || (/\p{L}/u.test(c) && !FIGURE.test(c.trim())));
/** How many rows have as many cells as most of them. */
function alike(rows) {
  const count = new Map();
  for (const r of rows) count.set(r.length, (count.get(r.length) ?? 0) + 1);
  return Math.max(...count.values());
}

/**
 * The tables that are laid out with tabs: the cells of each line, by its number. An empty line has none.
 *
 * In a table that somebody copied from a spreadsheet or from Word, each tab is the border of a cell, and an empty cell
 * counts. In a text that somebody aligned by hand, several tabs can be one border. Whichever gives more lines the same
 * number of cells is right.
 */
function tabbed(lines) {
  const found = new Map();
  const starts = new Set();
  const isRow = (l) => l?.includes('\t') && !(l.trim().split('\t').length === 2 && paragraph(l.trim().split('\t')));
  for (let i = 0, end; i < lines.length; i = end) {
    end = i + 1;
    if (!isRow(lines[i])) continue;
    // neither an empty line nor a heading such as "LIABILITIES" ends a table, unless the names of columns come next
    const goesOn = (k) => HEADING.test(lines[k]) && isRow(lines[k + 1]) && !isFirst(lines[k + 1].trim().split(/\t+/));
    while (isRow(lines[end]) || goesOn(end)) end++;
    if (isRow(lines[end + 1])) starts.add(end + 1);
    const all = Array.from({ length: end - i }, (_, k) => i + k);
    const at = all.filter((k) => lines[k].trim());
    if (!at.length) continue;
    const each = at.map((k) => lines[k].split('\t'));
    const several = at.map((k) => lines[k].trim().split(/\t+/));
    while (each.every((r) => r.length && !r[0].trim())) for (const r of each) r.shift(); // all lines are indented
    const rows = alike(each) >= alike(several) ? each : several;
    if (!isTable(rows)) continue;
    // an empty line behind every row is the way the text was saved, and no empty row
    const spaced = at.slice(0, -1).filter((k) => !lines[k + 1].trim()).length > (at.length - 1) / 2;
    if (!spaced) for (const k of all) found.set(k, []);
    at.forEach((k, n) => found.set(k, rows[n]));
  }
  return { found, starts };
}

/**
 * Plain text and Markdown. Hard-wrapped lines are joined back into paragraphs, and anything laid out in columns becomes
 * table rows.
 */
export function text(source) {
  const quoted = source.replace(/\r\n?/g, '\n').split('\n').map((l) => /^\s*((?:>\s?)*)([^]*)$/.exec(l));
  // "> The fee is $500": a line of the message that somebody answers
  const depth = quoted.map(([, marks]) => marks.replace(/\s/g, '').length);
  const lines = quoted.map(([l, marks, rest]) => (marks ? rest : l));
  const blocks = [];
  const long = lines.filter((l) => l.length > 110).length;
  const wrapped = long < lines.length * 0.05;
  const { found: tabs, starts } = tabbed(lines);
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
  // "Rent: $2,000" in a row of such lines is a line of its own, and not a part of a wrapped sentence
  const amounts = lines.map((l) => /\d/.test(l) && !!entry(l));
  const between = (i) => !amounts[i] && amounts[i - 1] && amounts[i + 1] && heads(lines[i]);
  const listed = (i) => amounts[i] ? amounts[i - 1] || amounts[i + 1] || between(i - 1) || between(i + 1) : between(i);
  lines.forEach((l, i) => {
    if (PAGE.test(l)) return;
    if (i && depth[i] !== depth[i - 1]) flush();
    const piped = /^\s*\|.*\|\s*$/.test(l);
    const cells = piped ? l.trim().slice(1, -1).split('|') : tabs.get(i) ?? (l.includes('\t') ? null : columns(l));
    if (piped && /^[\s|:-]+$/.test(l)) return;
    if (cells?.length && (piped || tabs.has(i) || cells.length > 2 || /\d[\d,.%)]*$/.test(cells[1].trim()))) {
      flush();
      if (!inTable || starts.has(i)) {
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
      if (tabs.has(i))
        row++; // the checks see that a row is empty by the numbers of the rows around it
      else if (!lines[i + 1]?.trim()) inTable = false;
      return;
    }
    inTable = false;
    if (
      buf.length &&
      (!wrapped || LISTY.test(l) || (CLAUSE.test(l) && !GOES_ON.test(buf.at(-1))) || listed(i) || listed(i - 1))
    )
      flush();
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
