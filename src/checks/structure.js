// Checks on how a document holds together: cross-references, definitions, names, blanks and leftovers.
import { partsOf, samePart, standsAlone, BLANK } from '../kernel.js';
import { excerpt } from '../excerpt.js';

// A letter right after the number belongs to it, as in "Section 4A" or in "Section 9.0l", a scan of "9.01".
const REFERENCE = /\b(Sections?|Clauses?)\s+(\d{1,3}(?:\.\d{1,3})*)(?!\.?[\d\p{L}]|-)((?:\s?\([a-z0-9]{1,4}\))*)/giu;
// "Section 9.2 of the Lease", "Section 7.12 thereof": some other document.
const OUTSIDE_AFTER =
  /^\s*of(?:any|the|that|\s+which)\b|^\s+the\s+(?:[A-Z][\w&'’-]*\s+){0,5}(?:Agreement|Indenture|Lease|Plan|Note|Contract)\b|^\s*["“][^"”]{2,80}["”]\s*(?:of|in|to|under)\s|^[^.;]{0,14}?\b(?:OF|TO|UNDER|IN|FROM)\s+(?:THE|THAT|SUCH|ANY|EACH|ITS)\b(?!\s+(?:FOREGOING|EVENT|EXTENT|CASE)\b)|^\s*\([^()]{2,60}\)\s*of\s+(?:the|that|such|an?|any|each|its|[A-Z])|^[^.;]{0,14}?\b(?:of|to|under|in|from)\s+(?:the|that|such|an?|our|their|its|any|each|his|her|["“(]?[A-Z\d])(?![a-z]*\s+(?:foregoing|event|extent|case)\b)|^[^.;]{0,60}\b(?:thereof|therein|thereunder)\b|^[\s,]*thereto\b/;
const OUTSIDE_WORDS =
  /\b(?:Code|CODE|Codified|STATUTES?|REGULATIONS?|ACT|LAWS?|Act|Regulations?|Reg\.|Rules?|ERISA|Statutes?|Laws?|U\.?S\.?C|C\.?F\.?R|CFR|Treas|GAAP|ASC|FASB|UCC|Directive|Ordinance|Constitution|Treaty|IEC|ISO|ASTM|ANSI|IEEE|EN|BS|UL|NIST|Part\s+\d+)\b|\b(?:Agreement|Indenture|Lease|Plan|Note|LPA|MSA|SPA|APA|PSA|DPA|Contract|Policy|Charter|Bylaws|Order|Disclosure\s+(?:Schedules?|Letter))(?:['’]s)?,?\s*\(?$|\b(?:[Aa]ttachment|[Ee]xhibit|[Ss]chedule|[Aa]nnex|[Aa]ppendix)\s+[A-Z\d][\w.-]{0,5},?\s*$/;
// "Sections 5.6.5 and 5.6.6 of the License Agreement", "Section 9.02(c) or 9.02(d) thereof": the words after the list
// say whose sections they are.
const TAIL = '(?:\\s?\\([a-z0-9]{1,4}\\)|\\s?\\([^()]{5,60}\\)|\\s+pp?\\.\\s?\\d+)*';
const MORE = new RegExp(
  `^${TAIL}(?:\\s*(?:,|and|or|through|to|and/or|[-\\u2013])\\s*)+(?:(?:sections?|clauses?|articles?)\\s+)?(?:\\d{1,3}(?:\\.\\d{1,3})*|(?<=articles?\\s+)[ivxlc]+)${TAIL}(?:,\\s*(?:respectively|as\\s+applicable|as\\s+the\\s+case\\s+may\\s+be),?)?`,
  'i'
);
const afterList = (t) => {
  for (let m; (m = MORE.exec(t));) t = t.slice(m[0].length);
  return t;
};
// "SECTION 14.3.1. OF THE LOAN AGREEMENT"
const sentence = (t) => afterList(t).replace(/^\.(?=\s+of\b)/i, '').slice(0, 110).split(/[.;]\s/)[0];
// A sublease speaks of the sections of the lease above it, and an amendment of the paper it changes.
// An amendment that is bound into a larger file speaks of the sections of the agreement it changes.
const AMENDS = /^\W*(?:(?:form\s+of|execution\s+copy|\w+(?:-\w+)?)\s+){0,4}amendment\s+(?:no\.?\s*\d+\s+|\w+\s+)?to\b/i;
const OURS = /^\W*(?:hereof|of\s+this)\b/i;
const UPPER_LEASE = /\b(?:master|prime|over|head|main|underlying|original|primary)[\s-]?lease\b/i;
const CHANGED = /^,?\s*(?:shall\s+be|is|are)\s+(?:hereby\s+)?(?:deemed|amended|deleted|replaced|modified)\b/i;
// A part of the text that was blacked out, such as "[***]", may have held the section.
// Statutes that everybody cites without their name: "Section 16 Officers", "Texas' DTPA Section 17.42".
const FAMOUS = /^\s*(?:officers?|persons?|insiders?|reporting|filers?|filings?|reports?)\b/i;
const ACRONYM = /(?:^|[^\p{L}])\p{Lu}{3,}(?:['’]s?)?,?\s+$/u;
const HIDDEN = /^\W*(?:\d[\d.]*\s*)?\[?\s*(?:\*\s*){2,}\]?\W*$|\[\s*(?:redacted|\*{3,})\s*\]/i;

/**
 * Sections a document points to but does not have. Runs only where the document is complete and nearly all its other
 * references lead somewhere.
 */
export function* deadReferences(file, files, tally) {
  const have = partsOf(file, 'section');
  const tops = new Set([...have].map((x) => +x.split('.')[0]).filter((n) => n < 100));
  const last = Math.max(0, ...tops);
  // an excerpt, or numbering this reader could not see
  if (have.size < 12 || !tops.has(1) || tops.size < 0.8 * last) return;
  if (
    /excerpt/i.test(file.name) ||
    file.blocks.some((b, i) => (i < 6 && /\bexcerpts?\b/i.test(b.text)) || /^\W*\[.*\bomitted\b/i.test(b.text))
  )
    return;
  let good = 0;
  let all = 0;
  // "Section 95.281" is a statute where the sections of the contract are called 9.5
  const long = [...have].some((x) => /\.\d{3}/.test(x));
  // In a text with blacked-out parts, a gap in the numbering may be one of them.
  const hidden = file.blocks.some((b) => HIDDEN.test(b.text));
  const above = (part) => part.split('.').slice(0, -1).join('.');
  const under = (up) =>
    [...have]
      .filter((x) => x.startsWith(`${up}.`) && !x.slice(up.length + 1).includes('.'))
      .map((x) => +x.slice(up.length + 1));
  const outside = new Set();
  const seen = new Map();
  const amends = file.blocks.findIndex((b, i) => i > 5 && b.text.length < 160 && AMENDS.test(b.text));
  for (const [i, b] of file.blocks.entries()) {
    const upper = UPPER_LEASE.test(b.text);
    for (const m of b.text.matchAll(REFERENCE)) {
      const after = sentence(b.text.slice(m.index + m[0].length));
      const before = b.text.slice(Math.max(0, m.index - 60), m.index);
      if (
        OUTSIDE_AFTER.test(after) ||
        OUTSIDE_WORDS.test(before) ||
        OUTSIDE_WORDS.test(after) ||
        FAMOUS.test(after) ||
        (m[1] !== m[1].toUpperCase() && ACRONYM.test(before))
      ) {
        outside.add(m[2]);
        continue;
      }
      // "1 section 40 breaker panel", "the West line of said section 74.35 feet"
      if (
        /^\W*$/.test(b.text.slice(0, m.index)) ||
        /\b(?:this|said|references?\s+to)\s+$|(?<![\d.])\d{1,3}\s+$/i.test(before)
      )
        continue;
      // "the original Section 4.2 shall be renumbered as Section 4.3"
      if (/\b(?:renumbered|redesignated)\s+(?:as|to\s+be|to)\s+(?:new\s+)?$/i.test(before)) {
        outside.add(m[2]);
        continue;
      }
      if ((upper && !/^\s*(?:hereof|of\s+this)\b/.test(after)) || CHANGED.test(after)) {
        outside.add(m[2]);
        continue;
      }
      all++;
      if (samePart(file, 'section', m[2])) good++;
      else if (amends >= 0 && i > amends && !OURS.test(after)) outside.add(m[2]);
      else if (!seen.has(m[2])) seen.set(m[2], { b, m });
    }
  }
  if (all < 6 || good / all < 0.85) return;
  tally.references += good;
  const dead = [];
  for (const [part, { b, m }] of seen) {
    const top = +part.split('.')[0];
    // the parts of this section were not typed as numbers
    if (
      outside.has(part) ||
      (!long && /\.\d{3}/.test(part)) ||
      top >= 100 ||
      top > last + 40 ||
      (part.includes('.') && tops.has(top) && !under(above(part)).length)
    )
      continue;
    // Nobody begins a section with its second part. Where 4.2 exists and 4.1 does not, the number of 4.1 was lost on
    // the way into the file.
    const place = +part.split('.').at(-1);
    const later = under(above(part)).some((n) => n > place);
    if ((later && (hidden || (place < 2 && part.includes('.')))) || standsAlone(file, part)) continue;
    dead.push({
      rule: 'no-such-part',
      weight: 65,
      loose: true,
      title: `It relies on ${m[1].replace(/s$/i, '')} ${part}, which does not exist`,
      exhibits: [excerpt(file, b, m.index, m.index + m[0].length)],
      proof: { kind: 'section', parts: [part] },
      ask: 'Which provision was meant? A reader who follows this reference finds nothing.'
    });
  }
  if (dead.length <= 5) yield* dead; // a paper with many of them describes the sections of another one
}

const ATTACHED =
  /\b(Exhibit|Schedule|Annex|Appendix)\s+([A-Z]{1,2}(?:-\d+)?|\d{1,2}(?:\.\d+)*)\b(?!\s*(?:of|to)\s+(?:the|that|such)\b)/g;
/** Exhibits the text says are attached, while others are attached and these are not. */
export function* missingAttachments(file, files) {
  // one clause by itself is cut from a contract, and its exhibits stay there; a whole contract may come as one line
  if (file.blocks.filter((b) => b.text.trim()).length < 3 && file.blocks.every((b) => b.text.length < 4000)) return;
  for (const kind of ['exhibit', 'schedule', 'annex', 'appendix']) {
    const have = partsOf(file, kind);
    const missing = new Map();
    for (const b of file.blocks)
      for (const m of b.text.matchAll(ATTACHED)) {
        const part = m[2].toUpperCase();
        const before = b.text.slice(Math.max(0, m.index - 70), m.index);
        const after = b.text.slice(m.index + m[0].length, m.index + m[0].length + 30);
        // "Schedule 7.03" belongs to another document when ours are A, B and C
        if (
          m[1].toLowerCase() !== kind ||
          have.has(part) ||
          missing.has(part) ||
          m.index === 0 ||
          (have.size > 1 && ![...have].some((x) => shape(x) === shape(part)))
        )
          continue;
        const cue = have.size > 1
          ? /attached|annexed|(?:set (?:forth|out)|described|listed|specified|shown|named|contained|identified|detailed) (?:on|in)\s*$|in the form of|as\s*$/i
          : /\b(?:attached|annexed|appended)(?:\s+(?:hereto|to this \w+))?\s+(?:as|at|in|is|are)\s*$/i;
        if (!cue.test(before) || OUTSIDE_WORDS.test(before.slice(-40))) continue;
        if (
          /intentionally|omitted|reserved|incorporated by reference|previously filed|form (?:8-k|10-[kq]|s-1)|furnished|\bdeleted\b/i.test(
            b.text
          )
        )
          continue;
        if (
          /^\s*(?:of|to)\s+(?:the|that|such|its)\b/i.test(after) ||
          files.some((f) => new RegExp(`\\b${kind}[\\s_-]*${part}\\b`, 'i').test(f.name) || partsOf(f, kind).has(part))
        )
          continue;
        missing.set(part, excerpt(file, b, m.index, m.index + m[0].length));
      }
    const parts = [...missing.keys()].slice(0, 6);
    const names = parts.map((p) => `${kind[0].toUpperCase()}${kind.slice(1)} ${p}`).join(', ');
    if (parts.length)
      yield {
        rule: 'no-such-part',
        weight: 50,
        title: parts.length > 1
          ? `${names} are mentioned, but they are not here`
          : `${names} is mentioned, but it is not here`,
        exhibits: parts.map((p) => missing.get(p)),
        proof: { kind, parts },
        ask: 'Please send what is missing. Has anyone on our side read it?'
      };
  }
}

const shape = (x) => x.replace(/\d+/g, '0').replace(/[A-Z]+/g, 'A');

const DEFINES = /["“]([A-Z][\w &'’-]{2,48})["”]\s+(?:shall\s+mean|means|is\s+defined\s+as)\s+([^“”]{12,400})/g;
export function* doubleDefinitions(file, files, tally) {
  const terms = new Map();
  const twice = [];
  for (const b of file.blocks)
    for (const m of b.text.matchAll(DEFINES)) {
      if (/^(?:,\s*)?(?:has\s+the\s+meaning|as\s+defined|the\s+meaning|has\s+been)/i.test(m[2])) continue;
      const old = terms.get(m[1]);
      if (!old) {
        terms.set(m[1], { b, m });
        tally.definitions++;
        continue;
      }
      if (old.done || old.b === b) continue;
      old.done = true;
      if ([old.m, m].every((z) => /\bmeans\b/.test(z[0]))) twice.push([old, { b, m }]);
    }
  const quote = (o) => ({
    file: file.name,
    at: o.b.at,
    quote: o.b.text.slice(o.m.index, o.m.index + Math.min(o.m[0].length, 260)),
    mark: [[0, o.m[1].length + 2]]
  });
  for (const [old, now] of twice) {
    // Two wordings are a matter of tidiness. Two figures in the same place, such as "more than 50%" and "more than
    // 65%", are a doubt about the deal, unless many terms are defined twice: then the file holds two agreements.
    const clash = twice.length < 5 && otherFigure(old.b.text.slice(old.m.index), now.b.text.slice(now.m.index));
    yield {
      rule: 'defined-twice',
      weight: clash ? 90 : 70,
      ...(clash && { matters: 'The two definitions use different figures.' }),
      title: `"${now.m[1]}" is defined twice, ${clash ? 'with different figures' : 'in different words'}`,
      exhibits: [quote(old), quote(now)],
      proof: { term: now.m[1] },
      ask: 'Which definition controls, and where does the difference matter?'
    };
  }
}

const FIGURE =
  /^[$€£₹]?\d[\d,.]*%?$|^(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|eighteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:-\w+)?$/i;
/** True when both texts have a figure after the same two words, and it is not the same figure. */
function otherFigure(a, b) {
  const places = (t) => {
    const w =
      t.slice(0, 700)
        .toLowerCase()
        .match(/[$€£₹]?[\p{L}\p{N}][\p{L}\p{N},.'’%-]*/gu)
        ?.map((x) => x.replace(/[.,]+$/, '')) ??
      [];
    const at = new Map();
    w.forEach((x, i) => {
      if (i > 1 && FIGURE.test(x) && !FIGURE.test(w[i - 1])) {
        const k = `${w[i - 2]} ${w[i - 1]}`;
        if (!/\b(?:section|article|rule|title|chapter|clause|page)$/.test(k)) at.set(k, x);
      }
    });
    return at;
  };
  const p = places(a);
  const q = places(b);
  return [...p].some(([k, x]) => q.has(k) && q.get(k) !== x) && ![...p].some(([k, x]) => q.get(k) === x);
}

export function* leftovers(file) {
  const open = file.blocks.filter(
    (b) =>
      BLANK.test(b.text) &&
      !/^\W*(?:by|name|title|date|its|signature|address|witness|attest|dated|print|email|e-mail|phone|facsimile|fax|attention|notary|my commission)\b/i.test(
        b.text
      ) &&
      b.text.replace(/[_\W]/g, '').length > 25
  );
  if (open.length)
    yield {
      rule: 'blank',
      weight: 40,
      title: open.length === 1 ? 'A blank was never filled in' : `${open.length} passages still have blanks to fill in`,
      exhibits: open.slice(0, 3).map((b) => {
        const m = BLANK.exec(b.text);
        return excerpt(file, b, m.index, m.index + m[0].length, 90);
      }),
      proof: { count: open.length },
      ask: 'What belongs here? If this is the signed version, the term is missing.'
    };
  const f = file.facts ?? {};
  const n = f.unread?.length ?? 0;
  if (n)
    yield {
      rule: 'file-fact',
      weight: 60,
      title: `${n} of ${f.pages} pages ${n === 1 ? 'is a picture' : 'are pictures'} and could not be read`,
      exhibits: [],
      proof: { file: file.name, fact: 'unread' },
      ask: 'What do these pages say? Run text recognition (OCR) on the file, so that they are checked too.'
    };
  const some = f.partly?.length ?? 0;
  if (some)
    yield {
      rule: 'file-fact',
      weight: 60,
      title: `${some} of ${f.pages} pages could not be read in full`,
      exhibits: [],
      proof: { file: file.name, fact: 'partly' },
      ask:
        'What do these pages say? Print the file to a new PDF or run text recognition (OCR) on it, so that all of it is checked.'
    };
  if (f.blank?.length)
    yield {
      rule: 'file-fact',
      weight: 60,
      title: f.blank.length === 1
        ? 'The result of a formula is not in the file'
        : `The results of ${f.blank.length} formulas are not in the file`,
      exhibits: [],
      proof: { file: file.name, fact: 'blank' },
      ask:
        'Was this workbook written by a program? Open it in Excel and save it. Then the results are stored and can be checked.'
    };
  if (f.missing)
    yield {
      rule: 'file-fact',
      weight: 60,
      title: `${f.missing} of ${f.pages + f.missing} pages could not be found in the file`,
      exhibits: [],
      proof: { file: file.name, fact: 'missing' },
      ask: 'Is the file complete? If a PDF viewer shows all of its pages, print it to a new PDF and check that one.'
    };
  if (f.pictures)
    yield {
      rule: 'file-fact',
      weight: 60,
      title: f.pictures === 1
        ? 'A picture of the size of a page could not be read'
        : `${f.pictures} pictures of the size of a page could not be read`,
      exhibits: [],
      proof: { file: file.name, fact: 'pictures' },
      ask: 'What do these pages say? Add their text, so that they are checked too.'
    };
  if (f.inserted + f.deleted > 0)
    yield {
      rule: 'file-fact',
      weight: 45,
      title: 'Tracked changes are still open in this file',
      exhibits: [],
      proof: { file: file.name, fact: 'tracked' },
      ask: 'Is this the agreed version? The changes were never accepted or rejected.'
    };
  if (f.hidden?.length)
    yield {
      rule: 'file-fact',
      weight: 50,
      title: 'This file contains hidden content',
      exhibits: [],
      proof: { file: file.name, fact: 'hidden' },
      ask: 'Did the other side mean to send this?'
    };
}
