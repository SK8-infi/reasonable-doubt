// The first screen: a line of a real contract in poster size. It can be changed, and it is checked again with every
// key.
import { doubt, fromText } from '../src/index.js';
import { esc } from '../src/report/html.js';
import { covered } from '../src/report/words.js';
import { inked, marksOf } from './marks.js';
import { fit, turn } from './pad.js';
import { PHRASES } from './samples.js';

const $ = (id) => document.getElementById(id);
const clause = $('clause');
const ink = $('ink');
const HOLD = 6500; // how long an example stays, in milliseconds
const SIGNS = {
  doubt: '<path pathLength="1" d="M17 41C15 12 70-3 80 30c7 27-33 34-34 63"/><path pathLength="1" d="M45 124l1 1"/>',
  fine: '<path pathLength="1" d="M8 78c11 9 20 21 26 34C47 75 68 36 98 10"/>'
};
const PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z"/></svg>';
const PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const EXAMPLE = 'Friday is three business days before Monday.';
/** The note beside a text. A tick is only given for what was really checked. */
function note(text, [first, ...more], fine) {
  const all = '<button type="button" class="link" data-report>See the full report</button>';
  if (first)
    return [
      `<b>${esc(first.title)}.</b>`,
      `<p>${esc((first.ask ?? '').replace(/ The answer can depend.*/, ''))}</p>`,
      more.length ? `<p>And ${more.length} more. ${all}</p>` : ''
    ].join('');
  if (!text.trim()) return '<b>Type or paste a clause.</b><p>It is checked as you type.</p>';
  if (fine.length) return `<b>No contradiction here.</b><p>Checked and in order: ${esc(fine.join(', '))}.</p>`;
  return `<b>Nothing to check here yet.</b><p>It counts sums, shares, dates and deadlines again, and compares words with digits. For example: <button type="button" class="link">${EXAMPLE}</button></p>`;
}

let shown = 0; // the example on the screen, or -1 for a text of the reader's own
async function check(fresh, open) {
  const text = clause.value;
  const r = await doubt([fromText('clause', text)]);
  if (text !== clause.value) return;
  const found = [...r.doubts, ...r.housekeeping];
  // the figure that the note is about: the total of a table, for example, and not one of its rows
  const [lead] = marksOf(text, found.slice(0, 1)).find(([, , side]) => side === 1) ?? [];
  ink.innerHTML = `${inked(text, marksOf(text, found), lead)}\n`;
  ink.classList.toggle('fresh', !!fresh);
  ink.classList.remove('begin');
  const { fine } = covered(r);
  const state = !text.trim() ? '' : found.length ? 'doubt' : fine.length ? 'fine' : '';
  if ($('sign').dataset.is !== state || fresh) {
    $('sign').innerHTML = SIGNS[state] ?? '';
    $('sign').dataset.is = state;
  }
  const { from, url } = PHRASES[shown] ?? {};
  $('margin').innerHTML =
    note(text, found, fine) +
    (
      from
        ? `<p class="from"><a href="${esc(url)}">${esc(from)}</a>, filed with the SEC. Change it, the text is live.</p>`
        : ''
    );
  fit();
  if (open) turn();
}

let timer;
function play(on) {
  clearTimeout(timer);
  $('slip').classList.toggle('turning', on);
  $('hold').innerHTML = on ? PAUSE : PLAY;
  $('hold').setAttribute('aria-label', on ? 'Pause the examples' : 'Play the examples');
  $('margin').setAttribute('aria-live', on ? 'off' : 'polite'); // examples that turn by themselves are not read aloud
  if (on) timer = setTimeout(() => show((shown + 1) % PHRASES.length, true), HOLD);
}
function show(n, on = false) {
  ink.classList.add('leaving');
  setTimeout(() => {
    shown = n;
    clause.value = PHRASES[n].text;
    ink.classList.remove('leaving');
    for (const [i, b] of [...$('pips').children].entries()) b.toggleAttribute('aria-current', i === n);
    check(true);
    play(on);
  }, calm.matches ? 0 : 200);
}
$('slip').style.setProperty('--hold', `${HOLD}ms`);
$('pips').innerHTML = PHRASES
  .map((p, i) => `<button type="button" aria-label="Example ${i + 1}: ${esc(p.text)}"><i></i></button>`)
  .join('');
$('pips').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) show([...$('pips').children].indexOf(b));
});
$('hold').addEventListener('click', () => {
  if ($('slip').classList.contains('turning')) play(false);
  else show(shown < 0 ? 0 : shown, true);
});
$('margin').addEventListener('click', async (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  if ('report' in button.dataset) return (await import('./desk.js')).open({ files: [['Your text.txt', clause.value]] });
  clause.value = EXAMPLE;
  clause.dispatchEvent(new Event('input'));
});
clause.addEventListener('focus', () => play(false));
let own = false; // whether the reader has just put in a whole text of their own
clause.addEventListener('paste', () => {
  if (shown >= 0) clause.select(); // an example makes room for it
  own = clause.selectionEnd - clause.selectionStart === clause.value.length;
});
clause.addEventListener('input', () => {
  if (shown >= 0) play(false);
  shown = -1;
  for (const b of $('pips').children) b.removeAttribute('aria-current');
  check(false, own);
  own = false;
});
// the first example stands in the page with its marks, see test/page.test.js
clause.value = PHRASES[0].text;
$('pips').children[0].setAttribute('aria-current', '');
play(!calm.matches);

// The next section is pushed over the pad. The bar belongs to the pad until then, and the pad stays until its own end.
const stick = () => $('top').style.setProperty('--stick', `${Math.min(0, innerHeight - $('top').offsetHeight)}px`);
new ResizeObserver(stick).observe($('top'));
addEventListener('resize', stick);
// Everything below the bar counts as seen, so that a jump down the page is noticed as well.
new IntersectionObserver(
  ([e]) => {
    $('bar').classList.toggle('away', !e.isIntersecting);
    if (!e.isIntersecting && $('slip').classList.contains('turning')) play(false);
  },
  { rootMargin: '-76px 0px 99999px' }
).observe($('edge'));
