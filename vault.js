'use strict'
const SavedColors=(()=>{
 let items=[]
 function draw(){
  const box=$('pins')
  box.replaceChildren()
  for(const c of items){
   const b=document.createElement('button')
   b.style.background=c;b.title=Pigment.label(c);b.setAttribute('aria-label','내 색 '+b.title+' '+c)
   b.onclick=()=>{setColor(c);refresh();drawer(false)}
   box.append(b)
  }
  refresh()
 }
 function refresh(){
  const current=(color||sampled).toLowerCase()
  $('pinColor').textContent=items.includes(current)?'내 색에서 빼기':'내 색에 담기'
 }
 let ready=false,reading=null,writing=false
 function load(){
  if(!reading)reading=(async()=>{
   try{
    const list=await transaction(false,s=>s.get('palette-v1'))
    if(list!==undefined&&(!Array.isArray(list)||list.length>12||!list.every(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v))))throw Error()
    items=list??[];ready=true;draw()
    return true
   }catch{ready=false;$('pinColor').textContent='내 색 다시 읽기';return false}
   finally{reading=null}
  })()
  return reading
 }
 const ensure=()=>reading||ready||load()
 on('pinColor',async()=>{
  if(writing)return
  const c=(color||sampled).toLowerCase(),removing=ready&&items.includes(c)
  writing=true
  try{
   if(!await ensure())return note('내 색을 읽지 못했어요. 다시 눌러 주세요.')
   if(!removing&&items.includes(c))return note('이미 내 색에 담겨 있어요.')
   const next=removing?items.filter(k=>k!==c):[...items,c]
   if(next.length>12)return note('내 색이 가득 찼어요. 색을 고른 뒤 빼 주세요.')
   await Journal.preferences(s=>s.put(next,'palette-v1'))
   items=next;draw()
  }catch{note('내 색을 저장하지 못했어요. 기존 색을 그대로 두었어요.')}
  finally{writing=false}
 })
 return {load,ensure,refresh,get:()=>items.slice(),replace:v=>{ready=true;items=v;draw()}}
})()
window.refreshPins=SavedColors.refresh
async function preferencesReady(){
 if(!await loadRack()||!await SavedColors.ensure())throw Error('붓과 색을 읽지 못했어요. 다시 시도해 주세요.')
}
function prettyBytes(n){
 const i=n<1024?0:n<1048576?1:n<1073741824?2:3
 return (n/(1024**i)).toLocaleString('ko-KR',{maximumFractionDigits:1})+' '+['B','KiB','MiB','GiB'][i]
}
function isPristine(){
 return doc.initial&&!historyList.length&&!future.length&&!doc.author&&!doc.signature&&!doc.tips?.length&&doc.title==='나의 그림'&&doc.paper==='#ffffff'&&doc.mode==='paper'
}
function actionCount(){
 let n=0
 for(const stack of [historyList,future])for(const g of stack)n+=g.length
 return n
}
function busyDialog(){
 dialog.classList.add('working');dialog.setAttribute('aria-busy','true')
 return ()=>{dialog.classList.remove('working');dialog.setAttribute('aria-busy','false')}
}
function storageMessage(err,fallback){
 if(err?.name==='QuotaExceededError')return '저장할 공간이 부족해요. 공간을 확보한 다음 다시 시도해 주세요.'
 return /[가-힣]/.test(err?.message)?err.message:fallback
}
function readyDownloads(title,files,back){
 modal(title,'<p>보호자와 함께 저장해 주세요. 원본 사진, 숨긴 층, 서명, 작가 이름과 붓이 포함될 수 있어요.</p><div id="readyFiles"></div><p id="dlStatus" role="status"></p><button id="again">돌아가기</button>')
 on('again',back)
 $('dlStatus').textContent=files.length>1?'나뉜 파일을 하나씩 모두 저장해 주세요. 복원할 때도 하나씩 열어요.':'버튼을 눌러 파일을 기기에 저장해 주세요.'
 files.forEach(({name,blob},i)=>{
  const b=document.createElement('button')
  b.className='primary'
  const label=(files.length>1?(i+1)+'번 묶음':'파일')+' 저장 · '+prettyBytes(blob.size)
  b.textContent=label
  b.onclick=()=>{
   download(blob,name)
   b.textContent='다시 받기 · '+prettyBytes(blob.size)
   $('dlStatus').textContent='파일 앱의 다운로드 폴더에서 '+name+' 파일을 확인해 주세요.'
  }
  $('readyFiles').append(b)
  if(files.length===1&&canSendFile(blob,name)){
   const share=document.createElement('button')
   share.textContent='보호자와 함께 다른 앱으로 보내기'
   share.onclick=async()=>{
    if(!confirm('사진과 작가 정보까지 포함될 수 있는 편집 파일이에요. 보호자가 내용을 확인했고 다른 앱에 보내도 되나요?'))return
    try{await navigator.share({files:[new File([blob],name,{type:blob.type})],title:name})}
    catch(e){if(e.name!=='AbortError')$('dlStatus').textContent='위의 파일 저장 버튼을 이용해 주세요.'}
   }
   $('readyFiles').append(share)
  }
 })
}
function canSendFile(blob,name){
 try{return navigator.canShare?.({files:[new File([blob],name,{type:blob.type})]})}catch{return false}
}
function portableRecord({doc,actions,desk}){
 const data={...doc}
 delete data.uid;delete data.initial
 const state=desk??deskState()
 if(!desk){delete state.paletteBoard;delete state.paintRecipe;state.future=[];state.activeNib='pencil';state.tool=5;state.family='draw';state.color='#263247';delete state.toys}
 let version=data.tips?.length?4:state.sizeLimits?3:state.toys?2:1
 if(version!==4){
  delete data.tips
  if(state.sizeLimits)delete state.sizeLimits['nib-custom']
  if(state.nibSizes)delete state.nibSizes.custom
 }
 if(hasWords(actions,state.future))version=6
 if(layered(data,actions,state.future))version=7
 if(data.rosette||data.starSky)version=8
 if(hasRegion(actions,state.future))version=9
 if(typeof hasPaint==="function"&&hasPaint(actions,state))version=10
 if(typeof hasPlay==="function"&&hasPlay(actions,state))version=11
 if(state.paletteBoard||[actions,state.future||[]].some(a=>a.some(g=>g[0]?.band)))version=12
 return {format:'Impasto',version,doc:data,actions,desk:state}
}
const Vault=(()=>{
 async function catalog(){
  const tiles=await Journal.tiles()
  const rows=tiles.filter(t=>t.uid!==doc.uid).sort((a,b)=>b.time-a.time)
  if(!isPristine())rows.unshift({...thumbnail(),current:true})
  return rows
 }
 async function exportAll(rows,progress){
  await preferencesReady()
  const files=[],failures=[],tips=brushRack.items.slice(),colors=SavedColors.get()
  const stamp=new Date().toISOString().replace(/[^0-9]/g,'')
  let entries=[],total=0
  async function volume(){
   const no=files.length+1
   const blob=await StudioFiles.bundle(entries,tips,colors,no,typeof PaintBridge==="undefined"?[]:await PaintBridge.read(),typeof Boards==="undefined"?[]:await Boards.read())
   files.push({name:'Impasto-'+stamp+'-'+String(no).padStart(2,'0')+'.impastobox',blob})
   entries=[];total=0
  }
  for(const tile of rows){
   progress(tile.title)
   let item,file
   try{
    item=tile.current?projectData(doc.title):portableRecord(await Journal.open(tile.uid))
    file=await StudioFiles.encode(item)
    embeddedImage(tile.src,true)
    if(typeof tile.src!=='string'||tile.src.length>=300000||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(tile.src))throw Error()
   }catch(e){
    failures.push({...tile,error:storageMessage(e,'읽기 또는 파일 변환 오류')})
    continue
   }
   if(entries.length&&(entries.length>=60||total+file.size>112*1048576))await volume()
   entries.push({file,title:item.doc.title,src:tile.src});total+=file.size
  }
  if(entries.length||!rows.length)await volume()
  files.failed=failures
  return files
 }
 function merge(data){
  const tips=brushRack.items.slice(),colors=SavedColors.get()
  for(const t of data.tips)if(!tips.some(x=>Tips.same(x,t)))tips.push(t)
  for(const c of data.colors)if(!colors.includes(c))colors.push(c)
  return {tips,colors,paints:data.paints||[],boards:data.boards||[]}
 }
 async function restore(entries,prefs){
  await Journal.flush()
  if(prefs&&(prefs.tips.length>48||prefs.colors.length>12||prefs.paints?.length>120||prefs.boards?.length&&!Boards.check(prefs.boards)))throw Error('내 붓이나 내 색이 가득 찼어요.')
  const items=entries.map(({title,src,file})=>({file,tile:{title,src,uid:newID(),time:Date.now(),bytes:file.size}}))
  // A failed write rolls back the complete volume, including its preferences.
  await Journal.guarded(s=>{
   for(const {file,tile} of items){
    s.add({portable:file,uid:tile.uid},'piece:'+tile.uid)
    s.add(tile,'thumb:'+tile.uid)
   }
   if(prefs){
    s.put(prefs.tips,'brush-shelf-v1')
    s.put(prefs.colors,'palette-v1')
    if(prefs.paints?.length)s.put(prefs.paints,'paint-shelf-v1')
    if(prefs.boards?.length)s.put(prefs.boards,Boards.key)
   }
  })
  if(prefs){
   brushRack.items=prefs.tips;brushRack.sessionOnly=false;brushRack.loading=Promise.resolve(true)
   SavedColors.replace(prefs.colors)
  }
 }
 return {catalog,exportAll,merge,restore}
})()
async function mergeCollection(data){
  const prefs=Vault.merge(data)
  if(prefs.paints.length){
   const list=await PaintBridge.read()
   for(const r of prefs.paints)if(!list.some(p=>JSON.stringify(p)===JSON.stringify(r)))list.push(r)
   prefs.paints=list
  }
  if(prefs.boards.length){
   const list=await Boards.read()
   for(const b of prefs.boards){
    if(list.some(a=>JSON.stringify(a)===JSON.stringify(b)))continue
    list.push(list.some(a=>a.id===b.id)?{...b,id:newID()}:b)
   }
   prefs.boards=list
  }
  return prefs
}
async function showRestore(file){
 modal('백업 확인 중','<p role="status" id="vaultProgress">그림을 하나씩 확인하고 있어요.</p>')
 const done=busyDialog()
 try{
  const data=await StudioFiles.inspect(file,(i,n)=>$('vaultProgress').textContent='그림 '+i+' / '+n+' 확인 중')
  await preferencesReady()
  const {entries}=data,prefs=await mergeCollection(data)
  const full=(prefs.boards.length&&!Boards.fits(prefs.boards))||prefs.paints.length>120||prefs.tips.length>48||prefs.colors.length>12
  modal('옮겨 올 그림 고르기','<div class="restoreList"><div class="row"><strong id="selection"></strong><button id="selectAll">모두 해제</button></div><div id="fileRows"></div><label class="addPrefs"><input type="checkbox" id="addPrefs">내 붓과 내 색, 물감과 물감판 함께 담기</label><p role="status" id="recoverStatus"></p></div><button id="recover" class="primary">사본으로 가져오기</button><button id="cancelRestore">취소</button>')
  const check=$('addPrefs'),status=$('recoverStatus'),submit=$('recover')
  check.checked=!full;check.disabled=full
  const rows=entries.map(entry=>{
   const row=document.createElement('label'),img=new Image(),b=document.createElement('input'),label=document.createElement('span')
   img.alt='';img.src=entry.src;b.type='checkbox';b.checked=true;b.onchange=refresh
   label.textContent=entry.title
   row.append(b,img,label);$('fileRows').append(row);return b
  })
  function refresh(){
   const n=rows.filter(b=>b.checked).length
   $('selection').textContent=n+' / '+entries.length+'점 선택'
   $('selectAll').textContent=n===entries.length?'모두 해제':'모두 선택'
   submit.disabled=!db||(!n&&!check.checked)
  }
  check.onchange=refresh
  on('selectAll',()=>{const all=rows.every(b=>b.checked);for(const b of rows)b.checked=!all;refresh()})
  status.textContent='기존 그림과 도구는 남겨 둬요. '+(full?'보관함 한도를 넘어 그림만 옮길 수 있어요.':('붓 '+data.tips.length+'개와 색 '+data.colors.length+'개 중 겹치지 않는 것만 추가해요.'))
  if(!db)status.textContent='이 기기의 저장소를 사용할 수 없어요.'
  refresh()
  on('cancelRestore',openVault)
  on('recover',async()=>{
   const unlock=busyDialog(),selected=entries.filter((_,i)=>rows[i].checked)
   try{
    if(check.checked)await preferencesReady()
    await Vault.restore(selected,check.checked?await mergeCollection(data):null)
    modal('가져왔어요','<p>선택한 그림 '+selected.length+'점을 사본으로 보관했어요. 내 그림에서 골라 이어 그릴 수 있어요.</p><button class="primary" id="seeAlbum">내 그림 보기</button><button id="oneMore">다른 묶음 열기</button>')
    on('seeAlbum',openAlbum);on('oneMore',()=>$('boxFile').click())
   }catch(e){status.textContent=storageMessage(e,'가져오지 못했어요. 기존 그림은 그대로 있어요. 다른 창과 남은 공간을 확인해 주세요.')}
   finally{unlock()}
  })
 }catch(e){
  modal('백업을 확인해 주세요','<p id="badBox"></p><button id="otherBox" class="primary">다른 파일 고르기</button>')
  $('badBox').textContent=storageMessage(e,'백업 내용에 문제가 있어요.')+' 기존 그림은 그대로 있어요.'
  on('otherBox',()=>$('boxFile').click())
 }finally{done()}
}
$('boxFile').onchange=e=>{
 const input=e.target,f=input.files[0];input.value=''
 if(f)showRestore(f)
}
async function openVault(){
 modal('저장 공간과 백업',`<div class="vaultGrid">
 <section class="storeStats">
 <div class="row"><strong>이 기기의 그림</strong><span id="savedWhen" role="status"></span></div>
 <div id="artCount">확인 중…</div>
 <div class="row"><span>웹 저장 공간</span><span id="volume"></span></div>
 <progress hidden id="capacity" max="1"></progress>
 <p id="quotaInfo"></p><div class="stateLine"><span id="retained"></span><button id="protect" hidden>보호 요청</button></div>
 <button hidden id="trySave">다시 저장</button>
 </section>
 <section class="vaultActions">
 <h3>그림과 붓 옮기기</h3><p>작품, 사진, 숨긴 층, 작가 정보, 도구 설정, 내 붓과 내 색을 담아요. 보호자와 함께 보관해 주세요.</p>
 <button class="primary" id="backupAll">${icon('save')}전체 백업 만들기</button><button id="loadBox">${icon('album')}백업에서 가져오기</button>
 <p id="vaultProgress" role="status"></p></section></div>
 <div class="offlinePanel"><div class="row"><strong id="offlineState">오프라인 준비 확인 중</strong><button id="howInstall">설치 방법</button></div>
 <p>홈 화면 앱과 브라우저의 그림이 다를 수 있어요. 설치 또는 기기 변경 전에 전체 백업을 저장해 주세요.</p><button id="diagnostics">보호자용 · 기기와 파일 점검</button></div><button id="backAlbum">내 그림으로 돌아가기</button>`)
 const status=$('vaultProgress'),backup=$('backupAll'),protect=$('protect'),hold=$('retained')
 backup.disabled=true
 on('loadBox',()=>$('boxFile').click())
 on('backAlbum',openAlbum)
 on('howInstall',installHelp);on('diagnostics',deviceChecks)
 on('trySave',async()=>{await save();await openVault()})
 Offline.show($('offlineState'))
 let storage
 try{storage=navigator.storage}catch{}
 const info=()=>Journal.info()
 function refresh(){
  if(!status.isConnected)return
  const {lastTime,reason,locked,pending}=info(),label=$('savedWhen')
  label.classList.toggle('problem',unsaved)
  label.textContent=unsaved?'자동 저장 확인 필요':pending?'저장 중':lastTime?'저장됨 · '+new Date(lastTime).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}):'그리면 자동 저장'
  $('trySave').hidden=!unsaved||locked||!db
  if(unsaved)status.textContent=reason||'자동 저장을 사용할 수 없어요. 작품 파일을 저장해 주세요.'
 }
 function retained(ok){
  hold.textContent=ok?'자동 정리 보호 켜짐':'기본 저장'
  protect.hidden=ok||!storage?.persist
 }
 refresh()
 hold.textContent='보호 상태 확인 불가'
 $('quotaInfo').textContent='사이트 데이터를 지우면 작품도 사라져요. 자동 정리 보호를 켜도 백업은 필요해요.'
 if(storage?.persist)protect.hidden=false
 if(storage?.persisted)storage.persisted().then(retained).catch(()=>{})
 protect.onclick=async()=>{
  protect.disabled=true
  try{const ok=await storage.persist();retained(ok);hold.textContent=ok?'자동 정리 보호 켜짐':'보호 요청이 승인되지 않았어요.'}
  catch{hold.textContent='이 기기에서는 요청할 수 없어요.'}
  finally{protect.disabled=false}
 }
 $('volume').textContent='추정치 없음'
 if(storage?.estimate)storage.estimate().then(({usage,quota})=>{
  if(!status.isConnected||!(quota>0)||!(usage>=0))return
  $('volume').textContent=prettyBytes(usage)+' / 약 '+prettyBytes(quota)
  $('capacity').hidden=false;$('capacity').value=Math.min(1,usage/quota)
  if(usage>.8*quota||quota-usage<80*1048576)$('quotaInfo').textContent='저장 한도에 가까워요. 지금 전체 백업을 받아 주세요.'
  else $('quotaInfo').textContent='한도는 추정값이에요. 사이트 데이터를 지우면 보호 중인 그림도 사라져요.'
 }).catch(()=>{})
 try{
  await Journal.flush();await preferencesReady()
  const rows=await Vault.catalog()
  if(!status.isConnected)return
  refresh()
  $('artCount').textContent='그림 '+rows.length+'점 · 붓 '+brushRack.items.length+'개 · 내 색 '+SavedColors.get().length+'개'
  backup.disabled=!rows.length&&!brushRack.items.length&&!SavedColors.get().length
  if(backup.disabled&&!unsaved)status.textContent='그림을 그리거나 붓, 색을 담으면 백업할 수 있어요.'
  backup.onclick=()=>exportSelection(rows)
  async function exportSelection(selection){
   const done=busyDialog()
   let index=0
   try{
    const files=await Vault.exportAll(selection,t=>$('vaultProgress').textContent=(++index)+' / '+selection.length+' · '+t+' 담는 중')
    const failed=files.failed,n=selection.length-failed.length
    if(!failed.length)return readyDownloads('백업이 준비됐어요',files,openVault)
    readyDownloads(n?'일부만 백업했어요':'백업을 만들지 못했어요',files,openVault)
    const summary=document.createElement('p'),retry=document.createElement('button')
    summary.id='vaultProgress'
    summary.textContent='성공 '+n+'점 · 빠진 그림 '+failed.length+'점 — '+failed.map(x=>x.title+' ('+x.error+')').join(', ')
    retry.textContent='빠진 그림만 다시 시도'
    retry.onclick=()=>exportSelection(failed)
    if(!n)$('dlStatus').textContent='저장 가능한 파일이 없어요. 그림은 그대로 두었어요.'
    else $('dlStatus').textContent='성공한 파일을 모두 저장한 뒤 빠진 그림을 다시 시도하세요.'
    $('readyFiles').append(summary,retry)
   }catch(e){$('vaultProgress').textContent=storageMessage(e,'백업을 만들지 못했어요. 작품 파일을 따로 저장해 주세요.')}
   finally{done()}
  }
 }catch{
  if(!status.isConnected)return
  $('artCount').textContent='보관함을 열 수 없어요.'
  const retry=document.createElement('button');retry.textContent='보관함 다시 읽기';retry.onclick=openVault;status.append(retry)
  backup.textContent='지금 그림을 파일로 저장';backup.disabled=false;backup.onclick=saveWork
 }
}
