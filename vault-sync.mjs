import { addPasskey, createVault, readVault, unlockWithPasskey, unlockWithRecovery, writeVault } from './vault-crypto.mjs';
import { validEnvelope } from './drive-snapshots.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const backupFormat = 'my-financial-diary-encrypted-backup';
const backupLimit = 5000;

export class VaultSyncError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'VaultSyncError';
    this.code = code;
  }
}

function cloneRecords(value, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (!value || typeof value !== 'object' || ancestors.has(value)) throw new TypeError('Records must contain only JSON data.');
  const isArray = Array.isArray(value);
  if (!isArray && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
    throw new TypeError('Records must contain only JSON data.');
  }
  ancestors.add(value);
  let result;
  if (isArray) {
    result = [];
    for (let i = 0; i < value.length; i++) {
      if (!Object.hasOwn(value, i)) throw new TypeError('Records cannot contain sparse arrays.');
      result.push(cloneRecords(value[i], ancestors));
    }
  } else {
    result = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneRecords(item, ancestors)]));
  }
  ancestors.delete(value);
  return result;
}

function recordsCopy(records) {
  if (!records || typeof records !== 'object' || Array.isArray(records)) throw new TypeError('Records must be an object.');
  return cloneRecords(records);
}

function readDocument(value) {
  if (!value || typeof value !== 'object' || value.schema !== 1 ||
      typeof value.id !== 'string' || !uuid.test(value.id) ||
      !(value.parentId === null || (typeof value.parentId === 'string' && uuid.test(value.parentId)))) {
    throw new VaultSyncError('invalid', 'A diary snapshot has an invalid format.');
  }
  try { return { ...value, records: recordsCopy(value.records) }; }
  catch (error) { throw new VaultSyncError('invalid', 'A diary snapshot has invalid records.', { cause: error }); }
}

function envelopeFingerprint(envelope) {
  const { recovery, passkeys, data } = envelope;
  return JSON.stringify([
    envelope.version, recovery.salt, recovery.iv, recovery.ciphertext,
    passkeys.map(slot => [slot.credentialId, slot.prfSalt, slot.salt, slot.iv, slot.ciphertext]),
    data.iv, data.ciphertext
  ]);
}

async function verifyRecovery(envelope, phrase) {
  try {
    const key = await unlockWithRecovery(envelope, phrase);
    await readVault(envelope, key);
    return key;
  } catch (error) {
    throw new VaultSyncError('unreadable', 'The recovery phrase or diary snapshot could not be verified.', { cause: error });
  }
}

async function inspect(drive, key, files, known = new Map()) {
  if (!files.length) throw new VaultSyncError('empty', 'No diary snapshots were found.');
  const nodes = new Map();
  const driveIds = new Set();
  for (const file of files) {
    if (driveIds.has(file.id)) throw new VaultSyncError('invalid', 'Drive returned duplicate snapshot files.');
    driveIds.add(file.id);
    const envelope = known.has(file.id) ? known.get(file.id) : await drive.read(file.id);
    let data;
    try { data = await readVault(envelope, key); }
    catch (error) {
      throw new VaultSyncError('unreadable', 'A snapshot could not be unlocked; no changes were saved.', { cause: error });
    }
    const document = readDocument(data);
    if (nodes.has(document.id)) throw new VaultSyncError('conflict', 'Duplicate snapshot identities need manual recovery.');
    nodes.set(document.id, { document, envelope, fileId: file.id });
  }

  const children = new Map();
  let root = null;
  for (const [id, node] of nodes) {
    const parent = node.document.parentId;
    if (parent === null) {
      if (root !== null) throw new VaultSyncError('conflict', 'More than one diary was created; manual recovery is required.');
      root = id;
    } else {
      if (!nodes.has(parent)) throw new VaultSyncError('conflict', 'A snapshot is missing its parent; no changes were saved.');
      if (children.has(parent)) throw new VaultSyncError('conflict', 'Changes were made on multiple devices; no changes were overwritten.');
      children.set(parent, id);
    }
  }
  if (root === null) throw new VaultSyncError('conflict', 'Snapshot history has no root; manual recovery is required.');
  let head = root;
  const visited = new Set();
  while (head !== undefined) {
    if (visited.has(head)) throw new VaultSyncError('conflict', 'Snapshot history contains a cycle.');
    visited.add(head);
    if (!children.has(head)) break;
    head = children.get(head);
  }
  if (visited.size !== nodes.size) throw new VaultSyncError('conflict', 'Snapshot history is disconnected.');
  return nodes.get(head);
}

export class VaultSync {
  constructor(drive, key, head) {
    this.drive = drive;
    this.key = key;
    this.head = head;
    this.busy = false;
    this.reconcileRequired = false;
  }

  static async create(drive, phrase, records) {
    const copy = recordsCopy(records);
    if ((await drive.list()).length) throw new VaultSyncError('exists', 'A diary already exists; unlock it instead.');
    const document = { schema: 1, id: crypto.randomUUID(), parentId: null, records: copy };
    const { envelope, vaultKey } = await createVault(document, phrase);
    try {
      await drive.append(envelope);
      const head = await inspect(drive, vaultKey, await drive.list());
      if (head.document.id !== document.id) throw new VaultSyncError('conflict', 'The saved diary is not the latest snapshot.');
      return new VaultSync(drive, vaultKey, head);
    } catch (error) {
      throw new VaultSyncError('uncertain', 'Diary creation could not be confirmed. Reconnect and check before trying again.', { cause: error });
    }
  }

  static async unlock(drive, phrase) {
    const files = await drive.list();
    if (!files.length) throw new VaultSyncError('empty', 'No diary snapshots were found.');
    const envelope = await drive.read(files[0].id);
    const key = await verifyRecovery(envelope, phrase);
    const head = await inspect(drive, key, files, new Map([[files[0].id, envelope]]));
    if (head.fileId !== files[0].id) await verifyRecovery(head.envelope, phrase);
    return new VaultSync(drive, key, head);
  }

  static async restore(drive, backup, phrase) {
    if (!backup || backup.format !== backupFormat || backup.version !== 1 ||
        !Array.isArray(backup.snapshots) || backup.snapshots.length === 0 ||
        backup.snapshots.length > backupLimit || !backup.snapshots.every(validEnvelope)) {
      throw new VaultSyncError('invalid', 'The encrypted backup has an invalid or unsupported format.');
    }
    if ((await drive.list()).length) throw new VaultSyncError('exists', 'Restore is available only when this Drive has no diary snapshots.');
    const key = await verifyRecovery(backup.snapshots[0], phrase);
    const files = backup.snapshots.map((_, index) => ({ id: `backup-${index}` }));
    const known = new Map(files.map((file, index) => [file.id, backup.snapshots[index]]));
    const head = await inspect(drive, key, files, known);
    if (head.fileId !== files[0].id) await verifyRecovery(head.envelope, phrase);
    const document = { schema: 1, id: crypto.randomUUID(), parentId: null, records: recordsCopy(head.document.records) };
    const envelope = await writeVault(head.envelope, key, document);
    if ((await drive.list()).length) throw new VaultSyncError('exists', 'Another diary appeared in Drive. Restore was not started.');
    try {
      await drive.append(envelope);
      const restored = await inspect(drive, key, await drive.list());
      if (restored.document.id !== document.id) throw new VaultSyncError('conflict', 'The restored snapshot is not the latest.');
      return new VaultSync(drive, key, restored);
    } catch (error) {
      throw new VaultSyncError('uncertain', 'Restore could not be confirmed. Reconnect and check before trying again.', { cause: error });
    }
  }

  getRecords() {
    if (!this.key) throw new VaultSyncError('locked', 'The diary is locked.');
    return recordsCopy(this.head.document.records);
  }

  async exportBackup(phrase) {
    if (!this.key) throw new VaultSyncError('locked', 'The diary is locked.');
    if (this.busy) throw new VaultSyncError('busy', 'A diary operation is already in progress.');
    if (this.reconcileRequired) throw new VaultSyncError('uncertain', 'Reconnect and check the diary before exporting.');
    this.busy = true;
    try {
      const files = await this.drive.list();
      if (files.length > backupLimit) throw new VaultSyncError('invalid', 'The diary has too many snapshots to export.');
      const known = new Map();
      for (const file of files) known.set(file.id, await this.drive.read(file.id));
      const head = await inspect(this.drive, this.key, files, known);
      if (!this.key) throw new VaultSyncError('locked', 'The diary was locked during export.');
      if (head.document.id !== this.head.document.id) throw new VaultSyncError('conflict', 'The diary changed on another device; reload before exporting.');
      if (![...known.values()].every(validEnvelope)) throw new VaultSyncError('invalid', 'A snapshot has an invalid format.');
      if (envelopeFingerprint(head.envelope) !== envelopeFingerprint(this.head.envelope)) throw new VaultSyncError('conflict', 'The current snapshot changed; unlock again before exporting.');
      await verifyRecovery(head.envelope, phrase);
      if (!this.key) throw new VaultSyncError('locked', 'The diary was locked during export.');
      const snapshots = [head.envelope, ...files.filter(file => file.id !== head.fileId).map(file => known.get(file.id))];
      return { format: backupFormat, version: 1, snapshots };
    } finally { this.busy = false; }
  }

  lock() {
    this.key = null;
    this.head = null;
    this.reconcileRequired = true;
  }

  passkeyCount() {
    if (!this.key) throw new VaultSyncError('locked', 'The diary is locked.');
    return this.head.envelope.passkeys.length;
  }

  hasPasskey(credentialId) {
    if (!this.key) throw new VaultSyncError('locked', 'The diary is locked.');
    return this.head.envelope.passkeys.some(slot => slot.credentialId === credentialId);
  }

  static async unlockWithPasskey(drive, authenticate) {
    const files = await drive.list();
    if (!files.length) throw new VaultSyncError('empty', 'No diary snapshots were found.');
    if (files.length > backupLimit) throw new VaultSyncError('invalid', 'The diary has too many snapshots.');
    const known = new Map();
    for (const file of files) known.set(file.id, await drive.read(file.id));
    const slots = new Map();
    for (const envelope of known.values()) {
      if (!validEnvelope(envelope)) throw new VaultSyncError('invalid', 'A diary snapshot has an invalid format.');
      for (const slot of envelope.passkeys) if (!slots.has(slot.credentialId)) slots.set(slot.credentialId, slot.prfSalt);
    }
    if (!slots.size) throw new VaultSyncError('no-passkey', 'No passkey is registered for this diary. Unlock with your recovery phrase.');
    const result = await authenticate([...slots].map(([credentialId, prfSalt]) => ({ credentialId, prfSalt })));
    const tryUnlock = async envelope => {
      try {
        const key = await unlockWithPasskey(envelope, result.credentialId, result.output);
        await readVault(envelope, key);
        return key;
      } catch { return null; }
    };
    let key = null;
    for (const envelope of known.values()) if ((key = await tryUnlock(envelope))) break;
    if (!key) throw new VaultSyncError('unreadable', 'This passkey could not unlock the diary. Use your recovery phrase.');
    const head = await inspect(drive, key, files, known);
    if (!(await tryUnlock(head.envelope))) {
      throw new VaultSyncError('unreadable', 'This passkey is not registered on the latest snapshot. Use your recovery phrase.');
    }
    return new VaultSync(drive, key, head);
  }

  async addPasskey(credentialId, prfSalt, prfOutput) {
    if (!this.key) throw new VaultSyncError('locked', 'The diary is locked.');
    const key = this.key;
    return this.commit(this.head.document.records, envelope => addPasskey(envelope, key, credentialId, prfSalt, prfOutput));
  }

  async save(records) {
    return this.commit(records, envelope => envelope);
  }

  async commit(records, transform) {
    const copy = recordsCopy(records);
    if (!this.key) throw new VaultSyncError('locked', 'The diary is locked.');
    if (this.busy) throw new VaultSyncError('busy', 'A save is already in progress.');
    if (this.reconcileRequired) throw new VaultSyncError('uncertain', 'Reconnect and check the diary before saving again.');
    this.busy = true;
    const key = this.key;
    try {
      const previous = await inspect(this.drive, key, await this.drive.list());
      if (!this.key) throw new VaultSyncError('locked', 'The diary was locked before saving.');
      if (previous.document.id !== this.head.document.id) {
        throw new VaultSyncError('conflict', 'The diary changed on another device; reload before saving.');
      }
      if (envelopeFingerprint(previous.envelope) !== envelopeFingerprint(this.head.envelope)) {
        throw new VaultSyncError('conflict', 'The current snapshot changed; unlock again before saving.');
      }
      const document = { schema: 1, id: crypto.randomUUID(), parentId: previous.document.id, records: copy };
      const envelope = await writeVault(await transform(previous.envelope), key, document);
      if (!this.key) throw new VaultSyncError('locked', 'The diary was locked before saving.');
      this.reconcileRequired = true;
      try {
        await this.drive.append(envelope);
        const head = await inspect(this.drive, key, await this.drive.list());
        if (head.document.id !== document.id) throw new VaultSyncError('conflict', 'The new snapshot is not the latest.');
        if (envelopeFingerprint(head.envelope) !== envelopeFingerprint(envelope)) throw new VaultSyncError('conflict', 'The saved snapshot differs from the one written.');
        if (!this.key) throw new VaultSyncError('locked', 'The diary was locked while saving.');
        this.head = head;
        this.reconcileRequired = false;
      } catch (error) {
        throw new VaultSyncError('uncertain', 'The save could not be confirmed. Reconnect and check before saving again.', { cause: error });
      }
      return this.getRecords();
    } finally { this.busy = false; }
  }
}
