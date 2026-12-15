'use strict'
const PaintBridge=(()=>{
 let lab,el,items=[],reading=false
 // A single workbench follows the user between the canvas, mixer and quiz.
 // Only its last wet surface goes into device preferences. Saved cards and
 // portable projects still use the compact pigment and brush format.
 const wetKey='paint-wet-v1'
 let wet,wetRead,writeQueue=Promise.resolve(),warned=false
 const sameMix=(a,b)=>a&&b&&a.pigmentsQ4.every((n,i)=>n===b.pigmentsQ4[i])
 function validWet(v){
  if(!v||!Pigment.valid(v.recipe)||!Number.isSafeInteger(v.field?.seq)||v.field.seq<0)return false
  const q=v.recipe.pigmentsQ4,parts=v.field.parts
  if(!Array.isArray(parts)||parts.length!==q.filter(Boolean).length)return false
  const used=new Set()
  for(const part of parts){
   if(!Array.isArray(part)||part.length!==2)return false
   const [i,a]=part
   if(!Number.isInteger(i)||!q[i]||used.has(i)||!(a instanceof Float32Array)||![224*126,352*198].includes(a.length)||a.length!==parts[0][1].length)return false
   used.add(i)
   if(!a.every(x=>Number.isFinite(x)&&x>=0))return false
  }
  return true
 }
 async function loadWet(){
  if(wet!==undefined)return
  wetRead??=transaction(false,s=>s.get(wetKey)).then(v=>{if(wet===undefined)wet=validWet(v)?v:null}).catch(()=>{})
  await wetRead
 }
 function remember(recipe,field){
  const value=Pigment.valid(recipe)?{recipe,field}:null
  wet=value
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
 function previewInk(rec){
  const pair=rec.brush.split&&(rec.brush.pickup||Pigment.pair(rec.pigmentsQ4)?.map(i=>Pigment.rgb(Pigment.one(i))))
  return pair?'linear-gradient(120deg,rgb('+pair[0]+') 49%,rgb('+pair[1]+') 51%)':Pigment.css(rec.pigmentsQ4)
 }
 function current(){
  if(wet?.recipe)return wet.recipe
  try{const draft=JSON.parse(localStorage.getItem('impasto16-draft'));if(Pigment.valid(draft))return draft}catch{}
  return loadedPaint||null
 }
 async function tray(){
  if(reading||lab||!doc||switching)return
  reading=true;finish();cancel();drawer(false)
  try{
   await loadWet()
   let saved=[]
   try{saved=await read()}catch{}
   const rec=current()
   const recent=[],seen=new Set(rec?[JSON.stringify(rec)]:[])
   for(const v of [loadedPaint,...saved,...used()]){
    if(!v||!Pigment.valid(v))continue
    const key=JSON.stringify(v)
    if(!seen.has(key)){recent.push(v);seen.add(key)}
    if(recent.length>=5)break
   }
   modal('내 물감판','<div id="wetTray">'+
    (rec?'<button id="wetOpen" aria-label="물감판에서 두 점 찍기"><canvas id="wetThumb"></canvas></button>'+
     '<div class="wetCaption"><span id="wetChip"></span><div><strong id="wetTitle"></strong><small id="wetMedium"></small></div></div>'+
     '<div class="wetRow"><button id="wetPick">두 점 찍기</button><button id="wetUse" class="primary">바로 칠하기</button></div>':
     '<div class="wetEmpty"><span aria-hidden="true">🎨</span>물감을 짜고 색을 섞어 보세요.<br>다시 열면 섞던 모습이 남아 있어요.</div>')+
    (recent.length?'<div class="wetRecent">'+recent.map((v,i)=>'<button id="wetRecent'+i+'"><span></span><small></small></button>').join('')+'</div>':'')+
    '<div class="wetRow"><button id="wetMix"'+(rec?'':' class="primary"')+'>색 섞기</button><button id="wetShelf">내 물감</button></div></div>')
   function use(v){dialog.close();apply(structuredClone(v),true)}
   if(rec){
    $('wetTitle').textContent=paintName(rec)
    $('wetChip').style.background=previewInk(rec)
    $('wetMedium').textContent=({water:'수채화',gel:'유화 젤',fluid:'유화'})[rec.medium.kind]+' · '+rec.medium.amountQ4/4+'방울 · 붓 '+rec.brush.loadPct+'%'
    const small=pigmentBoard($('wetThumb'),()=>rec,2),field=fieldFor(rec)
    if(field)small.restore(field)
    else if(Pigment.pair(rec.pigmentsQ4))small.layOut()
    else small.even()
    small.destroy()
    on('wetOpen',()=>open('pickup',rec));on('wetPick',()=>open('pickup',rec));on('wetUse',()=>use(rec))
   }
   for(const [i,v] of recent.entries()){
    const btn=$('wetRecent'+i),title=paintName(v)
    btn.title=(v.name?v.name+' · ':'')+title
    btn.setAttribute('aria-label',btn.title+' 바로 칠하기')
    btn.querySelector('span').style.background=previewInk(v)
    btn.querySelector('small').textContent=title
    btn.onclick=()=>use(v)
   }
   on('wetMix',()=>open('mix',rec));on('wetShelf',()=>open('shelf'))
  }finally{reading=false}
 }

 async function read(){
  const v=await transaction(false,s=>s.get('paint-shelf-v1'))
  if(v!==undefined&&(!Array.isArray(v)||v.length>120||!v.every(Pigment.valid)))throw Error('물감 목록 오류')
  return v||[]
 }
 function close(){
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
  close()
  if(!canMark())return
  original(false);drawer(false)
  if(full){
   selectTool(5)
   nibSizes[activeNib]=settings[5][0]
   activeNib='water';settings[5][0]=nibSizes.water
   selectTool(5)
  }else if(tool===4||magic==='rainbow'||magic==='starshower')selectTool(5)
  setColor(Pigment.css(r.pigmentsQ4))
  if(full){
   loadedPaint=r;selectTool(5)
   $('tool5').querySelector('span').textContent=penName()+' ⌄'
  }
  updateSize();syncInk();save()
  note(full?paintName(r)+' · '+penName()+' · 붓 '+r.brush.loadPct+'%':Pigment.label(Pigment.rgb(r.pigmentsQ4))+' 색으로 그려요')
 }
 async function open(tab,rec){
  if(reading||lab||!doc)return
  if(dialog.open)dialog.close()
  drawer(false);finish();reading=true
  await loadWet()
  let ok=true
  try{items=await read()}catch{ok=false;items=[]}finally{reading=false}
  el=document.createElement('dialog');el.id='paintLab';el.setAttribute('aria-label','Impasto 물감실')
  document.body.append(el);el.oncancel=e=>{e.preventDefault();close()}
  lab=paintLab(el,{apply,close,used,read,remember,fieldFor,current:()=>wet?.recipe,shelf:()=>items,pen:()=>PenInput.mode==='pen',
   sound:()=>fx.enabled?fx.level/100:0,
   simple(){close();mixer()},
   async write(list){
    if(!ok)throw Error()
    await Journal.preferences(s=>s.put(list,'paint-shelf-v1'));items=list
   }})
  lab.open(tab,rec||undefined);el.showModal()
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
 return {open,read,receive,tray}
})()
