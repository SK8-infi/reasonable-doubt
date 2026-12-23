// Reasonable Doubt. Reads documents the way a cross-examiner does: it looks for what does not fit, and proves it.
import { examine, settle, housekeeping } from './examine.js';
import { follow, followWith } from './draft.js';
export { read, fromText, KINDS } from './read/index.js';
export { verify } from './kernel.js';
export { markdown } from './report/markdown.js';
export { html } from './report/html.js';
export { connect } from './model/client.js';
export { settle };

/**
 * Examines a matter.
 *   files     a list from read() or fromText()
 *   draft     optional: a memo or an AI's answer to check against the files
 *   ask       optional: a language model, from connect(). Without it nothing leaves the computer.
 *   task      optional: what the documents are used for
 */
export async function doubt(files, { draft, ask, task, limit, onStep } = {}) {
  const base = examine(files, { draft }), papers = housekeeping;
  let result = { doubts: base.doubts.filter((d) => !papers(d)), explained: [], rejected: base.rejected };
  if (ask) {
    const { examineWith } = await import('./model/examine.js');
    result = await examineWith(files, ask, { task, known: result.doubts, limit, onStep });
  }
  const number = (list, p) => list.map((d, i) => ({ ...d, id: `${p}${i + 1}` })), doubts = number(result.doubts, 'D');
  return { doubts, housekeeping: number(base.doubts.filter(papers), 'P'), explained: result.explained, checked: base.checked, stats: result.stats, rejected: result.rejected.map((d) => ({ rule: d.rule, title: d.title, why: d.why })), ...(draft && { draft: { name: draft.name, doubts: number(base.draft, 'Q'), follow: ask ? await followWith(draft, doubts, ask) : follow(draft, doubts) } }) };
}
