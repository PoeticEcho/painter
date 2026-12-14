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

;
'use strict'
// Binary envelopes for v10. Each frame has an exact decoded length and a CRC.
// Per-frame limits let us read a large file without a single enormous JSON string.
const StudioFiles=(()=>{
 const MB=1048576, maxOps=600000, maxPlain=144*MB, maxFile=148*MB, maxBox=240*MB
 const project='IMPST05\n',box='IMPBOX1\n'
 const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true})
 const check=(ok,message='파일 내용이 손상되었거나 형식이 달라요.')=>{if(!ok)throw Error(message)}
 const size=b=>b.size??b.byteLength
 const bytes=async b=>new Uint8Array(await b.arrayBuffer())
 const tag=async b=>decoder.decode(await bytes(b.slice(0,8)))
 // Every field in a stroke is stored exactly. Shared colour, tool, seed, layer
 // and brush parameters are stored once when constant, including mirrored pens.
 function pack(group){
  const first=group[0],keys=Object.keys(first)
  if(group.length<3||keys.length>32||keys.some(k=>k.length>24||!/^[a-zA-Z][a-zA-Z0-9]*$/.test(k)))return [0,group]
  const fixed={},vary=[]
  for(const k of keys){
   const v=first[k]
   if(group.every(p=>p[k]===v||(k==='color'&&v&&p[k]&&p[k].every((c,i)=>c===v[i]))))fixed[k]=v
   else vary.push(k)
  }
  if(group.some(p=>Object.keys(p).length!==keys.length||keys.some(k=>!Object.hasOwn(p,k)||p[k]===undefined)))return [0,group]
  return [1,fixed,vary,group.map(p=>vary.map(k=>p[k]))]
 }
 function unpack(v,remaining){
  check(Array.isArray(v)&&[0,1].includes(v[0]))
  const list=v[0]?v[3]:v[1]
  check(Array.isArray(list)&&list.length>0&&list.length<=remaining)
  if(!v[0])return list
  const [,fixed,keys]=v
  check(fixed&&typeof fixed==='object'&&!Array.isArray(fixed)&&Object.keys(fixed).length<=32)
  check(Array.isArray(keys)&&keys.length<=32&&keys.every(k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9]*$/.test(k)&&k.length<24))
  return list.map(row=>{
   check(Array.isArray(row)&&row.length===keys.length)
   const op={...fixed}
   for(let j=0;j<keys.length;j++)op[keys[j]]=row[j]
   return op
  })
 }
 async function frame(value,limit){
  const data=encoder.encode(JSON.stringify(value))
  check(data.length<=limit,'한 묶음이 너무 커요. 사본으로 나누어 주세요.')
  let body=data
  if(data.length>=1024&&typeof CompressionStream==='function'){
   try{
    const gz=await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
    if(gz.size<data.length)body=gz
   }catch{ /* the plain frame uses the same integrity check */ }
  }
  const header=new DataView(new ArrayBuffer(12))
  header.setUint32(0,size(body));header.setUint32(4,data.length);header.setUint32(8,BrushIO.crc32(data))
  return {part:new Blob([header.buffer,body]),plain:data.length}
 }
 function reader(file,budget){
  let offset=8
  function take(n){
   check(Number.isSafeInteger(n)&&n>0&&offset+n<=file.size)
   const piece=file.slice(offset,offset+n);offset+=n;return piece
  }
  async function read(cap){
   const header=new DataView(await take(12).arrayBuffer())
   const stored=header.getUint32(0),n=header.getUint32(4)
   check(stored>0&&stored<=n&&n<=cap&&n<=budget)
   budget-=n
   const part=take(stored)
   let data
   if(stored===n)data=await bytes(part)
   else{
    check(typeof DecompressionStream==='function','압축 파일을 열려면 브라우저를 업데이트해 주세요.')
    const stream=part.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
    data=new Uint8Array(n)
    let at=0
    try{
     for(;;){
      const {value,done}=await stream.read()
      if(done)break
      check(at+value.length<=n)
      data.set(value,at);at+=value.length
     }
    }finally{await stream.cancel().catch(()=>{})}
    check(at===n)
   }
   check(header.getUint32(8)===BrushIO.crc32(data))
   return JSON.parse(decoder.decode(data))
  }
  return {read,take,done:()=>offset===file.size}
 }
 async function encode(obj,progress=()=>{}){
  checkProject(obj)
  const {actions,desk:{future,...desk},doc,version}=obj
  const parts=[project]
  let total=0,count=0
  async function append(value,limit){
   const f=await frame(value,limit);parts.push(f.part);total+=f.plain
   check(total<=maxPlain,'작품이 너무 커요. 새 종이에 이어 그려 주세요.')
  }
  await append({doc,desk,version,done:actions.length,redo:future.length},52*MB)
  let rows=[],weight=0
  for(const stack of [actions,future])for(const group of stack){
   // Split even a continuous long gesture without changing undo boundaries.
   for(let i=0;i<group.length;i+=4096){
    const slice=group.slice(i,i+4096)
    rows.push([i>0,pack(slice)])
    weight+=slice.length;count+=slice.length
    if(weight>=4096){await append(rows,16*MB);rows=[];weight=0;progress(count)}
   }
  }
  if(rows.length)await append(rows,16*MB)
  const file=new Blob(parts,{type:'application/octet-stream'})
  check(file.size<=maxFile)
  return file
 }
 async function decode(file){
  check(file.size>0&&file.size<=maxFile,'작품 파일 크기를 확인해 주세요.')
  if((await bytes(file.slice(0,1)))[0]!==73){
   check(file.size<=64*MB,'이전 형식의 파일이 너무 커요.')
   return checkProject(JSON.parse(await file.text()))
  }
  check(await tag(file)===project,'작품 파일을 골라 주세요.')
  const r=reader(file,maxPlain)
  const {doc,version,desk,done,redo}=await r.read(52*MB)
  check([done,redo].every(n=>Number.isSafeInteger(n)&&n>=0)&&done+redo<=maxOps)
  const lists=[]
  let remaining=maxOps,frames=0
  while(!r.done()){
   check(++frames<=256)
   const items=await r.read(16*MB)
   check(Array.isArray(items)&&items.length>0&&items.length<=8192)
   for(const [more,row] of items){
    const seq=unpack(row,remaining)
    remaining-=seq.length
    if(more){check(lists.length&&seq.length<=4096);lists.at(-1).push(...seq)}
    else lists.push(seq)
   }
  }
  check(lists.length===done+redo)
  return checkProject({format:'Impasto',version,doc,actions:lists.slice(0,done),desk:{...desk,future:lists.slice(done)}})
 }
 async function bundle(entries,tips,colors,volume=1){
  const index=entries.map(({file,title,src})=>({title,src,n:file.size}))
  const meta=await frame({index,tips,colors,volume},20*MB)
  const b=new Blob([box,meta.part,...entries.map(e=>e.file)],{type:'application/octet-stream'})
  check(b.size<=maxBox,'이 묶음은 너무 커요. 그림을 나눠 담아 주세요.')
  return b
 }
 async function inspect(b,progress=()=>{},verify){
  check(b.size<=maxBox&&await tag(b)===box,'Impasto 전체 백업 파일을 선택해 주세요.')
  const r=reader(b,20*MB),{index,tips,colors,volume}=await r.read(20*MB)
  check(Array.isArray(index)&&index.length<=120&&Number.isSafeInteger(volume)&&volume>0)
  check(Array.isArray(tips)&&tips.length<=48&&tips.every(BrushIO.valid))
  check(Array.isArray(colors)&&colors.length<=12&&colors.every(c=>/^#[a-f0-9]{6}$/i.test(c)))
  const entries=[]
  for(const item of index){
   progress(entries.length+1,index.length)
   const file=r.take(item.n),obj=await decode(file)
   check(item.title===obj.doc.title&&typeof item.src==='string'&&item.src.length<300000&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(item.src))
   embeddedImage(item.src,true)
   if(verify)await verify(obj)
   // Only a Blob and a small thumbnail survive each iteration.
   entries.push({file,title:obj.doc.title,src:item.src})
  }
  check(r.done())
  return {entries,tips,colors,volume}
 }
 return {maxOps,maxFile,maxBox,encode,decode,pack,unpack,bundle,inspect,tag,box,check}
})()

;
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
  view.bands(p.from||p,p,p.r*extent+5,patch)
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
 return {begin,capture,commit,revert,clear,stop:()=>{current=null},bytes:()=>held}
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

;
'use strict'
// One object store, compatible with the v1 database. A commit atomically swaps
// the small header and only the changed tail of the immutable stroke list.
const Journal=(()=>{
 // The draft is replaced atomically with 'last'. Album snapshots keep their
 // own keys, so editing or discarding a reopened drawing cannot corrupt them.
 const draftSlot='@draft'
 let legacy=null
 let cached=null,owner,locked=false,queued=false,running=null,lastTime=0,reason='',stats=null
 const copy=v=>typeof structuredClone==='function'?structuredClone(v):JSON.parse(JSON.stringify(v))
 const range=uid=>IDBKeyRange.bound('ink:'+uid+':','ink:'+uid+':\uffff')
 const assetKey=uid=>'asset:'+uid
 const partKey=(uid,i)=>'ink:'+uid+':'+String(i).padStart(8,'0')
 const read=k=>transaction(false,s=>s.get(k))
 const count=lists=>lists.reduce((n,s)=>n+s.length,0)
 const info=()=>({lastTime,reason,locked,stats,pending:!!running||queued})
 function reset(){
  legacy=null;owner=undefined;cached=null;locked=false;queued=false;reason='';lastTime=0;stats=null
 }
 function warn(e){
  reason=locked?'다른 창에서도 그림을 열었어요. 이 창의 작품을 파일로 저장해 주세요.':
   e?.name==='QuotaExceededError'?'기기 공간이 부족해요. 파일로 저장한 뒤 여유 공간을 확보해 주세요.':
   '자동 저장을 확인하지 못했어요. 작품 파일을 따로 저장해 주세요.'
  storageStatus(true,reason)
 }
 async function loadLast(){
  reset()
  const record=await transaction(false,s=>{
   const o=s.get('journal-revision')
   o.onsuccess=()=>{owner=o.result}
   return s.get('last')
  })
  lastTime=record?.savedAt||0
  const work=await expand(record)
  // Before v14.2, 'last' could own blocks not referenced by an album tile.
  // Free just those unshared blocks on the next successful commit.
  if(record?.journal===10&&!record.draft&&record.doc?.uid&&
     !await read('piece:'+record.doc.uid))legacy=record.doc.uid
  return work
 }
 async function expand(r){
  if(r?.portable){
   const data=await StudioFiles.decode(r.portable)
   data.doc.uid=r.uid
   return data
  }
  if(r?.journal!==10)return r
  const uid=r.draft?draftSlot:r.doc.uid
  let asset,revision
  const chunks=await transaction(false,s=>{
   if(r.draft){
    const ref=s.get('journal-revision')
    ref.onsuccess=()=>{revision=ref.result}
   }
   const request=s.get(assetKey(uid))
   request.onsuccess=()=>{asset=request.result}
   return s.getAll(range(uid))
  })
  if(r.draft&&revision!==owner)throw Error('stale draft')
  if(!asset||chunks.length!==r.blocks)throw Error('incomplete')
  const lists=[]
  for(const c of chunks){
   const seq=JSON.parse(c)
   if(!Array.isArray(seq)||!seq.length)throw Error('empty block')
   for(const row of seq)lists.push(StudioFiles.unpack(row,Number.MAX_SAFE_INTEGER))
  }
  if(lists.length!==r.groups||count(lists)!==r.ops||r.cursor>lists.length)throw Error('incomplete')
  return {doc:{...r.doc,...asset},desk:{...r.desk,future:lists.slice(r.cursor).reverse()},actions:lists.slice(0,r.cursor)}
 }
 async function open(uid){
  const r=await read('piece:'+uid)
  if(!r)throw Error('missing piece')
  return expand(r)
 }
 function begin(){
  cached=null;stats=null
 }
 function build(archive){
  const uid=doc.uid,slot=archive?uid:draftSlot
  const prior=cached?.uid===uid&&cached.slot===slot?cached:null
  const groups=future.length?historyList.concat(future.slice().reverse()):historyList
  const {src,tips,...drawing}=doc
  const {future:unused,...desk}=deskState()
  const blocks=[],values=[]
  let index=0,ops=0,bytes=0
  // Reusing an earlier whole block is safe only when its immutable groups match.
  for(const block of prior?.blocks||[]){
   if(block.list.length+index>groups.length||!block.list.every((g,i)=>g===groups[index+i]))break
   if(block.ops<1024&&index+block.list.length<groups.length)break
   index+=block.list.length;ops+=block.ops;bytes+=block.bytes;blocks.push(block)
  }
  while(index<groups.length){
   const head=index
   let n=0
   do{n+=groups[index++].length}while(index<groups.length&&n<1024)
   const list=groups.slice(head,index)
   const value=JSON.stringify(list.map(StudioFiles.pack))
   values.push([partKey(slot,blocks.length),value])
   const length=new Blob([value]).size
   blocks.push({list,bytes:length,ops:n});ops+=n;bytes+=length
  }
  const dirty=!prior||prior.src!==src||prior.tipCount!==(tips?.length||0)||prior.tips!==tips
  let assetBytes=prior?.assetBytes
  if(dirty){
   const asset=tips?{src,tips}:{src}
   values.push([assetKey(slot),asset])
   assetBytes=src.length+JSON.stringify(tips||[]).length
  }
  const meta={journal:10,draft:!archive,doc:drawing,desk,blocks:blocks.length,groups:groups.length,ops,cursor:historyList.length,savedAt:Date.now()}
  meta.bytes=bytes+assetBytes+new Blob([JSON.stringify(meta)]).size
  return {meta,values,old:prior?.blocks.length,state:{uid,slot,blocks,src,tips,tipCount:tips?.length||0,assetBytes}}
 }
 function guarded(write){
  return new Promise((resolve,reject)=>{
   if(locked||!db)return reject(Error('unavailable'))
   const tx=db.transaction('work','readwrite'),s=tx.objectStore('work'),next=newID()
   tx.onabort=()=>reject(tx.error||Error('aborted'))
   tx.oncomplete=()=>{owner=next;resolve()}
   const request=s.get('journal-revision')
   request.onsuccess=()=>{
    if(request.result!==owner){locked=true;tx.abort();return}
    try{write(s);s.put(next,'journal-revision')}
    catch(e){tx.abort();reject(e)}
   }
  })
 }
 async function store(archive=false){
  const {meta,values,old,state}=build(archive),{uid,slot}=state
  // Snapshot mutable parts now, before IndexedDB returns the revision.
  const header=copy(meta),tile=archive?thumbnail():null
  if(values.length&&typeof values.at(-1)[1]==='object')values.at(-1)[1]=copy(values.at(-1)[1])
  await guarded(s=>{
   if(legacy&&legacy!==slot){s.delete(range(legacy));s.delete(assetKey(legacy))}
   if(archive){s.delete(range(draftSlot));s.delete(assetKey(draftSlot))}
   if(old===undefined)s.delete(range(slot))
   else for(let i=meta.blocks;i<old;i++)s.delete(partKey(slot,i))
   for(const [key,value] of values)s.put(value,key)
   s.put(header,'last')
   if(tile){
    s.put(header,'piece:'+uid)
    s.put({...tile,bytes:meta.bytes},'thumb:'+uid)
   }
  })
  legacy=null
  if(doc.uid===uid){
   const prev=stats?.ops||0
   cached=state;lastTime=meta.savedAt;stats={ops:meta.ops,bytes:meta.bytes}
   reason='';if(unsaved)storageStatus(false)
   if(meta.ops>=480000&&prev<480000)note('긴 그림이에요. 저장에서 작품 파일을 남기고 새 종이로 이어가세요.',5200)
  }
 }
 function saveNow(){
  if(!db||!doc||locked){if(locked)warn();return}
  queued=true
  if(running)return running
  running=(async()=>{
   do{
    queued=false
    try{await store()}catch(e){warn(e)}
   }while(queued&&!locked)
   running=null
  })()
  return running
 }
 async function flush(){while(running)await running}
 async function archive(){
  await flush()
  try{await store(true)}catch(e){warn(e);throw e}
 }
 async function preferences(write){
  await flush()
  try{await guarded(write)}catch(e){if(locked)warn(e);throw e}
 }
 async function remove(uid){
  if(uid===doc.uid)throw Error('active')
  await flush()
  return guarded(s=>{
   s.delete('thumb:'+uid);s.delete('piece:'+uid)
   s.delete(assetKey(uid));s.delete(range(uid))
  })
 }
 const tiles=()=>transaction(false,s=>s.getAll(IDBKeyRange.bound('thumb:','thumb:\uffff')))
 return {info,begin,preferences,saveNow,loadLast,open,archive,remove,tiles,flush,guarded,expand}
})()

;
// Colour and pigment elevation are stored separately. The display is lit only in dirty regions.
const clamp=(n,l=0,h=1)=>Math.min(h,Math.max(l,n)),tau=Math.PI*2;
function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
const hex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16))
const pastels=['#ff9a8b','#ffcf64','#9bd5ce','#98b8ec','#c2a5dc','#fff1cc'].map(hex);
class Paint {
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
 stroke(x,y,a,len,r,c,thick,rand,kind=0,opacity=1){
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
    let g=brush?Math.sin(s*r*1.8+phase+f*2):Math.sin(21*s+phase+3*f);
    let grain=(((px*73856093)^(py*19349663))&255)/255-.5,amount=clamp(edge*r*.8)*opacity;
    let lip=Math.max(0,1-Math.abs(edge-.125)*7);
    let ridge=Math.max(0,1-Math.abs(s-.25*Math.sin(phase+f*4))*5);
    let profile=drop?Math.sqrt(h*edge):(.26+.34*edge+.35*lip*lip+.16*ridge+.19*tilt*s+.025*g+.01*grain)*(.25+.75*h)+(knife?.45*Math.pow(f,7):0);
    if(brush){amount*=.72+.19*g+.08*grain;profile*=.55+.29*g+.13*grain}
    let shade=1+tilt*s*.16+.028*g+.035*grain;
    for(let j=0;j<3;j++)this.rgb[idx+j]+=(c[j]*shade-this.rgb[idx+j])*amount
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
    rgb.set(base.subarray(4*f,4*t),4*f);z.set(bz.subarray(f,t),f)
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
 impact(p,growth=1,preview){
  // A replay may span several strokes. Any intervening edit invalidates
  // the previous disk, even if the next eraser has the same radius.
  if(preview&&(p.tool!==4||p.clear||p.edit||p.letter))preview.previous=null
  if(p.edit){Atelier.apply(this,p);return}
  if(p.letter){Lettering.apply(this,p.letter);return}
  if(p.tool===6){this.surface(p.layer).fill(p,this);return}
  if(!this.transparent&&typeof RecentPaint!=='undefined')RecentPaint.capture(this,p)
  if(p.layer&&!this.transparent)return this.surface(p.layer).impact(p,growth,preview)
  if(p.tip!==undefined){Tips.dab(this,p);return}
  if(p.clear){this.resetSheet();return}
  if(p.shape){this.shape(p);return}
  if(p.stamp){this.stamp(p);return}
  let {x,y,r,a,tool,power,vis,splash,seed,color}=p,rand=rng(seed);
  let R=r*growth,H=(.5+vis*1.6)*(2+power*6)*Math.min(1,r/29),spread=(1.2-vis*.63)*splash;
  if(tool===5){
   const from=p.from||p,dx=x-from.x,dy=y-from.y,c=color||this.sample(x,y)
   const prism=p.prism
   const pencil=p.nib==='pencil',wet=p.nib==='water',fluor=p.nib==='highlight'
   if(wet)this.flat=false
   const narrow=fluor?2.2:p.nib==='marker'?3:1
   // Project the segment and each pixel into the tilted nib's coordinates.
   const du=narrow===1?dx:.6*dx-.8*dy,dv=narrow===1?dy:(.8*dx+.6*dy)*narrow
   const len=du*du+dv*dv,inv=1/(Math.sqrt(len)||1)
   if(fluor||p.ribbon){
    this.cover??=new Uint8Array(this.w*this.h)
    if(p.begin)this.cover.fill(0)
   }
   const left=Math.max(0,Math.floor(Math.min(x,from.x)-r-1)),right=Math.min(this.w,Math.ceil(Math.max(x,from.x)+r+1)),top=Math.max(0,Math.floor(Math.min(y,from.y)-r-1)),bottom=Math.min(this.h,Math.ceil(Math.max(y,from.y)+r+1))
   // A tilted nib is contained in a circle of radius r. Clip the scan
   // to the segment that can touch each row, including antialiasing.
   const band=r+1,clip=Math.min(Math.abs(dx),Math.abs(dy))>Math.max(40,band*2)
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
     const t=len?clamp((u*du+v*dv)/len):0,d=Math.sqrt((u-du*t)**2+(v-dv*t)**2)
     let alpha=clamp(r+.5-d),height=0
     if(!alpha)continue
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
      alpha*=clamp(.42+.38*power+.68*tooth-.38*(d/r)**2)
     }else if(wet){
      const across=(v*du-u*dv)*inv
      const hair=.55+.24*Math.sin(across*1.65)+.19*Math.cos(across*2.7)
      alpha*=clamp(.52+.44*power+.39*hair-1.7*Math.max(0,d/r-.76))
      height=(.25+power)*(.26+hair)*clamp((r-d)/3)
     }else if(narrow!==1)alpha*=.89
     for(let m=0;m<3;m++)this.rgb[k*4+m]+=(c[m]+(255-c[m])*sheen-this.rgb[k*4+m])*alpha
     this.rgb[k*4+3]+=(255-this.rgb[k*4+3])*alpha
     this.z[k]+=(height-this.z[k])*alpha
    }
   }return
  }
  if(tool===4)return this.erase(p,R,preview)
  let main=color||this.sample(x,y)
  let pigment=(u,v)=>{
   let local=color||this.sample(u,v),tone=.87+.25*rand()
   return local.map((n,i)=>(n*.66+main[i]*.34)*tone)
  }
  if(tool===0){
   let n=6+Math.floor(6*power),phi=rand()*tau
   for(let i=0;i<n;i++){
    let dir=phi+tau*(i+rand()*.73)/n,dist=R*(.53+rand()*.45+spread*rand()**2*2.25)
    let u=Math.cos(dir),v=Math.sin(dir)
    this.stroke(x-R*u*.13,y-R*v*.13,dir,dist,R*(.12+rand()*.28),pigment(x+u*r*.53,y+v*r*.53),H*(.45+rand()*.65),rand,rand()<.4?1:0)
   }
   this.stroke(x-R*.68*Math.cos(a),y-R*.68*Math.sin(a),a,R*1.38,R*.69,main,H*.76,rand)
  }else if(tool===3){
   for(let i=0;i<95;i++){
    let angle=rand()*tau,d=Math.sqrt(rand())*R,xx=x+Math.cos(angle)*d,yy=y+Math.sin(angle)*d,w=(.025+rand()*.13)*R
    this.stroke(xx-w,yy,0,w*2,w*.87,pigment(xx,yy),H*(.21+rand()*.42),rand,3,.85)
   }
  }else{
   let u=Math.cos(a),v=Math.sin(a);
   this.stroke(x-u*R*.88,y-v*R*.88,a,2*R,R*(tool===1?.46:.57),main,H,rand,tool)
  }
  let count=spread*(tool===0?50:tool===3?28:12)*(power+.3)
  for(let i=0;i<count;i++){
   let dir=tool===1||tool===2?a+(rand()-.5)*1.7:tau*rand(),d=R*(.65+spread*(.4+rand()*2.1)),s=R*(.014+rand()**3*.066);
   let xx=x+Math.cos(dir)*d,yy=y+Math.sin(dir)*d;
   this.stroke(xx,yy,dir,s*(2+rand()**3*6),s,pigment(xx,yy),Math.min(s*1.3,H*.6),rand,3)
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
   for(let row=0;row<h;row++){
    const i=((y+row)*W+x)*4
    out.set(rgb.subarray(i,i+w*4),row*w*4)
   }
   for(let i=3;i<out.length;i+=4)out[i]=255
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

;
'use strict'
// Procedural mono foley. Material presets control spectral tilt, contact
// irregularity and a soft, unpitched tap. Nothing is recorded or fetched.
const StudioAudio=(()=>{
 const rate=24000,pi=Math.PI,unit=x=>Math.min(1,Math.max(0,x))
 const depthOf=size=>Math.sqrt(unit(size<=280?size/350:.8+(size-280)/2600))
 const basics=['hammer','knife','brush','sponge','eraser','pen','bucket']
 // label, texture description, low and high cutoff, grain, tap ms,
 // per-material trim, optional short damped body resonance (Hz)
 const materials={
  pencil:['연필','종이 위 흑연',630,2940,12,98,.81],
  felt:['사인펜','부드러운 펠트',340,1740,5,106,.88],
  highlight:['형광펜','넓은 펜촉',260,1320,3,131,.85],
  marker:['마커','도톰한 펜촉',225,1140,8,108,.94],
  water:['물감붓','젖은 붓털',108,810,11,168,1],
  custom:['내 붓','고운 붓결',215,1440,10,135,.9],
  eraser:['지우개','말랑한 고무',150,860,9,114,.88],
  bucket:['페인트통','물감이 차오르는 소리',90,700,13,233,.94,178],
  stamp:['도장','고무 도장',195,1160,7,106,.86,194],
  shape:['도형','종이에 닿는 펜촉',375,1640,7,89,.8,256],
  hammer:['망치','나무와 물감',100,1080,9,170,.95,135],
  knife:['나이프','물감을 미는 날',420,2080,13,157,.82],
  brush:['평붓','넓게 쓸리는 붓털',120,1020,12,190,.98],
  sponge:['스펀지','젖은 스펀지',105,885,17,182,.96,156],
  mirror:['거울 펜','겹친 종이',345,1650,8,110,.81],
  petals:['꽃무늬 펜','꽃잎이 스치는 소리',210,1490,9,129,.81],
  mandala:['만다라','고운 색연필',395,1950,6,115,.77],
  starshower:['스타샤워','가벼운 별가루',510,2060,11,162,.74],
  rainbow:['무지개 펜','부드러운 파스텔',275,1610,6,140,.8],
  starlight:['별빛 펜','고운 모래알',525,2190,14,143,.74],
  bubbles:['거품 펜','거품이 흩어지는 소리',100,915,16,159,.87,223],
  garland:['꽃길 펜','작은 잎사귀',310,1780,12,132,.77],
  stream:['리본 펜','매끈한 천',170,1220,4,153,.87],
  confetti:['색종이 펜','종잇조각',500,2350,17,111,.74],
  snow:['눈꽃 펜','포근한 눈',155,970,5,179,.79]
 }
 const info=id=>materials[id]||materials.felt
 function voice(tool,mode='',nib='pen'){
  if(tool!==5)return basics[tool]
  if(mode.startsWith('stamp:'))return 'stamp'
  if(['line','oval','box','triangle'].includes(mode))return 'shape'
  return Object.hasOwn(materials,mode)?mode:nib
 }
 function noise(id,length,variant,density=1){
  const [,,low,high,grain]=info(id)
  let seed=variant*317+7133
  for(const c of id)seed=Math.imul(seed,31)+c.charCodeAt(0)
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1)
  const a=1-Math.exp(-2*pi*low/rate),b=1-Math.exp(-2*pi*high*density/rate)
  const out=new Float32Array(length)
  let lo=0,hi=0,soft=0,dust=0
  for(let i=0;i<length;i++){
   const white=rand()
   lo+=a*(white-lo);hi+=b*(white-hi)
   soft+=b*(hi-lo-soft)
   dust+=.003*(rand()-dust)
   out[i]=soft*Math.max(.34,1+grain*dust*.6)
  }
  return out
 }
 function balance(out,target,ceiling){
  let peak=0,energy=0
  for(const v of out){peak=Math.max(peak,Math.abs(v));energy+=v*v}
  const factor=Math.min(ceiling/(peak||1),target/Math.sqrt(energy/out.length||1))
  for(let i=0;i<out.length;i++)out[i]*=factor
  return out
 }
 function texture(id){
  const n=rate*2,overlap=rate/20,s=noise(id,n+overlap,4)
  // Equal-power overlap avoids a pulse or a silence at the loop seam.
  for(let i=0;i<overlap;i++){
   const a=i/overlap*pi/2
   s[i]=Math.sin(a)*s[i]+Math.cos(a)*s[n+i]
  }
  return balance(s.subarray(0,n),.115,.56)
 }
 function render(id,impact=2,variant=0){
  const [,,,,,ms,,body]=info(id)
  const n=Math.round(ms*rate/1000*(.96+.035*(variant%3)))
  const out=noise(id,n,variant,.92+impact*.045)
  const wet=['sponge','bucket','bubbles','water','brush'].includes(id)
  for(let i=0;i<n;i++){
   const u=i/n,t=i/rate
   const env=Math.sin(pi/2*Math.min(1,t/(body?.005:.012)))**2*(1-u)**2
   const ripple=wet?.78+.22*Math.cos(u*17+variant):1
   const tap=body?Math.sin(2*pi*t*body*(1+.016*variant-.06*u))*.29*Math.exp(-u*6):0
   out[i]=(out[i]*ripple+tap)*env*Math.min(1,(n-1-i)/60)
  }
  return balance(out,.084,.47)
 }
 function profile(id,{size=80,power=.5,vis=0,splash=0,speed=0,drag=false,volume=50}={}){
  const depth=depthOf(size||80),force=unit(power)
  const level=unit(volume/100)*(.52+.48*force)*(.92+.08*depth)*info(id)[6]
  return {rate:(1.11-.27*depth)*(1-.09*unit(vis))*(1+.045*force+.07*unit(speed)),
   gain:level*(drag?.46:.77),impact:Math.round(force*3),wet:unit(splash)*level*.095}
 }
 function motion(id,{size=80,power=.5,speed=.4,vis=0}={},volume=52){
  const depth=depthOf(size),v=unit(speed)
  return {rate:1.01+.18*v-.2*depth-.065*unit(vis),
   gain:(.073+.113*v)*(.61+.39*unit(power))*(.91+.09*depth)*info(id)[6]*volume/52}
 }
 // Match the in-app listen button and the downloadable demo. One tap,
 // then a short, steady drag for tools that can move across the paper.
 function example(id){
  const out=new Float32Array(rate*.8)
  const opts={size:68,power:.53,speed:.64,volume:52}
  const p=profile(id,opts),tap=render(id,p.impact,1)
  for(let i=0;i*p.rate<tap.length;i++)out[i]=tap[Math.floor(i*p.rate)]*p.gain
  if(id!=='bucket'&&id!=='shape'){
   const m=motion(id,opts),src=texture(id)
   for(let i=0,n=.5*rate;i<n;i++){
    const j=Math.floor(i*m.rate)
    out[i+rate*.24]=src[j]*m.gain*Math.min(1,i/1600,(n-1-i)/2600)
   }
  }
  return out
 }
 function create(host){
  const storageKey='impasto-audio-v1'
  let enabled=true,level=55,volumes={},ctx,master,pending=null,seq=0,epoch=0
  let previewTimer
  const cache=new Map(),playing=new Set()
  try{
   const saved=JSON.parse(host.localStorage.getItem(storageKey))
   if(saved){enabled=saved.enabled!==false;if(Number.isFinite(saved.level))level=Math.round(unit(saved.level/100)*100);if(saved.volumes&&typeof saved.volumes==='object'&&!Array.isArray(saved.volumes))volumes=saved.volumes}
  }catch{}
  function remember(){
   try{host.localStorage.setItem(storageKey,JSON.stringify({enabled,volumes,level}))}catch{}
  }
 function volume(id){
  const legacy={mandala:'petals',starshower:'rainbow'}
  const v=volumes[id]??(basics.includes(id)||['mirror','petals','rainbow','stamp','shape'].includes(id)?undefined:volumes[legacy[id]||'pen'])
  return Number.isFinite(v)?Math.round(unit(v/100)*100):52
 }
 function setLevel(v){
  level=Math.round(unit(v/100)*100)
  if(master)master.gain.setTargetAtTime(level/100,ctx.currentTime,.018)
  if(!level)stop()
  remember()
 }
  function unlock(){
   if(!enabled||!level)return
   try{
    const Audio=host.AudioContext||host.webkitAudioContext
    if(!Audio)return
    if(!ctx||ctx.state==='closed'){
     ctx=new Audio();cache.clear()
     master=ctx.createGain();master.gain.value=level/100
     const compressor=ctx.createDynamicsCompressor()
     compressor.threshold.value=-11;compressor.knee.value=6;compressor.ratio.value=8
     compressor.attack.value=.003;compressor.release.value=.09
     master.connect(compressor);compressor.connect(ctx.destination)
    }
    if(ctx.state!=='running'&&!pending){
     pending=Promise.resolve(ctx.resume()).catch(()=>{}).finally(()=>{pending=null})
    }
   }catch{ctx=null;master=null}
  }
  // A touch down may precede browser activation. Retry from the release
  // gesture even when an earlier resume promise is still pending.
  function releaseGesture(){
   if(!enabled||!ctx||ctx.state==='running'||ctx.state==='closed')return
   try{Promise.resolve(ctx.resume()).catch(()=>{})}catch{}
  }
  function fade(item){
   playing.delete(item)
   try{
    const t=ctx.currentTime
    item.amp.gain.cancelScheduledValues?.(t)
    item.amp.gain.setTargetAtTime(0,t,.009)
    item.node.stop(t+.055)
   }catch{}
  }
  // One continuous surface per gesture. Pressure and velocity modulate the
  // same noise source instead of firing a succession of percussive samples.
  let stroke
  function rememberBuffer(key,samples){
  const buffer=ctx.createBuffer(1,samples.length,rate)
  buffer.getChannelData(0).set(samples)
  if(cache.size>=56)cache.delete(cache.keys().next().value)
  cache.set(key,buffer)
 }
 function contact(nib,opts,id){
   const key='surface-'+nib
   if(stroke&&stroke.key!==key)endStroke()
   if(!stroke){
    if(!cache.has(key))rememberBuffer(key,texture(nib))
    const node=ctx.createBufferSource(),amp=ctx.createGain()
    node.buffer=cache.get(key);node.loop=true;amp.gain.value=0
    node.connect(amp);amp.connect(master)
    stroke={node,amp,key};node.onended=()=>{node.disconnect();amp.disconnect()}
    node.start(ctx.currentTime,Math.random())
   }
   const {node,amp}=stroke,t=ctx.currentTime
   const m=motion(nib,opts,volume(id))
   node.playbackRate.setTargetAtTime(m.rate,t,.047)
   amp.gain.cancelScheduledValues(t)
   amp.gain.setTargetAtTime(m.gain,t,.024)
   amp.gain.setTargetAtTime(0,t+.068,.045)
  }
  function endStroke(){
   if(!stroke)return
   fade(stroke);stroke=null
  }
  function stop(){
   endStroke()
   ++epoch;clearTimeout(previewTimer)
   for(const item of playing)fade(item)
  }
  function sample(id,impact,variation){
   const key=id+'-'+impact+'-'+variation
   if(!cache.has(key))rememberBuffer(key,render(id,impact,variation))
   return cache.get(key)
  }
  function schedule(buffer,pitch,gain,when){
   if(!gain)return
   while(playing.size>=3)fade(playing.values().next().value)
   const node=ctx.createBufferSource(),amp=ctx.createGain(),item={node,amp}
   node.buffer=buffer;node.playbackRate.value=pitch;amp.gain.value=gain
   node.connect(amp);amp.connect(master)
   node.onended=()=>{playing.delete(item);node.disconnect();amp.disconnect()}
   playing.add(item);node.start(when)
  }
  let lastTap=-Infinity,previousId=''
  function play(id,opts={}){
   if(!enabled||!level||!volume(id))return false
   unlock()
   if(!ctx||!master)return false
   if(opts.drag){
    if(ctx.state!=='running')return false
    const material=id==='pen'?(opts.nib||'felt'):id
    try{contact(material,opts,id);return true}catch{return false}
   }
   if(opts.audition){
    const t=epoch
    function listen(){
     if(t!==epoch||!enabled||ctx.state!=='running')return
     try{
      const key='example-'+id
      if(!cache.has(key))rememberBuffer(key,example(id))
      schedule(cache.get(key),1,volume(id)/52,ctx.currentTime)
     }catch{}
    }
    if(ctx.state==='running')listen()
    else pending?.then(listen).catch(()=>{})
    return true
   }
   const now=performance.now(),delta=previousId===id?now-lastTap:Infinity
   if(!opts.preview&&delta<78)return false
   if(!opts.preview){lastTap=now;previousId=id}
   const variation=(seq++)%3
   const p=profile(id,{...opts,volume:volume(id)})
   const trim=opts.preview?.52:delta<200?.57:delta<350?.81:1
   const token=epoch
   function emit(){
    if(!enabled||token!==epoch||ctx.state!=='running'||performance.now()-now>200)return
    try{
     schedule(sample(id,p.impact,variation),p.rate,p.gain*trim,ctx.currentTime)
     if(p.wet>.005)schedule(sample('sponge',0,variation),1.03*p.rate,p.wet*trim,ctx.currentTime+.024)
    }catch{}
   }
   if(ctx.state==='running')emit()
   else pending?.then(emit).catch(()=>{})
   return true
  }
  function preview(id,opts){
   if(!enabled||!level||!volume(id))return
   unlock()
   clearTimeout(previewTimer)
   previewTimer=setTimeout(()=>play(id,{...opts,preview:true}),210)
  }
  return {unlock,stop,endStroke,play,preview,volume,releaseGesture,setLevel,
   get level(){return level},
   get enabled(){return enabled},
   setEnabled(value){stop();enabled=!!value;if(enabled&&!level)setLevel(55);remember();if(enabled)unlock()},
   setVolume(id,value){volumes[id]=Math.round(unit(value/100)*100);if(!volumes[id])stop();remember()},
   reset(){stop();volumes={};setLevel(55)}
  }
 }
 return {create,voice,render,profile,rate,basics,materials,texture,motion,example}
})()

;
'use strict'
const nibs={
 pencil:['연필',14,'#e39b38','사각사각, 종이 결이 보여요'],
 felt:['사인펜',20,'#da5577','끝이 동그랗고 또렷해요'],
 highlight:['형광펜',66,'#c3e72d','밑그림이 비쳐요'],
 marker:['마커',44,'#476de1','방향에 따라 굵기가 달라요'],
 water:['물감붓',56,'#27a888','붓결을 따라 물감이 발려요']
}
let activeNib='pencil',family='draw',lastImpact=0
let nibSizes=Object.fromEntries(Object.entries(nibs).map(([id,v])=>[id,v[1]]))
function penName(){return activeNib==='custom'?(doc?.tips?.[selectedTip]?.name||'내 붓'):nibs[activeNib][0]}
function nibArt(id){
 if(id==='custom')id='water'
 const c=nibs[id][2],brush=id==='water',pen=id==='pencil',w=brush?6:pen?8:id==='felt'?9:12
 const tip=brush?'<path fill="#cc8d54" d="M24 38Q16 46 20 54T16 63Q44 60 37 39Z"/><path fill="'+c+'" d="M19 51Q28 55 37 47Q37 61 16 63Q22 57 19 51"/>':
 pen?'<path fill="#ffdfb2" d="M24 43H40L32 63Z"/><path fill="#353342" d="M29 55H35L32 63Z"/>':
 '<path fill="#f6eee1" d="M21 41H43L38 52H26Z"/><path fill="'+c+'" d="'+(id==='felt'?'M28 51V57Q32 67 36 57V51Z':'M25 50V62L39 57V50Z')+'"/>'
 return '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(38 32 32)"><rect x="'+(32-w)+'" y="1" width="'+2*w+'" height="44" rx="4" fill="'+c+'"/><rect x="'+(34-w)+'" y="5" width="4" height="34" rx="2" fill="#ffffff75"/>'+tip+'<path stroke="#ece5d8" stroke-width="3" d="M'+(32-w)+' 10h'+2*w+'"/>'+(brush?'<rect x="24" y="28" width="16" height="14" rx="2" fill="url(#steel)"/>':'')+'</g></svg>'
}
function showFamily(i){
 if(i<4){lastImpact=i;family='impact'}
 if(i===5)family='draw'
 const draw=family==='draw'
 for(let j=0;j<4;j++)$('tool'+j).hidden=draw
 $('tool5').hidden=$('stampTool').hidden=$('wonderTool').hidden=$('pickInk').hidden=!draw
 $('dock').classList.toggle('painting',!draw)
 $('tools').setAttribute('aria-label',draw?'그리기 도구':'물감 놀이 도구')
 for(const id of ['stampTool','wonderTool']){
  $(id).classList.remove('active');$(id).setAttribute('aria-pressed','false')
 }
 $('penMenu').textContent='붓 종류 고르기'
 $('tool5').innerHTML=nibArt(activeNib)+'<span>붓 종류 ⌄</span>'
 $('tool5').title='붓 종류 · '+penName()
 $('writeTab').setAttribute('aria-pressed',draw)
 $('impactTab').setAttribute('aria-pressed',!draw)
 $('penMenu').hidden=i!==5
}
function openBrushes(my=false){
 modal('붓 보관함','<div class="brushRoom"><div class="basicShelf"><h3>기본 붓</h3><div class="nibList">'+Object.entries(nibs).map(([id,[title,,c,desc]])=>
  '<button id="nib-'+id+'" aria-pressed="'+(tool===5&&!magic&&activeNib===id)+'">'+nibArt(id)+'<span>'+title+'<small>'+desc+'</small></span><canvas id="line-'+id+'" width="210" height="92"></canvas></button>'
 ).join('')+'</div></div>'+brushPanel()+'</div>')
 openRack(my===true)
 for(const [id,[title,,c]] of Object.entries(nibs)){
  const view=$('line-'+id),demo=new Paint(view,210,92,new Uint8ClampedArray(210*92*4).fill(255))
  demo.rgb.fill(255)
  let from
  for(let x=21;x<=189;x+=3){
   const y=46-18*Math.sin((x-21)*.052)
   demo.impact({x,y,r:({pencil:5,felt:8,highlight:18,marker:15,water:15})[id],nib:id,tool:5,color:hex(id==='pencil'?'#323747':c),power:.48+.38*Math.sin(x/62),from,begin:!from})
   from={x,y}
  }
  demo.light()
  on('nib-'+id,()=>{
   selectTool(5)
   nibSizes[activeNib]=settings[5][0];activeNib=id;settings[5][0]=nibSizes[id]
   selectTool(5);dialog.close();save();note(title+' · '+settings[5][0]+' px',900)
  })
 }
}
let previousInk
function varyInk(){
 const base=color||sampled
 const rgb=hex(base),avg=rgb.reduce((a,b)=>a+b)/3
 const shift=(avg<35?1:avg>220?-1:Math.random()<.5?-1:1)*(14+Math.random()*13)
 const next='#'+rgb.map(n=>Math.round(clamp(n+shift+Math.random()*24-12,0,255)).toString(16).padStart(2,'0')).join('')
 setColor(next)
 previousInk=base;$('oldInk').hidden=false;$('oldDot').style.background=base
}

// Pens, individual magic pens, the stamp family and each impact tool have
// independent ranges. Shapes use the selected pen's width and range.
const sizeSteps=[120,280,480,800]
const maxWidth=i=>i===6?0:i<4?480:800
const minWidth=i=>i===6?0:i===5?1:8
const sizeKey=()=>tool!==5?'tool'+tool:magic.startsWith('stamp:')?'stamp':
 magic&&Object.hasOwn(specials,magic)?'wonder-'+magic:'nib-'+activeNib
let sizeLimits={}
function sizeLimit(){
 if(tool===6)return 0
 return sizeLimits[sizeKey()]??(tool<4?280:480)
}
function sizeFraction(value,min,max){
 return max===min?0:Math.pow(clamp((value-min)/(max-min)),1/2.4)
}
function sizeFromFraction(frac,min,max){
 return Math.round(min+Math.pow(clamp(frac),2.4)*(max-min))
}

function editSize(){
 if(tool===6||down||sizeDrag)return
 let cap=sizeLimit(),value=settings[tool][0]
 const low=minWidth(tool),steps=sizeSteps.filter(n=>n<=maxWidth(tool))
 modal($('currentTool').textContent+' 크기',`
 <div class="sizeEditor">
  <div class="sizeSteps" role="group" aria-label="현재 크기">
   <button id="oneLess" aria-label="1픽셀 작게">${icon('minus')}</button>
   <label><input id="widthNumber" type="number" inputmode="numeric" aria-label="현재 크기" min="${low}" value="${value}"> px</label>
   <button id="oneMore" aria-label="1픽셀 크게">${icon('plus')}</button>
  </div>
  <input type="range" id="widthRange" min="${low}" aria-label="현재 크기 조절">
  <div class="sizeEnds"><span>${low} px</span><span id="widthEnd"></span></div>
  <h3>최대 크기</h3>
  <div class="sizeCaps" role="group" aria-label="최대 크기">${steps.map(n=>'<button id="cap'+n+'" aria-label="최대 '+n+'픽셀">'+n+'</button>').join('')}</div>
  <p id="sizeGuide"></p>
 </div><button class="primary" id="useSize">적용하기</button>`)
 const number=$('widthNumber'),bar=$('widthRange')
 const sync=(n,typing=false)=>{
  value=clamp(Math.round(n),low,cap)
  bar.max=number.max=cap;bar.value=value
  if(!typing)number.value=value
  $('oneLess').disabled=value<=low;$('oneMore').disabled=value>=cap
  $('widthEnd').textContent=cap+' px'
  $('sizeGuide').textContent=typing&&n!==value?value+' px로 적용돼요.':'오른쪽 막대를 잡고 왼쪽으로 빼서 위아래로 움직이면 조금씩 바뀌어요.'
  bar.style.setProperty('--v',100*(value-low)/(cap-low)+'%')
  for(const step of steps)$('cap'+step).setAttribute('aria-pressed',step===cap)
 }
 for(const n of steps)on('cap'+n,()=>{cap=n;sync(number.value===''?value:+number.value)})
 number.onfocus=()=>number.select()
 number.oninput=()=>sync(+number.value,true)
 number.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('useSize').click()}}
 bar.oninput=()=>sync(+bar.value)
 on('oneLess',()=>sync(value-1));on('oneMore',()=>sync(value+1))
 on('useSize',()=>{
  sizeLimits[sizeKey()]=cap
  $('r0').max=cap
  changeSize(value);updateSize();dialog.close();hint();save()
 })
 sync(value)
}

;
'use strict';
const $=s=>document.getElementById(s),on=(s,f)=>$(s).onclick=f;
let magic='',penSize=14,stampSize=148,picking=false
function setPicking(on){
 picking=on;$('pickInk').classList.toggle('on',on)
 $('pickInk').setAttribute('aria-pressed',on)
}
const fx=StudioAudio.create(window)
const icons={
 hub:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 layers:'M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17',
 visible:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
 hidden:'M3 3L21 21M10 5Q17 4 22 12L19 16M5 8L2 12Q8 21 16 18',
 locked:'M5 10H19V21H5ZM8 10V7A4 4 0 1 1 16 7V10M12 14V17',
 unlocked:'M5 10H19V21H5ZM8 10V7A4 4 0 1 1 16 7M12 14V17',
 penTip:'M4 16L16 4Q18 2 20 4Q22 6 20 8L8 20L2 22ZM13 7L17 11M4 16L8 20',
 mallet:'M7 3L19 10L15 16L3 9ZM9 13L4 21L7 22L12 14M19 10L22 12L18 18L15 16',
 speaker:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q25 12 19 19',
 quiet:'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M22 9L16 15',
 save:'M5 3H16L21 8V21H3V3ZM8 3V10H16V3M7 21V14H17V21',
 bulb:'M9 18H15M10 21H14M9 15Q9 14 7 12A6.8 6.8 0 1 1 17 12Q15 14 15 15ZM10 8Q10 6 13 6',
 shapes:'M5 3H14L20 13H10ZM11 14V21H3V13H8M21 18A4 4 0 1 1 13 18A4 4 0 1 1 21 18',
 blend:'M15 14a6 6 0 1 1-12 0c0-3 6-10 6-10s6 7 6 10ZM21 14a6 6 0 1 1-12 0c0-3 6-10 6-10s6 7 6 10Z',
 film:'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M10 7L17 12L10 17Z',
 pages:'M4 4Q8 3 12 6Q16 3 20 4V19Q16 18 12 21Q8 18 4 19ZM12 6V21',

 dropper:'M14 5L17 2A3 3 0 0 1 22 7L19 10M11 5L19 13M13 7L4 16L2 22L8 20L17 11',
 spark:'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2V8M16 5H22M19 17V21M17 19H21',
 album:'M2 7V5Q2 3 4 3H9L12 6H20Q22 6 22 8V19Q22 21 20 21H4Q2 21 2 19ZM3 18L9 12L14 17L17 14L22 19M16 10H16.1',

 down:'M6 9l6 6 6-6',next:'M9 5l7 7-7 7',undo:'M9 5L3 11l6 6M3 11h11q7 0 7 8',redo:'M15 5l6 6-6 6M21 11H10q-7 0-7 8',
 grid:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M9 3v18M15 3v18M3 9h18M3 15h18',
 compare:'M12 2v20M9 4H5Q3 4 3 6v12q0 2 2 2h4M15 4h4q2 0 2 2v12q0 2-2 2h-4M16 8l4-3M16 13l5-4M16 18l5-4',
 photo:'M12 4H5Q3 4 3 6v12q0 2 2 2h14q2 0 2-2v-7M4 17l5-5 4 4 3-3 5 5M8 8a1 1 0 1 0 .1 0M19 2v6M16 5h6',
 share:'M12 15V2m-5 5 5-5 5 5M7 10H5q-2 0-2 2v8q0 2 2 2h14q2 0 2-2v-8q0-2-2-2h-2',
 reset:'M4 10a8 8 0 1 1 1 6M4 4v6h6',minus:'M5 12h14',plus:'M5 12h14M12 5v14',fit:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3m0 3v.1',x:'M5 5l14 14M5 19L19 5',tune:'M4 7h4m4 0h8M4 17h9m4 0h3M8 5h4v4H8zM13 15h4v4h-4z'
};
const icon=id=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(el=>{el.insertAdjacentHTML('afterbegin',icon(el.dataset.i));if(el.title)el.setAttribute('aria-label',el.title)})
const names=['망치','나이프','평붓','스펀지','지우개','펜','페인트통'],titles=['원형 망치','팔레트 나이프','평붓','바다 스펀지','지우개','라운드 펜','페인트통'];
const forms=[
 '<rect x="26" y="20" width="11" height="45" rx="4" fill="url(#wood)"/><rect x="25" y="22" width="13" height="7" rx="1" fill="#48434a"/><rect x="10" y="5" width="44" height="20" rx="4" fill="url(#steel)" transform="rotate(180 32 15)"/><path d="M13 6v18M51 6v18" stroke="#181e2866" stroke-width="2"/><path d="M22 7v16M41 7v16" stroke="#fff5"/><rect x="27" y="32" width="9" height="25" rx="3" fill="#ffa45544"/>',
 '<rect x="26" y="39" width="12" height="26" rx="5" fill="url(#wood)"/><rect x="27" y="37" width="10" height="7" fill="url(#metal)"/><path d="M32 40v-5l5-5-5-4" stroke="#c7b6a6" stroke-width="4" fill="none"/><path d="M32 0Q30 1 23 22Q23 32 32 32Q42 31 41 22Z" fill="url(#metal)"/><path d="M32 1L24 23L32 31Z" fill="#fff6"/>',
 '<rect x="27" y="24" width="10" height="41" rx="5" fill="url(#wood)"/><path d="M20 2q10 4 24 0l-2 22H22Z" fill="url(#hair)"/><path d="M21 3q4 2 8 0t9 0l6-1-1 9-3-4-5 4-4-3-6 5-4-3" fill="#ff976c"/><path d="M22 20h20v10l-5 7H27l-5-7z" fill="url(#metal)"/><path d="M22 23h20m-19 7h18" stroke="#53545a"/>',
 '<rect x="11" y="12" width="42" height="43" rx="12" fill="#a56123"/><rect x="11" y="9" width="42" height="38" rx="11" fill="url(#foam)"/>'+Array.from({length:44},(_,i)=>'<circle cx="'+(17+i*11%31)+'" cy="'+(15+i*17%27)+'" r="'+(i%4*.48+.6)+'" fill="#78390a66"/>').join(''),
 '<rect x="17" y="6" width="30" height="52" rx="6" fill="#a96570"/><rect x="16" y="4" width="26" height="51" rx="5" fill="#f7a6a5"/><path d="M16 25h26l5 3v22l-5-3H16Z" fill="#ddd9d3"/><path d="M42 25l5 3v22l-5-3Z" fill="#a39793"/>'
];
forms.push('<rect x="26" y="7" width="12" height="38" rx="4" fill="#8cb9d3"/><path d="M26 42h12l-6 19z" fill="#dac7a2"/><path d="m30 54 2 7 2-7" fill="#33363a"/><path d="M28 9v30" stroke="#c4e1ed" stroke-width="2"/>')
forms.push('<g transform="rotate(-66 32 32)"><path d="M11 20h37l-3 30q-15 7-31 0z" fill="url(#metal)"/><path d="M13 25h34l-2 21q-14 5-31 0Z" fill="#48b9cb"/><ellipse cx="29" cy="20" rx="20" ry="6" fill="#dddde1"/><ellipse cx="29" cy="20" rx="17.5" ry="4" fill="#319bad"/><path d="M13 28Q10-11 32 7Q41 13 41 27" fill="none" stroke="#ebe9e4" stroke-width="3"/><path d="M33 18q20-3 22 5l2 15q-4 9-7 0l-1-11q-2-6-16-4" fill="#6ee4ef"/></g>')
const gradients={wood:['#6f331e','#e4a167','#ba6935','#773b27'],metal:['#73777e','#f8faf9','#a1a5aa','#555966'],steel:['#474a51','#a4a7ac','#faf9f5','#74767a'],hair:['#64351b','#d69959','#b86d32','#703c1e'],foam:['#da8735','#ffdb77','#ffd067','#e99440']};
$('tools').innerHTML='<svg style="position:absolute;width:0;height:0"><defs>'+Object.entries(gradients).map(([id,c])=>'<linearGradient id="'+id+'" '+(id==='steel'?'x2="0" y2="1"':'')+'>'+c.map((v,j)=>'<stop offset="'+j/3+'" stop-color="'+v+'"/>').join('')+'</linearGradient>').join('')+'</defs></svg>'+[5,0,1,2,3,6,4].map(i=>(i===6?'<button id="stampTool" title="도장"></button><button id="wonderTool" title="신기한 펜"></button>':'')+'<button id="tool'+i+'" title="'+titles[i]+'"><svg viewBox="0 0 64 64"><g transform="rotate(38 32 32) scale(.94) translate(2 2)">'+forms[i]+'</g></svg>'+names[i]+'</button>').join('')
let down=null,pinch=null,anim=null
let tool=0,configs=[[104,72,55,50],[110,86,12,50],[73,47,5,50],[95,50,28,50],[106,0,0],[14,0,0],[0,0,0]],settings=configs.map(v=>v.slice()),color=null;
let doc,paint,photo,refImage,historyList=[],future=[],scale=1,fitScale=1,tx=0,ty=0,cols=60,showGrid=false,compare=false;
const art=$('art'),stage=$('stage'),frame=$('frame'),dialog=$('dialog'),aside=document.querySelector('aside')
function note(msg,d=1800){
 let el=$('note');el.textContent=msg;el.style.opacity=1;clearTimeout(note.timer);note.timer=setTimeout(()=>el.style.opacity=0,d)
}
function range(id,text,value,min,max,unit,update){
 let el=document.createElement('label');el.innerHTML='<span class="row">'+text+'<output></output></span><input aria-label="'+text+'" type="range" id="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'">';
 let input=el.lastChild;function render(){el.querySelector('output').textContent=input.value+unit;input.style.setProperty('--v',(input.value-min)/(input.max-min)*100+'%')}
 input.oninput=()=>{render();update(+input.value)};render();return el
}
let panelTab='settings',lastInk='#ff705d',sampled='#eacdbb',sizeTimer,sizeDrag=null
function syncInk(){
 let value=color||sampled
 document.documentElement.style.setProperty('--ink',value)
 $('inkName').textContent=color?value.toUpperCase():'사진 색'
 $('inkButton').title=(color||'사진 색')+' · 색 고르기'
 $('tune').setAttribute('aria-label',(color||'사진 색')+' · 색상과 도구 설정')
 document.body.classList.toggle('from-photo',!color)
}
function atPoint(pt){
 if(color||!paint)return
 const value='#'+paint.sample(pt.x,pt.y).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('')
 if(sampled!==value){sampled=value;syncInk()}
}
function updateSize(){
 let n=settings[tool][0],lo=minWidth(tool),hi=sizeLimit()
 $('quick').hidden=$('editSize').hidden=tool===6
 if(tool!==6){
  const r=$('r0')
  if(r){
   r.max=hi;r.value=n
   r.style.setProperty('--v',100*(n-lo)/(hi-lo)+'%')
  }
  $('editSize').textContent='최대 크기 · '+hi+' px  ›'
 }
 $('currentTool').textContent=magic?modeLabel(magic):tool===5?penName():names[tool]
 $('currentSize').textContent=tool===6?'채우기':n+' px'
 $('quickOut').textContent=n+' px'
 $('sizeButton').title=tool===6?'색 고르기':'크기 조절 · 최대 '+hi+' px'
 $('sizeButton').setAttribute('aria-label',$('currentTool').textContent+' '+$('currentSize').textContent+' · '+$('sizeButton').title)
 $('quick').setAttribute('aria-valuemax',hi)
 $('quick').setAttribute('aria-valuemin',lo);$('quick').setAttribute('aria-valuenow',n)
 $('quick').style.setProperty('--level',(sizeFraction(n,lo,hi)*100)+'%')
}
function panel(){
 $('settings').hidden=panelTab!=='settings';$('colors').hidden=panelTab!=='color';$('source').hidden=panelTab!=='settings'
 for(let [id,v] of [['settingTab','settings'],['colorTab','color']]){$(id).classList.toggle('active',panelTab===v);$(id).setAttribute('aria-pressed',panelTab===v)}
 updateSize()
}
function drawer(open,tab=panelTab){
 if(open)setPicking(false)
 const changed=document.body.classList.contains('expanded')!==open
 document.body.classList.toggle('expanded',open);$('tune').setAttribute('aria-expanded',open)
 if(open&&tab==='color'&&doc){extraSwatches();window.refreshPins?.()}
 panelTab=tab;panel()
 if(changed&&paint)refit()
}
on('settingTab',()=>drawer(true,'settings'));on('colorTab',()=>drawer(true,'color'))
on('sampleInk',()=>drawer(true,'color'));on('fold',()=>drawer(false))
on('inkButton',()=>drawer(!document.body.classList.contains('expanded')||panelTab!=='color','color'))
on('tune',()=>drawer(!document.body.classList.contains('expanded'),'color'))
on('sizeButton',()=>tool===6?drawer(true,'color'):editSize())
on('editSize',editSize)
function hint(){
 if(!paint||tool===6)return
 let d=Math.max(1,settings[tool][0]*scale*(tool===4?1.1:1))
 let shown=Math.min(d,Math.min(stage.clientWidth,stage.clientHeight)*.68)
 $('sizeRing').style.width=$('sizeRing').style.height=shown+'px'
 $('sizeValue').textContent=$('currentTool').textContent+'  '+settings[tool][0]+' px'+(shown<d?' · 축소 표시':'')
 $('sizeHint').hidden=false
 clearTimeout(sizeTimer);sizeTimer=setTimeout(()=>{$('sizeHint').hidden=true},800)
}
function changeSize(v){
 let r=$('r0');if(!r)return
 r.value=clamp(Math.round(v),minWidth(tool),sizeLimit());r.oninput()
}
const quick=$('quick')
quick.onpointerdown=e=>{
 if(sizeDrag||e.button!==0||down||tool===6)return
 fx.unlock();e.preventDefault();quick.setPointerCapture(e.pointerId)
 let lo=minWidth(tool),hi=sizeLimit()
 sizeDrag={id:e.pointerId,x:e.clientX,y:e.clientY,origin:e.clientY,frac:sizeFraction(settings[tool][0],lo,hi),lo,hi,moved:false}
 hint()
}
quick.onpointermove=e=>{
 let d=sizeDrag;if(!d||d.id!==e.pointerId)return
 d.moved||=Math.abs(e.clientY-d.origin)>2
 if(!d.moved)return
 const fine=d.x-e.clientX>52
 d.frac=clamp(d.frac+(fine ? .15 : 1)*(d.y-e.clientY)/Math.max(110,$('track').clientHeight));d.y=e.clientY
 changeSize(sizeFromFraction(d.frac,d.lo,d.hi))
 if(fine){hint();$('sizeValue').textContent+=' · 미세 조절'}
}
quick.onpointerup=e=>{
 if(sizeDrag?.id!==e.pointerId)return
 if(!sizeDrag.moved){
  const box=quick.getBoundingClientRect(),step=1
  if(e.clientY<box.top+38)changeSize(settings[tool][0]+step)
  if(e.clientY>box.bottom-58)changeSize(settings[tool][0]-step)
 }
 sizeDrag=null;save()
}
quick.onpointercancel=quick.onlostpointercapture=e=>{if(e.pointerId===sizeDrag?.id){sizeDrag=null;fx.stop()}}
quick.onkeydown=e=>{
 const delta={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:10,PageDown:-10,Home:-sizeLimit(),End:sizeLimit()}[e.key]
 if(delta){e.preventDefault();changeSize(settings[tool][0]+delta);save()}
}
const currentVoice=()=>StudioAudio.voice(tool,magic,activeNib)
function strength(value){
 // Default 50 leaves all earlier pressure curves intact.
 const bias=(settings[tool][3]??50)/50-1
 return clamp(value+(bias>0?1-value:value)*bias*.82)
}
function soundParams(power,speed=0,drag=false){
 const [size,vis,splash]=settings[tool]
 return {size,vis:vis/100,splash:tool===2?0:splash/100,power,speed,drag,nib:activeNib}
}
function hearChange(){fx.preview(currentVoice(),soundParams(strength(.56)))}
function updateSpeaker(){
 const el=$('speaker'),audible=fx.enabled&&fx.level>0
 el.title=audible?'효과음 끄기':'효과음 켜기'
 el.setAttribute('aria-label',el.title);el.setAttribute('aria-pressed',audible)
 el.innerHTML=icon(audible?'speaker':'quiet')
}
function toggleSound(){
 fx.setEnabled(!fx.enabled||!fx.level);updateSpeaker()
 note(fx.enabled?'효과음을 켰어요':'효과음을 껐어요')
}
on('speaker',toggleSound)
updateSpeaker()
$('settings').addEventListener('change',e=>{if(e.target.type==='range')save()})
$('settings').addEventListener('pointerdown',e=>{if(e.target.type==='range')fx.unlock()},{passive:true})
document.addEventListener('visibilitychange',()=>{if(document.hidden)fx.stop()})
window.addEventListener('pagehide',fx.stop)
window.addEventListener('touchend',fx.releaseGesture,{passive:true})
function selectTool(i){
 if(down)cancel()
 fx.stop();setPicking(false)
 if(magic)endMagic()
 tool=i;names.forEach((_,k)=>{$('tool'+k).classList.toggle('active',i===k);$('tool'+k).setAttribute('aria-pressed',i===k)})
 $('sizeHint').hidden=true
 $('toolTitle').textContent=i===5?penName():titles[i];$('ranges').replaceChildren();$('bucketHelp').hidden=i!==6;$('reset').hidden=i===6
 if(i===6&&!color)setColor(lastInk)
 $('auto').disabled=!!doc?.manual||i===6
 ;['크기','점도','튐 정도','누르는 힘'].slice(0,i===6?0:i>=4?1:4).forEach((s,j)=>$('ranges').append(range('r'+j,s,settings[i][j],j?0:minWidth(i),j?100:Math.max(settings[i][0],sizeLimit()),j?'%':' px',v=>{
  if(settings[i][j]===v)return
  settings[i][j]=v;if(!j){updateSize();hint()}
  hearChange()
 })))
 showFamily(i);panel()
}
names.forEach((_,i)=>on('tool'+i,()=>{
 if(down||sizeDrag)return
 setPicking(false)
 if(i===5){openBrushes();return}
 if(tool===i){const tab=i===6?'color':'settings';drawer(!document.body.classList.contains('expanded')||panelTab!==tab,tab);return}
 selectTool(i)
 if(i===6){drawer(true,'color');note(doc?.layers.active?sheetTitle(doc.layers.active)+' 층에 그린 선 안쪽을 톡!':'색을 고르고 선 안쪽을 톡!',1800)}
 else drawer(i<4,'settings')
 }));selectTool(5)
on('writeTab',()=>{selectTool(5);drawer(false)})
on('impactTab',()=>{selectTool(lastImpact);drawer(false)})
on('penMenu',()=>magic.startsWith('stamp')?stampMenu():magic&&!isShape()?wonderMenu():openBrushes())
on('pickInk',()=>{if(picking){setPicking(false);note('색 추출을 취소했어요')}else $('dropper').click()})
on('vary',varyInk)
on('oldInk',()=>{if(previousInk)setColor(previousInk)})
on('reset',()=>{
 delete sizeLimits[sizeKey()];updateSize()
 if(magic.startsWith('stamp')||Object.hasOwn(specials,magic))changeSize(startingSizes[magic]||148)
 else{
  settings[tool]=configs[tool].slice()
  if(tool===5)settings[5][0]=activeNib==='custom'?104:nibs[activeNib][1]
  selectTool(tool);hearChange()
 }
 save();note('도구 설정을 복원했어요')
})
const inkNames=['먹색','하양','갈색','빨강','주황','노랑','연두','초록','청록','파랑','남색','보라','분홍','살구','크림','연한 초록','하늘','연보라','회색']
const palette=['#262b37','#ffffff','#9b6348','#ea4252','#ff863d','#ffcb36','#99ce49','#28ad86','#59d5e1','#389bff','#414bc9','#9856cf','#f15ca9','#ffb2ac','#ffe7ac','#cceba1','#ace3fa','#c7b7fa','#a4a8b3']
function setColor(c){
 previousInk=null;$('oldInk').hidden=true
 if((magic==='rainbow'||magic==='starshower')&&c!==color)selectTool(5)
 if(magic.startsWith('stamp')&&c&&c!==color)stampTint=true
 color=c;window.refreshPins?.();if(c){lastInk=c;$('customInk').value=c;$('picker').value=c}
 syncInk();$('auto').classList.toggle('active',!c);$('fixed').classList.toggle('active',!!c)
 $('palette').replaceChildren()
 ;[...palette,null].forEach(v=>{let el=document.createElement('button');el.title=v?inkNames[palette.indexOf(v)]:'사용자 색상';el.setAttribute('aria-label',el.title)
 if(v)el.style.background=v;else el.innerHTML=icon('plus')
 el.classList.toggle('active',!!c&&(v===c||(!v&&!palette.includes(c))))
 el.onclick=()=>{if(!v){$('picker').click();return}setColor(v);drawer(false)}
 $('palette').append(el)})
}
$('customInk').oninput=e=>setColor(e.target.value);setColor(null)
on('auto',()=>{setColor(null);drawer(false)});on('fixed',()=>setColor(color||lastInk))
$('picker').oninput=e=>setColor(e.target.value)
for(let id of ['customInk','picker'])$(id).onchange=e=>{setColor(e.target.value);drawer(false)}
function fitRatio(){
 let gap=doc.manual?0:Math.min(24,stage.clientHeight*.035)
 return Math.min(Math.max(1,stage.clientWidth-2*gap)/paint.w,Math.max(1,stage.clientHeight-2*gap)/paint.h)
}
let oldW=0,oldH=0
function layout(){
 fitScale=scale=fitRatio()
 tx=(stage.clientWidth-paint.w*scale)/2;ty=(stage.clientHeight-paint.h*scale)/2;position()
}
function refit(){
 if(!oldW||Math.abs(scale/fitScale-1)<.001){layout();return}
 let cx=(oldW/2-tx)/scale,cy=(oldH/2-ty)/scale,ratio=scale/fitScale
 fitScale=fitRatio();scale=fitScale*ratio;tx=stage.clientWidth/2-cx*scale;ty=stage.clientHeight/2-cy*scale;position()
}
function position(){
 oldW=stage.clientWidth;oldH=stage.clientHeight;
 let w=paint.w*scale,h=paint.h*scale;
 tx=clamp(tx,Math.min(0,100-w),stage.clientWidth-Math.min(w,100));ty=clamp(ty,Math.min(0,100-h),stage.clientHeight-Math.min(h,100))
 frame.style.transform='translate3d('+tx+'px,'+ty+'px,0)';frame.style.width=w+'px';frame.style.height=h+'px';frame.style.visibility='visible';
 $('percent').textContent=Math.round(scale/fitScale*100)+'%'
}
function zoom(r,x,y,cx=x,cy=y){
 let next=clamp(scale*r,.4*fitScale,8*fitScale);tx=cx-(x-tx)*next/scale;ty=cy-(y-ty)*next/scale;scale=next;position()
}
on('fit',layout);on('percent',layout)
;['less','more'].forEach((id,i)=>on(id,()=>zoom(i?1.25:.8,tx+paint.w*scale/2,ty+paint.h*scale/2)))
stage.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.002),e.clientX-stage.getBoundingClientRect().left,e.clientY-stage.getBoundingClientRect().top)},{passive:false})
window.onresize=()=>{if(paint){cancel();layout()}}
function grid(){
 $('cells').textContent=paint.nx+' × '+paint.ny+' 격자';$('mesh').style.backgroundSize=100/paint.nx+'% '+100/paint.ny+'%';$('mesh').style.display=showGrid?'block':'none';$('grid').classList.toggle('on',showGrid)
}
on('grid',()=>{showGrid=!showGrid;grid()})
function original(v){compare=v;$('axis').hidden=v;$('guide').style.display=v?'block':'none';$('compare').classList.toggle('on',v);if(v)note('원본 비교 중 · 다시 누르면 작품으로 돌아가요')}
on('compare',()=>original(!compare))
let paintedSamples=0
function controls(){
 $('undo').disabled=!historyList.length;$('redo').disabled=!future.length
}
controls()
function replay(){
 RecentPaint.clear()
 paint.resetAll()
 const trail={}
 for(let list of historyList)for(let p of list){if(p.cols!==cols){paint.setGrid(p.cols);cols=p.cols}paint.impact(p,1,trail)}
 if(cols!==doc.cols)paint.setGrid(cols=doc.cols);paint.light();controls()
}
on('undo',()=>{
 cancel();finish();original(false)
 if(historyList.length){
  const group=historyList.pop();paintedSamples-=group.length
  future.push(group)
  if(group[0].edit)Atelier.navigate(group[0].edit,false)
  if(!RecentPaint.revert(paint,group))replay()
  controls();save()
 }
})
on('redo',()=>{
 cancel();finish();original(false)
 if(future.length){
  const group=future.pop();paintedSamples+=group.length
  if(group[0].edit)Atelier.navigate(group[0].edit,true)
  if(group[0].letter||group[0].edit)RecentPaint.clear()
  else RecentPaint.begin(paint)
  const trail={}
  for(const p of group){if(p.cols!==cols)paint.setGrid(cols=p.cols);paint.impact(p,1,trail)}
  if(cols!==doc.cols)paint.setGrid(cols=doc.cols)
  if(!RecentPaint.commit(group,true))paint.light()
  historyList.push(group)
  controls();save()
 }
})
async function renderSaved(paint,historyList,doc){
 let cols=doc.cols
 // Yield during long replays. The modal or startup curtain owns input.
 const heading=$('heading'),title=heading.textContent
 const trail={}
 let since=performance.now(),n=0
 for(const group of historyList)for(const p of group){
  if(p.cols!==cols)paint.setGrid(cols=p.cols)
  paint.impact(p,1,trail)
  if(((++n&31)===0||p.r>160)&&performance.now()-since>22){
   if(dialog.open)heading.textContent='그림을 펼치는 중 · '+n.toLocaleString()+'점'
   await new Promise(r=>setTimeout(r,0));since=performance.now()
  }
 }
 if(cols!==doc.cols)paint.setGrid(cols=doc.cols)
 heading.textContent=title
 paint.light()
}
function pixels(image,w,h,view=canvas(w,h)){
 view.width=w;view.height=h;let ctx=view.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);return ctx.getImageData(0,0,w,h).data
}
// A stalled device store or decoder must never strand the drawing screen.
function within(task,ms,why){
 let timer
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(why)),ms)})
 return Promise.race([task,timeout]).finally(()=>clearTimeout(timer))
}
function assetURL(src){return window.impastoAssets?.[src]||src}
function load(src){
 return within(new Promise((resolve,reject)=>{
  const img=new Image()
  img.onload=()=>resolve(img);img.onerror=()=>reject(Error('이미지를 읽지 못했어요.'))
  img.src=assetURL(src)
 }),15000,'그림 읽기가 오래 걸려요.')
}
function sample(name){
 return {title:name==='rabbit'?'토끼의 꿈':'초록빛 미소',src:name+'.webp',ref:name+'-art.webp',mode:'ref',paper:'#efe7d7',cols:60}
}
async function install(data,actions=[]){
 // Prepare the entire work offscreen. A bad image, brush or replay must
 // leave the current paint buffers, desk, undo history and journal intact.
 if(data.src.startsWith('data:'))embeddedImage(data.src)
 const [img,ref]=await Promise.all([load(data.src),data.ref?load(data.ref):null])
 const ratio=2048/Math.max(img.width,img.height),w=Math.max(1,Math.round(img.width*ratio)),h=Math.max(1,Math.round(img.height*ratio))
 const guide=canvas(w,h),next=new Paint(canvas(w,h),w,h,pixels(img,w,h,guide))
 if(data.cols!==60)next.setGrid(data.cols)
 next.tips=data.tips;next.layers=data.layers??{active:0,show:[true,true],locked:[false,false],opacity:100}
 await basePaint(next,data,ref)
 if(data.template)next.prepareZones()
 if(actions.length)await renderSaved(next,actions,data)
 finish();cancel()
 const oldGuide=$('guide')
 oldGuide.width=w;oldGuide.height=h;oldGuide.getContext('2d').drawImage(guide,0,0)
 art.width=w;art.height=h
 next.ctx=art.getContext('2d');next.ctx.drawImage(next.view,0,0)
 next.view.width=next.view.height=1;next.view=art
 guide.width=guide.height=1
 RecentPaint.clear();Journal.begin()
 if(magic)endMagic()
 if(activeNib==='custom'){
  nibSizes.custom=settings[5][0];activeNib='pencil';settings[5][0]=nibSizes.pencil
 }
 doc=data;doc.uid ||= newID();document.body.classList.remove('expanded');$('tune').setAttribute('aria-expanded','false');photo=img;refImage=ref;cols=doc.cols;
 paint=next
 $('compare').hidden=$('grid').hidden=!!data.manual
 initSheets();historyList=actions;paintedSamples=actions.reduce((n,g)=>n+g.length,0);future=[];showGrid=false;original(false);grid();controls();$('title').textContent=data.title;$('thumb').src=assetURL(data.src);layout();$('auto').disabled=$('sourceBtn').disabled=$('compare').disabled=$('grid').disabled=!!data.manual
 $('sourceBtn').hidden=!!data.manual;panelTab=data.manual?'color':'settings';setColor(data.manual?'#263247':null);selectTool(data.manual?5:0);atPoint({x:w/2,y:h/2});if(window.refreshSignature)window.refreshSignature()
 $('baseBtn').hidden=!!doc.template||!!doc.manual&&doc.mode==='photo'
 syncActivity()
 baseSwatch()
 if(doc.template){selectTool(6);setColor('#389bff')}
}
async function under(){await basePaint(paint,doc,refImage);baseSwatch()}
async function basePaint(paint,doc,refImage){
 let ready=false
 if((doc.mode==='burst'||doc.mode==='oil')&&window.Worker&&!window.impastoAssets){
  let worker
  try {
   const {rgb,z}=await within(new Promise((resolve,reject)=>{
    worker=new Worker('prepare.js')
    worker.onmessage=e=>resolve(e.data)
    worker.onerror=reject
    worker.postMessage({w:paint.w,h:paint.h,raw:paint.raw,mode:doc.mode,paper:doc.paper})
   }),12000,'밑칠 준비 시간 초과')
   paint.flat=false;paint.rgb.set(rgb);paint.z.set(z);paint.base=rgb;paint.bz=z;paint.light();ready=true
  }catch{}finally{worker?.terminate()}
 }
 if(!ready)paint.underpaint(doc.mode,doc.paper,doc.mode==='ref'?pixels(refImage,paint.w,paint.h):null)
 if(doc.starSky&&doc.mode==='paper'&&doc.paper==='#000000'){
  paint.rgb.fill(0);paint.base.fill(0);paint.light()
 }
}
function baseSwatch(){
 $('swatch').style.background=doc.mode==='ref'?'linear-gradient(125deg,#f5c4c2,#f7e8bc,#98cece,#bdaedd)':doc.paper
}
let db,unsaved=false
function storageStatus(failed,reason='자동 저장이 안 돼요. 저장에서 작품 파일을 따로 저장해 주세요.'){
 if(failed&&!unsaved)note(reason,5200)
 unsaved=failed
 $('saveAlert').hidden=!failed
 document.body.classList.toggle('saveProblem',failed)
 if(paint)refit()
 const control=$('saveWork')
 control.classList.toggle('warn',failed)
 $('album').classList.toggle('warn',failed)
 control.title=failed?'자동 저장 실패 · 작품 파일로 저장':'작품 저장'
 control.setAttribute('aria-label',control.title)
}
function save(){return Journal.saveNow()}
function blankSheet(){
 const width=stage.clientWidth||1024,height=stage.clientHeight||768,ratio=Math.min(1,2048/Math.max(width,height))
 const c=canvas(Math.max(1,Math.round(width*ratio)),Math.max(1,Math.round(height*ratio))),ctx=c.getContext('2d')
 ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height)
 return {src:c.toDataURL(),title:'나의 그림',manual:true,mode:'paper',paper:'#ffffff',cols:60,initial:true}
}
async function start(){
 let previous,closed=false
 function stopStorage(message){
  closed=true;db?.close?.();db=undefined
  storageStatus(true,message)
 }
 try{
  const connection=await within(new Promise((resolve,reject)=>{
   const req=indexedDB.open('impasto-v1',1)
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('work'))req.result.createObjectStore('work')}
   req.onerror=req.onblocked=()=>reject(Error('저장소를 열지 못했어요.'))
   req.onsuccess=()=>closed?req.result.close():resolve(req.result)
  }),5500,'저장소 열기 시간 초과')
  db=connection
  db.onversionchange=()=>{if(db===connection)stopStorage('다른 창에서 저장소를 바꿨어요. 파일로 저장하세요.')}
  previous=await within(Journal.loadLast(),12000,'저장된 그림 읽기 시간 초과')
  SavedColors.load().catch(()=>{})
 }catch{
  stopStorage('저장소 연결 대기 중 · 작품을 파일로 저장하세요.')
 }
 if(previous)try{
  const {doc:data,actions,desk}=previous
  await install(data,actions);if(desk)restoreDesk(desk)
  return
 }catch{
  stopStorage('지난 그림을 열지 못해 자동 저장을 멈췄어요. 새 그림은 파일로 저장해 주세요.')
 }
 await install(blankSheet())
}
const pointers=new Map()
function coords(e){let r=stage.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
const loc=p=>({x:(p.x-tx)/scale,y:(p.y-ty)/scale})
function pair(){
 let [a,b]=pointers.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
}
function rollbackGesture(){
 paint?.preview?.close(true)
 if(!down?.list.length){RecentPaint.stop();return}
 RecentPaint.commit(down.list)
 if(!RecentPaint.revert(paint,down.list))replay()
}
function cancel(){
 fx.stop()
 $('shapeGuide').setAttribute('hidden','');sizeDrag=null;$('sizeHint').hidden=true
 rollbackGesture()
 down=null;pinch=null;pointers.clear();$('cursor').style.display='none'
}
function force(){return strength(clamp(Math.max(down.pressure,.10+(performance.now()-down.time)/930)))}
function movingSound(dist,power){
 if(down.released)return
 const now=performance.now()
 down.travel=(down.travel||0)+dist*scale
 const dt=now-(down.soundTime??down.time)
 if(now-down.time<42||dt<18||down.travel<2)return
 const speed=clamp(down.travel/Math.max(1,dt)/1.45)
 if(fx.play(currentVoice(),soundParams(power,speed,true)))down.sounded=true
 down.travel=0;down.soundTime=now
}
function radius(p){if(tool===5)return settings[tool][0]/2;return settings[tool][0]*(tool===4?.55:.48+.82*p)}
function ring(){
 if(!down||down.list.length||tool===6)return;
 let cursor=$('cursor'),f=force(),d=radius(f)*scale*2;
 Object.assign(cursor.style,{display:'block',left:down.start.x*scale+'px',top:down.start.y*scale+'px',width:d+'px',height:d+'px',background:tool===4?'transparent':'conic-gradient(#ff935c77 '+f*360+'deg,transparent 0)'})
 if(f<1&&tool!==4)requestAnimationFrame(ring)
}
function point(pt,a,power,drag=false){
 return {...pt,a,tool,power,cols,layer:doc.layers.active,r:radius(power)*(drag&&tool===0?.73:1),vis:settings[tool][1]/100,splash:settings[tool][2]/100,seed:Math.floor(Math.random()*4294967296),color:color?hex(color):null}
}
function boxFor(p){return paint.box(p.x,p.y,p.r*(p.tool===4?1:1.7+p.splash*(1.2-p.vis*.63)*2.65)+9)}
function finish(){
 if(!anim)return
 let {before,p}=anim;anim=null;paint.surface(p.layer).restore(before);paint.impact(p);paint.light(before.rect)
}
function strike(p){
 if(p.tool===6){paint.impact(p);if(paint.fillArea)paint.light(paint.fillArea);return}
 let rect=boxFor(p)
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||p.tool>=4||rect[2]*rect[3]>950000){paint.impact(p);paint.light(rect);return}
 let before=paint.surface(p.layer).snapshot(rect),start=performance.now(),state=anim={before,p}
 function tick(){
  if(anim!==state)return
  let t=clamp((performance.now()-start)/(136+100*p.vis))
  if(t>=1){finish();return}
  paint.surface(p.layer).restore(before);paint.impact(p,.25+.75*(1-(1-t)**3));paint.light(rect);requestAnimationFrame(tick)
 }
 tick()
}
stage.onpointerdown=e=>{
 e.preventDefault();if(!paint||e.button!==0||sizeDrag||switching||document.body.classList.contains('busy'))return
 // A touch arriving while a pen is down is usually the heel of a hand.
 // Do not enter pinch mode or cancel the in-progress pen stroke.
 if(down?.pencil&&e.pointerType==='touch')return
 if(e.pointerType==='pen'&&pointers.size&&!down?.pencil)cancel()
 $('sizeHint').hidden=true;finish()
 stage.setPointerCapture(e.pointerId)
 let pt=coords(e);pointers.set(e.pointerId,pt)
 if(pointers.size>1){
  fx.stop()
  rollbackGesture()
  $('shapeGuide').setAttribute('hidden','');down=null;$('cursor').style.display='none';pinch=pair();return
 }
 let start=loc(pt)
 if(compare){original(false);return}
 if(start.x<0||start.x>=paint.w||start.y<0||start.y>=paint.h)return
 if(picking){
  const px=paint.ctx.getImageData(Math.floor(start.x),Math.floor(start.y),1,1).data
  const picked='#'+[px[0],px[1],px[2]].map(n=>n.toString(16).padStart(2,'0')).join('')
  setPicking(false)
  if(tool===4||magic==='rainbow'||magic==='starshower')selectTool(5)
  if(magic.startsWith('stamp'))stampTint=true
  setColor(picked);note('이 색으로 그려요 · '+picked.toUpperCase());return
 }
 if(!canMark())return
 if(paintedSamples>=570000){
  cancel();nextPage();return
 }
 if(paint.zones&&(tool===6||tool===5&&!magic.startsWith('stamp'))&&!paint.zones[Math.floor(start.y)*paint.w+Math.floor(start.x)]){
  note('까만 선을 피해 안쪽을 짚어 보세요');return
 }
 fx.stop();fx.unlock();atPoint(start)
 RecentPaint.begin(paint)
 if(tool===4||tool===5)paint.preview=new StrokePreview(paint)
 down={time:performance.now(),start,last:start,pencil:e.pointerType==='pen',pressure:e.pointerType==='pen'?e.pressure||0:0,list:[]};if(isShape())previewShape(start);else ring()
}
stage.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 const bounds=stage.getBoundingClientRect()
 const pt={x:e.clientX-bounds.left,y:e.clientY-bounds.top}
 pointers.set(e.pointerId,pt)
 if(pointers.size>=2&&pinch){
  let mid=pair();zoom(mid.d/pinch.d,pinch.x,pinch.y,mid.x,mid.y);pinch=mid;return
 }
 if(!down)return
 // Preserve a fast curve between browser events. Bound work per event and
 // always take the actual endpoint, including on a browser without this API.
 if(down.pencil&&!down.released&&tool===5&&!magic&&!isShape()&&activeNib!=='custom'&&settings[5][0]<=100){
  let samples
  try{samples=e.getCoalescedEvents?.()}catch{}
  if(samples?.length){
   const last=samples[samples.length-1]
   const n=samples.length-Number(last.clientX===e.clientX&&last.clientY===e.clientY)
   const take=Math.min(n,5)
   for(let i=0;i<take;i++){
    const sample=samples[Math.floor((i+.5)*n/take)]
    moveSample(sample,{x:sample.clientX-bounds.left,y:sample.clientY-bounds.top})
   }
  }
 }
 moveSample(e,pt)
}
function moveSample(e,pt){
 if(down.list.length>=24000){
  if(!down.limit)note('아주 긴 선이에요. 손을 뗐다가 이어 그려 주세요.',4100)
  down.limit=true;return
 }
 if(e.pointerType==='pen')down.pressure=Math.max(down.pressure,e.pressure||0)
 if(tool===6||magic.startsWith('stamp')&&!stampTrail)return
 if(isShape()){previewShape(loc(pt));return}
 let q=loc(pt),dx=q.x-down.last.x,dy=q.y-down.last.y,dist=Math.hypot(dx,dy)
 if(q.x<0||q.x>=paint.w||q.y<0||q.y>=paint.h||(tool<4&&dist*scale<5&&!down.list.length))return
 if(tool!==4)atPoint(q)
 let power=strength(e.pointerType==='pen'?clamp(e.pressure||down.pressure,.11,1):Math.min(.65,.22+(performance.now()-down.time)/2400))
 if(tool===5){
  // Avoid re-rasterising a large disk for every sub-pixel move.
  // Each kept sample still draws the entire segment and the release joins the end.
  if(dist<.25||(!down.released&&settings[5][0]>280&&!isTrail()&&activeNib!=='custom'&&dist<settings[5][0]*.038))return
  movingSound(dist,power)
  if(Math.hypot(q.x-down.start.x,q.y-down.start.y)*scale>22)down.far=true
  drawPen(q,power,down.last);down.last=q;$('cursor').style.display='none';return
 }
 if(tool===4){
  // Separate sampling from interpolation: a large radius must not delay
  // erasing by a fifth of the screen. Keep fast jumps connected too.
  const r=radius(power),space=Math.min(r*.4,Math.sqrt(4*r))
  if(!dist||(!down.released&&dist<Math.min(space,4/scale)))return
  movingSound(dist,power)
  $('cursor').style.display='none'
  const angle=Math.atan2(dy,dx),n=Math.min(1024,Math.ceil(dist/space))
  for(let i=down.list.length?1:0;i<=n&&down.list.length<24000;i++){
   const p=point({x:down.last.x+dx*i/n,y:down.last.y+dy*i/n},angle,power,true)
   paint.impact(p,1,paint.preview);down.list.push(p)
  }
  paint.preview.schedule()
  down.last=q
  return
 }
 let space=radius(power)*[.93,.5,.38,.62][tool]
 if(dist<space&&down.list.length||dist===0)return
 movingSound(dist,power)
 $('cursor').style.display='none'
 let angle=Math.atan2(dy,dx),n=Math.min(60,Math.max(1,Math.ceil(dist/space)))
 let last
 for(let i=down.list.length?1:0;i<=n;i++){
  let p=point({x:down.last.x+dx*i/n,y:down.last.y+dy*i/n},angle,power,true)
  paint.impact(p);down.list.push(p);last=p
 }
 paint.lightLine(down.last,q,last.r*(2.1+last.splash*3.2)+10);down.last=q
}
stage.onpointerup=e=>{
 if(!pointers.has(e.pointerId))return
 fx.endStroke()
 if(down&&pointers.has(e.pointerId)){
  if(!down.sounded)fx.play(currentVoice(),soundParams(force()))
  down.released=true
 }
 if(tool===4&&down)stage.onpointermove(e)
 if(tool===5&&!isShape()&&(!magic.startsWith('stamp')||stampTrail)&&down&&pointers.has(e.pointerId)){
  // Use the release sample as well so a quick pen loop doesn't miss its last edge.
  stage.onpointermove(e)
  const gap=Math.hypot(down.start.x-down.last.x,down.start.y-down.last.y)
  if(gap>0&&gap*scale<5&&down.far&&!isTrail()&&activeNib!=='custom'){
   drawPen(down.start,0,down.last)
  }
 }
 if(isShape()&&down&&pointers.has(e.pointerId))commitShape(loc(coords(e)))
 if(!pointers.delete(e.pointerId))return
 if(pointers.size<2)pinch=null
 if(!down)return
 $('cursor').style.display='none'
 if(!down.list.length&&tool===5)drawPen(down.start,force())
 paint.preview?.close()
 if(!down.list.length&&tool===5){RecentPaint.stop();down=null;return}
 if(!down.list.length){let p=point(down.start,-.76+(Math.random()-.5)*.54,force());down.list.push(p);strike(p)}
 paintedSamples+=down.list.length;RecentPaint.commit(down.list);historyList.push(down.list);future=[];down=null;controls();save();drawer(false)
}
stage.onpointercancel=e=>{if(pointers.has(e.pointerId))cancel()}
stage.onlostpointercapture=e=>{if(pointers.has(e.pointerId))cancel()}
window.addEventListener('blur',()=>{cancel();finish()})
for(let event of ['contextmenu','dragstart','selectstart','gesturestart','gesturechange','gestureend']){
 document.addEventListener(event,e=>{
  if(event==='selectstart'&&e.target.closest?.('input,textarea'))return
  e.preventDefault()
 },{passive:false})
}
document.addEventListener('touchmove',e=>{if(!e.target.closest('dialog,aside')||e.touches.length>1)e.preventDefault()},{passive:false})
document.addEventListener('keydown',e=>{
 if(dialog.open||document.body.classList.contains('busy')||switching)return
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}
 if(e.key==='Escape'){setPicking(false);original(false);drawer(false)}
})
function modal(title,html){
 setPicking(false)
 $('backHub').hidden=true
 finish();cancel();drawer(false);$('heading').textContent=title;$('content').innerHTML=html;
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0
}
on('backHub',()=>{if(!dialog.classList.contains('working'))playMenu()})
on('close',()=>{if(!dialog.classList.contains('working'))dialog.close()})
dialog.oncancel=e=>{if(dialog.classList.contains('working'))e.preventDefault()}
dialog.onclick=e=>{if(e.target!==dialog||dialog.classList.contains('working'))return
 let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
}
function gallery(){
 modal('새 작품','<div class="newChoices"><button id="blank">'+icon('penTip')+'빈 종이</button><button id="choose">'+icon('photo')+'사진</button><button id="sheets">'+icon('pages')+'색칠 도안</button></div><p>예제 사진으로 시작하기</p><div class="options"><button id="rabbit"><img src="rabbit.webp" alt="">토끼의 꿈</button><button id="frog"><img src="frog.webp" alt="">초록빛 미소</button></div><p>JPG와 PNG는 이 기기에서 열어요. 최대 24MB, 2,400만 화소까지 가능해요. 저장한 작품은 이 브라우저의 ‘내 그림’에서 열 수 있어요.</p>')
 on('choose',()=>$('file').click());on('blank',blankSetup);on('sheets',sheets)
 ;['rabbit','frog'].forEach(k=>on(k,()=>setup(sample(k),true)))
}
on('project',()=>renameWork());on('open',()=>Patterns.newWork());on('saveAlert',()=>saveWork())
// Keep image conversion separate from staging a new work. A normal photo
// never needs a JS copy of every pixel. For outlines reuse one ImageData.
async function pictureSource(f,outline){
 if(!f.size||f.size>24*1048576)throw Error('24MB 이하의 JPG 또는 PNG를 골라 주세요.')
 const type=imageBounds(new Uint8Array(await f.slice(0,1048576).arrayBuffer()))
 const url=URL.createObjectURL(f.slice(0,f.size,'image/'+type))
 let c
 try{
  const image=await load(url),s=Math.min(1,2048/Math.max(image.width,image.height))
  if(!image.width||!image.height||image.width*image.height>24000000)throw Error()
  c=canvas(Math.max(1,Math.round(s*image.width)),Math.max(1,Math.round(s*image.height)))
  const ctx=c.getContext('2d',{willReadFrequently:outline})
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height)
  if(outline){
   const pic=ctx.getImageData(0,0,c.width,c.height),data=pic.data
   let dark=0
   for(let i=0;i<data.length;i+=4){
    const v=data[i]*.299+data[i+1]*.587+data[i+2]*.114<157?0:255
    if(!v)dark++
    data[i]=data[i+1]=data[i+2]=v;data[i+3]=255
   }
   if(!dark||dark===c.width*c.height)throw Error('흰 바탕에 진한 선이 있는 도안을 선택해 주세요.')
   ctx.putImageData(pic,0,0)
  }
  const src=outline?c.toDataURL():c.toDataURL('image/jpeg',.97)
  if(!src.startsWith('data:image/'))throw Error('이미지를 준비하지 못했어요. 크기를 줄여 주세요.')
  return src
 }finally{
  if(c)c.width=c.height=1
  URL.revokeObjectURL(url)
 }
}
async function readPicture(input,outline){
 const f=input.files[0];input.value=''
 if(!f)return
 const unlock=busyDialog()
 try{
  const src=await pictureSource(f,outline)
  if(outline){
   if(await switchWork({src,title:'내 색칠 도안',manual:true,template:true,paper:'#ffffff',mode:'photo',cols:60}))drawer(true,'color')
  }else setup({src,title:'사진 그림',paper:'#efe7d7',mode:'oil',cols:60},true)
 }catch(err){
  modal('그림을 열 수 없어요','<p id="imageError"></p><button id="retryPic" class="primary">다시 고르기</button><button id="goBack">돌아가기</button>')
  $('imageError').textContent=storageMessage(err,'JPG 또는 PNG를 확인해 주세요.')+' 현재 그림은 그대로예요.'
  on('retryPic',()=>input.click());on('goBack',outline?sheets:gallery)
 }finally{unlock()}
}
$('file').onchange=e=>readPicture(e.target,false)
$('outlineFile').onchange=e=>readPicture(e.target,true)
function blankSetup(){
 modal('빈 캔버스','<label class="row">화면 비율<select id="aspect"><option value="screen">화면 가득</option><option value="4/3">가로 4:3</option><option value="3/4">세로 3:4</option><option value="1/1">정사각형</option></select></label><label class="customInk">바탕색<input type="color" id="paperInk" value="#fffaf0"></label><p>화면 가득은 지금 보이는 작업 공간에 맞춰요. 오른쪽 동그라미를 누르면 색을 바꿀 수 있어요.</p><button class="primary" id="createBlank">작품 시작</button>')
 on('createBlank',async()=>{
 let [w,h]=$('aspect').value==='screen'?[stage.clientWidth,stage.clientHeight]:$('aspect').value.split('/').map(Number),paper=$('paperInk').value,c=canvas(w,h);let ctx=c.getContext('2d');ctx.fillStyle=paper;ctx.fillRect(0,0,w,h)
 $('createBlank').disabled=true
 await switchWork({title:'나의 드로잉',src:c.toDataURL(),mode:'paper',manual:true,paper,cols:60})
 })
}
function setup(data,fresh){
 const draft={...data},modes={ref:'예시 완성작',oil:'유화 밑칠',burst:'파스텔 번짐',paper:'빈 캔버스',photo:'원본 사진'}
 if(!data.ref)delete modes.ref;if(data.manual){delete modes.oil;delete modes.burst;delete modes.photo}
 modal(fresh?'작품 준비':'배경 설정','<img id="preview" alt="배경 미리보기"><div class="row">시작 배경<select id="mode">'+Object.entries(modes).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></div><div class="paints"></div><p id="desc"></p><button class="primary" id="apply">'+(fresh?'작품 시작':'배경 적용')+'</button>')
 const preview=$('preview'),desc=$('desc'),mode=$('mode');mode.value=draft.mode;
 let image;
 function refresh(){
  let v=draft.mode=mode.value
  desc.textContent={ref:'첨부한 완성작 위에 덧칠해요. 색은 원본 사진에서 가져옵니다.',oil:'사진의 윤곽과 색을 살려 물감으로 밑칠해요.',burst:'배경이 단색인 사진에 잘 어울려요. 가장자리 색과 비슷한 부분에 파스텔이 비칩니다.',paper:'원본 사진의 각 칸에서 색을 가져와 빈 바탕에 그려요.',photo:'원본 사진 위에 물감을 올려요.'}[v]
  if(v==='ref'||v==='photo'){preview.src=assetURL(v==='ref'?draft.ref:draft.src);return}
  if(!image)return
  let c=canvas(1,1),f=420/Math.max(image.width,image.height),w=Math.max(1,Math.round(image.width*f)),h=Math.max(1,Math.round(image.height*f))
  let temp=new Paint(c,w,h,pixels(image,w,h));temp.underpaint(v,draft.paper);preview.src=c.toDataURL()
 }
 function swatches(){
  let box=document.querySelector('.paints');box.replaceChildren()
  ;['#efe7d7','#ffffff','#26252a','#f9d4c9','#c2dbe3','#c7d0b7',null].forEach(c=>{
   let b=document.createElement('button');b.title=c||'색상 선택';b.setAttribute('aria-label',b.title)
   if(c){b.style.background=c;b.classList.toggle('active',c===draft.paper);b.onclick=()=>change(c)}
   else{b.className='wheel';b.innerHTML=icon('plus');let inp=document.createElement('input');inp.type='color';inp.value=draft.paper;inp.hidden=true;box.append(inp);inp.onchange=()=>change(inp.value);b.onclick=()=>inp.click()}
   box.append(b)
  })
 }
 function change(c){draft.paper=c;mode.value='paper';swatches();refresh()}
 if(fresh&&!data.manual){
  const cut=document.createElement('button')
  cut.id='photoCut';cut.textContent='배경 자동 제거 · 사진 오리기'
  cut.onclick=async()=>{
   if(await switchWork({...draft,mode:'photo'}))CutPhoto.open()
  }
  $('content').append(cut)
 }
 swatches();mode.onchange=refresh;refresh();load(data.src).then(img=>{image=img;if(preview.isConnected)refresh()})
 on('apply',async()=>{
  dialog.classList.add('working');$('apply').disabled=true;$('apply').textContent='캔버스 준비 중…'
  await new Promise(r=>setTimeout(r,35))
  try{if(fresh){if(!await switchWork(draft))return}else{doc=draft;if(doc.layers)doc.layers.isolate=false;original(false);await under();replay()}
   save();dialog.close();note(fresh?'꾹 눌렀다 떼어 물감을 터뜨려 보세요':'배경을 적용했어요')
  }catch{dialog.close();note('작품을 열지 못했어요')}finally{dialog.classList.remove('working')}
 })
}
on('baseBtn',()=>setup(doc,false))
on('sourceBtn',()=>{
 modal('원본 사진','<img id="preview" alt="원본"><div id="density"></div><p>칸마다 원본의 평균 색을 담아요. 칸을 잘게 나누면 작은 부분의 색도 살릴 수 있어요.</p><button class="primary" id="changeGrid">적용</button><button id="replace">새 사진으로 시작</button>')
 $('preview').src=assetURL(doc.src);let value=cols
 $('density').append(range('densityInput','긴 쪽 격자 수',cols,12,180,'칸',v=>value=v))
 on('changeGrid',()=>{paint.setGrid(cols=doc.cols=value);grid();save();dialog.close();note($('cells').textContent+' 적용')});on('replace',gallery)
})
on('help',()=>modal('작업실 사용법 · v14.4','<p>위쪽 도구함에서 붓, 그림 놀이, 편집, 저장을 바로 열어요. 스피커를 누르면 소리가 꺼지고, 도구함에서 전체 음량과 도구별 소리를 조절할 수 있어요.</p><p>신기한 펜에서 레인보우 스타샤워와 만다라를 만나요. 별빛은 검은 새 종이에서 시작해요. 새 작품을 누르면 같은 놀이를 계속할 수 있어요. 만다라에서는 오른쪽 톱니를 눌러 새 설정으로 다시 시작해요. 보관을 고르면 내 그림에 남아요. 버리기를 고르면 마지막 보관 이후의 작업만 사라져요. 안내선은 완성 이미지에 남지 않아요.</p><p>도구함 → 선택·이동에서 네모 또는 올가미로 그림을 골라 옮겨요. 레이어에서 새 그림 층을 만들 수 있어요. 사진을 열 때 배경 자동 제거를 선택하면 주인공만 따로 그릴 수 있어요.</p><p>새 작품에서 사진, 빈 캔버스, 색칠 도안을 고르세요. 토끼와 개구리의 예시 완성작은 제공된 이미지예요.</p><p>오른쪽 색을 누르면 팔레트가 열려요. ‘색 추출’을 고른 뒤 그림을 짚으면 같은 색을 쓸 수 있어요. 크기 막대 어디든 잡고 위로 밀면 굵어지고 아래로 밀면 가늘어져요. 아래 왼쪽의 px 숫자를 누르면 굵기를 직접 쓰거나 최대 크기를 바꿀 수 있어요. 오른쪽 막대를 잡고 왼쪽으로 조금 빼서 위아래로 밀면 더 천천히 변해요.</p><p>붓 종류 → 가져오기에서 다른 앱의 붓끝이나 PNG를 불러와요. 시험 칸에 그려 보고 간격과 진하기를 고른 뒤 ‘저장하고 쓰기’를 누르세요. 시험 중인 붓은 앱을 닫기 전에 보관하세요. ‘직접 그리기’로 나만의 붓도 만들 수 있어요. 내 붓은 이 브라우저에 보관해요.</p><p>위쪽 스피커는 전체 효과음을 켜고 꺼요. 그리기에서 ‘붓 종류’를 눌러 연필이나 물감붓을 골라요. 물감 놀이에서는 망치로 물감을 터뜨려요. 망치·나이프·붓·스펀지는 누르는 힘도 바꿀 수 있어요.</p><p>아래 도장에서 모양과 색을 골라요. ‘줄줄이’를 켜고 밀면 여러 개가 찍혀요. 신기한 펜에는 무지개와 별빛, 거품이 있어요. 활동에서 도형을 고르고 끌어서 크기를 정해요. ‘뭐 그릴까?’에서 주제를 고르면 오른쪽 전구로 힌트를 다시 볼 수 있어요. 아래 그리기를 누르면 펜으로 돌아와요. 도안에서는 펜이 처음 닿은 칸에만 그려져요.</p><p>페인트통은 닫힌 선 안쪽을 톡 누르면 색이 차요. 선이 열려 색이 새면 실행 취소하고 틈을 막아 주세요.</p><p>망치는 짧게 탭하면 작게, 길게 눌렀다 떼면 크게 퍼져요. 펜의 필압도 반영해요. 나이프나 붓은 원하는 방향으로 밀어 보세요.</p><p>두 손가락으로 확대하고 이동해요. 상단의 격자 버튼은 색을 가져올 칸을, 그 옆 버튼은 원본 사진을 보여줘요.</p><p>상단 레이어에서 그림이나 꾸미기를 골라요. 지우개와 페인트통은 선택한 층에만 적용돼요. 색칠할 테두리도 같은 층에 그려 주세요. 눈은 숨기기, 자물쇠는 잠그기예요. 실행 취소는 두 층에서 그린 순서대로 작동해요. 내 그림에서 이어 그리거나 사본을 만들어요. 활동의 ‘그린 과정 보기’로 그린 순서를 다시 볼 수 있어요. 저장으로 .impasto 파일을 간직하고 내 그림의 파일 열기에서 다시 열어요. 글씨에서 글을 입력하고 미리보기를 끌어 옮겨요. 레이어에서 다시 고쳐 쓰거나 꾸미기 층에 합쳐요. 합친 뒤 실행 취소하면 다시 편집할 수 있어요. 공유에서 PNG, 투명 PNG, JPG를 골라요.</p><h3>내 그림과 개인 정보</h3><p>그림과 원본 사진은 이 기기의 웹 저장소에 저장돼요. 홈 화면에 설치하기 전에 내 그림의 저장 공간에서 전체 백업을 받아 두세요. 방문 기록과 사이트 데이터를 삭제하면 그림이 사라질 수 있어요. 소중한 그림은 .impasto 파일로도 저장해 두세요. 이 파일에는 원본 사진과 숨긴 층, 사용한 붓 모양이 포함돼요. 공유를 열 때마다 작가 기록은 꺼져요. 켜면 받는 사람이 필명과 작품 ID, 내보낸 시각을 읽을 수 있어요. 서명도 이번 그림에서만 뺄 수 있어요. 별명을 쓰고 공유하기 전에는 어른과 함께 확인해요.</p><button class="primary" id="ok">확인</button>'))
dialog.addEventListener('keydown',e=>{
 if(dialog.classList.contains('working')&&['Enter',' '].includes(e.key))e.preventDefault()
})
$('content').addEventListener('click',e=>{if(e.target.id==='ok')dialog.close()})
window.addEventListener('DOMContentLoaded',async()=>{
 document.body.classList.add('busy')
 try{
  await start()
  $('startup').hidden=true
 }catch{
  $('bootStatus').textContent='작업실을 열지 못했어요. 기존 그림은 지우지 않고 다시 시도할 수 있어요.'
 }finally{document.body.classList.remove('busy')}
})

;
'use strict'
// Paths are shared by the buttons and the raster stamp masks.
const motifs={
 star:['별','#ffd460','M50 2L64 33L98 37L73 60L80 94L50 77L20 94L27 60L2 37L36 33Z'],
 heart:['하트','#ff8392','M50 93C38 83 3 58 3 33C3 5 36 -1 50 21C64 -1 97 5 97 33C97 58 62 83 50 93Z'],
 flower:['꽃','#fca6da','M31 29C24 -6 76 -6 69 29C102 12 108 66 77 60C106 88 55 113 50 74C45 113 -6 88 23 60C-8 66 -2 12 31 29ZM38 49A12 12 0 1 0 62 49A12 12 0 1 0 38 49'],
 paw:['발바닥','#e9b583','M14 77Q14 67 29 54Q50 28 71 54Q86 67 86 77C86 109 61 88 50 88S14 109 14 77ZM23 21a11 15 0 1 0 22 0a11 15 0 1 0 -22 0M55 21a11 15 0 1 0 22 0a11 15 0 1 0 -22 0M2 41a9 12 0 1 0 18 0a9 12 0 1 0 -18 0M80 41a9 12 0 1 0 18 0a9 12 0 1 0 -18 0'],
 music:['음표','#bda9ff','M28 67V16L91 4V70C91 90 52 94 52 74C52 62 67 55 79 58V29L40 37V80C40 98 3 103 3 84Q3 65 28 67Z'],
 cloud:['구름','#99ddff','M24 81C-5 81 -5 45 16 42C19 11 58 5 68 33Q86 31 86 50C105 56 99 81 81 81Z']
}
const specials={starshower:'스타샤워',mandala:'만다라',mirror:'거울 펜',petals:'꽃무늬 펜',rainbow:'무지개 펜',starlight:'별빛 펜',bubbles:'거품 펜',garland:'꽃길 펜',stream:'리본 펜',confetti:'색종이 펜',snow:'눈꽃 펜'}
const modeLabel=v=>specials[v]||shapeNames[v]||motifs[v.slice(6)][0]+' 도장'
function endMagic(){
 $('roseGear').hidden=true
 if(magic.startsWith('stamp')){stampSize=settings[5][0];settings[5][0]=penSize}
 else if(Object.hasOwn(specials,magic)){wonderSizes[magic]=settings[5][0];settings[5][0]=penSize}
 magic='';$('axis').replaceChildren();$('axis').className='';$('play').classList.remove('on');document.body.classList.remove('rainbow')
}
function activate(v,silent=false){
 selectTool(5)
 const stamp=v.startsWith('stamp'),special=Object.hasOwn(specials,v)
 if(stamp||special){
  penSize=settings[5][0];settings[5][0]=stamp?stampSize:wonderSizes[v];selectTool(5)
 }
 setColor(color||lastInk);magic=v;updateSize()
 $('play').classList.toggle('on',!!shapeNames[v]);$('axis').className=v
 if(v==='mandala'){Patterns.guide();Patterns.syncGear()}
 document.body.classList.toggle('rainbow',v==='rainbow')
 $('toolTitle').textContent=v?modeLabel(v):penName()
 if(stamp||special){
  const btn=$(stamp?'stampTool':'wonderTool')
  $('tool5').classList.remove('active');$('tool5').setAttribute('aria-pressed','false')
  btn.classList.add('active');btn.setAttribute('aria-pressed','true')
  $('penMenu').textContent=stamp?'도장 고르기':'신기한 펜 고르기'
  if(stamp){
   lastStamp=v.slice(6);$('stampTool').innerHTML=stickerSVG(lastStamp)+'도장'
  }
 }
 original(false)
 if(silent)return
 dialog.close()
 note(shapeNames[v]?'손을 대고 끌어서 모양을 만들어요':stamp?(stampTrail?'꾹 누르고 밀면 도장이 줄줄이 찍혀요':'원하는 곳에 톡! 오른쪽에서 크기를 바꿔요'):v?tips[v]:'그리기 도구로 돌아왔어요')
}
function playMenu(){Toolbox.show()}
on('play',playMenu)
on('dropper',()=>{
 original(false);drawer(false);setPicking(true)
 note('그림에서 원하는 색을 톡! 도구를 누르면 취소돼요',4200)
})
function transformPen(p,j,n){
 if(!j)return {x:p.x,y:p.y}
 if(n===2)return {x:paint.w-1-p.x,y:p.y}
 const cx=(paint.w-1)/2,cy=(paint.h-1)/2,a=tau*j/n,c=Math.cos(a),s=Math.sin(a)
 return {x:cx+c*(p.x-cx)-s*(p.y-cy),y:cy+s*(p.x-cx)+c*(p.y-cy)}
}
function drawPen(q,power,from){
 if(!magic&&activeNib==='custom'){Tips.draw(q,power,from);return}
 if(magic==='mandala'||magic==='starshower'){Patterns.draw(q,power,from);return}
 if(isTrail()){drawTrail(q,power,from);return}
 const p=point(q,0,power),n=magic==='mirror'?2:magic==='petals'?6:1
 if(!magic){p.nib=activeNib;p.begin=!down.list.length}
 if(magic==='rainbow'){
  down.distance=(down.distance||0)+(from?Math.hypot(q.x-from.x,q.y-from.y):0)
  p.color=[0,2,4].map(i=>Math.round(154+101*Math.cos(tau*(down.distance/660-i/6))))
 }

 for(let j=0;j<n;j++){
  const b=transformPen(q,j,n),a=from?transformPen(from,j,n):b
  const pad=p.r+5,l=Math.max(0,Math.floor(Math.min(a.x,b.x)-pad)),t=Math.max(0,Math.floor(Math.min(a.y,b.y)-pad))
  const r=Math.min(paint.w,Math.ceil(Math.max(a.x,b.x)+pad)),h=Math.min(paint.h,Math.ceil(Math.max(a.y,b.y)+pad))
  if(r<=l||h<=t)continue
  const op={...p,...b,from:a}
  if(paint.zones){
   const start=transformPen(down.start,j,n)
   op.zone=paint.zones[Math.floor(start.y)*paint.w+Math.floor(start.x)]||0
  }
  paint.impact(op);down.list.push(op);paint.lightLine(a,b,pad)
 }
}
const pages={dog:'멍멍 친구',fruit:'사과와 친구들',whale:'웃는 고래',garden:'웃는 꽃밭',cat:'방울 고양이',turtle:'바다 거북',dino:'아기 공룡',wings:'하트 나비',sub:'바닷속 탐험',orbit:'우주 여행',train:'칙칙폭폭',stars:'달빛 야영장',lotus:'연꽃 만다라',crystal:'눈꽃 보석',sunwheel:'햇살 수레바퀴'}
function sheets(onlyPatterns=false){
 const group=onlyPatterns===true,choices=Object.entries(pages).filter((_,i)=>!group||i>=12)
 modal('색칠 도안','<div class="studioLinks"><button id="toGallery">'+(group?'만다라로':'새 작품으로')+'</button><button id="myPage" >'+icon('plus')+'내 도안 열기</button></div><p>내 도안은 흰 종이에 진한 선으로 그린 JPG나 PNG를 골라요. 검은 선과 흰 칸으로 바꿔요.</p><div class="sheets patterns">'+choices.map(([id,title],i)=>'<button id="page-'+id+'"><img alt="" src="'+assetURL('assets/'+id+'.svg')+'">'+title+'<small>'+['쉬워요','보통','도전','만다라'][group?3:Math.floor(i/4)]+'</small></button>').join('')+'</div><p>페인트통으로 한 칸씩 채워요. 펜은 처음 손을 댄 칸 안에서만 그려져요.</p>')
 on('toGallery',group?Patterns.menu:gallery);on('myPage',()=>$('outlineFile').click())
 for(const [id,title] of choices)on('page-'+id,async()=>{
  if(await switchWork({title,src:'assets/'+id+'.svg',paper:'#ffffff',manual:true,template:true,mode:'photo',cols:60})){
   drawer(true,'color');note('색을 고르고 빈칸을 톡!')
  }
 })
}

// Keep the previous 'last' record compatible. Store thumbnails under a separate
// prefix so browsing the album never loads every photo and stroke history.
function newID(){return Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('')}
function thumbnail(){
 const ratio=260/Math.max(paint.w,paint.h),view=canvas(Math.max(1,Math.round(paint.w*ratio)),Math.max(1,Math.round(paint.h*ratio)))
 view.getContext('2d').drawImage(art,0,0,view.width,view.height)
 return {uid:doc.uid,title:doc.title,src:view.toDataURL('image/jpeg',.8),time:Date.now()}
}
function transaction(write,fn){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('work',write?'readwrite':'readonly')
  tx.onabort=()=>reject(tx.error)
  let request
  try{request=fn(tx.objectStore('work'))}catch(e){tx.abort();reject(e);return}
  tx.oncomplete=()=>resolve(request?.result)
 })
}
function archive(){return Journal.archive()}
let switching=false
// A single confirmation protects unsaved work. It never deletes an album entry.
function confirmDiscard(proceed,back,merge=false){
 modal(merge?'원본을 보관하지 않고 합칠까요?':'지금 그림을 버릴까요?',`<div class="miniPrompt workDecision">
  <img id="decisionPreview" alt="지금 그리는 그림">
  <strong id="decisionTitle"></strong>
  <p>${merge?'보이는 그림만 남고 지금의 층과 편집 기록은 사라져요.':'보관하지 않은 내용은 <b>되돌릴 수 없어요.</b>'}<br>예전에 보관한 그림과 저장한 파일은 그대로 남아요.</p>
  <button id="undoDiscard">돌아가기</button>
  <button id="discardNow" class="discardChoice">${merge?'보관하지 않고 합치기':'네, 버릴게요'}</button>
 </div>`)
 $('decisionPreview').src=thumbnail().src;$('decisionTitle').textContent=doc.title
 on('undoDiscard',back);on('discardNow',proceed)
}
function askBeforeSwitch(failed=false){
 // Await the same dialog so dependent actions (e.g. opening the cutout editor)
 // run only after the requested drawing has successfully replaced the old one.
 dialog.classList.remove('working');dialog.setAttribute('aria-busy','false')
 return new Promise(resolve=>{
  let settled=false
  function finishChoice(value){
   if(settled)return
   settled=true;dialog.onclose=null
   resolve(value)
  }
  function cancelChoice(){finishChoice('cancel');dialog.close()}
  function render(){
   const title=failed?'보관하지 못했어요':'지금 그림을 어떻게 할까요?'
   modal(title,`<div class="miniPrompt workDecision">
    <img id="decisionPreview" alt="지금 그리는 그림">
    <strong id="decisionTitle"></strong>
    <p>${failed?'작품 파일로 저장하거나, 보관하지 않고 넘어갈 수 있어요.':'보관하면 ‘내 그림’에서 다시 열 수 있어요.'}</p>
    ${failed?'<button id="keepLocal" class="primary">작품 파일로 저장</button>':'<button class="primary" id="keepCurrent">보관하고 계속</button>'}
    <button id="leave" class="discardChoice">버리고 계속</button>
    <button id="stay">취소</button>
   </div>`)
   $('decisionPreview').src=thumbnail().src;$('decisionTitle').textContent=doc.title
   if(failed)on('keepLocal',()=>finishChoice('file'))
   else on('keepCurrent',()=>finishChoice('keep'))
   on('stay',cancelChoice)
   on('leave',()=>confirmDiscard(()=>finishChoice('discard'),render))
  }
  render()
  dialog.onclose=()=>{if(!dialog.open)finishChoice('cancel')}
 })
}
async function switchWork(data,actions=[],decision='ask',state=null,afterInstall=null){
 if(switching)return false
 switching=true;finish();cancel()
 try{
  const hasWork=doc&&!isPristine()
  if(decision==='ask')decision=hasWork?await askBeforeSwitch():'empty'
  if(decision==='cancel')return false
  dialog.classList.add('working')
  await Journal.flush()
  if(decision==='keep'&&hasWork){
   try{await archive()}catch{
    decision=await askBeforeSwitch(true)
    if(decision==='file'){saveWork();return false}
    if(decision!=='discard')return false
    dialog.classList.add('working')
   }
  }
  // install prepares the next bitmap off screen. Never delete the draft
  // up front. A failed decode must leave the old canvas and journal intact.
  await install(data,actions)
  if(state)restoreDesk(state)
  if(afterInstall)afterInstall()
  await save();dialog.close()
  if(unsaved)note('자동 저장이 안 돼 다시 열면 이전 그림이 보일 수 있어요. 새 그림은 파일로 저장해 주세요.',5500)
  return true
 }catch{dialog.close();note('그림을 열 수 없어요. 다시 시도해 주세요.');return false}
 finally{dialog.classList.remove('working');switching=false}
}
function renameWork(){
 modal('그림 이름 바꾸기','<div class="rename"><input id="workName" aria-label="그림 이름" maxlength="64"><button class="primary" id="rename">이름 저장</button></div>')
 const name=$('workName');name.value=doc.title
 on('rename',()=>{
  if(!name.value.trim()){name.focus();return}
  doc.title=$('title').textContent=name.value.trim().slice(0,64);save();dialog.close();note('그림 이름을 바꿨어요')
 })
 name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('rename').click()}
}
async function openAlbum(){
 modal('내 그림','<div class="now"><img id="cover" alt=""><div><small>그리는 중</small><button id="editTitle"></button></div></div><div class="studioLinks"><button id="loadWork">파일 열기 · .impasto</button><button id="duplicate">복사해서 그리기</button></div><h3>이어 그리기</h3><div class="sheets album" id="pieces"></div><p id="albumInfo">여기서 이어 그릴 수 있어요. 기기를 옮기기 전에 전체 백업을 받아 주세요.</p><button id="keepWork">작품 파일 저장</button><button id="vaultBtn" class="vaultLink">'+icon('save')+'저장 공간 · 전체 백업</button>')
 on('vaultBtn',openVault);on('keepWork',saveWork);on('loadWork',chooseWork);on('editTitle',renameWork)
 const pieces=$('pieces'),info=$('albumInfo')
 $('cover').src=thumbnail().src;$('editTitle').textContent=doc.title+' · 이름 바꾸기'
 on('duplicate',async()=>{
  const copy={...doc,uid:newID(),title:doc.title.slice(0,39)+' 사본'}
  delete copy.workId
  if(await switchWork(copy,historyList.slice(),'keep'))note('사본에 이어 그려 보세요')
 })
 try{
  const rows=await Journal.tiles()
  if(!pieces.isConnected)return
  for(let tile of rows.filter(t=>t.uid!==doc.uid).sort((a,b)=>b.time-a.time)){
   const card=document.createElement('div'),button=document.createElement('button'),img=new Image(),label=document.createElement('span'),remove=document.createElement('button')
   img.src=tile.src;img.alt='';label.textContent=tile.title
   button.append(img,label);if(tile.bytes){const sz=document.createElement('small');sz.textContent='약 '+prettyBytes(tile.bytes);button.append(sz)}remove.textContent='삭제';remove.setAttribute('aria-label',tile.title+' 삭제')
   card.append(button,remove);pieces.append(card)
   button.onclick=async()=>{
    button.disabled=true
    try{
     const work=await Journal.open(tile.uid)
     if(pieces.isConnected&&dialog.open)await switchWork(work.doc,work.actions,'ask',work.desk)
    }catch{info.textContent='이 그림은 지금 열 수 없어요.'}finally{button.disabled=false}
   }
   remove.onclick=()=>{
    modal('보관한 그림을 지울까요?','<img id="preview" alt=""><p id="deleteText"></p><button id="keep" class="primary">남겨 두기</button><button id="removePiece">이 그림 삭제</button>')
    $('preview').src=tile.src;$('deleteText').textContent='‘'+tile.title+'’을 삭제하면 다시 열 수 없어요.'
    on('keep',openAlbum)
    on('removePiece',async()=>{
     try{
      await Journal.remove(tile.uid)
      await openAlbum()
     }catch{dialog.close();note('그림을 지우지 못했어요')}
    })
   }
  }
  if(!pieces.childElementCount)info.textContent='새 작품을 시작할 때 보관을 고르면 여기에 남아요. 이 브라우저의 데이터를 지우면 그림도 사라져요.'
 }catch{info.textContent='이 브라우저에서는 보관함을 열 수 없어요. PNG로 저장해 주세요.'}
}
on('album',openAlbum)

;
'use strict'
// All paths use the same 100-unit square in the picker and the paint engine.
// The first pigment is replaceable. Details stay legible in custom colours.
const stampGroups=[
 ['모양',['star','heart','flower','paw','music','cloud']],
 ['하늘',['sun','moon','rainbow','planet','rocket','spark']],
 ['자연',['butterfly','bee','leaf','pine','mushroom','tulip']],
 ['동물',['cat','bunny','fish','whale','bear','frog']]
]
const stickerParts=(()=>{
 const dot=(x,y,r)=>'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 -'+2*r+' 0Z'
 const dark='#39324b',cream='#fff6d9',white='#ffffff',pink='#ff8891',yellow='#ffca39',green='#59b88a'
 const cheeks=(y,g=20)=>[pink,dot(50-g,y,5)+dot(50+g,y,5)]
 const eyes=(y,g=13)=>[dark,dot(50-g,y,3.5)+dot(50+g,y,3.5)]
 const smile=y=>[dark,'M43 '+y+'q7 6 14 0q-7 15 -14 0Z']
 const glint=(x,y,s)=>'M'+x+' '+(y-s)+'q0 '+s+' '+s+' '+s+'q-'+s+' 0 -'+s+' '+s+'q0 -'+s+' -'+s+' -'+s+'q'+s+' 0 '+s+' -'+s+'Z'
 const all={}
 function add(id,title,base,path,...accents){
  if(title)motifs[id]=[title,base,path]
  all[id]=[[base,path],...accents]
 }
 const old=(id,...accents)=>add(id,null,motifs[id][1],motifs[id][2],...accents)
 old('star',cheeks(57,17),eyes(48,12),smile(56))
 old('heart',['#ffceca','M14 33Q16 13 36 18Q22 20 14 33Z'],eyes(43),smile(53))
 old('flower',[yellow,dot(50,50,17)],[cream,dot(44,45,5)])
 old('paw',[cream,'M50 81C26 67 45 59 50 67C55 59 74 67 50 81Z'])
 old('music',[cream,glint(53,20,7)+glint(15,30,12)])
 old('cloud',cheeks(61,23),eyes(54,15),smile(61))
 const rays=Array.from({length:12},(_,i)=>{
  const a=tau*i/12,p=(r,t)=>[50+r*Math.cos(t),50+r*Math.sin(t)].map(Math.round).join(' ')
  return 'M'+p(36,a-.15)+'L'+p(49,a)+'L'+p(36,a+.15)+'Z'
 }).join('')
 add('sun','햇님',yellow,dot(50,50,32),['#ff973f',rays],cheeks(56,19),eyes(47),smile(56))
 add('moon','달님','#ffdc73','M65 4A46 46 0 1 0 96 66Q31 76 65 4Z',
  ['#b599ff',glint(78,32,17)+glint(91,11,6)],[dark,'M18 49Q26 55 34 48Q27 64 18 49Z'],[pink,dot(26,61,5)])
 const bands=['#ff8177','#ffb14c','#f8df68','#67c995','#619df4','#a990f5']
 const arc=r=>'M'+(50-r)+' 72a'+r+' '+r+' 0 0 1 '+2*r+' 0h-6a'+(r-6)+' '+(r-6)+' 0 0 0 -'+(2*r-12)+' 0Z'
 add('rainbow','무지개',bands[0],arc(48),...bands.slice(1).map((c,i)=>[c,arc(42-6*i)]),
  ['#dcf5ff','M11 84C-4 83 -1 66 10 67C14 54 32 57 32 69C46 66 48 82 35 84ZM65 84C51 82 54 67 68 69C68 57 85 54 90 67C101 66 104 83 89 84Z'])
 add('planet','행성','#9b88ec',dot(50,50,34),['#7158c3','M21 33Q45 52 78 31L81 38Q50 60 18 41ZM29 76Q55 77 83 57L78 69Q61 83 40 82Z'],
  ['#ffcb81','M16 50C-29 93 137 22 80 31L76 27C154 10 -26 120 15 44Z'],[cream,glint(14,18,10)+dot(45,27,4)+glint(86,77,9)])
 add('rocket','로켓','#ff715f','M25 40Q6 44 2 66L27 61ZM58 72L54 98Q76 90 78 61ZM45 25Q68 2 96 5Q98 30 78 53Z',
  [yellow,'M19 64Q6 73 4 96Q23 93 37 80Z'],['#e4f2ff','M18 54L41 78Q63 71 83 42L58 17Q31 32 18 54Z'],
  ['#5a649c',dot(56,44,13)+'M17 58L37 79L31 84L12 64Z'],['#64dbed',dot(56,44,9)],[white,dot(53,41,3)])
 add('spark','반짝별','#f9be39',glint(41,54,40),['#fc889b',glint(77,20,17)],['#84d4ff',glint(83,81,13)],[cream,glint(41,54,19)])
 add('butterfly','나비','#f597c6','M50 47C12 -18 -16 31 20 53C-4 85 29 103 50 62C71 103 104 85 80 53C116 31 88 -18 50 47Z',
  ['#a56ac7',dot(24,36,11)+dot(76,36,11)],[cream,dot(27,66,8)+dot(73,66,8)+dot(21,32,4)+dot(79,32,4)],
  [dark,'M46 39Q41 68 50 77Q59 68 54 39L67 20L52 34L48 34L33 20Z'],[dark,dot(50,41,6)])
 add('bee','꿀벌','#ffcf45','M10 55Q11 29 51 29C95 29 101 82 54 84Q14 86 10 55Z',
  ['#c1edff','M39 31C-1 15 36 -11 46 27C64 -16 93 25 54 31Z'],
  [dark,'M26 36Q16 54 27 78L39 83Q24 54 39 31ZM45 30Q35 58 48 84H58Q45 63 54 29ZM11 50L1 58L13 62Z'+dot(72,50,4)],
  [pink,dot(71,63,6)])
 add('leaf','나뭇잎',green,'M17 81Q-3 18 91 6Q95 88 17 81Z',
  ['#317e5b','M8 89L73 26L13 97ZM35 66L26 37L39 60L66 60Z'],['#c5ee8c','M44 47L43 27L48 44L76 40Z'])
 add('pine','나무','#35ae87','M50 3L76 41H65L87 64H73L95 85H5L27 64H13L35 41H24Z',
  ['#955340','M43 85H57V98H43Z'],['#9ddd94','M50 3L76 41Q54 31 24 41Z'],[yellow,dot(33,57,5)+dot(67,72,5)],['#fc8487',dot(53,33,5)+dot(40,75,5)])
 add('mushroom','버섯','#fa7267','M6 57C-5 38 23 5 50 5C77 5 105 38 94 57Q77 68 6 57Z',
  [cream,'M34 58Q9 100 50 95Q91 100 66 58Z'+dot(29,34,9)+dot(54,21,7)+dot(73,41,11)],eyes(72,10),smile(79))
 add('tulip','튤립','#ff839d','M50 59Q15 58 18 9L36 23L50 3L64 23L82 9Q85 58 50 59Z',
  ['#dc4e79','M18 9Q23 49 50 59Q56 26 18 9Z'],[green,'M47 59V81Q36 62 9 62Q14 95 50 96Q86 95 91 58Q73 58 53 77V59Z'])
 add('cat','고양이','#ffb459','M12 38L14 6L38 22Q50 20 62 22L86 6L88 38C113 108 -13 108 12 38Z',
  [pink,'M21 33L21 19L32 27ZM79 33V19L68 27Z'],['#d47d46','M38 23L42 36L45 22ZM49 21L53 38L57 22Z'],
  [cream,dot(50,66,17)],cheeks(61,27),eyes(51,17),[dark,'M44 60H56L50 67ZM24 61L0 56L0 59ZM24 66L1 69V73ZM76 61L100 56V59ZM76 66L99 69V73Z'])
 add('bunny','토끼','#fff0df','M20 43C-3 -10 34 -15 42 36H58C66 -15 103 -10 80 43C132 113 -32 113 20 43Z',
  [pink,'M26 39Q13 -9 36 37ZM74 39Q87 -9 64 37Z'],cheeks(69,24),eyes(60,16),smile(69))
 add('fish','물고기','#52bddc','M74 40L98 21L92 51L98 80L74 60C20 125 -35 0 45 19Q62 21 74 40Z',
  ['#2a7fac','M36 44Q55 43 50 65Q38 59 36 44Z'],[cream,dot(23,44,10)],[dark,dot(21,44,5)],['#9ce4ee',dot(12,12,6)+dot(28,5,4)])
 add('whale','고래','#628fe5','M4 60C7 16 52 21 65 52Q86 75 82 43Q66 39 67 25Q78 21 85 33Q93 16 99 23Q99 40 90 43Q96 92 48 92Q6 94 4 60Z',
  ['#c3eeff','M6 69Q36 99 81 80Q31 110 6 69ZM32 23Q10 11 17 5Q28 1 32 23ZM37 23Q40 1 50 5Q57 11 37 23Z'],[dark,dot(25,53,4)],[pink,dot(32,64,6)])
 add('bear','곰','#bc8057','M11 43C-12 11 22 -7 35 17Q50 11 65 17C78 -7 112 11 89 43C108 111 -8 111 11 43Z',[cream,dot(50,66,17)],eyes(49,17),[dark,dot(50,61,6)],smile(69))
 add('frog','개구리','#88cc60','M6 53C-2 18 23 1 42 20H58C77 1 102 18 94 53Q100 92 50 92Q0 92 6 53Z',
  [white,dot(26,32,13)+dot(74,32,13)],eyes(32,24),cheeks(57,29),smile(61))
 all.bubble=[['#80ceff',dot(50,50,46)+dot(50,50,41)],['#ffa9cd','M12 60Q25 98 66 87Q32 93 12 60Z'],['#9be6f4','M13 41Q16 9 57 14Q27 14 13 41Z'],[white,dot(27,32,7)+dot(42,22,3)+glint(77,60,9)]]
 all.flake=[['#91d9fa',Array.from({length:6},(_,i)=>{
  const v=(x,y)=>[50+x*Math.cos(i*tau/6)-y*Math.sin(i*tau/6),50+x*Math.sin(i*tau/6)+y*Math.cos(i*tau/6)].map(Math.round).join(' ')
  return 'M'+[[0,-3],[22,-3],[30,-16],[36,-14],[30,-3],[46,-3],[46,3],[30,3],[36,14],[30,16],[22,3],[0,3]].map(a=>v(...a)).join('L')+'Z'
 }).join('')],[white,dot(50,50,6)]]
 all.diamond=[[yellow,glint(50,50,48)],[cream,glint(50,50,20)]]
 return all
})()
function stickerSVG(id,tint){
 return '<svg viewBox="0 0 100 100" aria-hidden="true">'+stickerParts[id].map(([c,path],i)=>'<path fill="'+(!i&&tint?tint:c)+'" fill-rule="evenodd" d="'+path+'"/>').join('')+'</svg>'
}

;
'use strict'
const tips={
 starshower:'검은 밤하늘에 무지개를 그려 보세요',mandala:'점선 사이에 그리면 무늬가 피어나요',
 rainbow:'길게 그을수록 무지개색으로 변해요',mirror:'한쪽에 그리면 반대편에도 나타나요',petals:'가운데에서 바깥으로 그려 보세요',
 starlight:'밤하늘에 반짝이는 별을 뿌려 보세요',bubbles:'손가락을 따라 비눗방울이 떠올라요',garland:'알록달록 작은 꽃이 피어나요',
 stream:'손을 움직여 두 가지 색 리본을 만들어요',confetti:'색종이를 흩뿌려 축하해요',snow:'하늘에서 눈꽃이 내려요'
}
const startingSizes={starshower:16,mandala:9,mirror:14,petals:14,rainbow:24,starlight:78,bubbles:110,garland:88,stream:55,confetti:95,snow:84}
let wonderSizes={...startingSizes},stampTint=false,stampTrail=false,lastStamp='star'
const isTrail=()=>magic.startsWith('stamp:')||['starlight','bubbles','garland','stream','confetti','snow'].includes(magic)
const festival=['#ff657b','#ffb342','#5bcca0','#62bdf5','#b697ff','#ff95d6']
function stampMenu(){
 let group=-1,tint=stampTint,trail=stampTrail
 modal('도장 고르기',`<div class="stampTabs seg"><button id="allStamps">전체</button>${stampGroups.map(([name],i)=>'<button id="group'+i+'">'+name+'</button>').join('')}</div>
 <div class="toyGrid" id="stickerGrid"></div>
 <div class="stampOptions"><div class="seg"><button id="asIs">원래 색</button><button id="tinted"><i></i>내 색</button></div>
 <div class="seg"><button id="solo">하나씩</button><button id="repeat">줄줄이</button></div></div>
 <p id="stampHelp"></p>`)
 function refresh(){
  $('allStamps').setAttribute('aria-pressed',group===-1)
  on('allStamps',()=>{group=-1;refresh()})
  stampGroups.forEach((g,i)=>{
   $('group'+i).setAttribute('aria-pressed',group===i)
   on('group'+i,()=>{group=i;refresh()})
  })
  for(const [id,active] of [['asIs',!tint],['tinted',tint],['solo',!trail],['repeat',trail]])$(id).setAttribute('aria-pressed',active)
  const ids=group<0?stampGroups.flatMap(g=>g[1]):stampGroups[group][1]
  $('stickerGrid').innerHTML=ids.map(id=>'<button id="stamp-'+id+'" aria-pressed="'+(magic==='stamp:'+id)+'">'+stickerSVG(id,tint?(color||lastInk):null)+motifs[id][0]+'</button>').join('')
  for(const id of ids)on('stamp-'+id,()=>{stampTint=tint;stampTrail=trail;activate('stamp:'+id)})
  $('stampHelp').textContent=trail?'모양을 고르고 쭉 밀어 보세요. 한 번에 되돌릴 수 있어요.':'모양을 고른 뒤 캔버스를 톡 눌러요.'
 }
 on('asIs',()=>{tint=false;refresh()});on('tinted',()=>{tint=true;refresh()})
 on('solo',()=>{trail=false;refresh()});on('repeat',()=>{trail=true;refresh()})
 refresh()
}
function wonderMenu(){
 const copies=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
 const star=(id,x,y,w)=>'<g transform="translate('+x+' '+y+') scale('+w/100+')">'+stickerSVG(id).replace(/^<svg[^>]*>|<\/svg>$/g,'')+'</g>'
 const art={
  mirror:'<path d="M43 26C0 4 1 89 43 76ZM57 26C100 4 99 89 57 76Z" fill="#83dbcc"/><path d="M50 5V95" stroke="#ccfff9" stroke-width="4" stroke-dasharray="7 6"/>',
  petals:copies(6,i=>'<ellipse rx="11" ry="21" cx="50" cy="26" fill="'+(i%2?'#f697aa':'#ffbc92')+'" transform="rotate('+60*i+' 50 50)"/>')+'<circle cx="50" cy="50" r="11" fill="#ffe6a4"/>',
  rainbow:star('rainbow',0,-2,100),
  starlight:star('spark',1,0,92)+star('diamond',6,6,22),
  bubbles:star('bubble',1,30,64)+star('bubble',54,4,45)+star('bubble',69,63,23),
  garland:star('flower',2,44,52)+star('flower',27,14,42).replace('#fca6da','#ff8d81')+star('flower',58,34,40).replace('#fca6da','#9984f5'),
  stream:'<path d="M14 66Q31 8 51 52T88 30" stroke="#fc868f" fill="none" stroke-width="22" stroke-linecap="round"/><path d="M14 66Q31 8 51 52T88 30" stroke="#ffd6b8" fill="none" stroke-width="7" stroke-linecap="round"/>',
  confetti:copies(12,i=>'<rect x="'+(10+i*23%79)+'" y="'+(16+i*37%66)+'" width="9" height="18" rx="4" fill="'+festival[i%6]+'" transform="rotate('+(i*41%70-35)+' 50 50)"/>'),
  snow:star('flake',1,2,73)+star('flake',54,55,42)
 }
 modal('신기한 펜',Patterns.cards()+'<div class="toyGrid" id="wonderGrid">'+Object.entries(art).map(([id,pic])=>'<button id="magic-'+id+'" aria-pressed="'+(magic===id)+'"><svg viewBox="0 0 100 100">'+pic+'</svg>'+specials[id]+'</button>').join('')+'</div><p>마음에 드는 펜을 고르고 길게 그어 보세요.</p>')
 on('magic-starshower',Patterns.stars);on('magic-mandala',Patterns.menu)
 for(const id of Object.keys(art))on('magic-'+id,()=>activate(id))
}
function drawTrail(q,power,from){
 const p=point(q,0,power),size=p.r*2
 const zone=paint.zones?.[Math.floor(down.start.y)*paint.w+Math.floor(down.start.x)]
 function apply(op){
  if(op.r<=0)return
  const from=op.from||op,pad=op.r+5
  const l=Math.max(0,Math.floor(Math.min(op.x,from.x)-pad)),t=Math.max(0,Math.floor(Math.min(op.y,from.y)-pad))
  const r=Math.min(paint.w,Math.ceil(Math.max(op.x,from.x)+pad)),b=Math.min(paint.h,Math.ceil(Math.max(op.y,from.y)+pad))
  if(l>=r||t>=b)return
  if(zone&&!magic.startsWith('stamp'))op.zone=zone
  paint.impact(op);down.list.push(op);paint.lightLine(from,op,pad)
 }
 if(magic==='stream'){
  const base=p.color||paint.sample(q.x,q.y)
  apply({...p,from,color:base,begin:!down.list.length,ribbon:true})
  return
 }
 const stamp=magic.startsWith('stamp')
 const rand=rng(p.seed)
 function dab(x,y){
  const design=(id,x,y,d,c)=>apply({...p,x,y,r:Math.max(1,d)/2,stamp:id,design:true,tint:!!c,color:c||p.color})
  if(stamp){design(magic.slice(6),x,y,size,stampTint?p.color:null);return}
  const sx=x+size*(rand()-.5)*.56,sy=y+size*(rand()-.5)*.56
  const d=size*(.5+.5*rand()),c=hex(festival[Math.floor(rand()*festival.length)])
  if(magic==='confetti'){
   for(let i=0;i<3;i++){
    const u=x+(rand()-.5)*size,v=y+(rand()-.5)*size,a=rand()*tau
    apply({...p,x:u,y:v,r:Math.max(.7,d*.065),from:{x:u+d*.14*Math.cos(a),y:v+d*.14*Math.sin(a)},color:hex(festival[Math.floor(rand()*festival.length)])})
   }
  }else if(magic==='starlight'){
   design('diamond',sx,sy,d*.94,rand()>.65?c:null)
   design('diamond',x+.43*size,y-size*.28,d*.36,hex('#ff987e'))
  }else if(magic==='garland')design('flower',sx,sy,d,c)
  else if(magic==='bubbles')design('bubble',sx,sy,d)
  else if(magic==='snow')design('flake',sx,sy,d)
 }
 // Place marks at even canvas-space intervals regardless of input event rate.
 if(!down.list.length)dab((from||q).x,(from||q).y)
 if(!from)return
 const dx=q.x-from.x,dy=q.y-from.y,length=Math.hypot(dx,dy)
 const step=Math.max(5,size*(stamp?1.08:magic==='confetti'?.38:.77))
 let d=down.nextDab??step
 for(;d<=length;d+=step)dab(from.x+dx*d/length,from.y+dy*d/length)
 down.nextDab=d-length
}
$('tools').append($('pickInk'))
$('stampTool').innerHTML=stickerSVG('star')+'도장'
$('wonderTool').innerHTML=stickerSVG('rainbow')+'신기한 펜'
on('stampTool',stampMenu)
on('wonderTool',wonderMenu)

;
'use strict'
const Patterns=(()=>{
 const defaults={type:'prism',count:8,cx:.5,cy:.5,lines:true,stroke:'smooth',spectrum:false}
 const skyDefault={style:0,density:55,cycle:460}
 const modes={prism:'만화경',spin:'회전',cross:'네 거울',tiles:'타일'}
 const counts=[3,4,5,6,8,10,12]
 const valid=v=>v&&Object.hasOwn(modes,v.type)&&counts.includes(v.count)&&
  [v.cx,v.cy].every(a=>Number.isFinite(a)&&a>=.20&&a<=.80)&&[v.lines,v.spectrum].every(x=>typeof x==='boolean')&&
  ['smooth','dash','dot'].includes(v.stroke)
 const validSky=v=>v&&[0,1,2].includes(v.style)&&Number.isInteger(v.density)&&v.density>=0&&v.density<=100&&Number.isInteger(v.cycle)&&v.cycle>=160&&v.cycle<=1200
 const rangeButton=(id,label,on)=>'<button id="'+id+'" aria-pressed="'+on+'">'+label+'</button>'
 function cards(){
  return `<div class="specialCards">
   <button id="magic-starshower" aria-pressed="${magic==='starshower'}"><svg viewBox="0 0 216 78" aria-hidden="true">
   <defs><linearGradient id="spectral" gradientUnits="userSpaceOnUse" x1="18" x2="192">${['#ff6894','#ffc358','#b9fc57','#52ffc3','#48bfff','#a268ff','#ff4bd7'].map((c,i)=>'<stop offset="'+i/6+'" stop-color="'+c+'"/>').join('')}</linearGradient></defs>
   <g stroke="url(#spectral)" fill="none" stroke-linecap="round"><path stroke-width="4" d="M20 55 Q45 7 65 35 T109 32 T149 43 Q174 71 193 24"/><path stroke-width="1.4" d="M24 61 Q45 16 64 43 T110 41 T149 51 Q175 78 196 34"/></g>
   <g fill="#fff3c1">${[[31,19,1],[96,57,.8],[161,15,1.4],[202,55,.6],[74,20,.5]].map(([x,y,r])=>'<path transform="translate('+x+' '+y+') scale('+r+')" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>').join('')}</g></svg>
   <strong>레인보우 스타샤워</strong><small>검은 종이 위에 별비</small></button>
   <button id="magic-mandala" aria-pressed="${magic==='mandala'}"><svg viewBox="0 0 216 78" aria-hidden="true">
   <g transform="translate(108 39)">${Array.from({length:12},(_,j)=>'<g transform="rotate('+j*30+')"><path d="M0-5 Q-14-26 0-37 Q14-26 0-5" stroke="#9ff4e7" fill="#25756e" stroke-width="1.4"/><path d="M0-8 Q-7-16 0-26 Q7-16 0-8" fill="#ffcb75"/><circle cx="10" cy="-33" r="2" fill="#fda7c3"/></g>').join('')}<circle r="9" fill="#ff878e" stroke="#ffd587" stroke-width="3"/></g></svg>
   <strong>만다라</strong><small>한 줄로 피어나는 꽃</small></button></div>`
 }
 function copies(o,x,y,w,h){
  const a=o.cx*w,b=o.cy*h,u=x-a,v=y-b
  if(o.type==='cross')return [[x,y],[a-u,y],[x,b-v],[a-u,b-v]]
  const result=[]
  if(o.type==='tiles'){
   const dx=w/3,dy=h/3
   for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)result.push([x+i*dx,y+j*dy])
   return result
  }
  for(let j=0;j<o.count;j++){
   const angle=tau*j/o.count,c=Math.cos(angle),s=Math.sin(angle)
   result.push([a+c*u-s*v,b+s*u+c*v])
   if(o.type==='prism')result.push([a-c*u-s*v,b-s*u+c*v])
  }
  return result
 }
 function axes(ctx,o,w,h){
  if(!o.lines)return
  ctx.save();ctx.beginPath()
  const x=o.cx*w,y=o.cy*h
  if(o.type==='tiles'){
   for(const f of [1/3,2/3]){
    ctx.moveTo(f*w,0);ctx.lineTo(f*w,h);ctx.moveTo(0,f*h);ctx.lineTo(w,f*h)
   }
  }else{
   const n=o.type==='cross'?4:o.count*(o.type==='prism'?2:1)
   for(let i=0;i<n;i++){
    const a=tau*i/n
    ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(a)*(w+h),y-Math.cos(a)*(w+h))
   }
  }
  const q=Math.max(w,h)/800
  ctx.setLineDash([5*q,6*q]);ctx.strokeStyle='#ffffffa8';ctx.lineWidth=2.7*q;ctx.stroke()
  ctx.strokeStyle='#4277a7b0';ctx.lineWidth=1.25*q;ctx.stroke()
  if(o.type!=='tiles'){
   ctx.beginPath();ctx.arc(x,y,q*4,0,tau);ctx.fillStyle='#f5784f';ctx.fill()
  }
  ctx.restore()
 }
 function guide(){
  const o=doc.rosette||defaults,holder=$('axis')
  holder.replaceChildren()
  if(!o.lines)return
  const k=Math.min(1,1280/Math.max(paint.w,paint.h)),c=canvas(Math.max(1,Math.round(paint.w*k)),Math.max(1,Math.round(paint.h*k)))
  axes(c.getContext('2d'),o,c.width,c.height);holder.append(c)
 }
 function hue(n){
  return [0,120,240].map(m=>Math.round(36+204*clamp((Math.abs((n+360-m)%360-180)-60)/60)))
 }
 function mandala(o,op,a,b,stroke,emit){
  const w=paint.w,h=paint.h,dist=Math.hypot(b.x-a.x,b.y-a.y)
  let length=stroke.travelled||0
  const period=Math.max(10,op.r*(o.stroke==='dot'?3.1:8))
  function pair(t0,t1){
   const start=copies(o,a.x+(b.x-a.x)*t0,a.y+(b.y-a.y)*t0,w,h)
   const end=copies(o,a.x+(b.x-a.x)*t1,a.y+(b.y-a.y)*t1,w,h)
   const source=paint.zones?copies(o,stroke.start.x,stroke.start.y,w,h):null
   for(let j=0;j<end.length;j++){
    const [x,y]=end[j],[u,v]=start[j]
    const p={...op,x,y,from:{x:u,y:v}}
    if(o.spectrum)p.color=hue((length+t0*dist)*.52%360)
    if(source){
     const [sx,sy]=source[j].map(Math.floor)
     p.zone=sx>=0&&sx<w&&sy>=0&&sy<h?paint.zones[sy*w+sx]:0
     if(!p.zone)continue
    }
    emit(p)
   }
  }
  if(o.stroke==='smooth'||!dist)pair(0,1)
  else{
   const onLength=o.stroke==='dot'?0:period*.55
   for(let d=Math.floor(length/period)*period;d<=length+dist;d+=period){
    if(d+onLength<length)continue
    pair(Math.max(0,(d-length)/dist),Math.min(1,(d+onLength-length)/dist))
   }
  }
  stroke.travelled=length+dist
 }
 function shower(o,p,a,b,stroke,emit){
  const len=Math.hypot(b.x-a.x,b.y-a.y),offset=stroke.travelled||0
  stroke.tint??=p.seed%360
  const hue=(stroke.tint+offset*360/o.cycle)%360
  const core=Math.min(400,p.r*1.86)
  emit({...p,from:a,r:core,prism:[hue,len*360/o.cycle,o.style]})
  if(o.density){
   const random=rng(p.seed),spacing=Math.max(8,p.r*2.5)*(116-o.density)/50
   let d=stroke.nextStar??0
   for(;d<=len;d+=spacing*(.55+random()*.9)){
    const t=len?d/len:1
    const angle=random()*tau,rad=(core+4)*(.6+random()*2.45)
    const big=random()<.26
    const x=a.x+(b.x-a.x)*t+rad*Math.cos(angle),y=a.y+(b.y-a.y)*t+rad*Math.sin(angle)
    const r=Math.min(235,Math.max(1.6,(p.r+3)*(big?.86+random()*1.2:.18+random()*.38)))
    emit({...p,x,y,r,prism:[(hue+d*360/o.cycle+random()*74)%360,0,big?3:4]})
   }
   stroke.nextStar=d-len
  }
  stroke.travelled=offset+len
 }
 function draw(q,power,from){
  const p=point(q,0,power),w=paint.w,h=paint.h
  p.color=p.color||paint.sample(q.x,q.y)
  const emit=op=>{
   const a=op.from||op,pad=op.r+5
   if(down.list.length>=24000||Math.min(a.x,op.x)-pad>=w||Math.min(a.y,op.y)-pad>=h||
    Math.max(a.x,op.x)+pad<0||Math.max(a.y,op.y)+pad<0)return
   paint.impact(op);down.list.push(op);paint.lightLine(a,op,pad)
  }
  if(magic==='starshower')shower(doc.starSky||skyDefault,p,from||q,q,down,emit)
  else mandala(doc.rosette||defaults,p,from||q,q,down,emit)
 }
 function skyPreview(c,o){
  const w=c.width=720,h=c.height=374
  const v=new Paint(c,w,h,new Uint8ClampedArray(w*h*4))
  v.flat=true
  const stroke={tint:314},emit=p=>v.impact(p)
  const rand=rng(20)
  for(let j=0;j<3;j++){
   let a
   stroke.nextStar=0
   const isStar=j===2
   for(let k=0;k<=(isStar?10:140);k++){
    const t=k/140,r=k%2?47:101,ang=k*Math.PI/5
    const b=isStar?{x:536+r*Math.sin(ang),y:148-r*Math.cos(ang)}:
      {x:56+594*t,y:225-82*Math.sin(6*t)+48*Math.sin(13*t)+j*32}
    if(a)shower(o,{...b,tool:5,a:0,r:isStar?4.1:j?2.6:7,color:[255,255,255],seed:rand()*4294967295>>>0},a,b,stroke,emit)
    a=b
   }
  }
  v.light()
 }
 function stars(){
  const o={...(doc.starSky||skyDefault)}
  const same=()=>doc.manual&&!doc.template&&doc.mode==='paper'&&doc.paper==='#000000'&&!doc.layers.isolate
  modal('레인보우 스타샤워',`<div class="patternRoom">
   <canvas id="skyDemo" aria-label="스타샤워 펜 미리보기"></canvas><section>
   <div class="patternButtons">${['별비','오로라','스크래치'].map((v,i)=>rangeButton('glow'+i,v,i===o.style)).join('')}</div>
   <div id="sparkRanges"></div><p>${same()?'이 밤하늘에 이어 그려요.':'검은 새 종이에 별을 그려요.'}</p>
   <button class="primary" id="openSky">${same()?'이어서 그리기':'검은 종이에 그리기'}</button>
   <button id="backToPens">펜 고르기</button></section></div>`)
  function refresh(){
   for(let i=0;i<3;i++)$('glow'+i).setAttribute('aria-pressed',o.style===i)
   skyPreview($('skyDemo'),o)
  }
  for(let i=0;i<3;i++)on('glow'+i,()=>{o.style=i;refresh()})
  let pending=false
  function update(){
   if(pending)return
   pending=true
   requestAnimationFrame(()=>{pending=false;if($('skyDemo'))refresh()})
  }
  $('sparkRanges').append(range('densityStars','별의 양',o.density,0,100,'%',n=>{o.density=n;update()}),
   range('rainbowCycle','무지개 한 바퀴',o.cycle,160,1200,' px',n=>{o.cycle=n;update()}))
  on('openSky',()=>{
   if(!same())return fresh('starshower',o,'screen')
   doc.starSky={...o};activate('starshower');save()
  })
  on('backToPens',wonderMenu);refresh()
 }
 function preview(c,o){
  const w=c.width=c.height=540,ctx=c.getContext('2d')
  ctx.fillStyle='#fffaf3';ctx.fillRect(0,0,w,w)
  const n=o.type==='tiles'?3:1
  const size=(o.type==='cross'?195:219)/n
  const cx=n===3?270:o.cx*w,cy=n===3?270:o.cy*w
  const width=size*Math.min(.33,Math.PI/(o.count*(o.type==='prism'?2:1))*.8)
  const multi=(x,y)=>copies(o,cx+x,cy-y,w,w)
  ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=n===3?2.2:3.9
  ctx.setLineDash(o.stroke==='dash'?[11,7]:o.stroke==='dot'?[.1,7]:[])
  for(let j=0;j<4;j++){
   const list=[]
   for(let k=0;k<=68;k++){
    const t=tau*k/68,s=Math.sin(t),co=Math.cos(t)
    const y=[.58+.39*co,.49+.25*co,.84+.10*co,.3+.12*co][j]
    const x=[(.83+.65*s)*(.76+co*.3),.64+.36*s,1.84+.19*s,.19*s][j]
    list.push(multi(x*width,y*size))
   }
   for(let i=0;i<list[0].length;i++){
    ctx.beginPath();for(const line of list)ctx.lineTo(...line[i])
    ctx.strokeStyle=o.spectrum?'hsl('+((j*78+i*11)%360)+' 77% 48%)':['#095f66','#2ba191','#de8255','#da636a'][j]
    ctx.stroke()
   }
  }
  axes(ctx,o,w,w)
 }
 function badge(o){
  return o.type==='tiles'?'3×3':o.type==='cross'?'4':String(o.count)
 }
 function summary(o){
  if(o.type==='tiles')return '타일 · 3×3'
  if(o.type==='cross')return '네 거울 · 4갈래'
  return o.type==='prism'?'만화경 · '+o.count+'회 반복 · 반사 포함 '+2*o.count+'갈래':'회전 · '+o.count+'갈래'
 }
 function syncGear(){
  const o=doc.rosette||defaults,gear=$('roseGear')
  $('gearCount').textContent=badge(o)
  gear.classList.toggle('tiles',o.type==='tiles')
  gear.title='만다라 설정 · '+summary(o)
  gear.setAttribute('aria-label',gear.title);gear.hidden=false
 }
 // Preserve only the paper and drawing preferences. Never copy the old
 // layers, embedded photo, author, signature, undo history or document ID.
 function fresh(mode,options,shape='same',decision='ask'){
  const sky=mode==='starshower',ink=color
  const paper=sky?'#000000':shape==='same'&&doc.mode==='paper'?doc.paper:'#ffffff'
  let src
  if(shape==='screen')src=blankSheet().src
  else{
   let a=paint.w,b=paint.h
   while(b)[a,b]=[b,a%b]
   const c=shape==='square'?canvas(1,1):canvas(paint.w/a,paint.h/a),ctx=c.getContext('2d')
   ctx.fillStyle=paper;ctx.fillRect(0,0,c.width,c.height)
   src=c.toDataURL()
   c.width=c.height=1
  }
  const data={src,title:sky?'무지개 별밤':'나의 만다라',manual:true,paper,mode:'paper',cols:60,
   [sky?'starSky':'rosette']:{...options}}
  return switchWork(data,[],decision,null,()=>{
   if(shape==='same'&&ink)setColor(ink)
   activate(mode,true)
   note(sky?'새 밤하늘에 그려 보세요':'새 종이에 만다라를 그려 보세요')
  })
 }
 function newWork(){
  const mode=magic
  if(mode!=='mandala'&&mode!=='starshower')return gallery()
  const sky=mode==='starshower',o={...(sky?doc.starSky:doc.rosette)}
  const name=sky?'스타샤워':'만다라'
  modal(name+'를 계속할까요?',`<div class="miniPrompt">
   <div class="miniSample ${sky?'night':''}"><canvas id="${sky?'skyDemo':'roseDemo'}" aria-hidden="true"></canvas></div>
   <strong>${sky?'검은 종이 · '+['별비','오로라','스크래치'][o.style]:summary(o)}</strong>
   <p>같은 설정으로 새 종이를 열어요.</p>
   <button class="primary" id="sameMini">보관하고 ${name} 계속하기</button>
   <button id="discardMini" class="discardChoice">버리고 ${name} 계속하기</button>
   <button id="otherMini">다른 새 작품 고르기</button>
   <button id="cancelMini">지금 그림으로 돌아가기</button></div>`)
  if(sky)skyPreview($('skyDemo'),o)
  else preview($('roseDemo'),o)
  on('sameMini',()=>fresh(mode,o,'same','keep'))
  on('discardMini',()=>confirmDiscard(()=>fresh(mode,o,'same','discard'),newWork))
  on('otherMini',gallery);on('cancelMini',()=>dialog.close())
 }
 function confirmReset(o){
  modal('만다라를 새로 시작할까요?',`<div class="miniPrompt">
   <strong>${summary(o)}</strong>
   <p>다시 시작하면 <b>지금 종이에 그린 내용이 모두 지워져요.</b> 지금 그림을 ‘내 그림’에 남길지 골라 주세요.</p>
   <button class="primary" id="confirmRose">보관하고 새로 시작</button>
   <button id="discardRose" class="discardChoice">버리고 새로 시작</button>
   <button id="backRose">설정으로 돌아가기</button>
   <button id="cancelRose">취소</button></div>`)
  on('confirmRose',()=>fresh('mandala',o,'same','keep'))
  on('discardRose',()=>confirmDiscard(()=>fresh('mandala',o,'same','discard'),()=>confirmReset(o)))
  on('backRose',()=>menu(true,o));on('cancelRose',()=>dialog.close())
 }
 function menu(reset=false,draft=null){
  // Browser click handlers pass a MouseEvent as the first argument.
  reset=reset===true
  const o={...(draft||doc.rosette||defaults)}
  modal(reset?'만다라 다시 설정':'만다라',`<div class="roseStart">
   <button class="primary" id="keepRose">${reset?'새 설정으로 다시 시작':'그리기 시작'}</button>
   ${reset?'<small>다시 시작하면 현재 종이가 비워져요. 다음 화면에서 확인해요.</small>':''}
   </div><div class="patternRoom">
   <div><canvas id="roseDemo" aria-label="누르면 대칭 중심이 바뀌어요"></canvas><div class="patternButtons"><button id="homeRose">중심 맞추기</button><button id="guideRose">안내선</button></div></div>
   <section><div class="patternButtons graphModes">${Object.entries(modes).map(([k,v])=>rangeButton('graph'+k,v,false)).join('')}</div>
   <div id="repeatBox"><div class="patternButtons" id="rotations">${counts.map(n=>rangeButton('count'+n,n,false)).join('')}</div></div>
   <p id="roseHelp"></p>
   <div class="patternButtons">${['실선','긴 점선','점선'].map((v,i)=>rangeButton('lineStyle'+i,v,false)).join('')}</div>
   <div class="patternButtons"><button id="singleRose">내 색</button><button id="colorRose">무지개색</button></div>
   ${reset?'<button id="cancelGear">취소</button>':'<button id="newRose">정사각형 새 종이</button><button id="openPatterns">만다라 색칠 도안 3종</button>'}</section></div>`)
  const styles=['smooth','dash','dot'],demo=$('roseDemo')
  function refresh(){
   const active=(id,v)=>$(id).setAttribute('aria-pressed',v)
   for(const id of Object.keys(modes))active('graph'+id,o.type===id)
   for(const n of counts)active('count'+n,n===o.count)
   styles.forEach((s,i)=>active('lineStyle'+i,s===o.stroke))
   active('singleRose',!o.spectrum);active('colorRose',o.spectrum);active('guideRose',o.lines)
   const fixed=['tiles','cross'].includes(o.type)
   $('repeatBox').hidden=fixed;$('homeRose').disabled=o.type==='tiles'
   $('roseHelp').textContent=o.type==='tiles'?'그린 무늬가 가로세로 3칸씩 이어져요.':
    summary(o)+' · 미리보기에서 중심을 옮겨요.'
   preview(demo,o)
  }
  for(const id of Object.keys(modes))on('graph'+id,()=>{o.type=id;refresh()})
  for(const n of counts)on('count'+n,()=>{o.count=n;refresh()})
  styles.forEach((s,i)=>on('lineStyle'+i,()=>{o.stroke=s;refresh()}))
  on('guideRose',()=>{o.lines=!o.lines;refresh()});on('homeRose',()=>{o.cx=o.cy=.5;refresh()})
  on('singleRose',()=>{o.spectrum=false;refresh()});on('colorRose',()=>{o.spectrum=true;refresh()})
  demo.onpointerdown=e=>{
   if(o.type==='tiles')return
   const b=demo.getBoundingClientRect()
   o.cx=clamp((e.clientX-b.left)/b.width,.20,.80);o.cy=clamp((e.clientY-b.top)/b.height,.20,.80);refresh()
  }
  function begin(){
   if(doc.paper==='#000000'&&doc.mode==='paper'&&color==='#263247')setColor('#9ff4e7')
   doc.rosette={...o};activate('mandala');save()
  }
  on('keepRose',reset?()=>confirmReset(o):begin)
  if(reset)on('cancelGear',()=>dialog.close())
  else{
   on('newRose',()=>fresh('mandala',o,'square'))
   on('openPatterns',()=>sheets(true))
  }
  refresh()
 }
 return {newWork,syncGear,draw,cards,guide,menu,stars,copies,mandala,shower,valid,validSky,skyPreview,preview}
})()
on('roseGear',()=>{if(magic==='mandala')Patterns.menu(true)})

;
'use strict'
const shapeNames={line:'직선',oval:'동그라미',box:'네모',triangle:'세모'}
const isShape=()=>Object.prototype.hasOwnProperty.call(shapeNames,magic)
let solid=false,regular=false

// Both previews and recorded actions use exactly the same canvas-space path.
function shapePath(kind,start,end,lock,w,h,tap=false){
 let x=start.x,y=start.y,u=clamp(end.x,0,w-1),v=clamp(end.y,0,h-1)
 if(tap){
  const size=Math.min(w,h)*.18
  x-=size/2;u=x+size;y-=kind==='line'?0:size/2;v=kind==='line'?y:y+size
 }
 if(kind==='line')return 'M'+x+' '+y+'L'+u+' '+v
 if(lock){
  const dx=Math.sign(u-x)||(x<w/2?1:-1),dy=Math.sign(v-y)||(y<h/2?1:-1)
  const d=Math.min(Math.max(Math.abs(u-x),Math.abs(v-y)),dx>0?w-1-x:x,dy>0?h-1-y:y)
  u=x+dx*d;v=y+dy*d
 }
 const l=Math.min(x,u),r=Math.max(x,u),t=Math.min(y,v),b=Math.max(y,v),cx=(l+r)/2,cy=(t+b)/2
 if(r-l<.01||b-t<.01)return 'M'+x+' '+y+'L'+u+' '+v
 if(kind==='box')return 'M'+l+' '+t+'H'+r+'V'+b+'H'+l+'Z'
 if(kind==='triangle')return 'M'+cx+' '+t+'L'+r+' '+b+'H'+l+'Z'
 const arc='A'+(r-l)/2+' '+(b-t)/2+' 0 1 0 '
 return 'M'+l+' '+cy+arc+r+' '+cy+arc+l+' '+cy+'Z'
}
function shapeMenu(){
 const tiles=Object.entries(shapeNames).map(([kind,name],i)=>{
  const path=shapePath(kind,{x:12,y:14},{x:88,y:86},false,100,100)
  const tint=['#ffc36c','#ef9cba','#89c9ff','#87dcc1'][i]
  return '<button data-shape="'+kind+'" aria-pressed="'+(magic===kind)+'"><svg viewBox="0 0 100 100"><path stroke="'+tint+'" fill="none" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" d="'+path+'"/></svg>'+name+'</button>'
 }).join('')
 modal('도형 그리기','<div class="seg" id="shapeFill"><button id="outline">테두리</button><button id="solid">색 채우기</button></div><button id="equal">가로세로 똑같이</button><div class="toys shapes">'+tiles+'</div><p>모양을 고른 뒤 화면을 쭉 끌어요. 톡 누르면 작은 모양이 찍혀요. 직선은 굵기만 바뀌어요.</p>')
 function update(){
  for(const [id,state] of [['outline',!solid],['solid',solid],['equal',regular]]){
   $(id).classList.toggle('active',state);$(id).setAttribute('aria-pressed',state)
  }
  $('equal').textContent=(regular?'✓  ':'')+'가로세로 똑같이'
 }
 on('outline',()=>{solid=false;update()});on('solid',()=>{solid=true;update()})
 on('equal',()=>{regular=!regular;update()});update()
 $('content').querySelectorAll('[data-shape]').forEach(b=>b.onclick=()=>activate(b.dataset.shape))

}
function previewShape(q){
 const start=down.start,p=point(start,0,1)
 const tap=Math.hypot(q.x-start.x,q.y-start.y)*scale<4
 p.shape=shapePath(magic,start,q,regular,paint.w,paint.h,tap)
 const dx=Math.abs(q.x-start.x),dy=Math.abs(q.y-start.y),span=Math.max(dx,dy)
 const rx=tap?Math.min(paint.w,paint.h)*.09:regular?span:dx
 const ry=tap?rx:regular?span:dy
 const pad=p.r+6
 p.bounds=[Math.max(0,Math.floor(start.x-rx-pad)),Math.max(0,Math.floor(start.y-ry-pad)),
           Math.min(paint.w,Math.ceil(start.x+rx+pad)),Math.min(paint.h,Math.ceil(start.y+ry+pad))]
 p.solid=magic!=='line'&&solid
 if(paint.zones)p.zone=paint.zones[Math.floor(start.y)*paint.w+Math.floor(start.x)]
 if(!p.color)p.color=paint.sample(start.x,start.y)
 down.preview=p
 const overlay=$('shapeGuide'),path=overlay.querySelector('path'),tint='rgb('+p.color.join(',')+')'
 overlay.setAttribute('viewBox','0 0 '+paint.w+' '+paint.h)
 path.setAttribute('d',p.shape);path.setAttribute('fill',p.solid?tint:'none')
 path.setAttribute('stroke',tint);path.setAttribute('stroke-width',p.r*2)
 overlay.removeAttribute('hidden')
}
function commitShape(q){
 previewShape(q)
 const op=down.preview
 $('shapeGuide').setAttribute('hidden','')
 const [l,t,r,b]=op.bounds
 paint.impact(op);down.list.push(op);paint.light([l,t,r-l,b-t])
}

// Each drawing suggestion stays with its own artwork. Only the prompt ID is saved.
const prompts=[
 ['달에 도착한 토끼','동그란 달과 작은 발자국을 그려요.','귀가 긴 토끼에게 우주복을 입혀요.','멀리 보이는 지구를 어떤 색으로 칠할까요?','283460 ffc664 e389bc 9de6ed fff2d6','🌙','🐇'],
 ['고래 등에 지은 집','커다란 고래를 그려요.','등 위에 지붕과 작은 창문을 그려요.','바닷물이 튀면 집은 어떻게 될까요?','18456d 249ecc 74dbca ff805d ffd67a','🐋','🏠'],
 ['비 오는 날의 개구리','동그란 눈 두 개를 나란히 그려요.','개구리보다 큰 우산을 씌워 줘요.','빗방울마다 다른 색을 넣어 봐요.','236758 7ccf75 e0e779 73c6fa fc829d','☂️','🐸'],
 ['구름 위 아이스크림 가게','폭신한 구름을 여러 개 그려요.','세모 과자 위에 아이스크림을 쌓아요.','하늘에서만 파는 맛을 하나 만들어 봐요.','593a75 bc99f6 f690ba 79decb ffd89a','☁️','🍦'],
 ['숲속의 음악회','무대가 될 커다란 나무를 그려요.','좋아하는 동물에게 악기를 들려줘요.','음표 도장으로 노랫소리를 그려 봐요.','174e43 69b468 ffc14f ff8770 a090e3','🌳','🎺'],
 ['미래의 반려 로봇','네모와 동그라미로 몸을 만들어요.','나를 도와줄 특별한 팔을 그려요.','기분에 따라 빛나는 버튼을 달아 볼까요?','383961 4887eb 47d9d0 ffd34f ff818a','⚡','🤖'],
 ['나비의 비밀 정원','거울 펜으로 나비 날개를 펼쳐 봐요.','꽃무늬 펜으로 꽃을 피워요.','나비만 찾을 수 있는 문을 숨겨 봐요.','36553d 83bf61 f6b932 f37289 976ce6','🌷','🦋'],
 ['공룡의 생일 파티','알에서 갓 나온 공룡을 그려요.','케이크에 알록달록한 초를 꽂아요.','공룡 친구들이 가져온 선물도 그려 봐요.','246055 84bc4d ffbc60 e86996 4e90dc','🎂','🦕']
]
const ideaColors=i=>prompts[i][4].split(' ').map(c=>'#'+c)
function syncActivity(){
 $('ideaHint').hidden=!prompts[doc.idea]
 $('ideaHint').title=prompts[doc.idea]?.[0]||'그림 힌트 보기'
}
function extraSwatches(){
 const recent=[]
 for(let i=historyList.length-1;i>=0&&recent.length<5;i--){
  const last=historyList[i][historyList[i].length-1]
  if(last?.color&&last.tool!==4){
   const c=asHex(last.color)
   if(!recent.includes(c))recent.push(c)
  }
 }
 for(const [id,title,list] of [['ideaPalette','주제 색',prompts[doc.idea]?ideaColors(doc.idea):[]],['recentPalette','최근에 쓴 색',recent]]){
  const box=$(id);box.hidden=!list.length;box.replaceChildren()
  if(!list.length)continue
  const label=document.createElement('small');label.textContent=title;box.append(label)
  for(const c of list){
   const b=document.createElement('button');b.style.background=c;b.setAttribute('aria-label',title+' '+c)
   b.onclick=()=>{setColor(c);drawer(false)};box.append(b)
  }
 }
}
function ideaCard(resume,index){
 const current=prompts[doc.idea]?doc.idea:-1
 let i=index??(resume&&current!==-1?current:Math.floor(Math.random()*prompts.length))
 const [title,a,b,c,,far,near]=prompts[i],swatches=ideaColors(i)
 const attached=current===i&&resume
 modal('뭐 그릴까?',`<div class="story" style="--night:${swatches[0]};--glow:${swatches[1]}"><div aria-hidden="true"><span>${far}</span><b>${near}</b></div><strong>${title}</strong><div class="storyColors">${swatches.map(col=>'<i style="background:'+col+'"></i>').join('')}</div></div>
 <ol class="hints">${[a,b,c].map(line=>'<li>'+line+'</li>').join('')}</ol>
 <button id="tryIdea" class="primary">${attached?'계속 그리기':'새 종이에 그리기'}</button>
 <div class="studioLinks"><button id="reroll">${icon('reset')}다른 주제</button><button id="attach">${attached?'힌트 끄기':'지금 그림에 쓰기'}</button></div>`)
 on('reroll',()=>ideaCard(resume,(i+1+Math.floor(Math.random()*(prompts.length-1)))%prompts.length))
 on('tryIdea',async()=>{
  if(attached){dialog.close();return}
  const paper='#fffaf4',blank=canvas(stage.clientWidth,stage.clientHeight),ctx=blank.getContext('2d')
  ctx.fillStyle=paper;ctx.fillRect(0,0,blank.width,blank.height)
  if(await switchWork({title,src:blank.toDataURL(),idea:i,manual:true,mode:'paper',paper,cols:60})){
   setColor(swatches[0]);note('전구를 누르면 힌트를 다시 볼 수 있어요',2900)
  }
 })
 on('attach',()=>{
  if(attached)delete doc.idea
  else doc.idea=i
  syncActivity();save();dialog.close()
  if(!attached){original(false);drawer(true,'color')}
  note(attached?'힌트를 껐어요':'전구를 누르면 힌트가 열려요')
 })
}
on('ideaHint',()=>ideaCard(true))

// Artist's primaries have tuned midpoint colours. This is a teaching palette,
// not a prediction of the spectral behaviour of a particular brand of paint.
const pots=['#ee3943','#ffd42b','#245ee8','#ffffff','#242339','#24b977','#a35cdd','#ff8736']
const potNames=['빨강','노랑','파랑','하양','검정','초록','보라','주황']
const blends={'0-1':'#ff8736','0-2':'#a35cdd','1-2':'#24b977','0-5':'#9e663b','1-6':'#a57b47','2-7':'#866655'}
const asHex=rgb=>'#'+rgb.map(c=>clamp(Math.round(c),0,255).toString(16).padStart(2,'0')).join('')
function mixPaint(left,right,t){
 const a=hex(left),b=hex(right),pair=[pots.indexOf(left),pots.indexOf(right)].sort().join('-')
 const mid=blends[pair]?hex(blends[pair]):a.map((n,i)=>(n+b[i])/2)
 return asHex(a.map((n,i)=>t<=.5?n+(mid[i]-n)*2*t:mid[i]+(b[i]-mid[i])*(2*t-1)))
}
let mixture=[pots[1],pots[2]],amount=50
function mixer(){
 const options=Array.from(new Set([...pots,color||lastInk]))
 const tag=c=>potNames[pots.indexOf(c)]||'내 색'
 let side=0,mixed
 modal('색 섞기',`<div class="mixview"><button id="leftPot"><i></i><span></span></button><b>+</b><button id="rightPot"><i></i><span></span></button><b>=</b><div id="blendResult"><i></i><output aria-live="polite"></output></div></div>
 <div id="mixRatio"></div><p id="mixHint"></p>
 <div class="pots">${options.map(c=>'<button data-pot="'+c+'"><i style="background:'+c+'"></i>'+tag(c)+'</button>').join('')}</div>
 <button id="useMix" class="primary">섞은 색으로 그리기</button>`)
 function update(){
  for(const [i,id] of ['leftPot','rightPot'].entries()){
   $(id).setAttribute('aria-pressed',side===i)
   $(id).querySelector('i').style.background=mixture[i]
   $(id).querySelector('span').textContent=tag(mixture[i])
  }
  mixed=mixPaint(mixture[0],mixture[1],amount/100)
  $('blendResult').querySelector('i').style.background=mixed
  $('blendResult').querySelector('output').textContent=potNames[pots.indexOf(mixed)]||mixed.toUpperCase()
  $('mixHint').textContent=(side?'오른쪽':'왼쪽')+'에 넣을 색을 골라요.'
  $('content').querySelectorAll('[data-pot]').forEach(el=>el.setAttribute('aria-pressed',mixture[side]===el.dataset.pot))
  $('mixRatio').querySelector('output').textContent=(100-amount)+'%  +  '+amount+'%'
 }
 $('mixRatio').append(range('mixSlider','두 색의 양',amount,0,100,'%',v=>{amount=v;update()}))
 on('leftPot',()=>{side=0;update()});on('rightPot',()=>{side=1;update()})
 $('content').querySelectorAll('[data-pot]').forEach(el=>el.onclick=()=>{mixture[side]=el.dataset.pot;side=1-side;update()})
 on('useMix',()=>{
  if(tool===4||magic==='rainbow')selectTool(5)
  setColor(mixed);original(false);dialog.close();note('섞은 색으로 그려 보세요')
 })
 update()
}
on('blend',mixer)

// Play in a separate buffer, sharing only read-only picture data. The order,
// grid changes and recorded seeds are the same as for undo and reload.
function playbackBuffer(source,view){
 const player=Object.create(Paint.prototype)
 for(const k of ['w','h','raw','base','bz','grid','nx','ny','zones','layers','tips'])player[k]=source[k]
 player.view=view;player.ctx=view.getContext('2d')
 player.stride=Math.max(1,Math.ceil(Math.max(player.w,player.h)/1024))
 view.width=Math.ceil(player.w/player.stride);view.height=Math.ceil(player.h/player.stride)
 player.rgb=source.base.slice();player.z=source.bz.slice()
 player.ink=new Uint8Array(player.w*player.h)
 // The editor cannot process a fill while the modal player owns the queue.
 if(source.queue)player.queue=source.queue
 return player
}
function movie(){
 if(!historyList.length){
  modal('그린 과정 보기','<p>먼저 선을 그리거나 물감을 찍어 보세요. 한 획씩 그림이 완성되는 모습을 여기서 볼 수 있어요.</p><button class="primary" id="toDraw">그리러 가기</button>')
  on('toDraw',()=>dialog.close());return
 }
 const total=historyList.length
 modal('그린 과정 보기',`<div class="theater"><canvas id="screen" aria-label="그림 재생 화면"></canvas></div>
 <div class="row filmStatus"><output id="stepNo"></output><select aria-label="재생 속도" id="tempo"><option value=".5">느리게</option><option value="1" selected>보통</option><option value="2">빠르게</option><option value="4">아주 빠르게</option></select></div>
 <progress id="watchProgress" value="0" max="${total}"></progress>
 <div class="filmButtons"><button id="rewind">처음으로</button><button class="primary" id="pause">재생</button><button id="nextStep">한 획씩</button></div>
 <button id="toDraw">그림으로 돌아가기</button>`)
 const screen=$('screen'),player=playbackBuffer(paint,screen)
 let index=0,part=0,density=doc.cols,playing=false,handle=0,disposed=false
 const delay=()=>clamp(11000/total,60,470)/Number($('tempo').value)
 function show(){
  const done=index===total
  if(done){
   player.ctx.drawImage(art,0,0,screen.width,screen.height)
   const layer=$('signatureLayer')
   if(doc.signature&&layer.complete&&layer.naturalWidth){
    const w=parseFloat(layer.style.width)*screen.width/100
    player.ctx.drawImage(layer,parseFloat(layer.style.left)*screen.width/100,parseFloat(layer.style.top)*screen.height/100,w,w*layer.naturalHeight/layer.naturalWidth)
   }
  }else player.light()
  $('stepNo').textContent=(done?'완성!  ':'')+index+' / '+total+' 획'
  $('watchProgress').value=index
  $('nextStep').disabled=done
  $('pause').textContent=done?'다시 보기':playing?'잠깐 멈춤':'재생'
 }
 function stop(){
  playing=false;clearTimeout(handle)
  $('pause').textContent=index===total?'다시 보기':'재생'
 }
 function rewind(){
  stop();index=part=0
  player.resetAll()
  show()
 }
 function advance(){
  if(disposed||!dialog.open||!screen.isConnected||index>=total)return
  const seq=historyList[index],start=performance.now()
  while(part<seq.length){
   const p=seq[part++]
   if(p.cols!==density)player.setGrid(density=p.cols)
   player.impact(p)
   if(part<seq.length&&performance.now()-start>20){
    handle=setTimeout(advance,0);return
   }
  }
  index++;part=0
  if(index===total)playing=false
  show()
  if(playing)handle=setTimeout(advance,delay())
 }
 function toggle(){
  if(playing){stop();return}
  if(index===total)rewind()
  playing=true;$('pause').textContent='잠깐 멈춤'
  handle=setTimeout(advance,Math.min(180,delay()))
 }
 on('rewind',rewind);on('pause',toggle);on('nextStep',()=>{stop();advance()})
 on('toDraw',()=>dialog.close())
 dialog.addEventListener('close',()=>{
  disposed=true;clearTimeout(handle);screen.width=screen.height=1
  for(const k of Object.keys(player))delete player[k]
  if(screen.isConnected)$('content').replaceChildren()
 },{once:true})
 show()
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)toggle()
}

;
// UTF-8, uncompressed PNG international text. Pixel data is left unchanged.
const PngCredits=(()=>{
 const enc=new TextEncoder(),table=Uint32Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0})
 function chunk(key,value){
  let body=enc.encode(key+'\0\0\0\0\0'+value),out=new Uint8Array(body.length+12),v=new DataView(out.buffer)
  v.setUint32(0,body.length);out.set([105,84,88,116],4);out.set(body,8)
  let crc=0xffffffff;for(let i=4;i<out.length-4;i++)crc=table[(crc^out[i])&255]^(crc>>>8)
  v.setUint32(out.length-4,(crc^0xffffffff)>>>0);return out
 }
 async function add(blob,author,id,when){
  if(!author)return blob
  let end=new Uint8Array(await blob.slice(-12).arrayBuffer())
  if(end[4]!==73||end[5]!==69||end[6]!==78||end[7]!==68)throw Error('PNG end missing')
  return new Blob([blob.slice(0,-12),chunk('Author',author),chunk('Software','Impasto'),chunk('Impasto.WorkID',id),chunk('Impasto.ExportedUTC',when),end],{type:'image/png'})
 }
 return {add}
})()

;
'use strict';
function download(blob,filename){let u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)}
(()=>{
const empty=()=>({ink:'#28232a',lines:[],width:.22,x:.95,y:.96})
const padW=1000,padH=330
let previewURL,includeInk=true,includeAuthor=false,revision=0
function release(){revision++;if(previewURL){URL.revokeObjectURL(previewURL);previewURL=null}}
dialog.addEventListener('close',release)
function line(ctx,points,color){
 if(!points.length)return
 ctx.strokeStyle=ctx.fillStyle=color;ctx.lineCap=ctx.lineJoin='round'
 let last=points[0]
 for(let pt of points){
  let r=2+3.5*pt[2];ctx.lineWidth=r*2;ctx.beginPath();ctx.moveTo(last[0],last[1]);ctx.lineTo(pt[0],pt[1]);ctx.stroke()
  ctx.beginPath();ctx.arc(pt[0],pt[1],r,0,tau);ctx.fill();last=pt
 }
}
function inkImage(s){
 let lx=padW,ly=padH,rx=0,ry=0
 for(let stroke of s.lines)for(let [x,y] of stroke){lx=Math.min(lx,x);ly=Math.min(ly,y);rx=Math.max(rx,x);ry=Math.max(ry,y)}
 lx=Math.max(0,Math.floor(lx)-7);ly=Math.max(0,Math.floor(ly)-7)
 let c=canvas(Math.max(1,Math.min(padW,Math.ceil(rx)+8)-lx),Math.max(1,Math.min(padH,Math.ceil(ry)+8)-ly)),ctx=c.getContext('2d')
 ctx.translate(-lx,-ly);s.lines.forEach(pts=>line(ctx,pts,s.ink));return c
}
function rect(s,w,h,img){
 let width=Math.min(w*s.width,h*.72*img.width/img.height),height=width*img.height/img.width
 return {x:(w-width)*s.x,y:(h-height)*s.y,w:width,h:height}
}
window.refreshSignature=()=>{
 const el=$('signatureLayer'),s=doc?.signature;el.hidden=!s
 if(!s)return
 let img=inkImage(s),r=rect(s,art.width,art.height,img)
 el.src=img.toDataURL();el.style.left=r.x/art.width*100+'%';el.style.top=r.y/art.height*100+'%';el.style.width=r.w/art.width*100+'%';el.style.height=r.h/art.height*100+'%'
}
function metadata(){
 modal('작가 기록','<label for="authorName">PNG에 넣을 작가명 또는 필명</label><input id="authorName" class="author" maxlength="80" placeholder="예: 재빠른참외" autocomplete="off"><p>실명 대신 별명을 써 보세요. PNG 파일에 작가명, 작품 ID, 내보낸 시각을 기록합니다. 그림에는 표시되지 않아요. 비워두면 기록을 넣지 않습니다.</p><button class="primary" id="applyAuthor">기록 설정 저장</button>')
 $('authorName').value=doc.author||''
 on('applyAuthor',()=>{doc.author=$('authorName').value.replace(/[\u0000-\u001f\u007f]/g,'').trim();includeAuthor=!!doc.author;save();sharing()})
}
function editor(s){
 modal('손서명','<small>손가락이나 펜으로 서명하세요. 체크무늬는 투명 영역입니다.</small><canvas id="sigPad" width="1000" height="330" aria-label="손서명 입력 영역"></canvas><div class="sigRow"><label class="customInk">잉크<input id="sigColor" type="color"></label><button id="backStroke">한 획 취소</button><button id="clearSig">다시 쓰기</button></div><button class="primary" id="locate">작품에 배치</button><button id="backShare">취소</button>')
 const c=$('sigPad'),ctx=c.getContext('2d');let active=null
 const redraw=()=>{ctx.clearRect(0,0,padW,padH);s.lines.forEach(p=>line(ctx,p,s.ink));$('locate').disabled=$('backStroke').disabled=$('clearSig').disabled=!s.lines.length}
 function point(e){const r=c.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width)*padW,clamp((e.clientY-r.top)/r.height)*padH,e.pointerType==='pen'?clamp(e.pressure,.1,1):.55]}
 c.onpointerdown=e=>{if(active!==null||e.button!==0)return;e.preventDefault();active=e.pointerId;c.setPointerCapture(active);s.lines.push([point(e)]);redraw()}
 c.onpointermove=e=>{if(active!==e.pointerId)return;const pts=s.lines.at(-1);let samples=e.getCoalescedEvents?.();for(const ev of samples?.length?samples:[e]){let pt=point(ev),last=pts.at(-1);if(Math.hypot(last[0]-pt[0],last[1]-pt[1])<.65)continue;pts.push(pt);line(ctx,[last,pt],s.ink)}}
 c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{if(active===e.pointerId)active=null}
 $('sigColor').value=s.ink;$('sigColor').oninput=e=>{s.ink=e.target.value;redraw()}
 on('backStroke',()=>{s.lines.pop();redraw()});on('clearSig',()=>{s.lines=[];redraw()});on('locate',()=>place(s));on('backShare',sharing);redraw()
}
function place(s){
 modal('서명 배치','<div class="placebox"><canvas id="placeArt" aria-label="서명 위치 조정"></canvas></div><p>서명을 끌거나 원하는 곳을 탭하세요.</p><div id="scaleRow"></div><button class="primary" id="stamp">서명 적용</button><button id="rewrite">서명 다시 편집</button>')
 let img=inkImage(s),c=$('placeArt'),size=900/Math.max(art.width,art.height)
 c.width=Math.max(1,Math.round(art.width*size));c.height=Math.max(1,Math.round(art.height*size));let ctx=c.getContext('2d'),bg=canvas(c.width,c.height);bg.getContext('2d').drawImage(art,0,0,c.width,c.height)
 function draw(){let r=rect(s,c.width,c.height,img);ctx.drawImage(bg,0,0);ctx.drawImage(img,r.x,r.y,r.w,r.h)}
 let drag=null
 function xy(e){let r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]}
 function move(e){if(!drag||e.pointerId!==drag.id)return;let [x,y]=xy(e),r=rect(s,c.width,c.height,img);s.x=clamp((x-drag.x)/(c.width-r.w));s.y=clamp((y-drag.y)/(c.height-r.h));draw()}
 c.onpointerdown=e=>{if(drag||e.button!==0)return;e.preventDefault();let [x,y]=xy(e),r=rect(s,c.width,c.height,img),hit=x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h
 drag={id:e.pointerId,x:hit?x-r.x:r.w*.5,y:hit?y-r.y:r.h*.5};c.setPointerCapture(e.pointerId);move(e)}
 c.onpointermove=move;c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
 $('scaleRow').append(range('signatureScale','서명 너비',Math.round(s.width*100),5,65,'%',v=>{s.width=v/100;draw()}))
 on('stamp',()=>{doc.signature=s;includeInk=true;window.refreshSignature();save();sharing()});on('rewrite',()=>editor(s));draw()
}
function toBlob(c,mime='image/png'){return new Promise((res,rej)=>c.toBlob(b=>b&&b.type===mime?res(b):rej(Error('encode')),mime,.94))}
let output
function geometry(source){
 const swap=output.angle%180!==0,w=swap?source.height:source.width,h=swap?source.width:source.height
 const ratio=output.crop||w/h
 const width=Math.max(1,Math.round(Math.min(w,h*ratio))),height=Math.max(1,Math.round(Math.min(h,w/ratio)))
 const x=Math.round((w-width)*output.offset),y=Math.round((h-height)*output.offset)
 return {width,height,x,y,w,h}
}
function transform(source,signature){
 const {w,h,width,height,x,y}=geometry(source)
 if(!signature&&output.size===1&&!output.crop&&!output.flip&&!output.angle)return source
 const c=canvas(Math.max(1,Math.round(width*output.size)),Math.max(1,Math.round(height*output.size))),ctx=c.getContext('2d')
 if(output.size===1&&!output.crop&&!output.flip&&!output.angle)ctx.drawImage(source,0,0)
 else{
  ctx.save();ctx.imageSmoothingQuality='high';ctx.scale(c.width/width,c.height/height)
  ctx.translate(w/2-x,h/2-y)
  if(output.flip)ctx.scale(-1,1)
  ctx.rotate(output.angle*Math.PI/180);ctx.drawImage(source,-source.width/2,-source.height/2);ctx.restore()
 }
 if(signature){
  const img=inkImage(signature),r=rect(signature,c.width,c.height,img)
  ctx.drawImage(img,r.x,r.y,r.w,r.h)
 }
 return c
}
function sharing(){
 release()
 modal('이미지 저장 · 공유',`<div class="exportRoom"><section>
 <div class="exportPaper" id="exportPaper"><img id="preview" hidden alt="내보낼 작품"></div>
 <p id="status" role="status">이미지 준비 중…</p>
 <div class="exportBar"><button id="rotateImg">↻ 90° 회전</button><button id="flipImg">좌우 반전</button><button id="resetImg">원래대로</button></div>
 <div class="exportFields"><label>자르기<select id="exportCrop"><option value="0">전체</option><option value="1">정사각형</option><option value="1.3333333333">가로 4:3</option><option value=".75">세로 3:4</option><option value="1.7777777778">가로 16:9</option><option value=".5625">세로 9:16</option></select></label>
 <label>크기<select id="exportScale"><option value="1">100%</option><option value=".75">75%</option><option value=".5">50%</option><option value=".25">25%</option></select></label></div>
 <label id="cropShift" hidden>잘라낼 위치<input type="range" min="0" max="100" value="50" id="cropOffset"></label>
 <small>완성 이미지에만 적용해요. 서명은 변환 후에 얹어요.</small></section>
 <section><div class="exportBar" aria-label="파일 형식">
 <button id="asPng">PNG</button><button id="asClear">투명 PNG</button><button id="asJpg">JPG</button></div><p id="formatHint"></p>
 <div class="sigRow"><button id="addSig"></button><button id="authorBtn">작가 기록</button></div>
 <div id="sigOps" class="sigRow"><button id="editInk">서명 다시 쓰기</button><button id="saveInk">서명만 PNG</button><button id="removeInk">서명 삭제</button></div>
 <div id="exportChoices"><strong>이번 이미지에 담을 내용</strong>
 <label id="inkChoice"><input type="checkbox" id="includeInk">손서명 표시</label>
 <label id="creditChoice"><input type="checkbox" id="includeAuthor">작가 기록 넣기</label>
 <small id="creditStatus"></small></div>
 <div class="sigRow exportActions"><button id="copyImg" disabled>이미지 복사</button><button id="download" class="primary" disabled>PNG 저장</button></div>
 <button id="send" hidden>다른 앱으로 공유</button><small>글씨를 계속 고치려면 저장에서 .impasto 파일을 만드세요.</small></section></div>`)
 const preview=$('preview'),status=$('status'),s=doc.signature
 const ink=$('includeInk'),author=$('includeAuthor'),copy=$('copyImg'),downloadBtn=$('download'),send=$('send')
 $('addSig').textContent=s?'서명 위치·크기':'＋ 서명 추가';$('sigOps').hidden=!s
 $('inkChoice').hidden=!s;$('creditChoice').hidden=!doc.author
 $('exportChoices').hidden=!s&&!doc.author
 ink.checked=!!s&&includeInk;author.checked=!!doc.author&&includeAuthor
 const formats={asPng:'PNG',asClear:'투명 PNG',asJpg:'JPG'}
 for(const key of Object.keys(formats))on(key,()=>{output.format=key;return render()})
 const size=$('exportScale'),crop=$('exportCrop'),shift=$('cropOffset')
 const sync=()=>{size.value=output.size;crop.value=output.crop;shift.value=Math.round(output.offset*100)}
 sync()
 size.onchange=()=>{output.size=+size.value;return render()}
 crop.onchange=()=>{output.crop=+crop.value;output.offset=.5;shift.value=50;return render()}
 shift.onchange=()=>{output.offset=+shift.value/100;return render()}
 on('rotateImg',()=>{output.angle=(output.angle+90)%360;return render()})
 on('flipImg',()=>{output.flip=!output.flip;return render()})
 on('resetImg',()=>{output={...output,size:1,angle:0,flip:false,crop:0,offset:.5};sync();return render()})
 const clone=()=>JSON.parse(JSON.stringify(s||empty()))
 on('addSig',()=>s?place(clone()):editor(empty()));on('editInk',()=>editor(clone()))
 on('saveInk',async()=>download(await toBlob(inkImage(s)),'impasto-signature.png'))
 on('removeInk',()=>{
  if(!confirm('작품에서 서명을 지울까요? 이번에만 빼려면 손서명 표시를 꺼 주세요.'))return
  delete doc.signature;window.refreshSignature();save();sharing()
 })
 on('authorBtn',metadata)
 ink.onchange=()=>{includeInk=ink.checked;return render()}
 author.onchange=()=>{includeAuthor=author.checked;return render()}
 async function render(){
  release()
  const current=revision,visible=()=>current===revision&&preview.isConnected&&dialog.open
  const jpg=output.format==='asJpg',clear=output.format==='asClear',type=formats[output.format]
  const filename=jpg?'Impasto.jpg':clear?'Impasto-transparent.png':'Impasto.png'
  const signature=ink.checked?s:null,by=!jpg&&author.checked?doc.author:''
  for(const key of Object.keys(formats))$(key).setAttribute('aria-pressed',output.format===key)
  $('flipImg').setAttribute('aria-pressed',output.flip)
  $('cropShift').hidden=!output.crop
  $('creditChoice').hidden=jpg||!doc.author;$('authorBtn').disabled=jpg
  $('exportChoices').hidden=!s&&(jpg||!doc.author)
  $('exportPaper').classList.toggle('alpha',clear)
  $('formatHint').textContent=clear?'체크무늬는 투명해요. 배경 사진·종이·밑칠·도안 선을 빼고, 오린 사진과 보이는 그림·글씨를 담아요.':jpg?'사진에 알맞은 가벼운 이미지예요. 배경이 포함되며 작가 기록은 빠져요.':'배경과 보이는 층을 그대로 담아요. 작가 기록을 추가할 수 있어요.'
  downloadBtn.textContent=type+' 저장'
  copy.textContent=jpg?'이미지 복사 (PNG)':'이미지 복사'
  copy.disabled=downloadBtn.disabled=true;send.hidden=preview.hidden=true
  copy.onclick=downloadBtn.onclick=send.onclick=null
  $('creditStatus').textContent=(by?'파일에서 읽을 수 있어요 · '+by+' · 작품 ID · 내보낸 시각':'작가 기록을 넣지 않아요.')+' 원본은 그대로예요.'
  status.textContent=type+' 준비 중…'
  let c=art,source=art
  try{
   if(clear)source=paint.output(true)
   c=transform(source,signature)
   if(by&&!doc.workId){doc.workId=newID();save()}
   const blob=jpg?await toBlob(c,'image/jpeg'):await PngCredits.add(await toBlob(c),by,doc.workId,new Date().toISOString())
   if(!visible())return
   preview.onload=()=>{if(visible())preview.hidden=false}
   preview.src=previewURL=URL.createObjectURL(blob)
   status.textContent=c.width+' × '+c.height+' px · '+filename+(signature?' · 서명 포함':'')+(by?' · 작가 기록 포함':'')
   downloadBtn.disabled=false;downloadBtn.onclick=()=>download(blob,filename)
   const copyBlob=jpg?await toBlob(c):blob
   if(!visible())return
   copy.disabled=false;copy.onclick=async()=>{
    try{if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error();await navigator.clipboard.write([new ClipboardItem({'image/png':copyBlob})]);if(visible())status.textContent='이미지를 복사했어요.'}
    catch{if(visible())status.textContent='이 환경에서는 복사할 수 없어요. PNG 저장을 이용하세요.'}
   }
   if(canSendFile(blob,filename)){
    const f=new File([blob],filename,{type:blob.type})
    send.hidden=false
    send.onclick=async()=>{
     if(!confirm('다른 앱으로 완성 그림을 보내요. 어른과 함께 그림 속 얼굴, 이름, 서명을 확인했나요?'))return
     try{await navigator.share({files:[f]})}catch(e){if(visible()&&e.name!=='AbortError')status.textContent='저장 버튼을 이용해 주세요.'}
    }
   }
  }catch{if(visible())status.textContent='이미지를 준비하지 못했어요. 창을 닫고 다시 시도해 주세요.'}
  finally{
   if(c!==art)c.width=c.height=1
   if(source!==art&&source!==c)source.width=source.height=1
  }
 }
 return render()
}
on('share',()=>{output={format:'asPng',size:1,angle:0,flip:false,crop:0,offset:.5};includeInk=true;includeAuthor=false;return sharing()})
})()

;
'use strict'
// Captions live above both pixel layers. Every edit is a single history group.
// Merge replays the same glyphs into the decoration surface at that point in time.
const Lettering=(()=>{
 const fonts=['"Apple SD Gothic Neo","Malgun Gothic",sans-serif','Georgia,"AppleMyungjo","Batang",serif','"Arial Rounded MT Bold","NanumSquareRound","Comic Sans MS",cursive','"Courier New",monospace']
 const names=['고딕','명조','둥근 글씨','타자기']
 const limit=16
 function draw(ctx,t,w,h,select=false){
  if(!t.visible)return
  ctx.save()
  const angle=t.rotation*Math.PI/180,lines=t.text.split('\n'),em=t.size
  ctx.font=(t.italic?'italic ':'')+(t.bold?'700 ':'400 ')+em+'px '+fonts[t.font]
  const line=em*1.28,pad=em*.16,boxW=Math.max(1,...lines.map(v=>ctx.measureText(v).width))+pad*2,boxH=lines.length*line+pad*2
  const a=Math.abs(Math.cos(angle)),b=Math.abs(Math.sin(angle))
  const bw=a*boxW+b*boxH,bh=b*boxW+a*boxH,scale=Math.min(1,w/bw,h/bh)
  const dx=scale*bw/2,dy=scale*bh/2
  ctx.translate(clamp(t.x*w,dx,w-dx),clamp(t.y*h,dy,h-dy))
  ctx.rotate(angle);ctx.scale(scale,scale)
  ctx.textBaseline='middle';ctx.textAlign=t.align;ctx.fillStyle=t.color
  ctx.lineJoin='round';ctx.globalAlpha=t.opacity/100
  const x=t.align==='left'?-boxW/2+pad:t.align==='right'?boxW/2-pad:0
  ctx.lineWidth=em*.105;ctx.strokeStyle=t.outline
  for(let i=0;i<lines.length;i++){
   const y=(i-(lines.length-1)/2)*line
   if(t.stroke)ctx.strokeText(lines[i],x,y)
   ctx.fillText(lines[i],x,y)
  }
  if(select){
   ctx.globalAlpha=1;ctx.lineWidth=3/scale
   ctx.strokeStyle='#171421';ctx.setLineDash([12/scale,10/scale]);ctx.strokeRect(-boxW/2,-boxH/2,boxW,boxH)
   ctx.lineDashOffset=12/scale;ctx.strokeStyle='white';ctx.strokeRect(-boxW/2,-boxH/2,boxW,boxH)
  }
  ctx.restore()
 }
 function render(w,h,words){
  const c=canvas(w,h),ctx=c.getContext('2d')
  for(const t of words.values())draw(ctx,t,w,h)
  return c
 }
 function apply(view,event){
  const words=view.words??=new Map(),{id,kind}=event
  if(event.value)words.set(id,event.value)
  if(kind==='front'&&words.has(id)){
   const old=words.get(id);words.delete(id);words.set(id,old)
  }
  if(kind==='merge'&&words.has(id)){
   const t=words.get(id),w=view.w,h=view.h
   const mask=render(w,h,new Map([[id,t]])),ctx=mask.getContext('2d')
   const layer=view.surface(1)
   // Small stripes avoid a second full-size readback allocation.
   for(let y=0;y<h;y+=128){
    const data=ctx.getImageData(0,y,w,Math.min(128,h-y)).data
    for(let i=0;i<data.length;i+=4){
     const alpha=data[i+3]/255
     if(!alpha)continue
     const k=y*w+(i>>2),at=k*4
     for(let m=0;m<3;m++)layer.rgb[at+m]+=(data[i+m]-layer.rgb[at+m])*alpha
     layer.rgb[at+3]+=(255-layer.rgb[at+3])*alpha
     layer.z[k]*=1-alpha
     if(alpha>=.23)layer.ink[k]=1
    }
   }
   mask.width=mask.height=1
  }
  if(kind==='drop'||kind==='merge')words.delete(id)
  if(view.letterCache)view.letterCache.width=view.letterCache.height=1
  view.letterCache=null
 }
 function commit(event,stay=false){
  if(paintedSamples>=600000||historyList.filter(g=>g[0].letter).length>=4096){nextPage();return}
  if(event.kind==='set'&&!paint.words?.has(event.id)&&paint.words?.size>=limit){note('글씨는 16개까지예요. 글씨를 합치거나 지워 주세요.');return}
  const op={letter:event,x:0,y:0,a:0,tool:5,r:1,power:1,vis:0,splash:0,cols:doc.cols,layer:1,color:null,seed:0}
  RecentPaint.clear();paint.impact(op);paint.light()
  historyList.push([op]);paintedSamples++;future=[];controls();original(false);save()
  if(stay){
   const y=$('wordList').scrollTop,top=dialog.scrollTop
   layerMenu();$('wordList').scrollTop=y;dialog.scrollTop=top
  }
  else dialog.close()
 }
 function list(){
  const host=$('wordList')
  host.replaceChildren()
  const add=document.createElement('button')
  add.className='newWord';add.textContent='＋ 글씨 추가';add.disabled=paint.words?.size>=limit
  add.onclick=()=>edit(null,true);host.append(add)
  for(const [id,t] of [...(paint.words||[])].reverse()){
   const row=document.createElement('div')
   row.className='sheetRow wordRow'
   const label=document.createElement('button'),badge=document.createElement('b'),title=document.createElement('span')
   badge.textContent='T';badge.style.color=t.color
   title.textContent=t.text;label.append(badge,title)
   label.disabled=t.locked||!t.visible;label.onclick=()=>edit(id,true)
   row.append(label)
   for(const [key,glyph,name] of [['visible',t.visible?'visible':'hidden',t.visible?'숨기기':'보이기'],['locked',t.locked?'locked':'unlocked',t.locked?'잠금 해제':'잠금']]){
    const b=document.createElement('button')
    b.innerHTML=icon(glyph);b.title='글씨 '+name;b.setAttribute('aria-label',b.title+' · '+t.text.slice(0,20));b.setAttribute('aria-pressed',t[key])
    b.onclick=()=>commit({kind:'set',id,value:{...t,[key]:!t[key]}},true)
    row.append(b)
   }
   host.append(row)
  }
 }
 function edit(id=null,fromLayers=false){
  if(!paint)return
  const existing=paint.words?.get(id)
  if(existing&&(existing.locked||!existing.visible))return layerMenu()
  if(!existing&&paint.words?.size>=limit)return layerMenu()
  const t=existing?{...existing}:{x:.5,y:.5,text:'',size:Math.max(24,Math.round(Math.min(paint.w,paint.h)*.12)),rotation:0,font:0,bold:true,italic:false,stroke:false,outline:'#ffffff',align:'center',color:color||'#263247',opacity:100,visible:true,locked:false}
  modal(existing?'글씨 고치기':'글씨 넣기',`<div class="typeStudio">
    <section><div class="typePad"><canvas id="typePreview" aria-label="글씨를 끌어서 위치 조절"></canvas></div>
    <div class="typeHint"><span>미리보기에서 톡 누르거나 끌어 보세요</span><button id="typeCenter">가운데</button></div>
    <div class="typeEditActions"><button id="seeWords">레이어 보기</button>
    ${existing?'<button id="wordCopy">복제</button><button id="wordTop">맨 앞으로</button><button id="wordDrop">삭제</button>':''}</div></section>
    <section><textarea id="wordText" rows="2" maxlength="240" placeholder="여기에 글씨를 써요" aria-label="글씨 내용"></textarea>
    <div class="formatRow"><select aria-label="글꼴" id="typeFont">${names.map((n,i)=>'<option value="'+i+'">'+n+'</option>').join('')}</select>
    <button id="typeBold" aria-label="굵게">가</button><button id="typeItalic" aria-label="기울임">가</button>
    <label>색<input type="color" aria-label="글씨 색" id="wordColor"></label></div>
    <div class="formatRow"><select aria-label="글 정렬" id="typeAlign"><option value="left">왼쪽 정렬</option><option value="center">가운데 정렬</option><option value="right">오른쪽 정렬</option></select>
    <button id="typeOutline">테두리</button><label>색<input type="color" aria-label="테두리 색" id="wordEdge"></label></div>
    <div id="wordSliders"></div><p id="wordStatus" role="status"></p>
    <div class="typeEditActions"><button id="cancelType">취소</button><button class="primary" id="applyType">글씨 적용</button></div>
    ${existing?'<button id="mergeType">꾸미기 층에 합치기</button>':''}</section></div>`)
  const pad=$('typePreview'),ctx=pad.getContext('2d'),area=$('wordText'),applyBtn=$('applyType')
  const factor=Math.min(1,1152/Math.max(paint.w,paint.h))
  pad.width=Math.max(1,Math.round(paint.w*factor));pad.height=Math.max(1,Math.round(paint.h*factor))
  const back=canvas(pad.width,pad.height),bg=back.getContext('2d'),base=existing?paint.output(false,false):art
  bg.drawImage(base,0,0,back.width,back.height)
  if(existing){base.width=base.height=1}
  area.value=t.text
  function update(){
   if(!pad.isConnected)return
   const lines=t.text.split('\n').length,valid=!!t.text.trim()&&lines<=6
   applyBtn.disabled=!valid
   if(existing){
    $('wordTop').disabled=!valid
    $('wordCopy').disabled=!valid||paint.words.size>=limit
    $('mergeType').disabled=!valid||doc.layers.locked[1]||!doc.layers.show[1]
   }
   $('wordStatus').textContent=lines>6?'여섯 줄까지 쓸 수 있어요.':existing&&(doc.layers.locked[1]||!doc.layers.show[1])?'합치려면 꾸미기 층을 보이게 하고 잠금을 풀어 주세요.':'레이어에서 다시 편집할 수 있어요. 긴 글은 화면에 맞춰 작아져요.'
   ctx.drawImage(back,0,0);ctx.save();ctx.scale(pad.width/paint.w,pad.height/paint.h)
   const shown={...t,text:valid?t.text:'글씨'}
   if(existing)for(const [key,word] of paint.words)draw(ctx,key===id?shown:word,paint.w,paint.h,key===id)
   else draw(ctx,shown,paint.w,paint.h,true)
   ctx.restore()
  }
  area.oninput=()=>{t.text=area.value.slice(0,240);update()}
  for(const [control,key] of [['typeBold','bold'],['typeItalic','italic'],['typeOutline','stroke']]){
   const b=$(control);b.setAttribute('aria-pressed',t[key])
   b.onclick=()=>{t[key]=!t[key];b.setAttribute('aria-pressed',t[key]);update()}
  }
  for(const [control,key] of [['wordColor','color'],['wordEdge','outline'],['typeFont','font'],['typeAlign','align']]){
   const b=$(control);b.value=t[key];b.oninput=b.onchange=()=>{t[key]=key==='font'?+b.value:b.value;if(key==='outline'){t.stroke=true;$('typeOutline').setAttribute('aria-pressed',true)}update()}
  }
  for(const [key,name,min,max,unit] of [['size','글씨 크기',12,560,'px'],['rotation','회전',-180,180,'°'],['opacity','진하기',5,100,'%']]){
   $('wordSliders').append(range('type'+key,name,t[key],min,max,unit,n=>{t[key]=n;update()}))
  }
  let drag=null
  const move=e=>{
   if(e.pointerId!==drag)return
   const b=pad.getBoundingClientRect()
   t.x=clamp((e.clientX-b.left)/b.width);t.y=clamp((e.clientY-b.top)/b.height);update()
  }
  pad.onpointerdown=e=>{if(e.button||drag!==null)return;e.preventDefault();drag=e.pointerId;pad.setPointerCapture(drag);move(e)}
  pad.onpointermove=move
  pad.onpointercancel=pad.onpointerup=pad.onlostpointercapture=e=>{if(e.pointerId===drag)drag=null}
  on('typeCenter',()=>{t.x=t.y=.5;update()})
  on('cancelType',()=>fromLayers?layerMenu():dialog.close())
  const initial=JSON.stringify(t)
  on('seeWords',()=>{
   if(initial===JSON.stringify(t)||confirm('적용하지 않은 글씨 변경을 취소하고 레이어를 볼까요?'))layerMenu()
  })
  applyBtn.onclick=()=>commit({kind:'set',value:{...t},id:id||newID()})
  if(existing){
   on('wordCopy',()=>commit({kind:'set',id:newID(),value:{...t,x:clamp(t.x+.04),y:clamp(t.y+.05)}}))
   on('wordDrop',()=>{if(confirm('이 글씨를 지울까요? 실행 취소로 되살릴 수 있어요.'))commit({kind:'drop',id})})
   on('wordTop',()=>commit({kind:'front',id,value:{...t}}))
   on('mergeType',()=>{
    if(!confirm('이 글씨를 꾸미기 층에 합칠까요? 합친 뒤에는 지우개로 지울 수 있어요. 다시 고치려면 실행 취소를 누르세요. 꾸미기 진하기와 도안 선이 적용돼요.'))return
    commit({kind:'merge',id,value:{...t}})
   })
  }
  update()
 }
 return {draw,render,apply,list,edit}
})()
on('textBtn',()=>Lettering.edit())

;
'use strict'
// Stable channel numbers keep brush strokes independent of visual order.
// Only structural changes carry before/after states. Pixel operations replay
// from the original surface, so projects do not embed full layer snapshots.
const Atelier=(()=>{
 const limit=6
 const indices=s=>[0,...(s.order||[1])]
 function state(s){
  const out={active:s.active,opacity:s.opacity,order:[...(s.order||[1])],isolate:!!s.isolate}
  for(const [k,initial] of [['show',true],['locked',false],['strength',100],['names','']])
   out[k]=Array.from({length:limit},(_,i)=>s[k]?.[i]??initial)
  return out
 }
 function valid(s){
  return !!s&&Array.isArray(s.order)&&s.order.length>=1&&s.order.length<limit&&s.order.includes(1)&&
   new Set(s.order).size===s.order.length&&s.order.every(n=>Number.isInteger(n)&&n>0&&n<limit)&&
   indices(s).includes(s.active)&&Number.isInteger(s.opacity)&&s.opacity>=5&&s.opacity<=100&&typeof s.isolate==='boolean'&&
   [s.show,s.locked,s.strength,s.names].every(v=>Array.isArray(v)&&v.length===limit)&&
   [...s.show,...s.locked].every(b=>typeof b==='boolean')&&s.strength.every(v=>Number.isInteger(v)&&v>=5&&v<=100)&&
   s.names.every(n=>typeof n==='string'&&n.length<=20)
 }
 function nextSlot(s){
  for(let i=2;i<limit;i++)if(!s.order?.includes(i))return i
  return -1
 }
 function navigate(e,forward){
  if(!e.before)return
  const a=forward?e.before:e.after,b=forward?e.after:e.before
  const current=state(doc.layers)
  current.order=b.order.slice();current.active=b.active
  // Eye, lock, name and strength settings on unrelated sheets stay put.
  for(const i of [0,1,2,3,4,5])if(indices(a).includes(i)!==indices(b).includes(i))
   for(const prop of ['show','locked','names','strength'])current[prop][i]=b[prop][i]
  if(e.kind==='photo')current.isolate=b.isolate
  doc.layers=paint.layers=current;sheetIndicator()
 }
 function apply(view,p){
  const e=p.edit,i=p.layer
  if(e.kind==='pick'){SelectionRoom.transfer(view,i,e);return}
  if(e.kind==='order')return
  if(view.extra?.[i])delete view.extra[i]
  if(e.kind==='photo')CutPhoto.apply(view,i,e)
  if(e.kind==='duplicate'){
   const src=e.src?view.extra?.[e.src]:view
   if(!src)return
   const top=view.surface(i)
   top.rgb.set(src.rgb);top.ink.set(src.ink);top.z.set(src.z)
   if(!e.src)for(let j=0;j<src.z.length;j++){
    const at=j*4,keep=1-src.rgb[at+3]/255
    for(let c=0;c<3;c++)top.rgb[at+c]-=src.base[at+c]*keep
    top.z[j]=src.rgb[at+3]?Math.max(0,src.z[j]-src.bz[j]*keep):0
   }
  }
 }
 function weight(e){
  return e.kind==='photo'?e.lines.reduce((v,l)=>v+l.pts.length,0):0
 }
 function commit(e,i,stay=false){
  if(paintedSamples>=600000){nextPage();return}
  let edits=0,points=weight(e)
  for(const g of historyList)if(g[0].edit){edits++;points+=weight(g[0].edit)}
  if(edits>=512||points>65536){nextPage();return}
  const p={edit:e,layer:i,x:0,y:0,a:0,r:1,tool:5,power:1,vis:0,splash:0,seed:0,color:null,cols:doc.cols}
  RecentPaint.clear()
  try{apply(paint,p)}catch{replay();note('이 작업을 마칠 수 없어요. 그림을 저장하고 다시 시도해 주세요.');return}
  navigate(e,true);paint.light()
  historyList.push([p]);paintedSamples++;future=[];original(false);controls();save()
  if(stay)layerMenu()
  else dialog.close()
 }
 function change(kind,settings={}){
  const before=state(doc.layers),after=state(before),src=before.active
  let i=src
  const e={kind,before,after}
  if(kind==='order'){
   const j=after.order.indexOf(i),k=j+settings.step
   if(j<0||k<0||k>=after.order.length)return
   ;[after.order[j],after.order[k]]=[after.order[k],after.order[j]]
  }else if(kind==='remove'){
   if(src<2||before.locked[src])return
   after.order.splice(after.order.indexOf(src),1);after.active=after.order.at(-1)
  }else{
   i=nextSlot(before)
   if(i<0){note('그림 층은 6개까지 만들 수 있어요.');return}
   if(kind==='photo'){
    after.order.unshift(i);after.isolate=true;Object.assign(e,settings)
   }else after.order.push(i)
   after.active=i;after.show[i]=true;after.locked[i]=false
   after.strength[i]=100;after.names[i]=''
   if(kind==='duplicate'){
    if(!before.show[src])return
    e.src=src;after.names[i]=(sheetTitle(src).slice(0,16)+' 사본')
    after.strength[i]=src===1?before.opacity:before.strength[src]
   }
   if(kind==='photo')after.names[i]='사진 오리기'
  }
  commit(e,i,kind!=='photo')
 }
 function verify(e,i,need,live){
  need(e&&['add','duplicate','photo','remove','order','pick'].includes(e.kind))
  if(e.kind==='pick'){
   need(!e.before&&!e.after&&live.has(i)&&SelectionRoom.valid(e));return
  }
  const {before:a,after:b}=e
  need(valid(a)&&valid(b)&&indices(a).length===live.size&&indices(a).every(n=>live.has(n)))
  if(e.kind==='order')need(i>0&&live.has(i))
  else if(e.kind==='remove'){need(i>=2&&live.has(i));live.delete(i)}
  else{
   need(i>=2&&!live.has(i))
   if(e.kind==='duplicate')need(live.has(e.src))
   if(e.kind==='photo')need(CutPhoto.valid(e))
   live.add(i)
  }
  need(indices(b).length===live.size&&indices(b).every(n=>live.has(n)))
 }
 return {indices,weight,state,valid,nextSlot,navigate,apply,commit,change,verify}
})()

;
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

;
'use strict'
const SelectionRoom=(()=>{
 function valid(e){
  return ['move','copy','erase'].includes(e.mode)&&Array.isArray(e.path)&&e.path.length>=3&&e.path.length<=512&&
   e.path.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(n=>Number.isInteger(n)&&n>=0&&n<=2048))&&
   [e.dx,e.dy].every(n=>Number.isInteger(n)&&Math.abs(n)<=2048)
 }
 // Pixel-centre even-odd scan conversion keeps crossed lassos deterministic.
 function area(w,h,path){
  const mask=new Uint8Array(w*h)
  let l=w,t=h,r=0,b=0
  for(let y=0;y<h;y++){
   const xs=[]
   for(let j=0,k=path.length-1;j<path.length;k=j++){
    const a=path[j],c=path[k]
    if((a[1]>y)===(c[1]>y))continue
    xs.push(clamp(Math.ceil(a[0]+(y+.5-a[1])*(c[0]-a[0])/(c[1]-a[1])-.5),0,w))
   }
   xs.sort((a,b)=>a-b)
   for(let j=0;j+1<xs.length;j+=2){
    const x=xs[j],end=xs[j+1]
    if(x>=end)continue
    mask.fill(1,y*w+x,y*w+end)
    l=Math.min(l,x);r=Math.max(r,end);t=Math.min(t,y);b=y+1
   }
  }
  return {mask,l,t,r,b}
 }
 function transfer(view,index,e){
  const s=view.surface(index),{w,h}=view,{rgb,z,ink}=s,{mode,dx,dy}=e
  const {mask,l,t,r,b}=area(w,h,e.path)
  // Read each source pixel before any overlapping destination can alter it.
  const reverse=dy>0||(!dy&&dx>0)
  for(let yy=t;yy<b;yy++)for(let xx=l;xx<r;xx++){
   const y=reverse?b-1-(yy-t):yy,x=reverse?r-1-(xx-l):xx
   const a=y*w+x,ai=4*a
   if(!mask[a]||!rgb[ai+3]||view.zones&&!view.zones[a])continue
   const dest=a+dy*w+dx,di=dest*4
   if(mode!=='erase'){
    if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h||dest===a||view.zones&&!view.zones[dest])continue
    const keep=1-rgb[ai+3]/255
    for(let c=0;c<3;c++){
     const fg=rgb[ai+c]-(index?0:view.base[ai+c]*keep)
     rgb[di+c]=fg+rgb[di+c]*keep
    }
    rgb[di+3]=rgb[ai+3]+rgb[di+3]*keep
    z[dest]=Math.max(0,z[a]-(index?0:view.bz[a]*keep))+z[dest]*keep
    if(ink[a]||keep<.5)ink[dest]=ink[a]
   }
   if(mode!=='copy'){
    if(index)rgb.fill(0,ai,ai+4)
    else for(let c=0;c<4;c++)rgb[ai+c]=view.base[ai+c]
    ink[a]=0;z[a]=index?0:view.bz[a]
   }
  }
 }
 function open(){
  if(!paint||!canMark())return
  const index=doc.layers.active,s=index?paint.extra?.[index]:paint
  if(!s||!s.rgb.some((v,k)=>k%4===3&&v)){
   modal('선택할 그림이 없어요','<p>그린 층을 고르거나, 사진 배경 자동 제거로 주인공을 꺼내 보세요. 글씨는 레이어에서 따로 움직여요.</p><button class="primary" id="chooseSheet">레이어 보기</button>')
   on('chooseSheet',layerMenu);return
  }
  modal('선택과 이동',`<div class="editRoom">
   <div class="editPad"><canvas id="areaCanvas" aria-label="그림 둘러 선택하고 끌어서 옮기기"></canvas></div>
   <section><button id="editSheet"></button>
    <div class="editRow"><button id="pickBox"><b class="selectGlyph"></b>네모</button><button id="pickLoop"><b class="loopGlyph"></b>올가미</button></div>
    <div class="editRow"><button id="pickAll">전체 선택</button><button id="pickReset">다시 선택</button></div>
    <p role="status" id="pickHint"></p>
    <div class="editRow"><button id="modeMove">이동</button><button id="modeCopy">복사</button><button id="modeErase">지우기</button></div>
    <div id="nudgeBox"><div class="editRow"><button id="leftStep">왼쪽</button><button id="rightStep">오른쪽</button><button id="upStep">위</button><button id="downStep">아래</button></div><small id="dropInfo"></small></div>
    <div class="editRow"><button id="cancelPick">취소</button><button id="applyPick" class="primary">적용</button></div>
   </section></div>`)
  const pad=$('areaCanvas'),ctx=pad.getContext('2d'),{w,h}=paint
  const stride=Math.ceil(Math.max(w,h)/1024)
  pad.width=Math.ceil(w/stride);pad.height=Math.ceil(h/stride)
  const back=canvas(pad.width,pad.height),front=canvas(pad.width,pad.height)
  const hint=$('pickHint')
  let loop=false,path=[],bounds=null,dx=0,dy=0,mode='move',drag=null
  $('editSheet').textContent=sheetTitle(index)+' 층 · 바꾸기'
  on('editSheet',layerMenu)
  function display(){
   ctx.drawImage(bounds&&mode!=='copy'?back:art,0,0,pad.width,pad.height)
   ctx.save();ctx.scale(pad.width/w,pad.height/h)
   if(mode!=='erase')ctx.translate(dx,dy)
   if(bounds&&mode!=='erase'&&(mode!=='copy'||dx||dy))ctx.drawImage(front,0,0,w,h)
   if(path.length>1){
    ctx.beginPath();for(const pt of path)ctx.lineTo(...pt)
    ctx.closePath();ctx.lineWidth=stride*2;ctx.strokeStyle='#142537';ctx.stroke()
    ctx.setLineDash([stride*6,stride*6]);ctx.strokeStyle=mode==='erase'?'#ff876b':'white';ctx.stroke()
    if(!bounds){ctx.fillStyle='#54baff42';ctx.fill('evenodd')}
   }
   ctx.restore()
   $('applyPick').disabled=!bounds||!!drag||mode!=='erase'&&!dx&&!dy
   $('pickBox').setAttribute('aria-pressed',!loop);$('pickLoop').setAttribute('aria-pressed',loop)
   for(const key of ['Move','Copy','Erase'])$('mode'+key).setAttribute('aria-pressed',mode===key.toLowerCase())
   $('nudgeBox').hidden=!bounds||mode==='erase'
   $('dropInfo').textContent='가로 '+dx+' px · 세로 '+dy+' px'
   $('applyPick').textContent=mode==='erase'?'지우기 적용':'적용'
   hint.textContent=bounds?(mode==='erase'?'선택한 부분만 지워요.':'끌어서 옮겨요. 아래 버튼으로 1픽셀씩 움직일 수 있어요.'):(loop?'그림 둘레를 그리면 끝이 이어져요.':'모서리에서 반대편까지 끌어 보세요.')
   if(bounds&&mode!=='erase'&&bounds.l===0&&bounds.r===w&&bounds.t===0&&bounds.b===h)hint.textContent='캔버스가 꽉 찼어요. 더 작은 부분을 다시 선택해 주세요.'
  }
  function reset(){bounds=null;dx=dy=0;drag=null;path=[];display()}
  function select(){
   const a=area(w,h,path)
   let found=false
   for(let j=0;j<a.mask.length;j++)if(a.mask[j]&&s.rgb[j*4+3]&&(!paint.zones||paint.zones[j])){found=true;break}
   if(!found){reset();hint.textContent='이 안에 그림이 없어요. 층을 확인하고 다시 골라요.';return}
   bounds=a
   // The two small previews are independent renders. Dragging never writes
   // into the work or history. The final operation uses full resolution.
   const v=Object.create(paint);v.stride=stride;v.view=back;v.ctx=back.getContext('2d')
   v.omit={index,mask:a.mask};v.light()
   v.view=front;v.ctx=front.getContext('2d');v.words=null;v.cutout=true
   v.layers={...paint.layers,show:Array.from({length:6},(_,i)=>i===index)}
   const outside=a.mask.slice();for(let i=0;i<outside.length;i++)outside[i]^=1
   v.omit={index,mask:outside};v.light()
   display()
  }
  function shift(x,y){
   if(!bounds)return
   dx=clamp(x,-bounds.l,w-bounds.r);dy=clamp(y,-bounds.t,h-bounds.b);display()
  }
  const xy=e=>{
   const b=pad.getBoundingClientRect()
   return [Math.round(w*clamp((e.clientX-b.left)/b.width)),Math.round(h*clamp((e.clientY-b.top)/b.height))]
  }
  pad.onpointerdown=e=>{
   if(drag||e.button)return
   e.preventDefault();pad.setPointerCapture(e.pointerId)
   const [x,y]=xy(e)
   drag={id:e.pointerId,x,y,dx,dy}
   if(!bounds)path=[[x,y]]
  }
  function move(e){
   if(e.pointerId!==drag?.id)return
   const [x,y]=xy(e),{x:u,y:v}=drag
   if(bounds){if(mode!=='erase')shift(drag.dx+x-u,drag.dy+y-v);return}
   if(loop){
    const [px,py]=path.at(-1)
    if(Math.hypot(px-x,py-y)<2)return
    if(path.length>=512)path=path.filter((_,i)=>!(i%2))
    path.push([x,y])
   }else path=[[u,v],[x,v],[x,y],[u,y]]
   display()
  }
  pad.onpointermove=move
  pad.onpointerup=e=>{if(e.pointerId!==drag?.id)return;move(e);drag=null;if(bounds)display();else if(path.length>=3)select();else reset()}
  pad.onlostpointercapture=pad.onpointercancel=e=>{
   if(e.pointerId!==drag?.id)return
   const prev=drag;drag=null
   if(bounds)shift(prev.dx,prev.dy);else reset()
  }
  on('pickBox',()=>{loop=false;reset()});on('pickLoop',()=>{loop=true;reset()})
  on('pickReset',reset)
  on('pickAll',()=>{
   let l=w,t=h,r=0,b=0
   for(let i=0;i<w*h;i++)if(s.rgb[i*4+3]){
    const x=i%w,y=Math.floor(i/w)
    l=Math.min(x,l);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1)
   }
   reset();path=[[l,t],[r,t],[r,b],[l,b]];select()
  })
  for(const key of ['Move','Copy','Erase'])on('mode'+key,()=>{mode=key.toLowerCase();display()})
  for(const [key,x,y] of [['up',0,-1],['down',0,1],['left',-1,0],['right',1,0]])on(key+'Step',()=>shift(dx+x,dy+y))
  on('cancelPick',()=>dialog.close())
  on('applyPick',()=>{
   if(!bounds||drag||!canMark())return
   if(mode==='erase'&&!confirm('선택한 부분만 지울까요? 실행 취소로 되돌릴 수 있어요.'))return
   Atelier.commit({kind:'pick',mode,path,dx,dy},index)
  })
  display()
 }
 return {valid,area,transfer,open}
})()

;
'use strict'
const sheetNames=['그림','꾸미기']
function sheetTitle(i){return doc.layers.names?.[i]||sheetNames[i]||('그림 '+i)}
function initSheets(){
 const state=doc.layers??{active:0,show:[true,true],locked:[false,false],opacity:100}
 doc.layers=paint.layers={...state,show:state.show.slice(),locked:state.locked.slice()}
 sheetIndicator()
}
function sheetIndicator(){
 const {active,show,locked}=doc.layers
 $('sheetName').textContent=active||doc.layers.names?.[0]?sheetTitle(active):'레이어'
 $('layerBtn').classList.toggle('on',active!==0)
 $('layerBtn').classList.toggle('blocked',!show[active]||locked[active])
 $('layerBtn').setAttribute('aria-label','레이어 · '+sheetTitle(active)+(!show[active]?' 숨김':locked[active]?' 잠김':''))
}
function canMark(){
 const {active,show,locked}=doc.layers
 if(show[active]&&!locked[active])return true
 note(sheetTitle(active)+' 층이 '+(!show[active]?'숨겨져 있어요. 눈을 눌러 주세요.':'잠겼어요. 자물쇠를 눌러 주세요.'),2600)
 layerMenu()
 return false
}
function sheetPreview(view,index){
 const source=index?paint.extra?.[index]:paint,factor=136/Math.max(paint.w,paint.h)
 const w=view.width=Math.max(1,Math.round(paint.w*factor)),h=view.height=Math.max(1,Math.round(paint.h*factor))
 if(!source)return
 const ctx=view.getContext('2d'),out=ctx.createImageData(w,h)
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
  const i=4*(Math.floor(y*paint.h/h)*paint.w+Math.floor(x*paint.w/w)),alpha=index?source.rgb[i+3]:255
  if(!alpha)continue
  for(let m=0;m<3;m++)out.data[k+m]=source.rgb[i+m]*255/alpha
  out.data[k+3]=alpha
 }
 ctx.putImageData(out,0,0)
}
function layerMenu(){
 if(!paint)return
 const state=doc.layers
 const ids=Atelier.indices(state).reverse()
 modal('레이어',`<div class="layersDesk"><section><div class="layerTools">
 <button id="newLayer">＋ 그림 층 추가</button><button id="openSelection"><b class="selectGlyph"></b>선택과 이동</button></div>
 <div class="layerRows">${ids.map(i=>`<div class="sheetRow" id="row${i}">
 <button id="selectLayer${i}"><span class="checkers"><canvas id="previewLayer${i}"></canvas></span><span><strong id="name${i}"></strong><small>${i?'투명한 그림 층':'배경 위에 그린 그림'}</small></span></button>
 <button id="eye${i}"></button><button id="lock${i}"></button></div>`).join('')}</div>
 <div id="opacityControl"></div>
 <div class="layerTools arrange"><button id="upLayer">위로</button><button id="downLayer">아래로</button><button id="cloneLayer">복제</button><button id="nameLayer">이름</button></div>
 <p id="layerStatus" role="status"></p><button id="finishLayers" class="primary">계속 그리기</button></section>
 <section><div id="wordList"></div>
 <div id="photoTools" ${doc.template||doc.manual&&doc.mode!=='photo'?'hidden':''}><button id="cutLayer">사진 배경 자동 제거</button><button id="paperToggle"></button></div>
 <button id="mergeVisible">보이는 층 합쳐 사본 만들기</button>
 <div class="layerTools danger"><button id="eraseSheet">이 층 비우기</button><button id="removeLayer">이 층 삭제</button></div>
 <p class="sheetHelp">그릴 층을 눌러요. 지우개와 선택은 그 층에만 적용돼요. 기본 두 층은 비울 수 있어요.</p></section></div>`)
 function extended(){
  if(!state.order)Object.assign(state,Atelier.state(state))
 }
 let pending=0
 function refresh(){
  for(const i of ids){
   $('name'+i).textContent=sheetTitle(i)
   $('row'+i).classList.toggle('chosen',state.active===i)
   $('selectLayer'+i).setAttribute('aria-pressed',state.active===i)
   for(const [id,v,label] of [['eye',state.show[i],['hidden','visible']],['lock',state.locked[i],['unlocked','locked']]]){
    const el=$(id+i)
    el.innerHTML=icon(label[+v])
    el.setAttribute('aria-pressed',v)
    el.title=sheetTitle(i)+' '+(id==='eye'?(v?'숨기기':'보이기'):(v?'잠금 풀기':'잠그기'))
    el.setAttribute('aria-label',el.title)
   }
  }
  const i=state.active,reason=state.locked[i]?'잠겨 있어요. 자물쇠를 눌러 풀어요.':!state.show[i]?'숨겨져 있어요. 눈을 눌러 보이게 해요.':''
  $('layerStatus').textContent=sheetTitle(i)+' 층'+(reason?'이 '+reason:'에 그려요. 보이는 층만 이미지에 담겨요.')
  $('eraseSheet').textContent=sheetTitle(i)+' 층 비우기'
  let hasInk=false
  for(let j=historyList.length-1;j>=0;j--){
   const p=historyList[j][0]
   if((p.layer??0)!==i||(p.letter&&p.letter.kind!=='merge'))continue
   if(p.edit?.kind==='order')continue
   hasInk=!p.clear&&!['add','remove'].includes(p.edit?.kind);break
  }
  $('eraseSheet').disabled=!!reason||!hasInk
  $('finishLayers').disabled=$('openSelection').disabled=!!reason
  $('removeLayer').disabled=i<2||state.locked[i]
  $('upLayer').disabled=!i||ids.indexOf(i)===0
  $('downLayer').disabled=!i||ids.indexOf(i)>=ids.length-2
  $('newLayer').disabled=$('cutLayer').disabled=ids.length>=6
  $('cloneLayer').disabled=ids.length>=6||!state.show[i]
  $('paperToggle').textContent=state.isolate?'원래 배경 보이기':'배경 대신 흰 종이'
  if(ids.length>=6)$('layerStatus').textContent+=' 그림 층은 최대 6개예요.'
  const opacity=range('layerOpacity','선택한 층 진하기',i===1?state.opacity:state.strength?.[i]??100,5,100,'%',v=>{
   if(i===1)state.opacity=v
   else{extended();state.strength[i]=v}
   if(!pending)pending=requestAnimationFrame(()=>{pending=0;if(doc.layers===state)paint.light()})
  })
  opacity.lastChild.onchange=()=>save()
  $('opacityControl').replaceChildren(opacity)
  if(typeof Lettering!=='undefined')Lettering.list()
  sheetIndicator()
 }
 for(const i of ids){
  sheetPreview($('previewLayer'+i),i)
  on('selectLayer'+i,()=>{state.active=i;refresh();save()})
  on('eye'+i,()=>{state.show[i]=!state.show[i];paint.light();refresh();save()})
  on('lock'+i,()=>{state.locked[i]=!state.locked[i];refresh();save()})
 }
 on('newLayer',()=>Atelier.change('add'))
 on('cloneLayer',()=>Atelier.change('duplicate'))
 on('removeLayer',()=>{if(confirm('선택한 층을 지울까요? 실행 취소로 되살릴 수 있어요.'))Atelier.change('remove')})
 on('upLayer',()=>Atelier.change('order',{step:1}))
 on('downLayer',()=>Atelier.change('order',{step:-1}))
 on('nameLayer',()=>{
  const i=state.active
  modal('층 이름','<input id="layerName" class="author" aria-label="층 이름" maxlength="20"><button id="renameLayer" class="primary">이름 적용</button><button id="noName">취소</button>')
  $('layerName').value=sheetTitle(i)
  on('renameLayer',()=>{extended();state.names[i]=$('layerName').value.trim().slice(0,20);save();layerMenu()})
  on('noName',layerMenu)
 })
 on('cutLayer',()=>CutPhoto.open())
 on('paperToggle',()=>{extended();state.isolate=!state.isolate;paint.light();refresh();save()})
 on('openSelection',()=>SelectionRoom.open())
 refresh()
 on('mergeVisible',()=>nextPage())
 on('finishLayers',()=>{dialog.close();original(false);save();note(sheetTitle(state.active)+' 층에 그려요')})
 on('eraseSheet',()=>{
  const i=state.active
  modal(sheetTitle(i)+' 층을 비울까요?','<p>다른 층과 배경은 남아요. 위쪽 실행 취소로 되돌릴 수 있어요.</p><button id="keepLayer" class="primary">그대로 두기</button><button id="clearLayer">이 층만 비우기</button>')
  on('keepLayer',layerMenu)
  on('clearLayer',()=>{
   if(paintedSamples>=600000)return nextPage()
   const p={...point({x:0,y:0},0,1),layer:i,r:1,tool:4,clear:true}
   paintedSamples++;RecentPaint.clear();historyList.push([p]);future=[];paint.impact(p);paint.light();controls();save();original(false);dialog.close()
   note('층을 비웠어요. 실행 취소로 되돌릴 수 있어요')
  })
 })
}
on('layerBtn',layerMenu)

;
'use strict'
// v5 containers wrap a validated v1–v4, v6, v7 or v8 document. User brush tips require schema v4.
// Local album identities are not portable. Each import gets its own entry.
const projectOpLimit=600000
// Read dimensions before handing untrusted image bytes to the browser decoder.
function imageBounds(bytes,maxPixels=24000000,maxSide=8192){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 function accept(w,h,type){
  if(!w||!h||w*h>maxPixels||Math.max(w,h)>maxSide)throw Error('이미지가 너무 커요. 크기를 줄여 주세요.')
  return type
 }
 if(bytes.length>=33&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(8)===13&&v.getUint32(12)===0x49484452)
  return accept(v.getUint32(16),v.getUint32(20),'png')
 if(bytes.length>=4&&v.getUint16(0)===0xffd8){
  let i=2
  while(i+8<bytes.length&&bytes[i++]===255){
   while(bytes[i]===255)i++
   const marker=bytes[i++]
   if(marker===218||marker===217||i+7>bytes.length)break
   const n=v.getUint16(i)
   if(n<2||i+n>bytes.length)break
   if([192,193,194].includes(marker)&&n>=8)return accept(v.getUint16(i+5),v.getUint16(i+3),'jpeg')
   i+=n
  }
 }
 throw Error('일반 JPG 또는 PNG 파일을 골라 주세요.')
}
function embeddedImage(src,small=false){
 const comma=src.indexOf(',')
 if(comma<0||src.length>(small?300000:40*1048576))throw Error('그림 파일의 크기를 확인해 주세요.')
 const header=src.slice(comma+1,comma+1+(src.startsWith('data:image/png;')?48:1398100))
 const bytes=Uint8Array.from(atob(header),x=>x.charCodeAt(0))
 const type=imageBounds(bytes,small?262144:16777216,small?512:8192)
 if(src.slice(0,comma)!=='data:image/'+type+';base64'||small&&type!=='jpeg')throw Error('이미지 형식이 맞지 않아요.')
}

function deskState(){
 const sizes=settings.map(s=>s.slice())
 const stamp=magic.startsWith('stamp'),special=Object.hasOwn(specials,magic)
 const toys={kind:stamp||special?magic:'',stampSize:stamp?settings[5][0]:stampSize,stampTint,stampTrail,lastStamp,
  sizes:{...wonderSizes,...(special?{[magic]:settings[5][0]}:{})}}
 if(stamp||special)sizes[5][0]=penSize
 return {...(activeNib==='custom'?{selectedTip}:{}),sizeLimits:{...sizeLimits},toys,activeNib,nibSizes:{...nibSizes,[activeNib]:sizes[5][0]},settings:sizes,tool,color,family,lastImpact,future}
}
function restoreDesk(state){
 sizeLimits={...state.sizeLimits}
 if(state.activeNib==='custom')selectedTip=state.selectedTip
 activeNib=state.activeNib;nibSizes={...state.nibSizes};settings=state.settings.map(v=>v.slice())
 family=state.family;lastImpact=state.lastImpact
 setColor(state.color);selectTool(state.tool)
 const t=state.toys
 if(t){
  stampSize=t.stampSize;stampTint=t.stampTint;stampTrail=t.stampTrail
  lastStamp=t.lastStamp;wonderSizes={...startingSizes,...t.sizes}
  $('stampTool').innerHTML=stickerSVG(lastStamp)+'도장'
  if(t.kind)activate(t.kind,true)
 }
 future=state.future;controls()
}
function layered(data,actions,future=[]){
 return !!data.layers?.order||actions.some(g=>g[0]?.edit)||future.some(g=>g[0]?.edit)
}
function hasWords(actions,future=[]){
 return actions.some(g=>g[0]?.letter)||future.some(g=>g[0]?.letter)
}
function projectData(title){
 const data={...doc,title}
 delete data.uid;delete data.initial
 const desk=deskState()
 if(!data.tips?.length){
  delete desk.sizeLimits['nib-custom'];delete desk.nibSizes.custom
 }
 return {format:'Impasto',version:data.rosette||data.starSky?8:layered(data,historyList,desk.future)?7:hasWords(historyList,desk.future)?6:data.tips?.length?4:3,doc:data,actions:historyList,desk}
}
function checkProject(obj){
 const need=ok=>{if(!ok)throw Error('invalid project')}
 const number=(v,min=0,max=1)=>Number.isFinite(v)&&v>=min&&v<=max
 const integer=(v,min,max)=>Number.isInteger(v)&&number(v,min,max)
 const tint=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)
 const nib=v=>typeof v==='string'&&Object.hasOwn(nibs,v)
 const xy=p=>number(p.x,-4096,4096)&&number(p.y,-4096,4096)
 need(obj?.format==='Impasto'&&[1,2,3,4,6,7,8].includes(obj.version))
 const {doc:d,desk:s}=obj
 need(d&&s&&typeof d==='object'&&!Array.isArray(d)&&typeof s==='object'&&!Array.isArray(s))
 if(d.rosette!==undefined)need(obj.version===8&&Patterns.valid(d.rosette))
 if(d.starSky!==undefined)need(obj.version===8&&Patterns.validSky(d.starSky))
 const wide=obj.version>=3
 if(obj.version===4||obj.version>=6&&d.tips!==undefined){
  need(Array.isArray(d.tips)&&d.tips.length>0&&d.tips.length<=128&&d.tips.every(BrushIO.valid))
 }else need(d.tips===undefined)
 const isTip=i=>!!d.tips&&integer(i,0,d.tips.length-1)
 // Validate historical radii against absolute tool capacities, even when a
 // smaller user preference was saved after the stroke was made.
 const radiusCap=[0,1,2,3,4,5,6].map(i=>maxWidth(i)*(i===5 ? .5 : i===4 ? .55 : 1.3))
 const limits=wide?s.sizeLimits:{}
 need(limits&&typeof limits==='object'&&!Array.isArray(limits))
 for(const [key,n] of Object.entries(limits)){
  const impact=/^tool[0-3]$/.test(key)
  need(impact||key==='nib-custom'||key==='tool4'||key==='stamp'||key.startsWith('nib-')&&nib(key.slice(4))||
    key.startsWith('wonder-')&&Object.hasOwn(specials,key.slice(7)))
  need(sizeSteps.includes(n)&&n<=maxWidth(impact?0:5))
 }
 const maxFor=(key,i=5)=>wide?(limits[key]??(i<4?280:480)):280
 if(obj.version>=7&&d.layers?.order){need(Atelier.valid(d.layers))}
 else if(d.layers!==undefined){
  need(!d.layers.order&&!d.layers.strength&&!d.layers.names&&!d.layers.isolate)
  const l=d.layers
  need(integer(l.active,0,1)&&integer(l.opacity,5,100))
  for(const a of [l.show,l.locked])need(Array.isArray(a)&&a.length===2&&a.every(b=>typeof b==='boolean'))
 }
 const toys=s.toys
 if(toys!==undefined){
  need(typeof toys.lastStamp==='string'&&Object.hasOwn(motifs,toys.lastStamp))
  need(integer(toys.stampSize,1,maxFor('stamp'))&&typeof toys.stampTint==='boolean'&&typeof toys.stampTrail==='boolean')
  need(typeof toys.kind==='string'&&(!toys.kind||s.tool===5&&(Object.hasOwn(specials,toys.kind)||toys.kind.startsWith('stamp:')&&Object.hasOwn(motifs,toys.kind.slice(6)))))
  if(toys.kind==='starshower'||toys.kind==='mandala')need(obj.version===8&&(toys.kind==='starshower'?d.starSky:d.rosette))
  for(const key of Object.keys(specials)){
   if((key==='mandala'||key==='starshower')&&toys.sizes[key]===undefined&&toys.kind!==key)continue
   need(integer(toys.sizes[key],1,maxFor('wonder-'+key)))
  }
 }
 need(typeof d.title==='string'&&d.title.length>0&&d.title.length<=256&&tint(d.paper)&&integer(d.cols,12,180))
 need(['paper','photo','ref','burst','oil'].includes(d.mode))
 const sample=/^(frog|rabbit)\.webp$/.test(d.src)
 const page=/^assets\/([a-z]+)\.svg$/.exec(d.src)
 const builtIn=!!page&&Object.hasOwn(typeof pages==='undefined'?{cat:1,whale:1,orbit:1,wings:1}:pages,page[1])
 const template=builtIn||d.template===true&&d.manual===true&&d.src?.startsWith?.('data:image/png;base64,')===true
 need(typeof d.src==='string'&&(sample||template||/^data:image\/(?:png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(d.src)))
 if(!sample&&!builtIn)embeddedImage(d.src)
 need(d.ref==null||sample&&d.ref===d.src.replace('.webp','-art.webp'))
 need(d.mode!=='ref'||d.ref)
 need(!!d.template===template&&(!template||d.mode==='photo'))
 need(d.idea==null||integer(d.idea,0,prompts.length-1))
 need(d.author==null||typeof d.author==='string'&&d.author.length<=128)
 need(d.workId==null||typeof d.workId==='string'&&/^[0-9a-f]{32}$/.test(d.workId))
 if(d.signature){
  const g=d.signature
  need(tint(g.ink)&&number(g.x)&&number(g.y)&&number(g.width,.05,.65)&&Array.isArray(g.lines)&&g.lines.length)
  let count=0
  for(const line of g.lines){
   need(Array.isArray(line)&&line.length)
   for(const v of line)need(++count<=150000&&Array.isArray(v)&&v.length===3&&number(v[0],0,1000)&&number(v[1],0,330)&&number(v[2]))
  }
 }
 need((nib(s.activeNib)||s.activeNib==='custom'&&isTip(s.selectedTip))&&integer(s.tool,0,6)&&integer(s.lastImpact,0,3)&&['draw','impact'].includes(s.family))
 need(tint(s.color)||s.color===null&&!d.manual&&s.tool!==6)
 if(s.activeNib==='custom'||s.nibSizes.custom!==undefined)need(integer(s.nibSizes.custom,1,maxFor('nib-custom')))
 for(const name of Object.keys(nibs))need(integer(s.nibSizes[name],1,maxFor('nib-'+name)))
 need(Array.isArray(s.settings)&&s.settings.length===7)
 s.settings.forEach((v,i)=>{
  need(Array.isArray(v)&&v.length===configs[i].length&&integer(v[0],minWidth(i),i===6?0:maxFor(i===5?'nib-'+s.activeNib:'tool'+i,i)))
  need(v.slice(1).every(k=>integer(k,0,100)))
 })
 let count=0,edits=0,changes=0,refinements=0
 const liveSheets=new Set([0,1])
 const live=new Set()
 need(Array.isArray(s.future)&&s.future.length<=projectOpLimit)
 for(const stack of [obj.actions,s.future.slice().reverse()]){
  if(stack!==obj.actions&&obj.version>=7){
   const current=Atelier.indices(d.layers||{})
   need(current.length===liveSheets.size&&current.every(i=>liveSheets.has(i)))
  }
  need(Array.isArray(stack))
  for(const group of stack){
   need(Array.isArray(group)&&group.length)
   for(const p of group){
    if(++count>projectOpLimit)throw Error('60만 점을 넘었어요. 새 종이에 이어 그려 주세요.')
    need(p&&integer(p.tool,0,6)&&integer(p.cols,12,180)&&xy(p))
    need(number(p.a,-7,7)&&number(p.power)&&number(p.vis)&&number(p.splash)&&number(p.r,0,wide?radiusCap[p.tool]:366)&&integer(p.seed,0,4294967295))
    need(p.color===null||Array.isArray(p.color)&&p.color.length===3&&p.color.every(v=>number(v,0,255)))
    need(p.tool!==6||p.color)
    need(p.from==null||xy(p.from));need(p.nib==null||nib(p.nib))
    need(p.zone==null||integer(p.zone,0,4194304))
    need(p.tool===6||p.r>0)
    if(p.prism!==undefined){
     need(obj.version===8&&d.starSky&&p.tool===5&&p.color&&!p.nib&&!p.edit&&!p.letter&&!p.ribbon&&!p.shape&&!p.stamp&&p.tip===undefined)
     const u=p.prism
     need(Array.isArray(u)&&u.length===3&&number(u[0],0,360)&&number(u[1],0,18000)&&integer(u[2],0,4))
    }
    if(p.begin!==undefined)need(typeof p.begin==='boolean')
    if(p.tip!==undefined||p.shape||p.stamp||p.ribbon)need(p.tool===5)
    need(p.ribbon===undefined||p.ribbon===true&&p.tool===5&&!p.nib)
    if(p.tip!==undefined)need(isTip(p.tip)&&p.tool===5&&!p.nib&&!p.from&&!p.shape&&!p.design&&!p.stamp&&!p.clear&&!p.ribbon)
    need(p.layer===undefined||integer(p.layer,0,obj.version>=7?5:1))
    if(p.edit!==undefined){
     need(obj.version>=7&&++changes<=512&&group.length===1&&p.tool===5&&p.layer!==undefined&&p.letter===undefined&&
      !p.clear&&!p.shape&&!p.stamp&&p.tip===undefined&&!p.nib&&!p.from&&!p.ribbon)
     Atelier.verify(p.edit,p.layer,need,liveSheets)
     if(p.edit.kind==='photo')need(!template&&(refinements+=Atelier.weight(p.edit))<=65536)
    }else need(liveSheets.has(p.layer??0))
    need(p.clear===undefined||p.clear===true&&group.length===1&&p.tool===4)
    if(p.letter!==undefined){
     need(obj.version>=6&&group.length===1&&p.tool===5&&p.layer===1&&!p.shape&&!p.stamp&&p.tip===undefined&&!p.nib&&!p.from&&!p.ribbon)
     const {id,kind,value:v}=p.letter
     need(++edits<=4096&&typeof id==='string'&&/^[a-f0-9]{32}$/.test(id))
     need(['set','drop','merge','front'].includes(kind)&&(kind==='set'||live.has(id)))
     if(kind==='drop')need(v===undefined)
     else{
      need(v&&typeof v.text==='string'&&v.text.length<=240&&v.text.trim()&&v.text.split('\n').length<=6)
      need(number(v.x)&&number(v.y)&&integer(v.size,12,560)&&integer(v.rotation,-180,180)&&integer(v.opacity,5,100))
      need(integer(v.font,0,3)&&['left','center','right'].includes(v.align)&&tint(v.color)&&tint(v.outline))
      need(['stroke','bold','italic','visible','locked'].every(k=>typeof v[k]==='boolean'))
     }
     if(kind==='drop'||kind==='merge')live.delete(id)
     else live.add(id)
     need(live.size<=16)
    }
    if(p.design)need(p.design===true&&typeof p.stamp==='string'&&Object.hasOwn(stickerParts,p.stamp))
    else need(!p.stamp||Object.values(motifs).some(m=>m[2]===p.stamp))
    if(p.shape){
     need(p.color&&typeof p.shape==='string'&&p.shape.length<500&&/^M[0-9. e+MLHVAZ-]+$/.test(p.shape))
     need(p.shape.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g)?.every(n=>number(+n,-4096,4096)))
     need(Array.isArray(p.bounds)&&p.bounds.length===4&&p.bounds.every(v=>integer(v,0,2048)))
     need(p.bounds[2]>p.bounds[0]&&p.bounds[3]>p.bounds[1])
     if(typeof Path2D==='function')new Path2D(p.shape)
    }
   }
  }
 }
 return obj
}
function saveWork(){
 if(!doc)return
 modal('작품 저장','<div class="now"><img id="cover" alt=""><div><label for="workName">그림 이름</label><div class="rename"><input id="workName" maxlength="64"></div></div></div><button id="saveFile" class="primary">'+icon('save')+'작품 파일 만들기 · .impasto</button><p id="fileStatus" role="status"></p><p>사진, 숨긴 층, 서명, 작가 이름, 사용한 붓이 함께 담겨요. 글씨를 다시 고치려면 작품 파일을 저장하세요.</p><button id="saveImage">'+icon('share')+'이미지 저장 · PNG / 투명 PNG / JPG</button><details><summary>보호자용 · 그린 기록과 이어 그리기</summary><div id="workMeter"></div><button id="extendWork">새 종이에 이어 그리기</button></details><button id="manageFiles" class="vaultLink">저장 공간 · 전체 백업</button>')
 const status=$('fileStatus'),name=$('workName')
 $('cover').src=thumbnail().src;name.value=doc.title
 const n=actionCount()
 $('workMeter').textContent='그린 기록 '+n.toLocaleString()+' / 600,000점 · 다시 실행 포함'
 status.textContent=unsaved?'자동 저장을 확인할 수 없어요. 꼭 파일을 저장해 주세요.':n>=480000?'그린 기록이 많아요. 작품 파일을 남기고 새 종이에 이어 그려 보세요.':''
 on('saveImage',()=>$('share').click())
 on('manageFiles',openVault);on('extendWork',nextPage)
 on('saveFile',async()=>{
  const title=name.value.trim().replace(/\.impasto$/i,'').slice(0,64)||'나의 그림'
  const done=busyDialog()
  try{
   status.textContent='작품을 담고 있어요…'
   const blob=await StudioFiles.encode(projectData(title),n=>status.textContent=n.toLocaleString()+'점 담았어요')
   doc.title=$('title').textContent=title;save()
   readyDownloads('작품 파일이 준비됐어요',[{name:title.replace(/[\\/:*?"<>|]/g,'_')+'.impasto',blob}],saveWork)
  }catch(e){status.textContent=storageMessage(e,'작품 파일을 만들 수 없어요. 그림을 PNG로도 저장해 주세요.')}
  finally{done()}
 })
}
function nextPage(){
 modal('새 종이에 이어 그릴까요?','<img id="preview" alt=""><p>보이는 층을 한 장으로 합쳐요. 합친 뒤에는 이전 선과 글씨를 따로 고칠 수 없고, 숨긴 층과 서명은 빠져요. 편집 가능한 원본을 남길지 골라 주세요.</p><button class="primary" id="makePage">보관하고 합치기</button><button id="flattenOnly" class="discardChoice">보관하지 않고 합치기</button><button id="backPage">돌아가기</button>')
 $('preview').src=thumbnail().src
 on('backPage',()=>dialog.close())
 async function flatten(decision){
  const src=art.toDataURL('image/png')
  if(!src.startsWith('data:image/png;base64,')){note('새 종이를 준비하지 못했어요');return}
  if(await switchWork({src,title:doc.title.slice(0,48)+' 이어서',manual:true,mode:'photo',paper:'#ffffff',cols:60},[],decision))
   note('보이는 층을 합쳤어요')
 }
 on('makePage',()=>flatten('keep'))
 on('flattenOnly',()=>confirmDiscard(()=>flatten('discard'),nextPage,true))
}
function chooseWork(){$('workFile').click()}
on('saveWork',saveWork)
$('workFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f||switching)return
 const done=busyDialog()
 try{
  if(await StudioFiles.tag(f).catch(()=>'')===StudioFiles.box){done();return await showRestore(f)}
  const {doc:data,actions,desk}=await StudioFiles.decode(f)
  delete data.initial;data.uid=newID()
  done()
  if(await switchWork(data,actions,'ask',desk))note('그림을 열었어요. 이어서 그려 보세요!')
 }catch{
  modal('작품 파일을 확인해 주세요','<p>Impasto에서 저장한 작품 파일을 골라 주세요. 손상되었거나 너무 큰 파일은 열 수 없어요.</p><button class="primary" id="retryFile">다시 고르기</button>')
  on('retryFile',chooseWork)
 }finally{done()}
}

;
'use strict'
const Tips=(()=>{
 const decoded=new WeakMap()
 function pixels(t){
  if(!decoded.has(t))decoded.set(t,BrushIO.dec(t.mask))
  return decoded.get(t)
 }
 function same(a,b){
  return a&&b&&a.mask===b.mask&&a.flow===b.flow&&a.spacing===b.spacing&&a.turn===b.turn&&a.name===b.name
 }
 function dab(surface,p){
  const t=surface.tips?.[p.tip]
  if(!t)return
  const map=pixels(t),n=BrushIO.edge,c=p.color||surface.sample(p.x,p.y)
  const r=Math.max(.85,p.r),co=Math.cos(p.a),si=Math.sin(p.a)
  const half=(Math.abs(co)+Math.abs(si))*r+1
  const [l,y,w,h]=surface.box(p.x,p.y,half)
  const step=n/(2*r),amount=t.flow*.01*(.64+p.power*.36)/255
  for(let j=y;j<y+h;j++){
   let u=((l-p.x)*co+(j-p.y)*si)*step+n/2
   let v=((j-p.y)*co-(l-p.x)*si)*step+n/2
   for(let i=l;i<l+w;i++,u+=co*step,v-=si*step){
    if(u<0||v<0||u>=n||v>=n)continue
    const k=j*surface.w+i
    if(surface.zones&&(!p.zone||p.zone!==surface.zones[k]))continue
    const a=map[(v|0)*n+(u|0)]*amount
    if(!a)continue
    if(a>=.08)surface.ink[k]=1
    const rgb=surface.rgb,pos=k*4
    for(let m=0;m<3;m++)rgb[pos+m]+=(c[m]-rgb[pos+m])*a
    rgb[pos+3]+=(255-rgb[pos+3])*a
    surface.z[k]*=1-a
   }
  }
 }
 function walk(state,from,q,t,size,place){
  const start=from||q,dx=q.x-start.x,dy=q.y-start.y,len=Math.hypot(dx,dy)
  const angle=t.turn?Math.atan2(dy,dx):0,step=Math.max(2,size*t.spacing/100)
  if(state.nextTip===undefined){place(start,angle);state.nextTip=step}
  if(!len)return
  let distance=state.nextTip
  for(;distance<=len;distance+=step)place({x:start.x+dx*distance/len,y:start.y+dy*distance/len},angle)
  state.nextTip=distance-len
 }
 function draw(q,power,from){
  const tip=selectedTip,t=doc.tips[tip],width=settings[5][0]
  const zone=paint.zones?.[Math.floor(down.start.y)*paint.w+Math.floor(down.start.x)]
  const count=down.list.length
  walk(down,from,q,t,width,(pos,a)=>{
   const p=point(pos,a,power)
   p.tip=tip
   if(down.pencil)p.r*=.48+.52*power
   if(zone)p.zone=zone
   paint.impact(p);down.list.push(p)
  })
  if(down.list.length!==count){
   const s=from||q,pad=width*.72+5
   paint.lightLine(s,q,pad)
  }
 }
 function starters(){
  const n=BrushIO.edge
  const field=(name,spacing,flow,turn,fn)=>{
   const a=new Uint8Array(n*n)
   for(let y=0;y<n;y++)for(let x=0;x<n;x++)a[y*n+x]=Math.round(255*clamp(fn(2*(x+.5)/n-1,2*(y+.5)/n-1)))
   return BrushIO.tip(name,a,spacing,flow,turn)
  }
  const rand=rng(819),dots=Array.from({length:51},()=>[1.72*rand()-.86,1.72*rand()-.86,.015+rand()**3*.077,.36+rand()*.64])
  return [
   field('깃털 붓',12,64,true,(x,y)=>{
    const d=y+.21*(x*x-.5),f=1-(x/.96)**2-(d/.61)**2
    return clamp(f*6)*(.49+.32*Math.sin(58*d)+.17*Math.cos(34*d+.6*x))
   }),
   field('데이지',104,100,false,(x,y)=>{
    const r=Math.hypot(x,y),a=Math.atan2(y,x)
    return r<.17?1:r<.24?0:clamp((.65+.305*Math.cos(a*8)-r)*25)*clamp((r-.235)*12)
   }),
   field('안개 별빛',38,93,false,(x,y)=>{
    let light=0
    for(const [a,b,r,k] of dots)light=Math.max(light,k*clamp(2-2*Math.hypot(x-a,y-b)/r))
    return Math.max(light,clamp((.42-Math.sqrt(Math.abs(x))*.86-Math.sqrt(Math.abs(y))*.86)*16),
     clamp((.33-Math.sqrt(Math.abs(x-.38))*.9-Math.sqrt(Math.abs(y+.42))*.9)*20))
   })
  ]
 }
 return {pixels,same,dab,walk,draw,starters}
})()
let selectedTip=0
const brushRack={samples:null,items:[],loading:null,sessionOnly:false,writing:false,drafts:[],removed:null}
function loadRack(){
 if(!brushRack.loading)brushRack.loading=(async()=>{
  try{
   const rows=await transaction(false,s=>s.get('brush-shelf-v1'))
   if(rows!==undefined&&(!Array.isArray(rows)||rows.length>48||!rows.every(BrushIO.valid)))throw Error()
   brushRack.items=rows??[];brushRack.sessionOnly=false
   return true
  }catch{
   brushRack.sessionOnly=true;brushRack.loading=null
   return false
  }
 })()
 return brushRack.loading
}
async function persistRack(items){
 if(!Array.isArray(items)||!await loadRack()||brushRack.writing)return false
 brushRack.writing=true
 try{
  if(items.length>48||!items.every(BrushIO.valid))return false
  await Journal.preferences(store=>store.put(items,'brush-shelf-v1'))
  brushRack.items=items
  return true
 }catch{return false}finally{brushRack.writing=false}
}
function selectImported(t){
 doc.tips??=[]
 let tip=doc.tips.findIndex(a=>Tips.same(a,t))
 if(tip<0){
  if(doc.tips.length>=128)return false
  const {name,mask,turn,spacing,flow}=t
  tip=doc.tips.push({name,mask,turn,spacing,flow})-1
 }
 paint.tips=doc.tips
 selectTool(5);nibSizes[activeNib]=settings[5][0]
 activeNib='custom';selectedTip=tip
 settings[5][0]=nibSizes.custom??104
 selectTool(5);original(false);dialog.close();save()
 return true
}

function brushPanel(){
 return `<nav class="roomTabs seg" aria-label="붓 보관함"><button id="basicsTab">기본 붓</button><button id="myTab">내 붓 · 가져오기</button></nav>
 <section class="myShelf">
  <div class="rackHead"><h3>내 붓</h3><span id="rackCount"></span>
   <button id="makeTip" aria-label="붓끝 직접 그리기">직접 그리기</button>
   <button id="bringBrush" aria-label="다른 앱의 붓 가져오기">${icon('plus')} 가져오기</button></div>
  <div class="findTip"><input id="tipQuery" type="search" aria-label="붓 찾기" placeholder="이름으로 붓 찾기" maxlength="30"><select id="tipScope" aria-label="붓 종류"><option value="">모든 붓</option><option value="saved">보관한 붓</option><option value="fav">즐겨찾기</option><option value="recent">최근 사용</option><option value="trial">시험 중</option><option value="sample">예제 붓</option></select></div>
  <div id="rackNav"><button id="rackPrev" aria-label="이전 붓">${icon('next')}</button>
   <div id="rackList"></div><button id="rackNext" aria-label="다음 붓">${icon('next')}</button></div>
  <div class="rackMeta"><span id="tipState"></span><button id="undoTip" hidden>삭제 취소</button><button id="retryRack" hidden>다시 읽기</button></div>
  <div id="tipEdit"><div class="rackInfo"><button id="favTip" aria-label="즐겨찾기"></button><input aria-label="붓 이름" maxlength="30" id="tipName" autocomplete="off" spellcheck="false">
   <button id="gbrOut" title="이 붓끝을 GBR 파일로 저장" aria-label="GBR 파일로 저장">${icon('save')} GBR</button>
   <button id="forgetTip">삭제</button></div>
  <div class="brushTrial"><canvas id="trial" width="720" height="170" aria-label="여기에 붓 시험하기"></canvas>
   <button id="freshTrial" title="시험 칸 지우기" aria-label="시험 칸 지우기">${icon('reset')}</button><span id="trialHelp">여기에 그려 보세요</span></div>
  <div class="tipSliders" id="tipSliders"></div>
  <div class="tipOptions"><button id="tipTurn">방향 따라 돌기</button><button id="tipInvert">명암 반전</button></div>

  <div class="finishRack"><button id="keepBatch" hidden>모두 담기</button><button id="storeTip">보관하기</button><button id="useTip" class="primary">이 붓 쓰기</button></div></div>
  <div class="rackStatus" id="rackStatus" role="status"></div>
 </section>
 <section class="tipMaker" id="tipMaker" hidden>
  <div class="rackHead"><h3>붓끝 그리기</h3><button id="endMaker">돌아가기</button></div>
  <div class="makerPaper"><canvas id="makePad" width="480" height="480" aria-label="붓으로 만들 모양 그리기"></canvas></div>
  <div class="makerControls"><button id="makeUndo" aria-label="마지막 선 지우기">${icon('undo')}</button>
   <button id="makeErase" aria-pressed="false">지우개</button><button id="clearPad">모두 지우기</button></div>
  <div id="makeWidth"></div>
  <div class="rackStatus" id="makeGuide" role="status">흰 칸에 그린 모양이 새 붓끝이 돼요.</div>
  <button class="primary" id="testNewTip">이 모양 시험하기</button>
 </section>`
}
function openRack(my=false){
 const root=$('rackList'),input=$('brushFile'),pad=$('trial'),status=$('rackStatus')
 const alive=()=>dialog.open&&root.isConnected&&$('rackList')===root
 const samples=brushRack.samples??=Tips.starters()
 const original=doc?.tips?.[selectedTip]
 const query=$('tipQuery'),scope=$('tipScope')
 let batch=brushRack.drafts,list=[],index=0,t,player,trialStroke,reverse=false,busy=false,confirmDelete=false
 function mode(my){
  $('myTab').setAttribute('aria-pressed',my);$('basicsTab').setAttribute('aria-pressed',!my)
  $('myTab').classList.toggle('active',my);$('basicsTab').classList.toggle('active',!my)
  $('myTab').closest('.brushRoom').classList.toggle('mySelected',my)
 }
 mode(my||activeNib==='custom')
 on('basicsTab',()=>mode(false));on('myTab',()=>mode(true))
 const saved=a=>brushRack.items.find(x=>Tips.same(a,x))
 function rebuild(reset=false){
  if(reset){query.value='';scope.value=''}
  const term=(query.value||'').trim().toLowerCase()
  list=[...batch,...brushRack.items,...samples]
  if(activeNib==='custom'&&original&&!list.some(x=>Tips.same(x,original)))list.push(original)
  if(scope.value==='saved')list=brushRack.items
  if(scope.value==='sample')list=samples
  if(scope.value==='fav')list=brushRack.items.filter(x=>x.favorite===true)
  if(scope.value==='recent')list=brushRack.items.filter(x=>Number.isFinite(x.used)).sort((a,b)=>b.used-a.used)
  if(scope.value==='trial')list=batch.filter(a=>!saved(a))
  list=list.filter((x,i,all)=>x.name.toLowerCase().includes(term)&&all.findIndex(y=>Tips.same(x,y))===i)
  $('keepBatch').hidden=batch.length<2||!!term||!!scope.value
  $('undoTip').hidden=!brushRack.removed
  $('retryRack').hidden=!brushRack.sessionOnly
 }
 function search(){
  if(busy)return
  rebuild();$('tipEdit').hidden=!list.length
  if(list.length)return choose(0)
  t=null;root.replaceChildren();$('rackCount').textContent='0개'
  $('rackNext').disabled=$('rackPrev').disabled=true
  $('tipState').textContent='찾는 붓이 없어요'
  status.textContent='검색어를 지우거나 모든 붓을 선택해 보세요.'
 }
 query.oninput=scope.onchange=search
 function sampleStroke(blank=false){
  const w=pad.width,h=pad.height
  player=new Paint(pad,w,h,new Uint8ClampedArray(w*h*4))
  player.tips=[t];player.rgb.fill(255);trialStroke=null
  const dark=color&&hex(color).reduce((a,b)=>a+b,0)>570
  if(dark)player.rgb.fill(47)
  if(!blank){
   const state={}
   let last
   for(let i=0;i<=70;i++){
    const q={x:64+i*8.3,y:86+34*Math.sin(2.7*Math.PI*i/70)}
    practice(state,last,q,.76)
    last=q
   }
  }
  player.light();$('trialHelp').hidden=false
 }
 function practice(state,last,q,power){
  Tips.walk(state,last,q,t,76,(pt,a)=>player.impact({...pt,tool:5,tip:0,a,power,r:38*(.65+.35*power),color:hex(color||'#326da5')}))
 }
 function trialMove(e){
  const b=pad.getBoundingClientRect()
  const q={x:(e.clientX-b.left)*pad.width/b.width,y:(e.clientY-b.top)*pad.height/b.height}
  practice(trialStroke,trialStroke.last,q,e.pointerType==='pen'?e.pressure||.18:.82)
  trialStroke.last=q;player.light()
 }
 pad.onpointerdown=e=>{
  if(!t||busy||trialStroke||e.button!==0)return
  e.preventDefault();pad.setPointerCapture(e.pointerId)
  if(!$('trialHelp').hidden)sampleStroke(true)
  $('trialHelp').hidden=true;trialStroke={id:e.pointerId};trialMove(e)
 }
 pad.onpointermove=e=>{if(trialStroke?.id===e.pointerId)trialMove(e)}
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(trialStroke?.id===e.pointerId)trialStroke=null}
 on('freshTrial',()=>sampleStroke(true))
 function display(msg=''){
  const page=Math.floor(index/6)*6
  root.replaceChildren()
  for(let i=page;i<Math.min(page+6,list.length);i++){
   const b=document.createElement('button'),c=canvas(64,64),title=document.createElement('span')
   title.textContent=(saved(list[i])?.favorite?'★ ':'')+list[i].name;b.title=title.textContent
   b.setAttribute('aria-pressed',i===index)
   const mini=new Paint(c,64,64,new Uint8ClampedArray(64*64*4))
   mini.tips=[{...list[i],flow:100}];mini.rgb.fill(255)
   mini.impact({tool:5,tip:0,x:32,y:32,r:29,a:0,power:1,color:hex(['#3668ab','#bd427b','#238479'][i%3])})
   mini.light();b.append(c,title);root.append(b)
   b.onclick=()=>{if(!busy)choose(i)}
  }
  $('rackCount').textContent=(index+1)+' / '+list.length
  $('rackPrev').disabled=page===0;$('rackNext').disabled=page+6>=list.length
  const item=saved(list[index])
  $('tipEdit').hidden=false
  $('forgetTip').hidden=!item
  $('favTip').textContent=item?.favorite?'★':'☆'
  $('favTip').setAttribute('aria-pressed',!!item?.favorite)
  $('tipState').textContent=(item?'보관됨':batch.includes(list[index])?'시험 중 · 아직 저장 전':original===list[index]?'작품 속 붓':'예제 붓')+' · '+brushRack.items.length+'/48 보관'
  $('storeTip').textContent=item?'변경 저장':'보관하기'
  $('useTip').textContent=item?'이 붓 쓰기':'저장하고 쓰기'
  $('forgetTip').textContent='삭제';confirmDelete=false
  $('tipTurn').setAttribute('aria-pressed',t.turn);$('tipInvert').setAttribute('aria-pressed',reverse)
  status.textContent=msg||(brushRack.sessionOnly?'보관함을 읽지 못했어요. 다시 읽거나 GBR로 저장하세요.':'BRUSH · BRUSHSET · ABR · GBR · PNG에서 붓끝을 가져와요.')
 }
 function choose(i,msg){
  index=i;t={...list[i]};reverse=false
  $('tipName').value=t.name
  const sliders=$('tipSliders');sliders.replaceChildren()
  for(const [key,title,hi] of [['spacing','간격',150],['flow','진하기',100]]){
   sliders.append(range('tip-'+key,title,t[key],5,hi,'%',n=>{t[key]=n;sampleStroke()}))
  }
  display(msg);sampleStroke()
 }
 on('rackPrev',()=>choose(Math.max(0,Math.floor(index/6)*6-6)))
 on('rackNext',()=>choose(Math.min(list.length-1,Math.floor(index/6)*6+6)))
 on('tipTurn',()=>{t.turn=!t.turn;$('tipTurn').setAttribute('aria-pressed',t.turn);sampleStroke()})
 on('tipInvert',()=>{
  const a=Tips.pixels(list[index])
  reverse=!reverse
  if(reverse&&a.every(x=>x===255)){reverse=false;status.textContent='이 붓은 반전하면 빈 모양이 돼요.';return}
  t={...t,mask:reverse?BrushIO.enc(a.map(v=>255-v)):list[index].mask}
  $('tipInvert').setAttribute('aria-pressed',reverse);sampleStroke()
 })
 function lock(v){
  busy=v;root.closest('.myShelf').inert=v
 }
 function chosen(){return {...t,name:BrushIO.label($('tipName').value)}}
 async function change(build,after){
  if(busy)return
  lock(true)
  try{
   if(!await loadRack()){
    $('retryRack').hidden=false;status.textContent='내 붓을 읽지 못해요. 다시 읽거나 GBR로 저장하세요.';return
   }
   const items=brushRack.items.slice(),result=build(items)
   if(!result)return
   if(items.length>48){status.textContent='내 붓은 48개까지예요. 쓰지 않는 붓을 삭제해 주세요.';return}
   if(!await persistRack(items)){status.textContent='저장에 실패했어요. 기존 붓은 그대로예요. 공간을 확인해 주세요.';return}
   after(result)
  }finally{lock(false)}
 }
 function refreshList(tip,msg){
  if(!alive())return
  rebuild(true);choose(Math.max(0,list.findIndex(a=>Tips.same(a,tip))),msg)
 }
 function store(use=false,fav=false){
  if(!t)return
  const tip=chosen(),was=list[index]
  if(use&&doc.tips?.length>=128&&!doc.tips.some(a=>Tips.same(a,tip))){
   status.textContent='한 작품에서 사용하는 붓 모양은 128개까지예요.';return
  }
  return change(items=>{
   const idx=items.findIndex(x=>Tips.same(x,was)),other=items.findIndex(x=>Tips.same(x,tip))
   if(idx>=0&&other>=0&&idx!==other){status.textContent='같은 붓이 있어요. 다른 이름을 골라 주세요.';return}
   const old=items[idx>=0?idx:other]
   tip.favorite=fav?!old?.favorite:!!old?.favorite
   if(use)tip.used=Date.now()
   else if(old?.used)tip.used=old.used
   if(old)items[items.indexOf(old)]=tip
   else items.unshift(tip)
   return tip
  },tip=>{
   brushRack.drafts=batch=batch.filter(a=>!Tips.same(a,was))
   if(use&&alive()&&selectImported(tip))note(tip.name+' · 내 붓으로 그려요')
   else refreshList(tip,'내 붓에 저장했어요.')
  })
 }
 on('useTip',()=>store(true))
 on('storeTip',()=>store())
 on('favTip',()=>store(false,true))
 on('keepBatch',()=>{
  const rows=batch.map(a=>a===list[index]?chosen():a)
  return change(items=>{
   for(const a of rows.slice().reverse())if(!items.some(b=>Tips.same(a,b)))items.unshift(a)
   return true
  },()=>{brushRack.drafts=batch=[];refreshList(rows[0],'내 붓에 담았어요.')})
 })
 on('forgetTip',()=>{
  if(!confirmDelete){
   confirmDelete=true;$('forgetTip').textContent='삭제 확인'
   status.textContent='보관함에서만 지워요. 이미 그린 그림은 남아요. 다시 누르면 삭제돼요.';return
  }
  const remove=list[index]
  return change(items=>{
   const at=items.findIndex(a=>Tips.same(a,remove))
   if(at>=0)return {tip:items.splice(at,1)[0],at}
  },removed=>{
   brushRack.removed=removed
   brushRack.drafts=batch=batch.filter(a=>!Tips.same(a,remove))
   if(activeNib==='custom'&&Tips.same(doc.tips?.[selectedTip],remove)){
    const oldTool=tool
    if(magic)endMagic()
    nibSizes.custom=settings[5][0];activeNib='pencil';settings[5][0]=nibSizes.pencil
    selectTool(oldTool);save()
   }
   refreshList(null,'보관함에서 지웠어요. 마지막 삭제는 앱을 닫기 전까지 취소할 수 있어요.')
  })
 })
 on('undoTip',()=>change(items=>{
  const {tip,at}=brushRack.removed
  if(!saved(tip))items.splice(at,0,tip)
  return tip
 },tip=>{brushRack.removed=null;refreshList(tip,'붓을 다시 담았어요.')}))
 on('retryRack',async()=>{
  if(await loadRack())refreshList(null,'내 붓을 다시 읽었어요.')
  else status.textContent='내 붓을 아직 읽을 수 없어요. 잠시 후 다시 시도해 주세요.'
 })
 function drafts(rows){
  const next=[...rows,...batch.filter(a=>!rows.some(b=>Tips.same(a,b)))]
  if(next.length>24&&!confirm('시험 중인 붓은 24개까지예요. 가장 오래된 임시 붓을 빼고 새 붓을 볼까요?'))return false
  brushRack.drafts=batch=next.slice(0,24);rebuild(true);return true
 }
 on('gbrOut',()=>{
  const tip=chosen(),a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([BrushIO.writeGBR(tip)],{type:'application/octet-stream'}))
  a.href=url;a.download=tip.name.replace(/[\\/:*?"<>|]/g,'_')+'.gbr'
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
  status.textContent='GBR에는 붓끝과 간격이 담겨요. 공유할 수 있는 붓만 나눠 주세요.'
 })
 on('makeTip',()=>{
  const panel=root.closest('.myShelf')
  panel.hidden=true;$('tipMaker').hidden=false
  editTip(draft=>{
   panel.hidden=false;$('tipMaker').hidden=true
   if(!draft)return
   if(drafts([draft]))choose(0,'직접 그린 붓이에요. 이름을 붙이고 시험해 보세요.')
  })
 })
 on('bringBrush',()=>{input.value='';input.click()})
 input.onchange=async()=>{
  if(!alive()||busy||!input.files?.length)return
  const files=Array.from(input.files).slice(0,BrushIO.maxBatch)
  const skipped=input.files.length-files.length
  input.value=''
  lock(true);status.textContent='붓 모양을 읽고 있어요…'
  const imported=[]
  let missed=skipped,error='',bytes=0
  try{
   for(const file of files){
    if(!alive())return
    bytes+=file.size
    if(bytes>48*1024*1024||imported.length>=BrushIO.maxBatch){
     missed++;error='한 번에 48MB, 붓끝 24개까지 읽어요.';break
    }
    try{
     const result=await BrushIO.read(file)
     missed+=result.missed
     for(const a of result.tips){
      if(imported.length>=BrushIO.maxBatch){missed++;break}
      if(!imported.some(b=>Tips.same(a,b)))imported.push(a)
     }
    }catch(e){missed++;error=/[가-힣]/.test(e.message)?e.message:'이 붓을 열 수 없어요. 붓을 한 번 찍은 PNG도 사용할 수 있어요.'}
   }
   if(!alive())return
   if(!imported.length){status.textContent=error||'사용할 수 있는 붓끝이 없어요.';return}
   if(!drafts(imported))return
   choose(0,imported.length+'개를 읽었어요. '+(missed||imported.length===24?'일부는 생략될 수 있어요. ':'')+'시험 중인 붓은 앱을 닫기 전에 보관해 주세요.')
  }finally{if(alive())lock(false)}
 }
 const clearInput=input.onchange
 dialog.addEventListener('close',()=>{
  if(input.onchange===clearInput)input.onchange=null
  if($('rackList')===root&&!dialog.open)$('content').replaceChildren()
 },{once:true})
 lock(true);status.textContent='내 붓을 불러오고 있어요…'
 loadRack().then(()=>{
  if(!alive())return
  lock(false);rebuild()
  choose(activeNib==='custom'?Math.max(0,list.findIndex(a=>Tips.same(a,original))):0)
 })
}

// Independent scratchpad. Do not put trial marks or undo operations into a work.
function editTip(done){
 const pad=$('makePad'),ctx=pad.getContext('2d',{willReadFrequently:true}),n=pad.width
 let active=null,width=30,erase=false,undo=[],cleared=false
 function restore(){
  cleared=false
  ctx.clearRect(0,0,n,n)
  if(undo.length)ctx.putImageData(undo.at(-1),0,0)
  $('makeUndo').disabled=!undo.length
  $('testNewTip').disabled=!undo.length
 }
 restore()
 $('makeWidth').replaceChildren(range('makeRadius','굵기',width,4,120,' px',v=>width=v))
 function eraser(on){erase=on;$('makeErase').setAttribute('aria-pressed',on)}
 eraser(false)
 $('makeGuide').textContent='흰 칸에 그린 모양이 새 붓끝이 돼요.'
 function mark(e){
  const b=pad.getBoundingClientRect(),x=(e.clientX-b.left)*n/b.width,y=(e.clientY-b.top)*n/b.height
  ctx.save()
  ctx.strokeStyle=ctx.fillStyle='#29344e'
  ctx.globalCompositeOperation=erase?'destination-out':'source-over'
  ctx.lineCap='round';ctx.lineWidth=width
  ctx.beginPath()
  if(active.last){
   ctx.moveTo(active.last.x,active.last.y);ctx.lineTo(x,y);ctx.stroke()
  }else{
   ctx.arc(x,y,width*.5,0,Math.PI*2);ctx.fill()
  }
  ctx.restore();active.last={x,y}
 }
 pad.onpointerdown=e=>{
  if(active||e.button!==0)return
  e.preventDefault();pad.setPointerCapture(e.pointerId)
  active={id:e.pointerId};mark(e)
 }
 pad.onpointermove=e=>{if(active?.id===e.pointerId)mark(e)}
 pad.onpointerup=e=>{
  if(active?.id!==e.pointerId)return
  mark(e);active=null;cleared=false
  undo.push(ctx.getImageData(0,0,n,n));if(undo.length>18)undo.shift()
  $('makeUndo').disabled=false;$('testNewTip').disabled=false
 }
 pad.onpointercancel=pad.onlostpointercapture=e=>{if(active?.id===e.pointerId){active=null;restore()}}
 on('makeUndo',()=>{if(!cleared)undo.pop();restore()})
 on('makeErase',()=>eraser(!erase))
 on('clearPad',()=>{cleared=true;ctx.clearRect(0,0,n,n);eraser(false);$('testNewTip').disabled=true})
 on('endMaker',()=>{undo=[];active=null;done(null)})
 on('testNewTip',()=>{
  const data=ctx.getImageData(0,0,n,n).data
  let l=n,r=-1,top=n,b=-1
  for(let i=3;i<data.length;i+=4)if(data[i]){
   const k=i>>2,x=k%n,y=Math.floor(k/n)
   l=Math.min(x,l);r=Math.max(r,x);top=Math.min(top,y);b=Math.max(b,y)
  }
  if(r<0){$('makeGuide').textContent='먼저 모양을 하나 그려 주세요.';return}
  const w=r-l+1,h=b-top+1
  const src=ctx.getImageData(l,top,w,h).data
  const a=Uint8Array.from({length:w*h},(_,i)=>src[i*4+3])
  undo=[];active=null
  done(BrushIO.tip('내가 그린 붓',BrushIO.normalize(a,w,h),95,100,false))
 })
}

;
'use strict'
const SavedColors=(()=>{
 let items=[]
 function draw(){
  const box=$('pins')
  box.replaceChildren()
  for(const c of items){
   const b=document.createElement('button')
   b.style.background=c;b.setAttribute('aria-label','내 색 '+c)
   b.onclick=()=>{setColor(c);refresh();drawer(false)}
   box.append(b)
  }
  refresh()
 }
 function refresh(){
  const current=(color||sampled).toLowerCase()
  $('pinColor').textContent=items.includes(current)?'내 색에서 빼기':'내 색에 담기'
 }
 let ready=false,reading=null,writing=false
 function load(){
  if(!reading)reading=(async()=>{
   try{
    const list=await transaction(false,s=>s.get('palette-v1'))
    if(list!==undefined&&(!Array.isArray(list)||list.length>12||!list.every(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v))))throw Error()
    items=list??[];ready=true;draw()
    return true
   }catch{ready=false;$('pinColor').textContent='내 색 다시 읽기';return false}
   finally{reading=null}
  })()
  return reading
 }
 const ensure=()=>reading||ready||load()
 on('pinColor',async()=>{
  if(writing)return
  const c=(color||sampled).toLowerCase(),removing=ready&&items.includes(c)
  writing=true
  try{
   if(!await ensure())return note('내 색을 읽지 못했어요. 다시 눌러 주세요.')
   if(!removing&&items.includes(c))return note('이미 내 색에 담겨 있어요.')
   const next=removing?items.filter(k=>k!==c):[...items,c]
   if(next.length>12)return note('내 색이 가득 찼어요. 색을 고른 뒤 빼 주세요.')
   await Journal.preferences(s=>s.put(next,'palette-v1'))
   items=next;draw()
  }catch{note('내 색을 저장하지 못했어요. 기존 색을 그대로 두었어요.')}
  finally{writing=false}
 })
 return {load,ensure,refresh,get:()=>items.slice(),replace:v=>{ready=true;items=v;draw()}}
})()
window.refreshPins=SavedColors.refresh
async function preferencesReady(){
 if(!await loadRack()||!await SavedColors.ensure())throw Error('붓과 색을 읽지 못했어요. 다시 시도해 주세요.')
}
function prettyBytes(n){
 const i=n<1024?0:n<1048576?1:n<1073741824?2:3
 return (n/(1024**i)).toLocaleString('ko-KR',{maximumFractionDigits:1})+' '+['B','KiB','MiB','GiB'][i]
}
function isPristine(){
 return doc.initial&&!historyList.length&&!future.length&&!doc.author&&!doc.signature&&!doc.tips?.length&&doc.title==='나의 그림'&&doc.paper==='#ffffff'&&doc.mode==='paper'
}
function actionCount(){
 let n=0
 for(const stack of [historyList,future])for(const g of stack)n+=g.length
 return n
}
function busyDialog(){
 dialog.classList.add('working');dialog.setAttribute('aria-busy','true')
 return ()=>{dialog.classList.remove('working');dialog.setAttribute('aria-busy','false')}
}
function storageMessage(err,fallback){
 if(err?.name==='QuotaExceededError')return '저장할 공간이 부족해요. 공간을 확보한 다음 다시 시도해 주세요.'
 return /[가-힣]/.test(err?.message)?err.message:fallback
}
function readyDownloads(title,files,back){
 modal(title,'<p>보호자와 함께 저장해 주세요. 원본 사진, 숨긴 층, 서명, 작가 이름과 붓이 포함될 수 있어요.</p><div id="readyFiles"></div><p id="dlStatus" role="status"></p><button id="again">돌아가기</button>')
 on('again',back)
 $('dlStatus').textContent=files.length>1?'나뉜 파일을 하나씩 모두 저장해 주세요. 복원할 때도 하나씩 열어요.':'버튼을 눌러 파일을 기기에 저장해 주세요.'
 files.forEach(({name,blob},i)=>{
  const b=document.createElement('button')
  b.className='primary'
  const label=(files.length>1?(i+1)+'번 묶음':'파일')+' 저장 · '+prettyBytes(blob.size)
  b.textContent=label
  b.onclick=()=>{
   download(blob,name)
   b.textContent='다시 받기 · '+prettyBytes(blob.size)
   $('dlStatus').textContent='파일 앱의 다운로드 폴더에서 '+name+' 파일을 확인해 주세요.'
  }
  $('readyFiles').append(b)
  if(files.length===1&&canSendFile(blob,name)){
   const share=document.createElement('button')
   share.textContent='보호자와 함께 다른 앱으로 보내기'
   share.onclick=async()=>{
    if(!confirm('사진과 작가 정보까지 포함될 수 있는 편집 파일이에요. 보호자가 내용을 확인했고 다른 앱에 보내도 되나요?'))return
    try{await navigator.share({files:[new File([blob],name,{type:blob.type})],title:name})}
    catch(e){if(e.name!=='AbortError')$('dlStatus').textContent='위의 파일 저장 버튼을 이용해 주세요.'}
   }
   $('readyFiles').append(share)
  }
 })
}
function canSendFile(blob,name){
 try{return navigator.canShare?.({files:[new File([blob],name,{type:blob.type})]})}catch{return false}
}
function portableRecord({doc,actions,desk}){
 const data={...doc}
 delete data.uid;delete data.initial
 const state=desk??deskState()
 if(!desk){state.future=[];state.activeNib='pencil';state.tool=5;state.family='draw';state.color='#263247';delete state.toys}
 let version=data.tips?.length?4:state.sizeLimits?3:state.toys?2:1
 if(version!==4){
  delete data.tips
  if(state.sizeLimits)delete state.sizeLimits['nib-custom']
  if(state.nibSizes)delete state.nibSizes.custom
 }
 if(hasWords(actions,state.future))version=6
 if(layered(data,actions,state.future))version=7
 if(data.rosette||data.starSky)version=8
 return {format:'Impasto',version,doc:data,actions,desk:state}
}
const Vault=(()=>{
 async function catalog(){
  const tiles=await Journal.tiles()
  const rows=tiles.filter(t=>t.uid!==doc.uid).sort((a,b)=>b.time-a.time)
  if(!isPristine())rows.unshift({...thumbnail(),current:true})
  return rows
 }
 async function exportAll(rows,progress){
  await preferencesReady()
  const files=[],failures=[],tips=brushRack.items.slice(),colors=SavedColors.get()
  const stamp=new Date().toISOString().replace(/[^0-9]/g,'')
  let entries=[],total=0
  async function volume(){
   const no=files.length+1
   const blob=await StudioFiles.bundle(entries,tips,colors,no)
   files.push({name:'Impasto-'+stamp+'-'+String(no).padStart(2,'0')+'.impastobox',blob})
   entries=[];total=0
  }
  for(const tile of rows){
   progress(tile.title)
   let item,file
   try{
    item=tile.current?projectData(doc.title):portableRecord(await Journal.open(tile.uid))
    file=await StudioFiles.encode(item)
    embeddedImage(tile.src,true)
    if(typeof tile.src!=='string'||tile.src.length>=300000||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(tile.src))throw Error()
   }catch(e){
    failures.push({...tile,error:storageMessage(e,'읽기 또는 파일 변환 오류')})
    continue
   }
   if(entries.length&&(entries.length>=60||total+file.size>112*1048576))await volume()
   entries.push({file,title:item.doc.title,src:tile.src});total+=file.size
  }
  if(entries.length||!rows.length)await volume()
  files.failed=failures
  return files
 }
 function merge(data){
  const tips=brushRack.items.slice(),colors=SavedColors.get()
  for(const t of data.tips)if(!tips.some(x=>Tips.same(x,t)))tips.push(t)
  for(const c of data.colors)if(!colors.includes(c))colors.push(c)
  return {tips,colors}
 }
 async function restore(entries,prefs){
  await Journal.flush()
  if(prefs&&(prefs.tips.length>48||prefs.colors.length>12))throw Error('내 붓이나 내 색이 가득 찼어요.')
  const items=entries.map(({title,src,file})=>({file,tile:{title,src,uid:newID(),time:Date.now(),bytes:file.size}}))
  // A failed write rolls back the complete volume, including its preferences.
  await Journal.guarded(s=>{
   for(const {file,tile} of items){
    s.add({portable:file,uid:tile.uid},'piece:'+tile.uid)
    s.add(tile,'thumb:'+tile.uid)
   }
   if(prefs){
    s.put(prefs.tips,'brush-shelf-v1')
    s.put(prefs.colors,'palette-v1')
   }
  })
  if(prefs){
   brushRack.items=prefs.tips;brushRack.sessionOnly=false;brushRack.loading=Promise.resolve(true)
   SavedColors.replace(prefs.colors)
  }
 }
 return {catalog,exportAll,merge,restore}
})()
async function showRestore(file){
 modal('백업 확인 중','<p role="status" id="vaultProgress">그림을 하나씩 확인하고 있어요.</p>')
 const done=busyDialog()
 try{
  const data=await StudioFiles.inspect(file,(i,n)=>$('vaultProgress').textContent='그림 '+i+' / '+n+' 확인 중')
  await preferencesReady()
  const {entries}=data,prefs=Vault.merge(data)
  const full=prefs.tips.length>48||prefs.colors.length>12
  modal('옮겨 올 그림 고르기','<div class="restoreList"><div class="row"><strong id="selection"></strong><button id="selectAll">모두 해제</button></div><div id="fileRows"></div><label class="addPrefs"><input type="checkbox" id="addPrefs">내 붓과 내 색도 함께 담기</label><p role="status" id="recoverStatus"></p></div><button id="recover" class="primary">사본으로 가져오기</button><button id="cancelRestore">취소</button>')
  const check=$('addPrefs'),status=$('recoverStatus'),submit=$('recover')
  check.checked=!full;check.disabled=full
  const rows=entries.map(entry=>{
   const row=document.createElement('label'),img=new Image(),b=document.createElement('input'),label=document.createElement('span')
   img.alt='';img.src=entry.src;b.type='checkbox';b.checked=true;b.onchange=refresh
   label.textContent=entry.title
   row.append(b,img,label);$('fileRows').append(row);return b
  })
  function refresh(){
   const n=rows.filter(b=>b.checked).length
   $('selection').textContent=n+' / '+entries.length+'점 선택'
   $('selectAll').textContent=n===entries.length?'모두 해제':'모두 선택'
   submit.disabled=!db||(!n&&!check.checked)
  }
  check.onchange=refresh
  on('selectAll',()=>{const all=rows.every(b=>b.checked);for(const b of rows)b.checked=!all;refresh()})
  status.textContent='기존 그림과 도구는 남겨 둬요. '+(full?'보관함 한도를 넘어 그림만 옮길 수 있어요.':('붓 '+data.tips.length+'개와 색 '+data.colors.length+'개 중 겹치지 않는 것만 추가해요.'))
  if(!db)status.textContent='이 기기의 저장소를 사용할 수 없어요.'
  refresh()
  on('cancelRestore',openVault)
  on('recover',async()=>{
   const unlock=busyDialog(),selected=entries.filter((_,i)=>rows[i].checked)
   try{
    if(check.checked)await preferencesReady()
    await Vault.restore(selected,check.checked?Vault.merge(data):null)
    modal('가져왔어요','<p>선택한 그림 '+selected.length+'점을 사본으로 보관했어요. 내 그림에서 골라 이어 그릴 수 있어요.</p><button class="primary" id="seeAlbum">내 그림 보기</button><button id="oneMore">다른 묶음 열기</button>')
    on('seeAlbum',openAlbum);on('oneMore',()=>$('boxFile').click())
   }catch(e){status.textContent=storageMessage(e,'가져오지 못했어요. 기존 그림은 그대로 있어요. 다른 창과 남은 공간을 확인해 주세요.')}
   finally{unlock()}
  })
 }catch(e){
  modal('백업을 확인해 주세요','<p id="badBox"></p><button id="otherBox" class="primary">다른 파일 고르기</button>')
  $('badBox').textContent=storageMessage(e,'백업 내용에 문제가 있어요.')+' 기존 그림은 그대로 있어요.'
  on('otherBox',()=>$('boxFile').click())
 }finally{done()}
}
$('boxFile').onchange=e=>{
 const input=e.target,f=input.files[0];input.value=''
 if(f)showRestore(f)
}
async function openVault(){
 modal('저장 공간과 백업',`<div class="vaultGrid">
 <section class="storeStats">
 <div class="row"><strong>이 기기의 그림</strong><span id="savedWhen" role="status"></span></div>
 <div id="artCount">확인 중…</div>
 <div class="row"><span>웹 저장 공간</span><span id="volume"></span></div>
 <progress hidden id="capacity" max="1"></progress>
 <p id="quotaInfo"></p><div class="stateLine"><span id="retained"></span><button id="protect" hidden>보호 요청</button></div>
 <button hidden id="trySave">다시 저장</button>
 </section>
 <section class="vaultActions">
 <h3>그림과 붓 옮기기</h3><p>작품, 사진, 숨긴 층, 작가 정보, 도구 설정, 내 붓과 내 색을 담아요. 보호자와 함께 보관해 주세요.</p>
 <button class="primary" id="backupAll">${icon('save')}전체 백업 만들기</button><button id="loadBox">${icon('album')}백업에서 가져오기</button>
 <p id="vaultProgress" role="status"></p></section></div>
 <div class="offlinePanel"><div class="row"><strong id="offlineState">오프라인 준비 확인 중</strong><button id="howInstall">설치 방법</button></div>
 <p>홈 화면 앱과 브라우저의 그림이 다를 수 있어요. 설치 또는 기기 변경 전에 전체 백업을 저장해 주세요.</p><button id="diagnostics">보호자용 · 기기와 파일 점검</button></div><button id="backAlbum">내 그림으로 돌아가기</button>`)
 const status=$('vaultProgress'),backup=$('backupAll'),protect=$('protect'),hold=$('retained')
 backup.disabled=true
 on('loadBox',()=>$('boxFile').click())
 on('backAlbum',openAlbum)
 on('howInstall',installHelp);on('diagnostics',deviceChecks)
 on('trySave',async()=>{await save();await openVault()})
 Offline.show($('offlineState'))
 let storage
 try{storage=navigator.storage}catch{}
 const info=()=>Journal.info()
 function refresh(){
  if(!status.isConnected)return
  const {lastTime,reason,locked,pending}=info(),label=$('savedWhen')
  label.classList.toggle('problem',unsaved)
  label.textContent=unsaved?'자동 저장 확인 필요':pending?'저장 중':lastTime?'저장됨 · '+new Date(lastTime).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}):'그리면 자동 저장'
  $('trySave').hidden=!unsaved||locked||!db
  if(unsaved)status.textContent=reason||'자동 저장을 사용할 수 없어요. 작품 파일을 저장해 주세요.'
 }
 function retained(ok){
  hold.textContent=ok?'자동 정리 보호 켜짐':'기본 저장'
  protect.hidden=ok||!storage?.persist
 }
 refresh()
 hold.textContent='보호 상태 확인 불가'
 $('quotaInfo').textContent='사이트 데이터를 지우면 작품도 사라져요. 자동 정리 보호를 켜도 백업은 필요해요.'
 if(storage?.persist)protect.hidden=false
 if(storage?.persisted)storage.persisted().then(retained).catch(()=>{})
 protect.onclick=async()=>{
  protect.disabled=true
  try{const ok=await storage.persist();retained(ok);hold.textContent=ok?'자동 정리 보호 켜짐':'보호 요청이 승인되지 않았어요.'}
  catch{hold.textContent='이 기기에서는 요청할 수 없어요.'}
  finally{protect.disabled=false}
 }
 $('volume').textContent='추정치 없음'
 if(storage?.estimate)storage.estimate().then(({usage,quota})=>{
  if(!status.isConnected||!(quota>0)||!(usage>=0))return
  $('volume').textContent=prettyBytes(usage)+' / 약 '+prettyBytes(quota)
  $('capacity').hidden=false;$('capacity').value=Math.min(1,usage/quota)
  if(usage>.8*quota||quota-usage<80*1048576)$('quotaInfo').textContent='저장 한도에 가까워요. 지금 전체 백업을 받아 주세요.'
  else $('quotaInfo').textContent='한도는 추정값이에요. 사이트 데이터를 지우면 보호 중인 그림도 사라져요.'
 }).catch(()=>{})
 try{
  await Journal.flush();await preferencesReady()
  const rows=await Vault.catalog()
  if(!status.isConnected)return
  refresh()
  $('artCount').textContent='그림 '+rows.length+'점 · 붓 '+brushRack.items.length+'개 · 내 색 '+SavedColors.get().length+'개'
  backup.disabled=!rows.length&&!brushRack.items.length&&!SavedColors.get().length
  if(backup.disabled&&!unsaved)status.textContent='그림을 그리거나 붓, 색을 담으면 백업할 수 있어요.'
  backup.onclick=()=>exportSelection(rows)
  async function exportSelection(selection){
   const done=busyDialog()
   let index=0
   try{
    const files=await Vault.exportAll(selection,t=>$('vaultProgress').textContent=(++index)+' / '+selection.length+' · '+t+' 담는 중')
    const failed=files.failed,n=selection.length-failed.length
    if(!failed.length)return readyDownloads('백업이 준비됐어요',files,openVault)
    readyDownloads(n?'일부만 백업했어요':'백업을 만들지 못했어요',files,openVault)
    const summary=document.createElement('p'),retry=document.createElement('button')
    summary.id='vaultProgress'
    summary.textContent='성공 '+n+'점 · 빠진 그림 '+failed.length+'점 — '+failed.map(x=>x.title+' ('+x.error+')').join(', ')
    retry.textContent='빠진 그림만 다시 시도'
    retry.onclick=()=>exportSelection(failed)
    if(!n)$('dlStatus').textContent='저장 가능한 파일이 없어요. 그림은 그대로 두었어요.'
    else $('dlStatus').textContent='성공한 파일을 모두 저장한 뒤 빠진 그림을 다시 시도하세요.'
    $('readyFiles').append(summary,retry)
   }catch(e){$('vaultProgress').textContent=storageMessage(e,'백업을 만들지 못했어요. 작품 파일을 따로 저장해 주세요.')}
   finally{done()}
  }
 }catch{
  if(!status.isConnected)return
  $('artCount').textContent='보관함을 열 수 없어요.'
  const retry=document.createElement('button');retry.textContent='보관함 다시 읽기';retry.onclick=openVault;status.append(retry)
  backup.textContent='지금 그림을 파일로 저장';backup.disabled=false;backup.onclick=saveWork
 }
}

;
'use strict'
const Offline=(()=>{
 let registration=null,notice='오프라인 상태 확인 불가',label,request=0
 function refresh(){
  if(label?.isConnected)label.textContent=notice
 }
 async function inspect(repair=false){
  const worker=registration?.active
  if(!worker||worker.state!=='activated')return null
  const id=++request
  const result=await new Promise(resolve=>{
   const {port1,port2}=new MessageChannel()
   const done=value=>{clearTimeout(timer);port1.close();resolve(value)}
   const timer=setTimeout(()=>done(null),repair?30000:4000)
   port1.onmessage=e=>done(e.data)
   try{worker.postMessage(repair?'impasto-repair':'impasto-check',[port2])}catch{done(null)}
  })
  if(id===request){
   notice=registration.waiting?'업데이트 대기 · 작업실 창을 모두 닫아 주세요':
    !result?'오프라인 파일 확인 불가':result.found===result.total?'오프라인 준비 완료 · '+result.total+'개':'오프라인 파일 부족 · '+result.found+'/'+result.total+'개'
   refresh()
  }
  return result
 }
 async function start(){
  if(window.impastoAssets||!navigator.serviceWorker||!window.isSecureContext)return
  notice='오프라인 준비 중';refresh()
  try{
   registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
   function sync(){
    if(registration.waiting)notice='모든 작업실 창을 닫으면 업데이트'
    else if(registration.active?.state==='activated'){notice='오프라인 파일 확인 중';inspect().catch(()=>{})}
    else if(!registration.installing&&!registration.active)notice='연결 후 다시 열어 주세요'
    refresh()
   }
   function watch(){registration.installing?.addEventListener('statechange',sync);sync()}
   registration.addEventListener('updatefound',watch);watch()
   navigator.serviceWorker.ready.then(sync)
  }catch{notice='오프라인 저장 불가';refresh()}
 }
 window.addEventListener('load',start)
 return {inspect,show:el=>{label=el;refresh();inspect().catch(()=>{})}}
})()
function installHelp(){
 modal('홈 화면에서 열기','<p>지금 쓰는 곳에서 먼저 전체 백업을 저장하세요. 설치 후 내 그림이 비어 있으면 백업에서 가져오기를 눌러요.</p><h3>iPad</h3><p>Safari에서 공유를 누르고 홈 화면에 추가를 선택해요. 웹 앱으로 열기가 보이면 켜 주세요.</p><h3>갤럭시</h3><p>삼성 인터넷 메뉴에서 앱 설치 또는 현재 페이지 추가의 홈 화면을 골라요. 기기에 따라 바로가기가 생겨요.</p><h3>인터넷 없이 그리기</h3><p>설치한 아이콘으로 인터넷에 연결한 채 한 번 열어요. 저장 공간에 오프라인 준비 완료가 뜨는지 확인해 주세요. 준비할 수 없는 환경에서는 새로 열 때 인터넷이 필요해요.</p><button id="backStorage" class="primary">저장 공간으로 돌아가기</button>')
 on('backStorage',openVault)
}

// No artwork or preference keys are written. The temporary test record is
// deleted within the transaction, so interruption cannot leave a test drawing.
async function probeStorage(){
 const key='probe:'+newID(),token=newID()
 const result=await transaction(true,store=>{
  store.add(token,key)
  const read=store.get(key)
  store.delete(key)
  return read
 })
 if(result!==token)throw Error()
}
async function verifyImage(work){
 const src=work.doc.src
 if(!src.startsWith('data:'))return
 const image=await load(src)
 if(!image.width||!image.height)throw Error()
 image.src=''
}
async function checkLocalFile(file,progress=()=>{}){
 const ext=file.name.split('.').pop().toLowerCase()
 if(ext==='impastobox'){
  const data=await StudioFiles.inspect(file,(i,n)=>progress('작품 '+i+' / '+n+' 확인 중'),verifyImage)
  return '백업을 읽었어요. 이 묶음에 그림 '+data.entries.length+'점, 붓 '+data.tips.length+'개, 색 '+data.colors.length+'개가 있어요.'
 }
 if(ext==='impasto'){
  const work=await StudioFiles.decode(file)
  await verifyImage(work)
  return '편집 파일을 읽었어요. 그린 묶음 '+work.actions.length.toLocaleString()+'개 · 서명 '+(work.doc.signature?'있음':'없음')+' · 작가 기록 '+(work.doc.author?'있음':'없음')
 }
 const {tips,missed}=await BrushIO.read(file)
 if(!tips.length||!tips.every(BrushIO.valid))throw Error()
 return '붓끝 '+tips.length+'개를 읽었어요.'+(missed||tips.length===BrushIO.maxBatch?' 일부 모양은 빠졌을 수 있어요.':'')+' 원래 앱의 효과나 필압 설정은 가져오지 않아요.'
}
function deviceChecks(){
 modal('기기와 파일 점검',`<section class="checkCard">
 <strong>이 기기의 작업실 · v14.4</strong>
 <div class="checkLine"><span>저장소 읽기·쓰기</span><output id="probeStore"></output></div>
 <div class="checkLine"><span>자동 저장</span><output id="probeJournal"></output></div>
 <div class="checkLine"><span>오프라인 파일</span><output id="probeCache"></output></div>
 <p id="probeInfo" role="status">간단한 저장 시험과 파일 수를 확인해요.</p>
 <button id="repairShell" hidden>누락된 앱 파일 다시 받기</button>
 <button id="repeatCheck">다시 점검</button></section>
 <section class="checkCard"><strong>파일을 열기 전에 확인하기</strong>
 <p>작품(.impasto), 백업(.impastobox), 붓(ABR, GBR, BRUSH, BRUSHSET, PNG) 한 개를 이 기기에서 읽어 봐요. 그림이나 붓을 추가하지 않아요.</p>
 <button class="primary" id="inspectLocal">파일 골라 점검하기</button>
 <p id="inspectStatus" role="status"></p></section>
 <details><summary>보호자와 함께 확인해 주세요</summary>
 <p>작품과 사진, 붓은 이 브라우저에 남아요. 같은 기기를 쓰는 사람이 열 수 있어요. 웹 저장소를 지우기 전에 전체 백업을 받고 다른 기기에서 복원해 보세요.</p>
 <p>편집 파일과 백업에는 원본 사진과 숨긴 층, 사용한 붓, 필명이나 서명이 포함될 수 있어요. 그림만 보낼 때는 공유에서 서명과 작가 기록을 확인한 뒤 PNG를 저장하세요.</p>
 <p>파일 점검은 형식과 내용을 읽는 검사예요. 실제로 그려지는 결과, 다른 기기의 저장 공간이나 모든 붓의 호환성까지 보장하지 않아요.</p></details>
 <button id="backChecks">저장 공간으로 돌아가기</button>`)
 const store=$('probeStore'),journal=$('probeJournal'),cache=$('probeCache'),message=$('probeInfo')
 const again=$('repeatCheck'),repair=$('repairShell'),input=$('testFile'),result=$('inspectStatus')
 async function run(recover=false){
  again.disabled=true;repair.hidden=true
  cache.textContent=store.textContent=journal.textContent='확인 중'
  message.textContent=recover?'같은 버전에서 빠진 파일만 다시 받아요.':'간단한 저장 시험과 파일 수를 확인해요.'
  const inspection=Offline.inspect(recover).catch(()=>null)
  try{
   await Journal.flush()
   await probeStorage();store.textContent='정상'
  }catch{store.textContent='확인 필요'}
  const state=Journal.info()
  journal.textContent=state.locked?'다른 창 확인':unsaved||!db?'저장 주의':state.pending?'진행 중':state.lastTime?'저장됨':'첫 저장 전'
  const info=await inspection
  cache.textContent=info?info.found+' / '+info.total+'개':'확인 불가'
  const missing=info&&info.found!==info.total
  repair.hidden=!missing
  message.textContent=unsaved||!db||state.locked||store.textContent!=='정상'?'지금 그림은 작품 파일로 따로 저장하세요.':
   missing?'온라인에서 빠진 파일을 다시 받으세요. 계속 부족하면 백업 후 모든 작업실 창을 닫고 다시 여세요.':
   !info?'인터넷에 연결해 다시 열고 점검하세요. 오프라인 시작은 아직 확인되지 않았어요.':
   '작은 임시 기록을 쓰고 읽고 지웠어요. 큰 작품을 저장할 공간은 별도로 확인하세요.'
  again.disabled=false
 }
 on('backChecks',openVault);again.onclick=()=>run();repair.onclick=()=>run(true)
 on('inspectLocal',()=>input.click())
 input.onchange=async()=>{
  const file=input.files[0];input.value=''
  if(!file||!result.isConnected||!dialog.open)return
  const end=busyDialog()
  result.textContent='파일을 확인하고 있어요.'
  try{result.textContent=await checkLocalFile(file,msg=>result.textContent=msg)}
  catch(e){result.textContent=storageMessage(e,'파일을 읽을 수 없어요. 형식과 크기, 손상 여부를 확인하세요.')+' 기존 작품은 그대로예요.'}
  finally{end()}
 }
 dialog.addEventListener('close',()=>{if(!result.isConnected||!dialog.open)input.onchange=null},{once:true})
 return run()
}

;
'use strict'
// Each entry opens the existing editor directly. Visibility follows the
// current document, so a colouring sheet never offers photo-only commands.
const Toolbox=(()=>{
 const paths={
  sliders:'M4 7h5m4 0h7M4 17h10m4 0h2M9 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  brush:'M8 14Q11 9 20 3Q22 6 12 16M9 13C2 13 7 19 3 20Q14 22 12 16Z',
  stamp:'M4 17v-2q0-3 5-4L8 7a4 4 0 0 1 8 0l-1 4q5 1 5 4v2zM5 21h14',
  selection:'M3 8V4h4m4 0h3m4 0h3v4M3 12v2m0 4v3h4m14-9v1M11 10l1 11 3-4 4 4 2-2-4-4 4-2z',
  text:'M4 8V4h16v4M12 4v16m-4 0h8',
  paper:'M3 14l10-11 8 8-10 10H3zM7 10l8 7M3 21h18',
  file:'M6 3h8l5 5v13H6zM14 3v6h5M9 15h7m-3-3 3 3-3 3',
  device:'M5 2h14v20H5zM11 19h2M9 11l2 2 4-5',
  check:'M4 12l5 5L20 6',
  backup:'M3 13v7h18v-7M12 3v12M7 8l5-5 5 5',
  starfall:'M16 2l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM2 18l6-6M6 21l6-6M3 11l3-3',
  waveform:'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',
  face:'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M8 9v1m8-1v1M8 14q4 6 8 0',
  mirror:'M12 3v18M9 7L3 4v16l6-3zM15 7l6-3v16l-6-3z'
 }
 function pic(name){
  if(name==='mandala')return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45">'+Array.from({length:8},(_,i)=>'<ellipse cx="12" cy="6.8" rx="2.6" ry="5" transform="rotate('+i*45+' 12 12)"/>').join('')+'</svg>'
  if(name==='picnic')return '<img alt="" src="'+assetURL('assets/starlight.webp')+'">'
  return paths[name]?'<svg viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" fill="none"><path d="'+paths[name]+'"/></svg>':icon(name)
 }
 function entries(){
  const photo=!doc.template&&(!doc.manual||doc.mode==='photo')
  const back=!$('baseBtn').hidden
  return [
   ['그리기',[
    ['toolSettings','도구 설정','sliders',()=>{dialog.close();drawer(true,'settings')}],
    ['myBrushes','내 붓','brush',()=>openBrushes(true)],
    ['mixNow','색 섞기','blend',mixer],
    ['stampNow','도장','stamp',stampMenu],
    ['wonderNow','신기한 펜','spark',wonderMenu],
    ['drawShapes','도형','shapes',shapeMenu]
   ]],
   ['그림 놀이',[
    ['roseNow','만다라','mandala',()=>Patterns.menu(magic==='mandala')],
    ['skyNow','스타샤워','starfall',()=>Patterns.stars()],
    ['mirrorNow','거울 펜','mirror',()=>activate('mirror')],
    ['pagesNow','색칠 도안','pages',()=>sheets()],
    ['ideas','뭐 그릴까?','bulb',()=>ideaCard(true)],
    ['openPicnic','별빛 소풍','picnic',picnic]
   ]],
   ['편집',[
    ['addWords','글씨','text',()=>Lettering.edit()],
    ['pickSheet','레이어','layers',layerMenu],
    ['chooseArea','선택·이동','selection',()=>SelectionRoom.open()],
    ...(back?[['paperNow','배경','paper',()=>setup(doc,false)]]:[]),
    ...(photo?[['cutNow','사진 오리기','photo',()=>CutPhoto.open()]]:[]),
    ...(!doc.manual?[['gridNow','사진 격자','grid',()=>$('sourceBtn').click()]]:[]),
    ['renameNow','이름 바꾸기','penTip',renameWork],
    ['moviePlay','그린 과정','film',movie],
    ...(magic?[['normalPen','일반 붓','brush',()=>activate('')]]:[])
   ]],
   ['파일과 기기',[
    ['saveNow','작품 저장','save',saveWork],
    ['loadNow','파일 열기','file',chooseWork],
    ['backupNow','저장·백업','backup',openVault],
    ['installNow','앱 설치','plus',installHelp],
    ['checkNow','기기 점검','device',deviceChecks],
    ['helpNow','사용법','help',()=>$('help').click()]
   ]]
  ]
 }
 async function picnic(){
  const el=$('openPicnic')
  el.disabled=true
  try{
   const res=await fetch(assetURL('assets/starlight.json'))
   if(!res.ok)throw Error()
   const {doc:data,actions,desk}=checkProject(await res.json())
   if(dialog.open&&el.isConnected&&await switchWork(data,actions,'ask',desk))note('꾸미기 층에 별을 더 그려 보세요')
  }catch{
   if(el.isConnected){el.disabled=false;el.querySelector('span').textContent='다시 열기'}
  }
 }
 function master(){
  return '<div class="soundBar"><button id="soundToggle"></button><label for="soundLevel">전체 음량</label><input id="soundLevel" type="range" min="0" max="100" aria-label="전체 음량"><output id="soundReadout" for="soundLevel"></output>'
 }
 function refreshMaster(){
  const b=$('soundToggle'),v=fx.level,on=fx.enabled&&v>0
  b.innerHTML=pic(on?'speaker':'quiet')
  b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',on?'효과음 끄기':'효과음 켜기')
  $('soundLevel').value=v;$('soundLevel').style.setProperty('--v',v+'%')
  $('soundReadout').textContent=on?v+'%':'꺼짐'
  updateSpeaker()
 }
 function wireMaster(refresh=()=>{}){
  const sync=()=>{refreshMaster();refresh()}
  on('soundToggle',()=>{toggleSound();sync()})
  $('soundLevel').oninput=e=>{
   const v=+e.target.value
   fx.setLevel(v)
   if(v&&!fx.enabled)fx.setEnabled(true)
   sync()
  }
  $('soundLevel').onchange=()=>fx.preview(currentVoice(),soundParams(.52))
  sync()
 }
 function show(){
  const groups=entries()
  modal('도구함','<div class="toolHub">'+master()+'<button id="soundsNow">'+pic('waveform')+'도구별 소리</button></div>'+
   groups.map(([title,items],i)=>'<section class="hubBand tone'+i+'"><h3>'+title+'</h3><div class="hubTiles" style="--cols:'+items.length+'">'+items.map(([id,label,key])=>'<button id="'+id+'">'+pic(key)+'<span>'+label+'</span></button>').join('')+'</div></section>').join('')+'</div>')
  wireMaster()
  for(const [,items] of groups)for(const [id,,,action] of items)on(id,()=>{
   const previous=$('heading').textContent
   const result=action()
   if(dialog.open&&$('heading').textContent!==previous)$('backHub').hidden=false
   return result
  })
  on('soundsNow',sounds)
 }
 function sounds(){
  const active=currentVoice()
  const voices=Object.entries(StudioAudio.materials)
  const cell=([id,[name,desc]])=>'<div class="mixRow'+(active===id?' liveSound':'')+'"><button id="listen-'+id+'" aria-label="'+name+' 소리 듣기">'+pic('speaker')+'</button><label for="gain-'+id+'">'+name+'<small>'+desc+'</small></label><output id="db-'+id+'" for="gain-'+id+'"></output><input type="range" min="0" max="100" id="gain-'+id+'" aria-label="'+name+' 음량"></div>'
  modal('도구별 소리','<div class="soundDesk">'+master()+'<button id="resetSounds">기본 음량</button></div><p>스피커로 찍는 소리와 긋는 소리를 들어 보세요. 0으로 내리면 그 도구만 조용해져요.</p><div class="soundGroups">'+
   [['그리기',0,10],['물감 놀이',10,14],['신기한 펜',14,25]].map(([title,a,b])=>'<section><h3>'+title+'</h3><div class="mixGrid">'+voices.slice(a,b).map(cell).join('')+'</div></section>').join('')+'</div></div>')
  $('backHub').hidden=false
  const refresh=id=>{
   const v=fx.volume(id),bar=$('gain-'+id),b=$('listen-'+id)
   bar.value=v;bar.style.setProperty('--v',v+'%')
   $('db-'+id).textContent=v?v+'%':'꺼짐'
   b.disabled=!fx.enabled||!fx.level||!v;b.innerHTML=pic(v?'speaker':'quiet')
  }
  for(const [id] of voices){
   $('gain-'+id).oninput=e=>{fx.setVolume(id,+e.target.value);refresh(id)}
   on('listen-'+id,()=>{
    fx.stop()
    if(!fx.play(id,{audition:true}))note('이 기기에서 소리를 재생할 수 없어요')
   })
  }
  function refreshAll(){for(const [id] of voices)refresh(id)}
  wireMaster(refreshAll)
  on('resetSounds',()=>{fx.reset();refreshMaster();refreshAll();note('기본 음량으로 돌아왔어요')})
 }
 return {show,entries,sounds}
})()
