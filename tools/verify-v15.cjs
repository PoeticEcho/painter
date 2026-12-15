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
function fake(){return {isConnected:true,classList:classes(),style:{setProperty(){}},setAttribute(){},append(){},addEventListener(){},replaceChildren(){},removeAttribute(){},querySelector(){return {setAttribute(){}}},lastChild:{style:{setProperty(){}}},getBoundingClientRect(){return {left:0,top:0,right:90}},setPointerCapture(){},clientWidth:1194,clientHeight:896}}
const document={body:fake(),documentElement:fake(),querySelector:()=>({...fake(),getBoundingClientRect:()=>({left:920})}),querySelectorAll:()=>[],getElementById:id=>els[id]??=fake(),createElement:n=>n==='canvas'?createCanvas(1,1):fake(),addEventListener(){}}
for(const id of ['skyDemo','roseDemo','guide','art','typePreview','previewLayer0','previewLayer1','previewLayer2','previewLayer3','previewLayer4','previewLayer5','areaCanvas','cutPad']){
 const c=els[id]=createCanvas(1,1);c.style={};c.isConnected=true;c.setPointerCapture=()=>{};c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height})
}
const queue=[]
const env={assert,queue,document,Image,Path2D,loadImage,memory,indexedDB,IDBKeyRange:memory,innerWidth:1194,getComputedStyle:()=>({display:'none'}),matchMedia:()=>({matches:true}),window:fake(),requestAnimationFrame:cb=>queue.push(cb),navigator:{},confirm:()=>true}
const store=new Map()
env.window.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
env.store=store
async function exercise(){
 dialog.showModal=()=>dialog.open=true;dialog.close=()=>dialog.open=false
 await start();DeskUI.status()
 const click=id=>$(id).onclick()
 const ev=(x,y,id=1,kind='touch')=>({clientX:x,clientY:y,pointerId:id,button:0,pointerType:kind,pressure:.56,preventDefault(){}})
 const flush=async()=>{await Journal.flush();await Promise.resolve()}
 const trace=(kind='pen')=>{
  stage.onpointerdown(ev(200,100,1,kind))
  stage.onpointermove(ev(300,140,1,kind))
  stage.onpointerup(ev(390,160,1,kind))
 }
 assert($('draftState').hidden)
 click('play');click('railLeft')
 assert.equal(store.get('impasto-rail-v1'),'left');assert(DeskUI.left)
 click('stylusOnly');assert(DeskUI.penOnly);assert(!$('unlockTouch').hidden)
 click('close')
 trace('touch');assert.equal(historyList.length,0)
 stage.onpointerdown(ev(320,240));stage.onpointerdown(ev(460,240,2))
 stage.onpointermove(ev(600,240,2));assert.equal(scale,fitScale);assert.equal(pointers.size,0)
 click('handQuick')
 const old=tx
 stage.onpointerdown(ev(320,240));stage.onpointermove(ev(360,240));stage.onpointerup(ev(360,240))
 assert(Math.abs(tx-old-40)<.001)
 layout()
 stage.onpointerdown(ev(320,240));stage.onpointerdown(ev(460,240,2))
 stage.onpointermove(ev(600,240,2));assert(Math.abs(scale/fitScale-2)<.001)
 stage.onpointerup(ev(320,240));stage.onpointerup(ev(600,240,2))
 assert.equal(historyList.length,0)
 const a=loc({x:stage.clientWidth/2,y:stage.clientHeight/2})
 stage.clientWidth=810;stage.clientHeight=1080;window.onresize()
 const b=loc({x:405,y:540})
 assert(Math.abs(scale/fitScale-2)<.001&&Math.hypot(a.x-b.x,a.y-b.y)<.001)
 click('unlockTouch');assert.equal(PenInput.mode,'pen')
 stage.clientWidth=1194;stage.clientHeight=896;layout()
 stage.onpointerdown(ev(220,120,1,'pen'));stage.onpointerdown(ev(240,180,2))
 assert(down.pencil);assert.equal(pointers.size,1)
 stage.onpointermove(ev(340,150,1,'pen'));stage.onpointerup(ev(390,160,1,'pen'))
 await flush();assert.equal(historyList.length,1)
 assert.equal($('draftState').textContent,'자동 저장됨')
 click('unlockTouch');trace('touch');await flush();assert.equal(historyList.length,2)
 console.log('PASS finger lock, two-finger pinch, stylus and palm, zoom and centre on resize, finger unlock, save indicator')
 click('wonderTool');click('magic-mandala');click('count12');click('keepRose')
 settings[5][0]=31
 click('tool4');assert.equal(tool,4);assert(!$('resumeTool').hidden)
 assert.equal($('resumeName').textContent,'만다라')
 click('resumeTool');assert.equal(magic,'mandala');assert.equal(settings[5][0],31)
 assert(!$('roseGear').hidden);assert.equal($('gearCount').textContent,'12')
 click('impactTab');click('tool3');click('tool4');click('resumeTool');assert.equal(tool,3)
 click('writeTab');activate('stamp:frog')
 click('tool4');click('resumeTool');assert.equal(magic,'stamp:frog')
 click('writeTab');activate('box');solid=true;regular=true
 trace();click('undo');await flush()
 assert.equal(future.length,1)
 console.log('PASS eraser returns to mandala with 12 divisions, same width, sponge and selected stamp')
 const initial=doc.uid,before=memory.entries.get('last')
 click('saveWork');$('workName').value='봄날';await click('keepVersion')
 const [tile]=await Journal.tiles()
 assert.equal(tile.title,'봄날 · 보관본')
 assert.notEqual(tile.uid,initial);assert.equal(initial,doc.uid)
 assert.equal(memory.entries.get('last'),before)
 const check=await Journal.open(tile.uid)
 assert.equal(check.desk.shape.kind,'box');assert(check.desk.shape.solid&&check.desk.shape.regular)
 assert.equal(check.desk.future.length,1)
 assert.equal(check.actions.length,historyList.length)
 const invalid=structuredClone(check);invalid.desk.shape.kind='?'
 assert.throws(()=>checkProject(invalid))
 console.log('PASS independent snapshot, named album entry, original draft untouched, shape controls and redo, invalid shape rejected')
 await click('album');await click('duplicate')
 assert.notEqual(doc.uid,initial);assert.equal(magic,'box');assert(regular&&solid)
 assert.equal(future.length,1)
 click('redo');await flush()
 assert.equal((await Journal.open(tile.uid)).actions.length,historyList.length-1)
 assert.equal((await Journal.open(initial)).desk.future.length,1)
 const id=doc.uid,n=historyList.length
 await start();assert.equal(id,doc.uid);assert.equal(magic,'box');assert.equal(historyList.length,n)
 assert($('resumeTool').hidden)
 console.log('PASS duplicate keeps selected tool, redo, layer contents and restart, isolated from both saved versions')
 click('help');assert.equal($('heading').textContent,'작업실 사용법 · v16.7.1')
 assert.equal(($('content').innerHTML.match(/<summary>/g)||[]).length,11);click('close')
 const pack=StudioFiles.pack
 let packs=0
 StudioFiles.pack=g=>{packs++;return pack(g)}
 const sample=historyList[0][0]
 await save();packs=0
 for(let i=0;i<100;i++){
  historyList.push([{...sample,seed:i+7654}])
  await save()
 }
 assert.equal(packs,100)
 const stored=await Journal.expand(memory.entries.get('last'))
 assert.equal(stored.actions.at(-1)[0].seed,7753)
 historyList.pop();historyList.push([{...sample,seed:8999}]);await save()
 assert.equal((await Journal.expand(memory.entries.get('last'))).actions.at(-1)[0].seed,8999)
 StudioFiles.pack=pack
 console.log('PASS eleven help topics, 100 new strokes require only 100 new pack operations, rewritten branch persists')
 const latest=memory.entries.get('last')
 click('saveWork');memory.fail=true;await click('keepVersion')
 assert(dialog.open);assert(!$('keepVersion').disabled);assert.equal((await Journal.tiles()).length,2)
 assert.equal(memory.entries.get('last'),latest);assert(!unsaved)
 click('close');memory.fail=true;await save();assert(unsaved);assert(!$('saveAlert').hidden)
 await save();assert(!unsaved);assert($('saveAlert').hidden)
 await assert.rejects(Journal.expand({...memory.entries.get('last'),ops:-1}))
 const prior=memory.entries.get('last')
 memory.entries.set('journal-revision','a-different-tab')
 await save();assert(Journal.info().locked&&unsaved)
 assert.equal(memory.entries.get('last'),prior)
 click('saveWork');assert($('keepVersion').disabled);assert(typeof $('saveFile').onclick==='function')
 console.log('PASS quota failure, safe retry, corrupt journal rejection and stale-tab overwrite prevention, file export remains available')
}
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
