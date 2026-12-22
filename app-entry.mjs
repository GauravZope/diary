import { googleClientId } from './app-config.mjs';
import { GoogleIdentity } from './google-identity.mjs';
import { DriveSnapshots } from './drive-snapshots.mjs';

const signIn = document.getElementById('sign-in');
const connect = document.getElementById('connect');
const signOut = document.getElementById('sign-out');
const status = document.getElementById('status');
let identity;
let generation = 0;

function showStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle('error', error);
}

function configure() {
  if (!googleClientId.endsWith('.apps.googleusercontent.com')) {
    showStatus('Google sign-in is not configured. Add your public OAuth web client ID to app-config.mjs.', true);
    return;
  }
  if (!['https:', 'http:'].includes(location.protocol) || (location.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(location.hostname))) {
    showStatus('Use an authorised HTTPS origin, or localhost for development.', true);
    return;
  }
  showStatus('Loading Google Identity Services…');
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.onload = () => {
    if (!window.google?.accounts?.oauth2) {
      showStatus('Google Identity Services is unavailable.', true);
      return;
    }
    identity = new GoogleIdentity(googleClientId, window.google);
    signIn.disabled = false;
    showStatus('Ready to sign in. The application is still under construction.');
  };
  script.onerror = () => showStatus('Google Identity Services could not be loaded. Check your connection and try again.', true);
  document.head.append(script);
}

signIn.addEventListener('click', async () => {
  const current = generation;
  signIn.disabled = true;
  try {
    const user = await identity.signIn();
    if (current !== generation) return;
    signIn.hidden = true;
    connect.hidden = false;
    signOut.hidden = false;
    showStatus(`Signed in as ${user.name || user.email || 'your Google account'}. Connect Drive separately to check access.`);
  } catch (error) {
    if (current === generation) showStatus(error.message || 'Google sign-in failed.', true);
  } finally { signIn.disabled = false; }
});

connect.addEventListener('click', async () => {
  const current = generation;
  connect.disabled = true;
  try {
    await identity.authorizeDrive();
    const drive = new DriveSnapshots(() => identity.getDriveToken());
    const snapshots = await drive.list();
    if (current !== generation) return;
    showStatus(`Drive connected. ${snapshots.length} encrypted diary snapshot${snapshots.length === 1 ? '' : 's'} found. The diary is not yet available.`);
  } catch (error) {
    if (current === generation) showStatus(error.message || 'Could not connect Google Drive.', true);
  } finally { connect.disabled = false; }
});

signOut.addEventListener('click', () => {
  generation++;
  identity.signOut();
  signIn.hidden = false;
  connect.hidden = true;
  signOut.hidden = true;
  showStatus('Signed out of this application. Your Google browser session remains signed in.');
});

if (document.readyState === 'complete') configure();
else window.addEventListener('load', configure, { once: true });
