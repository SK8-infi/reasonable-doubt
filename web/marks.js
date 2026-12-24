// Marker strokes: where the two sides of a contradiction stand in a text.
import { esc } from '../src/report/html.js';

/**
 * Finds an exhibit in the text as typed and returns where its marks fall. The quote has single spaces, and bars between
 * the cells of a table, where the text may have line breaks and tabs. `starts` says where each line begins.
 */
function place(text, { quote, mark = [], at }, starts) {
  const words = quote.split(/[\s|]+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const find = new RegExp(words.join('[\\s|]+'), 'g');
  // two rows of a table can be the same
  find.lastIndex = starts[/^line (\d+)$/.exec(at)?.[1] - 1] ?? 0;
  const m = find.exec(text) ?? find.exec(text); // the second search begins at the top
  if (!m) return [];
  const spots = []; // where each letter of the quote stands in the text
  let i = m.index;
  for (const c of quote) {
    if (/[\s|]/.test(c)) {
      spots.push(i);
      while (/[\s|]/.test(text[i] ?? '')) i++;
    } else spots.push(i++);
  }
  return mark.map(([a, b, part]) => [spots[a], (spots[b - 1] ?? i) + 1, part]);
}

/** The marks of some doubts as [from, to, colour], in the order of the text. */
export function marksOf(text, doubts) {
  const starts = [0, ...[...text.matchAll(/\n/g)].map((m) => m.index + 1)];
  const marks = doubts.flatMap((d) => d.exhibits.flatMap((e) => place(text, e, starts))).sort((a, b) => a[0] - b[0]);
  // sides are counted from 0 or from 1, and a date that no calendar has is one mark only
  const first = Math.min(...marks.map((m) => m[2]));
  return marks.map(([a, b, side]) => [a, b, side === first ? 1 : 2]);
}

/** The text with its marker strokes. The one that begins at `lead` can be found again by that name. */
export function inked(text, marks, lead) {
  let out = '';
  let at = 0;
  let n = 0;
  for (const [a, b, side] of marks) {
    if (a < at) continue;
    out += `${esc(text.slice(at, a))}<mark class="t${side}${a === lead ? ' lead' : ''}" style="--n:${n++}">${esc(text.slice(a, b))}</mark>`;
    at = b;
  }
  return out + esc(text.slice(at));
}
