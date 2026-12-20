// One shuffle per listening session. Preserve each title's kit through seeks and image loads.
export const records=[{"id":"01","ink":"#ff6839","print":"#ebc78e","silver":"#e4edf2","plate":"#ccdadd","nickel":"#a4b6be","enamel":"#102329","tray":"#253339","gold":"#f9d093","smoke":[0.012,0.006,0.002],"rough":0.183},
 {"id":"02","ink":"#ff4429","print":"#ffc3a4","silver":"#88828c","plate":"#615d68","nickel":"#a19ca9","enamel":"#1c1017","tray":"#241f2a","gold":"#f39b73","smoke":[0.106,0.125,0.123],"rough":0.132},
 {"id":"03","ink":"#dd4b32","print":"#d5edf1","silver":"#b1c2cb","plate":"#a5b8c0","nickel":"#7e919c","enamel":"#233039","tray":"#444d52","gold":"#e2ecf0","smoke":[0.065,0.056,0.044],"rough":0.32},
 {"id":"04","ink":"#ff7738","print":"#ffdc8e","silver":"#ebc188","plate":"#deb484","nickel":"#a67549","enamel":"#41251b","tray":"#372c27","gold":"#ffe7ac","smoke":[0.007,0.047,0.097],"rough":0.249},
 {"id":"05","ink":"#66ffdf","print":"#b3f7fb","silver":"#cae5ff","plate":"#95cbdc","nickel":"#a997d1","enamel":"#191e47","tray":"#212e44","gold":"#b4ffe8","smoke":[0.076,0.035,0.003],"rough":0.205},
 {"id":"06","ink":"#ee4324","print":"#d9a457","silver":"#d5d0c6","plate":"#b9b5ad","nickel":"#918675","enamel":"#39322b","tray":"#423d35","gold":"#d9a457","smoke":[0.013,0.017,0.025],"rough":0.278}]

export function draws(){
 const kits=new Map()
 const decks=new Map()
 const random=n=>Math.floor(Math.random()*n)
 return songs=>{
  const visible=songs.map(s=>kits.get(s.key)).filter(Boolean)
  for(const song of songs){
   if(kits.has(song.key))continue
   const series=song.at==null?'parts':song.key.slice(0,song.key.lastIndexOf(':'))
   let deck=decks.get(series)
   if(!deck?.length){deck=Array.from({length:18},(_,i)=>i);decks.set(series,deck)}
   const unseen=deck.filter(id=>visible.every(k=>k.jacket!==id))
   const choice=unseen.length?unseen:Array.from({length:18},(_,i)=>i).filter(i=>visible.every(k=>k.jacket!==i))
   const different=choice.filter(id=>visible.every(k=>k.jacket%6!==id%6))
   const pool=different.length?different:choice
   const jacket=pool[random(pool.length)]
   if(unseen.length)deck.splice(deck.indexOf(jacket),1)
   const rims=records.map((_,i)=>i).filter(i=>visible.every(k=>k.rim!==i))
   const kit={jacket,rim:rims[random(rims.length)],rail:random(6),catch:random(6)}
   kits.set(song.key,kit);visible.push(kit)
  }
  return songs.map(s=>kits.get(s.key))
 }
}

export function applyKit(root,kit){
 const cover=root.getObjectByName('Cover')
 cover.variants??=cover.children.filter(part=>part.userData.slot)
 for(const part of cover.variants){
  const {slot,part:option}=part.userData
  if(kit[slot]===option){if(!part.parent)cover.add(part)}
  else part.removeFromParent()
 }
}
