'use strict'
const path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
let base=path.join(__dirname,'..')
if(!fs.existsSync(path.join(base,'sound.js')))base=path.join(base,'dist')
let now=0,timer
const audio=vm.runInNewContext(fs.readFileSync(path.join(base,'sound.js'),'utf8')+';StudioAudio',{
 performance:{now:()=>now},clearTimeout:()=>timer=null,setTimeout:fn=>{timer=fn;return 1}
})
const modes=Object.keys(audio.materials)
assert.equal(audio.voice(5,'','water'),'water')
assert.equal(audio.voice(5,'stamp:paw'),'stamp')
assert.equal(audio.voice(5,'triangle'),'shape')
assert.equal(audio.voice(5,'mandala'),'mandala')
assert.equal(audio.voice(5,'starshower'),'starshower')
const signatures=new Set()
for(const id of modes){
 for(let pressure=0;pressure<=3;pressure++)for(let v=0;v<(id==='rainbow'?10:3);v++){
  const pcm=audio.render(id,pressure,v)
  assert(pcm.length>1000&&pcm.length<=audio.rate*.55)
  const peak=pcm.reduce((n,x)=>Math.max(Math.abs(x),n),0)
  assert(peak>.03&&peak<.85)
  assert(Math.abs(pcm[0])+Math.abs(pcm[pcm.length-1])<1e-6)
  if(v===0&&pressure===2)signatures.add(pcm.slice(0,300).join(','))
 }
 const param=opts=>audio.profile(id,opts)
 assert(param({size:10}).rate>param({size:270}).rate)
 assert(param({power:.9}).gain>param({power:.1}).gain)
 assert(param({volume:0}).gain===0)
 assert(param({splash:.9}).wet>param({splash:.3}).wet)
 assert(param({vis:.9}).rate<param({vis:.1}).rate)
}
assert.equal(signatures.size,25)
for(const id of modes){
 const loop=audio.texture(id)
 const rms=Math.sqrt(loop.reduce((n,v)=>n+v*v,0)/loop.length)
 assert(rms>.055&&rms<.117)
 assert(Math.abs(loop[0]-loop.at(-1))<.31)
 const demo=audio.example(id)
 assert(demo.every(x=>Number.isFinite(x)&&Math.abs(x)<.25))
 assert.equal(demo.at(-1),0)
}
console.log('PASS 25 material profiles, smooth continuous loops and preview bounds')
let n=0,stops=0,stored,starts=[],buffers=0
class Context{
 constructor(){this.state='running';this.currentTime=0;n++}
 createGain(){return {gain:{setTargetAtTime(){}},connect(){},disconnect(){}}}
 createDynamicsCompressor(){return {connect(){},threshold:{},knee:{},attack:{},release:{},ratio:{}}}
 createBuffer(c,len,r){buffers++;return {getChannelData:()=>new Float32Array(len)}}
 createBufferSource(){
  return {playbackRate:{},connect(){},disconnect(){},start(){starts.push(this.playbackRate.value)},stop(){stops++}}
 }
}
const host={AudioContext:Context,localStorage:{setItem:(k,v)=>stored=v,getItem:()=>stored}}
const fx=audio.create(host)
assert(!n);fx.preview('pen',{size:6});fx.preview('pen',{size:25});fx.preview('pen',{size:250})
assert.equal(n,1);assert.equal(starts.length,0);timer();assert.equal(starts.length,1);fx.preview('pen',{size:310})
now=159;timer();assert.equal(starts.length,2);assert(starts[1]<starts[0])
fx.stop();assert.equal(stops,2);fx.setVolume('brush',0);assert(!fx.play('brush'))
fx.setVolume('pen',31)
for(let i=0;i<100;i++){fx.play('pen');now++}
assert.equal(starts.length,4)
for(let i=0;i<20;i++){now+=110;fx.play('pen')}
assert(starts.length-stops<=3);assert(buffers<=6)
fx.setContinuous(true);assert(audio.create(host).continuous);fx.setContinuous(false);fx.setLevel(24);fx.setEnabled(false);assert.equal(stops,starts.length)
const reload=audio.create(host);assert.equal(reload.volume('pen'),31);assert.equal(reload.volume('brush'),0)
assert.equal(reload.level,24);assert(!reload.enabled);assert(!reload.play('hammer'));assert.equal(n,1)
assert(!audio.create({}).play('brush'))
console.log('PASS 25 distinct sounds, waveform bounds, pitch, pressure, volume, mute, storage, throttling, voice limit, unsupported audio')
let loops=0,closed=0,automations=0
class ContactContext extends Context{
 createGain(){return {gain:{cancelScheduledValues(){},setTargetAtTime(){automations++}},connect(){},disconnect(){}}}
 createBufferSource(){
  return {playbackRate:{setTargetAtTime(){}},connect(){},disconnect(){},start(){assert(this.loop);loops++},stop(){closed++}}
 }
}
const paper=audio.create({AudioContext:ContactContext})
assert.equal(paper.continuous,false);paper.setContinuous(true)
for(const nib of ['pencil','felt','marker','highlight','water']){
 for(let i=0;i<30;i++)assert(paper.play('pen',{drag:true,size:20,speed:.5,power:.55,nib}))
 paper.endStroke()
}
assert.equal(loops,5);assert.equal(closed,5);assert(automations>=300)
for(const id of modes){
 for(let i=0;i<60;i++)assert(paper.play(id,{drag:true,size:310,speed:i/60,power:.33}))
 paper.endStroke()
}
assert.equal(loops,30);assert.equal(closed,30)
paper.setVolume('eraser',0);assert(!paper.play('eraser',{drag:true}))
paper.setLevel(0);assert(!paper.play('water',{drag:true}))
paper.setEnabled(true);assert.equal(paper.level,55)
console.log('PASS continuous friction, one source per stroke with gain and release')
