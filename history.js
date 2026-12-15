'use strict'
// The stroke list is the durable record. Keep a bounded cache of the first
// touch of each tile, including pigment height and fill boundaries.
const RecentPaint=(()=>{
 const edge=64,cap=12*1024*1024
 let current=null,held=0,stack=[]
 function begin(view){
  current={view,tiles:new Map(),size:0}
 }
 function capture(view,p,bounds){
  if(current?.view!==view)return
  if(p.clear||p.letter||p.edit){current=null;return}
  const surface=view.surface(p.layer)
  function patch(left,top,right,bottom){
   if(!current)return
   const l=Math.max(0,Math.floor(left/edge)*edge)
   const t=Math.max(0,Math.floor(top/edge)*edge)
   right=Math.min(view.w,right);bottom=Math.min(view.h,bottom)
   for(let y=t;y<bottom;y+=edge)for(let x=l;x<right;x+=edge){
    if(p.tool===4&&!bounds){
     const dx=Math.max(0,x-p.x,p.x-x-edge),dy=Math.max(0,y-p.y,p.y-y-edge)
     if(dx*dx+dy*dy>(p.r+1)**2)continue
    }
    const id=(p.layer||0)*view.w*view.h+y*view.w+x
    if(current.tiles.has(id))continue
    const w=Math.min(view.w-x,edge),h=Math.min(view.h-y,edge)
    const cost=w*h*9
    if(current.size+cost>cap){current=null;return}
    while(held+current.size+cost>cap&&stack.length)held-=stack.shift().size
    const ink=new Uint8Array(w*h)
    for(let j=0;j<h;j++){
     const k=(y+j)*view.w+x
     ink.set(surface.ink.subarray(k,k+w),j*w)
    }
    current.tiles.set(id,{surface,ink,patch:surface.snapshot([x,y,w,h])})
    current.size+=cost
   }
  }
  if(p.shape||bounds){
   const box=bounds||p.bounds
   if(!box||(box[2]-box[0])*(box[3]-box[1])*9>cap)current=null
   else patch(...box)
   return
  }
  // Cover rotated custom tips and the longest possible droplets. An
  // animated impact visits the same tiles repeatedly but stores them once.
  const extent=p.tool<4?2.1+2.65*(p.splash??1)*(1.2-(p.vis??0)*.63):p.tip===undefined?1:1.42
  view.bands(p.from||p,p,Math.max(p.r,p.r0||0)*extent+5,patch)
 }
 function redraw(entry){
  const {view,tiles}=entry
  // Joining contiguous tiles keeps canvas calls low even for a fat brush,
  // while distant petals do not relight the entire picture between them.
  const rects=Array.from(tiles.values(),t=>t.patch.rect)
  rects.sort((a,b)=>a[1]-b[1]||a[0]-b[0])
  let l=view.w,t=view.h,right=0,bottom=0
  function draw(x,y,r,b){
   x=Math.max(0,x-3);y=Math.max(0,y-3)
   view.light([x,y,Math.min(view.w,r+3)-x,Math.min(view.h,b+3)-y])
  }
  for(const [x,y,w,h] of rects){
   l=Math.min(l,x);t=Math.min(t,y);right=Math.max(right,x+w);bottom=Math.max(bottom,y+h)
  }
  if((right-l)*(bottom-t)<=2*entry.size/9){draw(l,t,right,bottom);return}
  for(let i=0;i<rects.length;){
   const [x,y,w,h]=rects[i++]
   let r=x+w
   while(i<rects.length&&rects[i][1]===y&&rects[i][0]<=r){
    const next=rects[i++]
    r=Math.max(r,next[0]+next[2])
   }
   draw(x,y,r,y+h)
  }
 }
 function commit(seq,refresh=false){
  const entry=current
  current=null
  if(entry?.size){
   entry.seq=seq;stack.push(entry);held+=entry.size
   if(stack.length>32)held-=stack.shift().size
   if(refresh)redraw(entry)
  }else{
   clear()
   if(refresh)return false
  }
  return true
 }
 function revert(view,seq){
  const entry=stack.at(-1)
  if(entry?.view!==view||entry.seq!==seq){clear();return false}
  stack.pop();held-=entry.size
  for(const {surface,ink,patch} of entry.tiles.values()){
   surface.restore(patch)
   const [x,y,w,h]=patch.rect
   for(let j=0;j<h;j++)surface.ink.set(ink.subarray(j*w,j*w+w),(y+j)*view.w+x)
  }
  redraw(entry)
  return true
 }
 function clear(){current=null;stack=[];held=0}
 return {edge,tracking:view=>current?.view===view,begin,capture,commit,revert,clear,stop:()=>{current=null},bytes:()=>held}
})()

// The pigment arrays always reflect the latest input. Batch only display
// updates. End a gesture synchronously, even when Safari suspends frames.
class StrokePreview {
 constructor(view){
  this.view=view
  this.strips=[]
  this.pending=false
  this.frame=()=>{if(this.pending)this.flush()}
 }
 schedule(){
  if(!this.pending){
   this.pending=true
   requestAnimationFrame(this.frame)
  }
 }
 // Horizontal strips preserve the gap between the two edges of a moving
 // eraser. Three pixels around a changed sample cover light and occlusion.
 row(y,l,r){
  const i=y>>5
  let runs=this.strips[i]
  if(!runs)runs=this.strips[i]=[]
  l=Math.max(0,l-3);r=Math.min(this.view.w,r+3)
  for(let j=0;j<runs.length;j+=2){
   if(l>runs[j+1]+10||r<runs[j]-10)continue
   runs[j]=Math.min(l,runs[j]);runs[j+1]=Math.max(r,runs[j+1])
   return
  }
  runs.push(l,r)
 }
 line(a,b,pad){
  this.view.bands(a,b,pad,(x,y,r,t)=>{
   // Nearby coalesced Pencil samples share one small display rectangle.
   const list=this.boxes??=[]
   for(let i=list.length-1;i>=Math.max(0,list.length-32);i--){
    const q=list[i]
    if(q[2]<x||q[3]<y||r<q[0]||t<q[1])continue
    const l=Math.min(x,q[0]),u=Math.min(y,q[1]),v=Math.max(r,q[2]),d=Math.max(t,q[3])
    if((v-l)*(d-u)>1.2*((r-x)*(t-y)+(q[2]-q[0])*(q[3]-q[1])))continue
    q[0]=l;q[1]=u;q[2]=v;q[3]=d
    return
   }
   list.push([x,y,r,t])
  })
  this.schedule()
 }
 flush(){
  this.pending=false
  const view=this.view,rects=this.boxes||[]
  this.boxes=null
  for(let i=0;i<this.strips.length;i++){
   const runs=this.strips[i]
   if(!runs)continue
   const y=Math.max(0,i*32-3),b=Math.min(view.h,(i+1)*32+3)
   for(let j=0;j<runs.length;j+=2){
    let l=runs[j],r=runs[j+1]
    for(let k=j+2;k<runs.length;k+=2){
     if(runs[k]>r+8||runs[k+1]<l-8)continue
     l=Math.min(l,runs[k]);r=Math.max(r,runs[k+1]);runs.splice(k,2);k-=2
    }
    let q
    for(let k=rects.length-1;k>=Math.max(0,rects.length-6);k--){
     const a=rects[k]
     if(a[3]>=y&&Math.abs(a[0]-l)+Math.abs(a[2]-r)<=Math.min(72,(r-l)*.35)){q=a;break}
    }
    if(q){q[0]=Math.min(q[0],l);q[2]=Math.max(q[2],r);q[3]=b}
    else rects.push([l,y,r,b])
   }
  }
  this.strips.length=0
  for(const [x,y,r,b] of rects)view.light([x,y,r-x,b-y])
 }
 close(cancel=false){
  if(!cancel&&this.pending)this.flush()
  this.pending=false
  this.view.preview=null
 }
}
