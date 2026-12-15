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
  if(![r.blocks,r.groups,r.ops,r.cursor].every(v=>Number.isSafeInteger(v)&&v>=0)||
     r.ops>600000||r.groups>r.ops||r.blocks>r.groups||r.cursor>r.groups)throw Error('invalid header')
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
  let remaining=r.ops
  for(const c of chunks){
   const seq=JSON.parse(c)
   if(!Array.isArray(seq)||!seq.length)throw Error('empty block')
   for(const row of seq){
    if(lists.length>=r.groups)throw Error('extra block')
    const group=StudioFiles.unpack(row,remaining)
    remaining-=group.length;lists.push(group)
   }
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
   if(!block.sealed&&block.ops<1024&&index+block.list.length<groups.length)break
   index+=block.list.length;ops+=block.ops;bytes+=block.bytes;blocks.push(block)
  }
  while(index<groups.length){
   const head=index
   let n=0,regions=0
   do{
    const g=groups[index++]
    n+=g.length;regions+=g[0]?.region?.data.length||g[0]?.edit?.bytes?.length||0
   }while(index<groups.length&&n<1024&&regions<131072)
   const list=groups.slice(head,index)
   // A partial block used to repack all its earlier strokes on every tap.
   // Cache only its short, immutable JSON rows, never a second full history.
   const tail=prior?.blocks[blocks.length]
   const rows=list.map((g,i)=>tail?.rows&&tail.list[i]===g?tail.rows[i]:JSON.stringify(StudioFiles.pack(g)))
   const value='['+rows.join(',')+']'
   values.push([partKey(slot,blocks.length),value])
   const length=new Blob([value]).size
   blocks.push({list,bytes:length,ops:n,sealed:regions>=131072,rows:n<1024&&length<512*1024?rows:null});ops+=n;bytes+=length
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
   // A stalled store must not hold the Save or New drawing dialog forever.
   // Invalidate a timed out transaction before permitting another write.
   let expired=false
   const timer=setTimeout(()=>{
    expired=true
    try{tx.abort()}catch{}
    reject(Error('저장 시간이 길어졌어요. 파일로 먼저 저장해 주세요.'))
   },12000)
   tx.onabort=()=>{clearTimeout(timer);reject(tx.error||Error('aborted'))}
   tx.oncomplete=()=>{clearTimeout(timer);owner=next;resolve()}
   const request=s.get('journal-revision')
   request.onsuccess=()=>{
    if(expired)return
    if(request.result!==owner){locked=true;tx.abort();return}
    try{write(s);s.put(next,'journal-revision')}
    catch(e){clearTimeout(timer);tx.abort();reject(e)}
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
  if(typeof PaintBridge!=='undefined')PaintBridge.flush?.()
  await flush()
  try{await store(true)}catch(e){warn(e);throw e}
 }
 // Store an independent, editable point-in-time copy. The active uid and
 // 'last' must never be repointed, even if the copy fails halfway through.
 async function snapshot(title){
  if(!db||locked)throw Error('이 창에서는 보관할 수 없어요. 작품 파일로 저장해 주세요.')
  const active=doc
  await flush()
  if(doc!==active||locked)throw Error('다른 그림이 열렸어요.')
  const uid=newID(),tile={...thumbnail(),uid,title}
  const file=await StudioFiles.encode(projectData(title))
  if(doc!==active)throw Error('다른 그림이 열렸어요.')
  try{
   await guarded(store=>{
    store.add({portable:file,uid},'piece:'+uid)
    store.add({...tile,bytes:file.size},'thumb:'+uid)
   })
  }catch(e){if(locked)warn(e);throw e}
  return uid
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
 return {info,begin,snapshot,preferences,saveNow,loadLast,open,archive,remove,tiles,flush,guarded,expand}
})()
