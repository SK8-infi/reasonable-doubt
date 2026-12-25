// "Base Rent shall escalate at three percent (3%) per annum, as follows:" and a table with the rent of every year. The
// rate stands above the table, and most of its lines follow it.
import { quantities, show } from '../../quantity.js';
import { excerpt } from '../../excerpt.js';
import { range, said, proposal } from './read.js';

const RISES = /\b(?:escalat\w*|increas\w*|ris(?:e|es|ing)|bumps?|step\s?-?ups?|grow\w*)\b/i;
const YEARLY = /\b(?:annual(?:ly)?|per\s+(?:annum|year)|each\s+(?:lease\s+|calendar\s+)?year|every\s+year|yearly|compound\w*)\b/i;
const OWN = /\b(?:reset|step\s?-?up|renewal|option|market|abate\w*|free|holdover)\b/i; // a line with a rent of its own
// the rate starts anew in each period, or the rent is set again
const ANEW = /\b(?:within\s+each|reset|fair\s+market|cpi|greater\s+of|lesser\s+of)\b/i;
const BACK = 5; // passages above the table
const FEW = 3; // lines that have to follow the rate
const SAME = 0.0008; // rates that differ by less may be one rate, rounded
const NEAR = 0.04; // a line further away has a rent of its own

export function growth(file, t, done) {
  const { rows, grid, width } = t;
  if (rows.length < 5) return [];
  const at = file.blocks.indexOf(rows[0]);
  const above = file.blocks.slice(Math.max(0, at - BACK), at);
  const lead = above
    .slice(above.findLastIndex((b) => b.cells) + 1)
    .findLast((b) => RISES.test(b.text) && YEARLY.test(b.text));
  if (!lead || ANEW.test(lead.text)) return [];
  const rates = quantities(lead.text).filter((q) => q.kind === 'percent' && q.value > 0 && q.value < 0.2);
  if (new Set(rates.map((q) => q.value)).size !== 1) return [];
  const [rate] = rates;
  const out = [];
  const found = new Set(); // the rates by which the columns rise
  for (const c of range(1, width)) {
    const lines = range(0, rows.length).filter(
      (r) => grid[r][c]?.kind === 'money' && grid[r][c].value > 0 && !t.isTotal(r, c)
    );
    if (lines.length < FEW + 2) continue;
    const step = (k) => {
      const [p, q] = [grid[lines[k - 1]][c], grid[lines[k]][c]];
      const first = grid[lines[0]][c];
      const want = p.value * (1 + rate.value);
      // worked out from the line before, or from the first one without rounding in between
      const whole = first.value * (1 + rate.value) ** k;
      // "3% of the first rent, every year"
      const simple = first.value * (1 + rate.value * k);
      const room = (q.hi - q.lo) / 2 + ((p.hi - p.lo) / 2) * (1 + rate.value) + 1e-9 * want;
      const far = ((first.hi - first.lo) / 2) * (1 + rate.value) ** k + (q.hi - q.lo) / 2 + 1e-9 * want;
      const ways = [[want, room], [whole, far], [simple, far]];
      const [next, ...others] = ways.map(([v, spare]) => Math.abs(v - q.value) <= spare);
      return { k, want, next, fits: next || others.some(Boolean) };
    };
    const rises = (k) => grid[lines[k]][c].value !== grid[lines[k - 1]][c].value;
    /** The one rate by which all these lines rise, if it is another one than the text names. */
    const steady = (list) => {
      if (list.length < FEW + 1) return null;
      const by = list.map(({ k }) => grid[lines[k]][c].value / grid[lines[k - 1]][c].value - 1).sort((x, y) => x - y);
      const mid = by[by.length >> 1];
      return by.every((x) => Math.abs(x - mid) < SAME) && Math.abs(mid - rate.value) > 3 * SAME ? mid : null;
    };
    const steps = range(1, lines.length).map(step);
    const good = steps.filter((s) => s.fits);
    const bad = steps.filter((s) => !s.fits);
    const up = steps.filter(({ k }) => rises(k));
    const other = !up.some((s) => s.next) && steady(up);
    // a column that never rises says nothing
    if (up.length > FEW) found.add(other ? Math.round(other * 400) : 'as the text says');
    if (other) bad.splice(0, bad.length, up[0]);
    else if (!bad.length || good.length < FEW || bad.length > good.length / 2) continue;
    for (const { k, want } of bad) {
      const [r, before] = [lines[k], lines[k - 1]];
      const q = grid[r][c];
      const share = Math.abs(want / q.value - 1);
      // the first years are often without an increase
      if (q.value === grid[before][c].value || OWN.test(rows[r].text)) continue;
      if (share > NEAR || share < 0.0005 || done.has(`${r},${c}`)) continue;
      // the line after a wrong one is off as well, and says nothing new
      if (bad.some((b) => b.k === k - 1) || out.some((d) => d.r === r)) continue;
      done.add(`${r},${c}`);
      const d = proposal(t, [r, c], [[before, c]], 'b*(1+c)', {
        title: `${said(grid[before][c])} plus ${rate.raw.trim()} is ${show(want, q.kind, q.raw)}, not ${said(q)}`,
        premise: other
          ? `The text says that every line is ${rate.raw.trim()} higher than the one before it.`
          : `Every line is ${rate.raw.trim()} higher than the one before it, as ${good.length} other lines are.`,
        ...(other && { hint: `All the lines of the table rise by ${show(other, 'percent', '1.0%')}.` }),
        ask: 'Is this line wrong, or does the increase differ here?',
        weight: 82
      });
      const e = excerpt(file, lead, rate.start, rate.end, 110);
      d.exhibits.push(e);
      const same = quantities(e.quote).filter((x) => x.raw.trim() === rate.raw.trim());
      const nth = same.findIndex((x) => x.start === e.mark[0][0]);
      d.proof.figures.c = { exhibit: d.exhibits.length - 1, raw: rate.raw.trim(), ...(nth > 0 && { nth }) };
      d.proof.whole = ['c'];
      d.proof.rate = true;
      out.push({ r, c, gap: want - q.value, ...d, other });
    }
  }
  // two columns with two rates compare two offers
  return out.some((d) => d.other) && found.size > 1 ? out.filter((d) => !d.other) : out;
}
