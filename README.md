# diary
Finance diary app

## Current status

This is a work in progress, not a finished financial diary. The home page can
check Google sign-in and Drive access once configured, but it does not save
diary records. The other screens contain fictional preview data. Passkey
enrolment, recovery, encrypted storage, multi-device conflict handling and
dashboard connections are not ready. Do not enter real financial or personal
information.

`vault-sync.mjs` is an unintegrated, unreviewed snapshot-sync prototype. It
detects conflicting or incomplete histories and refuses unconfirmed writes,
but does not resolve conflicts or protect against an undetectably stale or
rolled-back Drive listing. It is not enabled in the application.

## Google sign-in and Drive access check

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

The Drive check requests `drive.appdata`; it lists this app's existing
encrypted snapshot files, but does not create, read or write a diary. Sign-out
clears the app's in-memory session, not the Google browser session or previous
Google consent. To revoke consent, use your Google Account's third-party app
access settings.

The static site uses Google's browser token model, with short-lived access
tokens in memory. Google's [code model](https://developers.google.com/identity/oauth2/web/guides/use-code-model)
uses a backend and is their recommended alternative. A static site cannot keep
a client secret or server-side refresh tokens.

GitHub says Pages sites [should not be used for sensitive transactions](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
Review the hosting policy and security requirements before using a completed
financial application with real data.
