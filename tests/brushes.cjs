// Synthetic .abr / .brush / .brushset / .gbr containers. Only Node.js 22+ required.
'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib')
let root=path.join(__dirname,'..')
if(!fs.existsSync(path.join(root,'paint.js')))root=path.join(root,'dist')
const source=['brush-io','paint','pens','brushes','project'].map(f=>fs.readFileSync(path.join(root,f+'.js'),'utf8')).join('\n;\n')
const env={atob,btoa,TextDecoder,TextEncoder,Blob,DecompressionStream,on(){},$:()=>({}),configs:Array.from({length:7},(_,i)=>Array(i<4?4:3))}
const {BrushIO:io,Tips,Paint,checkProject,nibs}=vm.runInNewContext(source+';({BrushIO,Tips,Paint,checkProject,nibs})',env)
const buf=Buffer.alloc
function abr(ver,sub,compression){
 const legacy=ver<3,mask=Buffer.from([0,125,255,255,125,0])
 const data=compression?Buffer.from([0,4,0,4,2,0,125,255,2,255,125,0]):mask
 const offset=legacy?(ver===1?15:19):(sub===1?47:301)
 const record=buf(offset+19+data.length)
 if(legacy)record.writeUInt16BE(42,4)
 record.writeInt32BE(2,offset+8);record.writeInt32BE(3,offset+12)
 record.writeUInt16BE(8,offset+16);record[offset+18]=compression
 data.copy(record,offset+19)
 const header=buf(legacy?10:20)
 header.writeUInt16BE(ver,0);header.writeUInt16BE(legacy?1:sub,2)
 if(legacy){header.writeUInt16BE(2,4);header.writeUInt32BE(record.length,6);return Buffer.concat([header,record])}
 const pad=buf((4-record.length%4)%4)
 header.write('8BIMsamp',4);header.writeUInt32BE(record.length+pad.length+4,12);header.writeUInt32BE(record.length,16)
 return Buffer.concat([header,record,pad])
}
function archive(paths){
 const locals=[],central=[],end=buf(22)
 let offset=0
 for(const [path,body,compression] of paths){
  const name=Buffer.from(path),packed=compression?zlib.deflateRawSync(body):body,crc=zlib.crc32(body)
  const local=buf(30),entry=buf(46)
  local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(compression,8)
  local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(body.length,22);local.writeUInt16LE(name.length,26)
  entry.writeUInt32LE(0x02014b50,0);entry.writeUInt16LE(20,4);local.copy(entry,6,4,30);entry.writeUInt32LE(offset,42)
  locals.push(local,name,packed);central.push(entry,name);offset+=30+name.length+packed.length
 }
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(paths.length,8);end.writeUInt16LE(paths.length,10)
 end.writeUInt32LE(Buffer.concat(central).length,12);end.writeUInt32LE(offset,16)
 return Buffer.concat([...locals,...central,end])
}
const file=(name,data)=>Object.assign(new Blob([data]),{name})
async function run(){
 const demos=Tips.starters()
 assert.equal(demos.length,3)
 for(const t of demos){
  assert(io.valid(t))
  const u=io.writeGBR(t)
  const next=(await io.read(file('붓.gbr',u))).tips[0]
  assert.equal(next.name,t.name);assert.equal(next.spacing,t.spacing);assert.equal(next.mask,t.mask)
  await assert.rejects(io.read(file('붓.gbr',u.slice(0,-3))))
 }
 const m=io.pixelsToMask(Uint8Array.from([230,24,40,0,10,20,30,255]),2,1)
 assert.equal(m[io.edge*80+23],0);assert.equal(m[io.edge*80+133],255)
 for(const [ver,sub] of [[1,1],[2,1],[6,1],[6,2],[7,2],[10,2]])for(const compression of [0,1]){
  const u=abr(ver,sub,compression)
  const {tips}=await io.read(file('sample.abr',u))
  assert.equal(tips.length,1);assert.equal(tips[0].spacing,ver<3?42:18)
  assert.equal(tips[0].mask,io.enc(io.normalize(Uint8Array.from([0,125,255,255,125,0]),3,2)))
  await assert.rejects(io.read(file('bad.abr',u.slice(0,-5))))
 }
 const media=Buffer.from('mock embedded image')
 let hits=0
 const decode=async (bytes,title,white)=>{
  assert(white);assert(media.equals(bytes));return demos[hits++%3]
 }
 for(const type of ['brush','brushset']){
  const files=[['QuickLook/Thumbnail.png',media,8],['Brush.archive',media,0]]
  if(type==='brush')files.push(['Shape.png',media,8])
  else files.push(['one/Shape.png',media,8],['two/Shape.png',media,0])
  const u=archive(files)
  const {tips}=await io.read(file('set.'+type,u),decode)
  assert.equal(tips.length,type==='brush'?1:2)
  await assert.rejects(io.read(file('empty.'+type,archive(files.slice(0,2))),decode))
 }
 assert.equal(hits,3)
 const broken=archive([['Shape.png',media,0]])
 broken[40]^=1
 await assert.rejects(io.read(file('bad.brush',broken),decode))
 for(const name of ['bad.png','bad.gbr','bad.abr','bad.brush','bad.brushset','bad.brushlibrary'])await assert.rejects(io.read(file(name,buf(22))))
 // Distinct deposited masks, replay and independent overlay.
 const canvas={getContext(){}},paper=new Paint(canvas,200,200,new Uint8ClampedArray(160000))
 paper.tips=demos;paper.rgb.fill(255);paper.base=paper.rgb.slice();paper.bz=paper.z.slice()
 const first={tool:5,tip:0,x:100,y:100,power:1,a:0,r:60,color:[55,45,35],cols:60,vis:0,splash:0,seed:9}
 paper.impact(first)
 const drawn=paper.rgb.slice()
 assert.notDeepEqual(drawn,paper.base)
 paper.impact({...first,layer:1,tip:1})
 assert.deepEqual(paper.rgb,drawn);assert(paper.overlay.rgb.some(x=>x))
 paper.resetAll();paper.impact(first);assert.deepEqual(paper.rgb,drawn)
 const dots=[]
 const state={}
 for(let i=0;i<5;i++)Tips.walk(state,{x:i*10,y:7},{x:(i+1)*10,y:7},{spacing:50},20,q=>dots.push(q.x))
 assert.deepEqual(dots,[0,10,20,30,40,50])
 const project={format:'Impasto',version:4,doc:{title:'검사',mode:'photo',src:'frog.webp',cols:60,paper:'#ffffff',tips:demos},
  desk:{activeNib:'custom',selectedTip:0,tool:5,family:'draw',color:'#ffffff',future:[],lastImpact:0,sizeLimits:{},
   nibSizes:{...Object.fromEntries(Object.keys(nibs).map(k=>[k,22])),custom:120},
   settings:env.configs.map((a,i)=>[i===6?0:i===5?120:20,...Array(a.length-1).fill(0)])},actions:[[first]]}
 assert.equal(checkProject(project),project)
 for(const mutate of [p=>p.version=3,p=>p.desk.selectedTip=77,p=>p.doc.tips[0].mask='x',p=>p.doc.tips[0].flow=0,p=>p.actions[0][0].tip=-1,p=>p.actions[0][0].tool=2]){
  const copy=structuredClone(project);mutate(copy);assert.throws(()=>checkProject(copy))
 }
 console.log('PASS GBR round trip, ABR raw + PackBits, Procreate shape archives, PNG alpha, bad files, spacing, v4 layers/replay and validation')
}
run().catch(e=>{console.error(e.message.slice(0,300),e.stack.split('\n').slice(-4));process.exitCode=1})
