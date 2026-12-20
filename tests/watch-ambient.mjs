import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { installMocks } from './mocks.mjs';

const ext = resolve(process.env.SMOKE_EXT || 'dist');
const ctx = await chromium.launchPersistentContext('', { channel:'chromium', headless:true,
  args:[`--disable-extensions-except=${ext}`,`--load-extension=${ext}`], viewport:{width:1920,height:850} });
try {
  await installMocks(ctx);
  const w = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const seed = opts => w.evaluate(opts => chrome.storage.local.set({'margin:settings':{
    theme:'dark',intro:false,wide:false,autoWeb:false,bg:{mode:'off'},...opts,
  }}),opts);
  await seed({});
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  const url='https://www.bilibili.com/video/BV1mdxN68E7F/';
  await p.route(url,r=>r.fulfill({contentType:'text/html',body:`<!doctype html>
    <div class="bpx-player-container" data-screen="normal" style="width:640px;margin:150px">
    <div class="bpx-player-video-wrap"><video muted playsinline></video></div>
    <div class="bpx-player-ending-wrap"><div class="bpx-player-ending-related-item">related</div>
    <div class="bpx-player-ending-related-item"><b class="bpx-player-ending-related-item-title">next</b>
    <button class="bpx-player-ending-related-item-cancel">cancel</button></div><button id="again">replay</button></div></div>`}));
  await p.goto(url);
  await p.locator('#margin-watch-top .ts').waitFor();
  await p.evaluate(async()=>{
    const c=window.source=document.createElement('canvas');c.width=640;c.height=360;
    const x=c.getContext('2d');x.fillStyle='red';x.fillRect(0,0,640,360);
    const v=document.querySelector('video');v.srcObject=c.captureStream(12);await v.play();
  });
  assert.equal(await p.locator('[data-margin-glow]').count(),0);
  const card=p.locator('.bpx-player-ending-related-item').first();
  assert(await card.isVisible());
  await seed({videoGlow:true,hideEndRecs:true});
  const glow=p.locator('[data-margin-glow]');
  await glow.waitFor();
  // Video color conversion can round a pure channel down by a few levels.
  const dominant = channel => p.waitForFunction(channel => {
    const shadow = document.querySelector('[data-margin-glow]')?.style.getPropertyValue('--margin-glow');
    const rgb = shadow?.match(/rgb\((\d+) (\d+) (\d+)/)?.slice(1).map(Number);
    return rgb && rgb[channel] > 230 && rgb[2-channel] < 20;
  },channel);
  await dominant(0);
  await card.waitFor({state:'hidden'});
  assert(await p.locator('.bpx-player-ending-related-item-cancel').isVisible());
  assert(await p.locator('#again').isVisible());
  await p.evaluate(()=>{const x=source.getContext('2d');x.fillStyle='blue';x.fillRect(0,0,640,360)});
  await dominant(2);
  await p.waitForTimeout(450);
  assert.notEqual(await glow.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  await seed({});
  await glow.waitFor({state:'detached'});await card.waitFor();
  console.log('PASS glow follows video, end cards hidden, cancel and replay retained, both default off and reversible');
} finally {await ctx.close()}
