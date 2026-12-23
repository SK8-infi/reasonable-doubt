// The links of the bar on a small screen: a button opens them as a sheet of their own.
const bar = document.getElementById('bar');
const more = document.getElementById('more');

function menu(open) {
  bar.classList.toggle('open', open);
  more.setAttribute('aria-expanded', open);
  document.documentElement.style.overflow = open ? 'hidden' : '';
}
more.addEventListener('click', () => menu(!bar.classList.contains('open')));
document.getElementById('menu').addEventListener('click', (e) => e.target.closest('a') && menu(false));
addEventListener('keydown', (e) => e.key === 'Escape' && menu(false));
