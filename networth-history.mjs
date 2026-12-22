import { currentInvestmentPaise } from './investment-math.mjs';
import { isoDate, loanTotalsPaise } from './loan-math.mjs';

export const historyLimit = 120;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

export function monthOf(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function netWorthPoint(records, now = new Date()) {
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const asOf = isoDate(now);
  let investmentPaise = 0, loanPaise = 0, skipped = 0;
  for (const item of records.investments || []) {
    let value = null;
    try { value = currentInvestmentPaise(item, today); } catch {}
    if (value === null) skipped++;
    else investmentPaise += value;
  }
  for (const loan of records.loans || []) {
    let value = null;
    try { value = loanTotalsPaise(loan, asOf).outstandingPaise; } catch {}
    if (value === null) skipped++;
    else loanPaise += value;
  }
  return { month: monthOf(now), investmentPaise, loanPaise, netWorthPaise: investmentPaise - loanPaise, skipped };
}

export function validHistory(history) {
  return Array.isArray(history) ? history.filter(point => point && monthPattern.test(point.month) &&
    ['investmentPaise', 'loanPaise', 'netWorthPaise', 'skipped'].every(key => Number.isSafeInteger(point[key]))) : [];
}

export function upsertHistory(history, point) {
  const points = validHistory(history).filter(entry => entry.month !== point.month);
  points.push(point);
  points.sort((a, b) => a.month.localeCompare(b.month));
  return points.slice(-historyLimit);
}
