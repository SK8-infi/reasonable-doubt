import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { doubt, read, verify, KINDS, markdown, html, connect } from './index.js';
import { terminal } from './report/terminal.js';
import { VERSION } from './report/words.js';

const HELP = `Reasonable Doubt ${VERSION}
Reads documents the way a cross-examiner does. It looks for what does not fit, and proves it.

  doubt <files or folders>              examine documents (nothing leaves this computer)
  doubt <files> --draft memo.docx       also check a draft, yours or an AI's, against them
  doubt <files> --model gemini:gemini-3.5-flash-lite
                                        also ask a language model, and prove what it says
  doubt verify report.json <files>      check every proof in a report again
  doubt mcp                             serve as an MCP tool for AI assistants

  --task "..."     what the documents are used for (helps a model judge what matters)
  --out file       write a report; .html, .md or .json
  --format kind    text, md, html or json, printed to the screen
  --all            show every doubt
  --fail-on grade  exit with code 1 if there is a doubt of this grade or better: proved, if, argued

Reads ${KINDS.join(', ')}.
Models: openai:, anthropic:, gemini:, openrouter:, nvidia:, ollama: followed by a model name. Keys are read from the
usual environment variables, such as GEMINI_API_KEY. With ollama nothing leaves this computer either.`;

/** Finds the readable files in a list of files and folders. */
export async function gather(paths) {
  const files = [], skipped = [];
  const visit = async (p, given) => {
    const s = await fs.stat(p).catch(() => { throw new Error(`There is no file or folder called ${p}`); });
    if (s.isDirectory()) { for (const n of (await fs.readdir(p)).sort()) if (!n.startsWith('.') && !n.startsWith('~$') && n !== 'node_modules') await visit(path.join(p, n)); return; }
    if (!given && !KINDS.includes(path.extname(p).slice(1).toLowerCase())) { skipped.push(`${p}: not a kind of file this tool reads`); return; }
    if (s.size > 200e6) { skipped.push(`${p}: larger than 200 MB`); return; }
    try {
      const f = await read(path.basename(p), new Uint8Array(await fs.readFile(p)));
      if (files.some((x) => x.name === f.name)) f.name = p.split(path.sep).join('/'); // two files of one name in different folders
      files.push(f);
    } catch (e) { skipped.push(e.message); }
  };
  for (const p of paths) await visit(p, true);
  return { files, skipped };
}

export async function main(argv, { out = process.stdout, err = process.stderr, env = process.env } = {}) {
  let a;
  try {
    a = parseArgs({ args: argv, allowPositionals: true, options: { draft: { type: 'string' }, model: { type: 'string' }, task: { type: 'string' }, out: { type: 'string', short: 'o' }, format: { type: 'string' }, all: { type: 'boolean' }, 'fail-on': { type: 'string' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } } });
  } catch (e) { err.write(`${e.message}\n`); return 2; }
  const { values: o, positionals: [first, ...rest] } = a, say = (s) => err.write(`${s}\n`);
  if (o.version) { out.write(`${VERSION}\n`); return 0; }
  if (o.help || !first) { out.write(`${HELP}\n`); return first || o.help ? 0 : 2; }
  if (first === 'mcp') { await (await import('./mcp.js')).serve(); return 0; }
  try {
    if (first === 'verify') return await again(rest, out, say);
    const { files, skipped } = await gather([first, ...rest]);
    for (const s of skipped) say(`Skipped ${s}`);
    if (!files.length) { say('Nothing to read.'); return 2; }
    const draft = o.draft && (await gather([o.draft])).files[0];
    if (o.draft && !draft) { say(`Could not read the draft ${o.draft}.`); return 2; }
    const ask = o.model && connect(o.model, { env });
    if (ask) say(`Sending the text of ${files.length} documents to ${o.model.split(':')[0]}...`);
    const r = await doubt(files.filter((f) => f.name !== draft?.name), { draft, ask, task: o.task, onStep: ask && ((step, n, e) => say(e ? `  ${step}: ${e.message}` : `  ${step}: ${n}`)) });
    const kind = o.format ?? (o.out ? { '.html': 'html', '.htm': 'html', '.json': 'json' }[path.extname(o.out).toLowerCase()] ?? 'md' : 'text');
    const text = { json: () => JSON.stringify(r, null, 2), md: () => markdown(r), html: () => html(r, { date: new Date().toISOString().slice(0, 10) }), text: () => terminal(r, { color: !!out.isTTY && !env.NO_COLOR, width: Math.min(out.columns ?? 100, 110), all: o.all }) }[kind];
    if (!text) { say(`Unknown format ${kind}.`); return 2; }
    if (o.out) { await fs.writeFile(o.out, text()); say(`${r.doubts.length} doubts. Report written to ${o.out}`); } else out.write(`${text()}\n`);
    const rank = ['proved', 'if', 'argued'], bar = rank.indexOf(o['fail-on']);
    return bar >= 0 && [...r.doubts, ...(r.draft?.doubts ?? [])].some((d) => rank.indexOf(d.grade) <= bar) ? 1 : 0;
  } catch (e) { say(e.message); return 2; }
}

/** Anyone who has the documents can check a report without trusting the tool, the model or the person who made it. */
async function again([report, ...paths], out, say) {
  if (!report || !paths.length) { say('Use: doubt verify report.json <files>'); return 2; }
  const r = JSON.parse(await fs.readFile(report, 'utf8')), { files } = await gather(paths);
  let bad = 0;
  for (const d of [...r.doubts, ...(r.housekeeping ?? [])]) { const v = verify(d, files); if (!v.ok) bad++; out.write(`${v.ok ? 'holds ' : 'FAILS '} ${d.id}  ${d.title}${v.ok ? '' : `  (${v.why})`}\n`); }
  out.write(bad ? `${bad} of the proofs do not hold.\n` : 'Every proof holds.\n');
  return bad ? 1 : 0;
}
