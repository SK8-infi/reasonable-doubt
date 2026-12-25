// "Net income $12,150,000 | Plus: interest $7,900,000 | Less: gain ($3,100,000) | EBITDA $42,250,000": the words before
// the lines say how the last one comes about, although it is not called a total.
import { quantities, show } from '../../quantity.js';
import { range, letter, meets, add, rounded, said, slipped, proposal, NOTHING } from './read.js';
import { totalExplained, dashed } from './innocent.js';

const PLUS = /^[\s*_\u2022-]*(?:[([]\s*\+\s*[)\]]|\+(?=\s*\p{L})|plus\b|add(?:s|ed|ing)?(?:[\s-]*backs?)?\b)/iu;
const MINUS =
  /^[\s*_\u2022]*(?:[([]\s*[\u2212\u2010-\u2015-]\s*[)\]]|less\b(?!\s+than)|minus\b|deduct(?:s|ed|ions?)?\b|subtract(?:s|ed)?\b)/i;
// the line says that not all of it counts, or that it only repeats something
const PARTLY = /\b(?:lesser|greater|if\s+any|memo|of\s+which|thereof|incl(?:uded|uding|\.))\b/i;
const CAPPED = /\b(?:cap(?:ped|s)?|limit(?:ed)?|up\s+to|not\s+to\s+exceed|maximum)\b/i;
// what the last line is called when there is only one line to add or to take off
const RESULT = /\b(?:net|adjusted|total|balance|remaining|equals?|ending|closing|final|due|payable|proceeds|ebitda|subtotal)\b|=/i;

const BACK = 12; // lines above the first one that the result may start from
const FEW = 12; // lines whose every combination is tried

/** The runs "line, signed lines, result" of a column, as { from, lines, to }. */
function* runsOf(t, c, sign) {
  let from;
  let lines = [];
  for (const r of range(0, t.rows.length)) {
    const q = t.grid[r][c];
    if (!q) {
      // a heading or an empty line inside the run says nothing; a figure that cannot be read ends it
      if (/\d/.test(t.textAt(r, c)) || (sign(r) && !NOTHING.test(t.textAt(r, c).trim()))) from = undefined;
      continue;
    }
    // "\u2014 Renton facility $331,500" only breaks down the line above it
    if (!sign(r) && lines.length && dashed(t, r)) continue;
    if (sign(r)) {
      if (from !== undefined) lines.push([r, sign(r)]);
      continue;
    }
    if (from !== undefined && lines.length && (lines.length > 1 || RESULT.test(t.label(r, c))))
      yield { from, lines, to: r };
    from = r;
    lines = [];
  }
}

/** "Transaction costs (capped at $2,000,000) $2,600,000": less than the line may count. */
function aboveCap(t, r, c) {
  const { text } = t.rows[r];
  if (!CAPPED.test(text)) return false;
  const own = Math.abs(t.grid[r][c].value);
  const caps = quantities(text, { table: true }).filter((q) => q.kind === 'money' && Math.abs(q.value) !== own);
  return !own ? false : !caps.length || caps.some((q) => Math.abs(q.value) < own);
}

const minus = (q) => ({ value: -q.value, lo: -q.hi, hi: -q.lo });
/** Whether some of the figures, at least two and not all, add up to `gap`, and hardly by chance. */
function several(figures, gap, slack) {
  const list = figures.slice(0, FEW);
  const size = list.reduce((s, q) => s + Math.abs(q.value), 0);
  if ((2 ** list.length * 2 * slack) / size > 0.05) return false;
  for (let bits = 3; bits < (1 << list.length) - 1; bits++) {
    const some = list.filter((_, i) => bits & (1 << i));
    if (some.length > 1 && Math.abs(some.reduce((s, q) => s + q.value, 0) - gap) <= slack) return true;
  }
  return false;
}

/** Another way to work out the result that fits: from an earlier line, from several lines, or without the first one. */
function otherwise(t, c, { from, lines, to }, signed, total, sign) {
  const rest = signed.slice(1);
  const fits = (list) => meets(add(list), total);
  if (rest.length > 1 && fits(rest)) return true;
  // "Shortfall (6,835) | Less: collar (500) | (6,335)": what is taken off a negative amount brings it closer to zero
  if (signed[0].value < 0 && fits([signed[0], ...rest.map(minus)])) return true;
  // "$422,700 | actual with escalation ~$431,349": a note names the figure that was used
  const parts = [from, ...lines.map(([r]) => r)];
  for (const [i, r] of parts.entries()) {
    const notes = t.rows[r].cells.filter((x, k) => k > c && !t.grid[r][k]).map((x) => x.text).join(' | ');
    for (const q of quantities(notes, { table: true })) {
      if (q.kind !== total.kind || !q.value) continue;
      const other = signed[i].value < 0 && q.value > 0 ? minus(q) : q;
      if (fits(signed.map((x, k) => (k === i ? other : x)))) return true;
    }
  }
  const above = range(Math.max(0, from - BACK), from)
    .reverse()
    .filter((r) => t.grid[r][c]?.kind === total.kind && !sign(r));
  let run = [signed[0]];
  for (const r of above) {
    if (fits([t.grid[r][c], ...rest])) return true;
    run = [...run, t.grid[r][c]];
    if (fits([...run, ...rest])) return true;
  }
  return false;
}

export function bridges(t, done) {
  const out = [];
  const tested = new Map(); // by run: how many columns fit, and those that do not
  const names = range(0, t.rows.length).map((r) => t.name(r));
  // "+ Taxes", "- Adjustments": a dash is a minus where other lines begin with a plus
  const dashes = names.some((s) => /^\s*\+\s*\p{L}/u.test(s));
  const by = names.map((s) =>
    PLUS.test(s) ? 1 : MINUS.test(s) || (dashes && /^\s*[\u2212\u2010-\u2015-]\s*\p{L}/u.test(s)) ? -1 : 0);
  const sign = (r) => by[r];
  for (const c of range(1, t.width)) {
    if (t.statistic[c]) continue;
    for (const run of runsOf(t, c, sign)) {
      const { from, lines, to } = run;
      const total = t.grid[to][c];
      const parts = [[from, 1], ...lines];
      const figures = parts.map(([r]) => t.grid[r][c]);
      if (!total.value || figures.some((q) => q.kind !== total.kind) || ['percent', 'multiple'].includes(total.kind))
        continue;
      // the numbers of the notes, in a column of their own
      if (total.kind === 'number' && [total, ...figures].every((q) => Math.abs(q.value) < 100 && Number.isInteger(q.value)))
        continue;
      // "Less: discount (500)" and "Less: discount 500" both take 500 off. But where a line has amounts with a minus in
      // other columns, the one without it is added.
      const signed = figures.map((q, i) => {
        const [r, s] = parts[i];
        return s < 0 && q.value > 0 && !t.grid[r].some((x) => x?.kind === q.kind && x.value < 0) ? minus(q) : q;
      });
      const sum = add(signed);
      const key = `${from}-${to}`;
      const state = tested.get(key) ?? tested.set(key, { fits: 0, off: [] }).get(key);
      if (meets(sum, total) || rounded(total, sum, figures)) {
        state.fits++;
        t.tally.sums++;
      } else if (!otherwise(t, c, run, signed, total, sign)) state.off.push({ c, parts, sum, total, signed });
    }
  }
  for (const [key, { fits, off }] of tested) {
    const [from, to] = key.split('-').map(Number);
    // columns that all miss it say that the lines mean something else
    if (off.length > Math.max(1, fits)) continue;
    for (const { c, parts, sum, total, signed } of off) {
      const gap = sum.value - total.value;
      const share = Math.abs(gap / total.value);
      if (done.has(`${to},${c}`) || share < 0.0005 || (share > 0.25 && !slipped(total, sum.value))) continue;
      if (parts.some(([r]) => PARTLY.test(t.label(r, c)) || aboveCap(t, r, c)) || PARTLY.test(t.label(to, c))) continue;
      // Another line right above the first one may belong to it. Then only a column that fits shows how to read the lines.
      if (!fits && from > 0 && t.grid[from - 1][c]?.kind === total.kind && !t.isTotal(from, c)) continue;
      const slack = (total.hi - total.lo + sum.hi - sum.lo) / 2 + 1e-9 * Math.abs(total.value);
      const near = (x) => Math.abs(x - gap) <= slack;
      const left = parts.findIndex((_, i) => i && near(signed[i].value));
      const turned = parts.findIndex((_, i) => i && near(2 * signed[i].value));
      const right = quantities(t.rows[to].text, { table: true }).some((q) => q.kind === total.kind && meets(q, sum));
      const why = (right ? 'its row gives the right amount as well' : null) ??
        totalExplained(t, to, c, { parts: parts.map(([r]) => [r, c]), sum }) ??
        (left < 1 && several(signed.slice(1), gap, slack) ? 'it leaves out some of the lines' : null) ??
        (left > 0 && /\b(?:gross|before|excl\w*|without)\b/i.test(t.label(to, c)) ? 'its name says what it leaves out' : null);
      if (why) {
        t.excuse(to, c, sum.value, why);
        continue;
      }
      const formula = parts
        .map(([r], i) => `${signed[i].value === t.grid[r][c].value ? '+' : '-'}${letter(i + 1)}`)
        .join('')
        .slice(1);
      done.add(`${to},${c}`);
      const name = (i) => `"${t.name(parts[i][0])}" (${said(t.grid[parts[i][0]][c])})`;
      const hint = left > 0
        ? `The result is right if ${name(left)} is left out.`
        : turned > 0
          ? `The result is right if ${name(turned)} counts the other way round.`
          : null;
      out.push({
        r: to,
        c,
        gap,
        ...proposal(t, [to, c], parts.map(([r]) => [r, c]), formula, {
          title: `The lines add up to ${show(sum.value, total.kind, total.raw)}, but "${t.label(to, c)}" says ${said(total)}`,
          premise: 'The line below them is the result of what is added and taken off.',
          ask: 'Which figure is wrong, the result or one of the lines?',
          weight: 84,
          loose: left > 0 || (!fits && share > 0.15 && !slipped(total, sum.value)),
          ...(hint && { hint })
        })
      });
    }
  }
  return out;
}
