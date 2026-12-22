function validAmount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function sumAmounts(values) {
  if (values.some(value => value !== null && !validAmount(value))) throw new TypeError('Expected non-negative whole paise or an unknown value.');
  if (values.some(value => value === null)) return null;
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!Number.isSafeInteger(total)) throw new RangeError('Total exceeds the supported amount.');
  return total;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function previousMonth(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new TypeError('A valid date is required.');
  const result = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, '0')}`;
}

export function summarizeDashboard({ investments, loans, expenses }, month) {
  if (!Array.isArray(investments) || !Array.isArray(loans) || !Array.isArray(expenses)) {
    throw new TypeError('Investment, loan and expense results are required.');
  }
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new TypeError('A valid month is required.');
  const investmentValue = sumAmounts(investments.map(item => item.currentPaise));
  const loanValue = sumAmounts(loans.map(item => item.outstandingPaise));
  const monthlyEmi = sumAmounts(loans.map(item => {
    if (item.outstandingPaise !== null && !validAmount(item.outstandingPaise)) throw new TypeError('Invalid loan result.');
    if (item.monthlyEmiPaise !== null && !validAmount(item.monthlyEmiPaise)) throw new TypeError('Invalid loan result.');
    if (item.outstandingPaise === null) return null;
    return item.outstandingPaise === 0 ? 0 : item.monthlyEmiPaise;
  }));
  const monthlyExpenses = sumAmounts(expenses.map(item => {
    if (!validDate(item.date) || !validAmount(item.paise)) throw new TypeError('Invalid expense entry.');
    return item.date.startsWith(`${month}-`) ? item.paise : 0;
  }));
  const netWorth = investmentValue === null || loanValue === null ? null : investmentValue - loanValue;
  if (netWorth !== null && !Number.isSafeInteger(netWorth)) throw new RangeError('Net worth exceeds the supported amount.');
  return { investmentValue, loanValue, monthlyEmi, monthlyExpenses, partialNetWorth: netWorth };
}
