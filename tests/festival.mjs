import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { installMocks } from './mocks.mjs';
const ext = resolve(process.env.SMOKE_EXT || 'dist'), out = resolve(process.env.SMOKE_OUT || 'tests/artifacts/festival');
mkdirSync(out, { recursive: true });
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'margin-festival-')), {
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
  headless: true, viewport: { width: 1440, height: 1000 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
try {
  await installMocks(ctx);
  const festival = 'https://www.bilibili.com/festival/test?bvid=BV1xx411c7mD&p=2';
  await ctx.route('https://www.bilibili.com/festival/**', route => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: `<!doctype html><style>
      body { margin:0; background:rgb(81, 52, 140); color:rgb(255, 245, 200) }
      #hero { height:110px; background:rgb(2, 20, 83) }
      #bilibili-player { max-width:960px; margin:auto } .bpx-player-video-area { aspect-ratio:16/9 }
    </style><header id="bili-header-container">原顶栏</header><main id="app">
    <div id="hero">活动主视觉</div>
    <div id="bilibili-player"><div class="bpx-player-container" data-screen="normal"><div class="bpx-player-video-area">
      <div class="bpx-player-video-wrap"><video muted></video></div></div></div></div>
    <div id="comment">活动讨论</div></main>`,
  }));
  const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const configure = pageOff => worker.evaluate(pageOff => chrome.storage.local.set({
    'margin:settings': { intro: false, theme: 'dark', watchHdLayout: true, videoProgress: true, pageOff },
  }), pageOff);
  await configure([]);
  const errors = [];
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(festival);
  await page.locator('html.margin-festival #margin-watch-top .top').waitFor();
  assert.equal(await page.locator('html.margin-skin, html.margin-watch, #margin-bg, [data-margin-hd-preview]').count(), 0);
  assert.equal(await page.locator('#bili-header-container').isVisible(), false);
  for (const width of [1440, 780]) {
    await page.setViewportSize({ width, height: 940 });
    const geometry = await page.evaluate(() => ({
      bg: getComputedStyle(document.body).backgroundColor,
      hero: getComputedStyle(document.querySelector('#hero')).backgroundColor,
      comments: getComputedStyle(document.querySelector('#comment')).color,
      radius: getComputedStyle(document.querySelector('.bpx-player-video-area')).borderBottomLeftRadius,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    assert.equal(geometry.bg, 'rgb(81, 52, 140)');
    assert.equal(geometry.hero, 'rgb(2, 20, 83)');
    assert.equal(geometry.comments, 'rgb(255, 245, 200)');
    assert(parseFloat(geometry.radius) > 0);
    assert(geometry.overflow <= 1);
    await page.screenshot({ path: join(out, 'festival-' + width + '.png') });
  }
  await page.locator('.bpx-player-container').evaluate(el => { el.dataset.screen = 'web'; });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.bpx-player-video-area')).borderTopLeftRadius === '0px');
  await page.goto('about:blank');
  await configure(['watch']);
  await page.goto(festival);
  await page.waitForFunction(() => localStorage.getItem('margin:skin:watch') === '0');
  assert.equal(await page.locator('html.margin-festival, #margin-watch-top').count(), 0);
  assert(await page.locator('#bili-header-container').isVisible());
  assert.deepEqual(errors, []);
  console.log('pass: festival header, native hero and comments, player corners, web fullscreen and page opt-out');
} finally { await ctx.close(); }
