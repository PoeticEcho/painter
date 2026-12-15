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
function fake(){return {isConnected:true,classList:classes(),style:{setProperty(){}},setAttribute(){},append(){},addEventListener(){},replaceChildren(){},removeAttribute(){},querySelector(){return {style:{},setAttribute(){}}},lastChild:{style:{setProperty(){}}},getBoundingClientRect(){return {left:0,top:0,right:90}},setPointerCapture(){},clientWidth:1194,clientHeight:896}}
const document={body:fake(),documentElement:fake(),querySelector:()=>({...fake(),getBoundingClientRect:()=>({left:920})}),querySelectorAll:()=>[],getElementById:id=>els[id]??=fake(),createElement:n=>n==='canvas'?createCanvas(1,1):fake(),addEventListener(){}}
for(const id of ['srcThumb','skyDemo','roseDemo','guide','art','typePreview','previewLayer0','previewLayer1','previewLayer2','previewLayer3','previewLayer4','previewLayer5','areaCanvas','cutPad']){
 const c=els[id]=createCanvas(1,1);c.style={};c.isConnected=true;c.setPointerCapture=()=>{};c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height})
}
const queue=[]
const env={assert,queue,document,Image,Path2D,loadImage,memory,indexedDB,IDBKeyRange:memory,innerWidth:1194,getComputedStyle:()=>({display:'none'}),matchMedia:()=>({matches:true}),window:fake(),requestAnimationFrame:cb=>queue.push(cb),navigator:{},confirm:()=>true}
const store=new Map()
env.window.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
env.store=store
// Run the generated worker source in a real thread, with browser-compatible
// postMessage and the same transfer lists. Also exercise the sliced fallback.
const Thread=require('node:worker_threads').Worker
let completed=0
class Worker {
 constructor(url){this.blob=require('node:buffer').resolveObjectURL(url)}
 async postMessage(data,transfer){
  const code=await this.blob.text()
  if(this.dead)return
  const thread=this.thread=new Thread(`const {parentPort}=require('node:worker_threads')
    const postMessage=(v,t)=>parentPort.postMessage(v,t)
    let onmessage
    ${code}
    parentPort.on('message',data=>onmessage({data}))`,{eval:true})
  thread.on('message',data=>{completed++;this.onmessage({data})})
  thread.on('error',e=>{throw e})
  // Native canvas memory cannot be detached in Node. Give the adapter a transferable copy.
  data.rgba=new Uint8ClampedArray(data.rgba);transfer[0]=data.rgba.buffer
  thread.postMessage(data,transfer)
 }
 terminate(){this.dead=true;this.thread?.terminate()}
}
env.Worker=env.window.Worker=Worker
env.threadCount=()=>completed
const create=document.createElement
document.createElement=n=>{
 const c=create(n)
 if(n==='canvas'){c.style={};c.setAttribute=()=>{};c.remove=()=>{}}
 return c
}
let labRoot
function mockLab(){
 const nodes={}
 function parse(html){
  for(const m of html.matchAll(/<(\w+)[^>]*?\sid="(pl-[^"]+)"/g)){
   const el=m[1]==='canvas'?createCanvas(100,100):fake()
   el.style={};el.classList=classes();el.setAttribute=()=>{}
   if(m[1]!=='canvas')Object.defineProperty(el,'innerHTML',{set:parse})
   if(m[1]==='dialog'){el.showModal=()=>el.open=true;el.close=()=>el.open=false}
   nodes['#'+m[2]]=el
  }
 }
 const container={...fake(),show(){this.open=true;this.modal=false},querySelector:id=>nodes[id],showModal(){this.open=true;this.modal=true},close(){this.open=false},remove(){},set innerHTML(html){for(const k in nodes)delete nodes[k];parse(html)}}
 return labRoot=container
}
const make=document.createElement
document.createElement=n=>n==='dialog'?mockLab():make(n)
Object.assign(env,{getLab:()=>labRoot,localStorage:env.window.localStorage,cancelAnimationFrame(){}})
env.window.removeEventListener=()=>{}

async function exercise(){
 await start()
 const box=$('fillDialog')
 box.showModal=()=>box.open=true;box.close=()=>box.open=false
 dialog.showModal=()=>dialog.open=true;dialog.close=()=>dialog.open=false
 const click=id=>$(id).onclick()
 const wait=async(test)=>{
  const until=Date.now()+10000
  while(!test()){assert(Date.now()<until,'timed out: '+$('fillMessage').textContent+' / '+$('note').textContent);await new Promise(r=>setTimeout(r,10))}
 }
 const event=(x,y)=>({clientX:x*scale+tx,clientY:y*scale+ty,pointerId:1,button:0,pointerType:'touch',preventDefault(){}})
 const tap=(x=520,y=550)=>{stage.onpointerdown(event(x,y));stage.onpointerup(event(x,y))}
 const ready=()=>wait(()=>box.open&&!$('fillApply').disabled)
 const equal=(a,b)=>assert(Buffer.from(a).equals(Buffer.from(b)))
 const rgb=(layer,x,y)=>Array.from(paint.surface(layer).rgb.slice(4*(y*paint.w+x),4*(y*paint.w+x)+4))
 selectTool(5);activeNib='felt';settings[5][0]=12;setColor('#202020')
 doc.layers.active=1
 stage.onpointerdown(event(320,310))
 for(const [x,y] of [[850,310],[850,810],[320,810],[320,310]])stage.onpointermove(event(x,y))
 stage.onpointerup(event(320,310))
 const outline=paint.surface(1).rgb.slice(),base=paint.rgb.slice()
 doc.layers.active=0;doc.layers.locked[1]=true
 selectTool(6);setColor('#ee8041')
 tap();assert(box.open);click('fillCancel');assert(!SmartBucket.active)
 tap();await ready();assert.equal(threadCount(),1)
 equal(paint.rgb,base);assert.equal(historyList.length,1);click('fillCancel')
 equal(paint.rgb,base);assert.equal(historyList.length,1)
 tap();await ready();click('fillApply');await Journal.flush()
 equal(paint.surface(1).rgb,outline);assert.equal(historyList.length,2)
 assert.deepEqual(rgb(0,520,550),[238,128,65,255]);assert.equal(rgb(0,10,10)[3],0)
 assert.equal(rgb(0,320,550)[3],0)
 const after=paint.rgb.slice()
 assert(RecentPaint.bytes()>0&&RecentPaint.bytes()<12*1024*1024)
 click('undo');equal(paint.rgb,base)
 const redo=await StudioFiles.decode(await StudioFiles.encode(projectData('다시')))
 assert(redo.version===9&&redo.desk.future[0][0].region)
 click('redo');equal(paint.rgb,after)
 // Exercise the production editor code through real Canvas pixels and simulated controls.
 const t=id=>getLab().querySelector('#pl-'+id),press=id=>t(id).onclick({detail:0})
 const mix=()=>PaintBridge.open('mix')
 for(const [group,id] of [['그리기','mixNow'],['그림 놀이','quizNow']]){
  const menu=Toolbox.entries().find(a=>a[0]===group)
  assert(menu[1].some(a=>a[0]===id))
 }
 for(let i=0;i<8;i++)assert.equal(Pigment.label(Pigment.css(Pigment.one(i))),Pigment.names[i])
 assert.equal(Pigment.label('#663399'),'가지보라')
 console.log('PASS toolbox destinations, Korean CSS and paint tube names')
 const drag=(x,y,X,Y)=>{
  stage.onpointerdown(event(x,y))
  for(let f=1;f<=10;f++)stage.onpointermove(event(x+(X-x)*f/10,y+(Y-y)*f/10))
  stage.onpointerup(event(X,Y))
 }
 await mix()
 for(const i of [0,0,0,3])press('t'+i)
 press('preset1');press('apply')
 assert.deepEqual(loadedPaint.pigmentsQ4,[12,0,0,4,0,0,0,0]);assert.equal(loadedPaint.medium.amountQ4,16)
 drag(385,410,740,400)
 const wet=paint.rgb.slice(),rec=historyList.at(-1)[0].recipe
 assert(rec&&rec.material==='watercolor')
 assert(rgb(0,520,405)[0]<238&&rgb(0,520,405)[0]>74)
 await mix();press('gel');press('preset2');press('split');press('wet')
 press('clear');press('gel');press('preset2');press('wet')
 for(const i of [0,3,2])press('t'+i)
 press('quick')
 const palette=t('pool')
 palette.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100})
 for(const [clientX,clientY] of [[29,65],[70,60]]){
  const pen={button:0,clientX,clientY,pointerId:2,pointerType:'pen'}
  palette.onpointerdown(pen);palette.onpointerup(pen)
 }
 assert(getLab().open&&!getLab().modal)
 assert(loadedPaint.brush.pickup)
 press('mix');press('mediaTab');await press('save');press('apply')
 assert(getLab().open&&!getLab().modal);press('close')
 const picked=loadedPaint.brush.pickup
 assert.equal($('inkName').textContent,picked.map(Pigment.label).join(' · '))
 await click('paletteRail')
 assert(getLab().open&&!getLab().modal)
 assert(t('pickBar').hidden===false)
 const reopened=t('pool')
 reopened.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100})
 for(const [clientX,clientY] of [[70,60],[29,65]]){
  const pen={button:0,clientX,clientY,pointerId:2,pointerType:'pen'}
  reopened.onpointerdown(pen);reopened.onpointerup(pen)
 }
 assert.deepEqual(loadedPaint.brush.pickup,picked.slice().reverse())
 assert.equal(loadedPaint.medium.kind,'gel')
 assert(getLab().open&&!getLab().modal)

 const single={button:0,clientX:70,clientY:60,pointerId:3,pointerType:'pen'}
 reopened.onpointerdown(single);reopened.onpointerup(single)
 assert.deepEqual(loadedPaint.brush.pickup,[picked[1],picked[1]])
 assert.equal($('inkName').textContent,Pigment.label(picked[1]))
 drag(410,432,690,441)
 assert.deepEqual(historyList.at(-1)[0].recipe.brush.pickup,[picked[1],picked[1]])
 click('undo');equal(paint.rgb,wet)
 const fresh={...single,clientX:29,clientY:65}
 reopened.onpointerdown(fresh);reopened.onpointerup(fresh)
 assert.deepEqual(loadedPaint.brush.pickup,[picked[0],picked[0]])
 assert(t('flip').disabled)
 reopened.onpointerdown(single);reopened.onpointerup(single)
 assert.deepEqual(loadedPaint.brush.pickup,picked)
 console.log('PASS immediate first sample, painted stroke resets first slot and consecutive second sample blends')
 press('recent0')
 assert.deepEqual(loadedPaint.brush.pickup,picked)
 console.log('PASS restored palette field, swapped local colours, direct return and saved paint reuse')
 assert(picked[1].every((v,i)=>Math.abs(v-Pigment.rgb(Pigment.one(3))[i])<=2))
 assert.equal((await PaintBridge.read()).length,1)
 const twistPen=i=>({...event(405+32*i,478-1.8*i),pointerType:'pen',pressure:.7,tiltX:i*4,tiltY:25-i*5,twist:(345+18*i)%360})
 stage.onpointerdown(twistPen(0))
 for(let i=1;i<=10;i++)stage.onpointermove(twistPen(i))
 stage.onpointerup(twistPen(10))
 const spun=historyList.at(-1)
 assert(spun.length===10&&spun.every(p=>p.sweep&&p.pose.length===6&&Math.abs(p.pose[2]-p.pose[5])<.45))
 const oil=paint.rgb.slice(),z=paint.z.slice()
 assert(z.some(v=>v>1))
 click('undo');equal(paint.rgb,wet)
 const work=await StudioFiles.decode(await StudioFiles.encode(projectData('두 물감')))
 assert.equal(work.version,12);assert(Boards.valid(work.desk.paletteBoard))
 assert(work.desk.future.at(-1)[0].recipe.medium.kind==='gel')
 await install(work.doc,work.actions);restoreDesk(work.desk)
 click('redo');equal(paint.rgb,oil);assert.deepEqual(paint.z,z)
 console.log('PASS smart region, water and oil, v12 saved undo then redo, identical pixels and elevation')
 await save();await Journal.flush();await start()
 assert(loadedPaint.brush.finite&&loadedPaint.brush.split);assert.equal(loadedPaint.medium.kind,'gel');equal(paint.rgb,oil)
 assert.deepEqual(loadedPaint.brush.pickup,picked)
 assert.deepEqual((await PaintBridge.read())[0].brush.pickup,picked)
 console.log('PASS picked brush on artwork, undo, file restore, redo, journal and shelf')
 const record=portableRecord(await Journal.loadLast());assert.equal(record.version,12)
 const badPaint=structuredClone(record);badPaint.actions.at(-1)[0].recipe.medium.amountQ4=-1
 assert.throws(()=>checkProject(badPaint))
 const badPose=structuredClone(record);badPose.actions.at(-1)[0].pose[1]=1.01
 assert.throws(()=>checkProject(badPose))
 console.log('PASS two-colour tilt and rotation through 0 degrees, invalid pose guard, exact saved pixels')
 const b=record.desk.paletteBoard;await Boards.write([b]);const saved=await StudioFiles.bundle([],[],[],1,await PaintBridge.read(),await Boards.read())
 const unpacked=await StudioFiles.inspect(saved);assert.equal(unpacked.paints.length,1);assert.deepEqual(unpacked.boards,[b]);const bad=structuredClone(b);bad.field.parts[0][2]^=1;assert(!Boards.valid(bad));console.log('PASS board backup, exact recovery and checksum guard')
 const local={...b,id:newID(),name:'나의 판'}
 await Boards.write([local])
 const merged=await mergeCollection(unpacked)
 await Vault.restore([],merged)
 assert.deepEqual(await Boards.read(),[local,b])
 assert.deepEqual((await mergeCollection(unpacked)).boards,[local,b])
 assert.deepEqual(Boards.decode(b),Boards.decode(work.desk.paletteBoard))
 console.log('PASS restore preserves local board, imported board, repeat import and project field')
 assert.equal(await StudioFiles.tag(saved),'IMPBOX2\n')
 console.log('PASS studio palette, autosave, malformed material rejection and IMPBOX2 recovery')
 await PaintBridge.open('mix')
 press('shelf')
 assert(!getLab().modal)
 press('del0');press('cancelDelete')
 assert.equal((await PaintBridge.read()).length,1)
 press('del0');await press('deletePaint')
 assert.equal((await PaintBridge.read()).length,0)
 equal(paint.rgb,oil);assert.deepEqual(loadedPaint.brush.pickup,picked)
 press('used');assert(t('use0'));press('quick');assert(!t('recent0'));press('close')
 await PaintBridge.open('shelf');assert(!t('del0'));press('close')
 console.log('PASS modeless painting, single pickup, delete cancellation, durable deletion, history and active brush intact')
 await PaintBridge.open('home');assert(getLab().modal);press('five')
 for(let i=0;i<5;i++){
  const g=JSON.parse(localStorage.getItem('impasto16-game'))
  const q=g.targets[g.i]
  for(let j=0;j<8;j++)for(let n=0;n<q[j]/4;n++)press('t'+j)
  assert.equal(t('match').textContent,'100.0%')
  press('clear');assert.equal(t('match').textContent,'—')
  press('best');assert.equal(t('match').textContent,'100.0%')
  press('next')
 }
 assert.equal(JSON.parse(localStorage.getItem('impasto16-stats')).wins,5)
 await press('bank');press('shelf');press('open0')
 press('double');press('undo');press('redo');press('close')
 equal(paint.rgb,oil)
 console.log('PASS five puzzles, 100% via tube presses, best recovery, shelf, isolated undo')
 activeNib='water';selectTool(5);await click('paletteRail');assert(getLab().open)
 for(const nib of ['marker','pencil','felt','highlight']){
  activeNib=nib;selectTool(5);assert($('paletteRail').hidden&&!getLab().open)
 }
 activeNib='water';selectTool(5);assert(!$('paletteRail').hidden)
 console.log('PASS switching away closes palette, hidden for dry nibs and visible for water')
 // A recipe must travel with paint tools in both directions.
 await PaintBridge.open('mix')
 press('clear');press('t0');press('t3');press('t2');press('gel');press('wet');press('quick')
 const pool=t('pool')
 pool.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100})
 const dabAt=e=>{pool.onpointerdown(e);pool.onpointerup(e)}
 dabAt(fresh)
 const singleShade=loadedPaint.brush.pickup[0]
 for(const i of [2,1,0,3]){
  selectTool(i)
  assert(getLab().open&&!$('paletteRail').hidden)
  assert.equal(tool,i)
  if(i!==2)dabAt(fresh)
  assert.deepEqual(loadedPaint.brush.pickup,[singleShade,singleShade])
  dabAt(single)
  assert.equal(tool,i)
  assert.notDeepEqual(loadedPaint.brush.pickup[0],loadedPaint.brush.pickup[1])
  settings[i][0]=33
  const original=paint.rgb.slice()
  drag(410,545+i*62,686,545+i*62)
  const marks=historyList.at(-1)
  assert(marks.length>1&&marks.every(m=>m.tool===i&&m.recipe?.medium.kind==='gel'))
  checkProject(projectData('물감 놀이'))
  const changed=paint.rgb.slice()
  assert(!Buffer.from(changed).equals(Buffer.from(original)))
  click('undo');equal(paint.rgb,original)
  click('redo');equal(paint.rgb,changed)
 }
 console.log('PASS flat brush, knife, hammer and sponge retain two pigments, shape and active HUD across undo/redo')
 const tips=Tips.starters()
 assert(selectImported(tips[1]))
 assert(activeNib==='custom'&&getLab().open&&loadedPaint)
 settings[5][0]=64
 dabAt(fresh)
 assert.deepEqual(loadedPaint.brush.pickup,[singleShade,singleShade])
 assert(loadedPaint.brush.finite)
 tap(465,442)
 const daisy=historyList.at(-1)[0]
 assert(daisy.tip===selectedTip&&daisy.recipe!==undefined)
 assert(selectImported(tips[0]))
 dabAt(fresh);dabAt(single)
 assert.equal(settings[5][0],64)
 assert.equal(penName(),tips[0].name)
 assert.equal(activeNib,'custom')
 const beforeTip=paint.rgb.slice()
 drag(410,470,710,465)
 const trail=historyList.at(-1)
 assert(trail.every(m=>m.tip===selectedTip&&m.recipe&&m.spent>=0))
 assert(trail.at(-1).spent>0)
 const pixels=paint.rgb.slice(),relief=paint.z.slice()
 assert(!Buffer.from(pixels).equals(Buffer.from(beforeTip)))
 const oldLoad=trail[0].recipe.brush.loadPct
 press('mix');press('mediaTab');t('load').value=11;t('load').oninput()
 assert.equal(trail[0].recipe.brush.loadPct,oldLoad)
 press('close')
 const restored=checkProject(await StudioFiles.decode(await StudioFiles.encode(projectData('붓과 물감'))))
 await install(restored.doc,restored.actions);restoreDesk(restored.desk)
 assert(activeNib==='custom'&&loadedPaint&&penName()===tips[0].name&&!$('paletteRail').hidden)
 equal(paint.rgb,pixels);assert.deepEqual(paint.z,relief)
 click('undo');equal(paint.rgb,beforeTip);click('redo');equal(paint.rgb,pixels)
 console.log('PASS custom tips, palette state, medium, finite load, saved pixels and relief match after file reload and undo/redo')
 const invalid=structuredClone(restored)
 invalid.actions.at(-1)[0].tip=999
 assert.throws(()=>checkProject(invalid))
 const invalidNib=structuredClone(restored);invalidNib.desk.activeNib='marker'
 assert.throws(()=>checkProject(invalidNib))
 console.log('PASS rejected missing mask and invalid marker material')
 click('impactTab');selectTool(0)
 settings[0][0]=54
 click('playImage');click('fromDrawing')
 assert.equal(playRoom.mode,'source')
 const im=paint.output().getContext('2d').getImageData(520,550,1,1).data
 const original=paint.rgb.slice()
 tap()
 const born=historyList.at(-1)[0],idx=born.layer
 assert(born.spawn&&born.playInk&&idx>=2)
 assert.deepEqual(born.color,Array.from(im.slice(0,3)))
 equal(paint.rgb,original)
 click('undo');assert(!doc.layers.order.includes(idx))
 click('redo');assert(doc.layers.order.includes(idx))
 click('playDirect');setColor('#0000ff');tap()
 assert.deepEqual(historyList.at(-1)[0].color,[0,0,255])
 click('playImage')
 for(const i of [0,1,2,3]){
  selectTool(i);tap()
  assert.deepEqual(historyList.at(-1)[0].color,born.color)
 }
 const painted=paint.surface(idx).rgb.slice()
 click('playWipe');click('wipeYes');assert(!paint.surface(idx).rgb.some(Boolean))
 click('undo');equal(painted,paint.surface(idx).rgb)
 const file=await StudioFiles.encode(projectData('놀이 검증'))
 const scene=await StudioFiles.decode(file)
 assert.equal(scene.version,12)
 await install(scene.doc,scene.actions,scene.desk.future);restoreDesk(scene.desk)
 equal(original,paint.rgb);equal(painted,paint.surface(idx).rgb)
 assert.equal(playRoom.mode,'source')
 click('redo');assert(!paint.surface(idx).rgb.some(Boolean))
 click('undo');tap();assert.deepEqual(historyList.at(-1)[0].color,born.color)
 console.log('PASS fixed artwork reference, four tools, independent play layer, protected original, wipe, file roundtrip and redo')
 await save();await Journal.flush();await start()
 assert.equal(playRoom.mode,'source')
 tap();assert.deepEqual(historyList.at(-1)[0].color,born.color)
 console.log('PASS restored sampled paint from automatic journal')
 const corrupt=projectData('broken')
 corrupt.actions=corrupt.actions.map(g=>g[0].edit?.kind==='source'?[{...g[0],edit:{...g[0].edit,bytes:'bad'}}]:g)
 assert.throws(()=>checkProject(corrupt))
 console.log('PASS malformed reference rejected')
 const apple=await StudioFiles.decode(new Blob([example('apple')]))
 assert.equal(apple.version,11);checkProject(apple);console.log('PASS v16.8 Apple project opens')
}

env.example=name=>fs.readFileSync(path.join(base,'examples',name+'.impasto'))
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
