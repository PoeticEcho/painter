'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const src=['paint','pigment','pen-input'].map(f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')).join('\n;\n')
const {Paint,P,Pen}=new Function('window',src+';return {Paint,P:Pigment,Pen:PenInput}')({})
const W=756,H=72,mid=36
function line(nib,n,options={}){
 const sheet=new Paint({getContext(){}},W,H,new Uint8ClampedArray(W*H*4).fill(255))
 sheet.rgb.fill(255)
 const r=19,bright=nib==='rainbow',modern=!['felt','highlight'].includes(nib)&&!options.legacy
 const rec=options.rec
 for(let j=0;j<n;j++){
  const a=660*j/n,b=660*(j+1)/n
  const p={tool:5,from:{x:40+a,y:mid},x:40+b,y:mid,nib:bright?undefined:nib,r,begin:j===0,power:.55,
   vis:0,splash:0,color:bright?[0,2,4].map(i=>Math.round(154+101*Math.cos(2*Math.PI*(b/660-i/6)))):[35,45,68]}
  if(rec)p.recipe=rec
  if(modern){
   p.sweep=true;p.power0=p.power
   if(bright)p.spectrum=a
   if(options.pose)p.pose=options.pose
  }
  sheet.impact(p)
 }
 sheet.endSweep()
 return sheet
}
const difference=(a,b)=>{let max=0;for(let i=0;i<a.length;i++)max=Math.max(max,Math.abs(a[i]-b[i]));return max}
for(const nib of ['marker','pencil','water','rainbow']){
 const single=line(nib,1),sparse=line(nib,22),dense=line(nib,220)
 for(const sample of [sparse,dense]){
  const rgb=difference(single.rgb,sample.rgb),z=difference(single.z,sample.z)
  assert(rgb<=1&&z<.001,nib+' segment seams '+rgb+' / '+z)
 }
 const legacy=line(nib,22,{legacy:true})
 assert(difference(sparse.rgb,legacy.rgb)>4)
}
console.log('PASS single, 22 and 220 segment strokes match within one channel level for brush, marker, pencil, rainbow')
const band=line('rainbow',11),index=(x,y=mid)=>4*(y*W+x)
for(let x=41;x<=700;x++)for(let i=0;i<3;i++)assert(Math.abs(band.rgb[index(x)+i]-band.rgb[index(x-1)+i])<=1)
assert.equal(band.rgb[index(40)],band.rgb[index(700)])
console.log('PASS no hue steps across 660px rainbow and seamless cycle')
const pen=(tiltX,tiltY,twist)=>({pointerType:'pen',tiltX,tiltY,twist,pressure:.63})
assert.equal(Pen.orientation(Pen.begin(pen(0,0,0))),undefined)
assert.equal(Pen.orientation(Pen.begin({...pen(40,60,180),pointerType:'touch'})),undefined)
const s=Pen.begin(pen(0,0,359));Pen.update(s,pen(0,0,1))
const turn=Pen.orientation(s);assert(Math.abs(turn[5]-turn[2])<.04)
for(const type of ['water','fluid','gel']){
 const rec=P.recipe([4,0,0,4,0,0,0,0],type,1,93)
 rec.brush.pickup=[[238,52,32],[24,81,228]];rec.brush.split=true
 const test=(x,y,angle)=>line('water',22,{rec,pose:Pen.orientation(Pen.begin(pen(x,y,angle)))})
 const neutral=test(0,0,0),rolled=test(0,0,180),lean=test(0,58,0),opposite=test(0,-58,0)
 assert(neutral.rgb[index(340,29)]>rolled.rgb[index(340,29)]+50)
 assert(neutral.rgb[index(340,43)]<rolled.rgb[index(340,43)]-50)
 assert(difference(lean.rgb,opposite.rgb)>65)
 const restored=line('water',22,{rec:JSON.parse(JSON.stringify(rec)),pose:Pen.orientation(Pen.begin(pen(0,58,0)))})
 assert.deepEqual(restored.rgb,lean.rgb)
}
console.log('PASS tilt and 180 degree roll on water, oil and gel, 359 to 1 wrap, neutral defaults and touch fallback')
