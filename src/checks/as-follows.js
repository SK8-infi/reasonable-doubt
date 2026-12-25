// "The total reserves are $6.8 million. The individual reserves are as follows: Radcliffe \u2014 $7.2 million; Delgado \u2014
// $3.0 million; DEQ \u2014 $600,000." The amount that is called a total, and a list in which every item names its own.
import { figuresOf } from '../quantity.js';
import { sum, remember, known, oneCurrency } from './passage.js';

const WHOLE = /\b(?:total|aggregate|overall|combined)\b[^$\u20ac\u00a3\u20b9;]{0,190}$/i;
const LIST = /\b(?:as\s+follows|consist(?:s|ing)\s+of|comprised\s+of|comprising|allocated\s+(?:as|among)[^:;]{0,40}|broken\s+down\s+as)\s*:\s*/i;
const ITEM = /^\s*(?:and\s+|or\s+)?(?:\([a-z\d]{1,4}\)\s*)?(?<name>\p{L}[^$\u20ac\u00a3\u20b9:;\u2014\u2013]{0,70}?)\s*(?::|\u2014|\u2013|-)\s*$/u;
// the items are no parts of the total, or not all of them
const NOT_ALL =
  /\b(?:includ\w+|among\s+others|principally|e\.g|such\s+as|certain|examples?|largest|top|up\s+to|maximum|cap|remaining|balance(?!\s+sheet)|less|net\s+of|respectively|per\s+(?:year|month|annum|share|unit))\b/i;
const FAR = 1.7; // times: "$6.8 million" for lines of $10.8 million

export function* asFollows(file, files, tally) {
  for (const b of file.blocks) {
    if (b.cells || !/\b(?:total|aggregate|overall|combined)\b/i.test(b.text)) continue;
    const list = LIST.exec(b.text);
    if (!list) continue;
    const start = list.index + list[0].length;
    const all = figuresOf(b).filter((q) => q.kind === 'money');
    const wholes = all.filter((q) => q.end <= list.index && WHOLE.test(b.text.slice(0, q.start)));
    if (wholes.length !== 1 || all.filter((q) => q.end <= list.index).length !== 1) continue;
    const [whole] = wholes;
    if (known(tally, file, b, whole) || !whole.value) continue;
    // the items end with a semicolon, and the list with a full stop
    const items = [];
    let from = start;
    for (const m of [...b.text.slice(start).matchAll(/;|\.(?=\s+\p{Lu}|\s*$)|$/gu)]) {
      const to = start + m.index;
      const own = all.filter((q) => q.start >= from && q.end <= to);
      if (own.length !== 1 || !ITEM.test(b.text.slice(from, own[0].start))) break;
      items.push(own[0]);
      from = to + 1;
      if (m[0] !== ';') break;
    }
    if (items.length < 2 || items.length > 14 || !oneCurrency([whole, ...items])) continue;
    // an item that could not be read
    const rest = /^(?:[^.]|\.(?!\s+\p{Lu}))*/u.exec(b.text.slice(from))[0];
    if (rest.includes(';') || (b.text[from - 1] === ';' && all.some((q) => q.start >= from && q.start < from + rest.length))) continue;
    if (NOT_ALL.test(b.text.slice(whole.end, start)) || NOT_ALL.test(b.text.slice(Math.max(0, whole.start - 90), whole.start)))
      continue;
    const add = (k) => items.reduce((s, q) => s + q[k], 0);
    tally.sums++;
    remember(tally, file, b, whole);
    const times = add('value') / whole.value;
    if ((add('lo') <= whole.hi && whole.lo <= add('hi')) || Math.abs(times - 1) < 0.001 || times > FAR || times < 1 / FAR) continue;
    const names = items.map((_, i) => String.fromCharCode(98 + i));
    yield sum(file, b, whole, names.join('+'), Object.fromEntries(items.map((q, i) => [names[i], q])), [], 'These are all the parts of the total.');
  }
}
