// The example files are the first thing that anybody opens. Word and Excel refuse a file whose checksums are wrong, so
// they are worked out here once more, in another way.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { doubt, read, fromText, docx } from '../src/index.js';
import { SAMPLES } from '../web/samples.js';
import { zip, crc } from './helpers.js';

const ROOT = path.resolve(import.meta.dirname, '../examples');
const open = async (name) => read(path.basename(name), new Uint8Array(await fs.readFile(path.join(ROOT, name))));

function damaged(bytes) {
  const b = Buffer.from(bytes);
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const bad = [];
  let p = b.readUInt32LE(end + 16);
  let n = b.readUInt16LE(end + 10);
  assert.ok(n > 0);
  for (; n > 0; n--) {
    const size = b.readUInt32LE(p + 20);
    const name = b.readUInt16LE(p + 28);
    const at = b.readUInt32LE(p + 42);
    const title = b.toString('utf8', p + 46, p + 46 + name);
    const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28);
    const raw = b.subarray(from, from + size);
    const body = b.readUInt16LE(p + 10) === 8 ? inflateRawSync(raw) : raw;
    const sum = crc(body);
    if (sum !== b.readUInt32LE(p + 16) || sum !== b.readUInt32LE(at + 14) || body.length !== b.readUInt32LE(p + 24))
      bad.push(title);
    p += 46 + name + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return bad;
}

test('Word and Excel can open every example file and every Word report', async () => {
  assert.equal(crc(Buffer.from('123456789')), 0xcbf43926); // the known answer of this checksum
  assert.deepEqual(damaged(zip({ 'a.xml': '<a/>' })), []);
  assert.deepEqual(damaged(zip({ 'a.xml': '<a/>' }, { sum: () => 1 })), ['a.xml']);
  const names = (await fs.readdir(ROOT, { recursive: true })).filter((n) => /\.(docx|xlsx)$/.test(n));
  assert.ok(names.length >= 5, names.join());
  for (const name of names) assert.deepEqual(damaged(await fs.readFile(path.join(ROOT, name))), [], name);
  assert.deepEqual(
    damaged(docx(await doubt([fromText('a.md', 'Pay within thirty (45) days \u2014 na\u00efve \u{1F4C4}.')]))),
    []
  );
});

test('the example files hold the same deal as the page, and show the same doubts', async () => {
  const { files, draft } = SAMPLES.memo;
  const titles = (r) => [
    r.doubts.map((d) => d.title),
    r.draft.doubts.map((d) => d.title),
    r.draft.follow.map((f) => [f.title, f.verdict])
  ];
  // the two tables are .csv
  const page = await doubt(files.map(([name, text]) => fromText(name, text)), { draft: fromText(...draft) });
  const folder = await doubt(
    await Promise.all((await fs.readdir(path.join(ROOT, 'deal'))).map((n) => open(`deal/${n}`))),
    { draft: await open('memo.docx') }
  );
  const sorted = ([a, b, c]) => [a.toSorted(), b, c.map(String).toSorted()];
  assert.ok(page.doubts.length > 5);
  assert.deepEqual(sorted(titles(folder)), sorted(titles(page)));
});

test('the README contradicts itself seven times, and each time it quotes somebody', async () => {
  const text = await fs.readFile(path.resolve(ROOT, '../README.md'), 'utf8');
  const { doubts } = await doubt([fromText('README.md', text)]);
  assert.deepEqual(doubts.map((d) => d.title).sort(), [
    '$685M + $67M is $752,000,000, not $740M',
    '3 business days before 14 July is 9 July, not 11 July',
    '5 years after 1 July 2023 is 1 July 2028, not 30 June 2027',
    'The words say fifteen thousand, the digits say $15,000,000',
    'The words say one hundred twenty, the digits say $120,000,000.00',
    'The words say sixty, the digits say 30',
    'There is no November 31 in 2008'
  ]);
});
