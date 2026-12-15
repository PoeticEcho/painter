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
async function exercise(){
 await start()
 const blank=blankSheet()
 await install({...blank,paper:'#fffaf0',title:'정원의 아침'})
 const random=rng(318)
 const recipe=(q,mode,amt,load,title)=>Pigment.recipe(q,mode,amt,load,mode==='water',title)
 const leaf=recipe([12,0,0,4,0,0,0,0],'water',16,70,'풀잎 바탕')
 const vein=recipe(leaf.pigmentsQ4,'gel',8,90,'풀잎 결')
 const sky=recipe([0,0,0,4,12,0,5,0],'water',50,62,'아침 하늘')
 const jade=recipe([3,0,0,3,0,8,0,0],'water',9,76,'비취')
 const melon=recipe([20,0,0,0,0,3,0,0],'water',8,81,'새 잎')
 const lime=recipe([24,0,0,0,0,1,18,0],'fluid',4,86,'봄빛')
 const peach=recipe([7,15,0,0,0,0,6,0],'gel',12,86,'살구')
 const pollen=recipe([17,3,0,0,0,0,2,0],'gel',10,92,'꽃가루')
 const red=recipe([0,16,6,0,0,0,0,0],'water',12,90,'꽃잎')
 function draw(v,path){
  const seq=[],c=Pigment.rgb(v.pigmentsQ4)
  let from
  for(const [x,y,r] of path){
   const p={x,y,r,a:0,seed:Math.floor(random()*1e6),tool:5,power:.7,color:c,layer:0,nib:'water',cols:60,begin:!from,from:from?{x:from.x,y:from.y}:{x,y},recipe:v,splash:0,vis:.6}
   if(from)p.r0=from.r
   seq.push(p);paint.impact(p);from=p
  }
  historyList.push(seq)
 }
 const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
 const dot=(v,x,y,r)=>draw(v,[[x,y,r]])
 function sprig(x,y,X,Y,w,base,detail,curve=50){
  const dx=X-x,dy=Y-y,len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len
  function pos(t,d,r){const a=d+curve*Math.sin(t*Math.PI);return [x+dx*t+nx*a,y+dy*t+ny*a,r]}
  draw(base,steps(34,t=>pos(t,0,1+w*Math.sin(Math.PI*t)**.92*(1.15-.38*t))))
  for(const side of [-1,1]){
   draw(side>0?base:leaf,steps(30,t=>pos(t,w*.41*side*Math.sin(t*Math.PI),.8+w*.48*Math.sin(Math.PI*t))))
   for(let j=1;j<=6;j++){
    const p=.10+j*.105
    draw(detail,steps(8,t=>pos(p+.18*t,side*w*.8*Math.sin(t*Math.PI*.48)*Math.sin((p+.18*t)*Math.PI),.6+3*(1-t))))
   }
  }
  draw(detail,steps(34,t=>pos(t,0,.8+6*(1-t))))
 }
 function blossom(x,y,n,s){
  for(let j=0;j<n;j++){
   const a=j/n*tau+.13+random()*.14,R=s*(.75+.24*random())
   for(const [v,w] of [[red,1],[peach,.68]]){
    draw(v,steps(12,t=>[x+Math.cos(a+.15*t)*t*R*w,y+Math.sin(a+.15*t)*t*R*w,1+(.28*Math.sin(t*2.6)+.07)*R*w]))
   }
  }
  dot(pollen,x,y,.24*s)
  for(let i=0;i<24;i++){
   const a=random()*tau,d=random()*s*.27
   dot(i%3?lime:vein,x+Math.cos(a)*d,y+Math.sin(a)*d,2+random()*4)
  }
 }
 dot(sky,1000,762,355);dot(sky,1250,650,330);dot(sky,788,910,321)
 for(let i=0;i<53;i++){
  const a=random()*tau,d=random()*160+580
  dot(i%2?melon:sky,1010+Math.cos(a)*d,772+Math.sin(a)*d*.75,2+random()**4*27)
 }
 draw(vein,steps(40,t=>[670+690*t-100*Math.sin(Math.PI*t),1350-1065*t,12-8*t]))
 sprig(797,1045,356,507,138,leaf,vein,-85)
 sprig(771,1165,1562,1052,168,jade,lime,-74)
 sprig(913,788,768,205,132,melon,vein,-52)
 sprig(1000,669,1701,503,150,leaf,vein,-61)
 sprig(1100,560,1112,137,65,jade,lime,-25)
 draw(vein,steps(27,t=>[806+671*t,1039-170*t-78*Math.sin(t*3),7-4*t]))
 blossom(1440,820,7,153);blossom(1294,360,8,176)
 doc.initial=false
 activeNib='water';settings[5][0]=56;selectTool(5);setColor(Pigment.css(leaf.pigmentsQ4));loadedPaint=leaf
 const obj=projectData('정원의 아침')
 const out=await StudioFiles.encode(obj)
 const readback=await StudioFiles.decode(out)
 const before=paint.rgb.slice()
 await install(readback.doc,readback.actions);restoreDesk(readback.desk)
 assert.deepEqual(before,paint.rgb);paint.light()
 emit(Buffer.from(await out.arrayBuffer()),art.toBuffer('image/png'))
 console.log('PASS leaf study replay',historyList.length,'strokes')
}
env.emit=(b,png)=>{fs.writeFileSync('examples/Morning-Garden.impasto',b);fs.writeFileSync('examples/Morning-Garden.png',png)}

const run=new Function(...Object.keys(env),scripts.join('\n;\n')+'\n;return ('+exercise.toString()+')()')
setTimeout(()=>{console.error('Verification stalled');process.exit(1)},120000)
run(...Object.values(env)).then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
