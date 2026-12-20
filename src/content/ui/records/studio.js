import {h,setMarkup} from '../../dom'
import {isSoftwareGl} from '../../bg/software-gl'
import {attachGlass} from '../liquid-glass'
import {attachGlassInteraction} from '../glass-interact'
import {coast} from './coast'
import {draws} from './press-kit.js'
import {icon} from './icons'
import markup from './deck.html?raw'
import css from './deck.css?raw'

const num=n=>String(n).padStart(2,'0')
const clock=t=>Number.isFinite(t)?num(Math.floor(t/60))+':'+num(Math.floor(t%60)):'--:--'
export function createStudio(app,filters,api){
 const assign=draws()
 const panel=h('div',{id:'app',class:'model',hidden:''})
 const style=h('style',{},css)
 setMarkup(panel,markup)
 const message=h('div',{id:'message',role:'status'})
 panel.append(message);app.append(style,panel)
 const elements=new Map(Array.from(panel.querySelectorAll('[id]'),el=>[el.id,el]))
 const $=id=>elements.get(id)
 for(const el of panel.querySelectorAll('[data-icon]')){
  el.prepend(h('span',{class:'deck-icon'}))
  setMarkup(el.firstElementChild,icon(el.dataset.icon))
 }
 const change=(el,k,label)=>{
  if(el.dataset.icon!==k){el.dataset.icon=k;setMarkup(el.firstElementChild,icon(k))}
  if(label&&el.ariaLabel!==label)el.title=el.ariaLabel=label
 }
 const cleanup=[]
 const video=api.video
 let disposed=false,loading=true,model,background,view='',light,opened=false,out=false,playing=false
 let info={},parts=[],chapters=[],phase='loading',kind='',key='',chapter=-1,source='',lastDuration=0
 let records=[],focus=0,shown=[],lastInfo='',pending=new Map(),timer=0
 const rail=h('div',{class:'disc-marks','aria-hidden':'true'})
 const jump=h('button',{class:'disc-jump',type:'button',hidden:''})
 const progress=app.querySelector('.fv-progress')
 progress.insertBefore(rail,progress.lastElementChild)
 progress.insertBefore(jump,progress.lastElementChild)
 jump.onclick=()=>{api.open();openMenu(chapters.length?'chapters':'parts')}
 const search=$('catalog').querySelector('input')
 function dispose(){
  disposed=true;view='';clearTimeout(timer)
  for(const img of pending.values())img.onload=img.onerror=null
  pending.clear()
  model?.dispose();background.dispose()
  for(const off of cleanup)off()
  panel.remove();style.remove();jump.remove();rail.remove()
 }
 background=coast($('land'))
 // Let the cover paint first. An immediate switch to lyrics or video needs no GPU scene.
 let preparing=false
 async function prepareModel(){
  if(model||!loading||preparing)return
  preparing=true
  try{
   await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,120)))
   if(!view)return
   const cover=$('fallback').querySelector('button[aria-current="true"] img')
   if(cover&&!cover.complete)await cover.decode().catch(()=>{})
   if(!view)return
   const gl=$('room').getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'})
   if(!gl||isSoftwareGl(gl)){
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    notify('unavailable')
    return
   }
   const {shelf}=await import('./press.js')
   if(!view)return
   model=shelf(gl,notify,assign)
   model.lighting(!!light);model.sound(playing);model.freeze(false)
   $('flip').onclick=model.flip;$('eject').onclick=model.eject;$('reverse').onclick=model.reverse
   key='';buildRows()
  }catch{if(!disposed)notify('unavailable')}
  finally{preparing=false}
 }
 $('fallback').hidden=false
 panel.dataset.screen='record'
 $('caption').hidden=false;$('recordTools').hidden=!model
 for(const el of panel.querySelectorAll('.glass')){
  const lens=h('div',{class:'fv-dock-lens','aria-hidden':'true'})
  el.prepend(lens)
  cleanup.push(attachGlass(lens,filters,{profile:'panel'}),attachGlassInteraction(el,{large:el.id==='controls',ripple:true}))
 }
 function notify(k,v){
  if(k==='ready'){
   if($('fallback').contains(panel.getRootNode().activeElement))$('room').focus({preventScroll:true})
   loading=false
   $('fallback').hidden=true;$('fallback').replaceChildren()
   $('recordTools').hidden=false
   return
  }
  if(k==='unavailable'){
   loading=false
   model?.dispose();model=null;key=''
   $('room').hidden=true;$('fallback').hidden=false;$('recordTools').hidden=true;buildRows();return
  }
  if(k==='select')choose(v)
  if(k==='step')step(v)
  if(k==='hover'){
   $('hoverTitle').hidden=!v
   if(v){
    $('hoverTitle').textContent=v.number+'   '+v.title
    $('hoverTitle').style.left=(50+Math.sign(v.offset)*Math.min(Math.abs(v.offset)*29,38))+'%'
   }
  }
  if(k!=='open'&&k!=='out')return
  if(k==='open')opened=v
  else out=v
  $('reverse').hidden=!out;$('flip').hidden=out;$('eject').hidden=!opened
  $('flip').lastElementChild.textContent=opened?'合上':'开盒'
  $('eject').lastElementChild.textContent=out?'放回唱片':'取出唱片'
  change($('eject'),out?'tray':'lift')
 }
 function art(src){
  if(!src||typeof src!=='string')return ''
  try{
   const url=new URL(src,location.href)
   if(url.origin===location.origin)return url.href
   if(url.hostname.endsWith('.hdslb.com')&&/^https?:$/.test(url.protocol)&&!url.username&&!url.password){
    url.protocol='https:';return url.href
   }
  }catch{}
  return ''
 }
 function jacket(song){
  if(!model||!song.pic||pending.has(song.signature))return
  const img=new Image()
  img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';img.decoding='async'
  pending.set(song.signature,img)
  img.onload=()=>{
   const i=shown.findIndex(row=>row.signature===song.signature)
   if(i>=0)model?.cover(i,shown[i],img)
   pending.delete(song.signature)
  }
  img.onerror=()=>pending.delete(song.signature)
  img.src=song.pic
 }
 function choose(song){
  if(!song)return
  closeMenu()
  if(song.at!=null){
    api.seek(song.at)
    if(video()?.paused)api.play()
    sync()
  }else if(song.bvid!==info.bvid||song.p!==info.p)api.track(song)
  else if(video()?.paused)api.play()
 }
 function step(d){
  if(records.length>1)choose(records[(focus+d+records.length)%records.length])
 }
 function stamp(){
  const d=video()?.duration
  lastDuration=d
  rail.replaceChildren();$('ticks').replaceChildren()
  if(!Number.isFinite(d)||d<=0)return
  for(const song of chapters){
   if(song.at<=0||song.at>=d)continue
   const dot=h('i');dot.style.left=song.at/d*100+'%'
   rail.append(dot);$('ticks').append(dot.cloneNode())
  }
 }
 function buildRows(){
  const cursor=video()?.currentTime||0
  chapter=chapters.findLastIndex(c=>c.at<=cursor&&cursor<c.until)
  const page=parts.find(p=>p.p===info.p)
  const current={...info,title:parts.length>1&&page?page.title:info.title,pic:info.cover}
  if(chapters.length){
    records=chapters.slice()
    focus=chapter
    if(focus<0){focus=records.findIndex(c=>c.at>cursor);if(focus<0)focus=records.length;records.splice(focus,0,current)}
    source='chapters'
  }else if(parts.length>1&&page){
    records=parts.slice();focus=parts.indexOf(page);source='parts'
  }else{records=[current];source='queue';focus=0}
  if(records.length===1){
   if(source==='chapters')records.push(...parts.filter(p=>p.p!==info.p))
   records.push(...api.queue().filter(q=>q.bvid!==info.bvid))
  }
  const ch=chapters[chapter]
  const label=parts.length>1?'P'+num(info.p):''
  jump.hidden=!ch&&!label
  jump.textContent=jump.title=[label,ch?'章节 · '+ch.title:page?.title].filter(Boolean).join('  /  ')+'  ›'
  $('parts').hidden=parts.length<=1
  $('parts').textContent='P'+num(info.p)+' / '+num(parts.length)
  $('chapters').hidden=phase==='ready'&&!chapters.length
  $('chapters').replaceChildren($('chapters').firstElementChild,phase==='failed'?'重试章节':phase==='loading'?'读取章节…':'章节 '+(chapter<0?'—':num(chapter+1))+' / '+num(chapters.length))
  $('chapters').disabled=phase==='loading'
  $('picker').hidden=$('parts').hidden&&$('chapters').hidden
  $('name').textContent=$('name').title=ch?.title||current.title
  $('singer').textContent=$('singer').title=ch?info.title:info.author
  $('number').textContent=ch?clock(ch.at):num(focus+1)+' / '+num(records.length)
  $('repeat').hidden=!!api.queue().length
  for(const id of ['prev','next'])$(id).disabled=records.length<2
  if(kind)renderMenu()
  if(!view)return
  const offsets=records.length>=5?[-2,-1,0,1,2]:records.length===4?[-1,0,1,2]:records.length===3?[-1,0,1]:records.length===2?[0,1]:[0]
  const next=offsets.map(offset=>{
   const order=(focus+offset+records.length)%records.length
   const row=records[order],isChapter=row.at!=null
   const numP=row.p||info.p
   const id=[row.bvid||info.bvid,numP,isChapter?row.at:'part'].join(':')
   const number=isChapter?num(chapters.indexOf(row)+1):row.bvid===info.bvid&&parts.length>1?'P'+num(numP):num(order+1)
   const title=row.title||row.bvid
   const author=isChapter?'P'+num(info.p)+'   /   '+clock(row.at):row.author||info.author
   const pic=art(row.pic)||(offset===0?art(info.cover):'')
   return {...row,title,author,pic,number,order,offset,key:id,signature:JSON.stringify([id,title,author,pic,number])}
  })
  const signature=JSON.stringify(next.map(s=>[s.signature,s.offset]))
  if(signature===key)return
  key=signature
  const old=shown
  shown=next
  $('hoverTitle').hidden=true
  $('room').dataset.count=String(next.length)
  $('room').dataset.track=next.find(row=>!row.offset).title
  if(model){
    model.bind(next)
    for(const song of next)if(loading||!old.some(s=>s.signature===song.signature))jacket(song)
    for(const [id,img] of pending)if(!next.some(row=>row.signature===id)){
      img.onload=img.onerror=null;img.removeAttribute('src');pending.delete(id)
    }
  }
  if(!model||loading){
    const kits=assign(next)
    $('fallback').replaceChildren(...next.map((row,i)=>{
      const b=h('button',{type:'button','aria-current':String(!row.offset),title:row.title})
      const cover=h('img',{alt:'',decoding:'async'})
      cover.src=chrome.runtime.getURL('pages/press-'+kits[i].jacket+'-preview.webp')
      b.append(cover,h('span',{},row.number+'   '+row.title))
      b.onclick=()=>choose(row)
      return b
    }))
  }
 }
 function syncTracks(){
  const now=api.current(),state=JSON.stringify([now,api.queue()])
  if(state===lastInfo)return
  lastInfo=state
  if(now.bvid!==info.bvid||now.p!==info.p){chapters=[];parts=[];phase='loading';closeMenu();stamp()}
  info=now
  buildRows()
 }
 function directory(pages,points,state){
  parts=pages;chapters=points;phase=state
  if(state==='loading'&&!pages.length)closeMenu()
  stamp();buildRows()
 }
 function closeMenu(){
  if(!kind)return
  $(kind).ariaExpanded='false';kind=''
  $('catalog').hidden=true
  search.removeAttribute('aria-activedescendant')
 }
 function highlight(button){
  const prev=$('entries').querySelector('[aria-selected=true]')
  if(prev)prev.ariaSelected='false'
  if(button){
    button.ariaSelected='true'
    search.setAttribute('aria-activedescendant',button.id)
    button.scrollIntoView({block:'nearest'})
  }else search.removeAttribute('aria-activedescendant')
 }
 function renderMenu(){
  const q=search.value.trim().toLowerCase()
  const part=kind==='parts',rows=part?parts:chapters
  const box=$('entries'),items=[]
  const last=search.getAttribute('aria-activedescendant')
  rows.forEach((row,i)=>{
    const code=part?'P'+num(row.p):num(i+1)
    const t=clock(part?row.duration:row.at)
    if(q&&!(code+' '+row.title+' '+t).toLowerCase().includes(q))return
    const current=part?row.p===info.p:chapter===i
    const src=art(row.pic)
    const image=src?h('img',{src,alt:'',loading:'lazy',decoding:'async'}):null
    if(image)image.onerror=()=>image.remove()
    const index=current?h('small',{class:'sound','aria-hidden':'true'},h('i'),h('i'),h('i')):h('small',{},code)
    const b=h('button',{type:'button',id:kind+'-'+i,role:'option',tabindex:'-1',title:row.title,
      'aria-label':code+' '+row.title+' '+t,'aria-selected':'false','aria-current':String(current)},
      index,image,h('span',{},row.title),h('time',{},t))
    b.onclick=()=>choose(row);items.push(b)
  })
  box.replaceChildren(...items)
  $('noMatch').hidden=!!items.length
  const active=box.querySelector('[aria-current=true]')
  const target=items.find(el=>el.id===last)
  if(!q&&!target)box.scrollTop=active?active.offsetTop-box.clientHeight/2+active.offsetHeight/2:0
  highlight(target||(q?items[0]:null))
 }
 function openMenu(next){
  if(next===kind){closeMenu();return}
  if(next==='chapters'&&phase==='failed'){api.retry();return}
  if(kind)$(kind).ariaExpanded='false'
  kind=next
  search.value='';search.placeholder=kind==='parts'?'搜索分 P':'搜索章节'
  $(kind).ariaExpanded='true'
  $('catalog').hidden=false;renderMenu()
  search.focus({preventScroll:true})
 }
 $('parts').onclick=()=>openMenu('parts')
 $('chapters').onclick=()=>openMenu('chapters')
 $('dismiss').onclick=()=>{const origin=$(kind);closeMenu();origin.focus()}
 search.oninput=()=>{highlight(null);renderMenu()}
 const outside=e=>{if(kind&&!e.composedPath().includes($('picker')))closeMenu()}
 document.addEventListener('pointerdown',outside,true)
 cleanup.push(()=>document.removeEventListener('pointerdown',outside,true))
 function theme(day){
  if(day===light)return
  light=day;panel.classList.toggle('fv-light',day);background.paint(day,0);model?.lighting(day)
 }
 function show(next){
  if(next===view)return
  view=next;panel.hidden=!next;model?.freeze(!next)
  if(!next){closeMenu();return}
  syncTracks();buildRows();sync()
  prepareModel()
 }
 const seek=$('seek'),volume=$('volume'),wave=$('shape').getContext('2d'),meter=$('meter').getContext('2d')
 let lastIndex=-1,lastTheme=null
 function paint(part,bins){
  if(document.hidden)return
  const index=Math.round(part*108)
  if(index!==lastIndex||lastTheme!==light||bins){
   lastIndex=index;lastTheme=light
   wave.clearRect(0,0,1800,100)
   wave.beginPath()
   for(let i=0;i<108;i++){
    const h=bins?Math.max(9,(bins[i+1]||0)*.31):10
    wave.roundRect(i*16.66+3,50-h/2,9,h,4)
    if(i+1===index||i===107){
     wave.fillStyle=i<index?(light?'#823c24':'#ffd5aa'):(light?'#27383580':'#e4eff48a')
     wave.fill();wave.beginPath()
    }
   }
   meter.clearRect(0,0,112,48);meter.fillStyle=light?'#843918':'#ffd4a2'
   for(let i=0;i<14;i++){
    const h=bins?Math.max(5,(bins[i+1]||0)*.17):6
    meter.fillRect(i*8,(48-h)/2,4,h)
   }
  }
 }
 function sync(){
  const v=video()
  if(v&&v.duration!==lastDuration&&Number.isFinite(v.duration))stamp()
  if(v&&chapters.findLastIndex(c=>c.at<=v.currentTime&&v.currentTime<c.until)!==chapter)buildRows()
  if(!view)return
  if($('play').disabled===!!v)$('play').disabled=!v
  const active=!!v&&!v.paused
  if(active!==playing){playing=active;$('picker').toggleAttribute('data-playing',active);model?.sound(active)}
  if(!v)return
  const part=v.duration>0&&Number.isFinite(v.duration)?Math.max(0,Math.min(1,v.currentTime/v.duration)):0
  const muted=v.muted||!v.volume
  change($('play'),v.paused?'play':'pause',v.paused?'播放':'暂停')
  change($('mute'),muted?'mute':'sound',muted?'取消静音':'静音')
  const current=clock(v.currentTime),end=clock(v.duration)
  if($('time').textContent!==current)$('time').textContent=current
  if($('end').textContent!==end)$('end').textContent=end
  seek.disabled=!Number.isFinite(v.duration)
  seek.max=String(seek.disabled?1:v.duration)
  if(!seek.matches(':active'))seek.value=String(v.currentTime)
  seek.setAttribute('aria-valuetext',clock(v.currentTime)+' / '+clock(v.duration))
  $('needle').style.left=part*100+'%'
  $('repeat').ariaPressed=String(v.loop)
  volume.value=String(muted?0:v.volume);volume.style.setProperty('--v',volume.value*100+'%')
  if(v.paused||!api.spectrum())paint(part,null)
 }
 $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
 $('play').onclick=api.play;$('repeat').onclick=api.repeat
 $('mute').onclick=()=>{const v=video();if(!v)return;if(!v.volume){v.volume=.6;v.muted=false}else v.muted=!v.muted}
 volume.oninput=()=>{const v=video();if(v){v.volume=volume.valueAsNumber;v.muted=false}}
 seek.oninput=()=>api.seek(seek.valueAsNumber)
 seek.onpointermove=e=>{
  const rect=seek.getBoundingClientRect(),k=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width))
  $('bubble').hidden=$('previewTick').hidden=false
  $('previewTick').style.left=$('bubble').style.left=k*100+'%';const t=k*Number(seek.max)
  $('bubble').textContent=clock(t)+'  '+(chapters.findLast(c=>c.at<=t&&t<c.until)?.title||'')
 }
 seek.onpointerleave=seek.onpointercancel=()=>{$('bubble').hidden=$('previewTick').hidden=true}
 function keydown(e){
  if(!view||e.altKey||e.ctrlKey||e.metaKey)return false
  if(kind&&e.key==='Escape'){
    e.preventDefault();e.stopImmediatePropagation()
    const origin=$(kind);closeMenu();origin.focus();return true
  }
  const target=e.composedPath()[0]
  if(kind&&target===search&&!e.isComposing&&['ArrowDown','ArrowUp','Enter'].includes(e.key)){
   e.preventDefault();e.stopImmediatePropagation()
   const box=$('entries')
   const sel=box.querySelector('[aria-selected=true]')||box.querySelector('[aria-current=true]')
   if(e.key==='Enter')(sel||box.firstElementChild)?.click()
   else if(e.key==='ArrowDown')highlight(sel?.nextElementSibling||box.firstElementChild)
   else highlight(sel?.previousElementSibling||box.lastElementChild)
   return true
  }
  if(target.closest('input,details,select,.lv-tabs'))return false
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   const d=e.key==='ArrowRight'?1:-1
   if(records.length>1){if(!e.repeat)step(d)}
   else if(video())api.seek(video().currentTime+2*d)
  }else if(e.key==='Enter'&&target===$('room')){
   model?.flip()
  }else if(e.code==='Space'&&target.tagName!=='BUTTON'){if(!e.repeat)api.play()}
  else return false
  e.preventDefault();e.stopImmediatePropagation();return true
 }
 const notices=new MutationObserver(()=>{
  message.textContent=api.notice.textContent;clearTimeout(timer)
  timer=setTimeout(()=>message.textContent='',4500)
 })
 notices.observe(api.notice,{childList:true,subtree:true})
 cleanup.push(()=>notices.disconnect())
 return {show,theme,sync,syncTracks,keydown,dispose,directory,
  suspend(){show('');panel.remove();clearTimeout(timer);message.textContent=''},
  resume(){app.append(panel);return phase==='ready'},
  spectrum(bins){const v=video();if(view&&v?.duration)paint(v.currentTime/v.duration,bins)}}
}
