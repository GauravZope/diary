import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPasskey, createVault, generateRecoveryPhrase, readVault,
  unlockWithPasskey, unlockWithRecovery, writeVault
} from './vault-crypto.mjs';

test('a generated recovery phrase unlocks encrypted records and detects tampering', async () => {
  const phrase = generateRecoveryPhrase();
  const initial = { expenses: [{ name: 'Fictional groceries', paise: 12345 }] };
  const { envelope, vaultKey } = await createVault(initial, phrase);
  assert.equal(phrase.split(' ').length, 24);
  assert.equal(JSON.stringify(envelope).includes('Fictional groceries'), false);
  assert.equal(JSON.stringify(envelope).includes(phrase), false);
  const unlocked = await unlockWithRecovery(envelope, phrase);
  assert.deepEqual(await readVault(envelope, unlocked), initial);
  const updated = await writeVault(envelope, vaultKey, { expenses: [] });
  assert.notEqual(updated.data.iv, envelope.data.iv);
  assert.deepEqual(await readVault(updated, unlocked), { expenses: [] });
  const bytes = Uint8Array.from(atob(updated.data.ciphertext), character => character.charCodeAt(0));
  bytes[0] ^= 1;
  const tampered = { ...updated, data: { ...updated.data, ciphertext: btoa(String.fromCharCode(...bytes)) } };
  await assert.rejects(readVault(tampered, unlocked));
  await assert.rejects(unlockWithRecovery(envelope, generateRecoveryPhrase()));
});

test('a registered PRF output unlocks the same vault without the recovery phrase', async () => {
  const phrase = generateRecoveryPhrase();
  const { envelope, vaultKey } = await createVault({ investments: [] }, phrase);
  const credential = crypto.getRandomValues(new Uint8Array(32));
  const input = crypto.getRandomValues(new Uint8Array(32));
  const output = crypto.getRandomValues(new Uint8Array(32));
  const updated = await addPasskey(envelope, vaultKey, credential, input, output);
  const unlocked = await unlockWithPasskey(updated, credential, output);
  assert.deepEqual(await readVault(updated, unlocked), { investments: [] });
  await assert.rejects(unlockWithPasskey(updated, credential, crypto.getRandomValues(new Uint8Array(32))));
  await assert.rejects(addPasskey(updated, vaultKey, credential, input, output), /already registered/);
  assert.deepEqual(await readVault(envelope, await unlockWithRecovery(envelope, phrase)), { investments: [] });
  const other = await createVault({ investments: [] }, generateRecoveryPhrase());
  await assert.rejects(writeVault(envelope, other.vaultKey, { investments: ['would lose access'] }));
  await assert.rejects(addPasskey(envelope, other.vaultKey, credential, input, output));
});
