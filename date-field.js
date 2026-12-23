// Shows every date as dd/mm/yyyy and adds a calendar picker button.
// Native <input type="date"> keeps its id and ISO value for page code; a visible
// text box shows and accepts dd/mm/yyyy. Text inputs with a DD/MM/YYYY
// placeholder get a picker that writes dd/mm/yyyy back.
(() => {
  const toDmy = value => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
  };
  const toIso = value => {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((value || '').trim());
    if (!match) return '';
    const date = new Date(Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1])));
    return date.getUTCDate() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 ? `${match[3]}-${match[2]}-${match[1]}` : '';
  };
  window.dateField = { toDmy, toIso };
  const valueProperty = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const getValue = input => valueProperty.get.call(input);
  const setValue = (input, value) => valueProperty.set.call(input, value);
  const mask = value => {
    const digits = value.replace(/\D/g, '').slice(0, 8);
    return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
  };

  const style = document.createElement('style');
  style.textContent = '.date-field{position:relative;display:block;min-width:0;width:100%}.date-field>input.date-text{width:100%;padding-right:40px}' +
    '.date-picker{position:absolute!important;top:50%!important;right:4px;transform:translateY(-50%);width:32px!important;min-width:0!important;height:32px!important;margin:0!important;padding:0!important;border:0!important;opacity:0;cursor:pointer;z-index:1}' +
    '.date-icon{position:absolute;top:50%;right:4px;transform:translateY(-50%);width:32px;height:32px;display:grid;place-items:center;border-radius:6px;color:#4b8064;font-size:15px;pointer-events:none}' +
    '.date-picker:hover+.date-icon,.date-picker:focus-visible+.date-icon{background:#e8f4e7}.date-picker:focus-visible+.date-icon{outline:3px solid #8cc9ae}' +
    '.date-picker:disabled,.date-picker[data-readonly]{pointer-events:none}.date-picker:disabled+.date-icon,.date-picker[data-readonly]+.date-icon{opacity:.35}' +
    '.copy-wrap:has(>.copy) .date-field>.date-picker,.copy-wrap:has(>.copy) .date-field>.date-icon{right:36px}.copy-wrap:has(>.copy) .date-field>input.date-text{padding-right:74px}' +
    '.control-wrap>.date-picker,.control-wrap>.date-icon{right:38px}.control-wrap:has(.date-picker)>input:not([type=date]){padding-right:76px!important}';
  document.head.append(style);

  function icon() {
    const span = document.createElement('span');
    span.className = 'date-icon';
    span.textContent = '📅';
    span.setAttribute('aria-hidden', 'true');
    return span;
  }
  function openPicker(picker) {
    if (picker.disabled || picker.dataset.readonly !== undefined) return;
    try { picker.showPicker(); } catch { picker.focus(); }
  }

  function enhanceNative(native) {
    if (native.dataset.dateField) return;
    native.dataset.dateField = 'native';
    const wrap = document.createElement('span');
    wrap.className = 'date-field';
    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'date-text';
    text.inputMode = 'numeric';
    text.autocomplete = 'off';
    text.maxLength = 10;
    text.placeholder = 'dd/mm/yyyy';
    if (native.id) {
      text.id = `${native.id}-text`;
      document.querySelectorAll(`label[for="${CSS.escape(native.id)}"]`).forEach(label => { label.htmlFor = text.id; });
    }
    const label = native.getAttribute('aria-label');
    if (label) text.setAttribute('aria-label', label);
    native.before(wrap);
    native.classList.add('date-picker');
    native.tabIndex = 0;
    native.setAttribute('aria-label', `Choose ${label || 'date'} from calendar`);
    wrap.append(text, native, icon());

    const showNative = () => { text.value = toDmy(getValue(native)); };
    Object.defineProperty(native, 'value', {
      configurable: true,
      get: () => getValue(native),
      set: value => { setValue(native, value); showNative(); }
    });
    const mirror = () => {
      text.disabled = native.disabled;
      text.readOnly = native.readOnly;
      text.required = native.required;
      native.toggleAttribute('data-readonly', native.readOnly);
    };
    new MutationObserver(mirror).observe(native, { attributes: true, attributeFilter: ['disabled', 'readonly', 'required'] });
    mirror();
    showNative();

    text.addEventListener('input', () => {
      text.value = mask(text.value);
      const iso = toIso(text.value);
      if (iso === getValue(native) || (!iso && !getValue(native))) return;
      setValue(native, iso);
      native.dispatchEvent(new Event('input', { bubbles: true }));
      native.dispatchEvent(new Event('change', { bubbles: true }));
    });
    text.addEventListener('blur', () => { if (text.value && !toIso(text.value)) text.setCustomValidity('Enter a date as dd/mm/yyyy'); else text.setCustomValidity(''); });
    native.addEventListener('input', showNative);
    native.addEventListener('change', showNative);
    native.addEventListener('click', event => { event.preventDefault(); openPicker(native); });
    native.form?.addEventListener('reset', () => setTimeout(showNative));
  }

  function enhanceText(input) {
    if (input.dataset.dateField || !input.parentElement) return;
    input.dataset.dateField = 'text';
    input.inputMode = 'numeric';
    input.maxLength = 10;
    let host = input.parentElement;
    if (!host.classList.contains('control-wrap')) {
      host = document.createElement('span');
      host.className = 'date-field';
      input.before(host);
      host.append(input);
    }
    const picker = document.createElement('input');
    picker.type = 'date';
    picker.className = 'date-picker';
    picker.tabIndex = -1;
    picker.setAttribute('aria-hidden', 'true');
    input.after(picker, icon());
    const mirror = () => {
      picker.disabled = input.disabled;
      picker.toggleAttribute('data-readonly', input.readOnly);
    };
    new MutationObserver(mirror).observe(input, { attributes: true, attributeFilter: ['disabled', 'readonly'] });
    mirror();
    input.addEventListener('input', event => {
      if (event.isTrusted) input.value = mask(input.value);
    });
    picker.addEventListener('click', event => {
      event.preventDefault();
      setValue(picker, toIso(input.value));
      openPicker(picker);
    });
    picker.addEventListener('change', () => {
      if (!getValue(picker)) return;
      input.value = toDmy(getValue(picker));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  function scan(root) {
    root.querySelectorAll?.('input[type=date]:not([data-date-field]):not(.date-picker)').forEach(enhanceNative);
    root.querySelectorAll?.('input[placeholder="DD/MM/YYYY"]:not([data-date-field])').forEach(enhanceText);
  }
  function start() {
    scan(document);
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === Node.ELEMENT_NODE) scan(node.parentElement || node);
    }))).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
