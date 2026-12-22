import { generateMnemonic, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const iterations = 600000;
const dataContext = encoder.encode('my-financial-diary:v1:data');
const recoveryContext = encoder.encode('my-financial-diary:v1:recovery');
const passkeyContext = encoder.encode('my-financial-diary:v1:passkey');

function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}

function encode(bytes) {
  let value = '';
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value);
}

function decode(value, length) {
  if (typeof value !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('Invalid vault encoding.');
  }
  const bytes = Uint8Array.from(atob(value), character => character.charCodeAt(0));
  if (length !== undefined && bytes.length !== length) throw new Error('Invalid vault field length.');
  return bytes;
}

function normalizePhrase(phrase) {
  return typeof phrase === 'string' ? phrase.trim().toLowerCase().replace(/\s+/g, ' ') : '';
}

async function recoveryKey(phrase, salt) {
  const normalized = normalizePhrase(phrase);
  if (!validateMnemonic(normalized, wordlist) || normalized.split(' ').length !== 24) {
    throw new Error('Enter a valid 24-word recovery phrase.');
  }
  const material = await crypto.subtle.importKey('raw', encoder.encode(normalized), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function passkeyKey(prfOutput, salt) {
  if (!(prfOutput instanceof Uint8Array) || prfOutput.length !== 32) throw new Error('Passkey PRF output is unavailable.');
  const material = await crypto.subtle.importKey('raw', prfOutput, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: passkeyContext },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encrypt(key, bytes, context) {
  const iv = randomBytes(12);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: context }, key, bytes);
  return { iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) };
}

async function decrypt(key, value, context) {
  if (!value || typeof value !== 'object') throw new Error('Invalid encrypted vault field.');
  return new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(value.iv, 12), additionalData: context },
    key,
    decode(value.ciphertext)
  ));
}

function validateEnvelope(envelope) {
  if (!envelope || envelope.version !== 1 || !envelope.data || !envelope.recovery || !Array.isArray(envelope.passkeys)) {
    throw new Error('Unsupported or invalid vault format.');
  }
}

async function wrapKey(vaultKey, wrappingKey, context) {
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', vaultKey));
  try { return await encrypt(wrappingKey, raw, context); }
  finally { raw.fill(0); }
}

async function unwrapKey(wrapped, wrappingKey, context) {
  const raw = await decrypt(wrappingKey, wrapped, context);
  try {
    if (raw.length !== 32) throw new Error('Invalid vault key.');
    return await crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['encrypt', 'decrypt']);
  } finally { raw.fill(0); }
}

export function generateRecoveryPhrase() {
  return generateMnemonic(wordlist, 256);
}

export async function createVault(data, phrase) {
  const vaultKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const salt = randomBytes(32);
  const wrappingKey = await recoveryKey(phrase, salt);
  const recovery = { salt: encode(salt), ...(await wrapKey(vaultKey, wrappingKey, recoveryContext)) };
  const encrypted = await encrypt(vaultKey, encoder.encode(JSON.stringify(data)), dataContext);
  return { envelope: { version: 1, recovery, passkeys: [], data: encrypted }, vaultKey };
}

export async function unlockWithRecovery(envelope, phrase) {
  validateEnvelope(envelope);
  const wrappingKey = await recoveryKey(phrase, decode(envelope.recovery.salt, 32));
  return unwrapKey(envelope.recovery, wrappingKey, recoveryContext);
}

export async function addPasskey(envelope, vaultKey, credentialId, prfSalt, prfOutput) {
  validateEnvelope(envelope);
  if (!(credentialId instanceof Uint8Array) || credentialId.length === 0 || credentialId.length > 1024) throw new Error('Invalid passkey credential.');
  if (!(prfSalt instanceof Uint8Array) || prfSalt.length !== 32) throw new Error('Invalid passkey PRF input.');
  const id = encode(credentialId);
  if (envelope.passkeys.some(slot => slot.credentialId === id)) throw new Error('This passkey is already registered.');
  await readVault(envelope, vaultKey);
  const salt = randomBytes(32);
  const wrappingKey = await passkeyKey(prfOutput, salt);
  const slot = { credentialId: id, prfSalt: encode(prfSalt), salt: encode(salt), ...(await wrapKey(vaultKey, wrappingKey, passkeyContext)) };
  return { ...envelope, passkeys: [...envelope.passkeys, slot] };
}

export async function unlockWithPasskey(envelope, credentialId, prfOutput) {
  validateEnvelope(envelope);
  if (!(credentialId instanceof Uint8Array)) throw new Error('Invalid passkey credential.');
  const slot = envelope.passkeys.find(entry => entry.credentialId === encode(credentialId));
  if (!slot) throw new Error('Passkey is not registered for this vault.');
  const wrappingKey = await passkeyKey(prfOutput, decode(slot.salt, 32));
  return unwrapKey(slot, wrappingKey, passkeyContext);
}

export async function readVault(envelope, vaultKey) {
  validateEnvelope(envelope);
  return JSON.parse(decoder.decode(await decrypt(vaultKey, envelope.data, dataContext)));
}

export async function writeVault(envelope, vaultKey, data) {
  validateEnvelope(envelope);
  await readVault(envelope, vaultKey);
  return { ...envelope, data: await encrypt(vaultKey, encoder.encode(JSON.stringify(data)), dataContext) };
}
