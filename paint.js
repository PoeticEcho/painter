// Colour and pigment elevation are stored separately. The display is lit only in dirty regions.
const clamp=(n,l=0,h=1)=>Math.min(h,Math.max(l,n)),tau=Math.PI*2;
function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
const hex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16))
// Device-native RGBA word, valid on either byte order.
const opaqueByte=new Uint32Array(new Uint8Array([0,0,0,255]).buffer)[0]
const pastels=['#ff9a8b','#ffcf64','#9bd5ce','#98b8ec','#c2a5dc','#fff1cc'].map(hex);
// Cache only touched 32x32 tiles, shared by layers of one painting. A
// winning segment recomposites against the pixels before this gesture.
// A new gesture gets a new backdrop, so intentional glazing still works.
const strokeTiles=new WeakMap()
function sweepFor(sheet,begin){
 const key=sheet.raw||sheet
 let state=strokeTiles.get(key)
 if(begin||!state||state.sheet!==sheet||state.buffer!==sheet.rgb){
  const rgba=sheet.rgb
  state={sheet,buffer:rgba,words:new Uint32Array(rgba.buffer,rgba.byteOffset,rgba.length/4),
   stride:Math.ceil(sheet.w/32),tiles:[]}
  strokeTiles.set(key,state)
 }
 return state
}
function useSegment(state,x,y,k,depth){
 const slot=(y>>5)*state.stride+(x>>5),i=(y&31)*32+(x&31)
 let tile=state.tiles[slot]
 if(!tile)tile=state.tiles[slot]={merit:new Uint16Array(1024),base:new Uint32Array(1024),
  relief:new Float32Array(1024),ink:new Uint8Array(1024)}
 // 1/128 pixel precision for radii up to 400 pixels.
 const previous=tile.merit[i],next=1+Math.floor(depth*128)
 if(previous>=next)return false
 const s=state.sheet
 if(previous===0){
  tile.base[i]=state.words[k];tile.relief[i]=s.z[k];tile.ink[i]=s.ink[k]
 }else{
  state.words[k]=tile.base[i];s.z[k]=tile.relief[i];s.ink[k]=tile.ink[i]
 }
 tile.merit[i]=next
 return true
}
// Project a two-colour flat brush onto the leading half of its contact
// patch. Roll rotates that dividing line, lean loads the downhill edge.
function brushSide(pose,t,side,dx,dy,length){
 const x=pose[0]+(pose[3]-pose[0])*t,y=pose[1]+(pose[4]-pose[1])*t
 const normal=length?(y*dx-x*dy)/length:y
 const along=length?(x*dx+y*dy)/length:x
 const angle=pose[2]+(pose[5]-pose[2])*t+along*.78
 return side*Math.cos(angle)+Math.sqrt(Math.max(0,1-side*side))*.76*Math.sin(angle)+.72*normal
}

// Pigment is evaluated in the contact frame of the selected tool. All the
// separate lobes of a single sponge or hammer impression share that frame.
function paintCoat(p){
 const rec=p.recipe,mat=Pigment.params(rec),{water,m,gel,wet}=mat
 const load=mat.load*(water||!rec.brush.finite?1:clamp(1-(p.spent||0)/(7+32*mat.load)))
 const pickup=rec.brush.split&&rec.brush.pickup
 const pair=rec.brush.split&&!pickup&&Pigment.pair(rec.pigmentsQ4)
 const stripes=pickup||(pair&&pair.map(i=>Pigment.rgb(Pigment.one(i))))
 const base=p.color,co=Math.cos(p.a),si=Math.sin(p.a)
 const width=Math.max(1,p.r*(p.tool===1?.46:p.tool===2?.57:1))
 const opacity=water?clamp((1-.84*m)*(wet?.91:1)*Math.sqrt(load)):clamp(load*1.45)*(gel?1:1-.48*m)
 const height=water?.36*(1-.72*m)*load:load*(gel?1+3*m:1-.79*m)
 const first=stripes?stripes[0]:base
 const second=stripes?stripes[1]:base
 const delta=second.map((n,i)=>n-first[i])
 const split=delta.some(n=>n!==0)
 return {opacity,height,first,delta,split,
  blend(x,y){
   let lateral=((y-p.y)*co-(x-p.x)*si)/width
   if(p.pose)lateral=brushSide(p.pose,1,lateral,co,si,1)
   return clamp(.5+lateral/(water?.48+m*.48:.38))
  }}
}

class Paint {
 endSweep(){strokeTiles.delete(this.raw||this)}
 constructor(view,w,h,raw){
  this.view=view;this.w=view.width=w;this.h=view.height=h;this.ctx=view.getContext('2d');
  this.raw=raw;this.rgb=new Uint8ClampedArray(raw.length);this.z=new Float32Array(w*h);this.ink=new Uint8Array(w*h);
  this.setGrid(60);
 }
 // Allocate transparent sheets only when their first pixels are written.
 // Their RGB values are premultiplied. The fourth channel is the coverage.
 surface(index){
  if(!index||this.transparent)return this
  const slots=this.extra??=[]
  if(!slots[index]){
   const n=this.w*this.h
   slots[index]=Object.assign(Object.create(Paint.prototype),{
    w:this.w,h:this.h,raw:this.raw,transparent:true,rgb:new Uint8ClampedArray(n*4),
    z:new Float32Array(n),ink:new Uint8Array(n)
   })
  }
  const top=slots[index];if(index===1)this.overlay=top
  top.tips=this.tips;top.zones=this.zones;top.grid=this.grid;top.nx=this.nx;top.ny=this.ny
  return top
 }
 resetSheet(){
  if(this.transparent){this.rgb.fill(0);this.z.fill(0)}
  else{this.rgb.set(this.base);this.z.set(this.bz)}
  this.ink.fill(0);this.cover?.fill(0)
 }
 resetAll(){
  this.resetSheet();this.extra?.forEach(layer=>layer.resetSheet())
  this.words?.clear()
  if(this.letterCache)this.letterCache.width=this.letterCache.height=1
  this.letterCache=null
 }
 setGrid(n){
  this.nx=Math.max(1,Math.round(n*this.w/Math.max(this.w,this.h)));this.ny=Math.max(1,Math.round(n*this.h/Math.max(this.w,this.h)));
  let data=this.grid=new Float32Array(this.nx*this.ny*4)
  for(let y=0,i=0;y<this.h;y++)for(let x=0;x<this.w;x++,i+=4){
   let k=(Math.floor(y*this.ny/this.h)*this.nx+Math.floor(x*this.nx/this.w))*4;
   data[k]+=this.raw[i];data[k+1]+=this.raw[i+1];data[k+2]+=this.raw[i+2];data[k+3]++
  }
  for(let i=0;i<data.length;i+=4)for(let j=0;j<3;j++)data[i+j]/=Math.max(1,data[i+3])
 }
 sample(x,y,fine=false){
  x=clamp(x|0,0,this.w-1);y=clamp(y|0,0,this.h-1)
  const k=fine?(y*this.w+x)*4:(Math.floor(y*this.ny/this.h)*this.nx+Math.floor(x*this.nx/this.w))*4;
  const src=fine?this.raw:this.grid;
  let m=(src[k]+src[k+1]+src[k+2])/3;
  return [0,1,2].map(j=>clamp((src[k+j]-m)*1.46+m*1.08+3,0,255))
 }
 paper(color){
  let rand=rng(702),rgb=hex(color)
  // Cache the two weave axes without changing the order of the arithmetic.
  const wave=Float64Array.from({length:this.w},(_,x)=>3*Math.sin(x*1.67))
  const thread=Float64Array.from({length:this.w},(_,x)=>Math.cos(x*.84))
  const across=Float64Array.from({length:this.h},(_,y)=>3*Math.cos(y*1.64))
  const tooth=Float64Array.from({length:this.h},(_,y)=>Math.sin(y*.8))
  for(let y=0,i=0;y<this.h;y++)for(let x=0;x<this.w;x++,i+=4){
   let q=(rand()-.5)*12+wave[x]+across[y]+tooth[y]*thread[x]*5;
   for(let j=0;j<3;j++)this.rgb[i+j]=rgb[j]+q
   this.rgb[i+3]=255
  }
 }
 // A curved deposit with a rolled lip, ridged centre and bristle channels.
 stroke(x,y,a,len,r,c,thick,rand,kind=0,opacity=1,coat=null,zone=0){
  if(coat){opacity*=coat.opacity;thick*=coat.height}
  this.flat=false
  let u=Math.cos(a),v=Math.sin(a),curl=(rand()-.5)*.6,phase=rand()*6.28,tilt=rand()-.5;
  let ex=x+len*u,ey=y+len*v,pad=r*1.55+1
  let l=Math.max(0,Math.floor(Math.min(x,ex)-pad)),t=Math.max(0,Math.floor(Math.min(y,ey)-pad)),b=Math.min(this.h,Math.ceil(Math.max(y,ey)+pad)),right=Math.min(this.w,Math.ceil(Math.max(x,ex)+pad));
  let brush=kind===2,knife=kind===1,drop=kind===3;
  for(let py=t;py<b;py++){
   let dx=(l-x)*u+(py-y)*v,dy=(py-y)*u-(l-x)*v
   for(let px=l;px<right;px++,dx+=u,dy-=v){
    let f=dx/len;
    if(f<0||f>1)continue
    let h=f*(1-f)*4,s=dy/r-h*curl;
    let width=drop?Math.sqrt(h):brush?.91+.08*h:knife?Math.pow(h,.22)*(1.18-.53*f):Math.sqrt(h)*(.73+f*.51);
    if(Math.abs(s)>width*1.18)continue
    if(!drop)width*=1+.055*Math.sin(12*f+phase)+.04*Math.cos(22*f-phase)+.035*Math.sin(f*37+s*3)
    let edge=1-Math.abs(s)/width;
    if(!(edge>0))continue
    let k=py*this.w+px,idx=k*4;
    if(zone&&this.zones&&this.zones[k]!==zone)continue
    let g=brush?Math.sin(s*r*1.8+phase+f*2):Math.sin(21*s+phase+3*f);
    let grain=(((px*73856093)^(py*19349663))&255)/255-.5,amount=clamp(edge*r*.8)*opacity;
    let lip=Math.max(0,1-Math.abs(edge-.125)*7);
    let ridge=Math.max(0,1-Math.abs(s-.25*Math.sin(phase+f*4))*5);
    let profile=drop?Math.sqrt(h*edge):(.26+.34*edge+.35*lip*lip+.16*ridge+.19*tilt*s+.025*g+.01*grain)*(.25+.75*h)+(knife?.45*Math.pow(f,7):0);
    if(brush){amount*=.72+.19*g+.08*grain;profile*=.55+.29*g+.13*grain}
    let shade=1+tilt*s*.16+.028*g+.035*grain;
    if(coat){
     const f=coat.split?coat.blend(px,py):0
     for(let j=0;j<3;j++)this.rgb[idx+j]+=((coat.first[j]+f*coat.delta[j])*shade-this.rgb[idx+j])*amount
    }else for(let j=0;j<3;j++)this.rgb[idx+j]+=(c[j]*shade-this.rgb[idx+j])*amount
    this.rgb[idx+3]+=(255-this.rgb[idx+3])*amount
    this.z[k]+=amount*(profile*thick-this.z[k]*(drop?.22:.7))
   }
  }
 }
 underpaint(mode,color,ref,workerOnly=false){
  this.z.fill(0);this.ink.fill(0)
  this.flat=mode==='paper'||mode==='photo'||mode==='ref'
  if(mode==='ref'||mode==='photo')this.rgb.set(mode==='ref'?ref:this.raw)
  else if(mode!=='oil')this.paper(color)
  const rand=rng(429),w=this.w,h=this.h,unit=Math.min(w,h)/1000
  if(mode==='burst'){
   for(let i=0;i<167;i++){
    let a=rand()*tau,d=rand()*.31,sz=(.2+rand()*.8),m=Math.hypot(w,h);
    this.stroke(w*(.5+Math.cos(a)*d),h*(.5+Math.sin(a)*d),a,m*sz*.34,(10+rand()*50)*unit,pastels[i%6],i<90?1:4,rand, i<90?2:1,i<90?.39:.7)
   }
  }
  if(mode==='burst'){
   for(let i=0;i<360;i++){
    let a=rand()*tau,d=.16+rand()*.48,sz=(.7+rand()**3*12)*unit
    this.stroke(w*(.5+Math.cos(a)*d),h*(.5+Math.sin(a)*d),a,sz*(2+rand()**4*8),sz,pastels[i%6],Math.min(6,sz),rand,3)
   }
  }
  if(mode==='oil'||mode==='burst'){
   const paper=mode==='burst'?this.rgb.slice():null,bump=paper?this.z.slice():null;
   const lum=(x,y)=>this.raw[(clamp(y|0,0,h-1)*w+clamp(x|0,0,w-1))*4+1]
   this.rgb.set(this.raw);this.z.fill(0);this.ink.fill(0)
   for(let step of [41,20]){
    step=Math.max(2,step*unit)
    for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
     let cx=x+rand()*step,cy=y+rand()*step,c=this.sample(cx,cy,true)
     let gx=lum(cx+step,cy)-lum(cx-step,cy),gy=lum(cx,cy+step)-lum(cx,cy-step),diff=Math.abs(gx)+Math.abs(gy)
     let a=Math.atan2(gy,gx)+Math.PI*.5+(rand()-.5)*(diff>30?.5:2.2),len=step*(1.7+rand()*1.3);
     let tone=.92+rand()*.17
     this.stroke(cx-.5*len*Math.cos(a),cy-.5*len*Math.sin(a),a,len,step*(.68+rand()*.48),c.map(n=>n*tone),Math.min(6,step*.24),rand,rand()>.6?1:0,.92)
    }
   }
   // Estimate the backdrop from the picture borders and preserve contours at full resolution.
   const bg=(x,y)=>{
    let a=[0,0,0]
    for(let i=0;i<12;i++){
     let k=(Math.floor(clamp(y+i*2,0,h-1))*w+Math.floor(clamp(x+i*2,0,w-1)))*4
     for(let j=0;j<3;j++)a[j]+=this.raw[k+j]/12
    }return a
   }
   let tl=bg(1,1),tr=bg(w-25,1),bl=bg(1,h-25),br=bg(w-25,h-25)
   let bgAt=[0,0,0]
   for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    let i=k*4,red=this.raw[i],green=this.raw[i+1],blue=this.raw[i+2],m=(red+green+blue)/3;
    let mix=1
    if(paper){
     for(let j=0;j<3;j++)bgAt[j]=(tl[j]*(1-x/w)+tr[j]*x/w)*(1-y/h)+(bl[j]*(1-x/w)+br[j]*x/w)*y/h
     let dr=red-bgAt[0],dg=green-bgAt[1],db=blue-bgAt[2]
     let chroma=Math.abs(dr-dg)+Math.abs(dg-db)
     mix=clamp((chroma-5)*.069+Math.max(0,Math.abs(dg)-14)*.009)
     mix=mix*mix*(3-2*mix)
    }
    let detail=clamp((Math.abs(green-lum(x+6,y))+Math.abs(green-lum(x,y+6)))/95)
    let weight=.4+.4*detail
    for(let j=0;j<3;j++){
     let source=clamp(m*1.08+(this.raw[i+j]-m)*1.6+1,0,255)
     let val=source*weight+this.rgb[i+j]*(1-weight)
     this.rgb[i+j]=paper?paper[i+j]*(1-mix)+mix*val:val
    }
    this.z[k]=this.z[k]*.73*mix+(paper?bump[k]*(1-mix):0)
   }
  }
  // The fourth channel of the lower surface tracks ink coverage independently
  // from the paper. RGB keeps its original appearance for fills and playback.
  for(let i=3;i<this.rgb.length;i+=4)this.rgb[i]=0
  if(!workerOnly){this.base=this.rgb.slice();this.bz=this.z.slice();this.light()}
 }
 box(x,y,r){
  let l=Math.max(0,Math.floor(x-r)),t=Math.max(0,Math.floor(y-r));
  return [l,t,Math.min(this.w,Math.ceil(x+r))-l,Math.min(this.h,Math.ceil(y+r))-t]
 }
 snapshot(rect){
  let [x,y,w,h]=rect,rgba=new Uint8ClampedArray(w*h*4),height=new Float32Array(w*h)
  for(let j=0;j<h;j++){
   let k=(j+y)*this.w+x;rgba.set(this.rgb.subarray(4*k,4*(k+w)),4*w*j);height.set(this.z.subarray(k,k+w),j*w)
  }
  return {rect,rgba,height,bytes:8*w*h}
 }
 restore({rect:[x,y,w,h],rgba,height}){
  for(let j=0;j<h;j++){
   let k=(j+y)*this.w+x;this.rgb.set(rgba.subarray(j*w*4,(j+1)*w*4),k*4);this.z.set(height.subarray(j*w,(j+1)*w),k)
  }
 }
 // Label each connected colouring area once. The first contact selects the
 // region for an entire pen stroke, even if the pen crosses other colours.
 prepareZones(){
  const {w,h,raw}=this,n=w*h,zone=this.zones=new Uint16Array(n)
  const queue=this.queue||(this.queue=new Int32Array(n))
  let id=0,tail
  function visit(i){if(!zone[i]&&raw[4*i]>155){zone[i]=id;queue[tail++]=i}}
  for(let i=0;i<n;i++){
   if(zone[i]||raw[i*4]<=155)continue
   if(id>=65535)throw Error('작은 칸이 너무 많아요. 더 단순한 도안을 골라 주세요.')
   id++;tail=0;visit(i)
   for(let head=0;head<tail;head++){
    let k=queue[head]
    if(k%w)visit(k-1)
    if(k%w<w-1)visit(k+1)
    if(k>=w)visit(k-w)
    if(k<n-w)visit(k+w)
   }
  }
  return id
 }
 shape(p){
  const [l,t,r,b]=p.bounds||[0,0,this.w,this.h],w=r-l,h=b-t
  const mask=canvas(w,h),ctx=mask.getContext('2d')
  ctx.translate(-l,-t)
  const path=new Path2D(p.shape)
  ctx.lineWidth=2*p.r;ctx.lineCap='round';ctx.lineJoin='round'
  if(p.solid)ctx.fill(path)
  ctx.stroke(path)
  const alpha=ctx.getImageData(0,0,w,h).data
  mask.width=mask.height=1
  for(let y=t;y<b;y++)for(let x=l;x<r;x++){
   const k=y*this.w+x,a=alpha[4*((y-t)*w+x-l)+3]/255
   if(!a||this.zones&&(!p.zone||this.zones[k]!==p.zone))continue
   for(let m=0;m<3;m++)this.rgb[k*4+m]+=(p.color[m]-this.rgb[k*4+m])*a
   this.rgb[4*k+3]+=(255-this.rgb[4*k+3])*a
   if(a>=.23)this.ink[k]=1
   this.z[k]*=1-a
  }
 }
 stamp(p){
  const d=Math.max(1,Math.round(2*p.r)),key=p.stamp+'@'+d+(p.design&&p.tint?':'+p.color:'')
  if(key!==this.maskKey){
   const pad=canvas(d,d),ctx=pad.getContext('2d')
   ctx.scale(d/100,d/100)
   if(p.design){
    stickerParts[p.stamp].forEach(([color,path],i)=>{
     ctx.fillStyle=!i&&p.tint&&p.color?'rgb('+p.color.join(',')+')':color
     ctx.fill(new Path2D(path),'evenodd')
    })
   }else ctx.fill(new Path2D(p.stamp),'evenodd')
   this.mask=ctx.getImageData(0,0,d,d).data;this.maskKey=key
  }
  const l=Math.round(p.x-p.r),t=Math.round(p.y-p.r),c=p.color||this.sample(p.x,p.y)
  for(let y=Math.max(t,0);y<Math.min(t+d,this.h);y++)for(let x=Math.max(0,l);x<Math.min(l+d,this.w);x++){
   let k=y*this.w+x,offset=4*((y-t)*d+x-l),a=this.mask[offset+3]/255
   if(!a||this.zones&&(!this.zones[k]||p.zone&&p.zone!==this.zones[k]))continue
   for(let m=0;m<3;m++)this.rgb[4*k+m]+=((p.design?this.mask[offset+m]:c[m])-this.rgb[4*k+m])*a
   this.rgb[4*k+3]+=(255-this.rgb[4*k+3])*a
   if(a>=.23)this.ink[k]=1
   this.z[k]*=1-a
  }
 }
 // Four-connected flood. Track the ink separately so a pale 1px pen
 // remains a boundary even on textured paper of almost the same colour.
 fill(p,owner=this){
  owner.fillArea=null
  const {w,h,rgb,ink,z}=this, seed=clamp(p.y|0,0,h-1)*w+clamp(p.x|0,0,w-1)
  const zones=this.zones
  if(zones&&!zones[seed])return 0
  const pos=seed*4,cr=rgb[pos],cg=rgb[pos+1],cb=rgb[pos+2],kind=ink[seed],c=p.color
  const thisTop=this.transparent,opacity=rgb[pos+3]
  const maxDiff=kind?30:40
  const queue=owner.queue||(owner.queue=new Int32Array(w*h))
  let head=0,tail=0,left=w,right=0,first=seed,last=seed
  function visit(k){
   if(ink[k]!==kind||zones&&zones[k]!==zones[seed])return
   const a=k*4
   if(thisTop&&Math.abs(rgb[a+3]-opacity)>maxDiff)return
   if(Math.abs(rgb[a]-cr)>maxDiff||Math.abs(rgb[a+1]-cg)>maxDiff||Math.abs(rgb[a+2]-cb)>maxDiff)return
   ink[k]=255;queue[tail++]=k
  }
  visit(seed)
  while(head<tail){
   const k=queue[head++],x=k%w
   if(k<first)first=k
   if(k>last)last=k
   if(x<left)left=x
   if(x>right)right=x
   if(x)visit(k-1)
   if(x<w-1)visit(k+1)
   if(k>=w)visit(k-w)
   if(k<w*(h-1))visit(k+w)
  }
  // The traversal marks ink temporarily. Restore it before snapshotting
  // the affected area, then colour the already discovered component.
  for(let i=0;i<tail;i++)ink[queue[i]]=kind
  if(!tail)return 0
  const top=Math.max(0,Math.floor(first/w)-3),bottom=Math.min(h,Math.floor(last/w)+4)
  left=Math.max(0,left-3);right=Math.min(w,right+4)
  owner.fillArea=[left,top,right-left,bottom-top]
  if(typeof RecentPaint!=='undefined')RecentPaint.capture(owner,p,[left,top,right,bottom])
  for(let i=0;i<tail;i++){
   const k=queue[i],idx=k*4
   rgb[idx]=c[0];rgb[idx+1]=c[1];rgb[idx+2]=c[2];rgb[idx+3]=255;z[k]=0
  }
  return tail
 }
 // Straight copies in the opaque core, the original floating point blend
 // only in the soft rim. A preceding live dab has already cleared its core.
 erase(p,R,preview){
  const {x,y}=p,{w,h,rgb,z,ink,base,bz,transparent}=this
  const words=transparent?null:new Uint32Array(rgb.buffer,rgb.byteOffset,rgb.length/4)
  const paper=transparent?null:new Uint32Array(base.buffer,base.byteOffset,base.length/4)
  const prev=preview?.previous
  if(preview)preview.previous=p
  const inner=R-1/.35-1e-6
  const overlap=prev&&prev.layer===p.layer&&prev.r===R&&inner>0
  const stop=Math.min(h,Math.ceil(y+R))
  function rim(j,l,r){
   for(let i=l;i<r;i++){
    const amt=clamp((R-Math.hypot(i-x,j-y))*.35)
    if(!amt)continue
    const k=j*w+i
    if(transparent){
     for(let m=k*4;m<k*4+4;m++)rgb[m]*=1-amt
     z[k]*=1-amt
    }else{
     for(let m=k*4;m<k*4+3;m++)rgb[m]+=(base[m]-rgb[m])*amt
     rgb[k*4+3]*=1-amt
     z[k]+=(bz[k]-z[k])*amt
    }
    if(amt>=.5)ink[k]=0
   }
  }
  function span(j,l,r,a,b){
   if(l>=r)return
   if(preview?.row)preview.row(j,l,r)
   const start=Math.max(a,l),end=Math.min(b,r)
   if(start>=end){rim(j,l,r);return}
   rim(j,l,start);rim(j,end,r)
   const f=j*w+start,t=j*w+end
   ink.fill(0,f,t)
   if(transparent){rgb.fill(0,4*f,4*t);z.fill(0,f,t)}
   else{
    // Base includes the paper colour and a zero coverage byte.
    if(t-f<=48){
     for(let i=f;i<t;i++){words[i]=paper[i];z[i]=bz[i]}
    }else{
     rgb.set(base.subarray(4*f,4*t),4*f);z.set(bz.subarray(f,t),f)
    }
   }
  }
  for(let j=Math.max(0,Math.floor(y-R));j<stop;j++){
   const dy=j-y
   if(Math.abs(dy)>=R)continue
   const dx=Math.sqrt(R*R-dy*dy)
   const l=Math.max(0,Math.floor(x-dx)),r=Math.min(w,Math.ceil(x+dx)+1)
   if(l>=r)continue
   const core=Math.abs(dy)<inner?Math.sqrt(inner*inner-dy*dy):0
   const a=Math.ceil(x-core),b=Math.floor(x+core)+1
   const py=overlap?j-prev.y:0
   if(overlap&&Math.abs(py)<inner){
    const half=Math.sqrt(inner*inner-py*py)
    const first=Math.ceil(prev.x-half),last=Math.floor(prev.x+half)+1
    span(j,l,Math.min(r,first),a,core?b:a)
    span(j,Math.max(l,last),r,a,core?b:a)
   }else span(j,l,r,a,core?b:a)
  }
 }
 bandStroke(p){
  const {from,x,y}=p,dx=x-from.x,dy=y-from.y,L=Math.hypot(dx,dy)
  const u=L?dx/L:Math.cos(p.a),v=L?dy/L:Math.sin(p.a)
  const knife=p.tool===1,width=knife?.46:.57,extent=Math.max(p.r,p.r0)*width+1
  const state=sweepFor(this,p.begin),coat=p.recipe?paintCoat({...p,a:Math.atan2(v,u)}):null
  const c=p.color||this.sample(x,y),start=p.startInk||this.sample(from.x,from.y)
  const left=Math.max(0,Math.floor(Math.min(x,from.x)-extent)),right=Math.min(this.w,Math.ceil(Math.max(x,from.x)+extent))
  const top=Math.max(0,Math.floor(Math.min(y,from.y)-extent)),bottom=Math.min(this.h,Math.ceil(Math.max(y,from.y)+extent))
  for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
   const k=j*this.w+i
   if(this.zones&&(!p.zone||p.zone!==this.zones[k]))continue
   const ax=i-from.x,ay=j-from.y,t=L?clamp((ax*u+ay*v)/L):1
   const radius=width*(p.r0+t*(p.r-p.r0)),side=ay*u-ax*v
   const depth=radius+.5-Math.hypot(ax-t*dx,ay-t*dy)
   if(depth<=0||!useSegment(state,i,j,k,depth))continue
   const grain=knife?Math.exp(-((side-radius*.83)**2)/2):.5+.27*Math.sin(side*1.91)+.23*Math.cos(side*2.62)
   const opacity=clamp(depth)*(coat?.opacity??1)*(knife?.98:.84+.16*grain)
   const height=(.5+p.vis*1.6)*(2+p.power*6)*Math.min(1,radius/15)*(coat?.height??1)
   const blend=coat?.split?coat.blend(x-v*side,y+u*side):0
   for(let m=0;m<3;m++){
    const tone=coat?.split?coat.first[m]+coat.delta[m]*blend:start[m]+(c[m]-start[m])*t
    this.rgb[k*4+m]+=(tone-this.rgb[k*4+m])*opacity
   }
   this.rgb[k*4+3]+=(255-this.rgb[k*4+3])*opacity
   this.z[k]+=(height*(knife?.5+.48*grain:.44+.23*grain)*clamp(depth/2)-this.z[k])*opacity
   if(opacity>.23)this.ink[k]=1
  }
 }
 impact(p,growth=1,preview){
  // A replay may span several strokes. Any intervening edit invalidates
  // the previous disk, even if the next eraser has the same radius.
  if(preview&&(p.tool!==4||p.clear||p.edit||p.letter))preview.previous=null
  if(p.edit){Atelier.apply(this,p);return}
  if(p.letter){Lettering.apply(this,p.letter);return}
  if(p.tool===6&&p.region)return FillRecord.apply(this,p)
  if(p.tool===6){this.surface(p.layer).fill(p,this);return}
  if(!this.transparent&&typeof RecentPaint!=='undefined')RecentPaint.capture(this,p)
  if(p.layer&&!this.transparent)return this.surface(p.layer).impact(p,growth,preview)
  if(p.band)return this.bandStroke(p)
  if(p.tip!==undefined){Tips.dab(this,p);return}
  if(p.clear){this.resetSheet();return}
  if(p.shape){this.shape(p);return}
  if(p.stamp){this.stamp(p);return}
  let {x,y,r,a,tool,power,vis,splash,seed,color}=p,rand=rng(seed);
  let R=r*growth,H=(.5+vis*1.6)*(2+power*6)*Math.min(1,r/29),spread=(1.2-vis*.63)*splash;
  if(tool===5){
   const from=p.from||p,dx=x-from.x,dy=y-from.y,c=color||this.sample(x,y)
   const stroke=p.sweep?sweepFor(this,p.begin):null
   const rainbow=stroke&&p.spectrum!==undefined
   const span=rainbow||p.pose?Math.hypot(dx,dy):0
   const mat=p.recipe&&Pigment.params(p.recipe)
   const split=mat&&p.recipe.brush.split
   const pickup=split&&p.recipe.brush.pickup
   const pair=split&&!pickup&&Pigment.pair(p.recipe.pigmentsQ4)
   const stripes=pickup||(pair&&pair.map(i=>Pigment.rgb(Pigment.one(i))))
   // Depletion follows path length in brush widths, independent of playback rate.
   const limited=mat&&!mat.water&&p.recipe.brush.finite
   const travel=limited?Math.hypot(dx,dy)/Math.max(1,r):0
   const used=limited&&!p.begin?(this.paintTravel||0):0
   if(limited)this.paintTravel=used+travel
   const prism=p.prism
   const pencil=p.nib==='pencil',wet=p.nib==='water',fluor=p.nib==='highlight'
   if(wet)this.flat=false
   const narrow=mat?.gel?1.45:fluor?2.2:p.nib==='marker'?3:1
   // Project the segment and each pixel into the tilted nib's coordinates.
   const du=narrow===1?dx:.6*dx-.8*dy,dv=narrow===1?dy:(.8*dx+.6*dy)*narrow
   const len=du*du+dv*dv,inv=1/(Math.sqrt(len)||1)
   if(mat&&!stroke||fluor||p.ribbon){
    this.cover??=new Uint8Array(this.w*this.h)
    if(p.begin)this.cover.fill(0)
    if(mat&&!mat.water){
     this.ridge??=new Uint8Array(this.w*this.h)
     if(p.begin)this.ridge.fill(0)
    }
   }
   // Sweep a disk whose radius changes linearly. Shift the projection toward
   // the larger end by the common tangent slope. If one cap encloses the
   // other, the larger cap alone is the envelope. No extra dabs per sample.
   const rStart=p.r0??r,delta=r-rStart,bound=Math.max(rStart,r)
   const nested=delta*delta>=len,slope=delta&&!nested?delta/Math.sqrt(len-delta*delta):0
   const left=Math.max(0,Math.floor(Math.min(x,from.x)-bound-1)),right=Math.min(this.w,Math.ceil(Math.max(x,from.x)+bound+1)),top=Math.max(0,Math.floor(Math.min(y,from.y)-bound-1)),bottom=Math.min(this.h,Math.ceil(Math.max(y,from.y)+bound+1))
   // A tilted nib is contained in a circle of radius r. Clip the scan
   // to the segment that can touch each row, including antialiasing.
   const band=bound+1,clip=Math.min(Math.abs(dx),Math.abs(dy))>Math.max(40,band*2)
   for(let j=top;j<bottom;j++){
    let start=left,end=right
    if(clip){
     const u=from.x+dx*clamp((j-band-from.y)/dy),v=from.x+dx*clamp((j+band-from.y)/dy)
     start=Math.max(start,Math.floor(Math.min(u,v)-band))
     end=Math.min(end,Math.ceil(Math.max(u,v)+band))
    }
    for(let i=start;i<end;i++){
     const k=j*this.w+i
     if(this.zones&&(!p.zone||p.zone!==this.zones[k]))continue
     const ax=i-from.x,ay=j-from.y,u=narrow===1?ax:.6*ax-.8*ay,v=narrow===1?ay:(.8*ax+.6*ay)*narrow
     const t=delta?(nested?Number(delta>0):clamp((u*du+v*dv+Math.abs(v*du-u*dv)*slope)/len)):
      len?clamp((u*du+v*dv)/len):0
     const r=rStart+delta*t,d=Math.sqrt((u-du*t)**2+(v-dv*t)**2)
     let alpha=clamp(r+.5-d),height=0
     if(!alpha)continue
     if(stroke&&!useSegment(stroke,i,j,k,r+.5-d))continue
     const force=stroke?p.power0+(power-p.power0)*t:power
     if(rainbow){
      // The hue follows arc length, not the endpoint colour or event count.
      const phase=tau*((p.spectrum+t*span)/660)
      const a=Math.cos(phase),b=Math.sin(phase)*.8660254037844386
      const feather=clamp((r+.5-d)/Math.max(1,Math.min(5,r*.19)))
      alpha=feather*feather*(3-2*feather)
      const o=k*4
      this.rgb[o]+=(154+101*a-this.rgb[o])*alpha
      this.rgb[o+1]+=(154+101*(b-.5*a)-this.rgb[o+1])*alpha
      this.rgb[o+2]+=(154+101*(-b-.5*a)-this.rgb[o+2])*alpha
      this.rgb[o+3]+=(255-this.rgb[o+3])*alpha
      this.z[k]*=1-alpha
      if(alpha>=.23)this.ink[k]=1
      continue
     }
     if(mat){
      // One coverage envelope per gesture keeps washes even on slow devices.
      const {water,m,wet,gel,white}=mat
      const load=limited?mat.load*clamp(1-(used+travel*t)/(7+32*mat.load)):mat.load
      const v0=d/r,bits=Math.imul(k^0x39b6,0x45d9f3b),tooth=((bits^(bits>>>16))&255)/255
      if(water){
       const edge=wet?.14+.72*m:.06+.25*m
       const wash=clamp((1-v0+.02+tooth*.04)/edge)
       const rim=wet?0:.12*clamp(1-12*Math.abs(v0-.89))
       alpha*=clamp(wash*(1-.88*m)*(.9+.12*tooth+rim+.18*white)*Math.sqrt(load))
      }else{
       const cross=(v*du-u*dv)*inv
       const grain=.56+.25*Math.sin(cross*1.4)+.14*Math.cos(cross*3.2)+tooth*.05
       const relief=gel?1+4*m:1-.88*m
       const hair=gel?.82+.09*grain:.45+.62*grain
       alpha*=clamp((.4+load*1.34)*(.48+.6*grain+.1*tooth)*(gel?1:1-.54*m))*Math.min(1,load*6)
       height=(.42+.68*force)*load*relief*hair*3.3*clamp((r-d)/Math.min(9,r*.58))
       // Do not retain a ridge from every intermediate segment cap.
       const peak=Math.min(255,Math.round(height*alpha*14))
       if(stroke)this.z[k]=Math.min(18,this.z[k]+peak/14)
       else if(peak>this.ridge[k]){
        this.z[k]=Math.min(18,this.z[k]+(peak-this.ridge[k])/14)
        this.ridge[k]=peak
       }
      }
      const next=Math.round(255*alpha)
      if(stroke)alpha=next/255
      else{
       const old=this.cover[k]
       if(next<=old)continue
       this.cover[k]=next
       alpha=(next-old)/(255-old)
      }
      if(next>=28)this.ink[k]=1
      if(stripes){
       const cross=len?(v*du-u*dv)*inv:v
       const lateral=p.pose?r*brushSide(p.pose,t,cross/r,dx,dy,span):cross
       const blend=clamp(.5+lateral/Math.max(1,r*.48)+.12*Math.sin(lateral*1.7)+.1*(tooth-.5))
       for(let ch=0;ch<3;ch++){
        const tint=stripes[0][ch]*(1-blend)+stripes[1][ch]*blend
        this.rgb[4*k+ch]+=((pickup?tint:.86*tint+.14*c[ch])-this.rgb[4*k+ch])*alpha
       }
      }else for(let channel=0;channel<3;channel++)this.rgb[4*k+channel]+=(c[channel]-this.rgb[4*k+channel])*alpha
      this.rgb[4*k+3]+=(255-this.rgb[4*k+3])*alpha
      continue
     }
     if(prism){
      // Spectral colour runs along the stroke, not along the event clock.
      const kind=prism[2],star=kind>=3,dist=d/r
      const bits=Math.imul(k^(k>>>7),0x45d9f3b),noise=((bits^(bits>>>16))&255)/255
      let core=0
      if(star){
       const spike=Math.max(0,1-(Math.abs(u*v)/(r*r)*39+dist*.95))
       core=kind===3?spike**1.3:Math.max(0,1-dist*1.55)**1.7
       alpha*=clamp(core*1.9+(1-dist)**3*.6)
      }else{
       const taper=clamp((.49-dist)*r+.5)
       core=clamp(1-dist*2.85)
       const glitter=kind===2?(.12+noise*.95):(.85+noise*.16)
       alpha*=clamp(taper*glitter+(1-dist)**2*(kind===1?.92:.4))
      }
      const tone=(prism[0]+prism[1]*t+(kind===1?dist*50:0))%360
      const white=star?core*.94:core*(kind===1?.78:.29)+(noise>.976?.54:0)
      for(let m=0;m<3;m++){
       const h=Math.abs((tone+360-m*120)%360-180)
       const value=28+227*clamp((h-60)/60)
       this.rgb[k*4+m]+=(value+(255-value)*clamp(white)-this.rgb[k*4+m])*alpha
      }
      this.rgb[k*4+3]+=(255-this.rgb[k*4+3])*alpha
      if(alpha>=.42)this.ink[k]=1
      this.z[k]*=1-alpha
      continue
     }
     if(alpha>=.23)this.ink[k]=1
     let sheen=0
     if(p.ribbon){
      // Adjacent samples must not paint the dark rim over a brighter centre.
      const next=Math.max(1,Math.round(clamp(1-d/r)*255))
      if(next<=this.cover[k])continue
      this.cover[k]=next
      sheen=.14*next/255+.53*clamp(r*.4+.6-d)
     }else if(fluor){
      // Keep one opacity envelope for the whole gesture, even at slow corners.
      const next=Math.round(alpha*96),last=this.cover[k]
      if(next<=last)continue
      this.cover[k]=next;alpha=(next-last)/(255-last)
     }else if(pencil){
      let bits=Math.imul(k^0x91abc,0x45d9f3b)
      bits=Math.imul(bits^(bits>>>16),0x45d9f3b)
      const tooth=(bits>>>16)/65535
      alpha*=clamp(.42+.38*force+.68*tooth-.38*(d/r)**2)
     }else if(wet){
      const across=(v*du-u*dv)*inv
      const hair=.55+.24*Math.sin(across*1.65)+.19*Math.cos(across*2.7)
      alpha*=clamp(.52+.44*force+.39*hair-1.7*Math.max(0,d/r-.76))
      height=(.25+force)*(.26+hair)*clamp((r-d)/3)
     }else if(narrow!==1)alpha*=.89
     for(let m=0;m<3;m++)this.rgb[k*4+m]+=(c[m]+(255-c[m])*sheen-this.rgb[k*4+m])*alpha
     this.rgb[k*4+3]+=(255-this.rgb[k*4+3])*alpha
     this.z[k]+=(height-this.z[k])*alpha
    }
   }return
  }
  if(tool===4)return this.erase(p,R,preview)
  const coat=p.recipe?paintCoat(p):null
  let main=color||this.sample(x,y)
  let pigment=(u,v)=>{
   let local=p.playInk?p.playInk[4+3*clamp(Math.round((v-y)/(.65*r)),-1,1)+clamp(Math.round((u-x)/(.65*r)),-1,1)]:color||this.sample(u,v),tone=.87+.25*rand()
   return local.map((n,i)=>(n*.66+main[i]*.34)*tone)
  }
  if(tool===0){
   let n=6+Math.floor(6*power),phi=rand()*tau
   for(let i=0;i<n;i++){
    let dir=phi+tau*(i+rand()*.73)/n,dist=R*(.53+rand()*.45+spread*rand()**2*2.25)
    let u=Math.cos(dir),v=Math.sin(dir)
    this.stroke(x-R*u*.13,y-R*v*.13,dir,dist,R*(.12+rand()*.28),pigment(x+u*r*.53,y+v*r*.53),H*(.45+rand()*.65),rand,rand()<.4?1:0,1,coat,p.zone)
   }
   this.stroke(x-R*.68*Math.cos(a),y-R*.68*Math.sin(a),a,R*1.38,R*.69,main,H*.76,rand,0,1,coat,p.zone)
  }else if(tool===3){
   for(let i=0;i<95;i++){
    let angle=rand()*tau,d=Math.sqrt(rand())*R,xx=x+Math.cos(angle)*d,yy=y+Math.sin(angle)*d,w=(.025+rand()*.13)*R
    this.stroke(xx-w,yy,0,w*2,w*.87,pigment(xx,yy),H*(.21+rand()*.42),rand,3,.85,coat,p.zone)
   }
  }else{
   let u=Math.cos(a),v=Math.sin(a);
   this.stroke(x-u*R*.88,y-v*R*.88,a,2*R,R*(tool===1?.46:.57),main,H,rand,tool,1,coat,p.zone)
  }
  let count=spread*(tool===0?50:tool===3?28:12)*(power+.3)
  for(let i=0;i<count;i++){
   let dir=tool===1||tool===2?a+(rand()-.5)*1.7:tau*rand(),d=R*(.65+spread*(.4+rand()*2.1)),s=R*(.014+rand()**3*.066);
   let xx=x+Math.cos(dir)*d,yy=y+Math.sin(dir)*d;
   this.stroke(xx,yy,dir,s*(2+rand()**3*6),s,pigment(xx,yy),Math.min(s*1.3,H*.6),rand,3,1,coat,p.zone)
  }
 }
 // Reuse these padded bands for relighting and the undo cache. A short
 // mark is still a single rectangle. Large jumps never dirty both corners.
 bands(a,b,pad,visit){
  const dx=b.x-a.x,dy=b.y-a.y
  const top=Math.max(0,Math.floor(Math.min(a.y,b.y)-pad))
  const bottom=Math.min(this.h,Math.ceil(Math.max(a.y,b.y)+pad))
  const split=Math.min(Math.abs(dx),Math.abs(dy))>Math.max(128,pad*3)
  const step=split?Math.max(64,Math.ceil(pad)):this.h
  for(let y=top;y<bottom;y+=step){
   const end=Math.min(bottom,y+step)
   const x1=split?a.x+dx*clamp((y-pad-a.y)/dy):a.x
   const x2=split?a.x+dx*clamp((end+pad-a.y)/dy):b.x
   const left=Math.max(0,Math.floor(Math.min(x1,x2)-pad))
   const right=Math.min(this.w,Math.ceil(Math.max(x1,x2)+pad))
   if(right>left)visit(left,y,right,end)
  }
 }
 lightLine(a,b,pad){
  if(this.preview)return this.preview.line(a,b,pad)
  this.bands(a,b,pad,(x,y,r,t)=>this.light([x,y,r-x,t-y]))
 }
 // Use the same lighting and layer visibility as the live canvas. Recover
 // foreground RGB before compositing the upper premultiplied paint.
 output(transparent=false,letters=true){
  const c=canvas(this.w,this.h),view=Object.create(this)
  view.ctx=c.getContext('2d');view.cutout=transparent
  if(!letters)view.words=null
  view.light()
  return c
 }
 present(img,x,y){
  this.ctx.putImageData(img,x,y)
  if(!this.words?.size)return
  const step=this.stride||1
  if(!this.letterCache)this.letterCache=Lettering.render(this.w,this.h,this.words)
  if(step===1)this.ctx.drawImage(this.letterCache,x,y,img.width,img.height,x,y,img.width,img.height)
  else this.ctx.drawImage(this.letterCache,0,0,this.view.width,this.view.height)
 }
 light(rect=[0,0,this.w,this.h]){
  let [x,y,w,h]=rect,W=this.w,z=this.z,rgb=this.rgb,step=this.stride||1,img=this.ctx.createImageData(Math.ceil(w/step),Math.ceil(h/step)),out=img.data;
  const layers=this.layers,stack=[]
  for(const index of layers?.order||[1]){
   const sheet=index===1?this.overlay:this.extra?.[index]
   if(sheet&&layers?.show[index])stack.push({sheet,index,opacity:(index===1?layers.opacity:layers.strength[index])/100})
  }
  const isolate=layers?.isolate,bottom=(layers?.strength?.[0]??100)/100,omit=this.omit
  if(layers&&!layers.show[0]){z=this.bz;rgb=this.base}
  // With zero height the lighting factor is 1.0016. For 8-bit colour
  // this rounds to the source byte. Preserve the renderer's opaque alpha.
  if(this.flat&&!isolate&&bottom===1&&!omit&&!this.cutout&&!this.zones&&step===1){
   // Copy colour and force display alpha in a single pass. Avoid one
   // short-lived subarray per row of every dirty rectangle.
   const src=new Uint32Array(rgb.buffer,rgb.byteOffset,rgb.length/4)
   const dst=new Uint32Array(out.buffer,out.byteOffset,out.length/4)
   for(let row=0,k=0;row<h;row++){
    const i=(y+row)*W+x
    for(let j=i;j<i+w;j++)dst[k++]=src[j]|opaqueByte
   }
   // Flat paper needs no normal or shadow calculation. Composite visible
   // layers in their existing order, skipping fully erased pixels. Layers
   // with relief still use the same lighting and per-layer byte rounding.
   for(const {sheet,opacity} of stack){
    const data=sheet.rgb,height=sheet.z
    for(let row=0,k=0;row<h;row++){
     const j=y+row
     for(let i=x,n=j*W+x;i<x+w;i++,n++,k+=4){
      const idx=4*n
      if(!data[idx+3])continue
      const alpha=data[idx+3]/255
      const u=(height[n+(i<W-1?1:0)]-height[n-(i?1:0)])*.56
      const v=(height[n+(j<this.h-1?W:0)]-height[n-(j?W:0)])*.56
      if(!u&&!v&&height[n]<=.1){
       const keep=1-alpha*opacity
       for(let m=0;m<3;m++)out[k+m]=out[k+m]*keep+data[idx+m]*1.0016*opacity
       continue
      }
      const inv=1/Math.sqrt(1+u*u+v*v)
      const tone=.56+.64*Math.max(0,(u*.42+v*.59+.69)*inv)
      const shine=height[n]>.1?Math.pow(Math.max(0,(u*.23+v*.32+.918)*inv),38)*89:0
      for(let m=0;m<3;m++)out[k+m]=out[k+m]*(1-alpha*opacity)+(data[idx+m]*tone+shine*alpha)*opacity
     }
    }
   }
   this.present(img,x,y);return
  }
  for(let j=y,k=0;j<y+h;j+=step)for(let i=x;i<x+w;i+=step,k+=4){
   let n=j*W+i,dx=(z[n+(i<W-1?1:0)]-z[n-(i?1:0)])*.56,dy=(z[n+(j<this.h-1?W:0)]-z[n-(j?W:0)])*.56;
   let normal=1/Math.sqrt(1+dx*dx+dy*dy),d=(dx*.42+dy*.59+.69)*normal
   let occ=j>3&&i>3?clamp((z[n-3*W-2]-z[n]-.5)*.065,0,.35):0;
   let shade=(.56+.64*Math.max(0,d))*(1-occ),spec=z[n]>.1?Math.pow(Math.max(0,(dx*.23+dy*.32+.918)*normal),38)*89:0;
   const skip=omit?.index===0&&omit.mask[n]
   const coverage=this.cutout&&!skip?rgb[n*4+3]/255*bottom:this.cutout?0:1
   let alphaOut=coverage
   if(this.cutout||isolate||skip||bottom!==1){
    const alpha=skip?0:rgb[n*4+3]/255
    for(let m=0;m<3;m++){
     const base=this.base[n*4+m],fg=rgb[n*4+m]-base*(1-alpha)
     const ink=alpha?(Math.max(0,fg)*shade+spec*alpha)*bottom:0
     out[k+m]=ink+(this.cutout?0:(isolate?255:base*shade+spec)*(1-alpha*bottom))
    }
   }else for(let m=0;m<3;m++)out[k+m]=rgb[n*4+m]*shade+spec;
   for(let t=0;t<stack.length;t++){
    const {sheet:top,index,opacity}=stack[t]
    if(!top.rgb[4*n+3]||omit?.index===index&&omit.mask[n])continue
    const height=top.z,alpha=top.rgb[4*n+3]/255
    alphaOut+=alpha*opacity*(1-alphaOut)
    const u=(height[n+(i<W-1?1:0)]-height[n-(i?1:0)])*.56
    const v=(height[n+(j<this.h-1?W:0)]-height[n-(j?W:0)])*.56
    const inv=1/Math.sqrt(1+u*u+v*v)
    const tone=.56+.64*Math.max(0,(u*.42+v*.59+.69)*inv)
    const shine=height[n]>.1?Math.pow(Math.max(0,(u*.23+v*.32+.918)*inv),38)*89:0
    for(let m=0;m<3;m++)out[k+m]=out[k+m]*(1-alpha*opacity)+(top.rgb[n*4+m]*tone+shine*alpha)*opacity
   }
   if(this.cutout){
    if(this.zones&&!this.zones[n])alphaOut=0
    for(let m=0;m<3;m++)out[k+m]=alphaOut?out[k+m]/alphaOut:0
    out[k+3]=alphaOut*255
   }else{
    if(this.zones&&!this.zones[n])for(let m=0;m<3;m++)out[k+m]=this.raw[n*4+m]
    out[k+3]=255
   }
  }
  this.present(img,x,y)
 }
}
