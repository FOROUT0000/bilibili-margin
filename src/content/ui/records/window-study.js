// Optional bench study. Units are millimetres in the existing model, not screen coordinates.
// A single finite softbox is shared by the clear stock and the metal. At grazing angles
// the front and rear interfaces reflect two slightly displaced images of the bright seam.
export const windowShape=`
 uniform float divider;
 uniform float exposureMix;
 vec3 spinRoom(vec3 v,float a){
  v.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*v.xz;
  return v;
 }
 vec3 windowImage(vec3 pos,vec3 ray,float a,float soft){
  vec3 origin=spinRoom(pos,a),dir=spinRoom(ray,a);
  const vec3 wall=vec3(0.,.742,.6704058);
  float facing=dot(dir,wall);
  if(facing<=.05)return vec3(0.);
  float travel=(218.-dot(origin,wall))/facing;
  vec3 hit=origin+dir*travel;
  vec2 p=mat2(.95394,-.30,.30,.95394)*vec2(hit.x,dot(hit,vec3(0.,.6704058,-.742)));
  float span=1.-smoothstep(104.,201.+soft,abs(p.y-10.));
  float pane=smoothstep(-90.-soft,-21.+soft,p.x)*(1.-smoothstep(-19.-soft,-16.+soft,p.x));
  float seam=1.-smoothstep(.68,1.88+soft,abs(p.x+11.));
  float cloth=1.-smoothstep(1.,3.+soft,abs(p.y-106.));
  float fill=smoothstep(53.-soft,66.+soft,p.x)*(1.-smoothstep(66.,124.+soft,p.x));
  return (vec3(.767,.907,1.)*(pane*3.8+seam*2.8)*(1.-.84*cloth)+vec3(1.,.752,.525)*fill*1.51)
     *span*smoothstep(0.,7.,travel);
 }
`

export const onGlass=`
   mat3 world=transpose(mat3(viewMatrix));
   vec3 origin=cameraPosition+world*viewPos;
   vec3 ray=world*reflect(-v,n);
   #ifdef CLEAR_LID
    vec2 uv=((toJacket*vec4(origin,1.)).xy-vec2(65.5,0.))/vec2(63.45,62.825);
    vec2 warp=uv*(.007-.033*pow(clamp(abs(uv),0.,1.),vec2(16.)));
    ray=normalize(ray+transpose(mat3(toJacket))*vec3(warp,0.));
   #endif
   vec3 box=windowImage(origin,ray,rotationY,.7);
   #ifdef CLEAR_LID
    vec3 offset=world*(inside+n*depth)*(2.*1.37/depth);
    box=mix(box,windowImage(origin+offset,ray,rotationY,1.9),.42);
   #endif
   #ifdef CLEAR_LID
    // A virtual polarizer clears the lettering first and leaves a reflection on the rim.
    float edgeDist=max(abs(uv.x),abs(uv.y));
    float reveal=smoothstep(.39,.98,edgeDist+exposureMix);
    sheen=(1.-transmission)*box*mix(.055,1.,reveal);
   #else
    reflection+=(1.-transmission)*box;
   #endif
`

// A secondary ray only needs the printed plane immediately behind a folded lip.
// Filter several texels together. Larger footprints for brushed than for polished metal.
export const onMetal=`
   mat3 world=transpose(mat3(viewMatrix));
   vec3 worldPos=cameraPosition-world*vViewPosition;
   vec3 ray=world*reflect(-normalize(vViewPosition),normal);
   vec3 lip=(toJacket*vec4(worldPos,1.)).xyz;
   vec3 bounce=mat3(toJacket)*ray;
   float haze=material.roughness;
   vec3 box=windowImage(worldPos,ray,lightYaw,haze*120.);
   reflectedLight.indirectSpecular+=material.specularColor*box*(.153-.16*haze);
   if(lip.z>.76&&lip.z<6.&&bounce.z<-.02){
    float path=(lip.z-.759)/(-bounce.z);
    vec2 uv=(lip.xy+path*bounce.xy-vec2(65.5,0.))/vec2(124.,-121.23)+.5;
    if(max(abs(uv.x-.5),abs(uv.y-.5))<.49){
     vec3 nearby=textureLod(jacketInk,uv,clamp(log2(14.+path*haze*27.),4.,8.)).rgb;
     float hit=(1.-smoothstep(8.,29.,path))*smoothstep(.02,.37,-bounce.z);
     reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,material.specularColor*(nearby*.64+.023),.75*hit);
    }
   }
`

// Project the printed side of the moving disc through the actual hinge plane. Reuse
// the die atlas for the window key, diffuse sky and warm bounce. No shadow-map pass.
export const cutShadow=`
   float aperture(vec3 p,vec3 dir,float radius){
    if(dir.z<.002||p.z>=.62)return 1.;
    float travel=(.62-p.z)/dir.z;
    vec2 uv=(p.xy+dir.xy*travel-vec2(65.5,0.))/vec2(124.,-121.23);
    float edge=1.-smoothstep(.469,.495,max(abs(uv.x),abs(uv.y)));
    float lod=clamp(log2(max(.01,travel*radius)),0.,3.);
    vec2 holes=textureLod(dieLight,(dieCell+.5+clamp(uv,-.463,.463))/vec2(6.,3.),lod).rb;
    float hole=mix(holes.y,holes.x,smoothstep(.29,.64,radius));
    return 1.-(1.-hole)*edge*smoothstep(.002,.15,dir.z);
   }
`
export const onDisc=`
   vec3 p=(toJacket*vec4(cameraPosition-transpose(mat3(viewMatrix))*vViewPosition,1.)).xyz;
   mat3 basis=mat3(toJacket);
   float key=aperture(p,basis*spinRoom(normalize(vec3(-.94,.59,.89)),-lightYaw),.21);
   float sky=aperture(p,basis*spinRoom(normalize(vec3(.36,.23,.91)),-lightYaw),.48);
   float fill=aperture(p,basis*vec3(0.,0.,1.),.71);
   float diffuse=key*.76+sky*.24;
   reflectedLight.directDiffuse*=mix(vec3(.052,.046,.038),vec3(1.),diffuse);
   reflectedLight.indirectDiffuse*=.51+.25*sky+.24*fill;
   reflectedLight.indirectSpecular*=.14+.55*fill+.31*key;
   clearcoatSpecularIndirect*=.08+.92*fill;
`
