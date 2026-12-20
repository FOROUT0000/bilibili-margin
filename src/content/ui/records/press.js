import * as T from 'three'

import {stock} from './press-stock.js'
import {book,lightBox} from './press-surfaces.js'
import {print} from './press-print.js'
import {stills} from './press-cache.js'
const pi=Math.PI,lim=(n,a,b)=>Math.max(a,Math.min(n,b)),unit=t=>lim(t,0,1)
export function shelf(canvas,notify,assign){
 const macro=canvas.hasAttribute('data-closeup')
 const study=macro&&canvas.hasAttribute('data-disc')
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
 renderer.toneMapping=T.NeutralToneMapping
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,2.5,3750)
 let frame=0,frozen=false,disposed=false,n=0,compiling=false
 // The moving scene keeps the existing layout coordinates. Lighting is calibrated in mm.
 scene.scale.setScalar(25)
 const shop=stock(renderer),cache=stills(renderer,scene,camera)
 let source,lights,day=false,exposure=0,ready=false,batch=null,refresh=0,queued=[]
 const photos=new Map()
 function unavailable(err){
  if(disposed)return
  if(err)console.warn('[映间唱片馆]',err.message)
  notify('unavailable')
 }
 shop.ready.then(root=>{
  if(disposed)return
  source=root;lights=lightBox(scene,shop.maps.room)
  const jackets=new Set(root.getObjectByName('Cover').children.filter(m=>m.userData.slot==='jacket').map(m=>m.userData.part))
  if(jackets.size!==18)throw Error('Incomplete jacket set')
  canvas.dataset.assets=[jackets.size,root.getObjectsByProperty('isMesh',true).length,Object.keys(shop.maps).length].join('/')
 }).catch(unavailable)
 const group=(parent,x=0,y=0,z=0)=>{const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o}
 const softShadow=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{amount:{value:.66}},
 vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 st;uniform float amount;void main(){float d=length(st-.5);gl_FragColor=vec4(.002,.006,.013,(1.-smoothstep(.21,.49,d))*amount);}'})
 const coverShadow=softShadow.clone()
 coverShadow.uniforms.amount.value=.18
 const flat=new T.PlaneGeometry()
 function shade(root,x,y,z,w,h){
  const o=new T.Mesh(flat,softShadow);root.add(o);o.position.set(x,y,z);o.scale.set(w,h,1);o.raycast=()=>{}
  o.renderOrder=-1;return o
 }
 const makeCase=i=>{
  const obj=group(scene),folio=source.clone()
  obj.add(folio);obj.userData.index=i
  const door=folio.getObjectByName('Cover'),disc=folio.getObjectByName('Record')
  const springs=folio.getObjectByName('Springs'),plunger=folio.getObjectByName('Deck').children.filter(o=>o.name.startsWith('Release_'))
  const original=disc.position.clone()
  const targets=[door.getObjectByName('Cover_Lens'),folio.getObjectByName('Deck_Abs'),disc.getObjectByName('Record_Poly'),disc.getObjectByName('Record_Artwork')]
  const shadow=shade(obj,0,-.85,-.54,10.4,7.7)
  const leafShadow=shade(obj,-3.65,-.8,-.47,8.2,8)
  leafShadow.material=coverShadow
  const discShadow=shade(obj,original.x*.04,0,.14,6.3,6.3)
  return {obj,folio,door,disc,original,plunger,springs,shadow,leafShadow,discShadow,targets,ink:book(folio,shop.maps)}
 }
 const cases=[]
 let hover=-1,pick=-1,incoming=-1,distance=26
 let progress=0,goal=0,turn=0,tilt=0,faceTurn=0,roll=0
 let playing=false,spinSpeed=0,drag,last=0,started=false
 const point=new T.Vector2(),ray=new T.Raycaster(),reduced=matchMedia('(prefers-reduced-motion:reduce)')
 const px=new T.Vector2()
 const vec=new T.Vector3(),q=new T.Quaternion(),rot=new T.Euler(),mouse=new T.Vector2()
 const smooth=x=>{x=unit(x);return x*x*(3-2*x)}
 let ratio=1,slow=0,fast=0,bufferW=0,bufferH=0,bufferScale=0
 function draw(ms){
  frame=0
  const delta=ms-last,dt=lim(delta*.001,.001,.08);last=ms
  if(disposed||frozen||document.hidden||!n)return
  let stable=true
  const before=progress
  const instant=!started||reduced.matches
  let dirty=false
  function ease(a,b,speed=9){
   if(instant||Math.abs(a-b)<.00035)return b
   dirty=true;return a+(b-a)*(1-Math.exp(-speed*dt))
  }
  // One reversible timeline. Slide only after the lid clears the spindle.
  if(instant)progress=goal
  else if(progress>goal&&Math.abs(cases[pick]?.disc.rotation.y||0)>.2){dirty=true}
  else if(progress!==goal){
   const dir=Math.sign(goal-progress)
   const lifting=progress>1||progress===1&&dir>0
   progress+=dir*Math.min(Math.abs(goal-progress),dt/(lifting?1.09:.83))
   dirty=true
  }
  const hinge=smooth(progress),rise=smooth((progress-1)*3.25),travel=smooth((progress-1.21)/.79)
  px.x=ease(px.x,mouse.x,5);px.y=ease(px.y,mouse.y,5)
  if(!drag&&pick>=0){
   turn=ease(turn,Math.round(turn/(pi*2))*pi*2,5.6)
   tilt=ease(tilt,0,5.6)
  }
  const d=macro?Math.max(12.9+hinge*3.6,(13.2+hinge*12)/camera.aspect):Math.max((n>1?36:32)+Math.min(6,5*Math.abs(Math.sin(turn))+3*Math.abs(tilt)),(n>1?55:41)/camera.aspect)
  const newDistance=study?Math.max(11.9,12.3/camera.aspect):d
  distance=ease(distance,newDistance,10)
  camera.position.z=distance*25;camera.updateMatrixWorld()
  const motion=drag||Math.abs(mouse.x-px.x)+Math.abs(mouse.y-px.y)>.03||progress!==before||Math.abs(turn%(2*pi))>.01
  exposure=reduced.matches?0:ease(exposure,motion?1:0,motion?22:8)
  stable=distance===newDistance
  const yaw=px.x*.18
  lights(yaw,day)
  const spinning=playing&&!reduced.matches&&progress>1.75&&goal===2
  spinSpeed=ease(spinSpeed,spinning?1:0,spinning?4:3.2)
  if(!spinning&&spinSpeed<.009)spinSpeed=0
  if(spinSpeed>0){roll-=dt*spinSpeed*.59;dirty=true}
  if(!spinning&&progress<1.75)roll=ease(roll,Math.round(roll/(2*pi))*2*pi,9)
  for(let i=0;i<n;i++){
   const item=cases[i]
   const {obj,disc,door,shadow,discShadow}=item
   const active=pick===i,dist=item.song.offset,abs=Math.abs(dist)
   const sign=Math.sign(dist),lift=i===incoming&&!instant,chosen=i===hover||lift
   let x=0,y=0,z=0,rx=0,ry=0,rz=0,scale=1
   if(active){
    x=hinge*(macro?2.48:1.55-1.95*travel)
    y=.04
    rx=.126+tilt+px.y*.055
    ry=-.24+hinge*.184+turn+px.x*.067
    rz=-.068-hinge*.014+px.x*.026
    scale=1.023
   }else{
    const far=abs>1
    z=far?-5:-2
    const span=(distance-z)*.55465*camera.aspect
    x=sign*Math.min(span*(far ? 0.426 : 0.326),far?17:12.4)
    y=(far?-.63:.34)*sign+(chosen ? 0.35 : 0)
    if(lift){x*=.9;y+=.35;z+=.75}
    if(!reduced.matches&&playing){y+=Math.sin(ms*.00088+dist*1.6)*.092;dirty=true}
    rx=.075*sign;ry=-sign*(chosen ? 0.18 : 0.36);rz=sign*(far ? 0.19 : 0.09)
    scale=Math.min(1,span/31)*(far ? 0.74 : chosen ? 0.93 : 0.84)
   }
   if(active){
    const press=smooth((progress-1)*9.5)*(1-smooth((progress-1.21)/.14))
    if(item.springs){
     item.springs.scale.x=item.springs.scale.y=1-.055*press
     item.springs.position.x=6.4*(1-item.springs.scale.x)
    }
    for(const part of item.plunger)part.position.z=-.56*press
    door.rotation.y=-146*pi/180*hinge
    disc.rotation.y=ease(disc.rotation.y,-travel*.07+smooth((progress-1.78)/.22)*faceTurn,drag?21:8)
    disc.rotation.x=-travel*.14
    disc.rotation.z=roll
    disc.position.copy(item.original)
    disc.position.x+=114*travel;disc.position.y+=3*travel
    disc.position.z+=13*rise+14*travel+48*Math.abs(Math.sin(disc.rotation.y+.07*travel))
    discShadow.position.x=disc.position.x*.04-.48*travel;discShadow.position.y=-.23*rise
    discShadow.visible=rise>0
   }else{
    disc.position.copy(item.original);disc.rotation.set(0,0,0)
    door.rotation.y=0;discShadow.visible=false
    if(item.springs){item.springs.scale.x=item.springs.scale.y=1;item.springs.position.x=0}
    for(const part of item.plunger)part.position.z=0
   }
   shadow.visible=Math.abs(Math.sin(ry))<.86
   item.leafShadow.visible=active&&hinge>.67&&shadow.visible
   if(study){
    shadow.visible=discShadow.visible=item.leafShadow.visible=false
    x=y=0
    rx=tilt+px.y*.25;ry=turn+px.x*.31
    disc.position.set(0,0,0)
    disc.rotation.x=0
   }
   vec.set(x,y,z);q.setFromEuler(rot.set(rx,ry,rz,'YXZ'))
   if(!instant&&(obj.position.distanceToSquared(vec)>.00005||obj.quaternion.angleTo(q)>.001)){
    if(!active&&(Math.abs(obj.position.x-x)>.004||Math.abs(obj.position.z-z)>.004))stable=false
    obj.position.lerp(vec,1-Math.exp(-dt*9));obj.quaternion.slerp(q,1-Math.exp(-dt*9));dirty=true
   }else{obj.position.copy(vec);obj.quaternion.copy(q)}
   obj.scale.setScalar(ease(obj.scale.x,scale))
   if(!active){
    const resting=Math.min(1,(distance-z)*.55465*camera.aspect/31)*(abs>1 ? 0.74 : 0.84)
    item.lean=chosen||Math.abs(obj.scale.x-resting)>.002||obj.quaternion.angleTo(q)>.002
    if(item.lean)stable=false
   }
   obj.visible=true
   item.ink.turn(yaw,active?hinge:0,active?travel:0,active?rise:0,active?exposure:0)
  }
  if(!started){
   compiling=true
   renderer.compileAsync(scene,camera).then(()=>{
    if(disposed)return
    compiling=false;started=true;request()
   }).catch(unavailable)
   return
  }
  cache.render(cases.slice(0,n),hover===pick?-1:hover,stable&&ready&&!batch)
  if(!ready){
   ready=true
   canvas.dataset.model='press-18'
   notify('ready')
   if(!dirty)request()
  }
  if(!instant&&dirty){
   if(delta>26&&delta<130)slow++;else slow=Math.max(0,slow-1)
   fast=delta<19?fast+1:0
   if(slow>=24&&ratio>.8){ratio=.8;resize();slow=fast=0}
   if(fast>100&&ratio<1){ratio=1;resize();slow=fast=0}
   request()
  }else if(ratio<1){ratio=1;slow=fast=0;resize()}
 }
 function request(){if(!disposed&&n&&!compiling&&!frame&&!document.hidden&&!frozen)frame=requestAnimationFrame(draw)}
 let lastBind=-Infinity
 function bind(songs){
  queued=songs
  for(const key of photos.keys())if(!songs.some(row=>row.signature===key))photos.delete(key)
  cancelBatch()
  incoming=-1
  if(!songs.length){n=0;cache.reset();return}
  const now=performance.now(),burst=ready&&now-lastBind<170
  lastBind=now
  // Use the neighbour's current print until the full interior and disc are ready.
  if(ready&&!burst&&!macro&&!reduced.matches){
   const key=songs.find(s=>!s.offset)?.key
   incoming=cases.findIndex((item,i)=>i<n&&i!==pick&&item.song?.key===key)
   if(incoming>=0)request()
  }
  if(burst)refresh=setTimeout(stage,105)
  else stage()
 }
 function cancelBatch(){
  clearTimeout(refresh);refresh=0
  if(!batch)return
  for(const ink of batch)ink?.dispose()
  batch=null
 }
 function stage(){
  refresh=0
  if(disposed||frozen||document.hidden||!queued.length||batch)return
  const songs=queued,kits=assign(songs)
  const pending=songs.map((song,i)=>{
   const img=photos.get(song.signature)
   if(cases.some(c=>c.song?.signature===song.signature&&!!c.song.offset===!!song.offset&&c.photo===img))return null
   return print(shop,kits[i],song,()=>photos.get(song.signature))
  })
  if(pending.every(p=>!p)&&n===songs.length&&songs.every((s,i)=>cases[i].song?.key===s.key&&cases[i].song.offset===s.offset))return
  batch=pending
  Promise.all([shop.ready,...pending.map(p=>p?.ready)]).then(([, ...plates])=>{
    if(disposed||batch!==pending)return
    apply(songs,kits,plates,pending)
    batch=null
    if(songs.some((s,i)=>photos.get(s.signature)!==cases[i].photo))stage()
  }).catch(e=>{if(!disposed&&batch===pending)unavailable(e)})
 }
 function cover(_i,song,img){
  if(!img||!queued.some(s=>s.signature===song.signature))return
  photos.set(song.signature,img)
  if(!batch&&!refresh)refresh=setTimeout(stage,16)
 }
 function apply(songs,kits,plates,pending){
  incoming=-1
  cache.reset()
  const previous=cases[pick]?.song?.key
  n=songs.length
  for(let i=cases.length;i<n;i++)cases.push(makeCase(i))
  const pool=cases.slice()
  const chosen=songs.map(song=>{
   const i=pool.findIndex(c=>c.song?.key===song.key)
   return i<0?null:pool.splice(i,1)[0]
  })
  for(let i=0;i<n;i++)if(!chosen[i])chosen[i]=pool.shift()
  cases.splice(0,cases.length,...chosen,...pool)
  for(const item of pool)item.obj.visible=false
  pick=songs.findIndex(song=>!song.offset)
  hover=-1;drag=null;canvas.style.cursor='grab'
  songs.forEach((song,i)=>{
    const item=cases[i]
    item.obj.userData.index=i
    if(started&&song.offset&&item.song?.key!==song.key){
      item.obj.position.set(Math.sign(song.offset)*19,0,-7)
      item.obj.scale.setScalar(.1)
    }
    item.song=song
    if(pending[i]){
     item.ink.mount(kits[i],plates[i])
     item.print?.dispose()
     item.print=pending[i]
     item.photo=plates[i].sourceImage
     if(study)for(const child of item.folio.children)child.visible=child===item.disc
    }
  })
  for(const item of pool){item.print?.dispose();item.print=item.song=item.photo=null}
  canvas.dataset.design=JSON.stringify(kits.map(k=>[k.jacket,k.rim,k.rail,k.catch]))
  if(songs[pick].key!==previous){
    if(started)progress=1.18
    roll=0;intent(macro&&!study?0:2)
    if(study)faceTurn=pi
  }
  request()
 }
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const viewport=window.innerHeight
  camera.setViewOffset(w,viewport,0,(macro?0:viewport*.045)+canvas.offsetTop,w,h)
  const scale=Math.min(Math.max(1.25,devicePixelRatio),3840/w,Math.sqrt(6600000/(w*h)),2)*ratio
  if(w!==bufferW||h!==bufferH||scale!==bufferScale){
   cache.reset()
   renderer.setDrawingBufferSize(w,h,scale)
   bufferW=w;bufferH=h;bufferScale=scale
  }
  request()
 }
 function hit(e){
  if(!started)return {i:-1}
  const b=canvas.getBoundingClientRect()
  point.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2)
  ray.setFromCamera(point,camera)
  const options=cases.slice(0,n).filter(x=>x.obj.visible).flatMap(x=>x.targets.filter(o=>o.visible&&o.parent.visible&&(!study||o.parent===x.disc)))
  const o=ray.intersectObjects(options,false)[0]?.object
  if(!o)return {i:-1}
  let parent=o;while(parent.parent!==scene)parent=parent.parent
  const i=parent.userData.index
  return {i,disc:o.parent===cases[i].disc}
 }
 function setHover(i){
  if(i===hover)return
  hover=i;canvas.style.cursor=i>=0?'pointer':'grab'
  notify('hover',i>=0&&i!==pick?cases[i].song:null)
  request()
 }
 function intent(next){
  goal=next;turn=tilt=faceTurn=0
  notify('open',goal>0);notify('out',goal===2)
  request()
 }
 function eject(){intent(goal===2?1:2)}
 function flip(){intent(goal===2?1:goal?0:1)}
 function reverse(){
  if(goal!==2)return
  faceTurn=faceTurn===0?pi:0;request()
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0)return
  canvas.setPointerCapture(e.pointerId)
  const item=hit(e)
  drag={x:e.clientX,y:e.clientY,h:item.i,onDisc:item.disc&&progress>1.90,a:turn,b:tilt,
   base:faceTurn,at:e.timeStamp,moved:false}
 }
 let hoverFrame=0,hoverPoint
 canvas.onpointermove=e=>{
  if(drag){
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y
   if(Math.hypot(dx,dy)<5&&!drag.moved)return
   drag.moved=true
   if(drag.h!==pick)return
   if(drag.onDisc){faceTurn=drag.base+dx*.014;if(study)tilt=lim(drag.b+dy*.005,-.83,.83)}
   else{turn=drag.a+dx*.007;tilt=lim(drag.b+dy*.004,-.72,.72)}
   request()
  }else{
   hoverPoint=e
   if(!hoverFrame)hoverFrame=requestAnimationFrame(()=>{hoverFrame=0;if(!drag&&!frozen)setHover(hit(hoverPoint).i)})
   if(reduced.matches)return
   mouse.set(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1);request()
  }
 }
 canvas.onpointerleave=()=>{cancelAnimationFrame(hoverFrame);hoverFrame=0;if(!drag){mouse.set(0,0);setHover(-1);request()}}
 canvas.onpointerup=e=>{
  if(!drag)return
  const d=drag;drag=null
  if(d.moved){
   if(d.h!==pick&&Math.abs(e.clientX-d.x)>60)notify('step',Math.sign(d.x-e.clientX))
   else if(d.onDisc)faceTurn=Math.abs(Math.round(faceTurn/pi)%2)*pi
  }else if(pick>=0&&d.h===pick){
   if(d.onDisc)reverse();else flip()
  }else if(d.h!==-1)notify('select',cases[d.h].song)
  request()
 }
 canvas.onpointercancel=()=>{drag=null;faceTurn=0;request()}
 const events=new AbortController()
 const observer=new ResizeObserver(resize);observer.observe(canvas)
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();unavailable()},{signal:events.signal})
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){cancelAnimationFrame(frame);frame=0;cache.reset();cancelBatch()}
  else{stage();request()}
 },{signal:events.signal})
 reduced.addEventListener('change',()=>{mouse.set(0,0);request()},{signal:events.signal})
 resize()
 return {bind,flip,eject,cover,reverse,
  dispose(){
   if(disposed)return
   disposed=true;cancelAnimationFrame(hoverFrame);cancelAnimationFrame(frame);observer.disconnect();events.abort()
   canvas.onpointerdown=canvas.onpointerup=canvas.onpointermove=canvas.onpointercancel=canvas.onpointerleave=canvas.onwheel=null
   cancelBatch();cache.dispose()
   for(const item of cases){item.print?.dispose();item.ink.dispose()}
   photos.clear();queued=[];shop.dispose()
   flat.dispose();softShadow.dispose();coverShadow.dispose()
   renderer.dispose()
   if(!renderer.getContext().isContextLost())renderer.forceContextLoss()
  },
  lighting(value){
   day=value
   softShadow.uniforms.amount.value=day ? 0.29 : 0.66
   coverShadow.uniforms.amount.value=day ? 0.105 : 0.18
   cache.reset();request()
  },
  sound(value){if(playing!==value){playing=value;request()}},
  freeze(on){
   frozen=on
   if(on){cancelAnimationFrame(frame);frame=0;drag=null;mouse.set(0,0);setHover(-1);cache.reset();cancelBatch()}
   else{resize();stage();request()}
  }
 }
}
