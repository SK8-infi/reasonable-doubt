// The legal pad of the first screen: it sets a text as large as the space allows, and scrolls one that is too long.
const $ = (id) => document.getElementById(id);
const pad = $('write');
const clause = $('clause');
const ink = $('ink');
const LARGEST = 15; // the letters, in rem
const SMALLEST = 1.05;
// The height of a line and the space between the letters, in em, as in home.css. Large letters stand close together, as
// on a poster. Small ones need the room they have in a book.
const POSTER = { line: 1.02, track: -0.035 };
const BOOK = { line: 1.3, track: -0.008 };
const SMALL = 1.75;
const MOST = 12000; // so many letters fit on no pad, and nobody has to measure them

const pen = document.createElement('canvas').getContext('2d');
/**
 * The widths of all words at a size of 100 pixels, line by line. They grow with the size, so once is enough. A row of a
 * table counts as one word, because it is not to be broken. Its cells begin at tab stops, eight spaces apart.
 */
function measured(text, track) {
  pen.font = `400 100px ${getComputedStyle(ink).fontFamily}`;
  const width = (word) => pen.measureText(word).width + track * 100 * word.length;
  const space = width(' ');
  const next = (at) => (Math.floor(at / (8 * space)) + 1) * 8 * space;
  const row = (line) => line.split('\t').reduce((at, cell, i) => (i ? next(at) : 0) + width(cell), 0);
  const words = (line) => (line.includes('\t') ? [row(line)] : line.split(' ').map(width));
  return { space, lines: text.split('\n').map(words) };
}
/** How many lines the words take in a column that is so many pixels wide at their size. */
function count({ space, lines }, column) {
  let n = 0;
  for (const words of lines) {
    let at = 0;
    n++;
    for (const [i, word] of words.entries()) {
      if (word > column) return Infinity;
      if (i && at + space + word > column) {
        n++;
        at = word;
      } else at += (i ? space : 0) + word;
    }
  }
  return n;
}
/** Gives a function that says how large a text can be in a style if it is to take no more than so many lines. */
function largest(text, { line, track }, from, to) {
  const words = measured(text, track);
  return (most = Infinity) => {
    let low = from;
    let high = to;
    for (let i = 0; i < 12; i++) {
      const size = (low + high) / 2;
      const lines = count(words, (pad.clientWidth / size) * 99.5);
      if (lines <= most && lines * line * size <= pad.clientHeight) low = size;
      else high = size;
    }
    return low;
  };
}
function sizeOf(text, rem) {
  const smallest = SMALLEST * rem;
  if (text.length > MOST) return smallest;
  const poster = largest(text, POSTER, smallest, Math.min(LARGEST * rem, pad.clientHeight));
  // A few lines more give larger letters, but ugly breaks. So a short text keeps to its own lines where it can.
  const best = poster();
  const own = text.split('\n').length;
  const calmer = text.length < 90 ? [own, own + 1, own + 2, own + 3].map(poster) : [];
  const size = calmer.find((s) => s > 0.8 * best) ?? best;
  return size < SMALL * rem ? largest(text, BOOK, smallest, SMALL * rem)() : size;
}

/** Sets the text as large as the space allows. */
export function fit() {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const size = sizeOf(clause.value.trimEnd() || ' ', rem);
  pad.style.setProperty('--fs', `${size.toFixed(1)}px`);
  pad.classList.toggle('book', size < SMALL * rem);
  pad.classList.toggle('long', size === SMALLEST * rem);
  roll();
}
/** How far down the figure stands that the note is about. */
const place = () => (ink.querySelector('.lead') ?? ink.querySelector('mark'))?.offsetTop ?? 0;
/** Moves the letters, the lines and the sign along with the field, which is what the reader scrolls. */
function roll() {
  if (!pad.classList.contains('long')) clause.scrollTop = 0;
  const y = clause.scrollTop;
  ink.scrollTop = y;
  pad.style.setProperty('--y', `${y}px`);
  pad.style.setProperty('--rest', `${ink.scrollHeight - ink.clientHeight - y}px`);
  const size = parseFloat(pad.style.getPropertyValue('--fs'));
  const height = Math.max(34, Math.min(size * 0.82, 128));
  const foot = place() + size * 0.92 - y;
  Object.assign($('sign').style, {
    height: `${height}px`,
    top: `${foot - height}px`,
    visibility: foot > 0 && foot < pad.clientHeight + size ? '' : 'hidden'
  });
}
/** Opens a long text at the figure the note is about, or else at its beginning. */
export function turn() {
  const line = parseFloat(pad.style.getPropertyValue('--fs')) * BOOK.line;
  clause.scrollTop = Math.round((place() - pad.clientHeight / 3) / line) * line;
  roll();
}
clause.addEventListener('scroll', roll, { passive: true });
new ResizeObserver(fit).observe(pad);
