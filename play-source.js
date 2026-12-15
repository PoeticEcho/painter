'use strict'
// A reference belongs to one immutable history event. Marks store sampled
// colours so replay never has to decode a previous photograph.
function hasPlay(groups,desk){
 return !!desk.playMode||[groups,desk.future||[]].some(rows=>rows.some(([p])=>p.spawn||p.edit?.kind==='source'||p.playInk))
}
function validateSource(e){
 if(!e||!['photo','art','original'].includes(e.origin)||!Number.isInteger(e.w)||!Number.isInteger(e.h)||e.w<1||e.h<1||Math.max(e.w,e.h)>4096||e.w*e.h>4194304)return false
 const n=e.w*e.h*4
 return typeof e.bytes==='string'&&e.bytes.length===4*Math.ceil(n/3)&&! /[^a-zA-Z0-9+/=]/.test(e.bytes)&&e.bytes.indexOf('=')===(n%3?e.bytes.length-(3-n%3):-1)&&!e.before&&!e.after
}
playRoom=(()=>{
 let source=null,data=null,mode='',layer=-1,peek=null
 const bar=$('playBar')
 function sync(){
  bar.hidden=tool>=4||!doc
  if(bar.hidden){$('auto').textContent='사진 색';return}
  const picture=mode==='source'||!mode&&!color
  for(const [id,on] of [['playDirect',!picture],['playImage',picture]]){
   $(id).setAttribute('aria-pressed',String(on))
  }
  $('playImage').textContent=picture?(source?.origin==='art'?'지금 그림':source?'사진 색':color?'그림 색':'원본 색'):'그림 색'
  $('playChange').hidden=!source
  $('playView').disabled=layer<0
  $('playWipe').disabled=layer<0
  $('auto').disabled=false
  $('auto').textContent='그림 색'
  $('auto').classList.toggle('active',picture)
  $('fixed').classList.toggle('active',!picture)
  if(mode==='source'){
   document.documentElement.style.setProperty('--ink-face','conic-gradient(#fa6942,#f5cf49,#37c593,#488bfe,#c36de6,#fa6942)')
   $('railInk').textContent=source?.origin==='art'?'그림 색':'사진 색'
   $('inkName').textContent='찍은 위치의 색'
  }
 }
 function read(e){
  if(source===e&&data)return
  const raw=atob(e.bytes)
  if(raw.length!==4*e.w*e.h)throw Error('색 원본 오류')
  const next=new Uint8ClampedArray(raw.length)
  for(let i=0;i<raw.length;i++)next[i]=raw.charCodeAt(i)
  source=e;data=next
  const c=$('playMini');c.width=44;c.height=44
  const ctx=c.getContext?.('2d')
  if(ctx?.drawImage)ctx.drawImage(view(),0,0,44,44)
 }
 function view(){
  const c=canvas(source.w,source.h),ctx=c.getContext('2d'),a=ctx.createImageData(c.width,c.height)
  a.data.set(data);ctx.putImageData(a,0,0);return c
 }
 function restore(choice){
  layer=-1;let next=null
  for(const [p] of historyList){
   if(p.spawn)layer=p.layer
   if(p.edit?.kind==='remove'&&p.layer===layer)layer=-1
   if(p.edit?.kind==='source')next=p.edit
  }
  if(next)read(next)
  else source=data=null
  mode=choice==='source'&&source?'source':choice?'manual':''
  syncInk()
 }
 function choose(next){
  if(down||switching)return
  if(next==='source'&&!source)return menu()
  mode=next
  if(next==='manual'&&!color)setColor(lastInk)
  drawer(false);syncInk();save()
 }
 function adopt(c,origin){
  if(down||switching)return
  if(historyList.filter(g=>g[0].edit?.kind==='source').length>=32)return note('색 원본은 32개까지예요. 사본에서 이어 주세요.')
  const raw=c.getContext('2d').getImageData(0,0,c.width,c.height).data
  let bytes=''
  for(let i=0;i<raw.length;i+=49152)bytes+=btoa(String.fromCharCode(...raw.subarray(i,i+49152)))
  if(historyList.reduce((n,g)=>n+(g[0].edit?.bytes?.length||0),bytes.length)>48*1024*1024)return note('색 원본이 가득 찼어요. 작품을 저장하고 사본에서 이어 주세요.')
  const e={kind:'source',w:c.width,h:c.height,origin,bytes,prior:mode}
  if(!validateSource(e))return note('이 그림을 색 원본으로 사용할 수 없어요.')
  Atelier.commit(e,doc.layers.active)
  if(historyList.at(-1)?.[0].edit!==e)return
  read(e);choose('source');note('두드린 곳의 색이 나와요')
 }
 function menu(){
  if(down||switching||!doc)return
  finish();drawer(false);original(false)
  const blank=doc.manual&&doc.mode==='paper'&&!historyList.some(([p])=>!p.edit||p.edit.kind!=='source')
  modal('어디에서 색을 가져올까요?',`<div class="srcGrid"><button id="fromDrawing"><canvas id="srcThumb"></canvas>`+(source?'지금 그림으로 갱신':'지금 그림으로 놀기')+`</button><button id="fromFile">`+icon('plus')+`사진 불러오기</button></div><input hidden id="chooseRef" type="file" accept="image/jpeg,image/png"><p id="srcMessage">`+(blank?'그림을 먼저 그리거나 사진을 골라 주세요.':'지금 보이는 그림을 기억해요. 놀이 자국은 따로 지울 수 있어요.')+`</p>`+(!doc.manual?'<button id="fromOriginal">처음 사진으로 놀기</button>':'')+'<p>색 원본은 작품 파일에 함께 저장돼요. 내보낸 그림에는 놀이 자국만 더해져요.</p>')
  const owner=doc,input=$('chooseRef'),thumb=$('srcThumb')
  thumb.width=160;thumb.height=100;thumb.getContext('2d').drawImage(art,0,0,160,100)
  $('fromDrawing').disabled=blank
  on('fromDrawing',()=>adopt(paint.output(false,true),'art'))
  if(!doc.manual)on('fromOriginal',()=>fitPhoto(photo,'original'))
  on('fromFile',()=>input.click())
  input.onchange=async()=>{
   const f=input.files[0];input.value=''
   if(!f)return
   let url
   try{
    if(f.size>24*1048576)throw Error()
    imageBounds(new Uint8Array(await f.slice(0,1048576).arrayBuffer()))
    url=URL.createObjectURL(f)
    const img=await load(url)
    if(owner===doc&&dialog.open&&input.isConnected)fitPhoto(img,'photo')
   }catch{if(input.isConnected)$('srcMessage').textContent='24MB 이하의 JPG 또는 PNG를 다시 골라 주세요.'}
   finally{if(url)URL.revokeObjectURL(url)}
  }
 }
 function fitPhoto(img,origin){
  modal('색으로 쓸 부분을 맞춰요','<canvas id="refFit"></canvas><div class="seg"><button id="refFill">가득 채우기</button><button id="refAll">전체 보기</button><button id="refReset">초기화</button></div><input aria-label="사진 확대" type="range" min="1" max="500" id="refScale"><p>사진을 끌거나 두 손가락으로 확대해요. 빈 곳에서는 물감이 나오지 않아요.</p><button id="refGo" class="primary">색으로 쓰기</button>')
  const c=$('refFit'),w=c.width=paint.w,h=c.height=paint.h,ctx=c.getContext('2d')
  const min=Math.min(w/img.width,h/img.height),fill=Math.max(w/img.width,h/img.height)/min
  let x,y,z;const fingers=new Map(),slider=$('refScale')
  slider.max=Math.ceil(fill*400);slider.min=100
  function draw(){
   const W=img.width*z*min,H=img.height*z*min
   x=clamp(x,Math.min(w/2,w-W/2),Math.max(w/2,W/2));y=clamp(y,Math.min(h/2,h-H/2),Math.max(h/2,H/2))
   ctx.clearRect(0,0,w,h);ctx.drawImage(img,x-W/2,y-H/2,W,H);slider.value=z*100
  }
  function reset(v){x=w/2;y=h/2;z=v;draw()}
  slider.oninput=()=>{z=+slider.value/100;draw()}
  on('refAll',()=>reset(1));on('refFill',()=>reset(fill));on('refReset',()=>reset(fill))
  on('refGo',()=>adopt(c,origin))
  const gap=()=>{const [a,b]=fingers.values();return b?Math.hypot(a.x-b.x,a.y-b.y):0}
  c.onpointerdown=e=>{if(fingers.size<2){c.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e)}}
  c.onpointermove=e=>{
   const prev=fingers.get(e.pointerId);if(!prev)return
   const g=gap(),r=c.getBoundingClientRect()
   fingers.set(e.pointerId,e)
   if(g)z=clamp(z*gap()/g,1,fill*4)
   x+=(e.x-prev.x)*w/r.width/fingers.size;y+=(e.y-prev.y)*h/r.height/fingers.size;draw()
  }
  c.onlostpointercapture=c.onpointerup=c.onpointercancel=e=>fingers.delete(e.pointerId)
  reset(fill)
 }
 function sample(x,y,r){
  let a=0,b=0,c=0,n=0
  for(const u of [-1,0,1])for(const v of [-1,0,1]){
   const i=Math.floor((x+u*r)*source.w/paint.w),j=Math.floor((y+v*r)*source.h/paint.h)
   if(i<0||j<0||i>=source.w||j>=source.h)continue
   const k=4*(j*source.w+i),alpha=data[k+3]
   n+=alpha;a+=data[k]*alpha;b+=data[k+1]*alpha;c+=data[k+2]*alpha
  }
  return n?[a,b,c].map(t=>Math.round(t/n)):null
 }
 function mark(p){
  if(!mode)return true
  if(paint.zones){
   p.zone=paint.zones[Math.floor(down.start.y)*paint.w+Math.floor(down.start.x)]
   if(!p.zone)return false
  }
  if(mode==='source'){
   const main=sample(p.x,p.y,0)
   if(!main)return false
   document.documentElement.style.setProperty('--ink-face','rgb('+main+')')
   p.color=main
   p.playInk=[]
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)p.playInk.push(sample(p.x+i*p.r*.65,p.y+j*p.r*.65,p.r*.08)||main)
  }
  if(layer<0&&!down.spawn){
   const before=Atelier.state(doc.layers),after=Atelier.state(before),i=Atelier.nextSlot(before)
   after.order.push(i);after.names[i]='물감 놀이';after.show[i]=true;after.locked[i]=false;after.strength[i]=100
   down.spawn={kind:'add',before,after}
   p.spawn=down.spawn;paint.layers=after
  }
  p.layer=layer<0?down.spawn.after.order.at(-1):layer
  return true
 }
 function ready(){
  if(!mode)return true
  if(layer<0&&Atelier.nextSlot(doc.layers)<0){
   nextPage();$('flattenOnly').hidden=true;$('makePage').textContent='보관하고 사본에서 놀기';return false
  }
  if(layer>=0&&(!doc.layers.show[layer]||doc.layers.locked[layer])){note('물감 놀이 층을 보이게 하고 잠금을 풀어 주세요.');return false}
  return true
 }
 function end(ok){
  if(!down?.spawn)return
  if(ok){doc.layers=paint.layers;layer=down.spawn.after.order.at(-1);sheetIndicator();sync()}
  else{paint.layers=doc.layers;if(paint.extra)delete paint.extra[down.spawn.after.order.at(-1)];paint.light()}
 }
 function unpeek(){
  if(!peek)return
  peek.remove();peek=null
 }
 function compare(e,ref){
  if(down||peek||!paint||ref&&!source||!ref&&layer<0)return
  finish();e.currentTarget.setPointerCapture(e.pointerId)
  if(ref)peek=view()
  else{
   const old=paint.layers
   try{paint.layers=Atelier.state(old);paint.layers.show[layer]=false;peek=paint.output()}
   finally{paint.layers=old}
  }
  peek.id='playPeek';$('frame').append(peek)
 }
 for(const [id,ref] of [['playView',false],['playMini',true]]){
  const b=$(id);b.onpointerdown=e=>compare(e,ref);b.onpointerup=b.onpointercancel=b.onlostpointercapture=unpeek
 }
 window.addEventListener('blur',unpeek)
 on('playDirect',()=>choose('manual'));on('playImage',()=>choose('source'));on('swapRef',menu)
 on('playWipe',()=>{
  if(layer<0||down||!ready())return
  if(paintedSamples>=600000)return nextPage()
  modal('놀이 자국만 지울까요?','<p>원래 그림은 남아요. 위쪽 이전 버튼으로 되돌릴 수 있어요.</p><button id="wipeYes" class="primary">놀이 층 비우기</button>')
  on('wipeYes',()=>{
   finish();const p={x:0,y:0,a:0,r:1,tool:4,power:1,vis:0,splash:0,seed:0,color:null,cols,layer,clear:true}
   RecentPaint.clear();paint.impact(p);paint.light();historyList.push([p]);future=[];paintedSamples++;controls();dialog.close();save()
  })
 })
 return {sync,choose,restore,ready,mark,end,get mode(){return mode},get peek(){return !!peek},
  direct(){if(mode)mode='manual'},
  enter(){if(!mode&&color)mode='manual';sync()},
  navigate(p,f){restore(p.edit?.kind==='source'?(f?'source':p.edit.prior):mode)}
 }
})()
