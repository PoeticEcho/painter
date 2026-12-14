// Compare actual live strokes with the per-pixel eraser used by v14.2.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const base=fs.existsSync(path.join(root,'paint.js'))?root:path.join(root,'dist')
const src=['paint','history'].map(n=>fs.readFileSync(path.join(base,n+'.js'),'utf8')).join('\n;')
const frames=[]
const {Paint,StrokePreview,RecentPaint}=new Function('requestAnimationFrame',src+';return {Paint,StrokePreview,RecentPaint}')(cb=>frames.push(cb))
const Ref=new Function(src.replace('if(this.flat&&','if(false&&')+';return Paint')()
const w=972,h=587
function make(C){
 const bytes=new Uint8ClampedArray(w*h*4)
 let area=0
 const ctx={
  createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
  putImageData:({width,height,data},x,y)=>{
   assert(x>=0&&y>=0&&x+width<=w&&y+height<=h)
   area+=width*height
   for(let j=0;j<height;j++)bytes.set(data.subarray(j*width*4,(j+1)*width*4),4*((j+y)*w+x))
  }
 }
 const v=new C({getContext:()=>ctx},w,h,new Uint8ClampedArray(w*h*4))
 v.underpaint('paper','#eddec8')
 v.layers={show:[true,true,true],order:[2,1],opacity:82,strength:[100,100,60]}
 for(const layer of [0,1,2]){
  const s=v.surface(layer)
  for(let i=0;i<w*h;i++){
   const a=(i*71)%256
   s.rgb.set([a>>2,a,a>>1,layer?a:255],4*i)
   s.ink[i]=i%2
   if(layer)s.z[i]=(i%11)*.21
  }
 }
 v.light()
 return {v,bytes,area:()=>area}
}
function old(s,{x,y,r}){
 const [l,t,width,height]=s.box(x,y,r+1)
 for(let j=t;j<t+height;j++)for(let i=l;i<l+width;i++){
  const a=Math.min(1,Math.max(0,(r-Math.hypot(i-x,j-y))*.35)),k=j*w+i
  if(s.transparent){
   for(let m=k*4;m<k*4+4;m++)s.rgb[m]*=1-a
   s.z[k]*=1-a
  }else{
   for(let m=k*4;m<k*4+3;m++)s.rgb[m]+=(s.base[m]-s.rgb[m])*a
   s.rgb[k*4+3]*=1-a;s.z[k]+=(s.bz[k]-s.z[k])*a
  }
  if(a>=.5)s.ink[k]=0
 }
}
const a=make(Paint),b=make(Ref)
const frame=()=>frames.splice(0).forEach(cb=>cb())
function same(){
 assert(a.bytes.every((v,i)=>v===b.bytes[i]),'dirty display differs from fully rendered canvas')
 for(const layer of [0,1,2])for(const key of ['rgb','ink','z']){
  const left=a.v.surface(layer)[key],right=b.v.surface(layer)[key]
  const bad=left.findIndex((v,i)=>v!==right[i])
  assert.equal(bad,-1,key+' '+layer+' '+bad)
 }
}
same()
for(const layer of [0,1,2]){
 if(layer===2)for(const {v} of [a,b]){
  v.flat=false
  for(let i=0;i<w*h;i++)v.z[i]=v.bz[i]=(i%7)*.1
  v.light()
 }
 const before=a.bytes.slice(),g=[]
 RecentPaint.begin(a.v)
 const preview=new StrokePreview(a.v)
 let n=0
 for(const [x,y,r] of [[.1,2,4.4],[270,172,3],[305.75,183.125,50],[355,237,50],[365,252,50],[968,580,139],[530,264,440],[535,274,440],[541,269,440],[545,270,440],[545,270,440]]){
  const p={tool:4,x,y,r,layer}
  const start=a.area()
  a.v.impact(p,1,preview);preview.schedule();g.push(p)
  old(b.v.surface(layer),p)
  assert.equal(frames.length,1)
  if(++n%2===0){
   frame();b.v.light();same()
   if(n===10)assert(a.area()-start<w*h*.35,'small drag refreshed most of the sheet')
  }
 }
 preview.close();b.v.light();same();frame()
 assert(RecentPaint.commit(g))
 assert(RecentPaint.revert(a.v,g));assert(a.bytes.every((v,i)=>v===before[i]))
 for(const p of g)a.v.impact(p)
 a.v.light();same()
}
console.log('PASS soft eraser rim and core, 800px overlap, edge clipping, height, multi-layer lighting, ink boundaries, undo, redo, frame delivery')
