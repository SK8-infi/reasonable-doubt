// What the page shows before anybody has given it something of their own.

const SEC = 'https://www.sec.gov/Archives/edgar/data/';
/** Lines of real contracts, word for word, as they were filed with the SEC. The page checks them live. */
export const PHRASES = [
  {
    text: 'a royalty of\nfive percent (55%)',
    from: 'Patent licence, 1997',
    url: `${SEC}881695/0000881695-97-000032.txt`
  },
  {
    text: 'within\nsixty (30) days',
    from: 'Contract of a stock exchange\u2019s chief executive, 2025',
    url: `${SEC}1120193/000112019325000012/ndaq3312025ex-101.htm`
  },
  {
    text: 'a license issue fee of\nfifteen thousand dollars\n($15,000,000)',
    from: 'Licence for a medicine, 2013',
    url: `${SEC}1011835/000119312513438331/d594628dex101.htm`
  },
  {
    text: 'ending on\nNovember 31, 2008',
    from: 'Office lease, 2006',
    url: `${SEC}1100969/000119312508056539/dex101.htm`
  },
  {
    text: 'at the rate of\none percent (12%)\nper annum',
    from: 'Convertible note, 2022',
    url: `${SEC}819926/000121390022003135/ea154312ex10-2_sharingeco.htm`
  }
];

// The documents below are made up for trying the tool. The people and companies do not exist; the kinds of mistake are
// taken from real files.
const SPA = `SHARE PURCHASE AGREEMENT

This Agreement is dated 9 March 2026 and is made between Orrin Vale Holdings plc (the "Buyer") and the persons listed in Schedule 1 (the "Sellers"), concerning the entire issued share capital of Halden Robotics Limited (the "Company").

1. Definitions

1.1 "Completion" means completion of the sale and purchase of the Shares under Section 4.

1.2 "Material Contract" means any contract to which the Company is a party with an annual value above $250,000.

1.3 "Shares" means all of the issued shares in the capital of the Company, as set out in Schedule 1.

1.4 "Escrow Agent" means Tarn & Whitlock Trust Company.

2. Price

2.1 The price for the Shares is Twelve Million Five Hundred Thousand Dollars ($12,050,000), payable in cash at Completion.

2.2 The Buyer shall pay fifteen percent (15%) of the price to the Escrow Agent, who shall hold it for eighteen (18) months under the escrow agreement attached as Exhibit C.

2.3 If the net debt of the Company at Completion is above $1,200,000, the price is reduced dollar for dollar.

3. Conditions

3.1 Completion is conditional on the written consent of each customer whose contract is a Material Contract, and on the waiver of the claims described in Schedule 6.

3.2 If the conditions are not met within ninety (60) days after the date of this Agreement, either party may end it by written notice.

4. Completion

4.1 Completion takes place on Friday, 31 April 2026, at the offices of the Buyer's lawyers, or on another date that the parties agree in writing.

4.2 At Completion the Sellers deliver signed transfers of the Shares and the resignations of the directors named in Schedule 2.

5. Warranties and liability

5.1 "Material Contract" means a contract with an annual value above $500,000 or a term of more than two years.

5.2 The Sellers warrant that Haldon Robotics Limited has no liabilities other than those shown in the completion accounts.

5.3 The total liability of the Sellers under this Agreement is limited to twenty-five percent (25%) of the price.

5.4 The Sellers may satisfy a claim only from the escrow account, for a period of [●] months.

Schedule 1. The Sellers and their shares in Halden Robotics Limited. See the file "Capitalisation table".

Schedule 2. Directors who resign: Ansa Kittredge, Bram Oduya.`;

const CAP = `Holder,Class,Shares,Percent
Ansa Kittredge,Ordinary,"3,400,000",34.0%
Bram Oduya,Ordinary,"2,600,000",26.0%
Lindqvist Seed Fund,Series A,"2,150,000",21.5%
Employee option pool,Options,"850,000",8.5%
Marrow Lane Partners,Series A,"1,000,000",10.0%
Total,,"9,000,000",100.0%`;

const ACCOUNTS = `Completion accounts,31 December 2025,31 December 2024
Cash,"1,842,300","1,610,900"
Trade receivables,"2,315,750","2,104,300"
Inventory,"968,400","877,650"
Prepayments,"143,900","151,200"
Total current assets,"5,720,350","4,744,050"
Trade payables,"1,204,600","1,133,800"
Accrued expenses,"418,250","397,500"
Bank loan due within one year,"600,000","600,000"
Total current liabilities,"2,222,850","2,131,300"`;

const MINUTES = `MINUTES OF THE BOARD OF HALDEN ROBOTICS LIMITED

Held on Wednesday, 12 March 2026 at 10:00. Present: Ansa Kittredge (chair), Bram Oduya, Ilse Marrow.

1. The chair reported that the agreement to sell all shares of Halden Robotics Limited to Orrin Vale Holdings plc was signed on 9 March 2026.

2. The board noted that Lakeside Freight, the largest customer, has not yet given its consent to the change of control.

3. The board approved a bonus of Eighty Thousand Dollars ($80,000) for the finance team, payable at Completion.

4. The lease of the Brackwater workshop began on 1 July 2023 and runs for a term of five (5) years, ending on 30 June 2027. The board will discuss an extension.`;

const MAIL = `From: Ilse Marrow <ilse@orrinvale.example>
To: Deal team <deals@orrinvale.example>
Subject: Memo for the investment committee
Date: Mon, 6 Apr 2026 09:12:00 +0000
Content-Type: text/plain; charset=utf-8

The investment committee meets on Monday, 13 April 2026.

Its charter asks for the memo at least three business days before the meeting. So please deliver it on Friday, 10 April 2026, three business days before the meeting on 13 April 2026.

Lakeside Freight has still not given its consent. Please say so in the memo.`;

const MEMO = `Memo to the investment committee: purchase of Halden Robotics

Notice. This memo is delivered on Friday, 10 April 2026, exactly three business days before the meeting on 13 April 2026, as the charter requires.

Price. The agreement fixes the price at $12,050,000 in cash. Fifteen percent stays in escrow for eighteen months: $12,050,000 × 15% = $1,870,500.

Timing. Either party may walk away if the conditions are not met by 18 May 2026 (60 days after 9 March 2026). The agreement says: "If the conditions are not met within ninety (90) days after the date of this Agreement, either party may end it by written notice."

Ownership. The capitalisation table shows 9,000,000 shares in total, so the price works out at about $1.34 per share.

Balance sheet. Total current assets were $5,720,350 at the end of 2025, against current liabilities of $2,222,850. Liquidity is comfortable.

Liability. The liability of the sellers is capped: "The total liability of the Sellers under this Agreement is limited to twenty-five percent (25%) of the price."

Conclusion. We found no inconsistencies in the documents that would stand in the way of completion.`;

export const SAMPLES = {
  room: {
    label: 'A small data room',
    files: [
      ['Share purchase agreement.txt', SPA],
      ['Capitalisation table.csv', CAP],
      ['Completion accounts.csv', ACCOUNTS],
      ['Board minutes.txt', MINUTES],
      ['E-mail about the memo.eml', MAIL]
    ]
  },
  memo: {
    label: "An AI's memo about it",
    files: [
      ['Share purchase agreement.txt', SPA],
      ['Capitalisation table.csv', CAP],
      ['Completion accounts.csv', ACCOUNTS],
      ['Board minutes.txt', MINUTES],
      ['E-mail about the memo.eml', MAIL]
    ],
    draft: ['Memo to the committee.txt', MEMO]
  }
};
