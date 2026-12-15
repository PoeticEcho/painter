'use strict'
// Procedural mono foley. Material presets control spectral tilt, contact
// irregularity and a soft, unpitched tap. Nothing is recorded or fetched.
const StudioAudio=(()=>{
 const rate=24000,pi=Math.PI,unit=x=>Math.min(1,Math.max(0,x))
 const depthOf=size=>Math.sqrt(unit(size<=280?size/350:.8+(size-280)/2600))
 const basics=['hammer','knife','brush','sponge','eraser','pen','bucket']
 // label, texture description, low and high cutoff, grain, tap ms,
 // per-material trim, optional short damped body resonance (Hz)
 const materials={
  pencil:['연필','종이 위 흑연',630,2940,12,98,.81],
  felt:['사인펜','부드러운 펠트',340,1740,5,106,.88],
  highlight:['형광펜','넓은 펜촉',260,1320,3,131,.85],
  marker:['마커','도톰한 펜촉',225,1140,8,108,.94],
  water:['물감붓','젖은 붓털',108,810,11,168,1],
  custom:['내 붓','고운 붓결',215,1440,10,135,.9],
  eraser:['지우개','말랑한 고무',150,860,9,114,.88],
  bucket:['페인트통','물감이 차오르는 소리',90,700,13,233,.94,178],
  stamp:['도장','고무 도장',195,1160,7,106,.86,194],
  shape:['도형','종이에 닿는 펜촉',375,1640,7,89,.8,256],
  hammer:['망치','나무와 물감',100,1080,9,170,.95,135],
  knife:['나이프','물감을 미는 날',420,2080,13,157,.82],
  brush:['평붓','넓게 쓸리는 붓털',120,1020,12,190,.98],
  sponge:['스펀지','젖은 스펀지',105,885,17,182,.96,156],
  mirror:['거울 펜','겹친 종이',345,1650,8,110,.81],
  petals:['꽃무늬 펜','꽃잎이 스치는 소리',210,1490,9,129,.81],
  mandala:['만다라','고운 색연필',395,1950,6,115,.77],
  starshower:['스타샤워','가벼운 별가루',510,2060,11,162,.74],
  rainbow:['무지개 펜','부드러운 파스텔',275,1610,6,140,.8],
  starlight:['별빛 펜','고운 모래알',525,2190,14,143,.74],
  bubbles:['거품 펜','거품이 흩어지는 소리',100,915,16,159,.87,223],
  garland:['꽃길 펜','작은 잎사귀',310,1780,12,132,.77],
  stream:['리본 펜','매끈한 천',170,1220,4,153,.87],
  confetti:['색종이 펜','종잇조각',500,2350,17,111,.74],
  snow:['눈꽃 펜','포근한 눈',155,970,5,179,.79]
 }
 const info=id=>materials[id]||materials.felt
 function voice(tool,mode='',nib='pen'){
  if(tool!==5)return basics[tool]
  if(mode.startsWith('stamp:'))return 'stamp'
  if(['line','oval','box','triangle'].includes(mode))return 'shape'
  return Object.hasOwn(materials,mode)?mode:nib
 }
 function noise(id,length,variant,density=1){
  const [,,low,high,grain]=info(id)
  let seed=variant*317+7133
  for(const c of id)seed=Math.imul(seed,31)+c.charCodeAt(0)
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1)
  const a=1-Math.exp(-2*pi*low/rate),b=1-Math.exp(-2*pi*high*density/rate)
  const out=new Float32Array(length)
  let lo=0,hi=0,soft=0,dust=0
  for(let i=0;i<length;i++){
   const white=rand()
   lo+=a*(white-lo);hi+=b*(white-hi)
   soft+=b*(hi-lo-soft)
   dust+=.003*(rand()-dust)
   out[i]=soft*Math.max(.34,1+grain*dust*.6)
  }
  return out
 }
 function balance(out,target,ceiling){
  let peak=0,energy=0
  for(const v of out){peak=Math.max(peak,Math.abs(v));energy+=v*v}
  const factor=Math.min(ceiling/(peak||1),target/Math.sqrt(energy/out.length||1))
  for(let i=0;i<out.length;i++)out[i]*=factor
  return out
 }
 function texture(id){
  const n=rate*2,overlap=rate/20,s=noise(id,n+overlap,4)
  // Equal-power overlap avoids a pulse or a silence at the loop seam.
  for(let i=0;i<overlap;i++){
   const a=i/overlap*pi/2
   s[i]=Math.sin(a)*s[i]+Math.cos(a)*s[n+i]
  }
  return balance(s.subarray(0,n),.115,.56)
 }
 function render(id,impact=2,variant=0){
  const [,,,,,ms,,body]=info(id)
  const n=Math.round(ms*rate/1000*(.96+.035*(variant%3)))
  const out=noise(id,n,variant,.92+impact*.045)
  const wet=['sponge','bucket','bubbles','water','brush'].includes(id)
  for(let i=0;i<n;i++){
   const u=i/n,t=i/rate
   const env=Math.sin(pi/2*Math.min(1,t/(body?.005:.012)))**2*(1-u)**2
   const ripple=wet?.78+.22*Math.cos(u*17+variant):1
   const tap=body?Math.sin(2*pi*t*body*(1+.016*variant-.06*u))*.29*Math.exp(-u*6):0
   out[i]=(out[i]*ripple+tap)*env*Math.min(1,(n-1-i)/60)
  }
  return balance(out,.084,.47)
 }
 function profile(id,{size=80,power=.5,vis=0,splash=0,speed=0,drag=false,volume=50}={}){
  const depth=depthOf(size||80),force=unit(power)
  const level=unit(volume/100)*(.52+.48*force)*(.92+.08*depth)*info(id)[6]
  return {rate:(1.11-.27*depth)*(1-.09*unit(vis))*(1+.045*force+.07*unit(speed)),
   gain:level*(drag?.46:.77),impact:Math.round(force*3),wet:unit(splash)*level*.095}
 }
 function motion(id,{size=80,power=.5,speed=.4,vis=0}={},volume=52){
  const depth=depthOf(size),v=unit(speed)
  return {rate:1.01+.18*v-.2*depth-.065*unit(vis),
   gain:(.073+.113*v)*(.61+.39*unit(power))*(.91+.09*depth)*info(id)[6]*volume/52}
 }
 // Match the in-app listen button and the downloadable demo. One tap,
 // then a short, steady drag for tools that can move across the paper.
 function example(id){
  const out=new Float32Array(rate*.8)
  const opts={size:68,power:.53,speed:.64,volume:52}
  const p=profile(id,opts),tap=render(id,p.impact,1)
  for(let i=0;i*p.rate<tap.length;i++)out[i]=tap[Math.floor(i*p.rate)]*p.gain
  if(id!=='bucket'&&id!=='shape'){
   const m=motion(id,opts),src=texture(id)
   for(let i=0,n=.5*rate;i<n;i++){
    const j=Math.floor(i*m.rate)
    out[i+rate*.24]=src[j]*m.gain*Math.min(1,i/1600,(n-1-i)/2600)
   }
  }
  return out
 }
 function create(host){
  const storageKey='impasto-audio-v1'
  let continuous=false,enabled=true,level=55,volumes={},ctx,master,pending=null,seq=0,epoch=0
  let previewTimer
  const cache=new Map(),playing=new Set()
  try{
   const saved=JSON.parse(host.localStorage.getItem(storageKey))
   if(saved){continuous=saved.continuous===true;enabled=saved.enabled!==false;if(Number.isFinite(saved.level))level=Math.round(unit(saved.level/100)*100);if(saved.volumes&&typeof saved.volumes==='object'&&!Array.isArray(saved.volumes))volumes=saved.volumes}
  }catch{}
  function remember(){
   try{host.localStorage.setItem(storageKey,JSON.stringify({enabled,volumes,level,continuous}))}catch{}
  }
 function volume(id){
  const legacy={mandala:'petals',starshower:'rainbow'}
  const v=volumes[id]??(basics.includes(id)||['mirror','petals','rainbow','stamp','shape'].includes(id)?undefined:volumes[legacy[id]||'pen'])
  return Number.isFinite(v)?Math.round(unit(v/100)*100):52
 }
 function setLevel(v){
  level=Math.round(unit(v/100)*100)
  if(master)master.gain.setTargetAtTime(level/100,ctx.currentTime,.018)
  if(!level)stop()
  remember()
 }
  function unlock(){
   if(!enabled||!level)return
   try{
    const Audio=host.AudioContext||host.webkitAudioContext
    if(!Audio)return
    if(!ctx||ctx.state==='closed'){
     ctx=new Audio();cache.clear()
     master=ctx.createGain();master.gain.value=level/100
     const compressor=ctx.createDynamicsCompressor()
     compressor.threshold.value=-11;compressor.knee.value=6;compressor.ratio.value=8
     compressor.attack.value=.003;compressor.release.value=.09
     master.connect(compressor);compressor.connect(ctx.destination)
    }
    if(ctx.state!=='running'&&!pending){
     pending=Promise.resolve(ctx.resume()).catch(()=>{}).finally(()=>{pending=null})
    }
   }catch{ctx=null;master=null}
  }
  // A touch down may precede browser activation. Retry from the release
  // gesture even when an earlier resume promise is still pending.
  function releaseGesture(){
   if(!enabled||!ctx||ctx.state==='running'||ctx.state==='closed')return
   try{Promise.resolve(ctx.resume()).catch(()=>{})}catch{}
  }
  function fade(item){
   playing.delete(item)
   try{
    const t=ctx.currentTime
    item.amp.gain.cancelScheduledValues?.(t)
    item.amp.gain.setTargetAtTime(0,t,.009)
    item.node.stop(t+.055)
   }catch{}
  }
  // One continuous surface per gesture. Pressure and velocity modulate the
  // same noise source instead of firing a succession of percussive samples.
  let stroke
  function rememberBuffer(key,samples){
  const buffer=ctx.createBuffer(1,samples.length,rate)
  buffer.getChannelData(0).set(samples)
  if(cache.size>=56)cache.delete(cache.keys().next().value)
  cache.set(key,buffer)
 }
 function contact(nib,opts,id){
   const key='surface-'+nib
   if(stroke&&stroke.key!==key)endStroke()
   if(!stroke){
    if(!cache.has(key))rememberBuffer(key,texture(nib))
    const node=ctx.createBufferSource(),amp=ctx.createGain()
    node.buffer=cache.get(key);node.loop=true;amp.gain.value=0
    node.connect(amp);amp.connect(master)
    stroke={node,amp,key};node.onended=()=>{node.disconnect();amp.disconnect()}
    node.start(ctx.currentTime,Math.random())
   }
   const {node,amp}=stroke,t=ctx.currentTime
   const m=motion(nib,opts,volume(id))
   node.playbackRate.setTargetAtTime(m.rate,t,.047)
   amp.gain.cancelScheduledValues(t)
   amp.gain.setTargetAtTime(m.gain,t,.024)
   amp.gain.setTargetAtTime(0,t+.068,.045)
  }
  function endStroke(){
   if(!stroke)return
   fade(stroke);stroke=null
  }
  function stop(){
   endStroke()
   ++epoch;clearTimeout(previewTimer)
   for(const item of playing)fade(item)
  }
  function sample(id,impact,variation){
   const key=id+'-'+impact+'-'+variation
   if(!cache.has(key))rememberBuffer(key,render(id,impact,variation))
   return cache.get(key)
  }
  function schedule(buffer,pitch,gain,when){
   if(!gain)return
   while(playing.size>=3)fade(playing.values().next().value)
   const node=ctx.createBufferSource(),amp=ctx.createGain(),item={node,amp}
   node.buffer=buffer;node.playbackRate.value=pitch;amp.gain.value=gain
   node.connect(amp);amp.connect(master)
   node.onended=()=>{playing.delete(item);node.disconnect();amp.disconnect()}
   playing.add(item);node.start(when)
  }
  let lastTap=-Infinity,previousId=''
  function play(id,opts={}){
   if(!enabled||!level||!volume(id))return false
   unlock()
   if(!ctx||!master)return false
   if(opts.drag&&!continuous){
    if(performance.now()-lastTap<165)return true
    opts={...opts,drag:false,power:Math.min(.42,opts.power??.35)}
   }
   if(opts.drag){
    if(ctx.state!=='running')return false
    const material=id==='pen'?(opts.nib||'felt'):id
    try{contact(material,opts,id);return true}catch{return false}
   }
   if(opts.audition){
    const t=epoch
    function listen(){
     if(t!==epoch||!enabled||ctx.state!=='running')return
     try{
      const key='example-'+id
      if(!cache.has(key))rememberBuffer(key,example(id))
      schedule(cache.get(key),1,volume(id)/52,ctx.currentTime)
     }catch{}
    }
    if(ctx.state==='running')listen()
    else pending?.then(listen).catch(()=>{})
    return true
   }
   const now=performance.now(),delta=previousId===id?now-lastTap:Infinity
   if(!opts.preview&&delta<78)return false
   if(!opts.preview){lastTap=now;previousId=id}
   const variation=(seq++)%3
   const p=profile(id,{...opts,volume:volume(id)})
   const trim=opts.preview?.52:delta<200?.57:delta<350?.81:1
   const token=epoch
   function emit(){
    if(!enabled||token!==epoch||ctx.state!=='running'||performance.now()-now>200)return
    try{
     schedule(sample(id,p.impact,variation),p.rate,p.gain*trim,ctx.currentTime)
     if(p.wet>.005)schedule(sample('sponge',0,variation),1.03*p.rate,p.wet*trim,ctx.currentTime+.024)
    }catch{}
   }
   if(ctx.state==='running')emit()
   else pending?.then(emit).catch(()=>{})
   return true
  }
  function preview(id,opts){
   if(!enabled||!level||!volume(id))return
   unlock()
   clearTimeout(previewTimer)
   previewTimer=setTimeout(()=>play(id,{...opts,preview:true}),210)
  }
  return {unlock,stop,endStroke,play,preview,volume,releaseGesture,setLevel,
   get level(){return level},get continuous(){return continuous},
   setContinuous(value){endStroke();continuous=!!value;remember()},
   get enabled(){return enabled},
   setEnabled(value){stop();enabled=!!value;if(enabled&&!level)setLevel(55);remember();if(enabled)unlock()},
   setVolume(id,value){volumes[id]=Math.round(unit(value/100)*100);if(!volumes[id])stop();remember()},
   reset(){stop();continuous=false;volumes={};setLevel(55)}
  }
 }
 return {create,voice,render,profile,rate,basics,materials,texture,motion,example}
})()
