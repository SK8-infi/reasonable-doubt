import { unzip, ReadError } from './zip.js';
import { scan, attr, tidy } from './xml.js';

const SMALL = 'a b c d e f g h i j k l m n o p q r s t u v w x y z'.split(' ');
export const roman = (n) =>
  [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i']
  ].reduce((s, [v, r]) => {
    while (n >= v) {
      s += r;
      n -= v;
    }
    return s;
  }, '');
const FORMAT = {
  decimal: String,
  decimalZero: (n) => String(n).padStart(2, '0'),
  lowerLetter: (n) => SMALL[(n - 1) % 26].repeat(Math.ceil(n / 26)),
  upperLetter: (n) => FORMAT.lowerLetter(n).toUpperCase(),
  lowerRoman: roman,
  upperRoman: (n) => roman(n).toUpperCase(),
  none: () => '',
  bullet: () => ''
};

/** Word stores automatic numbers ("5.3", "(a)") as counters, not as text. This rebuilds them. */
function numberer(numbering, styles) {
  const lists = new Map();
  const nums = new Map();
  const byStyle = new Map();
  const counters = new Map();
  let abs = null;
  let lvl = null;
  let num = null;
  let over = null;
  for (const [kind, name, raw] of scan(numbering ?? '')) {
    const val = attr(raw, 'w:val');
    if (kind === 'open') {
      if (name === 'w:abstractNum') lists.set(attr(raw, 'w:abstractNumId'), (abs = {}));
      else if (name === 'w:num') nums.set(attr(raw, 'w:numId'), (num = { abs: null, start: {} }));
      else if (name === 'w:abstractNumId' && num) num.abs = val;
      else if (name === 'w:lvlOverride') over = attr(raw, 'w:ilvl');
      else if (name === 'w:startOverride' && num) num.start[over] = +val;
      else if (name === 'w:lvl' && abs) abs[attr(raw, 'w:ilvl')] = lvl = { start: 1, fmt: 'decimal', text: '' };
      else if (lvl && name === 'w:start') lvl.start = +val;
      else if (lvl && name === 'w:numFmt') lvl.fmt = val;
      else if (lvl && name === 'w:lvlText') lvl.text = val ?? '';
      else if (lvl && name === 'w:isLgl') lvl.legal = val !== '0';
    } else if (kind === 'close') {
      if (name === 'w:abstractNum') abs = null;
      if (name === 'w:num') num = null;
      if (name === 'w:lvl') lvl = null;
    }
  }
  let st = null;
  for (const [kind, name, raw] of scan(styles ?? '')) {
    if (kind === 'open' && name === 'w:style') byStyle.set(attr(raw, 'w:styleId'), (st = {}));
    else if (kind === 'close' && name === 'w:style') st = null;
    else if (kind === 'open' && st) {
      if (name === 'w:basedOn') st.on = attr(raw, 'w:val');
      if (name === 'w:numId') st.id = attr(raw, 'w:val');
      if (name === 'w:ilvl') st.level = attr(raw, 'w:val');
      if (name === 'w:outlineLvl') st.outline = +attr(raw, 'w:val');
      if (name === 'w:name') st.name = attr(raw, 'w:val');
    }
  }
  const inherit = (id, key) => {
    for (let s = byStyle.get(id), n = 0; s && n < 12; s = byStyle.get(s.on), n++)
      if (s[key] !== undefined) return s[key];
  };
  return {
    heading: (style) =>
      inherit(style, 'outline') !== undefined ||
      /^(heading|title)/i.test(byStyle.get(style)?.name ?? style ?? ''),
    next(style, id, level) {
      id ??= inherit(style, 'id');
      level ??= inherit(style, 'level') ?? '0';
      const n = nums.get(id);
      const list = n && lists.get(n.abs);
      if (!list?.[level]) return '';
      let c = counters.get(n.abs);
      if (!c) counters.set(n.abs, (c = { at: [], ids: new Set() }));
      const L = +level;
      if (!c.ids.has(id)) {
        c.ids.add(id);
        for (const [k, v] of Object.entries(n.start)) c.at[k] = v - 1;
      }
      c.at.length = Math.max(c.at.length, L + 1);
      c.at[L] = (c.at[L] ?? list[level].start - 1) + 1;
      c.at.length = L + 1; // deeper levels start again
      return list[level].fmt === 'bullet'
        ? ''
        : list[level].text.replace(/%(\d)/g, (_, d) => {
            const k = d - 1;
            const l = list[k];
            return l ? (list[level].legal ? String : FORMAT[l.fmt] ?? String)(c.at[k] ?? l.start) : '';
          });
    }
  };
}

// 14 by 16 centimetres: a picture of this size is a page that somebody scanned
const PAGE = (14 * 360000) * (16 * 360000);

export async function docx(bytes) {
  const z = unzip(bytes);
  const main = z.names.find((n) => /^word\/document\d*\.xml$/.test(n));
  if (!main) throw new ReadError('no document inside this Word file');
  const num = numberer(await z.text('word/numbering.xml'), await z.text('word/styles.xml'));
  const blocks = [];
  const facts = { inserted: 0, deleted: 0, hidden: [], pictures: 0 };
  let paragraph = 0;
  let table = 0;
  const walk = (xml, where) => {
    const paras = [];
    const tables = [];
    let gone = 0;
    let skip = 0;
    let props = false;
    let run = null;
    let keep = false;
    for (const [kind, name, raw] of scan(xml)) {
      const p = paras.at(-1);
      const t = tables.at(-1);
      if (kind === 'text') {
        if (keep && p && !gone && !skip) {
          p.text += name;
          if (run?.hidden && name.trim()) facts.hidden.push(name.trim());
        }
        continue;
      }
      const open = kind === 'open';
      if (name === 'w:del' || name === 'w:moveFrom') {
        if (open && !props) facts.deleted++;
        gone += open ? 1 : -1;
      } else if (name === 'w:ins' && open && !props) facts.inserted++;
      else if (name === 'mc:Fallback') skip += open ? 1 : -1;
      else if (name === 'wp:extent' && open && !skip && !gone) {
        if (attr(raw, 'cx') * attr(raw, 'cy') > PAGE) facts.pictures++;
      } else if (name === 'w:t') keep = open;
      else if (name === 'w:pPr' || name === 'w:rPr') props = open;
      else if (name === 'w:r') run = open ? {} : null;
      else if (name === 'w:vanish' && open && run && attr(raw, 'w:val') !== '0') run.hidden = true;
      else if (open && p && !gone && !skip && (name === 'w:tab' || name === 'w:br' || name === 'w:cr') && !props)
        p.text += ' ';
      else if (open && p && !gone && name === 'w:noBreakHyphen') p.text += '-';
      else if (open && p && name === 'w:pStyle') p.style = attr(raw, 'w:val');
      else if (open && p && name === 'w:numId') p.num = attr(raw, 'w:val');
      else if (open && p && name === 'w:ilvl') p.level = attr(raw, 'w:val');
      else if (name === 'w:p') {
        if (open) {
          paras.push({ text: '' });
          continue;
        }
        paras.pop();
        const label = p.num === '0' ? '' : tidy(num.next(p.style, p.num, p.level));
        const text = tidy(p.text);
        if (tables.length) {
          if (t.cell && text) t.cell.text += (t.cell.text ? ' ' : '') + (label ? `${label} ` : '') + text;
        } else if (text) {
          paragraph++;
          blocks.push({
            at: where ?? `paragraph ${paragraph}`,
            text: label ? `${label} ${text}` : text,
            ...(label && { label }),
            ...(num.heading(p.style) && { heading: true })
          });
        }
      } else if (name === 'w:tbl') {
        if (open) tables.push({ n: ++table, r: 0 });
        else tables.pop();
      } else if (name === 'w:tr' && t) {
        if (open) {
          t.r++;
          t.row = [];
        } else if (t.row?.some((c) => c.text)) {
          if (tables.length > 1) {
            const outer = tables.at(-2);
            if (outer.cell) outer.cell.text += ` ${t.row.map((c) => c.text).join(' ')}`;
          }
          blocks.push({
            at: `table ${t.n}, row ${t.r}`,
            table: t.n,
            row: t.r,
            cells: t.row,
            text: t.row.map((c) => c.text).join(' | ')
          });
        }
      } else if (name === 'w:tc' && t) {
        if (open) t.cell = { text: '', span: 1 };
        else {
          t.row?.push(t.cell);
          for (let k = 1; k < t.cell.span; k++) t.row?.push({ text: '' });
          t.cell = null;
        }
      } else if (name === 'w:gridSpan' && open && t?.cell) t.cell.span = Math.min(40, +attr(raw, 'w:val') || 1);
    }
  };
  walk(await z.text(main));
  for (const [part, what] of [
    ['word/footnotes.xml', 'footnote'],
    ['word/endnotes.xml', 'endnote'],
    ['word/comments.xml', 'comment']
  ]) {
    const xml = await z.text(part);
    if (!xml) continue;
    let i = 0;
    for (const m of xml.matchAll(new RegExp(`<w:${what}\\b([^>]*)>([\\s\\S]*?)</w:${what}>`, 'g')))
      if (!/w:type="(?:separator|continuation)/.test(m[1])) walk(m[2], `${what} ${attr(m[1], 'w:id') ?? ++i}`);
  }
  return { blocks, facts };
}
