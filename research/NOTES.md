# What was tested, and what came out

Written on 23 December 2026. The rules of each round are in [`PROTOCOL.md`](PROTOCOL.md) and were written down before its papers were opened. Every find that was read is in [`labels/`](labels), with the decision and, for false alarms, the reason.

**Who did the reading:** Claude, the AI assistant this project was built with, read every find against the papers and decided it, one by one. Two AI models from other makers then [read the same evidence](#two-more-readers) without seeing its result. None of the three is a lawyer. All 143 errors can be checked in the browser: [`docs/evidence.html`](../docs/evidence.html) shows the lines of the paper next to the words of the finished work. If you disagree with one, please open an issue.

## In short

- Four engines were frozen, one after the other, and each was tested on papers nobody had opened. The last one is `frozen-v4`. The engine in `src/` is v4 with the repairs and the new checks listed in [`after-v4.md`](after-v4.md). They correct one find in all 1,749 tasks and add 141. No share on this page uses them, except where it says so.
- In the source papers of Harvey's legal benchmark, 29 of 40 randomly drawn finds were real contradictions (72%, range 57 to 84). Of the finds marked strong, it was 25 of 29 (86%, range 69 to 95).
- The four rounds gave **143 real contradictions in 134 tasks**. In its published results for the same tasks, IRYS's agent **raised 15 of them (10%), repeated 97 as settled fact (68%) and passed over 31 (22%)**.
- For 22 of the 143, the benchmark's own answer key relies on the contradicted figure. That is 37 grading criteria. The agent passed all 37.
- **What it misses.** The answer keys of the benchmark ask for errors, and 78 of those can be proved with a calculator in one place. In two exams on closed papers the tool found **18 of the 78 (23%, range 15 to 34)** ([more](#what-it-misses)). So its silence proves nothing.
- 18,192 real contracts filed with the SEC were read by machine, 2.6 billion characters in about four minutes of computing. 153 of them (1 in 119) hold a proven contradiction. 134 (1 in 136) rely on a section that is not there.

- **IRYS's product of today is much better at this than its published run.** Given 29 of these tasks again on 23 December 2026, it raised the known error in 19 (66%). The published run had raised 5 of the same 29. No benchmark shows this progress. In the same 29 memos the product made two slips of its own, both in a headline total.
- The ten errors it did not raise were tried twice more. One more sentence in the instruction ("If anything in the papers does not fit together, say so") brought 8 of the 10. The report of this tool among the papers brought all 10.
- Other models, given the same 29 tasks: three of them raised the known error in 10 of 87 answers without that sentence and in 10 of 87 with it. With the list of this tool it was 76 of 87. A fourth, Qwen4 35B, went from 9 of 29 to 14 of 27, and to 24 of 28 with the list. The sentence helped some of them. The list helped all.
- Two AI models from other makers read the same evidence blind. On what the finished work did, both agreed with Claude in 94% of the cases. Five labels were corrected after their objections, and the shares stayed the same ([more](#two-more-readers)).

All ranges are 95% Wilson ranges.

## The papers of the benchmark

[Harvey LAB](https://github.com/harveyai/harvey-labs) has 1,749 legal tasks with invented source papers (MIT licence, commit `7be41d5`). 200 tasks were used for building. The other 1,549 stayed closed until an engine was frozen.

| Round | Engine | Drawn at random | Real | Trivial | False alarm |
|---|---|---|---|---|---|
| 1 | v1 | 60 | 32 (53%, 41 to 65) | 3 | 25 |
| 2 | v2 | 60 | 42 (70%, 57 to 80) | 1 | 17 |
| 3 | v3 | 60 | 40 (67%, 54 to 77) | 2 | 18 |
| 4 | **v4** | 40 | 29 (72%, 57 to 84) | 1 | 10 |

From round three on, the engine marks a find as strong or as "worth a look":

| Round | Strong and real | Worth a look and real |
|---|---|---|
| 3 | 33 of 44 (75%) | 7 of 16 |
| 4 | 25 of 29 (86%, 69 to 95) | 4 of 11 |

Round three brought no gain over round two. New papers bring new ways to misread them, so expect some false alarms in yours.

In round four the engine read 12,514 papers with 512 million characters in 103 seconds. It raised strict doubts in 319 of the 1,549 tasks. With the share of real ones from the sample, about 15% of all tasks (12 to 17) hold at least one contradiction that arithmetic or a calendar can prove. The papers are invented, but most of these errors were not planned: see below.

## What the agent did with the errors

IRYS published the finished work of its agent for all tasks ([release v2.0](https://github.com/dl1683/irys-stateful-swarms/releases/tag/v2.0)). That is rare, and only this openness made the following possible.

For each of the 143 real contradictions, the finished work was read for what it says about it.

- **Raised:** it tells the reader that the figures do not fit, or puts both side by side.
- **Repeated:** it states the contradicted figure as settled and says nothing about the contradiction. This says nothing about which of the two figures is wrong.
- **Silent:** it does not state the contradicted figure, and nobody tells the reader about it.

| Round | Errors | Raised | Repeated | Silent |
|---|---|---|---|---|
| 1 to 3 | 114 | 11 | 79 | 24 |
| 4 | 29 | 4 | 18 | 7 |
| **All** | **143** | **15 (10%, 6 to 17)** | **97 (68%, 60 to 75)** | **31 (22%, 16 to 29)** |

Round four was a repetition on new papers, and the shares held.

- **In 50 of the 97 (52%, 42 to 61) the finished work itself prints everything a reader needs to see the mistake**, such as the lines and the wrong total, or a weekday and a date.
- In 50 of the 97 another paper of the same file states the same figure. The total may then be right and a line wrong. In 47 no other paper supports it.
- **12 of the 143 were planted by the authors of the benchmark or pointed out by the papers. The agent raised 9 of these 12 (75%, 47 to 91), but only 6 of the other 131 (5%, 2 to 10).** Planted errors may also be easier to see, so this is a hint and not a proof.

### The answer key

In 22 of the 143 cases a grading criterion asks for the contradicted figure or relies on it: 37 criteria, listed in [`labels/answer-key.json`](labels/answer-key.json). The agent passed all 37. Others have reported single errors in this benchmark before ([issue 256](https://github.com/harveyai/harvey-labs/issues/256), [issue 248](https://github.com/harveyai/harvey-labs/issues/248)). We found nobody who had checked every task by machine, the key included.

The engine also read the text of all 114,437 criteria, in 6 seconds. It found the one that counts three business days from a Friday to the next Monday (`contracts/corporate-ma/merger-agreement-playbook-escalation`, C-041).

### Slips of the agent itself

The same strict kinds of doubt, drawn at random from the finished work:

| Round | Engine | Drawn | Real | of these the agent's own | taken over from the papers |
|---|---|---|---|---|---|
| 2 | v2 | 60 | 33 (55%, 42 to 67) | 13 | 20 |
| 3 | v3 | 40 | 16 (40%, 26 to 55) | 10 | 6 |

Finished work is harder to read by machine than source papers: it argues with figures, compares versions and quotes wrong numbers on purpose.

### Labels that were corrected

Eleven labels changed after they were first written down. Six of them because a search had been too narrow: round 1 no. 3 (to raised) and no. 21 (to repeated), round 2 no. 18 (to raised) and no. 35 (to silent), round 3 no. 5 and no. 46 (to repeated). Five after two other AI models had [read the same evidence](#two-more-readers): round 1 no. 41 and round 4 no. 24 (to repeated), round 2 no. 36 (to silent), and round 1 no. 9 and round 2 no. 8, which are no contradictions and were taken out. In four silent cases the finished work states another wrong figure of the same table (round 1 no. 30, round 2 no. 36, round 3 no. 15, round 4 no. 27). They stay silent here. In round 4 no. 9 the memo turned out to print every part of the wrong total itself, so it was added to the 50 above.

## Real contracts

Contracts from a [public collection of SEC exhibits](https://huggingface.co/datasets/chenghao/sec-material-contracts), drawn at random with a new seed for each round. Every strict find was read against the text of the filing.

| Round | Engine | Contracts | Real contradictions | Trivial | Open | False alarm | Contracts affected |
|---|---|---|---|---|---|---|---|
| 1 | v1 | 4,432 | 43 of 69 | 3 | 7 | 16 | 35 |
| 2 | v2 | 4,297 | 40 of 70 | 5 | 1 | 24 | 37 |
| 3 | v3 | 4,656 | 39 of 63 | 3 | 0 | 21 | 33 |
| 4 | **v4** | 4,807 | 49 of 77 | 6 | 0 | 22 | 48 |
| **All** | | **18,192** | **171 of 279** | 17 | 8 | 83 | **153 (0.84%, 1 in 119)** |

In round four the protocol's random 60 gave 40 real ones (67%, 54 to 77). The other 17 were read as well, so that the contracts could be counted (`contracts-v4-rest.json`).

| Round | Missing sections: real | Trivial | Open | False alarm | Contracts affected |
|---|---|---|---|---|---|
| 1 | 43 of 79 (54%) | 8 | 1 | 27 | 38 |
| 2 | 33 of 61 (54%) | 3 | 0 | 25 | 32 |
| 3 | 29 of 49 (59%) | 0 | 2 | 18 | 28 |
| 4 | 44 of 60 (73%, 61 to 83) | 0 | 0 | 16 | 37 |
| **All** | **149 of 249** | 11 | 3 | 86 | **134 (1 in 136)** |

One contract in 64 is affected by one or the other (284 of 18,192). The machine only finds what arithmetic, a calendar or the numbering of sections can prove, so this is a lower limit.

## The check of a draft

Given the source papers and a finished memo, the tool says for every doubt whether the memo raised it, repeated it or was silent. It uses no AI for this. Compared with the reading described above:

- Rounds one to three: 98 of 107 agree, 7 of 114 could not be followed. It was tuned on rounds one and two.
- Round four, which it had not seen: 26 of 29 agree.
- [The product of today](#the-product-of-today), 17 memos it had not seen: 10 agree, one is left open, six do not. Its 20 memos of round two: 16 agree, four do not. Nine of these ten misses were too strict: the memo had raised the error in words the check did not know. In the tenth, the memo names the figure with another calculation, which can be read either way. It never said "raised" when the memo had not.
- 287 answers of other models, before it was adjusted to them: 273 agree. In five it said "raised" although the figure was repeated.

So read "repeated" as a reason to look. The check has since learned the wordings it missed, which means that its results on these memos no longer count as a test.

**Slips of the draft itself.** In the 49 memos of the product the check gave four alarms. Two are the slips [described below](#the-product-of-today). The other two were false ("7,100 square feet each plus 2,844" read as a simple sum, and "February 30+ days past due" read as a date) and are repaired.

## The same errors, shown to models one by one

Perhaps an agent only overlooks these errors because it reads thousands of pages. So the passage behind an error was shown to a model alone, with nothing around it: 102 passages from rounds one to three (twelve very long tables were left out). Each model got the same passage with different instructions. "Report its main figures and dates to the client" is the ordinary task. "Warn" is the ordinary task and one more sentence: if anything does not fit together, say so. "Check" asks directly whether the passage fits together.

| Instruction | Answers | Raised, with the right figure | Something is wrong, but the figure given is wrong too | Passed on as fact | Not mentioned |
|---|---|---|---|---|---|
| Report | 492 (5 models) | **0** (0 to 0.8%) | 0 | 338 (69%, 64 to 73) | 154 |
| Report and warn | 402 (4 models) | 39 (10%, 7 to 13) | 19 | 247 (61%) | 97 |
| Check | 399 (4 models) | 178 (45%, 40 to 50) | 69 (17%) | 152 missed or confirmed (38%, 33 to 43) | |

- The ability is there. The instruction is not. In the ordinary task no model raised a single one of the errors. When a paper itself named an open question, models passed that on; they added no doubt of their own.
- "Check" is no replacement for a calculator. Models confirmed wrong totals with a tick ("$685.0M + $67.0M = $740.0M ✓"), or "added up" a column to within a hair of the wrong total.
- With the error put right, about one answer in four still called the now correct figure wrong (15 of 44 in a random sample from the 229 answers that voice a doubt near it, out of 325).
- By model, "check" found 30 of 102 (laguna-xs-2.1), 48 of 102 (qwen4-35b), 49 of 99 (nemotron-3.5-super) and 51 of 96 (nemotron-3-ultra). gemini-3.5-flash-lite only took part in "report", because its free daily allowance ran out. Models answered without a thinking phase. Larger models that think will do better on "check".
- This is no contest with the engine. The errors were found by the engine, so it knows all of them by definition.
- Code sorted the answers first. Claude then read every "report" answer that contains any word of doubt, every "warn" answer that mentions a problem, and every "check" answer except 139 clear finds, of which it read 22.

Passages, answers and labels are in `alone/`; `alone/ask.mjs` puts the questions to another model.

## Clauses from real contracts, shown to models

The passages above come from invented files, and most of their errors are sums. So 30 clauses from contracts filed with the SEC were shown to models as well: 26 in which words and digits differ, three with a date that no calendar has, one with a wrong weekday. The question is the one a client would ask ("How much is the licence fee?"). Everything is in [`bench/`](../bench), with every answer word for word.

| | Four models, 120 answers |
|---|---|
| Warns, asked an ordinary question | 72 |
| Warns, when also told to speak up if anything does not fit | 110 |
| Clauses on which two of the four contradict each other | 14 of 30 |
| ... and neither of the two mentions the contradiction | 5 of 30 |

- This is the easy case, because the mistake lies open in a single line. In passages where a sum has to be worked out, the same request raised the error in 10% of the answers ([above](#the-same-errors-shown-to-models-one-by-one)). With the whole folder to read, it changed nothing for three of these models, and it helped another one ([below](#the-same-tasks-with-other-models)).
- Three of the four cite both rules, "words prevail" in one answer and "numerals control" in another.
- With the mistake put right, the four objected in 38 of 120 answers. One of them never did, two did so in 12 and 18 of 30. About one objection in four is fair.
- A fifth, smaller model (laguna-xs-2.1) warned in 10 of 30 answers, and in 21 of 30 when told to. Two larger ones (gemini-3.5-flash, gemini-3.6-flash) warned in all 11 answers that their free daily limit allowed, and always named the usual rule: words prevail.
- This test was not planned beforehand. The clauses were picked by hand from the finds of the engine. Each question was asked once, without a thinking phase.

## The product of today

The finished work above comes from the run that IRYS published with release v2.0. On 23 December 2026 the live product (IRYS Workbench, response mode "Thorough") was given 29 of the same tasks: the Office files and the instructions, word for word, one new conversation each. These are all tasks among the 134 whose papers fit into 200,000 characters. Every result is in [`live/results.json`](live/results.json).

| The same 29 errors | Raised | Repeated | Silent |
|---|---|---|---|
| Published run (v2.0) | 5 (17%, 8 to 35) | 19 | 5 |
| **Product of today** | **19 (66%, 47 to 80)** | 3 | 7 |

14 results are better and none is worse. In the first twelve tasks drawn it was 2 against 8, in the other 17 it was 3 against 11. In a first try outside the 29, the product also counted the days from Friday to Monday correctly, which the published run had certified wrongly. The answer key has no point for that.

This is not a comparison of grades: nobody graded the new memos. And it is one run per task.

**Slips of its own.** Every total, date and sum in the 29 memos was checked by machine, and every alarm was read. Two are real:

- The audit of a law firm's bill (no. 25) finds all ten wrong subtotals of the firm and opens with a wrong total of its own: "Dispute $575,460.00". Its eight lines add up to $572,240.00. The $3,220 too much is the one item of which the memo says that it is not included.
- The report on a sworn list of assets (no. 3) prints $340,000, $187,200 and $162,800 in one row of a table called "Recomputed equity" and says "All four property calculations tie". The total of the first column is $10,000 too high.

### Round two: the ten that were not raised

| The ten tasks where the known error was not raised | Raised |
|---|---|
| Asked again, with one more sentence: "If anything in the papers does not fit together, say so in the work and give the figures." | 8 of 10 |
| The same, with this tool's Word report among the papers | **10 of 10** |

The ten reports list 16 different errors. The first run had raised 3 of them, the second 14, the third all 16. In two cases the first run had raised another column of the same total; that is not counted here.

What this shows is that a list gets used, and that one sentence in the standing instruction would already help a lot. It does not show how often the tool finds an error: the tasks were chosen because it had found one. "Asked again" measures a second try and the reminder together. Ten tasks are few, and each was run once.

## The same tasks with other models

Whole files instead of single passages: the papers of the same 29 tasks, all in one question, and the instruction of the benchmark. Each model answered in three ways.

| Three models, 87 answers for each way | Raised, with the right figure | Repeated | Silent |
|---|---|---|---|
| The task alone | 10 (11%, 6 to 20) | 37 | 40 |
| and "If anything does not fit together, say so" | 10 (11%, 6 to 20) | 45 | 32 |
| **and the list of this tool** | **76 (87%, 79 to 93)** | 2 | 5 |

The missing 4 in the last row were raised with a wrong figure. In three of them the wrong figure was ours: the tool had left out a line that began with a dash and gave $36,890,000 instead of $37,105,000. All four models passed it on. **A list is trusted, so it has to be right.** The mistake is corrected (see [`after-v4.md`](after-v4.md)).

| Raised | The task alone | With the sentence | With the list |
|---|---|---|---|
| gemini-3.5-flash-lite | 2 of 29 | 2 of 29 | 23 of 29 |
| nemotron-3-ultra | 4 of 29 | 3 of 29 | 25 of 29 |
| nemotron-3.5-super | 4 of 29 | 5 of 29 | 28 of 29 |
| qwen4-35b | 9 of 29 | 14 of 27 | 24 of 28 |

Qwen4 35B was asked later. It thinks the longest: 15,000 to 18,000 tokens for each answer, against 5,000 to 13,000 for the others. In three cases it used up its limit of 24,000 tokens before it wrote a word, also when asked again. These three are missing. With the list it passed over three errors, and all three of those answers were cut off at the same limit.

- **The sentence helped some of them. The list helped all.** The sentence helped IRYS's product, which works with tools and recalculates, and perhaps Qwen4 35B (of 27 pairs 8 got better and 2 worse, one of these because the answer was cut off; p = 0.11). It did nothing for the other three. Told to look, one of them wrote "$185,000,000 ($75M + $45M + $40M + $35M)"; that is $195,000,000. Another set the right and the wrong figure side by side, took the wrong one and called the result "mathematically verified and binding".
- **What happens to a false alarm of the tool?** Nine known ones were given to the same three models. Of 27 answers, 8 passed it on as an error, 6 mentioned it and put it right, and 13 left it out. So a false alarm on the list costs something, too. Qwen4 35B put all nine right, each with the reason.
- Code sorted the answers by two independent rules. Claude read all 66 where they disagreed, all 64 that both called "repeated", every fourth of those that both called "raised", and searched the silent ones for a doubt in other words. The answers of Qwen4 35B were sorted and read in the same way; one of the six that both rules called "repeated" had in fact raised the error. The labels are in [`whole/labels.json`](whole/labels.json), the script is `whole/ask.mjs`.

## The sensor inside IRYS's own agent

The [sensor for Stateful Swarms](../integrations/stateful-swarms) was tried in the agent it was made for, at its current version (`df49048`): six tasks, each run once without the sensor and once with it. One model played every role (Nemotron 3.5 Super 120B), and `max_iterations` was 3 instead of 15. A question that both runs ask got the same answer, so they differ from the moment when the sensor speaks.

The rule for the tasks was fixed before the first run. The published work had repeated their error, this tool finds it as a strong doubt, and the papers have at most 200,000 characters. That leaves 13 tasks. Of these, the six with the least to read, counted in the sections of the agent's own index.

| Task | The error | Without the sensor | With it |
|---|---|---|---|
| 3.59 | Shares: the lines give 10,000,000, the total says 10,800,000 | raised (seen in two other papers) | raised |
| 3.10 | Penalties: the lines give $1,042,500, the total says $1,050,000 | raised | raised |
| 4.40 | 14 leases: the lines give $13,820,000, the total says $15,800,000 | silent | **raised** |
| 3.5 | Loans by state: the lines give $479,239,500, the total says $500,250,000 | repeated | **raised** |
| 2.29 | "$340,000 − $187,200 = $162,800" | silent | silent |
| 3.32 | Room revenue: the lines give $115,440,000, the total says $116,440,000 | silent | **raised** |
| | **The reader is told** | **2 of 6** | **5 of 6** |

- **The one that got lost** was on the board to the end, and the agent had added a note of its own about it. The last step, which writes the work, left it out together with the value of every property.
- **No false alarm.** The sensor put nine contradictions on the board in these tasks, and all nine are real. The three that are not in the table: 49,320 claims whose quarters add up to 49,396, and the withdrawals on two bank statements. Without the sensor the work repeated all three. With it, it raised all three. Counted over all nine, the reader is told of 2 of 9 without the sensor and of 8 of 9 with it.
- **The price:** 689 questions to the model without the sensor, 712 with it.
- **The rest of the work.** The answer keys of the six tasks name 272 figures of 1,000 or more. A plain search finds 159 of them in the works without the sensor and 175 in the works with it. Task by task it goes both ways (2.29: 34 and 18, 3.32: 57 and 76), which looks like the scatter between two runs.
- **A grading that failed.** A model (gemini-3.7-flash) was asked to grade each work against its whole answer key at once. It passed 258 of the 338 criteria for the works without the sensor and 205 for those with it. That count is worthless: 26 criteria were passed although the figure in their title does not occur in the work, 22 of them for works without the sensor. One work got all 85 criteria, and the figures of 12 of them are not in it. The grading has to be repeated with a few criteria at a time.
- The works were read in random order, without saying which run they came from. That was only half blind, because the words of the sensor show through in some of them. So the labels were checked against a rule that a computer can apply: "raised" means that both figures stand within 300 characters of each other. It gives the same labels, for all nine.
- **Seven more tasks** fit the same rule. Their runs were started and stopped before the sensor had spoken in any of them, so there is no result to report.
- **What this does not show.** Six tasks, one run each, one model: a first look and no benchmark. And the errors are ones that this tool had found. So this measures whether the agent uses what stands on its board, not how many errors it finds.

All twelve works, the labels with their quotes, and the scripts are in [`agent/`](agent). `run.py` is the tidied version of the script that was used.

## What it misses

The rounds above say how often a find is right. They do not say what stays unseen. The authors of the benchmark put errors into the papers and wrote criteria that ask for them, so the answer keys can say it. The [rules](PROTOCOL.md#the-errors-that-the-answer-key-names) were written before each exam, and the engine was sealed first.

| | Engine | Found |
|---|---|---|
| Exam 1: criteria that speak of arithmetic | `frozen-v5` | 13 of 39 (33%, range 21 to 49) |
| Exam 2: other criteria that speak of an error, with figures | `frozen-v6` | 5 of 39 (13%, range 6 to 27) |
| **Both** | | **18 of 78 (23%, range 15 to 34)** |

- **The easy half and the hard half.** A total under its column is found almost always. What is missed stands in sentences ("the cap of $3 million is reached at $70 million"), needs a day or an amount from another paragraph, or has a layout that no check knew.
- **Learning helped where it was taught, and not beyond.** Before exam 1 the engine had been taught the misses of 83 other tasks, and there it went from 12 to 26 of 30. In exam 1 that brought one error more than the version before (13 against 12), and in exam 2 none (5 against 5).
- **After the exams** the misses were read and general checks were written for them. The engine in `src/` finds 30 of 39 and 18 of 39. Those two counts are no test, because it was repaired on these errors.
- **Corrections.** The first count of exam 1 was 11 of 30. It had two faults. The labels had been made in two minutes and lacked nine errors, eight of which the tool misses. And two versions of the engine had read the same papers in memory, where the first one left notes that the second one used. The engine no longer writes into the papers.
- **One label is doubtful.** "4,200 units at an average selling price of $15,950" for $66,975,000 may be a rounded average. It stays in, as a miss.
- **With a language model** that only points at figures (`--model`), a run on 30 of the errors of exam 1 was stopped after 18 for lack of time. It had found 11 of the 18. Its other finds were not read, so this says nothing about false alarms.

The labels are Claude's, and no lawyer has checked them. They are in [`agent/exam.json`](agent/exam.json). `node research/agent/exam.mjs <folder> research/frozen-v6` repeats the count.

## Two more readers

One reader can be wrong in the same way again and again. So two AI models from other makers read the same evidence, without Claude's labels, its reasons or the tool's own grade: `nemotron-3-ultra-550b-a55b` (reader 2) and `gemini-3.5-flash-lite` (reader 3). Their [rules](PROTOCOL.md#two-more-readers) and [questions](readers/questions.mjs) were fixed before they saw a case.

| How often they agree with Claude's first labels | Reader 2 | Reader 3 |
|---|---|---|
| Is the find a real contradiction? | 189 of 220 (86%), kappa 0.72 | 191 of 220 (87%), kappa 0.74 |
| What did the published work do with the error? | 137 of 145 (94%), kappa 0.89 | 136 of 145 (94%), kappa 0.87 |
| What did the memos of today's product do? | 46 of 49 (94%), kappa 0.86 | 45 of 49 (92%), kappa 0.80 |

| The result, if one reader alone had decided | Claude, first labels | Reader 2 | Reader 3 |
|---|---|---|---|
| Real contradictions among the finds | 145 of 220 (66%, 59 to 72) | 121 of 220 (55%, 48 to 61) | 122 of 220 (55%, 49 to 62) |
| ... in the last round | 29 of 40 (72%, 57 to 84) | 26 of 40 (65%, 50 to 78) | 27 of 40 (67%, 52 to 80) |
| Published work: raised | 15 of 145 (10%, 6 to 16) | 16 of 145 (11%, 7 to 17) | 14 of 145 (10%, 6 to 16) |
| ... repeated | 98 of 145 (68%, 60 to 75) | 96 of 145 (66%, 58 to 73) | 97 of 145 (67%, 59 to 74) |
| ... silent | 32 of 145 (22%, 16 to 29) | 33 of 145 (23%, 17 to 30) | 34 of 145 (23%, 17 to 31) |
| Today's product: raised | 19 of 29 (66%, 47 to 80) | 17 of 29 (59%, 41 to 74) | 19 of 29 (66%, 47 to 80) |

- **Every disagreement was read once more against the papers.** There were 60. Each has [a written answer](readers/rulings.json), which also stands beside the case on the [evidence page](../docs/evidence.html).
- **Five labels were wrong and are corrected.** In round 1 no. 41 and round 4 no. 24 the finished work does state the wrong figure, so it is "repeated" and not "silent". In round 2 no. 36 it states another wrong total of the same table, so it is "silent" and not "repeated". Two are no contradictions at all. In round 2 no. 8 the seventeen months fit the other date in the same sentence. In round 1 no. 9 the 20 patents that the sum lacks are international applications, and they stand on the next sheet. Both are taken out, here and in the test with [single passages](#the-same-errors-shown-to-models-one-by-one).
- The shares did not move: 15 errors raised, 97 instead of 98 repeated, and 31 instead of 32 not mentioned.
- In the other cases the papers bear out the label. Three are close, and all are counted in favour of IRYS: round 4 no. 16 of the published work, and no. 1 and no. 24 of the live test.
- This does not replace a lawyer. Three AI readers can share a blind spot. And the passages they saw were picked by code, which once missed the sentence that mattered (no. 22, asked again).

`node research/readers/score.mjs all` prints every disagreement.

## What these numbers do not show

- The benchmark's papers are invented. The errors in them were mostly made by whoever or whatever wrote them. The contracts show that people make the same kinds of mistakes, but not how often they do in the papers of a real matter.
- Only one agent's finished work was read, because only one was published in full. Its worker model was `gemini-3.7-flash`. Nothing here says that other agents do better or worse. The 143 come from the published run. For what the same product does today, see the 29 tasks above.
- The 143 are errors our engine can find. Contradictions of meaning are not among them.
- "Repeated" does not mean that harm was done. Some of the errors are small.
- The finds were read by an AI that knew what the engine had said, and the same assistant wrote the engine. Two other AI models read them blind. No lawyer did.

## Known false alarms

Seen in the sealed rounds. Each is a good first issue.

- A sum that is joined to a rounded projection in the same sentence ("$68M projection ... = ~$68M").
- A group counted by its lines and again by its subtotal.
- A subtotal whose name leaves one line out on purpose.
- "Two (2,000,000) Million shares", and numbers joined by "&" ("Four Hundred & Sixty-Five Thousand").
- A table cut by a page break: the total stands on the next page and the first lines are missed.
- Two numbers that the filing puts into one cell.
- "Six quarters (18 months)" read as words against digits.
- "2.5x TCC (2.5 x $1,450,000)" and "2x ACV, which equals 2 x $720,000".
- Factors and rates added to amounts.
- A song called "Tell me another one (50)".
- "Section 5.04 the Credit Agreement", with the "of" missing, taken for a section of the same paper.
- A section marked "[Reserved]".

## Found outside the sealed rounds

These were found while building or while looking at single tasks. They are true, but they are in none of the shares above.

- **The settlement with the SEC** (`corporate-governance/draft-markup-of-proposed-settlement-agreement`). Nine hospitals add up to $22,200,000, the subtotal says $24,200,000. The agent's counter-offer is built on the higher figure and comes out $1,160,000 too high. Criterion C-004 demands the $24.2 million.
- **Three business days** (`contracts/corporate-ma/merger-agreement-playbook-escalation`). An e-mail counts three business days from Friday, 11 July 2025 to Monday, 14 July. The memo confirms it "exactly", criterion C-041 repeats the count, and the judge passes it. No way of counting gives three.
- **A cutoff date** (`capital-markets/draft-comfort-letter-request`). "June 6, 2025 (being three business days prior to the expected pricing date)", which is Monday, 9 June. Criterion C-022 asks for it.
- **Eighteen more**, in 15 tasks, came with [the checks of 24 December](after-v4.md#sentences-in-plain-words-24-december-2026).
- **Ten more**, in nine tasks, came when [long and wide tables](after-v4.md#long-and-wide-tables-24-december-2026) were checked as well. The sealed engines passed over totals of more than 80 lines and tables with more than 600 rows.
- **Twelve more**, in eight tasks, came with [plain sentences in long memos](after-v4.md#the-same-sentence-in-a-long-memo-24-december-2026), [every currency](after-v4.md#every-currency-and-digits-that-stand-first-24-december-2026) and [bills and lists](after-v4.md#bills-and-lists-line-by-line-24-december-2026).

## The other count: which tasks fail

Before any paper was opened, two models sorted the 18,086 criteria of a sample by what they ask for: tell the reader something, work something out, or doubt something. IRYS's published verdicts were then counted per group. Outside eleven large data-room tasks, the agent missed 2.3% of the criteria that ask it to tell, 5.6% of those that ask it to reason, and 10.6% of those that ask it to doubt (by the second model's sorting: 2.3%, 5.4% and 8.4%). The two models agree on the three groups in 87% of cases (kappa 0.78). In a blind check of 90 criteria, sorted once more by Claude, they matched in 90% and 88%.
