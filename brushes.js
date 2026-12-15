'use strict'
const Tips=(()=>{
 const decoded=new WeakMap()
 function pixels(t){
  if(!decoded.has(t))decoded.set(t,BrushIO.dec(t.mask))
  return decoded.get(t)
 }
 function same(a,b){
  return a&&b&&a.mask===b.mask&&a.flow===b.flow&&a.spacing===b.spacing&&a.turn===b.turn&&a.name===b.name
 }
 function dab(surface,p){
  const t=surface.tips?.[p.tip]
  if(!t)return
  const map=pixels(t),n=BrushIO.edge,c=p.color||surface.sample(p.x,p.y)
  const r=Math.max(.85,p.r),co=Math.cos(p.a),si=Math.sin(p.a)
  const half=(Math.abs(co)+Math.abs(si))*r+1
  const [l,y,w,h]=surface.box(p.x,p.y,half)
  const coat=p.recipe?paintCoat(p):null
  if(coat)surface.flat=false
  const step=n/(2*r),amount=t.flow*.01*(.64+p.power*.36)/255*(coat?coat.opacity:1)
  for(let j=y;j<y+h;j++){
   let u=((l-p.x)*co+(j-p.y)*si)*step+n/2
   let v=((j-p.y)*co-(l-p.x)*si)*step+n/2
   for(let i=l;i<l+w;i++,u+=co*step,v-=si*step){
    if(u<0||v<0||u>=n||v>=n)continue
    const k=j*surface.w+i
    if(surface.zones&&(!p.zone||p.zone!==surface.zones[k]))continue
    const a=map[(v|0)*n+(u|0)]*amount
    if(!a)continue
    if(a>=.08)surface.ink[k]=1
    const rgb=surface.rgb,pos=k*4
    if(coat){
     const f=coat.split?coat.blend(i,j):0
     for(let m=0;m<3;m++)rgb[pos+m]+=(coat.first[m]+f*coat.delta[m]-rgb[pos+m])*a
    }else for(let m=0;m<3;m++)rgb[pos+m]+=(c[m]-rgb[pos+m])*a
    rgb[pos+3]+=(255-rgb[pos+3])*a
    surface.z[k]*=1-a
    if(coat)surface.z[k]+=Math.min(18,coat.height*(1.8+2.5*p.power)*map[(v|0)*n+(u|0)]/255)*a
   }
  }
 }
 function walk(state,from,q,t,size,place){
  const start=from||q,dx=q.x-start.x,dy=q.y-start.y,len=Math.hypot(dx,dy)
  const angle=t.turn?Math.atan2(dy,dx):0,step=Math.max(2,size*t.spacing/100)
  if(state.nextTip===undefined){place(start,angle);state.nextTip=step}
  if(!len)return
  let distance=state.nextTip
  for(;distance<=len;distance+=step)place({x:start.x+dx*distance/len,y:start.y+dy*distance/len},angle)
  state.nextTip=distance-len
 }
 function draw(q,power,from){
  const tip=selectedTip,t=doc.tips[tip],width=settings[5][0]
  const zone=paint.zones?.[Math.floor(down.start.y)*paint.w+Math.floor(down.start.x)]
  const count=down.list.length
  walk(down,from,q,t,width,(pos,a)=>{
   const p=point(pos,a,power)
   p.tip=tip
   p.r*=PenInput.size(down.input,'custom')
   if(loadedPaint)coatPoint(p,down,loadedPaint)
   if(zone)p.zone=zone
   paint.impact(p);down.list.push(p)
  })
  if(down.list.length!==count){
   const s=from||q,pad=width*.72+5
   paint.lightLine(s,q,pad)
  }
 }
 function starters(){
  const n=BrushIO.edge
  const field=(name,spacing,flow,turn,fn)=>{
   const a=new Uint8Array(n*n)
   for(let y=0;y<n;y++)for(let x=0;x<n;x++)a[y*n+x]=Math.round(255*clamp(fn(2*(x+.5)/n-1,2*(y+.5)/n-1)))
   return BrushIO.tip(name,a,spacing,flow,turn)
  }
  const rand=rng(819),dots=Array.from({length:51},()=>[1.72*rand()-.86,1.72*rand()-.86,.015+rand()**3*.077,.36+rand()*.64])
  return [
   field('깃털 붓',12,64,true,(x,y)=>{
    const d=y+.21*(x*x-.5),f=1-(x/.96)**2-(d/.61)**2
    return clamp(f*6)*(.49+.32*Math.sin(58*d)+.17*Math.cos(34*d+.6*x))
   }),
   field('데이지',104,100,false,(x,y)=>{
    const r=Math.hypot(x,y),a=Math.atan2(y,x)
    return r<.17?1:r<.24?0:clamp((.65+.305*Math.cos(a*8)-r)*25)*clamp((r-.235)*12)
   }),
   field('안개 별빛',38,93,false,(x,y)=>{
    let light=0
    for(const [a,b,r,k] of dots)light=Math.max(light,k*clamp(2-2*Math.hypot(x-a,y-b)/r))
    return Math.max(light,clamp((.42-Math.sqrt(Math.abs(x))*.86-Math.sqrt(Math.abs(y))*.86)*16),
     clamp((.33-Math.sqrt(Math.abs(x-.38))*.9-Math.sqrt(Math.abs(y+.42))*.9)*20))
   })
  ]
 }
 return {pixels,same,dab,walk,draw,starters}
})()
let selectedTip=0
const brushRack={samples:null,items:[],loading:null,sessionOnly:false,writing:false,drafts:[],removed:null}
function loadRack(){
 if(!brushRack.loading)brushRack.loading=(async()=>{
  try{
   const rows=await transaction(false,s=>s.get('brush-shelf-v1'))
   if(rows!==undefined&&(!Array.isArray(rows)||rows.length>48||!rows.every(BrushIO.valid)))throw Error()
   brushRack.items=rows??[];brushRack.sessionOnly=false
   return true
  }catch{
   brushRack.sessionOnly=true;brushRack.loading=null
   return false
  }
 })()
 return brushRack.loading
}
async function persistRack(items){
 if(!Array.isArray(items)||!await loadRack()||brushRack.writing)return false
 brushRack.writing=true
 try{
  if(items.length>48||!items.every(BrushIO.valid))return false
  await Journal.preferences(store=>store.put(items,'brush-shelf-v1'))
  brushRack.items=items
  return true
 }catch{return false}finally{brushRack.writing=false}
}
function selectImported(t){
 doc.tips??=[]
 let tip=doc.tips.findIndex(a=>Tips.same(a,t))
 if(tip<0){
  if(doc.tips.length>=128)return false
  const {name,mask,turn,spacing,flow}=t
  tip=doc.tips.push({name,mask,turn,spacing,flow})-1
 }
 paint.tips=doc.tips
 if(magic)endMagic()
 nibSizes[activeNib]=settings[5][0]
 activeNib='custom';selectedTip=tip
 settings[5][0]=nibSizes.custom??104
 selectTool(5);original(false);dialog.close();save()
 return true
}

function brushPanel(){
 return `<nav class="roomTabs seg" aria-label="붓 보관함"><button id="basicsTab">기본 붓</button><button id="myTab">내 붓 · 가져오기</button></nav>
 <section class="myShelf">
  <div class="rackHead"><h3>내 붓</h3><span id="rackCount"></span>
   <button id="makeTip" aria-label="붓끝 직접 그리기">직접 그리기</button>
   <button id="bringBrush" aria-label="다른 앱의 붓 가져오기">${icon('plus')} 가져오기</button></div>
  <div class="findTip"><input id="tipQuery" type="search" aria-label="붓 찾기" placeholder="이름으로 붓 찾기" maxlength="30"><select id="tipScope" aria-label="붓 종류"><option value="">모든 붓</option><option value="saved">보관한 붓</option><option value="fav">즐겨찾기</option><option value="recent">최근 사용</option><option value="trial">시험 중</option><option value="sample">예제 붓</option></select></div>
  <div id="rackNav"><button id="rackPrev" aria-label="이전 붓">${icon('next')}</button>
   <div id="rackList"></div><button id="rackNext" aria-label="다음 붓">${icon('next')}</button></div>
  <div class="rackMeta"><span id="tipState"></span><button id="undoTip" hidden>삭제 취소</button><button id="retryRack" hidden>다시 읽기</button></div>
  <div id="tipEdit"><div class="rackInfo"><button id="favTip" aria-label="즐겨찾기"></button><input aria-label="붓 이름" maxlength="30" id="tipName" autocomplete="off" spellcheck="false">
   <button id="gbrOut" title="이 붓끝을 GBR 파일로 저장" aria-label="GBR 파일로 저장">${icon('save')} GBR</button>
   <button id="forgetTip">삭제</button></div>
  <div class="brushTrial"><canvas id="trial" width="720" height="170" aria-label="여기에 붓 시험하기"></canvas>
   <button id="freshTrial" title="시험 칸 지우기" aria-label="시험 칸 지우기">${icon('reset')}</button><span id="trialHelp">여기에 그려 보세요</span></div>
  <div class="tipSliders" id="tipSliders"></div>
  <div class="tipOptions"><button id="tipTurn">방향 따라 돌기</button><button id="tipInvert">명암 반전</button></div>

  <div class="finishRack"><button id="keepBatch" hidden>모두 담기</button><button id="storeTip">보관하기</button><button id="useTip" class="primary">이 붓 쓰기</button></div></div>
  <div class="rackStatus" id="rackStatus" role="status"></div>
 </section>
 <section class="tipMaker" id="tipMaker" hidden>
  <div class="rackHead"><h3>붓끝 그리기</h3><button id="endMaker">돌아가기</button></div>
  <div class="makerPaper"><canvas id="makePad" width="480" height="480" aria-label="붓으로 만들 모양 그리기"></canvas></div>
  <div class="makerControls"><button id="makeUndo" aria-label="마지막 선 지우기">${icon('undo')}</button>
   <button id="makeErase" aria-pressed="false">지우개</button><button id="clearPad">모두 지우기</button></div>
  <div id="makeWidth"></div>
  <div class="rackStatus" id="makeGuide" role="status">흰 칸에 그린 모양이 새 붓끝이 돼요.</div>
  <button class="primary" id="testNewTip">이 모양 시험하기</button>
 </section>`
}
function openRack(my=false){
 const root=$('rackList'),input=$('brushFile'),pad=$('trial'),status=$('rackStatus')
 const alive=()=>dialog.open&&root.isConnected&&$('rackList')===root
 const samples=brushRack.samples??=Tips.starters()
 const original=doc?.tips?.[selectedTip]
 const query=$('tipQuery'),scope=$('tipScope')
 let batch=brushRack.drafts,list=[],index=0,t,player,trialStroke,reverse=false,busy=false,confirmDelete=false
 function mode(my){
  $('myTab').setAttribute('aria-pressed',my);$('basicsTab').setAttribute('aria-pressed',!my)
  $('myTab').classList.toggle('active',my);$('basicsTab').classList.toggle('active',!my)
  $('myTab').closest('.brushRoom').classList.toggle('mySelected',my)
 }
 mode(my||activeNib==='custom')
 on('basicsTab',()=>mode(false));on('myTab',()=>mode(true))
 const saved=a=>brushRack.items.find(x=>Tips.same(a,x))
 function rebuild(reset=false){
  if(reset){query.value='';scope.value=''}
  const term=(query.value||'').trim().toLowerCase()
  list=[...batch,...brushRack.items,...samples]
  if(activeNib==='custom'&&original&&!list.some(x=>Tips.same(x,original)))list.push(original)
  if(scope.value==='saved')list=brushRack.items
  if(scope.value==='sample')list=samples
  if(scope.value==='fav')list=brushRack.items.filter(x=>x.favorite===true)
  if(scope.value==='recent')list=brushRack.items.filter(x=>Number.isFinite(x.used)).sort((a,b)=>b.used-a.used)
  if(scope.value==='trial')list=batch.filter(a=>!saved(a))
  list=list.filter((x,i,all)=>x.name.toLowerCase().includes(term)&&all.findIndex(y=>Tips.same(x,y))===i)
  $('keepBatch').hidden=batch.length<2||!!term||!!scope.value
  $('undoTip').hidden=!brushRack.removed
  $('retryRack').hidden=!brushRack.sessionOnly
 }
 function search(){
  if(busy)return
  rebuild();$('tipEdit').hidden=!list.length
  if(list.length)return choose(0)
  t=null;root.replaceChildren();$('rackCount').textContent='0개'
  $('rackNext').disabled=$('rackPrev').disabled=true
  $('tipState').textContent='찾는 붓이 없어요'
  status.textContent='검색어를 지우거나 모든 붓을 선택해 보세요.'
 }
 query.oninput=scope.onchange=search
 function sampleStroke(blank=false){
  const w=pad.width,h=pad.height
  player=new Paint(pad,w,h,new Uint8ClampedArray(w*h*4))
  player.tips=[t];player.rgb.fill(255);trialStroke=null
  const dark=color&&hex(color).reduce((a,b)=>a+b,0)>570
  if(dark)player.rgb.fill(47)
  if(!blank){
   const state={}
   let last
   for(let i=0;i<=70;i++){
    const q={x:64+i*8.3,y:86+34*Math.sin(2.7*Math.PI*i/70)}
    practice(state,last,q,.76)
    last=q
   }
  }
  player.light();$('trialHelp').hidden=false
 }
 function practice(state,last,q,power){
  Tips.walk(state,last,q,t,76,(pt,a)=>player.impact({...pt,tool:5,tip:0,a,power,r:38*PenInput.size(state.input,'custom'),color:hex(color||'#326da5')}))
 }
 function trialMove(e){
  const b=pad.getBoundingClientRect()
  const q={x:(e.clientX-b.left)*pad.width/b.width,y:(e.clientY-b.top)*pad.height/b.height}
  PenInput.update(trialStroke.input,e)
  practice(trialStroke,trialStroke.last,q,trialStroke.input.value??.82)
  trialStroke.last=q;player.light()
 }
 pad.onpointerdown=e=>{
  if(!t||busy||trialStroke||e.button!==0||PenInput.ignore(e))return
  e.preventDefault();pad.setPointerCapture(e.pointerId)
  if(!$('trialHelp').hidden)sampleStroke(true)
  $('trialHelp').hidden=true;trialStroke={id:e.pointerId,input:PenInput.begin(e)};trialMove(e)
 }
 pad.onpointermove=e=>{if(trialStroke?.id===e.pointerId)trialMove(e)}
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(trialStroke?.id===e.pointerId)trialStroke=null}
 on('freshTrial',()=>sampleStroke(true))
 function display(msg=''){
  const page=Math.floor(index/6)*6
  root.replaceChildren()
  for(let i=page;i<Math.min(page+6,list.length);i++){
   const b=document.createElement('button'),c=canvas(64,64),title=document.createElement('span')
   title.textContent=(saved(list[i])?.favorite?'★ ':'')+list[i].name;b.title=title.textContent
   b.setAttribute('aria-pressed',i===index)
   const mini=new Paint(c,64,64,new Uint8ClampedArray(64*64*4))
   mini.tips=[{...list[i],flow:100}];mini.rgb.fill(255)
   mini.impact({tool:5,tip:0,x:32,y:32,r:29,a:0,power:1,color:hex(['#3668ab','#bd427b','#238479'][i%3])})
   mini.light();b.append(c,title);root.append(b)
   b.onclick=()=>{if(!busy)choose(i)}
  }
  $('rackCount').textContent=(index+1)+' / '+list.length
  $('rackPrev').disabled=page===0;$('rackNext').disabled=page+6>=list.length
  const item=saved(list[index])
  $('tipEdit').hidden=false
  $('forgetTip').hidden=!item
  $('favTip').textContent=item?.favorite?'★':'☆'
  $('favTip').setAttribute('aria-pressed',!!item?.favorite)
  $('tipState').textContent=(item?'보관됨':batch.includes(list[index])?'시험 중 · 아직 저장 전':original===list[index]?'작품 속 붓':'예제 붓')+' · '+brushRack.items.length+'/48 보관'
  $('storeTip').textContent=item?'변경 저장':'보관하기'
  $('useTip').textContent=item?'이 붓 쓰기':'저장하고 쓰기'
  $('forgetTip').textContent='삭제';confirmDelete=false
  $('tipTurn').setAttribute('aria-pressed',t.turn);$('tipInvert').setAttribute('aria-pressed',reverse)
  status.textContent=msg||(brushRack.sessionOnly?'보관함을 읽지 못했어요. 다시 읽거나 GBR로 저장하세요.':'BRUSH · BRUSHSET · ABR · GBR · PNG에서 붓끝을 가져와요.')
 }
 function choose(i,msg){
  index=i;t={...list[i]};reverse=false
  $('tipName').value=t.name
  const sliders=$('tipSliders');sliders.replaceChildren()
  for(const [key,title,hi] of [['spacing','간격',150],['flow','진하기',100]]){
   sliders.append(range('tip-'+key,title,t[key],5,hi,'%',n=>{t[key]=n;sampleStroke()}))
  }
  display(msg);sampleStroke()
 }
 on('rackPrev',()=>choose(Math.max(0,Math.floor(index/6)*6-6)))
 on('rackNext',()=>choose(Math.min(list.length-1,Math.floor(index/6)*6+6)))
 on('tipTurn',()=>{t.turn=!t.turn;$('tipTurn').setAttribute('aria-pressed',t.turn);sampleStroke()})
 on('tipInvert',()=>{
  const a=Tips.pixels(list[index])
  reverse=!reverse
  if(reverse&&a.every(x=>x===255)){reverse=false;status.textContent='이 붓은 반전하면 빈 모양이 돼요.';return}
  t={...t,mask:reverse?BrushIO.enc(a.map(v=>255-v)):list[index].mask}
  $('tipInvert').setAttribute('aria-pressed',reverse);sampleStroke()
 })
 function lock(v){
  busy=v;root.closest('.myShelf').inert=v
 }
 function chosen(){return {...t,name:BrushIO.label($('tipName').value)}}
 async function change(build,after){
  if(busy)return
  lock(true)
  try{
   if(!await loadRack()){
    $('retryRack').hidden=false;status.textContent='내 붓을 읽지 못해요. 다시 읽거나 GBR로 저장하세요.';return
   }
   const items=brushRack.items.slice(),result=build(items)
   if(!result)return
   if(items.length>48){status.textContent='내 붓은 48개까지예요. 쓰지 않는 붓을 삭제해 주세요.';return}
   if(!await persistRack(items)){status.textContent='저장에 실패했어요. 기존 붓은 그대로예요. 공간을 확인해 주세요.';return}
   after(result)
  }finally{lock(false)}
 }
 function refreshList(tip,msg){
  if(!alive())return
  rebuild(true);choose(Math.max(0,list.findIndex(a=>Tips.same(a,tip))),msg)
 }
 function store(use=false,fav=false){
  if(!t)return
  const tip=chosen(),was=list[index]
  if(use&&doc.tips?.length>=128&&!doc.tips.some(a=>Tips.same(a,tip))){
   status.textContent='한 작품에서 사용하는 붓 모양은 128개까지예요.';return
  }
  return change(items=>{
   const idx=items.findIndex(x=>Tips.same(x,was)),other=items.findIndex(x=>Tips.same(x,tip))
   if(idx>=0&&other>=0&&idx!==other){status.textContent='같은 붓이 있어요. 다른 이름을 골라 주세요.';return}
   const old=items[idx>=0?idx:other]
   tip.favorite=fav?!old?.favorite:!!old?.favorite
   if(use)tip.used=Date.now()
   else if(old?.used)tip.used=old.used
   if(old)items[items.indexOf(old)]=tip
   else items.unshift(tip)
   return tip
  },tip=>{
   brushRack.drafts=batch=batch.filter(a=>!Tips.same(a,was))
   if(use&&alive()&&selectImported(tip))note(tip.name+' · 내 붓으로 그려요')
   else refreshList(tip,'내 붓에 저장했어요.')
  })
 }
 on('useTip',()=>store(true))
 on('storeTip',()=>store())
 on('favTip',()=>store(false,true))
 on('keepBatch',()=>{
  const rows=batch.map(a=>a===list[index]?chosen():a)
  return change(items=>{
   for(const a of rows.slice().reverse())if(!items.some(b=>Tips.same(a,b)))items.unshift(a)
   return true
  },()=>{brushRack.drafts=batch=[];refreshList(rows[0],'내 붓에 담았어요.')})
 })
 on('forgetTip',()=>{
  if(!confirmDelete){
   confirmDelete=true;$('forgetTip').textContent='삭제 확인'
   status.textContent='보관함에서만 지워요. 이미 그린 그림은 남아요. 다시 누르면 삭제돼요.';return
  }
  const remove=list[index]
  return change(items=>{
   const at=items.findIndex(a=>Tips.same(a,remove))
   if(at>=0)return {tip:items.splice(at,1)[0],at}
  },removed=>{
   brushRack.removed=removed
   brushRack.drafts=batch=batch.filter(a=>!Tips.same(a,remove))
   if(activeNib==='custom'&&Tips.same(doc.tips?.[selectedTip],remove)){
    const oldTool=tool
    if(magic)endMagic()
    nibSizes.custom=settings[5][0];activeNib='pencil';settings[5][0]=nibSizes.pencil
    selectTool(oldTool);save()
   }
   refreshList(null,'보관함에서 지웠어요. 마지막 삭제는 앱을 닫기 전까지 취소할 수 있어요.')
  })
 })
 on('undoTip',()=>change(items=>{
  const {tip,at}=brushRack.removed
  if(!saved(tip))items.splice(at,0,tip)
  return tip
 },tip=>{brushRack.removed=null;refreshList(tip,'붓을 다시 담았어요.')}))
 on('retryRack',async()=>{
  if(await loadRack())refreshList(null,'내 붓을 다시 읽었어요.')
  else status.textContent='내 붓을 아직 읽을 수 없어요. 잠시 후 다시 시도해 주세요.'
 })
 function drafts(rows){
  const next=[...rows,...batch.filter(a=>!rows.some(b=>Tips.same(a,b)))]
  if(next.length>24&&!confirm('시험 중인 붓은 24개까지예요. 가장 오래된 임시 붓을 빼고 새 붓을 볼까요?'))return false
  brushRack.drafts=batch=next.slice(0,24);rebuild(true);return true
 }
 on('gbrOut',()=>{
  const tip=chosen(),a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([BrushIO.writeGBR(tip)],{type:'application/octet-stream'}))
  a.href=url;a.download=tip.name.replace(/[\\/:*?"<>|]/g,'_')+'.gbr'
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
  status.textContent='GBR에는 붓끝과 간격이 담겨요. 공유할 수 있는 붓만 나눠 주세요.'
 })
 on('makeTip',()=>{
  const panel=root.closest('.myShelf')
  panel.hidden=true;$('tipMaker').hidden=false
  editTip(draft=>{
   panel.hidden=false;$('tipMaker').hidden=true
   if(!draft)return
   if(drafts([draft]))choose(0,'직접 그린 붓이에요. 이름을 붙이고 시험해 보세요.')
  })
 })
 on('bringBrush',()=>{input.value='';input.click()})
 input.onchange=async()=>{
  if(!alive()||busy||!input.files?.length)return
  const files=Array.from(input.files).slice(0,BrushIO.maxBatch)
  const skipped=input.files.length-files.length
  input.value=''
  lock(true);status.textContent='붓 모양을 읽고 있어요…'
  const imported=[]
  let missed=skipped,error='',bytes=0
  try{
   for(const file of files){
    if(!alive())return
    bytes+=file.size
    if(bytes>48*1024*1024||imported.length>=BrushIO.maxBatch){
     missed++;error='한 번에 48MB, 붓끝 24개까지 읽어요.';break
    }
    try{
     const result=await BrushIO.read(file)
     missed+=result.missed
     for(const a of result.tips){
      if(imported.length>=BrushIO.maxBatch){missed++;break}
      if(!imported.some(b=>Tips.same(a,b)))imported.push(a)
     }
    }catch(e){missed++;error=/[가-힣]/.test(e.message)?e.message:'이 붓을 열 수 없어요. 붓을 한 번 찍은 PNG도 사용할 수 있어요.'}
   }
   if(!alive())return
   if(!imported.length){status.textContent=error||'사용할 수 있는 붓끝이 없어요.';return}
   if(!drafts(imported))return
   choose(0,imported.length+'개를 읽었어요. '+(missed||imported.length===24?'일부는 생략될 수 있어요. ':'')+'시험 중인 붓은 앱을 닫기 전에 보관해 주세요.')
  }finally{if(alive())lock(false)}
 }
 const clearInput=input.onchange
 dialog.addEventListener('close',()=>{
  if(input.onchange===clearInput)input.onchange=null
  if($('rackList')===root&&!dialog.open)$('content').replaceChildren()
 },{once:true})
 lock(true);status.textContent='내 붓을 불러오고 있어요…'
 loadRack().then(()=>{
  if(!alive())return
  lock(false);rebuild()
  choose(activeNib==='custom'?Math.max(0,list.findIndex(a=>Tips.same(a,original))):0)
 })
}

// Independent scratchpad. Do not put trial marks or undo operations into a work.
function editTip(done){
 const pad=$('makePad'),ctx=pad.getContext('2d',{willReadFrequently:true}),n=pad.width
 let active=null,width=30,erase=false,undo=[],cleared=false
 function restore(){
  cleared=false
  ctx.clearRect(0,0,n,n)
  if(undo.length)ctx.putImageData(undo.at(-1),0,0)
  $('makeUndo').disabled=!undo.length
  $('testNewTip').disabled=!undo.length
 }
 restore()
 $('makeWidth').replaceChildren(range('makeRadius','굵기',width,4,120,' px',v=>width=v))
 function eraser(on){erase=on;$('makeErase').setAttribute('aria-pressed',on)}
 eraser(false)
 $('makeGuide').textContent='흰 칸에 그린 모양이 새 붓끝이 돼요.'
 function mark(e){
  const b=pad.getBoundingClientRect(),x=(e.clientX-b.left)*n/b.width,y=(e.clientY-b.top)*n/b.height
  ctx.save()
  ctx.strokeStyle=ctx.fillStyle='#29344e'
  ctx.globalCompositeOperation=erase?'destination-out':'source-over'
  ctx.lineCap='round';ctx.lineWidth=width
  ctx.beginPath()
  if(active.last){
   ctx.moveTo(active.last.x,active.last.y);ctx.lineTo(x,y);ctx.stroke()
  }else{
   ctx.arc(x,y,width*.5,0,Math.PI*2);ctx.fill()
  }
  ctx.restore();active.last={x,y}
 }
 pad.onpointerdown=e=>{
  if(active||e.button!==0)return
  e.preventDefault();pad.setPointerCapture(e.pointerId)
  active={id:e.pointerId};mark(e)
 }
 pad.onpointermove=e=>{if(active?.id===e.pointerId)mark(e)}
 pad.onpointerup=e=>{
  if(active?.id!==e.pointerId)return
  mark(e);active=null;cleared=false
  undo.push(ctx.getImageData(0,0,n,n));if(undo.length>18)undo.shift()
  $('makeUndo').disabled=false;$('testNewTip').disabled=false
 }
 pad.onpointercancel=pad.onlostpointercapture=e=>{if(active?.id===e.pointerId){active=null;restore()}}
 on('makeUndo',()=>{if(!cleared)undo.pop();restore()})
 on('makeErase',()=>eraser(!erase))
 on('clearPad',()=>{cleared=true;ctx.clearRect(0,0,n,n);eraser(false);$('testNewTip').disabled=true})
 on('endMaker',()=>{undo=[];active=null;done(null)})
 on('testNewTip',()=>{
  const data=ctx.getImageData(0,0,n,n).data
  let l=n,r=-1,top=n,b=-1
  for(let i=3;i<data.length;i+=4)if(data[i]){
   const k=i>>2,x=k%n,y=Math.floor(k/n)
   l=Math.min(x,l);r=Math.max(r,x);top=Math.min(top,y);b=Math.max(b,y)
  }
  if(r<0){$('makeGuide').textContent='먼저 모양을 하나 그려 주세요.';return}
  const w=r-l+1,h=b-top+1
  const src=ctx.getImageData(l,top,w,h).data
  const a=Uint8Array.from({length:w*h},(_,i)=>src[i*4+3])
  undo=[];active=null
  done(BrushIO.tip('내가 그린 붓',BrushIO.normalize(a,w,h),95,100,false))
 })
}
