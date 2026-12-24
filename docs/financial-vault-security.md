# Financial Vault: threat model and encryption design

The Financial Vault stores credit and debit card details inside the encrypted
diary, behind a second, independent master password. This document describes
what it protects against, how keys are derived and stored, how it was tested
and what it does **not** protect against.

No independent security review, penetration test or cryptographic audit has
been performed. The vault is not PCI DSS compliant or RBI certified, and nothing
here claims that it is secure. Use dummy card data until it has been
independently reviewed.

## Scope and code

| File | Purpose |
|---|---|
| `card-vault-crypto.mjs` | Key derivation, key wrapping, card encryption, strict format validation, card input rules. No DOM or network access. |
| `card-vault-session.mjs` | Holds unwrapped keys in memory only; enforces re-authentication, idle lock and locking on diary lock, logout or page close. |
| `card-vault.page.js`, `card-vault.css` | Vault UI on **Bank & cards**. Builds the DOM with `textContent` only. |
| `app-entry.mjs` | Connects the session to Drive saves, the diary's recovery phrase and passkeys. Never passes `records.cardVault` to screens. |
| `vault-sync.mjs` | Diary key rotation calls a transform so the vault's recovery slot and fingerprint slots stay consistent with the diary. |

Cryptography comes from the browser's Web Crypto API (AES-256-GCM, PBKDF2,
HKDF, random numbers) and the audited [`@noble/hashes`](https://github.com/paulmillr/noble-hashes)
library (Argon2id), pinned to an exact version and bundled into
`assets/diary-core.js`. There is no custom cipher or hash code.

## Threat model

Assets: card number, cardholder name, expiry, credit limit and notes (secret);
bank, variant, network, last four digits, billing/due day and annual fee
(summary); the master password, vault data-encryption key (DEK) and recovery
key.

| Threat | Mitigation | Residual risk |
|---|---|---|
| Google Drive or Google account access, or a stolen backup file | Everything is inside the diary's AES-256-GCM snapshot, and card secrets are additionally encrypted with the vault DEK, which is only wrapped by the master password, the recovery phrase or a passkey. | Offline guessing of a weak master password (Argon2id slows it; at least 12 characters are required). |
| Someone with the diary unlocked (shared or unattended device) | The vault has its own password and locks after 2 minutes of inactivity, on diary lock, logout and page close. Revealing, editing or deleting a card asks for the password or fingerprint again. Adding fingerprint unlock and moving vault recovery to a new diary phrase require the master password itself (an unlocked session or existing passkey is not enough), so a borrowed session cannot add a lasting way in. Revealed details hide after 15 seconds or when the tab is hidden. | Summary fields (bank, last four, dates, fee) are visible to anyone who unlocks the diary. |
| Modified ciphertext or summary | AES-GCM authenticates every blob. Card payloads bind the vault key ID, card ID and every summary value as additional authenticated data, so changing a summary, moving a payload to another card or swapping keys fails. | None known. |
| Downgrade by editing stored parameters | Argon2id parameters below 64 MiB memory, 3 iterations or 1 lane (or above sane maximums) are rejected; the vault becomes unreadable rather than weaker. Unknown fields or versions are rejected. | None known. |
| Rolled-back Drive snapshot | Not detected (same as the diary). An older snapshot could bring back a deleted card or an older password. | Open. |
| Malicious or compromised script on the same origin | Strict CSP: scripts only from listed files on this site and Google Identity Services; Netlify-injected `/.netlify/` scripts are blocked; no inline scripts; no third-party analytics or session recording anywhere in the app. | A compromised deploy, Netlify account or GitHub account can ship code that reads cards while the vault is unlocked. |
| XSS through card fields | Card text is only written with `textContent`; inputs are length-limited and normalised. | None known. |
| Leaks via logs, errors, caches, print | No logging of vault data; error messages are fixed strings; the vault is hidden when printing; data lives only in the encrypted Drive file, never in localStorage, sessionStorage or the HTTP cache. | Browser memory, swap and crash dumps may contain decrypted values while unlocked. |
| Malware, keyloggers, browser extensions | Out of scope. | They can capture the master password and revealed details. |

CVV is optional (at the owner's request). It is stored only inside the
encrypted card payload, never in the summary, and is shown only after
re-authentication, like the full number. 3 digits are required (4 for American
Express). The edit form (opened only after re-authentication) is prefilled
with the saved number and CVV; clearing the CVV field removes it. Payloads written before CVV support have five fields and are read
with an empty CVV. Every lock (idle, manual, logout or page close) and every
`pagehide` closes the vault dialogs and wipes their fields, so prefilled
decrypted values do not stay in the DOM. `index.html` and
`bank-cards-preview.html` are served with `Cache-Control: no-store`, and a
page restored from the back/forward cache reloads instead of showing old
content. ATM PIN and OTP are never stored: there are no fields for
them, and the crypto layer rejects any input containing `pin` or `otp` keys.

## Key hierarchy

```
master password ─Argon2id(64 MiB, t=3, p=1, random salt)─► KEK_pw ──wraps──► DEK
fingerprint (passkey PRF) ─HKDF-SHA-256(per-slot salt)──► KEK_pk ──wraps──► DEK
24-word diary phrase ─PBKDF2-SHA-256(600k, 32-byte salt)─► KEK_rec ─wraps─► R
R ──wraps──► DEK          DEK ──wraps──► R          DEK ──encrypts──► cards
```

- The **DEK** is a random AES-256-GCM key, separate from the diary key
  (envelope encryption).
- **R** is a random recovery key. It is wrapped by the phrase-derived key and
  wraps the DEK, so a forgotten master password can be reset with the diary's
  24-word recovery phrase. The DEK also wraps R, which lets the app re-wrap R
  for a new recovery phrase without asking for the old one.
- **Fingerprint slots** reuse the diary's passkeys (WebAuthn PRF extension)
  with a fresh 32-byte PRF salt and HKDF salt per slot, so the derived key
  differs from the diary's. Fingerprint unlock is offered only where the
  platform supports PRF with a hardware-backed authenticator.
- Every AES-GCM operation uses a fresh random 96-bit nonce. Additional
  authenticated data names the format, version, purpose and vault key ID.

Stored format (`records.cardVault`, inside the encrypted diary snapshot):

```
{ format: "mfd-card-vault", version: 1, keyId,
  kdf: { name: "argon2id", memoryKiB, iterations, parallelism },
  password: { salt, iv, ciphertext },              // DEK wrapped by KEK_pw
  recovery: { salt, iv, ciphertext,                // R wrapped by KEK_rec
              dek: { iv, ciphertext } },           // DEK wrapped by R
  recoveryKey: { iv, ciphertext },                 // R wrapped by DEK
  passkeys: [{ credentialId, prfSalt, salt, iv, ciphertext }],
  cards: [{ id, summary, payload }] }              // payload: AES-GCM(DEK)
```

## Key rotation and password changes

- **Change master password** and **reset with recovery phrase** generate a
  new key ID and DEK, re-encrypt every card, re-wrap R and remove fingerprint
  slots (add fingerprint unlock again afterwards). The old password and old DEK
  do not open the new snapshot.
- **Changing the diary recovery phrase** re-wraps the vault's recovery slot for
  the new phrase in the same snapshot. The dialog always asks for the vault
  master password; without it (or with a wrong one) nothing is written.
- **Removing diary passkeys** also removes vault fingerprint slots in the same
  snapshot.
- Older diary snapshots of the same diary key generation still contain
  previous vault versions until the next diary key rotation, which deletes
  older snapshots.

The `version` field and `kdf` object allow stronger parameters or algorithms
later. A future version must migrate by decrypting with the current version and
re-encrypting, never by accepting weaker parameters.

## Migration

- No card data existed before: the old **Payment card details** section was a
  design preview that was never saved.
- `cardVault` is an optional key in the diary records. Diaries without it work
  unchanged; the vault is created only when the user chooses **Set up Financial
  Vault**.
- Screens receive diary records with `cardVault` removed, so existing pages and
  saves cannot read or overwrite it. Only the vault API writes it, through the
  same snapshot sync (with its conflict detection) as other records.
- Older app versions keep unknown record keys when saving, so they do not
  delete the vault, but they cannot open it either.

## Tests

`npm test` runs, among the other suites:

- `card-vault-crypto.test.mjs`: PIN/OTP rejection, CVV validation, encryption,
  keep/clear on edit and older five-field payloads, Luhn and network
  checks, weak passwords, no plaintext in the serialised vault, wrong password,
  tampering with ciphertext, summaries, card IDs and password slots, KDF
  downgrade rejection, nonce and salt uniqueness, editing without re-entering
  the number, deletion, recovery and rotation (old password and old DEK
  rejected), recovery re-wrap, fingerprint slots and keys from another vault.
- `card-vault-session.test.mjs` (integration with the real snapshot sync on an
  in-memory Drive): no card number or name in any Drive file or record,
  every operation refused while locked, reveal and delete require
  re-authentication, fingerprint enrolment and phrase changes require the
  master password even while unlocked,
  idle lock and reset by activity, recovery reset, and diary phrase changes
  keeping vault recovery working.
- `csp-scripts.test.mjs`: the header CSP lists every committed script and
  never falls back to `'self'`.

CI (`.github/workflows/ci.yml`) runs `npm audit`, the tests and a check that
the committed bundles match their source. Dependabot proposes npm and GitHub
Actions updates weekly.

## Known limitations

- Storing CVV means the number, expiry and CVV together sit behind one master
  password. Anyone who learns it (or reads memory while a card is revealed)
  can use the card for online payments. Card networks and PCI DSS forbid
  merchants from storing CVV; this is a personal vault, but the risk is real.
  Prefer leaving CVV blank for high-limit cards.

- The DEK is an extractable `CryptoKey` in memory while unlocked (needed to
  add fingerprint slots and re-wrap the recovery key). Script running on the
  page could export it.
- The full card number is in page memory while revealed or being edited.
- Argon2id runs in JavaScript on the main thread (about 1–2 seconds per
  unlock in testing); the page does not respond during that time.
- Summary fields are protected only by the diary key.
- Drive rollback is not detected.
- The site domain is listed in the CSP; changing it requires updating
  `netlify.toml`.
- There is no copy-to-clipboard, by design.
- Adding a diary passkey or changing the diary phrase needs the current phrase
  or an existing passkey (a single-use ticket, valid 2 minutes). This is
  enforced in the diary module, but someone who can run code in the page (for
  example through developer tools on an unlocked, unattended device) can
  still call lower-level functions. Lock the diary when you step away.
- An internal review (automated, not independent) found that fingerprint
  enrolment and recovery re-wrapping could be done with only an unlocked
  session; both now require the master password. Diary passkey enrolment and
  phrase changes had the same gap and now require the current phrase or an
  existing passkey.
- No independent review, audit or certification.
