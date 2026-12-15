'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const js=['paint','pigment','fluid'].map(f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')).join('\n;\n')
const frames=[],{createCanvas}=require('@napi-rs/canvas')
const {P,Paint,board}=new Function('matchMedia','requestAnimationFrame','cancelAnimationFrame',js+';return {P:Pigment,Paint,board:pigmentBoard}')(()=>({matches:false}),fn=>frames.push(fn),()=>{})
const q=[12,0,0,4,0,0,0,0]
assert.equal(P.css(q),'#4a801f')
for(let i=0;i<8;i++)for(let j=i;j<8;j++)for(let n=1;n<=3;n++){
 const a=P.one(i).map((v,k)=>v*n+P.one(j)[k]*(4-n))
 assert.equal(P.css(a),P.css(a.map(v=>2*v)))
 assert.equal(P.score(a,a),1000)
}
console.log('PASS eight virtual pigments, 84 binary mixtures, proportional invariance')
for(const [a,b,c] of [[2.6772,-79.7751,2.0425],[3.1571,-77.2803,2.8615],[2.8361,-74.02,3.4412],[-1.3802,-84.2814,1]])assert(Math.abs(P.delta([50,a,b],[50,0,-82.7485])-c)<.0001)
assert.deepEqual([0,.8,.8001,3,3.0001,10,30,70].map(P.points),[1000,990,989,950,949,800,400,0])
assert.equal(P.score(P.one(-1),q),-1)
for(let i=0;i<10000;i++)assert(P.points(i/100)>=P.points((i+1)/100))
console.log('PASS CIEDE2000 references, monotonic match, empty, 94.9/95/98.9/99/100 boundaries')
let count=0
for(let level=0;level<4;level++){
 const [pool,lo,hi,min,max]=P.levels[level]
 for(let round=0;round<500;round++){
  const prev=[]
  for(let n=0;n<5;n++){
   const a=P.mission(level,round*7273+n*137617,prev)
   const used=a.filter(Boolean).length
   assert(used>=lo&&used<=hi&&P.sum(a)/4>=min&&P.sum(a)/4<=max)
   for(const i of pool)assert(P.score(a,P.one(i))<950)
   for(const t of prev)assert(P.score(a,t)<=840)
   const b=P.one(-1)
   for(const i of pool)for(let j=0;j<a[i];j+=4)b[i]+=4
   assert.equal(P.score(b,a),1000);prev.push(a);count++
  }
 }
}
console.log('PASS',count,'reachable seeded missions, no trivial or repeated targets in tested sets')
const rec=P.recipe(q,'water',16,60,false),mat=P.recipe(q,'gel',8,90)
assert(P.valid(rec)&&P.valid(mat))
assert(!P.valid({...rec,medium:mat.medium}))
assert(!P.valid({...rec,pigmentsQ4:[]}))
function sample(r){
 const view=new Paint(createCanvas(140,100),140,100,new Uint8ClampedArray(56000).fill(255))
 view.rgb.fill(255)
 const p={x:100,y:50,tool:5,nib:'water',recipe:r,from:{x:30,y:50},begin:true,power:.7,r:18*P.params(r).width,color:P.rgb(q)}
 view.impact(p);const i=50*140+60,a=view.rgb[4*i]
 view.impact({...p,begin:false});assert.equal(a,view.rgb[4*i])
 view.impact(p);return {a,b:view.rgb[4*i],z:view.z[i]}
}
const m=sample(rec)
assert(m.b<m.a&&sample(P.recipe(q,'water',48,60)).a>m.a)
assert(sample(mat).z>sample(P.recipe(q,'fluid',0,90)).z&&sample(mat).z>0&&m.z===0)
console.log('PASS transparent wash, single-gesture coverage, oil relief, invalid material rejection')
const cv=createCanvas(1,1),sim=board(cv,()=>rec)
sim.drop(0,12,77,50);sim.drop(3,4,112,50)
const before=sim.snapshot()
sim.push(80,55,5,3,false)
while(frames.length)frames.shift()()
const after=sim.snapshot()
assert(!Buffer.from(before.buffer).equals(Buffer.from(after.buffer)))
for(const c of [0,3]){
 const mass=a=>a.reduce((s,v,i)=>s+(i%8===c?v:0),0)
 assert(Math.abs(mass(before)-mass(after))<.01)
}
sim.even();sim.stop()
console.log('PASS stirring changed surface, preserved pigment mass, settled without persistent frames')

const streak=P.recipe(q,'fluid',0,60)
streak.brush.split=true
streak.brush.finite=true
assert(P.valid(streak))
assert(!P.valid({...streak,brush:{...streak.brush,split:2}}))
function ribbon(rec){
 const p=new Paint(createCanvas(500,100),500,100,new Uint8ClampedArray(500*100*4).fill(255))
 p.rgb.fill(255)
 for(let i=0;i<2;i++)p.impact({x:490,y:50,tool:5,nib:'water',recipe:rec,from:{x:10,y:50},begin:true,power:.7,r:12,color:P.rgb(q)})
 return p.rgb
}
const streakPixels=ribbon(streak)
assert.deepEqual(streakPixels,ribbon(JSON.parse(JSON.stringify(streak))))
const pixel=(x,y,c=0)=>streakPixels[(500*y+x)*4+c]
assert(pixel(40,45)>pixel(40,55)+70&&pixel(40,55,2)>pixel(40,45,2)+70)
assert.equal(pixel(470,55),255)
streak.brush.finite=false
assert(ribbon(streak)[(500*55+470)*4]<180)
console.log('PASS two-pigment edges, finite load, auto-refill, stable file replay')

