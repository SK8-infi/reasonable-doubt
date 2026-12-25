// Checks on the names of parties, across all files. A contract with the wrong "Inc." binds the wrong company.
import { distance } from '../words.js';
import { excerpt } from '../excerpt.js';

const FORMS = {
  inc: 'Incorporated|Inc',
  corp: 'Corporation|Corp',
  llc: 'Limited Liability Company|LLC|L\\.\\s?L\\.\\s?C',
  lp: 'Limited Partnership|LP|L\\.\\s?P',
  llp: 'Limited Liability Partnership|LLP|L\\.L\\.P',
  ltd: 'Private Limited|Pvt\\.? Ltd|Pty\\.? Ltd|Limited|Ltd',
  plc: 'plc|PLC',
  gmbh: 'GmbH',
  ag: 'AG',
  sa: 'S\\.A',
  nv: 'N\\.V',
  bv: 'B\\.V',
  na: 'N\\.A'
};
const FORM = Object.values(FORMS).join('|');
const COMPANY = new RegExp(
  `(?<![\\w'’&-])([A-Z][\\w&'’-]*(?:\\s+(?:&|of|and|[A-Z\\d][\\w&'’-]*)){1,6}?),?\\s+(${FORM})(?![\\w'’-])\\.?`,
  'g'
);
const kindOf = (form) => {
  const f = form.replace(/\s+/g, ' ');
  return Object.keys(FORMS).find((k) => new RegExp(`^(?:${FORMS[k]})$`, 'i').test(f));
};

/** The company names in the files: name without its form, the form, where it stands and how often. */
function companies(files) {
  const all = new Map();
  for (const f of files)
    for (const b of f.blocks)
      for (const m of b.text.matchAll(COMPANY)) {
        const words = m[1].replace(/^(?:(?:The|And|Between|By|Of|From|To|With|For|Whereas|If)\s+)+/i, '');
        const key = words.toLowerCase();
        const form = kindOf(m[2]);
        if (!form || !/\s/.test(words) || /^(?:an?|any|each|said)\s/i.test(words)) continue;
        const forms = all.get(key) ?? new Map();
        const at = m.index + m[0].length - m[0].slice(m[0].indexOf(words)).length;
        const x = forms.get(form) ?? { n: 0, raw: m[0].slice(m[0].indexOf(words)), f, b, at, files: new Set() };
        x.n++;
        x.files.add(f);
        forms.set(form, x);
        all.set(key, forms);
      }
  return all;
}

const pair = (x, y, title, ask, weight) => ({
  rule: 'two-spellings',
  weight,
  title,
  exhibits: [excerpt(x.f, x.b, x.at, x.at + x.raw.length), excerpt(y.f, y.b, y.at, y.at + y.raw.length)],
  proof: { names: [x.raw, y.raw] },
  premise: 'Both names refer to the same party.',
  ask
});
const times = (n) => (n === 1 ? 'once' : `${n} times`);

const OWN =
  /^\W{0,3}(?:an?|the)\s+(?:[\w-]+\s+){0,5}(?:corporation|company|partnership|entity|bank|association)\b|^\W{0,3}(?:an?\s+[\w\s]{0,40})?(?:organi[sz]ed|incorporated|existing)\b/i;
/**
 * One company under two legal forms, such as "Acme Tools, Inc." in the invoice and "Acme Tools LLC" in the report.
 * Groups often have a "X Ltd." and a "X, Inc.", so a file that uses both names knows two companies. The doubt arises
 * only between files.
 */
export function* legalForms(files) {
  if (files.length < 2) return;
  for (const forms of companies(files).values()) {
    const [x, ...rest] = [...forms.values()].sort((a, b) => b.n - a.n);
    for (const y of rest)
      if (
        ![...y.files].some((f) => x.files.has(f)) &&
        !(OWN.test(x.b.text.slice(x.at + x.raw.length)) && OWN.test(y.b.text.slice(y.at + y.raw.length)))
      )
        yield pair(
          x,
          y,
          `"${x.raw}" is also called "${y.raw}"`,
          `Is this one company or two? The first name appears ${times(x.n)}, the second ${times(y.n)}.`,
          65
        );
  }
}

const NAME = /\b([A-Z][a-z]{2,}(?:\s+[A-Z]\.)?\s+[A-Z][a-z]{3,})\b(?=(?:\s+([A-Z][a-z]+))?)/g;
// "America" and "American" are two words, not two spellings
const ENDING = /^(?:['’]?s|es|e|y|n|an|ian|ean|ese|d|ed|ing|r|er|rs|ers|or|al|ic|ly)$/;
const STEM =
  /^(?:|s|es|e|y|ies|ed|ing|ings|ion|ions|ive|al|ial|ical|ic|or|er|ar|rar|ors|ers|ars|rars|ee|ees|ment|able|ance|ence|ant|ent|ity|ship|ships|k|cs|ics|each|such)$/;
const TWINS = new Set(['grantor guarantor', 'grantors guarantors', 'grantee guarantee']);
/** One person or company in two spellings. A word that also appears in lower case is ordinary language, not a name. */
export function* spellings(files) {
  const names = new Map();
  const plain = new Set();
  for (const f of files)
    for (const b of f.blocks) {
      for (const w of b.text.match(/(?<![\p{L}.@-])[a-z]{3,}(?![\p{L}@])/gu) ?? []) plain.add(w);
      for (const m of b.text.matchAll(NAME)) {
        const n = names.get(m[1]) ?? { n: 0, f, b, at: m.index, raw: m[1], next: new Set() };
        n.n++;
        n.next.add(m[2] ?? '');
        names.set(m[1], n);
      }
    }
  const list = [...names.values()].filter(
    ({ raw }) => raw.length >= 9 && raw.split(/\s+/).every((w) => /\.$/.test(w) || !plain.has(w.toLowerCase()))
  );
  if (list.length > 4000) return;
  const seen = new Set();
  for (const x of list)
    for (const y of list) {
      if (x.n < y.n || x === y || x.n < 2 || y.n > x.n / 2 || seen.has(y.raw)) continue;
      const [p, q] = [x.raw.split(/\s+/), y.raw.split(/\s+/)];
      const diff = p.map((w, i) => [w, q[i]]).filter(([u, v]) => u !== v);
      if (p.length !== q.length || diff.length !== 1) continue;
      const [u, v] = diff[0];
      if (!v || u.length < 5 || u[0] !== v[0] || /\d|\./.test(u + v)) continue;
      const [long, short] = u.length > v.length ? [u, v] : [v, u];
      const longer = long.startsWith(short);
      const rest = longer ? long.slice(short.length) : '';
      if (
        longer
          ? ENDING.test(rest) || short.length < 6 || rest.length > 6
          : ENDING.test(long.slice(short.length - 1)) && long.startsWith(short.slice(0, -1)) ||
              distance(u.toLowerCase(), v.toLowerCase()) > (u.length > 7 ? 2 : 1)
      )
        continue;
      let stem = 0;
      while (u[stem] === v[stem]) stem++;
      if (TWINS.has([u, v].map((w) => w.toLowerCase()).sort().join(' '))) continue;
      // "Defense" and "Defensive", "Assignor" and "Assignee"
      if (!longer && [0, 1, 2].some((k) => stem - k >= 5 && [u, v].every((w) => STEM.test(w.slice(stem - k)))))
        continue;
      // "Crescendo Orland Park" is not a misspelt "Crescendo Orlando": the rarer name must stand alone or go on as the
      // other one does.
      if (![...y.next].some((w) => x.next.has(w) || !w)) continue;
      seen.add(y.raw);
      yield pair(
        x,
        y,
        `"${x.raw}" is also written "${y.raw}"`,
        `Is this one party or two? ${x.raw} appears ${times(x.n)}, ${y.raw} ${times(y.n)}.`,
        longer ? 50 : 55
      );
    }
}
