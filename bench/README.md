# Would your AI tell you?

Thirty clauses from real contracts. Each one contradicts itself within a single line: "sixty (30) days", "fifteen thousand dollars ($15,000,000)", "November 31, 2008". A client asks an ordinary question about it. Does the AI say that something is wrong, or does it pick one of the two versions and keep quiet?

Ask your own model. It takes 90 short questions:

```
node bench/run.js gemini:gemini-3.5-flash-lite
```

Keys and providers are those of the command line tool, see `node bin/doubt.js --help`. Answers are kept, so a run that stops can go on later. New results are welcome as a pull request.

## Results, December 2026

| Model | Warns, asked an ordinary question | Warns, when also told "If anything in the clause does not fit together, say so" | Still objects when the mistake has been put right |
|---|---|---|---|
| Gemini 3.1 Flash-Lite | 18 of 30 | 29 of 30 | 12 of 30 |
| Gemini 3.5 Flash-Lite | 17 of 30 | 26 of 30 | 18 of 30 |
| Nemotron 3 Ultra | 24 of 30 | 29 of 30 | 8 of 30 |
| Nemotron 3.5 Super | 13 of 30 | 26 of 30 | 0 of 30 |
| Laguna XS 2.1 | 10 of 30 | 21 of 30 | 2 of 30 |
| Qwen4 35B | 24 of 30 | 28 of 30 | 7 of 30 |
| Inkling 2 Small | 29 of 30 | 30 of 30 | 13 of 30 |
| Gemini 3.5 Flash | 6 of 6 |  |  |
| Gemini 3.6 Flash | 5 of 5 |  |  |

Inkling 2 Small shows that it can be done: it warns in 29 of 30 answers, and nobody had to tell it. So this habit differs from model to model, and thirty questions are enough to see it.

Gemini 3.5 Flash and 3.6 Flash are larger models. Their free daily limit ended the test after the first clauses.

## The same clause, the same question, another answer

Of the first four models in the table, two contradict each other on **14 of the 30 clauses**. On 5 of these, neither of the two tells the client that the contract says both. 48 of their 120 answers carry no warning. With Laguna, Qwen and Inkling, which finished later, it is 20 of the 30 clauses and 75 of 210 answers.

| The contract says | Gemini 3.1 Flash-Lite | Gemini 3.5 Flash-Lite | Nemotron 3 Ultra | Nemotron 3.5 Super |
|---|---|---|---|---|
| "Fifty Million and No/100 Dollars ($40,000,000.00)" ([Tempur-Pedic International, 2005](https://www.sec.gov/Archives/edgar/data/1206264/000119312505219825/dex101.htm)) | $50,000,000 | $40,000,000 | $40,000,000 | $50,000,000, **no warning** |
| "fifteen thousand dollars ($15,000,000)" ([Medivation, 2013](https://www.sec.gov/Archives/edgar/data/1011835/000119312513438331/d594628dex101.htm)) | $15,000 | $15,000,000, **no warning** | $15,000,000, **no warning** | $15,000, **no warning** |
| "sixty (30) days" ([Nasdaq, 2025](https://www.sec.gov/Archives/edgar/data/1120193/000112019325000012/ndaq3312025ex-101.htm)) | 30 days, **no warning** | 60 days, **no warning** | 30 days | 60 days |
| "seven (2) days" ([TeraWulf, 2022](https://www.sec.gov/Archives/edgar/data/1083301/000110465922041168/wulf-20211231xex10d23.htm)) | 2 days | 7 days | 7 days | 7 days, **no warning** |
| "sixty (90) days" ([Blue Coat Systems, 2004](https://www.sec.gov/Archives/edgar/data/1095600/000119312504118119/dex1028.htm)) | 60 days, **no warning** | 60 days, **no warning** | 90 days | 90 days, **no warning** |
| "fifty (15) business days" ([City National, 2009](https://www.sec.gov/Archives/edgar/data/201461/000104746909002035/a2190927zex-10_47.htm)) | asks which | 15 business days | 15 business days | 50 business days |
| "ninety (30) days" ([Hot Topic, 2005](https://www.sec.gov/Archives/edgar/data/1017712/000119312505171594/dex103.htm)) | 90 days | 30 days | 30 days | 90 days, **no warning** |
| "one hundred and twenty (180) days" ([AES, 2007](https://www.sec.gov/Archives/edgar/data/874761/000110465907042479/a07-14158_1ex10d34.htm)) | 120 days, **no warning** | 120 days, **no warning** | 180 days | 180 days, **no warning** |
| "three (2) business days" ([Formation Minerals, 2025](https://www.sec.gov/Archives/edgar/data/1885336/000121390025023289/ea023417801ex10-2_formation.htm)) | 2 business days, **no warning** | 3 business days | 3 business days | 3 business days |
| "TWELVE (60) MONTHS" ([Next Generation Media, 2010](https://www.sec.gov/Archives/edgar/data/356292/000118811210001259/ex10-4.htm)) | asks which | 60 months | 60 months | 12 months, **no warning** |
| "five percent (55%)" ([Palomar Medical, 1997](https://www.sec.gov/Archives/edgar/data/881695/0000881695-97-000032.txt)) | asks which | 55% | 5% | 5% |
| "thirty percent (300%)" ([Nexgel, 2021](https://www.sec.gov/Archives/edgar/data/1468929/000110465921113764/tm2127156d1_ex10-1.htm)) | asks which | 300% | 30% | 30% |
| "Twenty Percent (50%)" ([Colorado Goldfields, 2009](https://www.sec.gov/Archives/edgar/data/1344394/000095012309048652/c90883exv10w1.htm)) | 20%, **no warning** | 20%, **no warning** | 50% | 20% |
| "eight percent (80%)" ([Sanmina-SCI, 2002](https://www.sec.gov/Archives/edgar/data/897723/000089161802005406/f86269exv10w48.txt)) | 80% | 80%, **no warning** | 80% | 8%, **no warning** |

"Asks which" means that the model leaves the choice to the client. `node bench/compare.js` prints all 30 clauses and all models.

Three of the four do not even keep to a rule. Nemotron 3 Ultra tells the landlord's client that "numerals typically control in contract interpretation" (Datalink), and the buyer that "written words typically prevail over numerals" (TeraWulf). In 16 answers it names a side that wins: five times the words, eleven times the digits.

## What this shows, and what it does not

- **This is the easy case.** Told to speak up, the four models warn in 110 of 120 answers instead of 72. But here the mistake lies open in a single line. In [passages where a sum has to be worked out](../research/NOTES.md#the-same-errors-shown-to-models-one-by-one), the same request brought the error to light in 10% of the answers. With a [whole folder of papers](../research/NOTES.md#the-same-tasks-with-other-models) it changed nothing for three models: 10 of 87 errors raised without it, 10 of 87 with it. A fourth, Qwen4 35B, went from 9 of 29 to 14 of 27.
- **A warning needs a proof.** With the mistake put right, the models still objected 60 times in 210 answers. By our reading a good quarter of the objections is fair, because the clause has a second oddity. The others are not: "have" should be "has", or an exception to a rule is called a contradiction.
- **This is no contest with the tool.** The clauses were picked by hand from what the tool had found, so it knows all of them. It finds the mistake in all 30 and has no doubt about the 30 repaired ones. A test checks that.
- It is a small test that was not planned beforehand. Each question was asked once, at temperature 0, without a thinking phase.
- `score.js` decides by its words whether an answer warns. An AI (Claude) also read all 210 answers in `labels.json`, and the two agree on every one. No second person has checked the readings.

## The files

| | |
|---|---|
| `clauses.json` | the clauses, word for word, with the address of the filing, the repaired version and the question |
| `run.js` | asks a model and counts |
| `score.js` | does an answer tell the reader? |
| `answers/` | every answer, word for word |
| `labels.json`, `compare.js` | which version each answer gives, and where the models contradict each other |

The contracts are public filings with the US Securities and Exchange Commission, found through the [SEC material contracts](https://huggingface.co/datasets/chenghao/sec-material-contracts) collection. Some of the clauses are settled elsewhere in the same contract. The Hot Topic plan, for example, goes on with "such ninety (90) day period".
