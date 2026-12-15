'use strict'
// Execute the actual self-contained quiz with simulated controls and a native 2D canvas.
const fs=require('node:fs'),assert=require('node:assert/strict'),{createCanvas}=require('@napi-rs/canvas')
const source=fs.readFileSync(process.argv[2]||__dirname+'/../quiz/index.html','utf8')
const script=source.match(/<script>([\s\S]+)<\/script>/)[1]
const storage=new Map(),localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
const item=k=>JSON.parse(storage.get('impasto16-'+k))
let sent
function boot(){
 const nodes={}
 function parse(html){
  for(const [,type,id] of html.matchAll(/<(\w+)[^>]*?\sid="(pl-[^"]+)"/g)){
   const el=type==='canvas'?createCanvas(100,100):{set innerHTML(v){parse(v)},setPointerCapture(){},setAttribute(){},style:{},classList:{add(){},remove(){},toggle(){}}}
   if(type==='dialog'){el.showModal=()=>el.open=true;el.close=()=>el.open=false}
   el.getBoundingClientRect=()=>({left:0,top:0,right:100,bottom:100,width:100,height:100})
   nodes['#'+id]=el
  }
 }
 const listeners={},win={addEventListener(id,fn){listeners[id]=fn}},pending=new Map();let serial=0
 const root={append(){},querySelector:id=>nodes[id],set innerHTML(v){Object.keys(nodes).forEach(k=>delete nodes[k]);parse(v)}}
 const P=new Function('location','document','localStorage','window','navigator','matchMedia','cancelAnimationFrame','confirm','setTimeout','clearTimeout','requestAnimationFrame',script+';return Pigment')({protocol:'file:'},{querySelector:()=>root,createElement:()=>({style:{},remove(){},click(){sent=this.href}})},localStorage,win,{},()=>({matches:true}),()=>{},()=>true,(fn,ms)=>{pending.set(++serial,{fn,ms});return serial},id=>pending.delete(id),()=>1)
 const el=id=>nodes['#pl-'+id]
 return {P,el,listeners,tick(){const [id,t]=[...pending].find(([,v])=>v.ms===350||v.ms===135);pending.delete(id);t.fn()},click:id=>el(id).onclick({detail:0})}
}
async function run(){
 let {P,el,click,tick,listeners}=boot()
 click('day')
 const day=item('game').targets[0]
 click('hint')
 for(const [i,v] of day.entries())for(let n=0;n<v;n+=4)click('t'+i)
 assert.equal(el('match').textContent,'100.0%')
 click('clear')
 ;({P,el,click,tick,listeners}=boot())
 click('resume');click('best')
 assert.equal(el('match').textContent,'100.0%')
 assert.equal(item('stats').wins,1)
 click('toMix');click('gel');click('preset2')
 const v=item('draft')
 assert(v.medium.kind==='gel'&&v.pigmentsQ4.every((x,j)=>x===day[j]))
 await click('save');click('shelf')
 assert(item('shelf').length===1)
 click('open0');click('double')
 assert.equal(P.css(item('draft').pigmentsQ4),P.css(day))
 click('undo');click('clear')
 const tap=el('t0'),e={pointerId:1,clientX:2,clientY:4,button:0}
 tap.onpointerdown(e);tap.onpointerup(e)
 assert.equal(item('draft').pigmentsQ4[0],4)
 click('plus0');assert.equal(item('draft').pigmentsQ4[0],5)
 click('minus0');assert.equal(item('draft').pigmentsQ4[0],4)
 tap.onpointerdown(e);tick();tick()
 assert.equal(item('draft').pigmentsQ4[0],4)
 tap.onpointercancel(e)
 assert.equal(el('n0').textContent,1)
 tap.onpointerdown(e);tick();listeners.blur()
 assert.equal(item('draft').pigmentsQ4[0],4)
 tap.onpointerdown(e);tick();listeners.orientationchange()
 assert.equal(el('n0').textContent,1)
 tap.onpointerdown(e)
 for(let i=0;i<8;i++)tick()
 tap.onpointerup(e)
 assert.equal(item('draft').pigmentsQ4[0],36)
 click('undo');assert.equal(item('draft').pigmentsQ4[0],4)
 console.log('PASS long hold, 8-drop limit, one undo, rotation, blur and cancellation rollback')
 const pt=(x,y)=>({...e,clientX:x,clientY:y})
 tap.onpointerdown(e);tap.onpointermove(pt(20,30));tap.onpointermove(pt(80,70))
 tap.onpointerup(pt(80,70))
 const dragged=item('draft').pigmentsQ4[0]
 assert(dragged>8&&dragged<=36);click('undo')
 assert.equal(item('draft').pigmentsQ4[0],4)
 click('redo');assert.equal(item('draft').pigmentsQ4[0],dragged);click('undo')
 tap.onpointerdown(e);tap.onpointermove(pt(20,30));tap.onpointercancel(e)
 assert.equal(item('draft').pigmentsQ4[0],4)
 tap.onpointerdown(e);tap.onpointermove(pt(20,30));tap.onpointerup(pt(-1,-1))
 assert.equal(item('draft').pigmentsQ4[0],4)
 console.log('PASS direct squeeze grouped undo, redo, pointer cancel, outside release')
 click('export')
 const file=require('node:buffer').resolveObjectURL(sent)
 assert(P.valid(JSON.parse(await file.text())))
 click('clear')
 const load=file=>el('file').onchange({target:{files:[file]}})
 await load(file)
 assert.equal(item('draft').pigmentsQ4[0],4)
 const invalid=new Blob(['{"version":7}'])
 await load(invalid);assert.equal(item('draft').pigmentsQ4[0],4)
 URL.revokeObjectURL(sent)
 // Sample the live field in the actual independent app.
 click('clear');click('t0');click('t3');click('t2')
 const pick=(x,y,cancel=false)=>{
  const cv=el('pool'),event=pt(x,y)
  cv.onpointerdown(event)
  cv.onpointermove(event)
  if(cancel)cv.onpointercancel(event);else cv.onpointerup(event)
 }
 const colors=()=>item('draft').brush.pickup
 click('pick');pick(1,1);pick(29,65,true);pick(70,60)
 assert.equal(el('pickDone').disabled,false);assert.equal(el('flip').disabled,true);click('pickCancel')
 assert.equal(colors(),undefined)
 click('pick');pick(29,65);pick(70,60)
 assert(!el('pickDone').disabled)
 click('pickDone')
 const sampled=colors()
 assert.equal(sampled.length,2)
 assert.deepEqual(sampled[1],P.rgb(P.one(3)))
 assert(![0,2,3].some(i=>JSON.stringify(sampled[0])===JSON.stringify(P.rgb(P.one(i)))))
 click('undo');assert(!colors());click('redo');assert.deepEqual(colors(),sampled)
 click('repick');pick(29,65);pick(70,60);click('flip');click('pickDone')
 const reversed=sampled.slice().reverse()
 assert.deepEqual(colors(),reversed)
 click('gel');click('preset2')
 assert.deepEqual(colors(),reversed)
 click('split');assert(!item('draft').brush.split);click('split')
 click('repick');click('autoPair');assert(!colors());click('undo')
 assert.deepEqual(colors(),reversed)
 click('export')
 const dual=require('node:buffer').resolveObjectURL(sent)
 const record=JSON.parse(await dual.text());assert(P.valid(record))
 for(const bad of [[],null,[[1,2,3]],[[0,0,0],[0,0,256]],[[0,0,0],[0.5,1,2]],['#abc','#def']]){
  record.brush.pickup=bad;assert(!P.valid(record))
 }
 click('clear');await load(dual);assert.deepEqual(colors(),reversed)
 URL.revokeObjectURL(sent)
 console.log('PASS empty and cancelled samples, mixed pigment pick, flip, undo, presets, auto mode, file validation')
 click('home');click('l3');click('practice')
 click('t0');click('t3');click('t2')
 const before=item('game')
 click('pick');pick(29,65);pick(70,60);click('pickDone')
 assert.deepEqual(colors(),sampled)
 assert.deepEqual(item('game'),before)
 click('repick');pick(29,65);pick(70,60);click('pickDone')
 assert.deepEqual(colors(),sampled)
 console.log('PASS quiz pickup transfers the local pigment field and leaves score and progress intact')
 click('home');click('resume')
 assert.equal(item('game').level,3);click('reveal');click('next')
 assert.equal(item('stats').wins,1)
 const prior=item('shelf'),draftBefore=item('draft')
 click('shelf');click('del0');click('cancelDelete')
 assert.deepEqual(item('shelf'),prior)
 click('del0');await click('deletePaint')
 assert.deepEqual(item('shelf'),prior.slice(1));assert.deepEqual(item('draft'),draftBefore)
 console.log('PASS standalone shelf delete and cancel keep the draft')
 console.log('PASS independent quiz, daily restore, saved oil paint, tapping, quarter drops, recipe file round-trip, malformed file, practice reveal')
}
run().catch(e=>{console.error(e);process.exitCode=1})
