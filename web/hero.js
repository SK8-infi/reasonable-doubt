// The first screen: a line of a real contract in poster size. It can be changed, and it is checked again with every
// key.
import { doubt, fromText } from '../src/index.js';
import { esc } from '../src/report/html.js';
import { covered } from '../src/report/words.js';
import { inked, marksOf } from './marks.js';
import { PHRASES } from './samples.js';

const $ = (id) => document.getElementById(id);
const clause = $('clause');
const ink = $('ink');
const HOLD = 6500; // how long an example stays, in milliseconds
const LARGEST = 15; // the letters, in rem
const SMALLEST = 1.05;
const LINE = 1.02; // the height of a line and the space between the letters, in em, as in home.css
const TRACK = -0.035;
const SIGNS = {
  doubt: '<path pathLength="1" d="M17 41C15 12 70-3 80 30c7 27-33 34-34 63"/><path pathLength="1" d="M45 124l1 1"/>',
  fine: '<path pathLength="1" d="M8 78c11 9 20 21 26 34C47 75 68 36 98 10"/>'
};
const PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z"/></svg>';
const PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const pen = document.createElement('canvas').getContext('2d');
/** The widths of all words at a size of 100 pixels, line by line. They grow with the size, so once is enough. */
function measured(text) {
  pen.font = `400 100px ${getComputedStyle(ink).fontFamily}`;
  const width = (word) => pen.measureText(word).width + TRACK * 100 * word.length;
  return text.split('\n').map((line) => line.split(' ').map(width));
}
/** How many lines the words take in a column that is so many pixels wide at their size. */
function count(paragraphs, column, space) {
  let lines = 0;
  for (const words of paragraphs) {
    let at = 0;
    lines++;
    for (const [i, word] of words.entries()) {
      if (word > column) return Infinity;
      if (i && at + space + word > column) {
        lines++;
        at = word;
      } else at += (i ? space : 0) + word;
    }
  }
  return lines;
}
/** Sets the text as large as the space allows. */
function fit() {
  const { clientHeight, clientWidth } = $('write');
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const text = clause.value.trimEnd() || ' ';
  const paragraphs = measured(text);
  const space = pen.measureText(' ').width + TRACK * 100;
  /** The largest size at which the text takes no more than so many lines. */
  const largest = (most) => {
    let low = SMALLEST * rem;
    let high = Math.min(LARGEST * rem, clientHeight);
    for (let i = 0; i < 12; i++) {
      const size = (low + high) / 2;
      const lines = count(paragraphs, (clientWidth / size) * 99.5, space);
      if (lines <= most && lines * LINE * size <= clientHeight) low = size;
      else high = size;
    }
    return low;
  };
  // A few lines more give larger letters, but ugly breaks. So a short text keeps to its own lines where it can.
  const own = paragraphs.length;
  const best = largest(99);
  const calmer = text.length < 90 ? [own, own + 1, own + 2, own + 3].map(largest) : [];
  const size = calmer.find((s) => s > 0.8 * best) ?? best;
  $('write').style.setProperty('--fs', `${size.toFixed(1)}px`);
  sign();
}
/** Puts the sign in the margin beside the first line with a doubt. */
function sign() {
  const mark = ink.querySelector('mark');
  const size = parseFloat($('write').style.getPropertyValue('--fs'));
  const height = Math.max(34, Math.min(size * 0.82, 128));
  $('sign').style.height = `${height}px`;
  $('sign').style.top = `${(mark ? mark.offsetTop : 0) + size * 0.92 - height}px`;
}

const EXAMPLE = 'Friday is three business days before Monday.';
/** The note beside a text. A tick is only given for what was really checked. */
function note(text, [first, ...more], fine) {
  if (first)
    return `<b>${esc(first.title)}.</b><p>${esc((first.ask ?? '').replace(/ Many courts.*/, ''))}</p>${more.length ? `<p>And ${more.length} more.</p>` : ''}`;
  if (!text.trim()) return '<b>Type or paste a clause.</b><p>It is checked as you type.</p>';
  if (fine.length) return `<b>No contradiction here.</b><p>Checked and in order: ${esc(fine.join(', '))}.</p>`;
  return `<b>Nothing to check here yet.</b><p>It counts sums, shares, dates and deadlines again, and compares words with digits. For example: <button type="button" class="link">${EXAMPLE}</button></p>`;
}

let shown = 0; // the example on the screen, or -1 for a text of the reader's own
async function check(fresh) {
  const text = clause.value;
  const r = await doubt([fromText('clause', text)]);
  if (text !== clause.value) return;
  const found = [...r.doubts, ...r.housekeeping];
  ink.innerHTML = `${inked(text, marksOf(text, found))}\n`;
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
}

let timer;
function turn(on) {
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
    turn(on);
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
  if ($('slip').classList.contains('turning')) turn(false);
  else show(shown < 0 ? 0 : shown, true);
});
$('margin').addEventListener('click', (e) => {
  if (!e.target.closest('button')) return;
  clause.value = EXAMPLE;
  clause.dispatchEvent(new Event('input'));
});
clause.addEventListener('focus', () => turn(false));
clause.addEventListener('input', () => {
  if (shown >= 0) turn(false);
  shown = -1;
  for (const b of $('pips').children) b.removeAttribute('aria-current');
  check();
});
new ResizeObserver(fit).observe($('write'));
// the first example stands in the page with its marks, see test/page.test.js
clause.value = PHRASES[0].text;
$('pips').children[0].setAttribute('aria-current', '');
turn(!calm.matches);

// The next section is pushed over the pad. The bar belongs to the pad until then, and the pad stays until its own end.
const stick = () => $('top').style.setProperty('--stick', `${Math.min(0, innerHeight - $('top').offsetHeight)}px`);
new ResizeObserver(stick).observe($('top'));
addEventListener('resize', stick);
// Everything below the bar counts as seen, so that a jump down the page is noticed as well.
new IntersectionObserver(
  ([e]) => {
    $('bar').classList.toggle('away', !e.isIntersecting);
    if (!e.isIntersecting && $('slip').classList.contains('turning')) turn(false);
  },
  { rootMargin: '-76px 0px 99999px' }
).observe($('edge'));
