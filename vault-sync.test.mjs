import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveError } from './drive-snapshots.mjs';
import { generateRecoveryPhrase } from './vault-crypto.mjs';
import { VaultSync, VaultSyncError } from './vault-sync.mjs';

class MemoryDrive {
  constructor() {
    this.files = new Map();
    this.nextId = 0;
  }
  async list() { return [...this.files.keys()].map(id => ({ id })); }
  async read(id) { return structuredClone(this.files.get(id)); }
  async append(envelope) {
    if (this.beforeAppend) {
      const callback = this.beforeAppend;
      this.beforeAppend = null;
      await callback();
    }
    const id = `file-${++this.nextId}`;
    this.files.set(id, structuredClone(envelope));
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
