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
function fake(){return {isConnected:true,classList:classes(),style:{setProperty(){}},setAttribute(){},append(){},addEventListener(){},replaceChildren(){},querySelector(){return {}},lastChild:{style:{setProperty(){}}},getBoundingClientRect(){return {left:0,top:0,right:90}},setPointerCapture(){},clientWidth:1194,clientHeight:896}}
const document={body:fake(),documentElement:fake(),querySelector:()=>({...fake(),getBoundingClientRect:()=>({left:920})}),querySelectorAll:()=>[],getElementById:id=>els[id]??=fake(),createElement:n=>n==='canvas'?createCanvas(1,1):fake(),addEventListener(){}}
for(const id of ['skyDemo','roseDemo','guide','art','typePreview','previewLayer0','previewLayer1','previewLayer2','previewLayer3','previewLayer4','previewLayer5','areaCanvas','cutPad']){
 const c=els[id]=createCanvas(1,1);c.style={};c.isConnected=true;c.setPointerCapture=()=>{};c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height})
}
const queue=[]
const env={assert,queue,document,Image,Path2D,loadImage,memory,indexedDB,IDBKeyRange:memory,innerWidth:1194,getComputedStyle:()=>({display:'none'}),matchMedia:()=>({matches:true}),window:fake(),requestAnimationFrame:cb=>queue.push(cb),navigator:{},confirm:()=>true}
async function exercise(){
 await start()
 const pointAt=(x,y,id=1,kind='touch')=>({clientX:x*scale+tx,clientY:y*scale+ty,pointerId:id,button:0,pointerType:kind,pressure:.6,preventDefault(){}})
 const frame=()=>queue.splice(0).forEach(cb=>cb(performance.now()))
 const snap=()=>art.getContext('2d').getImageData(0,0,paint.w,paint.h).data
 const equal=(a,b)=>assert(Buffer.from(a).equals(Buffer.from(b)))
 const alpha=(x,y)=>paint.rgb[4*(y*paint.w+x)+3]
 selectTool(5);activeNib='felt';settings[5][0]=88
 stage.onpointerdown(pointAt(30,680,1,'pen'))
 const e=pointAt(800,680,1,'pen')
 e.getCoalescedEvents=()=>[160,320,480,640,800].map(x=>pointAt(x,680,1,'pen'))
 stage.onpointermove(e);frame()
 assert.equal(down.list.length,5)
 stage.onpointerup(pointAt(1990,680,1,'pen'));frame()
 assert(alpha(1450,680)>0)
 const original=snap()
 selectTool(4);sizeLimits.tool4=800;settings[4][0]=800
 stage.onpointerdown(pointAt(550,680));stage.onpointermove(pointAt(590,680));frame()
 assert(!alpha(1020,680))
 stage.onpointermove(pointAt(610,680));frame()
 assert(!alpha(1045,680),'should react before 202px')
 stage.onpointermove(pointAt(640,680));stage.onpointerdown(pointAt(700,320,2))
 stage.onpointerup(pointAt(640,680));stage.onpointerup(pointAt(700,320,2));frame()
 equal(snap(),original);assert.equal(historyList.length,1)
 stage.onpointerdown(pointAt(550,680));stage.onpointermove(pointAt(580,680))
 stage.onpointercancel(pointAt(580,680));frame()
 equal(snap(),original);assert.equal(historyList.length,1)
 console.log('PASS coalesced pen samples, responsive 800px erase, pinch rollback, pointer cancel, pending frame dropped')
 stage.onpointerdown(pointAt(510,680))
 for(let i=1;i<=25;i++){
  stage.onpointermove(pointAt(510+10*i,680))
  if(i%3===0)frame()
 }
 stage.onpointerup(pointAt(1080,680));frame()
 assert(!alpha(1512,680));assert(alpha(1560,680)>0)
 const after=snap()
 paint.light();equal(after,snap())
 $('undo').onclick();equal(snap(),original)
 $('redo').onclick();equal(snap(),after)
 await Journal.flush();await start()
 equal(snap(),after)
 assert.equal(historyList.length,2)
 // Redraw into a hole, then erase again at the same position. Replaying
 // must not infer an already empty area across the intervening ink.
 selectTool(5);stage.onpointerdown(pointAt(1080,680));stage.onpointerup(pointAt(1080,680))
 assert(alpha(1080,680)>0)
 selectTool(4);settings[4][0]=800
 stage.onpointerdown(pointAt(1080,680));stage.onpointerup(pointAt(1080,680))
 assert(!alpha(1080,680))
 const final=snap();replay();equal(final,snap())
 console.log('PASS eraser release point, grouped undo and redo, cold restart, tap and intervening ink during replay')
}
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
