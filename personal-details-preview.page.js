let diary = null;
if (window.parent !== window) try {
  if (window.parent.location.origin === location.origin) diary = window.parent.financialDiary || null;
} catch (error) { if (error.name !== 'SecurityError') throw error; }
if (diary) {
  document.querySelector('main > .notice').textContent = `Details on this page are encrypted and saved to Drive when you choose Done in any section${document.getElementById('cards') ? '; payment cards are not stored' : ''}. Copying places data on your device’s clipboard.`;
  document.querySelector('.preview-tag').textContent = '✦ Your diary';
  document.querySelector('.foot').textContent = 'My Financial Diary · Saved details are encrypted in your Drive application-data folder.';
  document.getElementById('cards')?.remove();
  document.querySelector('a[href="#cards"]')?.remove();
}
let savingPersonal = false;
window.addEventListener('beforeunload', event => { if (savingPersonal) { event.preventDefault(); event.returnValue = ''; } });
const ocrDialog = document.getElementById('ocr-dialog');
document.getElementById('close-ocr').addEventListener('click', () => ocrDialog.close());
const toast = document.querySelector('.toast');
let toastTimer;
function announce(message) {
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ''; }, 2500);
}


function addCopyControls(container) {
  container.querySelectorAll('input, select').forEach(control => {
    if (control.closest('.control-wrap, [data-copy-exempt]') || control.matches('select, input[type=radio], [data-calculated]')) return;
    const label = control.labels?.[0]?.textContent.trim().replace(/\s*\*$/, '') || control.getAttribute('aria-label') || 'field';
    const wrapper = document.createElement('span');
    wrapper.className = 'control-wrap';
    control.before(wrapper);
    wrapper.append(control);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy';
    button.textContent = '⧉';
    button.setAttribute('aria-label', `Copy ${label}`);
    button.title = `Copy ${label}`;
    button.addEventListener('click', async event => {
      event.preventDefault();
      let value;
      if (control.type === 'checkbox') value = control.checked ? 'Yes' : 'No';
      else if (control.type === 'radio') value = control.checked ? control.value : '';
      else if (control.tagName === 'SELECT') value = control.selectedIndex === 0 && control.options[0].textContent.startsWith('Select') ? '' : control.value;
      else value = control.value;
      if (!value) { announce('Nothing to copy yet'); return; }
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(value);
        announce('Copied to clipboard');
      } catch {
        announce('Could not copy. Check clipboard permissions.');
      }
    });
    wrapper.append(button);
  });
}

function setEditing(section, editing) {
  section.dataset.editing = String(editing);
  section.querySelectorAll('.content input, .content select').forEach(control => {
    if (control.matches('[data-never-edit]')) { control.disabled = true; return; }
    if (control.matches('[data-calculated], [data-auto]')) { control.readOnly = true; return; }
    if (control.matches('select, input[type=checkbox], input[type=radio]')) control.disabled = !editing;
    else control.readOnly = !editing;
  });
  section.querySelectorAll('.add').forEach(button => { button.disabled = !editing || !button.dataset.repeat; });
  const button = section.querySelector('.edit-section');
  button.textContent = editing ? 'Done' : 'Edit';
  button.setAttribute('aria-label', `${editing ? 'Finish editing' : 'Edit'} ${section.querySelector('h2').textContent}`);
  const scanButton = section.querySelector('.scan-section');
  if (scanButton) scanButton.hidden = !editing;
}
document.querySelectorAll('.section').forEach(section => {
  section.querySelector('fieldset').disabled = false;
  addCopyControls(section.querySelector('.content'));
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'edit-section';
  const actions = document.createElement('div');
  actions.className = 'section-actions';
  actions.append(button);
  if (section.dataset.ocr) {
    const scan = document.createElement('button');
    const label = { aadhaar: 'Aadhaar', bank: 'cheque or bank statement', card: 'payment card' }[section.dataset.ocr];
    scan.type = 'button';
    scan.className = 'scan-section';
    scan.textContent = '▤ Scan';
    scan.setAttribute('aria-label', `Scan ${label} (design preview)`);
    scan.addEventListener('click', () => {
      document.getElementById('ocr-title').textContent = `Scan ${label} · preview`;
      ocrDialog.querySelector('iframe').src = `ocr-preview.html?type=${section.dataset.ocr}`;
      ocrDialog.showModal();
    });
    actions.append(scan);
  }
  section.insertBefore(actions, section.querySelector('.content'));
  button.addEventListener('click', async () => {
    if (savingPersonal) return;
    const editing = section.dataset.editing !== 'true';
    if (!editing && section.id === 'personal') {
      const weight = document.getElementById('weight').value.trim();
      if (weight && !(Number(weight) > 0 && Number(weight) < 500)) { announce('Enter weight in kg, for example 68.5'); return; }
      const height = document.getElementById('height').value.trim();
      if (height && !(Number(height) > 30 && Number(height) < 300)) { announce('Enter height in cm, for example 170'); return; }
      const value = document.getElementById('dob').value.trim();
      if (value && !previewSession.parseDob(value)) { announce('Enter a valid past date of birth in DD/MM/YYYY format'); return; }
      if (!diary) {
        try { previewSession.writeDob(value); }
        catch { announce('Could not share date of birth: browser session storage is unavailable'); return; }
      }
    }
    if (!editing && diary) {
      savingPersonal = true;
      section.inert = true;
      try {
        const record = collectPersonal(section.id === 'personal');
        await diary.savePersonal(record);
        weightLog = record.weightLog;
      }
      catch (error) { announce(error.message || 'Personal details could not be saved.'); return; }
      finally { savingPersonal = false; section.inert = false; }
    } else if (!editing && section.id === 'personal') weightLog = nextWeightLog();
    if (!editing) renderWeight();
    section.open = true;
    setEditing(section, editing);
    if (!editing) announce(diary ? 'Saved to your encrypted diary' : section.id === 'personal' ? 'Date of birth shared for this tab session' : 'Preview changes remain until refresh');
  });
  setEditing(section, false);
});

document.querySelectorAll('.add:not([data-repeat])').forEach(button => {
  button.title = 'Adding entries is not implemented in this preview';
});
let sequence = 1;
document.querySelectorAll('[data-repeat]').forEach(button => {
  button.addEventListener('click', () => {
    repeatEntry(button);
    setEditing(button.closest('.section'), true);
  });
});
function repeatEntry(button) {
    const section = button.closest('.section');
    const first = section.querySelector(`.${button.dataset.repeat}`);
    const clone = first.cloneNode(true);
    clone.querySelectorAll('.copy').forEach(copy => copy.remove());
    clone.querySelectorAll('.control-wrap').forEach(wrapper => wrapper.replaceWith(...wrapper.childNodes));
    sequence += 1;
    clone.querySelectorAll('input, select').forEach(control => {
      if (control.id) {
        const label = clone.querySelector(`label[for="${control.id}"]`);
        control.id += `-${sequence}`;
        if (label) label.htmlFor = control.id;
      }
      if (control.type === 'checkbox' || control.type === 'radio') control.checked = false;
      else control.value = '';
    });
    const heading = clone.querySelector('h3');
    if (heading) heading.textContent = `Important address ${String(section.querySelectorAll('.address-entry').length + 1).padStart(2, '0')}`;
    button.before(clone);
    addCopyControls(clone);
    setEditing(section, section.dataset.editing === 'true');
}

const marital = document.getElementById('marital');
function updateSpouse() { if (marital) document.getElementById('spouse-field').hidden = marital.value !== 'Married'; }
marital?.addEventListener('change', updateSpouse);
updateSpouse();

document.getElementById('cards')?.addEventListener('change', event => {
  if (event.target.name !== 'category') return;
  const card = event.target.closest('.nested');
  card.querySelector('.credit-only').hidden = event.target.value !== 'Credit';
  card.querySelector('.debit-only').hidden = event.target.value !== 'Debit';
});

function monthIndex(value) {
  const match = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(value.trim());
  return match ? Number(match[2]) * 12 + Number(match[1]) - 1 : null;
}
function updateExperience() {
  const work = document.getElementById('work');
  if (!work) return;
  const ranges = [];
  let invalid = false;
  work.querySelectorAll('.employment-entry').forEach(entry => {
    const from = entry.querySelector('[id^="work-from"]').value;
    const to = entry.querySelector('[id^="work-to"]').value;
    if (!from && !to) return;
    const start = monthIndex(from), end = monthIndex(to);
    if (start === null || end === null || end < start || end > new Date().getFullYear() * 12 + new Date().getMonth()) {
      invalid = true;
      return;
    }
    ranges.push([start, end]);
  });
  let total = 0, lastEnd = -Infinity;
  ranges.sort((a, b) => a[0] - b[0]).forEach(([start, end]) => {
    total += Math.max(0, end - Math.max(start, lastEnd));
    lastEnd = Math.max(lastEnd, end);
  });
  document.getElementById('years').value = ranges.length && !invalid ? Math.floor(total / 12) : '';
  document.getElementById('months').value = ranges.length && !invalid ? total % 12 : '';
}
document.getElementById('work')?.addEventListener('input', updateExperience);

const dob = document.getElementById('dob');
if (dob) {
  dob.addEventListener('input', () => {
    const parsed = previewSession.parseDob(dob.value);
    document.getElementById('age').value = parsed ? parsed.age : '';
  });
  try { dob.value = diary ? '' : previewSession.readDob(); dob.dispatchEvent(new Event('input')); }
  catch { announce('Could not read date of birth: browser session storage is unavailable'); }
}
window.addEventListener('preview-dob-changed', () => {
  if (diary || !dob) return;
  try { dob.value = previewSession.readDob(); dob.dispatchEvent(new Event('input')); }
  catch { announce('Could not read date of birth: browser session storage is unavailable'); }
});
const repeatGroups = ['employment-entry', 'address-entry'];
function controlKey(control) {
  if (control.id) return control.id;
  const label = control.getAttribute('aria-label');
  return label ? `aria:${label}` : null;
}
function personalControls() {
  return [...document.querySelectorAll('.sections input, .sections select')].filter(control =>
    !control.closest('#cards, .employment-entry, .address-entry') &&
    !control.matches('[data-calculated], [data-never-edit], input[type=radio]') && controlKey(control));
}
const readControl = control => control.type === 'checkbox' ? control.checked : control.value;
function writeControl(control, value) {
  if (control.type === 'checkbox') control.checked = value === true;
  else if (typeof value === 'string') control.value = value;
}
// Personal details, Education & career and Bank & cards share one saved record,
// so each page keeps the other pages' fields and only replaces its own.
function savedPersonal() {
  const saved = diary?.getRecords().personal;
  return saved && typeof saved === 'object' && saved.version === 1 ? saved : {};
}
function collectPersonal(logWeight = false) {
  const saved = savedPersonal();
  const fields = saved.fields && typeof saved.fields === 'object' ? { ...saved.fields } : {};
  personalControls().forEach(control => { fields[controlKey(control)] = readControl(control); });
  const groups = saved.groups && typeof saved.groups === 'object' ? { ...saved.groups } : {};
  repeatGroups.filter(group => document.querySelector(`[data-repeat="${group}"]`)).forEach(group => {
    groups[group] = [...document.querySelectorAll(`.${group}`)].map(entry => [...entry.querySelectorAll('input, select')].map(readControl));
  });
  return { ...saved, version: 1, fields, groups, weightLog: logWeight ? nextWeightLog() : weightLog };
}

let weightLog = [];
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
function cleanWeightLog(value) {
  return (Array.isArray(value) ? value : [])
    .filter(item => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number(item.kg) > 0 && Number(item.kg) < 500)
    .map(item => ({ date: item.date, kg: Number(item.kg) }))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(-500);
}
function nextWeightLog() {
  const field = document.getElementById('weight');
  const kg = Number(field?.value.trim());
  if (!field || !field.value.trim() || !(kg > 0)) return weightLog;
  if (weightLog.at(-1)?.kg === kg) return weightLog;
  return [...weightLog.filter(item => item.date !== today()), { date: today(), kg }];
}
function displayDate(iso) {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}
function renderWeight() {
  const box = document.getElementById('weight-history');
  if (!box) return;
  box.hidden = !weightLog.length;
  const list = document.getElementById('weight-log');
  list.replaceChildren(...weightLog.slice().reverse().map(item => {
    const row = document.createElement('li');
    const date = document.createElement('span'); date.textContent = displayDate(item.date);
    const kg = document.createElement('strong'); kg.textContent = `${item.kg} kg`;
    row.append(date, kg);
    return row;
  }));
  const chart = document.getElementById('weight-chart');
  chart.replaceChildren();
  chart.hidden = weightLog.length < 2;
  if (weightLog.length < 2) return;
  const values = weightLog.map(item => item.kg), min = Math.min(...values), max = Math.max(...values);
  const points = values.map((kg, index) => `${(index / (values.length - 1) * 296 + 2).toFixed(1)},${(max === min ? 30 : 56 - (kg - min) / (max - min) * 52).toFixed(1)}`).join(' ');
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  line.setAttribute('points', points);
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', '#2f8a68');
  line.setAttribute('stroke-width', '2');
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  chart.append(line);
}

// City/state come from the PIN code and branch from the IFSC code. Only the
// PIN or IFSC is sent to the public lookup service, never other details.
const lookups = new WeakMap();
async function lookup(control, url, apply) {
  const token = {};
  lookups.set(control, token);
  try {
    const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    const data = response.ok ? await response.json() : null;
    if (lookups.get(control) === token && !apply(data)) announce('Could not find that code. Check it and try again.');
  } catch {
    if (lookups.get(control) === token) announce('Lookup is unavailable right now. Try again later.');
  }
}
document.addEventListener('input', event => {
  const control = event.target;
  if (!(control instanceof HTMLInputElement)) return;
  if (control.matches('[data-pin]')) {
    const grid = control.closest('.grid');
    const city = grid.querySelector('[data-auto="city"]'), state = grid.querySelector('[data-auto="state"]');
    city.value = state.value = '';
    lookups.delete(control);
    const pin = control.value.trim();
    if (!/^[1-9]\d{5}$/.test(pin)) return;
    lookup(control, `https://api.postalpincode.in/pincode/${pin}`, data => {
      const office = data?.[0]?.Status === 'Success' ? data[0].PostOffice?.[0] : null;
      if (!office || control.value.trim() !== pin) return false;
      city.value = String(office.District || '');
      state.value = String(office.State || '');
      return true;
    });
  } else if (control.matches('[data-ifsc]')) {
    const branch = control.closest('.grid').querySelector('[data-auto="branch"]');
    const bank = control.closest('.grid').querySelector('[id^="bank-name"]');
    branch.value = '';
    lookups.delete(control);
    const code = control.value.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) return;
    lookup(control, `https://ifsc.razorpay.com/${code}`, data => {
      if (!data?.BRANCH || control.value.trim().toUpperCase() !== code) return false;
      branch.value = String(data.BRANCH);
      if (bank && !bank.value.trim() && data.BANK) bank.value = String(data.BANK);
      return true;
    });
  }
});
function restorePersonal(saved) {
  if (!saved || typeof saved !== 'object' || saved.version !== 1) return;
  const fields = saved.fields && typeof saved.fields === 'object' ? saved.fields : {};
  personalControls().forEach(control => { if (Object.hasOwn(fields, controlKey(control))) writeControl(control, fields[controlKey(control)]); });
  weightLog = cleanWeightLog(saved.weightLog);
  renderWeight();
  repeatGroups.forEach(group => {
    const button = document.querySelector(`[data-repeat="${group}"]`);
    if (!button) return;
    const entries = Array.isArray(saved.groups?.[group]) ? saved.groups[group].slice(0, 50) : [];
    while (document.querySelectorAll(`.${group}`).length < entries.length) repeatEntry(button);
    document.querySelectorAll(`.${group}`).forEach((entry, index) => {
      const values = Array.isArray(entries[index]) ? entries[index] : [];
      entry.querySelectorAll('input, select').forEach((control, position) => writeControl(control, values[position]));
    });
  });
  dob?.dispatchEvent(new Event('input'));
  updateSpouse();
  updateExperience();
}
if (diary) {
  try { restorePersonal(diary.getRecords().personal); }
  catch (error) { announce(error.message || 'Saved personal details could not be loaded.'); }
}
document.querySelectorAll('.jump a').forEach(link => {
  link.addEventListener('click', () => {
    const section = document.querySelector(link.getAttribute('href'));
    if (section) section.open = true;
  });
});

