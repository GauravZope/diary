const signInButton = document.getElementById('sign-in');
const signOutButton = document.getElementById('sign-out');
const securityLink = document.getElementById('security-link');
const status = document.getElementById('status');
function showStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('error', isError);
}

  try {
    const { auth, sdk: { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } } = await previewSession.getAuthSession();
    onAuthStateChanged(auth, user => {
      signInButton.hidden = Boolean(user);
      signOutButton.hidden = !user;
      securityLink.hidden = !user;
      if (user) showStatus(`Signed in as ${user.displayName || user.email || 'your Google account'}. This does not yet protect or sync the preview.`);
      else showStatus('Ready to sign in. This preview uses a browser-session login.');
      signInButton.disabled = false;
    }, error => { securityLink.hidden = true; showStatus(`Unable to check sign-in status (${error.code || 'unknown error'}).`, true); });
    signInButton.addEventListener('click', () => {
      signInButton.disabled = true;
      const signIn = signInWithPopup(auth, new GoogleAuthProvider());
      signIn.catch(error => showStatus(`Google sign-in failed (${error.code || 'unknown error'}). Check the provider, authorised domain and browser popup settings.`, true))
        .finally(() => { signInButton.disabled = false; });
    });
    signOutButton.addEventListener('click', async () => {
      signOutButton.disabled = true;
      try {
        await signOut(auth);
        try { previewSession.writeDob(''); }
        catch { showStatus('Signed out, but could not clear the tab’s date of birth. Clear browser storage manually.', true); }
      }
      catch (error) { showStatus(`Sign-out failed (${error.code || 'unknown error'}).`, true); }
      finally { signOutButton.disabled = false; }
    });
  } catch (error) {
    showStatus(`Could not initialise Google sign-in: ${error.message || error.code || 'network or configuration error'}`, true);
  }

