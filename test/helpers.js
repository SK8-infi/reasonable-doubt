import { deflateRawSync, deflateSync } from 'node:zlib';

/** The remainder of the bits when divided by the polynomial of ZIP, bit by bit and without a table. */
export function crc(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Writes a small ZIP archive, so that the readers can be tested on Office files made here. */
export function zip(parts, { flags = 0, store = false, sum = crc } = {}) {
  const enc = new TextEncoder();
  const chunks = [];
  const dir = [];
  let at = 0;
  for (const [name, body] of Object.entries(parts)) {
    const raw = enc.encode(body);
    const data = store ? raw : deflateRawSync(raw);
    const n = enc.encode(name);
    const local = Buffer.alloc(30);
    const central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(store ? 0 : 8, 8);
    local.writeUInt32LE(sum(raw), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(n.length, 26);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(store ? 0 : 8, 10);
    central.writeUInt32LE(sum(raw), 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(at, 42);
    chunks.push(local, n, data);
    dir.push(central, n);
    at += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(parts).length, 8);
  end.writeUInt16LE(Object.keys(parts).length, 10);
  end.writeUInt32LE(d.length, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...chunks, d, end]));
}
export const word = (body, more = {}) =>
  zip({ 'word/document.xml': `<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`, ...more });
export const p = (text, props = '') => `<w:p>${props && `<w:pPr>${props}</w:pPr>`}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
export const tbl = (rows) => `<w:tbl>${rows.map((r) => `<w:tr>${r.map((c) => `<w:tc>${p(c)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
export const sheet = (rows, styles = '') =>
  zip({
    'xl/workbook.xml':
      '<workbook><sheets><sheet name="Fees" sheetId="1" r:id="rId1"/><sheet name="Old" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    'xl/styles.xml': `<styleSheet><numFmts><numFmt numFmtId="170" formatCode="0.0%"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="170"/></cellXfs>${styles}</styleSheet>`,
    'xl/sharedStrings.xml': '<sst><si><t>Item</t></si><si><r><t>To</t></r><r><t>tal</t></r></si></sst>',
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
    'xl/worksheets/sheet2.xml': '<worksheet><sheetData/></worksheet>'
  });
/** A small repeatable source of random numbers. */
export const dice = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
export const packed = (s) => deflateSync(Buffer.from(s, 'latin1')).toString('latin1');
export const FONT =
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /FirstChar 32 /Widths [' +
  Array(224).fill(500).join(' ') +
  '] >>';

/**
 * Writes a small PDF. `pages` are drawing instructions. With `modern`, objects sit in compressed streams, as most
 * programs write them today.
 */
export function pdf(pages, { modern = false, font = FONT, more = [], page = '', wrap = (s) => [s, ''], trailer = '' } = {}) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + more.length + 2 * i} 0 R`).join(' ')}] /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> >>`,
    font,
    ...more
  ];
  const streams = new Set();
  pages.forEach((c, i) => {
    const [body, how] = wrap(c);
    objs.push(`<< /Type /Page /Parent 2 0 R ${page} /Contents ${5 + more.length + 2 * i} 0 R >>`);
    streams.add(objs.length);
    objs.push(`<< /Length ${body.length} ${how} >>\nstream\n${body}\nendstream`);
  });
  let out = '%PDF-1.7\n%\xe2\xe3\n';
  const at = {};
  const inside = objs.map((o, i) => [i + 1, o]).filter(([n, o]) => modern && !/\nstream\n/.test(o));
  const put = (n, o) => {
    at[n] = out.length;
    out += `${n} 0 obj\n${o}\nendobj\n`;
  };
  objs.forEach((o, i) => {
    if (!inside.some(([n]) => n === i + 1)) put(i + 1, o);
  });
  if (!modern) {
    const x = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${objs.map((_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R ${trailer} >>\nstartxref\n${x}\n%%EOF`;
    return bytes(out);
  }
  let head = '';
  let body = '';
  for (const [n, o] of inside) {
    head += `${n} ${body.length} `;
    body += `${o} `;
  }
  const n = objs.length + 1;
  const z = packed(head + body);
  put(
    n,
    `<< /Type /ObjStm /N ${inside.length} /First ${head.length} /Filter /FlateDecode /Length ${z.length} >>\nstream\n${z}\nendstream`
  );
  const rows = '\x02' + '\0'.repeat(5);
  const x = packed(rows);
  put(
    n + 1,
    `<< /Type /XRef /Size ${n + 2} /W [1 3 1] /Root 1 0 R /Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 5 >> /Length ${x.length} >>\nstream\n${x}\nendstream`
  );
  return bytes(`${out}startxref\n${at[n + 1]}\n%%EOF`);
}
/** Text in a PDF: every letter is half as wide as the font is high. */
export const line = (x, y, s, size = 10) => `BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${s}) Tj ET\n`;
