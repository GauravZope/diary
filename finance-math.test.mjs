import test from 'node:test';
import assert from 'node:assert/strict';
import { loanTotalsPaise } from './loan-math.mjs';
import { currentInvestmentPaise } from './investment-math.mjs';

const loan = { start: '2025-01-10', anchor: '2025-02-05', day: 5, balance: 100000, disbursed: 100000, emi: 10000, rate: 12, events: [], archive: [] };

test('loan totals apply EMIs due before the as-of date', () => {
  assert.deepEqual(loanTotalsPaise(loan, '2025-02-05'), { outstandingPaise: 10000000, monthlyEmiPaise: 1000000 });
  assert.deepEqual(loanTotalsPaise(loan, '2025-02-06'), { outstandingPaise: 9100000, monthlyEmiPaise: 1000000 });
});

test('closed loans have no EMI and invalid loans are unknown', () => {
  assert.deepEqual(loanTotalsPaise({ ...loan, balance: 0 }, '2025-06-01'), { outstandingPaise: 0, monthlyEmiPaise: 0 });
  assert.deepEqual(loanTotalsPaise({ ...loan, start: '1900-01-01', anchor: '1900-01-01' }, '2025-06-01'), { outstandingPaise: null, monthlyEmiPaise: null });
});

test('investment value is the snapshot on its date and unknown after maturity', () => {
  const savings = { type: 'Savings', asof: '2025-01-01', maturity: '2026-01-01', balance: 1000, accrued: 50, rate: 0, deposited: 0, contribution: 0, frequency: 'monthly', compounding: 3 };
  assert.equal(currentInvestmentPaise(savings, new Date(Date.UTC(2025, 0, 1))), 105000);
  assert.equal(currentInvestmentPaise(savings, new Date(Date.UTC(2027, 0, 1))), null);
});

test('records one net-worth point per month from saved entries', async () => {
  const { netWorthPoint, upsertHistory } = await import('./networth-history.mjs');
  const point = netWorthPoint({ investments: [{ type: 'broken' }], loans: [] }, new Date(2026, 2, 15));
  assert.deepEqual(point, { month: '2026-03', investmentPaise: 0, loanPaise: 0, netWorthPaise: 0, skipped: 1 });
  let history = upsertHistory([{ month: 'bad' }], { ...point, netWorthPaise: 5 });
  history = upsertHistory(history, { ...point, month: '2026-01' });
  history = upsertHistory(history, { ...point, netWorthPaise: 9 });
  assert.deepEqual(history.map(entry => [entry.month, entry.netWorthPaise]), [['2026-01', 0], ['2026-03', 9]]);
  const long = Array.from({ length: 130 }, (_, index) => ({ ...point, month: `${2000 + Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}` }));
  assert.equal(upsertHistory(long, { ...point, month: '2099-01' }).length, 120);
});
