# diary
Finance diary app

## Current status

The app is feature-complete as an experimental test diary. After Google
sign-in and Drive permission, the home page can create or unlock an encrypted
vault with a generated 24-word recovery phrase or, once added, a passkey. The
diary saves personal details (except payment cards), investments, expenses and
loans. The dashboard shows estimated investment, loan, EMI and current-month
expense totals, a partial net worth (saved investments minus loans) and
allocation/expense breakdowns. PF and NPS use the saved date of birth, and the
retirement and inflation calculators can use last month's expenses.
Encrypted backup export and restore to an empty Drive are available.
Not implemented: multi-device conflict merging, passkey revocation, recovery
phrase rotation, OCR, retirement progress on the dashboard and a net-worth
history chart. No independent security review has been performed.
Do not enter real financial or personal information.

`vault-sync.mjs` is an unreviewed snapshot-sync prototype used by the test
vault. It detects conflicting or incomplete histories and refuses unconfirmed
writes, but does not resolve conflicts or protect against an undetectably stale
or rolled-back Drive listing. It is not ready for real data.

## Google sign-in and experimental test vault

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
   `https://gauravzope.github.io` as an authorized JavaScript origin. This is
   the origin only: do not add `/diary/` to it. If testing locally, separately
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
5. Commit and push the config change. Wait for the GitHub Pages deployment,
   then visit `https://gauravzope.github.io/diary/`. Sign in first, then choose
   **Connect my Google Drive** and grant the requested permission.

The app requests `drive.appdata`. You can create an encrypted test vault,
confirm its generated phrase, and save fictional expenses. Keep the phrase
securely: Google cannot recover it. You can export an encrypted backup after
confirming the phrase and restore it only when the target Drive has no diary
snapshots. Restore creates a new root snapshot with the latest verified
records; it does not recreate the original Drive history. Backups are limited
to 10 MiB, must be kept alongside access to
their recovery phrase, and may remain accessible with older credentials.
An interrupted restore can have an uncertain outcome; reconnect and check
before trying again. Conflict resolution, phrase rotation and deleting a
vault are not supported.

### Passkeys

After unlocking, choose **Add a passkey on this device**. Passkeys use the
WebAuthn PRF extension to wrap the vault key, so they need a browser and
authenticator that support PRF (recent Chrome, Edge or Safari with a
platform or synced passkey); otherwise the app says so and you keep using the
recovery phrase. Passkeys are bound to `gauravzope.github.io` and do not work
on other origins such as localhost. A passkey cannot be removed: its wrapped
key remains in existing snapshots, so treat any passkey you add as permanent
until key rotation exists. Always keep the recovery phrase. Sign-out
clears the app's in-memory session, not the Google browser session or previous
Google consent. To revoke consent, use your Google Account's third-party app
access settings.

The committed `assets/diary-core.js` browser bundle is generated. Run
`npm ci` and `npm run build:diary` after changing its source, then commit the
updated bundle with the source. Its dependency licenses are in
`assets/THIRD_PARTY_LICENSES.txt`.

The static site uses Google's browser token model, with short-lived access
tokens in memory. Google's [code model](https://developers.google.com/identity/oauth2/web/guides/use-code-model)
uses a backend and is their recommended alternative. A static site cannot keep
a client secret or server-side refresh tokens.

GitHub says Pages sites [should not be used for sensitive transactions](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
Review the hosting policy and security requirements before using a completed
financial application with real data.
