'use strict'
// Offline edge-connected colour segmentation. Keep edits as brush paths and
// a threshold so the working photo never needs to leave the device.
const CutPhoto=(()=>{
 const cap=768
 function valid(e){
  let n=0
  return Number.isInteger(e.tolerance)&&e.tolerance>=1&&e.tolerance<=100&&Array.isArray(e.lines)&&e.lines.length<=160&&
   e.lines.every(l=>typeof l.keep==='boolean'&&Number.isInteger(l.r)&&l.r>0&&l.r<=80&&Array.isArray(l.pts)&&
    l.pts.length&&(n+=l.pts.length)<=4096&&l.pts.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isInteger(x)&&x>=0&&x<=cap)))
 }
 function sample(view){
  const scale=Math.min(1,cap/Math.max(view.w,view.h)),w=Math.max(1,Math.round(view.w*scale)),h=Math.max(1,Math.round(view.h*scale))
  const data=new Uint8ClampedArray(w*h*4)
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
   const q=4*(Math.floor((y+.5)*view.h/h)*view.w+Math.floor((x+.5)*view.w/w))
   for(let c=0;c<3;c++)data[k+c]=view.raw[q+c]
   data[k+3]=255
  }
  return {data,w,h}
 }
 function segment({data,w,h},tolerance){
  const n=w*h,alpha=new Uint8Array(n).fill(255),queue=new Int32Array(n)
  // Suppress isolated colour noise before estimating the border palette.
  const raw=data
  data=data.slice()
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const p=(y*w+x)*4
   for(let c=p;c<p+3;c++)data[c]=(raw[c]*4+raw[c-4]+raw[c+4]+raw[c-w*4]+raw[c+w*4])/8
  }
  const border=[],bins=new Map()
  function edge(p){
   border.push(p)
   const j=p*4,r=data[j],g=data[j+1],b=data[j+2]
   const code=(r>>5)*64+(g>>5)*8+(b>>5)
   let bin=bins.get(code)
   if(!bin){bin=[0,0,0,0];bins.set(code,bin)}
   bin[0]+=r;bin[1]+=g;bin[2]+=b;bin[3]++
  }
  for(let x=0;x<w;x++){edge(x);edge((h-1)*w+x)}
  for(let y=1;y<h-1;y++){edge(y*w);edge(y*w+w-1)}
  const sorted=[...bins.values()].sort((a,b)=>b[3]-a[3])
  const colors=sorted.filter((b,i)=>!i||b[3]>=border.length*.035).slice(0,6).map(b=>b.map(v=>v/b[3]))
  let head=0,tail=0
  // Chroma separates pale subjects from a similarly bright background.
  const max=3*(12+tolerance*1.55)**2,edgeLimit=3*(9+tolerance*.75)**2
  const tint=(4+tolerance*.22+tolerance**3*.000045)**2
  function visit(p,from){
   if(!alpha[p])return
   const i=p*4,r=data[i],g=data[i+1],b=data[i+2],j=from*4
   if((r-data[j])**2+(g-data[j+1])**2+(b-data[j+2])**2>edgeLimit)return
   for(let k=0;k<colors.length;k++){
    const c=colors[k]
    const dr=r-c[0],dg=g-c[1],db=b-c[2]
    if(dr*dr+dg*dg+db*db<=max&&(dr-dg)**2+(dg-db)**2+.35*(dr-db)**2<=tint){
     alpha[p]=0;queue[tail++]=p;return
    }
   }
  }
  for(const p of border)visit(p,p)
  while(head<tail){
   const p=queue[head++],x=p%w
   if(x)visit(p-1,p)
   if(x+1<w)visit(p+1,p)
   if(p>=w)visit(p-w,p)
   if(p+w<n)visit(p+w,p)
  }
  // Discard isolated pinpoints and fill pinholes before feathering.
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x
   const sum=alpha[i-1]+alpha[i+1]+alpha[i-w]+alpha[i+w]+alpha[i-w-1]+alpha[i-w+1]+alpha[i+w-1]+alpha[i+w+1]
   if(sum<=510)alpha[i]=0
   else if(sum>=1530)alpha[i]=255
  }
  // A one-pixel weighted edge softens diagonal transitions.
  const out=alpha.slice()
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x
   out[i]=(alpha[i]*4+alpha[i-1]+alpha[i+1]+alpha[i-w]+alpha[i+w]+4)>>3
  }
  return out
 }
 function dab(alpha,w,h,line,a,b){
  const {r,keep}=line,dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy
  const start=Math.max(0,Math.min(a[1],b[1])-r),end=Math.min(h-1,Math.max(a[1],b[1])+r)
  for(let y=start;y<=end;y++){
   const t1=dy?clamp((y-r-a[1])/dy):0,t2=dy?clamp((y+r-a[1])/dy):1
   const x1=a[0]+t1*dx,x2=a[0]+t2*dx
   const left=Math.max(0,Math.floor(Math.min(x1,x2)-r)),right=Math.min(w-1,Math.ceil(Math.max(x1,x2)+r))
   for(let x=left;x<=right;x++){
    const u=x-a[0],v=y-a[1],t=len?clamp((u*dx+v*dy)/len):0
    if((u-t*dx)**2+(v-t*dy)**2<=r*r)alpha[y*w+x]=keep?255:0
   }
  }
 }
 function refine(source,initial,lines){
  const mask=initial.slice()
  for(const l of lines)l.pts.forEach((b,j)=>dab(mask,source.w,source.h,l,l.pts[j-1]||b,b))
  return mask
 }
 function apply(view,index,e){
  const src=sample(view),{w,h}=src,mask=refine(src,segment(src,e.tolerance),e.lines)
  const top=view.surface(index),W=view.w,H=view.h
  for(let y=0,k=0;y<H;y++){
   const v=clamp((y+.5)*h/H-.5,0,h-1),y0=Math.floor(v),y1=Math.min(h-1,y0+1),f=v-y0
   for(let x=0;x<W;x++,k++){
    const u=clamp((x+.5)*w/W-.5,0,w-1),x0=Math.floor(u),x1=Math.min(w-1,x0+1),g=u-x0
    const a=Math.round((mask[y0*w+x0]*(1-g)+mask[y0*w+x1]*g)*(1-f)+(mask[y1*w+x0]*(1-g)+mask[y1*w+x1]*g)*f)
    if(!a)continue
    const i=k*4
    for(let c=0;c<3;c++)top.rgb[i+c]=view.raw[i+c]*a/255
    top.rgb[i+3]=a;top.ink[k]=a>=64?1:0
   }
  }
 }
 function open(){
  if(doc.template||Atelier.nextSlot(doc.layers)<0)return
  modal('사진 배경 자동 제거',`<div class="editRoom">
  <div class="editPad checks"><canvas id="cutPad" aria-label="사진에서 지우거나 살릴 곳을 칠하세요"></canvas></div>
  <section><p>사진 가장자리와 이어진 비슷한 색을 지워요. 체크무늬가 투명한 곳이에요.</p>
  <div id="cutLevel"></div>
  <div class="editRow"><button id="recover">살리기</button><button id="rub">지우기</button></div>
  <div id="cutRadius"></div>
  <div class="editRow"><button id="peekPhoto">원본 보기</button><button id="cutUndo">한 획 취소</button></div>
  <p role="status" id="cutNote"></p><div class="editRow"><button id="stopCut">취소</button><button id="finishCut" class="primary">새 층에 담기</button></div></section></div>`)
  const src=sample(paint),{w,h,data}=src,pad=$('cutPad')
  pad.width=w;pad.height=h
  const ctx=pad.getContext('2d'),image=ctx.createImageData(w,h)
  image.data.set(data)
  let tolerance=20,r=19,keep=true,peek=false,drag=null,count=0
  const lines=[]
  let initial=segment(src,tolerance),mask=initial.slice()
  function show(){
   let seen=0
   for(let i=0;i<mask.length;i++){
    image.data[i*4+3]=peek?255:mask[i]
    if(mask[i])seen++
   }
   ctx.putImageData(image,0,0)
   $('recover').setAttribute('aria-pressed',keep);$('rub').setAttribute('aria-pressed',!keep)
   $('cutUndo').disabled=!!drag||!lines.length
   $('peekPhoto').textContent=peek?'결과 보기':'원본 보기'
   $('finishCut').disabled=!!drag||!seen||peek
   $('cutNote').textContent=peek?'원본을 보고 있어요. 결과 보기로 돌아가세요.':count>=4096||lines.length>=160?'보정 한도에 도달했어요. 한 획 취소로 줄일 수 있어요.':!seen?'모두 지워졌어요. 범위를 줄이거나 살리기로 칠해 주세요.':seen===mask.length?'지워진 곳이 없어요. 범위를 늘려 보세요.':'사진만 새 층에 담고 배경은 흰 종이로 바꿔요. 공유에서 투명 PNG로 저장할 수 있어요.'
  }
  $('cutLevel').append(range('cutTolerance','배경을 지울 범위',tolerance,1,100,'%',n=>{
   tolerance=n;peek=false;initial=segment(src,n);mask=refine(src,initial,lines);show()
  }))
  $('cutRadius').append(range('cutBrush','보정 붓 크기',r,1,80,'',n=>r=n))
  on('recover',()=>{peek=false;keep=true;show()});on('rub',()=>{peek=false;keep=false;show()})
  on('peekPhoto',()=>{peek=!peek;show()})
  function undo(){
   if(!lines.length)return
   count-=lines.pop().pts.length
   peek=false;mask=refine(src,initial,lines);show()
  }
  on('cutUndo',undo)
  function stroke(e){
   if(drag!==e.pointerId||count>=4096)return
   const line=lines.at(-1),b=pad.getBoundingClientRect(),pt=[Math.round(w*clamp((e.clientX-b.left)/b.width)),Math.round(h*clamp((e.clientY-b.top)/b.height))]
   const prev=line.pts.at(-1)
   if(prev&&prev[0]===pt[0]&&prev[1]===pt[1])return
   count++;line.pts.push(pt);dab(mask,w,h,line,prev||pt,pt);show()
  }
  pad.onpointerdown=e=>{
   if(peek||e.button||drag!==null||lines.length>=160||count>=4096)return
   e.preventDefault();pad.setPointerCapture(e.pointerId);drag=e.pointerId
   lines.push({r,keep,pts:[]});stroke(e)
  }
  pad.onpointermove=stroke
  pad.onpointerup=e=>{if(drag===e.pointerId){stroke(e);drag=null;show()}}
  pad.onpointercancel=pad.onlostpointercapture=e=>{if(drag===e.pointerId){drag=null;undo()}}
  on('stopCut',()=>dialog.close())
  on('finishCut',()=>{if(drag===null&&!peek)Atelier.change('photo',{tolerance,lines})})
  show()
 }
 return {open,segment,apply,refine,valid,sample}
})()
