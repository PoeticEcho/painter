'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const base=fs.existsSync(path.join(root,'paint.js'))?root:path.join(root,'dist')
const read=n=>fs.readFileSync(path.join(base,n+'.js'),'utf8')
const source=read('paint')+'\n;'+read('history')
const {Paint,RecentPaint:undo}=new Function(source+';return {Paint,RecentPaint}')()
// A full scan with the same ink and light equations is the pixel oracle.
const Ref=new Function(source.replace('if(clip){','if(false){').replace('if(this.flat&&','if(false&&')+';return Paint')()
function screen(Type,w,h){
 let count=0
 const pixels=new Uint8ClampedArray(w*h*4)
 const ctx={
  createImageData:(w,h)=>({w,h,data:new Uint8ClampedArray(w*h*4)}),
  putImageData:({w:width,h:height,data},x,y)=>{
   assert(x>=0&&y>=0&&x+width<=w&&y+height<=h)
   count+=width*height
   for(let i=0;i<height;i++)pixels.set(data.subarray(i*width*4,(i+1)*width*4),((y+i)*w+x)*4)
  }
 }
 const app=new Type({getContext:()=>ctx},w,h,new Uint8ClampedArray(w*h*4).fill(255))
 app.layers={show:[true,true],opacity:75};app.underpaint('photo')
 return {pixels,app,area:()=>count}
}
const w=793,h=484,a=screen(Paint,w,h),b=screen(Ref,w,h)
const ink={tool:5,color:[24,151,248],power:.6,begin:true,seed:78561,r:7,layer:0}
const compare=()=>{
 assert.deepEqual(a.pixels,b.pixels)
 for(const key of ['rgb','z','ink']){
  assert.deepEqual(a.app[key],b.app[key])
  assert.deepEqual(a.app.overlay?.[key],b.app.overlay?.[key])
 }
}
function cycle(p){
 const group=[p],before=a.pixels.slice()
 undo.begin(a.app);a.app.impact(p);undo.commit(group)
 b.app.impact(p);b.app.light()
 if(p.tool===5)a.app.lightLine(p.from||p,p,p.r+5)
 else if(p.tool===6)a.app.light(a.app.fillArea)
 else a.app.light()
 compare()
 assert(undo.revert(a.app,group));assert.deepEqual(a.pixels,before)
 undo.begin(a.app);a.app.impact(p);assert(undo.commit(group,true))
 compare();assert(undo.bytes()<=12*1048576)
}
for(const [i,nib] of ['felt','pencil','marker','highlight','water','felt'].entries()){
 const x=i%2?20.5:767.4,y=i%3?3.2:477.6
 cycle({...ink,nib,x,y,from:{x:w-x,y:h-y},r:i*3+.51,layer:i===5?1:0})
}
for(const layer of [0,1]){
 for(let tool=0;tool<4;tool++)cycle({...ink,tool,layer,r:38,x:45+190*tool,y:190,vis:.4,splash:.95,a:1.2})
}
console.log('PASS diagonal full-scan pixel oracle, both layers, height, four impact tools and sparse undo/redo')
undo.clear()
for(const layer of [0,1]){
 const sheet=a.app.surface(layer),second=b.app.surface(layer)
 for(const s of [sheet,second]){
  s.ink.fill(0)
  for(let i=0;i<w*h;i++)s.rgb.set([221,140,76,255],i*4)
  for(let i=20;i<=112;i++){
   s.ink[20*w+i]=s.ink[112*w+i]=1
   s.ink[i*w+20]=s.ink[i*w+112]=1
  }
 }
 a.app.light();b.app.light()
 cycle({...ink,tool:6,layer,x:60,y:74})
 assert.deepEqual(a.app.fillArea,[18,18,97,97])
 assert.equal(sheet.ink[20*w+22],1)
 assert.equal(sheet.ink[47*w+33],0)
}
assert.strictEqual(a.app.overlay.queue,undefined)
console.log('PASS bounded bucket region, shared queue, restored fill boundary and two-layer redo')
undo.clear()
const full=screen(Paint,2048,1536)
const line={...ink,nib:'pencil',x:1970.5,y:1475.6,from:{x:45.2,y:36.7}}
const before=full.area(),group=[line]
undo.begin(full.app);full.app.impact(line);undo.commit(group)
full.app.lightLine(line.from,line,12)
const area=full.area()-before
assert(area<2854800*.1);assert(undo.revert(full.app,group))
assert(full.pixels.every(n=>n===255))
const large=[{...ink,tool:6,x:1,y:1}]
undo.begin(full.app);full.app.impact(large[0]);assert(!undo.commit(large,true))
assert.equal(undo.bytes(),0)
console.log('PASS 2048x1536 diagonal refresh '+area+' / 2854800 pixels, full-canvas cache fallback')
