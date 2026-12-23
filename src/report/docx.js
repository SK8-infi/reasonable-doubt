// The report as a Word file: something to put on the matter, to send to a colleague, or to hand to an AI assistant with
// the papers. It is the Markdown report in Word's clothes, so the two always say the same.
import { plain } from './markdown.js';
import { crc32 } from '../read/zip.js';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const GREEN = '0C5840';
const GREY = '5B6B64';
const LINE = 'C3CDC7';
const YELLOW = 'FFE98A';

// ---- the text
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const safe = (s) =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ENTITIES[c]);
const run = (text, look = '') =>
  text ? `<w:r>${look && `<w:rPr>${look}</w:rPr>`}<w:t xml:space="preserve">${safe(text)}</w:t></w:r>` : '';

/**
 * Words between two pairs of stars are bold; in a quotation they are the figures in question, and get a yellow ground.
 */
const runs = (text, strong = '<w:b/>') =>
  text
    .split('**')
    .map((s, i, all) => {
      const closed = i < all.length - 1;
      if (i % 2 === 0) return run(s);
      return closed ? run(s, strong) : run(`**${s}`);
    })
    .join('');
const p = (style, inner, more = '') => `<w:p><w:pPr><w:pStyle w:val="${style}"/>${more}</w:pPr>${inner}</w:p>`;

/** A table of two columns. Its first row is the heading, and is repeated on every page. */
function table(rows) {
  const cell = (text, first) => {
    const inner = first ? p('Cell', run(text, '<w:b/>'), '<w:keepNext/>') : p('Cell', runs(text));
    return `<w:tc><w:tcPr><w:tcW w:w="4680" w:type="dxa"/></w:tcPr>${inner}</w:tc>`;
  };
  const row = (cells, i) => {
    const look = `<w:cantSplit/>${i ? '' : '<w:tblHeader/>'}`;
    return `<w:tr><w:trPr>${look}</w:trPr>${cells.map((c) => cell(c, !i)).join('')}</w:tr>`;
  };
  const look = '<w:tblStyle w:val="Grid"/><w:tblW w:w="9360" w:type="dxa"/>';
  const columns = '<w:gridCol w:w="4680"/>'.repeat(2);
  return `<w:tbl><w:tblPr>${look}</w:tblPr><w:tblGrid>${columns}</w:tblGrid>${rows.map(row).join('')}</w:tbl>`;
}

const HEADINGS = ['Title', 'Heading1', 'Heading2'];
const MARKED = `<w:b/><w:shd w:val="clear" w:color="auto" w:fill="${YELLOW}"/>`;
/** One line of the Markdown report as a paragraph. */
function paragraph(line) {
  const heading = /^(#{1,3}) (.*)/.exec(line);
  if (heading) return p(HEADINGS[heading[1].length - 1], run(heading[2]));
  if (line.startsWith('> <br>')) return p('Source', run(line.slice(6)));
  if (line.startsWith('> ')) return p('Quote', runs(line.slice(2), MARKED));
  if (line.startsWith('- ')) return p('ListBullet', runs(line.slice(2)));
  if (/^\*[^*]+\* · /.test(line)) return p('Grade', run(line.replace(/\*/g, '')));
  return p('Normal', runs(line));
}
function body(md) {
  const out = [];
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    if (!lines[i].startsWith('| ')) {
      out.push(paragraph(lines[i]));
      continue;
    }
    const rows = [];
    for (; lines[i]?.startsWith('|'); i++) {
      const ruler = /^\|[-|\s]+\|$/.test(lines[i]);
      if (!ruler) rows.push(lines[i].slice(1, -1).split('|').map((c) => c.trim()));
    }
    out.push(table(rows), p('Normal', ''));
  }
  return out.join('');
}

// ---- the look
const BOLD = '<w:b/><w:bCs/>';
const color = (c) => `<w:color w:val="${c}"/>`;
const font = (size, more = '') => `${more}<w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/>`;
const space = (before, after) => `<w:spacing w:before="${before}" w:after="${after}"/>`;
const level = (n) => `<w:outlineLvl w:val="${n}"/>`;
const BESIDE = `<w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="${LINE}"/></w:pBdr>`;
const INSET = '<w:ind w:left="240"/>';
const KEEP = '<w:keepNext/>';
const style = (id, name, look, para) => {
  const base = id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/>';
  const first = id === 'Normal' ? 'w:default="1" ' : '';
  return `<w:style w:type="paragraph" ${first}w:styleId="${id}"><w:name w:val="${name}"/>${base}<w:qFormat/>` +
    `<w:pPr>${para}</w:pPr><w:rPr>${look}</w:rPr></w:style>`;
};
const BULLET = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>';
const PARAGRAPHS = [
  style('Normal', 'Normal', '', '<w:spacing w:after="120" w:line="264" w:lineRule="auto"/>'),
  style('Title', 'Title', font(22, BOLD + color(GREEN)), '<w:spacing w:after="160"/>'),
  style('Heading1', 'heading 1', font(15, BOLD + color(GREEN)), KEEP + space(360, 120) + level(0)),
  style('Heading2', 'heading 2', font(12, BOLD), KEEP + space(240, 60) + level(1)),
  style('Grade', 'Grade', font(9.5, color(GREY)), `${KEEP}<w:spacing w:after="80"/>`),
  style('Quote', 'Quote', '', KEEP + BESIDE + space(60, 0) + INSET),
  style('Source', 'Source', font(9.5, color(GREY)), `${BESIDE}<w:spacing w:after="120"/>${INSET}`),
  style('Cell', 'Cell', '', space(50, 70)),
  style('ListBullet', 'List Bullet', '', `${BULLET}<w:spacing w:after="60"/><w:ind w:left="360" w:hanging="260"/>`)
];
const BORDERS = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
  .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="${LINE}"/>`)
  .join('');
const STYLES = `${HEAD}<w:styles ${W}>
<w:docDefaults><w:rPrDefault><w:rPr>
<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${font(11)}<w:lang w:val="en-US"/>
</w:rPr></w:rPrDefault></w:docDefaults>
${PARAGRAPHS.join('\n')}
<w:style w:type="table" w:styleId="Grid"><w:name w:val="Table Grid"/><w:tblPr>
<w:tblBorders>${BORDERS}</w:tblBorders>
<w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>
</w:tblPr></w:style>
</w:styles>`;
const NUMBERS = `${HEAD}<w:numbering ${W}>
<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0">
<w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/><w:lvlJc w:val="left"/>
</w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
</w:numbering>`;
const PAGE = `<w:sectPr><w:pgSz w:w="12240" w:h="15840"/>
<w:pgMar w:top="1300" w:right="1440" w:bottom="1300" w:left="1440" w:header="700" w:footer="700" w:gutter="0"/>
</w:sectPr>`;

// ---- the package
const PKG = 'http://schemas.openxmlformats.org/package/2006/';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
const override = (part, type) => `<Override PartName="/word/${part}.xml" ContentType="${TYPE}${type}+xml"/>`;
const relations = (list) => {
  const one = ([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`;
  return `${HEAD}<Relationships xmlns="${PKG}relationships">${list.map(one).join('')}</Relationships>`;
};
const TYPES = `${HEAD}<Types xmlns="${PKG}content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
${override('document', 'document.main')}
${override('styles', 'styles')}
${override('numbering', 'numbering')}
</Types>`;
const FIXED = [
  ['[Content_Types].xml', TYPES],
  ['_rels/.rels', relations([['officeDocument', 'word/document.xml']])],
  ['word/_rels/document.xml.rels', relations([['styles', 'styles.xml'], ['numbering', 'numbering.xml']])],
  ['word/styles.xml', STYLES],
  ['word/numbering.xml', NUMBERS]
];

export const docx = (r) =>
  pack([
    ...FIXED,
    ['word/document.xml', `${HEAD}<w:document ${W}><w:body>${body(plain(r))}${PAGE}</w:body></w:document>`]
  ]);

/** A zip file without compression. A report is small, and this way it needs nothing that a browser or Node lacks. */
export function pack(parts) {
  const enc = new TextEncoder();
  const body = [];
  const index = [];
  let at = 0;
  const fields = (list) => {
    const b = new Uint8Array(list.reduce((n, [size]) => n + size, 0));
    const v = new DataView(b.buffer);
    let i = 0;
    for (const [size, x] of list) {
      if (size === 2) v.setUint16(i, x, true);
      else v.setUint32(i, x, true);
      i += size;
    }
    return b;
  };
  for (const [name, text] of parts) {
    const n = enc.encode(name);
    const d = enc.encode(text);
    // the date is 1 January 2025, so equal reports are equal files
    const same = [
      [2, 20],
      [2, 0x800],
      [2, 0],
      [2, 0],
      [2, 0x5a21],
      [4, crc32(d)],
      [4, d.length],
      [4, d.length],
      [2, n.length],
      [2, 0]
    ];
    body.push(fields([[4, 0x04034b50], ...same]), n, d);
    index.push(fields([[4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
    at += 30 + n.length + d.length;
  }
  const size = index.reduce((s, x) => s + x.length, 0);
  const all = [
    ...body,
    ...index,
    fields([[4, 0x06054b50], [2, 0], [2, 0], [2, parts.length], [2, parts.length], [4, size], [4, at], [2, 0]])
  ];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let i = 0;
  for (const x of all) {
    out.set(x, i);
    i += x.length;
  }
  return out;
}
