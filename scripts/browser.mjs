// Uses the finished page in a real browser the way a visitor does, with the network switched off.
//
//   node scripts/browser.mjs [docs/index.html]
//
// It types into the pad, hands over the example deal and saves the report. What the page says has to be what the engine
// says here in Node. Every request that the page tries to make is an error. Needs Chrome or Edge, and Node 22.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { doubt, read, fromText } from '../src/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PAGE = path.resolve(process.argv[2] ?? path.join(ROOT, 'docs/index.html'));
const PLACES = {
  win32: [
    `${process.env.ProgramFiles}/Google/Chrome/Application/chrome.exe`,
    `${process.env['ProgramFiles(x86)']}/Microsoft/Edge/Application/msedge.exe`,
    `${process.env.ProgramFiles}/Microsoft/Edge/Application/msedge.exe`
  ],
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
  ],
  linux: ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'].flatMap((name) =>
    (process.env.PATH ?? '').split(':').map((dir) => `${dir}/${name}`))
};
const sleep = (ms) => new Promise((y) => setTimeout(y, ms));
async function until(what, look, seconds = 20) {
  for (const end = Date.now() + 1000 * seconds; Date.now() < end; await sleep(50)) {
    const got = await look();
    if (got) return got;
  }
  throw new Error(`${what}: nothing after ${seconds} seconds`);
}

/** Starts a browser that nobody sees and connects to its one page. */
async function start(home) {
  let exe = process.env.BROWSER;
  for (const place of PLACES[process.platform] ?? []) exe ??= await fs.access(place).then(() => place, () => undefined);
  if (!exe) throw new Error('No Chrome and no Edge here. Name one in the variable BROWSER.');
  const flags = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0'
  ];
  const child = spawn(exe, [...flags, `--user-data-dir=${home}`, 'about:blank'], { stdio: 'ignore' });
  process.on('exit', () => child.kill());
  const port = await until('The browser', async () =>
    (await fs.readFile(path.join(home, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0]);
  const page = await until('Its page', async () =>
    (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'));
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((y, n) => Object.assign(socket, { onopen: y, onerror: n }));
  const waiting = new Map();
  const seen = { asked: [], errors: [] };
  let n = 0;
  socket.onmessage = ({ data }) => {
    const { id, method, params, result, error } = JSON.parse(data);
    if (id) waiting.get(id)?.(error ? Promise.reject(new Error(error.message)) : result);
    if (method === 'Network.requestWillBeSent' && !/^(?:file|data|blob):/.test(params.request.url))
      seen.asked.push(params.request.url);
    if (method === 'Runtime.exceptionThrown') seen.errors.push(params.exceptionDetails.exception?.description);
    if (method === 'Log.entryAdded' && params.entry.level === 'error') seen.errors.push(params.entry.text);
  };
  const send = (method, params = {}) =>
    new Promise((y) => {
      waiting.set(++n, y);
      socket.send(JSON.stringify({ id: n, method, params }));
    });
  const run = async (expression) => {
    const { result, exceptionDetails: e } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (e) throw new Error(e.exception?.description ?? e.text);
    return result.value;
  };
  const stop = async () => {
    const ended = new Promise((y) => child.on('exit', y));
    await Promise.race([send('Browser.close'), sleep(2000)]);
    await Promise.race([ended, sleep(5000)]);
    child.kill();
  };
  return { send, run, seen, stop };
}

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'doubt-browser-'));
const clean = () => fs.rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
const { send, run, seen, stop } = await start(home).catch(async (e) => {
  await clean();
  throw e;
});
let failed = 0;
const check = async (what, todo) => {
  try {
    await todo();
    console.log(`ok    ${what}`);
  } catch (e) {
    failed++;
    console.log(`WRONG ${what}\n      ${e.message.split('\n').slice(0, 12).join('\n      ')}`);
  }
};
const text = (selector) =>
  run(`document.querySelector(${JSON.stringify(selector)})?.innerText.replace(/\\s+/g, ' ').trim()`);

try {
  for (const part of ['Runtime', 'Log', 'Page', 'DOM', 'Network']) await send(`${part}.enable`);
  await send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0
  });
  await send('Page.navigate', { url: pathToFileURL(PAGE).href });
  await until('The page', () =>
    run('document.readyState === "complete" && !!document.querySelector("#margin")?.innerText.trim()'));

  const write = async (t) => {
    await run('(() => { const c = document.querySelector("#clause"); c.focus(); c.select(); })()');
    await send('Input.insertText', { text: t });
  };
  await check('a contradiction that somebody types is found', async () => {
    const t = 'Friday is three business days before Monday.';
    const [{ title }] = (await doubt([fromText('Your text.txt', t)])).doubts;
    await write(t);
    await until('The note', async () => (await text('#margin'))?.includes(title));
    assert.equal(await run('document.querySelector("#sign").dataset.is'), 'doubt');
    assert.ok(await run('document.querySelectorAll("#ink mark").length'), 'nothing is marked');
  });
  await check('the same sentence put right gets a tick', async () => {
    await write('Wednesday is three business days before Monday.');
    await until('The tick', () => run('document.querySelector("#sign").dataset.is !== "doubt"'));
    assert.equal(await run('document.querySelectorAll("#ink mark").length'), 0);
  });

  const deal = path.join(ROOT, 'examples/deal');
  const papers = (await fs.readdir(deal)).sort().map((name) => path.join(deal, name));
  const memo = path.join(ROOT, 'examples/memo.docx');
  const open = async (file) => read(path.basename(file), new Uint8Array(await fs.readFile(file)));
  const here = await doubt(await Promise.all(papers.map(open)), { draft: await open(memo) });
  const flat = (t) => t.replace(/\s+/g, ' ').trim();
  const titles = [...here.draft.doubts, ...here.doubts].map((d) => flat(d.title));
  const give = async (selector, files) => {
    const { root } = await send('DOM.getDocument');
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
    await send('DOM.setFileInputFiles', { nodeId, files });
  };
  await check('papers and a memo give the same doubts as on the command line', async () => {
    await give('#files', papers);
    await give('#draft', [memo]);
    await until('The list', () =>
      run(`document.querySelectorAll('#files-list li, #draft-list li').length === ${papers.length + 1}`));
    await run('document.querySelector("#examine").click()');
    await until('The report', () => run('!document.querySelector("#results").hidden'));
    const shown = await run(`[...document.querySelectorAll('#results h3')].map((h) => h.innerText)`);
    assert.ok(titles.length > 10);
    assert.deepEqual(shown.map(flat).sort(), titles.toSorted());
  });
  await check('the report is saved as a Word file that can be read again', async () => {
    const folder = path.join(home, 'saved');
    await fs.mkdir(folder);
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: folder });
    await run(`[...document.querySelectorAll('#results button')].find((b) => b.innerText.trim() === 'Save as Word').click()`);
    const name = await until('The Word file', async () => (await fs.readdir(folder)).find((x) => x.endsWith('.docx')));
    const words = flat((await open(path.join(folder, name))).blocks.map((b) => b.text).join(' '));
    for (const title of titles) assert.ok(words.includes(title), `not in ${name}: ${title}`);
  });
  await check('nothing is wider than a small phone', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
    await sleep(300);
    const wide = await run('document.documentElement.scrollWidth');
    assert.ok(wide <= 360, `${wide} pixels`);
  });
  await check('the page asks nobody for anything', () => assert.deepEqual(seen.asked, []));
  await check('no script fails', () => assert.deepEqual(seen.errors, []));
} finally {
  await stop();
  await clean();
}
process.exitCode = failed ? 1 : 0;
