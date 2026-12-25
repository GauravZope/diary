# diary
Finance diary app

## Current status

The app is feature-complete. After Google
sign-in (with Drive permission), the home page can create or unlock an encrypted
vault with a generated 24-word recovery phrase or, once added, a passkey. The
diary saves personal details, investments, expenses and loans. Credit and debit
cards go in a separately locked **Financial Vault** on Bank & cards (see below). The dashboard shows estimated investment, loan, EMI and current-month
expense totals, a partial net worth (saved investments minus loans) and
allocation/expense breakdowns. PF and NPS use the saved date of birth, and the
retirement and inflation calculators can use last month's expenses.
A retirement plan can be saved and the dashboard shows progress towards it.
Each save records a monthly partial net-worth point, shown as a trend once two
months exist. Aadhaar and cheque/bank images can be scanned with on-device OCR.
Passkeys can be removed (all at once) and the recovery phrase can be changed;
both re-encrypt the diary under a new key.
Encrypted backup export and restore to an empty Drive are available.
Not implemented: multi-device conflict merging and payment-card scanning.
No independent security review has been performed.
Do not enter real financial or personal information.

`vault-sync.mjs` is an unreviewed snapshot-sync prototype used by the test
vault. It detects conflicting or incomplete histories and refuses unconfirmed
writes, but does not resolve conflicts or protect against an undetectably stale
or rolled-back Drive listing. It is not ready for real data.

## Google sign-in and encrypted vault

These settings are configured in your own Google Cloud project; you do not need
to share them in chat.

1. In [Google Cloud Console](https://console.cloud.google.com/), select or
   create a project and enable the **Google Drive API**.
2. Set up the OAuth consent screen in **Google Auth Platform**. For personal
   testing, choose the appropriate audience and add your Google account (and
   any other intended testers) as test users when required. Testing mode and
   unverified-app restrictions apply; review Google's current requirements
   before sharing.
3. Under **Clients**, create an OAuth client of type **Web application**. Add
   the site's origin, for example `https://<site>.netlify.app`, as an
   authorized JavaScript origin. This is the origin only, with no path or
   trailing slash. If testing locally, separately
   add the exact localhost origin and port used for testing, for example
   `http://localhost:8765`.
4. Copy the **client ID** (ending in `.apps.googleusercontent.com`) into
   `app-config.mjs`, between the quotes:

   ```js
   export const googleClientId = 'YOUR_CLIENT_ID.apps.googleusercontent.com';
   ```

   A web client ID is public and will be visible to site visitors. **Never**
   put a client secret, access token, recovery phrase or financial records in
   this repository.
5. Commit and push the config change. Wait for the Netlify deployment, then
   visit the site and sign in.

### Hosting on Netlify

The site is hosted on Netlify, which gives it its own origin and lets it send
real security headers. `netlify.toml` configures it: there is no build step and
the repository root is published as-is. Netlify only serves the app's code;
diary data stays encrypted in your Google Drive app folder.

One-time setup:

1. Sign up at [Netlify](https://app.netlify.com/) and turn on two-factor
   authentication in your Netlify user settings.
2. **Add new project** (or **Add new site**) **> Import an existing project >
   GitHub**, and grant the Netlify GitHub app access to **only** the `diary`
   repository. Choose branch `main`; keep the build settings read from
   `netlify.toml`, then deploy.
3. In the project's configuration, change the project (site) name to pick the
   address, for example `my-financial-diary.netlify.app`.
4. Under **Build & deploy > Continuous deployment**, set **Deploy Previews**
   to *None* and **Branch deploys** to deploy only the production branch.
   Previews are full copies of the app on other addresses.
5. In Google Cloud > Google Auth Platform > Clients, open the existing OAuth
   client and add `https://<site>.netlify.app` as an authorized JavaScript
   origin. Keep the same client ID: the Drive app folder belongs to the OAuth
   client, so the existing diary stays available.
6. Visit the Netlify site, sign in (Drive access is part of the same consent) and unlock with the
   **recovery phrase**. Passkeys are bound to the site address, so add a new
   passkey here (**Security & passkeys…**); old github.io passkeys no longer
   work. Check that the security headers are present, for example with
   `curl -sI https://<site>.netlify.app/ | grep -i -e content-security -e frame`.
7. Once the Netlify site works, remove `https://gauravzope.github.io` from the
   OAuth client's origins and disable GitHub Pages for this repository
   (Settings > Pages > Source: None) so only one copy of the app exists.

Anyone who can push to `main`, or change the Netlify site, can change the code
that handles your recovery phrase. Protect both the GitHub and Netlify accounts
with a passkey or security key, keep collaborators and Netlify team members to
yourself, and turn on Netlify deploy notifications.

On the free plan Netlify injects its "Powered by Netlify" badge script
(`/.netlify/scripts/hud`) into every page; it cannot be turned off without a
paid plan. It runs on the site's origin like the app's own code. The CSP blocks
the badge's inline frame script, so the badge is not shown and the browser
console reports one blocked inline script per page; this is expected.

### Android app (Trusted Web Activity)

The Android app is a Trusted Web Activity: a thin wrapper that opens
`https://gzope-diary.netlify.app/` full screen in the phone's Chrome, so Google
sign-in, passkeys and encryption behave exactly as in the browser and every
Netlify deploy updates the app without a new APK. `manifest.webmanifest` and
`icons/` make the site installable; there is deliberately no service worker, so
pages showing decrypted data are still never cached.

`.well-known/assetlinks.json` proves that the site and the app
`com.gzope.myfinancialdiary` belong together. It holds the SHA-256 fingerprint of
the release signing key; until it is deployed, Android opens the app with a
browser address bar. If the app is published on Google Play with Play App
Signing, also add the fingerprint of Play's app signing key (Play Console >
Test and release > App integrity).

The Android project, generated with Bubblewrap, and the signing key are kept
outside this repository in `~/Documents/MyFinancialDiary-Android/` (`app/`,
`signing/`, `release/`). Never commit the keystore or its password, and back
them up: updates to the app must be signed with the same key. To release a new
version, raise `appVersionCode` and `appVersionName` in `app/app/build.gradle`,
run `./gradlew assembleRelease bundleRelease` with Java 21 and
`ANDROID_HOME` set, then align and sign the APK with `zipalign` and
`apksigner`, and sign the bundle with `jarsigner`.

### Browser hardening

`netlify.toml` sends these headers on every response:

- `Content-Security-Policy`: scripts only from the files listed for this site
  (not `'self'`, so scripts Netlify may inject under `/.netlify/` are blocked)
  and Google Identity Services (plus WebAssembly compilation for OCR), network calls only to this
  site, Google's APIs and the two public lookup services below, no plugins, `<base>` changes or form submissions, and
  `frame-ancestors 'self'` so only the app itself can embed its screens.
- `X-Frame-Options: SAMEORIGIN`, `Cross-Origin-Opener-Policy:
  same-origin-allow-popups` (the Google sign-in popup still works),
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin`,
  `Strict-Transport-Security` and a `Permissions-Policy` that turns off
  camera, microphone, location, payments and device APIs.

Every page also repeats the policy in a `<meta http-equiv>` tag, and
`frame-guard.js` runs first on every page and blanks it if another site embeds
it, so the protections remain if the page is served without the headers (for
example locally). Pages contain no inline scripts; page code lives in
`*.page.js` / `*.page.mjs` files, so keep new code in separate files, copy the
policy tag into any new page and keep it in sync with `netlify.toml`. A new
root `.js`/`.mjs` file, or a different site domain, must be added to the
header's `script-src`; `csp-scripts.test.mjs` fails until it is. External
reference links open in a new tab.

### PIN code and IFSC lookups

Entering a 6-digit PIN code fills city and state from
`api.postalpincode.in`, and an IFSC code fills the branch (and the bank name
if empty) from `ifsc.razorpay.com`. Only the code is sent, without cookies or
referrer. City, state and branch are read-only; if a service is unavailable
they stay empty until it responds again.

### Account menu

Sign-in is one Google popup that asks for your profile and the diary's private
Drive app folder (`drive.appdata`) together. If you untick Drive on Google's
consent screen you are still signed in, and can grant it later from the menu.
The dashboard then opens with **Open your diary** already showing, with
**Unlock with passkey** focused: one fingerprint, face or device-PIN check
unlocks it, and the recovery phrase remains the fallback. Google stays signed
in across reloads and app restarts: the profile and the short-lived Drive token
are kept in `localStorage` (cleared on sign-out). The Drive token still expires
after about an hour; when you come back after that, the dialog says **Welcome
back** and one tap on **Continue** reconnects Drive with your remembered
account and, on a device that unlocked with a passkey before, goes straight to
the passkey prompt. Passkey unlock downloads snapshots in parallel and shows
the prompt as soon as the newest one arrives. After unlocking with the phrase,
the app suggests adding a passkey. Enter submits a pasted recovery phrase. The
diary itself always reopens locked; vault keys are never stored. A script
injected into the page could read the Drive token, which the CSP is there to
prevent. When the Drive token expires while you are using the app, the menu's
Drive item changes to **Reconnect Google
Drive (session expired)**; signing out and in again also works.

Until unlocked, the dashboard shows sample figures with amounts hidden. Every
account action lives in the top-right account menu
(the avatar with your initial), which shows your name, email, Drive status and
lock status:

- The **👁 Amounts** switch, just left of the avatar (outside the menu), is
  the single, global amounts toggle for every screen. While Drive access is missing or the diary is locked, turning it on
  opens **Open your diary** instead, which asks you to unlock with a
  passkey or recovery phrase (or create/restore a diary), and first to grant
  Drive access if it was declined at sign-in. Amounts are then shown once it unlocks.
- **Grant Google Drive access**, **Unlock diary…** (or **Create or restore
  diary…**) open the same two-step dialog.
- **Security & passkeys…**, **Export encrypted backup…** and **Lock diary**
  appear once unlocked.
- **Delete my diary…** and **Sign out** are also here.

The app requests `drive.appdata`. You can create an encrypted diary,
confirm its generated phrase, and save your entries. Keep the phrase
securely: Google cannot recover it. You can export an encrypted backup after
confirming the phrase and restore it only when the target Drive has no diary
snapshots. Restore creates a new root snapshot with the latest verified
records; it does not recreate the original Drive history. Backups are limited
to 10 MiB, must be kept alongside access to
their recovery phrase, and may remain accessible with older credentials.
An interrupted restore can have an uncertain outcome; reconnect and check
before trying again. Conflict resolution is not supported.

### Deleting the diary

**Delete my diary…** in the account menu, or **Lost your phrase? Delete this
diary and start again** on the unlock screen, permanently deletes every
snapshot (all key generations) from the Drive app folder after you type
`DELETE`. The app re-lists Drive and reports an error if anything remains. The
recovery phrase is not required, because anyone signed in to that Google
account can already delete app-folder files. Exported backups, passkeys stored
on devices and Google's sign-in consent are not removed; delete those
separately (Google Account > Security > Third-party apps with account access).

### Passkeys

After unlocking, open **Security & passkeys…** in the account menu and choose
**Add a passkey on this device**. Being unlocked is not enough: first enter
the current recovery phrase at the top of the dialog, or leave it blank to
confirm with a passkey you already have. Passkeys use the
WebAuthn PRF extension to wrap the vault key, so they need a browser and
authenticator that support PRF (recent Chrome, Edge or Safari with a
platform or synced passkey); otherwise the app says so and you keep using the
recovery phrase. Passkeys are bound to the site's host name (for example
`<site>.netlify.app`) and do not work on other hosts such as localhost or a
different site name; add them again after changing the address. Always keep the recovery phrase. Sign-out
clears the app's in-memory session, not the Google browser session or previous
Google consent. To revoke consent, use your Google Account's third-party app
access settings.

### Removing passkeys and changing the recovery phrase

Open **Passkeys & recovery phrase** (or **Security** inside the diary). Every
unlock method holds a wrapped copy of the same vault key, so these actions
rotate the key: the latest records are re-encrypted under a new key in a new
snapshot tagged with a higher key generation, and older-generation snapshots
are deleted. Unlocking only reads the newest generation, so old passkeys and
the old phrase stop working even if deleting old snapshots is interrupted
(deletion is retried on the next unlock).

- **Remove all passkeys** needs the current recovery phrase. Passkeys cannot be
  removed one at a time, because re-wrapping the new key for a remaining
  passkey would require using that passkey. Add a passkey again afterwards on
  devices you trust.
- **Change recovery phrase** generates a new phrase that must be re-entered to
  confirm, plus the current phrase or an existing passkey to prove it is you.
  All passkeys are also removed. If the result is reported as
  uncertain, keep both the old and new phrases until you can unlock again.
- Other open devices must unlock again; saving from them is refused.
- Encrypted backups exported earlier still open with the phrase they were made
  with. Destroy them or export a new backup.

### Financial Vault (cards)

**Bank & cards > Financial Vault** stores credit and debit cards (bank,
variant, network, cardholder, number, expiry, credit limit, billing and due
day, annual fee, notes) behind its own master password (Argon2id, at least 12
characters) with a separate AES-256-GCM key. An optional CVV is encrypted with
the card number and shown only on reveal; ATM PIN and OTP cannot be stored.
Cards show only the last four digits; revealing or editing asks for
the password or fingerprint again and hides after 15 seconds. The vault locks
after 2 minutes of inactivity and when the diary locks, you sign out or close
the page. A forgotten master password can be reset with the diary's 24-word
recovery phrase. **Set up fingerprint unlock** reuses the diary's passkeys;
changing or resetting the master password removes it, so add it again.
Deleting a card asks for the password or fingerprint; setting up fingerprint
unlock and changing the diary recovery phrase always ask for the vault master
password. Design, threat model, tests and limitations:
[`docs/financial-vault-security.md`](docs/financial-vault-security.md). It has
not been independently reviewed and is not PCI DSS compliant or RBI certified;
use dummy cards.

### Dependency checks

`npm run audit` runs `npm audit`. GitHub Actions (`.github/workflows/ci.yml`)
runs the audit, `npm test` and a check that `assets/*.js` bundles match their
source on every push, pull request and weekly; Dependabot proposes updates.

### Document scanning (OCR)

On Personal details, **Scan** on the Personal details (Aadhaar) and Bank
sections reads a PNG, JPEG, WebP or BMP image with [Tesseract.js](https://github.com/naptha/tesseract.js)
running in the browser. The image is not uploaded or saved. The OCR engine and
English data (about 15 MB in `assets/ocr/`, roughly 7 MB downloaded on first
use) are served from this site, not a CDN. Recognised values (Aadhaar number
with checksum validation, name, date of birth, gender, PAN, IFSC, bank name
from the IFSC prefix, account number) are shown for review and filled in only
when selected; press **Done** to save. PDFs, other languages and payment cards
are not supported, and recognition can be wrong. Regenerate the files with
`npm ci && npm run vendor:ocr`; licenses are in `assets/ocr/`.

The committed `assets/diary-core.js` browser bundle is generated. Run
`npm ci` and `npm run build:diary` after changing its source, then commit the
updated bundle with the source. Its dependency licenses are in
`assets/THIRD_PARTY_LICENSES.txt`.

The static site uses Google's browser token model, with short-lived access
tokens in memory. Google's [code model](https://developers.google.com/identity/oauth2/web/guides/use-code-model)
uses a backend and is their recommended alternative. A static site cannot keep
a client secret or server-side refresh tokens.

Do not host the diary on GitHub Pages: Pages serves all of an account's
project sites from one shared origin and cannot send security headers, and
GitHub says Pages sites [should not be used for sensitive transactions](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
