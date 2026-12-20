import * as T from 'three'

// Left, top, width, and optional rotation in the 120 mm artwork. Keep the label on solid stock.
const placements=[
 [[35,1,49],[32,1,55]],[[20,11,58],[22,9,58]],[[34,3,45],[31,2,49]],
 [[62,22,46],[34,17,57]],[[41,2,50],[37,88,68]],[[14,86,58],[24,78,70]],
 [[31,2,56],[23,2,57]],[[30,112,50],[33,112,55]],[[27,93,61],[73,14,52,90]],
 [[54,3,49],[26,4,51]],[[27,2,49],[30,2,55]],[[39,28,46],[68,87,45]],
 [[28,91,63],[27,92,60]],[[17,23,68],[19,23,59]],[[22,91,47],[18,83,68]],
 [[38,3,51],[42,3,54]],[[23,70,55,-90],[87,99,60,-90]],[[16,12,57],[8,81,53]]
]
function graphic(size){
 const c=document.createElement('canvas')
 c.width=c.height=size
 return c.getContext('2d',{alpha:false})
}
function measure(c,text,width){
 let original=String(text||'').trim()
 if(c.measureText(original).width<=width)return original
 const runes=Array.from(original.slice(0,100))
 while(runes.length&&c.measureText(runes.join('')+'…').width>width)runes.pop()
 return runes.join('')+'…'
}
function label(song,image,coords,dark){
 const c=graphic(image.width),k=image.width/120
 c.drawImage(image,0,0)
 c.scale(k,k)
 const [x,y,w,deg=0]=coords
 c.translate(x,y);c.rotate(deg*Math.PI/180)
 const fg=dark?'#f9edd4':'#1a2227'
 c.fillStyle=dark?'#122230f7':'#fff3dafa'
 c.fillRect(0,0,w,7.3)
 c.fillStyle=dark?'#ef915b':'#bb3423'
 c.fillRect(.74,1.03,.67,5.27)
 c.font='bold 3.32px monospace'
 c.fillStyle=fg
 const id=String(song.number)
 const left=Math.min(16,5+c.measureText(id).width)
 c.fillText(id,2.75,4.89,left-4.1)
 c.font='bold 3.9px "Microsoft YaHei",sans-serif'
 c.fillText(measure(c,song.title,w-left-1.4),left,5)
 return c.canvas
}
function record(song,image,art){
 const c=graphic(art.width)
 c.drawImage(art,0,0)
 c.scale(art.width/120,art.height/120)
 if(image?.naturalWidth&&image.naturalHeight){
  const s=Math.min(image.naturalWidth,image.naturalHeight)
  c.save();c.beginPath();c.arc(60,60,49.5,0,Math.PI*2);c.clip()
  c.drawImage(image,(image.naturalWidth-s)/2,(image.naturalHeight-s)/2,s,s,10.5,10.5,99,99)
  c.restore()
  c.strokeStyle='#ffedbe';c.lineWidth=.3
  c.beginPath();c.arc(60,60,49.5,0,Math.PI*2);c.stroke()
 }
 // Mark the original cover only on its matrix band so a die cut never shows two title strips.
 if(image){
  c.translate(60,60)
  c.fillStyle='#0e1a21';c.beginPath();c.arc(0,0,18,0,2*Math.PI);c.fill()
  c.strokeStyle='#eadfbd';c.lineWidth=.14;c.beginPath();c.arc(0,0,17.75,0,2*Math.PI);c.stroke()
  c.font='bold 1.97px "Microsoft YaHei",sans-serif'
  const text=Array.from(measure(c,'MARGIN  /  '+song.number+'   '+song.title,62))
  const step=ch=>(c.measureText(ch).width+.2)/16
  c.rotate(-text.reduce((sum,ch)=>sum+step(ch),0)/2)
  c.fillStyle='#ffefda';c.textAlign='center'
  for(const ch of text){const half=step(ch)/2;c.rotate(half);c.fillText(ch,0,-15.25);c.rotate(half)}
 }
 return c.canvas
}
export function print(shop,kit,song,photo){
 const j=kit.jacket,id=j%6,full=!song.offset
 const list={face:j+(full?'-face':'-small'),disc:id+(full?'-disc':'-disc-small')}
 if(full)Object.assign(list,{inner:j+'-inner',back:id+'-back',rail:id+'-rail',
   'face-finish':j+'-face-fx','inner-finish':j+'-inner-fx','disc-finish':id+'-disc-fx'})
 const used=new Set()
 const maps={}
 const apply=fn=>{
  const tex=new T.CanvasTexture(fn)
  tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=full?4:2
  used.add(tex)
  return tex
 }
 const dark=[2,3,5,6,7,8,11,12,13,17].includes(j)
 let stopped=false
 const sheets=Object.entries(list).map(async ([slot,file])=>{
  const src=await shop.sheet(file)
  maps[slot]=src
 })
 return {
  ready:Promise.all(sheets).then(()=>{
   if(stopped)return
   const image=typeof photo==='function'?photo():photo
   maps.sourceImage=image
   const [front,inside]=placements[j]
   const art=maps.disc.image
   maps.face=apply(label(song,maps.face.image,front,dark))
   maps.inner=full?apply(label(song,maps.inner.image,inside,dark)):maps.face
   maps.back??=maps.face;maps.rail??=shop.black
   for(const key of ['face','inner','back','obi'])maps[key+'-finish']??=shop.black
   if(image||!full)maps['disc-finish']=shop.black
   maps.disc=apply(record(song,image,art))
   return maps
  }),
  dispose(){
   if(stopped)return
   stopped=true
   for(const tex of used)tex.dispose()
   for(const file of Object.values(list))shop.release(file)
  }
 }
}
