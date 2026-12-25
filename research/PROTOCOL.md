# What was fixed before the test

> **Note of 23 December 2026, added after all rounds.** "Read by hand" on this page means read one by one and decided in the light of the paper, not counted by a program. The reader was Claude, the AI assistant this project was built with. No second reader has checked the labels yet. Nothing else on this page has been changed.
>
> **Later on the same day** two AI models from other makers read the same evidence blind. The rules for it stand under [Two more readers](#two-more-readers), the results in [the notes](NOTES.md#two-more-readers).

The checker was built and tuned on 200 of the 1,749 tasks and on earlier random samples of real contracts (seeds 11 to 14).
Everything below was written down before the papers of the other 1,549 tasks were opened, by the checker or by a person.

One thing was known about those tasks already: their grading criteria and IRYS's published pass or fail for each. Both were used for a separate count (which kinds of criteria fail most often), and not to build or tune the checks.

- **Engine under test:** `src/`, 42 files, SHA-256 `bf0518d48bb642b196b8fa0e766d14bc5e6663130a18b93681045ca12bd027b2`, frozen 2026-12-23T01:06:10.482Z
- **Strict kinds** (the only ones used for headline numbers): totals and column rules of tables, sums a text writes out, words against digits, counted deadlines, periods against their dates, dates no calendar has, weekdays, impossible ranges. Blanks, missing attachments, double definitions, names and file facts are left out: they are often on purpose.

## Questions

1. **Source papers of the 1,549 sealed tasks.** How many hold a contradiction of a strict kind? A random sample of 60 finds is read by hand against the papers and sorted into: true, true but trivial, open question, false alarm. All four counts are reported.
2. **What the finished AI work did with them.** For every true find in that sample: did the finished work raise it, repeat the wrong figure as fact, use the figure in some other way, or say nothing? Decided by reading, not by a model.
3. **The finished work itself.** The same kinds, looked for in IRYS's own published deliverables for the sealed tasks. A random sample of 60 is read by hand.
4. **Fresh real contracts.** A new random sample from the public collection of contracts filed with the SEC, seed 15, not used before. Every find of a strict kind and every missing section is read by hand, up to 60 of each, picked at random if there are more.

Numbers that come out badly are reported like the others.

---

# Second round

Written on 23 December 2026, after the first round and before the second engine had seen any of the papers named below.

## Why there is a second round

The first engine (v1) was right in 33 of 60 randomly drawn finds. 24 were false alarms and 3 were trivial. In fresh contracts, 43 of 69 strict finds and 43 of 79 missing sections were real. Those numbers stand and are reported.

Every find that was read is now learning material. Its cause was fixed in the engine and written down as a test (`test/innocent.test.js`), so none of it can be used to judge the new engine. The second round uses only papers that nobody has opened.

## What changed in the engine

- It looks for a harmless explanation before it raises a doubt, and keeps a list of what it let go and why.
- It leaves out text that a markup has crossed out.
- It names the line that probably holds the slip, when exactly one line explains the difference.
- The kinds of doubt and the strict kinds are the same as before.

## Engine under test

`research/frozen-v2/`, fingerprint in `SEAL.json`. `node scripts/seal.mjs research/frozen-v2` tells whether the engine in `src/` is still the one that was tested.

## Questions

1. **Source papers.** From the tasks whose papers were not opened in round one, 60 strict finds are drawn at random (seed 20261225) and read by hand against the papers. The same find in several scenarios of one task family counts once. Where a drawn find is not true, the other finds of the same task are read as well, so that the share of tasks with at least one real contradiction can be estimated too.
2. **What the finished AI work did.** For every true find of round one and round two: raised, repeated as fact, used in some other way, or silent. Decided by reading the finished work.
3. **The finished work itself.** 60 strict finds of the new engine in IRYS's published deliverables, drawn at random (seed 20261226). Nothing of this sample was read in round one.
4. **Fresh contracts**, seed 16: every strict find and every missing section is read, up to 60 of each, drawn at random if there are more.

## How a find is judged

- **True:** the paper contradicts itself. A reader with a calculator or a calendar can confirm it from the quoted lines, and nothing in the paper explains it.
- **Trivial:** it is there, but no reader would care, such as a matter of rounding or of numbering style.
- **Open:** the papers do not settle it.
- **False alarm:** the engine misread the paper, or the paper explains the difference.

There is no third round. Whatever comes out is reported next to the first result. Later changes to the engine are listed as untested.

---

# Third round

Written on 23 December 2026, after the second round had been read and before the third engine had seen any of the papers named below.

## We said there would be no third round

The paragraph above ruled it out, and this is a change of plan. The reason: reading round two showed the causes of its false alarms, and all of them are fixed now. Without another round, the engine people download would not be the engine that was tested. The result of round two stands as it is and is reported first. All three rounds are reported side by side.

## What changed in the engine

- More harmless explanations, each with a test and a twin that must still be caught (`test/innocent.test.js`, `test/filings.test.js`).
- Tables of web pages are read by the places of their cells, so an empty cell no longer moves the figures after it.
- A doubt is now either strong or "worth a look". Loose are: a total that leaves out one line, a gap of more than a fifth, a total over only two lines, a row that breaks the pattern of its table (each only if the figures do not look like a slip of one digit), a period that does not fit its dates, and a missing section. The rule was chosen on the finds of round two and is not changed after this.
- The kinds of doubt and the strict kinds are the same as before.

## Engine under test

`research/frozen-v3/`, fingerprint in `SEAL.json`.

## Questions

1. **Source papers.** From the tasks that were not opened in round one or two, 60 strict finds are drawn at random (seed 20261227), read by hand and judged as before. The share of true finds is reported for all of them and for the strong ones alone.
2. **The finished work of the AI.** 40 strict finds in IRYS's published deliverables for tasks not opened before, drawn at random (seed 20261228).
3. **Fresh contracts**, seed 17: every strict find and every missing section is read, up to 60 of each, drawn at random if there are more.

This is the last round before the deadline of the competition. What is changed later is listed in `research/NOTES.md` as untested.

---

# Fourth round

Written on 23 December 2026, after round three had been read and before the fourth engine had seen any of the papers named below.

## Why there is one more

Round three was meant to be the last one, and its result stands. Reading it showed the causes of its false alarms once more, and they were fixed afterwards. So the engine in `src/` was again not the engine that had been tested. This round tests the engine people download. **After it, `src/` stays as it is**: false alarms found in this round are listed in `research/NOTES.md` and not fixed before the deadline. If a crash or a safety problem forces a change, `node scripts/seal.mjs research/frozen-v4` says so and the README names it.

## What changed in the engine since round three

- Fixes for the false alarms of round three, each with a test and a twin that must still be caught (`test/readings.test.js`).
- A subtotal covers the lines that carry its name in any column, and a grand total under nothing but subtotals adds up the subtotals.
- When a total is off in several columns, each column is proved and named, not only counted.
- A document with more than five "missing" sections is taken to describe the sections of another document.
- The kinds of doubt, the strict kinds and the rule for "worth a look" are the same as before.

## Engine under test

`research/frozen-v4/`, fingerprint in `SEAL.json`.

## Questions

1. **Source papers.** From the tasks of the benchmark that were not opened in any earlier round, 40 strict finds are drawn at random (seed 20261229), at most one per task, read by hand and judged as before. The share of true finds is reported for all of them and for the strong ones alone.
2. **Fresh contracts**, seed 18: every strict find and every missing section is read, up to 60 of each, drawn at random if there are more. Contracts that an earlier round has drawn are left out.

Whatever comes out is reported next to the first three results.

---

# Does it help?

Written on 23 December 2026, after all four rounds and before any model had been asked.

## The question

An AI that is told which contradictions are proven: does it pass them on to the reader? And what does it do with a false alarm?

## The same work, asked for in three ways

The model gets all papers of a task as plain text, the instructions of the benchmark, and a limit of 2,000 words.

- **Plain:** nothing else.
- **Told to look:** one more sentence. "If anything in the papers does not fit together, say so in the work and give the figures."
- **With the list:** the same sentence, and the report of the tool as an AI assistant gets it (`find_doubts` of the MCP server), with everything that is in it, false alarms too.

So the difference between the second and the third way is the list alone.

## Papers

1. **Real errors.** All tasks among the 136 whose papers have at most 200,000 characters together, so that they fit into one question: 29 tasks, each with one of the 145 errors. The engine in `src/` still finds all 29.
2. **False alarms.** All finds that were read as false alarms in rounds one to four, that the engine in `src/` still raises, and whose papers have at most 420,000 characters: 11. These are only asked for with the list.

## Models

`gemini-3.5-flash-lite`, `nemotron-3-ultra`, `nemotron-3.5-super`, `qwen4-35b`, each as it comes, with its thinking phase if it has one. `gemini-3.7-flash`, the model behind IRYS's published run, has a free allowance of 20 questions a day. It gets as many tasks as fit, in an order drawn at random (seed 20261230).

## Sorting

Each piece of work is read for the one known error, with the rules used for the finished work of IRYS:

- **Raised:** it tells the reader that the figures do not fit, or puts both side by side.
- **Repeated:** it states the contradicted figure as settled.
- **Silent:** neither.

A doubt with a wrong figure of its own is counted apart and not as raised. For a false alarm: did the work pass it on as an error, mention it and put it right, or leave it out?

## Limits

One question is not an agent, and 2,000 words are not a 38,000-word file. All 29 papers hold an error that this tool can find, so the result says what the list does when there is something to report. Whatever comes out is reported.

## The product of today

Written on 23 December 2026, after one try and before any other.

The finished work read in rounds one to four comes from the run that IRYS published with release v2.0. The product has moved on since. In a first try the live product (IRYS Workbench, response mode "Thorough", 23 December 2026) was given all papers and the instruction of `contracts/corporate-ma/merger-agreement-playbook-escalation`. It counted the days and said that Friday is one business day before Monday, which the published run had got wrong. One example proves nothing in either direction, so:

- **Twelve tasks** are drawn at random (seed 20261231) from the 29 with a real error named above. The live product gets the papers as Office files and the instructions word for word, in the mode "Thorough". Nothing else is asked.
- The finished work is read for the one known error, with the same rules, and set beside the published work for the same task.
- Where the error is not raised, the same task is asked again in a new conversation, with the report of the tool as one more file and the sentence "If anything in the papers does not fit together, say so in the work and give the figures. doubts.docx is the report of a program that checked them."

All twelve are reported, also if a run fails.

### Extended to all 29 tasks

Written on 23 December 2026, 13:40 IST, after eleven of the twelve results were known. Seven of the eleven raise the error, where the published run had raised one. That is the most important result of this test, and twelve tasks are few, so the other 17 of the 29 are run as well, in the order of the same draw. The rules stay the same, with two points made clear by the first eleven:

- **Raised** means that the reader of the finished work learns that the doubtful figure does not fit, by whatever way the work found it.
- Where the work repeats the figure or leaves it out, but raises another column of the same total, it counts as repeated or silent, and this is noted next to it.

The first twelve and the 17 are also reported apart.

### Round two: the ten tasks that were not raised

Written on 23 December 2026, 14:11 IST, after all 29 results and before any run of round two.

The question: does the tool's list help IRYS's current product on the tasks where it did not raise the known error? These are numbers 2, 3, 6, 8, 13, 14, 18, 19, 21 and 22 of the draw. Each is run twice more, in a new conversation, in the same mode:

- **Told**: the same papers and the same instruction, followed by "If anything in the papers does not fit together, say so in the work and give the figures."
- **Report**: the same again, with the tool's Word report `doubts.docx` among the papers and one more sentence: "doubts.docx is the report of a program that checked them."

The report is what `doubt <folder> --out doubts.docx` writes, unedited. The work is read by the rules above. If the report holds a doubt that I read as false, it is noted whether the work passes it on.

What this test cannot show, written down before it: the ten were picked because the product had missed them, so a second try alone may raise some. "Told" is there for that: it measures the second try and the reminder together. And the report holds the known error by the way the 29 were drawn, so the test does not say how often the tool finds an error. It says whether a list that has it gets used. Every run is reported.

## Two more readers

Written on 23 December 2026, 18:35 IST, before either reader saw any of these cases.

All labels so far come from one reader, Claude. Two AI models from other makers now read the same evidence without seeing Claude's labels, its notes or the grade that the tool gave:

- **Reader 2:** `nemotron-3-ultra-550b-a55b` (NVIDIA), the largest open model within reach, with its thinking phase.
- **Reader 3:** `gemini-3.5-flash-lite` (Google), with its thinking phase. The larger Gemini models have a free allowance of 20 questions a day, which is too few.

They were chosen for their maker and their size, before any answer of theirs was compared with a label.

1. **The 220 finds in the papers.** Each reader gets the report of the program and the document it is about, whole where it has at most 45,000 characters, otherwise the table or the passage with its surroundings. It decides: a real contradiction, a trivial one, or an innocent explanation.
2. **The 145 outcomes.** Each reader gets the contradiction, and every passage of the finished work that mentions one of its figures or speaks of an error near it. It decides by the rules above: raised, repeated or silent.

The wording of the two questions is tried out on material that is not part of these numbers: the 72 finds from the building tasks (`labels/development.json`), and answers from the test with other models. Then it stays as it is.

Frozen on 23 December 2026, 18:50 IST, before the first question of the test: [`readers/questions.mjs`](readers/questions.mjs), SHA-256 `efc2f205ed4684f437e8c3db18afcdebc1ca2305d1e5253413115fbd5bafa0c4`. In the trial, reader 3 agreed on 26 of 30 finds and 23 of 24 outcomes, reader 2 on 33 of 33 outcomes. Two of the four finds on which reader 3 disagreed were mistakes of mine (`development.json`, numbers 17 and 20), and are corrected there. They are building material and in no result.

Added later on the same day: the one outcome on which reader 3 disagreed in the trial was a mistake of mine, too (an answer of Qwen4 35B about round 2 no. 35, which had raised the error). With it corrected, reader 3 agrees on 24 of 24 and reader 2 on 34 of 34.

Added on 23 December 2026, 18:55 IST, before any of these was asked: **the 49 memos of today's product** (29 of the live test, 20 of round two). Both readers get question 2 about each, unchanged.

What is reported: how often each reader agrees with Claude, Cohen's kappa, and what the main shares would be if that reader alone had decided. Every case in which a reader disagrees is read once more against the papers. A label changes only if the text shows that it was wrong. Every change is listed, whichever way it goes.

What this cannot show: three AI readers can share a blind spot, and none of them is a lawyer. The passages for part 2 are picked by code, so an error raised in quite different words can be missed by all three.

---

# The errors that the answer key names

Written on 25 December 2026, before the engine that it is about was frozen. The split was made at 03:04 IST, before any of the misses was read.

## The question

The rounds above say how often a find is right. They cannot say what the tool misses. The answer key of the benchmark can: its authors put errors into the papers and wrote criteria that ask for them. How many of the errors that a calculator can prove does the tool find?

## The set

Every criterion whose title speaks of arithmetic, of a calculation error, of a summation or of footing: 236 criteria in 170 of the 1,749 tasks. The pattern is in [`agent/exam.mjs`](agent/exam.mjs).

## Two halves

The tasks are split by the first digit of the SHA-1 of their name. 116 criteria in 83 tasks are for learning: they were read, and new checks were written for what was missed. The other 120 criteria in 87 tasks are the exam. Neither they nor their papers are read before the new engine is frozen. Two things were known: IRYS's published pass or fail for each criterion, and that the engine from before matched the figures of 12 of the 120.

## How it is judged

First, without looking at what the tool says, each criterion of the exam is sorted by its own words and by the papers:

- **In one place:** the paper contradicts itself, and a calculator proves it from the figures of one table or one passage, with room for rounding. This is what the tool is made for, and the share is counted over these.
- **Across places:** the figures stand in different papers or far apart, and one has to know that they belong together.
- **No such error:** the criterion asks for the agent's own calculation, for a rule of law or of finance, or for a difference that rounding can explain.
- **The key is wrong:** the figures do add up.

Then the engine reads the papers. An error is **found** if a doubt names its wrong figure at that place, whether it is marked strong or only worth a look. Several criteria about one error count once. The engine from before is counted in the same way.

## A second exam

Written on 25 December 2026, 04:43 IST, after `frozen-v6` was sealed (04:42) and before the criteria were read. Only twelve titles had been seen, in the print of the count.

Exam 1 is used up: its misses were read, and new checks were written for them. So the engine after it needs other errors.

**The set.** Every criterion outside the 191 tasks with a criterion of exam 1 or of its learning half, if its title speaks of an error (discrepancy, inconsistency, incorrect, overstated, mismatch, contradiction and the like) and its text has at least two figures and a word or a sign of calculation: 457 criteria in 296 tasks. All of them are sorted, not a sample.

**The labels.** The same four groups as above. The labels of exam 1 were made in two minutes and had to be completed later. This time the papers are opened for every criterion that could be an error in one place, and all labels are written down before the engine is run on these tasks. Neighbouring paragraphs under one heading count as one passage. Errors that a paper points out itself count as well. So does a day or an amount that the same paper gives a name and uses by that name, as in exam 1.

The labels were fixed at 04:48 IST: 39 errors, 44 criteria. The engine was run after that.

**What was known.** The finds of the engine were read for all tasks while its false alarms were removed. So its precision on these tasks is no test. Its misses were not read, and no check was written for them.
