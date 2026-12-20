import * as T from 'three'

// Copy each closed case once on the GPU. Keep its original mesh available to the raycaster.
// Motion in the shelf is a translation, so no CPU readback or DOM layer is needed.
export function stills(renderer,scene,camera){
 const canvas=renderer.domElement,plane=new T.PlaneGeometry(),point=new T.Vector3()
 const tiles=new Map()
 let distance=0
 function reset(){
  for(const [item,mesh] of tiles){
   mesh.removeFromParent()
   mesh.material.uniforms.art.value.dispose()
   mesh.material.dispose()
   item.folio.visible=item.shadow.visible=true
  }
  tiles.clear()
 }
 function capture(item,far){
  const w=canvas.width,h=canvas.height
  point.setFromMatrixPosition(item.obj.matrixWorld).project(camera)
  const cx=(1+point.x)*w/2,cy=(1+point.y)*h/2
  const r=Math.ceil(Math.min(w*.242,h*(far?.23:.26)))
  const x=Math.max(0,Math.floor(cx-r)),y=Math.max(0,Math.floor(cy-r))
  const width=Math.min(w,Math.ceil(cx+r))-x,height=Math.min(h,Math.ceil(cy+r))-y
  if(width<=0||height<=0)return
  const art=new T.FramebufferTexture(width,height)
  art.minFilter=art.magFilter=T.LinearFilter
  renderer.copyFramebufferToTexture(art,new T.Vector2(x,y))
  const material=new T.ShaderMaterial({
    uniforms:{art:{value:art},rect:{value:new T.Vector4(2*width/w,2*height/h,2*(x-cx)/w,2*(y-cy)/h)}},
    transparent:true,premultipliedAlpha:true,depthWrite:false,
    vertexShader:'uniform vec4 rect; varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);gl_Position.xy+=(uv*rect.xy+rect.zw)*gl_Position.w;}',
    fragmentShader:'varying vec2 st;uniform sampler2D art;void main(){gl_FragColor=texture2D(art,st);}'
  })
  const mesh=new T.Mesh(plane,material)
  mesh.frustumCulled=false;mesh.renderOrder=far?-3:-2
  item.obj.add(mesh);tiles.set(item,mesh)
 }
 function render(items,hover,stable){
  if(tiles.size&&Math.abs(camera.position.z-distance)>.08)reset()
  if(stable&&items.length>1&&hover<0&&!tiles.size){
   distance=camera.position.z
   for(const depth of [2,1]){
    const pair=items.filter(x=>Math.abs(x.song.offset)===depth)
    if(!pair.length)continue
    for(const item of items)item.obj.visible=pair.includes(item)
    renderer.render(scene,camera)
    for(const item of pair)capture(item,depth===2)
   }
   for(const item of items)item.obj.visible=true
  }
  for(const [item,mesh] of tiles){
   const live=item.lean
   mesh.visible=!live
   item.folio.visible=item.shadow.visible=live
  }
  renderer.render(scene,camera)
  for(const item of tiles.keys())item.folio.visible=item.shadow.visible=true
 }
 return {render,reset,dispose(){reset();plane.dispose()}}
}
