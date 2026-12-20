import { draftValue } from './message-draft.mjs';
// 冒烟测试：加载构建好的扩展（dist/），在离线伪造的 B 站上依次打开各个接管页面，
// 断言扩展没有抛未捕获错误、关键元素都在，并保存亮 / 暗两套 1440 截图。
//   npm run build && node tests/smoke.mjs
// 环境变量：CHROMIUM_PATH 指定浏览器（默认用 Playwright 自带的 chromium），SMOKE_OUT 截图目录（默认 tests/artifacts），
// SMOKE_THEMES=light,dark，SMOKE_ONLY=home,watch 只跑部分页面，SMOKE_FEATURES 可选择功能用例。
import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { apiBody, installMocks } from './mocks.mjs';

const EXT = resolve(process.env.SMOKE_EXT || 'dist');
const OUT = resolve(process.env.SMOKE_OUT || 'tests/artifacts');
const THEMES = (process.env.SMOKE_THEMES || 'light,dark').split(',');
const ONLY = process.env.SMOKE_ONLY ? process.env.SMOKE_ONLY.split(',') : null;
const FEATURES = process.env.SMOKE_FEATURES ? process.env.SMOKE_FEATURES.split(',') : null;
if (!existsSync(join(EXT, 'manifest.json'))) { console.error('dist/ 不存在，先 npm run build'); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const R = "document.getElementById('margin-root')?.shadowRoot";
/** 每个页面：地址 + 在页面里求值、返回缺失项列表的检查 */
const PAGES = [
  ['home', 'https://www.bilibili.com/', `(() => { const r = ${R}; if (!r) return ['#margin-root'];
    const miss = []; if (r.querySelectorAll('.grid .card').length < 4) miss.push('.grid .card ×4');
    for (const s of ['header', '.fp-card :is(.fp-cells, .fp-week)', '.hero-search, .hs', '.dash']) if (!r.querySelector(s)) miss.push(s);
    // 首页展示简短日期，悬停仍能读取精确到秒的时间。
    const dates = [...r.querySelectorAll('.home-grid .card .pubtime[datetime]')]
      .filter(e => {
        const stamp = e.dataset.tip || e.title;
        return /^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}$/.test(stamp)
          && stamp.slice(0, 10) === e.textContent.trim();
      });
    if (dates.length < 4) miss.push('card publish time missing');
    // 信息行：作者/播放/弹幕用图标 + 数字，不再带「播放 / 弹幕」字样
    const stats = [...r.querySelectorAll('.grid .card .meta > .stat')];
    if (stats.length < 4) miss.push('.meta > .stat');
    if (!stats.every((s) => s.querySelector('svg') && /^[0-9]/.test(s.textContent.trim()))) miss.push('.stat svg + number');
    if (stats.some((s) => /播放|弹幕/.test(s.textContent))) miss.push('.stat still has unit text');
    if (!r.querySelector('.grid .card .meta > .author > svg')) miss.push('.author > svg');
    // 弹幕为 0 的视频也要有弹幕图标 + 0，不能整段省略（mocks 里那条「还没人发弹幕的新投稿」给的就是 0）
    const cards = [...r.querySelectorAll('.grid .card:not(.sk)')];
    if (!cards.every((c) => c.querySelectorAll('.meta > .stat').length === 2)) miss.push('card with missing play/danmaku stat');
    if (!stats.some((s) => s.textContent.trim() === '0' && s.getAttribute('aria-label') === '0 弹幕')) miss.push('zero-danmaku stat');
    return miss; })()`],
  ['watch', 'https://www.bilibili.com/video/BV1mdxN68E7F/', `(() => { const miss = [];
    if (!document.documentElement.classList.contains('margin-watch')) miss.push('html.margin-watch');
    if (!document.getElementById('margin-watch-css')) miss.push('#margin-watch-css');
    const t = document.getElementById('margin-watch-top')?.shadowRoot; if (!t || !t.querySelector('header')) miss.push('#margin-watch-top header');
    return miss; })()`],
  ['search', 'https://search.bilibili.com/all?keyword=%E6%98%A0%E9%97%B4', `(() => {
    const miss = []; if (!document.documentElement.classList.contains('margin-search')) miss.push('html.margin-search');
    if (!document.getElementById('margin-watch-top')) miss.push('#margin-watch-top'); return miss; })()`],
  ['space', 'https://space.bilibili.com/2/video', `(() => { const r = ${R}; if (!r) return ['#margin-root'];
    const miss = []; if (!r.querySelector('main.tk')) miss.push('main.tk'); if (!r.querySelector('header')) miss.push('header'); return miss; })()`],
  ['message', 'https://message.bilibili.com/', `(() => { const r = ${R}; if (!r) return ['#margin-root'];
    const miss = []; if (!r.querySelector('main.tk')) miss.push('main.tk'); return miss; })()`],
  ['history', 'https://www.bilibili.com/account/history', `(() => { const r = ${R}; if (!r) return ['#margin-root'];
    const miss = []; if (!r.querySelector('main.tk')) miss.push('main.tk');
    const rows = [...r.querySelectorAll('.hi-row:not(.sk)')].map((e) => e.getBoundingClientRect());
    if (rows.length < 3) miss.push('.hi-row ×3');
    // v0.31.1 回归：条目曾因和首页搜索的 .hs-row 同名被压成 54px 高、互相重叠
    for (let i = 1; i < rows.length; i++) if (rows[i].top < rows[i - 1].bottom - 1) { miss.push('.hi-row ' + i + ' overlaps previous'); break; }
    return miss; })()`],
  ['opus', 'https://www.bilibili.com/opus/1005142803949289489', `(() => { const miss = []; const de = document.documentElement;
    if (de.dataset.marginDetail !== 'opus') miss.push('html[data-margin-detail=opus]');
    const a = document.getElementById('margin-aside'); const r = a?.shadowRoot; if (!r) return [...miss, '#margin-aside'];
    if (a.hidden) miss.push('#margin-aside hidden at 1440');
    if (!r.querySelector('.author .who b')?.textContent?.trim()) miss.push('.author name');
    if (r.querySelectorAll('.toc a').length < 3) miss.push('.toc ×3');
    if (r.querySelectorAll('.acts .act:not([hidden])').length < 5) miss.push('.acts ×5');
    // 侧栏和正文不能重叠
    const m = document.querySelector('.opus-detail')?.getBoundingClientRect(), s = a.getBoundingClientRect();
    if (m && s.left < m.right + 40) miss.push('aside overlaps article');
    return miss; })()`],
  ['feed', 'https://t.bilibili.com/', `(() => { const r = ${R}; if (!r) return ['#margin-root'];
    const miss = []; if (!r.querySelector('main.tk')) miss.push('main.tk'); return miss; })()`],
].filter(([n]) => !ONLY || ONLY.includes(n));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
let failed = 0;

for (const theme of THEMES) {
  const dir = mkdtempSync(join(tmpdir(), 'margin-smoke-'));
  const exe = process.env.SMOKE_BUNDLED ? undefined : process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const ctx = await chromium.launchPersistentContext(dir, {
    ...(exe ? { executablePath: exe } : { channel: 'chromium' }),
    headless: true,
    args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'],
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    colorScheme: theme,
  });
  let mockOverride = null;
  await installMocks(ctx, (u) => mockOverride?.(u));
  await ctx.addInitScript(() => { try { sessionStorage.setItem('margin:intro-played', '1'); } catch { /* */ } });
  let sw = ctx.serviceWorkers()[0];
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 10_000 }).catch(() => null);

  const page = ctx.pages()[0] ?? await ctx.newPage();
  let requests = [];
  page.on('request', (r) => requests.push(r.url()));
  const cdp = await ctx.newCDPSession(page);
  const worlds = new Map();
  cdp.on('Runtime.executionContextCreated',({context})=>worlds.set(context.id,context));
  cdp.on('Runtime.executionContextDestroyed',({executionContextId})=>worlds.delete(executionContextId));
  cdp.on('Runtime.executionContextsCleared',()=>worlds.clear());
  await cdp.send('Runtime.enable');
  let errors = [];
  const fromExt = (s) => /chrome-extension:\/\/|\[MARGIN\]/.test(s);
  cdp.on('Runtime.exceptionThrown', (e) => {
    const d = e.exceptionDetails; const text = `${d.exception?.description || d.text} @ ${d.url || ''}`;
    if (fromExt(text) || fromExt(JSON.stringify(d.stackTrace || ''))) errors.push(text.slice(0, 400));
  });
  page.on('console', (m) => { if (m.type() === 'error' && fromExt(m.text() + (m.location()?.url || ''))) errors.push(m.text().slice(0, 400)); });

  for (const [name, url, check] of PAGES) {
    errors = [];
    const t0 = Date.now();
    let miss = ['(未执行)'];
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      for (let i = 0; i < 40; i++) {
        miss = await page.evaluate(check).catch((e) => [`evaluate: ${e.message}`]);
        if (!miss.length) break;
        await sleep(250);
      }
      await sleep(2500);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(OUT, `${name}-${theme}.png`), Buffer.from(shot.data, 'base64'));
    } catch (e) { miss = [`goto: ${e.message}`]; }
    const ok = !miss.length && !errors.length;
    if (!ok) failed++;
    results.push({ theme, name, ok, ms: Date.now() - t0, miss, errors });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${theme.padEnd(5)} ${name.padEnd(8)} ${Date.now() - t0}ms${miss.length ? ` missing: ${miss.join(', ')}` : ''}${errors.length ? `\n      errors: ${errors.join('\n              ')}` : ''}`);
  }

  // v0.47 新功能：设置种子都通过 service worker 写入 chrome.storage.local
  if (theme === THEMES[0] && sw) {
    const newRecommendations = (url) => {
      if (!url.includes('/index/top/feed/rcmd?')) return null;
      const result = apiBody(url);
      result.data.item.forEach((item, index) => { item.bvid = `BVrefresh_${index}`; });
      return result;
    };

    const HOME = 'https://www.bilibili.com/';
    const WATCH = 'https://www.bilibili.com/video/BV1mdxN68E7F/';
    const SEARCH = 'https://search.bilibili.com/all?keyword=%E6%98%A0%E9%97%B4';
    const POPULAR = 'https://www.bilibili.com/v/popular/all';
    const MESSAGE = 'https://message.bilibili.com/';
    const seed = async (patch) => {
      await sw.evaluate(async (p) => {
        const cur = (await chrome.storage.local.get('margin:settings'))['margin:settings'] ?? {};
        await chrome.storage.local.set({ 'margin:settings': { ...cur, searchStyle: 'new', ...p } });
      }, patch);
    };
    const reset = async () => {
      await sw.evaluate(async () => { await chrome.storage.local.remove('margin:settings'); });
    };
    const feature = async (name, fn) => {
      if (FEATURES && !FEATURES.includes(name)) return;
      const t0 = Date.now();
      let miss = [];
      errors = [];
      try { miss = await fn(); } catch (e) { miss = [e.message]; } finally { mockOverride = null; }
      miss.push(...errors);
      const ok = !miss.length;
      if (!ok) failed++;
      results.push({ theme, name, ok, miss, ms: Date.now() - t0 });
      console.log(`${ok ? 'PASS' : 'FAIL'} ${theme.padEnd(5)} ${name.padEnd(18)} ${Date.now() - t0}ms${miss.length ? ` problems: ${miss.join(', ')}` : ''}`);
    };
    const filterOff = { keywords: [], ups: [], minViews: 0, minDuration: 0 };

    await feature('background-active',async()=>{
      await reset();await seed({intro:false,reduceMotion:false,wide:false,autoWeb:false,bg:{mode:'fixed',shader:'silk',intensity:.6}});
      // 仅在此用例强制走现有 GL 测试路径，避免软件渲染保护使动态分支不被执行；不作硬件 FPS 声明。
      await ctx.addInitScript(()=>{try{if(location.search.includes('margin-motion-test'))localStorage.setItem('margin:force-gl','1');else localStorage.removeItem('margin:force-gl');}catch{}});
      const samples=[],miss=[];
      for(const [kind,url] of [['home',HOME],['space','https://space.bilibili.com/2/video'],['watch',WATCH]]){
        await page.goto(url+'?margin-motion-test',{waitUntil:'domcontentloaded'});await page.locator('#margin-root .top,#margin-watch-top .top').first().waitFor();
        const world=[...worlds.values()].find(w=>w.origin===sw.url().split('/').slice(0,3).join('/'));
        if(!world)throw new Error('extension execution context missing');
        const evaluate=async(expression)=>(await cdp.send('Runtime.evaluate',{contextId:world.id,expression,returnByValue:true,awaitPromise:true})).result.value;
        await evaluate(`(()=>{window.marginBgDraws=0;const draw=WebGLRenderingContext.prototype.drawArrays;WebGLRenderingContext.prototype.drawArrays=function(...args){if(this.canvas.parentElement?.classList.contains('bg'))window.marginBgDraws++;return draw.apply(this,args);};})()`);
        const count=()=>evaluate('window.marginBgDraws');
        let before=await count();await sleep(600);const idle=(await count())-before;
        if(idle<2)miss.push(`${kind}: active GL baseline missing (${idle})`);
        await page.evaluate(()=>{const app=document.querySelector('#margin-root,#margin-watch-top').shadowRoot.querySelector('.app');window.marginMotionScroll=setInterval(()=>{app.scrollTop+=3;window.scrollBy(0,3);window.dispatchEvent(new Event('scroll'));},20);});
        await sleep(120);before=await count();await sleep(350);
        const scrolling=(await count())-before;await page.evaluate(()=>clearInterval(window.marginMotionScroll));
        if(scrolling<2)miss.push(`${kind}: visible background stopped during scrolling (${scrolling})`);
        await sleep(220);await page.locator('#margin-root .top [aria-label="设置"],#margin-watch-top .top [aria-label="设置"]').click();await sleep(350);
        before=await count();await sleep(500);const sheet=(await count())-before;if(sheet<2)miss.push(`${kind}: drawer stopped visible background (${sheet})`);
        await page.locator('.sheet[aria-label="设置"] .sheet-x').click();await sleep(220);
        let playing=null,resumed=null;
        if(kind==='watch'){
          const wav=Buffer.alloc(44+8000*2);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
          await page.locator('video').evaluate(async(v,src)=>{v.muted=true;v.loop=true;v.src=src;await v.play();},'data:audio/wav;base64,'+wav.toString('base64'));await sleep(200);
          before=await count();await sleep(500);playing=(await count())-before;if(playing!==0)miss.push(`watch: media playback kept redrawing background (${playing})`);
          await page.locator('video').evaluate(v=>v.pause());await sleep(120);
          before=await count();await sleep(500);resumed=(await count())-before;if(resumed<2)miss.push(`watch: pausing media did not resume visible background (${resumed})`);
        }
        samples.push({kind,idle,scrolling,sheet,playing,resumed});
      }
      writeFileSync(join(OUT,'background-activity.json'),JSON.stringify({mode:'forced GL test path, not physical GPU FPS',samples},null,2));return miss;
    });

    await feature('home-block-preview', async () => {
      await reset(); await page.goto(HOME,{waitUntil:'domcontentloaded'});
      const cover=page.locator('#margin-root .card .cover').first();
      const button=cover.locator('..').locator('.card-more');
      await cover.hover();
      const before=await button.boundingBox();
      await cover.evaluate(el=>el.classList.add('playing'));
      const after=await button.boundingBox();
      if (!before || !after || Math.abs(before.width-after.width)>1 || !await button.isVisible())
        return ['block button or label shrank during preview'];
      const pages=ctx.pages().length;
      await button.click();
      await page.getByRole('menuitem', {name: /^不看「/}).click();
      await page.getByText(/^已屏蔽「/).first().waitFor();
      return ctx.pages().length===pages ? [] : ['block opened a video'];
    });

    await feature('home-classic-layout', async () => {
      await reset(); await page.goto(HOME, { waitUntil:'domcontentloaded' });
      await page.locator('#margin-root .main .hero-search').waitFor();
      const style = await page.locator('#margin-root .main .hero-search').evaluate((el) => {
        const c = getComputedStyle(el), input = getComputedStyle(el.querySelector('.hs-input')), button = getComputedStyle(el.querySelector('.hs-btn'));
        return { radius:c.borderRadius,height:c.height,font:input.fontFamily,buttonRadius:button.borderRadius };
      });
      const miss = [];
      if (style.radius !== '28px' || style.height !== '56px' || !style.font.includes('Instrument Serif') || style.buttonRadius !== '22px') miss.push(`classic search changed: ${JSON.stringify(style)}`);
      if (await page.locator('#margin-root .q-side,#margin-root .watch-theme').count()) miss.push('home inherited watch navigation/theme');
      if (!await page.locator('#margin-root .top .ts').count()) miss.push('classic theme switch missing');
      await page.screenshot({path:join(OUT,'home-classic.png')});
      const viewport = page.viewportSize();
      try {
        await page.setViewportSize({width:800,height:712});
        for (const [radius, outer, inner] of [[0,0,0],[50,14,8],[100,28,22],[150,28,22]]) {
          await seed({radius});
          await page.goto(HOME, {waitUntil:'domcontentloaded'});
          const hero = page.locator('#margin-root .main .hero-search');
          await hero.waitFor();
          for (const open of [false,true]) {
            if (open) {
              await hero.locator('.hs-input').fill('映间');
              await page.locator('.hero-search[data-open="true"].has-list').waitFor();
              await hero.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
            }
            const corners = await hero.evaluate(el => [
              getComputedStyle(el).borderTopRightRadius,
              getComputedStyle(el.querySelector('.hs-btn')).borderTopRightRadius,
            ]);
            if (corners.join('/') !== `${outer}px/${inner}px`) miss.push(`radius=${radius} open=${open}: ${corners}`);
          }
        }
      } finally {
        await page.setViewportSize(viewport);
        await reset();
      }
      return miss;
    });

    await feature('search-morph', async () => {
      await reset(); await seed({ intro: false, homeHide: ['search'], bg: { mode: 'off' } });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      const box = page.locator('#margin-root .top .search');
      await box.waitFor();
      const miss = [];
      const before = await box.boundingBox();
      if (!before) return ['header search has no bounds'];
      const cp = page.locator('#margin-root .cp');
      // Keep evidence of the opening frame even if the renderer finishes the
      // animation before Playwright's next round trip.
      await cp.evaluate(el => {
        const observer = new MutationObserver(records => {
          if (el.classList.contains('cp-clipping') || records.some(r => r.oldValue?.split(' ').includes('cp-clipping'))) {
            el.dataset.testSawClipping = 'true';
            observer.disconnect();
          }
        });
        observer.observe(el, { attributes:true, attributeFilter:['class'], attributeOldValue:true });
      });
      await box.click();
      const immediate = await box.evaluate(e => getComputedStyle(e).opacity);
      if (immediate !== '0') miss.push(`origin search box not hidden immediately after click: ${immediate}`);
      if (!await cp.evaluate(el => el.dataset.testSawClipping === 'true')) miss.push('morph clipping not active after click');
      await cp.waitFor();
      await sleep(120);
      if (await page.locator('#margin-root .cp-panel').evaluate((e) => getComputedStyle(e).opacity) !== '1') miss.push('panel content hidden during expansion');
      const k = await cp.evaluate((e) => e.style.getPropertyValue('--cp-k'));
      if (k !== '1') miss.push(`default speed factor should be 1, got ${k}`);
      await sleep(700);
      if (await cp.evaluate((e) => e.classList.contains('cp-clipping'))) miss.push('morph clipping left on after expansion');
      const hidden = await box.evaluate((e) => getComputedStyle(e).opacity);
      if (hidden !== '0') miss.push(`origin search box still visible after expansion: ${hidden}`);
      const after = await page.locator('#margin-root .cp-panel').boundingBox();
      if (!after) miss.push('panel has no bounds');
      else if (after.width <= before.width || after.height < before.height * 3) miss.push(`panel did not expand from search box (${before.width}×${before.height} → ${after.width}×${after.height})`);
      await page.screenshot({ path: join(OUT, 'search-morph.png') });
      await page.keyboard.press('Escape');
      await sleep(500);
      if (await cp.isVisible()) miss.push('palette still visible after Esc');
      if (await box.evaluate((e) => getComputedStyle(e).opacity) !== '1') miss.push('origin search box not restored after close');
      // 速度设置：200% 表示动画时长减半（系数 0.5）
      await seed({ paletteSpeed: 200 }); await sleep(200);
      await box.click();
      await cp.waitFor();
      const fast = await cp.evaluate((e) => e.style.getPropertyValue('--cp-k'));
      if (fast !== '0.5') miss.push(`paletteSpeed 200 should halve duration, got ${fast}`);
      // 展开途中关闭：应从当前大小反向收回，而不是跳回全尺寸再淡出
      await sleep(80);
      await page.keyboard.press('Escape');
      if (!await cp.evaluate((e) => e.classList.contains('cp-clipping'))) miss.push('closing during expansion skipped the reverse animation');
      await sleep(400);
      if (await cp.isVisible()) miss.push('palette still visible after interrupted close');
      if (await box.evaluate((e) => getComputedStyle(e).opacity) !== '1') miss.push('origin not restored after interrupted close');
      // 减少动画时直接显示面板，不再走形变外壳
      await seed({ reduceMotion: true, paletteSpeed: 100 }); await sleep(300);
      await box.click();
      await cp.waitFor();
      if (await cp.evaluate((e) => e.classList.contains('cp-clipping'))) miss.push('reduced motion still morphs');
      await page.keyboard.press('Escape'); await sleep(300);
      await seed({ reduceMotion: false });
      return miss;
    });

    await feature('appearance-settings',async () => {
      await reset();await page.goto(HOME,{waitUntil:'domcontentloaded'});await page.locator('#margin-root .main .hero-search').waitFor();await sleep(500);
      const miss=[];
      const maps=()=>page.locator('#margin-root filter[id^="lg-"] feImage[href^="blob:"]').count();
      if(await maps())miss.push('default soft mode generated refraction maps');
      await page.locator('#margin-root .top [aria-label="设置"]').click();
      const panel=page.locator('#margin-root .sheet[aria-label="设置"]');
      await panel.getByRole('tab',{name:'搜索与顶栏',exact:true}).click();await sleep(150);
      // 展开速度只在新版搜索栏下可用，旧版时禁用
      await panel.getByRole('radio',{name:'新版',exact:true}).click();await sleep(150);
      const speed=panel.getByLabel('搜索框展开速度（%）');
      if(await speed.count()!==1)miss.push('palette speed setting missing');
      else { await speed.fill('999');await speed.press('Enter');if(await speed.inputValue()!=='200')miss.push(`palette speed not clamped: ${await speed.inputValue()}`);await speed.fill('100');await speed.press('Enter'); }
      await panel.getByRole('radio',{name:'旧版',exact:true}).click();await sleep(150);
      await panel.getByRole('tab',{name:'外观',exact:true}).click();await sleep(150);
      await panel.getByRole('radio',{name:'哔哩蓝',exact:true}).click();
      await page.waitForFunction(()=>getComputedStyle(document.getElementById('margin-root').shadowRoot.querySelector('.upload')).backgroundColor==='rgb(0, 125, 168)');
      if(await page.locator('#margin-root .main .hs-btn').evaluate(e=>getComputedStyle(e).backgroundColor)!=='rgb(0, 125, 168)')miss.push('search CTA did not follow accent');
      if(await page.locator('#margin-root .main .hero-search').evaluate(e=>getComputedStyle(e).borderRadius)!=='28px')miss.push('accent changed classic search shape');
      await panel.getByRole('radio',{name:'Apple 极清',exact:true}).click();
      await page.waitForFunction(()=>document.getElementById('margin-root').shadowRoot.querySelector('.et').style.backdropFilter.includes('url('));
      if(!await maps())miss.push('liquid selection did not enable refraction');
      await panel.getByRole('radio',{name:'柔和磨砂',exact:true}).click();
      await page.waitForFunction(()=>!document.getElementById('margin-root').shadowRoot.querySelector('.et').style.backdropFilter.includes('url('));
      await sleep(500);
      if(await page.locator('#margin-root .et').evaluate(e=>getComputedStyle(e).backdropFilter).then(s=>s.includes('url(')))miss.push('stale refraction restored after switching off');
      await panel.getByRole('radio',{name:'哔哩粉',exact:true}).click();await sleep(200);
      await panel.locator('.sheet-x').click();await sleep(300);
      await page.screenshot({path:join(OUT,'appearance-home-pink.png')});
      for(const url of [WATCH,SEARCH,'https://space.bilibili.com/2/video',MESSAGE,'https://t.bilibili.com/','https://www.bilibili.com/account/history']) {
        await page.goto(url,{waitUntil:'domcontentloaded'});const button=page.locator('#margin-root .upload,#margin-watch-top .upload').first();await button.waitFor();
        if(await button.evaluate(e=>getComputedStyle(e).backgroundColor)!=='rgb(185, 47, 100)')miss.push(`${url}: header CTA accent mismatch`);
        if(url===WATCH){await page.evaluate(()=>{const b=document.createElement('button');b.className='follow-btn-inner';b.textContent='关注';document.body.append(b);});if(await page.locator('.follow-btn-inner').evaluate(e=>getComputedStyle(e).backgroundColor)!=='rgb(185, 47, 100)')miss.push('native follow CTA accent mismatch');}
        if(url.includes('space.bilibili')){await page.locator('#margin-root .sp-follow').waitFor();if(await page.locator('#margin-root .sp-follow').evaluate(e=>getComputedStyle(e).backgroundColor)!=='rgb(185, 47, 100)')miss.push('space follow CTA accent mismatch');}
      }
      await seed({accent:'classic',glass:'soft'});await page.goto(HOME,{waitUntil:'domcontentloaded'});await page.locator('#margin-root .main .hero-search').waitFor();
      if(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--margin-primary')))miss.push('classic mode retained custom color');
      return miss;
    });

    await feature('favorite-columns-and-order', async () => {
      await reset();await page.setViewportSize({width:1440,height:1000});await page.goto(HOME,{waitUntil:'domcontentloaded'});
      const root='#margin-root',miss=[];
      await page.locator(`${root} .top [aria-label="设置"]`).click();
      const panel=page.locator(`${root} .sheet[aria-label="设置"]`);
      await panel.getByRole('tab',{name:'外观',exact:true}).click();
      const cols=page.locator(`${root} .row`).filter({has:page.locator('.row-label>span',{hasText:'收藏夹列数'})});
      await cols.getByRole('radio',{name:'4 列',exact:true}).click();
      await panel.getByRole('tab',{name:'搜索与顶栏',exact:true}).click();
      await page.locator(`${root} .sd-head`).filter({has:page.locator('.sd-t',{hasText:'顶栏入口'})}).click();
      const move=page.locator(`${root} [aria-label="收藏上移"]`);await move.click();
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot
        ?.querySelector('.top [aria-label="收藏"]')?.style.order === '6');
      if(!await move.evaluate(e=>e.getRootNode().activeElement===e))miss.push('reorder discarded keyboard focus');
      await page.locator(`${root} .sheet[aria-label="设置"] .sheet-x`).click();await sleep(300);
      await page.locator(`${root} .top [aria-label="收藏"]`).click();await page.locator(`${root} .gf-root`).first().waitFor();await sleep(800);
      const shelf=page.locator(`${root} .shelf`);
      const waitForColumns = n => page.waitForFunction(expected => {
        const shelf = document.getElementById('margin-root')?.shadowRoot?.querySelector('.shelf');
        return shelf && getComputedStyle(shelf).gridTemplateColumns.split(' ').length === expected;
      }, n);
      await waitForColumns(4);
      for(const n of [2,3,4]){
        await seed({favColumns:n});await waitForColumns(n);
        const r=await shelf.evaluate(e=>({columns:getComputedStyle(e).gridTemplateColumns.split(' ').length,right:e.getBoundingClientRect().right,folders:[...e.querySelectorAll('.gf-root')].map(n=>n.getBoundingClientRect().toJSON())}));
        if(r.columns!==n||r.folders.some(f=>f.right>r.right+1))miss.push(`${n} columns overflow: ${JSON.stringify(r)}`);
      }
      const folder=page.locator(`${root} .gf-root`).first();await folder.locator('.gf-hit').hover();await sleep(400);
      if(await folder.evaluate(e=>getComputedStyle(e).getPropertyValue('--gf-lift').trim())!=='-34px')miss.push('hover did not use the shallow preview');
      await folder.locator('.gf-key--more').click();
      if(!await page.getByRole('menuitem',{name:'查看全部视频',exact:true}).isVisible())miss.push('plain-dot menu unavailable');
      await page.keyboard.press('Escape');await folder.locator('.gf-hit').click();await page.locator(`${root} .fav-grid .card`).first().waitFor();
      if(await folder.getAttribute('data-open')!==null)miss.push('new default still requires extra folder expansion');
      await page.screenshot({path:join(OUT,'favorites-columns.png')});await page.keyboard.press('Escape');await page.setViewportSize({width:1440,height:900});return miss;
    });

    await feature('watch-comments-layout', async () => {
      await reset();await seed({watchComments:'side',commentInput:'comfortable'});
      await page.setViewportSize({width:1440,height:1000});await page.goto(WATCH,{waitUntil:'domcontentloaded'});
      await page.locator('#margin-watch-top .ts').waitFor();
      await page.evaluate(() => {
        const css=document.createElement('style');css.textContent='.video-container-v1{display:flex;width:1380px;margin:auto;gap:30px}.left-container{width:1000px}.right-container{width:350px;flex:none}#danmukuBox{height:40px}';document.head.append(css);
        const up=document.createElement('div');up.className='up-panel-container';up.style.height='100px';document.querySelector('.right-container').prepend(up);
        const pod=document.createElement('div');pod.className='video-pod';pod.style.height='120px';document.querySelector('.right-container').append(pod);
        const comment=document.querySelector('#commentapp');comment.innerHTML='<textarea aria-label="测试草稿"></textarea><div style="height:800px">原生评论内容</div>';window.marginCommentIdentity=comment;
        const bc=document.createElement('bili-comments'),sr=bc.attachShadow({mode:'open'});
        const header=document.createElement('bili-comments-header-renderer');header.attachShadow({mode:'open'}).innerHTML='<div id="title"><h2>评论</h2></div>';
        const box=document.createElement('bili-comment-box');box.attachShadow({mode:'open'}).innerHTML='<style>#editor{min-height:40px}</style><div id="editor">输入框</div>';
        sr.append(header,box);comment.prepend(bc);
      });
      await page.locator('#commentapp textarea').fill('保留草稿');await sleep(1100);const miss=[];
      const check=async(label)=>{
        const r=await page.evaluate(()=>{
          const c=document.querySelector('#commentapp'),r=document.querySelector('.recommend-list-v1');
          const h=c.querySelector('bili-comments').shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('h2');
          const e=c.querySelector('bili-comments').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('#editor');
          return{position:getComputedStyle(c).position,marker:document.documentElement.dataset.marginComments,ready:document.documentElement.hasAttribute('data-margin-comments-ready'),recommend:r&&getComputedStyle(r).display,font:getComputedStyle(h).fontFamily,input:getComputedStyle(e).minHeight,identity:window.marginCommentIdentity===c};
        });
        if(r.position==='fixed'||r.marker||r.ready)miss.push(`${label}: comments retained side layout`);
        if(r.recommend==='none')miss.push(`${label}: native recommendations hidden`);
        if(!r.font.includes('Margin Serif SC')||r.input!=='40px')miss.push(`${label}: classic comment typography/input not restored: ${JSON.stringify(r)}`);
        if(!r.identity||await page.locator('#commentapp textarea').inputValue()!=='保留草稿')miss.push(`${label}: native node/draft changed`);
      };
      await check('normal');
      if(await page.locator('#margin-watch-top .watch-theme').count())miss.push('compact theme retained');
      if(!await page.locator('h1.video-title').evaluate(e=>getComputedStyle(e).fontFamily.includes('Margin Sans SC')))miss.push('retained title UI changed');
      for(let i=0;i<2;i++){await page.locator('#margin-watch-top .ts').press('Space');await check('theme');}
      for(const mode of ['wide','normal']){await page.evaluate(mode=>document.querySelector('.bpx-player-container').dataset.screen=mode,mode);await sleep(300);await check(mode);}
      await page.setViewportSize({width:1024,height:900});await sleep(300);await check('narrow');
      await page.setViewportSize({width:1440,height:1000});await sleep(300);
      for(const selector of ['.up-panel-container','#danmukuBox','.video-pod'])if(await page.locator(selector).evaluate(e=>getComputedStyle(e).display)==='none')miss.push(`retained UI hidden: ${selector}`);
      await page.locator('#margin-watch-top .top [aria-label="设置"]').click();
      const labels=await page.locator('#margin-watch-top .row-label>span').allTextContents();
      if(labels.includes('评论位置')||labels.includes('评论输入区'))miss.push('withdrawn settings still exposed');
      await page.locator('#margin-watch-top .sheet[aria-label="设置"] .sheet-x').click();
      await page.screenshot({path:join(OUT,'watch-comments-classic.png')});await page.setViewportSize({width:1440,height:900});return miss;
    });

    await feature('messages-mark-all', async () => {
      await reset();let active=false,failLike=false;const reads=new Set();const remaining={reply:5,at:2,like:18,sys_msg:1,chat:3};
      mockOverride=(u)=>{
        const url=new URL(u),path=url.pathname;
        if(u.includes('msgfeed/unread'))return{code:0,data:remaining};
        if(u.includes('single_unread'))return{code:0,data:{follow_unread:remaining.chat,unfollow_unread:0}};
        if(u.includes('get_sessions'))return{code:0,data:{has_more:false,session_list:[{talker_id:123,session_type:1,unread_count:remaining.chat,max_seqno:10,session_ts:100,account_info:{name:'测试会话'}}]}};
        if(u.includes('query_user_notify')||u.includes('query_unified_notify'))return{code:0,data:{system_notify_list:[{id:1,cursor:'9007199254740995',time_at:'2026-11-01 10:00:00',content:'测试通知'}]}};
        if(active){
          for(const key of ['reply','at','like'])if(path===`/x/msgfeed/${key}`){reads.add(key);if(failLike&&key==='like')return{code:-1,message:'unavailable'};remaining[key]=0;}
          if(u.includes('update_ack')){remaining.chat=0;reads.add('chat');return{code:0};}
          if(u.includes('update_cursor')){remaining.sys_msg=0;reads.add('system');return{code:0};}
        }
      };
      await page.goto(MESSAGE+'#/whisper',{waitUntil:'domcontentloaded'});
      await page.locator('#margin-root .wh-s').first().click();
      const input=page.locator('#margin-root .wh-input');await input.waitFor();await input.fill('未发送的私信草稿');
      const button=page.locator('#margin-root [aria-label="将所有消息标为已读"]');await button.waitFor();active=true;await button.click();
      await page.waitForFunction(()=>document.getElementById('margin-root')?.shadowRoot?.querySelector('.toast')?.textContent.includes('消息已全部标为已读'));
      const miss=[];
      if(reads.size!==5)miss.push(`not all categories handled: ${[...reads]}`);
      if(await draftValue(input)!=='未发送的私信草稿')miss.push('read all discarded chat draft');
      if(await page.locator('#margin-root .wh-dot').count())miss.push('confirmed read sessions retain dots');
      remaining.like=3;failLike=true;await button.click();
      await page.waitForFunction(()=>document.getElementById('margin-root')?.shadowRoot?.querySelector('.toast')?.textContent.includes('未能全部完成'));
      if(await page.locator('#margin-root [data-view="like"] .ms-n').textContent()!=='3')miss.push('failed category unread was cleared');
      if(await draftValue(input)!=='未发送的私信草稿')miss.push('failure discarded chat draft');
      await page.screenshot({path:join(OUT,'messages-readall-partial.png')});return miss;
    });

    await feature('header-unread-return', async () => {
      await reset();
      let unread = 4, calls = 0;
      mockOverride = (u) => {
        if (u.includes('msgfeed/unread')) { calls++; return { code: 0, data: { reply: unread, at: 0, like: 0, sys_msg: 0 } }; }
        if (u.includes('single_unread')) return { code: 0, data: { follow_unread: 0, unfollow_unread: 0 } };
      };
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      const badge = page.locator('#margin-root [aria-label^="消息"] .et-badge');
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('[aria-label^="消息"] .et-badge')?.textContent === '4');
      unread = 0; await sleep(800);
      const before = calls;
      await page.evaluate(() => { dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); });
      await page.waitForFunction(() => !document.getElementById('margin-root')?.shadowRoot?.querySelector('[aria-label^="消息"] .et-badge'), null, { timeout: 2500 }).catch(() => {});
      const miss = [];
      if (await badge.count()) miss.push(`read elsewhere but header still shows ${await badge.textContent()}`);
      if (calls <= before) miss.push('returning within 30 seconds did not refresh unread');
      if (calls - before > 1) miss.push('focus and visibility issued duplicate unread queries');
      return miss;
    });

    await feature('background-slider-work', async () => {
      await reset(); await seed({ bg: { mode: 'fixed', shader: 'silk', intensity: .6 } });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.locator('#margin-root .top [aria-label="设置"]').click();
      await page.locator('#margin-root .sheet[aria-label="设置"]').getByRole('tab',{name:'外观',exact:true}).click();
      await page.locator('#margin-root .sd-head').filter({ hasText: '强度与自定义图片' }).click();
      const range = page.locator('#margin-root [aria-label="背景强度"]'); await range.waitFor();
      await sleep(600);
      await sw.evaluate(() => {
        globalThis.marginSliderChanges = 0;
        globalThis.marginSliderListener = (changes) => { if (changes['margin:settings']) globalThis.marginSliderChanges++; };
        chrome.storage.onChanged.addListener(globalThis.marginSliderListener);
      });
      const miss = [];
      try {
        const preview = await range.evaluate((input) => {
          for (let n = 1; n <= 80; n++) { input.value = String(n); input.dispatchEvent(new Event('input', { bubbles: true })); }
          return document.getElementById('margin-root').shadowRoot.querySelector('.bg').style.getPropertyValue('--bg-o');
        });
        if (Number(preview) !== .8) miss.push(`drag preview waits for persistence: ${preview}`);
        await sleep(600);
        const during = await sw.evaluate(() => globalThis.marginSliderChanges);
        if (during !== 0) miss.push(`${during} full settings updates during 80 drag input events`);
        await range.dispatchEvent('change'); await sleep(500);
        const result = await sw.evaluate(async () => ({ count: globalThis.marginSliderChanges, value: (await chrome.storage.local.get('margin:settings'))['margin:settings']?.bg?.intensity }));
        if (result.count !== 1 || result.value !== .8) miss.push(`release did not commit once: ${JSON.stringify(result)}`);
      } finally {
        await sw.evaluate(() => { chrome.storage.onChanged.removeListener(globalThis.marginSliderListener); delete globalThis.marginSliderListener; });
      }
      return miss;
    });

    await feature('space-info-slow-stats', async () => {
      await reset();
      let release; const hold = new Promise((r) => { release = r; });
      mockOverride = async (u) => {
        if (/\/x\/(relation\/stat|space\/(upstat|navnum))\?/.test(u)) await hold;
      };
      const miss = [];
      let focus = null;
      try {
        await page.goto('https://space.bilibili.com/2/video', { waitUntil: 'domcontentloaded' });
        await page.locator('#margin-root .sp-hero').waitFor();
        await page.locator('#margin-root .sp-hero h1').waitFor({ timeout: 2000 }).catch(() => miss.push('primary profile waits for unrelated slow statistics'));
        if (!(await page.locator('#margin-root .grid .card:not(.sk)').count())) miss.push('video list not rendered while statistics pending');
        if (!miss.length) {
          const follow = page.locator('#margin-root .sp-hero .sp-follow'); await follow.focus(); focus = await follow.elementHandle();
          const values = await page.locator('#margin-root .sp-stats b').allTextContents();
          if (values.some((x) => x !== '—')) miss.push(`pending statistics displayed as known values: ${values}`);
        }
      } finally { release(); }
      await page.waitForFunction(() => [...(document.getElementById('margin-root')?.shadowRoot?.querySelectorAll('.sp-stats b') ?? [])].some((el) => el.textContent !== '—'));
      if (focus && !(await focus.evaluate((el) => el.isConnected && el.getRootNode().activeElement === el))) miss.push('late statistics replaced focused profile controls');
      return miss;
    });

    await feature('space-info-slow-banner', async () => {
      await reset();
      let release; const hold = new Promise((r) => { release = r; });
      mockOverride = async (u) => {
        if (u.includes('/x/space/wbi/acc/info')) {
          const body = apiBody(u); return { ...body, data: { ...body.data, top_photo: '', top_photo_v2: null } };
        }
        if (u.includes('/x/web-interface/card?') && new URL(u).searchParams.get('mid') === '2') await hold;
      };
      const miss = [];
      try {
        await page.goto('https://space.bilibili.com/2/video', { waitUntil: 'domcontentloaded' });
        await page.locator('#margin-root .sp-hero').waitFor();
        await page.locator('#margin-root .sp-hero h1').waitFor({ timeout: 2000 }).catch(() => miss.push('primary profile waits for optional banner fallback'));
      } finally { release(); }
      return miss;
    });

    await feature('account-link-hover', async () => {
      await reset(); await seed({ idDrag: true, bg: { mode: 'off' } });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.locator('#margin-root .user.in').hover();
      const card = page.locator('#margin-root .idcl-card'); await card.waitFor(); await sleep(2500);
      await page.locator('#margin-root .idcl-name').click(); await sleep(1000);
      await page.locator('#margin-root .user.in').hover(); await sleep(500);
      const link = page.locator('#margin-root .idcl-back .idcl-connect-icons a').first();
      await link.evaluate((el) => {
        let start = null;
        window.marginLinkProbe = { grabbing: 0, frames: 0, shift: 0, movementAfterEntry: 0, cardTransform: null, flipperTransform: null };
        el.addEventListener('pointermove', () => {
          start = el.getBoundingClientRect().x;
          window.marginLinkProbe.cardTransform = el.closest('.idcl-card').style.transform;
          window.marginLinkProbe.flipperTransform = el.closest('.idcl-flipper').style.transform;
        }, { once: true });
        window.marginLinkTimer = setInterval(() => {
          if (start === null) return;
          const r = el.getBoundingClientRect(), p = window.marginLinkProbe;
          p.shift = Math.max(p.shift, Math.abs(r.x - start));
          if (/^grabb?/.test(getComputedStyle(el).cursor)) p.grabbing++;
          if (p.cardTransform !== null && (el.closest('.idcl-card').style.transform !== p.cardTransform || el.closest('.idcl-flipper').style.transform !== p.flipperTransform)) p.movementAfterEntry++;
          p.frames++;
        }, 16);
      });
      // 从同一卡面上的非交互标签移入链接，避免从头像一步跳到 3D 翻面容器。
      await page.locator('#margin-root .idcl-back .idcl-connect > span').hover();
      await link.hover();
      await sleep(500);
      const state = await page.evaluate(() => { clearInterval(window.marginLinkTimer); return window.marginLinkProbe; });
      const miss = [];
      if (!state.frames) miss.push('pointer did not enter the interactive link');
      const shortcuts = await page.locator('#margin-root .idcl-back .idcl-connect').evaluate((row) => {
        const label = row.querySelector('span');
        const range = document.createRange();
        range.selectNodeContents(label);
        return { lines: range.getClientRects().length, overflow: row.scrollWidth > row.clientWidth + 1 };
      });
      if (shortcuts.lines !== 1) miss.push('quick entries label wrapped');
      if (shortcuts.overflow) miss.push('quick entries overflow their row');
      if (await page.locator('#margin-root .idcl-holo').count()) miss.push('holographic strip still rendered');
      await page.screenshot({ path: join(OUT, `id-card-back-${theme}.png`) });
      if (state.grabbing) miss.push(`interactive link inherited drag cursor in ${state.grabbing}/${state.frames} samples`);
      if (state.shift > 1) miss.push(`interactive link moves under pointer by ${state.shift.toFixed(2)}px`);
      if (state.movementAfterEntry) miss.push(`card position changed after entering its link in ${state.movementAfterEntry} samples`);
      return miss;
    });

    await feature('upload-visibility', async () => {
      await reset();
      const miss = [];
      for (const [name, url, host] of [
        ['home', HOME, 'margin-root'], ['watch', WATCH, 'margin-watch-top'], ['search', SEARCH, 'margin-watch-top'],
        ['space', 'https://space.bilibili.com/1/video', 'margin-root'], ['message', MESSAGE, 'margin-root'],
        ['feed', 'https://t.bilibili.com/', 'margin-root'], ['history', 'https://www.bilibili.com/history', 'margin-root'],
      ]) {
        await seed({ headHide: ['投稿'] });
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction((id) => document.getElementById(id)?.shadowRoot?.querySelector('.upload[hidden]'), host);
        const upload = page.locator(`#${host} .upload`);
        if (await upload.isVisible()) miss.push(`${name}: hidden upload remains visible`);
        await page.locator(`#${host} .top [aria-label="设置"]`).click();
        if (!(await page.locator(`#${host} [aria-label="顶栏显示投稿"]`).count())) miss.push(`${name}: upload option missing`);
        await page.locator(`#${host} .sheet-layer:has(.sheet[aria-label="设置"]) .sheet-x`).click();
        await seed({ headHide: [] });
        await upload.waitFor({ state: 'visible' });
        await seed({ headHide: ['投稿'] });
        await upload.waitFor({ state: 'hidden' });
      }
      return miss;
    });

    await feature('favorites-direct-pages', async () => {
      await reset();
      const miss = [];
      for (const [name, url, host, own] of [
        ['home', HOME, 'margin-root'], ['watch', WATCH, 'margin-watch-top'], ['search', SEARCH, 'margin-watch-top'],
        ['space-header', 'https://space.bilibili.com/1/video', 'margin-root'],
        ['space-self', 'https://space.bilibili.com/1/video', 'margin-root', true],
        ['space-favorites', 'https://space.bilibili.com/1/favlist', 'margin-root'],
        ['message', MESSAGE, 'margin-root'], ['native-space', 'https://space.bilibili.com/1/favlist?ftype=collect', 'margin-space-hooks'],
        ['feed', 'https://t.bilibili.com/', 'margin-root'], ['history', 'https://www.bilibili.com/history', 'margin-root'],
      ]) {
        await seed({ favDirect: true });
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        const settingsHost = name === 'native-space' ? 'margin-watch-top' : host;
        await page.locator(`#${settingsHost} .top [aria-label="设置"]`).click();
        await page.locator(`#${settingsHost} .sheet-layer:has(.sheet[aria-label="设置"]) .sheet-x`).click();
        const openFavorites = async () => {
          if (name === 'native-space') {
            await page.waitForSelector('html.margin-space-native'); await sleep(300);
            await page.evaluate(() => { const a = document.createElement('a'); a.href = '#fav'; document.body.append(a); a.click(); a.remove(); });
          } else if (own) await page.locator(`#${host} .sp-tile`).filter({ hasText: '收藏夹' }).click();
          else await page.locator(`#${host} .et-btn[aria-label="收藏"]`).click();
        };
        await openFavorites();
        const sheet = page.locator(`#${host} .sheet-layer[data-open="true"]`);
        const folder = sheet.locator('.gf-hit').nth(1);
        await folder.waitFor(); await folder.click();
        await sleep(400);
        if (await folder.getAttribute('aria-expanded') !== 'false') miss.push(`${name}: direct mode still fans out`);
        if (!(await sheet.locator('.crumb').textContent()).includes('动效参考')) miss.push(`${name}: wrong folder opened`);
        await seed({ favDirect: false });
        // 关闭的设置面板按需同步；重新打开时核对控件，再从正常入口验证文件夹行为。
        await sheet.locator('.sheet-x').click();
        await page.locator(`#${settingsHost} .top [aria-label="设置"]`).click();
        await page.waitForFunction((id) => document.getElementById(id)?.shadowRoot?.querySelector('[aria-label="收藏夹直接展开"]')?.getAttribute('aria-checked') === 'false', settingsHost);
        await page.locator(`#${settingsHost} .sheet-layer:has(.sheet[aria-label="设置"]) .sheet-x`).click();
        await openFavorites();
        await sheet.locator('.sheet-body').evaluate((el) => el.scrollTo({ top: 0 }));
        await folder.click();
        if (await folder.getAttribute('aria-expanded') !== 'true') miss.push(`${name}: setting change did not restore fan-out`);
      }
      return miss;
    });

    await feature('native-replies-collapse', async () => {
      await reset(); await seed({ replyTree: true });
      await page.goto(WATCH, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        const bc = document.createElement('bili-comments');
        const cr = bc.attachShadow({ mode: 'open' });
        const thread = document.createElement('bili-comment-thread-renderer'); cr.append(thread);
        const tr = thread.attachShadow({ mode: 'open' });
        const replies = document.createElement('bili-comment-replies-renderer'); tr.append(replies);
        const sr = replies.attachShadow({ mode: 'open' });
        const contents = document.createElement('div'); contents.id = 'expander-contents';
        for (let i = 0; i < 5; i++) {
          const reply = document.createElement('bili-comment-reply-renderer'); reply.textContent = `回复 ${i}`; contents.append(reply);
        }
        const input = document.createElement('textarea'); input.value = '保留草稿'; contents.append(input);
        const paging = document.createElement('button'); paging.textContent = '下一页';
        paging.onclick = () => { paging.dataset.clicked = 'true'; }; contents.append(paging);
        sr.append(contents); document.querySelector('#commentapp').append(bc);
        const old = document.createElement('div'); old.className = 'reply-item';
        const list = document.createElement('div'); list.className = 'sub-reply-list';
        for (let i = 0; i < 5; i++) {
          const reply = document.createElement('div'); reply.className = 'sub-reply-item';
          const name = document.createElement('b'); name.className = 'sub-user-name'; name.textContent = `用户${i}`;
          const text = document.createElement('span'); text.className = 'reply-content'; text.textContent = `内容${i}`;
          reply.append(name, text); list.append(reply);
        }
        old.append(list); document.querySelector('#commentapp').append(old);
      });
      const modern = page.locator('bili-comments .margin-replies-toggle');
      const legacy = page.locator('.reply-item .margin-replies-toggle');
      await modern.waitFor(); await legacy.waitFor();
      const miss = [];
      for (const [name, button, list] of [
        ['modern', modern, page.locator('bili-comments #expander-contents')],
        ['legacy', legacy, page.locator('.reply-item .sub-reply-list')],
      ]) {
        await button.click();
        if (await list.isVisible() || await button.getAttribute('aria-expanded') !== 'false') miss.push(`${name}: replies did not collapse`);
        await list.evaluate((el) => { const node = document.createElement('span'); node.textContent = '异步更新'; el.append(node); });
        await sleep(100);
        if (await list.isVisible()) miss.push(`${name}: async update reopened replies`);
        await button.click();
        if (!(await list.isVisible())) miss.push(`${name}: replies did not reopen`);
      }
      if (await page.locator('bili-comments textarea').inputValue() !== '保留草稿') miss.push('draft lost');
      await page.locator('bili-comments button').filter({ hasText: '下一页' }).click();
      if (await page.locator('bili-comments button[data-clicked="true"]').count() !== 1) miss.push('native pagination handler lost');
      return miss;
    });

    await feature('comment-loading-theme', async () => {
      await reset(); await seed({ theme: 'dark' });
      await page.goto(WATCH, { waitUntil: 'domcontentloaded' });
      await page.locator('#margin-watch-top header.top').waitFor();
      await page.evaluate(() => {
        const comments = document.createElement('bili-comments'); const outer = comments.attachShadow({ mode: 'open' });
        const replies = document.createElement('bili-comment-replies-renderer'); const root = replies.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        // B 站当前楼中楼加载层的实际背景规则（commentpc/bili-comments.js）。
        style.textContent = '#spinner{position:absolute;inset:0;background:rgba(var(--bg1_rgb,255,255,255),.85)}';
        const list = document.createElement('div'); list.id = 'expander-contents'; list.style.cssText = 'position:relative;height:100px';
        const spinner = document.createElement('div'); spinner.id = 'spinner'; spinner.textContent = '正在玩命加载…';
        list.append(spinner); root.append(style, list); outer.append(replies); document.querySelector('#commentapp').append(comments);
      });
      const miss = [], spinner = page.locator('bili-comments #spinner');
      for (const [theme, background] of [['dark', 'rgba(26, 26, 28, 0.85)'], ['light', 'rgba(255, 255, 255, 0.85)'], ['dark', 'rgba(26, 26, 28, 0.85)']]) {
        await seed({ theme });
        await page.waitForFunction((theme) => document.documentElement.dataset.marginTheme === theme, theme);
        const color = await spinner.evaluate((el) => getComputedStyle(el).backgroundColor);
        if (color !== background) miss.push(`${theme}: native loading mask ${color}, expected ${background}`);
      }
      return miss;
    });

    await feature('watch-author-alignment', async () => {
      await reset(); await page.goto(WATCH, { waitUntil: 'domcontentloaded' });
      await page.locator('#margin-watch-top header.top').waitFor();
      await page.evaluate(() => {
        document.querySelector('.video-container-v1').style.cssText = 'display:grid;grid-template-columns:900px 320px;align-items:start;gap:24px';
        const title = document.querySelector('.video-info-container'); title.style.cssText = 'min-height:80px';
        const panel = document.createElement('div'); panel.className = 'up-panel-container'; panel.textContent = 'UP 主卡片';
        document.querySelector('.right-container').prepend(panel);
      });
      const miss = [];
      for (const height of [80, 140]) {
        await page.locator('.video-info-container').evaluate((el, h) => { el.style.minHeight = `${h}px`; }, height);
        await page.waitForFunction(() => Math.abs(document.querySelector('.up-panel-container').getBoundingClientRect().top - document.querySelector('.bpx-player-container').getBoundingClientRect().top) <= 1, null, { timeout: 3000 }).catch(() => {});
        const delta = await page.evaluate(() => document.querySelector('.up-panel-container').getBoundingClientRect().top - document.querySelector('.bpx-player-container').getBoundingClientRect().top);
        if (Math.abs(delta) > 1) miss.push(`title ${height}px: author panel differs from player top by ${delta}px`);
      }
      await page.locator('.bpx-player-container').evaluate((el) => { el.dataset.screen = 'wide'; });
      await page.waitForFunction(() => document.documentElement.classList.contains('margin-wide'));
      await page.locator('.bpx-player-container').evaluate((el) => { el.dataset.screen = 'normal'; });
      await page.waitForFunction(() => !document.documentElement.classList.contains('margin-wide'));
      await sleep(200);
      const delta = await page.evaluate(() => document.querySelector('.up-panel-container').getBoundingClientRect().top - document.querySelector('.bpx-player-container').getBoundingClientRect().top);
      if (Math.abs(delta) > 1) miss.push(`leaving wide mode lost author alignment by ${delta}px`);
      // 小窗改变播放器的屏幕位置，侧栏仍应留在文档原位。
      await page.evaluate(() => {
        const player=document.querySelector('.bpx-player-container');
        const wrap=document.createElement('div');wrap.id='playerWrap';wrap.style.height=`${player.getBoundingClientRect().height}px`;
        player.before(wrap);wrap.append(player);
        window.marginAuthorBefore={pad:getComputedStyle(document.querySelector('.right-container')).paddingTop,top:document.querySelector('.up-panel-container').getBoundingClientRect().top+scrollY};
        player.style.cssText='position:fixed;right:16px;bottom:16px;width:360px;height:200px;background:#000;z-index:10';
      });await sleep(350);
      const mini=await page.evaluate(()=>({before:window.marginAuthorBefore,pad:getComputedStyle(document.querySelector('.right-container')).paddingTop,top:document.querySelector('.up-panel-container').getBoundingClientRect().top+scrollY}));
      if(mini.pad!==mini.before.pad||Math.abs(mini.top-mini.before.top)>1)miss.push(`author followed floating player: ${JSON.stringify(mini)}`);
      await page.evaluate(()=>scrollTo(0,400));await sleep(250);
      const shifted=await page.locator('.up-panel-container').evaluate(e=>e.getBoundingClientRect().top+scrollY);
      if(Math.abs(shifted-mini.before.top)>1)miss.push(`author shifted within document while scrolling: ${shifted}`);
      return miss;
    });

    await feature('space-action-inset', async () => {
      await reset();
      const miss = [], samples = [];
      for (const zoom of [100, 120]) {
        await seed({ zoom, theme, intro: false });
        await page.goto('https://space.bilibili.com/1/video', { waitUntil: 'domcontentloaded' });
        await page.locator('#margin-root .sp-acts-self').waitFor();
        for (const width of [2560, 1440, 1024, 900]) {
          await page.setViewportSize({ width, height: 1000 });
          await sleep(150);
          const g = await page.locator('#margin-root .sp-hero').evaluate(hero => {
            const box = hero.getBoundingClientRect(), stats = hero.querySelector('.sp-stats').getBoundingClientRect();
            const acts = hero.querySelector('.sp-acts').getBoundingClientRect(), who = hero.querySelector('.sp-who').getBoundingClientRect();
            return { rightInset: box.right - acts.right, aligned: Math.abs(stats.right - acts.right), leftGap: acts.left - who.right, inside: acts.left >= box.left && acts.right <= box.right, stacked: acts.top >= who.bottom };
          });
          samples.push({ width, zoom, ...g });
          if (!g.inside) miss.push(`${width}/${zoom}: actions overflow the profile`);
          if (width > 900 && (g.rightInset < 32 * zoom / 100 || g.aligned > 1 || g.leftGap < 32 * zoom / 100)) miss.push(`${width}/${zoom}: cramped or misaligned profile actions ${JSON.stringify(g)}`);
          if (width <= 900 && !g.stacked) miss.push(`${width}/${zoom}: actions overlap the identity`);
          if (zoom === 100 && width === 1440) await page.locator('#margin-root .sp-hero').screenshot({ path: join(OUT, `space-action-inset-${theme}.png`) });
        }
      }
      writeFileSync(join(OUT, `space-action-inset-${theme}.json`), JSON.stringify(samples, null, 2));
      await seed({ zoom: 100 });
      await page.setViewportSize({ width: 1440, height: 1000 });
      return miss;
    });

    await feature('profile-geometry', async () => {
      await reset(); await seed({ idDrag: false });
      const miss = [];
      for (const width of [1024, 1440, 2560]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(WATCH, { waitUntil: 'domcontentloaded' });
        const trigger = page.locator('#margin-watch-top .user.in');
        await trigger.waitFor(); await trigger.hover();
        const card = page.locator('#margin-watch-top .idcl-card'); await card.waitFor(); await sleep(1000);
        const box = await card.boundingBox(), anchor = await trigger.boundingBox();
        if (!anchor || anchor.x < 0 || anchor.x + anchor.width > width) miss.push(`${width}: account avatar outside viewport`);
        if (!box || box.x < 0 || box.x + box.width > width || Math.abs(box.x + box.width / 2 - anchor.x - anchor.width / 2) > box.width / 2 + 40) miss.push(`${width}: account card escaped avatar area ${JSON.stringify({ box, anchor })}`);
        const later = await page.evaluate(() => new Promise((resolve) => {
          const card = document.getElementById('margin-watch-top').shadowRoot.querySelector('.idcl-card');
          let min = Infinity, max = -Infinity;
          const timer = setInterval(() => { const x = card.getBoundingClientRect().x; min = Math.min(min, x); max = Math.max(max, x); }, 16);
          setTimeout(() => { clearInterval(timer); resolve(max - min); }, 500);
        }));
        if (later > 1) miss.push(`${width}: fixed account card drifts ${later}px`);
        await page.screenshot({ path: join(OUT, `account-card-${width}.png`) });
        await page.mouse.move(5, 800);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(WATCH, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('html.margin-watch');
      const geometry = await page.evaluate(() => new Promise((resolve) => {
        const wrap = document.createElement('div'); wrap.className = 'usercard-wrap';
        wrap.style.cssText = 'position:absolute;right:16px;top:120px;display:block';
        const card = document.createElement('div'); card.className = 'user-card-m-exp';
        card.style.cssText = 'width:386px;height:280px'; card.textContent = 'UP 简介卡'; wrap.append(card); document.body.append(wrap);
        let min = Infinity, max = -Infinity;
        const timer = setInterval(() => { const w = card.getBoundingClientRect().width; min = Math.min(min, w); max = Math.max(max, w); }, 16);
        setTimeout(() => { clearInterval(timer); resolve({ width: card.getBoundingClientRect().width, delta: max - min }); wrap.remove(); }, 250);
      }));
      if (Math.abs(geometry.width - 386) > 1 || geometry.delta > 1) miss.push(`native card geometry rewritten: ${JSON.stringify(geometry)}`);
      const shareWidth = await page.evaluate(() => {
        const button = document.createElement('button'); button.className = 'video-toolbar-left-item video-share';
        button.style.cssText = 'min-width:124px';
        const icon = document.createElement('span'); icon.style.cssText = 'display:inline-block;width:20px'; icon.textContent = '↗';
        const count = document.createElement('span'); count.textContent = '201'; button.append(icon, count); document.body.append(button);
        const width = button.getBoundingClientRect().width; button.remove(); return width;
      });
      if (Math.abs(shareWidth - 124) > 1) miss.push(`classic native share width changed: ${shareWidth}`);
      return miss;
    });

    await feature('home-order', async () => {
      await reset();
      await seed({ homeOrder: ['feed', 'hero', 'dash', 'toolbar', 'footer'] });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.grid .card:not(.sk)'), null, { timeout: 15_000 });
      await sleep(500);
      return page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const main = r?.querySelector('main');
        if (!main) return ['main'];
        const kids = [...main.children], miss = [];
        const idx = (sel) => { const el = main.querySelector(sel); return el ? kids.indexOf(el) : -1; };
        const seq = ['.grid', '.hs-slot', '.dash', '.bar-mark', '.foot'];
        for (let i = 1; i < seq.length; i++) if (idx(seq[i - 1]) < 0 || idx(seq[i]) < 0 || idx(seq[i - 1]) >= idx(seq[i])) miss.push(`${seq[i - 1]}<${seq[i]}`);
        if (main.querySelector('.bar-mark')?.nextElementSibling !== main.querySelector('.bar')) miss.push('bar-mark+bar adjacency');
        if (main.querySelector('.grid')?.nextElementSibling !== main.querySelector('.status')) miss.push('grid+status adjacency');
        if (main.querySelector('.status')?.nextElementSibling !== main.querySelector('.sentinel')) miss.push('status+sentinel adjacency');
        return miss;
      });
    });

    await feature('settings-panel', async () => {
      await reset();
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.grid .card:not(.sk)'), null, { timeout: 15_000 });
      await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        r?.querySelector('.hd-settings')?.click();
      });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.home-order-row'), null, { timeout: 8000 }).catch(() => {});
      await sleep(300);
      const miss = await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const m = [];
        const rows = [...r?.querySelectorAll('.home-order-row') ?? []];
        if (rows.length !== 5) m.push(`order rows ${rows.length}`);
        if (!r?.querySelector('[data-focus="hero:down"]')) m.push('hero down button missing');
        if (![...r?.querySelectorAll('.row-label span') ?? []].some((e) => e.textContent === '减少动画')) m.push('reduce motion row missing');
        if (![...r?.querySelectorAll('.row-label span') ?? []].some((e) => e.textContent === '宽屏模式')) m.push('wide row missing');
        if (![...r?.querySelectorAll('.row-label span') ?? []].some((e) => e.textContent === '消息提醒')) m.push('message row missing');
        if (![...r?.querySelectorAll('.row-label span') ?? []].some((e) => e.textContent === '隐藏广告')) m.push('ads row missing');
        if (![...r?.querySelectorAll('.row-label span') ?? []].some((e) => e.textContent === '点击分类标签刷新列表')) m.push('tab-refresh row missing');
        return m;
      });
      await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        r?.querySelector('[data-focus="hero:down"]')?.click();
      });
      await sleep(500);
      miss.push(...await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const main = r?.querySelector('main');
        const kids = [...main?.children ?? []];
        const idx = (sel) => { const el = main?.querySelector(sel); return el ? kids.indexOf(el) : -1; };
        return idx('.dash') >= 0 && idx('.dash') < idx('.hs-slot') ? [] : ['order button did not move hero down'];
      }));
      return miss;
    });

    await feature('tab-refresh', async () => {
      await reset();
      await seed({ tabRefresh: true });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.grid .card:not(.sk)'), null, { timeout: 15_000 });
      await sleep(500);
      const state = () => page.evaluate(() => {
        const r = document.getElementById('margin-root').shadowRoot;
        return {
          backHidden: r.querySelector('.refresh.back')?.hidden,
          cards: r.querySelectorAll('.grid .card:not(.sk)').length,
          sel: r.querySelector('.tab[aria-selected="true"]')?.dataset.tab,
        };
      });
      const before = await state();
      // 打开设置后，点当前分类标签应该等于换一批
      mockOverride = newRecommendations;
      await page.evaluate(() => document.getElementById('margin-root').shadowRoot.querySelector('.tab[data-tab=rcmd]')?.click());
      await sleep(1800);
      const after = await state();
      const m = [];
      if (before.backHidden !== true) m.push('back button visible before refreshing');
      if (after.backHidden !== false) m.push('back button missing after clicking the active tab');
      if (after.sel !== 'rcmd') m.push(`tab changed unexpectedly: ${after.sel}`);
      if (!after.cards) m.push('no cards after refreshing');
      await reset();
      return m;
    });

    await feature('home-filter', async () => {
      await reset();
      await seed({ filters: { ...filterOff, keywords: ['芯片'] } });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.grid .card:not(.sk)'), null, { timeout: 15_000 });
      await sleep(500);
      return page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const titles = [...r?.querySelectorAll('.grid .card .title') ?? []].map((e) => e.textContent ?? '');
        const miss = [];
        if (!titles.length) miss.push('no cards');
        if (titles.some((t) => t.includes('芯片'))) miss.push('keyword card still shown');
        if (titles.some((t) => t.includes('广告推广视频'))) miss.push('data-level ad shown with hideAds default');
        return miss;
      });
    });

    await feature('space-charge-badge', async () => {
      await reset();
      await page.goto('https://space.bilibili.com/2/video', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.grid .card:not(.sk)'), null, { timeout: 15_000 });
      await sleep(400);
      return page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const badges = [...r?.querySelectorAll('.grid .card .tag-charge') ?? []].map((e) => e.textContent ?? '');
        const miss = [];
        if (!badges.length) miss.push('no .tag-charge on space cards');
        if (badges.some((t) => t !== '充电专属')) miss.push('unexpected badge text');
        return miss;
      });
    });

    await feature('settings-btn', async () => {
      await page.goto('about:blank');
      await reset();
      await seed({ ytHome: true });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.hd-settings'), null, { timeout: 15_000 });
      await page.evaluate(() => {
        document.getElementById('margin-root')?.shadowRoot?.querySelector('.hd-settings')?.click();
      });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.home-order-row'), null, { timeout: 8_000 }).catch(() => {});
      const miss = await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const m = [];
        if (!r?.querySelector('.hd-settings')) m.push('settings button missing');
        if (!r?.querySelector('.home-order-row')) m.push('settings panel not open');
        return m;
      });
      await page.goto('about:blank');
      await seed({ ytHome: false });
      return miss;
    });

    await feature('tag-filter-home', async () => {
      await reset();
      await seed({ filters: { ...filterOff, keywords: ['隐藏标签词'] } });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.grid .card:not(.sk)'), null, { timeout: 15_000 });
      await sleep(800);
      return page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const titles = [...r?.querySelectorAll('.grid .card .title') ?? []].map((e) => e.textContent ?? '');
        const miss = [];
        if (!titles.length) miss.push('no cards');
        // 《胡闹厨房》的标题不含屏蔽词，但视频标签是「隐藏标签词」
        if (titles.some((t) => t.includes('胡闹厨房'))) miss.push('tag-blocked card shown');
        return miss;
      });
    });

    await feature('space-no-filter', async () => {
      await reset();
      await seed({ filters: { ...filterOff, keywords: ['旗舰手机芯片'], minDuration: 600 } });
      await page.goto('https://space.bilibili.com/1/video', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.grid .card:not(.sk)'), null, { timeout: 15_000 });
      await sleep(600);
      const miss = await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const cards = [...r?.querySelectorAll('.grid .card:not(.sk)') ?? []];
        const m = [];
        if (cards.length < 4) m.push(`space cards ${cards.length}`);
        if (cards.some((c) => c.hasAttribute('data-margin-filtered'))) m.push('space video filtered');
        if (!cards.some((c) => (c.querySelector('.title')?.textContent ?? '').includes('旗舰手机芯片'))) m.push('keyword-matched video hidden');
        return m;
      });
      await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        r?.querySelector('.sp-bar .tab[data-tab="dynamic"]')?.click();
      });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.dy:not(.sk)'), null, { timeout: 15_000 }).catch(() => {});
      await sleep(400);
      miss.push(...await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const dyn = [...r?.querySelectorAll('.dy:not(.sk)') ?? []];
        if (!dyn.length) return ['space dynamics empty'];
        return dyn.some((d) => d.hasAttribute('data-margin-filtered')) ? ['space dynamic filtered'] : [];
      }));
      return miss;
    });

    await feature('native-tag-filter', async () => {
      await reset();
      await seed({ filters: { ...filterOff, keywords: ['隐藏标签词'] } });
      await page.goto(SEARCH, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-k="tag"]');
        return !!el && getComputedStyle(el).display === 'none';
      }, null, { timeout: 12_000 }).catch(() => {});
      await sleep(200);
      return page.evaluate(() => {
        const el = document.querySelector('[data-k="tag"]');
        const normal = document.querySelector('[data-k="normal"]');
        const m = [];
        if (!el || getComputedStyle(el).display !== 'none') m.push('tag card not hidden');
        if (normal && getComputedStyle(normal).display === 'none') m.push('normal card hidden');
        return m;
      });
    });

    await feature('refresh-keeps-scroll', async () => {
      // #39：滚到下面点「换一批」，新一批就绪前旧卡片要留在原位，换完从视频区顶部重新开始
      await reset();
      await seed({ filters: filterOff });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => (document.getElementById('margin-root')?.shadowRoot?.querySelectorAll('.grid .card:not(.sk)').length ?? 0) >= 8, null, { timeout: 15_000 });
      const before = await page.evaluate(() => {
        const app = document.getElementById('margin-root')?.shadowRoot?.querySelector('.app');
        if (!app) return -1;
        app.scrollTop = app.scrollHeight;
        return app.scrollTop;
      });
      if (before < 300) return [`page too short to scroll: ${before}`];
      const slowFeed = /\/index\/top\/feed\/rcmd\?/;
      mockOverride = async (u) => { if (slowFeed.test(u)) { await sleep(1200); return newRecommendations(u); } };
      // 点击之后连续采样：旧实现会先清空网格（卡片数归零）并把 scrollTop 摔到顶部，再慢慢补回来
      const sampled = await page.evaluate(() => new Promise((resolve) => {
        const r = document.getElementById('margin-root').shadowRoot;
        const app = r.querySelector('.app');
        const btn = r.querySelector('.ghost.refresh:not(.back)');
        let minTop = Infinity, minCards = Infinity;
        const t = setInterval(() => {
          minTop = Math.min(minTop, app.scrollTop);
          minCards = Math.min(minCards, r.querySelectorAll('.grid .card:not(.sk)').length);
        }, 16);
        btn?.click();
        setTimeout(() => { clearInterval(t); resolve({ minTop, minCards }); }, 1000);
      }));
      // 换完要直接落在视频区顶部（分类栏吸住、第一行卡片在栏下），不做长距离动画
      const expected = await page.evaluate(() => {
        const r = document.getElementById('margin-root').shadowRoot;
        const app = r.querySelector('.app');
        const bar = r.querySelector('.bar'), mark = r.querySelector('.bar-mark');
        const markTop = mark.getBoundingClientRect().top - app.getBoundingClientRect().top + app.scrollTop;
        // +4：落在吸顶那一侧，避开分类栏展开/收起的临界点
        return Math.max(0, markTop - (parseFloat(getComputedStyle(bar).top) || 0) + 4);
      });
      await page.waitForFunction((exp) => {
        const app = document.getElementById('margin-root')?.shadowRoot?.querySelector('.app');
        return !!app && Math.abs(app.scrollTop - exp) <= 2;
      }, expected, { timeout: 4000 }).catch(() => {});
      const after = await page.evaluate(() => {
        const r = document.getElementById('margin-root').shadowRoot;
        const app = r.querySelector('.app');
        const bar = r.querySelector('.bar'), mark = r.querySelector('.bar-mark');
        const card = r.querySelector('.grid .card:not(.sk)');
        const markTop = mark.getBoundingClientRect().top - app.getBoundingClientRect().top + app.scrollTop;
        const c = card?.getBoundingClientRect(), b = bar.getBoundingClientRect();
        return {
          top: app.scrollTop,
          expected: Math.max(0, markTop - (parseFloat(getComputedStyle(bar).top) || 0) + 4),
          cards: r.querySelectorAll('.grid .card:not(.sk)').length,
          firstBelowBar: !!c && !!b && c.top >= b.bottom - 8,
          firstNearTop: !!c && c.top < innerHeight * 0.5,
        };
      });
      // 落位后不能再被滚动锚定 / 吸顶切换来回拽
      const stable = await page.evaluate(() => new Promise((resolve) => {
        const app = document.getElementById('margin-root').shadowRoot.querySelector('.app');
        let min = Infinity, max = -Infinity;
        const t = setInterval(() => { min = Math.min(min, app.scrollTop); max = Math.max(max, app.scrollTop); }, 16);
        setTimeout(() => { clearInterval(t); resolve({ min, max }); }, 600);
      }));
      const miss = [];
      if (sampled.minCards < 8) miss.push(`grid emptied during refresh: min ${sampled.minCards} cards`);
      if (sampled.minTop < expected - 8) miss.push(`scroll flashed above video top: ${before} -> ${sampled.minTop} (want ${expected})`);
      if (Math.abs(after.top - after.expected) > 8) miss.push(`did not land on video top: ${after.expected} -> ${after.top}`);
      if (stable.max - stable.min > 4) miss.push(`scroll bounced after landing: ${stable.min}..${stable.max}`);
      if (!after.cards) miss.push('no cards after refresh');
      if (!after.firstBelowBar || !after.firstNearTop) miss.push('first card is not at the top of the video area');
      return miss;
    });

    await feature('refresh-at-page-top', async () => {
      // 本来就在页面最顶部（还没滚到视频区）时，换一批应该原地刷新，不能往下跳到视频区顶部
      await reset();
      await seed({ filters: filterOff });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => (document.getElementById('margin-root')?.shadowRoot?.querySelectorAll('.grid .card:not(.sk)').length ?? 0) >= 8, null, { timeout: 15_000 });
      await page.evaluate(() => { const app = document.getElementById('margin-root').shadowRoot.querySelector('.app'); app.scrollTop = 0; });
      await sleep(300);
      let requests = 0;
      mockOverride = (url) => {
        if (!url.includes('/index/top/feed/rcmd?')) return null;
        return ++requests <= 2 ? apiBody(url) : newRecommendations(url);
      };
      const cards = page.locator('#margin-root .home-grid .card:not(.sk) a[href*="/video/"]');
      const oldHref = await cards.first().getAttribute('href');
      const sampled = await page.evaluate(() => new Promise((resolve) => {
        const r = document.getElementById('margin-root').shadowRoot;
        const app = r.querySelector('.app');
        const btn = r.querySelector('.ghost.refresh:not(.back)');
        let maxTop = -Infinity, minCards = Infinity;
        const t = setInterval(() => {
          maxTop = Math.max(maxTop, app.scrollTop);
          minCards = Math.min(minCards, r.querySelectorAll('.grid .card:not(.sk)').length);
        }, 16);
        btn?.click();
        setTimeout(() => { clearInterval(t); resolve({ maxTop, minCards, top: app.scrollTop }); }, 1000);
      }));
      const miss = [];
      if (sampled.minCards < 8) miss.push(`grid emptied during refresh: min ${sampled.minCards} cards`);
      if (sampled.maxTop > 8 || sampled.top > 8) miss.push(`jumped down from page top: top ${sampled.top}, max ${sampled.maxTop}`);
      await page.waitForFunction(() => !document.getElementById('margin-root').shadowRoot.querySelector('.refresh[aria-busy="true"]'));
      if (requests < 3 || await cards.first().getAttribute('href') === oldHref) miss.push('refresh did not skip repeated recommendations');
      const currentCards = await cards.evaluateAll((links) => links.map((link) => link.href));
      mockOverride = newRecommendations;
      await page.locator('#margin-root .ghost.refresh:not(.back)').click();
      await page.waitForFunction(() => document.getElementById('margin-root').shadowRoot.textContent.includes('暂时没有新的推荐视频'));
      if (JSON.stringify(await cards.evaluateAll((links) => links.map((link) => link.href))) !== JSON.stringify(currentCards)) miss.push('duplicate-only refresh changed the current batch');
      return miss;
    });

    for (const [name, offset] of [['refresh-before-video-top', -4], ['refresh-at-video-top', 0], ['refresh-after-video-top', 4]]) await feature(name, async () => {
      // 临界点（视频区顶部、日期行可见）：新一批不够高时 scrollTop 不能被夹上去、把顶部区块露出来
      await reset();
      await seed({ filters: filterOff });
      let i = 0;
      await page.route(/feed\/rcmd/, async (route) => {
        const items = Array.from({ length: 3 }, (_, k) => {
          const id = i * 3 + k;
          return { goto: 'av', bvid: 'BVsmoke' + String(id).padStart(8, '0'), cid: 2000 + id, title: `临界卡 ${id}`, pic: '', duration: 600, pubdate: 1760000000 + id, owner: { name: '映间编辑部', mid: 1, face: '' }, stat: { view: 10000, danmaku: 100 } };
        });
        i++;
        const origin = route.request().headers().origin || 'https://www.bilibili.com';
        await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' }, body: JSON.stringify({ code: 0, data: { item: items } }) });
      });
      try {
        await page.goto(HOME, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => (document.getElementById('margin-root')?.shadowRoot?.querySelectorAll('.grid .card:not(.sk)').length ?? 0) >= 8, null, { timeout: 15_000 });
        await sleep(500);
        const target = await page.evaluate((offset) => {
          const r = document.getElementById('margin-root').shadowRoot;
          const app = r.querySelector('.app'), bar = r.querySelector('.bar'), mark = r.querySelector('.bar-mark');
          const markTop = mark.getBoundingClientRect().top - app.getBoundingClientRect().top + app.scrollTop;
          app.scrollTop = Math.max(0, markTop - (parseFloat(getComputedStyle(bar).top) || 0) + offset);
          return app.scrollTop;
        }, offset);
        await sleep(400);
        const before = await page.evaluate(() => {
          const r = document.getElementById('margin-root').shadowRoot, app = r.querySelector('.app'), dash = r.querySelector('.dash');
          return { top: app.scrollTop, dashBottom: dash ? dash.getBoundingClientRect().bottom - app.getBoundingClientRect().top : 0 };
        });
        await page.evaluate(() => document.getElementById('margin-root').shadowRoot.querySelector('.ghost.refresh:not(.back)')?.click());
        await sleep(1200);
        const after = await page.evaluate(() => {
          const r = document.getElementById('margin-root').shadowRoot, app = r.querySelector('.app'), dash = r.querySelector('.dash');
          return { top: app.scrollTop, dashBottom: dash ? dash.getBoundingClientRect().bottom - app.getBoundingClientRect().top : 0, cards: r.querySelectorAll('.grid .card:not(.sk)').length };
        });
        const miss = [];
        if (target < 100) miss.push(`invalid scroll baseline: ${target}`);
        if (Math.abs(after.top - target) > 4) miss.push(`scroll clamped at video top: ${target.toFixed(1)} -> ${after.top}`);
        if (before.dashBottom <= 73 && after.dashBottom > 73) miss.push(`top blocks revealed: dash bottom ${after.dashBottom}`);
        if (after.cards < 8) miss.push(`too few cards after refresh: ${after.cards}`);
        return miss;
      } finally {
        await page.unroute(/feed\/rcmd/);
      }
    });

    await feature('extension-filters', async () => {
      await reset();
      await seed({ filters: { ...filterOff, keywords: ['芯片'] } });
      const miss = [];
      // 个人空间视频
      await page.goto('https://space.bilibili.com/2/video', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.grid .card:not(.sk)'), null, { timeout: 15_000 });
      await sleep(500);
      miss.push(...await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const cards = [...r?.querySelectorAll('.grid .card:not(.sk)') ?? []];
        const titles = cards.filter((c) => !c.hasAttribute('data-margin-filtered')).map((c) => c.querySelector('.title')?.textContent ?? '');
        const out = [];
        if (!cards.length) out.push('space no cards');
        // v0.5x：进了 UP 主页就不再套用关键词 / 时长等全局过滤（只保留隐藏广告）
        if (!titles.some((t) => t.includes('芯片'))) out.push('space keyword card hidden (should be exempt)');
        if (cards.some((c) => c.hasAttribute('data-margin-filtered'))) out.push('space card filtered');
        return out;
      }));
      // 历史记录
      await page.goto('https://www.bilibili.com/account/history', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.hi-row:not(.sk)'), null, { timeout: 15_000 });
      await sleep(500);
      miss.push(...await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const titles = [...r?.querySelectorAll('.hi-row:not([data-margin-filtered]) .hi-title') ?? []].map((e) => e.textContent ?? '');
        return titles.some((t) => t.includes('芯片')) ? ['history keyword row shown'] : [];
      }));
      // 动态首页的视频卡
      await page.goto('https://t.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.dy'), null, { timeout: 15_000 });
      await sleep(500);
      miss.push(...await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const titles = [...r?.querySelectorAll('.dy:not([data-margin-filtered]) .dy-vtitle') ?? []].map((e) => e.textContent ?? '');
        return titles.some((t) => t.includes('芯片')) ? ['feed keyword card shown'] : [];
      }));
      return miss;
    });

    await feature('native-filter-search', async () => {
      await reset();
      await seed({ filters: { keywords: ['屏蔽词'], ups: ['坏UP'], minViews: 1000, minDuration: 0 } });
      await page.goto(SEARCH, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-margin-filtered="native"]', { state: 'attached', timeout: 12_000 }).catch(() => {});
      await sleep(400);
      const miss = await page.evaluate(() => {
        const q = (k) => document.querySelector(`[data-k="${k}"]`);
        const hidden = (el) => !!el && getComputedStyle(el).display === 'none';
        const m = [];
        if (!q('normal') || hidden(q('normal'))) m.push('normal hidden');
        if (!q('keyword') || !hidden(q('keyword'))) m.push('keyword not hidden');
        if (!q('up') || !hidden(q('up'))) m.push('UP not hidden');
        if (!q('low') || !hidden(q('low'))) m.push('low views not hidden');
        if (!q('missing') || hidden(q('missing'))) m.push('missing views should pass');
        if (!q('ad') || !hidden(q('ad'))) m.push('search ad not hidden');
        for (const k of ['normal', 'keyword', 'up', 'low', 'missing', 'ad']) if (!q(k)?.isConnected) m.push(`${k} removed from DOM`);
        return m;
      });
      // 清空过滤后原生卡片恢复，且节点没有被删除
      await seed({ filters: filterOff });
      await page.waitForFunction(() => !document.querySelector('[data-k="keyword"]')?.hasAttribute('data-margin-filtered'), null, { timeout: 8000 }).catch(() => {});
      await sleep(300);
      miss.push(...await page.evaluate(() => {
        const el = document.querySelector('[data-k="keyword"]');
        const m = [];
        if (!el?.isConnected) m.push('keyword removed');
        if (el && (el.hasAttribute('data-margin-filtered') || getComputedStyle(el).display === 'none')) m.push('keyword still hidden after clear');
        return m;
      }));
      return miss;
    });

    await feature('native-filter-popular', async () => {
      await reset();
      await seed({ filters: { ...filterOff, keywords: ['屏蔽词'] } });
      await page.goto(POPULAR, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-margin-filtered="native"]', { state: 'attached', timeout: 12_000 }).catch(() => {});
      await sleep(300);
      return page.evaluate(() => {
        const q = (k) => document.querySelector(`[data-k="${k}"]`);
        const hidden = (el) => !!el && getComputedStyle(el).display === 'none';
        const m = [];
        if (!q('normal') || hidden(q('normal'))) m.push('popular normal hidden');
        if (!q('keyword') || !hidden(q('keyword'))) m.push('popular keyword not hidden');
        return m;
      });
    });

    await feature('ads-toggle', async () => {
      await reset();
      await seed({ hideAds: true });
      await page.goto(SEARCH, { waitUntil: 'domcontentloaded' });
      await sleep(1200);
      const miss = await page.evaluate(() => {
        const el = document.querySelector('[data-k="ad"]');
        return el && getComputedStyle(el).display === 'none' ? [] : ['ad not hidden when hideAds=true'];
      });
      await seed({ hideAds: false });
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-k="ad"]');
        return !!el && getComputedStyle(el).display !== 'none';
      }, null, { timeout: 8000 }).catch(() => {});
      miss.push(...await page.evaluate(() => {
        const el = document.querySelector('[data-k="ad"]');
        return el && getComputedStyle(el).display !== 'none' ? [] : ['ad still hidden when hideAds=false'];
      }));
      return miss;
    });

    await feature('ads-home-data', async () => {
      await reset();
      await seed({ hideAds: true });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.grid .card:not(.sk)'), null, { timeout: 15_000 });
      await sleep(600);
      const miss = await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const titles = [...r?.querySelectorAll('.grid .card .title') ?? []].map((e) => e.textContent ?? '');
        return titles.some((t) => t.includes('广告推广视频')) ? ['data-level ad shown'] : [];
      });
      await seed({ hideAds: false });
      await page.waitForFunction(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        return [...r?.querySelectorAll('.grid .card .title') ?? []].some((e) => (e.textContent ?? '').includes('广告推广视频'));
      }, null, { timeout: 8000 }).catch(() => {});
      miss.push(...await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        return [...r?.querySelectorAll('.grid .card .title') ?? []].some((e) => (e.textContent ?? '').includes('广告推广视频')) ? [] : ['data-level ad not revealed'];
      }));
      return miss;
    });

    await feature('reduced-motion', async () => {
      await reset();
      await seed({ reduceMotion: true });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot, null, { timeout: 15_000 });
      await page.waitForFunction(() => document.documentElement.classList.contains('margin-reduce'), null, { timeout: 8000 }).catch(() => {});
      await sleep(400);
      const miss = await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const app = r?.querySelector('.app');
        const m = [];
        if (!document.documentElement.classList.contains('margin-reduce')) m.push('html class missing');
        if (!app?.classList.contains('margin-reduce')) m.push('shadow app class missing');
        const card = r?.querySelector('.grid .card:not(.sk)');
        if (card) {
          const d = parseFloat(getComputedStyle(card).animationDuration) || 0;
          if (d > 0.01) m.push(`card animation ${getComputedStyle(card).animationDuration}`);
        }
        return m;
      });
      await seed({ reduceMotion: false });
      await page.waitForFunction(() => !document.documentElement.classList.contains('margin-reduce'), null, { timeout: 8000 }).catch(() => {});
      miss.push(...await page.evaluate(() => document.documentElement.classList.contains('margin-reduce') ? ['class not removed'] : []));
      return miss;
    });

    await feature('message-remind', async () => {
      await reset();
      requests = [];
      await seed({ msgRemind: false });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(3200);
      const miss = [];
      if (requests.some((u) => u.includes('msgfeed/unread') || u.includes('single_unread'))) miss.push('message unread still requested');
      if (requests.some((u) => u.includes('web-dynamic/v1/feed/all'))) miss.push('dynamic updates still requested');
      miss.push(...await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const msg = [...r?.querySelectorAll('.et-btn') ?? []].find((b) => (b.getAttribute('aria-label') ?? '').startsWith('消息'));
        const dyn = [...r?.querySelectorAll('.et-btn') ?? []].find((b) => (b.getAttribute('aria-label') ?? '').startsWith('动态'));
        return [
          ...(msg?.querySelector('.et-badge') ? ['message badge still shown'] : []),
          ...(dyn?.querySelector('.et-badge') ? ['dynamic badge still shown'] : []),
        ];
      }));
      // 消息页自身仍要显示未读数（开关只控制主动提醒）
      requests = [];
      await page.goto(MESSAGE, { waitUntil: 'domcontentloaded' });
      // 未读数要等 /nav 返回后才请求；CI 上伪造接口偶尔要 2~3 秒才回 /nav，固定等 2.2s 会误报，改为等计数出现（最多 10s）
      await page.waitForFunction(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        return [...r?.querySelectorAll('.ms-n') ?? []].some((n) => n.textContent?.trim());
      }, null, { timeout: 10_000 }).catch(() => {});
      if (!requests.some((u) => u.includes('msgfeed/unread') || u.includes('single_unread'))) miss.push('message page own unread not requested');
      miss.push(...await page.evaluate(() => {
        const r = document.getElementById('margin-root')?.shadowRoot;
        const counts = [...r?.querySelectorAll('.ms-n') ?? []].map((n) => n.textContent?.trim()).filter(Boolean);
        return counts.length ? [] : ['message page counts empty'];
      }));
      return miss;
    });

    await feature('wide-mode', async () => {
      await reset();
      await seed({ wide: true });
      await page.goto(WATCH, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.documentElement.classList.contains('margin-wide') &&
        document.querySelector('.bpx-player-container')?.getAttribute('data-screen') === 'wide', null, { timeout: 12_000 }).catch(() => {});
      const miss = await page.evaluate(() => {
        const m = [];
        if (!document.documentElement.classList.contains('margin-wide')) m.push('margin-wide missing');
        if (document.querySelector('.bpx-player-container')?.getAttribute('data-screen') !== 'wide') m.push('player not wide');
        return m;
      });
      await seed({ wide: false });
      await page.goto(WATCH, { waitUntil: 'domcontentloaded' });
      await sleep(2500);
      miss.push(...await page.evaluate(() => {
        const m = [];
        if (document.documentElement.classList.contains('margin-wide')) m.push('margin-wide still present');
        if (document.querySelector('.bpx-player-container')?.getAttribute('data-screen') !== 'normal') m.push('player auto-widened');
        return m;
      }));
      return miss;
    });

    await feature('following-skips-empty-pages', async () => {
      await reset();
      await seed({ filters: filterOff });
      const offsets = [];
      mockOverride = (url) => {
        const params = new URL(url).searchParams;
        if (!url.includes('/web-dynamic/v1/feed/all?') || params.get('type') !== 'video') return null;
        const offset = params.get('offset');
        offsets.push(offset);
        if (offset !== '2') {
          return { code: 0, data: { items: [], offset: offset ? '2' : '1', has_more: true } };
        }
        const body = apiBody(url);
        body.data.items = body.data.items.filter((item) => item.type === 'av')
          .map((item) => ({ ...item, type: 'DYNAMIC_TYPE_AV' }));
        return body;
      };
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.locator('#margin-root .tab[data-tab="following"]').waitFor();
      // The feed runs in the extension's isolated world. A page timer hook cannot hold its backoff.
      const world = [...worlds.values()].find(w => w.origin === sw.url().split('/').slice(0, 3).join('/'));
      if (!world) throw new Error('extension execution context missing');
      const hook = await cdp.send('Runtime.evaluate', { contextId: world.id, expression: `(() => {
        const schedule = window.setTimeout;
        window.setTimeout = (callback, delay, ...args) => schedule(callback, delay === 1500 ? 60_000 : delay, ...args);
        return window.setTimeout !== schedule;
      })()` });
      if (hook.result.value !== true) throw new Error('extension backoff hook missing');
      await page.locator('#margin-root .tab[data-tab="following"]').click();
      await page.locator('#margin-root .home-grid .card:not(.sk)').first().waitFor();
      return JSON.stringify(offsets) === JSON.stringify(['', '1', '2'])
        ? [] : [`unexpected following offsets: ${offsets.join(',')}`];
    });

    await feature('refresh-other-tabs', async () => {
      await reset(); await seed({ filters: filterOff });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.locator('#margin-root .home-grid .card:not(.sk)').first().waitFor();
      const popularPages = [];
      let refreshingPopular = false;
      const oldArc = (u) => {
        const body = apiBody(u);
        if (u.includes('/x/web-interface/popular?')) {
          const pn = Number(new URL(u).searchParams.get('pn'));
          popularPages.push(pn);
          const list = body.data.list;
          body.data.list = [...list, ...list, ...list].map((v, i) => ({ ...v, bvid: `BVpopular${pn}_${i}` }));
          body.data.no_more = refreshingPopular;
        }
        if (u.includes('/arc/search')) {
          const mid = new URL(u).searchParams.get('mid');
          body.data.list.vlist = body.data.list.vlist.map((v, i) => ({ ...v, bvid: `BVclassic${mid}${i}`, created: 1600000000 }));
        }
        return body;
      };
      const miss = [];
      for (const tab of ['popular', 'classic']) {
        mockOverride = oldArc;
        await page.locator(`#margin-root .tab[data-tab="${tab}"]`).click();
        await page.waitForFunction(() => document.getElementById('margin-root').shadowRoot.querySelectorAll('.home-grid .card:not(.sk)').length >= 8);
        await sleep(800);
        const title = page.locator('#margin-root .home-grid .card:not(.sk) .title').first();
        const before = await title.getAttribute('href');
        const nextPage = popularPages.at(-1) + 1;
        refreshingPopular = tab === 'popular';
        mockOverride = async (u) => { if (u.includes('/popular') || u.includes('/arc/search')) await sleep(1000); return oldArc(u); };
        const count = await page.evaluate(() => new Promise((resolve) => {
          const r = document.getElementById('margin-root').shadowRoot;
          let min = Infinity;
          const timer = setInterval(() => { min = Math.min(min, r.querySelectorAll('.home-grid .card:not(.sk)').length); }, 16);
          r.querySelector('.ghost.refresh:not(.back)').click();
          setTimeout(() => { clearInterval(timer); resolve(min); }, 500);
        }));
        if (count < 1) miss.push(`${tab} emptied cards while refreshing`);
        await page.waitForFunction(() => !document.getElementById('margin-root').shadowRoot.querySelector('.refresh[aria-busy="true"]'));
        if (tab === 'popular' && (!popularPages.includes(nextPage) || await title.getAttribute('href') === before)) {
          miss.push('热门刷新没有显示下一页的新视频');
        }
      }
      return miss;
    });

    await feature('refresh-zoom', async () => {
      await reset(); await seed({ zoom: 120, filters: filterOff });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      await page.locator('#margin-root .home-grid .card:not(.sk)').first().waitFor(); await sleep(600);
      await page.evaluate(() => { document.getElementById('margin-root').shadowRoot.querySelector('.app').scrollTop=700; });
      await sleep(600);
      mockOverride = newRecommendations;
      // 用真实坐标点击，避免定位器给 CSS zoom 下的 sticky 控件自动滚动父容器。
      const hit=await page.locator('#margin-root .ghost.refresh:not(.back)').boundingBox();
      if(!hit)throw new Error('zoomed refresh control missing');
      await page.mouse.click(hit.x+hit.width/2,hit.y+hit.height/2);
      await page.waitForFunction(() => !document.getElementById('margin-root').shadowRoot.querySelector('.refresh[aria-busy="true"]'));
      await sleep(500);
      return page.evaluate(() => {
        const r = document.getElementById('margin-root').shadowRoot;
        const bar = r.querySelector('.bar').getBoundingClientRect();
        const card = r.querySelector('.home-grid .card:not(.sk)').getBoundingClientRect();
        return Math.abs(bar.top - 72) <= 2 && card.top >= bar.bottom - 2 && card.top < innerHeight / 2 ? [] : [`zoomed refresh misplaced: bar=${bar.top}, first=${card.top}`];
      });
    });

    await feature('refresh-failure-keeps-list', async () => {
      await reset(); await seed({ filters: filterOff, rerank: false, appFeed: false });
      await page.goto(HOME, { waitUntil: 'domcontentloaded' });
      const cards = page.locator('#margin-root .home-grid .card:not(.sk) .title');
      await cards.first().waitFor(); await sleep(700);
      const before = await cards.allTextContents();
      const failedFeed = /\/index\/top\/feed\/rcmd\?/;
      mockOverride = (u) => failedFeed.test(u) ? { code: -1, message: '测试失败' } : null;
      try {
        await page.locator('#margin-root .ghost.refresh:not(.back)').click();
        await page.waitForFunction(() => document.getElementById('margin-root').shadowRoot.textContent.includes('换一批失败'), null, { timeout: 8000 });
        const after = await cards.allTextContents();
        const miss = [];
        if (JSON.stringify(before) !== JSON.stringify(after)) miss.push('failed refresh changed old cards');
        if (await page.locator('#margin-root .refresh[aria-busy="true"]').count()) miss.push('refresh still busy after failure');
        return miss;
      } finally { mockOverride = null; }
    });

    await feature('dynamic-inline', async () => {
      await reset();
      await page.goto('https://t.bilibili.com/', { waitUntil: 'domcontentloaded' });
      const root = page.locator('#margin-root');
      await root.locator('.fd-list .dy-text .dy-emoji').first().waitFor({ timeout: 8000 });
      const before = ctx.pages().length;
      const card = root.locator('.fd-list > .dy').first();
      const comment = card.getByRole('button', { name: /^评论/ });
      await comment.click();
      await card.locator('.dy-r').first().waitFor({ timeout: 8000 });
      const miss = [];
      const replies = await card.locator('.dy-r').allTextContents();
      if (!replies[0]?.includes('置顶评论') || !replies[1]?.includes('热门评论')) miss.push('pinned / hot reply order wrong');
      if (await card.locator('.dy-r .dy-emoji').count() !== 1) miss.push('comment emoji missing');
      if (!requests.some((u) => u.includes('web-dynamic/v1/detail'))) miss.push('missing comment metadata was not resolved');
      if (ctx.pages().length !== before) miss.push('inline comments opened a new tab');
      await comment.click();
      if (!await card.locator('.dy-cbox').isHidden()) miss.push('comments did not collapse');
      const broken = root.locator('.fd-list .dy-text .dy-emoji').first();
      await broken.evaluate((el) => el.dispatchEvent(new Event('error')));
      if (!(await root.locator('.fd-list .dy-text').allTextContents()).some((t) => t.includes('[开心]'))) miss.push('failed emoji did not restore text');
      // 查详情失败时保留页内重试入口，不允许发布到未知评论区。
      mockOverride = (u) => u.includes('web-dynamic/v1/detail?') ? { code: -101, message: '未登录' } : null;
      try {
        const other = root.locator('.fd-list > .dy').nth(1);
        await other.getByRole('button', { name: /^评论/ }).click();
        await other.locator('.dy-rempty').filter({ hasText: '评论加载失败' }).waitFor({ timeout: 8000 });
        if (!await other.getByRole('button', { name: '重试加载评论', exact: true }).isVisible()) miss.push('inline retry missing');
        if (!(await other.getByRole('button', { name: '发布', exact: true }).isDisabled())) miss.push('posting enabled without comment target');
      } finally { mockOverride = null; }
      return miss;
    });

    await feature('wide-sidebar-late', async () => {
      await reset(); await seed({ wide: true });
      await page.goto(WATCH, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.documentElement.classList.contains('margin-wide'), null, { timeout: 12000 });
      // 原生合集侧栏晚于播放器挂载：整个过程不滚动，也不改变播放器尺寸。
      await page.evaluate(() => document.querySelector('.right-container')?.remove());
      await sleep(200);
      await page.evaluate(() => {
        const parent = document.querySelector('.video-container-v1');
        parent.style.position = 'relative'; parent.style.minHeight = '1800px';
        const side = document.createElement('div'); side.className = 'right-container';
        side.style.cssText = 'position:absolute;top:0;right:0;width:320px';
        const list = document.createElement('div'); list.className = 'video-pod'; list.textContent = '合集播放列表';
        list.style.margin = '0'; side.append(list); parent.append(side);
      });
      const gap = () => page.evaluate(() => document.querySelector('.right-container .video-pod').getBoundingClientRect().top - document.querySelector('.bpx-player-container').getBoundingClientRect().bottom);
      await page.waitForFunction(() => {
        const gap = document.querySelector('.right-container .video-pod').getBoundingClientRect().top - document.querySelector('.bpx-player-container').getBoundingClientRect().bottom;
        return Math.abs(gap - 16) < 2;
      }, null, { timeout: 3000 }).catch(() => {});
      const miss = [];
      const before = await gap();
      if (Math.abs(before - 16) >= 2) miss.push(`late sidebar was not positioned: gap=${before}`);
      // 用户滚动不应成为定位生效的触发条件，也不能改变播放器和侧栏之间的距离。
      await page.evaluate(() => scrollTo(0, 200)); await sleep(200);
      if (Math.abs((await gap()) - before) > 4) miss.push('sidebar jumped after scrolling');
      await page.evaluate(() => document.querySelector('.bpx-player-container').setAttribute('data-screen', 'normal'));
      await page.waitForFunction(() => !document.documentElement.classList.contains('margin-wide'));
      if (await page.evaluate(() => document.documentElement.style.getPropertyValue('--m-wide-pad') !== '')) miss.push('wide padding was not cleared');
      return miss;
    });

    await reset();
  }

  // 模块挂载失败时回到原版：用调试钩子 margin:test-throw 让模块故意抛错
  if (theme === THEMES[0] && !ONLY) for (const [name, url, key] of [
    ['fallback-home', 'https://www.bilibili.com/', 'home'],
    ['fallback-watch', 'https://www.bilibili.com/video/BV1mdxN68E7F/', 'watch'],
    ['fallback-space', 'https://space.bilibili.com/2/video', 'space'],
  ]) {
    errors = [];
    let miss = [];
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.evaluate((k) => localStorage.setItem('margin:test-throw', k), key);
      await page.goto(url, { waitUntil: 'load' });
      await sleep(2500);
      miss = await page.evaluate(() => {
        const m = [];
        for (const id of ['margin-root', 'margin-watch-top', 'margin-hide', 'margin-watch-css']) if (document.getElementById(id)) m.push(`#${id} still present`);
        if (document.documentElement.classList.contains('margin-skin')) m.push('html.margin-skin still present');
        if (!document.body || getComputedStyle(document.body).display === 'none') m.push('native body hidden');
        localStorage.removeItem('margin:test-throw');
        return m;
      });
    } catch (e) { miss = [`goto: ${e.message}`]; }
    const expected = errors.filter((e) => e.includes('test-throw'));
    const unexpected = errors.filter((e) => !e.includes('test-throw'));
    if (!expected.length) miss.push('no [MARGIN] mount-failure log');
    const ok = !miss.length && !unexpected.length;
    if (!ok) failed++;
    results.push({ theme, name, ok, miss, errors: unexpected });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${theme.padEnd(5)} ${name.padEnd(15)}${miss.length ? ` problems: ${miss.join(', ')}` : ' native page restored'}${unexpected.length ? `\n      errors: ${unexpected.join('\n              ')}` : ''}`);
  }

  // 足迹热力图：不到 60 秒的日子不点亮；没有本机记录的日子用历史估算，提示里标明来源
  if (sw && theme === THEMES[0] && (!ONLY || ONLY.includes('home'))) {
    let miss = [];
    try {
      await sw.evaluate(async () => {
        const p = (n) => String(n).padStart(2, '0'), k = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
        const a = {}, ago = (i) => { const d = new Date(); d.setDate(d.getDate() - i); return k(d); };
        a[ago(2)] = { s: 1800, f: '08:30' }; a[ago(3)] = { s: 30, f: '09:00' }; a[ago(4)] = { s: 0, h: 1200, hf: '21:00' };
        await chrome.storage.local.set({ 'margin:activity': a, 'margin:activity-bf': Date.now() });
      });
      await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      const foot = page.locator('#margin-root .fp-card');
      await foot.locator(':is(.fp-week,.fp-cells)').first().waitFor();
      const expand = foot.getByRole('button', { name: '展开全年' });
      if (await expand.isVisible()) await expand.click();
      await page.waitForFunction(() => document.getElementById('margin-root')?.shadowRoot?.querySelector('.fp-cells .fp-cell'), null, { timeout: 15000 });
      await sleep(800);
      miss = await page.evaluate(() => {
        const r = document.getElementById('margin-root').shadowRoot, m = [];
        const p = (n) => String(n).padStart(2, '0'), ago = (i) => { const d = new Date(); d.setDate(d.getDate() - i); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
        const cell = (i) => r.querySelector(`.fp-cell[data-k="${ago(i)}"]`);
        if (cell(3)?.dataset.l !== '0') m.push('30s day should not light');
        if (cell(2)?.dataset.l === '0') m.push('30min local day should light');
        if (cell(4)?.dataset.l === '0') m.push('history-only day should light');
        const tip = (i) => { cell(i).dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); return r.querySelector('.fp-tip').textContent; };
        if (!tip(2).includes('本机记录')) m.push('tooltip local source');
        if (!tip(4).includes('历史估算')) m.push('tooltip history source');
        return m;
      });
    } catch (e) { miss = [`footprint-ui: ${e.message}`]; }
    const ok = !miss.length;
    if (!ok) failed++;
    results.push({ theme, name: 'footprint-ui', ok, miss });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${theme.padEnd(5)} footprint-ui${miss.length ? ` problems: ${miss.join(', ')}` : ' 60s threshold + source tooltip'}`);
  }

  // 足迹计时在后台 service worker：打开过页面后今天应该有首次打开时间
  if (sw) {
    const today = await sw.evaluate(async () => {
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      const k = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      return (await chrome.storage.local.get('margin:activity'))['margin:activity']?.[k] ?? null;
    }).catch((e) => ({ error: e.message }));
    const ok = !!today?.f;
    if (!ok) failed++;
    results.push({ theme, name: 'footprint-sw', ok, today });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${theme.padEnd(5)} footprint service worker recorded first open: ${JSON.stringify(today)}`);
  } else {
    failed++;
    results.push({ theme, name: 'service-worker', ok: false });
    console.log(`FAIL ${theme} background service worker not running`);
  }
  await ctx.close();
  rmSync(dir, { recursive: true, force: true });
}

writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
console.log(failed ? `\n${failed} check(s) failed` : '\nall smoke checks passed');
process.exit(failed ? 1 : 0);
