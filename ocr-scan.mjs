import { extractFields } from './ocr-extract.mjs';

const base = new URL('assets/ocr/', location.href).href;
const labels = { aadhaar: 'Aadhaar card', bank: 'cheque or bank statement' };
const dialog = document.createElement('dialog');
dialog.className = 'ocr-dialog';
dialog.setAttribute('aria-labelledby', 'ocr-live-title');
dialog.innerHTML = `
  <div class="dialog-bar"><span id="ocr-live-title">Scan document</span><button class="close-dialog" type="button" aria-label="Close document scan">×</button></div>
  <div class="ocr-live">
    <p class="ocr-note">Text is read <b>on this device</b>; the image is never uploaded or saved. The first scan downloads about 7 MB of OCR files from this site. English text only; always check the results.</p>
    <label class="ocr-pick">Choose a photo or image<input type="file" accept="image/png,image/jpeg,image/webp,image/bmp"></label>
    <p class="ocr-status" role="status" aria-live="polite"></p>
    <progress max="1" value="0" hidden></progress>
    <fieldset class="ocr-results" hidden><legend>Select the values to fill in</legend><div class="ocr-list"></div></fieldset>
    <details class="ocr-raw" hidden><summary>Recognised text</summary><pre></pre></details>
    <div class="ocr-actions"><button type="button" class="ocr-apply" hidden>Fill selected fields</button></div>
  </div>`;
document.body.append(dialog);
const style = document.createElement('style');
style.textContent = '.ocr-live{padding:18px;display:grid;gap:12px;font-size:13px;color:#304a3d}.ocr-note{margin:0;line-height:1.6;background:#f3f8f1;padding:10px 12px;border-radius:9px}.ocr-pick{display:grid;gap:6px;font-weight:700}.ocr-status{margin:0;min-height:1.4em}.ocr-live progress{width:100%}.ocr-results{border:1px solid #e3ece5;border-radius:10px;padding:10px 12px}.ocr-list label{display:flex;gap:8px;align-items:center;padding:5px 0}.ocr-list b{min-width:140px}.ocr-raw pre{white-space:pre-wrap;max-height:180px;overflow:auto;font-size:11px;background:#f7faf7;padding:8px;border-radius:8px}.ocr-apply{justify-self:start;border:0;border-radius:9px;background:#236d53;color:#fff;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer}';
document.head.append(style);
const $ = selector => dialog.querySelector(selector);
const input = $('input[type=file]'), status = $('.ocr-status'), progress = $('progress');
const results = $('.ocr-results'), list = $('.ocr-list'), raw = $('.ocr-raw'), apply = $('.ocr-apply');
let kind = null, found = [], running = false, tesseract = null;

function reset() {
  input.value = '';
  status.textContent = '';
  progress.hidden = true;
  results.hidden = true;
  raw.hidden = true;
  raw.querySelector('pre').textContent = '';
  list.replaceChildren();
  apply.hidden = true;
  found = [];
}

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  tesseract ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${base}tesseract.min.js`;
    script.onload = () => resolve(window.Tesseract);
    script.onerror = () => { tesseract = null; reject(new Error('The OCR files could not be loaded. Check your connection and try again.')); };
    document.head.append(script);
  });
  return tesseract;
}

async function recognise(file) {
  const Tesseract = await loadTesseract();
  const worker = await Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`, corePath: base, langPath: base, gzip: true, workerBlobURL: false,
    logger: message => {
      if (typeof message.progress !== 'number') return;
      progress.hidden = false;
      progress.value = message.progress;
      status.textContent = message.status === 'recognizing text' ? 'Reading text…' : 'Preparing OCR…';
    }
  });
  try { return (await worker.recognize(file)).data.text; }
  finally { await worker.terminate(); }
}

input.addEventListener('change', async () => {
  const file = input.files[0];
  if (!file || running) return;
  if (!/^image\/(png|jpeg|webp|bmp)$/.test(file.type)) { status.textContent = 'Choose a PNG, JPEG, WebP or BMP image. PDFs are not supported.'; return; }
  if (file.size > 15 * 1024 * 1024) { status.textContent = 'Choose an image smaller than 15 MB.'; return; }
  running = true;
  input.disabled = true;
  results.hidden = true;
  apply.hidden = true;
  status.textContent = 'Loading OCR…';
  try {
    const text = await recognise(file);
    found = extractFields(text, kind);
    raw.querySelector('pre').textContent = text.trim() || '(no text found)';
    raw.hidden = false;
    list.replaceChildren(...found.map((field, index) => {
      const label = document.createElement('label'), box = document.createElement('input'), name = document.createElement('b');
      box.type = 'checkbox';
      box.checked = true;
      box.dataset.index = index;
      name.textContent = field.label;
      label.append(box, name, field.value);
      return label;
    }));
    results.hidden = !found.length;
    apply.hidden = !found.length;
    status.textContent = found.length ? 'Check each value against the document before filling it in.' : 'No recognisable values were found. Try a sharper, well-lit, straight photo.';
  } catch (error) {
    status.textContent = error.message || 'The image could not be read.';
  } finally {
    running = false;
    input.disabled = false;
    input.value = '';
    progress.hidden = true;
  }
});

apply.addEventListener('click', () => {
  const chosen = [...list.querySelectorAll('input:checked')].map(box => found[Number(box.dataset.index)]);
  for (const field of chosen) {
    const control = document.getElementById(field.id);
    if (!control) continue;
    if (control.tagName === 'SELECT') {
      const option = [...control.options].find(item => item.text === field.value);
      if (!option) continue;
      control.value = option.value;
    } else control.value = field.value;
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  }
  dialog.close();
  const message = chosen.length ? `Filled ${chosen.length} field${chosen.length === 1 ? '' : 's'}. Review them, then press Done to save.` : 'Nothing was filled in.';
  if (typeof window.announce === 'function') window.announce(message);
});

$('.close-dialog').addEventListener('click', () => { if (!running) dialog.close(); });
dialog.addEventListener('cancel', event => { if (running) event.preventDefault(); });
dialog.addEventListener('close', reset);

document.querySelectorAll('.section[data-ocr="aadhaar"] .scan-section, .section[data-ocr="bank"] .scan-section').forEach(old => {
  const button = old.cloneNode(true);
  const section = old.closest('.section');
  button.setAttribute('aria-label', `Scan ${labels[section.dataset.ocr]}`);
  button.addEventListener('click', () => {
    kind = section.dataset.ocr;
    reset();
    $('#ocr-live-title').textContent = `Scan ${labels[kind]}`;
    dialog.showModal();
  });
  old.replaceWith(button);
});
