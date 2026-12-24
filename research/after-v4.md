# What changed after the last sealed test

The engine that was tested last is in [`frozen-v4`](frozen-v4). All shares in the README and in [`NOTES.md`](NOTES.md) belong to the frozen engines. The engine in `src/` is v4 with these repairs, all made on 23 December 2026 after the test was over, with [new checks for sentences in plain words](#sentences-in-plain-words-24-december-2026), and with checks for [long tables](#long-and-wide-tables-24-december-2026):

| Repair | What was wrong |
|---|---|
| A line of a table that begins with a dash counts as a line. | "— Insurance Settlement Proceeds, $215,000" was left out of a sum. The find was real, but our figure was wrong: $36,890,000 instead of $37,105,000. IRYS's product found the right one, and four other models copied ours. |
| "7,100 square feet each plus 2,844" is no simple sum. | A false alarm in a finished memo. |
| "February 30+ days past due" is no date. | A false alarm in a finished memo. |
| Amounts are printed as they are written: $843,737.30, not $843,737.3. | Only the way a figure is shown. |
| Letters that a PDF joins into one character are read as two. | "ﬁfteen thousand dollars ($15,000,000)" went unnoticed, because "fi" was a single character. We found this by running the tool on our own report. None of the benchmark's papers contains such a character. |
| An amount in brackets after its words is not shown as negative. | Only the way a figure is shown. |
| A sentence may vouch for the date before it: "...by Friday, July 11, 2025. This satisfies the requirement of at least three business days before the meeting (July 14)." | The engine passed over this e-mail, the one the README opens with, because the count stands in a sentence of its own and "July 14" has no year. It had caught the same claim in the finished memo and in the answer key, which name both dates. |

The readers were changed as well. They do not touch what the checks find, only what the report says about the papers: a file without any text, a picture and any other file that is no document are refused instead of counted as "0 doubts". Pages of a PDF or a Word file that are only pictures are listed as not read, and so are pages that break off or are missing, and formulas whose results were never stored. A damaged or locked Office file is refused with the reason, never read in part. Text files in UTF-16, as Notepad and Excel can save them, are read, and so is what was typed into a PDF form.

The reader of PDFs was built anew. Tables in a PDF used to come back torn, and with them more than four in ten doubts were lost. [`pdf.md`](pdf.md) has the numbers before and after, from two blind draws. The papers of the benchmark and the contracts from the SEC are Word, Excel, mail and text files, so none of the numbers in [`NOTES.md`](NOTES.md) depends on it.

The source was also laid out anew, with shorter lines and one declaration on each, and some long expressions were taken apart. That changes no find.

**The effect of the repairs:** both engines were run over all 1,749 tasks of the benchmark, the last time after all of this. One find differs, the first one in the table: the same place, the same wrong total, another sum of the lines. One was gained, the e-mail in the last row. None was lost.

The check of a draft was also improved after its results were written down. It now knows more ways to say that a figure does not fit: an arrow, the headings of a table, a list with one figure on each line. It also follows a time limit that was not kept, and an error that the draft copies from the papers is no longer counted a second time as a slip of the draft. On the labelled errors no verdict changed by this.

One more thing came from the [second readers](NOTES.md#two-more-readers): a finished memo repeated a wrong total of "$39.0M", and both the check and we had missed it. A small total now counts when it stands beside three of its own lines, or in a passage about the same subject. On the labelled errors that changed one verdict, this one. In the 50 memos of IRYS's product it now gives two alarms about the memo itself, and both are real. It is not part of the frozen engine.

## Sentences in plain words (24 December 2026)

We typed 30 short contradictions into the page, the way a visitor would: "Friday is three business days before Monday." The engine saw 10 of them. It had learned from contracts, and nobody writes like that in a contract. It now sees 28. What was added:

| Check | A sentence it now reads |
|---|---|
| Days without a year, weekdays alone, "two weeks later", "the tenth anniversary of" | "30 days before March 31 is March 15." |
| Days that the paper names somewhere else | "150 days after the Petition Date (August 14, 2025)", and three pages earlier "Petition Date: March 14, 2025" |
| Periods that are over before they begin | "It starts on January 1, 2026 and ends on December 31, 2025." |
| A whole and its parts | "The price of $500,000 consists of $300,000 in cash and $150,000 in shares." |
| Shares of an amount, also of one that is named somewhere else | "5% of the Purchase Price ($3,500,000)" |
| Equal payments, a rate and a time, a price and a number | "$37,500 in twelve monthly installments, $525,000 in all" |
| Changes, taxes, discounts | "The price rose from $100 to $150, an increase of 40%." |
| A weekday behind its date | "On October 3, 2023, a Friday" |
| One thing with two figures, only in short texts | "The price is $5,000,000. The buyer pays the price of $5,500,000." |
| Rates, products, sums and ages, [only in short texts](#texts-of-a-few-sentences) | "She works 8 hours a day, 5 days a week, so she works 45 hours a week." |

The kernel got two new rules for this. It looks up the passage that names the day and counts again, and it adds up shares of one whole.

**In the papers of the benchmark** the new checks find 18 contradictions in 15 of the 1,749 tasks, and none was lost. We read all of them, and all are real. Ten business days before 1 April 2025 is 18 March, and an e-mail says 21 March. 180 days after 1 October 2027 is 29 March 2028, and both drafts of a power contract say 31 March, three times each. 5% of $87,500,000 is $4,375,000, and a closing checklist says $3,500,000. Three business days before Monday, 9 June 2025 is 4 June, and an underwriting agreement says Friday, 6 June: the same slip as in the e-mail that the README opens with. These papers were used to build the checks, so this says nothing about how often the checks are wrong.

**In texts by AI models** we first got about as many false alarms as real finds. Memos put unrelated figures side by side, in brackets and without verbs. We read all 138 finds in 4,470 such texts and wrote down the harmless reasons, about 35. They stand in the code with the sentence that taught them, and [`test/plain-words.test.js`](../test/plain-words.test.js) keeps them. Of the 61 finds that are left, most are slips of the models: "$2,712,272 ($1,288,636 for 2021 and $1,448,750 for 2022)", which makes $2,737,386, or "exactly 90 days" that are 92.

**On contracts nobody had looked at.** We froze the engine and drew 6,366 new contracts from the SEC collection at random, 797 million characters. The new checks added five doubts and took none away. We read all five, and only one is real: a government contract [of 1998](https://www.sec.gov/Archives/edgar/data/1060531/0000891618-98-003945.txt) that runs "from 12 November 1998 through 11 June 1998". Four are false alarms of one check, the one for a thing with two figures: "an annual fee of $75,000" for one service and "an annual fee of $15,000" for another. The small word "an" gives it away, and the check now steps aside for it. So in real contracts the new checks are rare, and in this draw they were wrong more often than right.

### Texts of a few sentences

People who try the tool type what stands in no contract: "The fee is $300 per hour. For 10 hours that is $3,500." So short texts now have a reader of their own, [`src/units.js`](../src/units.js). It notes for every figure what it counts, and for what: dollars per hour, slices per pizza, days per year. The units decide which figures belong together. The check speaks up only if the passage is short, if every figure in it is used, and if no other sum leads to the figure that is stated.

Three AI models wrote 531 such texts for us, some with a contradiction and some without. We read them and wrote down which is which. The first lot was there to build with. For the other two the engine was frozen, and our labels were written, before it saw them:

| Lot | Contradictions | Found blind | Harmless texts | Doubted blind | Found after we read the misses |
|---|---|---|---|---|---|
| 1, to build with | 41 | | 118 | | 28 |
| 2, sealed | 52 | 17 | 105 | 0 | 31 |
| 3, sealed | 42 | 18 | 106 | 0 | 28 |

We left out 67 texts that can be read either way. So of contradictions typed in words it does not know, the tool finds a good third: 35 of 94. The version before found none of them. It did not doubt one of the 211 harmless texts.

Then we gave it every paragraph of real papers as if somebody had typed it: 88,933 paragraphs to build with, and with the engine frozen 120,000 from the sealed tasks and 84,961 from contracts filed with the SEC. The frozen engine gave six new doubts. Two are real, and four were false alarms: the numbers of three sections taken for a sum, shares among dollars, "the remaining 4 families" of a number that nobody names, and two positions in a negotiation added up. All four are repaired, and [`test/short-texts.test.js`](../test/short-texts.test.js) keeps them.

**What we tried and left out**, because the papers did not bear it out:

- Lists that are announced with a number ("three conditions: (a) ..., (b) ..."). Of 1,378 such lists 1,356 fit. Of the 12 that seemed not to, two were real slips.
- One thing with two figures in long papers. 926 things are stated twice or more in plain words, 839 with one figure. We read 14 of the others, and none was a sure contradiction: two loans, two licences, a limit for each claim and one for the year. So this check stays with short texts, of at most twelve paragraphs.
- Amounts that are defined twice, 196 candidates, none real.
- Shares of an amount that another paper of the same task names. The papers often speak of different deals.

## Long and wide tables (24 December 2026)

Until now a table with more than 600 rows was passed over without a word, and a total of more than 80 lines was never doubted. **These limits hold for the sealed engine too**, so its numbers leave such errors out. They were there to save time: without them a table with 4,000 rows took over a minute. The sums are now built up line by line. 4,000 rows take 0.6 seconds, and the limit is 20,000. The report names every table beyond it as not checked.

In the papers of the benchmark this finds eight wrong totals more, in eight tasks. In a law firm's invoice 117 entries add up to $215,680, and the subtotal says $193,372.50. In the costs of an arbitration 303 lines add up to 3,651,470, and the grand total says 3,954,350. Tables with more than 16 columns of figures had no check of their rows either. Two rows of a trial budget are wrong. One row more looks wrong and is not, and the report lists it under "worth a look". We read all of them.

In a table where a subtotal is wrong and the total below it is right, the report now says so and doubts the subtotal alone.

A list without sentences, such as 8,000 loans in one single paragraph, took 20 seconds. It now takes half a second.

`node scripts/seal.mjs research/frozen-v4` compares `src/` with the tested engine and names the files that differ.
