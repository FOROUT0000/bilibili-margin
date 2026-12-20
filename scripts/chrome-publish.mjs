// Chrome Web Store API v2. This runs only on the release runner, never in the extension.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const api = 'https://chromewebstore.googleapis.com';
const required = ['CWS_PUBLISHER_ID', 'CWS_EXTENSION_ID', 'CWS_CLIENT_ID', 'CWS_CLIENT_SECRET', 'CWS_REFRESH_TOKEN'];

export async function publishChrome(env, getPackage, request = fetch, wait = delay) {
  const missing = required.filter(key => !env[key]?.trim());
  if (missing.length === required.length) return 'No Chrome credentials configured. Upload margin.zip manually.';
  if (missing.length) throw new Error('Incomplete Chrome configuration. Missing ' + missing.join(', '));
  const item = env.CWS_EXTENSION_ID;
  const publisher = env.CWS_PUBLISHER_ID;
  if (!/^[a-p]{32}$/.test(item) || !/^[a-zA-Z0-9_-]+$/.test(publisher)) throw new Error('Invalid Chrome publisher or extension ID');
  const name = `publishers/${publisher}/items/${item}`;
  const { version, zip } = getPackage();
  if (env.GITHUB_REF !== 'refs/tags/v' + version) throw new Error('Chrome package does not match the release tag');

  async function call(action, url, options) {
    // Keep credentials, package data and raw error responses out of job logs.
    const res = await request(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(90000) });
    if (!res.ok) throw new Error(`Chrome ${action} failed (HTTP ${res.status})`);
    return res.json().catch(() => { throw new Error(`Invalid Chrome ${action} response`); });
  }
  const token = await call('OAuth', 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env.CWS_CLIENT_ID,
      client_secret: env.CWS_CLIENT_SECRET, refresh_token: env.CWS_REFRESH_TOKEN }),
  });
  if (!token.access_token) throw new Error('Missing Chrome access token');
  async function store(action, data, type) {
    const prefix = action === 'upload' ? '/upload/v2/' : '/v2/';
    const result = await call(action, api + prefix + name + ':' + action, {
      method: data ? 'POST' : 'GET', body: data,
      headers: { Authorization: 'Bearer ' + token.access_token, ...(type ? { 'Content-Type': type } : {}) },
    });
    if ((result.name && result.name !== name) || (result.itemId && result.itemId !== item)) {
      throw new Error('Chrome API returned a different item');
    }
    return result;
  }
  const status = await store('fetchStatus');
  const pending = status.submittedItemRevisionStatus;
  const matches = rev => rev?.distributionChannels?.some(channel => channel.crxVersion === version);
  if (matches(status.publishedItemRevisionStatus)) return 'Chrome version already published.';
  if (['PENDING_REVIEW', 'STAGED'].includes(pending?.state)) {
    if (matches(pending)) return 'Chrome version already submitted.';
    throw new Error('Another Chrome submission is awaiting review or publication');
  }
  if (status.lastAsyncUploadState === 'IN_PROGRESS') throw new Error('Another Chrome upload is in progress');
  const upload = await store('upload', zip, 'application/zip');
  let state = upload.uploadState;
  if (upload.crxVersion && upload.crxVersion !== version) throw new Error('Unexpected Chrome upload version');
  for (let i = 0; state === 'IN_PROGRESS' && i < 24; i++) {
    await wait(5000);
    state = (await store('fetchStatus')).lastAsyncUploadState;
  }
  if (state !== 'SUCCEEDED') throw new Error('Chrome upload failed or did not finish in time');
  const result = await store('publish', JSON.stringify({ publishType: 'DEFAULT_PUBLISH' }), 'application/json');
  if (!['PENDING_REVIEW', 'STAGED', 'PUBLISHED', 'PUBLISHED_TO_TESTERS'].includes(result.state)) {
    throw new Error('Chrome submission was not accepted');
  }
  return `Chrome ${version} submission state: ${result.state}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await publishChrome(process.env, () => {
    const file = 'margin.zip';
    const manifest = JSON.parse(execFileSync('unzip', ['-p', file, 'manifest.json'], { encoding: 'utf8' }));
    return { version: manifest.version, zip: readFileSync(file) };
  }));
}
