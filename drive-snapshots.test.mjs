import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveError, DriveSnapshots } from './drive-snapshots.mjs';
import { createVault, generateRecoveryPhrase } from './vault-crypto.mjs';

function sampleEnvelope() {
  const bytes = length => btoa('\0'.repeat(length));
  return { version: 1, data: { iv: bytes(12), ciphertext: bytes(20) }, recovery: { salt: bytes(32), iv: bytes(12), ciphertext: bytes(48) }, passkeys: [] };
}

test('calls the default browser fetch with its global receiver', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async function () {
    assert.equal(this, globalThis);
    return Response.json({ files: [] });
  };
  const client = new DriveSnapshots(() => 'token');
  assert.deepEqual(await client.list(), []);
});

test('lists all app-data snapshots without exposing the access token in the URL', async () => {
  const requests = [];
  const client = new DriveSnapshots(async () => 'token', async (url, options) => {
    requests.push({ url: String(url), options });
    const second = new URL(url).searchParams.has('pageToken');
    return Response.json(second
      ? { files: [{ id: 'b_2', name: 'my-financial-diary-vault-v1' }] }
      : { nextPageToken: 'next', files: [{ id: 'a-1', name: 'my-financial-diary-vault-v1' }] });
  });
  assert.deepEqual((await client.list()).map(file => file.id), ['a-1', 'b_2']);
  assert.equal(new URL(requests[0].url).searchParams.get('spaces'), 'appDataFolder');
  assert.equal(requests[0].url.includes('token'), false);
  assert.equal(requests[0].options.headers.Authorization, 'Bearer token');
});

test('failed or ambiguous uploads never report success', async () => {
  const envelope = sampleEnvelope();
  const network = new DriveSnapshots(async () => 'token', async () => { throw new Error('network'); });
  await assert.rejects(network.append(envelope), error => error instanceof DriveError && error.outcomeUnknown);
  const rejected = new DriveSnapshots(async () => 'token', async () => new Response('', { status: 401 }));
  await assert.rejects(rejected.append(envelope), error => error instanceof DriveError && error.status === 401 && !error.outcomeUnknown);
  const malformed = new DriveSnapshots(async () => 'token', async () => Response.json({}));
  await assert.rejects(malformed.append(envelope), error => error instanceof DriveError && error.outcomeUnknown);
});

test('rejects repeated pagination tokens instead of silently returning incomplete data', async () => {
  const client = new DriveSnapshots(async () => 'token', async () => Response.json({ nextPageToken: 'same', files: [] }));
  await assert.rejects(client.list(), /repeated page token/);
});

test('rejects incomplete Drive searches rather than reporting missing snapshots', async () => {
  const client = new DriveSnapshots(() => 'token', async () => Response.json({ files: [], incompleteSearch: true }));
  await assert.rejects(client.list(), /could not complete/);
});

test('rejects malformed listings instead of treating them as valid snapshots', async () => {
  for (const result of [null, { files: [{ name: 'my-financial-diary-vault-v1' }] }, { files: [null] }, { files: [], nextPageToken: null }]) {
    const client = new DriveSnapshots(async () => 'token', async () => Response.json(result));
    await assert.rejects(client.list(), error => error instanceof DriveError);
  }
});

test('treats malformed successful upload responses as an unknown outcome', async () => {
  const envelope = sampleEnvelope();
  for (const result of [null, { id: 123 }, {}]) {
    const client = new DriveSnapshots(async () => 'token', async () => Response.json(result));
    await assert.rejects(client.append(envelope), error => error instanceof DriveError && error.outcomeUnknown);
  }
});

test('rejects unexpected fields and invalid encoded data before uploading', async () => {
  const client = new DriveSnapshots(() => 'token', async () => { throw new Error('must not upload'); });
  const envelope = sampleEnvelope();
  await assert.rejects(client.append({ ...envelope, financialRecords: { income: 100 } }), /encrypted vault envelope/);
  await assert.rejects(client.append({ ...envelope, data: { iv: envelope.data.iv, ciphertext: 'not encrypted' } }), /encrypted vault envelope/);
});

test('uploads a vault created by the encryption module without its plaintext', async () => {
  const phrase = generateRecoveryPhrase();
  const { envelope } = await createVault({ label: 'fictional expense' }, phrase);
  let uploaded;
  const client = new DriveSnapshots(() => 'token', async (_url, options) => {
    uploaded = options.body;
    return Response.json({ id: 'snapshot-id' });
  });
  assert.equal(await client.append(envelope), 'snapshot-id');
  assert.equal(uploaded.includes('fictional expense'), false);
  assert.equal(uploaded.includes(phrase), false);
});

test('tags snapshots with a key generation and deletes stale ones', async () => {
  const requests = [];
  const client = new DriveSnapshots(async () => 'token', async (url, options = {}) => {
    requests.push({ url: String(url), options });
    if (options.method === 'POST') return Response.json({ id: 'new-1' });
    if (options.method === 'DELETE') return new Response(null, { status: String(url).endsWith('gone') ? 404 : 204 });
    return Response.json({ files: [{ id: 'a', name: 'my-financial-diary-vault-v1' }, { id: 'b', name: 'my-financial-diary-vault-v1', appProperties: { generation: '2' } }] });
  });
  assert.deepEqual((await client.list()).map(file => file.generation), [0, 2]);
  await client.append(sampleEnvelope(), 3);
  assert.match(requests[1].options.body, /"appProperties":\{"generation":"3"\}/);
  await client.delete('old');
  await client.delete('gone');
  assert.equal(requests[2].options.method, 'DELETE');
  const invalid = new DriveSnapshots(async () => 'token', async () => Response.json({ files: [{ id: 'a', name: 'my-financial-diary-vault-v1', appProperties: { generation: '-1' } }] }));
  await assert.rejects(invalid.list(), /invalid snapshot generation/);
});
