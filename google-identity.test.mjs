import test from 'node:test';
import assert from 'node:assert/strict';
import { GoogleIdentity } from './google-identity.mjs';

function fakeGoogle(tokens) {
  return { accounts: { oauth2: {
    initTokenClient: options => ({
      requestAccessToken: () => options.callback(tokens.shift())
    }),
    hasGrantedAllScopes: (response, ...scopes) => response.granted !== false && !(response.drive === false && scopes.some(scope => scope.endsWith('drive.appdata')))
  } } };
}

test('calls the default browser fetch with its global receiver', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async function () {
    assert.equal(this, globalThis);
    return Response.json({ sub: 'account-a' });
  };
  const session = new GoogleIdentity('example.apps.googleusercontent.com', fakeGoogle([{ access_token: 'identity' }]));
  assert.equal((await session.signIn()).sub, 'account-a');
});

test('grants Drive in the sign-in consent and clears it on sign-out', async () => {
  const google = fakeGoogle([{ access_token: 'both', expires_in: 3600 }]);
  const session = new GoogleIdentity('example.apps.googleusercontent.com', google, async () => Response.json({ sub: 'account-a', name: 'Fictional User' }));
  assert.throws(() => session.getDriveToken());
  assert.equal((await session.signIn()).sub, 'account-a');
  assert.equal(session.hasDrive(), true);
  assert.equal(session.getDriveToken(), 'both');
  session.signOut();
  assert.equal(session.hasDrive(), false);
  assert.throws(() => session.getDriveToken());
});

test('signs in without Drive when Drive is unticked, then authorizes it separately', async () => {
  const google = fakeGoogle([{ access_token: 'identity', expires_in: 3600, drive: false }, { access_token: 'drive', expires_in: 3600 }]);
  const session = new GoogleIdentity('example.apps.googleusercontent.com', google, async () => Response.json({ sub: 'account-a' }));
  await session.signIn();
  assert.equal(session.hasDrive(), false);
  assert.throws(() => session.getDriveToken());
  await session.authorizeDrive();
  assert.equal(session.getDriveToken(), 'drive');
});

test('refuses to connect a different Google Drive account', async () => {
  const google = fakeGoogle([{ access_token: 'identity', drive: false }, { access_token: 'drive', expires_in: 3600 }]);
  const fetchRequest = async (_url, options) => Response.json({ sub: options.headers.Authorization.endsWith('identity') ? 'account-a' : 'account-b' });
  const session = new GoogleIdentity('example.apps.googleusercontent.com', google, fetchRequest);
  await session.signIn();
  await assert.rejects(session.authorizeDrive(), /does not match/);
  assert.throws(() => session.getDriveToken());
});

test('rejects denied permissions and expired tokens', async () => {
  const denied = new GoogleIdentity('example.apps.googleusercontent.com', fakeGoogle([{ access_token: 'identity', granted: false }]));
  await assert.rejects(denied.signIn(), /permissions/);
  const expired = new GoogleIdentity('example.apps.googleusercontent.com', fakeGoogle([{ access_token: 'identity', drive: false }, { access_token: 'drive', expires_in: 0 }]), async () => Response.json({ sub: 'a' }));
  await expired.signIn();
  await assert.rejects(expired.authorizeDrive(), /expired or invalid/);
});

test('sign-out cancels an in-flight sign-in instead of restoring the session', async () => {
  let release;
  const google = { accounts: { oauth2: {
    initTokenClient: options => ({ requestAccessToken: () => { release = () => options.callback({ access_token: 'identity' }); } }),
    hasGrantedAllScopes: () => true
  } } };
  const session = new GoogleIdentity('example.apps.googleusercontent.com', google, async () => Response.json({ sub: 'account-a' }));
  const pending = session.signIn();
  session.signOut();
  release();
  await assert.rejects(pending, /cancelled/);
  assert.equal(session.user, null);
});

test('keeps the Google session for the tab across reloads until sign-out', async () => {
  const store = new Map();
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) };
  const fetchRequest = async () => Response.json({ sub: 'account-a', email: 'a@example.com' });
  const first = new GoogleIdentity('example.apps.googleusercontent.com', fakeGoogle([{ access_token: 'both', expires_in: 3600 }]), fetchRequest, storage);
  await first.signIn();
  const reloaded = new GoogleIdentity('example.apps.googleusercontent.com', fakeGoogle([]), fetchRequest, storage);
  assert.equal(reloaded.restore().email, 'a@example.com');
  assert.equal(reloaded.getDriveToken(), 'both');
  reloaded.signOut();
  assert.equal(new GoogleIdentity('example.apps.googleusercontent.com', fakeGoogle([]), fetchRequest, storage).restore(), null);
});
