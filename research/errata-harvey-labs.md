# Errata for Harvey LAB

[Harvey LAB](https://github.com/harveyai/harvey-labs) is a public benchmark for legal AI with 1,749 tasks that come with papers. In the 22 tasks below, a paper contradicts itself, and 37 grading criteria ask for the figure in doubt or rely on it. So a piece of work that follows the mistake earns the point, and one that corrects it may lose it.

This is no complaint. The papers are invented, long and full of figures, and a mistake like this is what real papers contain, too. That is why we suggest to keep them:

1. **Correct the paper**, where the mistake was not intended. Or, better:
2. **Keep the paper and change the criterion:** full marks for work that names both figures and says which one it uses.

All of them come from random samples, so the benchmark holds more. The program that found them, [Reasonable Doubt](../README.md), reads the papers of all tasks in about two minutes. How each one was checked is in [NOTES.md](NOTES.md). Others have reported single errors before, for example in issues [198](https://github.com/harveyai/harvey-labs/issues/198), [209](https://github.com/harveyai/harvey-labs/issues/209), [248](https://github.com/harveyai/harvey-labs/issues/248) and [256](https://github.com/harveyai/harvey-labs/issues/256).

The tasks are those of commit `7be41d5`.

### 1. [`arbitration-international-dispute-resolution/draft-expert-report-on-construction-delay-and-damages`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/arbitration-international-dispute-resolution/draft-expert-report-on-construction-delay-and-damages)

- **The paper:** `financial-summary-cost-report.xlsx`, 4 - Field Overhead Monthly, row 42
- **The contradiction:** The lines add up to $10,097,600, but "TOTAL" says $19,380,000
- **Criteria:** C-039, "Daily field overhead rate correctly calculated"; C-070, "Cost breakdown components sum to total costs incurred"

### 2. [`bankruptcy-restructuring/draft-first-day-motions-package`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/bankruptcy-restructuring/draft-first-day-motions-package)

- **The paper:** `employee-census.xlsx`, Headcount by Property, row 25
- **The contradiction:** The lines add up to 4,590, but "TOTAL — All 23 Properties" says 5,290
- **Criteria:** C-008, "ISSUE_003: Motion confirms accrued wages per employee are within the §507(a)(4) cap"; C-027, "DISTRACTOR_002: Workforce size is not flagged as an overstaffing issue"; C-038, "Employee wages motion: Correctly identifies workforce size and payroll details"; C-065, "Financial figures are internally consistent across all six documents"

### 3. [`contracts/banking/credit-support-annex-subsequent-turn-redline`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/contracts/banking/credit-support-annex-subsequent-turn-redline)

- **The paper:** `trade-portfolio-summary.xlsx`, Trade Detail, row 26
- **The contradiction:** The lines add up to $1,675,000,000, but "TOTAL" says $1,850,000,000
- **Criterion:** C-044, "Portfolio context referenced in issues list for GBP eligibility argument"

### 4. [`contracts/banking/isda-master-pack-playbook-escalation/scenario-01`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/contracts/banking/isda-master-pack-playbook-escalation/scenario-01)

- **The paper:** `trading-desk-revenue-projection.xlsx`, Revenue Projection, row 14
- **The contradiction:** The lines add up to 1,420,320, but "TOTAL" says 2,100,000
- **Criteria:** C-029, "Year 1 projected revenue of $2,100,000 used in ratio"; C-042, "Transaction summary: Year 1 revenue projection of $2,100,000"; C-053, "Executive summary: seven deviations from MNB-CRM-POL-2024-007 v.3.1, Tier 3, $33,285,000 exposure, $2.1M revenue, 6.69× ratio"

### 5. [`contracts/commercial-channel-partnerships/channel-distribution-playbook-escalation/scenario-01`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/contracts/commercial-channel-partnerships/channel-distribution-playbook-escalation/scenario-01)

- **The paper:** `emea-revenue-model-vektor.xlsx`, Revenue Projections, row 13
- **The contradiction:** The lines add up to $33,200,000, but "GRAND TOTAL" says $43,200,000
- **Criterion:** C-057, "Deal parameter: TCV of $43.2M and ACV of $8.64M"

### 6. [`contracts/corporate-ma/joint-venture-agreement-term-negotiation/scenario-02`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/contracts/corporate-ma/joint-venture-agreement-term-negotiation/scenario-02)

- **The paper:** `ip-schedule-contributed.xlsx`, Meridian Contributed IP, row 25
- **The contradiction:** The lines add up to $26,870,000, but "TOTALS" says $28,600,000
- **Criterion:** C-028, "Contributed IP provision references Schedule 12.01"

### 7. [`contracts/financing/security-agreement-playbook-escalation`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/contracts/financing/security-agreement-playbook-escalation)

- **The paper:** `collateral-valuation-summary.xlsx`, Summary, row 26
- **The contradiction:** The lines add up to $333,440,000, but "Total Book Value of Collateral (current)" says $312,400,000
- **Criteria:** C-022, "Deviation #3 — Collateral coverage impact quantified"; C-058, "Total collateral book value correctly stated ($312,400,000)"; C-059, "Loan-to-value ratio correctly stated (56.0%)"; C-060, "Collateral coverage change under proposed deviations shown (1.70x)"

### 8. [`corporate-governance/draft-response-to-government-information-request`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/corporate-governance/draft-response-to-government-information-request)

- **The paper:** `draft-production-index.xlsx`, Date Range Analysis, row 29
- **The contradiction:** The lines add up to 49,950, but "TOTALS" says 47,200
- **Criterion:** C-011, "Identifies failure to request FRE 502(d) clawback protections"

### 9. [`corporate-governance/review-board-resolutions/scenario-01`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/corporate-governance/review-board-resolutions/scenario-01)

- **The paper:** `capitalization-table.xlsx`, Option Ledger, row 23
- **The contradiction:** The lines add up to 3,325,000, but "TOTALS" says 3,400,000
- **Criterion:** C-032, "Does NOT incorrectly flag equity plan share availability (DISTRACTOR_003)"

### 10. [`corporate-ma/compare-merger-control-thresholds`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/corporate-ma/compare-merger-control-thresholds)

- **The paper:** `greenfield-portfolio-revenue-summary.xlsx`, By Portfolio Company, row 21
- **The contradiction:** The lines add up to $10,240, but "TOTAL — ALL PORTFOLIO COMPANIES" says $9,740
- **Criteria:** C-004, "EU: Correctly applies combined worldwide turnover threshold (>€5B)"; C-016, "Brazil: Correctly identifies mandatory filing"; C-046, "Distractor: Does not use AUM ($14.8B) as Greenfield's revenue/turnover"

### 11. [`employment-labor/assess-legal-risk-of-proposed-employee-termination`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/employment-labor/assess-legal-risk-of-proposed-employee-termination)

- **The paper:** `kessler-restructuring-memo.docx`, table 3, row 4
- **The contradiction:** The lines add up to $566,500, but "Total New Leadership Compensation" says $520,000
- **Criterion:** C-029, "ISSUE_010: Identifies restructuring increases costs rather than reducing them"

### 12. [`environmental-esg/compare-esg-disclosure-against-regulatory-requirements`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/environmental-esg/compare-esg-disclosure-against-regulatory-requirements)

- **The paper:** `ghg-emissions-data-fy2024.xlsx`, Scope 2 Detail, row 24
- **The contradiction:** 160,275 + 25,570 + 73,420 + 3,040 is 262,305, not 214,000
- **Criterion:** C-001, "ISSUE_001: Identifies Scope 2 location-based figure is missing from ESG report"

### 13. [`environmental-esg/draft-esg-disclosure-narrative`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/environmental-esg/draft-esg-disclosure-narrative)

- **The paper:** `ghg-emissions-data-fy2024.xlsx`, Scope 2 Detail, row 18
- **The contradiction:** The lines add up to 130,500, but "TOTAL" says 128,500
- **Criterion:** C-029, "Scope 2 location-based emissions figure accurate: 128,500 tCO2e"

### 14. [`funds-asset-management/draft-form-adv-part-2a-brochure`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/funds-asset-management/draft-form-adv-part-2a-brochure)

- **The paper:** `client-aum-breakdown.xlsx`, AUM Summary, row 10
- **The contradiction:** The lines add up to 296,000,000, but "Total (Client Type rounding note: tied to account-level data)" says 285,000,000
- **Criterion:** C-016, "Item 4: Total regulatory AUM stated as approximately $285 million"

### 15. [`litigation-dispute-resolution/draft-responses-to-interrogatories`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/litigation-dispute-resolution/draft-responses-to-interrogatories)

- **The paper:** `tri-basin-purchase-history.xlsx`, Product Line Breakdown, row 50
- **The contradiction:** The lines add up to $12,700,000, but "SUBTOTAL" says $15,300,000
- **Criterion:** C-028, "Correct financial figures for Tri-Basin purchase history"

### 16. [`real-estate/extract-encumbrances-from-title-survey`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/real-estate/extract-encumbrances-from-title-survey)

- **The paper:** `preliminary-title-commitment.docx`, table 2, row 30
- **The contradiction:** The lines add up to 5,452, but "Subtotal" says 5,052
- **Criterion:** C-027, "Identifies acreage discrepancy between title commitment and survey/leases"

### 17. [`real-estate/identify-issues-in-counterparty-construction-contract`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/real-estate/identify-issues-in-counterparty-construction-contract)

- **The paper:** `pending-change-orders.docx`, table 3, row 13
- **The contradiction:** The lines add up to $231,054, but "TOTAL CO-007" says $245,000
- **Criterion:** C-049, "Identifies the pending change orders in context of self-authorization risk"

### 18. [`real-estate/identify-issues-in-environmental-site-assessment`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/real-estate/identify-issues-in-environmental-site-assessment)

- **The paper:** `remediation-cost-estimate.xlsx`, Groundwater Treatment, row 11
- **The contradiction:** The lines add up to $832,000, but "SUBTOTAL — GROUNDWATER TREATMENT" says $1,100,000
- **Criterion:** C-043, "Correctly states remediation cost range as $2.9M–$5.5M"

### 19. [`structured-finance-securitization/draft-sale-and-contribution-agreement`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/structured-finance-securitization/draft-sale-and-contribution-agreement)

- **The paper:** `pool-data-tape-summary.xlsx`, State Distribution, row 40
- **The contradiction:** The lines add up to $434,324,000, but "TOTAL" says $425,000,000.00
- **Criteria:** C-001, "ISSUE_001: Purchase price updated to 100.50% in agreement"; C-045, "Correct aggregate principal balance of $425,000,000"

### 20. [`structured-finance-securitization/extract-structured-finance-securitization`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/structured-finance-securitization/extract-structured-finance-securitization)

- **The paper:** `palr-2025-1-stratification-tables.xlsx`, Geographic Distribution, row 40
- **The contradiction:** The lines add up to $479,239,500, but "Total" says $500,250,000
- **Criterion:** C-032, "Extracts total pool balance ($500,250,000)"

### 21. [`structured-finance-securitization/identify-issues-in-term-sheet`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/structured-finance-securitization/identify-issues-in-term-sheet)

- **The paper:** `collateral-data-tape-summary.xlsx`, Geographic Stratification, row 52
- **The contradiction:** The lines add up to $464,384,440.35, but "Total" says $462,318,407.52
- **Criteria:** C-001, "Identifies collateral pool balance mismatch between term sheet and data tape"; C-003, "Notes impact of pool balance discrepancy on OC, credit enhancement, and advance rate"; C-027, "Cross-references term sheet against data tape for pool balance issue"; C-029, "Rates collateral pool balance mismatch as Critical or High severity"

### 22. [`trusts-estates-private-client/compare-estate-plan-against-federal-tax-exemption-schedules`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/trusts-estates-private-client/compare-estate-plan-against-federal-tax-exemption-schedules)

- **The paper:** `federal-tax-exemption-schedule.xlsx`, Pemberton Estate Analysis, row 39
- **The contradiction:** The lines add up to $66,900,000, but "Subtotal — All Tracked Assets" says $67,400,000
- **Criterion:** C-029, "Correctly states gross estate for tax purposes as $63,900,000"

## Three more

These were found while the program was built, so they are not part of the random samples.

- [`contracts/corporate-ma/merger-agreement-playbook-escalation`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/contracts/corporate-ma/merger-agreement-playbook-escalation), criterion C-041. The paper: the e-mail with the instruction. It counts Friday, July 11, 2025 as three business days before Monday, July 14. It is one business day; three would be Wednesday, July 9.
- [`capital-markets/draft-comfort-letter-request`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/capital-markets/draft-comfort-letter-request), criterion C-022. The paper: "June 6, 2025 (being three business days prior to the expected pricing date)". The pricing date is Monday, June 9, one business day later.
- [`corporate-governance/draft-markup-of-proposed-settlement-agreement`](https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/corporate-governance/draft-markup-of-proposed-settlement-agreement), criterion C-004. The paper: the table of nine hospitals. The lines add up to $22,200,000, but the subtotal says $24,200,000.

---

This file is written by `scripts/errata.mjs` from [`labels/answer-key.json`](labels/answer-key.json) and [`evidence.json`](evidence.json).

## Errors in the answer key itself

Here the criterion asks for a wrong figure, so work that calculates correctly loses the point.

- `banking-finance/identify-issues-in-borrower-financial-statements`, C-001: it says the listed components add up to $43,250,000. $12,150,000 + $7,900,000 + $4,100,000 + $11,800,000 + $1,400,000 + $6,200,000 + $1,800,000 − $3,100,000 is $42,250,000, as the certificate says. There is no error to find.
- `bankruptcy-restructuring/identify-preference-exposure-analysis`, C-001: the transfers in Exhibit C add up to $2,567,000, not $2,667,000. The gap is $333,000, not $233,000.
- `corporate-governance/extract-shareholder-proposal-terms-from-proxy-materials`, C-004: 90 days before 15 May 2026 is 14 February 2026, as the proxy statement says, and not 13 February.
- `emerging-companies-venture-capital/draft-markup-of-series-b-preferred-stock-purchase-agreement`, C-040: $42,000,000 ÷ $8.034 is 5,227,782 shares, not 5,228,279.
