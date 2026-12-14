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
// Invoke the actual browser entry point with a non-responding or blocked DB.
const vm=require('node:vm')
async function boot(mode){
 let dom,request,lateClosed=false
 els.startup=fake()
 env.window.addEventListener=(ev,fn)=>{if(ev==='DOMContentLoaded')dom=fn}
 const context=vm.createContext({...env,console,clearTimeout,setTimeout:(f,ms)=>setTimeout(f,ms===5500?10:ms),TextEncoder,TextDecoder,URL,Blob,atob,btoa,crypto,performance,structuredClone,queueMicrotask,
 indexedDB:{open(){request={result:{close(){lateClosed=true}}}
 if(mode==='blocked')queueMicrotask(()=>request.onblocked())
 return request}}})
 for(const s of scripts)vm.runInContext(s,context)
 await dom()
 assert(els.startup.hidden)
 assert(vm.runInContext('!db&&unsaved&&paint.w===2048&&isPristine()',context))
 request.onsuccess()
 assert(lateClosed)
 assert(vm.runInContext('!db&&!save()',context))
 console.log('PASS DOMContentLoaded, '+mode+' database, manual drawing, autosave suspended, late open closed')
}
boot('blocked').then(()=>boot('timeout')).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
