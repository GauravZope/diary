const rpName = 'My Financial Diary';

function toBase64(bytes) {
  let value = '';
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value);
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

function toBase64Url(bytes) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function prfFirst(credential) {
  const first = credential.getClientExtensionResults?.().prf?.results?.first;
  if (!first) return null;
  const output = new Uint8Array(first instanceof ArrayBuffer ? first : first.buffer.slice(first.byteOffset, first.byteOffset + first.byteLength));
  return output.length === 32 ? output : null;
}

function friendly(error) {
  if (error?.name === 'NotAllowedError') return new Error('The passkey request was cancelled or timed out.');
  if (error?.name === 'InvalidStateError') return new Error('This device already has a passkey for this diary.');
  if (error?.name === 'SecurityError') return new Error('Passkeys require the app to be opened from its HTTPS address.');
  return error instanceof Error ? error : new Error('The passkey request failed.');
}

export function passkeysAvailable() {
  return Boolean(window.isSecureContext && window.PublicKeyCredential && navigator.credentials?.create && navigator.credentials?.get);
}

async function evaluate(credentialIds, prfSalt) {
  const allowCredentials = credentialIds.map(id => ({ type: 'public-key', id: fromBase64(id) }));
  const evalByCredential = Object.fromEntries(credentialIds.map((id, index) => [toBase64Url(fromBase64(id)), { first: prfSalt[index] }]));
  let credential;
  try {
    credential = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rpId: location.hostname,
        allowCredentials,
        userVerification: 'required',
        timeout: 120000,
        extensions: { prf: { evalByCredential } }
      }
    });
  } catch (error) { throw friendly(error); }
  if (!credential) throw new Error('No passkey was selected.');
  const output = prfFirst(credential);
  if (!output) throw new Error('This passkey or browser does not support the PRF extension needed to unlock the diary.');
  return { credentialId: new Uint8Array(credential.rawId), output };
}

export async function createPasskey(user) {
  if (!passkeysAvailable()) throw new Error('Passkeys are not available in this browser.');
  const prfSalt = crypto.getRandomValues(new Uint8Array(32));
  let credential;
  try {
    credential = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: rpName, id: location.hostname },
        user: { id: crypto.getRandomValues(new Uint8Array(32)), name: user.email || 'diary-user', displayName: user.name || user.email || 'Diary user' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
        timeout: 120000,
        extensions: { prf: { eval: { first: prfSalt } } }
      }
    });
  } catch (error) { throw friendly(error); }
  if (!credential) throw new Error('The passkey was not created.');
  const results = credential.getClientExtensionResults?.().prf;
  if (!results?.enabled && !results?.results) {
    throw new Error('This passkey or browser does not support the PRF extension. A passkey was created on your device but is not linked to the diary; you can delete it from your device settings.');
  }
  const credentialId = new Uint8Array(credential.rawId);
  let output = prfFirst(credential);
  if (!output) output = (await evaluate([toBase64(credentialId)], [prfSalt])).output;
  return { credentialId, prfSalt, output };
}

export async function authenticatePasskey(slots) {
  if (!passkeysAvailable()) throw new Error('Passkeys are not available in this browser.');
  return evaluate(slots.map(slot => slot.credentialId), slots.map(slot => fromBase64(slot.prfSalt)));
}

export { toBase64 as encodeCredentialId };
