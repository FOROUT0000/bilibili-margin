import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { installMocks } from './mocks.mjs';

const ext = resolve(process.env.SMOKE_EXT || 'dist'), out = resolve(process.env.SMOKE_OUT || 'tests/artifacts/record-studio');
mkdirSync(out, { recursive: true });
const sr = 16000, samples = sr * 70, wav = Buffer.alloc(44 + samples * 2);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40);
for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * 330 / sr) * 4000), 44 + i * 2);
const chunk = readdirSync(join(ext, 'pages')).find(name => name.endsWith('.js') && readFileSync(join(ext, 'pages', name), 'utf8').includes('margin-music'));
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'margin-listen-install-')), {
  channel: 'chromium', headless: true, chromiumSandbox: true, viewport: { width: 1440, height: 900 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
const results = [], errors = [], requests = [];
try {
  context.on('request', r => requests.push(r.url()));
  await installMocks(context);
  const api=(r,data)=>r.fulfill({json:{code:0,data},headers:{'Access-Control-Allow-Origin':'https://www.bilibili.com','Access-Control-Allow-Credentials':'true'}})
  await context.route(/api\.bilibili\.com\/x\/web-interface\/view\?/,r=>api(r,{pages:[1,2,3].map(page=>({page,cid:String(120+page),part:'乐章 '+page,duration:70})),pic:'https://i0.hdslb.com/bfs/mock/cover.jpg'}))
  await context.route(/api\.bilibili\.com\/x\/player\/wbi\/v2\?/,r=>{
    const cid=new URL(r.request().url()).searchParams.get('cid')
    const rows=cid==='121'?['日落','晚风','离开我的依赖','潮声','白日梦','夜行','天亮了']:cid==='122'?['第二部 序','交响曲']:[]
    return api(r,{cid,view_points:rows.map((content,i)=>({from:10*i,to:10*i+10,content}))})
  })
  await context.route('https://www.bilibili.com/tone.wav', route => {
    const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/), start = Number(range?.[1] || 0), end = range?.[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
    return route.fulfill({ status: range ? 206 : 200, contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes', ...(range ? { 'content-range': `bytes ${start}-${end}/${wav.length}` } : {}) }, body: wav.subarray(start, end + 1) });
  });
  await context.route('https://www.bilibili.com/video/BV1mock00001/**', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html><head><meta charset="utf-8"><meta property="og:image" content="https://i0.hdslb.com/bfs/mock/cover.jpg"></head><body>
    <div class="video-container-v1"><div class="left-container"><h1 class="video-title">晚渡 · 现场录音</h1><p class="up-name">远岸录音</p>
    <div class="bpx-player-container" data-screen="normal"><div class="bpx-player-video-wrap"><video id="native-video" src="/tone.wav" controls></video></div><div class="bpx-player-row-dm-wrap"><span class="bili-danmaku-x-dm">保留原生弹幕</span></div></div></div></div>
    <button id="native-play">原生播放</button><script>window.nativeVideo=document.querySelector('video');window.nativeFrame=document.querySelector('.bpx-player-container');window.nativeParent=nativeFrame.parentElement;window.nativeDM=document.querySelector('.bpx-player-row-dm-wrap');document.querySelector('#native-play').onclick=()=>nativeVideo.play();</script></body></html>` }));
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({ 'margin:settings': { intro: false, theme: 'dark', glass: 'liquid', bg: { mode: 'fixed', shader: 'ice', intensity: .8 }, weather: false, footprint: false, wide: false, autoWeb: false } }));
  const page = await context.newPage(); page.setDefaultTimeout(45000);page.setDefaultNavigationTimeout(85000); page.on('pageerror', error => errors.push(error.message));
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('映间唱片馆'))console.log('console',m.text().slice(0,250))})
  page.on('pageerror',e=>console.log('error',e.message,e.stack.slice(0,360)))
  await context.route('https://i0.hdslb.com/bfs/mock/cover.jpg',r=>r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'image/jpeg',body:readFileSync('tests/fixtures/record-cover.jpg')}))
  await page.goto('https://www.bilibili.com/video/BV1mock00001/');
  const entry = page.locator('#margin-watch-top').getByRole('button', { name: '听歌', exact: true });
  await entry.waitFor()
  const loc=selector=>page.locator('#margin-music').locator(selector)
  const wait=t=>page.waitForTimeout(t)
  const go=async name=>{await loc('[aria-label="'+name+'"]').first().click();await wait(480)}
  const snap=async name=>page.screenshot({path:out+'/'+name+'.jpg',quality:90})
  const check=(name,v)=>{console.log(v?'pass':'FAIL',name);assert.ok(v,name);results.push(name)}
  await page.evaluate(()=>window.nativeVideo.play())
  // Switch on the very first frame, before the jacket finishes decoding.
  await page.evaluate(()=>{
    function switchImmediately(){
      const root=document.getElementById('margin-music')?.shadowRoot
      if(!root?.querySelector('#picker'))return requestAnimationFrame(switchImmediately)
      root.querySelector('[aria-label="歌词视图"]').click()
    }
    requestAnimationFrame(switchImmediately)
  })
  await entry.click()
  await loc('[aria-label="歌词视图"][aria-selected="true"]').waitFor()
  await wait(800)
  check('Immediate lyrics switch skips 3D assets',!requests.some(r=>r.endsWith('/press-light.bin')||r.endsWith('/press-shelf.glb')))
  await go('唱片视图')
  await loc('#room[data-model][data-design][data-count="5"]').waitFor({timeout:80000})
  await wait(1300)
  console.log('active',await loc('.fv-app').getAttribute('data-atelier'),await loc('#app').count(),await loc('.fv-status').textContent())
  check('Real PBR assets',await loc('#room').getAttribute('data-assets')==='18/180/9')
  check('Precomputed lighting',requests.some(r=>r.endsWith('/press-light.bin'))&&requests.every(r=>!r.endsWith('gallery.hdr')))
  const jackets=JSON.parse(await loc('#room').getAttribute('data-design'))
  check('Five different pressings',jackets.length===5&&new Set(jackets.map(x=>x[0])).size===5&&jackets.every(([j,...slots])=>j>=0&&j<18&&slots.length===3&&slots.every(s=>s>=0&&s<6)))
  check('No case selector',await loc('#wardrobe,#editions,#editionLabel,#hardware,#swatches').count()===0)
  check('No demo picture requests',!requests.some(r=>/\/(?:art|disc)[0-9]+\.jpg/.test(r)))
  check('One combined record tab',await loc('.lv-tabs button').count()===3&&await loc('.lv-tabs [aria-selected=true]').innerText()==='唱片')
  check('No orbit',await loc('.or-stage').count()===0)
  const partTab=loc('#parts'),chapterTab=loc('#chapters'),rows=loc('#entries button')
  await page.evaluate(()=>{nativeVideo.currentTime=2;nativeVideo.pause()});await wait(550)
  await snap('record')
  const eclipse=loc('.fv-theme.ts[role=switch]')
  const initial=await page.evaluate(()=>document.documentElement.dataset.marginTheme)
  check('Native eclipse control',await eclipse.isVisible()&&await eclipse.getAttribute('data-state')===initial&&await eclipse.locator('.ts-refract').count()===0&&await eclipse.locator('.ts-c').count()===1&&await eclipse.locator('.ts-edge').count()===1)
  for(const next of [initial==='light'?'dark':'light',initial]){
    await eclipse.click()
    await page.waitForFunction(next=>document.documentElement.dataset.marginTheme===next,next,{timeout:12000})
    await loc('.fv-theme:not(.moving)').waitFor({timeout:12000})
    check('Eclipse synced '+next,await loc('.fv-app').getAttribute('data-theme')===next&&await eclipse.getAttribute('aria-checked')===String(next==='dark')&&await page.locator('#margin-watch-top .ts[role=switch]').first().getAttribute('data-state')===next)
    if(next!==initial)await snap('other-theme')
  }
  check('Five records without a queue',await loc('#room').getAttribute('data-count')==='5')
  check('Node marks',await loc('#ticks i').count()===6)
  await page.mouse.click(1174,386)
  await wait(600)
  check('Real WebGL selection',await page.evaluate(()=>!nativeVideo.paused&&nativeVideo.currentTime>=10&&nativeVideo.currentTime<17)&&await loc('#name').innerText()==='晚风')
  await chapterTab.click()
  check('Seven real names',await rows.count()===7)
  await loc('#catalog input').fill('依赖')
  check('Search',await rows.count()===1)
  await rows.first().click();await wait(230)
  check('Chapter title and seek',await page.evaluate(()=>nativeVideo.currentTime>=20&&nativeVideo.currentTime<25)&&await loc('#name').innerText()==='离开我的依赖')
  await page.evaluate(()=>{nativeVideo.currentTime=42;nativeVideo.pause()});await wait(360)
  await chapterTab.click()
  check('Follow native timeline',await loc('#entries [aria-current=true]').getAttribute('title')==='白日梦'&&await loc('#name').innerText()==='白日梦')
  await partTab.click()
  check('Read parts',await rows.count()===3)
  await rows.nth(1).click()
  await loc('#chapters').filter({hasText:'01 / 02'}).waitFor({timeout:10000})
  check('P2 chapters replace P1',await loc('#name').innerText()==='第二部 序'&&await loc('#ticks i').count()===1)
  await partTab.click();await rows.nth(2).click()
  await loc('#parts').filter({hasText:'P03'}).waitFor({timeout:10000})
  await wait(700)
  check('No chapters uses P jackets',await loc('#room').getAttribute('data-count')==='3'&&await loc('#ticks i').count()===0&&await chapterTab.isHidden())
  await go('返回普通播放');await page.evaluate(()=>{nativeVideo.currentTime=1;return nativeVideo.play()});await entry.click();await loc('#room[data-model]').waitFor({timeout:80000});await wait(900)
  const rowOk=ids=>loc('#app').evaluate((panel,ids)=>{
    const rect=k=>panel.querySelector('#'+k).getBoundingClientRect(),bar=rect('controls')
    let right=0
    for(const id of ids){
      const r=rect(id)
      if(r.width<24||r.left<right||r.bottom>bar.top||r.top<0||r.right>innerWidth)return false
      right=r.right
    }
    return bar.bottom<=innerHeight&&bar.width<=innerWidth
  },ids)
  check('Record controls clear of title',await rowOk(['caption','caseActions']))
  check('Open 3D on demand',await loc('#room').isVisible())
  check('Native metadata',await loc('#singer').textContent()==='晚渡 · 现场录音')
  check('Track continues',await page.evaluate(()=>!nativeVideo.paused&&nativeVideo.currentTime>0))
  // Hold a single chapter while testing the physical controls. A chapter change opens its own disc.
  await page.evaluate(()=>{nativeVideo.pause();nativeVideo.currentTime=1})
  await loc('#name').filter({hasText:'日落'}).waitFor({timeout:10000})
  await loc('#eject').filter({hasText:'放回唱片'}).waitFor({timeout:10000})
  await loc('#reverse').click();await wait(900);await snap('foil')
  await loc('#eject').click();await wait(1350);check('Release disc',await loc('#eject').innerText()==='取出唱片')
  await loc('#eject').click()
  check('Extract same disc',await loc('#eject').innerText()==='放回唱片'&&await loc('#name').innerText()==='日落')
  await page.evaluate(()=>nativeVideo.play())
  await loc('#room').focus()
  await page.keyboard.press('ArrowRight');await wait(350)
  check('Keyboard changes track',await page.evaluate(()=>nativeVideo.currentTime>=10))
  await go('歌词视图');await snap('lyrics')
  check('Lyrics',await loc('.lv-lyrics').isVisible())
  check('Lyrics timeline markers',await loc('.fv-progress .disc-marks i').count()===6)
  await go('视频视图');await snap('video')
  check('Native frame visible',await page.evaluate(()=>getComputedStyle(nativeFrame).visibility==='visible'&&getComputedStyle(nativeFrame).opacity==='1'&&getComputedStyle(nativeVideo).opacity==='1'))
  check('Video timeline markers',await loc('.fv-progress .disc-marks i').count()===6)
  await loc('.disc-jump').click()
  check('Video chapter shortcut',await loc('#catalog').isVisible()&&await rows.count()===7)
  await page.keyboard.press('Escape')
  check('Close picker only',await loc('#room').isVisible()&&await loc('#catalog').isHidden())
  await loc('#play').click();await wait(250)
  check('Pause native',await page.evaluate(()=>nativeVideo.paused))
  await loc('#seek').evaluate(s=>{s.value='18';s.dispatchEvent(new Event('input'))})
  await wait(380);check('Seek',await page.evaluate(()=>Math.abs(nativeVideo.currentTime-18)<.5))
  await loc('#play').click()
  await go('返回普通播放')
  check('Exit restores video and danmaku',await page.evaluate(()=>nativeVideo===document.querySelector('video')&&nativeFrame.parentElement===nativeParent&&nativeDM===document.querySelector('.bpx-player-row-dm-wrap')&&!nativeVideo.paused&&getComputedStyle(nativeFrame).visibility==='visible'))
  await entry.click();await wait(1100)
  check('Reopen fused view',await loc('#room').isVisible()&&await loc('#room').getAttribute('data-count')==='5')
  await page.keyboard.press('Escape')
  check('Closed cleanly',await loc('#room').count()===0)
  check('No page errors',errors.length===0)
}finally{
 writeFileSync(join(out,'results.json'),JSON.stringify({results,errors,requests:requests.filter(x=>/\.(glb|ktx2|wasm|hdr|png|jpg)$/.test(x))},null,2))
 await context.close()
}
