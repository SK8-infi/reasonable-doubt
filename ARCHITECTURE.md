# How the engine works

There is no AI in it, and it is no list of known mistakes either. The engine reads the figures of a paper, works out which of them depend on each other, does the sum, and looks for a harmless reason before it says a word.

```mermaid
flowchart LR
  papers[Papers] --> readers[Readers]
  readers --> pages[Passages, tables, figures]
  pages --> checks[26 checks]
  checks -- propose --> kernel{Kernel}
  model[A language model, if you want] -. proposes .-> kernel
  kernel -- holds --> report[Report]
  kernel -- does not hold --> out[Thrown away, with the reason]
  report --> draft[What does the draft make of it?]
```

## From a page to a doubt

**1. Read.** A Word file, a spreadsheet, a PDF or an e-mail becomes a list of passages, each with its address, such as "paragraph 37" or "row 42". Tables keep their rows and columns, and a typed list such as "Rent: $2,000" is read like a table. A PDF has none, only letters at places, so its tables are [put together again](research/pdf.md).

**2. A figure is a range.** "$1.2 million" stands for anything from $1,150,000 to $1,250,000, "$1,200,000" only for itself. All sums are done with ranges. So a rounded figure can never look like a mistake.

**3. Find out what belongs together.** This is the hard part, and most of the code. A table does not say which lines its total adds up. The engine tries the lines above it, the subtotals, and the groups that carry a name, until one reading fits. When none does, it takes the one that the layout supports and keeps the gap. In columns it looks for a rule that most rows obey, such as hours × rate = amount, and then for the rows that break it. In a sentence it takes the figures out and reads the words that are left: "‹10%› of the price of ‹$2,000,000›, which is ‹$250,000›". A deadline it counts on a calendar with weekends and public holidays, also from a day that the paper names thirty pages earlier. In a text of a few sentences, which has no table and no fixed phrases, the [units](src/units.js) decide: $300 *per hour* goes with 10 *hours*.

**4. Presume innocence.** Before a total is called wrong, the engine looks for a reason why it is right: a line that the total leaves out by name, a column in thousands, a breakdown that would be counted twice, a holiday. Each reason comes from a real paper in which an earlier version gave a false alarm. It stands in the code with a name and an example ([tables](src/checks/table/innocent.js), [sentences](src/checks/forms.js)), and a test keeps it.

**5. Prove.** What the checks have found so far is only a proposal: a quotation, its address, some figures, a formula. The [kernel](src/kernel.js) trusts none of it. It finds the quotation again, letter for letter. It reads the figures again from the quotation and ignores the values it was given. It works out the formula again. What does not hold is thrown away.

**6. Check the draft.** For every doubt in the papers the engine looks at what a memo made of it: raised it, repeated it as fact, or said nothing. It also runs all checks on the memo itself, and compares its quotations with the papers.

## Decisions, and what they cost

| Decision | Why | The price |
|---|---|---|
| **Proposing and proving are two things.** | The idea comes from proof assistants: the large and clever part may be wrong, the small and simple part may not. The kernel has about 650 lines. That is also why a language model may take part without being trusted. | Each new kind of doubt needs a rule in the kernel. |
| **No AI by default.** | The same papers give the same answer, every time. Nothing leaves the computer. Reading all 12,514 papers of the benchmark takes about two minutes on one processor core and costs nothing. | It finds what arithmetic, a calendar or a search can prove. It does not understand what a clause means. |
| **Every doubt names its premise.** | "These are all the parts of the whole" can be false, and only a person who knows the deal can tell. So the report says what it assumed. | "One premise" sounds weaker than "error". It is more honest. |
| **No dependencies.** | One engine for the web page, the command line, the MCP server and your own program. The page is one file and works without a network. A law firm can read all of the code that touches its papers. | We wrote the readers for Word, Excel, PowerPoint and PDF ourselves. |
| **Versions are frozen before they are tested.** | Four times an engine was frozen, and tested on papers that nobody had opened. The share of real finds went from 53% to 72%. | Every improvement needs a new test before it can claim a new number. The latest checks have [no share yet](research/after-v4.md). |

## Where it can go wrong

- **It accuses the innocent.** A layout that it has never seen can hide a good reason. So wide gaps and odd rows are listed apart, under "Worth a look", and the [known false alarms](research/NOTES.md#known-false-alarms) are published.
- **It misses.** A sentence can say the same thing in a way that no check knows yet. "These checks found nothing" is therefore never shortened to "all is well".
- **A file breaks off, or is locked, scanned or damaged.** Then the report says what could not be read. A file that unpacks to an absurd size is refused.

## Add a check

A check is a generator. It gets a file and yields proposals:

```js
import { sentences } from './passage.js';
import { excerpt } from '../excerpt.js';

export function* myCheck(file, files, tally) {
  for (const b of file.blocks)
    for (const [from, to] of sentences(b.text)) {
      // ... find figures that should fit. If they do: tally.sums++. If they do not:
      yield {
        rule: 'formula', // the rule of the kernel that has to confirm it
        title: '$300,000 + $150,000 is $450,000, not $500,000',
        exhibits: [excerpt(file, b, from, to)],
        proof: { stated: 'a', formula: 'b+c', figures: { a: { exhibit: 0, raw: '$500,000' } /* b, c */ } },
        premise: 'These are all the parts of the whole.',
        ask: 'Which of these figures is wrong?'
      };
    }
}
```

Add it to `CHECKS` in [`src/examine.js`](src/examine.js). When the kernel refuses a proposal, it comes back in `rejected`, with the reason. Then write the harmless sentences first: [`test/plain-words.test.js`](test/plain-words.test.js) shows how.
