'use strict'
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
const makeDB=require('./memory-db.cjs')
const root=path.join(__dirname,'..')
const base=fs.existsSync(path.join(root,'app.js'))?root:path.join(root,'dist')
const source=f=>fs.readFileSync(path.join(base,f+'.js'),'utf8')
const db=makeDB()
const thumb='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJVAA//Z'
const elements={}
const $=id=>elements[id]??={append(){},replaceChildren(){},style:{},setAttribute(){}}
let seq=0,failed=false
const env={setTimeout,clearTimeout,TextEncoder,TextDecoder,Response,Blob,CompressionStream,DecompressionStream,btoa,atob,
 structuredClone,db,IDBKeyRange:db,window:{},document:{createElement:()=>$('helper')},$: $,on(id,fn){$(id).onclick=fn},
 configs:Array.from({length:7},(_,i)=>Array(i<4?4:3)),thumbnail:()=>({uid:env.doc.uid,src:thumb,title:env.doc.title}),
 newID:()=>String(++seq),storageStatus:v=>{failed=v;env.unsaved=v},unsaved:false,note(){},sampled:'#333333',color:'#333333'}
const files=['paint','pigment','pens','brush-io','codec','history','journal','project','brushes','vault'].map(source)
const kids=source('kids')
files.push(kids.slice(kids.indexOf('function transaction('),kids.indexOf('function archive(')))
files.push('({StudioFiles,Journal,Vault,brushRack,Tips,SavedColors,loadRack,persistRack,imageBounds,RecentPaint,Paint,nibs,checkProject})')
const ctx=vm.createContext(env)
const {StudioFiles:F,Journal:J,Vault:V,brushRack,Tips,SavedColors,loadRack,persistRack,imageBounds,RecentPaint:undo,Paint,nibs,checkProject}=vm.runInContext(files.join('\n;\n'),ctx)
const equal=(a,b)=>assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)))
const op={x:43,y:40,tool:5,nib:'pencil',color:[200,12,101],a:0,r:12,vis:0,splash:0,cols:60,power:.6,seed:77,layer:0}
function piece(){
 return {format:'Impasto',version:3,doc:{title:'우리 그림',mode:'photo',paper:'#ffffff',src:'frog.webp',cols:60},
  actions:[[op]],desk:{tool:5,activeNib:'pencil',future:[],lastImpact:0,family:'draw',color:'#333333',sizeLimits:{},
   nibSizes:Object.fromEntries(Object.keys(nibs).map(k=>[k,22])),settings:env.configs.map((v,i)=>[i===6?0:22,...Array(v.length-1).fill(0)])}}
}
async function run(){
 const p=piece()
 p.actions=[Array.from({length:10300},(_,i)=>({...op,x:i%512,seed:i})),[op]]
 p.desk.future=[[{...op,x:51}],[op]]
 const file=await F.encode(p)
 equal(await F.decode(file),p)
 const old=await F.decode(new Blob([JSON.stringify(piece())]))
 equal(old,piece())
 const plain=env.CompressionStream;env.CompressionStream=undefined
 equal(await F.decode(await F.encode(p)),p);env.CompressionStream=plain
 const src=thumb,tips=Tips.starters(),colors=['#335599']
 const box=await F.bundle([{title:p.doc.title,file,src}],tips,colors)
 const data=await F.inspect(box)
 equal(data.tips,tips);equal(data.colors,colors)
 const broken=new Uint8Array(await box.arrayBuffer());broken[broken.length-4]^=1
 await assert.rejects(F.inspect(new Blob([broken])))
 await assert.rejects(F.inspect(box.slice(0,-1)))
 await assert.rejects(F.decode(file.slice(0,-1)))
 await assert.rejects(F.decode(new Blob(['IMPST05\n',new Uint8Array(23).fill(255)])))
 await assert.rejects(F.decode(new Blob(['{}'])))
 assert.throws(()=>checkProject({...p,actions:[Array(F.maxOps+1).fill(op)]}))
 console.log('PASS v5 multi-frame gesture, redo, raw fallback, legacy, backup checksums, malformed files and safety limits')
 env.doc={...p.doc,uid:'a'}
 env.historyList=p.actions.slice()
 env.future=p.desk.future.slice()
 vm.runInContext('deskState=()=>({future,tool:5})',ctx)
 db.entries.set('last',piece())
 equal(await J.loadLast(),piece())
 await J.saveNow();assert(!failed)
 const baseCalls=db.writes.length
 env.historyList.push([op]);await J.saveNow()
 const delta=db.writes.slice(baseCalls)
 assert(!delta.includes('asset:@draft'));assert(!delta.includes('ink:@draft:00000000'))
 assert.equal(delta.filter(x=>x.startsWith('ink:@draft:')).length,1)
 const size=db.writes.length
 env.future.push(env.historyList.pop());await J.saveNow()
 assert.deepEqual(db.writes.slice(size),['last','journal-revision'])
 const prior=db.entries.get('last')
 db.fail=true;env.doc.title='저장 중단';await J.saveNow();assert(failed)
 assert.strictEqual(db.entries.get('last'),prior)
 env.doc.title='다시 저장';J.saveNow();env.doc.title='마지막';await J.saveNow()
 assert(!failed);assert.equal(db.entries.get('last').doc.title,'마지막')
 await J.archive();assert(db.entries.has('thumb:a'))
 const active=await J.open('a')
 equal(active.actions,env.historyList);equal(active.desk.future,env.future)
 const n=db.entries.size
 db.fail=true;await assert.rejects(V.restore(data.entries,V.merge(data)))
 assert.equal(db.entries.size,n);assert(!db.entries.has('palette-v1'))
 await V.restore(data.entries,V.merge(data))
 await V.restore(data.entries,V.merge(data))
 const tiles=await J.tiles()
 assert.equal(tiles.length,3);assert.equal(brushRack.items.length,3)
 const copy=tiles.find(t=>t.uid!=='a')
 equal((await J.open(copy.uid)).actions,p.actions)
 await J.remove(copy.uid);assert.equal((await J.tiles()).length,2)
 const transact=db.transaction
 const palette=['#111111','#222222','#444444','#555555','#666666']
 db.entries.set('palette-v1',palette)
 brushRack.loading=null;brushRack.items=[];SavedColors.replace([])
 db.transaction=()=>{throw Error('read failure')}
 assert.equal(await loadRack(),false);assert.equal(await SavedColors.load(),false)
 await assert.rejects(V.exportAll([],()=>{}))
 db.transaction=transact
 assert(await loadRack());assert.equal(brushRack.items.length,3)
 await $('pinColor').onclick()
 equal(db.entries.get('palette-v1'),[...palette,env.color])
 db.fail=true;await $('pinColor').onclick();equal(SavedColors.get(),[...palette,env.color])
 const orig=brushRack.items.slice()
 db.fail=true;assert(!await persistRack(orig.slice(1)))
 equal(brushRack.items,orig);equal(db.entries.get('brush-shelf-v1'),orig)
 equal((await F.inspect((await V.exportAll([],()=>{}))[0].blob)).tips,orig)
 assert(await persistRack([...orig,{...orig[0],name:'별빛'}]))
 assert.equal(db.entries.get('brush-shelf-v1').length,4)
 console.log('PASS retry reads, palette 5+1, tips 3+1, rollback and backup after failed deletion')
 const rows=Array.from({length:61},(_,i)=>({uid:i+1,title:'그림 '+(i+1),src:thumb})),open=J.open
 for(const fail of [0,1,31,61]){
  J.open=async uid=>{
   if(uid===fail)throw Error('cannot read')
   const work=piece();work.doc.title='그림 '+uid
   return work
  }
  const volumes=await V.exportAll(rows,()=>{})
  const collected=[]
  for(const v of volumes)collected.push((await F.inspect(v.blob)).entries)
  equal(collected.map(x=>x.length),fail?[60]:[60,1])
  equal(collected.flat().map(x=>x.title),rows.filter(x=>x.uid!==fail).map(x=>x.title))
  equal(volumes.failed.map(x=>x.uid),fail?[fail]:[])
  if(fail){
   const empty=await V.exportAll(volumes.failed,()=>{})
   assert.equal(empty.length,0)
   const stash=volumes.failed
   J.open=async uid=>{const item=piece();item.doc.title='그림 '+uid;return item}
   const retry=await V.exportAll(stash,()=>{})
   assert.equal((await F.inspect(retry[0].blob)).entries[0].title,'그림 '+fail)
  }
 }
 J.open=open
 console.log('PASS backup 60+1, errors at 1, 31, 61, zero success, separate retry')
 for(const buf of [Buffer.alloc(0),Buffer.from('<svg/>'),Buffer.from('junk')])assert.throws(()=>imageBounds(buf))
 const b=Buffer.alloc(33);b.write('89504e470d0a1a0a0000000d49484452',0,'hex');b.writeUInt32BE(5000,16);b.writeUInt32BE(5000,20)
 assert.throws(()=>imageBounds(b));b.writeUInt32BE(2000,16);assert.equal(imageBounds(b),'png')
 await assert.rejects(F.inspect(await F.bundle([{file,src:'data:image/jpeg;base64,AA==',title:p.doc.title}],[],[])))
 console.log('PASS malformed and oversized image headers and invalid backup thumbnail')
 // Migrate both v14.1 cases, an unarchived draft and an archived
 // document whose image and ink keys used to double as working storage.
 const shared=structuredClone(db.entries.get('piece:a'))
 delete shared.draft
 db.entries.set('last',shared)
 const oldDoc=await J.loadLast()
 const oldAsset=db.entries.get('asset:a')
 const oldInk=db.entries.get('ink:a:00000000')
 env.doc={...oldDoc.doc,title:'edited'};env.historyList=[[op]];env.future=[]
 await J.saveNow()
 assert.equal(db.entries.get('last').draft,true)
 assert.strictEqual(db.entries.get('asset:a'),oldAsset)
 assert.strictEqual(db.entries.get('ink:a:00000000'),oldInk)
 equal((await J.open('a')).actions,oldDoc.actions)
 const legacy=structuredClone(shared);legacy.doc.uid='oldDraft'
 db.entries.set('last',legacy)
 db.entries.set('asset:oldDraft',oldAsset)
 for(const [key,value] of [...db.entries])if(key.startsWith('ink:a:'))db.entries.set(key.replace('ink:a:','ink:oldDraft:'),value)
 equal((await J.loadLast()).actions,oldDoc.actions)
 env.doc={...oldDoc.doc,uid:'next'}
 db.fail=true;await J.saveNow()
 assert.equal(db.entries.get('last').doc.uid,'oldDraft')
 assert(db.entries.has('asset:oldDraft')&&db.entries.has('ink:oldDraft:00000000'))
 await J.saveNow()
 assert(!db.entries.has('asset:oldDraft')&&!db.entries.has('ink:oldDraft:00000000'))
 assert.strictEqual(db.entries.get('asset:a'),oldAsset)
 assert.equal((await J.loadLast()).doc.uid,'next')
 console.log('PASS legacy draft cleanup, aborted migration, preserved legacy album blocks and independent working slot')
 // Simulate a suspended IndexedDB request without waiting twelve real seconds.
 const good=db.transaction,last=db.entries.get('last')
 let aborted=false
 env.setTimeout=(cb,t)=>setTimeout(cb,t===12000?5:t)
 db.transaction=()=>({objectStore:()=>({get:()=>({})}),abort(){aborted=true}})
 await J.saveNow()
 assert(aborted&&failed&&!J.info().pending)
 assert.equal(db.entries.get('last'),last)
 db.transaction=good;env.setTimeout=setTimeout
 await J.saveNow();assert(!failed&&!J.info().locked)
 console.log('PASS stalled write timeout, aborted transaction, retained last good drawing and successful retry')
 db.entries.set('journal-revision','another window')
 const kept=db.entries.get('last')
 await J.saveNow();assert(failed);assert(J.info().locked);assert.strictEqual(db.entries.get('last'),kept)
 console.log('PASS incremental writes, redo cursor, quota abort, retry, coalescing, migration, restore as copies, rollback, concurrent editor guard')
 const w=256,h=256
 const paint=new Paint({getContext(){}},w,h,new Uint8ClampedArray(4*w*h))
 paint.light=()=>{};paint.rgb.fill(255);paint.base=paint.rgb.slice();paint.bz=paint.z.slice()
 for(let i=0;i<42;i++){
  const group=[{...op,layer:i%2,nib:i%2?'highlight':'water',begin:true,r:30,x:100+i,y:102,from:{x:22,y:88}}]
  const layer=paint.surface(i%2),before=[layer.z.slice(),layer.rgb.slice(),layer.ink.slice()]
  undo.begin(paint);paint.impact(group[0]);undo.commit(group)
  assert(undo.bytes()<=12*1048576)
  if(i%7===0){
   assert(undo.revert(paint,group))
   for(const [k,field] of ['z','rgb','ink'].entries())assert.deepEqual(layer[field],before[k])
  }
 }
 console.log('PASS bounded two-layer undo including pigment height and fill boundaries')
}
run().catch(e=>{console.error(e.stack.slice(0,700));process.exitCode=1})
