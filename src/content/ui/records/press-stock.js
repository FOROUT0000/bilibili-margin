import * as T from 'three'

import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'


const get=file=>chrome.runtime.getURL('pages/press-'+file)
// Filtered once from the actual booth using Three r187. Six faces, roughness levels 0..5.
async function booth(){
 const response=await fetch(get('light.bin'))
 if(!response.ok)throw Error('Missing booth')
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
 const data=new Uint16Array(await new Response(stream).arrayBuffer())
 if(data.byteLength!==4193280)throw Error('Incomplete booth')
 for(let i=4;i<data.length;i++)data[i]+=data[i-4]
 let offset=0
 const faces=Array.from({length:6},()=>({
  width:256,height:256,
  mipmaps:[256,128,64,32,16,8].map(width=>{
   const start=offset
   offset+=width*width*4
   return {width,height:width,data:data.subarray(start,offset)}
  })
 }))
 const map=new T.CompressedCubeTexture(faces,T.RGBAFormat,T.HalfFloatType)
 map.isPMREMTexture=true
 map.minFilter=T.LinearMipmapLinearFilter
 map.colorSpace=T.LinearSRGBColorSpace;map.needsUpdate=true
 return map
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
// The shelf owns the mould and surface scans. A page owns only its visible print plates.
export function stock(renderer){

 const loader=new T.TextureLoader(),maps={},files=new Map(),cleanup=new Set()
 let ended=false
 function own(task,release){
  return task.then(value=>{
   if(ended)release(value)
   else cleanup.add(()=>release(value))
   return value
  })
 }
 function tune(t,colour,repeat=false){
  t.flipY=false
  t.colorSpace=colour?T.SRGBColorSpace:T.NoColorSpace
  if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
  t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
  t.needsUpdate=true
  return t
 }
 function sheet(file){
  let entry=files.get(file)
  if(!entry){
   entry={refs:0}
   files.set(file,entry)
   entry.task=loader.loadAsync(get(file+'.webp')).then(t=>{
    if(ended||!entry.refs)t.dispose()
    else entry.tex=tune(t,!/-(fx|rail)$/.test(file))
    return entry.tex
   })
  }
  entry.refs++
  return entry.task
 }
 function release(file){
  const entry=files.get(file)
  if(entry&&!--entry.refs){
   files.delete(file);entry.tex?.dispose()
  }
 }
 const black=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1)
 black.needsUpdate=true
 const mould=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 const rail=loader.loadAsync(get('rail-normal.png'))
 const ready=Promise.all([
  own(mould.loadAsync(get('shelf.glb')),disposeModel),
  own(booth(),t=>t.dispose()).then(t=>maps.room=t),
  own(rail,t=>t.dispose()).then(t=>maps['rail-normal']=tune(t,false)),
  ...['die-light','bed-ao','alloy','tray','paper','data','obi'].map(async id=>{
    const color=id==='data'||id==='obi'
    const t=await own(loader.loadAsync(get(id+(color?'.webp':'.png'))),t=>t.dispose())
    maps[id]=tune(t,color,['tray','paper','alloy'].includes(id))
  })
 ]).then(([gltf])=>{
   if(ended)return
   const root=gltf.scene.getObjectByName('Folio')
   root.quaternion.identity();root.scale.setScalar(.04)
   return root
 })
 return {sheet,release,black,maps,ready,dispose(){
   if(ended)return
   ended=true;black.dispose()
   for(const entry of files.values())entry.tex?.dispose()
   files.clear()
   for(const fn of cleanup)fn()
   cleanup.clear()
 }}
}
