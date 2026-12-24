import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addPasskeySlot, cardSummaries, createCardVault, deleteCard, detectNetwork, luhnValid, normalizeCard, putCard,
  readCard, removePasskeySlots, rewrapRecovery, rotateCardVault, unlockWithPasskey, unlockWithPassword,
  unlockWithRecovery, validCardVault
} from './card-vault-crypto.mjs';

const PHRASE = Array.from({ length: 24 }, (_, index) => `word${index}`).join(' ');
const OTHER_PHRASE = Array.from({ length: 24 }, (_, index) => `other${index}`).join(' ');
const PASSWORD = 'correct horse battery';
// Test-only dummy data (Visa and RuPay test numbers).
const DUMMY = { kind: 'credit', bank: 'HDFC Bank', variant: 'Regalia', cardholder: 'Test User', number: '4111 1111 1111 1111', expiry: '08/29', creditLimit: '250000', billingDay: '12', dueDay: '2', annualFee: '999', notes: 'dummy' };

let shared;
async function fixture() {
  if (!shared) {
    const { vault, keys } = await createCardVault(PASSWORD, PHRASE);
    shared = { vault: await putCard(vault, keys, DUMMY), keys };
  }
  return shared;
}
const clone = value => JSON.parse(JSON.stringify(value));

test('card input validation rejects PIN/OTP, bad CVVs and bad numbers', () => {
  assert.equal(luhnValid('4111111111111111'), true);
  assert.equal(luhnValid('4111111111111112'), false);
  assert.equal(detectNetwork('5105105105105100'), 'Mastercard');
  assert.equal(detectNetwork('6521000000000005'), 'RuPay');
  assert.equal(normalizeCard({ ...DUMMY, cvv: '123' }).secret.cvv, '123');
  assert.equal(normalizeCard(DUMMY).secret.cvv, '');
  assert.throws(() => normalizeCard({ ...DUMMY, cvv: '12' }), /3-digit CVV/);
  assert.throws(() => normalizeCard({ ...DUMMY, cvv: '1234' }), /3-digit CVV/);
  assert.throws(() => normalizeCard({ ...DUMMY, cvv: '12a' }), /3-digit CVV/);
  assert.equal(normalizeCard({ ...DUMMY, number: '378282246310005', cvv: '1234' }).secret.cvv, '1234');
  assert.throws(() => normalizeCard({ ...DUMMY, number: '378282246310005', cvv: '123' }), /4-digit CVV/);
  assert.throws(() => normalizeCard({ ...DUMMY, otp: '123456' }), /never stored/);
  assert.throws(() => normalizeCard({ ...DUMMY, pin: '1234' }), /never stored/);
  assert.throws(() => normalizeCard({ ...DUMMY, number: '4111 1111 1111 1112' }), /valid/);
  assert.throws(() => normalizeCard({ ...DUMMY, expiry: '13/29' }), /MM\/YY/);
  const debit = normalizeCard({ ...DUMMY, kind: 'debit' });
  assert.equal(debit.secret.creditLimitPaise, null);
  assert.equal(debit.summary.billingDay, null);
  const credit = normalizeCard(DUMMY);
  assert.equal(credit.summary.last4, '1111');
  assert.equal(credit.summary.annualFeePaise, 99900);
});

test('weak master passwords are refused', async () => {
  await assert.rejects(createCardVault('short', PHRASE), /at least 12/);
  await assert.rejects(createCardVault('111111111111111', PHRASE), /repeating|digits/);
});

test('persisted vault contains no plaintext card details', async () => {
  const { vault } = await fixture();
  assert.equal(validCardVault(vault), true);
  const json = JSON.stringify(vault);
  for (const secret of ['4111111111111111', '4111 1111', 'Test User', '08/29', '25000000', 'dummy', PASSWORD, 'word0']) {
    assert.equal(json.includes(secret), false, `found ${secret}`);
  }
  assert.deepEqual(cardSummaries(vault).map(card => card.last4), ['1111']);
});

test('password unlock decrypts, wrong password fails', async () => {
  const { vault } = await fixture();
  const keys = await unlockWithPassword(vault, PASSWORD);
  const card = await readCard(vault, keys, vault.cards[0].id);
  assert.equal(card.secret.number, '4111111111111111');
  assert.equal(card.secret.creditLimitPaise, 25000000);
  await assert.rejects(unlockWithPassword(vault, 'incorrect password!'), /Incorrect master password/);
});

test('tampering with ciphertext, summary or AAD context is detected', async () => {
  const { vault, keys } = await fixture();
  const id = vault.cards[0].id;
  const flipped = clone(vault);
  const bytes = Buffer.from(flipped.cards[0].payload.ciphertext, 'base64');
  bytes[0] ^= 1;
  flipped.cards[0].payload.ciphertext = bytes.toString('base64');
  await assert.rejects(readCard(flipped, keys, id), /could not be decrypted/);

  const relabelled = clone(vault);
  relabelled.cards[0].summary.last4 = '9999';
  await assert.rejects(readCard(relabelled, keys, id), /could not be decrypted/);

  const swappedId = clone(vault);
  swappedId.cards[0].id = crypto.randomUUID();
  await assert.rejects(readCard(swappedId, keys, swappedId.cards[0].id), /could not be decrypted/);

  const passwordSlot = clone(vault);
  passwordSlot.password.iv = Buffer.alloc(12).toString('base64');
  await assert.rejects(unlockWithPassword(passwordSlot, PASSWORD), /Incorrect/);
});

test('weakened or unknown KDF settings are rejected, never downgraded', async () => {
  const { vault } = await fixture();
  for (const kdf of [{ ...vault.kdf, memoryKiB: 1024 }, { ...vault.kdf, iterations: 1 }, { ...vault.kdf, name: 'pbkdf2' }, { ...vault.kdf, parallelism: 4 }]) {
    const weak = { ...clone(vault), kdf };
    assert.equal(validCardVault(weak), false);
    await assert.rejects(unlockWithPassword(weak, PASSWORD), /invalid or unsupported/);
  }
  const extra = { ...clone(vault), cards: [{ ...clone(vault.cards[0]), summary: { ...vault.cards[0].summary, cvv: '123' } }] };
  assert.equal(validCardVault(extra), false);
});

test('nonces and salts are unique', async () => {
  const { vault, keys } = await fixture();
  let next = vault;
  for (let i = 0; i < 5; i++) next = await putCard(next, keys, DUMMY);
  const ivs = [next.password.iv, next.recovery.iv, next.recovery.dek.iv, next.recoveryKey.iv, ...next.cards.map(card => card.payload.iv)];
  assert.equal(new Set(ivs).size, ivs.length);
  const ciphertexts = next.cards.map(card => card.payload.ciphertext);
  assert.equal(new Set(ciphertexts).size, ciphertexts.length);
  const other = await createCardVault(PASSWORD, PHRASE);
  assert.notEqual(other.vault.password.salt, vault.password.salt);
  assert.notEqual(other.vault.keyId, vault.keyId);
});

test('edit keeps the stored number when left blank; delete removes the card', async () => {
  const { vault, keys } = await fixture();
  const id = vault.cards[0].id;
  const edited = await putCard(vault, keys, { ...DUMMY, number: '', bank: 'ICICI Bank' }, id);
  const card = await readCard(edited, keys, id);
  assert.equal(card.summary.bank, 'ICICI Bank');
  assert.equal(card.secret.number, '4111111111111111');
  assert.equal(deleteCard(edited, id).cards.length, 0);
});

test('recovery phrase opens the vault and survives rotation; old password stops working', async () => {
  const { vault, keys } = await fixture();
  await assert.rejects(unlockWithRecovery(vault, OTHER_PHRASE), /does not open/);
  const recovered = await unlockWithRecovery(vault, PHRASE);
  const rotated = await rotateCardVault(vault, recovered, 'a brand new password');
  assert.notEqual(rotated.vault.keyId, vault.keyId);
  assert.notEqual(rotated.vault.cards[0].payload.ciphertext, vault.cards[0].payload.ciphertext);
  await assert.rejects(unlockWithPassword(rotated.vault, PASSWORD), /Incorrect/);
  const reopened = await unlockWithPassword(rotated.vault, 'a brand new password');
  assert.equal((await readCard(rotated.vault, reopened, vault.cards[0].id)).secret.number, '4111111111111111');
  // The old DEK cannot read the rotated vault.
  await assert.rejects(readCard(rotated.vault, keys, vault.cards[0].id), /could not be decrypted/);
  const viaPhrase = await unlockWithRecovery(rotated.vault, PHRASE);
  assert.equal((await readCard(rotated.vault, viaPhrase, vault.cards[0].id)).secret.cardholder, 'Test User');
});

test('recovery can be rewrapped for a new diary phrase', async () => {
  const { vault, keys } = await fixture();
  const next = await rewrapRecovery(vault, keys, OTHER_PHRASE);
  await assert.rejects(unlockWithRecovery(next, PHRASE), /does not open/);
  await unlockWithRecovery(next, OTHER_PHRASE);
});

test('passkey slots unlock with the right PRF output only', async () => {
  const { vault, keys } = await fixture();
  const output = crypto.getRandomValues(new Uint8Array(32));
  const credentialId = Buffer.from('credential-1').toString('base64');
  const withPasskey = await addPasskeySlot(vault, keys, credentialId, crypto.getRandomValues(new Uint8Array(32)), output);
  const unlocked = await unlockWithPasskey(withPasskey, credentialId, output);
  assert.equal((await readCard(withPasskey, unlocked, vault.cards[0].id)).secret.expiry, '08/29');
  await assert.rejects(unlockWithPasskey(withPasskey, credentialId, crypto.getRandomValues(new Uint8Array(32))), /could not open/);
  await assert.rejects(unlockWithPasskey(removePasskeySlots(withPasskey), credentialId, output), /not enrolled/);
});

test('keys from another vault are refused', async () => {
  const { vault } = await fixture();
  const other = await createCardVault('another long password', PHRASE);
  await assert.rejects(putCard(vault, other.keys, DUMMY), /could not be decrypted/);
});

test('CVV is encrypted, kept on edit when left blank, and can be cleared', async () => {
  const { vault: empty, keys } = await createCardVault(PASSWORD, PHRASE);
  let vault = await putCard(empty, keys, { ...DUMMY, cvv: '739' });
  const id = vault.cards[0].id;
  assert.equal(JSON.stringify(vault).includes('739'), false);
  assert.equal(Object.hasOwn(cardSummaries(vault)[0], 'cvv'), false);
  assert.equal((await readCard(vault, keys, id)).secret.cvv, '739');
  vault = await putCard(vault, keys, { ...DUMMY, number: '', cvv: '' }, id);
  assert.equal((await readCard(vault, keys, id)).secret.cvv, '739');
  vault = await putCard(vault, keys, { ...DUMMY, number: '', cvv: '', clearCvv: true }, id);
  assert.equal((await readCard(vault, keys, id)).secret.cvv, '');
});

test('cards saved before CVV support still open', async () => {
  const { vault: empty, keys } = await createCardVault(PASSWORD, PHRASE);
  const vault = await putCard(empty, keys, DUMMY);
  const card = vault.cards[0];
  // Re-seal the payload in the earlier five-field layout.
  const aad = new TextEncoder().encode(`my-financial-diary:card-vault:v1:card:${vault.keyId}:${card.id}:${JSON.stringify(['kind', 'bank', 'variant', 'network', 'last4', 'billingDay', 'dueDay', 'annualFeePaise'].map(name => card.summary[name]))}`);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const legacy = new TextEncoder().encode(JSON.stringify(['Test User', '4111111111111111', '08/29', 25000000, 'dummy']));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, keys.dek, legacy));
  const b64 = bytes => Buffer.from(bytes).toString('base64');
  const old = { ...vault, cards: [{ ...card, payload: { iv: b64(iv), ciphertext: b64(ciphertext) } }] };
  const opened = await readCard(old, keys, card.id);
  assert.equal(opened.secret.number, '4111111111111111');
  assert.equal(opened.secret.cvv, '');
});
