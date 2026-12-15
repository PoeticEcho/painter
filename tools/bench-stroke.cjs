'use strict'
// Optional end-to-end test. Requires @napi-rs/canvas, never shipped to the browser.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const base=process.argv[2]?path.resolve(process.argv[2]):fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
const read=file=>fs.readFileSync(path.join(base,file),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([a-z0-9.-]+)"><\/script>/g),m=>read(m[1]))
const memory=require('../tests/memory-db.cjs')()
const indexedDB={open(){const q={result:memory};queueMicrotask(()=>q.onsuccess());return q}}
const {createCanvas,Image,Path2D,loadImage}=require('@napi-rs/canvas')
const els={},classes=()=>({toggle(){},add(){},remove(){},contains(){return false}})
function fake(){return {isConnected:true,classList:classes(),style:{setProperty(){}},setAttribute(){},append(){},addEventListener(){},replaceChildren(){},querySelector(){return {}},lastChild:{style:{setProperty(){}}},getBoundingClientRect(){return {left:0,top:0,right:90}},setPointerCapture(){},clientWidth:1366,clientHeight:1024}}
const document={body:fake(),documentElement:fake(),querySelector:()=>({...fake(),getBoundingClientRect:()=>({left:920})}),querySelectorAll:()=>[],getElementById:id=>els[id]??=fake(),createElement:n=>n==='canvas'?createCanvas(1,1):fake(),addEventListener(){}}
for(const id of ['skyDemo','roseDemo','guide','art','typePreview','previewLayer0','previewLayer1','previewLayer2','previewLayer3','previewLayer4','previewLayer5','areaCanvas','cutPad']){
 const c=els[id]=createCanvas(1,1);c.style={};c.isConnected=true;c.setPointerCapture=()=>{};c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height})
}
const callbacks=[]
const env={assert,callbacks,document,Image,Path2D,loadImage,memory,indexedDB,IDBKeyRange:memory,innerWidth:1194,getComputedStyle:()=>({display:'none'}),matchMedia:()=>({matches:true}),window:fake(),requestAnimationFrame:cb=>callbacks.push(cb),navigator:{},confirm:()=>true}
// Each synthetic frame delivers two samples. Times are CPU work, not Safari FPS.
async function exercise(){
 await start()
 const frame=()=>callbacks.splice(0).forEach(cb=>cb(performance.now()))
 const event=i=>({pointerId:1,button:0,pointerType:'touch',preventDefault(){},clientX:tx+(100+9.65*i)*scale,clientY:ty+(510+140*Math.sin(i*.058))*scale})
 const original=paint.present
 let pixels=0
 paint.present=function(img,x,y){pixels+=img.width*img.height;return original.call(this,img,x,y)}
 console.log(paint.w,paint.h)
 for(const [id,size,layer] of [[4,480,0],[4,800,0],[4,800,1],[5,26,1]]){
  selectTool(id);settings[id][0]=size;doc.layers.active=layer
  const surface=paint.surface(layer)
  const times=[]
  for(let n=0;n<6;n++){
   surface.rgb.fill(200);surface.ink.fill(1);surface.z.fill(0)
   paint.light();pixels=0
   const costs=[]
   stage.onpointerdown(event(0))
   for(let i=1;i<=120;i+=2){
    const t=performance.now()
    stage.onpointermove(event(i));stage.onpointermove(event(i+1))
    if(i===119)stage.onpointerup(event(120))
    frame();costs.push(performance.now()-t)
   }
   if(n)times.push([costs.reduce((a,b)=>a+b),Math.max(...costs),costs.filter(t=>t>16.67).length,pixels,historyList.at(-1).length,costs.slice().sort((a,b)=>a-b)[56],costs.filter(t=>t>50).length])
   await Journal.flush()
  }
  const med=times[0].map((_,i)=>+times.map(v=>v[i]).sort((a,b)=>a-b)[2].toFixed(2))
  console.log(JSON.stringify({id,size,layer,medianTotalMs:med[0],medianWorstFrameMs:med[1],overBudget:med[2],pixels:med[3],marks:med[4],p95Ms:med[5],over50ms:med[6]}))
 }
}
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
