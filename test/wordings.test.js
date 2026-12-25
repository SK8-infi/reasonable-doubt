// Layouts and phrases that the engine once passed over in papers of the benchmark. Each stands beside its innocent twin.
import { test } from 'node:test';
import { says, table } from './sentences.js';

test('a total in the next small table, and one in the sentence below', () => {
  const invoice = (total) => {
    const lines = table([
      ['Item #', 'Description', 'Qty', 'Unit Price', 'Line Total'],
      ['1', 'White Oak Boards', '800', '$4.00', '$3,200.00'],
      ['2', 'Walnut Planks', '435', '$5.00', '$2,175.00'],
      ['3', 'Delivery', '1', '$890.00', '$890.00']
    ]);
    return `${lines}\n\nCharges:\n\n${table([['', ''], ['Subtotal:', total], ['TOTAL DUE:', total]])}`;
  };
  says(invoice('$6,265.00'));
  const vessels = (total) => {
    const lines = table([
      ['Vessel', 'Days', 'Revenue'],
      ['Explorer', '190', '$7,980,000'],
      ['Pioneer', '175', '$6,737,500'],
      ['Sovereign', '220', '$9,020,000']
    ]);
    const text = `65. Total lost revenue across the three vessels is therefore assessed at ${total}. It is a direct loss.`;
    return `${lines}\n\n${text}`;
  };
  says(
    vessels('$25.8 million'),
    'The lines add up to $23,737,500, but "Total lost revenue across the three vessels" says $25.8 million'
  );
  says(vessels('$23.7 million'));
});

test('a grand total covers every section', () => {
  const budget = (total) =>
    table([
      ['#', 'Category', 'Cost'],
      ['1', 'Existing staff', '$2,800,000'],
      ['', '', ''],
      ['', 'NEW STAFF', ''],
      ['2', 'Analysts', '$500,000'],
      ['3', 'Officer', '$315,000'],
      ['4', 'Subtotal: new staff', '$815,000'],
      ['', '', ''],
      ['', 'OTHER COSTS', ''],
      ['5', 'Benefits', '$1,084,500'],
      ['6', 'Technology', '$1,580,000'],
      ['', '', ''],
      ['7', 'GRAND TOTAL', total]
    ]);
  says(budget('$6,200,000'), 'The lines add up to $6,279,500, but "GRAND TOTAL" says $6,200,000');
  says(budget('$6,279,500'));
});

test('an average is the average of its lines', () => {
  const costs = (mean) => {
    const lines = table([
      ['Tax Year', 'Total QREs'],
      ['FY 2020', '$22,100,000'],
      ['FY 2021', '$25,600,000'],
      ['FY 2022', '$28,400,000']
    ]);
    return `${lines}\n\nAverage QREs (FY 2020\u20132022): ${mean}`;
  };
  says(
    costs('$27,400,000'),
    'The average of the 3 lines is $25,366,666.67, but "Average QREs (FY 2020\u20132022)" says $27,400,000'
  );
  says(costs('$25,366,667'));
  // in a survey the lines above the mean are percentiles
  says(
    table([
      ['', 'Wage'],
      ['25th Percentile', '$97,630'],
      ['Median', '$113,850'],
      ['75th Percentile', '$134,720'],
      ['Mean', '$117,290']
    ])
  );
});

test('a rent that rises by the same rate every year', () => {
  const YEARLY = 'Base Rent shall escalate at a rate of three percent (3%) per annum, compounded annually, as follows:';
  const rent = (fifth, lead = YEARLY) => {
    const lines = table([
      ['Lease Year', 'Base Rent per RSF'],
      ['Year 1', '$5.500'],
      ['Year 2', '$5.665'],
      ['Year 3', '$5.835'],
      ['Year 4', '$6.010'],
      ['Year 5', fifth]
    ]);
    return `${lead}\n\n${lines}`;
  };
  says(rent('$6.180'), '$6.010 plus 3% is $6.19, not $6.180');
  says(rent('$6.190'));
  // the text sets the rent anew in each period, or says nothing of a yearly rate
  says(rent('$6.180', 'The rent rises by 3% annually within each period of four years and is reset after it.'));
  says(rent('$6.180', 'The rent is set forth below.'));
  // simple interest on the first rent
  const simple = table([
    ['Year', 'Rent'],
    ['Year 1', '$2,850.00'],
    ['Year 2', '$2,935.50'],
    ['Year 3', '$3,021.00'],
    ['Year 4', '$3,106.50'],
    ['Year 5', '$3,192.00']
  ]);
  says(`The rent shall increase annually by a simple 3.0% of the first rent.\n\n${simple}`);
});

test('an amount in words and digits is one amount', () => {
  const cash = '"Cash Consideration" means Fifty-Two Million Dollars ($52,000,000) in immediately available funds.';
  const deposit = (words, digits) =>
    `${cash}\n\n"Deposit" means ${words} Dollars (${digits}), representing 5.0% of the Cash Consideration, to be held by the Escrow Agent.`;
  says(
    deposit('Three Million Four Hundred Thousand', '$3,400,000'),
    '5.0% of the Cash Consideration ($52,000,000) is $2,600,000, not $3,400,000'
  );
  says(deposit('Two Million Six Hundred Thousand', '$2,600,000'));
  // a share of a share is none of the whole
  says('The amount is $13,384,800, being 10% of his pro rata share of the price of $257,400,000.');
});

test('a percentage that a contract sets is exact', () => {
  const value =
    'The Enterprise Value of the Company shall be Three Hundred Forty-Seven Million Four Hundred Thousand Dollars ($347,400,000).';
  const fee = (sum) =>
    `${value}\n\nThe Sellers shall pay a break fee equal to 1.5% of the Enterprise Value (${sum}).`;
  says(fee('$5,214,000'), '1.5% of the Enterprise Value ($347,400,000) is $5,211,000, not $5,214,000');
  says(fee('$5,211,000'));
});

test('a percentage applied to an amount, a price for every acre, weeks of a yearly salary', () => {
  const savings = (sum) =>
    `The 17% differential between the ordinary income rate (37%) and the long-term capital gains rate (20%) applied to $47,612,000 yields aggregate federal tax savings of ${sum}.`;
  says(savings('$9,530,400'), '17% of $47,612,000 is $8,094,040, not $9,530,400');
  says(savings('$8,094,040'));
  const acres = (sum) =>
    `The Applicant shall pay ${sum}, calculated as 620 acres of prime agricultural land at $1,200 per acre.`;
  says(acres('$747,600'), '620 \u00d7 $1,200 is $744,000, not $747,600');
  says(acres('$744,000'));
  const weeks = (sum) =>
    `She received standard severance in the amount of ${sum}, representing twelve weeks of base pay calculated from her annual salary of $249,600.`;
  says(weeks('$57,692'), '12 weeks of $249,600 a year are $57,600, not $57,692');
  says(weeks('$57,600'));
});

test('a date with its period in brackets, and the days between two dates', () => {
  const close = (date) =>
    `First Close Date: October 15, 2024\n\nThe final closing shall occur no later than ${date} (being 18 months from the First Close), unless the General Partner extends it.`;
  says(close('March 31, 2025'), '18 months after the First Close (15 October 2024) is 15 April 2026, not 31 March 2025');
  says(close('April 15, 2026'));
  const delay = (n) =>
    `The Parties agree that the period between the Constructive Knowledge Date of March 18, 2022, and the initial Section 15(b) report on September 12, 2022, constitutes a reporting delay of ${n} days.`;
  says(delay(148), '148 days after 18 March 2022 is 13 August 2022, not 12 September 2022');
  says(delay(178));
  says('The interval between the arrest (November 14, 2020) and the interview (July 22, 2025) is 4 years, 8 months, and 8 days.');
});

test('a row that breaks its limit and says that it keeps it', () => {
  const covenants = (result, verdict, head = ['Covenant', 'Required Level', 'Result', 'Status']) =>
    table([
      head,
      ['Maximum Total Leverage Ratio (\u00a77.11(a))', '\u2264 4.25x', result, verdict],
      ['Minimum Fixed Charge Coverage Ratio', '\u2265 1.25x', '1.31x', 'In Compliance']
    ]);
  says(covenants('4.39x', 'In Compliance'), '4.39x is above the maximum of 4.25x, but the row says "In Compliance"');
  says(covenants('3.39x', 'Not in Compliance'), '3.39x keeps to the maximum of 4.25x, but the row says "Not in Compliance"');
  says(covenants('4.19x', 'In Compliance'));
  says(covenants('4.39x', 'Not in Compliance'));
  says(covenants('4.25x', 'In Compliance'));
  // "Breach? No" says that all is well, and a rounded figure proves nothing
  says(covenants('4.39x', 'No', ['Covenant', 'Required Level', 'Result', 'Breach?']));
  const sulfur = (limit, found, verdict) =>
    table([['Parameter', 'Specification', 'Test Result', 'Compliance'], ['Sulfur Content', limit, found, verdict], ['Color', 'clear', 'clear', 'Yes']]);
  says(sulfur('\u2264 0.50', '0.51', 'NON-COMPLIANT'));
  says(sulfur('\u2264 0.50', '0.504', 'Yes'), '0.504 is above the maximum of 0.50, but the row says "Yes"');
  // without a sign, the heading has to say which of the two figures is the limit
  const words = (head) => table([['Test', head, 'Actual', 'Met?'], ['Minimum Interest Coverage', '3.00x', '2.81x', 'Yes'], ['Audit', 'clean', 'clean', 'Yes']]);
  says(words('Covenant'), '2.81x is below the minimum of 3.00x, but the row says "Yes"');
  says(words('Value'));
  // the lowest score of the pool is no limit
  says(
    table([
      ['Metric', 'Value', 'Criterion', 'Threshold', 'Met?'],
      ['Minimum score of any loan', '582', 'Criterion 3: Min score \u2265 580', '580', 'Yes'],
      ['Number of loans', '1,204', '', '', 'Yes']
    ])
  );
});

test('an adjusted result is the reported one with its adjustments', () => {
  const ebitda = (result) =>
    table([
      ['Description', 'FY2024 ($000s)'],
      ['Reported EBITDA', '12,100'],
      ['Adjustments:', ''],
      ['Owner compensation', '1,900'],
      ['Related-party lease', '800'],
      ['Legal costs', '1,200'],
      ['Relocation', '800'],
      ['Total Adjustments', '4,700'],
      ['Adjusted EBITDA', result]
    ]);
  says(ebitda('17,100'), '12,100 + 4,700 is 16,800, not 17,100');
  says(ebitda('16,800'));
  says(ebitda('7,400')); // taken off
});

test('a line that says it is one line divided by another', () => {
  const price = (share) =>
    table([
      ['Term', 'Value'],
      ['NAV of Transferred Interest (Reference Date):', '$55,613,250'],
      ['Purchase Price:', '$55,668,750'],
      ['Purchase Price as % of NAV of Transferred Interest:', share]
    ]);
  says(price('133%'), '$55,668,750 is 100.1% of $55,613,250, not 133%');
  says(price('100.1%'));
});

test('two shares of one amount', () => {
  const costs = (second, more = '') =>
    `The estimated budget is $94,000,000 (the "Development Budget"). Development Costs shall be shared as follows:\n\n(i) Whitfield shall bear fifty percent (50%) of Development Costs (estimated at $47,000,000); and\n\n(ii) Cascade shall bear fifty percent (50%) of Development Costs (estimated at ${second}).${more}`;
  says(costs('$23,500,000'), '50% \u00d7 $94,000,000 is $47,000,000, not $23,500,000');
  says(costs('$47,000,000'));
  // every account has a balance of its own, and the amount after "of the" is the whole
  says(
    'Wife shall receive fifty percent (50%) of the balance, or $156,250.\n\nHusband shall receive fifty percent (50%) of the balance, or $39,300.'
  );
  says('Ann pays 60% of the $1,200,000 budget and Bob pays 40% of the $1,200,000 budget.');
});

test('items that name an amount each, and the total below them', () => {
  const bonus = (total, lead = 'The CFO stated that the') =>
    `The executives and their bonus opportunities are as follows:\n\n\u2022 Dr. Vasquez: Base salary of $525,000, target bonus of 40%, maximum bonus of $210,000;\n\n\u2022 Dr. Obi: Base salary of $475,000, target bonus of 40%, maximum bonus of $190,000;\n\n\u2022 Ms. Fong: Base salary of $400,000, target bonus of 40%, maximum bonus of $160,000.\n\n${lead} total maximum bonus pool under the Plan is ${total}.`;
  says(bonus('$640,000'), '$210,000 + $190,000 + $160,000 is $560,000, not $640,000');
  says(bonus('$560,000'));
  says(bonus('$640,000', 'It was compared with the average'));
});

test('a sentence keeps its error in every place where a contract may put it', () => {
  const said = 'the Investor has purchased 2,200,000 shares of Series B Stock at a price of $7.00 per share, for an aggregate price of $14,000,000';
  const long = (s) => `${Array(14).fill('The headings are for reference only and do not affect the interpretation.').join('\n\n')}\n\n${s}`;
  const doubt = '2,200,000 \u00d7 $7.00 is $15,400,000, not $14,000,000';
  for (const place of [
    `WHEREAS, ${said};`,
    `(a) ${said}; and`,
    `\u2022 ${said}`,
    `On that day ${said} (the "Purchase Price").`,
    table([['No.', 'Term'], ['1', `On that day ${said}.`]])
  ])
    says(long(place), doubt);
});

test('income less expenses, and a line that is a share of another line', () => {
  const income = (noi, more = []) =>
    table([['Item', 'Amount'], ['Base Rent', '$9,176,000'], ['Reimbursements', '$3,808,000'], ['Total Gross Revenue', '$12,984,000'], ...more, ['Total Operating Expenses', '$6,592,000'], ['Net Operating Income (NOI)', noi]]);
  says(income('$6,384,000'), '$12,984,000 less $6,592,000 is $6,392,000, not $6,384,000');
  says(income('$6,392,000'));
  says(income('$6,384,000', [['Cost of Goods Sold', '$8,000']]));
  const budget = (sum) =>
    table([['Line', 'Amount'], ['Direct Costs (Hard Costs)', '$54,200,000'], ['Fee (10% of Direct Costs)', '$5,420,000'], ['Contingency (5% of Direct Costs)', sum]]);
  says(budget('$2,700,000'), '5% of $54,200,000 is $2,710,000, not $2,700,000');
  says(budget('$2,710,000'));
});

test('a working in the name of a line, and a price for each piece', () => {
  const shares = (n) => table([['Item', 'Number'], ['Series B Shares ($42,000,000 \u00f7 $8.034):', n], ['Holders', '4']]);
  says(shares('5,228,279'), '$42,000,000 \u00f7 $8.034 is 5,227,781.93, not 5,228,279');
  says(shares('5,227,782'));
  const fine = (sum) => table([['Category', 'Violations', 'Per-Violation Rate', 'Subtotal'], ['Claims', '244', '$3,125', sum]]);
  says(fine('$750,000'), '244 \u00d7 $3,125 is $762,500, not $750,000');
  says(fine('$762,500'));
  const bill = (sum) => table([['Field', 'Value'], ['Billing Rate:', 'Blended rate of $625/hour'], ['Hours Billed to Date:', '618'], ['Total Fees Billed to Date:', sum]]);
  says(bill('$387,500'), '618 \u00d7 $625 is $386,250, not $387,500');
  says(bill('$386,250'));
});

test('a percentage that is no share of the whole of its column', () => {
  const holders = (share) =>
    table([
      ['Holder', 'Shares', 'Fully diluted'],
      ['Okafor', '1,200,000', '8.63%'],
      ['Hsu', '600,000', '4.32%'],
      ['Morales', '500,000', '3.60%'],
      ['Reeves', '200,000', '1.44%'],
      ['Helix', '400,000', share],
      ['Others', '11,000,000', '79.14%'],
      ['Total', '13,900,000', '100.00%']
    ]);
  says(holders('3.90%'), 'The lines add up to 101.03%, but "Total" says 100.00%', '400,000 is 2.878% of the whole, not 3.90%');
  says(holders('2.88%'));
});

test('a total and a list as follows, and a price table with another rate than the text', () => {
  const reserves = (total) =>
    `The total litigation reserves are ${total}. The individual reserves are as follows: Radcliffe \u2014 $7.2 million; Delgado \u2014 $3.0 million; DEQ \u2014 $600,000. There are no others.`;
  says(reserves('$6.8 million'), '$7.2 million + $3.0 million + $600,000 is $10,800,000, not $6.8 million');
  says(reserves('$10.8 million'));
  const prices = (rate) =>
    `The price shall escalate at ${rate} per annum, compounding annually.\n\n${table([['Year', 'Price'], ['1', '$38.50'], ['2', '$39.27'], ['3', '$40.06'], ['4', '$40.86'], ['5', '$41.68'], ['6', '$42.51']])}`;
  says(prices('1.5%'), '$38.50 plus 1.5% is $39.08, not $39.27');
});
