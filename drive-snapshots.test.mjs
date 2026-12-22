import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveError, DriveSnapshots } from './drive-snapshots.mjs';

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
  const envelope = { version: 1, data: {}, recovery: {}, passkeys: [] };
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
