import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { installMocks } from './mocks.mjs';

const ext = resolve(process.env.SMOKE_EXT || 'dist');
const out = resolve(process.env.SMOKE_OUT || 'tests/artifacts/video-progress');
mkdirSync(out, { recursive: true });

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'margin-video-progress-')), {
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
  headless: true,
  viewport: { width: 1440, height: 900 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
const errors = [];

try {
  await installMocks(context);
  const wav = Buffer.alloc(44 + 10 * 8000 * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  await context.route('https://www.bilibili.com/margin-video-progress.wav', route => {
    const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
    return route.fulfill({
      status: range ? 206 : 200,
      contentType: 'audio/wav',
      body: wav.subarray(start, end + 1),
      headers: { 'accept-ranges': 'bytes', ...(range ? { 'content-range': `bytes ${start}-${end}/${wav.length}` } : {}) },
    });
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({
    'margin:settings': {
      intro: false, weather: false, footprint: false, bg: { mode: 'off' },
      theme: 'light', autoWeb: false, wide: false, videoProgress: false,
    },
  }));

  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
  await page.locator('#margin-watch-top .top').waitFor();

  const panel = page.locator('#margin-watch-top .vp');
  assert.equal(await panel.count(), 0, 'disabled progress panel is not mounted on startup');

  await page.evaluate(async () => {
    const video = document.querySelector('video');
    await new Promise((resolve, reject) => {
      video.addEventListener('loadedmetadata', resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('fixture media failed to load')), { once: true });
      video.src = '/margin-video-progress.wav';
      video.load();
    });
  });
  const seek = (time) => page.evaluate(async (value) => {
    const video = document.querySelector('video');
    await new Promise((resolve) => {
      const done = () => {
        video.removeEventListener('seeked', done);
        resolve();
      };
      video.addEventListener('seeked', done);
      video.currentTime = value;
      setTimeout(done, 600);
    });
    video.dispatchEvent(new Event('seeked'));
  }, time);
  await seek(2);

  await page.locator('#margin-watch-top .hd-settings').click();
  const dialog = page.getByRole('dialog', { name: '设置', exact: true });
  await dialog.getByRole('tab', { name: '播放页', exact: true }).click();
  const toggle = dialog.getByRole('switch', { name: '视频进度悬浮窗', exact: true });
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-checked'), 'true');
  await page.waitForFunction(() => document.getElementById('margin-watch-top').shadowRoot
    .querySelector('[aria-label="视频进度悬浮窗"]')?.getAttribute('aria-checked') === 'true');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });

  await panel.waitFor({ state: 'visible' });
  assert.equal(await worker.evaluate(async () => {
    const settings = (await chrome.storage.local.get('margin:settings'))['margin:settings'];
    return settings.videoProgress;
  }), true);
  assert.equal(await panel.locator('.vp-eyebrow').textContent(), '当前视频进度');
  assert.equal(await panel.locator('.vp-title').textContent(), '离线冒烟测试视频');
  assert.equal(await panel.locator('.vp-percent').textContent(), '20.0%');
  assert.equal(await panel.locator('.vp-ep').isVisible(), false);
  assert.equal(await panel.locator('.vp-stat:not(.vp-ep) strong').nth(0).textContent(), '0:02');
  assert.equal(await panel.locator('.vp-stat:not(.vp-ep) strong').nth(1).textContent(), '0:10');
  assert.equal(await panel.locator('.vp-grid').evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length), 2);

  await seek(8);
  await page.waitForFunction(() => document.getElementById('margin-watch-top').shadowRoot
    .querySelector('.vp-percent')?.textContent === '80.0%');
  assert.equal(await panel.locator('.vp-stat:not(.vp-ep) strong').nth(0).textContent(), '0:08');
  await page.screenshot({ path: join(out, 'single.png') });
  console.log('PASS ordinary single-video progress follows current playback time');

  await page.evaluate(() => {
    const right = document.querySelector('.right-container');
    const pod = document.createElement('div');
    pod.className = 'video-pod';
    pod.innerHTML = `
      <div class="pod-item">
        <div class="simple-base-item head active"><div class="title"><span class="title-txt">网课合集</span></div></div>
        <div class="simple-base-item page-item"><div class="title"><span class="title-txt">第一课</span></div><div class="stats"><span class="stat-item">00:05</span></div></div>
        <div class="simple-base-item page-item active"><div class="title"><span class="title-txt">第二课</span></div><div class="stats"><span class="stat-item">00:10</span></div></div>
        <div class="simple-base-item page-item"><div class="title"><span class="title-txt">第三课</span></div><div class="stats"><span class="stat-item">00:04</span></div></div>
      </div>`;
    right.append(pod);
    pod.querySelector('.page-item.active').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await seek(2);
  await page.waitForFunction(() => document.getElementById('margin-watch-top').shadowRoot
    .querySelector('.vp-percent')?.textContent === '36.8%');
  assert.equal(await panel.locator('.vp-eyebrow').textContent(), '当前合集进度');
  assert.equal(await panel.locator('.vp-stat:not(.vp-ep) span').first().textContent(), '播放至');
  assert.equal(await panel.locator('.vp-title').textContent(), '网课合集');
  assert.equal(await panel.locator('.vp-ep').isVisible(), true);
  assert.equal(await panel.locator('.vp-ep strong').textContent(), '第 2 / 3 集');
  assert.equal(await panel.locator('.vp-stat:not(.vp-ep) strong').nth(0).textContent(), '0:07');
  assert.equal(await panel.locator('.vp-stat:not(.vp-ep) strong').nth(1).textContent(), '0:19');
  assert.equal(await panel.locator('.vp-grid').evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length), 3);

  await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.video-pod .page-item')];
    rows[1].classList.remove('active');
    rows[2].classList.add('active');
    rows[2].dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await seek(1);
  await page.waitForFunction(() => document.getElementById('margin-watch-top').shadowRoot
    .querySelector('.vp-percent')?.textContent === '84.2%');
  assert.equal(await panel.locator('.vp-ep strong').textContent(), '第 3 / 3 集');
  assert.equal(await panel.locator('.vp-stat:not(.vp-ep) strong').nth(0).textContent(), '0:16');
  await page.screenshot({ path: join(out, 'collection.png') });
  console.log('PASS collection progress follows active episode and durations');

  const before = await panel.boundingBox();
  const head = await panel.locator('.vp-head').boundingBox();
  await page.mouse.move(head.x + 40, head.y + 18);
  await page.mouse.down();
  await page.mouse.move(head.x - 80, head.y - 62, { steps: 6 });
  await page.mouse.up();
  const after = await panel.boundingBox();
  assert(after.x < before.x - 80 && after.y < before.y - 60, JSON.stringify({ before, after }));
  assert.equal(await panel.evaluate((element) => element.style.left.endsWith('px')), true);
  assert.equal(await panel.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.left >= 8 && rect.top >= 8 && rect.right <= innerWidth - 8 && rect.bottom <= innerHeight - 8;
  }), true);
  console.log('PASS progress card can be dragged within the viewport');

  await panel.locator('.vp-min').click();
  assert.equal(await panel.getAttribute('data-minimized'), 'true');
  assert.equal(await panel.locator('.vp-grid').isVisible(), false);
  assert.equal(await panel.locator('.vp-min').getAttribute('aria-expanded'), 'false');
  assert((await panel.boundingBox()).width < 260);
  await panel.locator('.vp-min').click();
  assert.equal(await panel.getAttribute('data-minimized'), 'false');
  assert.equal(await panel.locator('.vp-grid').isVisible(), true);
  assert.equal(await panel.locator('.vp-min').getAttribute('aria-expanded'), 'true');
  console.log('PASS progress card minimizes and expands');

  await page.evaluate(() => {
    document.querySelector('.video-pod')?.remove();
    const right = document.querySelector('.right-container');
    const pod = document.createElement('div');
    pod.className = 'video-pod';
    pod.innerHTML = `
      <div class="video-pod__list list">
        <div class="simple-base-item active"><div class="title"><span class="title-txt">P1</span></div><div class="stats"><span class="stat-item">00:10</span></div></div>
        <div class="simple-base-item"><div class="title"><span class="title-txt">P2</span></div><div class="stats"><span class="stat-item">00:10</span></div></div>
      </div>`;
    right.append(pod);
    pod.querySelector('.simple-base-item.active').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await seek(4);
  await page.waitForFunction(() => {
    const root = document.getElementById('margin-watch-top').shadowRoot;
    return root.querySelector('.vp-percent')?.textContent === '20.0%'
      && root.querySelector('.vp-ep strong')?.textContent === '第 1 / 2 集';
  });
  assert.equal(await panel.locator('.vp-title').textContent(), '离线冒烟测试视频');
  assert.equal(await panel.locator('.vp-stat:not(.vp-ep) strong').nth(1).textContent(), '0:20');
  console.log('PASS multi-part flat playlist uses collection progress');

  await worker.evaluate(async () => {
    const current = (await chrome.storage.local.get('margin:settings'))['margin:settings'];
    await chrome.storage.local.set({ 'margin:settings': { ...current, theme: 'dark' } });
  });
  await page.waitForFunction(() => document.getElementById('margin-watch-top').shadowRoot
    .querySelector('.app')?.getAttribute('data-theme') === 'dark');
  assert.equal(await panel.evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(26, 26, 28)');
  await page.screenshot({ path: join(out, 'collection-dark.png') });
  console.log('PASS progress card follows the active light / dark theme');

  await page.locator('#margin-watch-top .hd-settings').click();
  await dialog.getByRole('tab', { name: '播放页', exact: true }).click();
  const modeFloating = dialog.getByRole('radio', { name: '悬浮右下角', exact: true });
  const modeDocked = dialog.getByRole('radio', { name: '固定在右侧栏', exact: true });
  assert.equal(await modeFloating.getAttribute('aria-checked'), 'true');
  await modeDocked.click();
  assert.equal(await modeDocked.getAttribute('aria-checked'), 'true');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });

  const dockHost = page.locator('#margin-video-progress-dock');
  const dockPanel = dockHost.locator('.vp');
  await dockHost.waitFor({ state: 'visible' });
  await dockPanel.waitFor({ state: 'visible' });
  assert.equal(await worker.evaluate(async () => {
    const settings = (await chrome.storage.local.get('margin:settings'))['margin:settings'];
    return settings.videoProgressMode;
  }), 'docked');
  assert.equal(await panel.isVisible(), false);
  assert.equal(await dockPanel.evaluate((element) => getComputedStyle(element).position), 'static');
  assert.equal(await dockPanel.evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(26, 26, 28)');
  const placement = await page.evaluate(() => {
    const host = document.getElementById('margin-video-progress-dock');
    const pod = document.querySelector('.video-pod');
    const hostRect = host.getBoundingClientRect();
    const podRect = pod.getBoundingClientRect();
    return {
      beforePod: host.nextElementSibling === pod,
      sameParent: host.parentElement === pod.parentElement,
      width: hostRect.width,
      podWidth: podRect.width,
      bottom: hostRect.bottom,
      podTop: podRect.top,
    };
  });
  assert.equal(placement.beforePod, true, 'docked card sits immediately before the episode list');
  assert.equal(placement.sameParent, true);
  assert(Math.abs(placement.width - placement.podWidth) < 2);
  assert(placement.bottom <= placement.podTop, JSON.stringify(placement));
  assert.equal(await dockPanel.locator('.vp-title').textContent(), '离线冒烟测试视频');
  assert.equal(await dockPanel.locator('.vp-percent').textContent(), '20.0%');
  assert.equal(await dockPanel.locator('.vp-ep strong').textContent(), '第 1 / 2 集');
  assert.equal(await dockPanel.locator('.vp-stat:not(.vp-ep) strong').nth(1).textContent(), '0:20');

  await dockPanel.locator('.vp-min').click();
  assert.equal(await dockPanel.getAttribute('data-minimized'), 'true');
  assert.equal(await dockPanel.locator('.vp-grid').isVisible(), false);
  assert(Math.abs((await dockHost.boundingBox()).width - placement.width) < 2);
  await dockPanel.locator('.vp-min').click();
  assert.equal(await dockPanel.getAttribute('data-minimized'), 'false');
  assert.equal(await dockPanel.locator('.vp-grid').isVisible(), true);
  await page.screenshot({ path: join(out, 'docked-dark.png') });
  console.log('PASS docked mode places the card above the episode list and keeps the rail width');

  await page.locator('#margin-watch-top .hd-settings').click();
  await dialog.getByRole('tab', { name: '播放页', exact: true }).click();
  await modeFloating.click();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await panel.waitFor({ state: 'visible' });
  await dockHost.waitFor({ state: 'hidden' });
  assert.equal(await worker.evaluate(async () => {
    const settings = (await chrome.storage.local.get('margin:settings'))['margin:settings'];
    return settings.videoProgressMode;
  }), 'floating');
  console.log('PASS switching back to floating restores the bottom-right card');

  await page.locator('#margin-watch-top .hd-settings').click();
  await dialog.getByRole('tab', { name: '播放页', exact: true }).click();
  await modeDocked.click();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await dockHost.waitFor({ state: 'visible' });
  assert.equal(await panel.isVisible(), false);

  await page.locator('#margin-watch-top .hd-settings').click();
  await dialog.getByRole('tab', { name: '播放页', exact: true }).click();
  const off = dialog.getByRole('switch', { name: '视频进度悬浮窗', exact: true });
  await off.click();
  await panel.waitFor({ state: 'hidden' });
  await dockHost.waitFor({ state: 'hidden' });
  assert.equal(await dockHost.count(), 0, 'turning the feature off removes the dock host');
  assert.equal(await worker.evaluate(async () => {
    const settings = (await chrome.storage.local.get('margin:settings'))['margin:settings'];
    return settings.videoProgress;
  }), false);
  console.log('PASS turning the setting off removes the progress card immediately');

  assert.deepEqual(errors, []);
} finally {
  await context.close();
}

console.log('All video progress checks passed.');
