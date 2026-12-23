# What changed after the last sealed test

The engine that was tested last is in [`frozen-v4`](frozen-v4). All shares in the README and in [`NOTES.md`](NOTES.md) belong to the frozen engines. The engine in `src/` is v4 with these repairs, all made on 23 December 2026 after the test was over:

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

**The effect:** both engines were run over all 1,749 tasks of the benchmark, the last time after all of this. One find differs, the first one in the table: the same place, the same wrong total, another sum of the lines. One was gained, the e-mail in the last row. None was lost.

The check of a draft was also improved after its results were written down. It now knows more ways to say that a figure does not fit: an arrow, the headings of a table, a list with one figure on each line. It also follows a time limit that was not kept, and an error that the draft copies from the papers is no longer counted a second time as a slip of the draft. On the labelled errors no verdict changed by this.

One more thing came from the [second readers](NOTES.md#two-more-readers): a finished memo repeated a wrong total of "$39.0M", and both the check and we had missed it. A small total now counts when it stands beside three of its own lines, or in a passage about the same subject. On the labelled errors that changed one verdict, this one. In the 50 memos of IRYS's product it now gives two alarms about the memo itself, and both are real. It is not part of the frozen engine.

`node scripts/seal.mjs research/frozen-v4` compares `src/` with the tested engine and names the files that differ.
