// The look of the reports. Colours follow the reader's light or dark setting, and nothing is loaded from outside.

/** The doubts themselves. The web page and the page of evidence use these rules too. */
export const CARDS = `
.count {
  font-size: clamp(1.35rem, 3.6vw, 2rem);
  line-height: 1.2;
  letter-spacing: -.015em;
  margin: 0 0 .75rem;
  max-width: 30ch;
}
.count b { font-size: 1.5em; color: var(--deep); font-variant-numeric: tabular-nums; }
.sum p { max-width: 68ch; margin: 0 0 .5rem; }
.legend {
  list-style: none;
  padding: 0;
  margin: 1.1rem 0 0;
  display: grid;
  gap: .45rem;
  font-size: .9rem;
  color: var(--soft);
}
.legend li { display: grid; grid-template-columns: 6.2rem 1fr; gap: .75rem; align-items: baseline; }
.grade {
  display: inline-block;
  font-size: .78rem;
  font-weight: 650;
  padding: .1rem .5rem;
  border-radius: 3px;
  border: 1.5px solid var(--ink);
  color: var(--ink);
  white-space: nowrap;
  justify-self: start;
}
.g-proved .grade { background: var(--ink); color: var(--card); }
.g-argued .grade { border-style: dashed; border-color: var(--soft); color: var(--soft); }
.doubt {
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 1.1rem 1.25rem 1.2rem;
  margin: 0 0 1rem;
  scroll-margin-top: 1rem;
}
.doubt header {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: .85rem;
  align-items: baseline;
}
.doubt h3 { font-size: 1.1rem; font-weight: 650; line-height: 1.3; margin: 0; }
.no { font-variant-numeric: tabular-nums; color: var(--soft); font-weight: 600; min-width: 1.2rem; }
.tags {
  grid-column: 2;
  margin: .45rem 0 0;
  display: flex;
  gap: .6rem;
  align-items: center;
  flex-wrap: wrap;
}
.kind { font-size: .85rem; color: var(--soft); }
.exhibits { display: grid; gap: .75rem; margin: 1rem 0 .85rem; }
.exhibit { margin: 0; min-width: 0; }
.exhibit figcaption {
  font-size: .8rem;
  color: var(--soft);
  margin-bottom: .3rem;
  overflow-wrap: anywhere;
}
.exhibit b { color: var(--ink); font-weight: 600; }
.doubt blockquote, .small blockquote {
  margin: 0;
  font: 1.02rem/1.6 var(--serif);
  background: var(--bg);
  border-radius: 4px;
  padding: .65rem .85rem;
  overflow-wrap: anywhere;
}
.exhibit mark {
  background: var(--y);
  color: #14201b;
  border-radius: 2px;
  padding: .05em .15em;
  margin: 0 -.05em;
}
.exhibit mark.t1 { background: var(--r); }
.exhibit mark.t2 { background: var(--b); }
.grid { overflow-x: auto; border: 1px solid var(--line); border-radius: 4px; }
.grid table {
  border-collapse: collapse;
  width: 100%;
  font-size: .86rem;
  font-variant-numeric: tabular-nums;
}
.grid td, .grid th {
  padding: .38rem .6rem;
  border-top: 1px solid var(--line);
  text-align: left;
  vertical-align: top;
  max-width: 22rem;
}
.grid tr:first-child > * { border-top: 0; }
.grid th { color: var(--soft); font-weight: 400; width: 2.5rem; background: var(--bg); }
.grid td.n { text-align: right; white-space: nowrap; }
.grid tr.result td { font-weight: 650; }
.working { font: .9rem/1.5 var(--mono); margin: 0 0 .85rem; overflow-wrap: anywhere; }
.doubt dl { margin: 0; display: grid; gap: .35rem; }
.line { display: grid; grid-template-columns: 4.5rem 1fr; gap: .75rem; }
.line dt { color: var(--soft); font-size: .88rem; }
.line dd { margin: 0; max-width: 68ch; }
.line:last-child dd { font-weight: 600; }
.small {
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: .65rem .9rem;
  margin-bottom: .5rem;
}
.small summary { cursor: pointer; }
.small summary span { color: var(--soft); font-size: .85rem; }
.small[open] summary { margin-bottom: .75rem; }
.ask li { margin-bottom: .6rem; max-width: 72ch; }
.gone { margin: 0; padding-left: 1.1rem; }
.gone li { margin-bottom: .5rem; }
.gone span { color: var(--soft); font-size: .85rem; }
h2 + .kind { margin: -.6rem 0 1rem; max-width: 68ch; }
.rows summary {
  cursor: pointer;
  padding: .38rem .6rem;
  border-top: 1px solid var(--line);
  color: var(--soft);
  font-size: .86rem;
}
.rows table { border-top: 1px solid var(--line); }
.grid .follow td { max-width: none; padding: .6rem .75rem; }
.grid .follow tr:first-child td { color: var(--soft); }
.follow a { color: inherit; font-weight: 600; text-decoration: none; }
.follow a:hover { text-decoration: underline; }
.follow q { color: var(--soft); font: .95rem/1.5 var(--serif); }
.grid:has(.follow) { background: var(--card); margin-bottom: 1rem; }
.f-repeated b { color: #b3341d; }
.f-raised b { color: var(--deep); }
@media (prefers-color-scheme: dark) {
  .f-repeated b { color: #f39482; }
}
@media (max-width: 34rem) {
  .doubt { padding: .9rem .85rem; }
  .line { grid-template-columns: 1fr; gap: 0; }
  .legend li { grid-template-columns: 1fr; gap: .2rem; }
}
@media print {
  .doubt { break-inside: avoid; }
}
`;

/** The page around them, for a report that is saved as a file. */
export const PAGE = `
:root {
  color-scheme: light dark;
  --bg: #e9eeec;
  --card: #fbfdfc;
  --ink: #14201b;
  --soft: #52625a;
  --line: #c9d4ce;
  --deep: #0c5840;
  --y: #ffe15c;
  --r: #ffab9b;
  --b: #c4e0ff;
  --sans: "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
  --serif: Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif;
  --mono: ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0e1512;
    --card: #16201b;
    --ink: #e4ede8;
    --soft: #9db0a6;
    --line: #2b3a33;
    --deep: #74d6b1;
    --y: #ecca3c;
    --r: #f39482;
    --b: #8fbcea;
  }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 var(--sans); }
main { max-width: 60rem; margin: 0 auto; padding: 1.5rem 1rem 5rem; }
h1, h2 { line-height: 1.25; text-wrap: balance; margin: 0; }
h1 { font-size: 1.2rem; letter-spacing: -.01em; }
h1 mark { background: var(--y); color: #14201b; padding: .05em .2em; border-radius: 2px; }
h2 { font-size: 1.2rem; margin: 2.75rem 0 1rem; }
.sum { margin-top: 1.5rem; }
footer { margin-top: 3rem; color: var(--soft); font-size: .88rem; max-width: 68ch; }
a { color: var(--deep); }
:focus-visible { outline: 3px solid var(--deep); outline-offset: 2px; }
@media print {
  body { background: #fff; }
}
`;
