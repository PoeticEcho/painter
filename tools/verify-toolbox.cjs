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
function fake(){return {querySelectorAll:()=>[],isConnected:true,classList:classes(),style:{setProperty(){}},setAttribute(){},append(){},addEventListener(){},replaceChildren(){},querySelector(){return {}},lastChild:{style:{setProperty(){}}},getBoundingClientRect(){return {left:0,top:0,right:90}},setPointerCapture(){},clientWidth:1194,clientHeight:280}}
const document={body:fake(),documentElement:fake(),querySelector:()=>({...fake(),getBoundingClientRect:()=>({left:920})}),querySelectorAll:()=>[],getElementById:id=>els[id]??=fake(),createElement:n=>n==='canvas'?createCanvas(1,1):fake(),addEventListener(){}}
for(const id of ['skyDemo','roseDemo','guide','art','typePreview','previewLayer0','previewLayer1','previewLayer2','previewLayer3','previewLayer4','previewLayer5','areaCanvas','cutPad']){
 const c=els[id]=createCanvas(1,1);c.style={};c.isConnected=true;c.setPointerCapture=()=>{};c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height})
}
const env={assert,document,Image,Path2D,loadImage,memory,indexedDB,IDBKeyRange:memory,innerWidth:1194,getComputedStyle:()=>({display:'none'}),matchMedia:()=>({matches:true}),window:fake(),requestAnimationFrame:()=>{},navigator:{},confirm:()=>true}
async function exercise(){
 dialog.showModal=()=>dialog.open=true;dialog.close=()=>dialog.open=false
 await start()
 const click=id=>$(id).onclick(),html=()=>$('content').innerHTML
 const route=(id,child)=>{
  click('play')
  assert.equal($('heading').textContent,'도구함')
  assert(html().includes('id="'+id+'"'),id)
  click(id)
  if(child)assert(html().includes('id="'+child+'"'),id+' > '+child)
 }
 const hub=()=>Toolbox.entries().flatMap(g=>g[1])
 for(const [id,label,,action] of hub()){assert(label);assert.equal(typeof action,'function',id)}
 assert.equal(new Set(hub().map(a=>a[0])).size,hub().length)
 click('play')
 assert(!html().includes('id="gridNow"'))
 $('soundLevel').oninput({target:{value:28}});assert.equal(fx.level,28)
 click('soundToggle');assert(!fx.enabled)
 click('soundToggle');assert.equal(fx.level,28);assert(fx.enabled)
 click('soundsNow')
 assert(!$('backHub').hidden)
 assert.equal((html().match(/id="gain-/g)||[]).length,25)
 for(const id of Object.keys(StudioAudio.materials)){
  assert(html().includes('id="listen-'+id+'"'))
  $('gain-'+id).oninput({target:{value:0}})
  assert.equal(fx.volume(id),0)
 }
 click('resetSounds');assert.equal(fx.volume('pencil'),52)
 click('backHub');assert.equal($('heading').textContent,'도구함')
 console.log('PASS one-tap toolbox, master, mute, 25 independent levels and reset within three actions')
 route('stampNow','stickerGrid')
 assert.equal(( $('stickerGrid').innerHTML.match(/id="stamp-/g)||[]).length,24)
 click('stamp-frog');assert.equal(magic,'stamp:frog')
 route('mirrorNow');assert.equal(magic,'mirror')
 route('normalPen');assert.equal(magic,'')
 route('wonderNow','magic-mandala')
 route('skyNow','openSky');route('roseNow','keepRose')
 route('pagesNow','page-lotus')
 route('drawShapes','solid')
 route('saveNow','saveFile')
 route('installNow','backStorage')
 route('renameNow','rename')
 route('toolSettings');assert(!dialog.open);assert.equal(panelTab,'settings')
 click('impactTab');click('tool3');assert.equal(tool,3);assert.equal(panelTab,'settings')
 click('writeTab')
 const old=doc;doc={...doc,manual:false,mode:'photo'}
 assert(hub().some(([k])=>k==='gridNow')&&hub().some(([k])=>k==='cutNow'))
 doc=old
 console.log('PASS tool routes, 24 stamps without a category step, magic, templates, save, installation, rename and photo-only entries')
}
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
