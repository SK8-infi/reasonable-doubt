import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { read, ReadError } from '../src/read/index.js';
import { doubt, verify } from '../src/index.js';
import { dice } from './helpers.js';

const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const packed = (s) => deflateSync(Buffer.from(s, 'latin1')).toString('latin1');
const FONT =
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /FirstChar 32 /Widths [' +
  Array(224).fill(500).join(' ') +
  '] >>';
const MAP =
  '1 begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfchar <0001> <0054> <0002> <0065006E> endbfchar 2 beginbfrange <0010> <0012> <0061> <0020> <0021> [<0028> <0029>] endbfrange';

/**
 * Writes a small PDF. `pages` are drawing instructions. With `modern`, objects sit in compressed streams, as most
 * programs write them today.
 */
function make(pages, { modern = false, font = FONT, more = [], page = '', wrap = (s) => [s, ''], trailer = '' } = {}) {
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
const line = (x, y, s, size = 10) => `BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${s}) Tj ET\n`;
const texts = async (b) => (await read('a.pdf', b)).blocks.map((x) => x.text);

test('lines become paragraphs, and words cut at a line end are joined', async () => {
  const page =
    line(72, 700, '1. Payment. The Tenant shall pay every invoice within thirty \\(45\\) days of re-') +
    line(72, 687, 'ceipt, unless the parties agree otherwise in writing before the invoice falls due') +
    line(72, 674, 'for payment.') +
    line(72, 650, '2. Term. The term is one year.');
  for (const modern of [false, true])
    assert.deepEqual(await texts(make([page], { modern })), [
      '1. Payment. The Tenant shall pay every invoice within thirty (45) days of receipt, unless the parties agree otherwise in writing before the invoice falls due for payment.',
      '2. Term. The term is one year.'
    ]);
});
test('text is read in the order of the page, not of the file, and spaces come from the gaps', async () => {
  const s = `${line(72, 600, 'Second.')}BT /F1 10 Tf 72 700 Td [(Fi) 20 (rst) -400 (line)] TJ 0 -14 Td (ends.) Tj ET`;
  assert.deepEqual(await texts(make([s])), ['First line ends.', 'Second.']);
});
test('a table keeps its rows and cells', async () => {
  const row = (y, a, b) => line(72, y, a) + line(400, y, '$') + line(430, y, b);
  const r = await read(
    'a.pdf',
    make(
      [
        line(72, 740, 'The fees are as follows.') +
          row(700, 'Rent', '48,000') +
          row(686, 'Parking', '3,600') +
          row(672, 'Total', '51,500')
      ]
    )
  );
  assert.deepEqual(r.blocks.slice(1).map((b) => [b.row, ...b.cells.map((c) => c.text)]), [
    [1, 'Rent', '$48,000'],
    [2, 'Parking', '$3,600'],
    [3, 'Total', '$51,500']
  ]);
  assert.match(r.blocks[2].at, /page 1, table 1, row 2/);
});
test('two columns of text are read one after the other', async () => {
  const left = Array.from({ length: 15 }, (_, i) =>
    line(72, 700 - 13 * i, `left ${String(i).padStart(2, '0')} runs on across this column`));
  const right = left.map((_, i) =>
    line(320, 695 - 13 * i, `right ${String(i).padStart(2, '0')} runs on across this column`));
  const all = (await texts(make([left.flatMap((l, i) => [l, right[i]]).join('')]))).join(' ');
  assert.match(all, /left 00.*left 07.*left 14.*right 00.*right 14/);
  assert.doesNotMatch(all, /left 0\d runs on across this column right/);
});
test('a raised footnote number does not become part of a figure', async () => {
  assert.deepEqual(
    await texts(
      make([line(72, 700, 'The price is $500') + line(157, 704, '1', 6) + line(165, 700, 'per unit, paid monthly.')])
    ),
    ['The price is $500 [1] per unit, paid monthly.']
  );
});
test('headers and page numbers that return on every page are left out', async () => {
  const say = [
    'Rent is due on the first day and',
    'the deposit is held in trust and',
    'the roof is the duty of the owner and',
    'notice is given in writing.'
  ];
  const pages = say.map(
    (t, i) => line(72, 760, 'Confidential Draft') + line(72, 700, t) + line(300, 30, `Page ${i + 1} of 4`)
  );
  assert.deepEqual(await texts(make(pages)), [say.join(' ')]);
});
test('fonts with their own character maps are understood', async () => {
  const old = line(72, 700, '\\223Rent\\224 \\226 \\200500'); // the bytes that Windows uses for these signs
  assert.deepEqual(await texts(make([old])), ['“Rent” – €500']);
  const font = '<< /Type /Font /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 5 0 R >>';
  const more = [
    '<< /Type /Font /Subtype /CIDFontType2 /DW 600 /W [1 [610 1100] 16 18 520] >>',
    `<< /Length ${MAP.length} >>\nstream\n${MAP}\nendstream`
  ];
  assert.deepEqual(
    await texts(make(['BT /F1 12 Tf 72 700 Td <00010002 0020 001000110012 0021> Tj ET'], { font, more })),
    ['Ten(abc)']
  );
  const diff = FONT.replace(
    '/WinAnsiEncoding',
    '<< /BaseEncoding /WinAnsiEncoding /Differences [65 /section /fi /eacute 200 /emdash] >>'
  );
  assert.deepEqual(
    await texts(make([line(72, 700, 'A 4 Bne caf\\103 \\310 1')], { font: diff })),
    ['§ 4 fine café — 1']
  );
});
test('compressed content in the older forms is read', async () => {
  const s = line(72, 700, 'An old file still speaks.');
  assert.deepEqual(
    await texts(
      make([s], { wrap: (x) => [`${Buffer.from(x, 'latin1').toString('hex')}>`, '/Filter /ASCIIHexDecode'] })
    ),
    ['An old file still speaks.']
  );
  const a85 = (x) => {
    let o = '';
    for (let i = 0; i < x.length; i += 4) {
      const part = x.slice(i, i + 4);
      const n = [...part.padEnd(4, '\0')].reduce((v, c) => v * 256 + c.charCodeAt(0), 0);
      o += [4, 3, 2, 1, 0]
        .map((k) => String.fromCharCode(33 + (Math.floor(n / 85 ** k) % 85)))
        .join('')
        .slice(0, part.length + 1);
    }
    return `${o}~>`;
  };
  assert.deepEqual(
    await texts(make([s], { wrap: (x) => [a85(packed(x)), '/Filter [/ASCII85Decode /FlateDecode]'] })),
    ['An old file still speaks.']
  );
  const lzw = (x) => {
    let bits = '100000000';
    let n = 0;
    for (const c of x) {
      if (n === 200) {
        bits += '100000000';
        n = 0;
      }
      bits += c.charCodeAt(0).toString(2).padStart(9, '0');
      n++;
    }
    bits += '100000001';
    return bits.match(/.{1,8}/g).map((b) => String.fromCharCode(parseInt(b.padEnd(8, '0'), 2))).join('');
  };
  assert.deepEqual(
    await texts(make([s], { wrap: (x) => [lzw(x), '/Filter /LZWDecode'] })),
    ['An old file still speaks.']
  );
});
test('a turned page is read the right way up', async () =>
  assert.deepEqual(
    await texts(make(['BT /F1 10 Tf 0 1 -1 0 300 72 Tm (Read me sideways) Tj ET'], { page: '/Rotate 90' })),
    ['Read me sideways']
  ));
test('what cannot be read is said plainly', async () => {
  await assert.rejects(
    read(
      'a.pdf',
      make(['q /Im1 Do Q'], { more: ['<< /Subtype /Image /Width 1 /Height 1 /Length 0 >>\nstream\n\nendstream'] })
    ),
    /pictures of pages.*OCR/
  );
  await assert.rejects(
    read('a.pdf', make([line(72, 700, 'secret')], { trailer: '/Encrypt << /Filter /Standard >>' })),
    /protected/
  );
  await assert.rejects(read('a.pdf', bytes('hello')), /not a PDF/);
});
test('damaged files end in a clear refusal or in text, never in a crash or a hang', async () => {
  const roll = dice(7);
  const good = [false, true].map((modern) =>
    make([line(72, 700, 'Some text on a page') + line(72, 680, 'and a little more')], { modern }));
  for (let i = 0; i < 300; i++) {
    const b = good[i % 2].slice(0, i % 3 ? undefined : Math.floor(roll() * good[i % 2].length));
    for (let k = 0; k < 12; k++) b[Math.floor(roll() * b.length)] = Math.floor(roll() * 256);
    const t = performance.now();
    await read('a.pdf', b).catch((e) => assert.ok(e instanceof ReadError, e.stack));
    assert.ok(performance.now() - t < 2000);
  }
});
test('pages that are pictures are named, and pictures beside text are not', async () => {
  const scan =
    '<< /Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 8 >>\nstream\n12345678\nendstream';
  const see = '/Resources << /Font << /F1 3 0 R >> /XObject << /Im1 4 0 R >> >>';
  const place = (w, h) => `q ${w} 0 0 ${h} 0 0 cm /Im1 Do Q\n`;
  const text = line(72, 700, 'The Tenant shall pay the rent of five hundred dollars on the first day of every month.');
  const file = await read(
    'lease.pdf',
    make(
      [
        text + place(120, 40),
        place(612, 792),
        text + place(612, 792),
        place(60, 40),
        place(612, 792) + line(300, 30, '5')
      ],
      { more: [scan], page: see }
    )
  );
  assert.deepEqual(
    file.facts,
    { pages: 5, unread: [2, 5] },
    'a logo, a picture behind text and an empty page with a small mark do not count'
  );
  const { housekeeping: [d] } = await doubt([file]);
  assert.deepEqual([d.title, d.shown], ['2 of 5 pages are pictures and could not be read', 'not read: pages 2, 5']);
  assert.ok(verify(JSON.parse(JSON.stringify(d)), [file]).ok);
  assert.ok(!verify(d, [{ ...file, facts: {} }]).ok);
});
const facts = async (file) => (await doubt([file])).housekeeping.filter((d) => d.rule === 'file-fact').map((d) => [d.title, d.shown]);
const TEXT = 'The Tenant shall pay the rent of five hundred dollars on the first day of every month.';

test('a scan stays a scan when a court has printed a line above it', async () => {
  const scan =
    '<< /Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 8 >>\nstream\n12345678\nendstream';
  const see = '/Resources << /Font << /F1 3 0 R >> /XObject << /Im1 4 0 R >> >>';
  const stamp = (n) => line(150, 778, `Case 1:24-cv-01234 Document 12-3 Filed 05/06/24 Page ${n} of 3`);
  const file = await read(
    'exhibit.pdf',
    make(
      [stamp(1) + line(72, 600, TEXT), `q 612 0 0 792 0 0 cm /Im1 Do Q\n${stamp(2)}`, stamp(3) + line(72, 600, TEXT)],
      { more: [scan], page: see }
    )
  );
  assert.deepEqual(await facts(file), [['1 of 3 pages is a picture and could not be read', 'not read: page 2']]);
});
test('a page that breaks off, and pages that are gone, are reported', async () => {
  const long = Array.from({ length: 400 }, (_, i) => line(72, 700 - i, `${i} ${TEXT}`)).join('');
  const cut = (s) => {
    const z = packed(s);
    return s === long ? z.slice(0, z.length >> 1) : z;
  };
  const wrap = (s) => [cut(s), '/Filter /FlateDecode'];
  const file = await read('lease.pdf', make([line(72, 700, TEXT), long, line(72, 700, TEXT)], { wrap }));
  assert.deepEqual(file.facts, { pages: 3, unread: [], partly: [2] });
  assert.deepEqual(await facts(file), [['1 of 3 pages could not be read in full', 'not read in full: page 2']]);
  const { housekeeping: [d] } = await doubt([file]);
  assert.ok(verify(JSON.parse(JSON.stringify(d)), [file]).ok);
  assert.ok(!verify(d, [{ ...file, facts: { pages: 3 } }]).ok);

  const two = Buffer.from(make([line(72, 700, TEXT), line(72, 700, TEXT)])).toString('latin1').replace('/Count 2', '/Count 5');
  assert.deepEqual(await facts(await read('lease.pdf', bytes(two))), [
    ['3 of 5 pages could not be found in the file', 'the file speaks of 5 pages, and 2 could be found']
  ]);
  await assert.rejects(read('lease.pdf', make([long], { wrap: () => ['nonsense', '/Filter /FlateDecode'] })), /damaged/);
});
test('a small object in front of packed ones is not taken for one of them', async () => {
  const s = Buffer.from(make([line(72, 700, TEXT)], { modern: true })).toString('latin1');
  const at = s.lastIndexOf('\nendobj\n', s.indexOf('/ObjStm')) + 8;
  assert.deepEqual(await texts(bytes(`${s.slice(0, at)}99 0 obj\n<< /Kind /Note >>\nendobj\n${s.slice(at)}`)), [TEXT]);
});
test('a wrong checksum behind the text of a page does no harm', async () => {
  // as long as this, the text is handed over in more than one piece
  const long = Array.from({ length: 900 }, (_, i) => line(72, 700 - 0.7 * i, `Clause ${i}: ${TEXT}`)).join('');
  const all = (await read('a.pdf', make([long]))).blocks;
  for (const end of ['\x01\x02\x03\x04', '', '\x01\x02\x03\x04\r\n'])
    assert.deepEqual(
      await read('a.pdf', make([long], { wrap: (s) => [packed(s).slice(0, -4) + end, '/Filter /FlateDecode'] })),
      { name: 'a.pdf', blocks: all, facts: { pages: 1, unread: [] } }
    );
});
test('a tick drawn with a font of symbols is not a figure', async () => {
  const see = '/Resources << /Font << /F1 3 0 R /Z 4 0 R >> >>';
  const ticks = '<< /Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats >>';
  const page = `${line(72, 700, 'Insurance')}BT /Z 10 Tf 130 700 Td (4) Tj ET\n`;
  assert.deepEqual(await texts(make([page], { more: [ticks], page: see })), ['Insurance \u2022']);
});
test('what was typed into a form is read in its place', async () => {
  const look = (text) => `<< /Type /XObject /Subtype /Form /BBox [0 0 200 16] /Resources << /Font << /H 3 0 R >> >> /Length ${text.length} >>\nstream\n${text}\nendstream`;
  const typed = '/Tx BMC q BT /H 10 Tf 2 4 Td (12,500.00) Tj ET Q EMC';
  const note = 'BT /H 10 Tf 2 4 Td (as amended) Tj ET';
  const field = (rect, rest) => `<< /Type /Annot /Subtype /Widget /Rect [${rect}] ${rest} >>`;
  const file = await read(
    'form.pdf',
    make([
      line(72, 700, 'Rent: ____________________ per month') +
        line(72, 680, 'Name: ____________________') +
        line(72, 660, 'Paid') + line(72, 640, 'Open') + line(72, 620, 'Signed on ____________________')
    ], {
      more: [look(typed), look(note)],
      page: `/Annots [${[
        field('102 696 200 712', '/FT /Tx /T (rent) /V (12,500.00) /AP << /N 4 0 R >>'),
        field('102 676 200 692', '/FT /Tx /T (name) /V <FEFF0041006E006E00E90020004C>'),
        field('110 656 122 668', '/FT /Btn /AS /Yes'),
        field('110 636 122 648', '/FT /Btn /AS /Off'),
        field('300 636 350 648', '/FT /Btn /MK << /CA (Print) >>'),
        field('300 600 350 612', '/FT /Tx /F 2 /V (hidden)'),
        '<< /Type /Annot /Subtype /FreeText /Rect [300 696 380 712] /AP << /N 5 0 R >> >>',
        '<< /Type /Annot /Subtype /Text /Rect [300 660 320 680] /Contents (a sticky note) >>'
      ].join(' ')}]`
    })
  );
  const all = file.blocks.map((b) => b.text).join(' ');
  assert.match(all, /Rent: 12,500\.00 per month as amended/);
  assert.match(all, /Name: Ann\u00e9 L/);
  assert.match(all, /Paid \u2612/);
  assert.match(all, /Open \u2610/);
  assert.match(all, /Signed on _{20}/);
  assert.doesNotMatch(all, /Print|hidden|sticky/);
  assert.deepEqual(file.facts, { pages: 1, unread: [] });

  // the same on a page that is shown turned, with a value that takes two lines
  const across = (x, y, s) => `BT /F1 10 Tf 0 1 -1 0 ${612 - y} ${x} Tm (${s}) Tj ET\n`;
  const turned = await read('wide.pdf', make([across(72, 540, 'Address:') + across(72, 480, 'Date:')], {
    page: `/Rotate 90 /Annots [${field('66 120 92 300', '/FT /Tx /V (12 Dock Street\\nPort Aldine)')}]`
  }));
  assert.match(turned.blocks.map((b) => b.text).join(' '), /Address: 12 Dock Street Port Aldine Date:/);
});
