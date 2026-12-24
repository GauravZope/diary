// Holds the unlocked financial-vault keys in memory (never in storage) and
// enforces the idle lock and re-authentication rules. The UI only ever
// receives card summaries, except for an explicitly re-authenticated reveal.
import {
  CardVaultError, addPasskeySlot, cardSummaries, createCardVault, deleteCard, passwordProblem, putCard, readCard,
  removePasskeySlots, rewrapRecovery, rotateCardVault, unlockWithPasskey, unlockWithPassword, unlockWithRecovery,
  validCardVault
} from './card-vault-crypto.mjs';

export const VAULT_IDLE_MS = 2 * 60 * 1000;
export const REVEAL_MS = 15 * 1000;

export class CardVaultSession {
  #keys = null;
  #timer = null;
  #busy = false;
  #listeners = new Set();

  constructor({ getVault, saveVault, verifyPhrase, diaryCredentials = () => [], authenticate = null, encodeId = null,
    idleMs = VAULT_IDLE_MS, setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id) }) {
    Object.assign(this, { getVault, saveVault, verifyPhrase, diaryCredentials, authenticate, encodeId, idleMs, setTimer, clearTimer });
  }

  #vault() {
    const vault = this.getVault();
    if (vault === undefined || vault === null) return null;
    if (!validCardVault(vault)) throw new CardVaultError('invalid', 'The financial vault has an invalid or unsupported format.');
    return vault;
  }

  get unlocked() { return Boolean(this.#keys); }

  state() {
    let vault = null;
    let error = '';
    try { vault = this.#vault(); } catch (failure) { error = failure.message; }
    return {
      exists: Boolean(vault),
      unlocked: Boolean(vault && this.#keys),
      cards: vault ? cardSummaries(vault) : [],
      passkeyEnrolled: Boolean(vault && vault.passkeys.length),
      passkeyAvailable: Boolean(this.authenticate && this.diaryCredentials().length),
      idleMs: this.idleMs,
      error
    };
  }

  onChange(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #emit(reason) {
    const state = this.state();
    for (const listener of this.#listeners) {
      try { listener(state, reason); } catch { /* a closed page must not break locking */ }
    }
  }

  touch() {
    if (!this.#keys) return;
    if (this.#timer !== null) this.clearTimer(this.#timer);
    this.#timer = this.setTimer(() => this.lock('idle'), this.idleMs);
  }

  lock(reason = 'manual') {
    if (this.#timer !== null) this.clearTimer(this.#timer);
    this.#timer = null;
    const wasUnlocked = Boolean(this.#keys);
    this.#keys = null;
    if (wasUnlocked || reason === 'manual') this.#emit(reason);
  }

  #unlock(keys) {
    this.#keys = keys;
    this.touch();
    this.#emit('unlocked');
  }

  async #run(operation) {
    if (this.#busy) throw new CardVaultError('busy', 'Another vault operation is in progress.');
    this.#busy = true;
    try { return await operation(); } finally { this.#busy = false; }
  }

  #requireUnlocked() {
    const vault = this.#vault();
    if (!vault) throw new CardVaultError('missing', 'Set up the financial vault first.');
    if (!this.#keys) throw new CardVaultError('locked', 'The financial vault is locked.');
    this.touch();
    return { vault, keys: this.#keys };
  }

  async #save(vault) {
    await this.saveVault(vault);
    // A lock during the save must win; never re-open keys afterwards.
    this.#emit('saved');
  }

  setup(password, confirm, phrase) {
    return this.#run(async () => {
      if (this.#vault()) throw new CardVaultError('exists', 'A financial vault already exists.');
      if (password !== confirm) throw new CardVaultError('input', 'The passwords do not match.');
      const problem = passwordProblem(password);
      if (problem) throw new CardVaultError('input', problem);
      await this.verifyPhrase(phrase);
      const { vault, keys } = await createCardVault(password, phrase);
      await this.saveVault(vault);
      this.#unlock(keys);
    });
  }

  unlockPassword(password) {
    return this.#run(async () => {
      const vault = this.#vault();
      if (!vault) throw new CardVaultError('missing', 'Set up the financial vault first.');
      this.#unlock(await unlockWithPassword(vault, password));
    });
  }

  async #passkeyKeys(vault) {
    if (!this.authenticate || !this.encodeId) throw new CardVaultError('unsupported', 'Fingerprint unlock is not available here.');
    if (!vault.passkeys.length) throw new CardVaultError('no-passkey', 'Fingerprint unlock is not set up for the vault.');
    const result = await this.authenticate(vault.passkeys.map(slot => ({ credentialId: slot.credentialId, prfSalt: slot.prfSalt })));
    return unlockWithPasskey(vault, this.encodeId(result.credentialId), result.output);
  }

  unlockPasskey() {
    return this.#run(async () => {
      const vault = this.#vault();
      if (!vault) throw new CardVaultError('missing', 'Set up the financial vault first.');
      this.#unlock(await this.#passkeyKeys(vault));
    });
  }

  // Fresh proof of the user's presence, independent of the session keys.
  async #reauthenticate(vault, auth) {
    if (auth && typeof auth.password === 'string') return unlockWithPassword(vault, auth.password);
    if (auth && auth.passkey === true) return this.#passkeyKeys(vault);
    throw new CardVaultError('reauth', 'Confirm with your master password or fingerprint.');
  }

  reveal(id, auth) {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      const keys = await this.#reauthenticate(vault, auth);
      if (!this.#keys) throw new CardVaultError('locked', 'The financial vault is locked.');
      this.touch();
      return readCard(vault, keys, id);
    });
  }

  addCard(input) {
    return this.#run(async () => {
      const { vault, keys } = this.#requireUnlocked();
      await this.#save(await putCard(vault, keys, input));
    });
  }

  // Editing never returns stored secrets; a blank number keeps the stored one.
  // The UI pre-fills the form only through a re-authenticated reveal.
  updateCard(id, input) {
    return this.#run(async () => {
      const { vault, keys } = this.#requireUnlocked();
      await this.#save(await putCard(vault, keys, input, id));
    });
  }

  deleteCard(id, auth) {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      await this.#reauthenticate(vault, auth);
      if (!this.#keys) throw new CardVaultError('locked', 'The financial vault is locked.');
      await this.#save(deleteCard(vault, id));
    });
  }

  // A new unlock method needs the master password itself, not an unlocked
  // session or an existing passkey, so a borrowed session cannot add one.
  enrollPasskey(password) {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      if (typeof password !== 'string') throw new CardVaultError('reauth', 'Confirm with your master password.');
      const keys = await unlockWithPassword(vault, password);
      if (!this.#keys) throw new CardVaultError('locked', 'The financial vault is locked.');
      if (!this.authenticate || !this.encodeId) throw new CardVaultError('unsupported', 'Fingerprint unlock is not available here.');
      const credentials = this.diaryCredentials();
      if (!credentials.length) throw new CardVaultError('no-passkey', 'Add a passkey to your diary first (Security → Add passkey).');
      const salts = new Map(credentials.map(id => [id, crypto.getRandomValues(new Uint8Array(32))]));
      const encodeSalt = bytes => btoa(String.fromCharCode(...bytes));
      const result = await this.authenticate(credentials.map(id => ({ credentialId: id, prfSalt: encodeSalt(salts.get(id)) })));
      const credentialId = this.encodeId(result.credentialId);
      if (!salts.has(credentialId)) throw new CardVaultError('unreadable', 'Use a passkey registered for this diary.');
      await this.#save(await addPasskeySlot(vault, keys, credentialId, salts.get(credentialId), result.output));
    });
  }

  removePasskeys() {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      await this.#save(removePasskeySlots(vault));
    });
  }

  changePassword(current, next, confirm) {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      if (next !== confirm) throw new CardVaultError('input', 'The new passwords do not match.');
      const problem = passwordProblem(next);
      if (problem) throw new CardVaultError('input', problem);
      const keys = await unlockWithPassword(vault, current);
      const rotated = await rotateCardVault(vault, keys, next);
      await this.saveVault(rotated.vault);
      this.#unlock(rotated.keys);
    });
  }

  recover(phrase, next, confirm) {
    return this.#run(async () => {
      const vault = this.#vault();
      if (!vault) throw new CardVaultError('missing', 'Set up the financial vault first.');
      if (next !== confirm) throw new CardVaultError('input', 'The new passwords do not match.');
      const problem = passwordProblem(next);
      if (problem) throw new CardVaultError('input', problem);
      const keys = await unlockWithRecovery(vault, phrase);
      const rotated = await rotateCardVault(vault, keys, next);
      await this.saveVault(rotated.vault);
      this.#unlock(rotated.keys);
    });
  }

  // Record transforms applied inside a diary key rotation (same snapshot).
  async diaryRotationTransform(records, { newPhrase = null, password = null } = {}) {
    const vault = records.cardVault;
    if (vault === undefined || vault === null) return records;
    if (!validCardVault(vault)) throw new CardVaultError('invalid', 'The financial vault has an invalid or unsupported format.');
    let next = removePasskeySlots(vault);
    if (newPhrase) {
      // Always demand the master password: the new phrase becomes a way to
      // reset it, so an unlocked session alone must not be enough.
      if (typeof password !== 'string' || !password) {
        throw new CardVaultError('reauth', 'Enter your Financial Vault master password to move it to the new recovery phrase.');
      }
      const keys = await unlockWithPassword(vault, password);
      next = await rewrapRecovery(next, keys, newPhrase);
    }
    return { ...records, cardVault: next };
  }
}
