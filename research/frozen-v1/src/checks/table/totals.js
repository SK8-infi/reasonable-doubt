// Finds totals that do not match their lines. A total may cover any run of open lines above it.
import { show } from '../../quantity.js';
import { TOTAL, range, letter, meets, add, rounded, proposal } from './read.js';
import { PARTIAL, totalExplained, lineExplained } from './innocent.js';

const MAX = 80;

/** Returns doubts, and marks in `done` the cells they are about. `before` holds the totals of the tables just before this one. */
export function totals(t, done, before = []) {
  const { rows, grid, width } = t, found = [], off = [], closers = []; // `closers` are totals that do not match their lines, with the lines they stand for
  const loose = new Set(); // "gross" and "less" lines already worked into a net line further down
  let open = [], memo = [], confirmed = 0, unconfirmed = 0, plain = []; // `plain` keeps every line since the last heading, covered or not
  // `open` holds lines and totals that no later total has covered; null marks a heading or an empty row
  for (let r = 0; r < rows.length; r++) {
    const cols = range(0, width).filter((c) => grid[r][c]);
    if (!cols.length && !t.illegible(r)) { open.push(null); plain = []; continue; }
    if (t.gapAbove(r)) { open.push(null); if (!TOTAL.test(t.name(r))) plain = []; }
    const sumCols = cols.filter((c) => t.isTotal(r, c) && !t.statistic[c] && grid[r][c].kind !== 'multiple' && grid[r][c].value);
    if (r < 2 || !sumCols.length) { if (t.isMemo(r)) memo.push(r); else { open.push(r); plain.push(r); } continue; }

    const items = open.at(-1) === null ? open.slice(0, -1) : open; // a gap right above the total does not separate it
    const natural = items.lastIndexOf(null) + 1, starts = new Map(), columns = [], isLine = (y, c, total) => { const q = grid[y][c]; return q && (q.kind === 'percent' || q.kind === 'multiple') === (total.kind === 'percent'); };
    const double = new Map(), vote = (s, c) => starts.set(s, (starts.get(s) ?? new Set()).add(c));
    for (const c of sumCols) {
      const total = grid[r][c], sums = [];
      let sum = { lo: 0, hi: 0, value: 0 }, parts = [], mixed = false;
      for (let s = items.length - 1; s >= 0; s--) {
        const y = items[s];
        if (y !== null && !loose.has(y)) {
          if (t.unreadable(y, c) && !/^\W*(?:19|20)\d\d\W*$/.test(t.textAt(y, c))) break; // a figure this reader cannot make sense of
          if (isLine(y, c, total)) { sum = add([sum, grid[y][c]]); parts = [[y, c], ...parts]; } else if (grid[y][c]) mixed = true;
        }
        sums[s] = { sum, parts, mixed };
        // One line that equals the total says something only when it stands right above it.
        if ((parts.length > 1 || (parts.length && s === items.length - 1)) && (meets(sum, total) || meets({ lo: -sum.hi, hi: -sum.lo }, total) || (parts.length > 1 && rounded(total, sum, parts.map(([y]) => grid[y][c]))))) vote(s, c);
      }
      // A total further down may count an earlier total as it is printed, even where that one does not match its own lines.
      if (closers.length) {
        const covered = new Set(closers.flatMap((k) => k.lines)), list = [...items.filter((y) => y !== null && !covered.has(y)), ...closers.map((k) => k.r)].sort((p, q) => p - q).filter((y) => isLine(y, c, total)).reverse();
        let run = { lo: 0, hi: 0, value: 0 };
        for (const [n, y] of list.entries()) {
          run = add([run, grid[y][c]]);
          if (!n || !meets(run, total)) continue;
          const twice = countedTwice(t, c, closers, list.slice(0, n + 1));
          if (twice === undefined) vote(Math.max(0, items.findIndex((i) => i !== null && i >= (closers.find((k) => k.r === y)?.lines[0] ?? y))), c); else double.set(c, twice);
          break;
        }
      }
      // The rows right above, whatever they are called: "Total A", "Total B", "Total A and B".
      for (let y = r - 1, run = [], n = 0; y >= 0 && isLine(y, c, total) && n < 12; y--, n++) { run = [grid[y][c], ...run]; if (run.length > 1 && meets(add(run), total)) { vote(Math.max(0, items.findIndex((i) => i !== null && i >= y)), c); break; } }
      columns.push({ c, total, sums });
    }
    const best = [...starts].sort((a, b) => b[1].size - a[1].size || Math.abs(a[0] - natural) - Math.abs(b[0] - natural))[0];
    const start = best?.[0] ?? natural, agree = best?.[1].size ?? 0, wrong = [], matched = (c) => [...starts.values()].some((set) => set.has(c));
    let explained = false;
    if (agree) confirmed++;
    t.tally.sums += columns.filter(({ c }) => matched(c)).length;
    const stop = range(r + 1, rows.length).find((y) => t.gapAbove(y) || TOTAL.test(t.name(y)) || !grid[y].some(Boolean)) ?? rows.length, under = range(r + 1, stop);

    for (const { c, total, sums } of columns) {
      const s = sums[start];
      if (!s || s.parts.length < 2 || s.parts.length > MAX || matched(c)) continue;
      if (total.kind === 'percent' && Math.abs(total.value - 1) > 0.005) continue; // growth rates and margins do not add up
      const values = s.parts.map(([y]) => grid[y][c].value), gap = s.sum.value - total.value, share = Math.abs(gap / total.value);
      if (values.length > 2 && total.value >= Math.min(...values) && total.value <= Math.max(...values)) continue; // an average, not a sum
      const lower = under.map((y) => grid[y][c]).filter(Boolean);
      if (lower.length > 1 && meets(add(lower), total)) continue; // the total stands above its lines
      if (PARTIAL.test(t.label(r, c))) continue;
      if (totalExplained(t, r, c, { parts: s.parts, sum: s.sum, memo, off, before })) { explained = true; continue; }
      off.push({ c, gap });
      if (share > 0.6) continue;
      const slack = (y) => grid[y][c].hi - grid[y][c].lo + total.hi - total.lo, lines = plain.filter((y) => grid[y][c]), those = s.parts.map(([y]) => y);
      const lineGap = add(lines.map((y) => grid[y][c])).value - total.value, fits = (y, g, k = 1) => grid[y][c].value && Math.abs(k * grid[y][c].value - g) <= k * slack(y);
      const left = those.find((y) => fits(y, gap)) ?? (lines.length > 2 ? lines.find((y) => fits(y, lineGap)) : undefined);
      if (share > 0.35 && !agree && left === undefined) continue;
      const sign = left === undefined ? those.find((y) => fits(y, gap, 2)) : undefined;
      if ((left !== undefined && lineExplained(t, r, c, left, those)) || (sign !== undefined && lineExplained(t, r, c, sign, those, true))) { explained = true; continue; }
      wrong.push({ c, total, s, gap, share, left, sign, swap: swapped(total, s.sum), last: stop === r + 1, twice: double.get(c) });
    }
    if (wrong.length) found.push({ r, agree, wrong, simple: items.length - natural > 1 && items.slice(0, natural).every((y) => y === null) });
    if (!agree && !explained) unconfirmed++;
    if (!best && !explained) { const own = items.slice(natural).filter((y) => y !== null), last = own.findLastIndex((y) => sumCols.some((c) => t.isTotal(y, c))); closers.push({ r, lines: own.slice(last + 1) }); }
    // A total that nothing explains must not hide its lines from the totals below it.
    if (best || explained) { for (let s = natural; s < start; s++) if (items[s] !== null && /\b(?:gross|less|accumulated|before)\b/i.test(t.name(items[s]))) loose.add(items[s]); open = [...open.slice(0, start), r]; }
  }

  if (!confirmed && unconfirmed > 2) return []; // a summary that lists selected totals, not a table that adds up
  return found.flatMap(({ r, agree, wrong, simple }) => {
    // With no other column to confirm the layout, accept only plain tables and gaps that look like slips.
    const known = wrong.filter((w) => agree || (!w.s.mixed && ((simple && r === rows.length - 1) || (simple && (w.share < 0.1 || w.left !== undefined || w.swap)) || (confirmed && (w.share < 0.1 || (w.swap && w.last))))));
    if (!known.length) return [];
    const { c, total, s, gap, share, left, sign, swap, twice } = known.sort((a, b) => (a.left === undefined ? 0 : 1) - (b.left === undefined ? 0 : 1) || b.share - a.share)[0];
    for (const w of wrong) done.add(`${r},${w.c}`);
    const named = (y) => `"${t.name(y)}" (${grid[y][c].raw.trim()})`, others = known.length - 1;
    const hint = twice !== undefined ? `The total is right only if ${named(twice)} is counted twice.` : left !== undefined ? `The total is right if ${named(left)} is left out. Was that intended?` : sign !== undefined ? `The total is right if ${named(sign)} is taken off instead of added.` : swap ? 'Two digits look swapped.' : null;
    return [{ r, c, gap, ...proposal(t, [r, c], s.parts, s.parts.map((_, i) => letter(i + 1)).join('+'), {
      title: left !== undefined ? `"${t.label(r, c)}" (${total.raw.trim()}) leaves out ${named(left)}` : `The lines add up to ${show(s.sum.value, total.kind)}, but "${t.label(r, c)}" says ${total.raw.trim()}`,
      premise: agree ? 'The total is meant to add up the lines above it, as it does in other columns of this table.' : 'The total is meant to add up the lines above it.',
      ask: left !== undefined ? 'Was this line left out on purpose?' : 'Which figure is wrong, the total or one of the lines?',
      weight: left !== undefined ? 45 : share < 0.0005 ? 35 : 85, ...(hint && { hint }), ...(others && { note: `The same total is off in ${others} other column${others > 1 ? 's' : ''}.` }),
    }) }];
  });
}

/**
 * A total may fit only because one amount is in it twice: "Total Funded Debt" often includes the current portion of a loan that
 * "Total Current Liabilities" has counted already. Returns the row of that amount.
 */
function countedTwice(t, c, closers, used) {
  for (const k of closers) if (used.includes(k.r)) {
    const own = k.lines.map((y) => t.grid[y][c]).filter(Boolean), more = t.grid[k.r][c].value - add(own).value;
    const y = own.length ? range(0, k.lines[0]).find((q) => !used.includes(q) && !t.isTotal(q, c) && t.grid[q][c]?.value && Math.abs(t.grid[q][c].value - more) <= 1e-9 * Math.abs(more)) : undefined;
    if (y !== undefined) return y;
  }
  return undefined;
}

/** True when swapping two neighbouring digits of the stated figure gives the computed one. */
function swapped(stated, sum) {
  const d = stated.raw.replace(/[^\d]/g, ''), unit = Math.abs(stated.value) / Number(d);
  return [...d].some((_, i) => i && d[i] !== d[i - 1] && Math.abs(Number(d.slice(0, i - 1) + d[i] + d[i - 1] + d.slice(i + 1)) * unit - Math.abs(sum.value)) <= (sum.hi - sum.lo) / 2 + unit / 1e3);
}
