import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {installMocks} from './mocks.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
const out=resolve(process.env.SMOKE_OUT || 'tests/artifacts/eclipse-switch'),ext=resolve(process.env.SMOKE_EXT || 'dist'),baseline=out.endsWith('before')
mkdirSync(out,{recursive:true})
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,viewport:{width:1550,height:824},deviceScaleFactor:1.5,args:['--disable-extensions-except='+ext,'--load-extension='+ext]})
const results={},errors=[]
try{
 await installMocks(ctx)
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const seed=s=>sw.evaluate(async s=>{const k='margin:settings';await chrome.storage.local.set({[k]:{...(await chrome.storage.local.get(k))[k],...s}})},s)
 await seed({intro:false,uiEffects:true,theme:'dark',glass:'liquid',glassPreset:'clear',bg:{mode:'off'},weather:false,footprint:false})
 const p=ctx.pages()[0];p.on('pageerror',e=>errors.push(e.message))
 await p.goto('https://www.bilibili.com/')
 const root=p.locator('#margin-root .app.home'),btn=root.locator('button.ts'),wait=ms=>p.waitForTimeout(ms)
 await btn.waitFor()
 await root.evaluate(el=>{
   const style=document.createElement('style')
   style.textContent='.app.home {background: radial-gradient(ellipse 8% 16% at 84% 7%, #53608381, transparent),linear-gradient(125deg,#305584,#15527a 65%,#045266 83%,#456079)!important} .app.home .bg {visibility:hidden!important}'
   el.append(style)
 })
 const snap=async name=>{
   await wait(140)
   const b=await btn.boundingBox()
   await p.screenshot({path:join(out,name+'.png'),clip:{x:b.x-151,y:b.y-13,width:Math.min(485,1550-(b.x-151)),height:b.height+26}})
 }
 const metric=()=>btn.evaluate(el=>{
   const values={}
   for(const selector of ['.ts','.ts-c','.ts-sm','.ts-refract','.ts-edge','.hd-settings','.et','.upload']){
     const n=el.parentElement.querySelector(selector);if(!n) continue
     const b=n.getBoundingClientRect(),s=getComputedStyle(n)
     values[selector]=[b.x,b.y,b.width,b.height,s.backgroundColor,s.backdropFilter,s.borderRadius]
   }
   return values
 })
 await wait(500)
 results.dark=await metric();await snap('dark')
 await btn.hover();await snap('hover')
 const b=await btn.boundingBox(),at=(x)=>p.mouse.move(b.x+b.width*x,b.y+b.height/2)
 await at(.76);await p.mouse.down();await at(.5);await snap('drag')
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
 await wait(180)
 results.blur=await btn.evaluate(el=>[el.classList.contains('dragging'),el.dataset.progress,el.dataset.state])
 await p.mouse.up();await wait(1300)
 await btn.evaluate(el=>{if(el.dataset.state==='dark')el.click()})
 await wait(250)
 await p.mouse.move(20,100)
 await snap('light');results.light=await metric()
 console.log(JSON.stringify(results))
 if(!baseline){
  assert.deepEqual(results.blur,[false,'0.0000','dark'])
  for(const t of ['light','dark']){
   const track=results[t]['.ts-c'],thumb=results[t]['.ts-sm'],gear=results[t]['.hd-settings']
   assert.deepEqual(track.slice(2,4),[88,44]);assert.deepEqual(thumb.slice(2,4),[38,38])
   for(const neighbor of [gear,results[t]['.et']]){
     assert.equal(track[1],neighbor[1]);assert.equal(track[3],neighbor[3])
   }
   assert(Math.abs(track[1]+track[3]/2-gear[1]-gear[3]/2)<.1)
   assert(Math.abs(thumb[1]-track[1]-3)<.1)
   assert(Math.abs(thumb[1]-track[1]-(t==='light'?thumb[0]-track[0]:track[0]+track[2]-thumb[0]-thumb[2]))<.15)
   assert(!track[5].includes('url(')&&!results[t]['.ts-refract'])
  }
  await btn.press('Space');await wait(100)
  assert.equal(await btn.getAttribute('aria-checked'),'true')
  for(const preset of ['clear','prism','frost']){
    await seed({glass:'liquid',glassPreset:preset})
    await wait(250)
    for(const w of [1200,1480,1550]){
     await p.setViewportSize({width:w,height:824})
     await wait(130)
     const g=await metric()
     assert(g['.ts-c'][5].includes('blur(')&&!g['.ts-c'][5].includes('url('))
     assert.deepEqual(g['.ts-sm'].slice(2,4),[38,38])
    }
    await snap(preset)
  }
  await btn.evaluate(el=>{el.closest('.app').style.setProperty('--margin-rk','0')});await wait(150)
  const square=await metric();assert.equal(square['.ts-c'][6],'0px');assert.equal(square['.ts-sm'][6],'0px')
  await snap('square')
  results.radius='pass';results.presets='pass'
 }
 assert.deepEqual(errors,[])
 writeFileSync(join(out,'results.json'),JSON.stringify({results,errors},null,2))
}finally{await ctx.close()}
