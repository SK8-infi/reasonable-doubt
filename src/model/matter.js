// Lays out a matter for a language model and turns the model's pointers back into passages of the page. Every passage
// has a number. A model names the passage and copies the words or the figure; what is not in that passage does not
// count.
import { quantities, readQuantity } from '../quantity.js';
import { excerpt } from '../excerpt.js';

const cost = (b) => b.text.length + 9;
const size = (f) => f.blocks.reduce((n, b) => n + cost(b), 60);

/** Numbers every passage of the matter once, so that all questions share the same numbers. */
export function layOut(files) {
  const passages = [null];
  for (const file of files)
    for (const block of file.blocks) {
      passages.push({ file, block });
    }
  return { files, passages, first: new Map(files.map((f) => [f, passages.findIndex((p) => p?.file === f)])) };
}
const lineOf = (n, b) => `[${n}] ${b.label && !b.text.startsWith(b.label) ? `${b.label} ` : ''}${b.text}`;

/** A document, or the part of it from one block to another, with a number before every passage. */
function documentOf(matter, { f, from, to }) {
  const part = from || to < f.blocks.length ? ' (part)' : '';
  const first = matter.first.get(f) + from;
  const lines = f.blocks.slice(from, to).map((b, i) => lineOf(first + i, b));
  return `===== DOCUMENT ${matter.files.indexOf(f) + 1}: ${f.name}${part} =====\n${lines.join('\n')}`;
}

/**
 * The text of some documents, cut into readings that fit `limit`. Every two parts are read together at least once, so a
 * clash between any two documents can still be seen.
 */
export function readings(matter, files, limit) {
  const whole = files.map((f) => ({ f, from: 0, to: f.blocks.length, n: size(f) }));
  const text = (parts) => parts.map((p) => documentOf(matter, p)).join('\n\n');
  if (whole.reduce((n, p) => n + p.n, 0) <= limit) return [text(whole)];
  const half = limit / 2;
  const pieces = whole.flatMap((p) => {
    if (p.n <= half) return [p];
    const out = [{ ...p, n: 0 }];
    p.f.blocks.forEach((b, i) => {
      const c = cost(b);
      if (out.at(-1).n + c > half * 0.95) {
        out.at(-1).to = i;
        out.push({ f: p.f, from: i, to: p.to, n: 0 });
      }
      out.at(-1).n += c;
    });
    return out;
  }).sort((a, b) => b.n - a.n);
  const bins = [];
  for (const p of pieces) {
    const bin = bins.find((x) => x.n + p.n <= half) ?? (bins.push({ n: 0, parts: [] }), bins.at(-1));
    bin.parts.push(p);
    bin.n += p.n;
  }
  return bins.length === 1
    ? [text(bins[0].parts)]
    : bins.flatMap((a, i) => bins.slice(i + 1).map((b) => text([...a.parts, ...b.parts])));
}

/**
 * Finds the figure a model copied, in the passage it named or right next to it. The value always comes from the page.
 */
export function figureAt(matter, id, raw) {
  const want = quantities(raw, { table: true })[0] ?? readQuantity(raw);
  if (!want) return null;
  const near = (p) => {
    if (!p) return null;
    p.q ??= quantities(p.block.text, { table: true });
    const hits = p.q.filter(
      (q) =>
        (q.kind === 'date') === (want.kind === 'date') &&
        Math.abs(Math.abs(q.value) - Math.abs(want.value)) <= 1e-9 * Math.max(1, Math.abs(want.value))
    );
    return hits.length ? { ...p, q: hits.find((h) => h.kind === want.kind) ?? hits[0] } : null;
  };
  for (const d of [0, 1, -1, 2, -2, 3, -3]) {
    const hit = matter.passages[id + d]?.file === matter.passages[id]?.file && near(matter.passages[id + d]);
    if (hit) return hit;
  }
  return null;
}

/** Turns figures into exhibits and proof references. Figures from one passage share one exhibit. */
export function cite(named) {
  const exhibits = [];
  const spans = new Map();
  const figures = {};
  for (const f of Object.values(named)) {
    const s = spans.get(f.block) ?? { f, a: f.q.start, z: f.q.end, i: spans.size };
    spans.set(f.block, { ...s, a: Math.min(s.a, f.q.start), z: Math.max(s.z, f.q.end) });
  }
  for (const [block, s] of spans)
    exhibits.push({
      ...(block.cells && block.text.length <= 900
        ? { file: s.f.file.name, at: block.at, quote: block.text }
        : excerpt(s.f.file, block, s.a, s.z)),
      mark: []
    });
  for (const [name, { block, q }] of Object.entries(named)) {
    const i = spans.get(block).i;
    const e = exhibits[i];
    const from = block.text.indexOf(e.quote);
    const raw = q.raw.trim();
    e.mark.push([q.start - from, q.end - from]);
    const nth = quantities(e.quote, { table: !!block.cells })
      .filter((x) => x.raw.trim() === raw && x.start < q.start - from)
      .length;
    figures[name] = { exhibit: i, raw, ...(nth && { nth }) };
  }
  return { exhibits, figures };
}

const plain = (s) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
/**
 * Finds the words a model quoted, starting from the passage it named. Returns an exhibit, or null when the words are
 * nowhere.
 */
export function point(matter, id, words = '') {
  const said = plain(words).replace(/^["'.… ]+|["'.… ]+$/g, '').toLowerCase();
  const here = matter.passages[id];
  if (said.length < 3) return here ? excerpt(here.file, here.block, 0, Math.min(here.block.text.length, 160), 0) : null;
  for (const p of [here, ...matter.passages.slice(1)]) {
    if (!p) continue;
    p.same ??= same(p.block.text); // quotation marks, case and spacing may differ from the page; nothing else may
    const at = p.same.text.indexOf(said);
    if (at >= 0) return excerpt(p.file, p.block, p.same.map[at], p.same.map[at + said.length - 1] + 1);
  }
  const cut = said.split(' ');
  // a model often runs on past the passage
  return cut.length > 6 ? point(matter, id, cut.slice(0, Math.ceil(cut.length * 0.6)).join(' ')) : null;
}
function same(t) { // lower case, straight quotes and single spaces, with a map back to the original positions
  let text = '';
  const map = [];
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    const x = /\s/.test(c) ? ' ' : /[“”]/.test(c) ? '"' : /[‘’]/.test(c) ? "'" : c.toLowerCase();
    if ((x === ' ' && text.endsWith(' ')) || x.length !== 1) continue;
    text += x;
    map.push(i);
  }
  return { text, map };
}
