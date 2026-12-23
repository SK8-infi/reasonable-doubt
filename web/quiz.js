// The doubt test: one question as a new lawyer would get it, then six passages. The passages stand in the page as data.
const DATA = JSON.parse(document.getElementById('data').textContent);
const LINK = 'https://sk8-infi.github.io/reasonable-doubt/doubt-test.html';
const main = document.getElementById('main');
const steps = document.getElementById('steps');
const hits = []; // for each passage: whether it was wrong, and whether the answer was good
let fooled = false;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** A text with the doubtful figure in one colour, and what it rests on in the other. */
function marked(s, mark, rests = []) {
  let out = esc(s);
  let n = 0;
  const ink = (part, side) => {
    if (part) out = out.replace(esc(part), () => `<mark class="t${side}" style="--n:${n++}">${esc(part)}</mark>`);
  };
  for (const part of rests) ink(part, 2);
  ink(mark, 1);
  return out;
}

/** A passage on its sheet of paper. `known` shows what is true about it: the marks, and a stamp. */
function sheet(x, known) {
  const row = ([name, amount], i) => {
    const total = i === x.rows.length - 1;
    const cell = known && x.mark ? (total ? marked(amount, x.mark) : marked(amount, '', [amount])) : esc(amount);
    return `<div class="row${total ? ' total' : ''}"><span>${esc(name)}</span><span>${cell}</span></div>`;
  };
  const text = x.rows ? x.rows.map(row).join('') : known ? marked(x.text, x.mark, x.rests) : esc(x.text);
  const stamp = x.mark ? '<b class="stamp drop">Does not fit</b>' : '<b class="stamp good">Fits</b>';
  const size = !x.rows && x.text.length < 60 ? ' short' : '';
  return `<p class="from">${esc(x.from)}</p><div class="page${size}">${text}</div>${known ? stamp : ''}`;
}
const quote = (x) => x.ai ? `<blockquote class="ai"><b>${esc(x.where)}:</b> <q>${esc(x.ai)}</q></blockquote>` : '';

/**
 * Changes what is on the screen, from its top, with a short crossing where the browser can do that. The focus goes to
 * the new heading, so that a screen reader begins there.
 */
function change(kind, what) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const all = () => {
    what();
    scrollTo({ top: 0, behavior: 'instant' });
    const heading = main.querySelector('h1');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  };
  document.documentElement.dataset.step = kind;
  if (document.startViewTransition && !calm)
    document.startViewTransition(all).ready.catch(() => {}); // it may be cut short
  else all();
}
/** Shows how far it is. */
function step(n) {
  const all = DATA.rounds.length + 1;
  steps.innerHTML = Array.from({ length: all }, (_, i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('');
  steps.setAttribute('aria-label', n < all ? `Step ${n + 1} of ${all}` : 'Done');
}
/** Asks a question about a sheet of paper, and tells `then` which of the choices was taken. */
function ask(x, say, choices, then) {
  change('ask', () => {
    main.innerHTML = `<div class="stage">
<div class="say">${say}</div>
<div class="doc">${sheet(x)}</div>
<div class="answer" aria-live="polite"><div class="choices">
${choices.map((c) => `<button type="button" class="button big">${c}</button>`).join('\n')}
</div></div>
</div>`;
    for (const [i, b] of [...main.querySelectorAll('.choices button')].entries())
      b.addEventListener('click', () => then(i));
  });
}
/** Shows what is true about the sheet, in place of the question. */
function tell(x, html, label, then) {
  change('tell', () => {
    const stage = main.querySelector('.stage');
    stage.classList.add('done');
    stage.querySelector('.say').remove();
    stage.querySelector('.doc').innerHTML = sheet(x, true);
    stage.querySelector(
      '.answer'
    ).innerHTML = `${html}<button type="button" class="button big on-to">${label}</button>`;
    stage.querySelector('.on-to').addEventListener('click', then);
  });
}

function first() {
  const { choices, right, said, sum } = DATA.first;
  step(0);
  const say = `<h1>You are the new lawyer on a bankruptcy case.</h1>
<p class="lead">Your boss calls from a taxi: “I need one figure for the court. What does the insurance cost per year?” You have this paper.</p>`;
  ask(DATA.first, say, choices, (i) => {
    fooled = i !== right;
    const looked = 'You looked. The AI lawyer did not.';
    const missed = i === said ? 'The AI lawyer said that, too.' : 'That is only one of the policies.';
    const moral = fooled
      ? 'Nobody asked you to check the sum. Nobody had asked the AI, either.'
      : 'Nobody had asked you to check the sum. You did it anyway. That is doubt.';
    const html = `<h1>${fooled ? missed : looked}</h1>
<p>The total says $7,200,000. ${fooled ? 'But the' : 'The'} seven lines above it make <b>${sum}</b>. Half a million is missing. The AI lawyer turned “approx.” into “exactly”, in a declaration that a manager signs under penalty of perjury:</p>
<blockquote class="ai"><q>Summing the annual premiums across the seven lines […] equals exactly $7,200,000 annually</q></blockquote>
<p><b>${moral}</b> What someone <em>can</em> question and what they <em>do</em> question in ordinary work are two different things. We call the distance the doubt gap.</p>
<p>From now on you are being asked. Six passages.</p>`;
    tell(DATA.first, html, 'Go on', () => round(0));
  });
}

function round(n) {
  const x = DATA.rounds[n];
  const last = n === DATA.rounds.length - 1;
  step(n + 1);
  const say = `<h1>Does this fit together?</h1><p class="lead">Passage ${n + 1} of ${DATA.rounds.length}</p>`;
  ask(x, say, ['It fits', 'Something is wrong'], (i) => {
    const good = (i === 1) === x.wrong;
    const praise = x.wrong ? 'Well spotted.' : 'Right, it fits.';
    const slip = x.wrong ? 'It does not fit.' : 'A false alarm. It fits.';
    hits.push({ wrong: x.wrong, good });
    const html = `<h1>${good ? praise : slip}</h1><p>${esc(x.why)}</p>${quote(x)}`;
    tell(x, html, last ? 'My result' : 'Next', () => (last ? result() : round(n + 1)));
  });
}

function result() {
  const errors = hits.filter((h) => h.wrong);
  const found = errors.filter((h) => h.good).length;
  const alarms = hits.filter((h) => !h.wrong && !h.good).length;
  const count = found === errors.length ? `all ${found}` : `${found} of the ${errors.length}`;
  const alarm = ['', ', with one false alarm', ', with two false alarms'][alarms];
  const paper = (yes, i) => `<i class="sheet ${yes ? 'raised' : 'repeated'}" style="--i:${i}"></i>`;
  const papers = (list, name, n) => `<div><span>${name}</span><p role="img" aria-label="${n} of ${list.length} found">${list.map(paper).join('')}</p></div>`;
  step(DATA.rounds.length + 1);
  change('ask', () => {
    main.innerHTML = `<div class="result">
<h1>You found ${count} errors${alarm}.</h1>
<div class="score">
${papers(errors.map((h) => h.good), 'You', found)}
${papers(errors.map(() => false), 'The AI lawyer', 0)}
</div>
<p class="lead">It passed on all ${errors.length} as facts. It can calculate. But you had been told to look for errors, and it had not. <b>${fooled ? 'Before you were told, you passed one on as well.' : 'You did not need to be told.'}</b></p>
<div class="after">
<button type="button" class="button big" id="copy">Copy my result</button>
<a class="button big clear" href="evidence.html">See all 143 errors</a>
<a class="button big clear" href="index.html#desk">Check a document of your own</a>
</div>
<p class="fine">To be fair: we picked passages that the AI had missed. It is IRYS, the only company we know of that has published all its finished work on this benchmark. Over 143 provable errors, that run raised 15, repeated 97 as fact and was silent on 31. IRYS's product of today does much better: tried again with 29 of them, it raised 19 instead of 5. The case files are invented. <a href="https://github.com/SK8-infi/reasonable-doubt/blob/main/research/NOTES.md">How this was tested</a></p>
</div>`;
    const begin = fooled
      ? 'An AI lawyer and I made the same mistake.'
      : 'I caught an error that an AI lawyer wrote into a sworn declaration.';
    const score = `Then I was told to look, and found ${found} of ${errors.length}. Would you have noticed?`;
    const button = document.getElementById('copy');
    button.addEventListener('click', () => copy(button, `${begin} ${score} One minute: ${LINK} #ProveItWithIRYS`));
  });
}

/** Copies the result, or shows it where the browser does not allow that. */
async function copy(button, text) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    const box = Object.assign(document.createElement('textarea'), { value: text });
    button.parentElement.after(box);
    box.select();
  }
}

first();
