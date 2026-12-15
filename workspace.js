'use strict'
// Device preferences live outside artworks. Pen-only deliberately resets on
// launch so children sharing a tablet are never locked out of drawing.
const DeskUI=(()=>{
 const key='impasto-rail-v1'
 let left=false,resume=null,watch=null,timer=0
 try{left=window.localStorage?.getItem(key)==='left'}catch{}
 function positionRail(){
  document.body.classList.toggle('leftRail',left)
  $('quick').setAttribute('aria-label','도구 크기 · 위로 크게, 아래로 작게, '+(left?'오른쪽':'왼쪽')+'으로 당겨 미세 조절')
 }
 positionRail()
 function toggleMode(next){
  cancel()
  PenInput.setMode(PenInput.mode===next?'auto':next)
  note({auto:'자동 · 손가락과 펜으로 그려요',hand:'손 모드 · 한 손가락으로 이동, 두 손가락으로 확대',pen:'펜 전용 · 손가락은 메뉴만 조작해요'}[PenInput.mode],2200)
 }
 on('unlockTouch',()=>toggleMode('pen'))
 on('handQuick',()=>toggleMode('hand'))
 function help(){
  const topics=[
   ['penTip','그리기와 지우개','붓 종류를 눌러 연필, 사인펜, 형광펜, 마커, 물감붓을 골라요. 지운 뒤 크기 막대 위에 표시된 도구를 누르면 다시 그릴 수 있어요. 페인트통의 설정에서 보이는 층 전체 또는 현재 층의 경계를 골라요. 작은 틈은 최대 3px까지 보정해요. 색은 선택한 층에만 들어가요.'],
   ['tune','손가락과 펜, 크기 조절','도구함에서 자동, 손 모드, 펜 전용을 골라요. 자동에서는 손가락은 일정한 굵기로, 필압이 감지되는 펜은 힘에 따라 그려요. 손 모드에서는 펜도 같은 굵기예요. 펜 필압에서 굵기 반응을 고르고 시험해 보세요. 도구 막대 위치도 도구함에서 바꿔요. 위로 밀면 굵어지고, 아래로 밀면 가늘어져요. 막대를 누른 채 캔버스 쪽으로 조금 당기면 미세 조절이 돼요. 아래 px를 눌러 최대 크기를 바꿔요. 손 모드에서는 손가락으로 화면을 옮기거나 확대해요. 펜 전용은 캔버스의 터치를 막아요. 막대의 손이나 펜을 다시 누르면 자동으로 돌아가요.'],
   ['dropper','색과 나만의 붓','동그라미를 누르면 팔레트가 열려요. 색 추출을 누르고 그림을 짚어 보세요. 도구함의 내 붓에서 직접 만든 그림이나 지원되는 붓끝을 가져와요. 시험한 붓은 닫기 전에 저장해 주세요.'],
   ['blend','튜브로 만든 물감','물감붓, 내 붓 또는 물감 놀이 도구를 고른 뒤 🎨에서 한 번 찍으면 한 색, 연달아 두 번 찍으면 두 색으로 그려요. 그린 뒤에는 다시 첫 색부터 골라요. 위쪽 손잡이로 옮기거나 −로 접을 수 있어요. 내 물감에서 저장한 배합을 삭제할 수 있어요. 손이나 나이프로 밀어 보세요. 수채화는 물을, 유화는 오일이나 젤을 더해요. 시험지에 직접 그은 뒤 물감째 쓰기를 누르세요. 색만 쓰기는 현재 도구의 기본색만 바꿔요. 색상 메뉴의 내 물감에서 작품에 쓴 배합도 다시 꺼낼 수 있어요.'],
   ['spark','색깔 퀴즈','내 색과 목표색이 95% 이상 비슷해지면 성공이에요. 99%에 도전한 뒤 최고 점수를 누르면 그 배합으로 돌아가요. 이 색으로 그리기에서 물이나 유화 매질을 조절해 보세요. 별도 퀴즈에서 받은 .impastopaint 파일은 색 섞기 → 불러오기로 열어요.'],
   ['mallet','사진으로 물감 놀이','물감 놀이에서 내 색이나 그림 색을 골라요. 지금 그림이나 사진을 고르고 두드리세요. 원작 보기를 길게 누르면 놀이 자국만 숨겨요. 망치를 오래 누를수록 물감이 멀리 퍼져요. 나이프, 평붓, 스펀지도 써 보세요. 위쪽 격자로 사진의 색을 가져올 칸을 확인해요. 토끼와 개구리의 완성작은 예시 이미지예요.'],
   ['spark','만다라와 스타샤워','도구함에서 만다라를 누르고 그리기 시작을 눌러요. 갈래 수가 표시된 톱니를 누르면 다시 설정해요. 스타샤워는 검은 새 종이에서 시작해요. 새 작품을 누르면 같은 놀이를 계속할 수 있어요. 버리기를 고르면 보관하지 않은 내용이 사라져요.'],
   ['layers','레이어와 글씨','최대 여섯 층을 쓸 수 있어요. 눈은 보이기, 자물쇠는 잠그기예요. 선택·이동이나 지우개는 선택한 층에만 적용돼요. 실행 취소는 모든 층에서 그린 순서를 따라가요. 글씨를 끌어 옮기고 레이어에서 다시 고쳐요. 꾸미기 층에 합친 직후에는 실행 취소로 되돌릴 수 있어요.'],
   ['speaker','도장, 도안, 소리','도장에서는 모양을 고르고 톡 눌러요. 줄줄이를 켜고 밀면 여러 개가 찍혀요. 색칠 도안에서는 처음 닿은 칸 안에서만 그려져요. 위쪽 스피커는 전체 소리를 끄고 켜요. 도구함의 도구별 소리에서 한 도구만 조용하게 만들 수 있어요.'],
   ['save','보관과 파일 저장','자동 저장은 이 브라우저에서 마지막으로 그리던 그림을 이어 줘요. 저장에서 내 그림에 사본 보관을 선택하면 지금 상태를 따로 남겨요. 사이트 데이터를 지우면 둘 다 사라질 수 있어요. 소중한 그림은 .impasto 파일로 저장해 주세요. 다른 기기로 옮기거나 홈 화면에 설치하기 전에는 저장·백업에서 전체 백업을 받아 두세요.'],
   ['share','공유와 개인 정보','공유에서 서명, PNG, 투명 PNG, JPG를 골라요. 작가 기록은 공유할 때마다 꺼져 있어요. 켜면 받는 사람이 필명과 작품 ID, 내보낸 시각을 읽을 수 있어요. 편집용 작품 파일에는 원본 사진, 숨긴 층과 붓도 들어가요. 어른과 함께 확인한 다음 공유해요.']
  ]
  modal('작업실 사용법 · v16.9','<div class="shortGuide">'+topics.map(([glyph,label,body])=>'<details name="helpTopic"><summary>'+icon(glyph)+label+'</summary><p>'+body+'</p></details>').join('')+'</div><button class="primary" id="ok">그림으로 돌아가기</button>')
 }
 function options(){
  return '<div class="deviceOpts"><div class="sideOpts" role="group" aria-label="도구 막대 위치"><span>도구 막대</span><button id="railLeft">왼쪽</button><button id="railRight">오른쪽</button></div>'+
   '<div class="sideOpts inputChoices" role="group" aria-label="그리기 입력 모드"><button id="autoInput">자동</button><button id="handInput">손 모드</button><button id="stylusOnly">펜 전용</button></div>'+
   '<button id="pressurePanel" aria-label="펜 필압 설정과 시험">'+icon('penTip')+'펜 필압<span id="responseName"></span></button>'+
   '<small id="inputHelp"></small></div>'
 }
 function wire(){
  const sync=()=>{
   $('railLeft').setAttribute('aria-pressed',left)
   $('railRight').setAttribute('aria-pressed',!left)
   PenInput.display()
  }
  function side(v){
   left=v;positionRail();sync()
   try{window.localStorage?.setItem(key,left?'left':'right')}catch{}
  }
  on('railLeft',()=>side(true));on('railRight',()=>side(false))
  PenInput.wire(sync)
  sync()
 }
 // Retain the previous tool only within the current document. Re-entering
 // magic modes here must not open their new-paper workflow.
 function beforeTool(next){
  if(next!==4){resume=null;$('resumeTool').hidden=true;return}
  if(tool===4||!paint||switching)return
  resume={tool,magic,uid:doc.uid,material:loadedPaint,ink:color}
  const name=magic?modeLabel(magic):tool===5?penName():names[tool]
  const btn=$('resumeTool')
  btn.hidden=false;btn.title=name+' 다시 쓰기';btn.setAttribute('aria-label',btn.title)
  $('resumeGlyph').innerHTML=tool===5&&!magic?nibArt(activeNib):magic.startsWith('stamp:')?stickerSVG(lastStamp):
   magic?icon(isShape()?'shapes':'spark'):'<svg viewBox="0 0 64 64">'+forms[tool]+'</svg>'
  $('resumeName').textContent=name
 }
 on('resumeTool',()=>{
  if(!resume||down||sizeDrag||switching||doc.uid!==resume.uid)return
  const prev=resume
  if(prev.magic)activate(prev.magic,true)
  else{
   if(prev.material&&prev.ink===color)loadedPaint=prev.material
   selectTool(prev.tool)
  }
  original(false);drawer(false);save()
 })
 function reset(){
  resume=null;$('resumeTool').hidden=true
  clearTimeout(timer);watch=null
 }
 function saveLabel(long=false){
  const info=Journal.info()
  if(!db||unsaved||info.locked)return long?'자동 저장을 확인할 수 없어요. 작품 파일을 저장해 주세요.':'저장 확인'
  if(info.pending)return long?'이 기기에 자동 저장 중이에요.':'저장 중'
  if(!info.lastTime)return long?'지금 상태를 따로 남기고 계속 그릴 수 있어요.':''
  if(!long)return '자동 저장됨'
  const when=new Date(info.lastTime).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})
  return '이 기기에 자동 저장 · '+when+'\n사본은 따로 남고, 지금 그림은 계속 그릴 수 있어요.'
 }
 function status(){
  const value=saveLabel(),el=$('draftState'),control=$('saveWork')
  el.hidden=!value;el.textContent=value
  const alert=unsaved||!db||Journal.info().locked
  const state=alert?'failed':!value?'empty':Journal.info().pending?'waiting':'done'
  control.setAttribute('data-draft',state)
  if(!alert)control.setAttribute('aria-label',value?'작품 저장 · '+value:'작품 저장')
  const message=$('draftMessage')
  if(message&&dialog.open&&!dialog.classList.contains('working'))message.textContent=saveLabel(true)
 }
 function track(job){
  if(!job){status();return}
  if(job===watch)return
  watch=job;clearTimeout(timer)
  // Don't flicker while rapid short strokes commit.
  timer=setTimeout(status,260)
  const complete=()=>{if(watch===job){clearTimeout(timer);watch=null;status()}}
  job.then(complete,complete)
 }
 // A second touch landing on a control during a pen stroke must not open
 // a panel, select a new pen or roll the stroke back.
 function shield(e){
  if(e.pointerType==='touch'&&down?.pencil&&!stage.contains?.(e.target)){
   e.preventDefault();e.stopImmediatePropagation()
  }
 }
 document.addEventListener('pointerdown',shield,true)
 document.addEventListener('click',shield,true)
 return {help,options,wire,beforeTool,reset,status,track,saveLabel,disposePanel:null,
  get penOnly(){return PenInput.mode==='pen'},get left(){return left}}
})()
