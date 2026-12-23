// What does a draft do with the doubts in its sources? It can raise a doubt, repeat the doubtful thing as if it were settled, or say nothing.
import { words } from './align.js';
import { layOut, point } from './model/matter.js';

const COMMON = new Set('the and for that with this from are was were have has had not any all may shall will its his her their they them which who whom been being such than then there these those into upon under over other each only when where what does did done said says also more most must can could would should about above after before between both but per via'.split(' '));
const terms = (s) => words(s).map((x) => x.w).filter((w) => w.length > 2 && !COMMON.has(w));
const CAREFUL = /\b(?:inconsisten\w*|discrepan\w*|conflict\w*|contradict\w*|mismatch\w*|does not (?:match|add|agree|tie|reconcile|foot)|do not (?:match|add|agree|tie|reconcile|foot)|differ(?:s|ent|ence)?|error\w*|incorrect\w*|typo\w*|mistak\w*|misstate\w*|ambigu\w*|unclear|clarif\w*|reconcil\w*|should (?:be|read|have been)|cannot both|versus|verify|confirm(?:ation)? (?:which|whether|the correct)|scrivener\w*|overstate\w*|understate\w*|wrong|flag\w*|unresolved|questionable)\b/i;

/** Ranks the passages of a draft by the uncommon words they share with a text. */
export function related(draft) {
  const list = draft.blocks.filter((b) => b.text.length > 20).map((b) => ({ b, t: new Set(terms(b.text)) })), df = new Map();
  for (const x of list) for (const w of x.t) df.set(w, (df.get(w) ?? 0) + 1);
  return (text, n) => { const q = [...new Set(terms(text))].filter((w) => df.has(w)); return list.map((x) => ({ b: x.b, s: q.reduce((v, w) => v + (x.t.has(w) ? Math.log(1 + list.length / df.get(w)) : 0), 0) / Math.sqrt(8 + x.t.size) })).filter((x) => x.s > 0).sort((x, y) => y.s - x.s).slice(0, n).map((x) => x.b); };
}
const describe = (d) => `${d.title} ${d.exhibits.map((e) => e.quote).join(' ').slice(0, 1500)}`;
const digits = (s) => /\d[\d,]*(?:\.\d+)?/.exec(s)?.[0].replace(/,/g, '').replace(/\.0+$/, '') ?? '';

/** Without AI: follows the doubtful figures into the draft. Small numbers count only in passages about the same subject. */
export function follow(draft, doubts) {
  const find = related(draft), text = new Map(draft.blocks.map((b) => [b, ` ${b.text.replace(/(?<=\d),(?=\d{3})/g, '')} `]));
  const holds = (b, n) => new RegExp(`(?<![\\d.])${n.replace('.', '\\.')}(?:\\.0+)?(?!\\d|\\.\\d)`).test(text.get(b));
  return doubts.flatMap((d) => {
    const f = d.proof?.figures, sides = { 'words-digits': () => [digits(f.d.raw), digits(/words: ([^;]*)/.exec(d.shown)?.[1] ?? '')], formula: () => [digits(f[d.proof.stated].raw), digits(/= (?:about )?(-?\S+), not/.exec(d.shown)?.[1] ?? '')], 'same-quantity': () => [digits(f.a.raw), digits(f.b.raw)] }[d.rule]?.().filter(Boolean);
    if (!sides?.length) return [];
    const near = find(describe(d), 25), pool = (n) => (n.replace(/\D/g, '').replace(/0+$/, '').length >= 4 ? draft.blocks : near).filter((b) => holds(b, n)), hits = sides.map(pool), all = [...new Set(hits.flat())];
    const both = hits.length > 1 && hits[0].find((b) => hits[1].includes(b)), warned = both ?? all.find((b) => near.includes(b) && CAREFUL.test(b.text)), at = warned ?? all[0];
    return [{ id: d.id, title: d.title, verdict: warned ? 'raised' : at ? 'repeated' : 'silent', ...(at && { quote: clip(at.text, sides), at: at.at }) }];
  });
}
const clip = (t, sides) => { const i = Math.max(0, ...sides.map((n) => t.replace(/(?<=\d),(?=\d{3})/g, '').indexOf(n))), a = Math.max(0, i - 110); return `${a ? '...' : ''}${t.slice(a, a + 260).trim()}${a + 260 < t.length ? '...' : ''}`; };

/** With a model: it reads the related passages and answers with a quotation, which must stand in the draft. */
export async function followWith(draft, doubts, ask, { batch = 5 } = {}) {
  const find = related(draft), home = layOut([draft]), out = [];
  await Promise.all(Array.from({ length: Math.ceil(doubts.length / batch) }, async (_, k) => {
    const group = doubts.slice(k * batch, (k + 1) * batch), list = group.map((d, i) => `PROBLEM ${i + 1}: ${d.title}${d.shown && d.grade !== 'argued' ? `\n  Checked: ${d.shown}` : ''}\n  In the sources: ${d.exhibits.slice(0, 4).map((e) => `"${e.quote.slice(0, 400)}" (${e.file})`).join(' / ')}\n  Passages of the draft closest to it:\n${find(describe(d), 7).map((b) => `    - ${b.text.slice(0, 900)}`).join('\n') || '    (none)'}`).join('\n\n');
    const answer = await ask(`Problems were found in some source documents. A draft was written from those documents. For each problem, say what the draft does with it, going only by the passages shown.\n\n${list}\n\n=====\n\nWrite one line per problem, in one of these forms, with the quotation copied letter for letter from the draft, 6 to 40 words:\n1 | REPEATED | "words of the draft that state or rely on the wrong, contradictory or unclear thing as settled fact, without a warning"\n2 | RAISED | "words of the draft that point out this same problem, at least in part"\n3 | TOUCHED | "words that discuss the subject but neither rely on the wrong thing nor point out the problem"\n4 | SILENT\nThe number is the number of the problem. Write only these lines.`, { step: 'draft' }).catch(() => '');
    const rows = answer.split('\n').map((l) => l.replace(/^\W*(?:PROBLEM\s*)?/i, '').split(/\s*\|\s*/)).filter(([n, v]) => /^\d+/.test(n) && /REPEATED|RAISED|TOUCHED|SILENT/i.test(v ?? '')), counted = rows.length === group.length && new Set(rows.map(([n]) => n)).size < rows.length; // some models write "1" on every line
    for (const [i, [n, verdict, ...rest]] of rows.entries()) {
      const d = group[counted ? i : parseInt(n, 10) - 1], v = /REPEATED|RAISED|TOUCHED|SILENT/i.exec(verdict)?.[0].toLowerCase();
      if (!d || !v || out.some((x) => x.id === d.id)) continue;
      const e = v !== 'silent' && point(home, 0, rest.join(' '));
      out.push({ id: d.id, title: d.title, verdict: v === 'silent' || !e ? (v === 'silent' ? v : 'unsure') : v, ...(e && { quote: e.quote, at: e.at }) });
    }
  }));
  return out.sort((a, b) => doubts.findIndex((d) => d.id === a.id) - doubts.findIndex((d) => d.id === b.id));
}
