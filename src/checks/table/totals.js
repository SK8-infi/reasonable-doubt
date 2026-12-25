// Finds totals that do not match their lines. A total may cover any run of open lines above it.
import { show } from '../../quantity.js';
import { TOTAL, range, letter, meets, add, rounded, said, slipped, proposal } from './read.js';
import { PARTIAL, totalExplained, lineExplained, withoutBreakdown, dashed } from './innocent.js';

/**
 * "Subtotal \u2014 Rebecca Tanaka" covers the lines that carry this name, wherever they stand, and "Subtotal \u2014 all
 * FT employees (47)" the 47 lines marked "FT". "Common Stock" also covers "Common Stock (Options)". Returns those
 * lines, or none when the label names nobody.
 */
function namesakes(t, r, c, lines) {
  // "2024 | ANNUAL SUBTOTAL" covers the lines marked 2024, and "SUBTOTAL | 10 accounts | >$5M" those marked ">$5M".
  // "Common Stock (Founder)" is common stock too. A line marked "North / South" belongs to neither group, so such a
  // column decides nothing.
  const at = (y, k) => t.textAt(y, k).trim();
  const marked = (y, k, own) => at(y, k) === own || at(y, k).startsWith(`${own} (`);
  const mark = range(0, t.width).find((k) => {
    const own = at(r, k);
    if (own.length >= 40 || !/\p{L}{2}|^[<>\u2264\u2265]|^(?:19|20)\d\d$/u.test(own) || TOTAL.test(own)) return false;
    const mine = lines.filter((y) => marked(y, k, own));
    const others = lines.filter((y) => at(y, k) && !marked(y, k, own));
    return mine.length > 1 && others.length > 0 && !others.some((y) => at(y, k).split(/\s*[\/&,;+]\s*/).includes(own));
  });
  if (mark !== undefined) return lines.filter((y) => marked(y, mark, at(r, mark)));
  const s = t.label(r, c);
  const m =
    /\bsub[-\s]?totals?\b[\s\u2013\u2014:(-]*(?:for\s+|of\s+)?([^()|]{3,60}?)\s*(?:\(|$)/i.exec(s) ??
    /^\W*([^()|]{3,60}?)[\s\u2013\u2014:(-]+sub[-\s]?totals?\b/i.exec(s);
  const who = m?.[1].trim().toLowerCase();
  if (!who) return [];
  const text = (y, k) => (t.grid[y][k] ? '' : t.wordsAt(y, k));
  const column = range(0, t.width).find((k) => lines.some((y) => text(y, k) === who));
  const count = Number(/\((\d{1,3})\)/.exec(s)?.[1]);
  const same = column === undefined
    ? []
    : lines.filter(
        (y) =>
          text(y, column).startsWith(who) &&
          /^\s*(?:$|[\u2013\u2014:(,/-])/.test(text(y, column).slice(who.length))
      );
  if (same.length > 1 || !count) return same;
  const words = new Set(who.split(/[^\p{L}\p{N}]+/u));
  for (const k of range(0, t.width))
    for (const w of words) {
      const marked = lines.filter((y) => t.wordsAt(y, k) === w);
      if (marked.length === count) return marked;
    }
  return [];
}
const SUBTOTAL = /\bsub[-\s]?totals?\b/i;

/**
 * Returns doubts, and marks in `done` the cells they are about. `before` holds the totals of the tables just before
 * this one.
 */
export function totals(t, done, before = []) {
  // `closers` are totals that do not match their lines, with the lines they stand for
  const { rows, grid, width } = t;
  const found = [];
  const off = [];
  const closers = [];
  const loose = new Set(); // "gross" and "less" lines already worked into a net line further down
  // `plain` keeps every line since the last heading, covered or not
  let open = [];
  let memo = [];
  let confirmed = 0;
  let unconfirmed = 0;
  let plain = [];
  // `open` holds lines and totals that no later total has covered; null marks a heading or an empty row a subtotal
  // that is empty in one column covers nothing there
  const inside = new Map();
  const expand = (y, c) =>
    y === null || grid[y][c] || !inside.has(y) || /\d/.test(t.textAt(y, c))
      ? [y]
      : inside.get(y).flatMap((z) => expand(z, c));
  for (let r = 0; r < rows.length; r++) {
    const cols = range(0, width).filter((c) => grid[r][c]);
    if (!cols.length && !t.illegible(r)) {
      open.push(null);
      plain = [];
      continue;
    }
    if (t.gapAbove(r)) {
      open.push(null);
      if (!TOTAL.test(t.name(r))) plain = [];
    }
    const sumCols = cols.filter(
      (c) => c !== t.counter && t.isTotal(r, c) && !t.statistic[c] && grid[r][c].kind !== 'multiple' && grid[r][c].value
    );
    if (r < 2 || !sumCols.length || (t.isMemo(r) && /\bincluded\s+(?:in\s+)?(?:the\s+)?above\b/i.test(t.name(r)))) {
      if (t.isMemo(r)) memo.push(r);
      else {
        open.push(r);
        plain.push(r);
      }
      continue;
    }

    // "Total - screening visit only" repeats one line further up. It covers nothing else, and no later total counts it.
    if (
      sumCols.length > 2 &&
      !SUBTOTAL.test(t.name(r)) &&
      open.some(
        (y) =>
          y !== null &&
          y < r - 1 &&
          !t.isTotal(y, sumCols[0]) &&
          sumCols.every((c) => grid[y][c] && grid[y][c].value === grid[r][c].value)
      )
    ) {
      t.tally.sums++;
      confirmed++;
      continue;
    }
    const items = open.at(-1) === null ? open.slice(0, -1) : open; // a gap right above the total does not separate it
    // A subtotal counts neither the subtotal before it nor the lines of that one.
    const sub = (y) => SUBTOTAL.test(t.name(y));
    const closed = closers.findLast((k) => sub(k.r))?.r ?? -1;
    const last = sub(r)
      ? Math.max(
          items.slice(0, -1).findLastIndex((y) => y !== null && sub(y)),
          items.findLastIndex((y) => y !== null && y < closed)
        )
      : -1;
    const natural = Math.max(items.lastIndexOf(null), last < items.length - 2 ? last : -1) + 1;
    const starts = new Map();
    const columns = [];
    const isLine = (y, c, total) => {
      const q = grid[y][c];
      return q && (q.kind === 'percent' || q.kind === 'multiple') === (total.kind === 'percent');
    };
    // a match that only the rounding of small figures allows says nothing about where the list begins
    const double = new Map();
    const coarse = new Set();
    const all = (s, c) =>
      s === natural ||
      (s > natural && !items.slice(natural, s).some((y) => y !== null && grid[y][c]));
    const vote = (s, c, sum) =>
      sum &&
        sum.hi - sum.lo > 0.03 * Math.abs(sum.value) &&
        !(Math.abs(sum.value - grid[r][c].value) <= 1e-9 * Math.abs(sum.value) && /\d\D*\d/.test(grid[r][c].raw)) &&
        !all(s, c)
        ? coarse.add(c)
        : starts.set(s, (starts.get(s) ?? new Set()).add(c));
    for (const c of sumCols) {
      const total = grid[r][c];
      const sums = []; // for every line the list may begin with: what the lines from there on add up to
      const lines = []; // from the total upwards, so that a long list is built only once
      const figures = [];
      let sum = { lo: 0, hi: 0, value: 0 };
      let mixed = false;
      for (let s = items.length - 1; s >= 0; s--) {
        let stop = false;
        for (const y of expand(items[s], c).reverse())
          if (y !== null && !loose.has(y)) {
            // a figure this reader cannot make sense of
            if (t.unreadable(y, c) && !/^\W*(?:19|20)\d\d\W*$/.test(t.textAt(y, c))) {
              stop = true;
              break;
            }
            if (isLine(y, c, total)) {
              sum = add([sum, grid[y][c]]);
              lines.push([y, c]);
              figures.push(grid[y][c]);
            } else if (grid[y][c]) mixed = true;
          }
        if (stop) break;
        const size = lines.length;
        sums[s] = { sum, size, mixed };
        // One line that equals the total says something only when it stands right above it.
        if (
          (size > 1 || (size && s === items.length - 1)) &&
          (
            meets(sum, total) ||
            meets({ lo: -sum.hi, hi: -sum.lo }, total) ||
            (size > 1 && rounded(total, sum, figures))
          )
        )
          vote(s, c, sum);
      }
      // A total further down may count an earlier total as it is printed, even where that one does not match its own
      // lines.
      if (closers.length) {
        const covered = new Set(closers.flatMap((k) => k.lines));
        const list = [...items.filter((y) => y !== null && !covered.has(y)), ...closers.map((k) => k.r)]
          .sort((p, q) => p - q)
          .filter((y) => isLine(y, c, total))
          .reverse();
        let run = { lo: 0, hi: 0, value: 0 };
        for (const [n, y] of list.entries()) {
          run = add([run, grid[y][c]]);
          if (!n || !meets(run, total)) continue;
          const twice = countedTwice(t, c, closers, list.slice(0, n + 1));
          if (twice === undefined)
            vote(
              Math.max(0, items.findIndex((i) => i !== null && i >= (closers.find((k) => k.r === y)?.lines[0] ?? y))),
              c
            );
          else double.set(c, twice);
          break;
        }
      }
      // The rows right above, whatever they are called: "Total A", "Total B", "Total A and B".
      for (let y = r - 1, run = [], n = 0; y >= 0 && isLine(y, c, total) && n < 12; y--, n++) {
        run = [grid[y][c], ...run];
        if (run.length > 1 && meets(add(run), total)) {
          vote(Math.max(0, items.findIndex((i) => i !== null && i >= y)), c, add(run));
          break;
        }
      }
      columns.push({ c, total, sums, lines });
    }
    const best = [...starts].sort(
      (a, b) => b[1].size - a[1].size || Math.abs(a[0] - natural) - Math.abs(b[0] - natural)
    )[0];
    const closes = !range(r + 1, rows.length).some((y) => grid[y].some(Boolean));
    const grand = closes && ALL.test(t.label(r, sumCols[0]));
    const start = best?.[0] ?? (grand ? wider(columns, items, natural) : undefined) ?? natural;
    const agree = best?.[1].size ?? 0;
    const wrong = [];
    const matched = (c) => coarse.has(c) || [...starts.values()].some((set) => set.has(c));
    let explained = false;
    const excuse = (c, sum, why) => {
      explained = true;
      t.excuse(r, c, sum.value, why);
    };
    // Subtotals one below the other, "Subtotal \u2014 Partners", "Subtotal \u2014 Associates", each cover some of the
    // lines above.
    if (SUBTOTAL.test(t.name(r))) {
      const own = namesakes(t, r, sumCols[0], plain);
      const beside = [r - 1, r + 1].some(
        (y) => rows[y] && SUBTOTAL.test(t.name(y)) && t.name(y) !== t.name(r) && grid[y].some(Boolean)
      );
      const fits =
        own.length > 1 &&
        sumCols.some((c) => meets(add(own.filter((y) => isLine(y, c, grid[r][c])).map((y) => grid[y][c])), grid[r][c]));
      if (own.length > 1 ? fits || !sumCols.every(matched) : beside) {
        const wrong = [];
        for (const c of own.length > 1 && !PARTIAL.test(t.label(r, sumCols[0])) ? sumCols : []) {
          const total = grid[r][c];
          const parts = own.filter((y) => isLine(y, c, total)).map((y) => [y, c]);
          const sum = add(parts.map(([y]) => grid[y][c]));
          const gap = sum.value - total.value;
          const share = Math.abs(gap / total.value);
          if (parts.length < 2 || total.kind === 'percent') continue;
          if (matched(c) || meets(sum, total) || rounded(total, sum, parts.map(([y]) => grid[y][c]))) {
            t.tally.sums++;
            confirmed++;
          } else if (share <= 0.35) {
            const why = totalExplained(t, r, c, { parts, sum, memo, off, before });
            if (why) excuse(c, sum, why);
            else
              wrong.push({
                c,
                total,
                s: { sum, parts, mixed: false },
                gap,
                share,
                swap: swapped(total, sum),
                last: false
              });
          }
        }
        if (wrong.length) found.push({ r, agree: 1, wrong, simple: true, named: true });
        // The lines this subtotal covers are done with. A total below adds up the subtotals.
        const covered = new Set(own);
        open = own.length > 1
          ? open.filter((y) => !covered.has(y))
          : SUBTOTAL.test(t.name(r - 1))
            ? open
            : [...open, null];
        open.push(r);
        continue;
      }
    }
    if (agree) confirmed++;
    t.agrees = agree > 0;
    t.tally.sums += columns.filter(({ c }) => matched(c)).length;
    const stop =
      range(r + 1, rows.length).find((y) => t.gapAbove(y) || TOTAL.test(t.name(y)) || !grid[y].some(Boolean)) ??
      rows.length;
    const under = range(r + 1, stop);

    for (const { c, total, sums, lines: upwards } of columns) {
      if (!sums[start] || matched(c)) continue;
      let s = { ...sums[start], parts: upwards.slice(0, sums[start].size).reverse() };
      if (s.parts.filter(([y]) => grid[y][c].value).length < 2) continue;
      // growth rates and margins do not add up
      if (total.kind === 'percent' && Math.abs(total.value - 1) > 0.005) continue;
      const values = s.parts.map(([y]) => grid[y][c].value);
      // an average, not a sum
      if (
        values.length > 2 &&
        values.every((v) => v >= 0) &&
        total.value >= Math.min(...values) &&
        total.value <= Math.max(...values)
      )
        continue;
      const lower = under.map((y) => grid[y][c]).filter(Boolean);
      // the total stands above its lines
      if (lower.length > 1 && range(2, lower.length + 1).some((n) => meets(add(lower.slice(0, n)), total))) continue;
      if (PARTIAL.test(t.label(r, c))) continue;
      // A total that counts an earlier one as its lines add up, and not as it is printed, shows which figure is wrong.
      const rounding = (s.sum.hi - s.sum.lo + total.hi - total.lo) / 2;
      const mended = off.find(
        (o) => o.c === c && s.parts.some(([y]) => y === o.r) && Math.abs(o.gap + s.sum.value - total.value) <= rounding
      );
      if (mended) {
        mended.witness = r;
        excuse(c, s.sum, `it fits what the lines of "${t.label(mended.r, c)}" add up to`);
        continue;
      }
      const why = totalExplained(t, r, c, { parts: s.parts, sum: s.sum, memo, off, before, closers });
      if (why) {
        excuse(c, s.sum, why);
        continue;
      }
      const kept = withoutBreakdown(t, c, s.parts, total);
      if (kept) {
        const less = add(kept.map(([y]) => grid[y][c]));
        if (meets(less, total)) {
          excuse(c, s.sum, 'a line is listed together with its own breakdown');
          continue;
        }
        s = { ...s, parts: kept, sum: less };
      }
      const gap = s.sum.value - total.value;
      const share = Math.abs(gap / total.value);
      const own = { r, c, gap };
      off.push(own);
      if (share > 0.6) continue;
      const slack = (y) => grid[y][c].hi - grid[y][c].lo + total.hi - total.lo;
      const lines = plain.filter((y) => grid[y][c]);
      const those = s.parts.map(([y]) => y);
      const lineGap = add(lines.map((y) => grid[y][c])).value - total.value;
      const fits = (y, g, k = 1) => grid[y][c].value && Math.abs(k * grid[y][c].value - g) <= k * slack(y);
      // Among many lines some amount always comes close to the difference. It explains something only when the list is
      // short and nothing else fits.
      const only = (list, g, k, most) => {
        const hits = list.length > most ? [] : list.filter((y) => fits(y, g, k));
        return hits.length === 1 ? hits[0] : undefined;
      };
      const left = only(those, gap, 1, 15) ?? (lines.length > 2 ? only(lines, lineGap, 1, 15) : undefined);
      if (share > 0.35 && !agree && left === undefined) continue;
      const sign = left === undefined ? only(those, gap, 2, 8) : undefined;
      // A line that is left out is a doubt only when another column of the same total counts it. Otherwise it is
      // usually meant that way.
      const counted = (y) =>
        columns.some(
          ({ c: k }) =>
            k !== c &&
            grid[y][k]?.value &&
            [...starts].some(([from, set]) => set.has(k) && items.indexOf(y) >= from)
        );
      if (left !== undefined && !counted(left) && noted(t, r, c, left)) {
        excuse(c, s.sum, `it leaves out "${t.name(left)}", and its name or a note says what it covers`);
        continue;
      }
      // "Subtotal (6 investors of $100 million or more)" covers the first six lines of ten.
      if (
        left === undefined &&
        !/\ball\b/i.test(t.label(r, c)) &&
        noted(t, r, c) &&
        runOf(those.map((y) => grid[y][c]), total)
      ) {
        excuse(c, s.sum, 'it covers only some of the lines, and its name or a note says which');
        continue;
      }
      const reason = left !== undefined
        ? lineExplained(t, r, c, left, those)
        : sign !== undefined
          ? lineExplained(t, r, c, sign, those, true)
          : null;
      if (reason) {
        excuse(c, s.sum, reason);
        continue;
      }
      wrong.push({
        c,
        total,
        s,
        gap,
        share,
        left,
        sign,
        swap: swapped(total, s.sum),
        last: stop === r + 1,
        twice: double.get(c),
        own,
        byColumn: left !== undefined && counted(left)
      });
    }
    // Where one column leaves out a line to the cent, another that misses it by a trifle leaves out the same line.
    for (const w of wrong)
      if (w.left === undefined) {
        const y = wrong
          .map((o) => o.left)
          .find(
            (y) =>
              y !== undefined &&
              grid[y][w.c]?.value &&
              Math.abs(w.gap - grid[y][w.c].value) <= 0.002 * Math.abs(w.total.value)
          );
        if (y !== undefined) Object.assign(w, { left: y, byColumn: false });
      }
    if (wrong.length)
      found.push({
        r,
        agree,
        wrong,
        simple: items.length - natural > 1 && items.slice(0, natural).every((y) => y === null)
      });
    if (!agree && !explained) unconfirmed++;
    if (!best && !explained) {
      const own = items.slice(natural).filter((y) => y !== null);
      const last = own.findLastIndex((y) => sumCols.some((c) => t.isTotal(y, c)));
      closers.push({ r, lines: own.slice(last + 1) });
    }
    // A total that nothing explains must not hide its lines from the totals below it.
    if (best || explained) {
      for (let s = natural; s < start; s++)
        if (items[s] !== null && /\b(?:gross|less|accumulated|before)\b/i.test(t.name(items[s]))) loose.add(items[s]);
      inside.set(r, open.slice(start).filter((y) => y !== null));
      open = [...open.slice(0, start), r];
    }
  }

  if (!confirmed && unconfirmed > 2) { // a summary that lists selected totals, not a table that adds up
    for (const { r, wrong } of found)
      for (const w of wrong)
        t.excuse(
          r,
          w.c,
          w.s.sum.value,
          'none of the totals here adds up its lines, so the table shows selected figures'
        );
    return [];
  }
  /**
   * The one line in which a likely slip explains the whole difference: its row shows the right figure elsewhere, or two
   * of its digits are swapped.
   */
  function slip(c, parts, gap) {
    // 360 for 390
    const right = (y) => grid[y][c].value - gap;
    const digits = (q) => q.raw.replace(/\D/g, '');
    const typo = (a, b) => a.length === b.length && [...a].filter((x, i) => x !== b[i]).length === 1;
    const shows = parts.filter(([y]) =>
      grid[y].some(
        (q, k) =>
          k !== c &&
          q?.value &&
          Math.abs(q.value - right(y)) <= 1e-9 * Math.abs(q.value) &&
          typo(digits(q), digits(grid[y][c]))
      ));
    const meant = (y) => show(right(y), grid[y][c].kind, grid[y][c].raw);
    if (shows.length === 1) {
      const [[y]] = shows;
      return `The total is right if "${t.name(y)}" is ${meant(y)}, a figure that stands in the same row.`;
    }
    const turned = parts.length <= 25
      ? parts.filter(([y]) => right(y) > 0 && swapped(grid[y][c], { value: right(y), lo: right(y), hi: right(y) }))
      : [];
    if (turned.length !== 1) return null;
    const [[y]] = turned;
    return `Two swapped digits in "${t.name(y)}" would explain it: ${meant(y)} instead of ${said(grid[y][c])}.`;
  }
  const heading = (k) => {
    const h = grid[0][k] ? '' : t.textAt(0, k).trim();
    return h && h.length < 40 ? `${h} ` : '';
  };
  const beside = (r, { c, total, s }) => {
    const { exhibits, proof } = proposal(t, [r, c], s.parts, s.parts.map((_, i) => letter(i + 1)).join('+'), {});
    return {
      title: `The lines add up to ${show(s.sum.value, total.kind, total.raw)}, but "${t.label(r, c)}" says ${said(total)}`,
      exhibits,
      proof
    };
  };
  return found.flatMap(({ r, agree, wrong, simple, named: byName }) => {
    // With no other column to confirm the layout, accept only plain tables and gaps that look like slips.
    // A grand total under nothing but subtotals adds them up. That needs no second column to confirm it.
    const grand = (w) =>
      /\bgrand\b/i.test(t.label(r, w.c)) &&
      w.s.parts.length > 1 &&
      w.s.parts.every(([y]) => t.isTotal(y, w.c));
    const known = wrong.filter(
      (w) =>
        agree ||
        grand(w) ||
        (
          !w.s.mixed &&
          (
            (simple && r === rows.length - 1) ||
            (simple && (w.share < 0.1 || w.left !== undefined || w.swap)) ||
            (confirmed && (w.share < 0.1 || (w.swap && w.last)))
          )
        )
    );
    if (!known.length) return [];
    // the amount a reader knows the total by
    const { c, total, s, gap, share, left, sign, swap, twice, byColumn, own } = known.sort(
      (a, b) =>
        (a.left !== undefined) - (b.left !== undefined) ||
        (a.share < 0.0005) - (b.share < 0.0005) ||
        (a.total.kind === 'percent') - (b.total.kind === 'percent') ||
        Math.abs(b.total.value) - Math.abs(a.total.value)
    )[0];
    for (const w of wrong) done.add(`${r},${w.c}`);
    const named = (y) => `"${t.name(y)}" (${said(grid[y][c])})`;
    const others = known.length - 1;
    const reason = byName
      ? 'The subtotal is meant to add up the lines that carry its name.'
      : agree
        ? 'The total is meant to add up the lines above it, as it does in other columns of this table.'
        : 'The total is meant to add up the lines above it.';
    const someDashed = s.parts.some(([y]) => dashed(t, y)) && !s.parts.every(([y]) => dashed(t, y));
    const elsewhere = known.slice(1, 4).map((w) => {
      const lines = show(w.s.sum.value, w.total.kind, w.total.raw);
      return `${heading(w.c)}${said(w.total)}, where the lines give ${lines}`;
    });
    const hint = own?.witness !== undefined
      ? `"${t.label(own.witness, c)}" further down fits what the lines give, so the slip is probably in this figure.`
      : twice !== undefined
        ? `The total is right only if ${named(twice)} is counted twice.`
        : left !== undefined
          ? `The total is right if ${named(left)} is left out. Was that intended?`
          : sign !== undefined
            ? `The total is right if ${named(sign)} is taken off instead of added.`
            : swap
              ? 'Two digits look swapped.'
              : slip(c, s.parts, gap);
    return [
      {
        r,
        c,
        gap,
        slack: (s.sum.hi - s.sum.lo + total.hi - total.lo) / 2,
        ...proposal(t, [r, c], s.parts, s.parts.map((_, i) => letter(i + 1)).join('+'), {
          title: left !== undefined
            ? `"${t.label(r, c)}" (${said(total)}) leaves out ${named(left)}`
            : `The lines add up to ${show(s.sum.value, total.kind, total.raw)}, but "${t.label(r, c)}" says ${said(total)}`,
          premise: reason + (someDashed ? ' Lines that begin with a dash count like the others.' : ''),
          ask: left !== undefined
            ? (
                byColumn
                  ? 'Another column counts this line. Was it left out here on purpose?'
                  : 'Was this line left out on purpose?'
              )
            : 'Which figure is wrong, the total or one of the lines?',
          weight: left !== undefined ? (byColumn ? 70 : 45) : share < 0.0005 ? 35 : 85,
          loose: left !== undefined || (!swap && !slipped(total, s.sum.value) && (share > 0.2 || s.parts.length < 3)),
          ...(hint && { hint }),
          ...(others &&
            {
              note: `The same total is off in ${others} other column${others > 1 ? 's' : ''}: ${elsewhere.join('; ')}.`,
              others: known.slice(1).map((w) => beside(r, w))
            })
        })
      }
    ];
  });
}

const CLOSE = 0.1; // a slip leaves a small gap
const ALL = /\b(?:grand|overall)\b|^\W*totals?\W*$/i;
/**
 * "GRAND TOTAL" under several sections covers all of them, not only the last one. Where no run of lines fits it, it is
 * read with the sections that come close, if the last one alone is far away.
 */
function wider(columns, items, natural) {
  const far = (s) =>
    Math.min(...columns.map(({ total, sums }) => (sums[s] ? Math.abs(sums[s].sum.value / total.value - 1) : Infinity)));
  if (columns.length !== 1 || !natural || far(natural) <= CLOSE) return undefined;
  const from = range(0, natural).filter((s) => s === 0 || items[s - 1] === null).map((s) => {
    let k = s;
    while (items[k] === null) k++;
    return k;
  }).filter((k) => columns[0].sums[k]);
  const near = [...new Set(from)].filter((s) => far(s) <= CLOSE);
  // a heading or an empty line at the top adds nothing
  const sums = new Set(near.map((s) => columns[0].sums[s].sum.value));
  return sums.size === 1 ? near.at(-1) : undefined;
}

/**
 * A total may fit only because one amount is in it twice: "Total Funded Debt" often includes the current portion of a
 * loan that "Total Current Liabilities" has counted already. Returns the row of that amount.
 */
function countedTwice(t, c, closers, used) {
  for (const k of closers)
    if (used.includes(k.r)) {
      const own = k.lines.map((y) => t.grid[y][c]).filter(Boolean);
      const more = t.grid[k.r][c].value - add(own).value;
      const y = own.length
        ? range(0, k.lines[0]).find(
            (q) =>
              !used.includes(q) &&
              !t.isTotal(q, c) &&
              t.grid[q][c]?.value &&
              Math.abs(t.grid[q][c].value - more) <= 1e-9 * Math.abs(more)
          )
        : undefined;
      if (y !== undefined) return y;
    }
  return undefined;
}

/**
 * A total that leaves out one line usually says so: in its own name, in the note next to it, or in the note next to the
 * line.
 */
function noted(t, r, c, y = r) {
  const notes = (row) =>
    t.rows[row].cells.filter((x, k) => k > t.grid[row].findIndex(Boolean) && !t.grid[row][k]).map((x) => x.text);
  const long = (x) => (x.match(/\p{L}{2,}/gu) ?? []).length > 3;
  const own =
    t.label(r, c)
      .replace(
        /\b(?:grand|sub|totals?|sum|overall|aggregate|combined|all|amounts?|due|payable|costs?|fees?|price|value|charges?|expenses?|payments?)\b/gi,
        ''
      )
      .match(/\p{L}{3,}/gu) ??
    [];
  return own.length > 1 || notes(r).some(long) || notes(y).some(long);
}

/**
 * True when the first lines, or the last ones, add up to the total. In a long list some run always comes close, so only
 * short lists count.
 */
function runOf(lines, total) {
  const starts = (list) => {
    let sum = list[0];
    return list.slice(1, -1).some((x) => meets((sum = add([sum, x])), total));
  };
  return lines.length <= 15 && (starts(lines) || starts([...lines].reverse()));
}

/** True when swapping two neighbouring digits of the stated figure gives the computed one. */
function swapped(stated, sum) {
  const d = stated.raw.replace(/[^\d]/g, '');
  const unit = Math.abs(stated.value) / Number(d);
  return [...d].some(
    (_, i) =>
      i &&
      d[i] !== d[i - 1] &&
      Math.abs(Number(d.slice(0, i - 1) + d[i] + d[i - 1] + d.slice(i + 1)) * unit - Math.abs(sum.value)) <=
        (sum.hi - sum.lo) / 2 + unit / 1e3
  );
}
