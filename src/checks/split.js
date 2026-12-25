// "(i) Whitfield shall bear fifty percent (50%) of Development Costs (estimated at $47,000,000); and (ii) Cascade shall
// bear fifty percent (50%) of Development Costs (estimated at $23,500,000)": shares that make up one whole, each with its
// amount. The amounts have to be in the same proportion as the shares.
import { figuresOf } from '../quantity.js';
import { sum, remember, known } from './passage.js';

const REACH = 90; // characters between a share and its amount
const BEFORE = 3; // passages before the first share that may name the whole
const LEAST = 0.002;
// "of Development Costs (estimated at": the words say that the amount is the share, and not the whole
const OF =
  /^\W*of\s+(?:the\s+|all\s+|any\s+|such\s+|this\s+|total\s+)*(?<thing>\p{L}[\p{L}\u2019' -]{2,60}?)\s*[(,:\u2013\u2014]*\s*(?:i\.e\.,?|estimated|being|equal|equals|or|which|totall?ing|amounting|=)\s+(?:(?:to|at|is|equals|approximately|about|currently|an?|amount|of)\s+)*$/iu;
const LEAST_OF = /\b(?:more\s+than|at\s+least|less\s+than|up\s+to|exceed\w*|minimum|maximum|over)\s+(?:[\w-]+\s+){0,2}\(?$/i;
// everybody has a salary of their own, and every account a balance
const OWN =
  /\b(?:salar(?:y|ies)|compensation|wages?|bonus(?:es)?|fees?|rents?|pay|price|income|h(?:is|er)|their|its|respective|each|balances?|amounts?|sums?|totals?|values?|proceeds)\b/i;

/** The shares of a passage with the amount that follows each: { p, x, thing, block }. */
function pairs(block) {
  if (block.cells || !block.text.includes('%') || block.text.includes('~~')) return []; // struck out
  const all = figuresOf(block).filter((q) => q.kind !== 'date');
  return all.flatMap((p, i) => {
    const x = all[i + 1];
    if (p.kind !== 'percent' || x?.kind !== 'money' || x.start - p.end > REACH || p.value <= 0) return [];
    const between = block.text.slice(p.end, x.start);
    const thing = OF.exec(between)?.groups.thing.toLowerCase();
    if (!thing || OWN.test(thing) || LEAST_OF.test(block.text.slice(0, p.start))) return [];
    return [{ p, x, thing, block }];
  });
}

/** What the whole is, if this share is right. */
const whole = ({ p, x }) => ({ value: x.value / p.value, lo: x.lo / p.value, hi: x.hi / p.value });
const agree = (a, b) => a.lo <= b.hi * (1 + 1e-9) && b.lo <= a.hi * (1 + 1e-9);

export function* splitAmounts(file, files, tally) {
  let run = [];
  let last = -2;
  for (const [i, block] of file.blocks.entries()) {
    const found = pairs(block);
    if (found.length || i > last + 1) {
      if (i > last + 1 || (run.length && found[0].thing !== run[0].thing)) run = [];
      for (const x of found) if (!run.length || x.thing === run[0].thing) run.push(x);
      if (found.length) last = i;
    }
    if (run.length < 2 || Math.abs(run.reduce((s, x) => s + x.p.value, 0) - 1) > 1e-9) continue;
    const shares = run;
    run = [];
    tally.sums++;
    const first = file.blocks.indexOf(shares[0].block);
    const named = file.blocks
      .slice(Math.max(0, first - BEFORE), first + 1)
      .flatMap((b) => (b.cells ? [] : figuresOf(b).map((q) => ({ ...q, block: b }))))
      .filter((q) => q.kind === 'money' && shares.some((s) => agree(whole(s), q)));
    // the share that the others, or the whole itself, show to be right
    const right = shares.find((s) => named.some((q) => agree(whole(s), q))) ??
      shares.find((s) => shares.filter((o) => agree(whole(o), whole(s))).length > shares.length / 2);
    for (const s of shares) {
      const other = right ?? shares.find((o) => o !== s);
      if (s === other || agree(whole(s), whole(other))) continue;
      const share = Math.abs(whole(s).value / whole(other).value - 1);
      if (share < LEAST || known(tally, file, s.block, s.x)) continue;
      remember(tally, file, s.block, s.x);
      const of = named.find((q) => agree(whole(other), q));
      const why = 'All of them are shares of one amount, and together they are 100%.';
      yield of
        ? sum(file, s.block, s.x, 'b*c', { b: s.p, c: of }, ['b'], why, true)
        : sum(file, s.block, s.x, 'b*c/d', { b: { ...other.x, block: other.block }, c: s.p, d: { ...other.p, block: other.block } }, ['c', 'd'], why, true);
      if (!right) break; // one of two is wrong, and nobody knows which
    }
  }
}

const TOTAL =
  /\b(?:total|aggregate|combined)\s+(?<label>[a-z][\w-]*(?:\s+[a-z][\w-]*){0,3}?)(?:\s+(?:pool|amounts?|payments?|obligations?|liabilit(?:y|ies)|exposure|value))?(?:\s+(?:under|for|of|across|payable)\s+[^$.;]{0,70}?|,\s+(?:based|calculated)\s+on\s+the\s+foregoing,)?\s+(?:is|are|equals?|comes\s+to|amounts\s+to|of)\s*$/i;
const MOST = 14; // items of a list
const ITEM = /^\s*(?:[\u2022\u25cf\u25aa*-]|\(?(?:[a-z]|[ivx]{1,4}|\d{1,3})[.)])\s/i;
// "71. The aggregate delay is 150 days" is a paragraph with a number, and no item
const LISTED = /^\s*(?:[\u2022\u25cf\u25aa*-]|\(?(?:[a-z]|[ivx]{1,4})[.)])\s/i;
const unitOf = (b, q) =>
  q.kind === 'number' ? /^\s*(?:calendar\s+)?(days|months|weeks|shares|units|hours|acres)\b/i.exec(b.text.slice(q.end))?.[1].toLowerCase() : undefined;
const WIDE = 0.25;
// "benchmarked against the comparable median total fee of $0.82"
const ANOTHER =
  /\b(?:median|average|benchmark\w*|comparable|compared|against|versus|prior|previous|last|instead|increased?|reduced?|cap\w*)\b[^.;]*$/i;
/** "CEO: maximum bonus of $210,000; CFO: maximum bonus of $190,000 ... The total maximum bonus pool is $840,000." */
export function* totalOfItems(file, files, tally) {
  for (const [i, block] of file.blocks.entries()) {
    if (block.cells || !/\b(?:total|aggregate|combined)\b/i.test(block.text) || LISTED.test(block.text)) continue;
    for (const t of figuresOf(block)) {
      const unit = unitOf(block, t);
      if ((t.kind !== 'money' && !unit) || !t.value || known(tally, file, block, t)) continue;
      const m = TOTAL.exec(block.text.slice(0, t.start));
      if (!m || ANOTHER.test(block.text.slice(Math.max(0, m.index - 80), m.index))) continue;
      const label = m.groups.label.replace(/\s+/g, '\\s+');
      const each = new RegExp(`(?<!\\b(?:total|aggregate)\\s+)\\b${label}s?(?:\\s+(?:to|in|for|of|at)\\s+[^.;$\\d]{0,40}?)?\\s*(?:of|is|was|were|:|equal\\s+to)\\s*(?:approximately\\s+)?$`, 'i');
      const items = [];
      for (let k = i - 1; k >= 0 && items.length < MOST; k--) {
        const b = file.blocks[k];
        const same = (q) => q.kind === t.kind && unitOf(b, q) === unit && each.test(b.text.slice(0, q.start));
        const mine = b.cells ? [] : figuresOf(b).filter(same);
        if (mine.length !== 1 || !ITEM.test(b.text)) break;
        items.unshift({ ...mine[0], block: b });
      }
      if (items.length < 2) continue;
      tally.sums++;
      const add = (k) => items.reduce((s, q) => s + (unit ? q.value : q[k]), 0);
      const gap = Math.abs(add('value') - t.value);
      if ((add('lo') <= t.hi && t.lo <= add('hi') && !(unit && gap >= 1)) || gap < 0.001 * t.value || gap > WIDE * t.value) continue;
      remember(tally, file, block, t);
      const names = items.map((_, k) => String.fromCharCode(98 + k));
      const parts = Object.fromEntries(items.map((q, k) => [names[k], q]));
      yield sum(file, block, t, names.join('+'), parts, unit ? names : [], 'The total is the sum of the items above it.');
    }
  }
}
