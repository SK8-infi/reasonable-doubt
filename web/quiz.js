// The doubt test: one question as a new lawyer would get it, then six passages. The passages stand in the page as data.
const DATA = JSON.parse(document.getElementById('data').textContent);
const LINK = 'https://sk8-infi.github.io/reasonable-doubt/doubt-test.html';
const main = document.getElementById('main');
const hits = []; // for each passage: whether it was wrong, and whether the answer was good
let fooled = false;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const marked = (s, mark) =>
  mark && s.includes(mark) ? esc(s).replace(esc(mark), () => `<mark class="lit">${esc(mark)}</mark>`) : esc(s);

/** A passage on its sheet of paper. `lit` marks the figure in question. */
function sheet(x, lit) {
  const mark = lit && x.mark;
  const row = ([name, amount], i) => {
    const total = i === x.rows.length - 1 ? ' total' : '';
    return `<div class="row${total}"><span>${esc(name)}</span><span>${marked(amount, mark)}</span></div>`;
  };
  const text = x.rows ? x.rows.map(row).join('') : marked(x.text, mark);
  return `<p class="from">${esc(x.from)}</p><div class="page">${text}</div>`;
}
const quote = (x) => x.ai ? `<blockquote class="ai"><b>${esc(x.where)}:</b><q>${esc(x.ai)}</q></blockquote>` : '';

/** Moves the focus to a new heading, so that a screen reader begins there. */
function lookAt(heading) {
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}
/** Shows the next step, from its top. */
function draw(html) {
  main.innerHTML = html;
  scrollTo({ top: 0, behavior: 'instant' });
  lookAt(main.querySelector('h1'));
}
/** Shows the answer under the question that was just decided. */
function reveal(html) {
  const answer = main.querySelector('.answer');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  answer.innerHTML = html;
  lookAt(answer.querySelector('h2'));
  answer.scrollIntoView({ block: 'nearest', behavior: still ? 'instant' : 'smooth' });
}
/** Waits for one of the choices, and closes them all then. */
function choose(then) {
  const buttons = [...main.querySelectorAll('.choices button')];
  for (const [i, b] of buttons.entries())
    b.addEventListener('click', () => {
      for (const c of buttons) c.disabled = true;
      b.classList.add('chosen');
      then(i);
    });
}
const next = (then) => main.querySelector('.go2').addEventListener('click', then);

function first() {
  const { choices, right, said, sum } = DATA.first;
  draw(`
<h1>You are the new lawyer on a bankruptcy case.</h1>
<p class="lead">Your boss calls from a taxi: “I need one figure for the court. What does the insurance cost per year?” You have this paper.</p>
<div class="doc">${sheet(DATA.first)}</div>
<p class="lead" style="margin-top:1.3rem"><b>What do you answer?</b></p>
<div class="choices">${choices.map((c) => `<button type="button">${c}</button>`).join('')}</div>
<div class="answer" aria-live="polite"></div>`);
  choose((i) => {
    fooled = i !== right;
    main.querySelector('.doc').innerHTML = sheet(DATA.first, true);
    const looked = 'You looked. The AI lawyer did not.';
    const missed = i === said ? 'The AI lawyer said that, too.' : 'That is only one of the policies.';
    const moral = fooled
      ? 'Nobody asked you to check the sum. Nobody had asked the AI, either.'
      : 'Nobody had asked you to check the sum. You did it anyway. That is doubt.';
    reveal(`
<h2>${fooled ? missed : looked}</h2>
<p>The total says $7,200,000. ${fooled ? 'But the' : 'The'} seven lines above it make <b>${sum}</b>. Half a million is missing. The AI lawyer turned “approx.” into “exactly”, in a declaration that a manager signs under penalty of perjury:</p>
<blockquote class="ai" style="margin-top:.8rem"><q>Summing the annual premiums across the seven lines […] equals exactly $7,200,000 annually</q></blockquote>
<p class="gapline">${moral}</p>
<p>What someone <em>can</em> question and what they <em>do</em> question in ordinary work are two different things. We call the distance the doubt gap. Now you are being asked: does it fit together? Six passages.</p>
<button type="button" class="go2">Go on</button>`);
    next(() => round(0));
  });
}

function round(n) {
  const x = DATA.rounds[n];
  const last = n === DATA.rounds.length - 1;
  const steps = DATA.rounds.map((_, i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('');
  draw(`
<div class="steps" role="img" aria-label="Passage ${n + 1} of ${DATA.rounds.length}">${steps}</div>
<h1>Does this fit together?</h1>
<div class="doc">${sheet(x)}</div>
<div class="choices"><button type="button">It fits</button><button type="button">Something is wrong</button></div>
<div class="answer" aria-live="polite"></div>`);
  choose((i) => {
    const good = (i === 1) === x.wrong;
    const praise = x.wrong ? 'Well spotted.' : 'Right, it fits.';
    const slip = x.wrong ? 'It does not fit.' : 'A false alarm. It fits.';
    hits.push({ wrong: x.wrong, good });
    main.querySelector('.doc').innerHTML = sheet(x, x.wrong);
    reveal(`
<h2>${good ? praise : slip}</h2>
<p>${esc(x.why)}</p>
${quote(x)}
<button type="button" class="go2">${last ? 'My result' : 'Next'}</button>`);
    next(() => (last ? result() : round(n + 1)));
  });
}

function result() {
  const errors = hits.filter((h) => h.wrong);
  const found = errors.filter((h) => h.good).length;
  const alarms = hits.filter((h) => !h.wrong && !h.good).length;
  const count = found === errors.length ? `all ${found}` : `${found} of the ${errors.length}`;
  const alarm = ['', ', with one false alarm', ', with two false alarms'][alarms];
  const dot = (yes) => `<i class="${yes ? 'yes' : ''}">${yes ? '✓' : '–'}</i>`;
  const dots = (list) => `<span class="dots">${list.map(dot).join('')}</span>`;
  draw(`
<h1>You found ${count} errors${alarm}.</h1>
<div class="score">
<div><span>You</span>${dots(errors.map((h) => h.good))}</div>
<div><span>The AI lawyer</span>${dots(errors.map(() => false))}</div>
</div>
<p class="lead">It passed on all ${errors.length} as facts. It can calculate. But you had been told to look for errors, and it had not. <b>${fooled ? 'Before you were told, you passed one on as well.' : 'You did not need to be told.'}</b></p>
<div class="after">
<button type="button" class="go2">Copy my result</button>
<a href="evidence.html">See all 143 errors</a>
<a href="index.html">Check a document of your own</a>
</div>
<p class="fine">To be fair: we picked passages that the AI had missed. It is IRYS, the only company we know of that has published all its finished work on this benchmark. Over 143 provable errors, that run raised 15, repeated 97 as fact and was silent on 31. IRYS's product of today does much better: tried again with 29 of them, it raised 19 instead of 5. The case files are invented. <a href="https://github.com/SK8-infi/reasonable-doubt/blob/main/research/NOTES.md">How this was tested</a></p>`);
  const begin = fooled
    ? 'An AI lawyer and I made the same mistake.'
    : 'I caught an error that an AI lawyer wrote into a sworn declaration.';
  const score = `Then I was told to look, and found ${found} of ${errors.length}. Would you have noticed?`;
  const button = main.querySelector('.go2');
  button.addEventListener('click', () => copy(button, `${begin} ${score} One minute: ${LINK} #ProveItWithIRYS`));
}

/** Copies the result, or shows it where the browser does not allow that. */
async function copy(button, text) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    const box = document.createElement('textarea');
    box.value = text;
    box.style.cssText = 'width:100%;min-height:7rem;margin-top:1rem;font:inherit';
    button.parentElement.after(box);
    box.select();
  }
}

first();
