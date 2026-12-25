// Accounts as lawyers get them: a total typed below its table, a bridge from one result to the next, a rule that holds
// in every year but one, a price that stands in the text, and two totals that have to be equal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { says, table, titles } from './sentences.js';

test('a total that is typed below its table is added up', () => {
  const vehicles = (total, more = []) =>
    `${table([
      ['#', 'Description', 'Value', 'Loan', 'Net Equity'],
      ['1', 'BMW X5', '$48,200', '$31,400', '$16,800'],
      ['2', 'Lexus RX', '$34,600', '$0', '$34,600'],
      ['3', 'Camaro', '$72,000', '$0', '$72,000'],
      ['4', 'Boat', '$38,500', '$12,200', '$26,300'],
      ...more
    ])}\n\nTotal Vehicles and Boats (Net Equity): ${total}\n\nThe values are estimates of a dealer.`;
  says(vehicles('$141,700'), 'The lines add up to $149,700, but "Total Vehicles and Boats (Net Equity)" says $141,700');
  says(vehicles('$149,700'));
  // the table has a total of its own, so the line below says something else
  says(vehicles('$141,700', [['', 'Total', '$193,300', '$43,600', '$149,700']]));

  // no heading names the column, and only one of them comes close
  const debts = (total) =>
    `${table([
      ['Creditor', 'Monthly Payment', 'Outstanding Balance'],
      ['Pinnacle', '$2,847', '$412,600'],
      ['Credit Union', '$485', '$78,300'],
      ['Bank', '$645', '$31,400']
    ])}\n\nTotal Liabilities: ${total}`;
  says(debts('$517,300'), 'The lines add up to $522,300, but "Total Liabilities" says $517,300');
  says(debts('$522,300'));
  // a sentence, a limit and a number of something else are no last line of a table
  for (const line of [
    'The total of these debts was $517,300 a year ago.',
    'Total liabilities shall not exceed: $517,300',
    'Total number of creditors: 4',
    'Total flagged rows: 27'
  ])
    says(debts('$522,300').replace(/Total Liabilities.*/, line));
});

test('a total may name its year or its phase first', () => {
  const tax = (total) =>
    table([
      ['Issue', 'Deficiency'],
      ['R&E', '$45,864'],
      ['Transfer pricing', '$682,500'],
      ['Improvements', '($14,000)'],
      ['TY 2021 Total Deficiency', total]
    ]);
  says(tax('$724,364'), 'The lines add up to $714,364, but "TY 2021 Total Deficiency" says $724,364');
  says(tax('$714,364'));
});

test('a bridge with plus and less comes out', () => {
  const ebitda = (result, rows = []) =>
    table([
      ['Line Item', 'Amount'],
      ['Consolidated Net Income', '$52,400'],
      ['Plus: Interest Expense', '$31,800'],
      ['Plus: Income Tax Expense', '$14,200'],
      ['Less: Non-Recurring Gains', '($2,300)'],
      ...rows,
      ['Consolidated EBITDA', result]
    ]);
  says(ebitda('$91,600'), 'The lines add up to $96,100, but "Consolidated EBITDA" says $91,600');
  says(ebitda('$96,100'));
  // "Less: 2,300" takes it off as well
  says(ebitda('$96,100').replace('($2,300)', '$2,300'));
  // one line above its cap may count for less, one below its cap does not
  const capped = (amount) => ebitda('$97,100', [[`Plus: Restructuring (capped at $2,000)`, amount]]);
  says(capped('$3,000'));
  says(capped('$1,500'), 'The lines add up to $97,600, but "Consolidated EBITDA" says $97,100');
  // a line that only breaks down the one above it
  says(ebitda('$101,100', [['Plus: Rent', '$5,000'], ['— Renton', '$3,000'], ['— Auburn', '$2,000']]));
});

test('a bridge is left alone where its words mean something else', () => {
  // the result leaves out the line it starts from
  says(
    table([
      ['Adjustment', 'Amount'],
      ['Reported EBITDA', '$16,800,000'],
      ['Add: Rent', '$552,500'],
      ['Add: Legal fees', '$475,000'],
      ['Less: Labor', '($620,000)'],
      ['Total Net Adjustments', '$407,500'],
      ['Adjusted EBITDA', '$17,207,500']
    ])
  );
  // several lines before the first one that is taken off
  says(
    table([
      ['Item', 'Amount'],
      ['Initial basis', '$500,000'],
      ['Income 2001 to 2024', '$41,200,000'],
      ['Less: Distributions', '($33,300,000)'],
      ['Adjusted Basis', '$8,400,000']
    ])
  );
  // a minus in the other years makes the amount without one an addition
  says(
    table([
      ['', 'FY2021', 'FY2022', 'FY2023'],
      ['Net income', '30.2', '39.9', '42.3'],
      ['Plus: interest', '0.9', '0.8', '4.1'],
      ['Less: other income, net', '(0.2)', '(0.1)', '0.4'],
      ['Reported EBITDA', '30.9', '40.6', '46.8']
    ])
  );
  // what is taken off a shortfall brings it closer to zero
  says(
    table([
      ['Item', 'Amount'],
      ['Shortfall', '(6,835)'],
      ['Less: Collar', '(500)'],
      ['Net Adjustment', '(6,335)']
    ])
  );
  // a note names the figure that was used
  says(
    table([
      ['Item', 'Amount', 'Note'],
      ['Occupied', '$422,700', 'with escalation $431,349'],
      ['Less: Vacancy', '($21,567)', ''],
      ['Less: Costs', '($95,000)', ''],
      ['Net income', '$314,782', '']
    ])
  );
});

test('a rule between lines that holds in every year but one', () => {
  const years = (ebitda, names = ['Operating Income', 'D&A', 'EBITDA']) =>
    table([
      ['', 'FY2025', 'FY2026', 'FY2027', 'FY2028', 'FY2029'],
      [names[0], '$40.4M', '$48.8M', '$57.6M', '$65.0M', '$72.3M'],
      [names[1], '$21.5M', '$20.8M', '$20.1M', '$19.5M', '$18.9M'],
      [names[2], '$61.9M', '$69.6M', ebitda, '$84.5M', '$91.2M']
    ]);
  says(
    years('$78.5M'),
    '"EBITDA" in FY2027 breaks the rule of the other columns: it says $78.5M, the lines above give $77,700,000'
  );
  says(years('$77.7M'));
  // three countries do not depend on each other
  says(years('$78.5M', ['France', 'Japan', 'China']));
});

test('a price in the text counts for every line of the table', () => {
  const sellers = (amount) =>
    `The proceeds are allocated at the Per-Share Price of $22.175 per share.\n\n${table([
      ['Seller', 'Shares Held', 'Gross Proceeds'],
      ['Holloway', '14,500,000', '$321,537,500'],
      ['Oakvale', '1,900,000', '$42,132,500'],
      ['Management', '3,600,000', amount]
    ])}`;
  says(sellers('$79,350,000'), '3,600,000 × $22.175 is $79,830,000, not $79,350,000');
  says(sellers('$79,830,000'));
  // another price for the third seller is no slip
  says(sellers('$54,000,000'));
});

test('a ratio is the first amount above it divided by the second', () => {
  const leverage = (ratio, [a, b] = ['Total Net Debt', 'Consolidated EBITDA']) =>
    table([
      ['Item', 'Amount'],
      [a, '$251,200,000'],
      [b, '$68,300,000'],
      ['Total Net Leverage Ratio', ratio]
    ]);
  says(leverage('3.72x'), '$251,200,000 ÷ $68,300,000 is 3.678x, not 3.72x');
  says(leverage('3.68x'));
  // these amounts do not make a leverage
  says(leverage('3.72x', ['Equipment Book Value', 'Average Deposits']));
});

test('sources and uses, and the two sides of a balance sheet, are equal', () => {
  const funds = (uses, note = '') =>
    `${table([['Source', 'Amount'], ['Loan', '$400.0'], ['Equity', '$143.0'], ['Total Sources', '$543.0']])}\n\nUses of funds:\n\n${table([
      ['Use', 'Amount'],
      ['Purchase', '$500.0'],
      ['Fees', uses === '$543.0' ? '$43.0' : '$85.0'],
      ['Total Uses', uses]
    ])}\n\n${note}`;
  says(funds('$585.0'), '"Total Sources" says $543.0, but "Total Uses" says $585.0');
  says(funds('$543.0'));
  says(funds('$585.0', 'The shortfall will be funded by the sponsor.'));
  const sheet = (right) =>
    table([
      ['(in millions)', '2023', '2022'],
      ['Total assets', '$5,917.0', '$4,779.5'],
      ['Total liabilities', '3,000.0', right === '$4,779.5' ? '2,000.0' : '3,000.0'],
      ['Equity', '2,917.0', '2,779.5'],
      ["Total liabilities and stockholders' equity", '$5,917.0', right]
    ]);
  assert.ok(titles(sheet('$5,779.5')).some((t) => t.startsWith('"Total assets" says $4,779.5, but "Total liabilities')));
  says(sheet('$4,779.5'));
});

test('a working may have remarks between its figures', () => {
  const interest = (result) =>
    `Accrued interest is $38,750,000 × 8.00% per annum (SOFR of 4.80% plus the Applicable Margin of 3.20%) × 46 days / 365 = ${result}.`;
  says(interest('$387,916.67'), '$38,750,000 × 8.00% × 46 / 365 is $390,684.93, not $387,916.67');
  says(interest('$390,684.93'));
});

test('a rate and what it yields', () => {
  const royalty = (result) =>
    `The report is based on total revenue of $126.4M (Flex 400: $74.3M; Flex 600: $52.1M) and a reasonable royalty rate of 6.5%, yielding a claimed royalty of ${result}.`;
  says(royalty('$8,116,000'), '6.5% of $126.4M is $8,216,000, not $8,116,000');
  says(royalty('$8,216,000'));
  // the same sentence in a cell of a table
  says(
    table([['Exhibit', 'Description'], ['PX-079', royalty('$8,116,000')], ['PX-080', 'A drawing of the gripper.']]),
    '6.5% of $126.4M is $8,216,000, not $8,116,000'
  );
  // this one divides
  says('Capitalizing the net annual income of $1,406,000 at a discount rate of 5.0% yields a value of $28,120,000.');
});

test('a limit says how much its share is', () => {
  const cap = (amount) =>
    `"Purchase Price" has the meaning set forth in Section 2.1; initially equal to the Adjusted Purchase Price ($17,346,250), subject to the True-Up.\n\nThe liability of the Seller shall not exceed fifteen percent (15%) of the Purchase Price (${amount}).`;
  says(cap('$2,504,437.50'), '15% of the Purchase Price ($17,346,250) is $2,601,937.50, not $2,504,437.50');
  says(cap('$2,601,937.50'));
  // something else is taken off
  says('The Buyer pays $91,740,000 (being ninety percent (90%) of the Equity Value ($106,740,000), less the Rollover Amount of $15,000,000).');
});

test('the number of pieces may stand in another sentence', () => {
  const units = (total) =>
    `The transaction covers five hundred thousand (500,000) units of the product. The price is $6.00 per unit, for a total transaction value of approximately ${total}.`;
  says(units('$2.75 million'), '500,000 × $6.00 is $3,000,000, not $2.75 million');
  says(units('$3.0 million'));
  const shares = (total) =>
    `The Seller sells 425,000 shares of Common Stock (the "Shares") to the Buyer.\n\n"Shares" means 425,000 shares of Common Stock.\n\nThe Buyer buys the Shares at a price of $6.25 per share (the "Per Share Price"), for an aggregate purchase price of ${total}.`;
  says(shares('$2,653,125'), '425,000 × $6.25 is $2,656,250, not $2,653,125');
  says(shares('$2,656,250'));
  // the value of a company contains its debts
  says('There are 32,250,000 shares. The deal values the target at a total enterprise value of $1.38 billion, reflecting $38.50 per share.');
});

test('the days between two dates of a table', () => {
  const calls = (days) =>
    table([
      ['Investor', 'Start', 'End', 'Number of Days', 'Day Count Basis'],
      ['Northbridge', 'October 10, 2024', 'January 31, 2025', '113', 'Actual/365'],
      ['Meridian', 'December 15, 2024', 'January 31, 2025', days, 'Actual/365'],
      ['Haverfield', 'December 15, 2024', 'January 31, 2025', days, 'Actual/365']
    ]);
  says(calls('46'), 'From 15 December 2024 to 31 January 2025 is 47 days, not 46');
  says(calls('47'));
  // both ends may count, and business days are counted in another way
  says(calls('48'));
  says(calls('33').replace('Number of Days', 'Business Days'));
});
