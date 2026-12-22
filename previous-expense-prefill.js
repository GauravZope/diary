(() => {
  let diary = null;
  if (window.parent !== window) try {
    if (window.parent.location.origin === location.origin) diary = window.parent.financialDiary || null;
  } catch (error) { if (error.name !== 'SecurityError') throw error; }
  if (!diary) return;
  const button = document.getElementById('use-last-expenses');
  const status = document.getElementById('expense-prefill-status');
  const input = document.getElementById('expense');
  document.querySelector('.notice').textContent = 'Experimental diary: calculator assumptions are not saved. You can optionally use last month’s recorded expenses. Estimates are not financial advice.';
  document.getElementById('expense-help').textContent = 'The starting amount is illustrative until you choose recorded expenses or enter your own. The input is editable and accepts whole rupees.';
  button.hidden = false;
  button.addEventListener('click', () => {
    try {
      const { month, paise, count } = diary.getPreviousMonthExpenses();
      if (!count) {
        status.textContent = `No expenses were recorded for ${month}; enter an amount instead.`;
        return;
      }
      const rupees = Math.round(paise / 100);
      const maximum = input.type === 'number' ? Number(input.max) : 1000000000;
      if (rupees > maximum) {
        status.textContent = 'The recorded total exceeds this calculator’s input limit; enter an amount instead.';
        return;
      }
      input.value = String(rupees);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      status.textContent = `Using recorded expenses for ${month}, rounded to whole rupees. You can edit this amount.`;
    } catch (error) {
      status.textContent = error.message || 'Could not load recorded expenses.';
    }
  });
})();
