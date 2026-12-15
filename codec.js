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
  let rows=[],weight=0,regionBytes=0
  for(const stack of [actions,future])for(const group of stack){
   // Split even a continuous long gesture without changing undo boundaries.
   for(let i=0;i<group.length;i+=4096){
    const slice=group.slice(i,i+4096)
    if(slice[0].edit?.kind==='source'){
     if(rows.length)await append(rows,16*MB)
     rows=[];weight=regionBytes=0
     const mark=slice[0],{bytes,...edit}=mark.edit
     for(let k=0;k<bytes.length;k+=8*MB)await append({refPart:bytes.slice(k,k+8*MB)},16*MB)
     await append([[false,pack([{...mark,edit}])]],16*MB);count++;continue
    }
    rows.push([i>0,pack(slice)])
    weight+=slice.length;count+=slice.length
    regionBytes+=slice[0].region?.data.length||0
    if(weight>=4096||regionBytes>=4*MB){await append(rows,16*MB);rows=[];weight=regionBytes=0;progress(count)}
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
  let remaining=maxOps,frames=0,refParts=[],sourceSize=0
  while(!r.done()){
   check(++frames<=256)
   const items=await r.read(16*MB)
   if(version>=11&&typeof items?.refPart==='string'){
    check(items.refPart.length>0&&items.refPart.length<=8*MB&&refParts.length<3&&(sourceSize+=items.refPart.length)<=48*MB)
    refParts.push(items.refPart);continue
   }
   check(Array.isArray(items)&&items.length>0&&items.length<=8192)
   for(const [more,row] of items){
    const seq=unpack(row,remaining)
    if(refParts.length){
     check(!more&&seq.length===1&&seq[0]?.edit?.kind==='source'&&seq[0].edit.bytes===undefined)
     seq[0].edit.bytes=refParts.join('');refParts=[]
    }
    remaining-=seq.length
    if(more){check(lists.length&&seq.length<=4096);lists.at(-1).push(...seq)}
    else lists.push(seq)
   }
  }
  check(!refParts.length&&lists.length===done+redo)
  return checkProject({format:'Impasto',version,doc,actions:lists.slice(0,done),desk:{...desk,future:lists.slice(done)}})
 }
 async function bundle(entries,tips,colors,volume=1,paints=[],boards=[]){
  const index=entries.map(({file,title,src})=>({title,src,n:file.size}))
  const meta=await frame({index,tips,colors,volume,paints,boards},20*MB)
  const b=new Blob([paints.length||boards.length?'IMPBOX2\n':box,meta.part,...entries.map(e=>e.file)],{type:'application/octet-stream'})
  check(b.size<=maxBox,'이 묶음은 너무 커요. 그림을 나눠 담아 주세요.')
  return b
 }
 async function inspect(b,progress=()=>{},verify){
  check(b.size<=maxBox&&[box,'IMPBOX2\n'].includes(await tag(b)),'Impasto 전체 백업 파일을 선택해 주세요.')
  const r=reader(b,20*MB),{index,tips,colors,volume,paints=[],boards=[]}=await r.read(20*MB)
  check(Array.isArray(boards)&&(!boards.length||Boards.check(boards)))
  check(Array.isArray(paints)&&paints.length<=120&&paints.every(r=>Pigment.valid(r)))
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
  return {entries,tips,colors,volume,paints,boards}
 }
 return {maxOps,maxFile,maxBox,encode,decode,pack,unpack,bundle,inspect,tag,box,check}
})()
