import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveError } from './drive-snapshots.mjs';
import { generateRecoveryPhrase } from './vault-crypto.mjs';
import { VaultSync, VaultSyncError } from './vault-sync.mjs';

class MemoryDrive {
  constructor() {
    this.files = new Map();
    this.generations = new Map();
    this.nextId = 0;
  }
  async list() { return [...this.files.keys()].map(id => ({ id, generation: this.generations.get(id) || 0 })); }
  async read(id) { return structuredClone(this.files.get(id)); }
  async delete(id) {
    if (this.failDelete) throw new DriveError('Delete failed', 500);
    this.files.delete(id);
  }
  async append(envelope, generation = 0) {
    if (this.beforeAppend) {
      const callback = this.beforeAppend;
      this.beforeAppend = null;
      await callback();
    }
    const id = `file-${++this.nextId}`;
    this.files.set(id, structuredClone(envelope));
    this.generations.set(id, generation);
    if (this.failAfterAppend) throw new DriveError('Unknown outcome', 0, true);
    return id;
  }
}

test('creates, unlocks and updates an encrypted diary without exposing records', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: [] });
  const records = diary.getRecords();
  records.expenses.push({ name: 'Fictional groceries', paise: 12345 });
  assert.deepEqual(diary.getRecords(), { expenses: [] });
  await diary.save(records);
  assert.equal(JSON.stringify([...drive.files.values()]).includes('Fictional groceries'), false);
  assert.equal(JSON.stringify([...drive.files.values()]).includes(phrase), false);
  diary.lock();
  assert.throws(() => diary.getRecords(), error => error.code === 'locked');
  const unlocked = await VaultSync.unlock(drive, phrase);
  assert.deepEqual(unlocked.getRecords(), records);
  await assert.rejects(VaultSync.create(drive, phrase, {}), error => error.code === 'exists');
});

test('blocks a stale device before writing', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const first = await VaultSync.create(drive, phrase, { expenses: [] });
  const stale = await VaultSync.unlock(drive, phrase);
  await first.save({ expenses: ['new change'] });
  await assert.rejects(stale.save({ expenses: ['stale change'] }), error => error.code === 'conflict');
  assert.equal(drive.files.size, 2);
  assert.deepEqual((await VaultSync.unlock(drive, phrase)).getRecords(), { expenses: ['new change'] });
});

test('detects competing writes without overwriting either snapshot', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const first = await VaultSync.create(drive, phrase, { expenses: [] });
  const other = await VaultSync.unlock(drive, phrase);
  drive.beforeAppend = () => other.save({ expenses: ['other device'] });
  await assert.rejects(first.save({ expenses: ['this device'] }),
    error => error.code === 'uncertain' && error.cause instanceof VaultSyncError && error.cause.code === 'conflict');
  assert.equal(drive.files.size, 3);
  await assert.rejects(VaultSync.unlock(drive, phrase), error => error.code === 'conflict');
});

test('requires reconciliation after an ambiguous upload instead of retrying', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: [] });
  drive.failAfterAppend = true;
  await assert.rejects(diary.save({ expenses: ['pending'] }), error => error.code === 'uncertain');
  await assert.rejects(diary.save({ expenses: ['retry'] }), error => error.code === 'uncertain');
  assert.equal(drive.files.size, 2);
  assert.deepEqual((await VaultSync.unlock(drive, phrase)).getRecords(), { expenses: ['pending'] });
});

test('does not silently retry an unconfirmed diary creation', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  drive.failAfterAppend = true;
  await assert.rejects(VaultSync.create(drive, phrase, { expenses: [] }), error => error.code === 'uncertain');
  await assert.rejects(VaultSync.create(drive, phrase, { expenses: [] }), error => error.code === 'exists');
  assert.deepEqual((await VaultSync.unlock(drive, phrase)).getRecords(), { expenses: [] });
});

test('refuses incomplete histories and non-JSON records', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: [] });
  await assert.rejects(diary.save({ amount: NaN }), /JSON data/);
  await diary.save({ expenses: ['example'] });
  drive.files.delete('file-1');
  await assert.rejects(VaultSync.unlock(drive, phrase), error => error.code === 'conflict');
  await assert.rejects(VaultSync.unlock(drive, generateRecoveryPhrase()), error => error.code === 'unreadable');
});

test('exports verified encrypted history and restores its latest records to an empty Drive', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: [] });
  await diary.save({ expenses: ['fictional backup record'] });
  await assert.rejects(diary.exportBackup(generateRecoveryPhrase()), error => error.code === 'unreadable');
  const backup = await diary.exportBackup(phrase);
  assert.equal(backup.snapshots.length, 2);
  assert.equal(JSON.stringify(backup).includes('fictional backup record'), false);
  assert.equal(JSON.stringify(backup).includes(phrase), false);

  const destination = new MemoryDrive();
  await assert.rejects(VaultSync.restore(destination, backup, generateRecoveryPhrase()), error => error.code === 'unreadable');
  assert.equal(destination.files.size, 0);
  const restored = await VaultSync.restore(destination, backup, phrase);
  assert.deepEqual(restored.getRecords(), { expenses: ['fictional backup record'] });
  assert.equal(destination.files.size, 1);
  await assert.rejects(VaultSync.restore(destination, backup, phrase), error => error.code === 'exists');
  restored.lock();
  assert.deepEqual((await VaultSync.unlock(destination, phrase)).getRecords(), { expenses: ['fictional backup record'] });
});

test('refuses incomplete backups and stale or changed snapshots without writing', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: [] });
  await diary.save({ expenses: ['new'] });
  const backup = await diary.exportBackup(phrase), destination = new MemoryDrive();
  await assert.rejects(VaultSync.restore(destination, { ...backup, snapshots: backup.snapshots.slice(0, 1) }, phrase), error => error.code === 'conflict');
  assert.equal(destination.files.size, 0);
  const stale = await VaultSync.unlock(drive, phrase);
  await diary.save({ expenses: ['newer'] });
  await assert.rejects(stale.exportBackup(phrase), error => error.code === 'conflict');
  const latest = drive.files.get('file-3');
  latest.recovery.ciphertext = `${latest.recovery.ciphertext[0] === 'A' ? 'B' : 'A'}${latest.recovery.ciphertext.slice(1)}`;
  await assert.rejects(diary.save({ expenses: ['must not save'] }), error => error.code === 'conflict');
  await assert.rejects(VaultSync.unlock(drive, phrase), error => error.code === 'unreadable');
  assert.equal(drive.files.size, 3);
});

test('reports an ambiguous restore without overwriting existing snapshots on retry', async () => {
  const phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(new MemoryDrive(), phrase, { expenses: ['backup'] });
  const backup = await diary.exportBackup(phrase), destination = new MemoryDrive();
  destination.failAfterAppend = true;
  await assert.rejects(VaultSync.restore(destination, backup, phrase), error => error.code === 'uncertain');
  await assert.rejects(VaultSync.restore(destination, backup, phrase), error => error.code === 'exists');
  assert.equal(destination.files.size, 1);
  assert.deepEqual((await VaultSync.unlock(destination, phrase)).getRecords(), { expenses: ['backup'] });
});

test('adds a passkey slot and unlocks with matching PRF output only', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: [] });
  const credentialId = new Uint8Array([1, 2, 3, 4]), prfSalt = new Uint8Array(32).fill(7), output = new Uint8Array(32).fill(9);
  await diary.addPasskey(credentialId, prfSalt, output, await diary.confirmIdentity({ phrase }));
  assert.equal(diary.passkeyCount(), 1);
  await diary.save({ expenses: ['after passkey'] });
  assert.equal(diary.passkeyCount(), 1);
  let offered;
  const unlocked = await VaultSync.unlockWithPasskey(drive, async slots => { offered = slots; return { credentialId, output }; });
  assert.equal(offered.length, 1);
  assert.equal(offered[0].credentialId, 'AQIDBA==');
  assert.deepEqual(unlocked.getRecords(), { expenses: ['after passkey'] });
  await assert.rejects(
    VaultSync.unlockWithPasskey(drive, async () => ({ credentialId, output: new Uint8Array(32).fill(1) })),
    error => error.code === 'unreadable'
  );
  await assert.rejects(diary.addPasskey(credentialId, prfSalt, output, await diary.confirmIdentity({ phrase })), error => error.code === 'uncertain' || /already registered/.test(error.message));
});

test('passkey unlock reports when no passkey is registered', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  await VaultSync.create(drive, phrase, { expenses: [] });
  await assert.rejects(VaultSync.unlockWithPasskey(drive, async () => { throw new Error('should not prompt'); }), error => error.code === 'no-passkey');
});

const passkey = { credentialId: new Uint8Array([5, 6, 7]), prfSalt: new Uint8Array(32).fill(3), output: new Uint8Array(32).fill(4) };
const usePasskey = async () => ({ credentialId: passkey.credentialId, output: passkey.output.slice() });

test('adding a passkey or changing the phrase needs a fresh proof, not just an unlocked diary', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: [] });
  const add = identity => diary.addPasskey(passkey.credentialId, passkey.prfSalt, passkey.output, identity);
  await assert.rejects(add(), error => error.code === 'reauth');
  await assert.rejects(add({}), error => error.code === 'reauth');
  await assert.rejects(diary.confirmIdentity({}), error => error.code === 'reauth');
  await assert.rejects(diary.confirmIdentity({ phrase: generateRecoveryPhrase() }), error => error.code === 'unreadable');
  await assert.rejects(diary.confirmIdentity({ authenticate: usePasskey }), error => error.code === 'no-passkey');
  const other = await VaultSync.create(new MemoryDrive(), phrase, { expenses: [] });
  await assert.rejects(add(await other.confirmIdentity({ phrase })), error => error.code === 'reauth');
  const ticket = await diary.confirmIdentity({ phrase });
  await add(ticket);
  await assert.rejects(diary.changeRecoveryPhrase(generateRecoveryPhrase(), undefined, ticket), error => error.code === 'reauth');
  await assert.rejects(diary.confirmIdentity({ authenticate: async () => ({ credentialId: passkey.credentialId, output: new Uint8Array(32).fill(1) }) }), error => error.code === 'unreadable');
  await assert.rejects(diary.changeRecoveryPhrase(generateRecoveryPhrase()), error => error.code === 'reauth');
  const newPhrase = generateRecoveryPhrase();
  await diary.changeRecoveryPhrase(newPhrase, undefined, await diary.confirmIdentity({ authenticate: usePasskey }));
  await VaultSync.unlock(drive, newPhrase);
});

test('removing passkeys rotates the key and deletes older snapshots', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: ['before'] });
  await diary.addPasskey(passkey.credentialId, passkey.prfSalt, passkey.output, await diary.confirmIdentity({ phrase }));
  const oldEnvelopes = [...drive.files.values()];
  await assert.rejects(diary.removePasskeys(generateRecoveryPhrase()), error => error.code === 'unreadable');
  await diary.removePasskeys(phrase);
  assert.equal(diary.passkeyCount(), 0);
  assert.equal(drive.files.size, 1);
  assert.equal(diary.staleSnapshots, 0);
  await assert.rejects(VaultSync.unlockWithPasskey(drive, usePasskey), error => error.code === 'no-passkey');
  const [current] = drive.files.values();
  assert.notEqual(current.recovery.ciphertext, oldEnvelopes[0].recovery.ciphertext);
  await diary.save({ expenses: ['after'] });
  assert.deepEqual((await VaultSync.unlock(drive, phrase)).getRecords(), { expenses: ['after'] });
});

test('changing the recovery phrase stops the old phrase even if cleanup fails', async () => {
  const drive = new MemoryDrive(), oldPhrase = generateRecoveryPhrase(), newPhrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, oldPhrase, { expenses: ['kept'] });
  await diary.addPasskey(passkey.credentialId, passkey.prfSalt, passkey.output, await diary.confirmIdentity({ phrase: oldPhrase }));
  drive.failDelete = true;
  await diary.changeRecoveryPhrase(newPhrase, undefined, await diary.confirmIdentity({ authenticate: usePasskey }));
  assert.equal(diary.staleSnapshots, 2);
  await assert.rejects(VaultSync.unlock(drive, oldPhrase), error => error.code === 'unreadable');
  await assert.rejects(VaultSync.unlockWithPasskey(drive, usePasskey), error => error.code === 'no-passkey');
  drive.failDelete = false;
  const reopened = await VaultSync.unlock(drive, newPhrase);
  assert.deepEqual(reopened.getRecords(), { expenses: ['kept'] });
  assert.equal(drive.files.size, 1);
  const backup = await reopened.exportBackup(newPhrase);
  assert.equal(backup.snapshots.length, 1);
});

test('a device holding the old key cannot save after rotation', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const first = await VaultSync.create(drive, phrase, { expenses: [] });
  const second = await VaultSync.unlock(drive, phrase);
  await first.changeRecoveryPhrase(generateRecoveryPhrase(), undefined, await first.confirmIdentity({ phrase }));
  await assert.rejects(second.save({ expenses: ['stale device'] }), error => error.code === 'conflict');
  await assert.rejects(second.changeRecoveryPhrase(generateRecoveryPhrase(), undefined, await second.confirmIdentity({ phrase })), error => error.code === 'conflict');
});

test('deleting the diary removes every snapshot generation', async () => {
  const drive = new MemoryDrive(), phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: ['x'] });
  drive.failDelete = true;
  await diary.changeRecoveryPhrase(generateRecoveryPhrase(), undefined, await diary.confirmIdentity({ phrase }));
  assert.equal(drive.files.size, 2);
  await assert.rejects(VaultSync.deleteDiary(drive), error => error.code === 'uncertain');
  drive.failDelete = false;
  await VaultSync.deleteDiary(drive);
  assert.equal(drive.files.size, 0);
  await VaultSync.deleteDiary(drive);
  await VaultSync.create(drive, phrase, { expenses: [] });
});
