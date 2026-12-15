'use strict'
// Each entry opens the existing editor directly. Visibility follows the
// current document, so a colouring sheet never offers photo-only commands.
const Toolbox=(()=>{
 const paths={
  sliders:'M4 7h5m4 0h7M4 17h10m4 0h2M9 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  brush:'M8 14Q11 9 20 3Q22 6 12 16M9 13C2 13 7 19 3 20Q14 22 12 16Z',
  stamp:'M4 17v-2q0-3 5-4L8 7a4 4 0 0 1 8 0l-1 4q5 1 5 4v2zM5 21h14',
  selection:'M3 8V4h4m4 0h3m4 0h3v4M3 12v2m0 4v3h4m14-9v1M11 10l1 11 3-4 4 4 2-2-4-4 4-2z',
  text:'M4 8V4h16v4M12 4v16m-4 0h8',
  paper:'M3 14l10-11 8 8-10 10H3zM7 10l8 7M3 21h18',
  file:'M6 3h8l5 5v13H6zM14 3v6h5M9 15h7m-3-3 3 3-3 3',
  device:'M5 2h14v20H5zM11 19h2M9 11l2 2 4-5',
  check:'M4 12l5 5L20 6',
  backup:'M3 13v7h18v-7M12 3v12M7 8l5-5 5 5',
  starfall:'M16 2l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM2 18l6-6M6 21l6-6M3 11l3-3',
  waveform:'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',
  face:'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M8 9v1m8-1v1M8 14q4 6 8 0',
  mirror:'M12 3v18M9 7L3 4v16l6-3zM15 7l6-3v16l-6-3z'
 }
 function pic(name){
  if(name==='colorGame')return '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="#ffca52"/><circle cx="19" cy="9" r="7" fill="#ff7398"/><circle cx="14" cy="18" r="8" fill="#66cbfa"/><path d="M12 16a2 2 0 1 1 3 1.7q-1 .5-1 1.5M14 22v.1" stroke="#142541" stroke-linecap="round" fill="none" stroke-width="2"/></svg>'
  if(name==='mandala')return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45">'+Array.from({length:8},(_,i)=>'<ellipse cx="12" cy="6.8" rx="2.6" ry="5" transform="rotate('+i*45+' 12 12)"/>').join('')+'</svg>'
  if(name==='picnic')return '<img alt="" src="'+assetURL('assets/starlight.webp')+'">'
  return paths[name]?'<svg viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" fill="none"><path d="'+paths[name]+'"/></svg>':icon(name)
 }
 function entries(){
  const photo=!doc.template&&(!doc.manual||doc.mode==='photo')
  const back=!$('baseBtn').hidden
  return [
   ['그리기',[
    ['toolSettings','도구 설정','sliders',()=>{dialog.close();drawer(true,'settings')}],
    ['myBrushes','내 붓','brush',()=>openBrushes(true)],
    ['mixNow','색 섞기','blend',()=>PaintBridge.open('mix')],
    ['stampNow','도장','stamp',stampMenu],
    ['wonderNow','신기한 펜','spark',wonderMenu],
    ['drawShapes','도형','shapes',shapeMenu]
   ]],
   ['그림 놀이',[
    ['quizNow','색깔 퀴즈','colorGame',()=>PaintBridge.open('home')],
    ['roseNow','만다라','mandala',()=>Patterns.menu(magic==='mandala')],
    ['skyNow','스타샤워','starfall',()=>Patterns.stars()],
    ['mirrorNow','거울 펜','mirror',()=>activate('mirror')],
    ['pagesNow','색칠 도안','pages',()=>sheets()],
    ['ideas','뭐 그릴까?','bulb',()=>ideaCard(true)],
    ['openPicnic','별빛 소풍','picnic',picnic]
   ]],
   ['편집',[
    ['addWords','글씨','text',()=>Lettering.edit()],
    ['pickSheet','레이어','layers',layerMenu],
    ['chooseArea','선택·이동','selection',()=>SelectionRoom.open()],
    ...(back?[['paperNow','배경','paper',()=>setup(doc,false)]]:[]),
    ...(photo?[['cutNow','사진 오리기','photo',()=>CutPhoto.open()]]:[]),
    ...(!doc.manual?[['gridNow','사진 격자','grid',()=>$('sourceBtn').click()]]:[]),
    ['renameNow','이름 바꾸기','penTip',renameWork],
    ['moviePlay','그린 과정','film',movie],
    ...(magic?[['normalPen','일반 붓','brush',()=>activate('')]]:[])
   ]],
   ['파일과 기기',[
    ['saveNow','작품 저장','save',saveWork],
    ['loadNow','파일 열기','file',chooseWork],
    ['backupNow','저장·백업','backup',openVault],
    ['installNow','앱 설치','plus',installHelp],
    ['checkNow','기기 점검','device',deviceChecks],
    ['helpNow','사용법','help',()=>$('help').click()]
   ]]
  ]
 }
 async function picnic(){
  const el=$('openPicnic')
  el.disabled=true
  try{
   const res=await fetch(assetURL('assets/starlight.json'))
   if(!res.ok)throw Error()
   const {doc:data,actions,desk}=checkProject(await res.json())
   if(dialog.open&&el.isConnected&&await switchWork(data,actions,'ask',desk))note('꾸미기 층에 별을 더 그려 보세요')
  }catch{
   if(el.isConnected){el.disabled=false;el.querySelector('span').textContent='다시 열기'}
  }
 }
 function master(){
  return '<div class="soundBar"><button id="soundToggle"></button><label for="soundLevel">전체 음량</label><input id="soundLevel" type="range" min="0" max="100" aria-label="전체 음량"><output id="soundReadout" for="soundLevel"></output>'
 }
 function refreshMaster(){
  const b=$('soundToggle'),v=fx.level,on=fx.enabled&&v>0
  b.innerHTML=pic(on?'speaker':'quiet')
  b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',on?'효과음 끄기':'효과음 켜기')
  $('soundLevel').value=v;$('soundLevel').style.setProperty('--v',v+'%')
  $('soundReadout').textContent=on?v+'%':'꺼짐'
  updateSpeaker()
 }
 function wireMaster(refresh=()=>{}){
  const sync=()=>{refreshMaster();refresh()}
  on('soundToggle',()=>{toggleSound();sync()})
  $('soundLevel').oninput=e=>{
   const v=+e.target.value
   fx.setLevel(v)
   if(v&&!fx.enabled)fx.setEnabled(true)
   sync()
  }
  $('soundLevel').onchange=()=>fx.preview(currentVoice(),soundParams(.52))
  sync()
 }
 function show(){
  const groups=entries()
  modal('도구함','<div class="toolHub">'+master()+'<button id="soundsNow">'+pic('waveform')+'도구별 소리</button></div>'+DeskUI.options()+
   groups.map(([title,items],i)=>'<section class="hubBand tone'+i+'"><h3>'+title+'</h3><div class="hubTiles" style="--cols:'+items.length+'">'+items.map(([id,label,key])=>'<button id="'+id+'">'+pic(key)+'<span>'+label+'</span></button>').join('')+'</div></section>').join('')+'</div>')
  wireMaster();DeskUI.wire()
  const selected=magic==='mandala'?'roseNow':magic==='starshower'?'skyNow':magic==='mirror'?'mirrorNow':
   magic.startsWith('stamp:')?'stampNow':isShape()?'drawShapes':magic?'wonderNow':activeNib==='custom'&&tool===5?'myBrushes':''
  if(selected)$(selected).setAttribute('aria-pressed','true')
  for(const [,items] of groups)for(const [id,,,action] of items)on(id,()=>{
   const previous=$('heading').textContent
   const result=action()
   if(dialog.open&&$('heading').textContent!==previous)$('backHub').hidden=false
   return result
  })
  on('soundsNow',sounds)
 }
 function sounds(){
  const active=currentVoice()
  const voices=Object.entries(StudioAudio.materials)
  const cell=([id,[name,desc]])=>'<div class="mixRow'+(active===id?' liveSound':'')+'"><button id="listen-'+id+'" aria-label="'+name+' 소리 듣기">'+pic('speaker')+'</button><label for="gain-'+id+'">'+name+'<small>'+desc+'</small></label><output id="db-'+id+'" for="gain-'+id+'"></output><input type="range" min="0" max="100" id="gain-'+id+'" aria-label="'+name+' 음량"></div>'
  modal('도구별 소리','<div class="soundDesk">'+master()+'<button id="resetSounds">기본 음량</button></div><button id="continuousSound" role="switch"></button><p>스피커로 찍는 소리와 긋는 소리를 들어 보세요. 0으로 내리면 그 도구만 조용해져요.</p><div class="soundGroups">'+
   [['그리기',0,10],['물감 놀이',10,14],['신기한 펜',14,25]].map(([title,a,b])=>'<section><h3>'+title+'</h3><div class="mixGrid">'+voices.slice(a,b).map(cell).join('')+'</div></section>').join('')+'</div></div>')
  $('backHub').hidden=false
  const refresh=id=>{
   const v=fx.volume(id),bar=$('gain-'+id),b=$('listen-'+id)
   bar.value=v;bar.style.setProperty('--v',v+'%')
   $('db-'+id).textContent=v?v+'%':'꺼짐'
   b.disabled=!fx.enabled||!fx.level||!v;b.innerHTML=pic(v?'speaker':'quiet')
  }
  for(const [id] of voices){
   $('gain-'+id).oninput=e=>{fx.setVolume(id,+e.target.value);refresh(id)}
   on('listen-'+id,()=>{
    fx.stop()
    if(!fx.play(id,{audition:true}))note('이 기기에서 소리를 재생할 수 없어요')
   })
  }
  function refreshAll(){
   $('continuousSound').setAttribute('aria-checked',fx.continuous)
   $('continuousSound').textContent='긋는 동안 이어지는 소리 · '+(fx.continuous?'켬':'끔')
   for(const [id] of voices)refresh(id)
  }
  on('continuousSound',()=>{fx.setContinuous(!fx.continuous);refreshAll()})
  wireMaster(refreshAll)
  refreshAll()
  on('resetSounds',()=>{fx.reset();refreshMaster();refreshAll();note('기본 음량으로 돌아왔어요')})
 }
 return {show,entries,sounds}
})()
