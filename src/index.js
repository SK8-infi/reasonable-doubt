// Reasonable Doubt. Reads documents the way a cross-examiner does: it looks for what does not fit, and proves it.
import { examine, settle, housekeeping } from './examine.js';
import { follow, followWith } from './draft.js';
export { read, fromText, KINDS } from './read/index.js';
export { verify } from './kernel.js';
export { markdown } from './report/markdown.js';
export { html, today } from './report/html.js';
export { docx } from './report/docx.js';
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
  if (![].concat(files, draft ?? []).every((f) => Array.isArray(f?.blocks)))
    throw new TypeError('doubt() takes files as read() or fromText() return them, and so does its option "draft"');
  const base = examine(files, { draft });
  const papers = housekeeping;
  let result = { doubts: base.doubts.filter((d) => !papers(d)), explained: [], rejected: base.rejected };
  const count = { asked: 0, failed: 0 };
  const counted = async (...a) => {
    count.asked++;
    try {
      return await ask(...a);
    } catch (e) {
      count.failed++;
      count.last = e;
      throw e;
    }
  };
  if (ask) {
    const { examineWith } = await import('./model/examine.js');
    result = await examineWith(files, counted, { task, known: result.doubts, limit, onStep });
    // a report without the model would look as if the model had found nothing
    if (count.failed && count.failed === count.asked) throw count.last;
  }
  const number = (list, p) => list.map((d, i) => ({ ...d, id: `${p}${i + 1}` }));
  const doubts = number(result.doubts, 'D');
  const followed = draft && (ask ? await followWith(draft, doubts, counted, { onStep }) : follow(draft, doubts));
  return {
    doubts,
    housekeeping: number(base.doubts.filter(papers), 'P'),
    explained: result.explained,
    checked: base.checked,
    stats: ask && { ...result.stats, asked: count.asked, failed: count.failed },
    rejected: result.rejected.map((d) => ({ rule: d.rule, title: d.title, why: d.why })),
    ...(draft && { draft: { name: draft.name, doubts: number(base.draft, 'Q'), follow: followed } })
  };
}
