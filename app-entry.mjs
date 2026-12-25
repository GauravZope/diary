import { googleClientId } from './app-config.mjs';
import { GoogleIdentity } from './google-identity.mjs';
import { DriveSnapshots } from './drive-snapshots.mjs';
import { CardVaultSession, generateRecoveryPhrase, previousMonth, summarizeDashboard, VaultSync } from './assets/diary-core.js';
import { netWorthPoint, upsertHistory } from './networth-history.mjs';
import { authenticatePasskey, createPasskey, encodeCredentialId, passkeysAvailable } from './passkey.mjs';

const $ = id => document.getElementById(id);
const signIn = $('sign-in');
const loginStatus = $('login-status');
const loginPage = document.querySelector('.page');
const workspace = $('workspace');
const frame = $('diary-frame');
const accessDialog = $('access-dialog');
const accessIntro = $('access-intro');
const stepDrive = $('step-drive');
const stepUnlock = $('step-unlock');
const driveState = $('drive-state');
const unlockState = $('unlock-state');
const unlockWaiting = $('unlock-waiting');
const connect = $('connect');
const closeAccess = $('close-access');
const status = $('status');
const createSection = $('create-section');
const unlockSection = $('unlock-section');
const generate = $('generate');
const confirmation = $('confirmation');
const phraseDisplay = $('phrase');
const confirmPhrase = $('confirm-phrase');
const unlockPhrase = $('unlock-phrase');
const createButton = $('create-vault');
const unlockButton = $('unlock-vault');
const restoreButton = $('restore-vault');
const restoreFile = $('restore-file');
const restorePhrase = $('restore-phrase');
const unlockPasskey = $('unlock-passkey');
const addPasskeyButton = $('add-passkey');
const passkeyStatus = $('passkey-status');
const exportDialog = $('export-dialog');
const exportPhrase = $('export-phrase');
const exportStatus = $('export-status');
const downloadBackup = $('download-backup');
const cancelExport = $('cancel-export');
const securityDialog = $('security-dialog');
const securityPasskeys = $('security-passkeys');
const securityStatus = $('security-status');
const securityPhrase = $('security-phrase');
const removePasskeysButton = $('remove-passkeys');
const newPhraseButton = $('new-phrase');
const newPhraseConfirmation = $('new-phrase-confirmation');
const newPhraseDisplay = $('new-phrase-display');
const confirmNewPhrase = $('confirm-new-phrase');
const changePhraseButton = $('change-phrase');
const vaultPasswordRow = $('vault-password-row');
const securityVaultPassword = $('security-vault-password');
const closeSecurity = $('close-security');
const unlockDelete = $('unlock-delete');
const securityDelete = $('security-delete');
const deleteDialog = $('delete-dialog');
const deleteConfirm = $('delete-confirm');
const deleteStatus = $('delete-status');
const deleteButton = $('delete-diary');
const closeDelete = $('close-delete');
let identity;
let generation = 0;
let drive = null;
let vaultExists = null;
let vault = null;
let cardVault = null;
let generatedPhrase = '';
let replacementPhrase = '';
let creationUncertain = false;
let saving = false;
let busy = false;
let amountsVisible = false;
let revealAfterUnlock = false;
let message = { text: '', error: false };
let listener = null;
const backupSizeLimit = 10 * 1024 * 1024;
const defaultIntro = 'Amounts stay hidden until Google Drive access is granted and your diary is unlocked.';

function shellState() {
  return {
    user: identity?.user ? { name: identity.user.name || '', email: identity.user.email || '' } : null,
    drive: Boolean(drive),
    driveExpired: Boolean(drive) && !identity.hasDrive(),
    vaultExists,
    unlocked: Boolean(vault),
    amountsVisible: Boolean(vault) && amountsVisible,
    busy: busy || saving,
    message: message.text,
    error: message.error
  };
}

function notify() {
  if (!listener) return;
  if (listener.win !== frame.contentWindow) { listener = null; return; }
  try { listener.fn(shellState()); }
  catch { listener = null; }
}

function showStatus(text, error = false) {
  message = { text, error };
  status.textContent = text;
  status.classList.toggle('error', error);
  status.hidden = !text;
  notify();
}

function stage(name) {
  createSection.hidden = name !== 'create';
  unlockSection.hidden = name !== 'unlock';
  unlockWaiting.hidden = Boolean(drive);
  connect.hidden = Boolean(drive);
  stepDrive.classList.toggle('done', Boolean(drive));
  stepUnlock.classList.toggle('done', Boolean(vault));
  driveState.textContent = drive ? '✓ Granted' : 'Not granted';
  unlockState.textContent = vault ? '✓ Unlocked' : !drive ? 'Waiting for step 1' : vaultExists ? 'Locked' : 'No diary yet';
}

function vaultStage() {
  stage(!drive ? 'none' : vaultExists ? 'unlock' : 'create');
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
  securityPhrase.value = '';
  newPhraseConfirmation.hidden = true;
}

function setBusy(value) {
  busy = value;
  connect.disabled = value;
  createButton.disabled = value || creationUncertain;
  unlockButton.disabled = value;
  generate.disabled = value || creationUncertain;
  restoreButton.disabled = value || creationUncertain;
  unlockDelete.disabled = value;
  closeAccess.disabled = value;
  unlockPasskey.disabled = value || !passkeysAvailable();
  addPasskeyButton.disabled = value || !passkeysAvailable();
  notify();
}

function setSaving(value) {
  saving = value;
  frame.inert = value;
  if (value) frame.setAttribute('aria-busy', 'true');
  else frame.removeAttribute('aria-busy');
  notify();
}

function showPasskeys() {
  if (!vault) return;
  const count = vault.passkeyCount();
  passkeyStatus.textContent = !passkeysAvailable()
    ? 'Passkeys are not available in this browser. Keep using your recovery phrase.'
    : count ? 'Your recovery phrase still works as a fallback.' : 'No passkey yet. Add one on this device for faster unlocking.';
  securityPasskeys.textContent = `${count} passkey${count === 1 ? '' : 's'} can currently unlock this diary.` +
    (vault.staleSnapshots ? ` ${vault.staleSnapshots} older snapshot${vault.staleSnapshots === 1 ? ' is' : 's are'} still waiting to be deleted; this is retried when you next unlock.` : '');
}

function cleanupMessage() {
  return vault?.staleSnapshots ? ` ${vault.staleSnapshots} older snapshot${vault.staleSnapshots === 1 ? '' : 's'} could not be deleted yet and will be retried when you next unlock; they can no longer unlock the diary.` : '';
}

function reloadScreen() {
  if (workspace.hidden) return;
  listener = null;
  try {
    if (frame.contentWindow.location.origin === location.origin && frame.contentWindow.location.pathname !== 'blank') {
      frame.contentWindow.location.reload();
      return;
    }
  } catch {}
  frame.src = 'dashboard-preview.html';
}

function unlocked(result, text) {
  vault = result;
  vaultExists = true;
  creationUncertain = false;
  clearPhrase();
  exposeDiary();
  amountsVisible = revealAfterUnlock;
  revealAfterUnlock = false;
  stage('none');
  if (accessDialog.open) accessDialog.close();
  showStatus(text + cleanupMessage());
  reloadScreen();
}

function lockVault({ reload = true } = {}) {
  for (const dialog of [securityDialog, exportDialog]) if (dialog.open) dialog.close();
  if (deleteDialog.open && !saving) deleteDialog.close();
  if (cardVault) cardVault.lock('diary');
  cardVault = null;
  if (vault) vault.lock();
  vault = null;
  amountsVisible = false;
  delete window.financialDiary;
  clearPhrase();
  vaultStage();
  if (reload) reloadScreen();
  notify();
}

function openAccess(intro = defaultIntro) {
  if (!identity?.user || saving) return;
  accessIntro.textContent = intro;
  vaultStage();
  status.hidden = !message.text;
  if (!accessDialog.open) accessDialog.showModal();
}

async function connectDrive({ authorize = true } = {}) {
  if (!identity?.user || busy || saving) return;
  const current = generation;
  setBusy(true);
  try {
    if (authorize) await identity.authorizeDrive();
    const candidate = new DriveSnapshots(() => identity.getDriveToken());
    const snapshots = await candidate.list();
    if (current !== generation) return;
    drive = candidate;
    vaultExists = snapshots.length > 0;
    if (vaultExists) {
      creationUncertain = false;
      clearPhrase();
      showStatus('');
    } else if (creationUncertain) {
      showStatus('No snapshot is visible yet. Keep your phrase and reconnect later; do not create another vault until the previous attempt is resolved.', true);
    } else {
      showStatus('Drive access granted. No diary was found yet; create one or restore a backup.');
    }
    vaultStage();
  } catch (error) {
    if (current === generation) showStatus(error.message || 'Could not connect Google Drive.', true);
  } finally { if (current === generation) setBusy(false); }
}

async function reconnectDrive() {
  if (!identity?.user || busy || saving) return;
  setBusy(true);
  try {
    await identity.authorizeDrive();
    showStatus('');
  } catch (error) { showStatus(error.message || 'Could not reconnect Drive.', true); }
  finally { setBusy(false); }
}

function toggleAmounts() {
  if (saving) return;
  if (!vault) {
    revealAfterUnlock = true;
    openAccess(drive
      ? 'To show amounts, unlock your diary with a passkey or your recovery phrase first.'
      : 'To show amounts, first grant Google Drive access, then unlock your diary with a passkey or your recovery phrase.');
    return;
  }
  amountsVisible = !amountsVisible;
  notify();
}

function lockDiary() {
  if (saving) throw new Error('Wait for the current save to finish.');
  lockVault();
  showStatus('Diary locked. Amounts stay hidden until you unlock it again.');
}

function signOutUser() {
  if (saving) throw new Error('Wait for the current save to finish.');
  generation++;
  lockVault({ reload: false });
  for (const dialog of [accessDialog, deleteDialog]) if (dialog.open) dialog.close();
  identity.signOut();
  drive = null;
  vaultExists = null;
  creationUncertain = false;
  revealAfterUnlock = false;
  message = { text: '', error: false };
  status.hidden = true;
  setBusy(false);
  listener = null;
  delete window.diaryShell;
  frame.src = 'about:blank';
  workspace.hidden = true;
  loginPage.hidden = false;
  signIn.hidden = false;
  loginStatus.textContent = 'Signed out of this application. Your Google browser session remains signed in.';
}

function installShell() {
  window.diaryShell = Object.freeze({
    getState: shellState,
    subscribe: (win, fn) => { listener = { win, fn }; },
    toggleAmounts,
    connectDrive,
    openAccess: () => { revealAfterUnlock = false; openAccess(); },
    openSecurity: openSecurityDialog,
    openExport,
    reconnectDrive,
    lock: lockDiary,
    openDelete: openDeleteDialog,
    signOut: signOutUser
  });
}

function configure() {
  const showLogin = (text, error = false) => {
    loginStatus.textContent = text;
    loginStatus.classList.toggle('error', error);
  };
  if (!googleClientId.endsWith('.apps.googleusercontent.com')) {
    showLogin('Google sign-in is not configured. Add your public OAuth web client ID to app-config.mjs.', true);
    return;
  }
  if (!['https:', 'http:'].includes(location.protocol) || (location.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(location.hostname))) {
    showLogin('Use an authorised HTTPS origin, or localhost for development.', true);
    return;
  }
  showLogin('Loading Google Identity Services…');
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.onload = () => {
    if (!window.google?.accounts?.oauth2) {
      showLogin('Google Identity Services is unavailable.', true);
      return;
    }
    // localStorage keeps the Google sign-in across app restarts (Android closes
    // the app in the background). The diary itself always reopens locked.
    let storage = null;
    try { storage = window.localStorage; } catch {}
    try { storage ??= window.sessionStorage; } catch {}
    identity = new GoogleIdentity(googleClientId, window.google, undefined, storage);
    signIn.disabled = false;
    showLogin('Ready to sign in.');
    if (identity.restore()) enterWorkspace(generation, { returning: true });
  };
  script.onerror = () => showLogin('Google Identity Services could not be loaded. Check your connection and try again.', true);
  document.head.append(script);
}

async function enterWorkspace(current, { returning = false } = {}) {
  loginStatus.classList.remove('error');
  loginStatus.textContent = '';
  message = { text: '', error: false };
  installShell();
  vaultStage();
  loginPage.hidden = true;
  workspace.hidden = false;
  frame.src = 'dashboard-preview.html';
  if (identity.hasDrive()) await connectDrive({ authorize: false });
  if (current !== generation) return;
  connect.textContent = returning && !drive ? 'Continue' : 'Grant Drive access';
  openAccess(drive ? 'Unlock your diary to see your amounts.'
    : returning ? `Welcome back${identity.user.name ? `, ${identity.user.name.split(' ')[0]}` : ''}. Tap Continue to reconnect Google Drive and unlock.`
    : 'Grant Google Drive access to open your encrypted diary.');
  if (drive && vaultExists && passkeysAvailable()) unlockPasskey.focus();
}

signIn.addEventListener('click', async () => {
  const current = generation;
  signIn.disabled = true;
  try {
    await identity.signIn();
    if (current !== generation) return;
    await enterWorkspace(current);
  } catch (error) {
    if (current === generation) {
      loginStatus.textContent = error.message || 'Google sign-in failed.';
      loginStatus.classList.add('error');
    }
  } finally { signIn.disabled = false; }
});

for (const [field, button] of [[unlockPhrase, unlockButton], [confirmPhrase, createButton], [restorePhrase, restoreButton], [exportPhrase, downloadBackup]]) {
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (!button.disabled) button.click();
  });
}
setInterval(notify, 30000);

const passkeyHintKey = 'financial-diary-passkey-unlock';
const rememberPasskeyUnlock = value => {
  try { value ? localStorage.setItem(passkeyHintKey, '1') : localStorage.removeItem(passkeyHintKey); } catch {}
};
const prefersPasskeyUnlock = () => {
  try { return localStorage.getItem(passkeyHintKey) === '1'; } catch { return false; }
};

// One tap: reconnect Drive, then go straight to the passkey prompt on devices
// that unlocked with a passkey before.
connect.addEventListener('click', async () => {
  await connectDrive();
  if (drive && vaultExists && !vault && !busy && passkeysAvailable() && prefersPasskeyUnlock()) unlockPasskey.click();
});
closeAccess.addEventListener('click', () => accessDialog.close());
accessDialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
accessDialog.addEventListener('close', () => {
  revealAfterUnlock = false;
  if (!vault) clearPhrase();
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
    unlocked(result, 'Encrypted diary created and unlocked. Add a passkey from Security for faster unlocking.');
  } catch (error) {
    if (current !== generation) return;
    if (error.code === 'uncertain') creationUncertain = true;
    showStatus(error.message || 'Could not create the diary.', true);
  } finally { setBusy(false); }
});

unlockButton.addEventListener('click', async () => {
  const current = generation;
  setBusy(true);
  try {
    const result = await VaultSync.unlock(drive, unlockPhrase.value);
    if (current !== generation) { result.lock(); return; }
    unlocked(result, !result.passkeyCount() && passkeysAvailable() ? 'Tip: add a passkey (fingerprint, face or device PIN) from Security & passkeys to skip the phrase next time.' : '');
  } catch (error) {
    if (current === generation) showStatus(error.message || 'Could not unlock the diary.', true);
  } finally { setBusy(false); }
});

unlockPasskey.addEventListener('click', async () => {
  const current = generation;
  setBusy(true);
  try {
    const result = await VaultSync.unlockWithPasskey(drive, authenticatePasskey);
    if (current !== generation) { result.lock(); return; }
    rememberPasskeyUnlock(true);
    unlocked(result, '');
  } catch (error) {
    if (error.code === 'no-passkey') rememberPasskeyUnlock(false);
    if (current === generation) showStatus(error.message || 'Could not unlock with a passkey.', true);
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
    unlocked(result, 'Backup restored.');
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
cancelExport.addEventListener('click', () => exportDialog.close());
exportDialog.addEventListener('close', () => {
  exportPhrase.value = '';
  exportStatus.textContent = '';
  exportStatus.hidden = true;
});
exportDialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
downloadBackup.addEventListener('click', async () => {
  if (!vault || saving) return;
  setSaving(true);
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
    setSaving(false);
    downloadBackup.disabled = false;
    cancelExport.disabled = false;
  }
});

addPasskeyButton.addEventListener('click', async () => {
  if (!vault || saving) return;
  const current = generation;
  setSaving(true);
  setBusy(true);
  try {
    const ticket = await confirmIdentity();
    if (current !== generation || !vault) return;
    const { credentialId, prfSalt, output } = await createPasskey(identity.user || {});
    if (current !== generation || !vault) return;
    if (vault.hasPasskey(encodeCredentialId(credentialId))) throw new Error('This passkey is already registered.');
    await vault.addPasskey(credentialId, prfSalt, output, ticket);
    output.fill(0);
    securityPhrase.value = '';
    showPasskeys();
    securityMessage('Passkey added. You can now unlock with it on this device; keep your recovery phrase as a fallback.');
  } catch (error) {
    if (current === generation) securityMessage(error.message || 'Could not add a passkey.', true);
  } finally {
    setSaving(false);
    setBusy(false);
  }
});

// Adding a passkey or replacing the phrase must prove more than an unlocked
// screen: the current phrase, or (if left blank) an already registered passkey.
async function confirmIdentity() {
  const phrase = securityPhrase.value;
  if (phrase.trim()) return vault.confirmIdentity({ phrase });
  if (!vault.passkeyCount() || !passkeysAvailable()) throw new Error('Enter your current recovery phrase at the top of this dialog first.');
  return vault.confirmIdentity({ authenticate: authenticatePasskey });
}

function openSecurityDialog() {
  if (!vault || saving) return;
  replacementPhrase = '';
  newPhraseDisplay.textContent = '';
  confirmNewPhrase.value = '';
  securityPhrase.value = '';
  securityVaultPassword.value = '';
  newPhraseConfirmation.hidden = true;
  securityStatus.hidden = true;
  showPasskeys();
  setBusy(busy);
  securityDialog.showModal();
}
closeSecurity.addEventListener('click', () => securityDialog.close());
securityDialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
securityDialog.addEventListener('close', () => {
  replacementPhrase = '';
  newPhraseDisplay.textContent = '';
  confirmNewPhrase.value = '';
  securityPhrase.value = '';
  securityVaultPassword.value = '';
});

function securityMessage(text, error = false) {
  securityStatus.textContent = text;
  securityStatus.classList.toggle('error', error);
  securityStatus.hidden = false;
}

async function changeKeys(action, success) {
  if (!vault || saving) return;
  setSaving(true);
  setBusy(true);
  const controls = [removePasskeysButton, newPhraseButton, changePhraseButton, closeSecurity, securityDelete];
  controls.forEach(control => { control.disabled = true; });
  try {
    await action();
    showPasskeys();
    securityMessage(success + cleanupMessage());
    showStatus(success + cleanupMessage());
  } catch (error) {
    securityMessage(error.message || 'The keys could not be changed.', true);
  } finally {
    setSaving(false);
    setBusy(false);
    controls.forEach(control => { control.disabled = false; });
  }
}

removePasskeysButton.addEventListener('click', () => changeKeys(async () => {
  await vault.removePasskeys(securityPhrase.value, records => cardVault.diaryRotationTransform(records));
  securityPhrase.value = '';
}, 'All passkeys were removed and the diary was re-encrypted with a new key. Add a passkey again on devices you trust.'));

newPhraseButton.addEventListener('click', () => {
  replacementPhrase = generateRecoveryPhrase();
  newPhraseDisplay.textContent = replacementPhrase;
  confirmNewPhrase.value = '';
  newPhraseConfirmation.hidden = false;
  vaultPasswordRow.hidden = !cardVault?.state().exists;
});

changePhraseButton.addEventListener('click', () => {
  const normalize = value => value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!replacementPhrase || normalize(confirmNewPhrase.value) !== replacementPhrase) {
    securityMessage('The confirmation does not match the new phrase.', true);
    return;
  }
  const phrase = replacementPhrase;
  const password = securityVaultPassword.value;
  if (cardVault?.state().exists && !password) {
    securityMessage('Enter your Financial Vault master password to move the vault to the new phrase.', true);
    return;
  }
  changeKeys(async () => {
    const ticket = await confirmIdentity();
    await vault.changeRecoveryPhrase(phrase, records => cardVault.diaryRotationTransform(records, { newPhrase: phrase, password }), ticket);
    securityPhrase.value = '';
    securityVaultPassword.value = '';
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
  setSaving(true);
  setBusy(true);
  [deleteButton, closeDelete].forEach(control => { control.disabled = true; });
  try {
    await VaultSync.deleteDiary(drive);
    if (current !== generation) return;
    saving = false;
    deleteDialog.close();
    vaultExists = false;
    creationUncertain = false;
    lockVault();
    showStatus('Your diary was deleted from Google Drive. Exported backups and device passkeys are not affected; remove them separately. You can create a new diary or restore a backup.');
  } catch (error) {
    deleteStatus.textContent = error.message || 'The diary could not be deleted. Try again.';
    deleteStatus.hidden = false;
  } finally {
    setSaving(false);
    setBusy(false);
    [deleteButton, closeDelete].forEach(control => { control.disabled = false; });
  }
});

function createCardVault() {
  cardVault = new CardVaultSession({
    getVault: () => (vault ? vault.getRecords().cardVault ?? null : null),
    saveVault: async next => {
      if (!vault) throw new Error('The diary is locked.');
      if (saving) throw new Error('A save is already in progress.');
      const records = vault.getRecords();
      records.cardVault = next;
      setSaving(true);
      try { await vault.save(records); }
      finally { setSaving(false); }
    },
    verifyPhrase: phrase => vault.verifyPhrase(phrase),
    diaryCredentials: () => (vault ? vault.passkeyCredentials() : []),
    authenticate: passkeysAvailable() ? authenticatePasskey : null,
    encodeId: encodeCredentialId
  });
  const session = cardVault;
  // Only summaries and explicit, re-authenticated reveals cross into the page.
  return Object.freeze({
    state: () => session.state(),
    subscribe: listener => session.onChange(listener),
    touch: () => session.touch(),
    lock: () => session.lock(),
    setup: (password, confirm, phrase) => session.setup(password, confirm, phrase),
    unlockWithPassword: password => session.unlockPassword(password),
    unlockWithPasskey: () => session.unlockPasskey(),
    reveal: (id, auth) => session.reveal(id, auth),
    addCard: input => session.addCard(input),
    updateCard: (id, input) => session.updateCard(id, input),
    deleteCard: (id, auth) => session.deleteCard(id, auth),
    enrollPasskey: password => session.enrollPasskey(password),
    removePasskeys: () => session.removePasskeys(),
    changePassword: (current, next, confirm) => session.changePassword(current, next, confirm),
    recover: (phrase, next, confirm) => session.recover(phrase, next, confirm)
  });
}

function exposeDiary() {
  const cardVaultApi = createCardVault();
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
    setSaving(true);
    try { await vault.save(records); }
    finally { setSaving(false); }
  }
  window.financialDiary = Object.freeze({
    getRecords: () => {
      const records = vault.getRecords();
      delete records.cardVault;
      return records;
    },
    cardVault: cardVaultApi,
    getPreviousMonthExpenses: () => {
      const { expenses } = vault.getRecords();
      const month = previousMonth();
      const { monthlyExpenses } = summarizeDashboard({ investments: [], loans: [], expenses }, month);
      return { month, paise: monthlyExpenses, count: expenses.filter(entry => entry.date.startsWith(`${month}-`)).length };
    },
    getUser: () => ({ name: identity.user.name, email: identity.user.email }),
    lock: lockDiary,
    signOut: signOutUser,
    saveExpenses: expenses => saveSection('expenses', expenses),
    saveInvestments: investments => saveSection('investments', investments),
    saveLoans: loans => saveSection('loans', loans),
    savePersonal: personal => saveSection('personal', personal),
    saveRetirement: plan => saveSection('retirement', plan)
  });
}

window.addEventListener('pagehide', () => { if (cardVault) cardVault.lock('closed'); });
// Never resume decrypted diary content from the back/forward cache.
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

window.addEventListener('beforeunload', event => {
  if (saving) { event.preventDefault(); event.returnValue = ''; }
});

if (document.readyState === 'complete') configure();
else window.addEventListener('load', configure, { once: true });
