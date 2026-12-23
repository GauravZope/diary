import { googleClientId } from './app-config.mjs';
import { GoogleIdentity } from './google-identity.mjs';
import { DriveSnapshots } from './drive-snapshots.mjs';
import { generateRecoveryPhrase, previousMonth, summarizeDashboard, VaultSync } from './assets/diary-core.js';
import { netWorthPoint, upsertHistory } from './networth-history.mjs';
import { authenticatePasskey, createPasskey, encodeCredentialId, passkeysAvailable } from './passkey.mjs';

const signIn = document.getElementById('sign-in');
const connect = document.getElementById('connect');
const signOut = document.getElementById('sign-out');
const status = document.getElementById('status');
const createSection = document.getElementById('create-section');
const unlockSection = document.getElementById('unlock-section');
const vaultReady = document.getElementById('vault-ready');
const generate = document.getElementById('generate');
const confirmation = document.getElementById('confirmation');
const phraseDisplay = document.getElementById('phrase');
const confirmPhrase = document.getElementById('confirm-phrase');
const unlockPhrase = document.getElementById('unlock-phrase');
const createButton = document.getElementById('create-vault');
const unlockButton = document.getElementById('unlock-vault');
const restoreButton = document.getElementById('restore-vault');
const restoreFile = document.getElementById('restore-file');
const restorePhrase = document.getElementById('restore-phrase');
const lockButton = document.getElementById('lock-vault');
const unlockPasskey = document.getElementById('unlock-passkey');
const addPasskeyButton = document.getElementById('add-passkey');
const passkeyStatus = document.getElementById('passkey-status');
const openDiary = document.getElementById('open-diary');
const workspace = document.getElementById('workspace');
const workspaceLock = document.getElementById('workspace-lock');
const reauthorize = document.getElementById('reauthorize');
const exportButton = document.getElementById('export-vault');
const workspaceExport = document.getElementById('workspace-export');
const exportDialog = document.getElementById('export-dialog');
const exportPhrase = document.getElementById('export-phrase');
const exportStatus = document.getElementById('export-status');
const downloadBackup = document.getElementById('download-backup');
const cancelExport = document.getElementById('cancel-export');
const frame = document.getElementById('diary-frame');
const openSecurity = document.getElementById('open-security');
const workspaceSecurity = document.getElementById('workspace-security');
const securityDialog = document.getElementById('security-dialog');
const securityPasskeys = document.getElementById('security-passkeys');
const securityStatus = document.getElementById('security-status');
const removePhrase = document.getElementById('remove-phrase');
const removePasskeysButton = document.getElementById('remove-passkeys');
const newPhraseButton = document.getElementById('new-phrase');
const newPhraseConfirmation = document.getElementById('new-phrase-confirmation');
const newPhraseDisplay = document.getElementById('new-phrase-display');
const confirmNewPhrase = document.getElementById('confirm-new-phrase');
const changePhraseButton = document.getElementById('change-phrase');
const closeSecurity = document.getElementById('close-security');
const unlockDelete = document.getElementById('unlock-delete');
const securityDelete = document.getElementById('security-delete');
const deleteDialog = document.getElementById('delete-dialog');
const deleteConfirm = document.getElementById('delete-confirm');
const deleteStatus = document.getElementById('delete-status');
const deleteButton = document.getElementById('delete-diary');
const closeDelete = document.getElementById('close-delete');
const loginPage = document.querySelector('.page');
let identity;
let generation = 0;
let drive = null;
let vault = null;
let generatedPhrase = '';
let replacementPhrase = '';
let creationUncertain = false;
let saving = false;
const backupSizeLimit = 10 * 1024 * 1024;

function showStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle('error', error);
}

function stage(name) {
  createSection.hidden = name !== 'create';
  unlockSection.hidden = name !== 'unlock';
  vaultReady.hidden = name !== 'ready';
}

function clearPhrase() {
  generatedPhrase = '';
  phraseDisplay.textContent = '';
  confirmPhrase.value = '';
  unlockPhrase.value = '';
  restorePhrase.value = '';
  restoreFile.value = '';
  exportPhrase.value = '';
  confirmation.hidden = true;
  replacementPhrase = '';
  newPhraseDisplay.textContent = '';
  confirmNewPhrase.value = '';
  removePhrase.value = '';
  newPhraseConfirmation.hidden = true;
}

function setBusy(busy) {
  signOut.disabled = busy;
  connect.disabled = busy;
  createButton.disabled = busy || creationUncertain;
  unlockButton.disabled = busy;
  generate.disabled = busy || creationUncertain;
  lockButton.disabled = busy;
  openDiary.disabled = busy;
  restoreButton.disabled = busy || creationUncertain;
  exportButton.disabled = busy;
  openSecurity.disabled = busy;
  unlockDelete.disabled = busy;
  unlockPasskey.disabled = busy || !passkeysAvailable();
  addPasskeyButton.disabled = busy || !passkeysAvailable();
}

function showPasskeys() {
  if (!vault) return;
  const count = vault.passkeyCount();
  passkeyStatus.textContent = !passkeysAvailable()
    ? 'Passkeys are not available in this browser. Keep using your recovery phrase.'
    : count ? `${count} passkey${count === 1 ? '' : 's'} can unlock this diary. Your recovery phrase still works.` : 'No passkey yet. Add one on this device for faster unlocking.';
  securityPasskeys.textContent = `${count} passkey${count === 1 ? '' : 's'} can currently unlock this diary.` +
    (vault.staleSnapshots ? ` ${vault.staleSnapshots} older snapshot${vault.staleSnapshots === 1 ? ' is' : 's are'} still waiting to be deleted; this is retried when you next unlock.` : '');
}

function cleanupMessage() {
  return vault?.staleSnapshots ? ` ${vault.staleSnapshots} older snapshot${vault.staleSnapshots === 1 ? '' : 's'} could not be deleted yet and will be retried when you next unlock; they can no longer unlock the diary.` : '';
}

function unlocked(result, message) {
  vault = result;
  clearPhrase();
  stage('ready');
  connect.hidden = true;
  showPasskeys();
  showStatus(message + cleanupMessage());
}

function lockVault() {
  if (securityDialog.open) securityDialog.close();
  if (deleteDialog.open && !saving) deleteDialog.close();
  if (vault) vault.lock();
  vault = null;
  delete window.financialDiary;
  frame.src = 'about:blank';
  workspace.hidden = true;
  loginPage.hidden = false;
  clearPhrase();
}

function configure() {
  if (!googleClientId.endsWith('.apps.googleusercontent.com')) {
    showStatus('Google sign-in is not configured. Add your public OAuth web client ID to app-config.mjs.', true);
    return;
  }
  if (!['https:', 'http:'].includes(location.protocol) || (location.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(location.hostname))) {
    showStatus('Use an authorised HTTPS origin, or localhost for development.', true);
    return;
  }
  showStatus('Loading Google Identity Services…');
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.onload = () => {
    if (!window.google?.accounts?.oauth2) {
      showStatus('Google Identity Services is unavailable.', true);
      return;
    }
    identity = new GoogleIdentity(googleClientId, window.google);
    signIn.disabled = false;
    showStatus('Ready to sign in. This is an experimental test diary; use fictional data only.');
  };
  script.onerror = () => showStatus('Google Identity Services could not be loaded. Check your connection and try again.', true);
  document.head.append(script);
}

signIn.addEventListener('click', async () => {
  const current = generation;
  signIn.disabled = true;
  try {
    const user = await identity.signIn();
    if (current !== generation) return;
    signIn.hidden = true;
    connect.hidden = false;
    signOut.hidden = false;
    showStatus(`Signed in as ${user.name || user.email || 'your Google account'}. Connect Drive separately to check access.`);
  } catch (error) {
    if (current === generation) showStatus(error.message || 'Google sign-in failed.', true);
  } finally { signIn.disabled = false; }
});

connect.addEventListener('click', async () => {
  const current = generation;
  connect.disabled = true;
  try {
    await identity.authorizeDrive();
    const candidate = new DriveSnapshots(() => identity.getDriveToken());
    const snapshots = await candidate.list();
    if (current !== generation) return;
    drive = candidate;
    if (snapshots.length) {
      creationUncertain = false;
      clearPhrase();
      stage('unlock');
      showStatus('Drive connected. Unlock the test vault with its recovery phrase.');
    } else if (creationUncertain) {
      stage('create');
      showStatus('No snapshot is visible yet. Keep your phrase and reconnect later; do not create another vault until the previous attempt is resolved.', true);
    } else {
      stage('create');
      showStatus('Drive connected. No test vault was found.');
    }
    setBusy(false);
  } catch (error) {
    if (current === generation) showStatus(error.message || 'Could not connect Google Drive.', true);
  } finally { connect.disabled = false; }
});

generate.addEventListener('click', () => {
  generatedPhrase = generateRecoveryPhrase();
  phraseDisplay.textContent = generatedPhrase;
  confirmPhrase.value = '';
  confirmation.hidden = false;
});

createButton.addEventListener('click', async () => {
  const normalize = value => value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!generatedPhrase || normalize(confirmPhrase.value) !== generatedPhrase) {
    showStatus('The confirmation does not match the generated phrase.', true);
    return;
  }
  const current = generation;
  setBusy(true);
  try {
    const result = await VaultSync.create(drive, generatedPhrase, { personal: {}, investments: [], loans: [], expenses: [] });
    if (current !== generation) { result.lock(); return; }
    unlocked(result, 'Encrypted test vault created and unlocked.');
  } catch (error) {
    if (current !== generation) return;
    if (error.code === 'uncertain') creationUncertain = true;
    showStatus(error.message || 'Could not create the test vault.', true);
  } finally { setBusy(false); }
});

unlockButton.addEventListener('click', async () => {
  const current = generation;
  setBusy(true);
  try {
    const result = await VaultSync.unlock(drive, unlockPhrase.value);
    if (current !== generation) { result.lock(); return; }
    unlocked(result, 'Test vault unlocked.');
  } catch (error) {
    if (current === generation) showStatus(error.message || 'Could not unlock the test vault.', true);
  } finally { setBusy(false); }
});

restoreButton.addEventListener('click', async () => {
  const file = restoreFile.files[0];
  if (!file || file.size > backupSizeLimit) {
    showStatus('Choose an encrypted backup no larger than 10 MiB.', true);
    return;
  }
  const current = generation;
  setBusy(true);
  try {
    let backup;
    try { backup = JSON.parse(await file.text()); }
    catch { throw new Error('The selected file is not a valid JSON backup.'); }
    const result = await VaultSync.restore(drive, backup, restorePhrase.value);
    if (current !== generation) { result.lock(); return; }
    unlocked(result, 'Encrypted test backup restored and unlocked.');
  } catch (error) {
    if (current !== generation) return;
    if (error.code === 'uncertain') creationUncertain = true;
    showStatus(error.message || 'Could not restore the encrypted backup.', true);
  } finally { setBusy(false); }
});

function openExport() {
  if (!vault || saving) return;
  exportPhrase.value = '';
  exportStatus.hidden = true;
  exportDialog.showModal();
}
exportButton.addEventListener('click', openExport);
workspaceExport.addEventListener('click', openExport);
cancelExport.addEventListener('click', () => exportDialog.close());
exportDialog.addEventListener('close', () => {
  exportPhrase.value = '';
  exportStatus.textContent = '';
  exportStatus.hidden = true;
});
exportDialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
downloadBackup.addEventListener('click', async () => {
  if (!vault || saving) return;
  saving = true;
  setBusy(true);
  workspaceLock.disabled = true;
  workspaceExport.disabled = true;
  reauthorize.disabled = true;
  frame.inert = true;
  downloadBackup.disabled = true;
  cancelExport.disabled = true;
  exportStatus.hidden = true;
  try {
    const backup = await vault.exportBackup(exportPhrase.value);
    const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
    if (blob.size > backupSizeLimit) throw new Error('This backup exceeds the 10 MiB restore limit and was not downloaded.');
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = 'my-financial-diary-encrypted-backup.json';
      link.click();
    } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    exportDialog.close();
  } catch (error) {
    exportStatus.textContent = error.message || 'Could not export the encrypted backup.';
    exportStatus.hidden = false;
  } finally {
    saving = false;
    setBusy(false);
    workspaceLock.disabled = false;
    workspaceExport.disabled = false;
    reauthorize.disabled = false;
    frame.inert = false;
    downloadBackup.disabled = false;
    cancelExport.disabled = false;
  }
});

unlockPasskey.addEventListener('click', async () => {
  const current = generation;
  setBusy(true);
  try {
    const result = await VaultSync.unlockWithPasskey(drive, authenticatePasskey);
    if (current !== generation) { result.lock(); return; }
    unlocked(result, 'Diary unlocked with your passkey.');
  } catch (error) {
    if (current === generation) showStatus(error.message || 'Could not unlock with a passkey.', true);
  } finally { setBusy(false); }
});

addPasskeyButton.addEventListener('click', async () => {
  if (!vault || saving) return;
  const current = generation;
  saving = true;
  setBusy(true);
  try {
    const { credentialId, prfSalt, output } = await createPasskey(identity.user || {});
    if (current !== generation || !vault) return;
    if (vault.hasPasskey(encodeCredentialId(credentialId))) throw new Error('This passkey is already registered.');
    await vault.addPasskey(credentialId, prfSalt, output);
    output.fill(0);
    showPasskeys();
    showStatus('Passkey added. You can now unlock with it on this device; keep your recovery phrase as a fallback.');
  } catch (error) {
    if (current === generation) showStatus(error.message || 'Could not add a passkey.', true);
  } finally {
    saving = false;
    setBusy(false);
  }
});

function openSecurityDialog() {
  if (!vault || saving) return;
  replacementPhrase = '';
  newPhraseDisplay.textContent = '';
  confirmNewPhrase.value = '';
  removePhrase.value = '';
  newPhraseConfirmation.hidden = true;
  securityStatus.hidden = true;
  showPasskeys();
  securityDialog.showModal();
}
openSecurity.addEventListener('click', openSecurityDialog);
workspaceSecurity.addEventListener('click', openSecurityDialog);
closeSecurity.addEventListener('click', () => securityDialog.close());
securityDialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
securityDialog.addEventListener('close', () => {
  replacementPhrase = '';
  newPhraseDisplay.textContent = '';
  confirmNewPhrase.value = '';
  removePhrase.value = '';
});

function securityMessage(message, error = false) {
  securityStatus.textContent = message;
  securityStatus.classList.toggle('error', error);
  securityStatus.hidden = false;
}

async function changeKeys(action, success) {
  if (!vault || saving) return;
  saving = true;
  setBusy(true);
  const controls = [removePasskeysButton, newPhraseButton, changePhraseButton, closeSecurity, workspaceLock, workspaceExport, workspaceSecurity, reauthorize];
  controls.forEach(control => { control.disabled = true; });
  frame.inert = true;
  try {
    await action();
    showPasskeys();
    securityMessage(success + cleanupMessage());
    showStatus(success + cleanupMessage());
  } catch (error) {
    securityMessage(error.message || 'The keys could not be changed.', true);
  } finally {
    saving = false;
    setBusy(false);
    controls.forEach(control => { control.disabled = false; });
    frame.inert = false;
  }
}

removePasskeysButton.addEventListener('click', () => changeKeys(async () => {
  await vault.removePasskeys(removePhrase.value);
  removePhrase.value = '';
}, 'All passkeys were removed and the diary was re-encrypted with a new key. Add a passkey again on devices you trust.'));

newPhraseButton.addEventListener('click', () => {
  replacementPhrase = generateRecoveryPhrase();
  newPhraseDisplay.textContent = replacementPhrase;
  confirmNewPhrase.value = '';
  newPhraseConfirmation.hidden = false;
});

changePhraseButton.addEventListener('click', () => {
  const normalize = value => value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!replacementPhrase || normalize(confirmNewPhrase.value) !== replacementPhrase) {
    securityMessage('The confirmation does not match the new phrase.', true);
    return;
  }
  const phrase = replacementPhrase;
  changeKeys(async () => {
    await vault.changeRecoveryPhrase(phrase);
    replacementPhrase = '';
    newPhraseDisplay.textContent = '';
    confirmNewPhrase.value = '';
    newPhraseConfirmation.hidden = true;
  }, 'Recovery phrase changed. Only the new phrase unlocks the diary now; passkeys were removed. Export a new backup and destroy older ones.');
});

function openDeleteDialog() {
  if (!drive || saving) return;
  if (securityDialog.open) securityDialog.close();
  deleteConfirm.value = '';
  deleteStatus.hidden = true;
  deleteDialog.showModal();
  deleteConfirm.focus();
}
unlockDelete.addEventListener('click', openDeleteDialog);
securityDelete.addEventListener('click', openDeleteDialog);
closeDelete.addEventListener('click', () => deleteDialog.close());
deleteDialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });

deleteButton.addEventListener('click', async () => {
  if (!drive || saving) return;
  if (deleteConfirm.value.trim() !== 'DELETE') {
    deleteStatus.textContent = 'Type DELETE in capital letters to confirm.';
    deleteStatus.hidden = false;
    return;
  }
  const current = generation;
  saving = true;
  setBusy(true);
  [deleteButton, closeDelete, workspaceLock, workspaceExport, workspaceSecurity, reauthorize].forEach(control => { control.disabled = true; });
  frame.inert = true;
  try {
    await VaultSync.deleteDiary(drive);
    if (current !== generation) return;
    saving = false;
    deleteDialog.close();
    lockVault();
    creationUncertain = false;
    stage('create');
    showStatus('Your diary was deleted from Google Drive. Exported backups and device passkeys are not affected; remove them separately. You can create a new diary or restore a backup.');
  } catch (error) {
    deleteStatus.textContent = error.message || 'The diary could not be deleted. Try again.';
    deleteStatus.hidden = false;
  } finally {
    saving = false;
    setBusy(false);
    [deleteButton, closeDelete, workspaceLock, workspaceExport, workspaceSecurity, reauthorize].forEach(control => { control.disabled = false; });
    frame.inert = false;
  }
});

lockButton.addEventListener('click', () => {
  lockVault();
  stage('unlock');
  connect.hidden = false;
  showStatus('Test vault locked. Reconnect Drive if authorization has expired.');
});

openDiary.addEventListener('click', () => {
  if (!vault) { showStatus('Unlock the test vault first.', true); return; }
  async function saveSection(section, entries) {
    if (!vault) throw new Error('The diary is locked.');
    if (saving) throw new Error('A save is already in progress.');
    const objectSection = section === 'personal' || section === 'retirement';
    if (objectSection ? !entries || typeof entries !== 'object' || Array.isArray(entries) : !Array.isArray(entries)) {
      throw new TypeError(objectSection ? 'This section must be an object.' : 'Records must be a list.');
    }
    if (section === 'retirement' && !(Number.isSafeInteger(entries.corpusPaise) && entries.corpusPaise > 0 && /^\d{4}-\d{2}-\d{2}$/.test(entries.savedOn))) {
      throw new TypeError('The retirement plan is incomplete.');
    }
    const records = vault.getRecords();
    records[section] = structuredClone(entries);
    records.history = upsertHistory(records.history, netWorthPoint(records));
    saving = true;
    workspaceSecurity.disabled = true;
    workspaceLock.disabled = true;
    workspaceExport.disabled = true;
    reauthorize.disabled = true;
    frame.inert = true;
    frame.setAttribute('aria-busy', 'true');
    try { await vault.save(records); }
    finally {
      saving = false;
      workspaceSecurity.disabled = false;
      workspaceLock.disabled = false;
      workspaceExport.disabled = false;
      reauthorize.disabled = false;
      frame.inert = false;
      frame.removeAttribute('aria-busy');
    }
  }
  window.financialDiary = Object.freeze({
    getRecords: () => vault.getRecords(),
    getPreviousMonthExpenses: () => {
      const { expenses } = vault.getRecords();
      const month = previousMonth();
      const { monthlyExpenses } = summarizeDashboard({ investments: [], loans: [], expenses }, month);
      return { month, paise: monthlyExpenses, count: expenses.filter(entry => entry.date.startsWith(`${month}-`)).length };
    },
    getUser: () => ({ name: identity.user.name, email: identity.user.email }),
    lock: () => {
      if (saving) throw new Error('Wait for the current save to finish.');
      lockButton.click();
    },
    signOut: () => {
      if (saving) throw new Error('Wait for the current save to finish.');
      signOut.click();
    },
    saveExpenses: expenses => saveSection('expenses', expenses),
    saveInvestments: investments => saveSection('investments', investments),
    saveLoans: loans => saveSection('loans', loans),
    savePersonal: personal => saveSection('personal', personal),
    saveRetirement: plan => saveSection('retirement', plan)
  });
  loginPage.hidden = true;
  workspace.hidden = false;
  frame.src = 'dashboard-preview.html';
});

workspaceLock.addEventListener('click', () => lockButton.click());
reauthorize.addEventListener('click', async () => {
  reauthorize.disabled = true;
  try { await identity.authorizeDrive(); }
  catch (error) { window.alert(error.message || 'Could not reconnect Drive.'); }
  finally { reauthorize.disabled = false; }
});
window.addEventListener('beforeunload', event => {
  if (saving) { event.preventDefault(); event.returnValue = ''; }
});

signOut.addEventListener('click', () => {
  generation++;
  lockVault();
  identity.signOut();
  drive = null;
  creationUncertain = false;
  stage('none');
  signIn.hidden = false;
  connect.hidden = true;
  signOut.hidden = true;
  showStatus('Signed out of this application. Your Google browser session remains signed in.');
});

if (document.readyState === 'complete') configure();
else window.addEventListener('load', configure, { once: true });
