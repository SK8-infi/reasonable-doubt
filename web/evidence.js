// Shows and hides the errors on the page of evidence. Without it the page still shows all of them.
import './menu.js';

const cards = [...document.querySelectorAll('.case')];
const text = cards.map((c) => c.textContent.toLowerCase());
const buttons = [...document.querySelectorAll('[data-outcome], [data-also]')];
const search = document.getElementById('search');
const shown = document.getElementById('shown');
const also = new Set();
let outcome = '';

function show() {
  const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
  let n = 0;
  for (const [i, c] of cards.entries()) {
    const is = c.dataset.is.split(' ');
    const fits =
      (!outcome || is.includes(outcome)) &&
      [...also].every((a) => is.includes(a)) &&
      words.every((w) => text[i].includes(w));
    c.hidden = !fits;
    if (fits) n++;
  }
  shown.textContent = n === cards.length ? '' : `${n} of ${cards.length}`;
}

for (const b of buttons)
  b.addEventListener('click', () => {
    if (b.dataset.outcome !== undefined) {
      outcome = b.dataset.outcome;
      for (const o of buttons) if (o.dataset.outcome !== undefined) o.setAttribute('aria-pressed', o === b);
    } else {
      const on = !also.delete(b.dataset.also);
      if (on) also.add(b.dataset.also);
      b.setAttribute('aria-pressed', on);
    }
    show();
  });
search.addEventListener('input', show);

// a link to one error shows it, even if the filter hides it at the moment
addEventListener('hashchange', () => {
  const c = document.getElementById(location.hash.slice(1));
  if (!c?.hidden) return;
  outcome = '';
  also.clear();
  search.value = '';
  for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.outcome === '');
  show();
  c.scrollIntoView();
});
