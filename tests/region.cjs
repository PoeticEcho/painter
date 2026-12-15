'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const src=fs.readFileSync(path.join(__dirname,'../smart-fill.js'),'utf8')
const {findPaintRegion,FillRecord}=new Function(src+';return {findPaintRegion,FillRecord}')()
function region(w,h,mask,seed,gap=0,rgba=new Uint8ClampedArray(w*h*4),alpha=false,tolerance=40){
 const gen=findPaintRegion({w,h,mask,seed,gap,rgba,alpha,tolerance})
 let r
 do{r=gen.next()}while(!r.done)
 return r.value
}
function roundTrip(mask,w,h){
 const record=FillRecord.encode({mask},w,h),out=new Uint8Array(w*h)
 FillRecord.scan(record,(l,t,x,y)=>{assert.equal(l,y*w+x);assert(t-l<=w-x);out.fill(4,l,t)})
 assert.deepEqual(out,mask.map(x=>x===4?4:0))
 return record
}
const w=48,h=48,index=(x,y)=>x+w*y,seed=index(24,24)
for(const vertical of [false,true])for(const gap of [0,1,2,3])for(let missing=0;missing<=4;missing++){
 const wall=new Uint8Array(w*h)
 for(let i=4;i<=44;i++)for(const [x,y] of [[i,4],[i,44],[4,i],[44,i]])wall[index(x,y)]=1
 for(let j=0;j<missing;j++)wall[vertical?index(4,23+j):index(23+j,4)]=0
 const found=region(w,h,wall.slice(),seed,gap)
 if(missing<=gap)assert.equal(found.count,39*39)
 else assert.equal(found.mask[0],4)
 assert.equal(region(w,h,wall.slice(),index(5,4),gap),null)
 roundTrip(found.mask,w,h)
}
console.log('PASS horizontal and vertical gaps 0–4 against every setting, protected lines and mask replay')
{
 const mask=new Uint8Array(w*h)
 for(let j=-14;j<=14;j++)for(const s of [-1,1])mask[index(24+j,24+s*(14-Math.abs(j)))]=1
 mask[index(30,16)]=mask[index(31,17)]=0
 assert.equal(region(w,h,mask.slice(),seed,2).mask[0],0)
 assert.equal(region(w,h,mask.slice(),seed,1).mask[0],4)
}
const rgba=new Uint8Array(w*h*4)
for(let i=0;i<w;i++)rgba[index(i,10)*4+3]=60
assert.equal(region(w,h,new Uint8Array(w*h),seed,0,rgba,true).count,w*(h-11))
assert.equal(region(w,h,new Uint8Array(w*h),seed,0,rgba,false).count,w*h)
for(let i=0;i<w;i++)rgba[index(i,10)*4]=34
assert.equal(region(w,h,new Uint8Array(w*h),seed,0,rgba,false,14).count,w*(h-11))
assert.equal(region(w,h,new Uint8Array(w*h),seed,0,rgba,false,40).count,w*h)
console.log('PASS diagonal bridge, transparent alpha barrier, tolerance and current sheet')
let state=112
for(let j=0;j<120;j++){
 const mask=Uint8Array.from({length:w*h},()=>((state=Math.imul(1664525,state)+1013904223>>>0)%100)<j%50?1:0)
 mask[seed]=0
 const ref=mask.slice(),stack=[seed]
 ref[seed]=4
 for(const p of stack)for(const q of [p-w,p+w,p%w?p-1:-1,p%w<w-1?p+1:-1])
  if(ref[q]===0){stack.push(q);ref[q]=4}
 const found=region(w,h,mask,seed)
 assert.deepEqual(found.mask,ref);assert.equal(found.count,stack.length)
 roundTrip(found.mask,w,h)
}
assert(roundTrip(Uint8Array.from({length:2047},(_,i)=>i%2?4:0),2047,1).bits)
for(const data of ['','!!!',btoa('\0\0'),btoa('\x80'),btoa('\x80\x40\x01')])
 assert.throws(()=>FillRecord.scan({data,w,h,bits:false}))
console.log('PASS 120 randomized flood comparisons, bitset fallback, truncated and invalid runs')
for(const [W,H] of [[1,12],[12,1],[2048,1536]]){
 const t=performance.now()
 const m=region(W,H,new Uint8Array(W*H),0,2)
 assert.equal(m.count,W*H)
 const ms=performance.now()-t
 const rec=roundTrip(m.mask,W,H)
 console.log('PASS full sheet',W,H,ms.toFixed(1)+' ms search',rec.data.length,'base64 chars')
}
{
 const {createCanvas}=require('@napi-rs/canvas')
 const w=320,h=240,c=createCanvas(w,h),ctx=c.getContext('2d')
 ctx.beginPath();ctx.arc(160,120,90.4,0,Math.PI*2)
 ctx.lineWidth=2.2;ctx.strokeStyle='#232323';ctx.stroke()
 const ink=ctx.getImageData(0,0,w,h).data
 const wall=Uint8Array.from({length:w*h},(_,k)=>Number(ink[k*4+3]>=59))
 const found=region(w,h,wall.slice(),120*w+160,2)
 let protectedEdge=0
 for(let k=0;k<w*h;k++){
  const radius=Math.hypot(k%w+.5-160,Math.floor(k/w)+.5-120)
  if(radius<=88)assert.equal(found.mask[k],4)
  if(radius>92||wall[k])assert.notEqual(found.mask[k],4)
  if(wall[k]&&ink[k*4+3]<255)protectedEdge++
 }
 assert(protectedEdge>200)
 console.log('PASS closed antialiased circle, protected edge pixels',protectedEdge)
}
