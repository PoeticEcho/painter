'use strict'
const nibs={
 pencil:['연필',14,'#e39b38','사각사각, 종이 결이 보여요'],
 felt:['사인펜',20,'#da5577','끝이 동그랗고 또렷해요'],
 highlight:['형광펜',66,'#c3e72d','밑그림이 비쳐요'],
 marker:['마커',44,'#476de1','방향에 따라 굵기가 달라요'],
 water:['물감붓',56,'#27a888','붓결을 따라 물감이 발려요']
}
let activeNib='pencil',family='draw',lastImpact=0
let nibSizes=Object.fromEntries(Object.entries(nibs).map(([id,v])=>[id,v[1]]))
function penName(){
 if(typeof loadedPaint!=='undefined'&&loadedPaint&&activeNib==='water')return loadedPaint.material==='watercolor'?'수채화':loadedPaint.medium.kind==='gel'?'유화 나이프':'유화붓'
 return activeNib==='custom'?(doc?.tips?.[selectedTip]?.name||'내 붓'):nibs[activeNib][0]}
function nibArt(id){
 if(id==='custom')id='water'
 const c=nibs[id][2],brush=id==='water',pen=id==='pencil',w=brush?6:pen?8:id==='felt'?9:12
 const tip=brush?'<path fill="#cc8d54" d="M24 38Q16 46 20 54T16 63Q44 60 37 39Z"/><path fill="'+c+'" d="M19 51Q28 55 37 47Q37 61 16 63Q22 57 19 51"/>':
 pen?'<path fill="#ffdfb2" d="M24 43H40L32 63Z"/><path fill="#353342" d="M29 55H35L32 63Z"/>':
 '<path fill="#f6eee1" d="M21 41H43L38 52H26Z"/><path fill="'+c+'" d="'+(id==='felt'?'M28 51V57Q32 67 36 57V51Z':'M25 50V62L39 57V50Z')+'"/>'
 return '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(38 32 32)"><rect x="'+(32-w)+'" y="1" width="'+2*w+'" height="44" rx="4" fill="'+c+'"/><rect x="'+(34-w)+'" y="5" width="4" height="34" rx="2" fill="#ffffff75"/>'+tip+'<path stroke="#ece5d8" stroke-width="3" d="M'+(32-w)+' 10h'+2*w+'"/>'+(brush?'<rect x="24" y="28" width="16" height="14" rx="2" fill="url(#steel)"/>':'')+'</g></svg>'
}
function showFamily(i){
 if(i<4){lastImpact=i;family='impact'}
 if(i===5)family='draw'
 const draw=family==='draw'
 for(let j=0;j<4;j++)$('tool'+j).hidden=draw
 $('tool5').hidden=$('stampTool').hidden=$('wonderTool').hidden=$('pickInk').hidden=!draw
 $('dock').classList.toggle('painting',!draw)
 $('tools').setAttribute('aria-label',draw?'그리기 도구':'물감 놀이 도구')
 for(const id of ['stampTool','wonderTool']){
  $(id).classList.remove('active');$(id).setAttribute('aria-pressed','false')
 }
 $('penMenu').textContent='붓 종류 고르기'
 $('tool5').innerHTML=nibArt(activeNib)+'<span></span>'
 $('tool5').querySelector('span').textContent=(loadedPaint&&i===5?penName():'붓 종류')+' ⌄'
 $('tool5').title='붓 종류 · '+penName()
 $('writeTab').setAttribute('aria-pressed',draw)
 $('impactTab').setAttribute('aria-pressed',!draw)
 $('penMenu').hidden=i!==5
}
function openBrushes(my=false){
 modal('붓 보관함','<div class="brushRoom"><div class="basicShelf"><h3>기본 붓</h3><div class="nibList">'+Object.entries(nibs).map(([id,[title,,c,desc]])=>
  '<button id="nib-'+id+'" aria-pressed="'+(tool===5&&!magic&&activeNib===id)+'">'+nibArt(id)+'<span>'+title+'<small>'+desc+'</small></span><canvas id="line-'+id+'" width="210" height="92"></canvas></button>'
 ).join('')+'</div></div>'+brushPanel()+'</div>')
 openRack(my===true)
 for(const [id,[title,,c]] of Object.entries(nibs)){
  const view=$('line-'+id),demo=new Paint(view,210,92,new Uint8ClampedArray(210*92*4).fill(255))
  demo.rgb.fill(255)
  let from
  for(let x=21;x<=189;x+=3){
   const y=46-18*Math.sin((x-21)*.052)
   demo.impact({x,y,r:({pencil:5,felt:8,highlight:18,marker:15,water:15})[id],nib:id,tool:5,color:hex(id==='pencil'?'#323747':c),power:.48+.38*Math.sin(x/62),from,begin:!from})
   from={x,y}
  }
  demo.light()
  on('nib-'+id,()=>{
   if(magic)endMagic()
   nibSizes[activeNib]=settings[5][0];activeNib=id;settings[5][0]=nibSizes[id]
   selectTool(5);dialog.close();save();note(title+' · '+settings[5][0]+' px',900)
  })
 }
}
let previousInk
function varyInk(){
 const base=color||sampled
 const rgb=hex(base),avg=rgb.reduce((a,b)=>a+b)/3
 const shift=(avg<35?1:avg>220?-1:Math.random()<.5?-1:1)*(14+Math.random()*13)
 const next='#'+rgb.map(n=>Math.round(clamp(n+shift+Math.random()*24-12,0,255)).toString(16).padStart(2,'0')).join('')
 setColor(next)
 previousInk=base;$('oldInk').hidden=false;$('oldDot').style.background=base
}

// Pens, individual magic pens, the stamp family and each impact tool have
// independent ranges. Shapes use the selected pen's width and range.
const sizeSteps=[120,280,480,800]
const maxWidth=i=>i===6?0:i<4?480:800
const minWidth=i=>i===6?0:i===5?1:8
const sizeKey=()=>tool!==5?'tool'+tool:magic.startsWith('stamp:')?'stamp':
 magic&&Object.hasOwn(specials,magic)?'wonder-'+magic:'nib-'+activeNib
let sizeLimits={}
function sizeLimit(){
 if(tool===6)return 0
 return sizeLimits[sizeKey()]??(tool<4?280:480)
}
function sizeFraction(value,min,max){
 return max===min?0:Math.pow(clamp((value-min)/(max-min)),1/2.4)
}
function sizeFromFraction(frac,min,max){
 return Math.round(min+Math.pow(clamp(frac),2.4)*(max-min))
}

function editSize(){
 if(tool===6||down||sizeDrag)return
 let cap=sizeLimit(),value=settings[tool][0]
 const low=minWidth(tool),steps=sizeSteps.filter(n=>n<=maxWidth(tool))
 modal($('currentTool').textContent+' 크기',`
 <div class="sizeEditor">
  <div class="sizeSteps" role="group" aria-label="현재 크기">
   <button id="oneLess" aria-label="1픽셀 작게">${icon('minus')}</button>
   <label><input id="widthNumber" type="number" inputmode="numeric" aria-label="현재 크기" min="${low}" value="${value}"> px</label>
   <button id="oneMore" aria-label="1픽셀 크게">${icon('plus')}</button>
  </div>
  <input type="range" id="widthRange" min="${low}" aria-label="현재 크기 조절">
  <div class="sizeEnds"><span>${low} px</span><span id="widthEnd"></span></div>
  <h3>최대 크기</h3>
  <div class="sizeCaps" role="group" aria-label="최대 크기">${steps.map(n=>'<button id="cap'+n+'" aria-label="최대 '+n+'픽셀">'+n+'</button>').join('')}</div>
  <p id="sizeGuide"></p>
 </div><button class="primary" id="useSize">적용하기</button>`)
 const number=$('widthNumber'),bar=$('widthRange')
 const sync=(n,typing=false)=>{
  value=clamp(Math.round(n),low,cap)
  bar.max=number.max=cap;bar.value=value
  if(!typing)number.value=value
  $('oneLess').disabled=value<=low;$('oneMore').disabled=value>=cap
  $('widthEnd').textContent=cap+' px'
  $('sizeGuide').textContent=typing&&n!==value?value+' px로 적용돼요.':'크기 막대를 잡고 캔버스 쪽으로 당겨 위아래로 움직이면 조금씩 바뀌어요.'
  bar.style.setProperty('--v',100*(value-low)/(cap-low)+'%')
  for(const step of steps)$('cap'+step).setAttribute('aria-pressed',step===cap)
 }
 for(const n of steps)on('cap'+n,()=>{cap=n;sync(number.value===''?value:+number.value)})
 number.onfocus=()=>number.select()
 number.oninput=()=>sync(+number.value,true)
 number.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('useSize').click()}}
 bar.oninput=()=>sync(+bar.value)
 on('oneLess',()=>sync(value-1));on('oneMore',()=>sync(value+1))
 on('useSize',()=>{
  sizeLimits[sizeKey()]=cap
  $('r0').max=cap
  changeSize(value);updateSize();dialog.close();hint();save()
 })
 sync(value)
}
