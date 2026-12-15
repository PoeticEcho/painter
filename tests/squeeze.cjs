'use strict'
const fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas'),assert=require('node:assert/strict')
const js=['paint','pigment','fluid'].map(f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')).join('\n;\n')
function fixture(width,ratio,low=false){
 let t=0,id=0,frames=new Map(),ro
 const advance=ms=>{t+=ms;for(const [k,callback] of [...frames]){frames.delete(k);callback(t)}}
 class Observer{constructor(cb){this.cb=cb;ro=this}observe(){}disconnect(){this.ended=true}}
 const {P,board}=new Function('devicePixelRatio','matchMedia','navigator','requestAnimationFrame','cancelAnimationFrame','performance','ResizeObserver',js+';return {P:Pigment,board:pigmentBoard}')(ratio,()=>({matches:false}),{deviceMemory:low?2:8,hardwareConcurrency:8},cb=>{frames.set(++id,cb);return id},n=>frames.delete(n),{now:()=>t},Observer)
 const cv=createCanvas(1,1),r=P.recipe(P.one(-1))
 cv.nodeType=1
 cv.getBoundingClientRect=()=>({left:0,top:0,width,height:width*9/16})
 const sim=board(cv,()=>r)
 const bounds=()=>{
  const rgba=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data
  let x0=cv.width,x1=0,hot=0,lit=0
  for(let p=0;p<rgba.length;p+=4){
   if(rgba[p+3]<100)continue
   x0=Math.min(x0,p/4%cv.width);x1=Math.max(x1,p/4%cv.width)
   if(rgba[p]>225&&rgba[p+2]<70)hot++
   if(rgba[p+2]>125)lit++
  }
  return {span:(x1-x0)/cv.width,hot,lit}
 }
 const drop=c=>{r.pigmentsQ4[c]+=4;sim.drop(c,4)}
 drop(0);advance(60);const early=bounds()
 advance(150);const mid=bounds()
 advance(250);const final=bounds()
 assert(early.span<mid.span&&mid.span<final.span)
 assert(final.span>.4&&final.hot>1000&&final.lit>50)
 const highWidth=cv.width
 assert.equal(highWidth,16*Math.ceil(Math.min(low?2560:3840,Math.max(1280,width*ratio,width*2.5))/16))
 const field=sim.snapshot()
 sim.quality(2)
 assert.equal(cv.width,16*Math.ceil(Math.min(1600,Math.max(768,width*ratio,width*1.5))/16))
 assert(cv.width<=highWidth)
 assert.equal(cv.width*9,cv.height*16)
 assert.deepEqual(sim.snapshot(),field)
 sim.quality(1)
 assert.equal(cv.width,highWidth)
 assert.deepEqual(sim.snapshot(),field)
 assert.equal(cv.width*9,cv.height*16)
 console.log('PASS',width,'CSS px at DPR',ratio,'→',cv.width+'×'+cv.height,low?'low-memory':'standard','progressive paint and highlights')
 const before=sim.snapshot(),saved=sim.snapshot(true)
 assert.equal(before.length,8*(low?224*126:704*396))
 sim.extend(3,[30,70],8);advance(16);sim.extend(3,[150,52],8);advance(16);sim.endDrag(false)
 assert.deepEqual(sim.snapshot(),before)
 sim.extend(3,[30,70],8);sim.extend(3,[150,52],8)
 const n=sim.endDrag(true);r.pigmentsQ4[3]+=4*n
 assert(n>=1&&n<=8)
 const values=sim.snapshot(),mass=c=>values.reduce((a,v,i)=>a+(i%8===c?v:0),0)
 assert(Math.abs(mass(3)/mass(0)-n)<.0001)
 r.pigmentsQ4[3]=0;sim.restore(saved);assert.deepEqual(sim.snapshot(),before)
 drop(3);advance(100);drop(2);advance(420)
 const mixed=sim.snapshot()
 assert(mixed.every(Number.isFinite));assert.equal(frames.size,0)
 const base=P.css(r.pigmentsQ4)
 width*=.7;ro.cb();assert.deepEqual(sim.snapshot(),mixed)
 sim.push(87,70,6,4,true);for(let i=0;i<16;i++)advance(16)
 assert.equal(frames.size,0);assert.equal(P.css(r.pigmentsQ4),base)
 sim.even();assert.equal(P.css(r.pigmentsQ4),base)
 drop(1);sim.destroy();assert(ro.ended);assert.equal(frames.size,0)
}
fixture(656,2);fixture(350,3);fixture(730,3);fixture(350,3,true);fixture(1350,3)
console.log('PASS preview cancellation, drag mass, compact undo, rapid taps, resize, stirring and close cleanup')
