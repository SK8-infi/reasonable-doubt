// Amounts that a paper gives a name: "Purchase Price" means $5,000,000; $5,000,000 (the "Purchase Price"); Purchase
// Price: $5,000,000; The purchase price is $5,000,000. A share of such an amount can then be checked wherever the paper
// states one.
import { figuresOf } from './quantity.js';
import { SIGN } from './currency.js';
import { once } from './once.js';

// what an amount of money can be called
const THING =
  '(?:price|rent|fee|fees|salary|deposit|amount|cap|limit|premium|budget|deductible|retention|retainer|bonus|commission|commitments?|consideration|costs?|payment|escrow|holdback|threshold|valuation|value|basket|reserve|damages|compensation|principal|balance|loan|facility|revenue|income|ebitda|equity|assets|debt|proceeds|contribution|investment|award|settlement|sales|spend|capital|turnover|profit|estate)';
const CAPS = "\\p{Lu}[\\p{L}\\d\\u2019'/&-]*";
const TERM = `${CAPS}(?:\\s+(?:(?:of|for|and|in|to)\\s+(?:the\\s+)?)?${CAPS}){0,5}?`;
const SMALL =
  "(?!(?:the|a|an|of|in|to|for|and|or|on|at|by|with|under|from|that|which|such|this|any|no|is|its|their|our|your|his|her|each|per|than|as)\\b)[\\p{Ll}][\\p{L}\\d\\u2019'-]*";
const PLAIN = `(?:${SMALL}\\s+){0,3}${THING}`;
const SUM =
  '(?:(?:an?|the)\\s+(?:(?:aggregate|total|initial|fixed)\\s+)?(?:amount|sum|price|fee|principal\\s+amount)\\s+(?:of|equal\\s+to)\\s+|cash\\s+(?:in\\s+the\\s+amount\\s+)?of\\s+)?';
const IS = '(?:is|was|shall\\s+be|will\\s+be|equals|shall\\s+equal)';
// "Fifty-Two Million Dollars ($52,000,000)"
const SPELLED =
  '(?:[A-Z][A-Za-z]*(?:[\\s,-]+[A-Za-z]+){0,16}?\\s+(?:and\\s+(?:no|\\d{1,2})/100\\s+)?(?:[Dd]ollars|DOLLARS|[Ee]uros?|[Pp]ounds|[Rr]upees)(?:\\s+and\\s+[A-Za-z-]+(?:\\s+[A-Za-z-]+)?\\s+[Cc]ents)?\\s*\\((?:US)?\\s*)?';
const BEFORE = [
  // "Purchase Price" means $5,000,000
  new RegExp(
    `["\\u201c](?<name>${TERM})["\\u201d]\\s*\\)?\\s*(?:(?:shall\\s+)?means?|shall\\s+be|is|:)\\s*,?\\s*${SUM}${SPELLED}$`,
    'u'
  ),
  // "Purchase Price" has the meaning in Section 2.1; initially equal to the Base Price ($5,000,000
  new RegExp(
    `^\\W*(?:\\([a-z\\d]{1,4}\\)\\s*)?["\\u201c](?<name>${TERM})["\\u201d][^$.]{0,60}(?:\\.\\d[^$.]{0,40})?\\bequal\\s+to\\s+(?:the\\s+${TERM}\\s*)?\\(?\\s*$`,
    'u'
  ),
  // Purchase Price: $5,000,000
  new RegExp(`(?:^|[|\\n]\\s*|\\.\\s+)[*_\\s\\u2022-]*(?<name>${TERM})[*_\\s]*[:|][*_\\s]*$`, 'u'),
  // The Purchase Price is $5,000,000
  new RegExp(
    `(?:^|[.;:]\\s+|\\b[Tt]he\\s+(?:proposed\\s+|total\\s+|aggregate\\s+)?)(?<name>${TERM})(?:\\s+of\\s+the\\s+${CAPS})?\\s+${IS}\\s+${SUM}${SPELLED}$`,
    'u'
  ),
  new RegExp(`(?:^|[.;:]\\s+)[Tt]he\\s+(?<name>${PLAIN})\\s+${IS}\\s+${SUM}$`, 'u'),
  // at an initial public offering price of $18.00: three words leave little doubt which price is meant
  new RegExp(`\\b(?:an?|the)\\s+(?<name>(?:[a-z][a-z-]+\\s+){2,4}${THING})\\s+of\\s+$`, 'u')
];
const LOWER = BEFORE.length - 1;
// $5,000,000 in cash (the "Purchase Price")
const AFTER = new RegExp(
  `^(?:\\s+(?!plus|less|per|and|or|minus)[^<>.;:()\\d]{0,50}?)?\\s*\\((?:(?:such\\s+amount|collectively|together|in\\s+the\\s+aggregate),?\\s+)?(?:the\\s+)?["\\u201c](?<name>${TERM})["\\u201d]\\s*\\)`,
  'u'
);
// a figure that only belongs to a time or a unit, a range or the start of a sum
const PART =
  /^\s*(?:(?:per|a|an|each|every|plus|less|minus|to|or|and|x|through)\b|[-\u2013/+*\u00d7]|(?:of|in)\s+(?:which|excess))/i;
// "Purchase Price: $5,000,000 (five million dollars)", "Purchase Price: $5,000,000 in cash, payable at Closing". In
// "Purchase Price: $67.0M cash at closing" the amount may be a part.
const ENDS =
  /^\s*(?:\([^()]{3,140}\b(?:dollars?|euros?|pounds?|rupees?)\b[^()]{0,30}\)\s*)?(?:USD\b\s*)?[*_]*\s*(?:$|[|\n.;,]|(?:in\s+(?:cash|immediately)|payable|due|fixed)\b)/i;
const nameOf = (s) => s.replace(/^(?:The|A|An|Such|This)\s+/, '').replace(/\s+/g, ' ').trim();
const MONEY = new RegExp(`\\b${THING}\\b`, 'i');
const AMOUNT = new RegExp(`${SIGN}\\d`, 'i');

/** The amounts that a passage gives a name, as { name, q }. */
function amountsIn(block) {
  const out = [];
  const { text } = block;
  const all = figuresOf(block);
  // a row that compares two amounts
  if (block.cells && new Set(all.filter((q) => q.kind === 'money').map((q) => q.value)).size > 1) return out;
  for (const q of all) {
    if (q.kind !== 'money' || q.rough || q.value <= 0) continue;
    const before = text.slice(Math.max(0, q.start - 160), q.start);
    const after = text.slice(q.end, q.end + 160);
    const i = BEFORE.findIndex((re) => re.test(before));
    // the price of a share is one amount when its name has three words
    if (PART.test(after) && !(i === LOWER && /^\s*per\s+share\b/i.test(after))) continue;
    if (i === 2 && !ENDS.test(after)) continue;
    const m = BEFORE[i]?.exec(before) ?? AFTER.exec(after);
    const name = m && nameOf(m.groups.name);
    if (name?.length > 5 && MONEY.test(name)) out.push({ name, q });
  }
  return out;
}

/** The amounts that a file gives a name, each with the one figure and the first passage that states it. */
export const amounts = once((file) => {
  const all = new Map();
  for (const b of file.blocks) {
    if (!AMOUNT.test(b.text)) continue;
    for (const { name, q } of amountsIn(b)) {
      const was = all.get(name);
      // a name with two figures stands for two things, or for none that can be trusted
      if (was === undefined) all.set(name, { name, q, block: b });
      else if (was && !(was.q.lo <= q.hi && q.lo <= was.q.hi)) all.set(name, null);
    }
  }
  return new Map([...all].filter(([, x]) => x));
});
