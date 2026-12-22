const api = 'https://www.googleapis.com/drive/v3/files';
const uploadApi = 'https://www.googleapis.com/upload/drive/v3/files';
const snapshotName = 'my-financial-diary-vault-v1';
const idPattern = /^[A-Za-z0-9_-]+$/;

export class DriveError extends Error {
  constructor(message, status, outcomeUnknown = false) {
    super(message);
    this.name = 'DriveError';
    this.status = status;
    this.outcomeUnknown = outcomeUnknown;
  }
}

export class DriveSnapshots {
  constructor(getAccessToken, fetchRequest = fetch) {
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
      url.searchParams.set('fields', 'nextPageToken,files(id,name,modifiedTime)');
      url.searchParams.set('pageSize', '100');
      if (pageToken) url.searchParams.set('pageToken', pageToken);
      const response = await this.request(url);
      const result = await response.json();
      if (!Array.isArray(result.files) || result.files.some(file => !idPattern.test(file.id) || file.name !== snapshotName)) {
        throw new DriveError('Google Drive returned an invalid snapshot listing.', response.status);
      }
      files.push(...result.files);
      pageToken = result.nextPageToken;
      if (pageToken && typeof pageToken !== 'string') throw new DriveError('Google Drive returned an invalid page token.', response.status);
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

  async append(envelope) {
    if (!envelope || envelope.version !== 1 || !envelope.data || !envelope.recovery || !Array.isArray(envelope.passkeys)) {
      throw new TypeError('An encrypted vault envelope is required.');
    }
    const boundary = `mfd_${crypto.randomUUID().replaceAll('-', '')}`;
    const metadata = JSON.stringify({ name: snapshotName, parents: ['appDataFolder'], mimeType: 'application/json' });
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
    if (!result.id || !idPattern.test(result.id)) throw new DriveError('The upload response could not be verified.', response.status, true);
    return result.id;
  }
}
