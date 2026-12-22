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

  requestToken(scope) {
    return new Promise((resolve, reject) => {
      const client = this.google.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope,
        callback: response => {
          if (response.error || !response.access_token) reject(new Error('Google authorization was denied or failed.'));
          else if (!this.google.accounts.oauth2.hasGrantedAllScopes(response, ...scope.split(' '))) reject(new Error('The required Google permissions were not granted.'));
          else resolve(response);
        },
        error_callback: () => reject(new Error('The Google authorization window was closed or could not open.'))
      });
      client.requestAccessToken({ prompt: 'select_account' });
    });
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

  async signIn() {
    this.signOut();
    const generation = this.generation;
    const response = await this.requestToken(identityScopes);
    const user = await this.profile(response.access_token);
    if (generation !== this.generation) throw new Error('Sign-in was cancelled.');
    this.user = user;
    return user;
  }

  async authorizeDrive() {
    if (!this.user) throw new Error('Sign in before connecting Google Drive.');
    this.driveToken = null;
    this.driveExpiresAt = 0;
    const generation = this.generation;
    const response = await this.requestToken(`${identityScopes} ${driveScope}`);
    const user = await this.profile(response.access_token);
    if (generation !== this.generation) throw new Error('Drive authorization was cancelled.');
    if (!this.user || user.sub !== this.user.sub) throw new Error('The Google Drive account does not match the signed-in account.');
    const seconds = Number(response.expires_in);
    if (!Number.isFinite(seconds) || seconds <= 30) throw new Error('Google returned an expired or invalid access token.');
    this.driveToken = response.access_token;
    this.driveExpiresAt = Date.now() + (seconds - 30) * 1000;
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
