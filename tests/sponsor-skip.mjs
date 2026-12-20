// 真实扩展后台 + 原生媒体播放/seek；只把 B 站网络接口替换为离线样本。
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { installMocks } from './mocks.mjs';

const bvid = 'BV1mdxN68E7F', watch = `https://www.bilibili.com/video/${bvid}/`;
const dir = mkdtempSync(join(tmpdir(), 'margin-sponsor-test-'));
const ext = resolve(process.env.SMOKE_EXT || 'dist');
const ctx = await chromium.launchPersistentContext(dir, {
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
  headless: true, viewport: { width: 1440, height: 900 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--autoplay-policy=no-user-gesture-required'],
});
try {
  await installMocks(ctx, (u) => u.includes('/x/web-interface/view?') ? { code: 0, data: { pages: [{ page: 1, cid: 101 }, { page: 2, cid: 102 }, { page: 3, cid: 103 }] } } : null);
  await ctx.addInitScript(() => sessionStorage.setItem('margin:intro-played', '1'));
  let providerCalls = 0;
  let providerSeen;
  const firstProvider = new Promise((resolve) => { providerSeen = resolve; });
  let retiredCalls = 0;
  let fallbackCalls = 0;
  await ctx.route('https://api.bilibili.com/x/player/v2?**', async route => {
    assert.equal(new URL(route.request().url()).searchParams.get('cid'), '103');
    fallbackCalls++;
    if (fallbackCalls === 1) return route.fulfill({status: 503});
    await route.fulfill({ json: { code: 0, data: { cid: 103, view_points: [{content:'广告',from:5,to:15}] } } });
  });
  await ctx.route('https://bsbsb.top/**', route => { retiredCalls++; return route.abort(); });
  await ctx.route('https://api.bilibili.com/x/player/wbi/v2?**', async route => {
    providerCalls++;
    const url = new URL(route.request().url());
    assert.equal(url.searchParams.get('bvid'), bvid);
    const cid = url.searchParams.get('cid');
    if (cid === '103') return route.fulfill({status: 503});
    const chapter = (content, from, to) => ({ content, from, to });
    const view_points = cid === '101'
      ? [chapter('广告', 10, 20), chapter('恰饭时间', 18, 25), chapter('如何关闭广告', 45, 50)]
      : [chapter('广告时间', 30, 40)];
    await route.fulfill({ json: { code: 0, data: { cid, view_points } } });
    providerSeen();
  });
  // 一分钟静音 WAV，浏览器真正解码、播放并 seek，不覆盖媒体属性或事件。
  const wav = Buffer.alloc(44 + 60 * 8000 * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  await ctx.route('https://www.bilibili.com/margin-test.wav', (route) => {
    const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '');
    const start = range ? Number(range[1]) : 0, end = range?.[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
    return route.fulfill({ status: range ? 206 : 200, contentType: 'audio/wav',
      headers: { 'accept-ranges': 'bytes', ...(range ? { 'content-range': `bytes ${start}-${end}/${wav.length}` } : {}) }, body: wav.subarray(start, end + 1) });
  });
  const page = ctx.pages()[0];
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
  const settings = (patch) => sw.evaluate(async (p) => {
    const current = (await chrome.storage.local.get('margin:settings'))['margin:settings'] ?? {};
    await chrome.storage.local.set({ 'margin:settings': { ...current, ...p } });
  }, patch);
  await settings({ bg: { mode: 'off' }, intro: false, privacyExternal: false });
  await page.goto(watch, { waitUntil: 'domcontentloaded' });
  await page.locator('#margin-watch-top header.top').waitFor();
  await page.evaluate(async () => {
    const v = document.querySelector('video'); v.src = '/margin-test.wav'; v.load();
    await new Promise((resolve) => v.addEventListener('loadedmetadata', resolve, { once: true }));
  });
  await page.waitForTimeout(1200);
  await page.waitForFunction(() => { const v = document.querySelector('video'); return v.readyState === 4 && v.seekable.length && v.seekable.end(0) >= 60; });
  assert.equal(providerCalls, 0);
  await page.locator('#margin-watch-top .top [aria-label="设置"]').click();
  await page.locator('#margin-watch-top .sheet[aria-label="设置"]').getByRole('tab', { name: '内容过滤', exact: true }).click();
  const toggle = page.locator('#margin-watch-top [role="switch"][aria-label="跳过视频内广告"]');
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  await page.evaluate(() => document.getElementById('margin-watch-top').shadowRoot.querySelector('[role="switch"][aria-label="跳过视频内广告"]').click());
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('video').duration === 60);
  await Promise.race([firstProvider,page.waitForTimeout(18000)]);
  assert.equal(providerCalls, 1);
  console.log('PASS off by default; enabling uses first-party chapter metadata even with external services disabled');
  await page.evaluate(() => { document.querySelector('video').currentTime = 11; });
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#margin-sponsor-notice').count(), 0);
  await page.evaluate(() => document.querySelector('video').play());
  await page.locator('#margin-sponsor-notice button').waitFor();
  await page.locator('#margin-watch-top .app[data-video-playing]').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#margin-watch-top .top .search').evaluate(el => getComputedStyle(el).backdropFilter), 'none');
  let time = await page.evaluate(() => document.querySelector('video').currentTime);
  assert.ok(time >= 25 && time < 28, `overlap skip ended at ${time}`);
  assert.equal(await page.evaluate(() => document.querySelector('video').paused), false);
  console.log('PASS native playback skips the merged advertisement range, never a different video');
  await page.locator('#margin-sponsor-notice button').click();
  await page.waitForTimeout(900);
  time = await page.evaluate(() => document.querySelector('video').currentTime);
  assert.ok(time >= 11 && time < 15, `undo returned to ${time}`);
  assert.equal(await page.locator('#margin-sponsor-notice').count(), 0);
  console.log('PASS undo restores playback and exempts overlapping marks for this video');
  await page.evaluate(() => { document.querySelector('video').currentTime = 46; });
  await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => document.querySelector('video').currentTime < 49));
  console.log('PASS discussion about advertising does not skip');
  await page.evaluate(() => { history.pushState({}, '', '?p=2'); document.querySelector('video').currentTime = 11; });
  await page.waitForTimeout(1300);
  assert.ok(await page.evaluate(() => document.querySelector('video').currentTime < 15));
  await page.evaluate(() => { document.querySelector('video').currentTime = 31; });
  await page.locator('#margin-sponsor-notice button').waitFor();
  assert.ok(await page.evaluate(() => document.querySelector('video').currentTime >= 40));
  assert.equal(providerCalls, 2);
  console.log('PASS SPA part changes use the matching CID and independent chapter metadata');
  await settings({ sponsorSkip: false });
  await page.waitForFunction(() => !document.getElementById('margin-sponsor-notice'));
  await page.evaluate(() => { document.querySelector('video').currentTime = 31; });
  await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => document.querySelector('video').currentTime < 35));
  assert.equal(providerCalls, 2);
  // The newer player can put its real media element inside an open component.
  await page.evaluate(() => {
    const video = document.querySelector('video');
    const host = document.createElement('bwp-video');
    video.replaceWith(host);
    host.attachShadow({ mode: 'open' }).append(video);
  });
  await settings({ sponsorSkip: true });
  const nestedVideo = page.locator('bwp-video video');
  await nestedVideo.evaluate(async v => { await v.play(); v.currentTime = 31; });
  await page.locator('#margin-sponsor-notice button').waitFor();
  assert.ok(await nestedVideo.evaluate(v => v.currentTime >= 40));
  assert.equal(fallbackCalls, 0, 'no redundant request while chapters are available');
  await page.evaluate(() => history.pushState({}, '', '?p=3'));
  await page.locator('#margin-sponsor-notice').getByRole('button', {name:'重试'}).waitFor();
  assert.equal(fallbackCalls, 1);
  await nestedVideo.evaluate(v => {v.currentTime = 6;});
  await page.locator('#margin-sponsor-notice').getByRole('button', {name:'重试'}).click();
  await page.locator('#margin-sponsor-notice').getByRole('button', {name:'撤销跳过'}).waitFor();
  assert.equal(fallbackCalls, 2);
  assert.ok(await nestedVideo.evaluate(v => v.currentTime >= 15));
  console.log('PASS first-party fallback, unavailable status and manual retry');
  await settings({ sponsorSkip: false });
  assert.equal(retiredCalls, 0);
  assert.deepEqual(errors, []);
  console.log('PASS disabling immediately removes the notice and stops skipping');
} finally { await ctx.close(); rmSync(dir, { recursive: true, force: true }); }
