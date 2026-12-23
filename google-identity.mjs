const identityScopes = 'openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile';
const driveScope = 'https://www.googleapis.com/auth/drive.appdata';
const userInfoUrl = 'https://openidconnect.googleapis.com/v1/userinfo';

export class GoogleIdentity {
  constructor(clientId, google, fetchRequest = globalThis.fetch.bind(globalThis)) {
    if (typeof clientId !== 'string' || !clientId.endsWith('.apps.googleusercontent.com')) throw new TypeError('A Google OAuth web client ID is required.');
    if (!google?.accounts?.oauth2?.initTokenClient) throw new TypeError('Google Identity Services is unavailable.');
    this.clientId = clientId;
    this.google = google;
    this.fetchRequest = fetchRequest;
    this.generation = 0;
    this.user = null;
    this.driveToken = null;
    this.driveExpiresAt = 0;
  }

  requestToken(scope, { required = scope, prompt = '', hint } = {}) {
    return new Promise((resolve, reject) => {
      const client = this.google.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope,
        ...(hint ? { login_hint: hint } : {}),
        callback: response => {
          if (response.error || !response.access_token) reject(new Error('Google authorization was denied or failed.'));
          else if (!this.google.accounts.oauth2.hasGrantedAllScopes(response, ...required.split(' '))) reject(new Error('The required Google permissions were not granted.'));
          else resolve(response);
        },
        error_callback: () => reject(new Error('The Google authorization window was closed or could not open.'))
      });
      client.requestAccessToken({ prompt });
    });
  }

  acceptDriveToken(response) {
    if (!this.google.accounts.oauth2.hasGrantedAllScopes(response, driveScope)) return false;
    const seconds = Number(response.expires_in);
    if (!Number.isFinite(seconds) || seconds <= 30) return false;
    this.driveToken = response.access_token;
    this.driveExpiresAt = Date.now() + (seconds - 30) * 1000;
    return true;
  }

  async profile(token) {
    const response = await this.fetchRequest(userInfoUrl, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error'
    });
    if (!response.ok) throw new Error(`Could not verify the Google account (HTTP ${response.status}).`);
    const user = await response.json();
    if (typeof user.sub !== 'string' || !user.sub) throw new Error('Google did not provide an account identifier.');
    return { sub: user.sub, name: typeof user.name === 'string' ? user.name : '', email: typeof user.email === 'string' ? user.email : '' };
  }

  // Requests Drive access in the same consent as sign-in. If the user unticks
  // Drive on Google's consent screen, sign-in still succeeds without it.
  async signIn() {
    this.signOut();
    const generation = this.generation;
    const response = await this.requestToken(`${identityScopes} ${driveScope}`, {
      required: identityScopes,
      prompt: 'select_account'
    });
    const user = await this.profile(response.access_token);
    if (generation !== this.generation) throw new Error('Sign-in was cancelled.');
    this.user = user;
    this.acceptDriveToken(response);
    return user;
  }

  hasDrive() {
    return Boolean(this.user && this.driveToken && Date.now() < this.driveExpiresAt);
  }

  async authorizeDrive() {
    if (!this.user) throw new Error('Sign in before connecting Google Drive.');
    this.driveToken = null;
    this.driveExpiresAt = 0;
    const generation = this.generation;
    const response = await this.requestToken(`${identityScopes} ${driveScope}`, { hint: this.user.email || undefined });
    const user = await this.profile(response.access_token);
    if (generation !== this.generation) throw new Error('Drive authorization was cancelled.');
    if (!this.user || user.sub !== this.user.sub) throw new Error('The Google Drive account does not match the signed-in account.');
    if (!this.acceptDriveToken(response)) throw new Error('Google returned an expired or invalid access token.');
  }

  getDriveToken() {
    if (!this.user || !this.driveToken || Date.now() >= this.driveExpiresAt) {
      this.driveToken = null;
      this.driveExpiresAt = 0;
      throw new Error('Google Drive authorization has expired or is not connected.');
    }
    return this.driveToken;
  }

  signOut() {
    this.generation++;
    this.user = null;
    this.driveToken = null;
    this.driveExpiresAt = 0;
  }
}
