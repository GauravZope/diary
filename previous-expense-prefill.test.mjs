import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('./previous-expense-prefill.js', import.meta.url), 'utf8');

function setup(summary, type = 'number') {
  const elements = {
    'use-last-expenses': { hidden: true, addEventListener(_type, callback) { this.click = callback; } },
    'expense-prefill-status': { textContent: '' },
    'expense-help': { textContent: '' },
    expense: { type, max: '10000000', value: '50000', dispatchEvent() { this.updated = true; } }
  };
  const notice = { textContent: '' };
  const window = { parent: { location: { origin: 'https://example.test' }, financialDiary: { getPreviousMonthExpenses: () => summary } } };
  const document = { getElementById: id => elements[id], querySelector: () => notice };
  vm.runInNewContext(source, { window, document, location: { origin: 'https://example.test' }, Event: class { constructor(type) { this.type = type; } } });
  return elements;
}

test('offers the previous month as an editable rounded amount', () => {
  const elements = setup({ month: '2026-03', paise: 12345, count: 2 });
  elements['use-last-expenses'].click();
  assert.equal(elements.expense.value, '123');
  assert.equal(elements.expense.updated, true);
  assert.match(elements['expense-prefill-status'].textContent, /2026-03.*rounded/);
});

test('does not replace the input when no entries exist or the total is too large', () => {
  for (const summary of [
    { month: '2026-03', paise: 0, count: 0 },
    { month: '2026-03', paise: 1000000100, count: 1 }
  ]) {
    const elements = setup(summary);
    elements['use-last-expenses'].click();
    assert.equal(elements.expense.value, '50000');
    assert.ok(elements['expense-prefill-status'].textContent);
    assert.equal(elements.expense.updated, undefined);
  }
});
