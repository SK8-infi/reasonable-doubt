// The wall: a sheet of paper for every error of the sealed tests, in the colour of what became of it.
import { esc } from '../src/report/html.js';
import { CASES } from './data.js';

const $ = (id) => document.getElementById(id);
const wall = $('wall');
const LOOKS = ['raised', 'repeated', 'silent'];
const SAID = ['Raised with the reader.', 'Repeated as fact.', 'Passed over in silence.'];
const HINT = $('told').textContent;

wall.innerHTML = CASES
  .map(
    ([id, o], i) => `<a class="sheet ${LOOKS[o]}" href="evidence.html#e${id}" tabindex="-1" data-i="${i}" style="--i:${i}"></a>`
  )
  .join('');

wall.addEventListener('pointerover', (e) => {
  const sheet = e.target.closest('a');
  if (!sheet) return;
  const [, o, title] = CASES[sheet.dataset.i];
  $('told').innerHTML = `<b>${esc(title)}.</b>${SAID[o]}`;
});
wall.addEventListener('pointerleave', () => {
  $('told').textContent = HINT;
});

/** Lights the sheets of one kind, or all of them again. */
$('keys').addEventListener('click', (e) => {
  const key = e.target.closest('button');
  if (!key) return;
  const on = key.getAttribute('aria-pressed') !== 'true';
  for (const b of $('keys').querySelectorAll('button')) b.setAttribute('aria-pressed', on && b === key);
  wall.toggleAttribute('data-only', on);
  for (const a of wall.children) a.classList.toggle('lit', on && CASES[a.dataset.i][1] === +key.dataset.only);
});

// the sheets fall into place when the wall comes into view for the first time
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  wall.classList.add('wait');
  new IntersectionObserver(
    ([e], me) => {
      if (!e.isIntersecting) return;
      me.disconnect();
      wall.classList.add('come');
      wall.classList.remove('wait');
      setTimeout(() => wall.classList.remove('come'), 1600);
    },
    { threshold: 0.25 }
  ).observe(wall);
}
