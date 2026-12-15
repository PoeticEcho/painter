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
 console.log('PASS worker, cancel while computing, cancel preview, independent layer, outline, single undo and redo')
 doc.layers.show[1]=false;paint.light();await save();await start();equal(paint.rgb,after)
 const portable=portableRecord(await Journal.loadLast())
 assert.equal(portable.version,9)
 const obj=await StudioFiles.decode(await StudioFiles.encode(portable))
 await install(obj.doc,obj.actions);restoreDesk(obj.desk);equal(paint.rgb,after)
 const bad=structuredClone(obj);bad.actions.at(-1)[0].region.data='AA=='
 assert.throws(()=>checkProject(bad))
 const player=playbackBuffer(paint,canvas(1,1));player.resetAll()
 for(const seq of historyList)for(const p of seq)player.impact(p)
 equal(player.rgb,after)
 console.log('PASS hidden source after save, cold restore, v9 file, backup record, playback and malformed region rejection')
 window.Worker=null
 doc.layers.show[1]=true;doc.layers.locked[1]=false;paint.light()
 click('fillPreview');click('fill-sample1')
 tap(10,10);await ready();assert($('fillMessage').textContent.includes('넓은'))
 click('fillCancel');equal(paint.rgb,after)
 click('fill-sample0');setColor('#5089ed')
 tap();await wait(()=>!SmartBucket.active)
 assert.deepEqual(rgb(0,520,550),[80,137,237,255]);equal(paint.surface(1).rgb,outline)
 assert.equal(historyList.length,3)
 click('undo');equal(paint.rgb,after)
 tap(10,10);await ready();click('fillCancel');assert.equal(future.length,1)
 click('redo');assert.deepEqual(rgb(0,520,550),[80,137,237,255])
 console.log('PASS sliced fallback, current sheet, mandatory large area warning, no-preview mode and preserved redo')
 await Journal.flush()
 for(const name of ['Hello-Frog','Rainbow-Hill','Star-Bloom','Starlight-Picnic']){
  const obj=await StudioFiles.decode(new Blob([example(name)]))
  await install(obj.doc,obj.actions);restoreDesk(obj.desk)
  checkProject(projectData(name))
  console.log('PASS legacy example',name)
 }
}
env.example=name=>fs.readFileSync(path.join(base,'examples',name+'.impasto'))
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
