// Checks an AI's draft (or anyone's) against the source files: is every quotation really there, word for word? Language
// models sometimes tidy up what they quote. "thirty (45) days" comes back as "forty-five (45) days", and the problem is
// gone.
import { excerpt } from '../excerpt.js';
import { words, align } from '../align.js';

// A straight quotation mark opens after a space and closes after a letter; otherwise the text between two quotations
// looks like a third.
const QUOTED =
  /“([^“”]{12,1200})”|(?<![\p{L}\p{N}.,;:!?)\]%])"(?=[^\s").,;:\]])([^"]{11,1200}[^\s"])"(?![\p{L}\p{N}])/gu;
const PROPOSED =
  /\b(?:propos\w*|insert\w*|replac\w*|revis\w*|amend\w*|add(?:ed|ing|ition)?|substitut\w*|should read|to read|read as follows|new language|redline\w*|counter\w*|suggest\w*|recommend\w*|change[sd]? to|draft language|fallback)\b[^.]*$/i;
const MARKUP = /~~|<\/?(?:u|ins|del|s|strike)>|\[(?:added|deleted|insert\w*|new|strike\w*)\b|\*\*/i;
/**
 * The parts of a quotation between "..." and [bracketed changes], which are honest edits. "[t]he" loses its half word.
 */
function pieces(inside, start) {
  const out = [];
  const push = (a, z, cutFirst, cutLast) => {
    let t = inside.slice(a, z);
    if (cutLast) t = t.replace(/[\p{L}\p{N}]+$/u, '');
    if (cutFirst) {
      const n = /^[\p{L}\p{N}]*/u.exec(t)[0].length;
      t = t.slice(n);
      a += n;
    }
    out.push({ text: t, at: start + a });
  };
  let at = 0;
  let half = false;
  for (const m of inside.matchAll(/(?:\[?(?:\.\s?){3,}\]?|\[?…\]?|\[[^\]]{0,60}\])/g)) {
    push(at, m.index, half, m[0][0] === '[');
    at = m.index + m[0].length;
    half = m[0].endsWith(']');
  }
  push(at, inside.length, half, false);
  return out;
}

/** Yields one doubt for each quotation that differs from the passage it comes from. */
export function* alteredQuotes(draft, files, tally) {
  const index = new Map();
  const blocks = files.flatMap((f) => f.blocks.map((b) => ({ f, b, w: words(b.text) })));
  const flat = (list) => ` ${list.map((x) => x.w).join(' ')} `;
  blocks.forEach((x, i) => {
    x.flat = flat(x.w);
    for (let k = 0; k + 2 < x.w.length; k++) {
      const g = `${x.w[k].w} ${x.w[k + 1].w} ${x.w[k + 2].w}`;
      (index.get(g) ?? index.set(g, []).get(g)).push(i);
    }
  });
  for (const block of draft.blocks)
    for (const m of block.text.matchAll(QUOTED)) {
      // wording the draft proposes, not wording it reports
      if (MARKUP.test(m[0]) || PROPOSED.test(block.text.slice(Math.max(0, m.index - 90), m.index))) continue;
      for (const { text: piece, at: a } of pieces(m[1] ?? m[2], m.index + 1)) {
        const q = words(piece);
        if (q.length < 5) continue;
        if (blocks.some((x) => x.flat.includes(flat(q)))) {
          tally.quotes++;
          continue;
        }
        const votes = new Map();
        for (let k = 0; k + 2 < q.length; k++)
          for (const i of new Set(index.get(`${q[k].w} ${q[k + 1].w} ${q[k + 2].w}`)))
            votes.set(i, (votes.get(i) ?? 0) + 1);
        const near = [...votes]
          .sort((x, y) => y[1] - x[1])
          .slice(0, 6)
          .map(([i]) => ({ x: blocks[i], ...align(q, blocks[i].w) }))
          .sort((x, y) => x.cost - y.cost)[0];
        // probably quotes something that is not in these files
        if (!near || near.cost > Math.max(1, q.length * 0.25) || !near.changes.length) continue;
        const s = near.x.w;
        const bare = near.changes.every(
          (c) => c.q === undefined && /^\d{1,3}$/.test(s[c.s].w) && near.x.b.text[s[c.s].a - 1] !== '('
        );
        if (bare) {
          tally.quotes++;
          continue;
        } // line numbers of a transcript
        const said = near.changes.filter((c) => c.q !== undefined).map((c) => q[c.q].w);
        const is = near.changes.filter((c) => c.s !== undefined).map((c) => s[c.s].w);
        const heavy = [...said, ...is].some((w) => /\d/.test(w) || HEAVY.has(w));
        const source = excerpt(near.x.f, near.x.b, s[near.from].a, s[near.to - 1].z, 40);
        const off = near.x.b.text.indexOf(source.quote);
        yield {
          rule: 'altered-quote',
          weight: heavy ? 90 : 45,
          title: heavy ? `This quotation was changed: ${change(is, said)}` : 'This quotation is not word for word',
          exhibits: [
            {
              file: draft.name,
              at: block.at,
              quote: block.text.slice(a - 1, a + piece.length + 1),
              mark: near.changes.filter((c) => c.q !== undefined).map((c) => [q[c.q].a + 1, q[c.q].z + 1])
            },
            {
              ...source,
              mark: near.changes.filter((c) => c.s !== undefined).map((c) => [s[c.s].a - off, s[c.s].z - off])
            }
          ],
          proof: { quote: piece.trim() },
          ask: heavy
            ? 'Go back to the source. Which wording did the draft rely on?'
            : 'Quote it exactly, or drop the quotation marks.'
        };
      }
    }
}
/** What was changed, in words. `is` stands in the source, `said` in the draft. */
function change(is, said) {
  if (!is.length) return `the draft adds "${said.join(' ')}"`;
  if (!said.length) return `the draft leaves out "${is.join(' ')}"`;
  return `the source says "${is.join(' ')}", the draft says "${said.join(' ')}"`;
}
// words that change what a sentence means
const HEAVY = new Set(
  `not no never none nor unless except without shall may must will should can cannot and or any all each only least most
  more less than before after within until minimum maximum one two three four five six seven eight nine ten eleven twelve
  fifteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion percent day days month
  months year years`.split(/\s+/)
);
