'use strict'
// A portable brush contains only a grayscale coverage map and Impasto controls.
// Brush archives never supply executable code or paths to open outside the file.
const BrushIO=(()=>{
 const edge=160,count=edge*edge,byteLimit=48*1024*1024,maxBatch=24
 const fail=(msg='파일의 붓 모양을 읽지 못했어요.')=>{throw new Error(msg)}
 const need=v=>{if(!v)fail()}
 const limit=(v,a,b)=>Math.max(a,Math.min(b,v))
 const dims=(w,h)=>{if(w<1||h<1||w>8192||h>8192||w*h>16777216)fail('붓 이미지가 너무 커요. 4096 × 4096 이하로 줄여 주세요.')}
 const asView=u=>new DataView(u.buffer,u.byteOffset,u.byteLength)
 const label=s=>String(s).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,30).trim()||'내 붓'
 const enc=a=>btoa(String.fromCharCode(...a))
 const dec=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0))
 function valid(t){
  return !!t&&typeof t.name==='string'&&t.name===label(t.name)&&Number.isInteger(t.spacing)&&t.spacing>=5&&t.spacing<=150&&Number.isInteger(t.flow)&&t.flow>=5&&t.flow<=100&&typeof t.turn==='boolean'&&typeof t.mask==='string'&&t.mask.length===4*Math.ceil(count/3)&&/^[A-Za-z0-9+/]+==$/.test(t.mask)&&dec(t.mask).length===count
 }
 function tip(name,mask,spacing=18,flow=82,turn=false){
  need(mask.length===count)
  if(!mask.some(x=>x>0))fail('빈 붓이에요. 모양이 있는 이미지를 골라 주세요.')
  return {name:label(name),mask:enc(mask),spacing:limit(spacing||18,5,150),flow,turn}
 }
 function normalize(src,w,h){
  dims(w,h);need(src.length===w*h)
  if(w===edge&&h===edge)return src.slice()
  const scale=Math.max(w,h)/edge,r=new Uint8Array(count)
  const left=(edge-w/scale)/2,top=(edge-h/scale)/2
  // Average a bounded grid of sub-samples to keep fine bristles visible.
  const n=Math.min(5,Math.ceil(scale))
  for(let y=0;y<edge;y++)for(let x=0;x<edge;x++){
   let sum=0
   for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){
    const a=Math.floor((x+(ix+.5)/n-left)*scale),b=Math.floor((y+(iy+.5)/n-top)*scale)
    if(a>=0&&b>=0&&a<w&&b<h)sum+=src[b*w+a]
   }
   r[y*edge+x]=Math.round(sum/(n*n))
  }
  return r
 }
 function pixelsToMask(data,w,h,white=false){
  dims(w,h);need(data.length===4*w*h)
  const a=new Uint8Array(w*h)
  let translucent=false,border=0,samples=0
  for(let i=0;i<a.length;i++){
   const j=i*4
   if(data[j+3]<250)translucent=true
   a[i]=(data[j]*54+data[j+1]*183+data[j+2]*19)>>8
   if(i<w||i>=a.length-w||i%w===0||i%w===w-1){border+=a[i];samples++}
  }
  const light=white||border<samples*128
  for(let i=0;i<a.length;i++)a[i]=translucent?data[4*i+3]:light?a[i]:255-a[i]
  return normalize(a,w,h)
 }
 async function png(bytes,name,white=false){
  const view=asView(bytes)
  need(view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a&&view.getUint32(12)===0x49484452)
  const w=view.getUint32(16),h=view.getUint32(20)
  dims(w,h)
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}))
  let c
  try{
   const image=await load(url)
   need(image.width===w&&image.height===h)
   const ratio=Math.min(1,640/Math.max(w,h))
   c=canvas(Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio)))
   const ctx=c.getContext('2d')
   ctx.drawImage(image,0,0,c.width,c.height)
   return tip(name,pixelsToMask(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height,white))
  }finally{URL.revokeObjectURL(url);if(c)c.width=c.height=1}
 }
 function readGBR(u,name){
  const d=asView(u),offset=d.getUint32(0),ver=d.getUint32(4),w=d.getUint32(8),h=d.getUint32(12),depth=d.getUint32(16)
  dims(w,h)
  need(ver===1||ver===2&&d.getUint32(20)===0x47494d50)
  const header=ver===2?28:20
  need(offset>=header&&offset<=header+4096&&(depth===1||depth===4)&&u.length>=offset+w*h*depth)
  const title=new TextDecoder().decode(u.subarray(header,offset)).split('\0')[0]
  const body=u.subarray(offset,offset+w*h*depth)
  const m=depth===1?body:Uint8Array.from({length:w*h},(_,i)=>body[4*i+3])
  return tip(title||name,normalize(m,w,h),ver===2?d.getUint32(24):18)
 }
 function writeGBR(t){
  need(valid(t))
  const title=new TextEncoder().encode(t.name),start=29+title.length,u=new Uint8Array(start+count),d=asView(u)
  ;[start,2,edge,edge,1,0x47494d50,t.spacing].forEach((v,i)=>d.setUint32(i*4,v))
  u.set(title,28);u.set(dec(t.mask),start);return u
 }
 // Photoshop sampled tips, raw or per-row PackBits. Omit computed brushes.
 function unpack(bytes,w,h){
  const v=asView(bytes),out=new Uint8Array(w*h)
  let start=2*h
  for(let row=0;row<h;row++){
   const end=start+v.getUint16(2*row),bound=(row+1)*w
   need(end<=bytes.length)
   let j=row*w
   while(start<end){
    const key=bytes[start++]
    if(key===128)continue
    if(key<128){
     const n=key+1
     need(j+n<=bound&&start+n<=end)
     out.set(bytes.subarray(start,start+n),j);j+=n;start+=n
    }else{
     const n=257-key
     need(start<end&&j+n<=bound)
     out.fill(bytes[start++],j,j+n);j+=n
    }
   }
   need(j===bound)
  }
  return out
 }
 function readABR(u,name){
  const v=asView(u),ver=v.getUint16(0),sub=v.getUint16(2),tips=[]
  let missed=0,total=0
  function sample(bytes,offset,spacing,title){
   try{
    const s=asView(bytes),w=s.getInt32(offset+12)-s.getInt32(offset+4),h=s.getInt32(offset+8)-s.getInt32(offset)
    const bits=s.getUint16(offset+16),packing=s.getUint8(offset+18)
    dims(w,h);need(bits===8&&(packing===0||packing===1))
    total+=w*h;need(total<=64*1024*1024)
    const raw=bytes.subarray(offset+19)
    const mask=packing?unpack(raw,w,h):raw.subarray(0,w*h)
    tips.push(tip(title||name+' '+(tips.length+1),normalize(mask,w,h),spacing))
   }catch{missed++}
  }
  let pos=4
  if(ver===1||ver===2){
   for(let i=0;i<sub&&tips.length<maxBatch;i++){
    const kind=v.getUint16(pos),size=v.getUint32(pos+2)
    pos+=6;need(pos+size<=u.length)
    if(kind===2){
     const s=asView(u.subarray(pos,pos+size))
     let offset=6,title
     if(ver===2){
      const len=s.getUint32(6);need(len<=4096&&10+2*len<=size)
      offset=10+2*len
      title=new TextDecoder('utf-16be').decode(u.subarray(pos+10,pos+offset)).split('\0')[0]
     }
     sample(u.subarray(pos,pos+size),offset+9,s.getUint16(4),title)
    }else missed++
    pos+=size
   }
  }else if([6,7,10].includes(ver)&&[1,2].includes(sub)){
   let blocks=0
   while(pos+12<=u.length&&tips.length<maxBatch&&blocks++<1024){
    need(v.getUint32(pos)===0x3842494d)
    const id=v.getUint32(pos+4),size=v.getUint32(pos+8),end=pos+12+size
    need(end<=u.length);pos+=12
    if(id===0x73616d70){
     let seen=0
     while(pos+4<=end&&tips.length<maxBatch&&seen++<512){
      const n=v.getUint32(pos);pos+=4
      need(n&&pos+n<=end)
      sample(u.subarray(pos,pos+n),sub===1?47:301,18)
      pos+=Math.ceil(n/4)*4
     }
     break
    }
    pos=end
    while(pos%4&&pos<u.length&&u[pos]===0)pos++
   }
  }
  if(!tips.length)fail('지원하는 8비트 ABR 붓끝이 없어요. 붓을 한 번 찍은 PNG도 사용할 수 있어요.')
  return {tips,missed}
 }
 const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1
  return n>>>0
 })
 function crc32(bytes){
  let n=0xffffffff
  for(const b of bytes)n=(n>>>8)^crcTable[(n^b)&255]
  return (n^0xffffffff)>>>0
 }
 async function inflate(bytes,length){
  if(typeof DecompressionStream==='undefined')fail('압축 해제를 지원하지 않는 브라우저예요. PNG로 가져와 주세요.')
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const out=new Uint8Array(length);let n=0
  try{
   for(;;){
    const {value,done}=await reader.read()
    if(done)break
    need(n+value.length<=out.length);out.set(value,n);n+=value.length
   }
   need(n===length);return out
  }finally{await reader.cancel().catch(()=>{})}
 }
 // Read only Shape.png entries. Never unpack an archive to disk.
 async function readProcreate(bytes,name,decode){
  const v=asView(bytes),u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true)
  let end=bytes.length-22
  while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--
  need(end>=0&&u32(end)===0x06054b50&&u16(end+4)===0&&u16(end+6)===0)
  const entries=u16(end+10),tips=[]
  let pos=u32(end+16),total=0,missed=0,scanned=0,error
  need(entries<=4096&&pos+u32(end+12)<=end)
  for(let j=0;j<entries&&tips.length<maxBatch;j++){
   need(u32(pos)===0x02014b50)
   const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),size=u32(pos+24)
   const len=u16(pos+28),start=u32(pos+42),after=pos+46+len+u16(pos+30)+u16(pos+32)
   need(after<=end)
   const path=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+len))
   pos=after
   if(!/(^|\/)Shape\.png$/i.test(path)||path.startsWith('__MACOSX/'))continue
   if(++scanned>64)break
   try{
    need(!(flags&1)&&[0,8].includes(method)&&u32(start)===0x04034b50&&u16(start+8)===method)
    const body=start+30+u16(start+26)+u16(start+28)
    need(body+packed<=u32(end+16)&&size>0&&size<=20*1024*1024)
    total+=size;need(total<=64*1024*1024)
    const raw=bytes.subarray(body,body+packed)
    const pngData=method===0?raw:await inflate(raw,size)
    need(pngData.length===size&&crc32(pngData)===crc)
    tips.push(await decode(pngData,name+(path.includes('/')?' '+(tips.length+1):''),true))
   }catch(err){missed++;error=err}
  }
  if(!tips.length)throw error||Error('이 파일에는 별도의 Shape.png가 없어요. 붓을 한 번 찍은 PNG를 사용해 주세요.')
  return {tips,missed}
 }
 async function read(file,decode=png){
  if(!file.size||file.size>byteLimit)fail('48MB 이하의 붓 파일을 골라 주세요.')
  const bytes=new Uint8Array(await file.arrayBuffer()),name=label(file.name.replace(/\.[^.]*$/,'')),ext=file.name.split('.').pop().toLowerCase()
  switch(ext){
   case 'png':return {tips:[await decode(bytes,name)],missed:0}
   case 'gbr':return {tips:[readGBR(bytes,name)],missed:0}
   case 'abr':return readABR(bytes,name)
   case 'brush':case 'brushset':return readProcreate(bytes,name,decode)
   default:fail('BRUSH · BRUSHSET · ABR · GBR · PNG 중 하나를 골라 주세요.')
  }
 }
 return {edge,read,writeGBR,valid,tip,label,normalize,pixelsToMask,dec,enc,crc32,maxBatch}
})()
