import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { doubt, read, verify, KINDS, markdown, html, today, docx, connect } from './index.js';
import { terminal } from './report/terminal.js';
import { VERSION, isReport, many } from './report/words.js';

const HELP = `Reasonable Doubt ${VERSION}
Reads documents the way a cross-examiner does. It looks for what does not fit, and proves it.

  doubt <files or folders>              examine documents (nothing leaves this computer)
  doubt <files> --draft memo.docx       also check a draft, yours or an AI's, against them
  doubt <files> --model gemini:gemini-3.5-flash-lite
                                        also ask a language model, and prove what it says
  doubt verify report.json <files>      check every proof in a report again
  doubt mcp                             serve as an MCP tool for AI assistants

  --task "..."     what the documents are used for (helps a model judge what matters)
  --out file       write a report; .docx, .html, .md, .txt or .json
  --format kind    text, md, html or json, printed to the screen
  --all            show every doubt
  --fail-on grade  exit with code 1 if there is a doubt of this grade or better: proved, if, argued
                   (with --draft: if the draft made such a slip or repeats such a doubt as fact)

Reads ${KINDS.join(', ')}.
Models: openai:, anthropic:, gemini:, openrouter:, nvidia:, ollama: followed by a model name. Keys are read from the
usual environment variables, such as GEMINI_API_KEY. With ollama nothing leaves this computer either.`;

const ENDINGS = { '.txt': 'text', '.md': 'md', '.html': 'html', '.htm': 'html', '.json': 'json', '.docx': 'docx' };
const RANK = ['proved', 'if', 'argued'];

/** Finds the readable files in a list of files and folders. */
export async function gather(paths) {
  const files = [];
  const skipped = [];
  const visit = async (p, given) => {
    const s = await fs.stat(p).catch(() => {
      throw new Error(`There is no file or folder called ${p}`);
    });
    if (s.isDirectory()) {
      for (const n of (await fs.readdir(p)).sort())
        if (!n.startsWith('.') && !n.startsWith('~$') && n !== 'node_modules') await visit(path.join(p, n));
      return;
    }
    if (!given && !KINDS.includes(path.extname(p).slice(1).toLowerCase())) {
      skipped.push(`${p}: not a kind of file this tool reads`);
      return;
    }
    if (s.size > 200e6) {
      skipped.push(`${p}: larger than 200 MB`);
      return;
    }
    try {
      const f = await read(path.basename(p), new Uint8Array(await fs.readFile(p)));
      if (!given && isReport(f)) {
        skipped.push(`${p}: a report of this tool`);
        return;
      }
      // two files of one name in different folders
      if (files.some((x) => x.name === f.name)) f.name = p.split(path.sep).join('/');
      files.push(f);
    } catch (e) {
      skipped.push(e.message);
    }
  };
  for (const p of paths) await visit(p, true);
  return { files, skipped };
}

export async function main(argv, { out = process.stdout, err = process.stderr, env = process.env } = {}) {
  let a;
  try {
    a = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        draft: { type: 'string' },
        model: { type: 'string' },
        task: { type: 'string' },
        out: { type: 'string', short: 'o' },
        format: { type: 'string' },
        all: { type: 'boolean' },
        'fail-on': { type: 'string' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' }
      }
    });
  } catch (e) {
    err.write(`${e.message}\n`);
    return 2;
  }
  const { values: o, positionals: [first, ...rest] } = a;
  const say = (s) => err.write(`${s}\n`);
  if (o.version) {
    out.write(`${VERSION}\n`);
    return 0;
  }
  if (o.help || !first) {
    out.write(`${HELP}\n`);
    return first || o.help ? 0 : 2;
  }
  if (first === 'mcp') {
    await (await import('./mcp.js')).serve();
    return 0;
  }
  try {
    if (first === 'verify') return await again(rest, out, say);
    // Wrong options are refused before anything is read, or sent to a model. A check that quietly does nothing is worse
    // than none.
    const kind = o.format ?? (o.out ? ENDINGS[path.extname(o.out).toLowerCase()] : 'text');
    if (!kind) {
      say('A report is written as .docx, .html, .md, .txt or .json. Give the file one of these endings.');
      return 2;
    }
    if (!Object.values(ENDINGS).includes(kind)) {
      say(`There is no format called ${kind}. Choose text, md, html or json.`);
      return 2;
    }
    if (kind === 'docx' && !o.out) {
      say('A Word report needs a file: --out report.docx');
      return 2;
    }
    if (o.out && !(await fs.stat(path.dirname(path.resolve(o.out))).catch(() => null))?.isDirectory()) {
      say(`There is no folder called ${path.dirname(o.out)}`);
      return 2;
    }
    if (o['fail-on'] !== undefined && !RANK.includes(o['fail-on'])) {
      say(`--fail-on takes one of these grades: ${RANK.join(', ')}`);
      return 2;
    }
    const { files, skipped } = await gather([first, ...rest]);
    for (const s of skipped) say(`Skipped ${s}`);
    if (!files.length) {
      say('Nothing to read.');
      return 2;
    }
    const own = o.draft && await gather([o.draft]);
    const draft = own?.files[0];
    if (own && own.files.length !== 1) {
      say(
        draft
          ? 'The draft has to be one file, not a folder.'
          : `The draft could not be read. ${own.skipped[0] ?? ''}`.trim()
      );
      return 2;
    }
    const papers = files.filter((f) => f.name !== draft?.name);
    if (!papers.length) {
      say(`${draft.name} is the only document. Name the papers that the draft is based on as well.`);
      return 2;
    }
    const ask = o.model && connect(o.model, { env });
    if (ask) say(`Sending the text of ${many(papers.length, 'document')} to ${o.model.split(':')[0]}...`);
    const told = new Set();
    const onStep = (step, n, e) => {
      if (!e) say(`  ${step}: ${n}`);
      else if (!e.shut && !told.has(e.message)) {
        told.add(e.message);
        say(`  ${step}: ${e.message}`);
      }
    };
    const r = await doubt(papers, { draft, ask, task: o.task, onStep: ask && onStep });
    const text = {
      json: () => JSON.stringify(r, null, 2),
      md: () => markdown(r),
      docx: () => docx(r),
      html: () => html(r, { date: today() }),
      text: () =>
        terminal(r, {
          color: !o.out && !!out.isTTY && !env.NO_COLOR,
          width: Math.min(out.columns ?? 100, 110),
          all: o.all || !!o.out
        })
    }[kind];
    if (o.out) {
      await fs.writeFile(o.out, text());
      say(`${many(r.doubts.length, 'doubt')}. Report written to ${o.out}`);
    } else out.write(`${text()}\n`);
    const bar = RANK.indexOf(o['fail-on']);
    // A draft cannot repair the papers. It fails for its own slips and for what it repeats as fact, and passes when it
    // raises the doubts.
    const grade = new Map(r.doubts.map((d) => [d.id, d.grade]));
    const counts = r.draft
      ? [
          ...r.draft.doubts.map((d) => d.grade),
          ...r.draft.follow.filter((f) => f.verdict === 'repeated').map((f) => grade.get(f.id))
        ]
      : [...grade.values()];
    return bar >= 0 && counts.some((g) => RANK.indexOf(g) <= bar) ? 1 : 0;
  } catch (e) {
    say(e.message);
    return 2;
  }
}

/** Anyone who has the documents can check a report without trusting the tool, the model or the person who made it. */
async function again([report, ...paths], out, say) {
  if (!report || !paths.length) {
    say('Use: doubt verify report.json <files>');
    return 2;
  }
  const text = await fs.readFile(report, 'utf8').catch(() => null);
  if (text === null) {
    say(`There is no file called ${report}`);
    return 2;
  }
  const r = await Promise.resolve(text).then(JSON.parse).catch(() => null);
  const { files, skipped } = await gather(paths);
  if (!Array.isArray(r?.doubts)) {
    say(`${report} is not a report of this tool. Write one with --out report.json`);
    return 2;
  }
  for (const s of skipped) say(`Skipped ${s}`);
  const own = r.draft?.doubts ?? [];
  const given = files.some((f) => f.name === r.draft?.name);
  let bad = 0;
  for (const d of [...(given ? own : []), ...r.doubts, ...(r.housekeeping ?? [])]) {
    const v = verify(d, files);
    if (!v.ok) bad++;
    out.write(`${v.ok ? 'holds ' : 'FAILS '} ${d.id}  ${d.title}${v.ok ? '' : `  (${v.why})`}\n`);
  }
  if (own.length && !given) {
    const them = own.length === 1 ? 'it' : 'them';
    out.write(`Not checked: ${many(own.length, 'slip')} in the draft. Give ${r.draft.name} as well to check ${them}.\n`);
  }
  out.write(bad ? `${many(bad, 'proof does', 'proofs do')} not hold.\n` : 'Every proof holds.\n');
  return bad ? 1 : 0;
}
