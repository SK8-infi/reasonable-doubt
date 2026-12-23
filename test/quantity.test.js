import test from 'node:test';
import assert from 'node:assert/strict';
import { quantities, readQuantity, showDate, day } from '../src/quantity.js';

const one = (t, o) => {
  const q = quantities(t, o);
  assert.equal(q.length, 1, JSON.stringify(q));
  return q[0];
};
const near = (a, b) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${a} is not ${b}`);

test('money keeps its rounding', () => {
  const q = one('a fee of $1.2 million');
  near(q.value, 1.2e6);
  near(q.lo, 1.15e6);
  near(q.hi, 1.25e6);
  assert.equal(q.kind, 'money');
});
test('percent and basis points share one scale', () => {
  near(one('at 5.25% per year').value, 0.0525);
  near(one('a margin of 325 bps').value, 0.0325);
  near(one('ten or 12 per cent of it').value, 0.12);
});
test('Indian grouping, lakh and crore', () => {
  near(one('Rs. 1,25,00,000 only').value, 1.25e7);
  near(one('₹2.5 crore').value, 2.5e7);
});
test('brackets mean a minus only around an amount', () => {
  near(one('Net loss (1,250)', { table: true }).value, -1250);
  near(one('within forty-five (45) days').value, 45);
});
test('dates in four styles are the same day', () => {
  for (const s of ['March 3, 2024', '3rd March 2024', '3rd day of March, 2024', '2024-03-03'])
    assert.equal(one(s).value, day(2024, 3, 3), s);
  assert.equal(showDate(day(2024, 3, 3)), '3 March 2024');
});
test('an ambiguous date keeps both readings', () => {
  const q = one('due 03/04/2024');
  assert.equal(q.lo, day(2024, 3, 4));
  assert.equal(q.hi, day(2024, 4, 3));
});
test('an impossible date is not read as a date', () =>
  assert.equal(quantities('February 30, 2024').filter((q) => q.kind === 'date').length, 0));
test('names of places are not amounts', () => {
  for (const s of [
    'Section 14.3 applies', 'Exhibit 12', '26 U.S.C. 409A', 'Form 10-K', 'in 2024 the parties', 'COVID-19',
    'Suite 1200', '459 S.W.3d 147'
  ])
    assert.deepEqual(quantities(s).map((q) => q.raw), [], s);
});
test('time units are kept', () => assert.equal(one('within 30 business days of notice').unit, 'day'));
test('"approximately" widens the interval', () => {
  const q = one('approximately $100,000');
  assert.ok(q.lo < 99600 && q.hi > 100400);
});
test('reads single figures, in digits or words', () => {
  near(readQuantity('$750,000').value, 750000);
  near(readQuantity('Four Hundred Thousand Dollars').value, 400000);
  near(readQuantity('fifty percent').value, 0.5);
  assert.equal(readQuantity('soon'), null);
  assert.equal(readQuantity('5 or 6 days'), null);
});
