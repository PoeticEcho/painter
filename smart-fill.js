'use strict'
// The same generator runs inside a short-lived Worker or in timed slices.
// Only read-only samples and a private mask cross the worker boundary.
function* findPaintRegion({w,h,seed,rgba,mask,gap,tolerance,alpha}){
 const n=w*h,at=seed*4
 if(mask[seed])return null
 const r=rgba[at],g=rgba[at+1],b=rgba[at+2],a=rgba[at+3]
 // 0 available, 1 outline, 2 other colour, 3 virtual bridge, 4 selected.
 for(let i=0;i<n;i++){
  if((i&65535)===0)yield
  if(mask[i])continue
  const j=i*4
  if(Math.abs(rgba[j]-r)>tolerance||Math.abs(rgba[j+1]-g)>tolerance||
     Math.abs(rgba[j+2]-b)>tolerance||alpha&&Math.abs(rgba[j+3]-a)>tolerance)mask[i]=2
 }
 // Join facing ends only. An artificial bridge can never start another.
 // Requiring support behind both ends avoids sealing parallel thin lines.
 if(gap){
  const bridge=(i,step,before,after)=>{
   if(!before||after<2||mask[i+step]===1||mask[i-step]!==1)return
   for(let t=2;t<=gap+1&&t<after;t++){
    const end=i+step*t
    if(mask[end]!==1)continue
    if(mask[end+step]===1)
     for(let j=i+step;j<end;j+=step)if(!mask[j])mask[j]=3
    break
   }
  }
  for(let y=0,i=0;y<h;y++){
   if(!(y%32))yield
   for(let x=0;x<w;x++,i++)if(mask[i]===1){
    bridge(i,1,x,w-1-x)
    bridge(i,w,y,h-1-y)
    if(x&&y)bridge(i,w+1,1,Math.min(w-1-x,h-1-y))
    if(y&&x<w-1)bridge(i,w-1,1,Math.min(x,h-1-y))
   }
  }
 }
 // Mark entire horizontal runs on discovery. Stack contains one index
 // per pending span, never all the pixels in a large uniform region.
 let todo=new Uint32Array(256),size=0,left=w,right=0,top=h,bottom=0,count=0,budget=0
 function span(i){
  const x=i%w,y=(i-x)/w,base=i-x,end=base+w
  let l=i,t=i+1
  while(l>base&&!mask[l-1])l--
  while(t<end&&!mask[t])t++
  mask.fill(4,l,t)
  left=Math.min(left,l-base);right=Math.max(right,t-base)
  top=Math.min(top,y);bottom=Math.max(bottom,y+1)
  count+=t-l
  if(size===todo.length){const more=new Uint32Array(size*2);more.set(todo);todo=more}
  todo[size++]=l
 }
 if(mask[seed])return null
 span(seed)
 while(size){
  const l=todo[--size],end=l-l%w+w
  let i=l
  while(i<end&&mask[i]===4){
   if(i>=w&&!mask[i-w])span(i-w)
   if(i<n-w&&!mask[i+w])span(i+w)
   i++
  }
  budget+=i-l
  if(budget>=32768){budget=0;yield}
 }
 return {mask,count,left,right,top,bottom}
}

// Store a frozen scan in artwork coordinates. Changing visibility, paper,
// layer order or sampling preferences must never change a previous fill.
// Each pair contains a skip and a positive length, encoded as varints.
// Very irregular masks switch to a bounded one-bit-per-pixel representation.
function buildFillRecord(){
 function bytesToString(bytes){
  let s=''
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(s)
 }
 function encode({mask,top=0,bottom},w,h){
  const n=w*h,limit=Math.ceil(n/8)
  let buf=new Uint8Array(Math.min(1024,limit+12)),k=0
  function put(v){
   while(v>=128){buf[k++]=(v&127)|128;v>>>=7}
   buf[k++]=v
  }
  let last=0
  for(let i=top*w,end=(bottom??h)*w;i<end;){
   if(mask[i]!==4){i++;continue}
   const start=i
   while(i<n&&mask[i]===4)i++
   if(k+10>buf.length){const larger=new Uint8Array(Math.min(limit+12,buf.length*2));larger.set(buf);buf=larger}
   put(start-last);put(i-start);last=i
   if(k>=limit){
    const bits=new Uint8Array(limit)
    for(let j=0;j<n;j++)if(mask[j]===4)bits[j>>3]|=1<<(j&7)
    return {w,h,bits:true,data:bytesToString(bits)}
   }
  }
  return {w,h,bits:false,data:bytesToString(buf.subarray(0,k))}
 }
 function scan(rec,visit){
  const {w,h,bits,data}=rec,n=w*h
  const invalid=()=>{throw Error('채우기 범위가 손상되었어요.')}
  if(![w,h].every(x=>Number.isInteger(x)&&x>0&&x<=2048)||typeof bits!=='boolean'||
     typeof data!=='string'||!data.length||data.length>4*Math.ceil(n/24))invalid()
  const s=atob(data)
  let j=0,seen=false
  function get(){
   let v=0
   for(let shift=0;shift<=21&&j<s.length;shift+=7){
    const c=s.charCodeAt(j++)
    v|=(c&127)<<shift
    if(c<128)return v
   }
   invalid()
  }
  if(bits&&(s.length!==Math.ceil(n/8)||(n%8&&s.charCodeAt(s.length-1)>>(n%8))))invalid()
  const set=i=>s.charCodeAt(i>>3)&(1<<(i&7))
  let i=0
  while(bits?i<n:j<s.length){
   let l
   if(bits){
    while(i<n&&!set(i))i++
    if(i===n)break
    l=i
    while(i<n&&set(i))i++
   }else{
    l=i+get();i=l+get()
    if(i<=l||i>n)invalid()
   }
   seen=true
   if(visit)while(l<i){
    const x=l%w,y=(l-x)/w,t=Math.min(i,l+w-x)
    visit(l,t,x,y);l=t
   }
  }
  if(!seen)invalid()
 }
 function apply(view,p){
  const {w,h}=view,rec=p.region
  if(w!==rec.w||h!==rec.h)throw Error('채우기 크기가 달라요.')
  const surface=view.surface(p.layer),{rgb,z}=surface,[r,g,b]=p.color
  let left=w,top=h,right=0,bottom=0
  // Bind undo snapshots to just the traversed tiles, before the first write.
  const runs=new Set(),edge=RecentPaint.edge
  scan(rec,(l,t,x,y)=>{
   const end=x+t-l
   left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,end);bottom=Math.max(bottom,y+1)
   if(RecentPaint.tracking(view)){
    for(let i=Math.floor(x/edge)*edge;i<end;i+=edge){
     const key=Math.floor(y/edge)*w+i
     if(!runs.has(key)){runs.add(key);RecentPaint.capture(view,p,[i,y,i+1,y+1])}
    }
   }
   z.fill(0,l,t)
   for(let k=l*4;k<t*4;k+=4){rgb[k]=r;rgb[k+1]=g;rgb[k+2]=b;rgb[k+3]=255}
  })
  left=Math.max(0,left-3);top=Math.max(0,top-3)
  view.fillArea=[left,top,Math.min(w,right+3)-left,Math.min(h,bottom+3)-top]
 }
 return {encode,scan,apply}
}
const FillRecord=buildFillRecord()
