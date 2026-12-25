// "Maximum Total Leverage Ratio | <= 4.25x | 4.39x | In Compliance": a row that holds a limit, a figure beyond it and a
// verdict that says the limit is kept. Lenders get such rows every quarter, in the certificate of the borrower.
import { BOUND, KEPT, BROKEN, unbracketed } from '../../kernel.js';
import { range, said } from './read.js';

// a column that says how far away the limit is, or what the figure was before
const ASIDE =
  /\b(?:headroom|cushion|margin|variance|excess|shortfall|difference|gap|prior|previous|last|proposed|fallback|walk-?\s?away|target|weight\w*)\b/i;
// "Breach? | No" says that all is well
const TURNED = /\b(?:breach\w*|violat\w*|default\w*|exceed\w*|exceptions?|trigger\w*|issues?|gap|deviat\w*|required|applicable|applies|waiv\w*)\b/i;
const ASKS = /\b(?:compl(?:y|ies|iant|iance)|status|results?|pass(?:ed)?|met|satisf\w+|within|ok|test|outcome|verdict|conclusion)\b|^\W*$/i;
// "Minimum FICO score of the pool | 582" is a result, unless its column is headed "Required"
const HEADED = /\b(?:requir\w+|covenants?|limits?|thresholds?|permitted|allowed|levels?|standards?|criteri\w+|max(?:imum)?|min(?:imum)?|cap|floor)\b/i;
const SIGN = /[<>\u2264\u2265]/;
const FAR = 25; // times: figures so far apart are in other units

export function limits(t, done) {
  const out = [];
  for (const r of range(1, t.rows.length)) {
    const { cells, text, at } = t.rows[r];
    const heading = (c) => {
      for (let y = r - 1; y >= 0; y--) if (!t.grid[y][c] && /\p{L}{2}/u.test(t.textAt(y, c)) && !verdictAt(y, c)) return t.textAt(y, c);
      return '';
    };
    const verdictAt = (y, c) => [KEPT, BROKEN].some((re) => re.test(t.textAt(y, c))) && t.textAt(y, c).length < 40;
    const verdicts = range(1, cells.length).filter((c) => !t.grid[r][c] && verdictAt(r, c));
    if (verdicts.length !== 1) continue;
    const [v] = verdicts;
    if (TURNED.test(heading(v)) || !ASKS.test(heading(v))) continue;
    // the place of a cell in the text of its row
    const start = (c) => cells.slice(0, c).reduce((n, x) => n + x.text.length + 3, 0);
    const way = (c) => {
      const lead = start(c) + Math.max(0, cells[c].text.indexOf(t.grid[r][c].raw.trim()));
      return BOUND.exec(unbracketed(text.slice(0, lead)))?.groups;
    };
    const figures = range(1, cells.length).filter((c) => t.grid[r][c] && !ASIDE.test(heading(c)));
    const bounds = figures.filter((c) => {
      const { most, least } = way(c) ?? {};
      return most || least || (way(c) && !SIGN.test(text) && HEADED.test(heading(c)));
    });
    if (bounds.length !== 1) continue;
    const [c] = bounds;
    const limit = t.grid[r][c];
    const others = figures.filter((k) => k !== c && t.grid[r][k].kind === limit.kind && t.grid[r][k].unit === limit.unit);
    if (others.length !== 1 || done.has(`${r},${others[0]}`)) continue;
    const x = t.grid[r][others[0]];
    t.tally.sums++;
    const most = !!(way(c).most || way(c).upper);
    const beyond = most ? x.lo > limit.value : x.hi < limit.value;
    const inside = most ? x.hi <= limit.value : x.lo >= limit.value;
    const verdict = cells[v].text.trim();
    const kept = KEPT.test(verdict);
    const times = Math.abs(x.value / limit.value);
    if (!(kept ? beyond : inside) || !(times < FAR && times > 1 / FAR) || x.scale !== limit.scale) continue;
    done.add(`${r},${others[0]}`);
    const figure = (k) => {
      const raw = t.grid[r][k].raw.trim();
      const nth = figures.filter((y) => y < k && t.grid[r][y].raw.trim() === raw).length;
      return { exhibit: 0, raw, ...(nth && { nth }) };
    };
    out.push({
      r,
      c: others[0],
      gap: x.value - limit.value,
      rule: 'broken-limit',
      exhibits: [{ file: t.file.name, at, quote: text, mark: [] }],
      proof: { figures: { value: figure(others[0]), limit: figure(c) }, verdict },
      title: kept
        ? `${said(x)} is ${most ? 'above the maximum' : 'below the minimum'} of ${said(limit)}, but the row says "${verdict}"`
        : `${said(x)} keeps to the ${most ? 'maximum' : 'minimum'} of ${said(limit)}, but the row says "${verdict}"`,
      premise: `"${t.name(r)}" is measured by ${said(x)}, and ${said(limit)} is its limit.`,
      ask: kept ? 'Is the limit broken, or is one of the two figures wrong?' : 'Is the limit kept, or is one of the two figures wrong?',
      weight: 88
    });
  }
  return out;
}
