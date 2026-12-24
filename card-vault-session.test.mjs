import assert from 'node:assert/strict';
import test from 'node:test';
import { generateRecoveryPhrase } from './vault-crypto.mjs';
import { VaultSync } from './vault-sync.mjs';
import { CardVaultSession } from './card-vault-session.mjs';
import { unlockWithRecovery, validCardVault } from './card-vault-crypto.mjs';

const PASSWORD = 'correct horse battery';
// Test-only dummy card (standard Visa test number).
const DUMMY = { kind: 'credit', bank: 'HDFC Bank', variant: 'Regalia', cardholder: 'Test User', number: '4111111111111111', expiry: '08/29', creditLimit: '250000', billingDay: '12', dueDay: '2', annualFee: '999', notes: '' };

class MemoryDrive {
  constructor() { this.files = new Map(); this.generations = new Map(); this.nextId = 0; }
  async list() { return [...this.files.keys()].map(id => ({ id, generation: this.generations.get(id) || 0 })); }
  async read(id) { return structuredClone(this.files.get(id)); }
  async delete(id) { this.files.delete(id); }
  async append(envelope, generation = 0) {
    const id = `file-${++this.nextId}`;
    this.files.set(id, structuredClone(envelope));
    this.generations.set(id, generation);
    return id;
  }
}

class FakeClock {
  constructor() { this.now = 0; this.timers = new Map(); this.next = 0; }
  set = (callback, ms) => { const id = ++this.next; this.timers.set(id, { at: this.now + ms, callback }); return id; };
  clear = id => { this.timers.delete(id); };
  advance(ms) {
    this.now += ms;
    for (const [id, timer] of [...this.timers]) if (timer.at <= this.now) { this.timers.delete(id); timer.callback(); }
  }
}

async function harness() {
  const drive = new MemoryDrive();
  const phrase = generateRecoveryPhrase();
  const diary = await VaultSync.create(drive, phrase, { expenses: [] });
  const clock = new FakeClock();
  const session = new CardVaultSession({
    getVault: () => diary.getRecords().cardVault ?? null,
    saveVault: async vault => diary.save({ ...diary.getRecords(), cardVault: vault }),
    verifyPhrase: value => diary.verifyPhrase(value),
    setTimer: clock.set,
    clearTimer: clock.clear
  });
  return { drive, phrase, diary, clock, session };
}

let cached;
async function withCard() {
  if (!cached) {
    const h = await harness();
    await h.session.setup(PASSWORD, PASSWORD, h.phrase);
    await h.session.addCard(DUMMY);
    cached = h;
  }
  return cached;
}

test('setup requires the diary recovery phrase and matching strong passwords', async () => {
  const { session, phrase } = await harness();
  await assert.rejects(session.setup(PASSWORD, 'different password', phrase), /do not match/);
  await assert.rejects(session.setup('short', 'short', phrase), /at least 12/);
  await assert.rejects(session.setup(PASSWORD, PASSWORD, generateRecoveryPhrase()), /recovery phrase/);
  assert.equal(session.state().exists, false);
});

test('Drive snapshots and records never contain plaintext card data', async () => {
  const { drive, diary } = await withCard();
  const drivePayload = JSON.stringify([...drive.files.values()]);
  const records = JSON.stringify(diary.getRecords());
  for (const secret of ['4111111111111111', 'Test User', '08/29', PASSWORD]) {
    assert.equal(drivePayload.includes(secret), false);
    assert.equal(records.includes(secret), false);
  }
  assert.equal(validCardVault(diary.getRecords().cardVault), true);
});

test('locked vault refuses every operation and exposes summaries only', async () => {
  const { session } = await withCard();
  session.lock();
  const state = session.state();
  assert.equal(state.unlocked, false);
  assert.deepEqual(Object.keys(state.cards[0]).sort(), ['annualFeePaise', 'bank', 'billingDay', 'dueDay', 'id', 'kind', 'last4', 'network', 'variant']);
  const id = state.cards[0].id;
  await assert.rejects(session.reveal(id, { password: PASSWORD }), error => error.code === 'locked');
  await assert.rejects(session.addCard(DUMMY), error => error.code === 'locked');
  await assert.rejects(session.deleteCard(id), error => error.code === 'locked');
  await assert.rejects(session.unlockPassword('wrong password!!'), /Incorrect/);
  assert.equal(session.unlocked, false);
});

test('reveal needs fresh re-authentication even while unlocked', async () => {
  const { session } = await withCard();
  await session.unlockPassword(PASSWORD);
  const id = session.state().cards[0].id;
  await assert.rejects(session.reveal(id), error => error.code === 'reauth');
  await assert.rejects(session.reveal(id, { password: 'wrong password!!' }), /Incorrect/);
  const card = await session.reveal(id, { password: PASSWORD });
  assert.equal(card.secret.number, '4111111111111111');
  session.lock();
});

test('deleting a card or adding fingerprint unlock needs the master password, not just an unlocked session', async () => {
  const h = await harness();
  await h.session.setup(PASSWORD, PASSWORD, h.phrase);
  await h.session.addCard(DUMMY);
  const id = h.session.state().cards[0].id;
  await assert.rejects(h.session.deleteCard(id), error => error.code === 'reauth');
  await assert.rejects(h.session.enrollPasskey(), error => error.code === 'reauth');
  await assert.rejects(h.session.enrollPasskey('wrong password!!'), /Incorrect/);
  await assert.rejects(h.session.deleteCard(id, { password: 'wrong password!!' }), /Incorrect/);
  assert.equal(h.session.state().cards.length, 1);
  await h.session.deleteCard(id, { password: PASSWORD });
  assert.equal(h.session.state().cards.length, 0);
});

test('the vault locks itself after two minutes without activity', async () => {
  const { session, clock } = await withCard();
  const reasons = [];
  const stop = session.onChange((_, reason) => reasons.push(reason));
  await session.unlockPassword(PASSWORD);
  clock.advance(110_000);
  session.touch();
  clock.advance(110_000);
  assert.equal(session.unlocked, true);
  clock.advance(10_001);
  assert.equal(session.unlocked, false);
  assert.deepEqual(reasons, ['unlocked', 'idle']);
  stop();
});

test('recovery phrase resets the master password; the old one stops working', async () => {
  const h = await harness();
  await h.session.setup(PASSWORD, PASSWORD, h.phrase);
  await h.session.addCard(DUMMY);
  h.session.lock();
  await h.session.recover(h.phrase, 'replacement password', 'replacement password');
  h.session.lock();
  await assert.rejects(h.session.unlockPassword(PASSWORD), /Incorrect/);
  await h.session.unlockPassword('replacement password');
  const id = h.session.state().cards[0].id;
  assert.equal((await h.session.reveal(id, { password: 'replacement password' })).secret.cardholder, 'Test User');
});

test('changing the diary phrase moves vault recovery to the new phrase in the same snapshot', async () => {
  const h = await harness();
  await h.session.setup(PASSWORD, PASSWORD, h.phrase);
  const newPhrase = generateRecoveryPhrase();
  // Even while the vault is unlocked, the new phrase must not become a reset
  // route without the master password.
  await assert.rejects(h.diary.changeRecoveryPhrase(newPhrase, records => h.session.diaryRotationTransform(records, { newPhrase }), await h.diary.confirmIdentity({ phrase: h.phrase })), /master password/);
  await assert.rejects(h.diary.changeRecoveryPhrase(newPhrase, records => h.session.diaryRotationTransform(records, { newPhrase, password: 'wrong password!!' }), await h.diary.confirmIdentity({ phrase: h.phrase })), /Incorrect/);
  await h.diary.verifyPhrase(h.phrase);
  h.session.lock();
  await h.diary.changeRecoveryPhrase(newPhrase, records => h.session.diaryRotationTransform(records, { newPhrase, password: PASSWORD }), await h.diary.confirmIdentity({ phrase: h.phrase }));
  const vault = h.diary.getRecords().cardVault;
  await unlockWithRecovery(vault, newPhrase);
  await assert.rejects(unlockWithRecovery(vault, h.phrase), /does not open/);
});
