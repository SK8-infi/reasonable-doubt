# Contributing

## Report a false alarm

This is the most useful thing you can send. Open an issue with

- the sentence or the table that was misread. Take out names and anything confidential, but keep the figures, the dates and the layout,
- what the tool said,
- why the document is right.

Report a contradiction that the tool missed in the same way. It should be one that a calculator, a calendar or a search can prove.

## Change the code

You need Node.js 20 or later. There is nothing to install.

```
npm test          run all tests
npm run build     put the browser pages together
npm run page      open them at http://localhost:4173
npm run browser   use the finished page in Chrome or Edge, without a network
```

- **Every false alarm gets a test.** Its name is a sentence that says what must not happen, such as "a total that is stated in thousands is not a contradiction".
- **No dependencies.** The engine has to run in a browser page without a server.
- **The kernel stays small.** A check may only propose. What counts as proof is decided in [`src/kernel.js`](src/kernel.js), and that file should be readable in one sitting.
- **Innocent until proven guilty.** If a document has an innocent explanation, the checker has to find it first and count it.

The engine that was tested is sealed: `node scripts/seal.mjs research/frozen-v4` compares `src/` with it. Your change will break that seal, and that is fine. The numbers in [`research/NOTES.md`](research/NOTES.md) belong to the sealed version. A new version needs a new test on papers it has not seen before it can claim new numbers.

## Where things are

[ARCHITECTURE.md](ARCHITECTURE.md) explains how the parts work together, and how to add a check.

| | |
|---|---|
| `src/read/` | readers for Word, Excel, PowerPoint, PDF, e-mail, HTML, CSV and text |
| `src/read/layout/` | puts the paragraphs and tables of a PDF together, one file for each question. `node scripts/as-pdf.mjs` [measures](research/pdf.md) how well |
| `src/checks/` | what proposes a doubt |
| `src/currency.js` | the currencies and the ways to write them. One line adds yours |
| `src/entry.js` | what counts as one line of a list: a name and its amount |
| `src/kernel.js` | what decides whether a doubt is proved |
| `src/draft.js` | what a draft does with the doubtful points of its sources |
| `src/model/` | the optional questions to a language model |
| `src/report/` | reports for the terminal, HTML and Markdown |
| `src/cli.js`, `src/mcp.js`, `web/` | the command line, the MCP server and the page |
| `research/` | the sealed tests: rules, frozen engines, labels and notes |
