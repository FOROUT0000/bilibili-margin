// Reuse the optical model from the isolated press study, in millimetres.
import * as T from 'three'
import {records,applyKit} from './press-kit.js'
import {windowShape,onGlass,onMetal,cutShadow,onDisc} from './window-study.js'
const windowStudy=true
const inkId={Face:'face',Inside:'inner',Back:'back',Artwork:'disc',Obi:'obi'}
export function surface(id,body){
 switch(id){
  case 'Bumper':return [0x192128,.68,.015]
  case 'Dark':return [0x161e24,.38,.46]
  case 'Vermilion':return [0xe44927,.382,.058,.22]
  case 'Marker':return [body.ink,.23,.13,.65]
  case 'Enamel':return [body.enamel,body.id==='02'?.148:.25,.22,.62]
  case 'Etch':return [0xcae7ee,.41,.3,.19]
  case 'PlateEdge':return [body.plate,body.rough,.91]
  case 'PaperEdge':return [0xeed0a9,.68,.02]
  case 'Binding':return [0x967554,.63,0]
  case 'Film':return [0xb1e2fc,.184,.72,.36]
  case 'Silk':return [new T.Color(body.tray).multiplyScalar(1.55).addScalar(.009),.37,0]
  case 'Abs':return [body.tray,.48,0]
  case 'Gold':return [body.gold,body.rough+.011,.948]
  case 'Silver':return [body.silver,body.rough,.957]
  case 'Plate':return [body.plate,body.rough+.01,.957]
  case 'Nickel':return [body.nickel,body.rough-.037,.957]
 }
}

export function lightBox(scene,env){
 scene.environment=env
 scene.environmentIntensity=.415
 const rig=new T.Group()
 scene.add(rig)
 for(const [col,p,x,y,z] of [[0xffeddb,1.53,-7,3.3,5],[0xbbeaff,.86,5,-1,4],[0xcceeff,1.14,1,3,-4]]){
  const l=new T.DirectionalLight(col,p)
  l.position.set(x,y,z)
  rig.add(l)
 }
 return (angle,day)=>{
  rig.rotation.y=-angle
  scene.environmentRotation.y=angle
  scene.environmentIntensity=day?.5:.415
 }
}

export function book(root,shared){
 const maps={...shared},env=shared.room
 const yaw={value:0},assembly={value:new T.Vector3()}
 const opticalDensity={value:new T.Vector3()},film={value:0},foilColor={value:new T.Color()},acidColor={value:new T.Color()}
 const dieCell={value:new T.Vector2()},stamp={value:null},separations={},mats=new Map()
 const divider={value:0}
 const optics=windowStudy?{divider,exposureMix:{value:1},toJacket:{value:new T.Matrix4()},jacketInk:{value:null},lightYaw:yaw}:null
 const cover=root.getObjectByName('Cover')
 function finish(id,body){
  if(!mats.has(id)){
   let m
   if(['Gold','Plate','Silver','Nickel'].includes(id))m=polish(id,maps,yaw,stamp,acidColor,optics)
   else if(['Abs','Silk'].includes(id))m=mould(id,maps,assembly)
   else if(inkId[id]){
    separations[id]={value:null}
    m=ink(id,maps,assembly,separations[id],foilColor,dieCell,optics)
   }else if(['Mirror','Prism'].includes(id))m=optical(id,maps,yaw)
   else if(['Lens','Poly','Edge'].includes(id))m=glazing(id,env,yaw,opticalDensity,film,optics)
   else if(id==='Enamel')m=physical(id,{clearcoat:.62,clearcoatRoughness:.135},'#include <normal_fragment_maps>',optics||{},
    optics?'uniform float lightYaw;'+windowShape:'','',
    'reflectedLight.indirectSpecular*=.64; clearcoatSpecularIndirect*=.42;'+(optics?`
     if(gl_FragCoord.x>=divider){
      mat3 world=transpose(mat3(viewMatrix));
      vec3 dir=world*reflect(-normalize(vViewPosition),normal);
      clearcoatSpecularIndirect+=.048*windowImage(cameraPosition-world*vViewPosition,dir,lightYaw,5.);
     }
    `:''))
   else if(id==='Film')m=new T.MeshPhysicalMaterial({iridescence:.84,iridescenceIOR:1.46,iridescenceThicknessRange:[260,421],clearcoat:.34})
   else if(id==='Binding'||id==='PaperEdge')m=new T.MeshStandardMaterial({roughness:.66,normalMap:maps.paper,normalScale:new T.Vector2(.8,-.8)})
   else if(surface(id,body))m=new T.MeshPhysicalMaterial({clearcoat:surface(id,body)[3]||0,clearcoatRoughness:.139})
   else throw new Error('Unmapped finish '+id)
   m.name=id
   mats.set(id,m)
  }
  const m=mats.get(id),coat=surface(id,body)
  if(coat){
   m.color.set(coat[0]);m.roughness=coat[1];m.metalness=coat[2]
  }
  if(inkId[id]){
   const art=inkId[id]
   m.map=maps[art]
   separations[id].value=maps[art+'-finish']
  }else if(id==='Mirror')m.map=maps.data
  return m
 }
 return {
  mount(kit,latest){
   const index=kit.jacket%6,disc=records[index],body=records[kit.rim]
   dieCell.value.set(index,Math.floor(kit.jacket/6))
   Object.assign(maps,latest)
   optics.jacketInk.value=maps.face
   stamp.value=maps.rail
   foilColor.value.set(disc.print)
   acidColor.value.set(kit.rim===1?0xede6db:0x111c25)
   opticalDensity.value.fromArray(body.smoke)
   film.value=kit.rim===4?1:0
   applyKit(root,kit)
   root.traverseVisible(o=>{
    if(!o.isMesh)return
    const kind=o.userData.finish
    o.material=finish(kind,body)
    if(o.material.transparent)o.renderOrder=kind==='Lens'?6:kind==='Poly'?4:2
   })

  },
  turn(angle,opening,slide,lift,exposure){
   yaw.value=angle
   assembly.value.set(opening,slide,lift)
   optics.exposureMix.value=exposure
   cover.updateWorldMatrix(true,false)
   optics.toJacket.value.copy(cover.matrixWorld).invert()
  },
  dispose(){for(const m of mats.values())m.dispose()}
 }
}

function physical(id,settings,code,uniforms={},preamble='',extra='',lightResponse=''){
 const m=new T.MeshPhysicalMaterial(settings)
 const key=['Gold','Silver','Nickel'].includes(id)?'Metal':['Back','Inside','Obi'].includes(id)?'Paper':id
 m.customProgramCacheKey=()=>key
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,uniforms)
  s.vertexShader='varying vec3 localPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    localPoint = position;
  `)
  s.fragmentShader='varying vec3 localPoint;\n'+preamble+'\n'+s.fragmentShader
   .replace('#include <normal_fragment_maps>',code)
   .replace('#include <lights_fragment_end>',`
    #include <lights_fragment_end>
    // Suppress the pin light hot spot. Broad reflections come from the linear booth.
    reflectedLight.directSpecular/=1.+reflectedLight.directSpecular*9.;
    #ifdef USE_CLEARCOAT
     clearcoatSpecularDirect/=1.+clearcoatSpecularDirect*12.;
    #endif
    ${lightResponse}
   `)
   .replace('#include <lights_physical_fragment>',`
    // Broaden the lobe as details shrink below a pixel.
    vec3 dxN=dFdx(normal),dyN=dFdy(normal);
    roughnessFactor=sqrt(roughnessFactor*roughnessFactor+min(.032,.096*(dot(dxN,dxN)+dot(dyN,dyN))));
    #include <lights_physical_fragment>
    ${extra}
   `)
 }
 return m
}

function mould(id,maps,assembly){
 const bed=id==='Abs'
 return physical(id,{color:bed?0x253339:0x374247,roughness:bed?.48:.37,normalMap:maps.tray},`
  vec2 uvFine=vNormalMapUv;
  bool floorBed=abs(localPoint.z-3.10)<.003;
  if(floorBed)uvFine*=4.4;
  vec3 texel=texture2D(normalMap,uvFine).rgb;
  vec2 grain=clamp(texel.rg*2.-1.,-.093,.093)*vec2(.78,-.78);
  normal=normalize(tbn*vec3(grain,1.));
  roughnessFactor=clamp(roughnessFactor+(texel.b-.39)*1.35,.29,.74);
  if(floorBed){
   vec2 st=(localPoint.xy-vec2(6.4,0.))/vec2(124.52,-122.55)+.5;
   vec2 disc=vec2(6.4+114.*assembly.y,3.*assembly.y);
   float z=13.*assembly.z+14.*assembly.y;
   float cover=1.-smoothstep(60.-z*.56,61.+z*.56,length(localPoint.xy-disc-vec2(.28,-.28)*z));
   diffuseColor.rgb*=mix(.15,1.,texture2D(bedAO,st).r)*(1.-.65*cover*exp(-z*.072));
   // Continue the machined profile across the low relief of the baked outer rings.
   vec2 radial=localPoint.xy-vec2(6.4,0.);
   float r=length(radial);
   float band=smoothstep(18.74,18.93,r)*(1.-smoothstep(25.74,25.92,r));
   float ramp=(mod(r-19.095+.36,.72)-.36)/.093;
   float grainMask=band*(1.-smoothstep(.095,.42,fwidth(r)));
   vec3 toolDir=tbn*vec3(radial.x,-radial.y,0.)/max(.01,r);
   normal=normalize(normal+toolDir*(1.37*ramp*exp(-.81*ramp*ramp)*grainMask));
   roughnessFactor-=.09*grainMask;
  }
 `,{bedAO:{value:maps['bed-ao']},assembly},'uniform sampler2D bedAO; uniform vec3 assembly;')
}

function polish(id,maps,yaw,stamp,acidColor,optics){
 const plate=id==='Plate'
 const color={Silver:0xdce4e6,Nickel:0xadbcc6,Gold:0xffce88,Plate:0xc8d4d8}[id]
 return physical(id,{color,metalness:.957,roughness:id==='Nickel'?.185:.245,anisotropy:plate?.55:.31,
   envMapIntensity:.89,normalMap:plate?maps['rail-normal']:maps.alloy,clearcoat:.11,clearcoatRoughness:.2},`
  vec2 st=vNormalMapUv;
  vec3 raw=texture2D(mill,st*${plate?'vec2(.35,1.43)':'vec2(1.)'}).rgb;
  vec2 tool=clamp(raw.rg-vec2(.5002,.5026),-.048,.048)*vec2(.67,-.67);
  roughnessFactor=clamp(roughnessFactor+.15*(raw.b-.43),.145,.37);
  ${plate?`
   vec3 n=texture2D(normalMap,st).xyz*2.-1.;
   // Millimetre ridges are projected in Blender. The etch is separate and cuts inward.
   n.y=-n.y;
   vec2 px=1./vec2(textureSize(stamp,0));
   float ink=texture2D(stamp,st).r;
   vec2 bevel=vec2(texture2D(stamp,st+vec2(px.x,0.)).r-texture2D(stamp,st-vec2(px.x,0.)).r,
                   texture2D(stamp,st+vec2(0.,px.y)).r-texture2D(stamp,st-vec2(0.,px.y)).r);
   float brush=texture2D(mill,st*vec2(1.35,.47)).g-.5;
   vec3 detailN=normalize(vec3(tool+vec2(brush*.36,0.)+bevel*.44,1.));
   vec3 t=normalize(n)+vec3(0.,0.,1.);
   vec3 u=detailN*vec3(-1.,-1.,1.);
   normal=normalize(tbn*(t*dot(t,u)/max(.01,t.z)-u));
   diffuseColor.rgb=mix(diffuseColor.rgb,acidColor,ink);
   roughnessFactor+=ink*.27;
   metalnessFactor-=.53*ink;
   // Same spacing and endpoints as the two banks of 25 ribs in the mill drawing.
   float pitch=(st.x-.5)*7.92/.2975;
   float distanceY=abs(st.y-.5)*110.;
   float milled=(1.-smoothstep(12.26,12.46,abs(pitch)))*(1.-smoothstep(17.43,17.61,abs(distanceY-36.33)));
   float visibility=1.-smoothstep(.34,.88,fwidth(pitch));
   float valleys=milled*(.08-.103*cos(pitch*6.2831853)*visibility);
  `:`
   normal=normalize(tbn*vec3(tool,1.));
  `}
 `,{stamp,acidColor,mill:{value:maps.alloy},lightYaw:yaw,...optics},'uniform sampler2D stamp,mill; uniform vec3 acidColor; uniform float lightYaw;'+
  (optics?'uniform sampler2D jacketInk; uniform mat4 toJacket;'+windowShape:''),'',`
  // Black flags between the two softboxes keep the knuckles legible in close-up.
  vec3 d=reflect(-normalize(vViewPosition),normal);
  d.xz=mat2(cos(lightYaw),-sin(lightYaw),sin(lightYaw),cos(lightYaw))*d.xz;
  float flag=smoothstep(.05,.24,abs(dot(d,vec3(.84,.48,-.17))-.19));
  float stripe=exp(-pow(abs(dot(d,vec3(.19,.82,.54))+.11)*18.,2.));
  vec3 booth=reflectedLight.indirectSpecular;
  reflectedLight.indirectSpecular=booth*(.16+.244*flag+.33*stripe)/(1.+.21*booth);
  reflectedLight.indirectSpecular+=material.specularColor*.20*stripe;
  ${plate?'reflectedLight.indirectSpecular*=1.-valleys;':''}
  ${optics?'if(gl_FragCoord.x>=divider){'+onMetal+'}':''}
  clearcoatSpecularIndirect*=.38;
 `)
}

function ink(id,maps,assembly,plates,foilColor,dieCell,optics){
 const art=inkId[id],cast=optics&&art==='disc'
 return physical(id,{map:maps[art],normalMap:maps.paper,metalness:.03,roughness:.46,clearcoat:1,clearcoatRoughness:.135},`
  vec2 st=vMapUv;
  vec3 stock=texture2D(normalMap,st*2.36).rgb;
  vec3 press=texture2D(plates,st).rgb;
  float foil=press.r;
  diffuseColor.rgb=mix(diffuseColor.rgb,foilColor,foil*.94);
  vec2 texel=1./vec2(textureSize(plates,0));
  vec2 emboss=vec2(texture2D(plates,st+vec2(texel.x,0.)).b-texture2D(plates,st-vec2(texel.x,0.)).b,
                   texture2D(plates,st+vec2(0.,texel.y)).b-texture2D(plates,st-vec2(0.,texel.y)).b);
  vec2 pulp=clamp(stock.rg*2.-1.,-.12,.12)*vec2(1.,-1.);
  normal=normalize(tbn*vec3(pulp*${art==='disc'?'.19':'.74'}-emboss*.29,1.));
  metalnessFactor=mix(.026,.795,foil);
  roughnessFactor=mix(clamp(.48+(stock.b-.63)*.56,.39,.63),.21,max(foil,press.g));
  // Specular glints on the embossed letter strokes remain readable at grazing angles.
  totalEmissiveRadiance+=foil*foilColor*.069;
 `,{plates,assembly,foilColor,dieCell,dieLight:{value:maps['die-light']},...cast&&optics},'uniform sampler2D plates,dieLight; uniform vec2 dieCell; uniform vec3 assembly,foilColor;'+
  (cast?'uniform mat4 toJacket; uniform float lightYaw;'+windowShape+cutShadow:''),`
  material.clearcoat=.056+.89*press.g;
  material.clearcoatRoughness=.12+.14*foil;
 `,art==='disc'?`
  ${cast?'if(gl_FragCoord.x>=divider){'+onDisc+'}else':''}
  {
  // The print sits 5 mm below the aperture. Move the penumbra with the hinged lid.
  vec2 projected=(localPoint.xy-vec2(1.1-29.*assembly.x,-1.02))/vec2(124.,-121.23)+.5;
  float light=texture2D(dieLight,(dieCell+clamp(projected,.02,.98))/vec2(6.,3.)).r;
  float rim=(1.-light)*(1.-smoothstep(0.,.17,assembly.x));
  reflectedLight.directDiffuse*=1.-.94*rim;
  reflectedLight.indirectDiffuse*=1.-.42*rim;
  reflectedLight.indirectSpecular*=1.-.77*rim;
  }
 `:art==='face'?`
  vec2 p=(vMapUv-.5)*vec2(124.,121.23);
  float welt=texture2D(dieLight,(dieCell+vMapUv-vec2(.004,.005))/vec2(6.,3.)).g;
  float rail=max(0.,abs(p.x+57.4)-4.22);
  float latch=length(vec2(p.x-59.,max(0.,abs(abs(p.y)-44.05)-7.4)))-3.42;
  float contact=1.-max(.58*welt,.65*exp(-.72*max(0.,min(rail,latch))));
  reflectedLight.directDiffuse*=contact;
  reflectedLight.indirectDiffuse*=contact;
  reflectedLight.indirectSpecular*=contact;
 `:'')
}

function optical(id,maps,yaw){
 const reverse=id==='Mirror'
 return physical(id,{color:reverse?0xe6e9ec:0xd5d9df,metalness:.9,roughness:.21,clearcoat:.18,clearcoatRoughness:.11,
  anisotropy:.48,iridescence:.36,iridescenceIOR:1.47,
  normalMap:maps.alloy,map:reverse?maps.data:null,envMapIntensity:1.32},`
  vec2 st=vNormalMapUv-.5;
  vec3 across=normalize(tbn*vec3(st,0.));
  vec3 along=normalize(cross(normal,across));
  float r=length(st)*120.;
  vec3 v=normalize(vViewPosition);
  vec3 rainbow=vec3(0.);
  for(int i=0;i<3;++i){
   vec3 lamp=i==0?vec3(.19,.31,.93):(i==1?vec3(-.447,.179,.875):vec3(.48,-.27,.81));
   float a=lightYaw;
   vec2 xz=mat2(cos(a),sin(a),-sin(a),cos(a))*lamp.xz;
   vec3 incoming=mat3(viewMatrix)*vec3(xz.x,lamp.y,xz.y);
   vec3 halfRay=incoming+v;
   // Track spacing in micrometres, first order and a weaker second order.
   float path=1.60*abs(dot(halfRay,across));
   float az=dot(halfRay,along);
   float lobe=exp(-az*az*10.7);
   rainbow+=(spectral(path)+.29*spectral(path*.5))*lobe*smoothstep(-.28,.26,dot(normal,incoming));
  }
  float shade=${reverse?'mix(.102,.365,smoothstep(22.9,23.5,r))':'.19'};
  float energy=dot(rainbow,vec3(.26,.57,.17));
  totalEmissiveRadiance+=mix(rainbow,vec3(energy),.2)*shade;
  // The reflective substrate fills the unlit part of the disc, excluding the etched matrix.
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(.103,.124,.132)*smoothstep(22.86,23.48,r);
  float amp=1.-smoothstep(.018,.145,fwidth(r));
  normal=normalize(normal+across*.016*sin(r*54.)*amp);
  roughnessFactor+=.014*amp*cos(r*41.);
 `,{lightYaw:yaw},`
 uniform float lightYaw;
 vec3 spectral(float wavelength){
  vec3 f=(wavelength-vec3(.648,.545,.452))/vec3(.083,.068,.068);
  return exp(-f*f)+vec3(.26,.04,.045)*exp(-pow(abs(wavelength-.418)*19.,2.));
 }
 `,`
  material.anisotropyT=along;
  material.anisotropyB=across;
  material.iridescenceThickness=155.+r*7.33;
 `,`
  vec3 booth=reflectedLight.indirectSpecular;
  reflectedLight.indirectSpecular=booth*.76/(1.+.42*booth);
 `)
}

function glazing(kind,room,yaw,opticalDensity,film,optics){
 const lens=kind==='Lens',poly=kind==='Poly'
 const m=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.FrontSide,
  uniforms:{radiance:{value:room},rotationY:yaw,opticalDensity,film,...optics},
  defines:{...(lens?{CLEAR_LID:1}:{}),...(poly?{PLATTER:1}:{})},
  vertexShader:`
   varying vec3 viewPos,N;
   void main(){
    N=normalMatrix*normal;
    vec4 p=modelViewMatrix*vec4(position,1.);
    viewPos=p.xyz;
    gl_Position=projectionMatrix*p;
   }
  `,
  fragmentShader:`
   varying vec3 viewPos,N;
   uniform highp samplerCube radiance;

   uniform float rotationY,film;
   uniform vec3 opticalDensity;
   const float index=${lens?'1.49':'1.57'};
   ${windowStudy?'uniform mat4 toJacket;'+windowShape:''}
   vec3 cards(vec3 dir){
    vec3 w=transpose(mat3(viewMatrix))*dir;
    float theta=atan(w.z,w.x)-rotationY;
    vec2 axis=vec2(cos(rotationY),sin(rotationY));
    vec3 light=textureLod(radiance,vec3(-dot(w.xz,axis),w.y,dot(w.zx,axis*vec2(1.,-1.))),0.).rgb;
    float sweep=exp(-pow(abs(sin(theta-1.67)-w.y*.44)*21.,2.));
    float rim=exp(-pow(abs(w.y+.21)*42.,2.));
    return light*.44+vec3(.69,.81,1.)*(sweep*2.28+rim*1.49*abs(w.x));
   }
   void main(){
    vec3 v=normalize(-viewPos), n=normalize(N);
    float incidence=clamp(dot(n,v),0.,1.);
    float base=(index-1.)/(index+1.);
    float f=base*base+(1.-base*base)*pow(1.-incidence,5.);
    vec3 surface=cards(reflect(-v,n));
    vec3 inside=refract(-v,n,1./index);
    float depth=max(.08,-dot(n,inside));
    float transmission=(1.-f)/(1.+f);
    float side=1.-incidence;
    vec3 reflection=(1.-transmission)*surface;
    ${windowStudy?'vec3 sheen=vec3(0.); if(gl_FragCoord.x>=divider){'+onGlass+'}':''}
    vec3 tint=exp(-opticalDensity/depth);
    #ifdef PLATTER
     tint=exp(-vec3(.032,.018,.009)/depth);
    #else
     vec3 fringes=.5+.5*cos(vec3(7.2,9.4,11.7)*(1.39-incidence*.93)+vec3(.97,2.39,4.12));
     reflection+=film*(.045+.61*side)*fringes*vec3(.58,1.,1.4);
    #endif
    #ifdef CLEAR_LID
     // Composite the softbox over real paper and die cuts. No screen-sized colour copy.
     vec3 glint=reflection/(1.+reflection)*.112+sheen/(1.+sheen)*.39;
     float a=clamp(.018+dot(vec3(1.)-tint,vec3(.24))+side*.30+max(max(glint.r,glint.g),glint.b)*1.12,.025,.98);
     gl_FragColor=vec4(glint/a+tint*.009,a);
    #else
     vec3 refracted=cards(inside);
     float edge=smoothstep(.025,.66,side);
     vec3 glint=reflection*.44+(refracted+.04)*tint*tint*(.026+.1*edge);
     float a=clamp(.115+edge*.66+max(max(glint.r,glint.g),glint.b)*.34,.1,.995);
     #ifdef PLATTER
      a*=.85;
      glint+=vec3(.075,.092,.105)*(.4+.6*edge);
     #endif
     gl_FragColor=vec4((glint/(1.+glint)+vec3(.009,.019,.026))/a,a);
    #endif
    #include <colorspace_fragment>
   }
  `
 })
 return m
}
