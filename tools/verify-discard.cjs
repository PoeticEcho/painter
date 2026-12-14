'use strict'
// Optional end-to-end test. Requires @napi-rs/canvas, never shipped to the browser.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const base=fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
const read=file=>fs.readFileSync(path.join(base,file),'utf8')
const scripts=process.argv[2]?Array.from(fs.readFileSync(process.argv[2],'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]):Array.from(read('index.html').matchAll(/<script src="([a-z0-9.-]+)"><\/script>/g),m=>read(m[1]))
const memory=require('../tests/memory-db.cjs')()
const indexedDB={open(){const q={result:memory};queueMicrotask(()=>q.onsuccess());return q}}
const {createCanvas,Image,Path2D,loadImage}=require('@napi-rs/canvas')
const els={},classes=()=>({toggle(){},add(){},remove(){},contains(){return false}})
function fake(){return {isConnected:true,classList:classes(),style:{setProperty(){}},setAttribute(){},append(){},addEventListener(){},replaceChildren(){},querySelector(){return {}},lastChild:{style:{setProperty(){}}},getBoundingClientRect(){return {left:0,top:0,right:90}},setPointerCapture(){},clientWidth:1194,clientHeight:280}}
const document={body:fake(),documentElement:fake(),querySelector:()=>({...fake(),getBoundingClientRect:()=>({left:920})}),querySelectorAll:()=>[],getElementById:id=>els[id]??=fake(),createElement:n=>n==='canvas'?createCanvas(1,1):fake(),addEventListener(){}}
for(const id of ['skyDemo','roseDemo','guide','art','typePreview','previewLayer0','previewLayer1','previewLayer2','previewLayer3','previewLayer4','previewLayer5','areaCanvas','cutPad']){
 const c=els[id]=createCanvas(1,1);c.style={};c.isConnected=true;c.setPointerCapture=()=>{};c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height})
}
const env={assert,document,Image,Path2D,loadImage,memory,indexedDB,IDBKeyRange:memory,innerWidth:1194,getComputedStyle:()=>({display:'none'}),matchMedia:()=>({matches:true}),window:fake(),requestAnimationFrame:()=>{},navigator:{},confirm:()=>true}
async function exercise(){
 dialog.showModal=()=>dialog.open=true;dialog.close=()=>dialog.open=false
 await start()
 const click=id=>$(id).onclick(),extract=(c,x,y)=>Array.from(c.getContext('2d').getImageData(x,y,1,1).data)
 const event=(x,y)=>({clientX:x*scale+tx,clientY:y*scale+ty,pointerId:1,button:0,pointerType:'touch',preventDefault(){}})
 function trace(x,y,u,v){
  stage.onpointerdown(event(x,y))
  stage.onpointermove(event((x+u)/2,(y+v)/2))
  stage.onpointerup(event(u,v))
 }
 const html=()=>$('content').innerHTML
 const ink=(x,y)=>extract(art,x,y).join(',')
 dialog.close=()=>{dialog.open=false;dialog.onclose?.()}
 const tiles=async()=> (await Journal.tiles()).map(t=>t.uid)
 const delay=()=>new Promise(r=>setTimeout(r,0))
 const paper=ink(160,120)
 click('wonderTool');click('magic-mandala');click('count6');click('keepRose')
 trace(160,120,319,163)
 await Journal.flush()
 const uid=doc.uid,pixel=ink(160,120)
 assert.notEqual(pixel,paper)
 function gear(){
  click('roseGear');click('count10');click('keepRose')
  assert(html().includes('버리고 새로 시작'))
  click('discardRose');assert(html().includes('되돌릴 수 없어요'))
 }
 gear();click('undoDiscard');assert(html().includes('10회 반복'));click('cancelRose')
 assert.equal(uid,doc.uid);assert.equal(pixel,ink(160,120))
 gear();await click('discardNow')
 assert.equal(doc.rosette.count,10);assert.equal(magic,'mandala')
 assert.equal(ink(160,120),paper);assert.equal(historyList.length,0)
 assert.notEqual(doc.uid,uid);assert.deepEqual(await tiles(),[])
 assert.equal((await Journal.loadLast()).doc.uid,doc.uid)
 assert(!Array.from(memory.entries.keys()).some(k=>k.includes(uid)))
 assert(!memory.entries.has('ink:@draft:00000000'))
 console.log('PASS mandala reset, discard preview, return, changed count, no old tile or stroke block after restart')
 trace(160,120,285,178)
 const saved=doc.uid,original=ink(160,120)
 click('open');await click('sameMini')
 assert.deepEqual(await tiles(),[saved])
 const work=await Journal.open(saved),savedActions=structuredClone(work.actions)
 const open=switchWork(work.doc,work.actions,'ask',work.desk)
 click('leave');click('discardNow');await open
 assert.equal(doc.uid,saved);assert.equal(original,ink(160,120))
 click('undo');assert.equal(historyList.length,0)
 setColor('#ee1486');trace(160,120,350,180)
 await Journal.flush()
 const modified=ink(160,120);assert.notEqual(modified,original)
 await start();assert.equal(ink(160,120),modified)
 click('open');click('discardMini');await click('discardNow')
 assert.deepEqual(await tiles(),[saved])
 const old=await Journal.open(saved)
 assert.deepEqual(old.actions,savedActions)
 await install(old.doc,old.actions);restoreDesk(old.desk)
 assert.equal(ink(160,120),original)
 console.log('PASS original album pixels after replacing strokes, autosaving, restarting and discarding changes')
 click('wonderTool');click('magic-starshower');click('glow2')
 const startSky=click('openSky')
 assert(html().includes('보관하고 계속'));click('leave');click('undoDiscard')
 assert(html().includes('버리고 계속'));click('leave');click('discardNow');await startSky
 assert.equal(doc.paper,'#000000');assert.equal(doc.starSky.style,2)
 trace(72,155,240,155);const darkId=doc.uid
 click('open');click('discardMini');await click('discardNow')
 assert.equal(magic,'starshower');assert.notEqual(doc.uid,darkId);assert.equal(doc.starSky.style,2)
 assert.equal(ink(118,155),'0,0,0,255');assert.deepEqual(await tiles(),[saved])
 console.log('PASS common decision screen, back, starshower discard to black, stable album')
 trace(72,155,260,155);await Journal.flush()
 const id=doc.uid,stroke=ink(129,155)
 async function blank(){
  click('open');click('otherMini');click('blank')
  $('aspect').value='4/3';$('paperInk').value='#fafafa'
  return click('createBlank')
 }
 const abort=blank();click('close');await abort
 assert.equal(doc.uid,id);assert(!switching)
 const bad=switchWork({title:'bad',src:'data:image/png;base64,bm90YXBuZw=='})
 click('leave');click('discardNow')
 assert.equal(await bad,false)
 assert.equal(doc.uid,id);assert.equal(ink(129,155),stroke)
 assert.equal((await Journal.loadLast()).doc.uid,id)
 memory.fail=true
 const fail=blank();click('keepCurrent');await delay()
 assert(html().includes('작품 파일로 저장'));assert(html().includes('버리고 계속'))
 assert.equal(doc.uid,id);click('leave');click('discardNow');await fail
 assert.notEqual(doc.uid,id);assert.deepEqual(await tiles(),[saved])
 assert.equal(doc.paper,'#fafafa')
 console.log('PASS cancel by closing, broken target keeps draft, storage failure still offers file save, discard and cancel')
 trace(187,135,287,194);await Journal.flush()
 const flat=ink(187,135)
 nextPage();click('flattenOnly');await click('discardNow')
 assert.equal(ink(187,135),flat);assert.equal(historyList.length,0)
 assert.deepEqual(await tiles(),[saved])
 assert.equal(doc.mode,'photo')
 const before=doc.uid
 db=undefined
 const local=switchWork(blankSheet());click('leave');click('discardNow')
 assert(await local);assert.notEqual(doc.uid,before)
 console.log('PASS flatten without adding a tile and switch without IndexedDB')
}
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
