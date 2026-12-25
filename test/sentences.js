// Sentences with a mistake, the same sentences without it, and sentences that only look wrong.
import assert from 'node:assert/strict';
import { examine } from '../src/examine.js';
import { fromText } from '../src/index.js';

export const titles = (t) => examine([fromText('memo.md', t)]).doubts.map((d) => d.title);
/** The text raises exactly these doubts, and no others. */
export const says = (text, ...expected) => assert.deepEqual(titles(text), expected, text);
/** A table in the way Markdown writes it, with its first row as the heading. */
export const table = ([head, ...rows]) =>
  [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');

/** The sentence with the right figure in the place of the wrong one, as the doubt names them. */
const repaired = (text, title) => {
  const [, right, wrong] =
    / (?:is|ends) (?:a (?:rise of |fall of |(?=\p{Lu})))?(.+?)(?: days)?, not (?:a (?=\p{Lu}))?(.+)$/u.exec(title) ??
    [];
  const american = (s) => s?.replace(/^(\d+) (\p{L}+)(?: (\d{4}))?$/u, (_, d, m, y) => `${m} ${d}${y ? `, ${y}` : ''}`);
  const at = wrong ? text.lastIndexOf(american(wrong)) : -1;
  return at < 0 ? null : text.slice(0, at) + american(right) + text.slice(at + american(wrong).length);
};
/** How many sentences were put right. */
export const mended = { count: 0 };
/** Every sentence raises exactly the doubt beside it, and none once its wrong figure is put right. */
export const each = (cases) => {
  for (const [text, title] of cases) {
    assert.deepEqual(titles(text), [title], text);
    const good = repaired(text, title);
    if (good && good !== text) {
      assert.deepEqual(titles(good), [], `repaired: ${good}`);
      mended.count++;
    }
  }
};
/** None of these sentences is doubted. The second text says why not. */
export const quiet = (cases) => {
  for (const [text, why] of cases) assert.deepEqual(titles(text), [], `${why}: ${text}`);
};
