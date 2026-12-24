// Financial (card) vault cryptography. Everything here runs in the browser;
// only the returned, encrypted vault object is ever persisted.
//
// Key hierarchy (see docs/financial-vault-security.md):
//   DEK  random AES-256-GCM key that encrypts each card's sensitive payload
//   R    random AES-256-GCM recovery key; wraps the DEK and is itself wrapped
//        by a key derived from the diary's 24-word recovery phrase (PBKDF2)
//   The DEK is also wrapped by Argon2id(master password) and, optionally, by
//   HKDF(passkey PRF output) for each enrolled passkey.
import { argon2idAsync } from '@noble/hashes/argon2.js';

export const CARD_VAULT_FORMAT = 'mfd-card-vault';
export const CARD_VAULT_VERSION = 1;
// OWASP's strongest listed Argon2id profile is m=46 MiB, t=1; this is stricter.
// Stored parameters below these floors are rejected rather than used.
export const ARGON2_DEFAULTS = Object.freeze({ name: 'argon2id', memoryKiB: 65536, iterations: 3, parallelism: 1 });
const ARGON2_LIMITS = { minMemory: 65536, maxMemory: 1048576, minIterations: 3, maxIterations: 10 };
const PBKDF2_ITERATIONS = 600000;
export const MIN_PASSWORD_LENGTH = 12;
const MAX_CARDS = 100;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const base64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export class CardVaultError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'CardVaultError';
    this.code = code;
  }
}

const randomBytes = length => crypto.getRandomValues(new Uint8Array(length));

function encode(bytes) {
  let value = '';
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value);
}

function decode(value, min, max = min) {
  if (typeof value !== 'string' || !base64.test(value)) throw new CardVaultError('invalid', 'Invalid vault encoding.');
  const bytes = Uint8Array.from(atob(value), character => character.charCodeAt(0));
  if (bytes.length < min || bytes.length > max) throw new CardVaultError('invalid', 'Invalid vault field length.');
  return bytes;
}

// The phrase slot only wraps R; R is bound to this vault by recovery.dek and recoveryKey.
const RECOVERY_CONTEXT = new TextEncoder().encode('my-financial-diary:card-vault:v1:recovery-phrase');
const context = (purpose, keyId, extra = '') => encoder.encode(`my-financial-diary:card-vault:v1:${purpose}:${keyId}${extra}`);

async function encrypt(key, bytes, aad) {
  const iv = randomBytes(12);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, bytes));
  return { iv: encode(iv), ciphertext: encode(ciphertext) };
}

async function decrypt(key, value, aad) {
  try {
    return new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: decode(value.iv, 12), additionalData: aad }, key, decode(value.ciphertext, 16, 1 << 20)));
  } catch (error) {
    if (error instanceof CardVaultError) throw error;
    throw new CardVaultError('unreadable', 'The vault could not be decrypted.', { cause: error });
  }
}

const newAesKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

async function wrap(key, wrappingKey, aad) {
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  try { return await encrypt(wrappingKey, raw, aad); } finally { raw.fill(0); }
}

async function unwrap(wrapped, wrappingKey, aad) {
  const raw = await decrypt(wrappingKey, wrapped, aad);
  try {
    if (raw.length !== 32) throw new CardVaultError('invalid', 'Invalid vault key.');
    return await crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['encrypt', 'decrypt']);
  } finally { raw.fill(0); }
}

function normalizePassword(password) {
  return typeof password === 'string' ? password.normalize('NFKC') : '';
}

export function passwordProblem(password) {
  const value = normalizePassword(password);
  if (value.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (value.length > 256) return 'Use at most 256 characters.';
  if (/^(.)\1+$/.test(value)) return 'Avoid repeating a single character.';
  if (/^\d+$/.test(value)) return 'Avoid using only digits.';
  return '';
}

function checkKdf(kdf) {
  if (!kdf || kdf.name !== 'argon2id' || kdf.parallelism !== 1 ||
      !Number.isSafeInteger(kdf.memoryKiB) || kdf.memoryKiB < ARGON2_LIMITS.minMemory || kdf.memoryKiB > ARGON2_LIMITS.maxMemory ||
      !Number.isSafeInteger(kdf.iterations) || kdf.iterations < ARGON2_LIMITS.minIterations || kdf.iterations > ARGON2_LIMITS.maxIterations) {
    throw new CardVaultError('invalid', 'The vault uses unsupported or weakened key-derivation settings.');
  }
}

async function passwordKey(password, salt, kdf) {
  checkKdf(kdf);
  const bytes = encoder.encode(normalizePassword(password));
  try {
    const derived = await argon2idAsync(bytes, salt, { t: kdf.iterations, m: kdf.memoryKiB, p: kdf.parallelism, dkLen: 32 });
    try { return await crypto.subtle.importKey('raw', derived, 'AES-GCM', false, ['encrypt', 'decrypt']); }
    finally { derived.fill(0); }
  } finally { bytes.fill(0); }
}

async function phraseKey(phrase, salt) {
  const normalized = typeof phrase === 'string' ? phrase.trim().toLowerCase().replace(/\s+/g, ' ') : '';
  if (normalized.split(' ').length !== 24) throw new CardVaultError('unreadable', 'Enter all 24 words of your recovery phrase.');
  const material = await crypto.subtle.importKey('raw', encoder.encode(normalized), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function passkeyKey(output, salt) {
  if (!(output instanceof Uint8Array) || output.length !== 32) throw new CardVaultError('unreadable', 'Passkey output is unavailable.');
  const material = await crypto.subtle.importKey('raw', output, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: encoder.encode('my-financial-diary:card-vault:v1:passkey') },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// ---- Structure validation -------------------------------------------------

function exact(value, names) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
}
function bytesOk(value, min, max = min) {
  try { decode(value, min, max); return true; } catch { return false; }
}
const sealedOk = value => exact(value, ['iv', 'ciphertext']) && bytesOk(value.iv, 12) && bytesOk(value.ciphertext, 16, 1 << 20);
const optionalText = (value, max) => typeof value === 'string' && value.length <= max;
const day = value => value === null || (Number.isSafeInteger(value) && value >= 1 && value <= 31);
const paise = value => value === null || (Number.isSafeInteger(value) && value >= 0 && value <= 1e13);
export const CARD_NETWORKS = Object.freeze(['Visa', 'Mastercard', 'RuPay', 'American Express', 'Diners Club', 'Discover', 'JCB', 'Other']);
const SUMMARY_FIELDS = ['kind', 'bank', 'variant', 'network', 'last4', 'billingDay', 'dueDay', 'annualFeePaise'];
// `cvv` was added later; payloads written before it have one value fewer.
const SECRET_FIELDS = ['cardholder', 'number', 'expiry', 'creditLimitPaise', 'notes', 'cvv'];
const LEGACY_SECRET_LENGTH = SECRET_FIELDS.length - 1;

function summaryOk(summary) {
  return exact(summary, SUMMARY_FIELDS) && (summary.kind === 'credit' || summary.kind === 'debit') &&
    optionalText(summary.bank, 60) && summary.bank.trim() !== '' && optionalText(summary.variant, 40) &&
    CARD_NETWORKS.includes(summary.network) && /^\d{4}$/.test(summary.last4) &&
    day(summary.billingDay) && day(summary.dueDay) && paise(summary.annualFeePaise);
}

export function validCardVault(vault) {
  if (!exact(vault, ['format', 'version', 'keyId', 'kdf', 'password', 'recovery', 'recoveryKey', 'passkeys', 'cards']) ||
      vault.format !== CARD_VAULT_FORMAT || vault.version !== CARD_VAULT_VERSION || !uuid.test(vault.keyId)) return false;
  try { checkKdf(vault.kdf); } catch { return false; }
  if (!exact(vault.kdf, ['name', 'memoryKiB', 'iterations', 'parallelism'])) return false;
  if (!exact(vault.password, ['salt', 'iv', 'ciphertext']) || !bytesOk(vault.password.salt, 16, 64) || !sealedOk({ iv: vault.password.iv, ciphertext: vault.password.ciphertext })) return false;
  if (!exact(vault.recovery, ['salt', 'iv', 'ciphertext', 'dek']) || !bytesOk(vault.recovery.salt, 32) ||
      !sealedOk({ iv: vault.recovery.iv, ciphertext: vault.recovery.ciphertext }) || !sealedOk(vault.recovery.dek)) return false;
  if (!sealedOk(vault.recoveryKey)) return false;
  if (!Array.isArray(vault.passkeys) || vault.passkeys.length > 20 || !vault.passkeys.every(slot =>
    exact(slot, ['credentialId', 'prfSalt', 'salt', 'iv', 'ciphertext']) && bytesOk(slot.credentialId, 1, 1024) &&
    bytesOk(slot.prfSalt, 32) && bytesOk(slot.salt, 32) && sealedOk({ iv: slot.iv, ciphertext: slot.ciphertext }))) return false;
  if (!Array.isArray(vault.cards) || vault.cards.length > MAX_CARDS) return false;
  const ids = new Set();
  return vault.cards.every(card => exact(card, ['id', 'summary', 'payload']) && uuid.test(card.id) &&
    !ids.has(card.id) && ids.add(card.id) && summaryOk(card.summary) && sealedOk(card.payload));
}

function assertVault(vault) {
  if (!validCardVault(vault)) throw new CardVaultError('invalid', 'The financial vault has an invalid or unsupported format.');
}

// ---- Card input -----------------------------------------------------------

export function luhnValid(number) {
  if (!/^\d{12,19}$/.test(number)) return false;
  let sum = 0;
  for (let i = 0; i < number.length; i++) {
    let digit = Number(number[number.length - 1 - i]);
    if (i % 2) { digit *= 2; if (digit > 9) digit -= 9; }
    sum += digit;
  }
  return sum % 10 === 0;
}

export function detectNetwork(number) {
  const digits = String(number || '').replace(/\D/g, '');
  const prefix = n => Number(digits.slice(0, n));
  if (/^4/.test(digits)) return 'Visa';
  if (/^3[47]/.test(digits)) return 'American Express';
  if (/^(30[0-5]|36|38|39)/.test(digits)) return 'Diners Club';
  if (/^35(2[89]|[3-8])/.test(digits)) return 'JCB';
  if ((prefix(2) >= 51 && prefix(2) <= 55) || (prefix(4) >= 2221 && prefix(4) <= 2720)) return 'Mastercard';
  if (/^(60|65|81|82|508|353|356)/.test(digits)) return 'RuPay';
  if (/^6011/.test(digits)) return 'Discover';
  return digits.length >= 4 ? 'Other' : '';
}

const text = (value, max, label, required = false) => {
  const result = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (required && !result) throw new CardVaultError('input', `${label} is required.`);
  if (result.length > max) throw new CardVaultError('input', `${label} must be at most ${max} characters.`);
  return result;
};
const dayOf = (value, label) => {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 31) throw new CardVaultError('input', `${label} must be a day from 1 to 31.`);
  return number;
};
const rupeesToPaise = (value, label) => {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(String(value).replace(/[,₹\s]/g, ''));
  if (!Number.isFinite(number) || number < 0 || number > 1e11) throw new CardVaultError('input', `${label} must be a positive amount.`);
  return Math.round(number * 100);
};

// Validates form input. `previous` (a decrypted card) lets an edit keep the
// stored card number when the number field is left blank.
export function normalizeCard(input, previous = null, now = new Date()) {
  if (!input || typeof input !== 'object') throw new CardVaultError('input', 'Card details are required.');
  for (const forbidden of ['pin', 'otp']) {
    if (Object.hasOwn(input, forbidden)) throw new CardVaultError('input', 'ATM PIN and OTP are never stored.');
  }
  const kind = input.kind === 'debit' ? 'debit' : input.kind === 'credit' ? 'credit' : null;
  if (!kind) throw new CardVaultError('input', 'Choose credit or debit card.');
  let number = typeof input.number === 'string' ? input.number.replace(/[\s-]/g, '') : '';
  if (!number && previous) number = previous.secret.number;
  if (!/^\d{12,19}$/.test(number) || !luhnValid(number)) throw new CardVaultError('input', 'Enter a valid 12–19 digit card number.');
  const expiry = typeof input.expiry === 'string' ? input.expiry.trim() : '';
  const match = /^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/.exec(expiry);
  if (!match) throw new CardVaultError('input', 'Enter the expiry as MM/YY.');
  const expiryValue = `${match[1]}/${match[2]}`;
  const year = 2000 + Number(match[2]);
  if (year > now.getFullYear() + 25) throw new CardVaultError('input', 'The expiry year is too far in the future.');
  const network = CARD_NETWORKS.includes(input.network) ? input.network : (detectNetwork(number) || 'Other');
  // Blank keeps the saved CVV on edit; `clearCvv` removes it.
  let cvv = typeof input.cvv === 'string' ? input.cvv.trim() : '';
  if (!cvv && previous && !input.clearCvv) cvv = previous.secret.cvv || '';
  const cvvLength = network === 'American Express' ? 4 : 3;
  if (cvv && !new RegExp(`^\\d{${cvvLength}}$`).test(cvv)) throw new CardVaultError('input', `Enter the ${cvvLength}-digit CVV, or leave it blank.`);
  const summary = {
    kind,
    bank: text(input.bank, 60, 'Bank name', true),
    variant: text(input.variant, 40, 'Card variant'),
    network,
    last4: number.slice(-4),
    billingDay: kind === 'credit' ? dayOf(input.billingDay, 'Billing date') : null,
    dueDay: kind === 'credit' ? dayOf(input.dueDay, 'Payment due date') : null,
    annualFeePaise: rupeesToPaise(input.annualFee, 'Annual fee')
  };
  const secret = {
    cardholder: text(input.cardholder, 60, 'Cardholder name', true),
    number,
    expiry: expiryValue,
    creditLimitPaise: kind === 'credit' ? rupeesToPaise(input.creditLimit, 'Credit limit') : null,
    notes: typeof input.notes === 'string' ? input.notes.trim().slice(0, 500) : '',
    cvv
  };
  return { summary, secret };
}

// ---- Vault lifecycle ------------------------------------------------------

const summaryAad = (keyId, id, summary) => context('card', keyId, `:${id}:${JSON.stringify(SUMMARY_FIELDS.map(name => summary[name]))}`);

async function verifyKeys(vault, keys) {
  const raw = await decrypt(keys.dek, vault.recoveryKey, context('recovery-key', vault.keyId));
  raw.fill(0);
}

async function buildKeySlots(keyId, dek, recoveryKey, password, kdf) {
  const salt = randomBytes(16);
  const pwKey = await passwordKey(password, salt, kdf);
  return {
    password: { salt: encode(salt), ...(await wrap(dek, pwKey, context('password', keyId))) },
    recoveryDek: await wrap(dek, recoveryKey, context('recovery-dek', keyId)),
    recoveryKey: await wrap(recoveryKey, dek, context('recovery-key', keyId))
  };
}

async function recoverySlot(recoveryKey, phrase) {
  const salt = randomBytes(32);
  const key = await phraseKey(phrase, salt);
  return { salt: encode(salt), ...(await wrap(recoveryKey, key, RECOVERY_CONTEXT)) };
}

export async function createCardVault(password, phrase, kdf = ARGON2_DEFAULTS) {
  const problem = passwordProblem(password);
  if (problem) throw new CardVaultError('input', problem);
  const keyId = crypto.randomUUID();
  const dek = await newAesKey();
  const recoveryKey = await newAesKey();
  const slots = await buildKeySlots(keyId, dek, recoveryKey, password, { ...kdf });
  const recovery = { ...(await recoverySlot(recoveryKey, phrase)), dek: slots.recoveryDek };
  const vault = { format: CARD_VAULT_FORMAT, version: CARD_VAULT_VERSION, keyId, kdf: { ...kdf }, password: slots.password, recovery, recoveryKey: slots.recoveryKey, passkeys: [], cards: [] };
  assertVault(vault);
  return { vault, keys: { dek, recoveryKey } };
}

async function keysFromDek(vault, dek) {
  const recoveryKey = await unwrap(vault.recoveryKey, dek, context('recovery-key', vault.keyId));
  return { dek, recoveryKey };
}

export async function unlockWithPassword(vault, password) {
  assertVault(vault);
  try {
    const key = await passwordKey(password, decode(vault.password.salt, 16, 64), vault.kdf);
    return await keysFromDek(vault, await unwrap(vault.password, key, context('password', vault.keyId)));
  } catch (error) {
    if (error instanceof CardVaultError && error.code === 'invalid') throw error;
    throw new CardVaultError('unreadable', 'Incorrect master password.', { cause: error });
  }
}

export async function unlockWithRecovery(vault, phrase) {
  assertVault(vault);
  try {
    const key = await phraseKey(phrase, decode(vault.recovery.salt, 32));
    const recoveryKey = await unwrap(vault.recovery, key, RECOVERY_CONTEXT);
    const dek = await unwrap(vault.recovery.dek, recoveryKey, context('recovery-dek', vault.keyId));
    await verifyKeys(vault, { dek });
    return { dek, recoveryKey };
  } catch (error) {
    if (error instanceof CardVaultError && error.code === 'invalid') throw error;
    throw new CardVaultError('unreadable', 'That recovery phrase does not open this vault.', { cause: error });
  }
}

export async function unlockWithPasskey(vault, credentialId, output) {
  assertVault(vault);
  const slot = vault.passkeys.find(entry => entry.credentialId === credentialId);
  if (!slot) throw new CardVaultError('unreadable', 'This passkey is not enrolled for the vault.');
  try {
    const key = await passkeyKey(output, decode(slot.salt, 32));
    return await keysFromDek(vault, await unwrap(slot, key, context('passkey', vault.keyId, `:${slot.credentialId}`)));
  } catch (error) {
    throw new CardVaultError('unreadable', 'The passkey could not open the vault.', { cause: error });
  }
}

export async function addPasskeySlot(vault, keys, credentialId, prfSalt, output) {
  assertVault(vault);
  await verifyKeys(vault, keys);
  if (!bytesOk(credentialId, 1, 1024) || !(prfSalt instanceof Uint8Array) || prfSalt.length !== 32) {
    throw new CardVaultError('input', 'Invalid passkey.');
  }
  const salt = randomBytes(32);
  const key = await passkeyKey(output, salt);
  const slot = { credentialId, prfSalt: encode(prfSalt), salt: encode(salt), ...(await wrap(keys.dek, key, context('passkey', vault.keyId, `:${credentialId}`))) };
  const next = { ...vault, passkeys: [...vault.passkeys.filter(entry => entry.credentialId !== credentialId), slot] };
  assertVault(next);
  return next;
}

export function removePasskeySlots(vault) {
  assertVault(vault);
  return { ...vault, passkeys: [] };
}

// Replaces the recovery-phrase slot (for example after the diary phrase changes).
export async function rewrapRecovery(vault, keys, phrase) {
  assertVault(vault);
  await verifyKeys(vault, keys);
  const next = { ...vault, recovery: { ...(await recoverySlot(keys.recoveryKey, phrase)), dek: vault.recovery.dek } };
  assertVault(next);
  return next;
}

// Key rotation: new DEK and key id, every card re-encrypted, a new password
// slot, recovery re-pointed at the new DEK. Passkey slots are dropped because
// they cannot be re-wrapped without a new fingerprint check.
export async function rotateCardVault(vault, keys, newPassword, kdf = ARGON2_DEFAULTS) {
  assertVault(vault);
  await verifyKeys(vault, keys);
  const problem = passwordProblem(newPassword);
  if (problem) throw new CardVaultError('input', problem);
  const keyId = crypto.randomUUID();
  const dek = await newAesKey();
  const cards = [];
  for (const card of vault.cards) {
    const secret = await openPayload(vault, keys, card);
    cards.push(await sealCard(keyId, dek, card.id, card.summary, secret));
  }
  const slots = await buildKeySlots(keyId, dek, keys.recoveryKey, newPassword, { ...kdf });
  // The phrase slot wraps R, which survives rotation, so it is kept as-is.
  const { salt, iv, ciphertext } = vault.recovery;
  const next = { format: CARD_VAULT_FORMAT, version: CARD_VAULT_VERSION, keyId, kdf: { ...kdf }, password: slots.password, recovery: { salt, iv, ciphertext, dek: slots.recoveryDek }, recoveryKey: slots.recoveryKey, passkeys: [], cards };
  assertVault(next);
  return { vault: next, keys: { dek, recoveryKey: keys.recoveryKey } };
}

async function sealCard(keyId, dek, id, summary, secret) {
  const bytes = encoder.encode(JSON.stringify(SECRET_FIELDS.map(name => secret[name])));
  try { return { id, summary: { ...summary }, payload: await encrypt(dek, bytes, summaryAad(keyId, id, summary)) }; }
  finally { bytes.fill(0); }
}

async function openPayload(vault, keys, card) {
  const bytes = await decrypt(keys.dek, card.payload, summaryAad(vault.keyId, card.id, card.summary));
  try {
    const values = JSON.parse(decoder.decode(bytes));
    if (!Array.isArray(values) || (values.length !== SECRET_FIELDS.length && values.length !== LEGACY_SECRET_LENGTH)) throw new CardVaultError('invalid', 'Invalid card payload.');
    const secret = Object.fromEntries(SECRET_FIELDS.map((name, index) => [name, values[index]]));
    if (typeof secret.cvv !== 'string') secret.cvv = '';
    return secret;
  } finally { bytes.fill(0); }
}

export async function putCard(vault, keys, input, id = null) {
  assertVault(vault);
  await verifyKeys(vault, keys);
  const existing = id ? vault.cards.find(card => card.id === id) : null;
  if (id && !existing) throw new CardVaultError('missing', 'That card no longer exists.');
  if (!id && vault.cards.length >= MAX_CARDS) throw new CardVaultError('input', `The vault holds at most ${MAX_CARDS} cards.`);
  const previous = existing ? { summary: existing.summary, secret: await openPayload(vault, keys, existing) } : null;
  const { summary, secret } = normalizeCard(input, previous);
  const cardId = id || crypto.randomUUID();
  const sealed = await sealCard(vault.keyId, keys.dek, cardId, summary, secret);
  const cards = existing ? vault.cards.map(card => card.id === id ? sealed : card) : [...vault.cards, sealed];
  const next = { ...vault, cards };
  assertVault(next);
  return next;
}

export async function readCard(vault, keys, id) {
  assertVault(vault);
  const card = vault.cards.find(entry => entry.id === id);
  if (!card) throw new CardVaultError('missing', 'That card no longer exists.');
  return { id, summary: { ...card.summary }, secret: await openPayload(vault, keys, card) };
}

export function deleteCard(vault, id) {
  assertVault(vault);
  if (!vault.cards.some(card => card.id === id)) throw new CardVaultError('missing', 'That card no longer exists.');
  return { ...vault, cards: vault.cards.filter(card => card.id !== id) };
}

export function cardSummaries(vault) {
  if (!vault) return [];
  assertVault(vault);
  return vault.cards.map(card => ({ id: card.id, ...card.summary }));
}

export async function checkKeys(vault, keys) {
  assertVault(vault);
  await verifyKeys(vault, keys);
}
