import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { installMocks } from './mocks.mjs';

const extension = resolve(process.env.SMOKE_EXT || 'dist');
const out = resolve(process.env.SMOKE_OUT || 'tests/artifacts/sun-moon');
mkdirSync(out, { recursive: true });
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'margin-eclipse-')), {
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
  headless: true, viewport: { width: 1440, height: 900 }, hasTouch: true,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const results = [], errors = [];
try {
  await installMocks(context);
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const seed = patch => worker.evaluate(async patch => {
    const key = 'margin:settings';
    const saved = (await chrome.storage.local.get(key))[key];
    await chrome.storage.local.set({ [key]: { ...saved, ...patch } });
  }, patch);
  const saved = theme => worker.evaluate(async theme => {
    const key = 'margin:settings';
    for (let i = 0; i < 60; i++) {
      if ((await chrome.storage.local.get(key))[key].theme === theme) return true;
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    return false;
  }, theme).then(found => assert(found, `stored theme must be ${theme}`));
  let page = context.pages()[0];
  const watchErrors = () => page.on('pageerror', error => errors.push(error.message));
  watchErrors();

  async function settled(host, theme, tab = page) {
    await tab.waitForFunction(({ host, theme }) => {
      const root = document.querySelector(host)?.shadowRoot;
      const button = root?.querySelector('.ts');
      return button?.dataset.state === theme && button.dataset.progress === (theme === 'dark' ? '0.0000' : '1.0000')
        && root.querySelector('.app').dataset.theme === theme && !button.classList.contains('moving');
    }, { host, theme }, { timeout: 10000 }).catch(async error => {
      const observed = await tab.locator(`${host} .ts`).evaluateAll(controls => controls.map(el => ({
        state: el.dataset.state, phase: el.dataset.progress, theme: el.closest('.app').dataset.theme,
      })));
      throw new Error(`${tab.url()} expected ${theme}, observed ${JSON.stringify(observed)}`, { cause: error });
    });
    assert.equal(await tab.locator(`${host} .ts`).getAttribute('aria-checked'), String(theme === 'dark'));
  }
  async function phase(host, low, high) {
    await page.waitForFunction(({ host, low, high }) => {
      const p = Number(document.querySelector(host)?.shadowRoot?.querySelector('.ts').dataset.progress);
      return p >= low && p <= high;
    }, { host, low, high });
  }

  for (const [name, url, host] of [
    ['home', 'https://www.bilibili.com/', '#margin-root'],
    ['watch', 'https://www.bilibili.com/video/BV1mdxN68E7F/', '#margin-watch-top'],
    ['space', 'https://space.bilibili.com/2', '#margin-root'],
  ]) {
    if (name !== 'home') {
      const previous = page;
      page = await context.newPage();
      watchErrors();
      await previous.close();
    }
    await seed({ theme: 'dark', intro: false, reduceMotion: false, uiEffects: true, glass: 'liquid', bg: { mode: 'off' } });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const button = page.getByRole('switch', { name: '暗色主题' });
    await settled(host, 'dark');
    const geometry = await button.evaluate(el => {
      const track = el.querySelector('.ts-c').getBoundingClientRect();
      const thumb = el.querySelector('.ts-sm').getBoundingClientRect();
      return { ratio: track.width / track.height, lens: thumb.width / track.width, top: thumb.top - track.top, end: track.right - thumb.right };
    });
    assert(Math.abs(geometry.ratio - 2) < .04 && Math.abs(geometry.lens - 38/88) < .01, JSON.stringify(geometry));
    assert(Math.abs(geometry.top - geometry.end) < .2, JSON.stringify(geometry));

    await button.click();
    await phase(host, .33, .57);
    const totality = await button.evaluate(el => {
      const root = el.getRootNode();
      return {
        theme: root.querySelector('.app').dataset.theme,
        ring: Number(el.querySelector('.ts-ring').style.opacity),
        cut: Number(el.querySelector('.ts-occluder').getAttribute('cx')),
        rays: Number(el.querySelector('.ts-rays').style.opacity),
      };
    });
    assert.deepEqual(totality, { theme: 'dark', ring: 1, cut: 0, rays: 0 });
    await settled(host, 'light');
    await saved('light');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await settled(host, 'light');

    await button.click();
    const reversal = await page.waitForFunction(host => {
      const root = document.querySelector(host).shadowRoot;
      const control = root.querySelector('.ts');
      const before = Number(control.dataset.progress);
      if (before < .25 || before > .62) return false;
      // Sample both sides of the same click even if the browser is busy between commands.
      const theme = root.querySelector('.app').dataset.theme;
      control.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }));
      return { before, after: Number(control.dataset.progress), theme };
    }, host);
    const { before, after, theme } = await reversal.jsonValue();
    assert.equal(theme, 'dark');
    assert.equal(before, after, 'reverse click restarted instead of retargeting');
    await settled(host, 'light');
    await saved('light');

    await button.press('Space');
    assert.equal(await button.getAttribute('data-progress'), '0.0000');
    assert.equal(await button.evaluate(el => el.getRootNode().activeElement === el), true);
    await button.press('Enter');
    await settled(host, 'light');
    await saved('light');
    if (name === 'home') {
      const bounds = await button.boundingBox();
      const y = bounds.y + bounds.height / 2;
      await page.mouse.move(bounds.x + bounds.width * .24, y);
      await page.mouse.down();
      await page.mouse.move(bounds.x + bounds.width * .79, y, { steps: 5 });
      await page.mouse.up();
      await settled(host, 'dark');
      await saved('dark');
      await button.click();
      await phase(host, .01, .49);
      await saved('light');
      await page.reload({ waitUntil: 'domcontentloaded' });
      await settled(host, 'light');
    }
    await page.screenshot({ path: join(out, `${name}-light.png`) });
    results.push({ name, geometry, totality });
    console.log(`PASS ${name} totality, reverse, keyboard and persistence`);
  }

  const url = 'https://www.bilibili.com/', host = '#margin-root';
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await seed({ theme: 'auto' });
  await page.goto(url);
  await settled(host, 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await settled(host, 'light');
  const crossTab = await context.newPage();
  await crossTab.emulateMedia({ colorScheme: 'light' });
  await crossTab.goto(url);
  await settled(host, 'light', crossTab);
  await page.bringToFront();
  await page.setViewportSize({ width: 390, height: 760 });
  const narrow = page.locator(`${host} .ts`);
  const box = await narrow.boundingBox();
  assert(box && box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
  await narrow.tap();
  await settled(host, 'dark');
  await settled(host, 'dark', crossTab);
  await saved('dark');
  await page.screenshot({ path: join(out, 'narrow-dark.png') });

  for (const [glass, filter] of [['liquid', /blur\(3px/], ['soft', /blur\(10px/], ['flat', /^none$/]]) {
    await seed({ glass });
    assert.equal(await narrow.locator('.ts-refract').count(), 0);
    for (const part of ['.ts-c']) {
      await page.waitForFunction(({ host, part, filter }) => {
        const el = document.querySelector(host)?.shadowRoot?.querySelector(part);
        return el && new RegExp(filter).test(getComputedStyle(el).backdropFilter);
      }, { host, part, filter: filter.source });
    }
  }
  await seed({ glass: 'liquid' });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  await page.waitForFunction(host => {
    const root = document.querySelector(host)?.shadowRoot;
    return root?.querySelector('.app').dataset.glass === 'liquid' &&
      [...root.querySelectorAll('.ts-c, .ts-refract')].every(el => getComputedStyle(el).backdropFilter === 'none');
  }, host);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp.detach();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed({ uiEffects: false });
  await page.waitForFunction(() => document.documentElement.classList.contains('margin-ui-still'));
  await narrow.tap();
  assert.equal(await narrow.getAttribute('data-progress'), '1.0000');
  await saved('light');

  await seed({ uiEffects: true });
  await page.waitForFunction(() => !document.documentElement.classList.contains('margin-ui-still'));
  await narrow.tap();
  await phase(host, .5, .90);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settled(host, 'dark');
  await saved('dark');
  await crossTab.close();
  assert.deepEqual(errors, []);
  console.log('PASS reduced motion, touch, narrow layout, cross-tab/system sync and material levels');
} finally {
  writeFileSync(join(out, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  await context.close();
}
