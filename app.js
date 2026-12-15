'use strict';
const $=s=>document.getElementById(s),on=(s,f)=>$(s).onclick=f;
let magic='',penSize=14,stampSize=148,picking=false
function setPicking(on){
 picking=on;$('pickInk').classList.toggle('on',on)
 $('pickInk').setAttribute('aria-pressed',on)
}
const fx=StudioAudio.create(window)
const icons={
 hub:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 layers:'M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17',
 visible:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
 hidden:'M3 3L21 21M10 5Q17 4 22 12L19 16M5 8L2 12Q8 21 16 18',
 locked:'M5 10H19V21H5ZM8 10V7A4 4 0 1 1 16 7V10M12 14V17',
 unlocked:'M5 10H19V21H5ZM8 10V7A4 4 0 1 1 16 7M12 14V17',
 penTip:'M4 16L16 4Q18 2 20 4Q22 6 20 8L8 20L2 22ZM13 7L17 11M4 16L8 20',
 mallet:'M7 3L19 10L15 16L3 9ZM9 13L4 21L7 22L12 14M19 10L22 12L18 18L15 16',
 speaker:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q25 12 19 19',
 quiet:'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M22 9L16 15',
 save:'M5 3H16L21 8V21H3V3ZM8 3V10H16V3M7 21V14H17V21',
 bulb:'M9 18H15M10 21H14M9 15Q9 14 7 12A6.8 6.8 0 1 1 17 12Q15 14 15 15ZM10 8Q10 6 13 6',
 shapes:'M5 3H14L20 13H10ZM11 14V21H3V13H8M21 18A4 4 0 1 1 13 18A4 4 0 1 1 21 18',
 blend:'M15 14a6 6 0 1 1-12 0c0-3 6-10 6-10s6 7 6 10ZM21 14a6 6 0 1 1-12 0c0-3 6-10 6-10s6 7 6 10Z',
 film:'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M10 7L17 12L10 17Z',
 pages:'M4 4Q8 3 12 6Q16 3 20 4V19Q16 18 12 21Q8 18 4 19ZM12 6V21',

 dropper:'M14 5L17 2A3 3 0 0 1 22 7L19 10M11 5L19 13M13 7L4 16L2 22L8 20L17 11',
 spark:'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2V8M16 5H22M19 17V21M17 19H21',
 album:'M2 7V5Q2 3 4 3H9L12 6H20Q22 6 22 8V19Q22 21 20 21H4Q2 21 2 19ZM3 18L9 12L14 17L17 14L22 19M16 10H16.1',

 down:'M6 9l6 6 6-6',next:'M9 5l7 7-7 7',undo:'M9 5L3 11l6 6M3 11h11q7 0 7 8',redo:'M15 5l6 6-6 6M21 11H10q-7 0-7 8',
 grid:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M9 3v18M15 3v18M3 9h18M3 15h18',
 compare:'M12 2v20M9 4H5Q3 4 3 6v12q0 2 2 2h4M15 4h4q2 0 2 2v12q0 2-2 2h-4M16 8l4-3M16 13l5-4M16 18l5-4',
 photo:'M12 4H5Q3 4 3 6v12q0 2 2 2h14q2 0 2-2v-7M4 17l5-5 4 4 3-3 5 5M8 8a1 1 0 1 0 .1 0M19 2v6M16 5h6',
 share:'M12 15V2m-5 5 5-5 5 5M7 10H5q-2 0-2 2v8q0 2 2 2h14q2 0 2-2v-8q0-2-2-2h-2',
 reset:'M4 10a8 8 0 1 1 1 6M4 4v6h6',minus:'M5 12h14',plus:'M5 12h14M12 5v14',fit:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3m0 3v.1',x:'M5 5l14 14M5 19L19 5',tune:'M4 7h4m4 0h8M4 17h9m4 0h3M8 5h4v4H8zM13 15h4v4h-4z'
};
const icon=id=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(el=>{el.insertAdjacentHTML('afterbegin',icon(el.dataset.i));if(el.title)el.setAttribute('aria-label',el.title)})
const names=['망치','나이프','평붓','스펀지','지우개','펜','페인트통'],titles=['원형 망치','팔레트 나이프','평붓','바다 스펀지','지우개','라운드 펜','페인트통'];
const forms=[
 '<rect x="26" y="20" width="11" height="45" rx="4" fill="url(#wood)"/><rect x="25" y="22" width="13" height="7" rx="1" fill="#48434a"/><rect x="10" y="5" width="44" height="20" rx="4" fill="url(#steel)" transform="rotate(180 32 15)"/><path d="M13 6v18M51 6v18" stroke="#181e2866" stroke-width="2"/><path d="M22 7v16M41 7v16" stroke="#fff5"/><rect x="27" y="32" width="9" height="25" rx="3" fill="#ffa45544"/>',
 '<rect x="26" y="39" width="12" height="26" rx="5" fill="url(#wood)"/><rect x="27" y="37" width="10" height="7" fill="url(#metal)"/><path d="M32 40v-5l5-5-5-4" stroke="#c7b6a6" stroke-width="4" fill="none"/><path d="M32 0Q30 1 23 22Q23 32 32 32Q42 31 41 22Z" fill="url(#metal)"/><path d="M32 1L24 23L32 31Z" fill="#fff6"/>',
 '<rect x="27" y="24" width="10" height="41" rx="5" fill="url(#wood)"/><path d="M20 2q10 4 24 0l-2 22H22Z" fill="url(#hair)"/><path d="M21 3q4 2 8 0t9 0l6-1-1 9-3-4-5 4-4-3-6 5-4-3" fill="#ff976c"/><path d="M22 20h20v10l-5 7H27l-5-7z" fill="url(#metal)"/><path d="M22 23h20m-19 7h18" stroke="#53545a"/>',
 '<rect x="11" y="12" width="42" height="43" rx="12" fill="#a56123"/><rect x="11" y="9" width="42" height="38" rx="11" fill="url(#foam)"/>'+Array.from({length:44},(_,i)=>'<circle cx="'+(17+i*11%31)+'" cy="'+(15+i*17%27)+'" r="'+(i%4*.48+.6)+'" fill="#78390a66"/>').join(''),
 '<rect x="17" y="6" width="30" height="52" rx="6" fill="#a96570"/><rect x="16" y="4" width="26" height="51" rx="5" fill="#f7a6a5"/><path d="M16 25h26l5 3v22l-5-3H16Z" fill="#ddd9d3"/><path d="M42 25l5 3v22l-5-3Z" fill="#a39793"/>'
];
forms.push('<rect x="26" y="7" width="12" height="38" rx="4" fill="#8cb9d3"/><path d="M26 42h12l-6 19z" fill="#dac7a2"/><path d="m30 54 2 7 2-7" fill="#33363a"/><path d="M28 9v30" stroke="#c4e1ed" stroke-width="2"/>')
forms.push('<g transform="rotate(-66 32 32)"><path d="M11 20h37l-3 30q-15 7-31 0z" fill="url(#metal)"/><path d="M13 25h34l-2 21q-14 5-31 0Z" fill="#48b9cb"/><ellipse cx="29" cy="20" rx="20" ry="6" fill="#dddde1"/><ellipse cx="29" cy="20" rx="17.5" ry="4" fill="#319bad"/><path d="M13 28Q10-11 32 7Q41 13 41 27" fill="none" stroke="#ebe9e4" stroke-width="3"/><path d="M33 18q20-3 22 5l2 15q-4 9-7 0l-1-11q-2-6-16-4" fill="#6ee4ef"/></g>')
const gradients={wood:['#6f331e','#e4a167','#ba6935','#773b27'],metal:['#73777e','#f8faf9','#a1a5aa','#555966'],steel:['#474a51','#a4a7ac','#faf9f5','#74767a'],hair:['#64351b','#d69959','#b86d32','#703c1e'],foam:['#da8735','#ffdb77','#ffd067','#e99440']};
$('tools').innerHTML='<svg style="position:absolute;width:0;height:0"><defs>'+Object.entries(gradients).map(([id,c])=>'<linearGradient id="'+id+'" '+(id==='steel'?'x2="0" y2="1"':'')+'>'+c.map((v,j)=>'<stop offset="'+j/3+'" stop-color="'+v+'"/>').join('')+'</linearGradient>').join('')+'</defs></svg>'+[5,0,1,2,3,6,4].map(i=>(i===6?'<button id="stampTool" title="도장"></button><button id="wonderTool" title="신기한 펜"></button>':'')+'<button id="tool'+i+'" title="'+titles[i]+'"><svg viewBox="0 0 64 64"><g transform="rotate(38 32 32) scale(.94) translate(2 2)">'+forms[i]+'</g></svg>'+names[i]+'</button>').join('')
let down=null,pinch=null,anim=null
let tool=0,configs=[[104,72,55,50],[110,86,12,50],[73,47,5,50],[95,50,28,50],[106,0,0],[14,0,0],[0,0,0]],settings=configs.map(v=>v.slice()),color=null;
let doc,paint,photo,refImage,historyList=[],future=[],scale=1,fitScale=1,tx=0,ty=0,cols=60,showGrid=false,compare=false;
const art=$('art'),stage=$('stage'),frame=$('frame'),dialog=$('dialog'),aside=document.querySelector('aside')
function note(msg,d=1800){
 let el=$('note');el.textContent=msg;el.style.opacity=1;clearTimeout(note.timer);note.timer=setTimeout(()=>el.style.opacity=0,d)
}
function range(id,text,value,min,max,unit,update){
 let el=document.createElement('label');el.innerHTML='<span class="row">'+text+'<output></output></span><input aria-label="'+text+'" type="range" id="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'">';
 let input=el.lastChild;function render(){el.querySelector('output').textContent=input.value+unit;input.style.setProperty('--v',(input.value-min)/(input.max-min)*100+'%')}
 input.oninput=()=>{render();update(+input.value)};render();return el
}
let panelTab='settings',lastInk='#ff705d',sampled='#eacdbb',sizeTimer,sizeDrag=null
let playRoom=null,paletteEvents=null
// Keep the applicator separate from its pigment and medium.
function takesPaint(i,nib){return i>=0&&i<4||i===5&&(nib==='water'||nib==='custom')}
function paintNibActive(){return !magic&&takesPaint(tool,activeNib)}
function syncInk(){
 const enabled=paintNibActive()
 $('paletteRail').hidden=!enabled
 if(!enabled)paletteEvents?.hide()

 let value=color||sampled
 document.documentElement.style.setProperty('--ink',value)
 const sides=Pigment.pairLabels(loadedPaint)
 const known=Pigment.label(value),word=sides?sides.join(' · '):known
 const title=magic==='rainbow'?'무지개':(color?'':'사진 색 · ')+word
 $('railInk').textContent=magic==='rainbow'?'무지개':sides?sides.join('·'):known
 $('inkButton').setAttribute('aria-label',title+' · 색 고르기')
 $('inkName').textContent=title
 $('sampleInk').title=title+' · '+value.toUpperCase()
 $('inkButton').title=title+' · 색 고르기'
 $('tune').title=title+' · 색상과 도구 설정'
 $('tune').setAttribute('aria-label',$('tune').title)
 const picked=sides?.length===2&&(loadedPaint.brush.pickup||Pigment.pair(loadedPaint.pigmentsQ4).map(i=>Pigment.rgb(Pigment.one(i))))
 const face=sides?.length===1?'rgb('+loadedPaint.brush.pickup[0]+')':picked?'linear-gradient(120deg,rgb('+picked[0]+') 49%,rgb('+picked[1]+') 51%)':value
 document.documentElement.style.setProperty('--ink-face',face);playRoom?.sync()
 document.body.classList.toggle('from-photo',!color)
}
function atPoint(pt){
 if(color||!paint)return
 const value='#'+paint.sample(pt.x,pt.y).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('')
 if(sampled!==value){sampled=value;syncInk()}
}
function updateSize(){
 let n=settings[tool][0],lo=minWidth(tool),hi=sizeLimit()
 $('quick').hidden=$('editSize').hidden=tool===6
 if(tool!==6){
  const r=$('r0')
  if(r){
   r.max=hi;r.value=n
   r.style.setProperty('--v',100*(n-lo)/(hi-lo)+'%')
  }
  $('editSize').textContent='최대 크기 · '+hi+' px  ›'
 }
 $('currentTool').textContent=magic?modeLabel(magic):tool===5?penName():names[tool]
 $('currentSize').textContent=tool===6?'채우기':n+' px'
 $('quickOut').textContent=n+' px'
 $('sizeButton').title=tool===6?'색 고르기':'크기 조절 · 최대 '+hi+' px'
 $('sizeButton').setAttribute('aria-label',$('currentTool').textContent+' '+$('currentSize').textContent+' · '+$('sizeButton').title)
 $('quick').setAttribute('aria-valuemax',hi)
 $('quick').setAttribute('aria-valuemin',lo);$('quick').setAttribute('aria-valuenow',n)
 $('quick').style.setProperty('--level',(sizeFraction(n,lo,hi)*100)+'%')
}
function panel(){
 $('settings').hidden=panelTab!=='settings';$('colors').hidden=panelTab!=='color';$('source').hidden=panelTab!=='settings'
 for(let [id,v] of [['settingTab','settings'],['colorTab','color']]){$(id).classList.toggle('active',panelTab===v);$(id).setAttribute('aria-pressed',panelTab===v)}
 updateSize()
}
function drawer(open,tab=panelTab){
 if(open)setPicking(false)
 const changed=document.body.classList.contains('expanded')!==open
 document.body.classList.toggle('expanded',open);$('tune').setAttribute('aria-expanded',open)
 if(open&&tab==='color'&&doc){$('activePaint').hidden=!loadedPaint;extraSwatches();window.refreshPins?.()}
 panelTab=tab;panel()
 if(changed&&paint)refit()
}
on('settingTab',()=>drawer(true,'settings'));on('colorTab',()=>drawer(true,'color'))
on('sampleInk',()=>drawer(true,'color'));on('fold',()=>drawer(false))
on('inkButton',()=>drawer(!document.body.classList.contains('expanded')||panelTab!=='color','color'))
on('tune',()=>drawer(!document.body.classList.contains('expanded'),'color'))
on('sizeButton',()=>tool===6?drawer(true,'color'):editSize())
on('editSize',editSize)
function hint(){
 if(!paint||tool===6)return
 let d=Math.max(1,settings[tool][0]*scale*(tool===4?1.1:1))
 let shown=Math.min(d,Math.min(stage.clientWidth,stage.clientHeight)*.68)
 $('sizeRing').style.width=$('sizeRing').style.height=shown+'px'
 $('sizeValue').textContent=$('currentTool').textContent+'  '+settings[tool][0]+' px'+(shown<d?' · 축소 표시':'')
 $('sizeHint').hidden=false
 clearTimeout(sizeTimer);sizeTimer=setTimeout(()=>{$('sizeHint').hidden=true},800)
}
function changeSize(v){
 let r=$('r0');if(!r)return
 r.value=clamp(Math.round(v),minWidth(tool),sizeLimit());r.oninput()
}
const quick=$('quick')
quick.onpointerdown=e=>{
 if(sizeDrag||e.button!==0||down||tool===6)return
 fx.unlock();e.preventDefault();quick.setPointerCapture(e.pointerId)
 let lo=minWidth(tool),hi=sizeLimit()
 sizeDrag={id:e.pointerId,x:e.clientX,y:e.clientY,origin:e.clientY,frac:sizeFraction(settings[tool][0],lo,hi),lo,hi,moved:false}
 hint()
}
quick.onpointermove=e=>{
 let d=sizeDrag;if(!d||d.id!==e.pointerId)return
 d.moved||=Math.abs(e.clientY-d.origin)>2
 if(!d.moved)return
 const fine=DeskUI.left?e.clientX-d.x>52:d.x-e.clientX>52
 d.frac=clamp(d.frac+(fine ? .15 : 1)*(d.y-e.clientY)/Math.max(110,$('track').clientHeight));d.y=e.clientY
 changeSize(sizeFromFraction(d.frac,d.lo,d.hi))
 if(fine){hint();$('sizeValue').textContent+=' · 미세 조절'}
}
quick.onpointerup=e=>{
 if(sizeDrag?.id!==e.pointerId)return
 if(!sizeDrag.moved){
  const box=quick.getBoundingClientRect(),step=1
  if(e.clientY<box.top+38)changeSize(settings[tool][0]+step)
  if(e.clientY>box.bottom-58)changeSize(settings[tool][0]-step)
 }
 sizeDrag=null;save()
}
quick.onpointercancel=quick.onlostpointercapture=e=>{if(e.pointerId===sizeDrag?.id){sizeDrag=null;fx.stop()}}
quick.onkeydown=e=>{
 const delta={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:10,PageDown:-10,Home:-sizeLimit(),End:sizeLimit()}[e.key]
 if(delta){e.preventDefault();changeSize(settings[tool][0]+delta);save()}
}
const currentVoice=()=>StudioAudio.voice(tool,magic,activeNib)
function strength(value){
 // Default 50 leaves all earlier pressure curves intact.
 const bias=(settings[tool][3]??50)/50-1
 return clamp(value+(bias>0?1-value:value)*bias*.82)
}
function soundParams(power,speed=0,drag=false){
 const [size,vis,splash]=settings[tool]
 return {size,vis:vis/100,splash:tool===2?0:splash/100,power,speed,drag,nib:activeNib}
}
function hearChange(){fx.preview(currentVoice(),soundParams(strength(.56)))}
function updateSpeaker(){
 const el=$('speaker'),audible=fx.enabled&&fx.level>0
 el.title=audible?'효과음 끄기':'효과음 켜기'
 el.setAttribute('aria-label',el.title);el.setAttribute('aria-pressed',audible)
 el.innerHTML=icon(audible?'speaker':'quiet')
}
function toggleSound(){
 fx.setEnabled(!fx.enabled||!fx.level);updateSpeaker()
 note(fx.enabled?'효과음을 켰어요':'효과음을 껐어요')
}
on('speaker',toggleSound)
updateSpeaker()
$('settings').addEventListener('change',e=>{if(e.target.type==='range')save()})
$('settings').addEventListener('pointerdown',e=>{if(e.target.type==='range')fx.unlock()},{passive:true})
document.addEventListener('visibilitychange',()=>{if(document.hidden)fx.stop()})
window.addEventListener('pagehide',fx.stop)
window.addEventListener('touchend',fx.releaseGesture,{passive:true})
function selectTool(i){
 if(doc)DeskUI.beforeTool(i)
 if(!takesPaint(i,activeNib))loadedPaint=null
 if(down)cancel()
 fx.stop();setPicking(false)
 if(magic)endMagic()
 tool=i;names.forEach((_,k)=>{$('tool'+k).classList.toggle('active',i===k);$('tool'+k).setAttribute('aria-pressed',i===k)})
 $('sizeHint').hidden=true
 $('toolTitle').textContent=i===5?penName():titles[i];$('ranges').replaceChildren();$('bucketHelp').hidden=$('bucketSettings').hidden=i!==6;$('reset').hidden=i===6
 if(i===6&&!color)setColor(lastInk)
 $('auto').disabled=!!doc?.manual||i===6
 ;['크기','점도','튐 정도','누르는 힘'].slice(0,i===6?0:i>=4?1:4).forEach((s,j)=>$('ranges').append(range('r'+j,s,settings[i][j],j?0:minWidth(i),j?100:Math.max(settings[i][0],sizeLimit()),j?'%':' px',v=>{
  if(settings[i][j]===v)return
  settings[i][j]=v;if(!j){updateSize();hint()}
  hearChange()
 })))
 showFamily(i);panel();syncInk()
 if(paintNibActive())paletteEvents?.changed?.()
}
names.forEach((_,i)=>on('tool'+i,()=>{
 if(down||sizeDrag)return
 setPicking(false)
 if(i===5){openBrushes();return}
 if(i<4)playRoom?.enter()
 if(tool===i){const tab=i===6?'color':'settings';drawer(!document.body.classList.contains('expanded')||panelTab!==tab,tab);return}
 selectTool(i)
 if(i===6){drawer(true,'color');note('선 안쪽을 톡! · 설정에서 틈새를 조절해요.',1800)}
 else drawer(i<4,'settings')
 }));selectTool(5)
on('writeTab',()=>{
 if(tool<4&&loadedPaint&&!takesPaint(5,activeNib)){
  nibSizes[activeNib]=settings[5][0];activeNib='water';settings[5][0]=nibSizes.water
 }
 selectTool(5);drawer(false)
})
on('impactTab',()=>{selectTool(lastImpact);playRoom?.enter();drawer(false)})
on('penMenu',()=>magic.startsWith('stamp')?stampMenu():magic&&!isShape()?wonderMenu():openBrushes())
on('pickInk',()=>{if(picking){setPicking(false);note('색 추출을 취소했어요')}else $('dropper').click()})
on('vary',varyInk)
on('oldInk',()=>{if(previousInk)setColor(previousInk)})
on('reset',()=>{
 delete sizeLimits[sizeKey()];updateSize()
 if(magic.startsWith('stamp')||Object.hasOwn(specials,magic))changeSize(startingSizes[magic]||148)
 else{
  settings[tool]=configs[tool].slice()
  if(tool===5)settings[5][0]=activeNib==='custom'?104:nibs[activeNib][1]
  selectTool(tool);hearChange()
 }
 save();note('도구 설정을 복원했어요')
})
const palette=['#262b37','#ffffff','#9b6348','#ea4252','#ff863d','#ffcb36','#99ce49','#28ad86','#59d5e1','#389bff','#414bc9','#9856cf','#f15ca9','#ffb2ac','#ffe7ac','#cceba1','#ace3fa','#c7b7fa','#a4a8b3']
function setColor(c){
 if(c)playRoom?.direct()
 if(loadedPaint){
  loadedPaint=null;updateSize()
  $('toolTitle').textContent=tool===5?penName():titles[tool]
  $('tool5').querySelector('span').textContent='붓 종류 ⌄'
 }
 previousInk=null;$('oldInk').hidden=true
 if((magic==='rainbow'||magic==='starshower')&&c!==color)selectTool(5)
 if(magic.startsWith('stamp')&&c&&c!==color)stampTint=true
 color=c;window.refreshPins?.();if(c){lastInk=c;$('customInk').value=c;$('picker').value=c}
 syncInk();$('auto').classList.toggle('active',!c);$('fixed').classList.toggle('active',!!c)
 $('palette').replaceChildren()
 ;[...palette,null].forEach(v=>{let el=document.createElement('button');el.title=v?Pigment.label(v):'사용자 색상';el.setAttribute('aria-label',el.title)
 el.setAttribute('aria-pressed',!!c&&(v===c||(!v&&!palette.includes(c))))
 if(v)el.style.background=v;else el.innerHTML=icon('plus')
 el.classList.toggle('active',!!c&&(v===c||(!v&&!palette.includes(c))))
 el.onclick=()=>{if(!v){$('picker').click();return}setColor(v);drawer(false)}
 $('palette').append(el)})
}
$('customInk').oninput=e=>setColor(e.target.value);setColor(null)
on('auto',()=>{if(tool<4)return playRoom.choose('source');setColor(null);drawer(false)});on('fixed',()=>tool<4?playRoom.choose('manual'):setColor(color||lastInk))
$('picker').oninput=e=>setColor(e.target.value)
for(let id of ['customInk','picker'])$(id).onchange=e=>{setColor(e.target.value);drawer(false)}
function fitRatio(){
 let gap=doc.manual?0:Math.min(24,stage.clientHeight*.035)
 return Math.min(Math.max(1,stage.clientWidth-2*gap)/paint.w,Math.max(1,stage.clientHeight-2*gap)/paint.h)
}
let oldW=0,oldH=0
function layout(){
 fitScale=scale=fitRatio()
 tx=(stage.clientWidth-paint.w*scale)/2;ty=(stage.clientHeight-paint.h*scale)/2;position()
}
function refit(){
 if(!oldW||Math.abs(scale/fitScale-1)<.001){layout();return}
 let cx=(oldW/2-tx)/scale,cy=(oldH/2-ty)/scale,ratio=scale/fitScale
 fitScale=fitRatio();scale=fitScale*ratio;tx=stage.clientWidth/2-cx*scale;ty=stage.clientHeight/2-cy*scale;position()
}
function position(){
 oldW=stage.clientWidth;oldH=stage.clientHeight;
 let w=paint.w*scale,h=paint.h*scale;
 tx=clamp(tx,Math.min(0,100-w),stage.clientWidth-Math.min(w,100));ty=clamp(ty,Math.min(0,100-h),stage.clientHeight-Math.min(h,100))
 frame.style.transform='translate3d('+tx+'px,'+ty+'px,0)';frame.style.width=w+'px';frame.style.height=h+'px';frame.style.visibility='visible';
 $('percent').textContent=Math.round(scale/fitScale*100)+'%'
}
function zoom(r,x,y,cx=x,cy=y){
 let next=clamp(scale*r,.4*fitScale,8*fitScale);tx=cx-(x-tx)*next/scale;ty=cy-(y-ty)*next/scale;scale=next;position()
}
on('fit',layout);on('percent',layout)
;['less','more'].forEach((id,i)=>on(id,()=>zoom(i?1.25:.8,tx+paint.w*scale/2,ty+paint.h*scale/2)))
stage.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.002),e.clientX-stage.getBoundingClientRect().left,e.clientY-stage.getBoundingClientRect().top)},{passive:false})
window.onresize=()=>{if(paint){cancel();finish();refit()}}
function grid(){
 $('cells').textContent=paint.nx+' × '+paint.ny+' 격자';$('mesh').style.backgroundSize=100/paint.nx+'% '+100/paint.ny+'%';$('mesh').style.display=showGrid?'block':'none';$('grid').classList.toggle('on',showGrid);$('grid').setAttribute('aria-pressed',showGrid)
}
on('grid',()=>{showGrid=!showGrid;grid()})
function original(v){compare=v;$('axis').hidden=v;$('guide').style.display=v?'block':'none';$('compare').classList.toggle('on',v);$('compare').setAttribute('aria-pressed',v);if(v)note('원본 비교 중 · 다시 누르면 작품으로 돌아가요')}
on('compare',()=>original(!compare))
let paintedSamples=0
function controls(){
 $('undo').disabled=!historyList.length;$('redo').disabled=!future.length
}
controls()
function replay(){
 RecentPaint.clear()
 paint.resetAll()
 const trail={}
 for(let list of historyList)for(let p of list){if(p.cols!==cols){paint.setGrid(p.cols);cols=p.cols}paint.impact(p,1,trail)}
 paint.endSweep?.()
 if(cols!==doc.cols)paint.setGrid(cols=doc.cols);paint.light();controls()
}
on('undo',()=>{
 cancel();finish();original(false)
 if(historyList.length){
  const group=historyList.pop();paintedSamples-=group.length
  future.push(group)
  if(group[0].edit)Atelier.navigate(group[0].edit,false)
  if(group[0].spawn)Atelier.navigate(group[0].spawn,false)
  if(group[0].spawn||group[0].edit)playRoom.navigate(group[0],false)
  if(!RecentPaint.revert(paint,group))replay()
  controls();save()
 }
})
on('redo',()=>{
 cancel();finish();original(false)
 if(future.length){
  const group=future.pop();paintedSamples+=group.length
  if(group[0].edit)Atelier.navigate(group[0].edit,true)
  if(group[0].spawn)Atelier.navigate(group[0].spawn,true)
  if(group[0].letter||group[0].edit)RecentPaint.clear()
  else RecentPaint.begin(paint)
  const trail={}
  for(const p of group){if(p.cols!==cols)paint.setGrid(cols=p.cols);paint.impact(p,1,trail)}
  paint.endSweep?.()
 if(cols!==doc.cols)paint.setGrid(cols=doc.cols)
  if(!RecentPaint.commit(group,true))paint.light()
  historyList.push(group)
  if(group[0].spawn||group[0].edit)playRoom.navigate(group[0],true)
  controls();save()
 }
})
async function renderSaved(paint,historyList,doc){
 let cols=doc.cols
 // Yield during long replays. The modal or startup curtain owns input.
 const heading=$('heading'),title=heading.textContent
 const trail={}
 let since=performance.now(),n=0
 for(const group of historyList)for(const p of group){
  if(p.cols!==cols)paint.setGrid(cols=p.cols)
  paint.impact(p,1,trail)
  if(((++n&31)===0||p.r>160||p.tool===6)&&performance.now()-since>22){
   if(dialog.open)heading.textContent='그림을 펼치는 중 · '+n.toLocaleString()+'점'
   await new Promise(r=>setTimeout(r,0));since=performance.now()
  }
 }
 paint.endSweep?.()
 if(cols!==doc.cols)paint.setGrid(cols=doc.cols)
 heading.textContent=title
 paint.light()
}
function pixels(image,w,h,view=canvas(w,h)){
 view.width=w;view.height=h;let ctx=view.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);return ctx.getImageData(0,0,w,h).data
}
// A stalled device store or decoder must never strand the drawing screen.
function within(task,ms,why){
 let timer
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(why)),ms)})
 return Promise.race([task,timeout]).finally(()=>clearTimeout(timer))
}
function assetURL(src){return window.impastoAssets?.[src]||src}
function load(src){
 return within(new Promise((resolve,reject)=>{
  const img=new Image()
  img.onload=()=>resolve(img);img.onerror=()=>reject(Error('이미지를 읽지 못했어요.'))
  img.src=assetURL(src)
 }),15000,'그림 읽기가 오래 걸려요.')
}
function sample(name){
 return {title:name==='rabbit'?'토끼의 꿈':'초록빛 미소',src:name+'.webp',ref:name+'-art.webp',mode:'ref',paper:'#efe7d7',cols:60}
}
async function install(data,actions=[],undone=[]){
 // Prepare the entire work offscreen. A bad image, brush or replay must
 // leave the current paint buffers, desk, undo history and journal intact.
 if(data.src.startsWith('data:'))embeddedImage(data.src)
 const [img,ref]=await Promise.all([load(data.src),data.ref?load(data.ref):null])
 const ratio=2048/Math.max(img.width,img.height),w=Math.max(1,Math.round(img.width*ratio)),h=Math.max(1,Math.round(img.height*ratio))
 for(const g of undone){
  const rec=g[0]?.region
  if(!rec)continue
  if(rec.w!==w||rec.h!==h)throw Error('복원 크기가 달라요.')
  FillRecord.scan(rec)
 }
 const guide=canvas(w,h),next=new Paint(canvas(w,h),w,h,pixels(img,w,h,guide))
 if(data.cols!==60)next.setGrid(data.cols)
 next.tips=data.tips;next.layers=data.layers??{active:0,show:[true,true],locked:[false,false],opacity:100}
 await basePaint(next,data,ref)
 if(data.template)next.prepareZones()
 if(actions.length)await renderSaved(next,actions,data)
 finish();cancel()
 const oldGuide=$('guide')
 oldGuide.width=w;oldGuide.height=h;oldGuide.getContext('2d').drawImage(guide,0,0)
 art.width=w;art.height=h
 next.ctx=art.getContext('2d');next.ctx.drawImage(next.view,0,0)
 next.view.width=next.view.height=1;next.view=art
 guide.width=guide.height=1
 RecentPaint.clear();Journal.begin()
 if(magic)endMagic()
 DeskUI.reset()
 if(activeNib==='custom'){
  nibSizes.custom=settings[5][0];activeNib='pencil';settings[5][0]=nibSizes.pencil
 }
 if(typeof PaintBridge!=='undefined')PaintBridge.bind(null)
 doc=data;doc.uid ||= newID();document.body.classList.remove('expanded');$('tune').setAttribute('aria-expanded','false');photo=img;refImage=ref;cols=doc.cols;
 paint=next
 $('compare').hidden=$('grid').hidden=!!data.manual
 initSheets();historyList=actions;paintedSamples=actions.reduce((n,g)=>n+g.length,0);future=[];showGrid=false;original(false);grid();controls();$('title').textContent=data.title;$('thumb').src=assetURL(data.src);layout();$('auto').disabled=$('sourceBtn').disabled=$('compare').disabled=$('grid').disabled=!!data.manual
 $('sourceBtn').hidden=!!data.manual;panelTab=data.manual?'color':'settings';setColor(data.manual?'#263247':null);selectTool(data.manual?5:0);playRoom?.restore('');atPoint({x:w/2,y:h/2});if(window.refreshSignature)window.refreshSignature()
 $('baseBtn').hidden=!!doc.template||!!doc.manual&&doc.mode==='photo'
 syncActivity()
 baseSwatch()
 if(doc.template){selectTool(6);setColor('#389bff')}
}
async function under(){await basePaint(paint,doc,refImage);baseSwatch()}
async function basePaint(paint,doc,refImage){
 let ready=false
 if((doc.mode==='burst'||doc.mode==='oil')&&window.Worker&&!window.impastoAssets){
  let worker
  try {
   const {rgb,z}=await within(new Promise((resolve,reject)=>{
    worker=new Worker('prepare.js')
    worker.onmessage=e=>resolve(e.data)
    worker.onerror=reject
    worker.postMessage({w:paint.w,h:paint.h,raw:paint.raw,mode:doc.mode,paper:doc.paper})
   }),12000,'밑칠 준비 시간 초과')
   paint.flat=false;paint.rgb.set(rgb);paint.z.set(z);paint.base=rgb;paint.bz=z;paint.light();ready=true
  }catch{}finally{worker?.terminate()}
 }
 if(!ready)paint.underpaint(doc.mode,doc.paper,doc.mode==='ref'?pixels(refImage,paint.w,paint.h):null)
 if(doc.starSky&&doc.mode==='paper'&&doc.paper==='#000000'){
  paint.rgb.fill(0);paint.base.fill(0);paint.light()
 }
}
function baseSwatch(){
 $('swatch').style.background=doc.mode==='ref'?'linear-gradient(125deg,#f5c4c2,#f7e8bc,#98cece,#bdaedd)':doc.paper
}
let db,unsaved=false
function storageStatus(failed,reason='자동 저장이 안 돼요. 저장에서 작품 파일을 따로 저장해 주세요.'){
 if(failed&&!unsaved)note(reason,5200)
 unsaved=failed
 $('saveAlert').hidden=!failed
 document.body.classList.toggle('saveProblem',failed)
 if(paint)refit()
 const control=$('saveWork')
 control.classList.toggle('warn',failed)
 $('album').classList.toggle('warn',failed)
 control.title=failed?'자동 저장 실패 · 작품 파일로 저장':'작품 저장'
 control.setAttribute('aria-label',control.title)
 DeskUI.status()
}
function save(){
 const job=Journal.saveNow()
 DeskUI.track(job)
 return job
}
function blankSheet(){
 const width=stage.clientWidth||1024,height=stage.clientHeight||768,ratio=Math.min(1,2048/Math.max(width,height))
 const c=canvas(Math.max(1,Math.round(width*ratio)),Math.max(1,Math.round(height*ratio))),ctx=c.getContext('2d')
 ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height)
 return {src:c.toDataURL(),title:'나의 그림',manual:true,mode:'paper',paper:'#ffffff',cols:60,initial:true}
}
async function start(){
 let previous,closed=false
 function stopStorage(message){
  closed=true;db?.close?.();db=undefined
  storageStatus(true,message)
 }
 try{
  const connection=await within(new Promise((resolve,reject)=>{
   const req=indexedDB.open('impasto-v1',1)
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('work'))req.result.createObjectStore('work')}
   req.onerror=req.onblocked=()=>reject(Error('저장소를 열지 못했어요.'))
   req.onsuccess=()=>closed?req.result.close():resolve(req.result)
  }),5500,'저장소 열기 시간 초과')
  db=connection
  db.onclose=()=>{if(db===connection)stopStorage('저장소 연결이 끊겼어요. 작품 파일로 먼저 저장해 주세요.')}
  db.onversionchange=()=>{if(db===connection)stopStorage('다른 창에서 저장소를 바꿨어요. 파일로 저장하세요.')}
  previous=await within(Journal.loadLast(),12000,'저장된 그림 읽기 시간 초과')
  SavedColors.load().catch(()=>{})
 }catch{
  stopStorage('저장소 연결 대기 중 · 작품을 파일로 저장하세요.')
 }
 if(previous)try{
  const {doc:data,actions,desk}=previous
  await install(data,actions,desk?.future);if(desk)restoreDesk(desk)
  return
 }catch{
  stopStorage('지난 그림을 열지 못해 자동 저장을 멈췄어요. 새 그림은 파일로 저장해 주세요.')
 }
 await install(blankSheet())
}
const pointers=new Map()
function coords(e){let r=stage.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
const loc=p=>({x:(p.x-tx)/scale,y:(p.y-ty)/scale})
function pair(){
 let [a,b]=pointers.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
}
function rollbackGesture(){
 if(down?.spawn){RecentPaint.stop();playRoom.end(false);return}
 paint?.endSweep?.()
 paint?.preview?.close(true)
 if(!down?.list.length){RecentPaint.stop();return}
 RecentPaint.commit(down.list)
 if(!RecentPaint.revert(paint,down.list))replay()
}
function cancel(){
 fx.stop()
 $('shapeGuide').setAttribute('hidden','');sizeDrag=null;$('sizeHint').hidden=true
 rollbackGesture()
 down=null;pinch=null;pointers.clear();$('cursor').style.display='none'
}
function penStrength(){
 // Contact duration drives impact play, never a freehand brush.
 return strength(down.input?.value??.55)
}
function force(){
 if(tool===5&&!isShape()&&!isTrail())return penStrength()
 return strength(clamp(Math.max(down.pressure,.10+(performance.now()-down.time)/930)))
}
function movingSound(dist,power){
 if(down.released)return
 const now=performance.now()
 down.travel=(down.travel||0)+dist*scale
 const dt=now-(down.soundTime??down.time)
 if(now-down.time<42||dt<18||down.travel<2)return
 const speed=clamp(down.travel/Math.max(1,dt)/1.45)
 if(fx.play(currentVoice(),soundParams(power,speed,true)))down.sounded=true
 down.travel=0;down.soundTime=now
}
function radius(p){if(tool===5)return settings[tool][0]/2;return settings[tool][0]*(tool===4?.55:.48+.82*p)}
function ring(){
 if(!down||down.list.length||tool===6)return;
 let cursor=$('cursor'),f=force(),d=radius(f)*scale*2;
 Object.assign(cursor.style,{display:'block',left:down.start.x*scale+'px',top:down.start.y*scale+'px',width:d+'px',height:d+'px',background:tool===4?'transparent':'conic-gradient(#ff935c77 '+f*360+'deg,transparent 0)'})
 if(f<1&&tool!==4&&(tool!==5||isTrail()))requestAnimationFrame(ring)
}
function point(pt,a,power,drag=false){
 const p={...pt,a,tool,power,cols,layer:doc.layers.active,r:radius(power)*(drag&&tool===0?.73:1),vis:settings[tool][1]/100,splash:settings[tool][2]/100,seed:Math.floor(Math.random()*4294967296),color:color?hex(color):null}
 if(loadedPaint&&tool<4&&playRoom?.mode!=='source')coatPoint(p,down,loadedPaint)
 return p
}
// Store the load consumed along the path so replay is independent of event timing.
function coatPoint(p,state,recipe,pose){
 p.recipe=recipe
 if(recipe.brush.split){
  const axis=pose??(state.input?PenInput.orientation(state.input):undefined)
  if(axis)p.pose=axis
 }
 if(recipe.material==='oil'&&recipe.brush.finite){
  const prev=state.lastCoat
  p.spent=prev?(prev.spent+Math.hypot(p.x-prev.x,p.y-prev.y)/Math.max(1,p.r)):0
  state.lastCoat=p
 }
}
function boxFor(p){return paint.box(p.x,p.y,p.r*(p.tool===4?1:1.7+p.splash*(1.2-p.vis*.63)*2.65)+9)}
function finish(){
 if(!anim)return
 let {before,p}=anim;anim=null;paint.surface(p.layer).restore(before);paint.impact(p);paint.light(before.rect)
}
function strike(p){
 if(p.tool===6){paint.impact(p);if(paint.fillArea)paint.light(paint.fillArea);return}
 let rect=boxFor(p)
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||p.tool>=4||rect[2]*rect[3]>950000){paint.impact(p);paint.light(rect);return}
 let before=paint.surface(p.layer).snapshot(rect),start=performance.now(),state=anim={before,p}
 function tick(){
  if(anim!==state)return
  let t=clamp((performance.now()-start)/(136+100*p.vis))
  if(t>=1){finish();return}
  paint.surface(p.layer).restore(before);paint.impact(p,.25+.75*(1-(1-t)**3));paint.light(rect);requestAnimationFrame(tick)
 }
 tick()
}
stage.onpointerdown=e=>{
 e.preventDefault();if(!paint||e.button!==0||sizeDrag||switching||document.body.classList.contains('busy'))return
 // A touch arriving while a pen is down is usually the heel of a hand.
 // Do not enter pinch mode or cancel the in-progress pen stroke.
 if(PenInput.ignore(e)||SmartBucket.active||playRoom?.peek)return
 if(document.activeElement?.closest?.('#paintLab.pl-hud'))document.activeElement.blur()
 if(down?.pencil&&e.pointerType==='touch')return
 if(e.pointerType==='pen'&&pointers.size&&!down?.pencil)cancel()
 $('sizeHint').hidden=true;finish()
 stage.setPointerCapture(e.pointerId)
 let pt=coords(e);pointers.set(e.pointerId,pt)
 if(pointers.size>1){
  fx.stop()
  rollbackGesture()
  $('shapeGuide').setAttribute('hidden','');down=null;$('cursor').style.display='none';pinch=pair();return
 }
 // Keep this contact for two-finger zoom, without starting a stroke.
 if(PenInput.mode==='hand'&&e.pointerType==='touch')return
 let start=loc(pt)
 if(compare){original(false);return}
 if(start.x<0||start.x>=paint.w||start.y<0||start.y>=paint.h)return
 if(picking){
  const px=paint.ctx.getImageData(Math.floor(start.x),Math.floor(start.y),1,1).data
  const picked='#'+[px[0],px[1],px[2]].map(n=>n.toString(16).padStart(2,'0')).join('')
  setPicking(false)
  if(tool===4||magic==='rainbow'||magic==='starshower')selectTool(5)
  if(magic.startsWith('stamp'))stampTint=true
  setColor(picked);note('이 색으로 그려요 · '+picked.toUpperCase());return
 }
 if(tool<4&&!playRoom.ready())return
 if(!canMark())return
 if(paintedSamples>=570000){
  cancel();nextPage();return
 }
 if(paint.zones&&(tool===6||tool===5&&!magic.startsWith('stamp'))&&!paint.zones[Math.floor(start.y)*paint.w+Math.floor(start.x)]){
  note('까만 선을 피해 안쪽을 짚어 보세요');return
 }
 fx.stop();fx.unlock();atPoint(start)
 RecentPaint.begin(paint)
 if(tool===4||tool===5)paint.preview=new StrokePreview(paint)
 down={time:performance.now(),start,last:start,pencil:e.pointerType==='pen',input:PenInput.begin(e),pressure:0,list:[]}
 down.pressure=down.input.value??0
 if(isShape())previewShape(start);else ring()
}
stage.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 const bounds=stage.getBoundingClientRect()
 const pt={x:e.clientX-bounds.left,y:e.clientY-bounds.top}
 if(PenInput.mode==='hand'&&e.pointerType==='touch'&&pointers.size===1){
  const prev=pointers.get(e.pointerId)
  tx+=pt.x-prev.x;ty+=pt.y-prev.y;position()
 }
 pointers.set(e.pointerId,pt)
 if(pointers.size>=2&&pinch){
  let mid=pair();zoom(mid.d/pinch.d,pinch.x,pinch.y,mid.x,mid.y);pinch=mid;return
 }
 if(!down)return
 // Preserve a fast curve between browser events. Bound work per event and
 // always take the actual endpoint, including on a browser without this API.
 if(down.pencil&&!down.released&&(tool===4||tool===5&&!magic&&!isShape()&&activeNib!=='custom')){
  let samples
  try{samples=e.getCoalescedEvents?.()}catch{}
  if(samples?.length){
   const last=samples[samples.length-1]
   const n=samples.length-Number(last.clientX===e.clientX&&last.clientY===e.clientY)
   const take=Math.min(n,settings[tool][0]>100?2:5)
   for(let i=0;i<take;i++){
    const sample=samples[Math.floor((i+.5)*n/take)]
    moveSample(sample,{x:sample.clientX-bounds.left,y:sample.clientY-bounds.top})
   }
  }
 }
 moveSample(e,pt)
}
function moveSample(e,pt){
 if(down.list.length>=24000){
  if(!down.limit)note('아주 긴 선이에요. 손을 뗐다가 이어 그려 주세요.',4100)
  down.limit=true;return
 }
 if(down.pencil&&!down.released){
  PenInput.update(down.input,e)
  down.pressure=Math.max(down.pressure,down.input.value??0)
 }
 if(tool===6||magic.startsWith('stamp')&&!stampTrail)return
 if(isShape()){previewShape(loc(pt));return}
 let q=loc(pt),dx=q.x-down.last.x,dy=q.y-down.last.y,dist=Math.hypot(dx,dy)
 if(q.x<0||q.x>=paint.w||q.y<0||q.y>=paint.h||(tool<4&&dist*scale<5&&!down.list.length))return
 if(tool!==4)atPoint(q)
 let power=tool===5&&!isTrail()?penStrength():strength(down.input.value??Math.min(.65,.22+(performance.now()-down.time)/2400))
 if(tool===5){
  // Avoid re-rasterising a large disk for every sub-pixel move.
  // Each kept sample still draws the entire segment and the release joins the end.
  if(dist<.25||(!down.released&&settings[5][0]>280&&!isTrail()&&activeNib!=='custom'&&dist<settings[5][0]*.038))return
  movingSound(dist,power)
  if(Math.hypot(q.x-down.start.x,q.y-down.start.y)*scale>22)down.far=true
  drawPen(q,power,down.last);down.last=q;$('cursor').style.display='none';return
 }
 if(tool===4){
  // Separate sampling from interpolation: a large radius must not delay
  // erasing by a fifth of the screen. Keep fast jumps connected too.
  const r=radius(power),space=Math.min(r*.4,Math.sqrt(4*r))
  if(!dist||(!down.released&&dist<Math.min(space,4/scale)))return
  movingSound(dist,power)
  $('cursor').style.display='none'
  const angle=Math.atan2(dy,dx),n=Math.min(1024,Math.ceil(dist/space))
  for(let i=down.list.length?1:0;i<=n&&down.list.length<24000;i++){
   const p=point({x:down.last.x+dx*i/n,y:down.last.y+dy*i/n},angle,power,true)
   paint.impact(p,1,paint.preview);down.list.push(p)
  }
  paint.preview.schedule()
  down.last=q
  return
 }
 let space=radius(power)*[.93,.5,.38,.62][tool]
 const band=tool===1||tool===2
 if(dist<(band?Math.min(space,3):space)&&down.list.length||dist===0)return
 movingSound(dist,power)
 $('cursor').style.display='none'
 let angle=Math.atan2(dy,dx),n=Math.min(60,Math.max(1,Math.ceil(dist/space)))
 let last
 for(let i=down.list.length?1:0;i<=n;i++){
  let p=point({x:down.last.x+dx*i/n,y:down.last.y+dy*i/n},angle,power,true)
  if(!playRoom.mark(p)){down.gap=true;continue}
  if(band){
   const lastPoint=down.gap?null:down.list.at(-1)
   down.gap=false
   p.band=true;p.begin=!lastPoint;p.from={x:lastPoint?.x??p.x,y:lastPoint?.y??p.y}
   p.r0=lastPoint?.r??p.r;p.startInk=lastPoint?.color??p.color
  }
  paint.impact(p);down.list.push(p);last=p
 }
 if(!last){down.last=q;return}
 paint.lightLine(down.last,q,last.r*(2.1+last.splash*3.2)+10);down.last=q
}
stage.onpointerup=e=>{
 if(!pointers.has(e.pointerId))return
 fx.endStroke()
 if(down&&pointers.has(e.pointerId)){
  if(tool!==6&&!down.sounded)fx.play(currentVoice(),soundParams(force()))
  down.released=true
 }
 if(tool===4&&down)stage.onpointermove(e)
 if(tool===5&&!isShape()&&(!magic.startsWith('stamp')||stampTrail)&&down&&pointers.has(e.pointerId)){
  // Use the release sample as well so a quick pen loop doesn't miss its last edge.
  stage.onpointermove(e)
  const gap=Math.hypot(down.start.x-down.last.x,down.start.y-down.last.y)
  if(gap>0&&gap*scale<5&&down.far&&!isTrail()&&activeNib!=='custom'){
   drawPen(down.start,penStrength(),down.last)
  }
 }
 if(isShape()&&down&&pointers.has(e.pointerId))commitShape(loc(coords(e)))
 if(!pointers.delete(e.pointerId))return
 if(pointers.size<2)pinch=null
 else if(pinch)pinch=pair()
 if(!down)return
 $('cursor').style.display='none'
 if(tool===6){
  const p=point(down.start,0,.5)
  RecentPaint.stop();down=null;SmartBucket.start(p);return
 }
 if(!down.list.length&&tool===5)drawPen(down.start,force())
 paint.preview?.close();paint.endSweep?.()
 if(!down.list.length&&tool===5){RecentPaint.stop();down=null;return}
 if(!down.list.length){let p=point(down.start,-.76+(Math.random()-.5)*.54,force());if(tool<4&&!playRoom.mark(p)){RecentPaint.stop();down=null;return}down.list.push(p);strike(p)}
 playRoom.end(true)
 paintedSamples+=down.list.length;RecentPaint.commit(down.list);historyList.push(down.list);future=[];down=null;controls();save();drawer(false)
 if(paintNibActive())paletteEvents?.painted()
}
stage.onpointercancel=e=>{if(pointers.has(e.pointerId))cancel()}
stage.onlostpointercapture=e=>{if(pointers.has(e.pointerId))cancel()}
window.addEventListener('blur',()=>{cancel();finish()})
for(let event of ['contextmenu','dragstart','selectstart','gesturestart','gesturechange','gestureend']){
 document.addEventListener(event,e=>{
  if(event==='selectstart'&&e.target.closest?.('input,textarea'))return
  e.preventDefault()
 },{passive:false})
}
document.addEventListener('touchmove',e=>{if(!e.target.closest('dialog,aside')||e.touches.length>1)e.preventDefault()},{passive:false})
document.addEventListener('keydown',e=>{
 if(document.getElementById("paintLab")?.matches?.(":modal")||e.target?.closest?.("#paintLab")||SmartBucket.active||dialog.open||document.body.classList.contains('busy')||switching||e.isComposing||e.target?.closest?.('input,textarea,select,[contenteditable=true]'))return
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'&&!down&&!sizeDrag){e.preventDefault();saveWork();return}
 if(e.key==='Escape'){setPicking(false);original(false);drawer(false)}
})
function modal(title,html){
 DeskUI.disposePanel?.()
 setPicking(false)
 $('backHub').hidden=true
 finish();cancel();drawer(false);$('heading').textContent=title;$('content').innerHTML=html;
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0
}
on('backHub',()=>{if(!dialog.classList.contains('working'))playMenu()})
on('close',()=>{if(!dialog.classList.contains('working'))dialog.close()})
dialog.oncancel=e=>{if(dialog.classList.contains('working'))e.preventDefault()}
dialog.onclick=e=>{if(e.target!==dialog||dialog.classList.contains('working'))return
 let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
}
function gallery(){
 modal('새 작품','<div class="newChoices"><button id="blank">'+icon('penTip')+'빈 종이</button><button id="choose">'+icon('photo')+'사진</button><button id="sheets">'+icon('pages')+'색칠 도안</button></div><p>예제 사진으로 시작하기</p><div class="options"><button id="rabbit"><img src="rabbit.webp" alt="">토끼의 꿈</button><button id="frog"><img src="frog.webp" alt="">초록빛 미소</button></div><p>JPG와 PNG는 이 기기에서 열어요. 최대 24MB, 2,400만 화소까지 가능해요. 저장한 작품은 이 브라우저의 ‘내 그림’에서 열 수 있어요.</p>')
 on('choose',()=>$('file').click());on('blank',blankSetup);on('sheets',sheets)
 ;['rabbit','frog'].forEach(k=>on(k,()=>setup(sample(k),true)))
}
on('project',()=>renameWork());on('open',()=>Patterns.newWork());on('saveAlert',()=>saveWork())
// Keep image conversion separate from staging a new work. A normal photo
// never needs a JS copy of every pixel. For outlines reuse one ImageData.
async function pictureSource(f,outline){
 if(!f.size||f.size>24*1048576)throw Error('24MB 이하의 JPG 또는 PNG를 골라 주세요.')
 const type=imageBounds(new Uint8Array(await f.slice(0,1048576).arrayBuffer()))
 const url=URL.createObjectURL(f.slice(0,f.size,'image/'+type))
 let c
 try{
  const image=await load(url),s=Math.min(1,2048/Math.max(image.width,image.height))
  if(!image.width||!image.height||image.width*image.height>24000000)throw Error()
  c=canvas(Math.max(1,Math.round(s*image.width)),Math.max(1,Math.round(s*image.height)))
  const ctx=c.getContext('2d',{willReadFrequently:outline})
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height)
  if(outline){
   const pic=ctx.getImageData(0,0,c.width,c.height),data=pic.data
   let dark=0
   for(let i=0;i<data.length;i+=4){
    const v=data[i]*.299+data[i+1]*.587+data[i+2]*.114<157?0:255
    if(!v)dark++
    data[i]=data[i+1]=data[i+2]=v;data[i+3]=255
   }
   if(!dark||dark===c.width*c.height)throw Error('흰 바탕에 진한 선이 있는 도안을 선택해 주세요.')
   ctx.putImageData(pic,0,0)
  }
  const src=outline?c.toDataURL():c.toDataURL('image/jpeg',.97)
  if(!src.startsWith('data:image/'))throw Error('이미지를 준비하지 못했어요. 크기를 줄여 주세요.')
  return src
 }finally{
  if(c)c.width=c.height=1
  URL.revokeObjectURL(url)
 }
}
async function readPicture(input,outline){
 const f=input.files[0];input.value=''
 if(!f)return
 const unlock=busyDialog()
 try{
  const src=await pictureSource(f,outline)
  if(outline){
   if(await switchWork({src,title:'내 색칠 도안',manual:true,template:true,paper:'#ffffff',mode:'photo',cols:60}))drawer(true,'color')
  }else setup({src,title:'사진 그림',paper:'#efe7d7',mode:'oil',cols:60},true)
 }catch(err){
  modal('그림을 열 수 없어요','<p id="imageError"></p><button id="retryPic" class="primary">다시 고르기</button><button id="goBack">돌아가기</button>')
  $('imageError').textContent=storageMessage(err,'JPG 또는 PNG를 확인해 주세요.')+' 현재 그림은 그대로예요.'
  on('retryPic',()=>input.click());on('goBack',outline?sheets:gallery)
 }finally{unlock()}
}
$('file').onchange=e=>readPicture(e.target,false)
$('outlineFile').onchange=e=>readPicture(e.target,true)
function blankSetup(){
 modal('빈 캔버스','<label class="row">화면 비율<select id="aspect"><option value="screen">화면 가득</option><option value="4/3">가로 4:3</option><option value="3/4">세로 3:4</option><option value="1/1">정사각형</option></select></label><label class="customInk">바탕색<input type="color" id="paperInk" value="#fffaf0"></label><p>화면 가득은 지금 보이는 작업 공간에 맞춰요. 도구 막대의 동그라미를 누르면 색을 바꿀 수 있어요.</p><button class="primary" id="createBlank">작품 시작</button>')
 on('createBlank',async()=>{
 let [w,h]=$('aspect').value==='screen'?[stage.clientWidth,stage.clientHeight]:$('aspect').value.split('/').map(Number),paper=$('paperInk').value,c=canvas(w,h);let ctx=c.getContext('2d');ctx.fillStyle=paper;ctx.fillRect(0,0,w,h)
 $('createBlank').disabled=true
 await switchWork({title:'나의 드로잉',src:c.toDataURL(),mode:'paper',manual:true,paper,cols:60})
 })
}
function setup(data,fresh){
 const draft={...data},modes={ref:'예시 완성작',oil:'유화 밑칠',burst:'파스텔 번짐',paper:'빈 캔버스',photo:'원본 사진'}
 if(!data.ref)delete modes.ref;if(data.manual){delete modes.oil;delete modes.burst;delete modes.photo}
 modal(fresh?'작품 준비':'배경 설정','<img id="preview" alt="배경 미리보기"><div class="row">시작 배경<select id="mode">'+Object.entries(modes).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></div><div class="paints"></div><p id="desc"></p><button class="primary" id="apply">'+(fresh?'작품 시작':'배경 적용')+'</button>')
 const preview=$('preview'),desc=$('desc'),mode=$('mode');mode.value=draft.mode;
 let image;
 function refresh(){
  let v=draft.mode=mode.value
  desc.textContent={ref:'첨부한 완성작 위에 덧칠해요. 색은 원본 사진에서 가져옵니다.',oil:'사진의 윤곽과 색을 살려 물감으로 밑칠해요.',burst:'배경이 단색인 사진에 잘 어울려요. 가장자리 색과 비슷한 부분에 파스텔이 비칩니다.',paper:'원본 사진의 각 칸에서 색을 가져와 빈 바탕에 그려요.',photo:'원본 사진 위에 물감을 올려요.'}[v]
  if(v==='ref'||v==='photo'){preview.src=assetURL(v==='ref'?draft.ref:draft.src);return}
  if(!image)return
  let c=canvas(1,1),f=420/Math.max(image.width,image.height),w=Math.max(1,Math.round(image.width*f)),h=Math.max(1,Math.round(image.height*f))
  let temp=new Paint(c,w,h,pixels(image,w,h));temp.underpaint(v,draft.paper);preview.src=c.toDataURL()
 }
 function swatches(){
  let box=document.querySelector('.paints');box.replaceChildren()
  ;['#efe7d7','#ffffff','#26252a','#f9d4c9','#c2dbe3','#c7d0b7',null].forEach(c=>{
   let b=document.createElement('button');b.title=c||'색상 선택';b.setAttribute('aria-label',b.title)
   if(c){b.style.background=c;b.classList.toggle('active',c===draft.paper);b.onclick=()=>change(c)}
   else{b.className='wheel';b.innerHTML=icon('plus');let inp=document.createElement('input');inp.type='color';inp.value=draft.paper;inp.hidden=true;box.append(inp);inp.onchange=()=>change(inp.value);b.onclick=()=>inp.click()}
   box.append(b)
  })
 }
 function change(c){draft.paper=c;mode.value='paper';swatches();refresh()}
 if(fresh&&!data.manual){
  const cut=document.createElement('button')
  cut.id='photoCut';cut.textContent='배경 자동 제거 · 사진 오리기'
  cut.onclick=async()=>{
   if(await switchWork({...draft,mode:'photo'}))CutPhoto.open()
  }
  $('content').append(cut)
 }
 swatches();mode.onchange=refresh;refresh();load(data.src).then(img=>{image=img;if(preview.isConnected)refresh()}).catch(()=>{
  if(preview.isConnected&&dialog.open)desc.textContent='미리보기를 준비할 수 없어요. 다른 사진을 선택해 주세요.'
 })
 on('apply',async()=>{
  dialog.classList.add('working');$('apply').disabled=true;$('apply').textContent='캔버스 준비 중…'
  await new Promise(r=>setTimeout(r,35))
  try{if(fresh){if(!await switchWork(draft))return}else{doc=draft;if(doc.layers)doc.layers.isolate=false;original(false);await under();replay()}
   save();dialog.close();note(fresh?'꾹 눌렀다 떼어 물감을 터뜨려 보세요':'배경을 적용했어요')
  }catch{dialog.close();note('작품을 열지 못했어요')}finally{dialog.classList.remove('working')}
 })
}
on('baseBtn',()=>setup(doc,false))
on('sourceBtn',()=>{
 modal('원본 사진','<img id="preview" alt="원본"><div id="density"></div><p>칸마다 원본의 평균 색을 담아요. 칸을 잘게 나누면 작은 부분의 색도 살릴 수 있어요.</p><button class="primary" id="changeGrid">적용</button><button id="replace">새 사진으로 시작</button>')
 $('preview').src=assetURL(doc.src);let value=cols
 $('density').append(range('densityInput','긴 쪽 격자 수',cols,12,180,'칸',v=>value=v))
 on('changeGrid',()=>{paint.setGrid(cols=doc.cols=value);grid();save();dialog.close();note($('cells').textContent+' 적용')});on('replace',gallery)
})
on('help',()=>DeskUI.help())
dialog.addEventListener('keydown',e=>{
 if(dialog.classList.contains('working')&&['Enter',' '].includes(e.key))e.preventDefault()
})
$('content').addEventListener('click',e=>{if(e.target.id==='ok')dialog.close()})
window.addEventListener('DOMContentLoaded',async()=>{
 document.body.classList.add('busy')
 try{
  await start()
  DeskUI.status()
  $('startup').hidden=true
  PaintBridge.receive()
 }catch{
  $('bootStatus').textContent='작업실을 열지 못했어요. 기존 그림은 지우지 않고 다시 시도할 수 있어요.'
 }finally{document.body.classList.remove('busy')}
})
