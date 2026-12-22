import test from 'node:test';
import assert from 'node:assert/strict';
import { previousMonth, summarizeDashboard } from './dashboard-summary.mjs';

test('summarizes live results in paise without double-counting expenses and loan EMIs', () => {
  const summary = summarizeDashboard({
    investments: [{ currentPaise: 10000000 }, { currentPaise: 2500000 }],
    loans: [{ outstandingPaise: 3000000, monthlyEmiPaise: 100000 }, { outstandingPaise: 0, monthlyEmiPaise: 50000 }],
    expenses: [{ date: '2026-12-01', paise: 75000 }, { date: '2026-11-30', paise: 50000 }]
  }, '2026-12');
  assert.deepEqual(summary, { investmentValue: 12500000, loanValue: 3000000, monthlyEmi: 100000, monthlyExpenses: 75000, partialNetWorth: 9500000 });
});

test('keeps values unknown when a required current balance is unavailable', () => {
  const summary = summarizeDashboard({
    investments: [{ currentPaise: null }],
    loans: [{ outstandingPaise: null, monthlyEmiPaise: 100000 }],
    expenses: []
  }, '2026-12');
  assert.deepEqual(summary, { investmentValue: null, loanValue: null, monthlyEmi: null, monthlyExpenses: 0, partialNetWorth: null });
});

test('validates input and calculates the previous calendar month across years', () => {
  assert.equal(previousMonth(new Date(2026, 0, 31)), '2025-12');
  assert.throws(() => summarizeDashboard({ investments: [], loans: [], expenses: [{ date: '2026-02-30', paise: 1 }] }, '2026-02'));
  assert.throws(() => summarizeDashboard({ investments: [{ currentPaise: -1 }], loans: [], expenses: [] }, '2026-12'));
});
