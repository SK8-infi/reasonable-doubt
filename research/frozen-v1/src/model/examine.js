// The examination with a language model, in four steps:
//   propose   separate questions, each looking for one kind of doubt,
//   verify    the kernel finds every quote and redoes every sum; what fails is dropped,
//   re-direct what the kernel cannot know is whether a premise is true, so only that is asked, with the text around it,
//   order     the model compares all that is left in one list.
import { readings, point, layOut } from './matter.js';
import { QUESTIONS } from './questions.js';
import { settle } from '../examine.js';

const lines = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean);
const brief = (task) => (task ? `They are used for this task: "${task.trim().slice(0, 1500)}"\n` : '');

/** Asks every question. Returns raw proposals for the kernel, with a count of what the model wrote and what could be read. */
export async function propose(files, ask, { task = '', only = Object.keys(QUESTIONS), limit = 500000, onStep } = {}) {
  const matter = layOut(files), raw = [], stats = {}, others = (f) => (files.length > 1 ? `\n\nOther documents in the same matter, not shown here: ${files.filter((x) => x !== f).map((x) => x.name).join('; ')}` : '');
  const jobs = only.flatMap((name) => (QUESTIONS[name].scope === 'matter' ? readings(matter, files, limit).map((text) => ({ name, text, files })) : files.filter((f) => f.blocks.length > 1).flatMap((f) => readings(matter, [f], limit / 4).map((text) => ({ name, text: text + others(f), files: [f] })))));
  await Promise.all(jobs.map(async ({ name, text, files: read }) => {
    const q = QUESTIONS[name], s = (stats[name] ??= { calls: 0, lines: 0, read: 0 });
    s.calls++;
    let answer = '', n = 0;
    try { answer = await ask(`${text}\n\n=====\n\n${q.ask(brief(task))}`, { step: name }); } catch (e) { s.error = e.message; onStep?.(name, 0, e); return; }
    for (const l of lines(answer)) {
      if (!l.includes('|')) continue;
      s.lines++;
      const found = q.read(matter, l, read).filter(Boolean);
      if (found.length) s.read++;
      for (const d of found) { raw.push({ ...d, from: name }); n++; }
    }
    onStep?.(name, n);
  }));
  return { raw, stats };
}

const around = (files, e, width = 500) => { // the passage with its neighbours, so the reader sees what the page itself says about it
  const f = files.find((x) => x.name === e.file), i = f?.blocks.findIndex((b) => b.at === e.at) ?? -1;
  if (i < 0) return e.quote;
  const cut = (t, end) => (t.length <= width ? t : end ? `...${t.slice(-width)}` : `${t.slice(0, width)}...`), b = f.blocks[i], at = b.text.indexOf(e.quote.slice(0, 40)), table = b.cells && f.blocks.find((x) => x.table === b.table);
  return [table && table !== b && table !== f.blocks[i - 1] ? cut(table.text) : null, f.blocks[i - 1] && cut(f.blocks[i - 1].text, true), b.text.length <= 1400 ? b.text : `...${b.text.slice(Math.max(0, at - 500), at + 900)}...`, f.blocks[i + 1] && cut(f.blocks[i + 1].text)].filter(Boolean).join('\n    ');
};

/** What a doubt rests on once the kernel has confirmed its quotes and its working. Only this is put to the model again. */
const PREMISES = {
  sum: ['the first figure really is meant to be the result of the others', 'Say YES only if the words or labels around the figures show it. Say NO if other figures belong in the sum, if they are for different things or periods, or if the relation is a guess.'],
  same: ['the passages speak of exactly the same thing', 'It has to be the same item, party, document, place and period. Say NO if they are two things that only look alike, or if one replaced the other over time.'],
  absent: ['a careful specialist would expect this here, and nothing shown covers it', 'Say NO if it is a formality, if it belongs in another kind of document, if the matter does not call for it, or if the text shown covers it.'],
  said: ['the quoted words support the point, and something turns on it', 'Say NO if the point misreads the words, if the passages can stand side by side, or if the point is trivial.'],
};
const kindOf = (d) => (['formula', 'date-shift', 'day-count'].includes(d.rule) ? 'sum' : ['same-quantity', 'same-fact', 'two-spellings'].includes(d.rule) ? 'same' : d.rule === 'absent' || d.reading === 'incomplete' ? 'absent' : 'said');

/** Asks, for each doubt the kernel let through, whether its premise is true. The question does not lean either way, and a quotation that settles the doubt must be on the page. */
export async function redirect(doubts, files, ask, { task = '', batch = 6, onStep } = {}) {
  const groups = Object.keys(PREMISES).flatMap((kind) => { const list = doubts.filter((d) => kindOf(d) === kind); return Array.from({ length: Math.ceil(list.length / batch) }, (_, i) => ({ kind, group: list.slice(i * batch, (i + 1) * batch) })); }), matter = layOut(files);
  await Promise.all(groups.map(async ({ kind, group }) => {
    const [premise, rule] = PREMISES[kind];
    const list = group.map((d, i) => `POINT ${i + 1}: ${d.title}\n  ${d.premise ? `Premise: ${d.premise}\n  ` : ''}${d.shown && d.grade !== 'argued' ? `Already checked: ${d.shown}\n  ` : ''}${d.matters ? `Said to matter because: ${d.matters}\n  ` : ''}${d.exhibits.slice(0, 6).map((e) => `Passage in ${e.file}, ${e.at}: "${e.quote}"\n   Text around it:\n    ${around(files, e)}`).join('\n  ')}${d.near?.length ? `\n  Passages that come close:\n    ${d.near.map((n) => `${n.file}, ${n.at}: ${n.quote}`).join('\n    ')}` : ''}`).join('\n\n');
    let answer = '';
    try {
      answer = await ask(`Documents: ${files.map((f) => f.name).join('; ')}\n${brief(task)}\nBelow are ${group.length} points that were raised about these documents. The quotations and the working are correct; that has been checked. What is open is whether ${premise}. ${rule} Some points are sound and some are not. Go by the text shown.\n\n${list}\n\n=====\n\nWrite exactly one line for each point, starting with its number, in one of these forms:\n1 | YES | score from 0 to 100 for how much a careful senior lawyer would want to be told\n2 | NO | the reason, in one short sentence\n3 | SETTLED | "exact words" from the text shown that account for it, so that nothing is wrong\nWrite only these lines.`, { step: 'redirect' });
    } catch (e) { onStep?.('redirect', 0, e); return; }
    const rows = lines(answer).map((l) => l.replace(/^\W*(?:POINT\s*)?/i, '').split(/\s*\|\s*/)).filter(([n, v]) => /^\d+/.test(n) && /YES|NO|SETTLED/i.test(v ?? '')), counted = rows.length === group.length && new Set(rows.map(([n]) => n)).size < rows.length; // some models write "1" on every line
    for (const [i, [n, verdict, ...rest]] of rows.entries()) {
      const d = group[counted ? i : parseInt(n, 10) - 1], sure = d?.grade === 'proved'; // a model may not talk a proof away; it may only add what the page says about it
      if (!d) continue;
      if (/YES/i.test(verdict)) { const s = /\d{1,3}/.exec(rest.join(' ')); if (s) d.weight = Math.min(100, +s[0]); d.reviewed = 'stands'; } else if (/SETTLED/i.test(verdict)) { const e = point(matter, 0, rest.join(' ')); d.reviewed = e && !sure ? 'explained' : 'stands'; if (e) d.explained = e; if (!e || sure) d.weight = Math.min(d.weight, 30); } else { d.reviewed = sure ? 'stands' : 'mistaken'; d.mistaken = rest.join(' '); if (sure) d.weight = Math.min(d.weight, 30); }
    }
    onStep?.('redirect', group.length);
  }));
  return doubts;
}

/**
 * Puts the doubts in order of importance and joins those that say the same thing. The model compares all of them in one list,
 * because a score given to each point alone comes out high for nearly everything. The list is read in several orders, since models favour what comes first.
 */
export async function order(doubts, ask, { task = '', top = 40, rounds = 3 } = {}) {
  if (doubts.length < 2) return doubts;
  const points = doubts.map(() => 0), together = new Map();
  await Promise.all(Array.from({ length: rounds }, async (_, k) => {
    const turn = doubts.map((_, i) => i);
    if (k % 2) turn.reverse();
    if (k > 1) turn.push(...turn.splice(0, Math.floor((turn.length * (k - 1)) / rounds)));
    const answer = await ask(`${brief(task)}These points were raised about the documents. All quotations and sums in them have been checked.\n\n${turn.map((i, n) => { const d = doubts[i]; return `${n + 1}. ${d.title}${d.shown && d.grade !== 'argued' ? ` [checked: ${d.shown.slice(0, 160)}]` : ''}${d.matters ? ` (${d.matters.slice(0, 160)})` : ''}`; }).join('\n')}\n\n=====\n\nA careful senior lawyer has time to hear ${top} of them. Put the most important first: what is wrong, contradictory, missing or unsupported in the documents and would change the advice. Write one line of numbers for each issue. Put several numbers on one line only if they say the same thing, so that settling one settles the others; write the clearest first. Points that merely share a topic get lines of their own. For example:\n31, 7, 118\n52\n9, 10\nWrite only such lines.`, { step: 'order' }).catch(() => '');
    lines(answer).filter((l) => /^[\d,\s.]+$/.test(l)).slice(0, top).forEach((l, place) => {
      const g = [...new Set(l.match(/\d+/g).map((n) => turn[+n - 1]))].filter((i) => i !== undefined).slice(0, 8);
      g.forEach((i, j) => { points[i] += (top - place) * (j ? 0.6 : 1); });
      for (const i of g) for (const j of g) if (i < j) together.set(`${i},${j}`, (together.get(`${i},${j}`) ?? 0) + 1);
    });
  }));
  // Points are joined only when most readings put every pair of them together, so that a chain of loose links cannot form.
  const proof = { proved: 0, if: 1, argued: 2 }, joined = (i, j) => { const n = together.get(i < j ? `${i},${j}` : `${j},${i}`) ?? 0; return n > rounds / 2 || (n > 0 && rounds < 3); }, groups = [];
  for (const i of doubts.map((_, i) => i).sort((x, y) => points[y] - points[x])) { const g = groups.find((g) => g.every((j) => joined(i, j))); if (g) g.push(i); else groups.push([i]); }
  return groups.map((g) => {
    const [best, ...rest] = g.sort((a, b) => proof[doubts[a].grade] - proof[doubts[b].grade] || points[b] - points[a]), d = doubts[best];
    d.matters ??= rest.map((i) => doubts[i].matters).find(Boolean);
    if (rest.length) d.also = rest.map((i) => ({ title: doubts[i].title, exhibits: doubts[i].exhibits }));
    return { d, score: Math.max(...g.map((i) => points[i])) };
  }).sort((a, b) => b.score - a.score || (b.d.weight ?? 0) - (a.d.weight ?? 0)).map((x) => ({ ...x.d, top: x.score > 0 }));
}

/** The whole examination. `known` are doubts found without AI, which go through the same review. */
export async function examineWith(files, ask, { task, known = [], limit, onStep, reviewer = ask } = {}) {
  const { raw, stats } = await propose(files, ask, { task, limit, onStep }), { doubts, rejected } = settle(raw, files);
  const sums = [...doubts, ...rejected].filter((d) => ['sums', 'ledger'].includes(d.from)), agree = rejected.filter((d) => d.from === 'sums' && /agree|add up|right/.test(d.why)).length;
  const all = await redirect([...known, ...doubts], files, reviewer, { task, onStep });
  const kept = await order(all.filter((d) => !['explained', 'mistaken'].includes(d.reviewed)), reviewer, { task });
  return { doubts: kept, explained: all.filter((d) => d.reviewed === 'explained'), mistaken: all.filter((d) => d.reviewed === 'mistaken'), rejected, stats: { ...stats, checked: sums.length, agree } };
}
