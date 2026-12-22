const api = 'https://www.googleapis.com/drive/v3/files';
const uploadApi = 'https://www.googleapis.com/upload/drive/v3/files';
const snapshotName = 'my-financial-diary-vault-v1';
const idPattern = /^[A-Za-z0-9_-]+$/;
const generationPattern = /^(0|[1-9]\d{0,8})$/;

function fields(value, names) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
}

function encodedBytes(value, minimum, maximum = minimum) {
  if (typeof value !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return false;
  const length = atob(value).length;
  return length >= minimum && length <= maximum;
}

export function validEnvelope(envelope) {
  if (!fields(envelope, ['version', 'data', 'recovery', 'passkeys']) || envelope.version !== 1 ||
      !fields(envelope.data, ['iv', 'ciphertext']) ||
      !encodedBytes(envelope.data.iv, 12) || !encodedBytes(envelope.data.ciphertext, 16, Number.MAX_SAFE_INTEGER) ||
      !fields(envelope.recovery, ['salt', 'iv', 'ciphertext']) ||
      !encodedBytes(envelope.recovery.salt, 32) || !encodedBytes(envelope.recovery.iv, 12) ||
      !encodedBytes(envelope.recovery.ciphertext, 48) || !Array.isArray(envelope.passkeys)) return false;
  return envelope.passkeys.every(slot => fields(slot, ['credentialId', 'prfSalt', 'salt', 'iv', 'ciphertext']) &&
    encodedBytes(slot.credentialId, 1, 1024) && encodedBytes(slot.prfSalt, 32) &&
    encodedBytes(slot.salt, 32) && encodedBytes(slot.iv, 12) && encodedBytes(slot.ciphertext, 48));
}

export class DriveError extends Error {
  constructor(message, status, outcomeUnknown = false) {
    super(message);
    this.name = 'DriveError';
    this.status = status;
    this.outcomeUnknown = outcomeUnknown;
  }
}

export class DriveSnapshots {
  constructor(getAccessToken, fetchRequest = globalThis.fetch.bind(globalThis)) {
    if (typeof getAccessToken !== 'function') throw new TypeError('An access-token provider is required.');
    this.getAccessToken = getAccessToken;
    this.fetchRequest = fetchRequest;
  }

  async request(url, options = {}, outcomeUnknown = false) {
    const token = await this.getAccessToken();
    if (typeof token !== 'string' || !token) throw new DriveError('Google Drive authorization is required.', 401);
    let response;
    try {
      response = await this.fetchRequest(url, {
        ...options,
        headers: { ...options.headers, Authorization: `Bearer ${token}` },
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error'
      });
    } catch (error) {
      throw new DriveError(`Google Drive request failed: ${error.message}`, 0, outcomeUnknown);
    }
    if (!response.ok) {
      throw new DriveError(`Google Drive request failed (HTTP ${response.status}).`, response.status, outcomeUnknown && (response.status >= 500 || response.status === 408 || response.status === 429));
    }
    return response;
  }

  async list() {
    const files = [], seenTokens = new Set();
    let pageToken;
    do {
      const url = new URL(api);
      url.searchParams.set('spaces', 'appDataFolder');
      url.searchParams.set('q', `name = '${snapshotName}' and trashed = false`);
      url.searchParams.set('fields', 'nextPageToken,incompleteSearch,files(id,name,modifiedTime,appProperties)');
      url.searchParams.set('pageSize', '100');
      if (pageToken) url.searchParams.set('pageToken', pageToken);
      const response = await this.request(url);
      let result;
      try { result = await response.json(); }
      catch { throw new DriveError('Google Drive returned an invalid snapshot listing.', response.status); }
      if (!result || typeof result !== 'object' || !Array.isArray(result.files) ||
          result.files.some(file => !file || typeof file.id !== 'string' || !idPattern.test(file.id) || file.name !== snapshotName)) {
        throw new DriveError('Google Drive returned an invalid snapshot listing.', response.status);
      }
      if (result.incompleteSearch !== undefined && typeof result.incompleteSearch !== 'boolean') {
        throw new DriveError('Google Drive returned an invalid search status.', response.status);
      }
      if (result.incompleteSearch) throw new DriveError('Google Drive could not complete the snapshot search.', response.status);
      for (const file of result.files) {
        const value = file.appProperties?.generation;
        if (value !== undefined && (typeof value !== 'string' || !generationPattern.test(value))) {
          throw new DriveError('Google Drive returned an invalid snapshot generation.', response.status);
        }
        files.push({ id: file.id, name: file.name, modifiedTime: file.modifiedTime, generation: value === undefined ? 0 : Number(value) });
      }
      pageToken = result.nextPageToken;
      if (pageToken !== undefined && (typeof pageToken !== 'string' || !pageToken)) throw new DriveError('Google Drive returned an invalid page token.', response.status);
      if (pageToken && seenTokens.has(pageToken)) throw new DriveError('Google Drive returned a repeated page token.', response.status);
      if (pageToken) seenTokens.add(pageToken);
    } while (pageToken);
    return files;
  }

  async read(id) {
    if (typeof id !== 'string' || !idPattern.test(id)) throw new TypeError('Invalid Drive file ID.');
    const url = new URL(`${api}/${id}`);
    url.searchParams.set('alt', 'media');
    const response = await this.request(url);
    return response.json();
  }

  async append(envelope, generation = 0) {
    if (!validEnvelope(envelope)) {
      throw new TypeError('An encrypted vault envelope is required.');
    }
    if (!Number.isSafeInteger(generation) || !generationPattern.test(String(generation))) throw new TypeError('Invalid snapshot generation.');
    const boundary = `mfd_${crypto.randomUUID().replaceAll('-', '')}`;
    const metadata = JSON.stringify({ name: snapshotName, parents: ['appDataFolder'], mimeType: 'application/json', appProperties: { generation: String(generation) } });
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(envelope)}\r\n--${boundary}--`;
    const url = new URL(uploadApi);
    url.searchParams.set('uploadType', 'multipart');
    url.searchParams.set('fields', 'id');
    const response = await this.request(url, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body
    }, true);
    let result;
    try { result = await response.json(); }
    catch { throw new DriveError('The upload response could not be verified.', response.status, true); }
    if (!result || typeof result.id !== 'string' || !idPattern.test(result.id)) throw new DriveError('The upload response could not be verified.', response.status, true);
    return result.id;
  }

  async delete(id) {
    if (typeof id !== 'string' || !idPattern.test(id)) throw new TypeError('Invalid Drive file ID.');
    try { await this.request(new URL(`${api}/${id}`), { method: 'DELETE' }); }
    catch (error) { if (!(error instanceof DriveError && error.status === 404)) throw error; }
  }
}
