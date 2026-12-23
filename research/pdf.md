# The same paper as a PDF

Lawyers mostly get PDFs. A PDF has no paragraphs and no tables. It has letters at places, and sometimes drawn lines. A program has to work out which letters form a word, which lines form a paragraph and which words form a row.

Our first reader was bad at that. When a paper from Word or Excel was printed as a PDF, half of the rows of its tables came back wrong, and more than four in ten doubts were lost. On 23 and 24 December 2026 we rebuilt it. This page says how well it works now, and how we know.

## The test

We took Word and Excel papers from [Harvey LAB](https://github.com/harveyai/harvey-labs), because there the paragraphs and rows are known. Each paper was printed as a PDF in three looks: with a box around every cell, with lines only under the rows, and without any lines. Then the PDF was read back and compared with the paper.

- A **paragraph** counts only if it comes back as one paragraph with the same letters. Glued to its neighbour or cut in two is wrong.
- A **row** counts only if it comes back with the same cells. Rows with one filled cell were not counted.
- The **doubts** are what the engine finds in the paper, and in its PDF. The engine is the same, only the reader differs.

The reader was built with the 137 papers that hold the 143 errors of our main test. Numbers from those would flatter it. So a program drew 100 other papers, twice, from the tasks of the sealed test. Each time the reader was committed before it read the first of them.

## Before, and blind

**First draw**, read with commit `e4f03bf`:

| Look | Pages | Paragraphs | Rows | Doubts kept, of 33 | Doubts only in the PDF |
|---|---|---|---|---|---|
| Boxes | 1,749 | 90.2% → **98.3%** | 42.7% → **100.0%** | 20 → **31** | 24 → **2** |
| Lines under the rows | 1,745 | 89.6% → **98.8%** | 57.7% → **99.6%** | 20 → **32** | 20 → **1** |
| No lines | 2,647 | 91.6% → **98.6%** | 45.4% → **97.6%** | 20 → **31** | 29 → **4** |

In all five places where a doubt was lost, the same doubt came back with another count: "22 passages still have blanks to fill in" instead of 20. Two of the others were false alarms that a PDF alone had caused: a title glued to the title of the page before it, and a row at the top of a page that was torn into four.

We repaired what this draw had shown and drew again.

**Second draw**, read with commit `fd813d2`:

| Look | Pages | Paragraphs | Rows | Doubts kept, of 24 | Doubts only in the PDF |
|---|---|---|---|---|---|
| Boxes | 1,436 | 91.1% → **98.6%** | 42.8% → **100.0%** | 13 → **24** | 25 → **2** |
| Lines under the rows | 1,434 | 91.3% → **98.6%** | 57.0% → **99.9%** | 13 → **24** | 20 → **2** |
| No lines | 2,198 | 91.4% → **98.6%** | 45.7% → **97.7%** | 12 → **24** | 22 → **0** |

No doubt was lost. The four that only the PDF gave come from three places: a heading glued to the sentence on the page before it ("It relies on Section 13.2, which does not exist"), and the lines of two forms that were glued together, so that their blanks looked like blanks in a sentence.

## Today

We repaired that too. The reader now learns how far lines stand apart only from sentences that go on in the next line, so that the lines of a form no longer look like one paragraph. It has now been changed with all 337 papers in view, so these numbers are **not blind**:

| Look | Paragraphs, of 47,191 | Rows, of 28,265 | Doubts kept, of 324 | Doubts only in the PDF |
|---|---|---|---|---|
| Boxes | 99.5% | 99.99% | 324 | 0 |
| Lines under the rows | 99.6% | 99.95% | 323 | 1 |
| No lines | 99.1% | 98.8% | 322 | 2 |

The three doubts that differ are again the same ones with another count of blanks.

## What still goes wrong

- **Tables without lines, with long text in their cells.** If two rows stand as close as the lines of one cell, only the text can part them. About 1 row in 80 comes back wrong in this look.
- **The end of a page.** If the last line of a page is full and its sentence has ended, nothing shows whether the next page goes on with the same paragraph. Such paragraphs are left together.
- **Scanned pages** have no letters. The report names them as not read.
- All these PDFs were printed by one browser. Those of other programs are built differently. We had about twenty to look at, from manuals to forms, and no known truth to compare them with.

## Page and line

On the paper of many US courts, in the records of hearings and in drafts every line has a number in the margin. The reader takes these numbers out of the text and cites by them, as everybody else does: "page 3, line 5".

## Do it again

`node scripts/as-pdf.mjs contract.docx folder/` prints your own papers and compares them. It needs Edge or Chrome, and nothing leaves the computer. `--more` names every paragraph, row and doubt that differs.

`node scripts/as-pdf.mjs --set blind-2 ../harvey-labs` repeats a test with a copy of Harvey LAB, commit `7be41d5`. The papers of the three sets are listed in [`pdf-papers.json`](pdf-papers.json). The frozen readers are commits of the pull request that brought this page.
