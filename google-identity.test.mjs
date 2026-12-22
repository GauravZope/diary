import test from 'node:test';
import assert from 'node:assert/strict';
import { GoogleIdentity } from './google-identity.mjs';

function fakeGoogle(tokens) {
  return { accounts: { oauth2: {
    initTokenClient: options => ({
      requestAccessToken: () => options.callback(tokens.shift())
    }),
    hasGrantedAllScopes: response => response.granted !== false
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

test('requires a separate matching Drive authorization and clears it on sign-out', async () => {
  const google = fakeGoogle([{ access_token: 'identity' }, { access_token: 'drive', expires_in: 3600 }]);
  const fetchRequest = async () => Response.json({ sub: 'account-a', name: 'Fictional User' });
  const session = new GoogleIdentity('example.apps.googleusercontent.com', google, fetchRequest);
  assert.throws(() => session.getDriveToken());
  assert.equal((await session.signIn()).sub, 'account-a');
  await session.authorizeDrive();
  assert.equal(session.getDriveToken(), 'drive');
  session.signOut();
  assert.throws(() => session.getDriveToken());
});

test('refuses to connect a different Google Drive account', async () => {
  const google = fakeGoogle([{ access_token: 'identity' }, { access_token: 'drive', expires_in: 3600 }]);
  const fetchRequest = async (_url, options) => Response.json({ sub: options.headers.Authorization.endsWith('identity') ? 'account-a' : 'account-b' });
  const session = new GoogleIdentity('example.apps.googleusercontent.com', google, fetchRequest);
  await session.signIn();
  await assert.rejects(session.authorizeDrive(), /does not match/);
  assert.throws(() => session.getDriveToken());
});

test('rejects denied permissions and expired tokens', async () => {
  const denied = new GoogleIdentity('example.apps.googleusercontent.com', fakeGoogle([{ access_token: 'identity', granted: false }]));
  await assert.rejects(denied.signIn(), /permissions/);
  const expired = new GoogleIdentity('example.apps.googleusercontent.com', fakeGoogle([{ access_token: 'identity' }, { access_token: 'drive', expires_in: 0 }]), async () => Response.json({ sub: 'a' }));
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
