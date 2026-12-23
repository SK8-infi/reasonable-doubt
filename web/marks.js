// Marker strokes: where the two sides of a contradiction stand in a text.
import { esc } from '../src/report/html.js';

/** Finds an exhibit in the text as typed, whatever its line breaks, and returns where its marks fall. */
function place(text, quote, marks) {
  const words = quote.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const m = new RegExp(words.join('\\s+')).exec(text);
  if (!m) return [];
  const at = []; // where each letter of the quote stands in the text
  let i = m.index;
  for (const c of quote) {
    if (/\s/.test(c)) {
      at.push(i);
      while (/\s/.test(text[i] ?? '')) i++;
    } else at.push(i++);
  }
  return marks.map(([a, b, part]) => [at[a], (at[b - 1] ?? i) + 1, part]);
}

/** The marks of some doubts as [from, to, colour], in the order of the text. */
export function marksOf(text, doubts) {
  const marks = doubts
    .flatMap((d) => d.exhibits.flatMap((e) => place(text, e.quote, e.mark ?? [])))
    .sort((a, b) => a[0] - b[0]);
  // sides are counted from 0 or from 1, and a date that no calendar has is one mark only
  const first = Math.min(...marks.map((m) => m[2]));
  return marks.map(([a, b, side]) => [a, b, side === first ? 1 : 2]);
}

/** The text with its marker strokes. */
export function inked(text, marks) {
  let out = '';
  let at = 0;
  let n = 0;
  for (const [a, b, side] of marks) {
    if (a < at) continue;
    out += `${esc(text.slice(at, a))}<mark class="t${side}" style="--n:${n++}">${esc(text.slice(a, b))}</mark>`;
    at = b;
  }
  return out + esc(text.slice(at));
}
