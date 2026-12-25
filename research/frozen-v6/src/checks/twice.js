// One thing with two figures: "The purchase price is $5,000,000. The buyer pays the purchase price of $5,500,000."
//
// Only in a text of a few sentences. In a long paper the same words often name two things, two loans or two licences:
// over 1,749 sets of papers this check found sixteen such pairs, and not one was a mistake.
import { quantities, figuresOf, readQuantity } from '../quantity.js';
import { WORDS } from '../words.js';
import { excerpt } from '../excerpt.js';
import { brief, sentences } from './passage.js';

const THING =
  '(?:price|rent|fee|salary|deposit|term|rate|amount|cap|limit|premium|budget|deductible|retainer|bonus|commission|penalty|costs?|payment|period|escrow|threshold|commitment|severance|royalty|discount|valuation|value|date|closing|deadline|meeting|hearing|damages|compensation|principal|loan|notice)';
const SMALL =
  '(?!(?:the|a|an|of|in|to|for|and|or|on|at|by|with|under|from|that|which|such|this|any|no|is|its|their|our|your|his|her|each|per)\\b)';
const NAME = `(?<name>(?:${SMALL}[\\p{L}\\d'\\u2019-]+\\s+){0,3}?${THING}(?:\\s+(?:date|amount|price|fee|rate|period|term))?)`;
const OF_THIS = '(?:\\s+of\\s+(?:the|this)\\s+(?:agreement|contract|lease|loan|licen[cs]e|deal|policy|sale))?';
const SAYS = [
  // "The purchase price is $5,000,000", "The closing will take place on March 31, 2026"
  `(?:^\\s*|[.;:!?]\\s+|\\b(?:and|that|but)\\s+)(?:the\\s+|an?\\s+|its\\s+)?${NAME}${OF_THIS}\\s+(?:(?:is|shall\\s+be|will\\s+be|equals|amounts\\s+to|takes\\s+place|(?:will|shall)\\s+(?:take\\s+place|occur))\\s+)(?:(?:fixed|set|scheduled)\\s+(?:at|for)\\s+|equal\\s+to\\s+|on\\s+|for\\s+)?$`,
  // "the buyer pays the purchase price of $5,500,000", "The lease has a term of three years"
  `\\b(?:pays?|receives?|has|have|for|at|bears|with|charges|on|by)\\s+(?<article>the|its|their|an?)\\s+${NAME}\\s+of\\s+$`
].map((s) => new RegExp(s, 'iu'));
// words that give a reason for a second figure
const EXPLAINED =
  /\b(?:increas|reduc|adjust|amend|chang|initial|original|revis|new|previous|prior|former|first|second|third|last|next|then|thereafter|until|after|before|option|if|unless|or|either|minimum|maximum|least|up\s+to|exceed|exampl|illustrat|assum|scenario|propos|offer|counter|estimat|approximat|about|average|remain|outstand|instead|rather|extend|renew|market|standard|less|more|plus|another|other)\w*\b|\bnot\b/i;

/** The plain statements of a text: a name, its figure and its place. */
function* statements(file) {
  for (const b of file.blocks) {
    const all = [...figuresOf(b)];
    for (const m of b.text.matchAll(new RegExp(`\\b(?:${WORDS})(?=\\s+(day|week|month|year)s?\\b)`, 'gi'))) {
      const q = readQuantity(m[0]);
      if (q) all.push({ ...q, start: m.index, end: m.index + m[0].length, unit: m[1].toLowerCase() });
    }
    for (const [from, to] of sentences(b.text)) {
      if (EXPLAINED.test(b.text.slice(from, to))) continue;
      for (const q of all) {
        if (q.start < from || q.end > to || q.rough || (q.kind === 'number' && !q.unit)) continue;
        const said = SAYS.map((re) => re.exec(b.text.slice(from, q.start))).find(Boolean);
        const { name, article } = said?.groups ?? {};
        // "$2,000 per month" and "$24,000 per year" are not two rents
        const per = /^\s*(?:(?:per|an?|each)\s+|\/\s*)(\p{L}+)/iu.exec(b.text.slice(q.end))?.[1].toLowerCase();
        if (name)
          yield {
            name: name.toLowerCase().replace(/\s+/g, ' '),
            like: `${q.kind} ${q.unit ?? ''} ${per ?? ''}`,
            // "an annual fee of $75,000" and "an annual fee of $15,000" are two fees, and "at the rate of $2,000 per
            // meeting" does not say which rate. "The rate is $2,000" does.
            another: article && (/^an?$/i.test(article) || !/\s/.test(name)),
            q,
            block: b
          };
      }
    }
  }
}

const DUTY = /\b(?:is|are|shall|must|will|may|has|have|lasts?|expires?|ends?|starts?|begins?|costs?|pays?|owes?)\b/i;
/** Sentences that are the same but for one figure: "Payment is due in 30 days. Payment is due in 60 days." */
function* sentencesAlike(file) {
  for (const b of file.blocks) {
    const all = figuresOf(b);
    for (const [from, to] of sentences(b.text)) {
      const here = all.filter((q) => q.start >= from && q.end <= to);
      const [q] = here;
      if (here.length !== 1 || q.rough || (q.kind === 'number' && !q.unit) || EXPLAINED.test(b.text.slice(from, to)))
        continue;
      const words = `${b.text.slice(from, q.start)} # ${b.text.slice(q.end, to)}`;
      const name = words.toLowerCase().replace(/[^\p{L}\d#]+/gu, ' ').trim();
      if (name.split(' ').length > 4 && DUTY.test(words)) yield { name, like: q.kind, sentence: true, q, block: b };
    }
  }
}

export function* twoFigures(file, files, tally) {
  if (!brief(file)) return;
  const said = new Map();
  const found = [...statements(file)];
  const other = [...sentencesAlike(file)].filter((s) =>
    !found.some((x) => x.block === s.block && x.q.start === s.q.start));
  for (const s of [...found, ...other]) {
    const key = `${s.name}|${s.like}`;
    const was = said.get(key);
    if (!was) {
      said.set(key, s);
      continue;
    }
    if (was.q.lo <= s.q.hi && s.q.lo <= was.q.hi) {
      tally.sums++;
      continue;
    }
    if (was.another && s.another) continue;
    const raw = (x) => `${x.q.raw.trim()}${x.q.unit ? ` ${x.q.unit}s` : ''}`;
    const passage = (x) => excerpt(file, x.block, x.q.start, x.q.end, 90);
    const [a, b] = [passage(was), passage(s)];
    const figure = (x, e, exhibit) => {
      const nth = quantities(e.quote).filter((y) => y.raw.trim() === x.q.raw.trim() && y.start < e.mark[0][0]).length;
      return { exhibit, raw: x.q.raw.trim(), ...(nth && { nth }) };
    };
    yield {
      rule: 'same-quantity',
      weight: 75,
      title: s.sentence
        ? `One sentence says ${raw(was)}, the same sentence says ${raw(s)}`
        : `The ${s.name} is ${raw(was)} in one place and ${raw(s)} in another`,
      exhibits: [a, b],
      proof: { figures: { a: figure(was, a, 0), b: figure(s, b, 1) } },
      premise: s.sentence ? 'Both sentences speak of the same thing.' : `Both passages speak of the same ${s.name}.`,
      ask: 'Which figure is right?'
    };
  }
}
