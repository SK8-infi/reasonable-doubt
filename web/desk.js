// The documents of the reader: files in, examination, report.
import { doubt, read, fromText, html, docx, connect, KINDS } from '../src/index.js';
import { opening, partsOf, today, esc, CARDS } from '../src/report/html.js';
import { GRADES, isReport, many, questions, split } from '../src/report/words.js';
import { SAMPLES } from './samples.js';

const $ = (id) => document.getElementById(id);
document.head.append(Object.assign(document.createElement('style'), { textContent: CARDS }));

// ---- The documents.
const desk = { files: [], draft: [] };
const say = (text, bad) => {
  $('status').textContent = text;
  $('status').classList.toggle('bad', !!bad);
};
async function add(into, list) {
  const problems = [];
  for (const f of list) {
    if (/^[.~]/.test(f.name)) continue;
    try {
      const doc = await read(f.name, new Uint8Array(await f.arrayBuffer()));
      if (into === 'files' && isReport(doc)) {
        problems.push(`${f.name} is a report of this tool and was left out`);
        continue;
      }
      if (into === 'draft') desk.draft = [doc];
      else {
        const same = desk.files.findIndex((x) => x.name === doc.name);
        if (same >= 0) desk.files[same] = doc;
        else desk.files.push(doc);
      }
    } catch (e) {
      problems.push(e.message);
    }
  }
  show(problems);
}
function show(problems = []) {
  for (const into of ['files', 'draft']) {
    const entry = ({ name }, i) => {
      const remove = `class="link" data-remove="${into}:${i}" aria-label="Remove ${esc(name)}"`;
      return `<li><span>${esc(name)}</span><button type="button" ${remove}>Remove</button></li>`;
    };
    $(`${into}-list`).innerHTML = desk[into].map(entry).join('');
  }
  $('examine').disabled = !desk.files.length;
  say(problems.join('. '), problems.length > 0);
}
for (const into of ['files', 'draft']) {
  const input = $(into);
  const take = () => {
    add(into, [...input.files]);
    input.value = '';
  };
  input.addEventListener('change', take);
  if (input.files.length) take(); // chosen before this module was there
}
/** Folders that are dropped come as a tree. Some programs, such as mail clients, hand over plain files instead. */
async function dropped({ items, files }) {
  const plain = [...files];
  const out = [];
  const walk = async (e) => {
    if (e.isFile) out.push(await new Promise((y, n) => e.file(y, n)));
    else if (e.isDirectory) {
      const r = e.createReader();
      for (;;) {
        const part = await new Promise((y, n) => r.readEntries(y, n));
        if (!part.length) break;
        for (const x of part) await walk(x);
      }
    }
  };
  for (const e of [...items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean)) await walk(e);
  if (!out.length) return plain;
  return out.filter((f) => KINDS.includes(f.name.split('.').pop().toLowerCase()) || out.length === 1);
}
for (const tray of document.querySelectorAll('.tray')) {
  tray.addEventListener('dragover', (e) => {
    e.preventDefault();
    tray.classList.add('over');
  });
  tray.addEventListener('dragleave', (e) => {
    if (!tray.contains(e.relatedTarget)) tray.classList.remove('over');
  });
  tray.addEventListener('drop', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    tray.classList.remove('over');
    add(tray.dataset.into, await dropped(e.dataTransfer));
  });
}
addEventListener('dragover', (e) => e.preventDefault());
// anywhere else on the page
addEventListener('drop', async (e) => {
  e.preventDefault();
  add('files', await dropped(e.dataTransfer));
  $('desk').scrollIntoView();
});
$('paste').addEventListener('click', () => {
  $('pasted').hidden = !$('pasted').hidden;
  if (!$('pasted').hidden) $('pasted').focus();
});
$('pasted').addEventListener('input', () => {
  desk.draft = $('pasted').value.trim() ? [fromText('Pasted draft', $('pasted').value)] : [];
  show();
});
document.addEventListener('click', (e) => {
  const gone = e.target.closest('[data-remove]');
  const sample = e.target.closest('[data-sample]');
  if (gone) {
    const [into, i] = gone.dataset.remove.split(':');
    desk[into].splice(+i, 1);
    if (into === 'draft') $('pasted').value = '';
    show();
  }
  if (sample) open(SAMPLES[sample.dataset.sample]);
});
/** Puts some papers on the desk, instead of those that lie there, and examines them. */
export async function open(s) {
  const file = ([name, text]) => new File([text], name);
  Object.assign(desk, { files: [], draft: [] });
  await add('files', s.files.map(file));
  if (s.draft) await add('draft', [file(s.draft)]);
  examine();
}

// ---- The language model, if one is wanted.
const MODELS = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-5.5',
  anthropic: 'claude-sonnet-5-6',
  openrouter: 'qwen/qwen4-35b-a3b',
  ollama: 'gpt-oss:20b'
};
function provider() {
  const p = $('provider').value;
  const local = p === 'ollama';
  $('modelname').value = MODELS[p];
  $('keyfield').hidden = local;
  // a page opened from a file has no address of its own
  const origin = location.origin === 'null' ? '*' : location.origin;
  $('where').textContent = local
    ? 'The text goes to Ollama on this computer and nowhere else. ' +
        `Ollama has to let this page in: start it with OLLAMA_ORIGINS=${origin}.`
    : `The text of the documents is sent to ${$('provider').selectedOptions[0].text}. ` +
        'The key stays in this tab and is gone when you close it.';
}
$('provider').addEventListener('change', provider);
provider();
function model() {
  if (!$('model').open || ($('provider').value !== 'ollama' && !$('key').value.trim())) return undefined;
  return connect(`${$('provider').value}:${$('modelname').value.trim()}`, { key: $('key').value.trim() || undefined });
}

// ---- The examination and its report.
let result = null;
async function examine() {
  const papers = desk.files.filter((f) => f.name !== desk.draft[0]?.name);
  if (!papers.length)
    return say(
      desk.files.length ? 'The draft is the only document. Add the papers it is based on.' : 'Add a document first.',
      true
    );
  $('examine').disabled = true;
  try {
    const ask = model();
    let steps = 0;
    say(ask ? 'The model is reading...' : 'Reading...');
    await new Promise((y) => setTimeout(y, 20)); // lets the page show the line above
    const t = performance.now();
    result = await doubt(papers, {
      draft: desk.draft[0],
      ask,
      task: $('task').value,
      onStep: (step, n, e) =>
        say(e ? `The model did not answer: ${e.message}` : `The model is reading... ${many(++steps, 'part')} done`, !!e)
    });
    const seconds = ((performance.now() - t) / 1000).toFixed(ask ? 0 : 2);
    const without = $('model').open && !ask ? ' No language model was asked, because there is no key.' : '';
    say(`Done in ${seconds} seconds.${without}`);
    report();
  } catch (e) {
    say(e.message, true);
  }
  $('examine').disabled = false;
}
$('examine').addEventListener('click', examine);

/** The list of all doubts beside the report, with a link to each. */
function docket(r) {
  const { firm, loose } = split(r.doubts);
  const entry = (x, i) => {
    const link = `<a href="#${x.id}"><b>${i + 1}</b><span>${esc(x.title)}</span></a>`;
    return `<li data-grade="${x.grade}">${link}</li>`;
  };
  const part = (title, list, from = 0) => {
    const entries = list.map((x, i) => entry(x, from + i));
    return `<li class="head">${title}</li>${entries.join('')}`;
  };
  return [
    r.draft ? part('The draft', r.draft.doubts) : '',
    part(many(firm.length, 'doubt'), firm),
    loose.length ? part('Worth a look', loose, firm.length) : ''
  ].join('');
}
/** Buttons that show the doubts of one grade only. */
function chips(r) {
  const count = (g) => r.doubts.filter((x) => x.grade === g).length;
  const grades = Object.keys(GRADES).filter(count);
  if (grades.length < 2) return '';
  const chip = (g, label, n) => {
    const state = `data-show="${g}" aria-pressed="${g === 'all'}"`;
    return `<button type="button" class="chip" ${state}>${label} ${n}</button>`;
  };
  const all = [chip('all', 'All', r.doubts.length), ...grades.map((g) => chip(g, GRADES[g].label, count(g)))];
  return `<div class="chips" role="group" aria-label="Show">${all.join('')}</div>`;
}
/** The advice to hand the report on. It is the best use of it, see research/live. */
const HAND = `<div class="hand">
<p><b>Working with an AI on these papers?</b> Put this report with them as a Word file. In our test, IRYS then settled all ten errors it had passed over.</p>
<button type="button" class="button slim" data-save="docx">Save as Word</button>
</div>`;
function report() {
  const box = $('results');
  const save = (kind, label) => `<button type="button" class="link" data-save="${kind}">${label}</button>`;
  box.innerHTML = `${opening(result)}
${result.doubts.length ? HAND : ''}
<div class="bar">
${chips(result)}
<div class="save">
${save('questions', 'Copy the questions')}
${save('html', 'Save as a page')}
${save('json', 'Save the proofs')}
</div>
</div>
<div class="split">
<ol class="docket">${docket(result)}</ol>
<div>${partsOf(result)}</div>
</div>`;
  box.hidden = false;
  box.focus({ preventScroll: true }); // the next key goes on from here
  box.scrollIntoView({ block: 'start' });
}
const KINDS_OF_REPORT = {
  json: ['application/json', () => JSON.stringify(result, null, 2)],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', () => docx(result)],
  html: ['text/html', () => html(result, { date: today() })]
};
/** Hands the report to the browser as a file. */
function download(kind) {
  const [type, content] = KINDS_OF_REPORT[kind];
  const href = URL.createObjectURL(new Blob([content()], { type }));
  Object.assign(document.createElement('a'), { href, download: `reasonable-doubt.${kind}` }).click();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}
$('results').addEventListener('click', async (e) => {
  const chip = e.target.closest('[data-show]');
  const save = e.target.closest('[data-save]');
  const cite = e.target.closest('figcaption');
  if (chip) {
    for (const c of $('results').querySelectorAll('.chip')) c.setAttribute('aria-pressed', c === chip);
    for (const x of $('results').querySelectorAll('[data-grade]'))
      x.hidden = chip.dataset.show !== 'all' && x.dataset.grade !== chip.dataset.show;
  }
  if (save?.dataset.save === 'questions') {
    await navigator.clipboard.writeText(questions(result.doubts).join('\n\n'));
    save.textContent = 'Copied';
    setTimeout(() => {
      save.textContent = 'Copy the questions';
    }, 1800);
  } else if (save) download(save.dataset.save);
  if (cite) page(cite.dataset.file, cite.dataset.at);
});
/** Shows a passage where it stands in its document. */
function page(name, at) {
  const f = [...desk.files, ...desk.draft].find((x) => x.name === name);
  const i = f?.blocks.findIndex((b) => b.at === at) ?? -1;
  if (i < 0) return;
  const from = Math.max(0, i - 40);
  $('viewer-name').textContent = name;
  const line = (b, k) => {
    const here = from + k === i ? ' class="here"' : '';
    return `<p${here}><small>${esc(b.at)}</small><span>${esc(b.text)}</span></p>`;
  };
  $('viewer-text').innerHTML = f.blocks.slice(from, i + 40).map(line).join('');
  $('viewer').showModal();
  $('viewer-text').querySelector('.here').scrollIntoView({ block: 'center' });
}
