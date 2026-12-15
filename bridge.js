'use strict'
const PaintBridge=(()=>{
 let lab,el,items=[],reading=false
 // A single workbench follows the user between the canvas, mixer and quiz.
 // Keep the last device surface separate from each immutable project snapshot.
 const wetKey='paint-wet-v1'
 let attached=null,wet,wetRead,writeQueue=Promise.resolve(),warned=false
 const sameMix=(a,b)=>a&&b&&a.pigmentsQ4.every((n,i)=>n===b.pigmentsQ4[i])
 function validWet(v){
  if(!v||!Pigment.valid(v.recipe)||!Number.isSafeInteger(v.field?.seq)||v.field.seq<0)return false
  const q=v.recipe.pigmentsQ4,parts=v.field.parts
  if(!Array.isArray(parts)||parts.length!==q.filter(Boolean).length)return false
  const used=new Set()
  for(const part of parts){
   if(!Array.isArray(part)||part.length!==2)return false
   const [i,a]=part
   if(!Number.isInteger(i)||!q[i]||used.has(i)||!(a instanceof Float32Array)||![224*126,352*198,528*297,704*396].includes(a.length)||a.length!==parts[0][1].length)return false
   used.add(i)
   if(!a.every(x=>Number.isFinite(x)&&x>=0))return false
  }
  return true
 }
 async function loadWet(){
  if(wet!==undefined)return
  wetRead??=transaction(false,s=>s.get(wetKey)).then(v=>{if(wet===undefined)wet=validWet(v)?v:null}).catch(()=>{})
  await wetRead
  if(wet&&!attached){
   attached=Boards.snapshot(wet.recipe,wet.field,wet.pins||[],wet.thumb||'')
   if(!wet.v169&&db){
    try{
     const old=await Boards.read()
     if(!old.length){
      await Boards.write([attached])
      if((await Boards.read())[0]?.id===attached.id)await Journal.preferences(s=>s.put({...wet,v169:true},wetKey))
     }
    }catch{note('최근 물감판은 그대로 남겨 두었어요.')}
   }
  }
 }
 let previous=null,recent=[]
 function customId(v){return 'c'+BrushIO.crc32(new TextEncoder().encode(v.mask))+'.'+v.spacing+'.'+v.flow+'.'+Number(v.turn)}
 function nibId(){return tool===5?(activeNib==='custom'&&doc?.tips?.[selectedTip]?customId(doc.tips[selectedTip]):'water'):String(tool)}
 function trackNib(){
  if(!paintNibActive())return
  const id=nibId()
  recent=[id,...recent.filter(k=>k!==id)].slice(0,5)
 }
 function choices(){
  const all=[['water','물감붓'],...titles.slice(0,4).map((t,i)=>[String(i),t]),...(doc.tips||[]).map(v=>[customId(v),v.name])]
  return {all,recent,active:nibId()}
 }
 function choose(id){
  if(down)return
  if(id.startsWith('c'))selectImported(doc.tips.find(t=>customId(t)===id))
  else if(id==='water'){
   nibSizes[activeNib]=settings[5][0];activeNib='water';settings[5][0]=nibSizes.water;selectTool(5)
  }else selectTool(Number(id))
 }
 function bind(b){
  if(floating)close()
  previous=null;recent=[];attached=b||null
  wet=b?{recipe:b.recipe,field:Boards.decode(b),pins:b.pins,thumb:b.thumb,v169:true}:undefined
  wetRead=null
 }
 function remember(recipe,field,pins=[],thumb=''){
  const value=Pigment.valid(recipe)&&field?{recipe,field,pins,thumb,v169:true}:null
  wet=value
  attached=value?Boards.snapshot(recipe,field,pins,thumb):null
  if(attached&&paintNibActive())attached.brush={id:nibId(),values:settings[tool].slice()}
  if(doc&&!switching&&db)save()
  if(!db)return
  writeQueue=writeQueue.then(async()=>{
   if(wet!==value)return
   await Journal.preferences(s=>value?s.put(value,wetKey):s.delete(wetKey))
  }).catch(()=>{
   if(!warned){warned=true;note('물감판은 이번에만 유지돼요. 중요한 배합은 파일로 저장해 주세요.',3600)}
  })
 }
 function fieldFor(recipe){return sameMix(wet?.recipe,recipe)?wet.field:null}
 function paintName(rec){
  return Pigment.pairLabels(rec)?.join(' + ')||Pigment.label(Pigment.rgb(rec.pigmentsQ4))
 }
 function current(){
  if(wet?.recipe)return wet.recipe
  try{const draft=JSON.parse(localStorage.getItem('impasto16-draft'));if(Pigment.valid(draft))return draft}catch{}
  return loadedPaint||null
 }
 // Use a modeless dialog for paint, so the canvas keeps receiving its own
 // pointer stream. Only the game and explicit confirmations are modal.
 let floating=false,watch,position,drag
 function positionKey(){return 'impasto169-pos-'+(el.classList.contains('pl-left')?'left':'right')}
 function restorePosition(){
  position=null;for(const key of ['left','right','top','bottom'])el.style[key]=''
  try{
   const p=JSON.parse(localStorage.getItem(positionKey()))
   if(Number.isFinite(p?.x)&&Number.isFinite(p?.y))position=p
  }catch{}
  place()
 }
 function place(){
  if(!floating||!position||!el)return
  const bounds=document.body.getBoundingClientRect(),box=el.getBoundingClientRect()
  const x=Math.max(bounds.left+4,Math.min(bounds.right-box.width-4,position.x))
  const y=Math.max(bounds.top+4,Math.min(bounds.bottom-box.height-4,position.y))
  Object.assign(el.style,{left:x+'px',top:y+'px',bottom:'auto',right:'auto'})
 }
 // Preserve the active paint tool. Fall back to water only for non-paint tools.
 function choosePaintNib(){
  if(paintNibActive())return
  selectTool(5)
  nibSizes[activeNib]=settings[5][0]
  activeNib='water';settings[5][0]=nibSizes.water
  selectTool(5)
 }
 function layout(page){
  const hud=page==='mix'||page==='shelf'
  if(hud)trackNib()
  if(el.open&&floating!==hud)el.close()
  if(hud&&!floating)choosePaintNib()
  floating=hud
  el.classList.toggle('pl-hud',hud);el.classList.remove('pl-folded')
  $('paletteRail').setAttribute('aria-expanded',String(hud))
  if(!hud){
   el.style.cssText=''
   if(!el.open)el.showModal()
   return
  }
  if(!el.open)el.show()
  const grip=el.querySelector('#pl-grip'),fold=el.querySelector('#pl-fold')
  const foldUp=()=>{
   const state=el.classList.toggle('pl-folded')
   fold.textContent=state?'＋':'−';fold.setAttribute('aria-label',state?'물감판 펼치기':'물감판 접기')
   el.scrollTop=0;place()
  }
  fold.onclick=foldUp
  grip.onpointerdown=e=>{
   if(e.button!==0||drag)return
   const b=el.getBoundingClientRect()
   drag={id:e.pointerId,x:e.clientX-b.left,y:e.clientY-b.top}
   grip.setPointerCapture(e.pointerId)
  }
  grip.onpointermove=e=>{
   if(e.pointerId!==drag?.id)return
   position={x:e.clientX-drag.x,y:e.clientY-drag.y};place()
  }
  grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=e=>{if(e.pointerId===drag?.id){
   drag=null
   if(position)try{localStorage.setItem(positionKey(),JSON.stringify(position))}catch{}
  }}
  grip.ondblclick=()=>{try{localStorage.removeItem(positionKey())}catch{}position=null;for(const key of ['left','right','top','bottom'])el.style[key]=''}
  restorePosition()
 }
 // Use the same brush masks, spacing and relief for the small pickup
 // swatch and the medium test sheet. The preview never writes to the artwork.
 function preview(surface,r,from,to,size,pose){
  if(tool===5&&activeNib!=='custom'||!paintNibActive())return false
  if(!from)surface.trialPath={index:0}
  const path=surface.trialPath??={index:0}
  const custom=tool===5,tip=custom?doc.tips[selectedTip]:null
  const radius=custom?size:1.23*size
  const pattern=tip||{turn:true,spacing:[46.5,25,19,31][tool]}
  if(custom)surface.tips=doc.tips
  const ink=Pigment.rgb(r.pigmentsQ4)
  Tips.walk(path,from,to,pattern,2*radius,(pos,a)=>{
   const p={...pos,a,tool,r:radius,power:.66,color:ink,vis:settings[tool][1]/100,
    splash:settings[tool][2]/100,seed:7301+(path.index++)}
   if(custom)p.tip=selectedTip
   coatPoint(p,path,r,pose)
   if(tool===1||tool===2){p.band=true;p.begin=!path.prev;p.from=path.prev||pos;p.r0=radius;p.startInk=ink;path.prev=pos}
   surface.impact(p)
  })
  return true
 }
 function tray(){
  if(!paintNibActive())return
  if(floating&&lab)return close()
  return open('pickup')
 }

 async function read(){
  const v=await transaction(false,s=>s.get('paint-shelf-v1'))
  if(v!==undefined&&(!Array.isArray(v)||v.length>120||!v.every(Pigment.valid)))throw Error('물감 목록 오류')
  return v||[]
 }
 function close(){
  watch?.disconnect();watch=null;window.removeEventListener('resize',place)
  floating=false;drag=null;$('paletteRail').setAttribute('aria-expanded','false')
  lab?.destroy();lab=null
  if(el?.open)el.close()
  el?.remove();el=null
 }
 function used(){
  const out=new Map()
  for(const group of historyList){
   const v=group[0]?.recipe
   if(v)out.set(JSON.stringify(v),v)
  }
  return Array.from(out.values()).reverse()
 }
 function apply(r,full){
  if(!Pigment.valid(r))return
  if(down||switching||!canMark())return false
  if(!floating)close()
  original(false);drawer(false)
  if(full){
   choosePaintNib()
  }else if(tool===4||magic==='rainbow'||magic==='starshower')selectTool(5)
  setColor(Pigment.css(r.pigmentsQ4))
  if(full){
   // Keep saved marks independent of subsequent changes to the live mixer.
   loadedPaint=JSON.parse(JSON.stringify(r));selectTool(tool)
  }
  updateSize();syncInk();save()
  if(!floating)note(full?paintName(r)+' · '+(tool===5?penName():names[tool])+' · 붓 '+r.brush.loadPct+'%':Pigment.label(Pigment.rgb(r.pigmentsQ4))+' 색으로 그려요')
  return true
 }
 async function open(tab,rec){
  if(reading||!doc||switching||down)return
  if(lab)close()
  if(dialog.open)dialog.close()
  drawer(false);finish();reading=true
  await loadWet()
  let ok=true
  try{items=await read()}catch{ok=false;items=[]}finally{reading=false}
  el=document.createElement('dialog');el.id='paintLab';el.setAttribute('aria-label','Impasto 물감실')
  document.body.append(el);el.oncancel=e=>{e.preventDefault();close()}
  if(typeof ResizeObserver!=='undefined'){watch=new ResizeObserver(place);watch.observe(el)}
  window.addEventListener('resize',place)
  lab=paintLab(el,{layout,choose,choices,previous:()=>previous,stash:b=>{previous=b},snapshot:()=>attached,pins:()=>wet?.pins||[],reach:()=>clamp(settings[tool][0]/14000,.009,.038),preview,align(){if(floating)restorePosition()},apply,close,used,read,remember,fieldFor,current:()=>wet?.recipe,shelf:()=>items,pen:()=>PenInput.mode==='pen',
   sound:()=>fx.enabled?fx.level/100:0,
   simple(){close();mixer()},
   async write(list){
    if(!ok)throw Error()
    await Journal.preferences(s=>s.put(list,'paint-shelf-v1'));items=list
   }})
  lab.open(tab,rec||(tab==='pickup'?current():undefined))
 }
 function receive(){
  if(!location.hash.startsWith('#paint='))return
  try{
   if(location.hash.length>16384)throw Error()
   const rec=JSON.parse(decodeURIComponent(location.hash.slice(7)))
   if(!Pigment.valid(rec))throw Error()
   history.replaceState(null,'',location.pathname+location.search)
   open('mix',rec)
  }catch{note('이 배합은 불러올 수 없어요.')}
 }
 paletteEvents={
  hide(){if(floating)close()},
  painted(){if(floating)lab?.painted()},
  changed(){trackNib();if(floating)lab?.brushChanged()}
 }
 return {open,read,receive,tray,bind,flush:()=>lab?.flush(),snapshot:()=>attached}
})()
