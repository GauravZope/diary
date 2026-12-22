(() => {
  const dobKey = 'financial-diary-preview-dob';
  // Replace these with your Firebase web app configuration, not service-account credentials.
  const firebaseConfig = { apiKey: '', authDomain: '', projectId: '', appId: '' };
  let authPromise;

  function parseDob(value) {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
    if (!match) return null;
    const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
    if (year < 100) return null;
    const date = new Date(year, month - 1, day), now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day || date >= today) return null;
    const birthdayDay = Math.min(day, new Date(now.getFullYear(), month, 0).getDate());
    return { day, month, year, age: now.getFullYear() - year - (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < birthdayDay) ? 1 : 0) };
  }
  function readDob() { return sessionStorage.getItem(dobKey) || ''; }
  function writeDob(value) {
    if (value) sessionStorage.setItem(dobKey, value);
    else sessionStorage.removeItem(dobKey);
    window.dispatchEvent(new Event('preview-dob-changed'));
  }
  async function getAuthSession() {
    if (Object.values(firebaseConfig).some(value => !value.trim())) throw new Error('Google sign-in is not configured for this preview.');
    if (!['http:', 'https:'].includes(location.protocol)) throw new Error('Google sign-in requires an authorised HTTP(S) origin.');
    if (!authPromise) authPromise = (async () => {
      const [app, sdk] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')
      ]);
      const auth = sdk.getAuth(app.getApps().length ? app.getApp() : app.initializeApp(firebaseConfig));
      await sdk.setPersistence(auth, sdk.browserSessionPersistence);
      return { auth, sdk };
    })();
    return authPromise;
  }
  window.previewSession = { parseDob, readDob, writeDob, getAuthSession };
})();
