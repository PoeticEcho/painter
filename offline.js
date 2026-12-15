'use strict'
const Offline=(()=>{
 let registration=null,notice='오프라인 상태 확인 불가',label,request=0
 function refresh(){
  if(label?.isConnected)label.textContent=notice
 }
 async function inspect(repair=false){
  const worker=registration?.active
  if(!worker||worker.state!=='activated')return null
  const id=++request
  const result=await new Promise(resolve=>{
   const {port1,port2}=new MessageChannel()
   const done=value=>{clearTimeout(timer);port1.close();resolve(value)}
   const timer=setTimeout(()=>done(null),repair?30000:4000)
   port1.onmessage=e=>done(e.data)
   try{worker.postMessage(repair?'impasto-repair':'impasto-check',[port2])}catch{done(null)}
  })
  if(id===request){
   notice=registration.waiting?'업데이트 대기 · 작업실 창을 모두 닫아 주세요':
    !result?'오프라인 파일 확인 불가':result.found===result.total?'오프라인 준비 완료 · '+result.total+'개':'오프라인 파일 부족 · '+result.found+'/'+result.total+'개'
   refresh()
  }
  return result
 }
 async function start(){
  if(window.impastoAssets||!navigator.serviceWorker||!window.isSecureContext)return
  notice='오프라인 준비 중';refresh()
  try{
   registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
   function sync(){
    if(registration.waiting)notice='모든 작업실 창을 닫으면 업데이트'
    else if(registration.active?.state==='activated'){notice='오프라인 파일 확인 중';inspect().catch(()=>{})}
    else if(!registration.installing&&!registration.active)notice='연결 후 다시 열어 주세요'
    refresh()
   }
   function watch(){registration.installing?.addEventListener('statechange',sync);sync()}
   registration.addEventListener('updatefound',watch);watch()
   navigator.serviceWorker.ready.then(sync)
  }catch{notice='오프라인 저장 불가';refresh()}
 }
 window.addEventListener('load',start)
 return {inspect,show:el=>{label=el;refresh();inspect().catch(()=>{})}}
})()
function installHelp(){
 modal('홈 화면에서 열기','<p>지금 쓰는 곳에서 먼저 전체 백업을 저장하세요. 설치 후 내 그림이 비어 있으면 백업에서 가져오기를 눌러요.</p><h3>iPad</h3><p>Safari에서 공유를 누르고 홈 화면에 추가를 선택해요. 웹 앱으로 열기가 보이면 켜 주세요.</p><h3>갤럭시</h3><p>삼성 인터넷 메뉴에서 앱 설치 또는 현재 페이지 추가의 홈 화면을 골라요. 기기에 따라 바로가기가 생겨요.</p><h3>인터넷 없이 그리기</h3><p>설치한 아이콘으로 인터넷에 연결한 채 한 번 열어요. 저장 공간에 오프라인 준비 완료가 뜨는지 확인해 주세요. 준비할 수 없는 환경에서는 새로 열 때 인터넷이 필요해요.</p><button id="backStorage" class="primary">저장 공간으로 돌아가기</button>')
 on('backStorage',openVault)
}

// No artwork or preference keys are written. The temporary test record is
// deleted within the transaction, so interruption cannot leave a test drawing.
async function probeStorage(){
 const key='probe:'+newID(),token=newID()
 const result=await transaction(true,store=>{
  store.add(token,key)
  const read=store.get(key)
  store.delete(key)
  return read
 })
 if(result!==token)throw Error()
}
async function verifyImage(work){
 const src=work.doc.src
 if(!src.startsWith('data:'))return
 const image=await load(src)
 if(!image.width||!image.height)throw Error()
 image.src=''
}
async function checkLocalFile(file,progress=()=>{}){
 const ext=file.name.split('.').pop().toLowerCase()
 if(ext==='impastobox'){
  const data=await StudioFiles.inspect(file,(i,n)=>progress('작품 '+i+' / '+n+' 확인 중'),verifyImage)
  return '백업을 읽었어요. 이 묶음에 그림 '+data.entries.length+'점, 붓 '+data.tips.length+'개, 색 '+data.colors.length+'개가 있어요.'
 }
 if(ext==='impasto'){
  const work=await StudioFiles.decode(file)
  await verifyImage(work)
  return '편집 파일을 읽었어요. 그린 묶음 '+work.actions.length.toLocaleString()+'개 · 서명 '+(work.doc.signature?'있음':'없음')+' · 작가 기록 '+(work.doc.author?'있음':'없음')
 }
 const {tips,missed}=await BrushIO.read(file)
 if(!tips.length||!tips.every(BrushIO.valid))throw Error()
 return '붓끝 '+tips.length+'개를 읽었어요.'+(missed||tips.length===BrushIO.maxBatch?' 일부 모양은 빠졌을 수 있어요.':'')+' 원래 앱의 효과나 필압 설정은 가져오지 않아요.'
}
function deviceChecks(){
 modal('기기와 파일 점검',`<section class="checkCard">
 <strong>이 기기의 작업실 · v16.7.1</strong>
 <div class="checkLine"><span>저장소 읽기·쓰기</span><output id="probeStore"></output></div>
 <div class="checkLine"><span>자동 저장</span><output id="probeJournal"></output></div>
 <div class="checkLine"><span>오프라인 파일</span><output id="probeCache"></output></div>
 <p id="probeInfo" role="status">간단한 저장 시험과 파일 수를 확인해요.</p>
 <button id="repairShell" hidden>누락된 앱 파일 다시 받기</button>
 <button id="repeatCheck">다시 점검</button></section>
 <section class="checkCard"><strong>파일을 열기 전에 확인하기</strong>
 <p>작품(.impasto), 백업(.impastobox), 붓(ABR, GBR, BRUSH, BRUSHSET, PNG) 한 개를 이 기기에서 읽어 봐요. 그림이나 붓을 추가하지 않아요.</p>
 <button class="primary" id="inspectLocal">파일 골라 점검하기</button>
 <p id="inspectStatus" role="status"></p></section>
 <details><summary>보호자와 함께 확인해 주세요</summary>
 <p>작품과 사진, 붓은 이 브라우저에 남아요. 같은 기기를 쓰는 사람이 열 수 있어요. 웹 저장소를 지우기 전에 전체 백업을 받고 다른 기기에서 복원해 보세요.</p>
 <p>편집 파일과 백업에는 원본 사진과 숨긴 층, 사용한 붓, 필명이나 서명이 포함될 수 있어요. 그림만 보낼 때는 공유에서 서명과 작가 기록을 확인한 뒤 PNG를 저장하세요.</p>
 <p>파일 점검은 형식과 내용을 읽는 검사예요. 실제로 그려지는 결과, 다른 기기의 저장 공간이나 모든 붓의 호환성까지 보장하지 않아요.</p></details>
 <button id="backChecks">저장 공간으로 돌아가기</button>`)
 const store=$('probeStore'),journal=$('probeJournal'),cache=$('probeCache'),message=$('probeInfo')
 const again=$('repeatCheck'),repair=$('repairShell'),input=$('testFile'),result=$('inspectStatus')
 async function run(recover=false){
  again.disabled=true;repair.hidden=true
  cache.textContent=store.textContent=journal.textContent='확인 중'
  message.textContent=recover?'같은 버전에서 빠진 파일만 다시 받아요.':'간단한 저장 시험과 파일 수를 확인해요.'
  const inspection=Offline.inspect(recover).catch(()=>null)
  try{
   await Journal.flush()
   await probeStorage();store.textContent='정상'
  }catch{store.textContent='확인 필요'}
  const state=Journal.info()
  journal.textContent=state.locked?'다른 창 확인':unsaved||!db?'저장 주의':state.pending?'진행 중':state.lastTime?'저장됨':'첫 저장 전'
  const info=await inspection
  cache.textContent=info?info.found+' / '+info.total+'개':'확인 불가'
  const missing=info&&info.found!==info.total
  repair.hidden=!missing
  message.textContent=unsaved||!db||state.locked||store.textContent!=='정상'?'지금 그림은 작품 파일로 따로 저장하세요.':
   missing?'온라인에서 빠진 파일을 다시 받으세요. 계속 부족하면 백업 후 모든 작업실 창을 닫고 다시 여세요.':
   !info?'인터넷에 연결해 다시 열고 점검하세요. 오프라인 시작은 아직 확인되지 않았어요.':
   '작은 임시 기록을 쓰고 읽고 지웠어요. 큰 작품을 저장할 공간은 별도로 확인하세요.'
  again.disabled=false
 }
 on('backChecks',openVault);again.onclick=()=>run();repair.onclick=()=>run(true)
 on('inspectLocal',()=>input.click())
 input.onchange=async()=>{
  const file=input.files[0];input.value=''
  if(!file||!result.isConnected||!dialog.open)return
  const end=busyDialog()
  result.textContent='파일을 확인하고 있어요.'
  try{result.textContent=await checkLocalFile(file,msg=>result.textContent=msg)}
  catch(e){result.textContent=storageMessage(e,'파일을 읽을 수 없어요. 형식과 크기, 손상 여부를 확인하세요.')+' 기존 작품은 그대로예요.'}
  finally{end()}
 }
 dialog.addEventListener('close',()=>{if(!result.isConnected||!dialog.open)input.onchange=null},{once:true})
 return run()
}
