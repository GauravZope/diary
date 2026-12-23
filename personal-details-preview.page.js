let diary = null;
if (window.parent !== window) try {
  if (window.parent.location.origin === location.origin) diary = window.parent.financialDiary || null;
} catch (error) { if (error.name !== 'SecurityError') throw error; }
if (diary) {
  const notice = document.querySelector('main > .notice');
  notice.replaceChildren('Experimental test diary. Personal details are encrypted and saved to Drive when you choose Done in any section; payment cards are not stored. Use fictional information only. Copying places data on your device’s clipboard. ', notice.querySelector('.copy-styles'));
  document.querySelector('.preview-tag').textContent = '✦ Test diary';
  document.querySelector('.foot').textContent = 'Experimental test diary · Saved details are encrypted in your Drive application-data folder.';
  document.getElementById('cards').hidden = true;
  document.querySelector('a[href="#cards"]').hidden = true;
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

const styles = { overlap: '⧉', clipboard: '📋', text: 'Copy' };
function updateCopyStyle() {
  const style = document.getElementById('copy-style').value;
  document.querySelectorAll('.copy').forEach(button => {
    button.textContent = styles[style];
    button.classList.toggle('text-style', style === 'text');
  });
}
document.getElementById('copy-style').addEventListener('change', updateCopyStyle);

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
  updateCopyStyle();
}

function setEditing(section, editing) {
  section.dataset.editing = String(editing);
  section.querySelectorAll('.content input, .content select').forEach(control => {
    if (control.matches('[data-never-edit]')) { control.disabled = true; return; }
    if (control.matches('[data-calculated]')) { control.readOnly = true; return; }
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
      try { await diary.savePersonal(collectPersonal()); }
      catch (error) { announce(error.message || 'Personal details could not be saved.'); return; }
      finally { savingPersonal = false; section.inert = false; }
    }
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
function updateSpouse() { document.getElementById('spouse-field').hidden = marital.value !== 'Married'; }
marital.addEventListener('change', updateSpouse);
updateSpouse();

document.getElementById('cards').addEventListener('change', event => {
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
document.getElementById('work').addEventListener('input', updateExperience);

const dob = document.getElementById('dob');
dob.addEventListener('input', () => {
  const parsed = previewSession.parseDob(dob.value);
  document.getElementById('age').value = parsed ? parsed.age : '';
});
try { dob.value = diary ? '' : previewSession.readDob(); dob.dispatchEvent(new Event('input')); }
catch { announce('Could not read date of birth: browser session storage is unavailable'); }
window.addEventListener('preview-dob-changed', () => {
  if (diary) return;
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
function collectPersonal() {
  const fields = {};
  personalControls().forEach(control => { fields[controlKey(control)] = readControl(control); });
  const groups = Object.fromEntries(repeatGroups.map(group => [group,
    [...document.querySelectorAll(`.${group}`)].map(entry => [...entry.querySelectorAll('input, select')].map(readControl))]));
  return { version: 1, fields, groups };
}
function restorePersonal(saved) {
  if (!saved || typeof saved !== 'object' || saved.version !== 1) return;
  const fields = saved.fields && typeof saved.fields === 'object' ? saved.fields : {};
  personalControls().forEach(control => { if (Object.hasOwn(fields, controlKey(control))) writeControl(control, fields[controlKey(control)]); });
  repeatGroups.forEach(group => {
    const entries = Array.isArray(saved.groups?.[group]) ? saved.groups[group].slice(0, 50) : [];
    const button = document.querySelector(`[data-repeat="${group}"]`);
    while (document.querySelectorAll(`.${group}`).length < entries.length) repeatEntry(button);
    document.querySelectorAll(`.${group}`).forEach((entry, index) => {
      const values = Array.isArray(entries[index]) ? entries[index] : [];
      entry.querySelectorAll('input, select').forEach((control, position) => writeControl(control, values[position]));
    });
  });
  dob.dispatchEvent(new Event('input'));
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

