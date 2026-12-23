import test from 'node:test';
import assert from 'node:assert/strict';
import { doubt, read, fromText } from '../src/index.js';
import { ReadError } from '../src/read/index.js';
import { html } from '../src/read/html.js';
import { zip, word, p, tbl, sheet } from './helpers.js';

const texts = (f) => f.blocks.map((b) => b.text);

test('Word: paragraphs, tables, breaks and entities', async () => {
  const f = await read(
    'a.docx',
    word(`${p('Fees &amp; costs')}${tbl([['Item', 'Cost'], ['Rent', '$500']])}<w:p><w:r><w:t>one</w:t><w:br/><w:t>two</w:t></w:r></w:p>`)
  );
  assert.deepEqual(texts(f), ['Fees & costs', 'Item | Cost', 'Rent | $500', 'one two']);
  assert.equal(f.blocks[2].at, 'table 1, row 2');
});
test('Word: deleted text is skipped, inserted text is read, and both are counted', async () => {
  const f = await read(
    'a.docx',
    word(
      '<w:p><w:r><w:t xml:space="preserve">pay in </w:t></w:r><w:del><w:r><w:delText>30</w:delText></w:r></w:del><w:ins><w:r><w:t>45</w:t></w:r></w:ins><w:r><w:t xml:space="preserve"> days</w:t></w:r></w:p>'
    )
  );
  assert.deepEqual(texts(f), ['pay in 45 days']);
  assert.deepEqual([f.facts.inserted, f.facts.deleted], [1, 1]);
});
test('Word: hidden text is reported', async () => {
  const f = await read(
    'a.docx',
    word('<w:p><w:r><w:rPr><w:vanish/></w:rPr><w:t>our walk-away price</w:t></w:r></w:p>')
  );
  assert.deepEqual(f.facts.hidden, ['our walk-away price']);
});
test('Word: automatic numbers are rebuilt', async () => {
  const lvl = (i, fmt, text) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/></w:lvl>`;
  const n = (l) => `<w:numPr><w:ilvl w:val="${l}"/><w:numId w:val="7"/></w:numPr>`;
  const f = await read(
    'a.docx',
    word(
      [p('Term', n(0)), p('Start', n(1)), p('End', n(1)), p('early', n(2)), p('Price', n(0)), p('Amount', n(1))].join(
        ''
      ),
      {
        'word/numbering.xml': `<w:numbering><w:abstractNum w:abstractNumId="1">${lvl(0, 'decimal', '%1.')}${lvl(1, 'decimal', '%1.%2')}${lvl(2, 'lowerLetter', '(%3)')}</w:abstractNum><w:num w:numId="7"><w:abstractNumId w:val="1"/></w:num></w:numbering>`
      }
    )
  );
  assert.deepEqual(texts(f), ['1. Term', '1.1 Start', '1.2 End', '(a) early', '2. Price', '2.1 Amount']);
});
test('Word: footnotes and comments are read', async () => {
  const f = await read(
    'a.docx',
    word(p('Body'), {
      'word/footnotes.xml': `<w:footnotes><w:footnote w:id="2">${p('See the lease.')}</w:footnote></w:footnotes>`,
      'word/comments.xml': `<w:comments><w:comment w:id="0">${p('Is this right?')}</w:comment></w:comments>`
    })
  );
  assert.deepEqual(f.blocks.map((b) => b.at), ['paragraph 1', 'footnote 2', 'comment 0']);
});
test('Excel: shared strings, dates, percents, thousands and hidden sheets', async () => {
  const f = await read(
    'b.xlsx',
    sheet(
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Due</t></is></c></row><row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3"><f>SUM(B1:B2)</f><v>1234.5</v></c><c r="C3" s="1"><v>45366</v></c><c r="D3" s="2"><v>0.125</v></c></row>'
    )
  );
  assert.deepEqual(texts(f), ['Item | Due', 'Total | 1,234.5 | 2024-03-15 | 12.5%']);
  assert.equal(f.blocks[1].at, 'Fees, row 3');
  assert.equal(f.blocks[1].cells[1].formula, 'SUM(B1:B2)');
  assert.deepEqual(f.facts.hidden, ['sheet "Old"']);
});
test('Excel: formulas that were never worked out are reported', async () => {
  const row = (n, c) => `<row r="${n}"><c r="A${n}" t="inlineStr"><is><t>Item ${n}</t></is></c>${c}</row>`;
  const file = await read('fees.xlsx', sheet(
    row(1, '<c r="B1"><v>100</v></c>') + row(2, '<c r="B2"><v>200</v></c>') +
      row(3, '<c r="B3"><f>SUM(B1:B2)</f><v></v></c>') + row(4, '<c r="B4"><f t="shared" si="0"/></c>') +
      row(5, '<c r="B5"><f>B1*2</f><v>200</v></c>') + row(6, '<c r="B6" t="str"><f>IF(B1,"","x")</f><v></v></c>')
  ));
  assert.deepEqual(file.facts.blank, ['Fees, B3', 'Fees, B4']);
  const { housekeeping } = await doubt([file]);
  assert.deepEqual(
    housekeeping.filter((d) => d.proof.fact === 'blank').map((d) => [d.title, d.shown]),
    [['The results of 2 formulas are not in the file', 'no result stored: Fees, B3; Fees, B4']]
  );
});
test('PowerPoint: slides in order, with notes', async () => {
  const s = (t) => `<p:sld><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:sld>`;
  const f = await read(
    'c.pptx',
    zip({
      'ppt/slides/slide10.xml': s('ten'),
      'ppt/slides/slide2.xml': s('two'),
      'ppt/notesSlides/notesSlide1.xml': s('note')
    })
  );
  assert.deepEqual(f.blocks.map((b) => [b.at, b.text]), [
    ['slide 2, line 1', 'two'],
    ['slide 10, line 1', 'ten'],
    ['notes to slide 1, line 1', 'note']
  ]);
});
test('web pages: split currency cells are joined and layout tables become text', async () => {
  const f = await read(
    'd.htm',
    new TextEncoder().encode(
      '<html><head><title>x</title></head><body><p>Rent&nbsp;roll</p><table><tr><td>Unit</td><td>Rent</td><td></td></tr><tr><td>A</td><td>$</td><td>500</td></tr></table><table><tr><td>(a)</td><td>The Tenant shall pay.</td></tr></table></body></html>'
    )
  );
  assert.deepEqual(texts(f), ['Rent roll', 'Unit | Rent', 'A | $500', '(a) The Tenant shall pay.']);
});
test('e-mail: encoded headers and bodies', async () => {
  const f = await read(
    'e.eml',
    new TextEncoder().encode(
      'From: =?utf-8?B?RGFuYQ==?= <d@example.com>\r\nSubject: Price\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nThe price is =E2=82=AC500 =\r\nonly.'
    )
  );
  assert.deepEqual(texts(f), ['Dana <d@example.com>', 'Price', 'The price is €500 only.']);
});
test('CSV with quotes', async () => {
  const f = await read('f.csv', new TextEncoder().encode('Item,Cost\n"Rent, office","1,200"\n'));
  assert.deepEqual(f.blocks[1].cells.map((c) => c.text), ['Rent, office', '1,200']);
});
test('text: wrapped lines are joined, columns become tables', () => {
  const f = fromText(
    'g.txt',
    'The tenant shall pay\nthe rent on time.\n\nRent      500\nWater      20\nTotal      520\n'
  );
  assert.equal(f.blocks[0].text, 'The tenant shall pay the rent on time.');
  assert.equal(f.blocks[3].cells[1].text, '520');
});
test('old Windows text is decoded', async () => {
  const f = await read('h.txt', Uint8Array.from([0x93, 0x41, 0x94]));
  assert.equal(f.blocks[0].text, '“A”');
  const mail = 'Subject: =?iso-8859-1?Q?=93Rent=94?=\nContent-Type: text/plain; charset=windows-1252\n' +
    'Content-Transfer-Encoding: quoted-printable\n\nMay =96 June, =80500, the tenant=92s share\n';
  const { blocks } = await read('h.eml', new TextEncoder().encode(mail));
  assert.deepEqual(blocks.map((x) => x.text), ['“Rent”', 'May – June, €500, the tenant’s share']);
});
test('e-mail: a subject can be written in several ways', async () => {
  const subject = 'Café – “rent” for № 7';
  const utf8 = Buffer.from(subject);
  const ways = [
    `=?UTF-8?B?${utf8.toString('base64')}?=`,
    `=?utf-8?Q?${[...utf8].map((c) => `=${c.toString(16).padStart(2, '0')}`).join('')}?=`,
    subject
  ];
  for (const way of ways) {
    const f = await read('s.eml', new TextEncoder().encode(`Subject: ${way}\n\nPlease pay.\n`));
    assert.deepEqual(texts(f), [subject, 'Please pay.']);
  }
});
test('clear messages for files that cannot be read', async () => {
  await assert.rejects(read('x.doc', new Uint8Array(4)), /newer format/);
  await assert.rejects(read('x.docx', new Uint8Array(40)), /not a readable Office file/);
  await assert.rejects(read('x.docx', zip({ 'word/document.xml': 'x' }, { flags: 1 })), /password/);
  await assert.rejects(read('x.docx', zip({ 'other.xml': 'x' })), /no document/);
});
test('a damaged Office file is refused, never read in part', async () => {
  const body = Array.from({ length: 300 }, (_, i) => p(`Invoice ${(i * 7919) % 1000} is due within thirty (45) days.`)).join('');
  const good = word(body);
  assert.equal((await read('x.docx', good)).blocks.length, 300);
  const parts = { 'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>` };
  for (const store of [false, true])
    await assert.rejects(read('x.docx', zip(parts, { store, sum: () => 1 })), /x\.docx: this file is damaged/);
  const hurt = good.slice();
  hurt.fill(0, good.length >> 1, (good.length >> 1) + 40); // a hole in the middle of the compressed text
  await assert.rejects(read('x.docx', hurt), (e) => e instanceof ReadError && /this file is damaged/.test(e.message));
  // a sheet that holds a cell outside any row: whatever goes wrong inside, the message is one for people
  const odd = zip({ 'xl/workbook.xml': '<sheet name="A" r:id="r"/>', 'xl/_rels/workbook.xml.rels': '<Relationship Id="r"/>' });
  await assert.rejects(read('x.xlsx', odd), /x\.xlsx: this file seems to be damaged\. Open it and save it again/);
});
test('a file with a password, and an old file under a new name, are told apart', async () => {
  const old = (name) => new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, ...Array(600).fill(0), ...Buffer.from(name, 'utf16le')]);
  await assert.rejects(read('x.docx', old('EncryptedPackage')), /x\.docx: this file is protected with a password/);
  await assert.rejects(read('x.xlsx', old('Workbook')), /x\.xlsx: this is an old Office file under a new name/);
  // an old Word file may hold a small archive of its own, with the colours of its theme
  const both = new Uint8Array([...old('WordDocument'), ...zip({ 'theme/theme/theme1.xml': '<a/>' })]);
  await assert.rejects(read('x.docx', both), /x\.docx: this is an old Office file under a new name/);
});
test('Unicode text of Notepad and Excel is read', async () => {
  const line = 'Payment within sixty (30) days.';
  const little = new Uint8Array([0xff, 0xfe, ...Buffer.from(line, 'utf16le')]);
  const big = new Uint8Array([0xfe, 0xff, ...Buffer.from(line, 'utf16le').swap16()]);
  for (const bytes of [little, big]) assert.equal((await read('notes.txt', bytes)).blocks[0].text, line);
  const table = new Uint8Array([0xff, 0xfe, ...Buffer.from('Rent\t1,200\n', 'utf16le')]);
  assert.deepEqual((await read('book.tsv', table)).blocks[0].cells.map((c) => c.text), ['Rent', '1,200']);
});
test('a picture or a program is refused, not read as text', async () => {
  const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  await assert.rejects(read('scan.png', picture), /this is a picture/);
  await assert.rejects(read('scan.JPG', new Uint8Array(0)), /this is a picture/);
  for (const name of ['scan', 'scan.dat', 'scan.txt', 'scan.csv', 'scan.html'])
    await assert.rejects(read(name, picture), (e) => e instanceof ReadError && /not a text file/.test(e.message));
});
test('a file without text is refused, so that nobody takes it for one without doubts', async () => {
  const bytes = (t) => new TextEncoder().encode(t);
  for (const [name, b] of [
    ['a.txt', bytes('')],
    ['b.md', bytes(' \n\n ')],
    ['c.csv', bytes('\n\n')],
    ['d.html', bytes('<html><body><img src="scan.png"></body></html>')],
    ['e.docx', word('<w:p/>')],
    ['f.xlsx', sheet('')]
  ])
    await assert.rejects(
      read(name, b),
      (e) => e instanceof ReadError && e.message.startsWith(`${name}: there is no text in this file`),
      name
    );
});
test('Word: a scanned page inside the text is reported, a logo is not', async () => {
  const picture = (cm) => `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="${cm[0] * 360000}" cy="${cm[1] * 360000}"/></wp:inline></w:drawing></w:r></w:p>`;
  const titles = async (body) =>
    (await doubt([await read('lease.docx', word(p('Exhibit A is attached.') + body))])).housekeeping
      .filter((d) => d.rule === 'file-fact')
      .map((d) => [d.title, d.shown]);
  assert.deepEqual(await titles(picture([5, 2])), []);
  assert.deepEqual(
    await titles(picture([5, 2]) + picture([16, 22.6])),
    [['A picture of the size of a page could not be read', '1 large picture in the text']]
  );
  assert.deepEqual(
    await titles(picture([16, 22.6]).repeat(3)),
    [['3 pictures of the size of a page could not be read', '3 large pictures in the text']]
  );
});
test('damaged and hostile files end in a clean error or a result, never a hang', async () => {
  const good = word(p('hello'));
  for (let i = 0; i < 200; i++) {
    const b = good.slice();
    b[(i * 37) % b.length] ^= 1 << i % 8;
    try {
      await read('x.docx', b);
    } catch (e) {
      assert.match(e.message, /^x\.docx: /);
    }
  }
});

test('words that a marked-up web page crosses out are left out', () => {
  const page =
    '<p>control at least <strike>fifty-one</strike><span style="text-decoration: line-through">percent (51%)</span> thirty-five percent (35%) of the equity.</p><table><tr><td><s>PNC Bank</s></td><td><s>$337,500,000</s></td></tr><tr><td>KeyBank</td><td>$175,000,000</td></tr></table><p>After.</p>';
  assert.deepEqual(html(page).blocks.map((b) => b.text), [
    'control at least thirty-five percent (35%) of the equity.',
    'KeyBank | $175,000,000',
    'After.'
  ]);
  assert.deepEqual(
    html('<TABLE><CAPTION>\n<S> <C>\nRent 500\n</TABLE><P>Payable on 31 June 2000.</P>').blocks.map((b) => b.text),
    ['Rent 500', 'Payable on 31 June 2000.'],
    'the column marks of old filings'
  );
  const bank = (name, amount) => `<tr><td>${name}</td><td>${amount}</td></tr>`;
  const lenders = html(`<table>${bank('Mizuho Bank', '$400')}${bank('<s>UBS AG</s>', '<s>$325</s>')}${bank('Regions Bank', '<s>$175</s>')}${bank('<s>Santander Bank</s>', '$175')}${bank('TOTAL', '$575')}</table>`);
  assert.deepEqual(
    lenders.blocks.map((b) => b.cells.map((c) => c.text)),
    [['Mizuho Bank', '$400'], ['Regions Bank', ''], ['', '$175'], ['TOTAL', '$575']],
    'a crossed-out cell keeps its place'
  );
});
