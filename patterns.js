'use strict'
const Patterns=(()=>{
 const defaults={type:'prism',count:8,cx:.5,cy:.5,lines:true,stroke:'smooth',spectrum:false}
 const skyDefault={style:0,density:55,cycle:460}
 const modes={prism:'만화경',spin:'회전',cross:'네 거울',tiles:'타일'}
 const counts=[3,4,5,6,8,10,12]
 const valid=v=>v&&Object.hasOwn(modes,v.type)&&counts.includes(v.count)&&
  [v.cx,v.cy].every(a=>Number.isFinite(a)&&a>=.20&&a<=.80)&&[v.lines,v.spectrum].every(x=>typeof x==='boolean')&&
  ['smooth','dash','dot'].includes(v.stroke)
 const validSky=v=>v&&[0,1,2].includes(v.style)&&Number.isInteger(v.density)&&v.density>=0&&v.density<=100&&Number.isInteger(v.cycle)&&v.cycle>=160&&v.cycle<=1200
 const rangeButton=(id,label,on)=>'<button id="'+id+'" aria-pressed="'+on+'">'+label+'</button>'
 function cards(){
  return `<div class="specialCards">
   <button id="magic-starshower" aria-pressed="${magic==='starshower'}"><svg viewBox="0 0 216 78" aria-hidden="true">
   <defs><linearGradient id="spectral" gradientUnits="userSpaceOnUse" x1="18" x2="192">${['#ff6894','#ffc358','#b9fc57','#52ffc3','#48bfff','#a268ff','#ff4bd7'].map((c,i)=>'<stop offset="'+i/6+'" stop-color="'+c+'"/>').join('')}</linearGradient></defs>
   <g stroke="url(#spectral)" fill="none" stroke-linecap="round"><path stroke-width="4" d="M20 55 Q45 7 65 35 T109 32 T149 43 Q174 71 193 24"/><path stroke-width="1.4" d="M24 61 Q45 16 64 43 T110 41 T149 51 Q175 78 196 34"/></g>
   <g fill="#fff3c1">${[[31,19,1],[96,57,.8],[161,15,1.4],[202,55,.6],[74,20,.5]].map(([x,y,r])=>'<path transform="translate('+x+' '+y+') scale('+r+')" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>').join('')}</g></svg>
   <strong>레인보우 스타샤워</strong><small>검은 종이 위에 별비</small></button>
   <button id="magic-mandala" aria-pressed="${magic==='mandala'}"><svg viewBox="0 0 216 78" aria-hidden="true">
   <g transform="translate(108 39)">${Array.from({length:12},(_,j)=>'<g transform="rotate('+j*30+')"><path d="M0-5 Q-14-26 0-37 Q14-26 0-5" stroke="#9ff4e7" fill="#25756e" stroke-width="1.4"/><path d="M0-8 Q-7-16 0-26 Q7-16 0-8" fill="#ffcb75"/><circle cx="10" cy="-33" r="2" fill="#fda7c3"/></g>').join('')}<circle r="9" fill="#ff878e" stroke="#ffd587" stroke-width="3"/></g></svg>
   <strong>만다라</strong><small>한 줄로 피어나는 꽃</small></button></div>`
 }
 function copies(o,x,y,w,h){
  const a=o.cx*w,b=o.cy*h,u=x-a,v=y-b
  if(o.type==='cross')return [[x,y],[a-u,y],[x,b-v],[a-u,b-v]]
  const result=[]
  if(o.type==='tiles'){
   const dx=w/3,dy=h/3
   for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)result.push([x+i*dx,y+j*dy])
   return result
  }
  for(let j=0;j<o.count;j++){
   const angle=tau*j/o.count,c=Math.cos(angle),s=Math.sin(angle)
   result.push([a+c*u-s*v,b+s*u+c*v])
   if(o.type==='prism')result.push([a-c*u-s*v,b-s*u+c*v])
  }
  return result
 }
 function axes(ctx,o,w,h){
  if(!o.lines)return
  ctx.save();ctx.beginPath()
  const x=o.cx*w,y=o.cy*h
  if(o.type==='tiles'){
   for(const f of [1/3,2/3]){
    ctx.moveTo(f*w,0);ctx.lineTo(f*w,h);ctx.moveTo(0,f*h);ctx.lineTo(w,f*h)
   }
  }else{
   const n=o.type==='cross'?4:o.count*(o.type==='prism'?2:1)
   for(let i=0;i<n;i++){
    const a=tau*i/n
    ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(a)*(w+h),y-Math.cos(a)*(w+h))
   }
  }
  const q=Math.max(w,h)/800
  ctx.setLineDash([5*q,6*q]);ctx.strokeStyle='#ffffffa8';ctx.lineWidth=2.7*q;ctx.stroke()
  ctx.strokeStyle='#4277a7b0';ctx.lineWidth=1.25*q;ctx.stroke()
  if(o.type!=='tiles'){
   ctx.beginPath();ctx.arc(x,y,q*4,0,tau);ctx.fillStyle='#f5784f';ctx.fill()
  }
  ctx.restore()
 }
 function guide(){
  const o=doc.rosette||defaults,holder=$('axis')
  holder.replaceChildren()
  if(!o.lines)return
  const k=Math.min(1,1280/Math.max(paint.w,paint.h)),c=canvas(Math.max(1,Math.round(paint.w*k)),Math.max(1,Math.round(paint.h*k)))
  axes(c.getContext('2d'),o,c.width,c.height);holder.append(c)
 }
 function hue(n){
  return [0,120,240].map(m=>Math.round(36+204*clamp((Math.abs((n+360-m)%360-180)-60)/60)))
 }
 function mandala(o,op,a,b,stroke,emit){
  const w=paint.w,h=paint.h,dist=Math.hypot(b.x-a.x,b.y-a.y)
  let length=stroke.travelled||0
  const period=Math.max(10,(stroke.patternRadius??op.r)*(o.stroke==='dot'?3.1:8))
  function pair(t0,t1){
   const start=copies(o,a.x+(b.x-a.x)*t0,a.y+(b.y-a.y)*t0,w,h)
   const end=copies(o,a.x+(b.x-a.x)*t1,a.y+(b.y-a.y)*t1,w,h)
   const source=paint.zones?copies(o,stroke.start.x,stroke.start.y,w,h):null
   for(let j=0;j<end.length;j++){
    const [x,y]=end[j],[u,v]=start[j]
    const p={...op,x,y,from:{x:u,y:v}}
    if(op.r0!==undefined){
     p.r0=op.r0+(op.r-op.r0)*t0
     p.r=op.r0+(op.r-op.r0)*t1
    }
    if(o.spectrum)p.color=hue((length+t0*dist)*.52%360)
    if(source){
     const [sx,sy]=source[j].map(Math.floor)
     p.zone=sx>=0&&sx<w&&sy>=0&&sy<h?paint.zones[sy*w+sx]:0
     if(!p.zone)continue
    }
    emit(p)
   }
  }
  if(o.stroke==='smooth'||!dist)pair(0,1)
  else{
   const onLength=o.stroke==='dot'?0:period*.55
   for(let d=Math.floor(length/period)*period;d<=length+dist;d+=period){
    if(d+onLength<length)continue
    pair(Math.max(0,(d-length)/dist),Math.min(1,(d+onLength-length)/dist))
   }
  }
  stroke.travelled=length+dist
 }
 function shower(o,p,a,b,stroke,emit){
  const len=Math.hypot(b.x-a.x,b.y-a.y),offset=stroke.travelled||0
  stroke.tint??=p.seed%360
  const hue=(stroke.tint+offset*360/o.cycle)%360
  const core=Math.min(400,p.r*1.86)
  emit({...p,from:a,r:core,prism:[hue,len*360/o.cycle,o.style]})
  if(o.density){
   const random=rng(p.seed),spacing=Math.max(8,p.r*2.5)*(116-o.density)/50
   let d=stroke.nextStar??0
   for(;d<=len;d+=spacing*(.55+random()*.9)){
    const t=len?d/len:1
    const angle=random()*tau,rad=(core+4)*(.6+random()*2.45)
    const big=random()<.26
    const x=a.x+(b.x-a.x)*t+rad*Math.cos(angle),y=a.y+(b.y-a.y)*t+rad*Math.sin(angle)
    const r=Math.min(235,Math.max(1.6,(p.r+3)*(big?.86+random()*1.2:.18+random()*.38)))
    emit({...p,x,y,r,prism:[(hue+d*360/o.cycle+random()*74)%360,0,big?3:4]})
   }
   stroke.nextStar=d-len
  }
  stroke.travelled=offset+len
 }
 function draw(q,power,from){
  const p=point(q,0,power),w=paint.w,h=paint.h
  p.color=p.color||paint.sample(q.x,q.y)
  const emit=op=>{
   const a=op.from||op,pad=Math.max(op.r,op.r0||0)+5
   if(down.list.length>=24000||Math.min(a.x,op.x)-pad>=w||Math.min(a.y,op.y)-pad>=h||
    Math.max(a.x,op.x)+pad<0||Math.max(a.y,op.y)+pad<0)return
   paint.impact(op);down.list.push(op);paint.lightLine(a,op,pad)
  }
  if(magic==='starshower')shower(doc.starSky||skyDefault,p,from||q,q,down,emit)
  else {
   down.patternRadius=p.r
   PenInput.segment(p,down,'felt')
   mandala(doc.rosette||defaults,p,from||q,q,down,emit)
  }
 }
 function skyPreview(c,o){
  const w=c.width=720,h=c.height=374
  const v=new Paint(c,w,h,new Uint8ClampedArray(w*h*4))
  v.flat=true
  const stroke={tint:314},emit=p=>v.impact(p)
  const rand=rng(20)
  for(let j=0;j<3;j++){
   let a
   stroke.nextStar=0
   const isStar=j===2
   for(let k=0;k<=(isStar?10:140);k++){
    const t=k/140,r=k%2?47:101,ang=k*Math.PI/5
    const b=isStar?{x:536+r*Math.sin(ang),y:148-r*Math.cos(ang)}:
      {x:56+594*t,y:225-82*Math.sin(6*t)+48*Math.sin(13*t)+j*32}
    if(a)shower(o,{...b,tool:5,a:0,r:isStar?4.1:j?2.6:7,color:[255,255,255],seed:rand()*4294967295>>>0},a,b,stroke,emit)
    a=b
   }
  }
  v.light()
 }
 function stars(){
  const o={...(doc.starSky||skyDefault)}
  const same=()=>doc.manual&&!doc.template&&doc.mode==='paper'&&doc.paper==='#000000'&&!doc.layers.isolate
  modal('레인보우 스타샤워',`<div class="patternRoom">
   <canvas id="skyDemo" aria-label="스타샤워 펜 미리보기"></canvas><section>
   <div class="patternButtons">${['별비','오로라','스크래치'].map((v,i)=>rangeButton('glow'+i,v,i===o.style)).join('')}</div>
   <div id="sparkRanges"></div><p>${same()?'이 밤하늘에 이어 그려요.':'검은 새 종이에 별을 그려요.'}</p>
   <button class="primary" id="openSky">${same()?'이어서 그리기':'검은 종이에 그리기'}</button>
   <button id="backToPens">펜 고르기</button></section></div>`)
  function refresh(){
   for(let i=0;i<3;i++)$('glow'+i).setAttribute('aria-pressed',o.style===i)
   skyPreview($('skyDemo'),o)
  }
  for(let i=0;i<3;i++)on('glow'+i,()=>{o.style=i;refresh()})
  let pending=false
  function update(){
   if(pending)return
   pending=true
   requestAnimationFrame(()=>{pending=false;if($('skyDemo'))refresh()})
  }
  $('sparkRanges').append(range('densityStars','별의 양',o.density,0,100,'%',n=>{o.density=n;update()}),
   range('rainbowCycle','무지개 한 바퀴',o.cycle,160,1200,' px',n=>{o.cycle=n;update()}))
  on('openSky',()=>{
   if(!same())return fresh('starshower',o,'screen')
   doc.starSky={...o};activate('starshower');save()
  })
  on('backToPens',wonderMenu);refresh()
 }
 function preview(c,o){
  const w=c.width=c.height=540,ctx=c.getContext('2d')
  ctx.fillStyle='#fffaf3';ctx.fillRect(0,0,w,w)
  const n=o.type==='tiles'?3:1
  const size=(o.type==='cross'?195:219)/n
  const cx=n===3?270:o.cx*w,cy=n===3?270:o.cy*w
  const width=size*Math.min(.33,Math.PI/(o.count*(o.type==='prism'?2:1))*.8)
  const multi=(x,y)=>copies(o,cx+x,cy-y,w,w)
  ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=n===3?2.2:3.9
  ctx.setLineDash(o.stroke==='dash'?[11,7]:o.stroke==='dot'?[.1,7]:[])
  for(let j=0;j<4;j++){
   const list=[]
   for(let k=0;k<=68;k++){
    const t=tau*k/68,s=Math.sin(t),co=Math.cos(t)
    const y=[.58+.39*co,.49+.25*co,.84+.10*co,.3+.12*co][j]
    const x=[(.83+.65*s)*(.76+co*.3),.64+.36*s,1.84+.19*s,.19*s][j]
    list.push(multi(x*width,y*size))
   }
   for(let i=0;i<list[0].length;i++){
    ctx.beginPath();for(const line of list)ctx.lineTo(...line[i])
    ctx.strokeStyle=o.spectrum?'hsl('+((j*78+i*11)%360)+' 77% 48%)':['#095f66','#2ba191','#de8255','#da636a'][j]
    ctx.stroke()
   }
  }
  axes(ctx,o,w,w)
 }
 function badge(o){
  return o.type==='tiles'?'3×3':o.type==='cross'?'4':String(o.count)
 }
 function summary(o){
  if(o.type==='tiles')return '타일 · 3×3'
  if(o.type==='cross')return '네 거울 · 4갈래'
  return o.type==='prism'?'만화경 · '+o.count+'회 반복 · 반사 포함 '+2*o.count+'갈래':'회전 · '+o.count+'갈래'
 }
 function syncGear(){
  const o=doc.rosette||defaults,gear=$('roseGear')
  $('gearCount').textContent=badge(o)
  gear.classList.toggle('tiles',o.type==='tiles')
  gear.title='만다라 설정 · '+summary(o)
  gear.setAttribute('aria-label',gear.title);gear.hidden=false
 }
 // Preserve only the paper and drawing preferences. Never copy the old
 // layers, embedded photo, author, signature, undo history or document ID.
 function fresh(mode,options,shape='same',decision='ask'){
  const sky=mode==='starshower',ink=color
  const paper=sky?'#000000':shape==='same'&&doc.mode==='paper'?doc.paper:'#ffffff'
  let src
  if(shape==='screen')src=blankSheet().src
  else{
   let a=paint.w,b=paint.h
   while(b)[a,b]=[b,a%b]
   const c=shape==='square'?canvas(1,1):canvas(paint.w/a,paint.h/a),ctx=c.getContext('2d')
   ctx.fillStyle=paper;ctx.fillRect(0,0,c.width,c.height)
   src=c.toDataURL()
   c.width=c.height=1
  }
  const data={src,title:sky?'무지개 별밤':'나의 만다라',manual:true,paper,mode:'paper',cols:60,
   [sky?'starSky':'rosette']:{...options}}
  return switchWork(data,[],decision,null,()=>{
   if(shape==='same'&&ink)setColor(ink)
   activate(mode,true)
   note(sky?'새 밤하늘에 그려 보세요':'새 종이에 만다라를 그려 보세요')
  })
 }
 function newWork(){
  const mode=magic
  if(mode!=='mandala'&&mode!=='starshower')return gallery()
  const sky=mode==='starshower',o={...(sky?doc.starSky:doc.rosette)}
  const name=sky?'스타샤워':'만다라'
  modal(name+'를 계속할까요?',`<div class="miniPrompt workDecision">
   <div class="miniSample ${sky?'night':''}"><canvas id="${sky?'skyDemo':'roseDemo'}" aria-hidden="true"></canvas></div>
   <strong>${sky?'검은 종이 · '+['별비','오로라','스크래치'][o.style]:summary(o)}</strong>
   <p>같은 설정으로 새 종이를 열어요.</p>
   <button class="primary" id="sameMini">보관하고 ${name} 계속하기</button>
   <button id="discardMini" class="discardChoice"><span aria-hidden="true">🗑️</span> 버리고 ${name} 계속하기</button>
   <div class="miniActions"><button id="otherMini">다른 새 작품 고르기</button>
   <button id="cancelMini">지금 그림으로 돌아가기</button></div></div>`)
  if(sky)skyPreview($('skyDemo'),o)
  else preview($('roseDemo'),o)
  on('sameMini',()=>fresh(mode,o,'same','keep'))
  on('discardMini',()=>confirmDiscard(()=>fresh(mode,o,'same','discard'),newWork))
  on('otherMini',gallery);on('cancelMini',()=>dialog.close())
 }
 function confirmReset(o){
  modal('만다라를 새로 시작할까요?',`<div class="miniPrompt workDecision">
   <img id="decisionPreview" alt="지금 그리는 그림">
   <strong>${summary(o)}</strong>
   <p>다시 시작하면 <b>지금 종이에 그린 내용이 모두 지워져요.</b> 지금 그림을 ‘내 그림’에 남길지 골라 주세요.</p>
   <button class="primary" id="confirmRose">보관하고 새로 시작</button>
   <button id="discardRose" class="discardChoice"><span aria-hidden="true">🗑️</span> 버리고 새로 시작</button>
   <div class="miniActions"><button id="backRose">설정으로 돌아가기</button>
   <button id="cancelRose">취소</button></div></div>`)
  $('decisionPreview').src=thumbnail().src
  on('confirmRose',()=>fresh('mandala',o,'same','keep'))
  on('discardRose',()=>confirmDiscard(()=>fresh('mandala',o,'same','discard'),()=>confirmReset(o)))
  on('backRose',()=>menu(true,o));on('cancelRose',()=>dialog.close())
 }
 function menu(reset=false,draft=null){
  // Browser click handlers pass a MouseEvent as the first argument.
  reset=reset===true
  const o={...(draft||doc.rosette||defaults)}
  modal(reset?'만다라 다시 설정':'만다라',`<div class="roseStart">
   <button class="primary" id="keepRose">${reset?'새 설정으로 다시 시작':'그리기 시작'}</button>
   ${reset?'<small>다시 시작하면 현재 종이가 비워져요. 다음 화면에서 확인해요.</small>':''}
   </div><div class="patternRoom">
   <div><canvas id="roseDemo" aria-label="누르면 대칭 중심이 바뀌어요"></canvas><div class="patternButtons"><button id="homeRose">중심 맞추기</button><button id="guideRose">안내선</button></div></div>
   <section><div class="patternButtons graphModes">${Object.entries(modes).map(([k,v])=>rangeButton('graph'+k,v,false)).join('')}</div>
   <div id="repeatBox"><div class="patternButtons" id="rotations">${counts.map(n=>rangeButton('count'+n,n,false)).join('')}</div></div>
   <p id="roseHelp"></p>
   <div class="patternButtons">${['실선','긴 점선','점선'].map((v,i)=>rangeButton('lineStyle'+i,v,false)).join('')}</div>
   <div class="patternButtons"><button id="singleRose">내 색</button><button id="colorRose">무지개색</button></div>
   ${reset?'<button id="cancelGear">취소</button>':'<button id="newRose">정사각형 새 종이</button><button id="openPatterns">만다라 색칠 도안 3종</button>'}</section></div>`)
  const styles=['smooth','dash','dot'],demo=$('roseDemo')
  function refresh(){
   const active=(id,v)=>$(id).setAttribute('aria-pressed',v)
   for(const id of Object.keys(modes))active('graph'+id,o.type===id)
   for(const n of counts)active('count'+n,n===o.count)
   styles.forEach((s,i)=>active('lineStyle'+i,s===o.stroke))
   active('singleRose',!o.spectrum);active('colorRose',o.spectrum);active('guideRose',o.lines)
   const fixed=['tiles','cross'].includes(o.type)
   $('repeatBox').hidden=fixed;$('homeRose').disabled=o.type==='tiles'
   $('roseHelp').textContent=o.type==='tiles'?'그린 무늬가 가로세로 3칸씩 이어져요.':
    summary(o)+' · 미리보기에서 중심을 옮겨요.'
   preview(demo,o)
  }
  for(const id of Object.keys(modes))on('graph'+id,()=>{o.type=id;refresh()})
  for(const n of counts)on('count'+n,()=>{o.count=n;refresh()})
  styles.forEach((s,i)=>on('lineStyle'+i,()=>{o.stroke=s;refresh()}))
  on('guideRose',()=>{o.lines=!o.lines;refresh()});on('homeRose',()=>{o.cx=o.cy=.5;refresh()})
  on('singleRose',()=>{o.spectrum=false;refresh()});on('colorRose',()=>{o.spectrum=true;refresh()})
  demo.onpointerdown=e=>{
   if(o.type==='tiles')return
   const b=demo.getBoundingClientRect()
   o.cx=clamp((e.clientX-b.left)/b.width,.20,.80);o.cy=clamp((e.clientY-b.top)/b.height,.20,.80);refresh()
  }
  function begin(){
   if(doc.paper==='#000000'&&doc.mode==='paper'&&color==='#263247')setColor('#9ff4e7')
   doc.rosette={...o};activate('mandala');save()
  }
  on('keepRose',reset?()=>confirmReset(o):begin)
  if(reset)on('cancelGear',()=>dialog.close())
  else{
   on('newRose',()=>fresh('mandala',o,'square'))
   on('openPatterns',()=>sheets(true))
  }
  refresh()
 }
 return {newWork,syncGear,draw,cards,guide,menu,stars,copies,mandala,shower,valid,validSky,skyPreview,preview}
})()
on('roseGear',()=>{if(magic==='mandala')Patterns.menu(true)})
