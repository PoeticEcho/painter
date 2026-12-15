'use strict'
const shapeNames={line:'직선',oval:'동그라미',box:'네모',triangle:'세모'}
const isShape=()=>Object.prototype.hasOwnProperty.call(shapeNames,magic)
let solid=false,regular=false

// Both previews and recorded actions use exactly the same canvas-space path.
function shapePath(kind,start,end,lock,w,h,tap=false){
 let x=start.x,y=start.y,u=clamp(end.x,0,w-1),v=clamp(end.y,0,h-1)
 if(tap){
  const size=Math.min(w,h)*.18
  x-=size/2;u=x+size;y-=kind==='line'?0:size/2;v=kind==='line'?y:y+size
 }
 if(kind==='line')return 'M'+x+' '+y+'L'+u+' '+v
 if(lock){
  const dx=Math.sign(u-x)||(x<w/2?1:-1),dy=Math.sign(v-y)||(y<h/2?1:-1)
  const d=Math.min(Math.max(Math.abs(u-x),Math.abs(v-y)),dx>0?w-1-x:x,dy>0?h-1-y:y)
  u=x+dx*d;v=y+dy*d
 }
 const l=Math.min(x,u),r=Math.max(x,u),t=Math.min(y,v),b=Math.max(y,v),cx=(l+r)/2,cy=(t+b)/2
 if(r-l<.01||b-t<.01)return 'M'+x+' '+y+'L'+u+' '+v
 if(kind==='box')return 'M'+l+' '+t+'H'+r+'V'+b+'H'+l+'Z'
 if(kind==='triangle')return 'M'+cx+' '+t+'L'+r+' '+b+'H'+l+'Z'
 const arc='A'+(r-l)/2+' '+(b-t)/2+' 0 1 0 '
 return 'M'+l+' '+cy+arc+r+' '+cy+arc+l+' '+cy+'Z'
}
function shapeMenu(){
 const tiles=Object.entries(shapeNames).map(([kind,name],i)=>{
  const path=shapePath(kind,{x:12,y:14},{x:88,y:86},false,100,100)
  const tint=['#ffc36c','#ef9cba','#89c9ff','#87dcc1'][i]
  return '<button data-shape="'+kind+'" aria-pressed="'+(magic===kind)+'"><svg viewBox="0 0 100 100"><path stroke="'+tint+'" fill="none" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" d="'+path+'"/></svg>'+name+'</button>'
 }).join('')
 modal('도형 그리기','<div class="seg" id="shapeFill"><button id="outline">테두리</button><button id="solid">색 채우기</button></div><button id="equal">가로세로 똑같이</button><div class="toys shapes">'+tiles+'</div><p>모양을 고른 뒤 화면을 쭉 끌어요. 톡 누르면 작은 모양이 찍혀요. 직선은 굵기만 바뀌어요.</p>')
 function update(){
  for(const [id,state] of [['outline',!solid],['solid',solid],['equal',regular]]){
   $(id).classList.toggle('active',state);$(id).setAttribute('aria-pressed',state)
  }
  $('equal').textContent=(regular?'✓  ':'')+'가로세로 똑같이'
 }
 on('outline',()=>{solid=false;update()});on('solid',()=>{solid=true;update()})
 on('equal',()=>{regular=!regular;update()});update()
 $('content').querySelectorAll('[data-shape]').forEach(b=>b.onclick=()=>activate(b.dataset.shape))

}
function previewShape(q){
 const start=down.start,p=point(start,0,1)
 const tap=Math.hypot(q.x-start.x,q.y-start.y)*scale<4
 p.shape=shapePath(magic,start,q,regular,paint.w,paint.h,tap)
 const dx=Math.abs(q.x-start.x),dy=Math.abs(q.y-start.y),span=Math.max(dx,dy)
 const rx=tap?Math.min(paint.w,paint.h)*.09:regular?span:dx
 const ry=tap?rx:regular?span:dy
 const pad=p.r+6
 p.bounds=[Math.max(0,Math.floor(start.x-rx-pad)),Math.max(0,Math.floor(start.y-ry-pad)),
           Math.min(paint.w,Math.ceil(start.x+rx+pad)),Math.min(paint.h,Math.ceil(start.y+ry+pad))]
 p.solid=magic!=='line'&&solid
 if(paint.zones)p.zone=paint.zones[Math.floor(start.y)*paint.w+Math.floor(start.x)]
 if(!p.color)p.color=paint.sample(start.x,start.y)
 down.preview=p
 const overlay=$('shapeGuide'),path=overlay.querySelector('path'),tint='rgb('+p.color.join(',')+')'
 overlay.setAttribute('viewBox','0 0 '+paint.w+' '+paint.h)
 path.setAttribute('d',p.shape);path.setAttribute('fill',p.solid?tint:'none')
 path.setAttribute('stroke',tint);path.setAttribute('stroke-width',p.r*2)
 overlay.removeAttribute('hidden')
}
function commitShape(q){
 previewShape(q)
 const op=down.preview
 $('shapeGuide').setAttribute('hidden','')
 const [l,t,r,b]=op.bounds
 paint.impact(op);down.list.push(op);paint.light([l,t,r-l,b-t])
}

// Each drawing suggestion stays with its own artwork. Only the prompt ID is saved.
const prompts=[
 ['달에 도착한 토끼','동그란 달과 작은 발자국을 그려요.','귀가 긴 토끼에게 우주복을 입혀요.','멀리 보이는 지구를 어떤 색으로 칠할까요?','283460 ffc664 e389bc 9de6ed fff2d6','🌙','🐇'],
 ['고래 등에 지은 집','커다란 고래를 그려요.','등 위에 지붕과 작은 창문을 그려요.','바닷물이 튀면 집은 어떻게 될까요?','18456d 249ecc 74dbca ff805d ffd67a','🐋','🏠'],
 ['비 오는 날의 개구리','동그란 눈 두 개를 나란히 그려요.','개구리보다 큰 우산을 씌워 줘요.','빗방울마다 다른 색을 넣어 봐요.','236758 7ccf75 e0e779 73c6fa fc829d','☂️','🐸'],
 ['구름 위 아이스크림 가게','폭신한 구름을 여러 개 그려요.','세모 과자 위에 아이스크림을 쌓아요.','하늘에서만 파는 맛을 하나 만들어 봐요.','593a75 bc99f6 f690ba 79decb ffd89a','☁️','🍦'],
 ['숲속의 음악회','무대가 될 커다란 나무를 그려요.','좋아하는 동물에게 악기를 들려줘요.','음표 도장으로 노랫소리를 그려 봐요.','174e43 69b468 ffc14f ff8770 a090e3','🌳','🎺'],
 ['미래의 반려 로봇','네모와 동그라미로 몸을 만들어요.','나를 도와줄 특별한 팔을 그려요.','기분에 따라 빛나는 버튼을 달아 볼까요?','383961 4887eb 47d9d0 ffd34f ff818a','⚡','🤖'],
 ['나비의 비밀 정원','거울 펜으로 나비 날개를 펼쳐 봐요.','꽃무늬 펜으로 꽃을 피워요.','나비만 찾을 수 있는 문을 숨겨 봐요.','36553d 83bf61 f6b932 f37289 976ce6','🌷','🦋'],
 ['공룡의 생일 파티','알에서 갓 나온 공룡을 그려요.','케이크에 알록달록한 초를 꽂아요.','공룡 친구들이 가져온 선물도 그려 봐요.','246055 84bc4d ffbc60 e86996 4e90dc','🎂','🦕']
]
const ideaColors=i=>prompts[i][4].split(' ').map(c=>'#'+c)
function syncActivity(){
 $('ideaHint').hidden=!prompts[doc.idea]
 $('ideaHint').title=prompts[doc.idea]?.[0]||'그림 힌트 보기'
}
function extraSwatches(){
 const recent=[]
 for(let i=historyList.length-1;i>=0&&recent.length<5;i--){
  const last=historyList[i][historyList[i].length-1]
  if(last?.color&&last.tool!==4){
   const c=asHex(last.color)
   if(!recent.includes(c))recent.push(c)
  }
 }
 for(const [id,title,list] of [['ideaPalette','주제 색',prompts[doc.idea]?ideaColors(doc.idea):[]],['recentPalette','최근에 쓴 색',recent]]){
  const box=$(id);box.hidden=!list.length;box.replaceChildren()
  if(!list.length)continue
  const label=document.createElement('small');label.textContent=title;box.append(label)
  for(const c of list){
   const b=document.createElement('button');b.style.background=c;b.title=Pigment.label(c);b.setAttribute('aria-label',title+' '+b.title+' '+c)
   b.onclick=()=>{setColor(c);drawer(false)};box.append(b)
  }
 }
}
function ideaCard(resume,index){
 const current=prompts[doc.idea]?doc.idea:-1
 let i=index??(resume&&current!==-1?current:Math.floor(Math.random()*prompts.length))
 const [title,a,b,c,,far,near]=prompts[i],swatches=ideaColors(i)
 const attached=current===i&&resume
 modal('뭐 그릴까?',`<div class="story" style="--night:${swatches[0]};--glow:${swatches[1]}"><div aria-hidden="true"><span>${far}</span><b>${near}</b></div><strong>${title}</strong><div class="storyColors">${swatches.map(col=>'<i style="background:'+col+'"></i>').join('')}</div></div>
 <ol class="hints">${[a,b,c].map(line=>'<li>'+line+'</li>').join('')}</ol>
 <button id="tryIdea" class="primary">${attached?'계속 그리기':'새 종이에 그리기'}</button>
 <div class="studioLinks"><button id="reroll">${icon('reset')}다른 주제</button><button id="attach">${attached?'힌트 끄기':'지금 그림에 쓰기'}</button></div>`)
 on('reroll',()=>ideaCard(resume,(i+1+Math.floor(Math.random()*(prompts.length-1)))%prompts.length))
 on('tryIdea',async()=>{
  if(attached){dialog.close();return}
  const paper='#fffaf4',blank=canvas(stage.clientWidth,stage.clientHeight),ctx=blank.getContext('2d')
  ctx.fillStyle=paper;ctx.fillRect(0,0,blank.width,blank.height)
  if(await switchWork({title,src:blank.toDataURL(),idea:i,manual:true,mode:'paper',paper,cols:60})){
   setColor(swatches[0]);note('전구를 누르면 힌트를 다시 볼 수 있어요',2900)
  }
 })
 on('attach',()=>{
  if(attached)delete doc.idea
  else doc.idea=i
  syncActivity();save();dialog.close()
  if(!attached){original(false);drawer(true,'color')}
  note(attached?'힌트를 껐어요':'전구를 누르면 힌트가 열려요')
 })
}
on('ideaHint',()=>ideaCard(true))

// Artist's primaries have tuned midpoint colours. This is a teaching palette,
// not a prediction of the spectral behaviour of a particular brand of paint.
const pots=['#ee3943','#ffd42b','#245ee8','#ffffff','#242339','#24b977','#a35cdd','#ff8736']
const blends={'0-1':'#ff8736','0-2':'#a35cdd','1-2':'#24b977','0-5':'#9e663b','1-6':'#a57b47','2-7':'#866655'}
const asHex=rgb=>'#'+rgb.map(c=>clamp(Math.round(c),0,255).toString(16).padStart(2,'0')).join('')
function mixPaint(left,right,t){
 const a=hex(left),b=hex(right),pair=[pots.indexOf(left),pots.indexOf(right)].sort().join('-')
 const mid=blends[pair]?hex(blends[pair]):a.map((n,i)=>(n+b[i])/2)
 return asHex(a.map((n,i)=>t<=.5?n+(mid[i]-n)*2*t:mid[i]+(b[i]-mid[i])*(2*t-1)))
}
let mixture=[pots[1],pots[2]],amount=50
function mixer(){
 const options=Array.from(new Set([...pots,color||lastInk]))
 const tag=c=>Pigment.label(c)
 let side=0,mixed
 modal('색 섞기',`<div class="mixview"><button id="leftPot"><i></i><span></span></button><b>+</b><button id="rightPot"><i></i><span></span></button><b>=</b><div id="blendResult"><i></i><output aria-live="polite"></output></div></div>
 <div id="mixRatio"></div><p id="mixHint"></p>
 <div class="pots">${options.map(c=>'<button data-pot="'+c+'"><i style="background:'+c+'"></i>'+tag(c)+'</button>').join('')}</div>
 <button id="useMix" class="primary">섞은 색으로 그리기</button>`)
 function update(){
  for(const [i,id] of ['leftPot','rightPot'].entries()){
   $(id).setAttribute('aria-pressed',side===i)
   $(id).querySelector('i').style.background=mixture[i]
   $(id).querySelector('span').textContent=tag(mixture[i])
  }
  mixed=mixPaint(mixture[0],mixture[1],amount/100)
  $('blendResult').querySelector('i').style.background=mixed
  $('blendResult').querySelector('output').textContent=Pigment.label(mixed)
  $('mixHint').textContent=(side?'오른쪽':'왼쪽')+'에 넣을 색을 골라요.'
  $('content').querySelectorAll('[data-pot]').forEach(el=>el.setAttribute('aria-pressed',mixture[side]===el.dataset.pot))
  $('mixRatio').querySelector('output').textContent=(100-amount)+'%  +  '+amount+'%'
 }
 $('mixRatio').append(range('mixSlider','두 색의 양',amount,0,100,'%',v=>{amount=v;update()}))
 on('leftPot',()=>{side=0;update()});on('rightPot',()=>{side=1;update()})
 $('content').querySelectorAll('[data-pot]').forEach(el=>el.onclick=()=>{mixture[side]=el.dataset.pot;side=1-side;update()})
 on('useMix',()=>{
  if(tool===4||magic==='rainbow')selectTool(5)
  setColor(mixed);original(false);dialog.close();note('섞은 색으로 그려 보세요')
 })
 update()
}
on('blend',()=>PaintBridge.open('mix'))
on('paletteRail',()=>PaintBridge.tray())
on('paintShelf',()=>PaintBridge.open('shelf'))
on('activePaint',()=>PaintBridge.open('mix',loadedPaint))
on('quizInk',()=>PaintBridge.open('home'))
on('quickBlend',mixer)

// Play in a separate buffer, sharing only read-only picture data. The order,
// grid changes and recorded seeds are the same as for undo and reload.
function playbackBuffer(source,view){
 const player=Object.create(Paint.prototype)
 for(const k of ['w','h','raw','base','bz','grid','nx','ny','zones','layers','tips'])player[k]=source[k]
 player.view=view;player.ctx=view.getContext('2d')
 player.stride=Math.max(1,Math.ceil(Math.max(player.w,player.h)/1024))
 view.width=Math.ceil(player.w/player.stride);view.height=Math.ceil(player.h/player.stride)
 player.rgb=source.base.slice();player.z=source.bz.slice()
 player.ink=new Uint8Array(player.w*player.h)
 // The editor cannot process a fill while the modal player owns the queue.
 if(source.queue)player.queue=source.queue
 return player
}
function movie(){
 if(!historyList.length){
  modal('그린 과정 보기','<p>먼저 선을 그리거나 물감을 찍어 보세요. 한 획씩 그림이 완성되는 모습을 여기서 볼 수 있어요.</p><button class="primary" id="toDraw">그리러 가기</button>')
  on('toDraw',()=>dialog.close());return
 }
 const total=historyList.length
 modal('그린 과정 보기',`<div class="theater"><canvas id="screen" aria-label="그림 재생 화면"></canvas></div>
 <div class="row filmStatus"><output id="stepNo"></output><select aria-label="재생 속도" id="tempo"><option value=".5">느리게</option><option value="1" selected>보통</option><option value="2">빠르게</option><option value="4">아주 빠르게</option></select></div>
 <progress id="watchProgress" value="0" max="${total}"></progress>
 <div class="filmButtons"><button id="rewind">처음으로</button><button class="primary" id="pause">재생</button><button id="nextStep">한 획씩</button></div>
 <button id="toDraw">그림으로 돌아가기</button>`)
 const screen=$('screen'),player=playbackBuffer(paint,screen)
 let index=0,part=0,density=doc.cols,playing=false,handle=0,disposed=false
 const delay=()=>clamp(11000/total,60,470)/Number($('tempo').value)
 function show(){
  const done=index===total
  if(done){
   player.ctx.drawImage(art,0,0,screen.width,screen.height)
   const layer=$('signatureLayer')
   if(doc.signature&&layer.complete&&layer.naturalWidth){
    const w=parseFloat(layer.style.width)*screen.width/100
    player.ctx.drawImage(layer,parseFloat(layer.style.left)*screen.width/100,parseFloat(layer.style.top)*screen.height/100,w,w*layer.naturalHeight/layer.naturalWidth)
   }
  }else player.light()
  $('stepNo').textContent=(done?'완성!  ':'')+index+' / '+total+' 획'
  $('watchProgress').value=index
  $('nextStep').disabled=done
  $('pause').textContent=done?'다시 보기':playing?'잠깐 멈춤':'재생'
 }
 function stop(){
  playing=false;clearTimeout(handle)
  $('pause').textContent=index===total?'다시 보기':'재생'
 }
 function rewind(){
  stop();index=part=0
  player.resetAll()
  show()
 }
 function advance(){
  if(disposed||!dialog.open||!screen.isConnected||index>=total)return
  const seq=historyList[index],start=performance.now()
  while(part<seq.length){
   const p=seq[part++]
   if(p.cols!==density)player.setGrid(density=p.cols)
   player.impact(p)
   if(part<seq.length&&performance.now()-start>20){
    handle=setTimeout(advance,0);return
   }
  }
  index++;part=0
  if(index===total)playing=false
  show()
  if(playing)handle=setTimeout(advance,delay())
 }
 function toggle(){
  if(playing){stop();return}
  if(index===total)rewind()
  playing=true;$('pause').textContent='잠깐 멈춤'
  handle=setTimeout(advance,Math.min(180,delay()))
 }
 on('rewind',rewind);on('pause',toggle);on('nextStep',()=>{stop();advance()})
 on('toDraw',()=>dialog.close())
 function dispose(){
  if(disposed)return
  disposed=true;clearTimeout(handle);screen.width=screen.height=1
  for(const k of Object.keys(player))delete player[k]
  dialog.removeEventListener?.('close',dispose)
  if(DeskUI.disposePanel===dispose)DeskUI.disposePanel=null
  if(screen.isConnected)$('content').replaceChildren()
 }
 DeskUI.disposePanel=dispose
 dialog.addEventListener('close',dispose,{once:true})
 show()
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)toggle()
}
