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
 const blank=ink(180,122)
 click('open');assert(html().includes('id="blank"'));click('close')
 click('wonderTool');click('magic-mandala')
 assert(html().indexOf('id="keepRose"')<html().indexOf('id="roseDemo"'))
 assert(html().includes('그리기 시작'))
 click('count12');click('lineStyle1');click('guideRose');click('keepRose')
 setColor('#33acb1');settings[5][0]=21;updateSize()
 assert(!$('roseGear').hidden);assert.equal($('gearCount').textContent,'12')
 assert($('roseGear').title.includes('24갈래'))
 trace(180,122,290,145)
 const first=doc.uid,inked=ink(180,122),shape=[paint.w,paint.h],prior={...doc.rosette}
 assert.notEqual(inked,blank)
 click('open');assert(html().includes('id="sameMini"'));click('cancelMini')
 assert.equal(doc.uid,first);assert.equal(ink(180,122),inked)
 click('open');click('otherMini')
 assert(!html().includes('id="sameMini"')&&html().includes('id="blank"'))
 click('close');assert.equal(doc.uid,first)
 click('open');await click('sameMini')
 assert.notEqual(doc.uid,first);assert.equal(magic,'mandala')
 assert.equal(historyList.length,0);assert.equal(future.length,0)
 assert.equal(ink(180,122),blank);assert.deepEqual([paint.w,paint.h],shape)
 assert.equal(settings[5][0],21);assert.equal(color,'#33acb1')
 assert.deepEqual(doc.rosette,prior)
 assert.equal((await Journal.open(first)).actions.length,1)
 await start()
 assert.equal(magic,'mandala');assert.deepEqual(doc.rosette,prior)
 assert.equal($('gearCount').textContent,'12');assert(!$('roseGear').hidden)
 console.log('PASS top Start, 12 badge, normal New, back, other, same settings, pen width, colour, archive and restart')
 const blankAtReset=ink(210,130)
 trace(210,130,290,165)
 const old=doc.uid,oldPixel=ink(210,130)
 assert.notEqual(oldPixel,blankAtReset)
 const reset=()=>{
  click('roseGear');click('graphspin');click('count5');click('lineStyle0');click('keepRose')
  assert(html().includes('모두 지워져요'));assert.equal(doc.uid,old)
 }
 reset();click('backRose');assert($('roseHelp').textContent.includes('5갈래'));click('keepRose');click('cancelRose')
 assert.equal(ink(210,130),oldPixel);assert.deepEqual(doc.rosette,prior)
 await Journal.flush();memory.fail=true
 reset();const failed=click('confirmRose')
 await new Promise(resolve=>setTimeout(resolve,0))
 assert.equal(doc.uid,old);assert.equal(ink(210,130),oldPixel)
 assert(html().includes('id="leave"'));click('stay');await failed
 reset();await click('confirmRose')
 assert.equal(magic,'mandala');assert.equal(doc.rosette.type,'spin');assert.equal(doc.rosette.count,5)
 assert.equal($('gearCount').textContent,'5');assert.notEqual(doc.uid,old)
 assert.equal(historyList.length,0);assert.equal(ink(210,130),blankAtReset)
 const restored=await Journal.open(old)
 assert.deepEqual(restored.doc.rosette,prior);assert.equal(restored.actions.length,1)
 await install(restored.doc,restored.actions);restoreDesk(restored.desk)
 assert.equal(ink(210,130),oldPixel)
 console.log('PASS reset warning, draft back, cancel, disk failure, archive before reset, restore old artwork')
 for(const [kind,label] of [['cross','4'],['tiles','3×3']]){
  click('wonderTool');click('magic-mandala');click('graph'+kind);click('keepRose')
  assert.equal($('gearCount').textContent,label)
 }
 selectTool(4);assert($('roseGear').hidden)
 click('wonderTool');click('magic-starshower');click('glow2');{const open=click('openSky');click('keepCurrent');await open}
 assert.equal(magic,'starshower')
 doc.starSky.density=17;doc.starSky.cycle=1010;settings[5][0]=29
 trace(80,155,240,155)
 const sky=doc.uid,stars=ink(130,155)
 assert.notEqual(stars,'0,0,0,255')
 click('open');assert(html().includes('스타샤워 계속하기'));await click('sameMini')
 assert.equal(historyList.length,0);assert.equal(doc.paper,'#000000');assert.equal(ink(130,155),'0,0,0,255')
 assert.equal(magic,'starshower');assert.deepEqual(doc.starSky,{style:2,density:17,cycle:1010})
 assert.equal(settings[5][0],29);assert.notEqual(doc.uid,sky)
 assert.equal((await Journal.open(sky)).actions.length,1)
 await start()
 assert.equal(magic,'starshower');assert.equal(doc.paper,'#000000');assert.equal(doc.starSky.density,17)
 click('open');click('otherMini');click('blank');$('aspect').value='4/3';$('paperInk').value='#fffaf0'
 {const open=click('createBlank');click('keepCurrent');await open}
 assert.equal(magic,'');assert($('roseGear').hidden);assert(!doc.starSky&&!doc.rosette)
 click('open');assert(!html().includes('id="sameMini"'))
 console.log('PASS cross, tiles, gear hidden outside mode, starry black paper, style, density, cycle, size, restart, ordinary paper')
}
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
