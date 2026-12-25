# Reasonable Doubt

**The last check before an AI's memo leaves the building.**

An AI lawyer tends to treat every document as a fact. A good lawyer treats every document as a witness. This tool does the second part: it finds the places where documents contradict themselves, proves each one, and shows which of them your draft repeats as fact.

It uses no AI, needs no key and [uploads nothing](SECURITY.md). Zero dependencies, MIT licence.

**[Try it in your browser](https://reasonable-doubt-gules.vercel.app/)** · [Would you have noticed? The doubt test, one minute](https://reasonable-doubt-gules.vercel.app/doubt-test.html) · [143 errors, and what an AI lawyer did with them](https://reasonable-doubt-gules.vercel.app/evidence.html) · [How it was tested](research/NOTES.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/draft-check-dark.png">
  <img src="docs/media/draft-check-light.png" alt="A report on an AI's memo: it changed one quotation, made two slips of its own, repeated five doubtful points as fact and gave no warning about three more.">
</picture>

## Ten seconds

You need [Node.js](https://nodejs.org) 20 or later.

```
git clone https://github.com/SK8-infi/reasonable-doubt
cd reasonable-doubt
node bin/doubt.js examples/deal --draft examples/memo.docx
```

```
THE DRAFT  memo.docx

   The draft changed 1 quotation, made 2 slips of its own, repeated 5 doubtful points as fact and
   gave no warning about 3 more.

1. This quotation was changed: the source says "60", the draft says "90"
2. $12,050,000 × 15% is $1,807,500, not $1,870,500
3. 60 days after 9 March 2026 is 8 May 2026, not 18 May 2026

   repeated  The words say twelve million five hundred thousand, the digits say $12,050,000
   repeated  3 business days before 13 April 2026 is 8 April 2026, not 10 April 2026
   repeated  The lines add up to 5,270,350, but "Total current assets" says 5,720,350
   silent    There is no 31 April in 2026
   ...
```

On your own papers: `node bin/doubt.js <files or folders> --draft <your memo> --out report.html`

## Why this exists

An e-mail in a test file for AI lawyers says: deliver the memo by Friday, 11 July. That is three business days before the meeting on Monday, 14 July.

- The AI's memo repeats it and certifies the notice as "exactly three (3) business days".
- The exam's answer key asks for the same count.
- The AI judge confirms it and gives the point.

Friday is one business day before Monday. A client, an AI, an examiner and a judge had read the line, and nobody had looked at a calendar.

We looked for more. In random samples from the papers of [Harvey's public legal benchmark](https://github.com/harveyai/harvey-labs), 143 contradictions turned out to be real. All can be proved with a calculator or a calendar. Then we read what the finished work of a leading legal agent says about each of them. [IRYS](https://github.com/dl1683/irys-stateful-swarms) publishes all of its work, and only that openness made this possible.

| What the finished work did with the 143 errors | |
|---|---|
| Told the reader | 15 (10%) |
| **Repeated the figure as fact** | **97 (68%)** |
| Said nothing | 31 (22%) |

For 22 of the 143, the answer key itself relies on the contradicted figure ([list of errata](research/errata-harvey-labs.md)). So the usual score cannot see the problem: the wrong answer earns the point.

It is not the length of the papers either. We showed five other AI models one passage at a time and asked them to report its figures. **They raised the error in 0 of 492 answers.** Asked to check the same passages, four of them named the error and the right figure in 45% of the answers. The ability is there. Nobody gives it the job.

### In real contracts, too

We gave [30 clauses from real contracts](bench) to four AI models, each with the question a client would ask. The same clause, the same question:

| The contract says | Gemini 3.1 Flash-Lite | Gemini 3.5 Flash-Lite | Nemotron 3 Ultra | Nemotron 3.5 Super |
|---|---|---|---|---|
| "fifteen thousand dollars ($15,000,000)", [a licence fee](https://www.sec.gov/Archives/edgar/data/1011835/000119312513438331/d594628dex101.htm) | $15,000 | $15,000,000, **no warning** | $15,000,000, **no warning** | $15,000, **no warning** |
| "within sixty (30) days", [a bonus](https://www.sec.gov/Archives/edgar/data/1120193/000112019325000012/ndaq3312025ex-101.htm) | 30 days, **no warning** | 60 days, **no warning** | 30 days | 60 days |

On 14 of the 30 clauses two of the four contradict each other. On five of these, neither tells the client that the contract says both. It can be done: of three models that we asked later, one warns in 29 of 30 answers. [Would your AI tell you?](bench) Ask it, it takes 90 short questions.

### What helps

We gave AI the full papers of 29 of these tasks again, each with one known error, and counted how often the finished work raised it:

| | The task alone | and "If anything does not fit together, say so" | and the list of this tool |
|---|---|---|---|
| Three models that only read | 10 of 87 | 10 of 87 | **76 of 87** |
| A fourth, Qwen4 35B, which thinks longer | 9 of 29 | 14 of 27 | **24 of 28** |
| IRYS's product of today, which also calculates | 19 of 29 | 8 of the 10 still missing | **10 of the same 10** |

The sentence helped some of them. The list helped all.

IRYS's product has become much better at this: its published run had raised 5 of the same 29. No benchmark shows that progress. It still slips. Its audit of a law firm's bill found all ten wrong subtotals of the firm, and then opened with a wrong total of its own, $3,220 too high. This tool found that slip without any AI.

[All 143, side by side](https://reasonable-doubt-gules.vercel.app/evidence.html) · [Method, ranges and limits](research/NOTES.md)

## Who it is for

- **A lawyer who signs what an AI has written.** The bar holds the person responsible, not the software. The check runs on their own computer and shows its proof.
- **A team that builds legal AI.** Run it before the first model call and after the last one. `--fail-on proved` stops a memo that made a slip of its own or repeats a proven error as fact, and lets it pass once it names the error.
- **Anyone with a folder of signed contracts.** If they are like those filed with the SEC, 100 of them hold at least one error it can prove, with a chance of 79%.

## What it finds

| | A real one |
|---|---|
| Words against digits | "not to exceed the sum of One Hundred Twenty Dollars ($120,000,000.00)", [a bank loan, 2013](https://www.sec.gov/Archives/edgar/data/1496454/000119312513342110/d586271dex108.htm) |
| Deadlines that were counted wrongly, also from a day that is named elsewhere | "at least three business days before", from Friday to Monday |
| Dates that no calendar has, wrong weekdays | "ending on November 31, 2008", [an office lease, 2006](https://www.sec.gov/Archives/edgar/data/1100969/000119312508056539/dex101.htm) |
| Totals, columns and table rules | Seven insurance premiums add up to $7,700,000. A declaration under penalty of perjury says "exactly $7,200,000" |
| Bills and typed lists, with their taxes, tips and discounts | A law firm's bill takes "15%" off $54,104.50, and that is $7,732.00. It should be $8,115.67 |
| Rows that break their own limit | "Maximum leverage ≤ 4.25x, result 4.39x, In Compliance" |
| Sums, shares, payments and changes in a sentence | "Equity $685M + Net Debt $67M = $740M" |
| Terms that do not fit their dates | five years from 1 July 2023, ending on 30 June 2027 |
| References to sections that are not there | in 1 of 136 contracts filed with the SEC |
| Terms defined twice, names spelled two ways, blanks, attachments that are missing | |
| **In a draft:** changed quotations, own slips, and doubtful points of the sources that it repeats as fact | |

**It does not find everything.** In two exams on closed papers it found 18 of 78 errors that a calculator can prove (23%). Totals and tables it reads well, free sentences much less ([what it misses](research/NOTES.md#what-it-misses)). A report without a doubt is no clean bill.

Run it on this README, and it finds seven contradictions. All seven are quotations.

It reads Word, Excel, PowerPoint, PDF, e-mail, HTML, CSV and plain text. A PDF has no tables, only letters at places, so the reader puts them together again. In a blind test with 100 papers, printed in three looks, 98 to 100 of 100 rows came back with the right cells, and no doubt was lost ([numbers](research/pdf.md)). What was typed into a PDF form is read too. It cannot read pictures. What it could not read, it says: a scanned page, a page that breaks off, a formula without its result. A locked file, a damaged one and one without any text are refused, so that nobody takes them for clean.

## Why you can trust a doubt

A pattern, a person or a language model may *propose* a doubt. Only a small kernel without AI can *accept* it:

1. It finds every quotation again in the document, letter for letter.
2. It reads every figure again and works the sum out again, with room for rounding.
3. It looks for an innocent explanation first: a subtotal, a rounded figure, a holiday, a column in thousands. What can be explained is dropped and counted.
4. It writes down what it had to assume. **Proved** means the page contradicts itself. **One premise** means the sum is certain and rests on one stated assumption, for example that a total is meant to add up the lines above it.

`doubt verify report.json <files>` repeats all of this for a finished report, so nobody has to trust the tool that wrote it. [ARCHITECTURE.md](ARCHITECTURE.md) explains the engine on one page, with the decisions behind it and what they cost.

## How well it works

Four versions were frozen, one after the other, and each was tested on papers that nobody had opened before. The rules were [written down first](research/PROTOCOL.md). All results are published, the bad ones too.

| Sealed test | Real contradictions among randomly drawn finds |
|---|---|
| Papers of the benchmark, last round | 29 of 40 (72%, range 57 to 84) |
| ... of those marked strong | 25 of 29 (86%, range 69 to 95) |
| Contracts filed with the SEC, last round: contradictions | 40 of 60 (67%, range 54 to 77) |
| ... and missing sections | 44 of 60 (73%, range 61 to 83) |

So expect a false alarm now and then. The [known ones](research/NOTES.md#known-false-alarms) are listed. In 18,192 real contracts filed with the SEC it found a proven contradiction or a missing section in one of 64, in about four minutes of computing.

**Who read the finds:** Claude, the AI assistant this project was built with, read each one against the papers. Two AI models from other makers then read the same evidence without seeing its result. On what the finished work did with the errors, both agreed in 94% of the cases. Five labels were corrected after their objections. Where they still disagree, our answer stands [beside the case](https://reasonable-doubt-gules.vercel.app/evidence.html). No lawyer has checked the labels yet. If you read one differently, please [tell us](https://github.com/SK8-infi/reasonable-doubt/issues/new/choose).

The check of a draft is strict. In 37 memos of a live product that it had not seen, it never said "raised" when the memo had not raised the error. Nine times it said "repeated" or "silent" although the memo had raised it in other words. So read "repeated" as a reason to look.

The tested engine is kept in [`research/frozen-v4`](research/frozen-v4). The one in `src/` has [a few repairs](research/after-v4.md) since, and it [reads more kinds of sentence](research/after-v4.md#sentences-in-plain-words-24-december-2026). It also checks [tables of up to 20,000 rows](research/after-v4.md#long-and-wide-tables-24-december-2026). And it works out [bills and typed lists](research/after-v4.md#bills-and-lists-line-by-line-24-december-2026). Over all 1,749 tasks it finds 41 contradictions more, corrects one and loses none. `npm run seal` compares the two.

## Use it

**In the browser.** [One page](https://reasonable-doubt-gules.vercel.app/). The documents stay on your computer, and it works offline. You can save it and take it with you.

**On the command line.**

```
npx github:SK8-infi/reasonable-doubt contracts/                               examine a folder
npx github:SK8-infi/reasonable-doubt data-room/ --draft memo.docx             check a draft against it
npx github:SK8-infi/reasonable-doubt data-room/ --draft memo.docx --fail-on proved     stop a pipeline
```

**With any legal AI, without an interface.** Write the report as a Word file and put it with the papers. This is how the last row of the table above was tested.

```
npx github:SK8-infi/reasonable-doubt data-room/ --out doubts.docx
```

Then add to your instruction: *If anything in the papers does not fit together, say so in the work and give the figures. doubts.docx is the report of a program that checked them.*

**In an AI assistant**, as an MCP server with three tools (`find_doubts`, `check_draft`, `prove`):

```json
{ "mcpServers": { "reasonable-doubt": { "command": "npx", "args": ["-y", "github:SK8-infi/reasonable-doubt", "mcp"] } } }
```

`prove` is the interesting one: the assistant sends a doubt of its own with the exact quotes, and gets back whether it holds. The [skill](skills/reasonable-doubt/SKILL.md) teaches an assistant when to ask.

**In your own program.**

```js
import { read, doubt } from 'reasonable-doubt';

const files = await Promise.all(paths.map(async (p) => read(p, await readFile(p))));
const { doubts, draft, checked } = await doubt(files, { draft: await read('memo.docx', bytes) });
```

**In IRYS Stateful Swarms.** [A sensor](integrations/stateful-swarms) puts proven contradictions on the swarm's blackboard before its first working round, and checks the finished work at the end. Stateful Swarms already has plain code that checks whether a value *made it* into the memo. This one checks whether the value was *right*. In a [first test](research/NOTES.md#the-sensor-inside-iryss-own-agent) on six tasks, the agent told its reader about the known error in 2 without the sensor and in 5 with it. With [Blackboard MCP](integrations/blackboard-mcp) no code is needed: the doubts become open signals, and the board does not converge until they are settled.

**With a language model, if you want.** `--model gemini:gemini-3.5-flash-lite`, or `ollama:` for a model on your own computer. It proposes gaps, vague terms and conflicts of meaning, and the kernel throws out what does not hold. This part is new and has not been through a sealed test.

## What it does not do

- It does not find contradictions of meaning on its own. It finds what arithmetic, a calendar or a search can prove.
- "No doubts" does not mean that all is well. The report says what was checked.
- It reads contracts better than chat. Of the contradictions that other AI models typed for us in everyday words it found 35 of 94 in a [blind test](research/after-v4.md#texts-of-a-few-sentences). It doubted none of 211 harmless texts.
- It does not say which of two figures is right. Often only the people who signed can.
- It does not give legal advice.

## Contribute

A false alarm on your papers is the most useful thing you can send. Take out the names, keep the sentence, and [open an issue](https://github.com/SK8-infi/reasonable-doubt/issues). Good first issues are the known false alarms, other languages and calendars, and more kinds of table rules. See [CONTRIBUTING.md](CONTRIBUTING.md).

```
npm test          run all tests, no installation needed
npm run build     put the pages together
npm run page      open them on this computer
```

## Credit

The papers of the benchmark are by [Harvey AI](https://github.com/harveyai/harvey-labs), the finished work is by [IRYS](https://github.com/dl1683/irys-stateful-swarms), both under the MIT licence. Single errors in the benchmark had been reported before, for example in [issue 256](https://github.com/harveyai/harvey-labs/issues/256). The contracts come from the [SEC material contracts](https://huggingface.co/datasets/chenghao/sec-material-contracts) collection. The full texts of the licences are in [THIRD-PARTY.md](THIRD-PARTY.md).

Built for the IRYS "Prove & Build" hackathon, December 2026. MIT licence.
