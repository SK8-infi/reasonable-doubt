// The questions put to a language model, and how its answers become doubts the kernel can check.
// The documents come first and the question last, so that providers can cache the documents.
import { cite, point, figureAt } from './matter.js';
import { mentions, evaluate } from '../kernel.js';

const REFER =
  'Passages are numbered in square brackets, like [12]. When you quote, copy at most 15 words exactly as they stand in that passage.';
const FIGURE =
  'Copy every figure exactly as printed, right after the number of the passage it stands in, like [12] $5,000. Never write a figure that is not on the page, and never work one out: a calculator does that afterwards.';
const SCORE =
  'The score, 0 to 100, says how much it would matter to the person who relies on these documents if nobody noticed.';
const SEARCH =
  'search words that would have to appear if it were there: two to five of them, each of one to three plain words, under every name it could have, such as: safety board; DSMB; monitoring committee';
const PLAIN =
  'Write one line per finding and nothing else: no introduction, no headings, no numbering, no closing remark.';

const cells = (line) => line.replace(/^[\s>*•-]+/, '').replace(/\*\*/g, '').split(/\s*\|\s*/).map((x) => x.trim());
const quoteOf = (matter, cell) => {
  const m = /\[(\d+)\]\s*:?\s*(?:["“'](.+)["”']|([^|]*))/.exec(cell ?? '');
  return m ? point(matter, +m[1], m[2] ?? m[3] ?? '') : null;
};
const score = (cell) => {
  const n = /(\d{1,3})\D*$/.exec(cell ?? '');
  return n ? Math.min(100, +n[1]) : 50;
};
const sentence = (s = '') => {
  const t = s.replace(/\s*\[\d+\]/g, '').replace(/^["“\s]+|["”\s]+$/g, '').trim();
  return t ? t[0].toUpperCase() + t.slice(1).replace(/([^.?!])$/, '$1.') : '';
};
const head = (s) => sentence(s).replace(/\.$/, '');

const AMOUNT = String.raw`\(?-?\s?(?:US\$|C\$|A\$|HK\$|[$€£¥₹]|Rs\.?\s?|(?:USD|EUR|GBP|INR|CHF|CAD|AUD)\s?)?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|per\s?cent|bps|thousand|million|billion|trillion|crore|lakh|mm|bn|[xX×KMB])(?![A-Za-z]))?\)?`;
const TERM = new RegExp(String.raw`(?:\[(\d+)\]\s*)?["“]?(${AMOUNT})["”]?`, 'g');
const PLACED = /\[(\d+)\]\s*["“]?([^"”|\[\]]{1,80}?)["”]?\s*(?=$|[|=;+]|\bto\b|\s-\s)/g;
const NAMES = 'abcdefghijklmnopqrstuvwxyz';

/**
 * Reads "[90] $724,364 = [85] $45,864 + [86] $682,500 - $14,000" into a formula over figures that really stand on the
 * page.
 */
function formulaOf(matter, rel) {
  const refs = [];
  const [left, right, extra] = rel.split('=');
  if (!right || extra !== undefined) return null;
  let last = null;
  let lost = false;
  const swap = (s) =>
    s.replace(TERM, (all, id, raw) => {
      if (id) last = +id;
      if (!id && /^\s*\d{1,4}$/.test(raw)) return raw; // a plain constant, such as 12 or 365
      const f = last && figureAt(matter, last, raw);
      if (!f) {
        lost = true;
        return ' ';
      }
      refs.push(f);
      return ` {${NAMES[refs.length - 1]}} `;
    });
  const first = swap(left).replace(/[^{}a-z]/g, '').match(/\{[a-z]\}/g)?.[0];
  const rest = swap(right);
  if (lost || first !== '{a}' || refs.length < 3 || refs.length > 26) return null;
  // What is left between the figures may be operators, brackets and units such as "mg/kg" or "square feet".
  const formula = rest
    .replace(/(?<![{A-Za-z])[A-Za-zµ°²³]+(?:\/[A-Za-zµ]+)*\.?/g, (w) => (/^[x×]$/i.test(w) ? '*' : ' '))
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/[{}\s,]/g, '');
  return /^[a-z\d.+*/()-]+$/.test(formula) && !/[a-z\d]{0}[a-z]{2}/.test(formula) ? { refs, formula } : null;
}

const evaluateSafely = (formula, values) => {
  try {
    const v = evaluate(formula, values);
    return (v.lo + v.hi) / 2;
  } catch {
    return null;
  }
};

function calculation(matter, line) {
  const [kind, rel = '', what = ''] = cells(line);
  const label = /^(?:what|which)\b/i.test(what) ? '' : head(what);
  const name = label ? `${label} does not work out` : undefined;
  const lower = (label || 'the document says so').replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase());
  const build = (rule, named, proof, rest) => {
    if (
      Object.values(named).some((f) => !f) ||
      new Set(Object.values(named).map((f) => f.q.start + f.block.at + f.file.name)).size < 2
    )
      return null;
    const c = cite(named);
    return { rule, weight: 60, exhibits: c.exhibits, proof: { ...proof, figures: c.figures }, title: name, ...rest };
  };
  if (kind === 'DATE' || kind === 'DAYS') {
    const f = [...`${rel} `.matchAll(PLACED)].map((m) => figureAt(matter, +m[1], m[2]));
    if (f.length !== 3) return null;
    return kind === 'DATE'
      ? build(
          'date-shift',
          { to: f[0], from: f[1], period: f[2] },
          { minus: /\s-\s*\[\d+\][^[]*$/.test(rel) },
          {
            premise: `The date is meant to follow from the other date and the period: ${lower}.`,
            ask: 'Is the date right, or the period?'
          }
        )
      : build(
          'day-count',
          { n: f[0], from: f[1], to: f[2] },
          {},
          {
            premise: `The number is meant to be the time between the two dates: ${lower}.`,
            ask: 'Is the count right, or one of the dates?'
          }
        );
  }
  const f = kind === 'CALC' && formulaOf(matter, rel);
  if (f) {
    // a result that is nowhere near the stated figure usually means the wrong figures were put together; ten or a
    // thousand times too much is a real slip
    const [a, ...rest] = f.refs.map((x) => x.q);
    const v = evaluateSafely(f.formula, Object.fromEntries(rest.map((q, i) => [NAMES[i + 1], q])));
    const times = v && a.value ? Math.abs(v / a.value) : 0;
    const off = Math.abs(Math.log10(times || 1e-9));
    if (!v || (a.kind === 'percent' && Math.abs(v) > 20)) return null;
    f.far = off > 0.5 && Math.abs(off - Math.round(off)) > 0.05;
  }
  return f
    ? build(
        'formula',
        Object.fromEntries(f.refs.map((x, i) => [NAMES[i], x])),
        { stated: 'a', formula: f.formula },
        {
          premise: `The first figure is meant to follow from the others: ${lower}.`,
          ask: 'Which of these figures is wrong?',
          ...(f.far && { weight: 20 })
        }
      )
    : null;
}

export const QUESTIONS = {
  // Reads for arithmetic without asking the model to do any.
  sums: {
    scope: 'document',
    ask: (task) => `${REFER} ${FIGURE}

You are preparing a calculator check. ${task}Go through the document from start to end. For every figure that is a RESULT of other figures, write down how it ought to follow from them: totals, differences, products (price times quantity, rate times base, units times rate times time), percentages of something, shares, averages, ratios and multiples, pro-rated amounts, amounts implied by a percentage, growth, balances carried forward, end dates, deadlines and numbers of days. The words or labels of the document must show that the figure is worked out that way; do not guess at a relation. Include figures in running text, not only in tables. Do not judge whether they are right. Skip plain column totals of a table; those are checked already.
Use exactly these forms. Plain constants such as 12 or 365 are allowed.
CALC | [90] $724,364 = [85] $45,864 + [86] $682,500 - [87] $14,000 | total tax for 2021
CALC | [31] $1,440 = [30] $240,000 * [29] 7.2% / 12 | monthly interest
DATE | [7] March 1, 2027 = [5] September 1, 2025 + [6] 18 months | end of the permit
DAYS | [6] 31 days = [5] August 5, 2024 to [5] September 3, 2024 | length of the posting
The right-hand side needs at least two figures. Never write a line that only repeats a figure. ${PLAIN} At most 60 lines, the most important results first. If the document has no such figures, write only NONE.`,
    read: (matter, line) => [calculation(matter, line)]
  },
  // A ledger of what is stated where. The model does not have to notice a conflict; comparing the entries shows it.
  ledger: {
    scope: 'matter',
    ask: (task) => `${REFER} ${FIGURE}

You are building a ledger of facts. ${task}Pick the facts that are stated in more than one place, in different documents or in different passages of one document: amounts, prices, percentages, dates, periods, counts, areas, limits, account and registration numbers, names, titles, roles, addresses, section numbers, defined terms. One fact means exactly one thing: the same item, the same party, the same date or period. The price and the loan are two facts, and so are the figures for two years or for two sites. For each fact, list every place that states it, with the value exactly as printed there. Do not judge, correct or explain. If the same fact is printed differently somewhere, copy it as it is printed there.
FACT | what the fact is | [12] "$1,600,000" | [48] "$1,610,000" | [77] "$1,600,000"
FACT | who prepared the report | [9] "Dana Ortiz" | [210] "Daniel Ortiz"
${PLAIN} At most 70 lines. Write first the facts whose printed values differ, then the most important others.`,
    read(matter, line) {
      const [kind, what, ...rest] = cells(line);
      if (kind !== 'FACT' || rest.length < 2) return [];
      const places = rest
        .map((c) => /\[(\d+)\]\s*["“]?(.*?)["”]?$/.exec(c))
        .filter(Boolean)
        .map((m) => ({ id: +m[1], said: m[2].trim(), f: figureAt(matter, +m[1], m[2]) }))
        .filter((p) => p.said);
      const name = head(what);
      const out = [];
      const base = {
        weight: 60,
        title: name,
        premise: `Both passages state the same fact: ${name.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}.`,
        ask: 'Which one is right?'
      };
      const figures = places.filter((p) => p.f && /\d/.test(p.said));
      const apart = (a, b) => a.hi < b.lo || b.hi < a.lo;
      if (figures.length >= 2 && figures.length >= places.length / 2) {
        const lead = figures.reduce(
          (best, p) => {
            const n = figures.filter((x) => !apart(x.f.q, p.f.q)).length;
            return n > best.n ? { p, n } : best;
          },
          { n: 0 }
        ).p;
        const seen = [];
        for (const p of figures)
          if (p.f.block !== lead.f.block && apart(p.f.q, lead.f.q) && !seen.some((q) => !apart(q, p.f.q))) {
            seen.push(p.f.q);
            const c = cite({ a: lead.f, b: p.f });
            out.push({ rule: 'same-quantity', ...base, exhibits: c.exhibits, proof: { figures: c.figures } });
          }
        return out;
      }
      const texts = places
        .map((p) => ({ ...p, e: point(matter, p.id, p.said) }))
        .filter((p) => p.e && p.said.length > 2);
      const key = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      const [a] = texts;
      const b =
        a &&
        texts.find((p) => {
          const x = key(a.said);
          const y = key(p.said);
          return x !== y && !x.includes(y) && !y.includes(x);
        });
      if (b)
        out.push({
          rule: 'same-fact',
          ...base,
          exhibits: [a.e, b.e],
          proof: { values: [a, b].map((p) => p.e.quote.slice(...p.e.mark[0])) }
        });
      return out;
    }
  },
  clashes: {
    scope: 'matter',
    ask: (task) => `${REFER}

You are a sceptical senior lawyer. ${task}Read every document as a witness who may be mistaken, careless or partial, and find statements that should not be taken as true. Look for: two passages that cannot both be right; a summary, letter, index, tracker, certificate or schedule that misstates the document it describes; a statement of fact that the record contradicts; a wrong name, party, title, reference, label or classification; a figure worked out with the wrong rate, period, base or method; a conclusion, classification or assurance that facts elsewhere in the record speak against; a warning sign that the record mentions and its conclusions pass over; a statement of law that is wrong or out of date; a quotation that leaves something out.
CLASH | [12] "exact words" | [340] "exact words" | what cannot both be right, in one sentence with the details | why it matters | score
WRONG | [12] "exact words" | what is right instead and which rule or source says so, in one sentence | why it matters | score
${SCORE} ${PLAIN} At most 30 lines, the most serious first.`,
    read(matter, line) {
      const c = cells(line);
      const a = quoteOf(matter, c[1]);
      if (!a) return [];
      if (c[0] === 'CLASH') {
        const b = quoteOf(matter, c[2]);
        return [
          b &&
            {
              rule: 'both-said',
              weight: score(c[5]),
              title: head(c[3]),
              exhibits: [a, b],
              proof: {},
              matters: sentence(c[4]),
              ask: 'Which of the two is right?'
            }
        ];
      }
      return [
        c[0] === 'WRONG' &&
          {
            rule: 'said',
            reading: 'wrong',
            weight: score(c[4]),
            title: head(c[2]),
            exhibits: [a],
            proof: {},
            matters: sentence(c[3]),
            ask: 'Check this against its source before relying on it.'
          }
      ];
    }
  },
  missing: {
    scope: 'document',
    ask: (task) => `${REFER}

You are a sceptical senior lawyer. ${task}Say what is NOT in this document but should be. First think of what a specialist expects in a document of this kind: the contents the law or a regulator requires, statutory notices, standard protective clauses and their usual exceptions, definitions of the terms it uses, procedures, thresholds, deadlines, approvals, attachments, disclosures, tests and records, and support for what it claims. Then look for each one, and write down those that are absent or left half done. Also write down facts the document mentions without drawing the consequence it should.
MISSING | what is missing, in one specific sentence | [12] "exact words" showing where it belongs | the law, rule or practice that calls for it | ${SEARCH} | why it matters | score
${SCORE} ${PLAIN} At most 12 lines, the most serious first. Name particular things; do not write that the document could say more about a topic. Leave out formalities. If the document is only background, write only NONE.`,
    read: (matter, line, files) => [absence(matter, line, files)]
  },
  // The same question for the whole matter, from the side of the work these documents are used for.
  needs: {
    scope: 'matter',
    ask: (task) => `${REFER}

You are a sceptical senior lawyer. ${task}List what someone doing this work would need and will not find: evidence, approvals, tests, plans, records, notices, terms and protections that the law, the regulator or good practice calls for here, and that none of the documents contains, or that they mention only in passing.
MISSING | what is missing and from which document, in one specific sentence | [12] "exact words" showing where it belongs | the law, rule or practice that calls for it | ${SEARCH} | why it matters | score
${SCORE} ${PLAIN} At most 25 lines, the most serious first. Name particular things. Leave out formalities.`,
    read: (matter, line, files) => [absence(matter, line, files)]
  },
  gaps: {
    scope: 'matter',
    ask: (task) => `${REFER}

You are a sceptical senior lawyer. ${task}Compare the documents with one another and find what one of them calls for, mentions or contains and another should have but does not: a requirement without evidence that it was met; an item on one list, schedule or index that is missing from another; a term, protection, limit or exception in one document that its counterpart leaves out; a fact known from one document that another fails to disclose; an attachment or record referred to but not here; a person, event or date nobody has accounted for; a question the documents raise and nobody answers.
MISSING | what is missing and from which document, in one specific sentence | [12] "exact words" that call for it or show it exists elsewhere | the document or rule that calls for it | ${SEARCH} | why it matters | score | numbers of the documents it is missing from
${SCORE} ${PLAIN} At most 25 lines, the most serious first.`,
    read: (matter, line, files) => [absence(matter, line, files)]
  },
  unclear: {
    scope: 'document',
    ask: (task) => `${REFER}

You are a sceptical senior lawyer. ${task}Find two things in this document. First, words that can fairly be read in two ways with different results: undefined or vague terms, thresholds that do not say how they are measured, periods without a clear start, unclear triggers, provisions that pull against each other, cases nobody provided for. Second, statements presented as settled that nobody has shown: assumptions, estimates, hearsay, one-sided assertions, missing support, conclusions that go further than their evidence.
UNCLEAR | [12] "exact words" | the question it leaves open, in one sentence with both readings | what turns on it | score
UNPROVEN | [12] "exact words" | what the statement rests on and what is missing, in one sentence | how to check it | score
${SCORE} ${PLAIN} At most 10 lines, the most serious first. If there is nothing serious, write only NONE.`,
    read(matter, line) {
      const c = cells(line);
      const a = quoteOf(matter, c[1]);
      if (!a || !c[2]) return [];
      if (c[0] === 'UNCLEAR')
        return [
          {
            rule: 'said',
            reading: 'unclear',
            weight: score(c[4]),
            title: head(c[2]),
            exhibits: [a],
            proof: {},
            matters: sentence(c[3]),
            ask: 'Which reading was meant?'
          }
        ];
      return [
        c[0] === 'UNPROVEN' &&
          {
            rule: 'said',
            reading: 'unproven',
            weight: score(c[4]),
            title: head(c[2]),
            exhibits: [a],
            proof: {},
            ask: sentence(c[3])
          }
      ];
    }
  }
};

function absence(matter, line, files) {
  const c = cells(line);
  if (c[0] !== 'MISSING' || c.length < 5 || !c[1]) return null;
  // A long phrase or an example text proves nothing when it is not found, so only short search words count.
  const a = quoteOf(matter, c[2]);
  const terms = [...new Set((c[4] ?? '').split(/\s*[;,]\s*/).map((t) => t.replace(/["“”.]/g, '').trim()))]
    .filter((t) => t.length > 2 && t.split(/\s+/).length <= 4 && !/[\d[\]:=]/.test(t.replace(/\b[A-Z]+-?\d+\b/g, '')))
    .slice(0, 8);
  const named = c.length > 7 ? [...c[7].matchAll(/\d+/g)].map((m) => matter.files[+m[0] - 1]).filter(Boolean) : [];
  const where = named.length ? named : files;
  const base = {
    weight: score(c[6]),
    title: head(c[1]),
    matters: sentence(c[5]),
    premise: c[3] ? `It ought to be there: ${sentence(c[3])}` : 'It ought to be there.',
    ask: 'Is it somewhere else, or was it left out?'
  };
  const hits = mentions(where, terms).filter((h) => !a || h.file.name !== a.file || h.block.at !== a.at);
  if (terms.length > 1 && !hits.length)
    return { rule: 'absent', exhibits: a ? [a] : [], proof: { terms, files: where.map((f) => f.name) }, ...base };
  // Something close is there, or the search words were poor. Whether it is enough is a matter of reading, so the
  // passages are shown.
  return a &&
    {
      rule: 'said',
      reading: 'incomplete',
      exhibits: [a],
      proof: {},
      near: hits.slice(0, 5).map((h) => ({ file: h.file.name, at: h.block.at, quote: h.block.text.slice(0, 400) })),
      ...base
    };
}
