// Which lines form one paragraph? A PDF does not say it. The distance of the lines tells, and whether the line before
// was full, and whether its sentence has ended.
import { firstWord } from './line.js';

// "(a)", "12.", "Section 4": a paragraph often begins so
const START =
  /^(?:[-•·*–]\s|[([]?(?:\d{1,3}(?:\.\d{1,3})*|[a-zA-Z]|[ivxlcIVXLC]{1,5})[)\].]\s|(?:section|article|clause|schedule|exhibit|annex|appendix|attachment)\s+[\dA-Z])/i;
// "Name:", "By:": the lines below a contract
const SIGNED =
  /^(?:by|name|title|its|date|dated|signature|address|attention|attn|phone|telephone|fax|facsimile|e-?mail)\s*:/i;

/** The distances between the lines of a page, measured in letters. */
export const stepsOf = (items) =>
  items
    .slice(1)
    .map((l, i) => (l.bands || items[i].bands ? 0 : (items[i].y - l.y) / l.size))
    .filter((v) => v > 0.6 && v < 3);
/** How far are the lines of a paragraph apart? */
export const usualStep = (steps) => steps.sort((a, b) => a - b)[Math.floor(steps.length * 0.3)] ?? 1.2;

/** Notes for each line how far the text around it goes to the right. It can stand beside a picture or a box. */
export function measure(items) {
  const next = (a, b) => !a.bands && !b.bands && a.y > b.y && a.y - b.y < 2 * b.size && Math.abs(a.x - b.x) < 60;
  for (let i = 0; i < items.length;) {
    let k = i + 1;
    while (k < items.length && next(items[k - 1], items[k])) k++;
    const own = items.slice(i, k);
    const ends = own.map((l) => l.end).sort((a, b) => b - a);
    // Three lines that end at nearly the same place show an edge.
    const edge = ends.find((e, j) => ends[j + 2] > e - 3 * own[0].size) ?? Infinity;
    for (const l of own) l.edge = edge;
    i = k;
  }
}

/**
 * Does a paragraph go on in this line? `old` is { text, last } with the last line of the paragraph, `prev` the line
 * above on the same page, and `step` the distance of the lines on this page.
 */
export function goesOn(old, line, prev, step) {
  const { last } = old;
  const { text, size } = line;
  const right = Math.min(last.right, Math.max(last.edge ?? Infinity, last.end));
  const short = last.end < right - 0.25 * (right - last.left);
  // A line that still had room for the next word was the last one of its paragraph.
  const full = right - last.end - 0.25 * size - firstWord(line.cells[0], size) < 0.5 * size;
  // "(b)" that only happens to begin a line
  const chance = full && Math.abs(last.x - line.x) < 2 && !START.test(last.text);
  const starts = START.test(text);
  const signed = SIGNED.test(text) && (/_{3}/.test(text) || last.end < last.right - 2 * size);
  const toWriteOn = /^[_\s]+$/.test(text) && /[.:;]$/.test(old.text); // a line below a sentence
  const heading = !full && starts && /^\W*\p{Lu}{2}/u.test(text); // "EXHIBIT C"
  if (/^[^\p{Ll}]/u.test(text) && (short || signed || toWriteOn || heading || /_{3}\W*$/.test(last.text))) return false;
  if (/\.{4,}\s*[\divxlc]+$/i.test(old.text)) return false; // an entry of a table of contents
  const ended = /[.:;!?]["”)]?$/.test(old.text);
  const gap = prev ? (prev.y - line.y) / size : 9;
  if (!prev || gap < -1) return (full || !ended) && !(starts && !chance); // over a page break or into the next column
  return (
    gap < step * 1.35 &&
    Math.abs(prev.size - size) < 0.12 * size &&
    !(starts && (gap > step * 1.12 || (!chance && /[.:;,!?)"”]$/.test(old.text)))) &&
    (full || !ended)
  );
}
