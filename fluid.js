'use strict'
// Reflection lobes tabulated once, outside the per-pixel and per-board loops.
const paintShine=Float32Array.from({length:4097},(_,i)=>.84*(i/4096)**180+.115*(i/4096)**24)
const paintFill=Float32Array.from({length:4097},(_,i)=>.32*(i/4096)**100)
// Motion and pigment mass live on a fixed lattice. Lighting is evaluated separately
// at display resolution. Neither the view's dimensions nor the animation affect scoring.
function pigmentBoard(view,config,quality=1){
 const low=typeof navigator!=='undefined'&&(navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2)
 const fast=typeof navigator!=='undefined'&&navigator.hardwareConcurrency>=8&&navigator.deviceMemory>=8
 const W=low?224:quality!==1?352:fast?704:528,H=W*9/16,N=W*H
 const ctx=view.getContext('2d'),z=new Float32Array(N),sx=z.slice(),sy=z.slice(),vx=z.slice(),vy=z.slice()
 const rgb=new Float32Array(N*3),mask=z.slice(),stepMap=z.slice()
 let field=new Float32Array(N*8),next=field.slice(),frame=0,ticks=0,still=false,slow=0
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 let image,anim=null,drag=null,observer=null,disposed=false,seq=0
 const unit=W*W*.0068
 const tubeColors=Pigment.names.map((_,i)=>Pigment.rgb(Pigment.one(i)))
 const rect=()=>view.getBoundingClientRect?.()
 function fit(moving){
  const w=rect()?.width||(view.id==='pl-art'?710:460),dpr=typeof devicePixelRatio==='number'?devicePixelRatio:1
  // Keep pigment mass and hit testing independent of display density.
  // Normal mode keeps a full-resolution surface on low-power devices too.
  const high=quality===1
  const target=high?clamp(Math.ceil(w*Math.max(2.5,dpr)),1280,fast?3840:2560):clamp(Math.ceil(w*Math.max(1.5,dpr)),768,1600)
  const live=high?(slow>=2||low?768:1280):(slow>=2||low?512:800)
  const width=16*Math.ceil((moving?Math.min(target,live):target)/16)
  if(!image||width!==view.width){
   view.width=width;view.height=width*9/16
   image=ctx.createImageData(view.width,view.height)
  }
 }
 // Sample pigment mass in a small circular contact area. Read the field
 // before gloss, relief and paper transparency. Normalized coordinates
 // remain aligned when the drawing buffer or viewport changes size.
 function sample(u,v,reach=.009){
  if(!(u>=0&&u<=1&&v>=0&&v<=1))return null
  const x=u*W-.5,y=v*H-.5,i=Math.floor(x),j=Math.floor(y)
  if(i<0||j<0||i>=W-1||j>=H-1)return null
  const k=i+j*W,a=x-i,b=y-j
  const height=(1-b)*((1-a)*z[k]+a*z[k+1])+b*((1-a)*z[k+W]+a*z[k+W+1])
  if(height<.043)return null
  const q=Array(8).fill(0),rad=reach*W
  for(let row=Math.max(0,Math.ceil(y-rad));row<=Math.min(H-1,y+rad);row++){
   for(let col=Math.max(0,Math.ceil(x-rad));col<=Math.min(W-1,x+rad);col++){
    const weight=1-((x-col)**2+(y-row)**2)/(rad*rad)
    if(weight<=0)continue
    const index=(row*W+col)*8
    for(let c=0;c<8;c++)q[c]+=field[index+c]*weight*weight
   }
  }
  return Pigment.sum(q)>0?Pigment.rgb(q):null
 }
 function surface(){
  const q=Array(8).fill(0),cache=new Map()
  let l=W,t=H,r=0,b=0
  for(let k=0;k<N;k++){
   const base=k*8
   let h=0,one=-1,n=0
   for(let c=0;c<8;c++)if(field[base+c]>0){h+=field[base+c];n++;one=c}
   if(h<.00002){z[k]=0;continue}
   const x=k%W,y=(k/W)|0
   if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y
   z[k]=h/(.78+.22*h)
   let col
   if(n===1)col=tubeColors[one]
   else{
    let key=0
    for(let c=0;c<8;c++){
     q[c]=Math.round(80*field[base+c]/h)
     key=key*81+q[c]
    }
    col=cache.get(key)
    if(!col){col=Pigment.rgb(q);cache.set(key,col)}
   }
   for(let c=0;c<3;c++)rgb[3*k+c]=col[c]
  }
  if(r<l)return
  for(let y=Math.max(1,t-1);y<=Math.min(H-2,b+1);y++)for(let x=Math.max(1,l-1);x<=Math.min(W-2,r+1);x++){
   const k=y*W+x
   sx[k]=.7*(z[k+1]-z[k-1])+.15*(z[k+W+1]+z[k-W+1]-z[k+W-1]-z[k-W-1])
   sy[k]=.7*(z[k+W]-z[k-W])+.15*(z[k+W+1]+z[k+W-1]-z[k-W+1]-z[k-W-1])
  }
  return [l,t,r,b]
 }
 function draw(moving=false){
  if(disposed)return
  fit(moving===true)
  const box=surface(),out=image.data
  out.fill(0)
  if(!box){ctx.putImageData(image,0,0);return}
  const params=Pigment.params(config()),gloss=params.gel?1.18:1-params.m*.29
  const [l,t,r,b]=box,step=W/view.width,relief=(.022*W)*(params.gel?1.26:1-params.m*.4)
  const top=Math.max(0,Math.floor((t-1)/step)),end=Math.min(view.height,Math.ceil((b+1)/step))
  const left=Math.max(0,Math.floor((l-1)/step)),right=Math.min(view.width,Math.ceil((r+1)/step))
  for(let y=top;y<end;y++){
   const Y=(y+.5)*step-.5,j=Y|0,v=Y-j
   for(let x=left;x<right;x++){
    const X=(x+.5)*step-.5,i=X|0,u=X-i,k=j*W+i
    const a=(1-u)*(1-v),d=u*(1-v),e=v*(1-u),f=u*v
    const h=a*z[k]+d*z[k+1]+e*z[k+W]+f*z[k+W+1]
    if(h<.043)continue
    const nx=(a*sx[k]+d*sx[k+1]+e*sx[k+W]+f*sx[k+W+1])*relief
    const ny=(a*sy[k]+d*sy[k+1]+e*sy[k+W]+f*sy[k+W+1])*relief
    const inv=1/Math.sqrt(1+nx*nx+ny*ny)
    const diffuse=(.46*nx+.59*ny+.69)*inv
    const half=(nx*.248+ny*.326+.9126)*inv
    const rim=(-nx*.48+ny*.12+.869)*inv
    // Two broad studio lamps, a narrow glossy streak, a softer fill and a dark contact edge.
    const spec=gloss*(paintShine[clamp(half)*4096|0]+paintFill[clamp(rim)*4096|0])
    const tone=(.72+.39*diffuse+.055*inv)*(.86+.14*Math.min(1,h*3))
    const idx=4*(y*view.width+x)
    const A=a*z[k],B=d*z[k+1],C=e*z[k+W],D=f*z[k+W+1]
    for(let c=0;c<3;c++){
     const p=3*k+c
     const channel=(A*rgb[p]+B*rgb[p+3]+C*rgb[p+3*W]+D*rgb[p+3*W+3])/h
     const val=channel*tone
     out[idx+c]=val+(255-val)*spec
    }
    out[idx+3]=255*clamp((h-.043)*19)*(params.water?1-.32*params.m:1)
   }
  }
  ctx.putImageData(image,0,0)
 }
 function stop(){
  if(frame)cancelAnimationFrame(frame)
  frame=ticks=0;vx.fill(0);vy.fill(0)
 }
 function reconcile(){
  const q=config().pigmentsQ4
  for(let c=0;c<8;c++){
   let mass=0
   for(let n=c;n<field.length;n+=8)mass+=field[n]
   const ratio=mass?q[c]*unit/mass:0
   for(let n=c;n<field.length;n+=8)field[n]*=ratio
  }
 }
 function tick(){
  frame=0
  const start=performance.now(),{water,m,gel}=Pigment.params(config()),flow=water?.29+m*.58:gel?.1:.2+m*.4
  const blur=.006+flow*.09
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
   const k=y*W+x,X=clamp(x-vx[k],1,W-2),Y=clamp(y-vy[k],1,H-2)
   const i=Math.floor(X),j=Math.floor(Y),a=X-i,b=Y-j,s=(j*W+i)*8
   vx[k]*=.46+flow*.52;vy[k]*=.46+flow*.52
   for(let c=0;c<8;c++){
    const t=s+c,l=k*8+c
    const adv=(1-b)*((1-a)*field[t]+a*field[t+8])+b*((1-a)*field[t+8*W]+a*field[t+8*W+8])
    next[l]=(1-blur)*adv+blur*.25*(field[l-8]+field[l+8]+field[l-W*8]+field[l+W*8])
   }
  }
  const temp=field;field=next;next=temp
  reconcile()
  const more=--ticks>0&&!reduced&&!still&&slow<4
  draw(more)
  slow=performance.now()-start>32?slow+1:Math.max(0,slow-1)
  if(more)frame=requestAnimationFrame(tick)
  else stop()
 }
 function push(x,y,dx,dy,knife){
  if(anim)finish()
  const radius=W*(knife?.148:.103)
  for(let j=Math.max(1,Math.floor(y-radius));j<Math.min(H-1,y+radius);j++)
   for(let i=Math.max(1,Math.floor(x-radius));i<Math.min(W-1,x+radius);i++){
    const k=j*W+i,X=i-x,Y=j-y,f=clamp(1-(X*X+Y*Y)/(radius*radius)),v=knife?0:.17
    vx[k]=clamp(vx[k]+f*(dx-v*Y),-10,10);vy[k]=clamp(vy[k]+f*(dy+v*X),-10,10)
   }
  ticks=12
  if(!frame)frame=requestAnimationFrame(tick)
 }
 // Sweep a rounded stream along a path. The groove profile is perpendicular to
 // the centreline. Store the local extrusion time separately from pigment mass.
 function ribbon(path,radius){
  mask.fill(0);stepMap.fill(0)
  const len=path.length-1
  for(let j=0;j<len;j++){
   const [x0,y0]=path[j],[x1,y1]=path[j+1]
   const dx=x1-x0,dy=y1-y0,dist2=dx*dx+dy*dy||.00001
   const R=radius*1.52
   const xMin=Math.max(2,Math.floor(Math.min(x0,x1)-R)),xMax=Math.min(W-3,Math.ceil(Math.max(x0,x1)+R))
   const yMin=Math.max(2,Math.floor(Math.min(y0,y1)-R)),yMax=Math.min(H-3,Math.ceil(Math.max(y0,y1)+R))
   for(let y=yMin;y<=yMax;y++)for(let x=xMin;x<=xMax;x++){
    const u=clamp(((x-x0)*dx+(y-y0)*dy)/dist2),t=(j+u)/len
    const xx=x-x0-u*dx,yy=y-y0-u*dy
    const taper=t>.62?Math.pow((1-t)/.38,.69):1
    const w=radius*((path[j][2]??1)*(1-u)+(path[j+1][2]??1)*u)*(.016+taper*(.97+.1*Math.sin(8*t+1)+.025*Math.cos(32*t)))
    const d2=(xx*xx+yy*yy)/(w*w)
    if(d2>=1)continue
    const k=y*W+x
    const h=(1-d2)**.62*(.78+.19*Math.sin(t*5+.5)+.09*Math.cos(t*15))*Math.min(1,.24+1.65*taper)
    if(h>mask[k]){mask[k]=h;stepMap[k]=t}
   }
  }
  let mass=0
  for(let k=0;k<N;k++){
   if(!mask[k])continue
   const t=stepMap[k],j=Math.min(len-1,Math.floor(t*len)),u=t*len-j
   const a=path[Math.max(0,j-1)],b=path[Math.min(len,j+2)]
   const dx=b[0]-a[0],dy=b[1]-a[1]
   const cross=((k%W-path[j][0])*dy-((k/W|0)-path[j][1])*dx)/(radius*Math.hypot(dx,dy)||1)
   const w=cross+.044*Math.sin(11*t+cross*3)+.025*Math.sin(23*t)
   const grooves=.043*Math.sin(w*16+1)+.013*Math.sin(w*37+2)+.006*Math.cos(w*59+3)
   mask[k]*=1+grooves*clamp(1.6-1.5*t)
   mass+=mask[k]
  }
  return mass||1
 }
 function pathFor(n,x,y,scale=1){
  const slots=[[.414,.524],[.6,.655],[.535,.352],[.338,.786],[.756,.475],[.262,.38],[.72,.802],[.57,.53]]
  const [a,b]=slots[n%slots.length]
  const cx=x??a*W,cy=y??b*H
  const angle=[-.42,-.24,-.35,-.17,-.54,-.35,-.26,-.5][n%8]
  const cos=Math.cos(angle),sin=Math.sin(angle)
  return Array.from({length:57},(_,j)=>{
   const t=j/56,u=(t-.5)*W*.465*scale
   const v=(.038*Math.sin(6.7*t+.48*n)+.013*Math.cos(12*t+n)-.083*t**9)*W*scale
   return [clamp(cx+u*cos-v*sin,3,W-4),clamp(cy+u*sin+v*cos,3,H-4)]
  })
 }
 function finish(){
  if(!anim)return
  const {before,c,scale}=anim
  for(let k=0;k<N;k++)field[8*k+c]=before[k]+mask[k]*scale
  anim=null;stop()
 }
 function showStream(now){
  if(!anim)return
  frame=0
  const {start,before,c,scale}=anim
  const t=clamp(((Number.isFinite(now)?now:start+400)-start)/370),p=.015+.985*(1-(1-t)**1.34)
  if(t>=1){finish();draw();return}
  for(let k=0;k<N;k++){
   const edge=clamp((p-stepMap[k])/.105+.48)
   field[k*8+c]=before[k]+mask[k]*scale*edge*edge*(3-2*edge)
  }
  draw(true)
  frame=requestAnimationFrame(showStream)
 }
 function drop(c,amount,x,y,repeat=0){
  finish();stop()
  const order=repeat?Math.max(0,seq-1):seq++
  const size=(amount===1?.62:1)*(1+.042*repeat)
  const path=pathFor(order,x,y,size)
  const mass=ribbon(path,W*.073*size)
  const before=new Float32Array(N)
  for(let k=0;k<N;k++)before[k]=field[8*k+c]
  anim={before,c,scale:unit*amount/mass,start:performance.now()}
  if(still||reduced||!view.getBoundingClientRect||typeof requestAnimationFrame!=='function'){finish();draw()}
  else showStream(anim.start)
  return path.at(-1)
 }
 // Direct squeeze: the entire user path is a single undoable deposit.
 // Preview from the original mass so event frequency cannot add extra pigment.
 function pathPreview(done=false){
  frame=0
  if(!drag)return
  const {points,c,before,length}=drag
  let path
  if(length<W*.035)path=pathFor(seq,points[0][0],points[0][1],.54)
  else{
   const n=Math.min(80,Math.max(6,Math.ceil(length/4)))
   let j=1,dist=0
   path=Array.from({length:n+1},(_,i)=>{
    const target=length*i/n
    while(j<points.length-1&&dist+points[j][2]<target)dist+=points[j++][2]
    const a=points[j-1],b=points[j],t=clamp((target-dist)/b[2])
    return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[3]+t*(b[3]-a[3])]
   })
  }
  const mass=ribbon(path,W*.055)
  const scale=unit*drag.drops*4/mass
  for(let k=0;k<N;k++)field[8*k+c]=before[k]+mask[k]*scale
  draw(!done)
 }
 function extend(c,xy,limit,pressure=.5){
  const now=performance.now(),size=.7+.6*clamp(pressure)
  if(!limit)return 0
  if(!drag){
   finish();stop()
   const before=new Float32Array(N)
   for(let k=0;k<N;k++)before[k]=field[k*8+c]
   drag={c,points:[[...xy,0,size]],now,length:0,before,drops:1}
  }else{
   const a=drag.points.at(-1),d=Math.hypot(xy[0]-a[0],xy[1]-a[1])
   if(d>=1.3&&drag.length<W*1.6){
    const speed=d*1000/W/Math.max(1,now-drag.now)
    drag.points.push([...xy,d,.6*a[3]+.4*size*(1-.22*clamp(speed/2))]);drag.now=now;drag.length+=d
    drag.drops=Math.min(limit,8,1+Math.floor(drag.length/(W*.205)))
   }
  }
  if(!frame)frame=requestAnimationFrame(()=>pathPreview())
  return drag.drops
 }
 function endDrag(commit){
  if(!drag)return 0
  stop()
  const {before,c,drops}=drag
  if(commit){pathPreview(true);seq++}
  else{
   for(let k=0;k<N;k++)field[8*k+c]=before[k]
   draw()
  }
  drag=null
  return drops
 }
 // Older recipes store amounts but no surface. Re-lay the pigments by weight
 // for sampling, without touching the original recipe or its brush.
 function layOut(){
  finish();stop();field.fill(0);seq=0
  const q=config().pigmentsQ4
  for(let c=0;c<8;c++)if(q[c]){
   const mass=ribbon(pathFor(seq++,null,null,1.07),.082*W)
   for(let k=0;k<N;k++)field[k*8+c]=mask[k]*unit*q[c]/mass
  }
  draw()
 }
 function even(){
  finish();stop();field.fill(0);seq=0
  const q=config().pigmentsQ4
  if(Pigment.sum(q)){
   const path=pathFor(0,W*.51,H*.57,1.23)
   const mass=ribbon(path,W*.138)
   for(let j=0;j<N;j++)for(let i=0;i<8;i++)field[j*8+i]=q[i]*mask[j]*unit/mass
  }
  draw()
 }
 if(typeof ResizeObserver!=='undefined'&&view.nodeType){
  observer=new ResizeObserver(()=>{if(!disposed&&!anim&&!ticks)draw()})
  observer.observe(view)
 }
 return {sample,stop(){finish();stop();draw()},destroy(){disposed=true;observer?.disconnect();stop();anim=null;drag=null},
  poster(ids){
   const q=config().pigmentsQ4
   for(const c of ids){
    q[c]+=4
    const mass=ribbon(pathFor(seq++,null,null,1.07),.082*W)
    for(let k=0;k<N;k++)field[k*8+c]+=mask[k]*unit*4/mass
   }
   draw()
  },
  quality(value){quality=value;draw()},draw,even,layOut,push,drop,extend,endDrag,reconcile(){finish();reconcile()},quiet:v=>{still=v;finish();stop();draw()},
  snapshot(compact=false){
   finish()
   if(!compact)return field.slice()
   const parts=[]
   for(let c=0;c<8;c++){
    if(!config().pigmentsQ4[c])continue
    const data=new Float32Array(N)
    for(let k=0;k<N;k++)data[k]=field[8*k+c]
    parts.push([c,data])
   }
   return {seq,parts}
  },
  restore:f=>{finish();stop();if(f.parts){
    field.fill(0)
    for(const [c,data] of f.parts){
     if(data.length===N){for(let k=0;k<N;k++)field[8*k+c]=data[k];continue}
     // Reopen a board after a change of device quality tier.
     const oldW=Math.round(Math.sqrt(data.length*16/9)),oldH=oldW*9/16
     for(let y=0;y<H;y++)for(let x=0;x<W;x++)
      field[8*(y*W+x)+c]=data[Math.floor((y+.5)*oldH/H)*oldW+Math.floor((x+.5)*oldW/W)]
    }
    if(f.parts[0]?.[1].length!==N)reconcile()
   }else field.set(f)
   seq=f.seq||0;draw()},
  xy(e){
   const r=rect()
   return [clamp((e.clientX-r.left)/r.width*W,3,W-4),clamp((e.clientY-r.top)/r.height*H,3,H-4)]
  }}
}
