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
for(const id of ['penPad','skyDemo','roseDemo','guide','art','typePreview','previewLayer0','previewLayer1','previewLayer2','previewLayer3','previewLayer4','previewLayer5','areaCanvas','cutPad']){
 const c=els[id]=createCanvas(1,1);c.style={};c.isConnected=true;c.setPointerCapture=()=>{};c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height})
}
const queue=[]
const env={assert,queue,document,Image,Path2D,loadImage,memory,indexedDB,IDBKeyRange:memory,innerWidth:1194,getComputedStyle:()=>({display:'none'}),matchMedia:()=>({matches:true}),window:fake(),requestAnimationFrame:cb=>queue.push(cb),navigator:{},confirm:()=>true}
const store=new Map()
env.window.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
env.store=store
async function exercise(){
 dialog.showModal=()=>dialog.open=true;dialog.close=()=>dialog.open=false
 await start()
 const click=id=>$(id).onclick()
 const at=(x,y,pressure,kind='pen',id=1)=>({pointerId:id,button:0,pointerType:kind,pressure,
  clientX:x*scale+tx,clientY:y*scale+ty,preventDefault(){}})
 const snap=()=>Buffer.from(art.getContext('2d').getImageData(0,0,paint.w,paint.h).data)
 const drag=(y,kind='pen',values=[.06,.14,.96,.07])=>{
  stage.onpointerdown(at(80,y,values[0],kind))
  stage.onpointermove(at(240,y,values[1],kind))
  stage.onpointermove(at(520,y,values[2],kind))
  stage.onpointermove(at(760,y,values[3],kind))
  stage.onpointerup(at(890,y,0,kind))
  return historyList.at(-1)
 }
 const steady=g=>assert(g.every(p=>p.r===40&&(p.r0??40)===40&&p.power===.55))
 selectTool(5);settings[5][0]=80
 assert.equal(PenInput.mode,'auto')
 for(const [j,nib] of Object.keys(nibs).entries()){
  activeNib=nib
  const g=drag(90+j*115)
  assert.equal(!!g[0].sweep,['pencil','marker','water'].includes(nib))
  assert(g.length===4&&g[0].r0<g[0].r&&g[0].r<g[1].r&&g[1].r>g[2].r,nib)
  for(let i=1;i<g.length;i++)assert.equal(g[i-1].r,g[i].r0)
  assert.equal(g[3].r,g[2].r,'lift may not reuse peak pressure')
  assert(g.every(p=>p.r<=40&&p.r>0))
 }
 const measure=(x,y)=>{
  let n=0
  for(let j=y-43;j<=y+43;j++)if(paint.rgb[(j*paint.w+x)*4+3]>100)n++
  return n
 }
 const widths=[240,380,520,760].map(x=>measure(x,205))
 assert(widths[0]<widths[1]&&widths[1]<widths[2]&&widths[2]>widths[3])
 console.log('PASS all five brushes, tapered segment in rendered pixels, no final pressure spike',widths)
 const drawn=snap()
 click('undo');assert(!snap().equals(drawn))
 click('redo');assert(snap().equals(drawn))
 replay();assert(snap().equals(drawn))
 const copy=await StudioFiles.decode(await StudioFiles.encode(projectData('필압 시험')))
 assert.deepEqual(copy.actions,historyList)
 for(const value of [-2,0,'10',401,null,NaN]){
  const invalid=structuredClone(copy);invalid.actions[0][0].r0=value
  assert.throws(()=>checkProject(invalid))
 }
 await Journal.flush();await start();assert(snap().equals(drawn))
 console.log('PASS tapered stroke pixels after undo/redo and auto-save restart, portable file, invalid radius guard')
 settings[5][0]=80;activeNib='felt'
 steady(drag(700,'touch'));steady(drag(810,'mouse'))
 steady(drag(950,'pen',[.5,.5,.5,.5]))
 steady(drag(1060,'pen',[0,undefined,NaN,2]))
 click('play');click('handInput');click('close');steady(drag(1170))
 click('play');click('stylusOnly');click('close')
 const n=historyList.length
 drag(1280,'touch');assert.equal(historyList.length,n)
 const line=drag(1320);assert(line[0].r<line[1].r)
 click('unlockTouch');assert.equal(PenInput.mode,'auto')
 console.log('PASS touch pressure ignored, hand mode, mouse, default 0.5 or missing samples, pen-only lock, quick unlock')
 const old=snap(),count=historyList.length
 click('play');click('pressurePanel')
 const c=$('penPad')
 c.width=960;c.height=360
 c.onpointerdown(at(125,160,.06));c.onpointermove(at(225,160,.86));c.onpointerup(at(225,160,0))
 assert($('senseStatus').textContent.includes('필압 변화 감지'))
 click('padClear')
 c.onpointerdown(at(125,160,.06,'touch'));c.onpointermove(at(225,160,.86,'touch'));c.onpointerup(at(225,160,0,'touch'))
 assert.equal($('pressureRead').textContent,'고정 굵기')
 c.onpointerdown(at(125,160,.5));c.onpointermove(at(225,160,.5));c.onpointerup(at(225,160,0))
 assert($('senseStatus').textContent.includes('변화가 없어요'))
 assert.equal(historyList.length,count);assert(snap().equals(old))
 c.onpointerdown({...at(125,160,.2),tiltX:10,tiltY:-30,twist:340})
 c.onpointermove({...at(225,160,.7),tiltX:40,tiltY:18,twist:15})
 c.onpointerup(at(225,160,0))
 assert($('senseStatus').textContent.includes('축 회전 ')&&!$('senseStatus').textContent.includes('미감지'))
 click('sense-soft');assert.equal(store.get('impasto-pen-response-v1'),'soft');click('padDone')
 const soft=drag(1150)
 assert(soft[0].r>line[0].r)
 click('play');click('pressurePanel');click('sense-fixed');click('padDone');steady(drag(1160))
 click('play');click('pressurePanel');click('sense-normal');click('padDone')
 console.log('PASS isolated pressure pad, live input classification, constant pen feedback, three response presets')
 activate('rainbow',true)
 const rainbow=drag(1200,'touch')
 assert(rainbow[0].begin&&rainbow[0].spectrum===0&&rainbow.every(p=>p.sweep))
 const rgbs=snap();click('undo');click('redo');assert(snap().equals(rgbs))
 const decoded=await StudioFiles.decode(await StudioFiles.encode(projectData('무지개')))
 assert.deepEqual(decoded.actions.at(-1),rainbow)
 decoded.actions.at(-1)[0].spectrum=901
 assert.throws(()=>checkProject(decoded))
 console.log('PASS rainbow arc length, redo, file round trip, invalid phase rejection, live orientation reading')
 activate('mirror',true)
 const twins=drag(620)
 assert.equal(twins.length,8)
 assert.equal(twins[0].r,twins[1].r);assert(twins[0].r<twins[2].r)
 activate('',true)
 click('wonderTool');click('magic-mandala');click('count12');click('keepRose')
 const petals=drag(500)
 assert.equal(petals[0].r,petals[1].r)
 assert(petals.some(p=>p.r0<p.r)&&petals.some(p=>p.r0>p.r))
 checkProject(projectData('필압 만다라'))
 console.log('PASS matching pressure in mirrored and mandala branches')
}
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
