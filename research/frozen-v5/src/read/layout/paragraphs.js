// Which lines form one paragraph? A PDF does not say it. The distance of the lines tells, and whether the line before
// was full, and whether its sentence has ended.
import { firstWord } from './line.js';

// "(a)", "12.", "4.2 Notices", "Section 4": a paragraph often begins so
const START =
  /^(?:[-•·*–]\s|[([]?(?:\d{1,3}(?:\.\d{1,3})*|[a-z]|[ivxlc]{1,5})[)\].]\s|\d{1,3}(?:\.\d{1,3})+\s+(?:[—–-]\s*)?[a-z]{3}|(?:section|article|clause|schedule|exhibit|annex|appendix|attachment)\s+[\da-z])/i;
const DEFINITION = /^["“][^"“”]{1,80}["”]\s+(?:means|shall\s+mean|has\s+the\s+meaning)\b/i; // '"Fee" means'
// "Name:", "By:": the lines below a contract
const SIGNED =
  /^(?:by|name|title|its|date|dated|signature|address|attention|attn|phone|telephone|fax|facsimile|e-?mail)\s*:/i;

// "Section 13.2 — Termination", "Step 6: Comparison": at the top of a page this is a heading
const HEADING = /^(?:\p{Lu}\p{L}{2,15}\s+)?(?:\d[\w.]*|[A-Z]|[IVXLC]+)\s*[—–:]\s+\p{Lu}/u;
const isCapital = (text) => /\p{Lu}{3}/u.test(text) && !/\p{Ll}/u.test(text);

/**
 * The distances between the lines of a page, measured in letters: { all, sure }. A line that begins with a small letter
 * surely goes on in the paragraph of the line above it. Other lines can be paragraphs of their own, as in a form.
 */
export function stepsOf(items) {
  const all = [];
  const sure = [];
  items.slice(1).forEach((l, i) => {
    const step = l.bands || items[i].bands ? 0 : (items[i].y - l.y) / l.size;
    if (step < 0.6 || step > 3) return;
    all.push(step);
    if (/^\p{Ll}/u.test(l.text) && !START.test(l.text)) sure.push(step);
  });
  return { all, sure };
}

const part = (steps, share) => steps.sort((a, b) => a - b)[Math.floor(steps.length * share)];
/** How far are the lines of a paragraph apart? `known` is the answer for the whole document. */
export function usualStep({ all, sure }, known) {
  if (sure.length > 2) return part(sure, 0.5);
  return known ?? part(all, 0.3) ?? 1.2;
}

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
  const starts = START.test(text) || DEFINITION.test(text);
  const signed = SIGNED.test(text) && (/_{3}/.test(text) || last.end < last.right - 2 * size);
  const toWriteOn = /^[_\s]+$/.test(text) && /[.:;]$/.test(old.text); // a line below a sentence
  const heading = !full && starts && /^\W*\p{Lu}{2}/u.test(text); // "EXHIBIT C"
  if (/^[^\p{Ll}]/u.test(text) && (short || signed || toWriteOn || heading || /_{3}\W*$/.test(last.text))) return false;
  if (/\.{4,}\s*[\divxlc]+$/i.test(old.text)) return false; // an entry of a table of contents
  const ended = /[.:;!?]["”)]?$/.test(old.text);
  const gap = prev ? (prev.y - line.y) / size : 9;
  if (!prev || gap < -1) {
    // Over a page break, or into the next column, no distance helps.
    const [was, is] = [isCapital(last.text), isCapital(text)];
    const title = is ? !was && text.length > 9 : was && /^\P{Ll}/u.test(text); // "TABLE OF CONTENTS"
    return (full || !ended) && !(starts && (ended || !chance)) && !HEADING.test(text) && !title;
  }
  return (
    gap < step * 1.35 &&
    Math.abs(prev.size - size) < 0.12 * size &&
    !(starts && (gap > step * 1.12 || (!chance && /[.:;,!?)"”]$/.test(old.text)))) &&
    (full || !ended)
  );
}
