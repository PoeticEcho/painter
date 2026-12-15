'use strict'
// Stable channel numbers keep brush strokes independent of visual order.
// Only structural changes carry before/after states. Pixel operations replay
// from the original surface, so projects do not embed full layer snapshots.
const Atelier=(()=>{
 const limit=6
 const indices=s=>[0,...(s.order||[1])]
 function state(s){
  const out={active:s.active,opacity:s.opacity,order:[...(s.order||[1])],isolate:!!s.isolate}
  for(const [k,initial] of [['show',true],['locked',false],['strength',100],['names','']])
   out[k]=Array.from({length:limit},(_,i)=>s[k]?.[i]??initial)
  return out
 }
 function valid(s){
  return !!s&&Array.isArray(s.order)&&s.order.length>=1&&s.order.length<limit&&s.order.includes(1)&&
   new Set(s.order).size===s.order.length&&s.order.every(n=>Number.isInteger(n)&&n>0&&n<limit)&&
   indices(s).includes(s.active)&&Number.isInteger(s.opacity)&&s.opacity>=5&&s.opacity<=100&&typeof s.isolate==='boolean'&&
   [s.show,s.locked,s.strength,s.names].every(v=>Array.isArray(v)&&v.length===limit)&&
   [...s.show,...s.locked].every(b=>typeof b==='boolean')&&s.strength.every(v=>Number.isInteger(v)&&v>=5&&v<=100)&&
   s.names.every(n=>typeof n==='string'&&n.length<=20)
 }
 function nextSlot(s){
  for(let i=2;i<limit;i++)if(!s.order?.includes(i))return i
  return -1
 }
 function navigate(e,forward){
  if(!e.before)return
  const a=forward?e.before:e.after,b=forward?e.after:e.before
  const current=state(doc.layers)
  current.order=b.order.slice();current.active=b.active
  // Eye, lock, name and strength settings on unrelated sheets stay put.
  for(const i of [0,1,2,3,4,5])if(indices(a).includes(i)!==indices(b).includes(i))
   for(const prop of ['show','locked','names','strength'])current[prop][i]=b[prop][i]
  if(e.kind==='photo')current.isolate=b.isolate
  doc.layers=paint.layers=current;sheetIndicator()
 }
 function apply(view,p){
  const e=p.edit,i=p.layer
  if(e.kind==='pick'){SelectionRoom.transfer(view,i,e);return}
  if(e.kind==='order'||e.kind==='source')return
  if(view.extra?.[i])delete view.extra[i]
  if(e.kind==='photo')CutPhoto.apply(view,i,e)
  if(e.kind==='duplicate'){
   const src=e.src?view.extra?.[e.src]:view
   if(!src)return
   const top=view.surface(i)
   top.rgb.set(src.rgb);top.ink.set(src.ink);top.z.set(src.z)
   if(!e.src)for(let j=0;j<src.z.length;j++){
    const at=j*4,keep=1-src.rgb[at+3]/255
    for(let c=0;c<3;c++)top.rgb[at+c]-=src.base[at+c]*keep
    top.z[j]=src.rgb[at+3]?Math.max(0,src.z[j]-src.bz[j]*keep):0
   }
  }
 }
 function weight(e){
  return e.kind==='photo'?e.lines.reduce((v,l)=>v+l.pts.length,0):0
 }
 function commit(e,i,stay=false){
  if(paintedSamples>=600000){nextPage();return}
  let edits=0,points=weight(e)
  for(const g of historyList)if(g[0].edit){edits++;points+=weight(g[0].edit)}
  if(edits>=512||points>65536){nextPage();return}
  const p={edit:e,layer:i,x:0,y:0,a:0,r:1,tool:5,power:1,vis:0,splash:0,seed:0,color:null,cols:doc.cols}
  RecentPaint.clear()
  try{apply(paint,p)}catch{replay();note('이 작업을 마칠 수 없어요. 그림을 저장하고 다시 시도해 주세요.');return}
  navigate(e,true);paint.light()
  historyList.push([p]);paintedSamples++;future=[];original(false);controls();save()
  if(e.kind==='remove')playRoom?.navigate(p,true)
  if(stay)layerMenu()
  else dialog.close()
 }
 function change(kind,settings={}){
  const before=state(doc.layers),after=state(before),src=before.active
  let i=src
  const e={kind,before,after}
  if(kind==='order'){
   const j=after.order.indexOf(i),k=j+settings.step
   if(j<0||k<0||k>=after.order.length)return
   ;[after.order[j],after.order[k]]=[after.order[k],after.order[j]]
  }else if(kind==='remove'){
   if(src<2||before.locked[src])return
   after.order.splice(after.order.indexOf(src),1);after.active=after.order.at(-1)
  }else{
   i=nextSlot(before)
   if(i<0){note('그림 층은 6개까지 만들 수 있어요.');return}
   if(kind==='photo'){
    after.order.unshift(i);after.isolate=true;Object.assign(e,settings)
   }else after.order.push(i)
   after.active=i;after.show[i]=true;after.locked[i]=false
   after.strength[i]=100;after.names[i]=''
   if(kind==='duplicate'){
    if(!before.show[src])return
    e.src=src;after.names[i]=(sheetTitle(src).slice(0,16)+' 사본')
    after.strength[i]=src===1?before.opacity:before.strength[src]
   }
   if(kind==='photo')after.names[i]='사진 오리기'
  }
  commit(e,i,kind!=='photo')
 }
 function verify(e,i,need,live){
  if(e?.kind==='source'){need(live.has(i));return}
  need(e&&['add','duplicate','photo','remove','order','pick'].includes(e.kind))
  if(e.kind==='pick'){
   need(!e.before&&!e.after&&live.has(i)&&SelectionRoom.valid(e));return
  }
  const {before:a,after:b}=e
  need(valid(a)&&valid(b)&&indices(a).length===live.size&&indices(a).every(n=>live.has(n)))
  if(e.kind==='order')need(i>0&&live.has(i))
  else if(e.kind==='remove'){need(i>=2&&live.has(i));live.delete(i)}
  else{
   need(i>=2&&!live.has(i))
   if(e.kind==='duplicate')need(live.has(e.src))
   if(e.kind==='photo')need(CutPhoto.valid(e))
   live.add(i)
  }
  need(indices(b).length===live.size&&indices(b).every(n=>live.has(n)))
 }
 return {indices,weight,state,valid,nextSlot,navigate,apply,commit,change,verify}
})()
