// The front page. Each part of it has a module of its own.
import './menu.js';
import './hero.js';
import { PRINTED } from './data.js';

const $ = (id) => document.getElementById(id);

// ---- small pictures: one contract in 64, and 25 of 29 doubts
$('dots').innerHTML = Array.from({ length: 64 }, (_, i) => `<i${i === 41 ? ' class="one"' : ''}></i>`).join('');
document.querySelector('.hits').innerHTML = Array
  .from({ length: 29 }, (_, i) => `<i${i > 24 ? ' class="miss"' : ''}></i>`)
  .join('');

// ---- the ways to use it, the first with what the program really prints
$('out').textContent = PRINTED;
const tabs = [...$('tabs').children];
function choose(tab) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
}
for (const [i, t] of tabs.entries()) {
  t.addEventListener('click', () => choose(t));
  t.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length];
    choose(next);
    next.focus();
  });
}
for (const code of document.querySelectorAll('.panes pre:not(.out)')) {
  const b = Object.assign(document.createElement('button'), {
    type: 'button',
    className: 'button slim light copy',
    textContent: 'Copy'
  });
  b.addEventListener('click', async () => {
    await navigator.clipboard.writeText(code.textContent);
    b.textContent = 'Copied';
    setTimeout(() => {
      b.textContent = 'Copy';
    }, 1800);
  });
  code.after(b);
}

// ---- The parts below the first screen are made one at a time, whenever the browser has nothing else to do. So a slow
// phone can scroll at once.
const PARTS = [
  () => import('./desk.js'),
  () => import('./wall.js'),
  () => import('./ais.js'),
  () => import('./trial.js')
];
const idle = globalThis.requestIdleCallback
  ? (then) => requestIdleCallback(then, { timeout: 700 })
  : (then) => setTimeout(then, 60);
async function make() {
  const part = PARTS.shift();
  if (!part) return;
  await part();
  idle(make);
}
idle(make);
