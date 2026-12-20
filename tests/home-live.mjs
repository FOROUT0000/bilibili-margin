import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { installMocks } from './mocks.mjs';
const ext = resolve(process.env.SMOKE_EXT || 'dist'), out = resolve(process.env.SMOKE_OUT || 'tests/artifacts/home-live');
mkdirSync(out, { recursive: true });
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'margin-home-live-')), {
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
  headless: true, viewport: { width: 1440, height: 1000 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
let lists = 0, fail = false, delay = 0;
const previews = [], errors = [];
try {
  await installMocks(ctx, async raw => {
    const url = new URL(raw);
    if (url.pathname.endsWith('/live-activity-player.html')) previews.push(url.searchParams);
    if (!url.pathname.endsWith('/GetWebList')) return null;
    lists++;
    if (delay) await new Promise(r => setTimeout(r, delay));
    if (fail) return { code: -500, message: '直播测试错误' };
    return { code: 0, data: { rooms: [
      { uid: 9, uname: '演示主播', title: '很长的标题'.repeat(10), roomid: 12345, cover_from_user: '//i0.hdslb.com/bfs/live/1.jpg' },
      { uid: 42, uname: '另一间', room_id: 789, face: '//i0.hdslb.com/bfs/face/2.jpg' },
      { uid: 43, roomid: '123&mute=0', uname: 'invalid' },
    ] } };
  });
  const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const configure = patch => worker.evaluate(async p => {
    const k = 'margin:settings';
    await chrome.storage.local.set({ [k]: { ...(await chrome.storage.local.get(k))[k], ...p } });
  }, patch);
  await configure({ intro: false, bg: { mode: 'off' }, footprint: false, weather: false });
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('https://www.bilibili.com/');
  const grid = page.locator('#margin-root .home-grid');
  const rec = page.locator('#margin-root .tab[data-tab=rcmd]');
  const live = page.locator('#margin-root .tab[data-tab=live]');
  const cover = grid.locator('.home-live .cover');
  const frame = grid.locator('iframe');
  await grid.locator('.card .title').first().waitFor();
  assert.equal(lists, 0);
  assert.equal(await rec.getAttribute('aria-selected'), 'true');
  await live.click();
  await cover.first().waitFor();
  assert.equal(lists, 1);
  assert.equal(await cover.count(), 2);
  assert.equal(await cover.first().getAttribute('href'), 'https://live.bilibili.com/12345');
  await cover.first().hover();
  await page.waitForTimeout(600);
  assert.equal(previews.length, 0);
  const before = await cover.first().boundingBox();
  const title = grid.locator('.title').first();
  assert.equal(await title.evaluate(el => getComputedStyle(el).fontSize), '14px');
  await page.locator('#margin-root .top [aria-label="设置"]').click();
  const settings = page.getByRole('dialog', { name: '设置', exact: true });
  await settings.getByRole('tab', { name: '首页', exact: true }).click();
  const previewToggle = settings.getByRole('switch', { name: '直播悬停预览' });
  assert.equal(await previewToggle.getAttribute('aria-checked'), 'false');
  await previewToggle.click();
  await settings.locator('.block').filter({ hasText: '首页卡片字号' }).getByRole('radio', { name: '18', exact: true }).click();
  await page.keyboard.press('Escape');
  await settings.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#margin-root').shadowRoot.querySelector('.home-grid .title')).fontSize === '18px');
  assert.equal((await cover.first().boundingBox()).width, before.width);
  assert.equal(lists, 1);
  await cover.last().hover();
  await page.mouse.move(1, 1);
  await page.waitForTimeout(570);
  assert.equal(previews.length, 0);
  const loaded = page.waitForResponse(r => r.url().includes('live-activity-player.html'));
  await cover.first().hover();
  await loaded;
  assert.equal(previews.length, 1);
  assert.equal(previews[0].get('mute'), '1');
  assert.equal(previews[0].get('cid'), '12345');
  await cover.last().hover();
  await grid.locator('iframe[src*="cid=789"]').waitFor();
  assert.equal(await frame.count(), 1);
  await configure({ liveHoverPreview: false });
  await frame.waitFor({ state: 'detached' });
  await configure({ liveHoverPreview: true, homeTextSize: 16 });
  await cover.first().hover();
  await frame.waitFor();
  await rec.click();
  await frame.waitFor({ state: 'detached' });
  await grid.locator('.card .title').first().waitFor();
  assert.equal(await title.evaluate(el => getComputedStyle(el).fontSize), '16px');
  delay = 400;
  await live.click();
  await rec.click();
  await page.waitForTimeout(520);
  assert.equal(await cover.count(), 0);
  delay = 0;
  fail = true;
  await live.click();
  const status = page.locator('#margin-root .status').filter({ hasText: '直播测试错误' });
  await status.waitFor();
  fail = false;
  await status.getByRole('button').click();
  await cover.first().waitFor();
  await configure({ homeDefaultTab: 'live', liveHoverPreview: false });
  await page.reload();
  await cover.first().waitFor();
  for (const width of [1440, 900, 640]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(140);
    const bounds = await live.boundingBox();
    assert(bounds.x >= 0 && bounds.x + bounds.width <= width);
    assert(await grid.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.screenshot({ path: join(out, 'live-' + width + '.png') });
  }
  assert.deepEqual(errors, []);
  console.log('pass: opt-in muted playback, hover, cleanup, no stale results, retry, font and responsive widths');
} finally {
  writeFileSync(join(out, 'results.json'), JSON.stringify({ lists, previews: previews.map(String), errors }, null, 2));
  await ctx.close();
}
