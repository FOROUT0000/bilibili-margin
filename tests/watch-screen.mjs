import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { installMocks } from './mocks.mjs';

const extension = resolve(process.env.SMOKE_EXT || 'dist');
const out = resolve(process.env.SMOKE_OUT || 'tests/artifacts/watch-screen');
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'margin-screen-')), {
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
  headless: true,
  args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  viewport: { width: 1440, height: 900 }, locale: 'zh-CN',
});
try {
  await installMocks(context);
  await context.route('https://live.bilibili.com/12345', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html>
    <html><head><meta charset="utf-8"></head><body>
    <div class="live-room-app"><div class="app-content"><div class="app-body">
      <div id="player-ctnr"><div id="fullscreen-container" style="height:600px;background:#222"><video muted></video></div></div>
      <div id="aside-area-vm">弹幕列表</div>
    </div></div></div>
    <button id="native-full" style="position:fixed;right:16px;bottom:16px;z-index:2147483647">进入全屏</button>
    <script>document.getElementById('native-full').onclick=()=>document.getElementById('fullscreen-container').requestFullscreen();</script>
    </body></html>` }));
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const seed = patch => worker.evaluate(patch => chrome.storage.local.set({ 'margin:settings': {
    intro: false, theme: 'dark', bg: { mode: 'off' }, wide: false, autoWeb: false, webScroll: false, ...patch,
  } }), patch);
  const check = async (name, run) => {
    if (process.env.ISSUES_ONLY && !name.startsWith(process.env.ISSUES_ONLY)) return;
    await seed({});
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error' && message.text().includes('[MARGIN]')) console.log(message.text()); });
    try {
      const evidence = await run(page);
      results.push({ name, ok: true, evidence });
      console.log(`PASS ${name}`);
    } catch (error) {
      results.push({ name, ok: false, error: error.message });
      console.log(`FAIL ${name}: ${error.message}`);
    } finally {
      await page.screenshot({ path: join(out, `${name}.png`) });
      await page.close();
    }
  };
  await check('193-autoplay-release', async page => {
    await seed({ autoplayExt: true });
    await page.addInitScript(() => {
      localStorage.setItem('bpx_player_profile', '{"media":{"handoff":0}}');
      let mode = 0;
      window.player = { getHandoff: () => mode, setHandoff: v => { mode = v; } };
    });
    await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
    await page.locator('#margin-watch-top .top').waitFor();
    await page.evaluate(() => {
      const menu = document.createElement('div');
      menu.className = 'bpx-player-ctrl-setting-menu-right bpx-player-ctrl-setting';
      document.querySelector('.bpx-player-container').append(menu);
    });
    await page.locator('.bpx-player-ctrl-setting-menu-right').dispatchEvent('pointerover');
    await page.locator('.margin-patch-group').waitFor({ state: 'attached' });
    const ended = () => page.locator('.bpx-player-container video').first().evaluate(v => {
      v.dispatchEvent(new Event('ended'));
      return window.player.getHandoff();
    });
    await page.evaluate(() => {
      const list = document.createElement('div');
      list.className = 'video-pod__list section';
      list.innerHTML = '<span class="list-count">1/3</span>';
      document.body.prepend(list);
    });
    await page.evaluate(() => {
      const other = document.createElement('div');
      other.className = 'multip';
      other.innerHTML = '<span class="list-count">1/1</span>';
      document.body.prepend(other);
    });
    assert.equal(await ended(), 0, 'unrelated 1/1 count must not stop an active collection');
    await page.locator('.multip').first().evaluate(el => el.remove());
    assert.equal(await ended(), 0, 'middle of collection should advance');
    await page.locator('.list-count').first().evaluate(node => { node.textContent = '3/3'; });
    assert.equal(await ended(), 2, 'last item should pause');
    await seed({ autoplayExt: false });
    await page.waitForFunction(() => window.player.getHandoff() === 0 && !document.querySelector('.margin-patch-group'));
    assert.equal(await ended(), 0, 'disabled control must release the player');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.bpx_player_profile).media.handoff), 0);
  });
  await check('325-autoplay-profile', async page => {
    await seed({ autoplayExt: true });
    const url = 'https://www.bilibili.com/video/BV1mdxN68E7F/?handoff-fixture';
    const blank = 'https://www.bilibili.com/handoff-fixture';
    await context.route(blank, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>handoff</title>' }));
    await page.route(url, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html>
      <div class="bpx-player-container">
        <video></video><div class="bpx-player-ending-wrap"></div>
        <div class="bpx-player-ctrl-setting-menu-right bpx-player-ctrl-setting">
          <div class="bpx-player-ctrl-setting-handoff">
            <label><input id="auto" type="radio" name="handoff" value="0">Auto</label>
            <label><input id="pause" type="radio" name="handoff" value="2">Pause</label>
          </div>
        </div>
      </div>
      <div class="video-pod__list section"><span class="list-count">3/3</span></div>
      <script>
        const key = 'bpx_player_profile';
        const read = () => JSON.parse(localStorage.getItem(key));
        const video = document.querySelector('video');
        const finish = document.querySelector('.bpx-player-ending-wrap');
        const options = [...document.querySelectorAll('input[type=radio]')];
        const makePlayer = initial => {
          let mode = initial;
          return {
            calls: [],
            getHandoff: () => mode,
            setHandoff(next) {
              this.calls.push(next);
              if (mode === next) return;
              mode = next;
              this.persist();
            },
            persist() {
              const profile = read();
              profile.media.handoff = mode;
              localStorage.setItem(key, JSON.stringify(profile));
            },
          };
        };
        window.player = makePlayer(read().media.handoff);
        options.find(option => Number(option.value) === player.getHandoff()).checked = true;
        for (const option of options) option.addEventListener('change', () => {
          if (option.checked) player.setHandoff(Number(option.value));
        });
        video.addEventListener('ended', () => player.persist());
        window.handoffFixture = { makePlayer, video, finish, read };
      </script>` }));
    const other = await context.newPage();
    try {
      await other.goto(blank);
      const writeMode = mode => other.evaluate(mode => localStorage.setItem('bpx_player_profile', JSON.stringify({
        media: { handoff: mode, volume: 0.7 }, marker: 'keep',
      })), mode);
      const open = async mode => {
        await writeMode(mode);
        await page.goto(url);
        await page.locator('.margin-patch-group').waitFor({ state: 'attached' });
        // The main-world script starts 300 ms after discovering the player.
        await page.waitForFunction(() => localStorage.getItem('margin:autoplay-ext') === '1');
        await page.waitForTimeout(400);
      };
      const snapshot = () => page.evaluate(() => ({
        memory: player.getHandoff(), disk: handoffFixture.read(), calls: [...player.calls],
      }));
      const ended = () => page.evaluate(() => handoffFixture.video.dispatchEvent(new Event('ended')));
      const finish = async () => {
        await page.evaluate(() => { handoffFixture.finish.textContent = '结束'; });
        await page.waitForFunction(() => player.getHandoff() === 0, null, { timeout: 1500 });
      };

      await open(0);
      await ended();
      const temporary = await snapshot();
      assert.equal(temporary.memory, 2);
      assert.deepEqual(temporary.disk, { media: { handoff: 0, volume: 0.7 }, marker: 'keep' }, 'temporary pause must not be visible in shared storage');
      await page.locator('#pause').dispatchEvent('click');
      await page.locator('#pause').dispatchEvent('change');
      assert.equal((await snapshot()).memory, 2, 'synthetic controls cannot release takeover');
      await finish();
      const afterFinish = await snapshot();
      await ended();
      assert.deepEqual(await snapshot(), afterFinish, 'duplicate ended must not retake control');
      await page.evaluate(() => {
        document.querySelector('.video-pod__list').remove();
        handoffFixture.finish.textContent = '';
        handoffFixture.video.dispatchEvent(new Event('loadedmetadata'));
      });
      await ended();
      assert.equal((await snapshot()).memory, 2, 'single video is eligible after a source change');
      await page.reload();
      assert.equal((await snapshot()).memory, 0, 'reload reads original mode');

      await open(0);
      await ended();
      const replacement = await page.evaluate(() => {
        const oldPlayer = player;
        window.player = handoffFixture.makePlayer(1);
        window.player.setHandoff(0);
        window.player.setHandoff(1);
        handoffFixture.video.dispatchEvent(new Event('loadedmetadata'));
        return { old: oldPlayer.calls, current: player.getHandoff(), disk: handoffFixture.read().media.handoff };
      });
      assert.deepEqual(replacement, { old: [2], current: 1, disk: 1 });

      await open(0);
      await ended();
      await writeMode(2);
      await page.goto(blank);
      assert.equal(await other.evaluate(() => JSON.parse(localStorage.bpx_player_profile).media.handoff), 2, 'an explicit pause in another tab survives navigation');

      for (const activate of [radio => radio.click(), radio => radio.press('Space')]) {
        await open(0);
        await ended();
        await activate(page.locator('#pause'));
        assert.deepEqual((await snapshot()).calls, [2, 0, 2]);
        assert.equal((await snapshot()).disk.media.handoff, 2);
      }

      await open(2);
      await ended();
      assert.deepEqual(await snapshot(), { memory: 2, disk: { media: { handoff: 2, volume: 0.7 }, marker: 'keep' }, calls: [] });

      await open(0);
      const unrelated = await page.evaluate(() => {
        const preview = document.createElement('div');
        preview.className = 'bpx-player-container';
        const video = preview.appendChild(document.createElement('video'));
        document.body.append(preview);
        video.dispatchEvent(new Event('ended'));
        const mode = player.getHandoff();
        preview.remove();
        return mode;
      });
      assert.equal(unrelated, 0, 'an unrelated player cannot trigger the native player handoff');

      await open(0);
      const recovered = await page.evaluate(() => {
        const key = 'bpx_player_profile';
        const originalSetItem = Storage.prototype.setItem;
        const persist = player.persist.bind(player);
        player.persist = () => {
          if (player.getHandoff() !== 2) { persist(); return; }
          const profile = handoffFixture.read();
          profile.media = { handoff: 2, volume: 0.45 };
          localStorage.setItem(key, JSON.stringify(profile));
          localStorage.setItem('handoff-other-key', 'local');
          sessionStorage.setItem(key, 'session');
          throw new Error('fixture player failed after saving');
        };
        handoffFixture.video.dispatchEvent(new Event('ended'));
        return {
          mode: player.getHandoff(), disk: handoffFixture.read(), restored: Storage.prototype.setItem === originalSetItem,
          otherKey: localStorage.getItem('handoff-other-key'), session: sessionStorage.getItem(key),
        };
      });
      assert.deepEqual(recovered, {
        mode: 0, disk: { media: { handoff: 0, volume: 0.45 }, marker: 'keep' }, restored: true,
        otherKey: 'local', session: 'session',
      });
      return { temporary, reload: true, replacement, otherTab: true, mouseAndKeyboard: true, alreadyPaused: true, unrelated, recovered };
    } finally {
      await other.close();
    }
  });
  await check('214-native-paste', async page => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://www.bilibili.com' });
    await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
    await page.locator('#margin-watch-top .top').waitFor();
    await page.evaluate(async () => {
      const box = document.createElement('bili-comment-box');
      const root = box.attachShadow({ mode: 'open' });
      root.innerHTML = '<div contenteditable="true"></div><button><bili-icon icon="BDC/image_line/3"></bili-icon></button><bili-comment-pictures-upload></bili-comment-pictures-upload>';
      const input = document.createElement('input');
      input.type = 'file';
      root.querySelector('bili-comment-pictures-upload').uploader = { el: input };
      root.querySelector('button').onclick = () => input.click();
      input.onchange = () => { window.pastedImageType = input.files[0]?.type; };
      document.body.append(box);
      root.querySelector('[contenteditable]').focus();
      const canvas = document.createElement('canvas');
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    });
    await page.keyboard.press('Control+v');
    await page.waitForFunction(() => window.pastedImageType === 'image/png', null, { timeout: 3000 });
  });
  await check('225-speed-reload', async page => {
    await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
    await page.locator('#margin-watch-top .top').waitFor();
    const video = page.locator('.bpx-player-video-wrap video').first();
    const rate = () => video.evaluate(v => v.playbackRate);
    await video.evaluate(v => new Promise((resolve, reject) => {
      v.addEventListener('loadedmetadata', () => resolve(), { once: true });
      v.addEventListener('error', () => reject(Error('fixture media failed to load')), { once: true });
      v.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
    }));
    await page.keyboard.press('c');
    assert.equal(await rate(), 1.1);
    await video.evaluate(v => new Promise(resolve => {
      v.addEventListener('loadedmetadata', () => resolve(), { once: true });
      v.load();
    }));
    assert.equal(await rate(), 1.1, 'same media element lost the shortcut rate on load');
    await page.keyboard.press('z');
    await video.evaluate(v => v.load());
    assert.equal(await rate(), 1);
    await page.keyboard.press('z');
    assert.equal(await rate(), 1.1);
    await video.evaluate(v => new Promise(resolve => {
      v.addEventListener('ratechange', resolve, { once: true });
      v.playbackRate = 1;
    }));
    await video.evaluate(v => v.load());
    assert.equal(await rate(), 1, 'native speed selection must take precedence');
    await page.keyboard.press('x');
    assert.equal(await rate(), 0.9);
    await video.evaluate(v => new Promise(resolve => {
      history.replaceState(null, '', '?p=2');
      v.addEventListener('loadstart', () => resolve(), { once: true });
      v.load();
    }));
    assert.equal(await rate(), 1, 'reusing the element on another part must release the shortcut');
    await page.keyboard.press('c');
    await video.evaluate(v => v.replaceWith(document.createElement('video')));
    assert.equal(await rate(), 1, 'new player keeps its native rate');
    await page.reload();
    await page.locator('#margin-watch-top .top').waitFor();
    assert.equal(await rate(), 1, 'reload keeps the native rate');
  });
  for (const mode of ['web', 'legacy', 'native']) await check(`76-live-${mode}`, async page => {
    await page.goto('https://live.bilibili.com/12345');
    const top = page.locator('#margin-watch-top');
    await top.locator('.top').waitFor();
    assert(await top.isVisible());
    for (let i = 0; i < 2; i++) {
      if (mode !== 'native') await page.evaluate(mode => {
        document.body.classList.add(mode === 'web' ? 'player-full-win' : 'fullscreen-fix', 'over-hidden');
      }, mode);
      else {
        await page.locator('#native-full').click();
        await page.waitForFunction(() => !!document.fullscreenElement);
      }
      await top.waitFor({ state: 'hidden', timeout: 2000 });
      if (mode !== 'native') await page.evaluate(() => document.body.classList.remove('player-full-win', 'fullscreen-fix', 'over-hidden'));
      else await page.evaluate(() => document.exitFullscreen());
      await top.waitFor({ state: 'visible', timeout: 2000 });
    }
    return { cycles: 2, restored: await top.isVisible() };
  });
  await check('76-live-web-native-roundtrip', async page => {
    await page.goto('https://live.bilibili.com/12345');
    const top = page.locator('#margin-watch-top');
    await top.locator('.top').waitFor();
    await page.evaluate(() => document.body.classList.add('player-full-win', 'over-hidden'));
    await top.waitFor({ state: 'hidden', timeout: 2000 });
    assert.equal(await page.evaluate(() => document.fullscreenElement), null);
    await page.locator('#native-full').click();
    await page.waitForFunction(() => !!document.fullscreenElement);
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !document.fullscreenElement);
    await page.waitForTimeout(150);
    assert(await top.isHidden(), 'returning to web fullscreen must keep the header hidden');
    await page.evaluate(() => document.body.classList.remove('player-full-win'));
    await top.waitFor({ state: 'visible', timeout: 2000 });
    assert(await page.evaluate(() => document.body.classList.contains('over-hidden')));
  });
  await check('76-live-delayed-body', async page => {
    await page.route('https://live.bilibili.com/slow-live.js', async route => {
      await new Promise(resolve => setTimeout(resolve, 1500));
      await route.fulfill({ contentType: 'application/javascript', body: '' });
    });
    await page.route('https://live.bilibili.com/12346', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html>
      <html><head><meta charset="utf-8"><script src="/slow-live.js"></script></head>
      <body class="player-full-win over-hidden"><div id="player-ctnr"><video muted></video></div></body></html>` }));
    await page.goto('https://live.bilibili.com/12346');
    const top = page.locator('#margin-watch-top');
    await top.locator('.top').waitFor({ state: 'attached', timeout: 2000 });
    await page.waitForFunction(() => document.querySelector('#margin-watch-top')?.hasAttribute('hidden'), undefined, { timeout: 2000 });
    assert(await page.locator('html.margin-live').count(), 'live initialization fell back after a startup error');
    await page.evaluate(() => document.body.classList.remove('player-full-win', 'over-hidden'));
    await top.waitFor({ state: 'visible' });
  });
  await check('152-webscreen-late-title-resize', async page => {
    await seed({webScroll:true});
    await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
    await page.locator('#margin-watch-top .top').waitFor();
    await page.evaluate(() => {
      const p=document.querySelector('.bpx-player-container'), title=document.querySelector('.video-info-container'), wrap=document.createElement('div');
      title.style.setProperty('height','30px','important');
      wrap.className='player-wrap'; wrap.style.position='relative'; p.before(wrap); wrap.append(p);
      p.classList.add('mode-webscreen'); p.dataset.screen='web';
    });
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--m-ws-y'));
    await page.waitForTimeout(150);
    const offset = () => parseFloat(document.documentElement.style.getPropertyValue('--m-ws-y'));
    const before = await page.evaluate(offset);
    await page.evaluate(() => { document.querySelector('.video-info-container').style.setProperty('height','100px','important'); });
    await page.waitForFunction(prev => parseFloat(document.documentElement.style.getPropertyValue('--m-ws-y')) < prev - 40, before, { timeout: 3000 });
    await page.waitForFunction(() => Math.abs(document.querySelector('.mode-webscreen').getBoundingClientRect().bottom-innerHeight)<2, null, {timeout:3000});
  });
  await check('76-web-scroll-native-fullscreen', async page => {
    await seed({ webScroll: true });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      const player = document.querySelector('.bpx-player-container');
      const wrap = document.createElement('div'); wrap.className = 'player-wrap';
      player.before(wrap); wrap.append(player);
      const button = document.createElement('button'); button.id = 'native-full'; button.textContent = '全屏';
      player.append(button); button.onclick = () => player.requestFullscreen();
      player.dataset.screen = 'web';
    }));
    await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
    await page.locator('html.margin-webscroll').waitFor({ state: 'attached' });
    await page.locator('#native-full').click();
    await page.waitForFunction(() => !!document.fullscreenElement && !document.documentElement.classList.contains('margin-webscroll'));
    await page.evaluate(() => document.exitFullscreen());
    await page.locator('html.margin-webscroll').waitFor({ state: 'attached', timeout: 2000 });
    assert(await page.locator('#margin-watch-top').isHidden());
    await page.locator('.bpx-player-container').evaluate(player => { player.dataset.screen = 'normal'; });
    await page.locator('#margin-watch-top').waitFor({ state: 'visible' });
    assert.equal(await page.locator('html.margin-webscroll').count(), 0);
  });
  await check('97-auto-wide-initial-check', async page => {
    await seed({ wide: true });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      const started = performance.now();
      document.querySelector('.bpx-player-ctrl-wide').addEventListener('click', () => { window.firstWideDelay = performance.now() - started; });
    }));
    await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
    await page.waitForFunction(() => window.firstWideDelay !== undefined);
    const delay = await page.evaluate(() => window.firstWideDelay);
    assert(delay < 700, `initial wide check waited ${Math.round(delay)}ms`);
    return { delay };
  });
  await check('97-auto-wide-hydration', async page => {
    await seed({ wide: true });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      const app = document.querySelector('#app'); app.setAttribute('data-server-rendered', 'true');
      window.hydrationClicks = [];
      document.querySelector('.bpx-player-ctrl-wide').addEventListener('click', () => window.hydrationClicks.push(app.hasAttribute('data-server-rendered')));
      setTimeout(() => app.removeAttribute('data-server-rendered'), 400);
    }));
    await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
    await page.waitForFunction(() => window.hydrationClicks.length > 0);
    assert.deepEqual(await page.evaluate(() => window.hydrationClicks), [false]);
  });
  for (const scenario of ['normal', 'delayed-layout', 'already-wide', 'user-scrolled', 'user-during', 'manual-exit', 'disabled']) await check(`83-auto-wide-${scenario}`, async page => {
    await seed({ wide: scenario !== 'disabled' });
    await page.addInitScript(scenario => document.addEventListener('DOMContentLoaded', () => {
      const player = document.querySelector('.bpx-player-container');
      const style = document.createElement('style');
      style.textContent = 'body{min-height:3000px!important}.video-container-v1{padding-top:180px!important}.bpx-player-container{height:650px!important;aspect-ratio:auto!important}';
      document.head.append(style);
      window.screenProbe = { player, video: player.querySelector('video'), clicks: 0 };
      if (scenario === 'already-wide') player.dataset.screen = 'wide';
      if (scenario === 'user-scrolled') scrollTo({ top: 500, behavior: 'instant' });
      document.querySelector('.bpx-player-ctrl-wide').addEventListener('click', () => {
        window.screenProbe.clicks++;
        if (scenario === 'delayed-layout') setTimeout(() => { style.textContent += '.bpx-player-container{height:740px!important}'; }, 100);
        if (scenario === 'user-during') setTimeout(() => scrollTo({ top: 500, behavior: 'instant' }), 60);
        if (scenario === 'manual-exit') setTimeout(() => { player.dataset.screen = 'normal'; }, 60);
      });
    }), scenario);
    await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
    await page.locator('#margin-watch-top .top').waitFor();
    await page.waitForTimeout(2200);
    const state = await page.evaluate(() => {
      const player = document.querySelector('.bpx-player-container'), r = player.getBoundingClientRect();
      return { y: scrollY, top: r.top, bottom: r.bottom, height: r.height, screen: player.dataset.screen,
        clicks: window.screenProbe.clicks, samePlayer: player === window.screenProbe.player,
        sameVideo: player.querySelector('video') === window.screenProbe.video };
    });
    assert(state.samePlayer && state.sameVideo, 'native media replaced');
    if (scenario === 'user-scrolled' || scenario === 'user-during') assert(Math.abs(state.y - 500) < 2, JSON.stringify(state));
    else if (scenario === 'manual-exit') { assert.equal(state.y, 0, JSON.stringify(state)); assert.equal(state.screen, 'normal'); }
    else if (scenario === 'disabled') assert.equal(state.y, 0, JSON.stringify(state));
    else {
      assert.equal(state.screen, 'wide');
      assert(state.y > 0 && state.top >= 64 && state.bottom <= 900, JSON.stringify(state));
      assert.equal(state.clicks, scenario === 'already-wide' ? 0 : 1);
    }
    await page.evaluate(() => { document.querySelector('.bpx-player-container').dataset.screen = 'normal'; scrollTo({ top: 750, behavior: 'instant' }); });
    await page.waitForTimeout(1100);
    assert.equal(await page.evaluate(() => scrollY), 750, 'automatic alignment repeated after manual exit');
    return state;
  });
} finally {
  writeFileSync(join(out, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  await context.close();
}
if (results.some(result => !result.ok) || errors.length) process.exitCode = 1;
