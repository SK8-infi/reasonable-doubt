import { unzip } from './zip.js';
import { scan, attr, tidy } from './xml.js';

const BUILT_IN_DATES = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]);
const column = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const isDate = (code) => /[ymd]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')) && !/^[#0?,.\s]*$/.test(code);

/** Shows a stored number the way the sheet shows it, as far as rounding matters. */
function display(v, style, epoch) {
  const n = Number(v);
  if (v === '' || Number.isNaN(n)) return v;
  if (style?.date && n > 0 && n < 2958466)
    return new Date((n - (epoch ? 24107 : 25569)) * 864e5).toISOString().slice(0, 10);
  const places = style?.places;
  if (style?.percent) return `${Number((n * 100).toFixed(places ?? 2))}%`;
  return n.toLocaleString('en-US', { maximumFractionDigits: 6, useGrouping: Math.abs(n) >= 1000 });
}

export async function xlsx(bytes) {
  const z = unzip(bytes);
  const strings = [];
  const sheets = [];
  const styles = [];
  const codes = {};
  const blocks = [];
  const facts = { hidden: [], blank: [] };
  let buf = null;
  let skip = false;
  for (const [kind, name, raw] of scan((await z.text('xl/sharedStrings.xml')) ?? '')) {
    if (name === 'si' && kind === 'open') buf = '';
    else if (name === 'si') strings.push(tidy(buf));
    else if (name === 'rPh') skip = kind === 'open';
    else if (kind === 'text' && buf !== null && !skip) buf += name;
  }
  let cells = false;
  for (const [kind, name, raw] of scan((await z.text('xl/styles.xml')) ?? '')) {
    if (name === 'cellXfs') cells = kind === 'open';
    else if (kind === 'open' && name === 'numFmt') codes[attr(raw, 'numFmtId')] = attr(raw, 'formatCode') ?? '';
    else if (kind === 'open' && name === 'xf' && cells) {
      const id = +attr(raw, 'numFmtId');
      const code = codes[id] ?? { 9: '0%', 10: '0.00%' }[id] ?? '';
      styles.push({
        date: BUILT_IN_DATES.has(id) || (!!code && isDate(code)),
        percent: code.includes('%'),
        places: /\.([0#?]+)/.exec(code)?.[1].length ?? (code ? 0 : undefined)
      });
    }
  }
  const book = (await z.text('xl/workbook.xml')) ?? '';
  const links = {};
  const epoch = /date1904="(?:1|true)"/.test(book);
  for (const [kind, name, raw] of scan((await z.text('xl/_rels/workbook.xml.rels')) ?? ''))
    if (kind === 'open' && name === 'Relationship')
      links[attr(raw, 'Id')] = attr(raw, 'Target').replace(/^\/?(?:xl\/)?/, 'xl/');
  for (const [kind, name, raw] of scan(book))
    if (kind === 'open' && name === 'sheet') {
      sheets.push({ name: attr(raw, 'name'), part: links[attr(raw, 'r:id')] });
      if (/hidden/i.test(attr(raw, 'state') ?? '')) facts.hidden.push(`sheet "${attr(raw, 'name')}"`);
    }
  for (const [si, s] of sheets.entries()) {
    let row = null;
    let cell = null;
    let take = '';
    for (const [kind, name, raw] of scan((await z.text(s.part)) ?? '')) {
      if (name === 'row') {
        if (kind === 'open') row = { n: +attr(raw, 'r') || (row?.n ?? 0) + 1, cells: [] };
        else if (row.cells.some((c) => c?.text)) {
          const full = Array.from(row.cells, (c) => c ?? { text: '' });
          blocks.push({
            at: `${s.name}, row ${row.n}`,
            table: `s${si}`,
            row: row.n,
            cells: full,
            text: full.map((c) => c.text).filter(Boolean).join(' | ')
          });
        }
      } else if (name === 'c' && row) {
        if (kind === 'open') {
          const ref = attr(raw, 'r') ?? '';
          cell = { ref, type: attr(raw, 't'), style: styles[+attr(raw, 's')], v: '', f: '' };
        } else {
          const c = cell;
          if (c.sum && !c.v && c.type !== 'str') facts.blank.push(`${s.name}, ${c.ref}`);
          const text = c.type === 's'
            ? strings[+c.v] ?? ''
            : c.type === 'inlineStr' || c.type === 'str'
              ? tidy(c.v)
              : c.type === 'b'
                ? (c.v === '1' ? 'TRUE' : 'FALSE')
                : c.type === 'e'
                  ? c.v
                  : display(c.v, c.style, epoch);
          row.cells[c.ref ? column(c.ref) : row.cells.length] = { text, ref: c.ref, ...(c.f && { formula: c.f }) };
          cell = null;
        }
      } else if (kind === 'open') {
        take = name;
        if (name === 'f' && cell) cell.sum = true;
      } else if (kind === 'close') take = '';
      else if (cell && (take === 'v' || take === 't')) cell.v += name;
      else if (cell && take === 'f') cell.f += name;
    }
  }
  return { blocks, facts };
}
