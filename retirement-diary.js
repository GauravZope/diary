(() => {
  let diary = null;
  if (window.parent !== window) try {
    if (window.parent.location.origin === location.origin) diary = window.parent.financialDiary || null;
  } catch (error) { if (error.name !== 'SecurityError') throw error; }
  if (!diary) return;
  const section = document.getElementById('plan-save');
  const button = document.getElementById('save-plan');
  const status = document.getElementById('plan-status');
  const formatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  section.hidden = false;
  document.querySelector('.notice').textContent = 'Experimental diary: use fictional data only. A saved plan is stored encrypted in your diary and used for dashboard progress. Estimates are not financial advice.';
  const saved = diary.getRecords().retirement;
  if (saved?.inputs) {
    for (const [id, value] of Object.entries(saved.inputs)) {
      const input = document.getElementById(id);
      if (!input || typeof value !== 'string') continue;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    status.textContent = `Loaded your plan saved on ${saved.savedOn}. The dashboard tracks progress against it.`;
  } else status.textContent = 'Save a plan to track retirement progress on the dashboard.';
  button.addEventListener('click', async () => {
    const plan = window.retirementPlan;
    if (!plan) {
      status.textContent = 'Fix the highlighted values before saving.';
      return;
    }
    button.disabled = true;
    status.textContent = 'Saving plan…';
    try {
      const now = new Date(), savedOn = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      await diary.saveRetirement({ version: 1, savedOn, ...plan });
      status.textContent = `Plan saved. Target corpus ${formatter.format(plan.corpusPaise / 100)} by age ${plan.retirementAge}.`;
    } catch (error) {
      status.textContent = error.message || 'The plan could not be saved.';
    } finally {
      button.disabled = false;
    }
  });
})();
