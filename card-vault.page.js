// Financial Vault UI on the Bank & cards page. The vault keys live in the
// parent shell (app-entry.mjs); this page only receives card summaries, plus
// the full details of one card for 15 seconds after re-authentication.
(() => {
  const REVEAL_SECONDS = 15;
  const root = document.getElementById('card-vault');
  if (!root) return;
  const $ = id => document.getElementById(id);
  const panel = root.querySelector('.vault');
  const pill = $('vault-pill');
  const timer = $('vault-timer');
  const message = $('vault-message');
  const actions = $('vault-actions');
  const grid = $('vault-grid');
  const detail = $('vault-detail');
  const body = root.querySelector('.vault-body');

  let parentDiary = null;
  if (window.parent !== window) try {
    if (window.parent.location.origin === location.origin) parentDiary = window.parent.financialDiary || null;
  } catch (error) { if (error.name !== 'SecurityError') throw error; }
  const api = parentDiary?.cardVault || demoApi();
  const demo = !parentDiary?.cardVault;

  let state = api.state();
  let selected = null;
  let revealed = null;
  let revealTimer = null;
  let busy = false;

  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'class') node.className = value;
      else if (key === 'on') for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
      else if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };
  const rupees = paise => paise === null || paise === undefined ? '—' : `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const ordinal = day => {
    if (!day) return '—';
    const suffix = day >= 11 && day <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[day % 10] || 'th');
    return `${day}${suffix} of every month`;
  };
  const groups = number => number.replace(/(\d{4})(?=\d)/g, '$1 ');
  const MASK = '•••• ••••';

  function say(text, error = false) {
    message.textContent = text;
    message.classList.toggle('error', error);
  }
  const friendly = error => (error && typeof error.message === 'string' && error.message) || 'Something went wrong.';

  function button(label, onClick, kind = '') {
    return el('button', { type: 'button', class: `vault-button ${kind}`.trim(), on: { click: onClick }, disabled: busy }, label);
  }

  function mask() {
    if (revealTimer) clearTimeout(revealTimer);
    revealTimer = null;
    revealed = null;
  }

  function render() {
    const stateName = !state.exists ? 'empty' : state.unlocked ? 'unlocked' : 'locked';
    panel.dataset.state = stateName;
    pill.textContent = { empty: 'Not set up', locked: 'Locked', unlocked: 'Unlocked' }[stateName];
    timer.textContent = state.unlocked ? `Auto-locks after ${Math.round(state.idleMs / 60000)} min of inactivity` : '';
    if (!state.unlocked) mask();
    if (selected && !state.cards.some(card => card.id === selected)) selected = null;

    actions.replaceChildren();
    if (state.error) say(state.error, true);
    if (!state.exists) {
      actions.append(button('Set up Financial Vault', openSetup, 'primary'));
    } else if (!state.unlocked) {
      if (state.passkeyEnrolled && state.passkeyAvailable) actions.append(button('☝ Unlock with fingerprint', unlockPasskey, 'primary'));
      actions.append(button(demo ? 'Simulate vault unlock' : 'Use master password', openUnlock, state.passkeyEnrolled && state.passkeyAvailable ? '' : 'primary'));
      if (!demo) actions.append(button('Forgot password? Use recovery phrase', openRecover, 'link'));
    } else {
      actions.append(button('+ Add card', () => openCardForm(), 'primary'), button('Lock vault', () => { api.lock(); say('Vault locked.'); }));
      if (!demo) {
        if (state.passkeyEnrolled) actions.append(button('Turn off fingerprint unlock', removePasskeys));
        else if (state.passkeyAvailable) actions.append(button('Set up fingerprint unlock', enrollPasskey));
        actions.append(button('Change master password', openChange));
      }
    }

    grid.replaceChildren();
    if (state.exists && !state.cards.length) grid.append(el('p', { class: 'vault-empty' }, state.unlocked ? 'No cards yet. Add your first card.' : 'No cards saved.'));
    for (const card of state.cards) grid.append(tile(card, false));
    if (!state.exists) grid.append(el('p', { class: 'vault-empty' }, 'Keep credit and debit card details behind a separate master password. Only the last four digits are shown until you re-authenticate.'));
    renderDetail();
  }

  function tile(card, large) {
    const secret = large && revealed?.id === card.id ? revealed.secret : null;
    const node = el(large ? 'div' : 'button', {
      class: `pay-card ${card.kind}${large ? ' large' : ''}`, role: large ? 'img' : 'listitem',
      'aria-label': `${card.bank} ${card.kind} card ending ${card.last4}`
    },
    el('span', { class: 'kind' }, card.kind),
    el('div', { class: 'bank' }, card.bank, card.variant ? el('span', { style: 'font-weight:500;text-transform:none;letter-spacing:0' }, ` · ${card.variant}`) : null),
    el('div', { class: 'chip', 'aria-hidden': 'true' }),
    el('div', { class: 'digits' }, secret ? groups(secret.number) : `•••• ${card.last4}`),
    el('div', { class: 'row' },
      el('span', {}, el('span', { class: 'label' }, 'Cardholder'), secret ? secret.cardholder : MASK),
      el('span', {}, el('span', { class: 'label' }, 'Expires'), secret ? secret.expiry : '••/••'),
      el('span', { class: 'network' }, card.network)));
    if (!large) {
      node.type = 'button';
      node.setAttribute('aria-pressed', String(selected === card.id));
      node.addEventListener('click', () => { if (selected !== card.id) mask(); selected = card.id; render(); });
    }
    return node;
  }

  function renderDetail() {
    const card = state.cards.find(entry => entry.id === selected);
    body.classList.toggle('has-detail', Boolean(card));
    detail.hidden = !card;
    detail.replaceChildren();
    if (!card) return;
    const secret = revealed?.id === card.id ? revealed.secret : null;
    const masked = text => secret ? text : el('span', { class: 'masked' }, MASK);
    const rows = [
      ['Card type', card.kind === 'credit' ? 'Credit card' : 'Debit card'],
      ['Card number', secret ? groups(secret.number) : el('span', { class: 'masked' }, `•••• •••• •••• ${card.last4}`)],
      ...(card.kind === 'credit' ? [
        ['Credit limit', masked(rupees(secret?.creditLimitPaise))],
        ['Billing date', ordinal(card.billingDay)],
        ['Payment due date', ordinal(card.dueDay)]
      ] : []),
      ['Annual fee', rupees(card.annualFeePaise)],
      ['Notes', secret ? (secret.notes || '—') : el('span', { class: 'masked' }, MASK)],
      ['CVV', secret ? (secret.cvv || el('span', { class: 'not-stored' }, 'Not saved')) : el('span', { class: 'masked' }, '•••')],
      ['ATM PIN / OTP', el('span', { class: 'not-stored' }, 'Never stored')]
    ];
    const list = el('dl');
    for (const [term, value] of rows) list.append(el('dt', {}, term), el('dd', {}, value));
    const controls = el('div', { class: 'actions' });
    if (state.unlocked) {
      controls.append(
        secret ? button('Hide now', () => { mask(); render(); }) : button('Reveal details', () => reveal(card)),
        button('Edit', () => editCard(card)),
        button('Delete', () => confirmDelete(card), 'danger'));
    } else if (state.exists) {
      controls.append(el('span', { class: 'vault-empty' }, 'Unlock the vault to reveal, edit or delete this card.'));
    }
    detail.append(tile(card, true), list, controls);
    if (secret) {
      const bar = el('div', { class: 'reveal-bar', 'aria-hidden': 'true' });
      detail.append(el('p', { class: 'vault-empty', style: 'margin:10px 0 0' }, `Details hide automatically after ${REVEAL_SECONDS} seconds.`), bar);
      const remaining = Math.max(0, revealed.until - Date.now());
      bar.style.transitionDuration = `${remaining}ms`;
      bar.style.transform = `scaleX(${remaining / (REVEAL_SECONDS * 1000)})`;
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = 'scaleX(0)'; }));
    }
  }

  // ---- Dialog plumbing ----------------------------------------------------

  function wireDialog(dialog, onSubmit) {
    const form = dialog.querySelector('form');
    const error = dialog.querySelector('.vault-error');
    const clear = () => {
      form.querySelectorAll('input[type=password], textarea').forEach(field => { field.value = ''; });
      error.hidden = true;
    };
    dialog.querySelectorAll('[data-close]').forEach(close => close.addEventListener('click', () => dialog.close()));
    dialog.addEventListener('close', clear);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      setBusy(true, dialog);
      error.hidden = true;
      const submit = form.querySelector('button[type=submit], button:not([type])');
      const label = submit?.textContent;
      if (submit) submit.textContent = 'Working…';
      try {
        await nextPaint();
        await onSubmit(form);
        dialog.close();
      } catch (failure) {
        say('');
        error.textContent = friendly(failure);
        error.hidden = false;
      } finally {
        if (submit) submit.textContent = label;
        setBusy(false, dialog);
      }
    });
    return { open: () => { clear(); dialog.showModal(); form.querySelector('input:not([type=radio]), textarea')?.focus(); } };
  }

  // Key derivation blocks the main thread, so let the busy state paint first.
  const nextPaint = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));

  function setBusy(value, dialog = null) {
    busy = value;
    root.querySelectorAll('button').forEach(node => { node.disabled = value; });
    dialog?.querySelectorAll('button, input, textarea, select').forEach(node => { node.disabled = value; });
    if (value) say('Working… key derivation can take a few seconds.');
  }

  async function act(work, success) {
    if (busy) return;
    setBusy(true);
    try { await nextPaint(); await work(); say(success); }
    catch (error) { say(friendly(error), true); }
    finally { setBusy(false); render(); }
  }

  // Generic re-authentication dialog.
  const authDialog = $('vault-auth');
  const authPasskey = $('vault-auth-passkey');
  let authAction = null;
  const auth = wireDialog(authDialog, form => authAction({ password: form.querySelector('#vault-auth-password').value }));
  authPasskey.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true, authDialog);
    const error = $('vault-auth-error');
    try { await authAction({ passkey: true }); authDialog.close(); }
    catch (failure) { say(''); error.textContent = friendly(failure); error.hidden = false; }
    finally { setBusy(false, authDialog); }
  });
  function askAuth(title, text, submit, action, { allowPasskey = true, danger = false } = {}) {
    $('vault-auth-title').textContent = title;
    $('vault-auth-text').textContent = text;
    $('vault-auth-submit').textContent = submit;
    $('vault-auth-submit').classList.toggle('danger', danger);
    $('vault-auth-submit').classList.toggle('primary', !danger);
    authPasskey.hidden = !(allowPasskey && state.passkeyEnrolled && state.passkeyAvailable);
    authAction = action;
    auth.open();
  }

  function openUnlock() {
    askAuth('Unlock Financial Vault', demo ? 'Preview only: any password of 12+ characters unlocks the dummy card.' : 'Enter your master password.', 'Unlock', async credentials => {
      if (credentials.passkey) await api.unlockWithPasskey();
      else await api.unlockWithPassword(credentials.password);
      say('Vault unlocked.');
    });
  }
  const unlockPasskey = () => act(() => api.unlockWithPasskey(), 'Vault unlocked.');

  function reveal(card) {
    askAuth('Confirm it’s you', `Re-enter your master password to show the full details of the card ending ${card.last4} for ${REVEAL_SECONDS} seconds.`, 'Reveal', async credentials => {
      const result = await api.reveal(card.id, credentials);
      showRevealed(result);
    });
  }
  function showRevealed(result) {
    mask();
    revealed = { id: result.id, secret: result.secret, until: Date.now() + REVEAL_SECONDS * 1000 };
    revealTimer = setTimeout(() => { mask(); render(); }, REVEAL_SECONDS * 1000);
    say('');
    render();
  }

  const setup = wireDialog($('vault-setup'), async form => {
    await api.setup(form.querySelector('#vault-setup-password').value, form.querySelector('#vault-setup-confirm').value, form.querySelector('#vault-setup-phrase').value);
    say('Financial Vault created and unlocked. Add your first card.');
  });
  function openSetup() {
    if (demo) { say('Open this page from your diary to set up the Financial Vault.', true); return; }
    setup.open();
  }
  const recover = wireDialog($('vault-recover'), async form => {
    await api.recover(form.querySelector('#vault-recover-phrase').value, form.querySelector('#vault-recover-password').value, form.querySelector('#vault-recover-confirm').value);
    say('Master password reset. The vault is unlocked.');
  });
  const openRecover = () => recover.open();
  const change = wireDialog($('vault-change'), async form => {
    await api.changePassword(form.querySelector('#vault-change-current').value, form.querySelector('#vault-change-password').value, form.querySelector('#vault-change-confirm').value);
    say('Master password changed and every card re-encrypted with a new key.');
  });
  const openChange = () => change.open();
  function enrollPasskey() {
    askAuth('Set up fingerprint unlock', 'Enter your master password, then confirm with your fingerprint or passkey on the next prompt.', 'Continue', async credentials => {
      await api.enrollPasskey(credentials.password);
      say('Fingerprint unlock is on for this vault.');
    }, { allowPasskey: false });
  }
  const removePasskeys = () => act(() => api.removePasskeys(), 'Fingerprint unlock is off. Use your master password.');

  // ---- Card form ----------------------------------------------------------

  const cardDialog = $('vault-card');
  const cardForm = $('vault-card-form');
  const networkSelect = $('vc-network');
  for (const network of ['Visa', 'Mastercard', 'RuPay', 'American Express', 'Diners Club', 'Discover', 'JCB', 'Other']) networkSelect.append(el('option', { value: network }, network));
  let editing = null;
  const syncKind = () => {
    const credit = cardForm.querySelector('input[name=kind]:checked').value === 'credit';
    cardForm.querySelectorAll('.credit-field').forEach(field => { field.hidden = !credit; });
  };
  cardForm.addEventListener('change', event => { if (event.target.name === 'kind') syncKind(); });
  $('vc-number').addEventListener('input', event => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 19);
    event.target.value = groups(digits);
  });
  $('vc-cvv').addEventListener('input', event => { event.target.value = event.target.value.replace(/\D/g, '').slice(0, 4); });
  $('vc-expiry').addEventListener('input', event => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 4);
    event.target.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
  });
  const cardWired = wireDialog(cardDialog, async form => {
    const value = name => form.elements[name].value;
    const input = {
      kind: form.querySelector('input[name=kind]:checked').value, bank: value('bank'), variant: value('variant'),
      cardholder: value('cardholder'), number: value('number'), network: value('network') || undefined, expiry: value('expiry'), cvv: value('cvv'), clearCvv: Boolean(editing) && !value('cvv'),
      creditLimit: value('creditLimit'), billingDay: value('billingDay'), dueDay: value('dueDay'), annualFee: value('annualFee'), notes: value('notes')
    };
    if (editing) await api.updateCard(editing, input);
    else await api.addCard(input);
    say(editing ? 'Card updated.' : 'Card saved to the vault.');
  });
  cardDialog.addEventListener('close', () => { cardForm.reset(); editing = null; syncKind(); });

  function openCardForm(card = null, secret = null) {
    if (demo) { say('Preview only: open this page from your diary to add or edit cards.', true); return; }
    editing = card?.id || null;
    cardWired.open();
    $('vault-card-title').textContent = card ? `Edit card ending ${card.last4}` : 'Add card';
    $('vc-number').value = secret?.number ? groups(secret.number) : '';
    $('vc-cvv').value = secret?.cvv || '';
    $('vc-cvv-hint').textContent = card ? '3 digits (4 for American Express). Clear the field to remove the saved CVV.' : '3 digits (4 for American Express).';
    if (card) {
      cardForm.querySelector(`input[name=kind][value=${card.kind}]`).checked = true;
      const set = (name, text) => { cardForm.elements[name].value = text ?? ''; };
      set('bank', card.bank); set('variant', card.variant); set('network', card.network);
      set('billingDay', card.billingDay); set('dueDay', card.dueDay);
      set('annualFee', card.annualFeePaise === null ? '' : card.annualFeePaise / 100);
      set('cardholder', secret.cardholder); set('expiry', secret.expiry);
      set('creditLimit', secret.creditLimitPaise === null ? '' : secret.creditLimitPaise / 100); set('notes', secret.notes);
    }
    syncKind();
  }
  function editCard(card) {
    const current = revealed?.id === card.id ? revealed.secret : null;
    if (current) { openCardForm(card, current); return; }
    askAuth('Confirm it’s you', `Re-enter your master password to edit the card ending ${card.last4}.`, 'Continue', async credentials => {
      const result = await api.reveal(card.id, credentials);
      setTimeout(() => openCardForm(card, result.secret), 0);
    });
  }

  function confirmDelete(card) {
    if (demo) { say('Preview only: open this page from your diary to delete cards.', true); return; }
    askAuth('Delete card?', `Delete the ${card.bank} card ending ${card.last4} from your Financial Vault? This cannot be undone here. Confirm with your master password or fingerprint.`, 'Delete card', async credentials => {
      await api.deleteCard(card.id, credentials);
      if (selected === card.id) selected = null;
      mask();
      say('Card deleted.');
    }, { danger: true });
  }

  // ---- Lifecycle ----------------------------------------------------------

  // Dialogs (notably the prefilled edit form) hold decrypted values; wipe them synchronously
  // because the dialog 'close' event fires too late on pagehide.
  function scrubSecrets() {
    document.querySelectorAll('dialog.vault-dialog').forEach(dialog => {
      dialog.querySelectorAll('form').forEach(form => form.reset());
      dialog.querySelectorAll('input[type=password], textarea').forEach(field => { field.value = ''; });
      if (dialog.open) dialog.close();
    });
    editing = null;
    syncKind();
    mask();
  }

  const unsubscribe = api.subscribe((next, reason) => {
    const locked = state.unlocked && !next.unlocked;
    state = next;
    if (locked) scrubSecrets();
    if (reason === 'idle') say('Vault locked after 2 minutes of inactivity.');
    render();
  });
  let lastTouch = 0;
  const activity = () => {
    if (!state.unlocked || Date.now() - lastTouch < 5000) return;
    lastTouch = Date.now();
    api.touch();
  };
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(type => document.addEventListener(type, activity, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden && revealed) { mask(); render(); } });
  // Leaving the Bank & cards page locks the vault; closing the app locks it in the shell.
  window.addEventListener('pagehide', () => { scrubSecrets(); render(); unsubscribe(); api.lock(); });
  // A page restored from the back/forward cache has no live vault subscription; start fresh.
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

  if (demo) say('Design preview with a dummy card. Nothing is saved.');
  render();

  function demoApi() {
    const listeners = new Set();
    const card = { id: 'demo-card', kind: 'credit', bank: 'HDFC Bank', variant: 'Regalia', network: 'Visa', last4: '1111', billingDay: 12, dueDay: 2, annualFeePaise: 99900 };
    const secret = { cardholder: 'Test User', number: '4111111111111111', expiry: '08/29', creditLimitPaise: 25000000, notes: 'Dummy card for the design preview', cvv: '123' };
    let unlocked = false;
    let idle = null;
    const snapshot = () => ({ exists: true, unlocked, cards: [card], passkeyEnrolled: false, passkeyAvailable: false, idleMs: 120000, error: '' });
    const emit = reason => listeners.forEach(listener => listener(snapshot(), reason));
    const check = password => { if (typeof password !== 'string' || password.length < 12) throw new Error('Preview: use any password of at least 12 characters.'); };
    const touch = () => { clearTimeout(idle); if (unlocked) idle = setTimeout(() => { unlocked = false; emit('idle'); }, 120000); };
    return {
      state: snapshot,
      subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
      touch,
      lock: () => { unlocked = false; clearTimeout(idle); emit('manual'); },
      unlockWithPassword: async password => { check(password); unlocked = true; touch(); emit('unlocked'); },
      unlockWithPasskey: async () => { throw new Error('Not available in the preview.'); },
      reveal: async (id, credentials) => { check(credentials.password); return { id, summary: card, secret: { ...secret } }; }
    };
  }
})();
