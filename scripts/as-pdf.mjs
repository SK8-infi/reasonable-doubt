// Does a PDF say the same as the Word or Excel file it was made from? Prints each paper as a PDF in three looks, reads
// it back and compares: the paragraphs, the rows of the tables, and the doubts.
//   node scripts/as-pdf.mjs paper.docx folder/           your own papers
//   node scripts/as-pdf.mjs --set blind-2 HARVEY-LABS    the papers of a test in research/pdf.md, from a copy of
//                                                        github.com/harveyai/harvey-labs
//   --look boxes|lines|space   one look only
//   --keep DIR                 keeps the PDFs in this folder
//   --more                     names what differs
// It starts Microsoft Edge or Google Chrome without a window. Nothing leaves the computer.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { examine } from '../src/examine.js';
import { read } from '../src/read/index.js';

const SETS = path.resolve(import.meta.dirname, '../research/pdf-papers.json');
const BROWSERS = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/microsoft-edge'
];

// ---- Printing

/** A box around every cell. Lines only under the rows, and a footer. No lines at all, and wide text. */
export const LOOKS = {
  boxes: `body { font: 11pt "Times New Roman", serif } p { margin: 0 0 8pt }
    table { width: 100%; margin: 0 0 10pt } td { border: .75pt solid #000; padding: 2pt 5pt; vertical-align: top }`,
  lines: `body { font: 10.5pt Calibri, sans-serif } p { margin: 0 0 7pt; text-align: justify }
    table { width: 100%; margin: 0 0 12pt }
    td { padding: 4pt 9pt; vertical-align: middle; border-bottom: .5pt solid #ccc }
    tr:first-child td { font-weight: bold; background: #eee }`,
  space: `body { font: 12pt Georgia, serif; line-height: 1.5 }
    p { margin: 0 0 12pt; text-indent: 24pt; text-align: justify }
    table { margin: 0 0 14pt } td { padding: 1pt 7pt; vertical-align: top }`
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const isFigure = (s) => /^[\s$€£₹(+–-]*[\d.,]+\s*(?:%|x|[MBK]|million|days?)?\)?\*?$/.test(s);
function td(cell, span) {
  const wide = span > 1 ? ` colspan=${span}` : '';
  const right = isFigure(cell.text) ? ' style="text-align:right"' : '';
  return `<td${wide}${right}>${esc(cell.text)}</td>`;
}

/** A paper as a web page. `sheet` says that it comes from Excel: wide paper, and empty rows stay empty. */
export function pageOf(blocks, look, sheet) {
  const width = new Map(); // the most cells in a row of each table
  for (const b of blocks) if (b.cells) width.set(b.table, Math.max(width.get(b.table) ?? 0, b.cells.length));
  let html = '';
  let last = {};
  for (const b of blocks) {
    if (last.cells && last.table !== b.table) html += '</table>';
    if (!b.cells) html += `<p>${esc(b.text)}</p>`;
    else {
      if (!last.cells || last.table !== b.table) html += '<table>';
      else if (sheet && b.row - last.row > 1) html += `<tr>${b.cells.map(() => '<td>&nbsp;</td>').join('')}</tr>`;
      const [first, ...others] = b.cells;
      const title = sheet && first?.text.trim() && !others.some((c) => c.text.trim()); // it runs over all columns
      const cells = title ? td(first, width.get(b.table)) : b.cells.map((c) => td(c, c.span)).join('');
      html += `<tr>${cells}</tr>`;
    }
    last = b;
  }
  const paper = sheet ? 'size: 14in 8.5in; margin: .5in' : 'size: 8.5in 11in; margin: 1in';
  const small = sheet ? 'body { font-size: 8pt }' : '';
  return `<!doctype html><meta charset=utf-8><style>@page { ${paper} } body { margin: 0 }
    table { border-collapse: collapse } ${LOOKS[look]} ${small}</style><body>${html}${last.cells ? '</table>' : ''}`;
}

/** Starts a browser without a window. Returns { print(html, look, sheet), close() }. */
export async function openPrinter() {
  const program = BROWSERS.find((p) => p && existsSync(p));
  if (!program) throw new Error('Edge or Chrome was not found. Set BROWSER_PATH to its program file.');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'as-pdf-'));
  const own = ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`];
  const child = spawn(program, [...own, '--remote-debugging-pipe', 'about:blank'], {
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe']
  });
  const [, , , input, output] = child.stdio;
  const waiting = new Map();
  let id = 0;
  let parts = [];
  output.setEncoding('utf8');
  output.on('data', (text) => {
    const [end, ...more] = text.split('\0');
    parts.push(end);
    for (const next of more) {
      const { id: answered, error, result } = JSON.parse(parts.join(''));
      parts = [next];
      const { done, fail } = waiting.get(answered) ?? {};
      waiting.delete(answered);
      if (error) fail?.(new Error(error.message));
      else done?.(result);
    }
  });
  const send = (method, params = {}, sessionId = undefined) =>
    new Promise((done, fail) => {
      waiting.set(++id, { done, fail });
      input.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const { frameTree } = await send('Page.getFrameTree', {}, sessionId);

  // A table that is wider than the paper is made smaller, as Excel does with "fit to one page wide".
  const FIT = `document.body.style.width = '1248px';
    for (const t of document.querySelectorAll('table')) if (t.scrollWidth > 1249) t.style.zoom = 1248 / t.scrollWidth;
    document.body.style.width = '';`;
  const footer =
    '<div style="font-size:8pt;width:100%;text-align:center">' +
    'Page <span class=pageNumber></span> of <span class=totalPages></span></div>';
  return {
    async print(html, look, sheet) {
      await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html }, sessionId);
      if (sheet) await send('Runtime.evaluate', { expression: FIT }, sessionId);
      const how = { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: look === 'lines' };
      const text = { headerTemplate: '<span></span>', footerTemplate: footer };
      const { data } = await send('Page.printToPDF', { ...how, ...text }, sessionId);
      return new Uint8Array(Buffer.from(data, 'base64'));
    },
    async close() {
      const ended = new Promise((done) => child.once('exit', done));
      send('Browser.close').catch(() => {});
      await ended;
      await fs.rm(profile, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }).catch(() => {});
    }
  };
}

// ---- Comparing

/** Letters, digits and what belongs to a figure. A PDF does not tell a hyphen from a dash, nor where spaces are. */
const flat = (s) => s.toLowerCase().replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[^\p{L}\p{N}$%.,()-]+/gu, '');
const filled = (b) => b.cells.map((c) => flat(c.text)).filter(Boolean);

/** Takes each of `wanted` out of `given` once, and returns those that were not there. */
function missing(wanted, given) {
  const left = new Map();
  for (const t of given) left.set(t, (left.get(t) ?? 0) + 1);
  return wanted.filter(({ key }) => {
    if (!left.get(key)) return true;
    left.set(key, left.get(key) - 1);
    return false;
  });
}

/**
 * Compares a paper with its PDF. A paragraph has to come back as one paragraph with the same letters, and a row with
 * the same cells. Counts paragraphs and rows with at least two filled cells: { paragraphs, rows, doubts }, each with
 * `all` and what is `lost`. `doubts` also has `extra`, those that only the PDF gives.
 */
export function compare(paper, pdf, name) {
  const text = paper.blocks.filter((b) => !b.cells).map((b) => ({ key: flat(b.text), text: b.text }));
  const paragraphs = text.filter((x) => x.key.length > 2);
  const rows = paper.blocks
    .filter((b) => b.cells && filled(b).length > 1)
    .map((b) => ({ key: filled(b).join('|'), text: b.text }));
  const lostText = missing(paragraphs, pdf.blocks.filter((b) => !b.cells).map((b) => flat(b.text)));
  const lostRows = missing(rows, pdf.blocks.filter((b) => b.cells).map((b) => filled(b).join('|')));
  // A PDF cannot say that Word still has open tracked changes in the file.
  const doubtsOf = (file) =>
    examine([{ ...file, name }])
      .doubts.map((d) => ({ key: d.title.replace(/\s+/g, ' '), text: d.title }))
      .filter((d) => !d.key.startsWith('Tracked changes'));
  const [was, is] = [doubtsOf(paper), doubtsOf(pdf)];
  const keys = (list) => list.map((d) => d.key);
  return {
    paragraphs: { all: paragraphs.length, lost: lostText },
    rows: { all: rows.length, lost: lostRows },
    doubts: { all: was.length, lost: missing(was, keys(is)), extra: missing(is, keys(was)) }
  };
}

// ---- The command

async function papersOf(places) {
  const out = [];
  for (const p of places)
    if (!(await fs.stat(p)).isDirectory()) out.push(p);
    else {
      const all = await fs.readdir(p, { recursive: true });
      out.push(
        ...all.filter((f) => /\.(?:docx|xlsx)$/i.test(f) && !/(?:^|[\\/])~\$/.test(f)).map((f) => path.join(p, f))
      );
    }
  return out;
}

async function papersOfSet(set, folder) {
  const sets = JSON.parse(await fs.readFile(SETS, 'utf8'));
  if (!sets[set]) throw new Error(`There is no set "${set}". There are: ${Object.keys(sets).join(', ')}.`);
  return sets[set].map((p) => path.join(folder, 'tasks', ...p.split('/')));
}

async function main() {
  const text = { type: 'string' };
  const options = { set: text, look: text, keep: text, more: { type: 'boolean' } };
  const { values, positionals } = parseArgs({ options, allowPositionals: true });
  if (!positionals.length) {
    console.log('Usage: node scripts/as-pdf.mjs [--look boxes|lines|space] [--keep DIR] [--more] FILES OR FOLDERS');
    return 2;
  }
  const papers = values.set ? await papersOfSet(values.set, positionals[0]) : await papersOf(positionals);
  const looks = values.look ? [values.look] : Object.keys(LOOKS);
  if (!looks.every((l) => LOOKS[l])) throw new Error(`There are three looks: ${Object.keys(LOOKS).join(', ')}.`);
  if (values.keep) await fs.mkdir(values.keep, { recursive: true });

  const printer = await openPrinter();
  const sums = {};
  for (const look of looks) sums[look] = { pages: 0, paragraphs: [0, 0], rows: [0, 0], doubts: [0, 0], extra: 0 };
  let done = 0;
  try {
    for (const file of papers) {
      const name = path.basename(file);
      const paper = await read(name, new Uint8Array(await fs.readFile(file)));
      const sheet = /\.xlsx$/i.test(name);
      for (const look of looks) {
        const bytes = await printer.print(pageOf(paper.blocks, look, sheet), look, sheet);
        if (values.keep) await fs.writeFile(path.join(values.keep, `${name}.${look}.pdf`), bytes);
        const pdf = await read(`${name}.pdf`, bytes);
        const result = compare(paper, pdf, name);
        const sum = sums[look];
        sum.pages += pdf.facts.pages;
        for (const what of ['paragraphs', 'rows', 'doubts']) {
          sum[what][0] += result[what].all - result[what].lost.length;
          sum[what][1] += result[what].all;
          if (values.more)
            for (const x of result[what].lost) console.log(`${name}, ${look}: ${what} lost: ${x.text.slice(0, 150)}`);
        }
        sum.extra += result.doubts.extra.length;
        if (values.more)
          for (const x of result.doubts.extra) console.log(`${name}, ${look}: only in the PDF: ${x.text}`);
      }
      if (process.stderr.isTTY) process.stderr.write(`\r${++done} of ${papers.length} papers `);
    }
  } finally {
    await printer.close();
  }
  const share = ([n, all]) => `${n} of ${all}${all ? ` (${((100 * n) / all).toFixed(2)}%)` : ''}`;
  if (process.stderr.isTTY) process.stderr.write('\r');
  for (const [look, s] of Object.entries(sums))
    console.log(
      `${look.padEnd(5)}  ${papers.length} papers, ${s.pages} pages  paragraphs ${share(s.paragraphs)}  rows ` +
        `${share(s.rows)}  doubts kept ${s.doubts[0]} of ${s.doubts[1]}, only in the PDF ${s.extra}`
    );
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().then(
    (code) => (process.exitCode = code),
    (e) => {
      console.error(e.message);
      process.exitCode = 2;
    }
  );
