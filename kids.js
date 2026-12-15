'use strict'
// Paths are shared by the buttons and the raster stamp masks.
const motifs={
 star:['별','#ffd460','M50 2L64 33L98 37L73 60L80 94L50 77L20 94L27 60L2 37L36 33Z'],
 heart:['하트','#ff8392','M50 93C38 83 3 58 3 33C3 5 36 -1 50 21C64 -1 97 5 97 33C97 58 62 83 50 93Z'],
 flower:['꽃','#fca6da','M31 29C24 -6 76 -6 69 29C102 12 108 66 77 60C106 88 55 113 50 74C45 113 -6 88 23 60C-8 66 -2 12 31 29ZM38 49A12 12 0 1 0 62 49A12 12 0 1 0 38 49'],
 paw:['발바닥','#e9b583','M14 77Q14 67 29 54Q50 28 71 54Q86 67 86 77C86 109 61 88 50 88S14 109 14 77ZM23 21a11 15 0 1 0 22 0a11 15 0 1 0 -22 0M55 21a11 15 0 1 0 22 0a11 15 0 1 0 -22 0M2 41a9 12 0 1 0 18 0a9 12 0 1 0 -18 0M80 41a9 12 0 1 0 18 0a9 12 0 1 0 -18 0'],
 music:['음표','#bda9ff','M28 67V16L91 4V70C91 90 52 94 52 74C52 62 67 55 79 58V29L40 37V80C40 98 3 103 3 84Q3 65 28 67Z'],
 cloud:['구름','#99ddff','M24 81C-5 81 -5 45 16 42C19 11 58 5 68 33Q86 31 86 50C105 56 99 81 81 81Z']
}
const specials={starshower:'스타샤워',mandala:'만다라',mirror:'거울 펜',petals:'꽃무늬 펜',rainbow:'무지개 펜',starlight:'별빛 펜',bubbles:'거품 펜',garland:'꽃길 펜',stream:'리본 펜',confetti:'색종이 펜',snow:'눈꽃 펜'}
const modeLabel=v=>specials[v]||shapeNames[v]||motifs[v.slice(6)][0]+' 도장'
function endMagic(){
 $('roseGear').hidden=true
 if(magic.startsWith('stamp')){stampSize=settings[5][0];settings[5][0]=penSize}
 else if(Object.hasOwn(specials,magic)){wonderSizes[magic]=settings[5][0];settings[5][0]=penSize}
 magic='';$('axis').replaceChildren();$('axis').className='';$('play').classList.remove('on');document.body.classList.remove('rainbow')
}
function activate(v,silent=false){
 selectTool(5)
 const stamp=v.startsWith('stamp'),special=Object.hasOwn(specials,v)
 if(stamp||special){
  penSize=settings[5][0];settings[5][0]=stamp?stampSize:wonderSizes[v];selectTool(5)
 }
 setColor(color||lastInk);magic=v;updateSize();syncInk()
 $('play').classList.toggle('on',!!shapeNames[v]);$('axis').className=v
 if(v==='mandala'){Patterns.guide();Patterns.syncGear()}
 document.body.classList.toggle('rainbow',v==='rainbow')
 $('toolTitle').textContent=v?modeLabel(v):penName()
 if(stamp||special){
  const btn=$(stamp?'stampTool':'wonderTool')
  $('tool5').classList.remove('active');$('tool5').setAttribute('aria-pressed','false')
  btn.classList.add('active');btn.setAttribute('aria-pressed','true')
  $('penMenu').textContent=stamp?'도장 고르기':'신기한 펜 고르기'
  if(stamp){
   lastStamp=v.slice(6);$('stampTool').innerHTML=stickerSVG(lastStamp)+'도장'
  }
 }
 original(false)
 if(silent)return
 dialog.close()
 note(shapeNames[v]?'손을 대고 끌어서 모양을 만들어요':stamp?(stampTrail?'꾹 누르고 밀면 도장이 줄줄이 찍혀요':'원하는 곳에 톡! 막대로 크기를 바꿔요'):v?tips[v]:'그리기 도구로 돌아왔어요')
}
function playMenu(){Toolbox.show()}
on('play',playMenu)
on('dropper',()=>{
 original(false);drawer(false);setPicking(true)
 note('그림에서 원하는 색을 톡! 도구를 누르면 취소돼요',4200)
})
function transformPen(p,j,n){
 if(!j)return {x:p.x,y:p.y}
 if(n===2)return {x:paint.w-1-p.x,y:p.y}
 const cx=(paint.w-1)/2,cy=(paint.h-1)/2,a=tau*j/n,c=Math.cos(a),s=Math.sin(a)
 return {x:cx+c*(p.x-cx)-s*(p.y-cy),y:cy+s*(p.x-cx)+c*(p.y-cy)}
}
function drawPen(q,power,from){
 if(!magic&&activeNib==='custom'){Tips.draw(q,power,from);return}
 if(magic==='mandala'||magic==='starshower'){Patterns.draw(q,power,from);return}
 if(isTrail()){drawTrail(q,power,from);return}
 const p=point(q,0,power),n=magic==='mirror'?2:magic==='petals'?6:1
 if(!magic){p.nib=activeNib;p.begin=!down.list.length}
 PenInput.segment(p,down,magic?'felt':activeNib)
 if(!magic&&activeNib==='water'&&loadedPaint){
  p.recipe=loadedPaint
  const width=Pigment.params(loadedPaint).width
  p.r=Math.min(400,p.r*width)
  if(p.r0)p.r0=Math.min(400,p.r0*width)
 }
 // New marks opt in. Legacy work still replays with its original renderer.
 if(magic==='rainbow'||!magic&&['pencil','marker','water'].includes(activeNib)){
  p.sweep=true;p.begin=!down.list.length
  p.power0=down.lastStrength??(down.input?.start!=null?strength(down.input.start):power)
  down.lastStrength=power
  if(p.recipe?.brush.split){
   const pose=PenInput.orientation(down.input)
   if(pose)p.pose=pose
  }
 }
 if(magic==='rainbow'){
  p.spectrum=(down.distance||0)%660
  down.distance=(down.distance||0)+(from?Math.hypot(q.x-from.x,q.y-from.y):0)
  p.color=[0,2,4].map(i=>Math.round(154+101*Math.cos(tau*(down.distance/660-i/6))))
 }

 for(let j=0;j<n;j++){
  const b=transformPen(q,j,n),a=from?transformPen(from,j,n):b
  const pad=Math.max(p.r,p.r0||0)+5,l=Math.max(0,Math.floor(Math.min(a.x,b.x)-pad)),t=Math.max(0,Math.floor(Math.min(a.y,b.y)-pad))
  const r=Math.min(paint.w,Math.ceil(Math.max(a.x,b.x)+pad)),h=Math.min(paint.h,Math.ceil(Math.max(a.y,b.y)+pad))
  if(r<=l||h<=t)continue
  const op={...p,...b,from:a}
  if(paint.zones){
   const start=transformPen(down.start,j,n)
   op.zone=paint.zones[Math.floor(start.y)*paint.w+Math.floor(start.x)]||0
  }
  paint.impact(op);down.list.push(op);paint.lightLine(a,b,pad)
 }
}
const pages={dog:'멍멍 친구',fruit:'사과와 친구들',whale:'웃는 고래',garden:'웃는 꽃밭',cat:'방울 고양이',turtle:'바다 거북',dino:'아기 공룡',wings:'하트 나비',sub:'바닷속 탐험',orbit:'우주 여행',train:'칙칙폭폭',stars:'달빛 야영장',lotus:'연꽃 만다라',crystal:'눈꽃 보석',sunwheel:'햇살 수레바퀴'}
function sheets(onlyPatterns=false){
 const group=onlyPatterns===true,choices=Object.entries(pages).filter((_,i)=>!group||i>=12)
 modal('색칠 도안','<div class="studioLinks"><button id="toGallery">'+(group?'만다라로':'새 작품으로')+'</button><button id="myPage" >'+icon('plus')+'내 도안 열기</button></div><p>내 도안은 흰 종이에 진한 선으로 그린 JPG나 PNG를 골라요. 검은 선과 흰 칸으로 바꿔요.</p><div class="sheets patterns">'+choices.map(([id,title],i)=>'<button id="page-'+id+'"><img alt="" src="'+assetURL('assets/'+id+'.svg')+'">'+title+'<small>'+['쉬워요','보통','도전','만다라'][group?3:Math.floor(i/4)]+'</small></button>').join('')+'</div><p>페인트통으로 한 칸씩 채워요. 펜은 처음 손을 댄 칸 안에서만 그려져요.</p>')
 on('toGallery',group?Patterns.menu:gallery);on('myPage',()=>$('outlineFile').click())
 for(const [id,title] of choices)on('page-'+id,async()=>{
  if(await switchWork({title,src:'assets/'+id+'.svg',paper:'#ffffff',manual:true,template:true,mode:'photo',cols:60})){
   drawer(true,'color');note('색을 고르고 빈칸을 톡!')
  }
 })
}

// Keep the previous 'last' record compatible. Store thumbnails under a separate
// prefix so browsing the album never loads every photo and stroke history.
function newID(){return Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('')}
function thumbnail(){
 const ratio=260/Math.max(paint.w,paint.h),view=canvas(Math.max(1,Math.round(paint.w*ratio)),Math.max(1,Math.round(paint.h*ratio)))
 view.getContext('2d').drawImage(art,0,0,view.width,view.height)
 return {uid:doc.uid,title:doc.title,src:view.toDataURL('image/jpeg',.8),time:Date.now()}
}
function transaction(write,fn){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('work',write?'readwrite':'readonly')
  tx.onabort=()=>reject(tx.error)
  let request
  try{request=fn(tx.objectStore('work'))}catch(e){tx.abort();reject(e);return}
  tx.oncomplete=()=>resolve(request?.result)
 })
}
function archive(){return Journal.archive()}
let switching=false
// A single confirmation protects unsaved work. It never deletes an album entry.
function confirmDiscard(proceed,back,merge=false){
 modal(merge?'원본을 보관하지 않고 합칠까요?':'지금 그림을 버릴까요?',`<div class="miniPrompt workDecision confirmWork">
  <img id="decisionPreview" alt="지금 그리는 그림">
  <strong id="decisionTitle"></strong>
  <p>${merge?'보이는 그림만 남고 지금의 층과 편집 기록은 사라져요.':'보관하지 않은 내용은 <b>되돌릴 수 없어요.</b>'}<br>예전에 보관한 그림과 저장한 파일은 그대로 남아요.</p>
  <button id="undoDiscard">돌아가기</button>
  <button id="discardNow" class="discardChoice">${merge?'보관하지 않고 합치기':'<span aria-hidden="true">🗑️</span> 네, 버릴게요'}</button>
  <button id="stopDiscard">취소</button>
 </div>`)
 $('decisionPreview').src=thumbnail().src;$('decisionTitle').textContent=doc.title
 on('undoDiscard',back);on('discardNow',proceed);on('stopDiscard',()=>dialog.close())
}
function askBeforeSwitch(failed=false){
 // Await the same dialog so dependent actions (e.g. opening the cutout editor)
 // run only after the requested drawing has successfully replaced the old one.
 dialog.classList.remove('working');dialog.setAttribute('aria-busy','false')
 return new Promise(resolve=>{
  let settled=false
  function finishChoice(value){
   if(settled)return
   settled=true;dialog.onclose=null
   resolve(value)
  }
  function cancelChoice(){finishChoice('cancel');dialog.close()}
  function render(){
   const title=failed?'보관하지 못했어요':'지금 그림을 어떻게 할까요?'
   modal(title,`<div class="miniPrompt workDecision">
    <img id="decisionPreview" alt="지금 그리는 그림">
    <strong id="decisionTitle"></strong>
    <p>${failed?'작품 파일로 저장하거나, 보관하지 않고 넘어갈 수 있어요.':'보관하면 ‘내 그림’에서 다시 열 수 있어요.'}</p>
    ${failed?'<button id="keepLocal" class="primary">작품 파일로 저장</button>':'<button class="primary" id="keepCurrent">보관하고 계속</button>'}
    <button id="leave" class="discardChoice"><span aria-hidden="true">🗑️</span> 버리고 계속</button>
    <button id="stay">취소</button>
   </div>`)
   $('decisionPreview').src=thumbnail().src;$('decisionTitle').textContent=doc.title
   if(failed)on('keepLocal',()=>finishChoice('file'))
   else on('keepCurrent',()=>finishChoice('keep'))
   on('stay',cancelChoice)
   on('leave',()=>confirmDiscard(()=>finishChoice('discard'),render))
  }
  render()
  dialog.onclose=()=>{if(!dialog.open)finishChoice('cancel')}
 })
}
async function switchWork(data,actions=[],decision='ask',state=null,afterInstall=null){
 if(switching)return false
 switching=true;finish();cancel()
 try{
  const hasWork=doc&&!isPristine()
  if(decision==='ask')decision=hasWork?await askBeforeSwitch():'empty'
  if(decision==='cancel')return false
  dialog.classList.add('working')
  await Journal.flush()
  if(decision==='keep'&&hasWork){
   try{await archive()}catch{
    decision=await askBeforeSwitch(true)
    if(decision==='file'){saveWork();return false}
    if(decision!=='discard')return false
    dialog.classList.add('working')
   }
  }
  // install prepares the next bitmap off screen. Never delete the draft
  // up front. A failed decode must leave the old canvas and journal intact.
  await install(data,actions,state?.future)
  if(state)restoreDesk(state)
  if(afterInstall)afterInstall()
  await save();dialog.close()
  if(unsaved)note('자동 저장이 안 돼 다시 열면 이전 그림이 보일 수 있어요. 새 그림은 파일로 저장해 주세요.',5500)
  return true
 }catch{dialog.close();note('그림을 열 수 없어요. 다시 시도해 주세요.');return false}
 finally{dialog.classList.remove('working');switching=false}
}
function renameWork(){
 modal('그림 이름 바꾸기','<div class="rename"><input id="workName" aria-label="그림 이름" maxlength="64"><button class="primary" id="rename">이름 저장</button></div>')
 const name=$('workName');name.value=doc.title
 on('rename',()=>{
  if(!name.value.trim()){name.focus();return}
  doc.title=$('title').textContent=name.value.trim().slice(0,64);save();dialog.close();note('그림 이름을 바꿨어요')
 })
 name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('rename').click()}
}
async function openAlbum(){
 modal('내 그림','<div class="now"><img id="cover" alt=""><div><small>그리는 중</small><button id="editTitle"></button></div></div><div class="studioLinks"><button id="loadWork">파일 열기 · .impasto</button><button id="duplicate">복사해서 그리기</button></div><h3>이어 그리기</h3><div class="sheets album" id="pieces"></div><p id="albumInfo">여기서 이어 그릴 수 있어요. 기기를 옮기기 전에 전체 백업을 받아 주세요.</p><button id="keepWork">작품 파일 저장</button><button id="vaultBtn" class="vaultLink">'+icon('save')+'저장 공간 · 전체 백업</button>')
 on('vaultBtn',openVault);on('keepWork',saveWork);on('loadWork',chooseWork);on('editTitle',renameWork)
 const pieces=$('pieces'),info=$('albumInfo')
 $('cover').src=thumbnail().src;$('editTitle').textContent=doc.title+' · 이름 바꾸기'
 on('duplicate',async()=>{
  const copy={...doc,uid:newID(),title:doc.title.slice(0,39)+' 사본'}
  const desk=deskState()
  desk.future=future.slice()
  if(doc.tips)copy.tips=doc.tips.slice()
  delete copy.workId
  if(await switchWork(copy,historyList.slice(),'keep',desk))note('사본에 이어 그려 보세요')
 })
 try{
  const rows=await Journal.tiles()
  if(!pieces.isConnected)return
  for(let tile of rows.filter(t=>t.uid!==doc.uid).sort((a,b)=>b.time-a.time)){
   const card=document.createElement('div'),button=document.createElement('button'),img=new Image(),label=document.createElement('span'),remove=document.createElement('button')
   img.loading='lazy';img.decoding='async';img.src=tile.src;img.alt='';label.textContent=tile.title
   button.append(img,label);if(tile.time||tile.bytes){
    const sz=document.createElement('small')
    sz.textContent=[tile.time?new Date(tile.time).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'',tile.bytes?prettyBytes(tile.bytes):''].filter(Boolean).join(' · ')
    button.append(sz)
   }remove.textContent='삭제';remove.setAttribute('aria-label',tile.title+' 삭제')
   card.append(button,remove);pieces.append(card)
   button.onclick=async()=>{
    button.disabled=true
    try{
     const work=await Journal.open(tile.uid)
     if(pieces.isConnected&&dialog.open)await switchWork(work.doc,work.actions,'ask',work.desk)
    }catch{info.textContent='이 그림은 지금 열 수 없어요.'}finally{button.disabled=false}
   }
   remove.onclick=()=>{
    modal('보관한 그림을 지울까요?','<img id="preview" alt=""><p id="deleteText"></p><button id="keep" class="primary">남겨 두기</button><button id="removePiece">이 그림 삭제</button>')
    $('preview').src=tile.src;$('deleteText').textContent='‘'+tile.title+'’을 삭제하면 다시 열 수 없어요.'
    on('keep',openAlbum)
    on('removePiece',async()=>{
     try{
      await Journal.remove(tile.uid)
      await openAlbum()
     }catch{dialog.close();note('그림을 지우지 못했어요')}
    })
   }
  }
  if(!pieces.childElementCount)info.textContent='새 작품을 시작할 때 보관을 고르면 여기에 남아요. 이 브라우저의 데이터를 지우면 그림도 사라져요.'
 }catch{info.textContent='이 브라우저에서는 보관함을 열 수 없어요. PNG로 저장해 주세요.'}
}
on('album',openAlbum)
