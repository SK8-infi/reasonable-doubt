# What changed after the last sealed test

The engine that was tested last is in [`frozen-v4`](frozen-v4). All shares in the README and in [`NOTES.md`](NOTES.md) belong to the frozen engines. The engine in `src/` is v4 with these repairs, all made on 23 December 2026 after the test was over, with [new checks for sentences in plain words](#sentences-in-plain-words-24-december-2026), and with repairs for [pasted text](#papers-as-people-copy-them-24-december-2026), [long tables](#long-and-wide-tables-24-december-2026), [shorthand](#shorthand-24-december-2026), [other currencies](#every-currency-and-digits-that-stand-first-24-december-2026) and [bills](#bills-and-lists-line-by-line-24-december-2026):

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

**Everything on this page together:** over the same 1,749 tasks the engine of today makes 41 doubts more than the sealed one, and by our reading all 41 are real. It corrects one. It adds one false one, listed under "Worth a look", and three false ones are gone. No right one was lost.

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
| Rates, products, sums and ages, [only in plain sentences](#the-same-sentence-in-a-long-memo-24-december-2026) | "She works 8 hours a day, 5 days a week, so she works 45 hours a week." |

The kernel got two new rules for this. It looks up the passage that names the day and counts again, and it adds up shares of one whole.

**In the papers of the benchmark** the new checks find 18 contradictions in 15 of the 1,749 tasks, and none was lost. We read all of them, and all are real. Ten business days before 1 April 2025 is 18 March, and an e-mail says 21 March. 180 days after 1 October 2027 is 29 March 2028, and both drafts of a power contract say 31 March, three times each. 5% of $87,500,000 is $4,375,000, and a closing checklist says $3,500,000. Three business days before Monday, 9 June 2025 is 4 June, and an underwriting agreement says Friday, 6 June: the same slip as in the e-mail that the README opens with. These papers were used to build the checks, so this says nothing about how often the checks are wrong.

**In texts by AI models** we first got about as many false alarms as real finds. Memos put unrelated figures side by side, in brackets and without verbs. We read all 138 finds in 4,470 such texts and wrote down the harmless reasons, about 35. They stand in the code with the sentence that taught them, and [`test/plain-words.test.js`](../test/plain-words.test.js) keeps them. Of the 61 finds that are left, most are slips of the models: "$2,712,272 ($1,288,636 for 2021 and $1,448,750 for 2022)", which makes $2,737,386, or "exactly 90 days" that are 92.

**On contracts nobody had looked at.** Four times we froze the engine as it stood, drew new contracts from the SEC collection at random and compared it with the engine from before these checks. We read every doubt that was new and every one that was gone:

| Draw | Contracts | Characters | New doubts | Real | False | Real ones lost |
|---|---|---|---|---|---|---|
| 1 | 6,366 | 797 million | 5 | 1 | 4 | 0 |
| 2 | 7,604 | 1,059 million | 5 | 3 | 2 | 1 |
| 3 | 4,650 | 664 million | 0 | | | 0 |
| 4 | 6,771 | 913 million | 2 | 1 | 1 | 0 |

So in real contracts the new checks are rare: twelve doubts in about 25,000 contracts, and they were wrong more often than right. Four of the five real ones are periods that are over before they begin: "from 12 November 1998 through 11 June 1998" in [a government contract](https://www.sec.gov/Archives/edgar/data/1060531/0000891618-98-003945.txt), a lease "commencing on November 1, 2017 and ending on October 31, 2010" in [a credit agreement](https://www.sec.gov/Archives/edgar/data/1697500/000155837018001571/soi-20171231ex10234e643.htm). The fifth is a term of "24 months from the Effective Date, or until December 31, 2027, whichever is earlier", where 24 months end a year before that.

Every mistake of a draw was repaired before the next one. Six of the seven false alarms were about what directors are paid: "an annual fee of $75,000" for one task and "an annual fee of $15,000" for another, $2,000 for a meeting of the board and $1,500 for one of a committee. The seventh was "$31.4 million, comprised of $29.2 million of unrealized gains and $2.2 of realized gains", where the word "million" is written once too few. The real one that was lost, a "90 day period" from 1 February 1996 to 2 May 1997 in [an agreement of 1997](https://www.sec.gov/Archives/edgar/data/312667/0000950148-97-000783.txt), is found again.

The engine of the fourth draw was also slow: it took 169 seconds for one filing, a list of loans of ten million characters without a line break. The one before took four, and so does the one of today.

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
- Changes in other word orders, such as "to $9.2 million from $8.4 million, up 9%" or "from $8.4 million to $9.2 million (9%)". 230 of them fit. We read the 72 that seemed not to, and none was a slip: they give a growth per year, a margin or a range.

## Papers as people copy them (24 December 2026)

Not everybody hands over a file. People copy a table out of Excel or a clause out of a contract and paste it.

**Tables and whole papers.** We copied every table and every Word paper of the 1,749 tasks the way Excel and Word put them on the clipboard, and compared the doubts with those of the paper itself.

| | The version before | Now |
|---|---|---|
| 43,835 tables, doubts kept | 1,393 of 2,031 | 2,034 of 2,040 |
| the same, doubts the paper does not give | 690 | 5 |
| 10,055 Word papers, doubts kept | 2,356 of 2,420 | 2,417 of 2,420 |
| the same, doubts the paper does not give | 46 | 10 |

**Clauses with everything around them.** We took the 531 typed sentences from above, put a number in front of them in 42 ways ("4.2", "§ 5", "4.2 Payment.") and other text around them in 26 ways (a heading, a page number, the mark of a source, an e-mail signature). "4.2" in front of a sentence used to hide 36 of 89 contradictions and to raise 26 false ones, because 4.2 was read as a figure. Now no way raises a false one, except where a line is broken so that it begins with a number, and most ways lose none or up to three. A bare "3" without a dot can still hide six. Sentences in capitals lose 59, and we left it at that.

## Long and wide tables (24 December 2026)

Until now a table with more than 600 rows was passed over without a word, and a total of more than 80 lines was never doubted. **These limits hold for the sealed engine too**, so its numbers leave such errors out. They were there to save time: without them a table with 4,000 rows took over a minute. The sums are now built up line by line. 4,000 rows take 0.6 seconds, and the limit is 20,000. The report names every table beyond it as not checked.

In the papers of the benchmark this finds eight wrong totals more, in eight tasks. In a law firm's invoice 117 entries add up to $215,680, and the subtotal says $193,372.50. In the costs of an arbitration 303 lines add up to 3,651,470, and the grand total says 3,954,350. Tables with more than 16 columns of figures had no check of their rows either. Two rows of a trial budget are wrong. One row more looks wrong and is not, and the report lists it under "worth a look". We read all of them.

In a table where a subtotal is wrong and the total below it is right, the report now says so and doubts the subtotal alone.

A list without sentences, such as 8,000 loans in one single paragraph, took 20 seconds. It now takes half a second.

## Shorthand (24 December 2026)

"Profit rose from $1.2 to $1.5 million": the word "million" stands behind one figure and is meant for both. We typed 80 such sentences that are right, and the version before doubted 20. Now it doubts none, and it finds mistakes in such sentences. The kernel follows the same rule: a sum does not count as wrong if it fits once "million" is read with every figure.

"24 months from today or until 31 December 2027, whichever is earlier" names two days on purpose. Of 13 such sentences the version before doubted 9, now none. That has a price: the fifth find of the draws above is written the same way, and the tool passes over it now.

All of these sentences are ours, so they show what was repaired, and not how often the tool is right.

## The same sentence in a long memo (24 December 2026)

The reader of plain words used to stay with short texts, because long papers are full of notes. What that cost we had not measured. So we took the typed contradictions that the tool finds when they stand alone, and put each of them into a memo of 40 harmless paragraphs and into the middle of a longer paragraph:

| | The version before | Now |
|---|---|---|
| In a memo of 40 paragraphs | 10 of 87 | 80 of 87 |
| In a longer paragraph | 16 of 85 | 85 of 85 |
| In a longer paragraph with other figures in it | 16 of 85 | 79 of 85 |
| In a longer paragraph of such a memo | 10 of 85 | 80 of 85 |
| 320 harmless texts in the same places, doubted | 0 | 0 |

We repaired the reader on these same sentences, so the table says what it does now, not how it will do with new ones.

It takes plain sentences wherever they stand, one, two or three in a row. Plain means whole sentences without brackets, dashes or lists. It doubts a result only if every figure of these sentences is used and if nothing else in the paragraph explains it: after "a filing fee of $500 is due on top", 10 hours at $300 may well cost $3,500.

In all papers of the benchmark that makes three doubts more, and all three are real. "3,000,000 shares at $0.0001 per share" cost $300, and an e-mail and a lawyer's notes about it say $0.30. A tablet of 187.5 mg with a coat of 7.5 mg does not weigh 190.0 mg. In 4,467 texts by AI models no new one came up.

**Lines that only look wrong.** Then we asked the opposite: what happens if somebody pastes a line full of notes, such as "5% Safe Harbor Year 1: $23,178 (or $29,166)"? We let the reader loose on such lines in papers and in texts by AI models, without its rule about plain sentences, and collected the 102 harmless ones it got wrong. Pasted alone, the version before doubted 92 of them, the one of today none. We picked these lines because they are hard, and we used them for the repair, so the numbers say nothing about ordinary lines.

For those we drew 60,000 lines at random from the texts by AI models and pasted each one alone. The version before doubted 325 of them, the one of today 101. What is gone was noise: 168 marks of a redline such as "[INSERTED: ...]", which it took for blanks, 53 exhibits that a single clause cannot bring along, and four figures read wrongly. Of the 101 that are left, 85 hold a blank such as "[●]" or "____". We read the other 16: one is a false alarm, and the rest are slips of the AI or of its papers, or a holiday that decides the count. One text writes "$500,250,000 – $485,242,500 = $14,907,500", and behind it "Confirmed." It is $15,007,500.

**On contracts nobody had looked at** we did what we had done four times before: froze the engine, drew new contracts from the SEC collection at random and read every difference. In 7,461 contracts with 976 million characters it raised three new doubts, and all three were false. It added the "1" of "Count 1" to an amount of $400. It took one balance off another and came out below zero. And in "Ten, this Agreement is signed in six copies" it saw ten of something. One right doubt was lost, because a whole contract had been filed as one single paragraph and looked like a clause. All four are repaired. So this reader is for memos: in contracts it found nothing that the older checks had not.

After the repair we did it once more: 5,446 new contracts with 670 million characters, one new doubt and none lost. The new one was false as well: premiums "for ten weeks from September 1, 2001", and in the same sentence some forms "prior to November 1, 2001". The reader now sees that the second date belongs to something else.

## Every currency, and digits that stand first (24 December 2026)

**One space hid the mistake.** The papers of the benchmark are American and write "$300". In much of the world people write "₹ 300", "Rs. 300/-" or "US$ 300", and the checks did not know all of these. We took 592 sentences with dollar amounts from our tests and lists, wrote each one in 15 other ways and compared the verdicts. The version before finds a contradiction in 114 of them, the one of today in 124:

| Written as | The version before | Now |
|---|---|---|
| "€300", "£300", "₹300" | the same as in dollars | the same as in dollars |
| "USD 300", "INR 300", "Rs 300", "US$300" | up to 4 missed, 1 false | the same as in dollars |
| "CHF 300" | 16 missed, 1 false | the same as in dollars |
| "$ 300", "US$ 300", "₹ 300" | 76 or 77 missed, 4 or 5 false | the same as in dollars |
| "Rs. 300", "Rs.300" | 7 missed, 6 or 7 false | the same as in dollars |
| "Rs. 300/-" | 61 missed, 8 false | 2 missed, 0 false |

"₹5 lakhs" with an "s" was read as five rupees, and "₹1.2 Cr" as one rupee and twenty paise. Both are read now, also "Rs. 1 crore 25 lakhs" as one amount. And a result is shown in the currency of the page: "₹18,00,000", where the version before wrote "$1,800,000".

**Digits first.** "Sixty (30) days" was compared, "30 (sixty) days" was not. In the papers of the benchmark and 456 contracts 1,556 figures have nothing but a number in words behind them, and 1,476 of these pairs agree. Nearly all the others say something else on purpose, such as "December 31, 2030 (five years)" or "$21,600,000 (ten quarters)". One is a contradiction: a contract for slot machines says "USD5,470,000 (United States Dollars Five Million Three Hundred and Forty Thousand Only)".

**Everyday sums.** Three kinds of sentence were read, but not worked out: a price with its tax ("VAT at 20% on $250,000 is $50,000, for a total of $295,000"), a fee in per cent ("A brokerage of 2% comes to $350,000", which the kernel took for a rounded 2.33%), and one rent for a month and for a year.

In all papers of the benchmark and the 456 contracts this makes two doubts more, and both are real. The second one is in a memo about taxes: EUR 14,200,000 at 15.825% and EUR 9,800,000 at 17.15% come to EUR 3,927,850, not to "approximately EUR 7,360,000". Nothing was lost. In 4,467 texts by AI models no new doubt came up, and one that was only "worth a look" went away.

**On contracts nobody had looked at** this was the best of the seven draws. In 5,116 new contracts with 685 million characters the engine raised three new doubts, all three are real, and none was lost:

- "United States Dollars Seventy Thousand Only (US$74,000)", the price of a [sale of shares](https://www.sec.gov/Archives/edgar/data/1500122/000168316818002171/noble_8k-ex1002.htm) in 2018,
- "RMB 740,000.00 (Seventy-Four Thousand)", the most that a [guarantee](https://www.sec.gov/Archives/edgar/data/1485933/000114420412018759/v305279_ex10-23.htm) of 2012 covers,
- "$55,000 (fifty-five thousand five hundred dollars)", the principal of a [note](https://www.sec.gov/Archives/edgar/data/1589149/000121390020009660/ea120874ex10-6_massroots.htm) of 2020.

All seven draws together: 43,414 contracts, 19 new doubts, 8 of them real. Most of the false ones came from the reader of plain sentences, and each has been repaired. The engine takes about 8% longer than before.

## Bills and lists, line by line (24 December 2026)

A lawyer's invoice in Word is a table, and tables were checked from the first day. The same invoice in an e-mail is a list: "Rent: $2,000", "Power: $300", "Total: $2,400". Such lists were hardly checked at all. The reader of text even took their lines for one wrapped sentence. So we wrote down everyday bills, each once with a mistake and once without, and then changed the engine until it read them:

| | The version before | Now |
|---|---|---|
| Wrong bills and lists found | 5 of 23 | 22 of 23 |
| Wrong lines and sentences found, such as "12 hours @ $250: $3,200" | 11 of 41 | 39 of 41 |
| The same 41 put right, and still doubted | 0 | 0 |
| Other bills that are right, or have a reason of their own, doubted | 1 of 61 | 1 of 61 |

These are our own sentences, and we repaired the engine on them. So the table says what it reads now, not how it will do on yours. The one false alarm is a lab report, "Age: 45, Weight: 80 kg, Total cholesterol: 210".

What is new:

- **A typed list is a table without lines.** It goes through the same checks as a table, with the same reasons to let a total go. Because nothing frames such a list, a wide gap is no doubt in a long paper: lines such as "Revenue", "EBITDA" and "Total debt" stand below each other and add up to nothing.
- **A tax says how much it is.** "GST (18%): ₹13,500" on ₹85,000 is doubted, but only if the total below shows that the ₹85,000 is what the tax was taken on. It is let go if any other figure of the bill explains it: a tax on some of the lines, on the price after a discount, on another tax, or one that the price contains.
- **Headings that say it themselves.** Under "Qty", "Rate" and "Amount" one row is enough to see that 12 × $250 is not $3,200. Before, three other rows had to prove the rule first.

**In the papers of the benchmark** and 456 contracts this makes eight doubts more, and all eight are real. An IRS notice of deficiency has parts that add up to $1,846,812 and says $1,847,312. A fee schedule of $30,000, $56,000 and $60,000 has a "Total Annual Fee" of $148,000. "Contingency (10%)" is $240,000 on a budget of $2,560,000, and "Contingency (5%)" is $40,000 on one of $355,000. A law firm's invoice has a "Research Efficiency Discount (15%)" on $54,104.50, and it takes off $7,732.00. Nothing was lost.

**In 4,467 texts by AI models** it makes 25 doubts more, all of them real by our reading. Eighteen are totals that a model wrote below its own list, such as "Total: 6,540" below eight years that add up to 6,488, or "Total: $4,613,226.37" below eight invoices of $5,189,743.30.

**On contracts nobody had looked at** it changes nothing. In 5,608 new contracts with 796 million characters no doubt came up and none was lost. A contract holds few bills, so the good news is only that the many lists in it are left alone. All eight draws together: 49,022 contracts, 19 new doubts, 8 of them real. The time is about the same as before.

## What the answer keys taught (25 December 2026)

Two exams showed how much the engine [misses](NOTES.md#what-it-misses). These checks were written for errors that it had passed over:

- **Tables:** totals typed below a table or in the next one, bridges with "plus" and "less", income less expenses, "5% of" another line, percentages of a whole, ratios, averages, yearly increases, days between two dates, a working in the name of a line, and rows that say "In Compliance" and break their limit. The last one needed a new rule in the kernel.
- **Sentences:** shares of one amount, items that each name an amount, "as follows" lists, a price of a share against the valuation, weeks of a yearly salary.
- **Places.** 109 sentences with an error were put into the forms that contracts use. As a recital ("WHEREAS, ...;") 58 of them were still found, as a bullet 58, in the cell of a table 36. Now it is 109, 109 and 107. One semicolon had been enough to stop a check.

**In the papers of all 1,749 tasks** this makes 100 doubts more, 18 of them only "worth a look". None was lost. All were read while the checks were written, and false alarms were removed along the way, so this is no test of precision. A few of those worth a look have an innocent reason.

**On contracts nobody had looked at** the final version changes nothing: in 1,218 new ones with 168 million characters no doubt came up and none was lost. That is a small draw, because the server refused more. A version from an hour earlier, without the last checks, had read 7,195 others and raised one new doubt: an option table that says 11,350,528 where its lines give 11,323,046.

## What a litigator taught (29 December 2026)

Where words and digits differ, the tool used to add "Many courts let the words win". It named no law and no authority for that. In a public comment a litigation lawyer said what they would want instead: the conflict first, with both versions quoted, and a rule only together with the governing law and an authority. Otherwise it should say that the answer is uncertain. The tool cannot know which law governs a paper, so it now says that the answer can depend on the governing law and on what the parties intended. This changes a sentence of the report, and no find.

`node scripts/seal.mjs research/frozen-v4` compares `src/` with the tested engine and names the files that differ.
