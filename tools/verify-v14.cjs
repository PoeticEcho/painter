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
 assert.equal(paint.w,2048)
 const prior=projectData('이전 작품')
 delete prior.desk.toys.sizes.starshower;delete prior.desk.toys.sizes.mandala
 checkProject(prior)
 trace(100,100,235,180)
 assert.equal(historyList.length,1)
 const old=doc.uid
 click('wonderTool');click('magic-starshower');click('glow2');{const open=click('openSky');click('keepCurrent');await open}
 assert.equal(magic,'starshower')
 assert.equal(doc.starSky.style,2);assert.equal(doc.paper,'#000000')
 assert.deepEqual(extract(art,10,10),[0,0,0,255])
 assert((await Journal.tiles()).some(item=>item.uid===old))
 trace(100,110,700,110)
 assert.equal(historyList.length,1);assert(historyList[0].length>3)
 assert.notDeepEqual(extract(art,145,110),extract(art,420,110))
 const shot=()=>art.toBuffer('image/png')
 const saved=shot()
 click('undo');assert.deepEqual(extract(art,145,110),[0,0,0,255])
 click('redo');assert(saved.equals(shot()))
 click('wonderTool');click('magic-starshower');click('glow1');await click('openSky')
 assert.equal(doc.starSky.style,1);assert(saved.equals(shot()))
 await Journal.flush();await start()
 assert.equal(magic,'starshower');assert(saved.equals(shot()))
 const obj=await StudioFiles.decode(await StudioFiles.encode(projectData('별')))
 assert.equal(obj.version,8)
 for(const mutate of [o=>o.doc.starSky.cycle=0,o=>o.actions[0][0].prism[0]=-1,o=>o.actions[0][0].prism[2]=9]){
  const a=structuredClone(obj);mutate(a);assert.throws(()=>checkProject(a))
 }
 console.log('PASS previous file, archive, black paper, spectrum, texture switch, undo, redo, saved pixels, invalid settings')
 click('wonderTool');click('magic-mandala');click('count6');click('colorRose')
 {const open=click('newRose');click('keepCurrent');await open}
 assert.equal(magic,'mandala');assert.equal(art.height,art.width)
 assert.equal(doc.rosette.count,6)
 trace(1110,502,1260,511)
 assert.equal(historyList[0].length,24)
 const blankCenter=extract(art,1024,1024)
 assert.deepEqual(blankCenter,[255,255,255,255])
 const rose=shot();click('undo');assert(!rose.equals(shot()));click('redo');assert(rose.equals(shot()))
 click('wonderTool');click('magic-mandala');click('graphspin');click('count4');click('lineStyle2')
 $('roseDemo').onpointerdown({clientX:216,clientY:324});click('guideRose');click('keepRose')
 assert.equal(doc.rosette.cx,.4);assert.equal(doc.rosette.cy,.6);assert.equal(doc.rosette.lines,false)
 trace(1100,390,1130,500)
 assert(historyList.at(-1).every(p=>p.from.x===p.x&&p.from.y===p.y))
 for(const [mode,n] of [['cross',8],['tiles',18]]){
  click('wonderTool');click('magic-mandala');click('graph'+mode);if(mode==='cross')click('homeRose');click('lineStyle0');click('keepRose')
  trace(240,340,290,375);assert.equal(historyList.at(-1).length,n)
 }
 const full=shot()
 const again=await StudioFiles.decode(await StudioFiles.encode(projectData('꽃')))
 await install(again.doc,again.actions);restoreDesk(again.desk)
 assert(full.equals(shot()));assert.equal(magic,'mandala')
 again.doc.rosette.count=500;assert.throws(()=>checkProject(again))
 click('wonderTool');click('magic-mandala');click('openPatterns')
 assert($('content').innerHTML.includes('page-lotus'));assert(!$('content').innerHTML.includes('page-dog'))
 console.log('PASS four symmetries, grouped undo, centre, dotted lines, guide excluded from pixels, project round trip, templates menu')
}
const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
