import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { installMocks } from './mocks.mjs';

const ext = resolve(process.env.SMOKE_EXT || 'dist'), out = resolve(process.env.SMOKE_OUT || 'tests/artifacts/music-mode');
mkdirSync(out, { recursive: true });
const sr = 16000, samples = sr * 70, wav = Buffer.alloc(44 + samples * 2);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40);
for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * 330 / sr) * 4000), 44 + i * 2);
const chunk = readdirSync(join(ext, 'pages')).find(name => name.endsWith('.js') && readFileSync(join(ext, 'pages', name), 'utf8').includes('margin-music'));
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'margin-listen-install-')), {
  channel: 'chromium', headless: true, viewport: { width: 1440, height: 900 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
const results = [], errors = [], requests = [], diagnostics = [];
try {
  context.on('request', r => requests.push(r.url()));
  await installMocks(context);
  await context.route('https://www.bilibili.com/tone.wav', route => {
    const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/), start = Number(range?.[1] || 0), end = range?.[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
    return route.fulfill({ status: range ? 206 : 200, contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes', ...(range ? { 'content-range': `bytes ${start}-${end}/${wav.length}` } : {}) }, body: wav.subarray(start, end + 1) });
  });
  await context.route('https://www.bilibili.com/video/BV1mock00001/', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html><head><meta charset="utf-8"><meta property="og:image" content="https://i0.hdslb.com/bfs/mock/cover.jpg"></head><body>
    <div class="video-container-v1"><div class="left-container"><h1 class="video-title">当前作品 · 三视图安装回归</h1><p class="up-name">测试作者</p>
    <div class="bpx-player-container" data-screen="normal"><div class="bpx-player-video-wrap"><video id="native-video" src="/tone.wav" controls></video></div><div class="bpx-player-row-dm-wrap"><span class="bili-danmaku-x-dm">保留原生弹幕</span></div></div></div></div>
    <button id="native-play">原生播放</button><script>window.nativeVideo=document.querySelector('video');window.nativeFrame=document.querySelector('.bpx-player-container');window.nativeParent=nativeFrame.parentElement;window.nativeDM=document.querySelector('.bpx-player-row-dm-wrap');document.querySelector('#native-play').onclick=()=>nativeVideo.play();</script></body></html>` }));
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({ 'margin:settings': { intro: false, theme: 'dark', glass: 'liquid', bg: { mode: 'fixed', shader: 'ice', intensity: .8 }, weather: false, footprint: false, wide: false, autoWeb: false } }));
  const page = await context.newPage(); page.setDefaultTimeout(6000); page.on('pageerror', error => errors.push(error.message));
  context.on('console', message => {
    if (message.type() === 'error' || message.type() === 'warning') diagnostics.push(message.text());
  });
  const cdp = await context.newCDPSession(page);
  const worlds = new Set();
  cdp.on('Runtime.executionContextCreated', ({ context }) => worlds.add(context.id));
  cdp.on('Runtime.executionContextsCleared', () => worlds.clear());
  await cdp.send('Runtime.enable');
  await page.goto('https://www.bilibili.com/video/BV1mock00001/');
  const entry = page.locator('#margin-watch-top').getByRole('button', { name: '听歌', exact: true });
  await entry.waitFor(); assert(chunk); assert(!requests.some(u => u.endsWith('/pages/' + chunk)));
  const favoriteEntry = page.locator('#margin-watch-top').getByRole('button', { name: '收藏', exact: true });
  const entryBox = await entry.boundingBox(), favoriteBox = await favoriteEntry.boundingBox();
  assert.equal(entryBox.width, favoriteBox.width, 'icon-only listening entry must match neighboring shortcuts');
  assert.equal(entryBox.height, favoriteBox.height);
  assert.equal(await entry.locator('svg [data-iconmcp="headphones"]').count(), 1);
  assert.equal(await entry.getAttribute('data-tip'), '听歌模式');
  await worker.evaluate(async () => { const s=(await chrome.storage.local.get('margin:settings'))['margin:settings']; await chrome.storage.local.set({'margin:settings':{...s,headLabels:true}}); });
  await page.waitForFunction(() => document.querySelector('#margin-watch-top').shadowRoot.querySelector('.et-labels'));
  await page.waitForFunction(() => document.querySelector('#margin-watch-top').shadowRoot.querySelector('[aria-label="听歌"] > span').getBoundingClientRect().width > 20);
  await worker.evaluate(async () => { const s=(await chrome.storage.local.get('margin:settings'))['margin:settings']; await chrome.storage.local.set({'margin:settings':{...s,headLabels:false}}); });
  await page.waitForFunction(() => !document.querySelector('#margin-watch-top').shadowRoot.querySelector('.et-labels'));
  await page.waitForFunction(() => document.querySelector('#margin-watch-top').shadowRoot.querySelector('[aria-label="听歌"] > span').getBoundingClientRect().width === 0);
  await page.locator('#margin-watch-top').screenshot({path:join(out,'header-unified.png')});
  results.push('headphones shortcut matches sibling dimensions and follows shared icon/label preferences');
  await page.locator('#native-play').click(); await page.waitForFunction(() => nativeVideo.currentTime > .1 && nativeVideo.seekable.length);
  const shaderTime = selector => page.evaluate(selector => {
    const host = document.querySelector(selector), canvas = host?.shadowRoot?.querySelector(selector === '#margin-bg' ? 'canvas' : '.fv-ambient');
    const gl = canvas?.getContext('webgl'), program = gl?.getParameter(gl.CURRENT_PROGRAM);
    if (!program) return null;
    return gl.getUniform(program, gl.getUniformLocation(program, selector === '#margin-bg' ? 'u_t' : 'u_time'));
  }, selector);
  await page.evaluate(() => { window.sharedBackground = document.querySelector('#margin-bg'); window.sharedCanvas = sharedBackground.shadowRoot.querySelector('.bg canvas'); });
  const ordinaryBefore = await shaderTime('#margin-bg'); await page.waitForTimeout(180); const ordinaryAfter = await shaderTime('#margin-bg');
  await entry.click();
  const panel = page.locator('#margin-music');
  const tab = name => panel.getByRole('tab', { name, exact: true });
  const lyricsView = () => tab('歌词视图').click();
  const filterIds = () => panel.locator('filter').evaluateAll(filters => filters.map(filter => filter.id).filter(id => /^lg-\d+$/.test(id)).sort());
  const glassState = () => panel.evaluate(host => {
    const root = host.shadowRoot;
    const filterId = node => getComputedStyle(node).backdropFilter.match(/url\("#?(lg-\d+)"\)/)?.[1] ?? null;
    const dock = filterId(root.querySelector('.fv-dock-lens'));
    const indicator = filterId(root.querySelector('.lv-tab-indicator'));
    const studio = [...root.querySelectorAll('#picker .fv-dock-lens, #caseActions .fv-dock-lens, #controls .fv-dock-lens')].map(filterId).filter(Boolean);
    const filters = [...root.querySelectorAll('filter[id]')].map(filter => filter.id).filter(id => /^lg-\d+$/.test(id));
    const track = getComputedStyle(root.querySelector('.fv-app > .ts .ts-c, .fv-app .ts-c'));
    const thumb = getComputedStyle(root.querySelector('.fv-app .ts-sm'));
    return { dock, indicator, studio, filters, track: track.backdropFilter, position: track.position, thumb: thumb.backdropFilter };
  });
  async function checkGlass(previous) {
    const state = await glassState();
    assert(state.dock && state.indicator, 'the listening dock and tab indicator each reference an SVG displaced backdrop');
    assert.equal(state.position, 'absolute');
    assert.match(state.track, /^blur\(.+\) saturate\(/, 'the stationary eclipse track uses a CSS backdrop');
    assert.equal(state.thumb, 'none', 'the moving eclipse thumb does not sample the backdrop');
    const owners = [state.dock, state.indicator, ...state.studio];
    assert.equal(new Set(owners).size, owners.length, 'visible glass surfaces use distinct filters');
    assert.deepEqual(state.filters.sort(), owners.sort(), 'every dynamic filter belongs to the listening shell or record studio');
    if (previous) assert.deepEqual([state.dock, state.indicator], [previous.dock, previous.indicator]);
    return state;
  }
  await tab('视频视图').waitFor({ timeout: 3000 });
  assert.equal(await tab('唱片视图').getAttribute('aria-selected'), 'true');
  await panel.locator('#picker').waitFor({state:'attached'});
  if (await page.locator('#margin-bg .bg[data-soft]').count()) {
    await panel.locator('#room[hidden]').waitFor({state:'attached'});
    await panel.locator('#fallback button[aria-current="true"]').waitFor();
    assert(!requests.some(url => /\/press-(light\.bin|shelf\.glb)$/.test(url)), 'software rendering keeps the selectable jackets without loading 3D assets');
  }
  await tab('视频视图').click();
  await lyricsView();
  await page.waitForFunction(() => {
    const root = document.querySelector('#margin-music')?.shadowRoot;
    return [root?.querySelector('.fv-dock-lens'), root?.querySelector('.lv-tab-indicator')]
      .every(node => node && getComputedStyle(node).backdropFilter.includes('url('));
  });
  await checkGlass();
  assert.equal(await panel.locator('.mm-grid').count(), 0);
  assert(requests.some(u => u.endsWith('/pages/' + chunk)));
  results.push('the installed entry opens the record studio and exposes video and lyrics tabs with correctly scoped glass');
  await panel.getByText('原生视频与弹幕 · 实时音频频谱', { exact: true }).waitFor();
  const canvas = panel.locator('canvas[aria-label="实时音频频谱"]'), first = await canvas.evaluate(el => el.toDataURL());
  await page.waitForTimeout(180); assert.notEqual(await canvas.evaluate(el => el.toDataURL()), first);
  results.push('playing native media automatically enables real spectrum without an enable click');
  let world;
  for (const contextId of worlds) {
    const probe = await cdp.send('Runtime.evaluate', { contextId,
      expression: 'typeof chrome?.runtime?.id === "string" && !!document.querySelector("#margin-music")',
      returnByValue: true }).catch(() => undefined);
    if (probe?.result.value) { world = contextId; break; }
  }
  assert(world, 'listening content script isolated world');
  async function spectrumProbe(fn) {
    const probe = await cdp.send('Runtime.evaluate', { contextId: world,
      expression: '(' + fn.toString() + ')()', awaitPromise: true, returnByValue: true });
    if (probe.exceptionDetails) throw new Error(probe.exceptionDetails.exception?.description || probe.exceptionDetails.text);
    return probe.result.value;
  }
  const frames = await spectrumProbe(async () => {
    let reads = 0, paints = 0;
    const original = AnalyserNode.prototype.getByteFrequencyData;
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    const resize = () => dispatchEvent(new Event('resize'));
    const visibility = () => document.dispatchEvent(new Event('visibilitychange'));
    AnalyserNode.prototype.getByteFrequencyData = function (data) { reads++; original.call(this, data); };
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.getAttribute('aria-label') === '实时音频频谱') paints++;
      clear.apply(this, args);
    };
    try {
      resize();
      const visible = { reads, paints };
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      visibility();
      for (let i = 0; i < 4; i++) resize();
      const hidden = { reads: reads - visible.reads, paints: paints - visible.paints };
      delete document.hidden;
      visibility();
      const beforeResume = { reads, paints };
      await new Promise(resolve => {
        const until = performance.now() + 500;
        const check = () => {
          if ((reads > beforeResume.reads && paints > beforeResume.paints) || performance.now() >= until) resolve();
          else requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      });
      return { visible, hidden, resumed: { reads: reads - beforeResume.reads, paints: paints - beforeResume.paints } };
    } finally {
      delete document.hidden;
      AnalyserNode.prototype.getByteFrequencyData = original;
      CanvasRenderingContext2D.prototype.clearRect = clear;
    }
  });
  console.log('SPECTRUM_VISIBILITY', JSON.stringify(frames));
  assert(frames.visible.reads > 0 && frames.visible.paints > 0 && frames.resumed.reads > 0 && frames.resumed.paints > 0);
  assert.deepEqual(frames.hidden, { reads: 0, paints: 0 }, 'hidden listening view must not sample or paint for synthetic resize events');
  assert.equal(await panel.getByRole('tab', { name: '点阵样式', exact: true }).getAttribute('aria-selected'), 'true');
  const shapeNames = ['频谱样式', '环形样式', '点阵样式', '声波样式', '圆点样式'];
  const shapeFrames = new Set();
  for (const name of shapeNames) {
    await panel.getByRole('tab', { name, exact: true }).click();
    await page.waitForTimeout(180);
    assert.equal(await panel.getByRole('tab', { name, exact: true }).getAttribute('aria-selected'), 'true');
    assert.equal(await panel.locator('.lv-wave-tab[aria-selected="true"]').count(), 1);
    shapeFrames.add(await canvas.evaluate(el => el.toDataURL()));
  }
  assert.equal(shapeFrames.size, 5);
  assert(await page.evaluate(() => document.querySelectorAll('video').length === 1 && document.querySelector('video') === nativeVideo));
  results.push('five distinct spectrum forms use the same native video with grid selected initially');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowRight');
  assert.equal(await panel.getByRole('tab', { name: '频谱样式', exact: true }).getAttribute('aria-selected'), 'true');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await panel.getByRole('tab', { name: '圆点样式', exact: true }).getAttribute('aria-selected'), 'true');
  await page.keyboard.press('Home');
  assert.equal(await panel.getByRole('tab', { name: '频谱样式', exact: true }).getAttribute('aria-selected'), 'true');
  assert.equal(await panel.locator('.lv-wave-tab[tabindex="0"]').count(), 1);
  results.push('spectrum keyboard controls wrap through five forms with one tab stop');
  await page.evaluate(() => nativeVideo.pause());
  await panel.getByRole('button', { name: '播放', exact: true }).waitFor();
  for (const name of shapeNames) {
    await panel.getByRole('tab', { name, exact: true }).click();
    const still = await canvas.evaluate(el => el.toDataURL());
    await page.waitForTimeout(100);
    assert.equal(await canvas.evaluate(el => el.toDataURL()), still);
  }
  await panel.getByRole('button', { name: '播放', exact: true }).click();
  results.push('all five spectrum forms stop animating when native playback is paused');
  await panel.getByRole('tab', { name: '声波样式', exact: true }).click();
  assert.equal(await panel.getByRole('tab', { name: '声波样式', exact: true }).getAttribute('aria-selected'), 'true');
  assert.equal(await panel.locator('.fv-ambient').count(), 0);
  assert(await page.evaluate(() => document.querySelector('#margin-bg') === sharedBackground && sharedBackground.shadowRoot.querySelector('.bg canvas') === sharedCanvas));
  assert.equal(await panel.locator('.fv-app').evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  assert.equal(await page.locator('#margin-bg').evaluate(el => getComputedStyle(el).zIndex), '2147482999');
  results.push('the original background canvas is reused under the glass surface with no second renderer');
  const setBg = async bg => {
    await worker.evaluate(async bg => { const r=await chrome.storage.local.get('margin:settings'); await chrome.storage.local.set({'margin:settings':{...r['margin:settings'],bg}}); },bg);
    try {await page.waitForFunction(bg => { const el=sharedBackground.shadowRoot.querySelector('.bg'); return el.dataset.mode===bg.mode && (bg.mode!=='fixed'||el.dataset.shader===bg.shader) && Math.abs(Number(el.style.getPropertyValue('--bg-o'))-bg.intensity)<.001; },bg,{polling:50,timeout:30000});} catch(error) { console.log('BG_SYNC_DIAGNOSTIC',JSON.stringify({wanted:bg,actual:await page.evaluate(()=>({html:sharedBackground.shadowRoot.querySelector('.bg').outerHTML,connected:sharedBackground.isConnected})),stored:await worker.evaluate(()=>chrome.storage.local.get('margin:settings'))}));throw error; }
  };
  for (const shader of ['aurora','silk','mesh','grain','ice','veil','smoke','neuro','flow','rays','blend','flux','gate']) {
    await setBg({mode:'fixed',shader,intensity:.55});
    assert(await page.evaluate(() => sharedBackground.shadowRoot.querySelector('.bg canvas') === sharedCanvas));
  }
  results.push('all 13 home shader choices and intensity update live without replacing the renderer');
  await setBg({mode:'random',shader:'ice',pool:['grain'],intensity:.65});
  assert.equal(await page.locator('#margin-bg').locator('.bg').getAttribute('data-shader'),'grain');
  await panel.getByRole('button',{name:'返回普通播放',exact:true}).click();await entry.click();await lyricsView();
  assert.equal(await page.locator('#margin-bg').locator('.bg').getAttribute('data-shader'),'grain');
  results.push('random background uses the selected pool and is not rerolled on entering or exiting listening mode');
  await worker.evaluate(()=>chrome.storage.local.set({'margin:bg-image':'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><path fill="teal" d="M0 0h4v4H0z"/></svg>')}));
  await setBg({mode:'image',shader:'ice',intensity:.45});
  assert.equal(await page.locator('#margin-bg').locator('.bg-img').evaluate(el=>getComputedStyle(el).display),'block');
  await page.waitForFunction(()=>getComputedStyle(sharedBackground.shadowRoot.querySelector('.bg-img')).backgroundImage.includes('data:image/svg+xml'),undefined,{polling:50});
  await setBg({mode:'off',shader:'ice',intensity:.45});
  assert.equal(await page.locator('#margin-bg').locator('.bg').evaluate(el=>getComputedStyle(el).display),'none');
  assert.equal(await page.locator('#margin-bg').evaluate(el=>getComputedStyle(el).display),'block');
  results.push('image and off modes stay in sync, with an opaque base so native page content cannot bleed through');
  await page.evaluate(async () => { nativeVideo.currentTime = 2; await nativeVideo.play(); });
  const themeSwitch = panel.getByRole('switch', { name: '暗色主题', exact: true });
  await themeSwitch.click();
  await page.waitForFunction(() => {
    const control = document.querySelector('#margin-music').shadowRoot.querySelector('.ts');
    return Number(control.dataset.progress) > .34 && Number(control.querySelector('.ts-ring').style.opacity) === 1;
  });
  assert.equal(await page.locator('html').getAttribute('data-margin-theme'), 'dark');
  await page.waitForFunction(()=>document.documentElement.dataset.marginTheme==='light');
  await panel.locator('.fv-app.fv-light').waitFor();
  // The theme paints optimistically. Wait for its pending write before updating the fixture settings.
  const waitStoredTheme = theme => worker.evaluate(async theme => {
    const key = 'margin:settings', deadline = Date.now() + 5000;
    for (;;) {
      const actual = (await chrome.storage.local.get(key))[key]?.theme;
      if (actual === theme) break;
      if (Date.now() > deadline) throw new Error('Theme was not saved: ' + theme + '; stored: ' + actual);
      await new Promise(resolve => setTimeout(resolve, 30));
    }
  }, theme);
  await waitStoredTheme('light');
  await themeSwitch.click();
  await page.waitForFunction(()=>document.documentElement.dataset.marginTheme==='dark');
  await panel.locator('.fv-app:not(.fv-light)').waitFor();
  await waitStoredTheme('dark');
  assert(await page.evaluate(() => document.querySelector('video') === nativeVideo && !nativeVideo.paused && nativeVideo.currentTime > 2));
  await setBg({mode:'fixed',shader:'ice',intensity:.8});
  results.push('the listening eclipse switch preserves active native playback and saves the same theme used by the home page');
  await page.evaluate(() => { const area=document.createElement('div');area.className='bpx-player-sending-area';area.textContent='晚挂载的原生弹幕发送栏';nativeFrame.append(area); });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.bpx-player-sending-area')).display === 'none', undefined, { timeout: 2500 });
  await panel.getByRole('button', { name: '展开弹幕输入', exact: true }).click();
  assert.notEqual(await page.locator('.bpx-player-sending-area').evaluate(el => getComputedStyle(el).display), 'none');
  await panel.getByRole('button', { name: '收起弹幕输入', exact: true }).click();
  assert.equal(await page.locator('.bpx-player-sending-area').evaluate(el => getComputedStyle(el).display), 'none');
  results.push('late native sending controls stay hidden until explicitly expanded in listening view');
  const identity = () => page.evaluate(() => ({ video: document.querySelector('video') === nativeVideo, frame: document.querySelector('.bpx-player-container') === nativeFrame, parent: nativeFrame.parentElement === nativeParent, dm: nativeFrame.contains(nativeDM), count: document.querySelectorAll('video').length }));
  const original = await identity(); assert.deepEqual(original, { video: true, frame: true, parent: true, dm: true, count: 1 });
  await panel.getByRole('button', { name: '暂停', exact: true }).click();
  await page.evaluate(() => { nativeVideo.currentTime = 12; nativeVideo.volume = .4; nativeVideo.playbackRate = 1.25; });
  const media = () => page.evaluate(() => ({ time: nativeVideo.currentTime, paused: nativeVideo.paused, volume: nativeVideo.volume, rate: nativeVideo.playbackRate }));
  const before = await media();
  const roundtripGlass = await checkGlass();
  for (const name of Array(4).fill(['唱片视图', '视频视图', '歌词视图']).flat()) {
    await tab(name).click();
    assert.deepEqual(await media(), before);
    assert.deepEqual(await identity(), original);
    await checkGlass(roundtripGlass);
  }
  results.push('view switches preserve the same player, video, parent, danmaku, time, pause, volume and rate');
  await panel.getByLabel('本地歌词文件').setInputFiles({ name: 'local.lrc', mimeType: 'text/plain', buffer: Buffer.from('[00:00]第一句\n[00:12]当前句\n[00:24]跳转目标') });
  await panel.locator('button.lv-line').filter({ hasText: '跳转目标' }).click();
  assert.equal(await page.evaluate(() => nativeVideo.currentTime), 24);
  await page.waitForFunction(()=>document.querySelector('#margin-music').shadowRoot.querySelector('.lv-line[aria-current=true]')?.textContent==='跳转目标');
  results.push('local LRC remains editable and seeks the original timeline');
  const lyricMenu = panel.locator('.lv-options');
  await lyricMenu.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert(await lyricMenu.evaluate(el => el.open));
  await panel.getByLabel('歌词延后秒数').waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  assert.equal(await lyricMenu.evaluate(el => el.open), false);
  assert(await panel.isVisible());
  assert(await lyricMenu.locator('summary').evaluate(el => el.getRootNode().activeElement === el));
  results.push('lyric options expose timing controls and restore keyboard focus when dismissed');
  const sourcePicker = panel.getByRole('combobox', { name: '歌词来源' });
  if (await sourcePicker.evaluate(() => CSS.supports('appearance', 'base-select'))) {
    await sourcePicker.click();
    const originalOption = sourcePicker.getByRole('option', { name: '原画歌词' });
    await originalOption.waitFor({state: 'visible'});
    assert.equal(await sourcePicker.evaluate(el => getComputedStyle(el, '::picker(select)').appearance), 'base-select');
    await page.screenshot({path:join(out, 'lyric-source-menu.png'), animations:'disabled'});
    await page.keyboard.press('Escape');
    assert(await panel.isVisible());
    await sourcePicker.click();
    await originalOption.click();
    assert.equal(await sourcePicker.inputValue(), 'original');
  } else {
    await sourcePicker.selectOption('original');
  }
  await lyricMenu.locator('summary').click();
  await page.waitForTimeout(250);
  assert(await panel.locator('.lv-options-panel').evaluate(menu => {
    const bounds = menu.getBoundingClientRect();
    return menu.contains(menu.getRootNode().elementFromPoint(bounds.left + 12, bounds.bottom - 6));
  }), 'the native original-picture player must not cover lyric options');
  await page.keyboard.press('Escape');
  await panel.getByLabel('歌词来源', { exact: true }).selectOption('import');
  results.push('lyric options stay clickable above the native original-picture window');
  await panel.getByRole('tab', { name: '视频视图', exact: true }).click();
  await page.addStyleTag({ content: '.left-container.late-sticky{position:sticky!important;top:0}' });
  await page.evaluate(() => nativeParent.classList.add('late-sticky'));
  assert(await page.evaluate(() => { const r=nativeFrame.getBoundingClientRect();return nativeFrame.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)); }), 'late native sticky positioning must not trap the video underneath the listening overlay');
  const slot = await panel.locator('.fv-stage').boundingBox(), frame = await page.locator('.bpx-player-container').boundingBox();
  for (const key of ['x', 'y', 'width', 'height']) assert(Math.abs(slot[key] - frame[key]) < 2);
  assert.equal(await page.locator('video').evaluate(el => getComputedStyle(el).opacity), '1');
  assert(await page.locator('.bili-danmaku-x-dm').isVisible());
  assert(frame.width > 1000 && frame.height > 400);
  await page.screenshot({ path: join(out, 'video-view.png'), animations: 'disabled' });
  results.push('desktop video view fills the main stage with the original video and native danmaku');
  await panel.getByRole('tab', { name: '歌词视图', exact: true }).click();
  await panel.locator('.lv-cover:not([hidden])').waitFor();
  await panel.locator('.lv-lyrics').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  await page.screenshot({ path: join(out, 'listening-view.png'), animations: 'disabled' });
  for (const width of [1920, 1440, 1024, 820]) {
    await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(100);
    assert(await panel.getByRole('button', { name: '返回普通播放', exact: true }).isVisible());
    const dock = await panel.locator('.fv-dock').boundingBox(); assert(dock.x >= 0 && dock.x + dock.width <= width + 1 && dock.y + dock.height <= 900);
  }
  results.push('desktop and narrow desktop windows retain accessible return and glass playback controls');
  await page.setViewportSize({ width: 1440, height: 900 });
  const menu = panel.getByText('布局与材质', {exact:true});
  await menu.click();
  const material = panel.getByLabel('聆听玻璃材质');
  for (const [choice, glass, preset] of [['soft','soft','clear'],['flat','flat','clear'],['prism','liquid','prism'],['clear','liquid','clear']]) {
    await material.selectOption(choice);
    await panel.locator('.fv-app[data-glass="'+glass+'"][data-glass-preset="'+preset+'"]').waitFor();
  }
  await menu.click();
  const movedCard = panel.locator('[data-layout-card="cover"]');
  const beforeMove = await movedCard.boundingBox();
  const grab = {x: beforeMove.x + 45, y: beforeMove.y + 40};
  await page.mouse.move(grab.x, grab.y); await page.mouse.down();
  await panel.locator('.fv-app[data-arranging]').waitFor();
  await movedCard.locator('.fv-hud-light').waitFor({ state: 'attached' });
  await movedCard.evaluate(el => {
    window.hudFrames = [];
    function sample() {
      if (!el.hasAttribute('data-hud-moving')) return;
      const scale = getComputedStyle(el).scale.split(' ').map(Number);
      window.hudFrames.push([parseFloat(el.style.getPropertyValue('--move-x')) || 0, scale[0], scale[1] ?? scale[0]]);
      requestAnimationFrame(sample);
    }
    sample();
  });
  await page.mouse.move(grab.x+115, grab.y+40, {steps: 4});
  await page.waitForFunction(() => window.hudFrames.some(([x,sx,sy]) => x>1 && x<114 && sx>sy+.003));
  await page.mouse.up();
  await movedCard.locator('.fv-hud-light').waitFor({ state: 'detached' });
  const afterMove = await movedCard.boundingBox();
  assert(Math.abs(afterMove.x-beforeMove.x-115)<3, 'long press moves the actual cover');
  const coverGrip = panel.getByRole('button',{name:'移动封面',exact:true});
  await coverGrip.focus(); await page.keyboard.press('ArrowRight');
  const adjusted = await movedCard.boundingBox();
  assert(Math.abs(adjusted.x-afterMove.x-8)<2);
  await page.keyboard.press('Escape');
  assert(await panel.isVisible());
  results.push('material control follows all home choices, long press moves cards and arrows fine-tune');

  const beforeCloseGlass = await checkGlass(roundtripGlass);
  await panel.getByRole('button', { name: '返回普通播放', exact: true }).click();
  assert(await panel.isHidden()); assert.deepEqual(await identity(), original);
  assert.equal(await panel.locator('#picker').count(), 0, 'the record studio detaches during its warm hold');
  assert.deepEqual(await filterIds(), beforeCloseGlass.studio.sort(), 'closing releases both shell filters and retains only the paused studio optics');
  assert.equal(await page.locator('#margin-bg').evaluate(el=>getComputedStyle(el).zIndex),'-1');
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('margin-listening-bg')),false);
  const resumed = await shaderTime('#margin-bg'); await page.waitForTimeout(180);
  if (ordinaryBefore !== null && ordinaryAfter > ordinaryBefore) assert((await shaderTime('#margin-bg')) > resumed);
  assert.notEqual(await page.locator('.bpx-player-container').evaluate(el => getComputedStyle(el).position), 'fixed');
  await entry.click(); assert(await page.evaluate(() => nativeVideo.paused));
  assert.equal(await tab('唱片视图').getAttribute('aria-selected'), 'true');
  await lyricsView();
  const reopenedGlass = await checkGlass();
  assert.notEqual(reopenedGlass.dock, beforeCloseGlass.dock, 'reopening installs a fresh dock backdrop after teardown');
  assert.notEqual(reopenedGlass.indicator, beforeCloseGlass.indicator);
  assert.deepEqual(reopenedGlass.studio.sort(), beforeCloseGlass.studio.sort(), 'a short close and reopen reuses the record optics without accumulating filters');
  await page.waitForFunction(() => {
    const node=document.getElementById('margin-music').shadowRoot.querySelector('[data-layout-card="cover"]');
    return parseFloat(getComputedStyle(node).getPropertyValue('--move-x')) > 100;
  });
  assert(Math.abs((await movedCard.boundingBox()).x-adjusted.x)<3);
  await menu.click(); await panel.getByRole('button',{name:'调整卡片布局'}).click();
  await menu.click(); await panel.getByRole('button',{name:'恢复默认布局'}).click();
  assert(Math.abs((await movedCard.boundingBox()).x-beforeMove.x)<3);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  results.push('closing and reopening restores the saved layout and reset restores default positions');

  await panel.getByRole('button', { name: '播放', exact: true }).click();
  await panel.getByText('原生视频与弹幕 · 实时音频频谱', { exact: true }).waitFor();
  await page.keyboard.press('Escape'); assert(await panel.isHidden());
  await spectrumProbe(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    try { document.dispatchEvent(new Event('visibilitychange')); }
    finally { delete document.hidden; }
  });
  assert.deepEqual(await filterIds(), [], 'hiding a closed listening view releases the parked record optics');
  results.push('exit restores native layout; reopening keeps pause state, reuses the parked studio without growing filters, and restarts analysis');
  await context.route(/https:\/\/www\.bilibili\.com\/video\/BV1queue\d{4}\//, route => {
    const id = new URL(route.request().url()).pathname.split('/')[2];
    const player = id.endsWith('0003') ? '<p>不可播放</p>' :
      '<div class="bpx-player-container"><video src="/tone.wav"></video><span class="dm">'+id+'</span></div>';
    return route.fulfill({contentType:'text/html; charset=utf-8', body:'<!doctype html><h1 class="video-title">'+id+'</h1>'+player});
  });
  const originalUrl = page.url();
  await entry.click();
  await lyricsView();
  const queueMenu = panel.locator('.lv-queue');
  await queueMenu.locator('summary').click();
  const other = await context.newPage();
  for (const id of ['BV1queue0001','BV1queue0002','BV1queue0003']) {
    await other.goto('https://www.bilibili.com/video/'+id+'/');
    await other.getByRole('button',{name:'加入列表',exact:true}).click();
    await other.keyboard.press('Alt+q');
    await other.waitForFunction(id => JSON.parse(localStorage.getItem('margin:listen-queue') || '[]').some(e=>e.bvid===id),id);
  }
  await page.bringToFront();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('margin:listen-queue') || '[]').length),3);
  await panel.getByText('列表 · 3',{exact:true}).waitFor();
  const inherited = await page.evaluate(() => {
    nativeVideo.pause(); nativeVideo.volume=.31; nativeVideo.muted=true; nativeVideo.currentTime=11;
    return nativeVideo.volume;
  });
  const choose = name => panel.getByRole('button',{name,exact:true}).click();
  const child = () => page.frames().find(f => f.url().includes('autoplay=0'));
  async function track(id) {
    await page.waitForFunction(id => {
      const frame = [...document.querySelectorAll('iframe')].find(f => f.contentDocument?.querySelector('.dm')?.textContent === id && f.style.position === 'fixed' && f.style.left !== '-10000px');
      return frame && !frame.contentDocument.querySelector('video').paused;
    }, id);
    assert.equal(page.url(),originalUrl);
    assert.equal(await panel.locator('.fv-title').innerText(),id);
  }
  await choose('BV1queue0001'); await track('BV1queue0001');
  assert.deepEqual(await child().locator('video').evaluate(v=>[v.volume,v.muted]),[inherited,true]);
  await tab('视频视图').click();
  assert(await child().locator('.dm').isVisible());
  assert.equal(await queueMenu.evaluate(menu => menu.open), false);
  await queueMenu.locator('summary').click();
  const seek = panel.locator('.fv-progress input');
  await seek.evaluate(e => { e.value='19'; e.dispatchEvent(new Event('input')); });
  assert(Math.abs(await child().locator('video').evaluate(v=>v.currentTime)-19)<2);
  async function end() { await child().locator('video').evaluate(v=>{v.currentTime=v.duration-.1;}); }
  await choose('移除 BV1queue0003');
  await end(); await track('BV1queue0002'); await end(); await track('BV1queue0001');
  await panel.getByLabel('播放模式').selectOption('shuffle');
  await end(); await track('BV1queue0002');
  await panel.getByLabel('播放模式').selectOption('single');
  await end(); await page.waitForFunction(()=>document.querySelector('iframe[src*="autoplay=0"]').contentDocument.querySelector('video').currentTime<2);
  await choose('移除 BV1queue0001');
  await panel.getByLabel('播放模式').selectOption('list');
  const queueStatus = panel.getByRole('region', { name: '音乐播放控制' }).getByRole('status');
  await end(); await queueStatus.getByText('列表只有一首，播放完毕',{exact:true}).waitFor();
  await other.keyboard.press('Alt+q'); await choose('BV1queue0003');
  await queueStatus.getByText(/无法播放 BV1queue0003/).waitFor({timeout:22000});
  await panel.getByRole('button',{name:'返回普通播放',exact:true}).click();
  assert.equal(await page.locator('iframe[src*="autoplay=0"]').count(),0);
  assert(await page.evaluate(()=>nativeVideo.paused && Math.abs(nativeVideo.currentTime-11)<1 && nativeVideo.muted));
  results.push('cross-tab deduplication, native video/danmaku, volume, mute, seek, list wrap, shuffle, repeat one, single stop, unavailable track and exit restoration');
  assert.deepEqual(errors, []);
  console.log(`PASS ${results.length} installed listening-mode groups`);
} finally {
  writeFileSync(join(out, 'report.json'), JSON.stringify({ results, errors, diagnostics, scope: 'Actual built/installed extension with offline native-media fixtures and a generated test tone; no account actions.' }, null, 2));
  await context.close();
}
