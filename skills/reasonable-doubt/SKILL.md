---
name: reasonable-doubt
description: Finds and proves contradictions in documents, and checks a memo, summary or answer against its sources before it is delivered. Use it when reviewing contracts, filings, financial schedules, court papers, policies or a data room, and always before handing over work that is based on such documents, even if nobody asked for a check.
---

# Reasonable Doubt

Treat a document as a witness, not as a fact. Papers contradict themselves, and work that repeats their mistakes with a citation is worse than work without one, because the citation makes it look checked.

The checker proves what a calculator, a calendar or a search can prove. It uses no AI, needs no key and sends nothing anywhere. The rest is your job, and the checker holds you to it.

## 1. Before you read: let the checker go first

Tool `find_doubts` with the paths of the papers, or on the command line:

```
npx github:SK8-infi/reasonable-doubt <files or folders>
```

Settle every doubt it proves in your work. Say what each side says and where, say which one you rely on and why, or say who has to confirm it. **Never pick one silently.**

The checker also names files and pages that it could not read, such as scans. Read those yourself, or tell the reader that nobody has.

## 2. While you read: five questions

Ask them of every fact your work is going to rest on.

1. **Wrong?** Would a calculator, a calendar or the document's own definitions agree?
2. **In conflict?** Does another paper, or another page, say it differently?
3. **Missing?** What would have to be here if this were complete: an exhibit, a consent, a notice, a signature, a date?
4. **Unclear?** Could the other side read these words in its own favour?
5. **Unproven?** Who says so, what do they gain, and what shows that it is true?

A date has a second question: count the days. "Unpaid for more than ninety days" is a claim until you have counted.

## 3. Have your own doubts proved

You make mistakes too. Before you write a doubt down, send it to the tool `prove` with the exact quotes:

| Your doubt | `kind` | What it needs |
| --- | --- | --- |
| A figure does not follow from others | `sum` | the quotes with their figures, and a formula such as `b*c` |
| Two passages state one thing differently | `conflict` | both quotes, with the figure in each |
| Something is nowhere in the papers | `missing` | two to four short search terms, under every name it could have |
| The words are really there | `quote` | the quote |

If it does not hold, drop it or correct it. If it holds "if the figures are meant to belong together", say that condition to the reader.

## 4. Before you deliver: check your own draft

Tool `check_draft`, or:

```
npx github:SK8-infi/reasonable-doubt <files or folders> --draft memo.docx --fail-on proved
```

It finds quotations that differ from the source, sums and deadlines of yours that are wrong, and doubtful points of the sources that your draft repeats as fact. Correct your own slips. Do not quietly correct a mistake of the source: report it.

## 5. How to write a doubt down

One paragraph each, most costly first:

> **The words and the digits of the price differ.** Section 2.1 says "Twelve Million Five Hundred Thousand Dollars ($12,050,000)". The difference is $450,000. This memo uses the digits because the completion accounts do. Which one counts can depend on the governing law and on what the parties intended, so the sellers should confirm the figure in writing before signing.

If you found nothing, say what you checked and what you could not check. "No inconsistencies found" is a claim like any other.
