import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {formLibrary} from './form-case.js'
import {forms,slots} from './profiles.js'
import {finishes} from './finishes.js'
import {editions} from './editions.js'
import {dressing} from './bindings.js'
import cloud from './jewel.json'
import {paint} from './sleeve.js'
const pi=Math.PI,lim=(n,a,b)=>Math.max(a,Math.min(n,b)),unit=t=>lim(t,0,1)
import {optics} from './optics.js'
export function shelf(canvas,notify){
 const macro=canvas.hasAttribute('data-closeup')
 const study=macro&&canvas.hasAttribute('data-disc')
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
 renderer.toneMapping=T.NeutralToneMapping
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.1,150)
 let frame=0,frozen=false,disposed=false,n=0,compiling=false
 const glass=optics(scene,request),bindings=dressing(),bodies=formLibrary(glass,request)
 // Only newly encountered songs draw a jacket. Keep their look across artwork loads and seeks.
 const looks=new Map()
 const drawOne=pool=>pool[Math.floor(Math.random()*pool.length)]
 function assignLooks(songs){
  const visible=songs.map(s=>looks.get(s.key)).filter(Boolean)
  const modern=editions.length
  for(const song of songs){
   if(looks.has(song.key))continue
   const classic=song.offset!==0&&!visible.some(d=>d.id<modern)&&Math.random()<.23
   const ids=classic?editions.slice(1).map((_,i)=>i+1):forms.map((_,i)=>i+modern)
   const id=drawOne(ids.filter(id=>!visible.some(d=>d.id===id)))
   const look={id}
   if(!classic){
    look.material=drawOne(finishes.map((_,i)=>i).filter(m=>!visible.some(d=>d.material===m)))
    look.parts=slots.map(slot=>Math.floor(Math.random()*(slot.length-1)))
   }
   looks.set(song.key,look)
   visible.push(look)
  }
 }
 glass.lighting(false)
 const group=(parent,x=0,y=0,z=0)=>{const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o}
 const softShadow=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{amount:{value:.66}},
 vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 st;uniform float amount;void main(){float d=length(st-.5);gl_FragColor=vec4(.002,.006,.013,(1.-smoothstep(.21,.49,d))*amount);}'})
 const coverShadow=softShadow.clone()
 coverShadow.uniforms.amount.value=.18
 const flat=new T.PlaneGeometry()
 // Moulded stacking ring on the transparent underside, just inside the matrix band.
 const ring=new T.LatheGeometry([[.542,-.023],[.545,-.028],[.549,-.032],[.555,-.033],
  [.568,-.033],[.574,-.031],[.577,-.027],[.579,-.023]].map(([r,z])=>new T.Vector2(r,z)),160).rotateX(pi/2)
 const resin=new T.MeshPhysicalMaterial({color:0x9da6ab,roughness:.173,metalness:.58,clearcoat:.6})
 function shade(root,x,y,z,w,h){
  const o=new T.Mesh(flat,softShadow);root.add(o);o.position.set(x,y,z);o.scale.set(w,h,1);o.raycast=()=>{}
  o.renderOrder=-1;return o
 }
 const {pivots}=cloud
 let source=null,queued=[]
 const photos=new Map()
 const get=file=>chrome.runtime.getURL('pages/'+file)
 const mesh=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 const textures=new KTX2Loader().setTranscoderPath(get('')).setWorkerLimit(2).detectSupport(renderer)
 const layers=['normal','orm','base','detail']
 const pendingAssets=new Set()
 let failed=false
 function releasePendingAssets(){
  for(const release of pendingAssets)release()
  pendingAssets.clear()
 }
 function own(promise,release){
  return promise.then(value=>{
   if(disposed||failed)release(value)
   else pendingAssets.add(()=>release(value))
   return value
  })
 }
 function disposeModel({scene}){
  const geometries=new Set(),materials=new Set()
  scene.traverse(node=>{
   if(node.geometry)geometries.add(node.geometry)
   for(const material of [].concat(node.material||[]))materials.add(material)
  })
  for(const geometry of geometries)geometry.dispose()
  for(const material of materials)material.dispose()
 }
 const loads=[
  own(mesh.loadAsync(get('jewel.glb')),disposeModel),
  own(mesh.loadAsync(get('hardware.glb')),disposeModel),
  ...layers.map(f=>own(textures.loadAsync(get(f+'.ktx2')),texture=>texture.dispose()))
 ]
 Promise.all(loads).then(([gltf,fittings,...images])=>{
  if(disposed)return
  bodies.init(fittings.scene,Object.fromEntries(layers.map((key,i)=>[key,images[i]])))
  source=gltf.scene.children
  pendingAssets.clear()
  canvas.dataset.scans=images.slice(-2).map(t=>[t.image.width,t.image.height,t.colorSpace||'linear',t.mipmaps.length].join(':')).join('/')
  canvas.dataset.assets=[source.length,fittings.scene.children.length,images.length].join('/')
  for(const o of source){
   if(o.userData.part!=='tray'||!['recess','Graphite ABS','Graphite shadow','Mould ridges'].includes(o.userData.slot))continue
   const p=o.geometry.attributes.position,uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
   for(let j=0;j<p.count;j++)uv.setXY(j,.5+p.getX(j)/5.8,.5-p.getY(j)/5.8)
   o.geometry.setAttribute('uv',uv)
  }
  for(const o of source)o.material.dispose()
  if(queued.length)bind(queued)
  queued=[];photos.clear()

 }).catch(err=>{
  failed=true
  releasePendingAssets()
  if(!disposed){console.error(err);notify('unavailable')}
 })
 // Keep transcode workers alive until outstanding requests can finish and release their results.
 void Promise.allSettled(loads).then(()=>textures.dispose())
 const makeCase=i=>{
  const obj=group(scene),door=group(obj,...pivots.lid),disc=group(obj,...pivots.disc)
  const parents={tray:obj,lid:door,disc},inks=glass.prints(),targets=[]
  const shadow=shade(obj,0,-.85,-.54,10.4,7.7)
  const leafShadow=shade(obj,-3.65,-.8,-.47,8.2,8)
  leafShadow.material=coverShadow
  const discShadow=shade(obj,pivots.disc[0],0,-.017,6.3,6.3)
  for(const node of source){
   const {part,slot}=node.userData
   const mesh=new T.Mesh(node.geometry,glass.material(node,inks))
   parents[part].add(mesh)
   if(slot==='rails')mesh.renderOrder=2
   if(slot==='tabs')mesh.renderOrder=3
   if(slot==='clear'){
    const inner=new T.Mesh(node.geometry,inks.back)
    inner.renderOrder=mesh.renderOrder=5
    door.add(inner)
   }
   if(slot==='window'||slot==='walls'||slot==='cd'||slot==='Reflective lacquer'){
    targets.push(mesh)
    if(slot==='window')mesh.renderOrder=1
   }
  }
  obj.userData.index=i
  disc.add(new T.Mesh(ring,resin))
  const item={obj,disc,door,shadow,discShadow,inks,targets,leafShadow}
  item.binding=bindings.bind(item)
  item.form=bodies.bind(item)
  return item
 }
 const cases=[]
 let hover=-1,pick=-1,distance=26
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
  distance=ease(distance,study?Math.max(11.9,12.3/camera.aspect):d,10)
  camera.position.z=distance;camera.updateMatrixWorld()
  const spinning=playing&&!reduced.matches&&progress>1.75&&goal===2
  spinSpeed=ease(spinSpeed,spinning?1:0,spinning?4:3.2)
  if(!spinning&&spinSpeed<.009)spinSpeed=0
  if(spinSpeed>0){roll-=dt*spinSpeed*.59;dirty=true}
  if(!spinning&&progress<1.75)roll=ease(roll,Math.round(roll/(2*pi))*2*pi,9)
  for(let i=0;i<n;i++){
   const item=cases[i]
   const {obj,disc,door,shadow,discShadow}=item
   const active=pick===i,dist=item.song.offset,abs=Math.abs(dist)
   const sign=Math.sign(dist),chosen=i===hover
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
    if(!reduced.matches&&playing){y+=Math.sin(ms*.00088+dist*1.6)*.092;dirty=true}
    rx=.075*sign;ry=-sign*(chosen ? 0.18 : 0.36);rz=sign*(far ? 0.19 : 0.09)
    scale=Math.min(1,span/31)*(far ? 0.74 : chosen ? 0.93 : 0.84)
   }
   if(active){
    door.position.x=pivots.lid[0]-(item.slide?5.5*hinge:0)
    door.position.z=pivots.lid[2]+(item.slide ? 0.085*smooth(hinge*5) : 0)
    door.rotation.y=item.slide?0:-158*pi/180*hinge
    disc.position.set(pivots.disc[0]+4.95*travel,.39*travel,pivots.disc[2]+.56*rise+2.51*travel)
    disc.rotation.y=ease(disc.rotation.y,travel*.105+smooth((progress-1.78)/.22)*faceTurn,drag?21:8)
    disc.rotation.x=-travel*.18
    disc.rotation.z=roll
    discShadow.position.x=disc.position.x-.48*travel;discShadow.position.y=-.23*rise
    discShadow.visible=rise>0
   }else{
    disc.position.set(...pivots.disc);disc.rotation.set(0,0,0)
    door.position.set(...pivots.lid);door.rotation.y=0;discShadow.visible=false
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
    obj.position.lerp(vec,1-Math.exp(-dt*9));obj.quaternion.slerp(q,1-Math.exp(-dt*9));dirty=true
   }else{obj.position.copy(vec);obj.quaternion.copy(q)}
   obj.scale.setScalar(ease(obj.scale.x,scale))
   obj.visible=true
  }
  if(!started){
   compiling=true
   renderer.compileAsync(scene,camera).then(()=>{
    if(disposed)return
    compiling=false
    if(frozen||document.hidden)return
    renderer.render(scene,camera)
    canvas.dataset.model=cloud.model
    started=true;notify('ready');request()
   }).catch(()=>{if(!disposed)notify('unavailable')})
   return
  }
  renderer.render(scene,camera)
  started=true
  if(!instant&&dirty){
   if(delta>26&&delta<130)slow++;else slow=Math.max(0,slow-1)
   fast=delta<19?fast+1:0
   if(slow>=24&&ratio>.8){ratio=.8;resize();slow=fast=0}
   if(fast>100&&ratio<1){ratio=1;resize();slow=fast=0}
   request()
  }else if(ratio<1){ratio=1;slow=fast=0;resize()}
 }
 function request(){if(!disposed&&n&&!compiling&&!frame&&!document.hidden&&!frozen)frame=requestAnimationFrame(draw)}
 function bind(songs){
  if(!source){queued=songs;return}
  assignLooks(songs)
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
    const changed=item.song?.signature!==song.signature
    item.song=song
    if(changed)cover(i,song,photos.get(song.signature))
  })
  canvas.dataset.design=JSON.stringify(chosen.map(c=>c.style>=17?[c.style,c.finish,...c.parts]:[c.style]))
  if(songs[pick].key!==previous){
    if(started)progress=1.18
    roll=0;intent(macro&&!study?0:2)
    if(study)faceTurn=pi
  }
  request()
 }
 function cover(i,song,img){
  if(!source){if(img&&queued.some(s=>s.signature===song.signature))photos.set(song.signature,img);return}
  const item=cases[i]
  if(img&&item.song?.signature!==song.signature)return
  const look=looks.get(song.key)
  const newImage=item.designKey===song.signature&&item.style===look.id
  item.designKey=song.signature
  const art=paint(song,i,img,newImage)
  for(const [slot,canvas] of Object.entries(art)){
    if(look.id>=5&&look.id<=8&&(slot==='clear'||slot==='back'))continue
    const m=item.inks[slot]
    m.map?.dispose()
    const map=new T.CanvasTexture(canvas)
    map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
    if(slot==='back'){map.repeat.x=-1;map.offset.x=1}
    m.map=map
    if(slot==='back'||slot==='clear')m.emissiveMap=map
  }
  if(!newImage)fitCover(item,look)
  else item.form.refreshCover()
  request()
 }
 function fitCover(item,{id,material,parts}){
  const custom=id>=17
  item.binding.fit(custom?0:id,item.song)
  item.form.fit(id,item.song,material,parts)
  // The hinge and modular trims are attached during binding, after GLB assembly.
  if(study)for(const child of item.obj.children)child.visible=child===item.disc
  if(custom)item.style=id
 }
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const viewport=window.innerHeight
  camera.setViewOffset(w,viewport,0,(macro?0:viewport*.045)+canvas.offsetTop,w,h)
  const scale=Math.min(Math.max(1.25,devicePixelRatio),3840/w,Math.sqrt(6600000/(w*h)),2)*ratio
  if(w!==bufferW||h!==bufferH||scale!==bufferScale){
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
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0}else request()},{signal:events.signal})
 reduced.addEventListener('change',()=>{mouse.set(0,0);request()},{signal:events.signal})
 resize()
 return {bind,flip,eject,cover,reverse,
  dispose(){
   if(disposed)return
   disposed=true;releasePendingAssets();cancelAnimationFrame(hoverFrame);cancelAnimationFrame(frame);observer.disconnect();events.abort()
   canvas.onpointerdown=canvas.onpointerup=canvas.onpointermove=canvas.onpointercancel=canvas.onpointerleave=canvas.onwheel=null
   photos.clear()
   for(const o of source||[])o.geometry.dispose()
   for(const item of cases)for(const m of Object.values(item.inks)){m.map?.dispose();m.dispose()}
   for(const item of cases){item.binding.dispose();item.form.dispose()}
   bodies.dispose()
   bindings.dispose()
   ring.dispose();resin.dispose()
   flat.dispose();softShadow.dispose();coverShadow.dispose();glass.dispose()
   renderer.dispose();renderer.forceContextLoss()
  },

  lighting(day){
   softShadow.uniforms.amount.value=day ? 0.29 : 0.66
   coverShadow.uniforms.amount.value=day ? 0.105 : 0.18
   glass.lighting(day)
  },
  sound(i){if(playing!==i){playing=i;request()}},freeze(on){frozen=on;if(on){cancelAnimationFrame(frame);frame=0;drag=null;mouse.set(0,0);setHover(-1)}else{resize();request()}}}
}
