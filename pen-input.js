'use strict'
// A pointer's source, never its pressure alone, decides whether it is a pen.
// Input preferences stay on this device. Saved marks already contain their radii.
const PenInput=(()=>{
 const modes={autoInput:'auto',handInput:'hand',stylusOnly:'pen'}
 const pref='impasto-pen-response-v1'
 const labels={fixed:'고정',normal:'보통',soft:'가볍게'}
 const range={pencil:.81,felt:.72,highlight:.36,marker:.55,water:.9,custom:.58}
 let mode='auto',response='normal'
 try{
  const saved=window.localStorage?.getItem(pref)
  if(Object.hasOwn(labels,saved))response=saved
 }catch{}
 function setMode(next){
  mode=next
  const locked=mode==='pen'
  $('unlockTouch').hidden=false
  $('unlockTouch').setAttribute('aria-pressed',locked)
  $('handQuick').setAttribute('aria-pressed',mode==='hand')
  $('unlockTouch').title=locked?'펜 전용 해제 · 자동 모드':'펜 전용'
  $('handQuick').title=mode==='hand'?'손 모드 해제 · 자동 모드':'손 모드 · 한 손가락으로 이동'
  document.body.classList.toggle('penOnly',locked)
 }
 function raw(e){
  return Number.isFinite(e.pressure)&&e.pressure>0&&e.pressure<=1?e.pressure:null
 }
 // Convert the stylus axis to a bounded vector in paper space. Upright
 // default values from a mouse or an unsupported tablet stay neutral.
 function pose(e){
  if(e.pointerType!=='pen')return null
  const rad=Math.PI/180
  const tilt=a=>Number.isFinite(a)&&Math.abs(a)<=90?Math.tan(clamp(a,-89.9,89.9)*rad):0
  let x=tilt(e.tiltX),y=tilt(e.tiltY)
  const norm=Math.hypot(x,y,1)
  x/=norm;y/=norm
  if(!x&&!y&&Number.isFinite(e.azimuthAngle)&&e.altitudeAngle>=0&&e.altitudeAngle<=Math.PI/2){
   const amount=Math.cos(e.altitudeAngle)
   x=amount*Math.cos(e.azimuthAngle);y=amount*Math.sin(e.azimuthAngle)
  }
  const roll=Number.isFinite(e.twist)&&e.twist>=0&&e.twist<360?e.twist*rad:0
  if(Math.hypot(x,y)<.015){x=0;y=0}
  return [x,y,roll]
 }
 function track(s,e){
  if(!s?.pen||e.pointerType!=='pen'||e.type==='pointerup'||e.type==='pointercancel')return
  const p=pose(e),a=s.axis
  if(!p||!a)return
  // Unwrap across 359° -> 0°. Filter jitter, including at fixed pressure.
  const diff=p[2]-a[2]
  const spin=Math.atan2(Math.sin(diff),Math.cos(diff))
  s.axis=[a[0]+.68*(p[0]-a[0]),a[1]+.68*(p[1]-a[1]),a[2]+.8*spin]
  s.maxTilt=Math.max(s.maxTilt,Math.hypot(p[0],p[1]))
  s.rolled||=p[2]!==0
 }
 function orientation(s){
  if(!s?.axis)return
  const prev=s.lastAxis,now=s.axis
  s.lastAxis=now
  if(!prev.some(Boolean)&&!now.some(Boolean))return
  // Keep all angles small in the portable stroke without changing the arc.
  const phase=Math.atan2(Math.sin(prev[2]),Math.cos(prev[2]))
  return [prev[0],prev[1],phase,now[0],now[1],phase+(now[2]-prev[2])]
 }

 function begin(e){
  const pen=e.pointerType==='pen'
  const active=pen&&mode!=='hand'&&response!=='fixed'
  const v=pen?raw(e):null
  // 0.5 is the Pointer Events default for a contact with no pressure sensor.
  // Hold the selected width until a real pressure sample arrives.
  const value=active&&v!==.5?v:null
  const axis=pose(e)
  return {pen,active,value,start:value,curve:response,axis,lastAxis:axis,
   maxTilt:axis?Math.hypot(axis[0],axis[1]):0,rolled:!!axis?.[2]}
 }
 function update(state,e){
  track(state,e)
  const v=raw(e)
  if(!state?.active||v===null)return
  if(state.value===null){
   if(v!==.5){state.start=state.value=v;state.justAcquired=true}
  }else state.value+=.72*(v-state.value)
 }
 function size(state,nib,start=false){
  const v=start?state?.start:state?.value
  if(v==null)return 1
  const f=Math.min(1,v/(state.curve==='soft' ? .58 : .95))
  const level=state.curve==='soft'?Math.sqrt(f):f*(1.28-.28*f)
  return 1-(range[nib]??.72)*(1-level)
 }
 function segment(p,stroke,nib){
  const state=stroke.input
  if(!state?.active)return
  const base=p.r
  // A very fine brush should still leave a visible hairline.
  const r0=stroke.lastRadius??Math.max(.5,base*size(state,nib,true))
  p.r=Math.max(.5,base*size(state,nib))
  p.r0=state.justAcquired?p.r:r0
  stroke.lastRadius=p.r
  state.justAcquired=false
 }
 function ignore(e){return mode==='pen'&&e.pointerType==='touch'}
 function wire(sync){
  for(const [id,name] of Object.entries(modes))on(id,()=>{setMode(name);sync()})
  on('pressurePanel',testPad)
 }
 function display(){
  for(const [id,name] of Object.entries(modes))
   $(id).setAttribute('aria-pressed',mode===name)
  $('inputHelp').textContent=mode==='hand'?'손가락으로 이동하고 두 손가락으로 확대해요. 펜은 고정 굵기예요.':
   mode==='pen'?'펜만 그려요. 확대하려면 손 모드를 눌러요.':
   '손가락은 일정하게, 펜은 필압을 따라 그려요.'
  if(response==='fixed'&&mode!=='hand')$('inputHelp').textContent=mode==='pen'?'펜은 고정 굵기예요. 손가락은 캔버스에서 쉬어요.':'손가락과 펜 모두 고정 굵기예요.'
  $('responseName').textContent=mode==='hand'?'고정':labels[response]
 }
 function testPad(){
  modal('펜 필압',`<div class="penLab">
   <div class="penLevels" role="group" aria-label="펜 굵기 반응">
    <button id="sense-fixed">고정</button><button id="sense-normal">보통</button><button id="sense-soft">가볍게</button>
   </div>
   <p id="senseHelp"></p>
   <div class="penSample">
    <canvas id="penPad" width="960" height="360" aria-label="펜과 손가락 시험 영역"></canvas>
    <span id="padHint">여기에 힘을 바꿔 가며 그어 보세요</span>
   </div>
   <div class="penRead"><strong id="inputKind">입력 대기</strong><span id="pressureRead">필압</span><button id="padClear">지우기</button></div>
   <div class="pressureMeter"><div id="pressureFill"></div></div>
   <p id="senseStatus" role="status"></p>
   <button class="primary" id="padDone">그림으로 돌아가기</button>
  </div>`)
  $('backHub').hidden=false
  const c=$('penPad'),ctx=c.getContext('2d')
  let trial=null
  function refresh(){
   for(const name of Object.keys(labels))$('sense-'+name).setAttribute('aria-pressed',name===(mode==='hand'?'fixed':response))
   $('senseHelp').textContent=mode==='hand'?'손 모드라서 굵기가 일정해요. 보통이나 가볍게를 누르면 자동 모드로 바뀌어요.':
    response==='fixed'?'펜을 누르는 힘에 상관없이 같은 굵기로 그려요.':
    response==='soft'?'살짝 눌러도 굵어져요. 손에 힘을 덜 줘도 돼요.':'펜을 살짝 대면 가늘고, 꾹 누르면 굵어져요.'
  }
  function clear(){
   ctx.clearRect(0,0,c.width,c.height)
   $('padHint').hidden=false
   $('pressureRead').textContent='필압'
   $('inputKind').textContent='입력 대기'
   $('pressureFill').style.width='0%'
   $('senseStatus').textContent='펜을 기울이고 돌리며 그어 보세요. 입력값은 그림에 남지 않아요.'
  }
  for(const name of Object.keys(labels))on('sense-'+name,()=>{
   if(trial)return
   response=name
   if(mode==='hand'&&name!=='fixed')setMode('auto')
   try{window.localStorage?.setItem(pref,name)}catch{}
   refresh();clear()
  })
  function axisText(s){
   const tilt=Math.round(Math.asin(clamp(s.maxTilt))*180/Math.PI)
   const angle=Math.round((s.axis[2]*180/Math.PI%360+360)%360)%360
   return '최대 기울기 '+tilt+'° · '+(s.rolled?'축 회전 '+angle+'°':'축 회전 미감지')
  }
  function sample(e){
   const rect=c.getBoundingClientRect(),s=trial.s
   const x=clamp((e.clientX-rect.left)/rect.width)*c.width,y=clamp((e.clientY-rect.top)/rect.height)*c.height
   update(s,e)
   const r=24*size(s,'water')
   const prev=trial.last||{x,y,r},n=Math.max(1,Math.ceil(Math.hypot(x-prev.x,y-prev.y)/2))
   ctx.fillStyle=s.pen?'#205f64':'#b74f37'
   ctx.beginPath()
   for(let i=1;i<=n;i++){
    const t=i/n,a=prev.x+t*(x-prev.x),b=prev.y+t*(y-prev.y),radius=prev.r+t*(r-prev.r)
    ctx.moveTo(a+radius,b);ctx.arc(a,b,radius,0,tau)
   }
   ctx.fill()
   trial.last={x,y,r}
   if(s.pen)$('senseStatus').textContent=axisText(s)
   const v=s.pen?raw(e):null
   if(v!=null){
    trial.min=Math.min(trial.min,v);trial.max=Math.max(trial.max,v)
    const pct=Math.round(v*100)+'%'
    $('pressureRead').textContent=(trial.max-trial.min>.005?'필압 ':'입력값 ')+pct
    $('pressureFill').style.width=pct
   }
  }
  c.onpointerdown=e=>{
   if(e.button!==0||trial&&(trial.s.pen||e.pointerType!=='pen'))return
   e.preventDefault();c.setPointerCapture(e.pointerId)
   trial={id:e.pointerId,s:begin(e),min:1,max:0}
   $('padHint').hidden=true
   $('inputKind').textContent=trial.s.pen?'펜':e.pointerType==='touch'?'손가락':'마우스'
   $('pressureRead').textContent=trial.s.pen?'필압 대기':'고정 굵기'
   $('pressureFill').style.width='0%'
   $('senseStatus').textContent=trial.s.pen?'약하게 눌렀다가 조금씩 힘을 주세요.':'손가락과 마우스에는 필압을 적용하지 않아요.'
   sample(e)
  }
  c.onpointermove=e=>{if(trial?.id===e.pointerId)sample(e)}
  c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{
   if(trial?.id!==e.pointerId)return
   const {min,max,s}=trial
   if(s.pen){
    const change=max-min>.005
    if(!change){$('pressureRead').textContent='변화 없음';$('pressureFill').style.width='0%'}
    $('senseStatus').textContent=change?'필압 변화 감지 · '+Math.round(min*100)+'–'+Math.round(max*100)+'%'+(s.active?'':' · 현재 굵기 고정'):
     '필압 변화가 없어요.'
    $('senseStatus').textContent+=' · '+axisText(s)
   }
   trial=null
  }
  on('padClear',()=>{if(!trial)clear()})
  on('padDone',()=>dialog.close())
  refresh();clear()
 }
 return {begin,update,size,segment,orientation,ignore,wire,display,setMode,get mode(){return mode},get response(){return response}}
})()
