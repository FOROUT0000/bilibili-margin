import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publishChrome } from '../scripts/chrome-publish.mjs';

const env = {
  GITHUB_REF: 'refs/tags/v0.70.60', CWS_PUBLISHER_ID: 'pub-123', CWS_EXTENSION_ID: 'abcd'.repeat(8),
  CWS_CLIENT_ID: 'placeholder', CWS_CLIENT_SECRET: 'test-secret', CWS_REFRESH_TOKEN: 'test-refresh',
};
const bundle = { version: '0.70.60', zip: Buffer.from('test') };
const getPackage = () => bundle;
const unexpected = () => assert.fail('unexpected operation');
const base = 'https://chromewebstore.googleapis.com/';
const suffix = 'v2/publishers/pub-123/items/' + env.CWS_EXTENSION_ID + ':';
const token = { access_token: 'isolated' };
const ok = { uploadState: 'SUCCEEDED', crxVersion: bundle.version };
const pending = { state: 'PENDING_REVIEW', distributionChannels: [{ crxVersion: bundle.version }] };
function mock(...responses) {
  const calls = [];
  const send = async (url, init) => {
    calls.push({ url, ...init });
    const next = responses.shift();
    assert.ok(next, 'unplanned request');
    return next instanceof Response ? next : Response.json(next);
  };
  return { calls, run: () => publishChrome(env, getPackage, send, async () => {}) };
}

test('manual package without credentials, no OAuth or ZIP reads', async () => {
  assert.match(await publishChrome({}, unexpected, unexpected), /manually/);
  await assert.rejects(publishChrome({ ...env, CWS_CLIENT_ID: '' }, unexpected, unexpected), /Incomplete/);
  await assert.rejects(publishChrome({ ...env, GITHUB_REF: 'refs/heads/dev' }, getPackage, unexpected), /release tag/);
  await assert.rejects(publishChrome({ ...env, CWS_PUBLISHER_ID: '../other' }, unexpected, unexpected), /Invalid/);
});
test('official OAuth, upload ZIP, submit for review once', async () => {
  const { run, calls } = mock(token, {}, ok, pending);
  assert.match(await run(), /PENDING_REVIEW/);
  assert.deepEqual(calls.map(c => c.url), ['https://oauth2.googleapis.com/token', base + suffix + 'fetchStatus',
    base + 'upload/' + suffix + 'upload', base + suffix + 'publish']);
  assert.deepEqual(calls.map(c => c.method), ['POST', 'GET', 'POST', 'POST']);
  assert(calls.every(c => c.redirect === 'error'));
  assert.equal(calls[0].body.get('grant_type'), 'refresh_token');
  assert.equal(calls[2].body, bundle.zip);
  assert.equal(calls[2].headers.Authorization, 'Bearer isolated');
  assert.equal(JSON.parse(calls[3].body).publishType, 'DEFAULT_PUBLISH');
});
test('asynchronous upload must finish before submission', async () => {
  const { run, calls } = mock(token, {}, { uploadState: 'IN_PROGRESS' }, { lastAsyncUploadState: 'IN_PROGRESS' },
    { lastAsyncUploadState: 'SUCCEEDED' }, pending);
  await run();
  assert.equal(calls.filter(c => c.url.endsWith(':fetchStatus')).length, 3);
  assert(calls.at(-1).url.endsWith(':publish'));
});
test('reruns do not overwrite a pending review or resubmit the same version', async () => {
  assert.match(await mock(token, { submittedItemRevisionStatus: pending }).run(), /already submitted/);
  assert.match(await mock(token, { publishedItemRevisionStatus: { ...pending, state: 'PUBLISHED' } }).run(), /already published/);
  await assert.rejects(mock(token, { submittedItemRevisionStatus: { state: 'STAGED' } }).run(), /Another/);
});
test('wrong item/version, failed or timed-out uploads cannot trigger publish', async () => {
  for (const response of [{ itemId: 'different' }, { ...ok, crxVersion: '0.70.59' }, { uploadState: 'FAILED' }]) {
    const { run, calls } = mock(token, {}, response);
    await assert.rejects(run(), /Chrome/);
    assert.equal(calls.length, 3);
  }
  await assert.rejects(mock(token, {}, { uploadState: 'IN_PROGRESS' },
    ...Array(24).fill({ lastAsyncUploadState: 'IN_PROGRESS' })).run(), /time/);
});
test('upstream errors are redacted and rejection is not reported as success', async () => {
  await assert.rejects(mock(new Response(env.CWS_CLIENT_SECRET, { status: 403 })).run(),
    e => e.message.includes('403') && !e.message.includes(env.CWS_CLIENT_SECRET));
  await assert.rejects(mock(token, {}, ok, { state: 'REJECTED' }).run(), /not accepted/);
});
