'use strict'
// Node only. Exercise the same controls and document validator used by the app.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
let root=path.resolve(__dirname,'..')
if(!fs.existsSync(path.join(root,'paint.js')))root=path.join(root,'dist')
const els={},el=()=>({style:{setProperty(){}},setAttribute(){}})
const $=id=>els[id]??=el()
const ctx={$,on:(id,fn)=>$(id).onclick=fn,icon:()=>'',modal(){},dialog:{close(){}},save(){},hint(){},updateSize(){},
 tool:5,magic:'',down:null,sizeDrag:null,settings:Array.from({length:7},()=>[14]),specials:{mirror:'거울 펜'},
 changeSize:n=>ctx.settings[ctx.tool][0]=n,configs:Array.from({length:7},(_,i)=>Array(i<4?4:3))}
const src=['paint','pens','project'].map(k=>fs.readFileSync(path.join(root,k+'.js'),'utf8')).join('\n;\n')
const {sizeLimit,minWidth,maxWidth,sizeSteps,sizeFraction,sizeFromFraction,editSize,checkProject,nibs}=vm.runInNewContext(src+';({sizeLimit,minWidth,maxWidth,sizeSteps,sizeFraction,sizeFromFraction,editSize,checkProject,nibs})',ctx)
for(let i=0;i<6;i++){
 const min=minWidth(i)
 for(const cap of sizeSteps.filter(v=>v<=maxWidth(i))){
  let last=-1
  for(let n=min;n<=cap;n++){
   const position=sizeFraction(n,min,cap)
   assert(position>last&&position<=1);last=position
   assert.equal(sizeFromFraction(position,min,cap),n)
  }
  assert.equal(sizeFromFraction(-1,min,cap),min)
  assert.equal(sizeFromFraction(2,min,cap),cap)
 }
}
assert.equal(sizeLimit(),480)
editSize()
$('cap800').onclick()
$('widthNumber').value='820';$('widthNumber').oninput()
$('oneLess').onclick();$('useSize').onclick()
assert.equal(ctx.settings[5][0],799)
assert.equal(sizeLimit(),800)
ctx.magic='stamp:star';assert.equal(sizeLimit(),480)
editSize();$('cap120').onclick();$('useSize').onclick();assert.equal(ctx.settings[5][0],120)
ctx.magic='stamp:heart';assert.equal(sizeLimit(),120)
ctx.magic='mirror';assert.equal(sizeLimit(),480)
ctx.magic='';assert.equal(sizeLimit(),800)
ctx.tool=0;assert.equal(sizeLimit(),280);editSize();$('cap480').onclick();$('useSize').onclick();assert.equal(sizeLimit(),480)
const piece={format:'Impasto',version:3,doc:{title:'크기 검사',paper:'#ffffff',mode:'photo',src:'frog.webp',cols:60},
 desk:{activeNib:'pencil',tool:5,lastImpact:0,family:'draw',color:'#333333',future:[],
  sizeLimits:{'nib-pencil':800,tool0:480,tool4:800},nibSizes:Object.fromEntries(Object.keys(nibs).map(k=>[k,k==='pencil'?800:18])),
  settings:ctx.configs.map((a,i)=>[i===6?0:i===0?480:i>=4?800:20,...Array(a.length-1).fill(0)])},
 actions:[0,4,5].map((tool,i)=>[{tool,x:50,y:50,r:[624,440,400][i],a:0,power:1,seed:1,cols:60,vis:0,splash:0,color:null}])}
assert.equal(checkProject(piece),piece)
for(const edit of [p=>p.desk.sizeLimits.tool0=800,p=>p.desk.sizeLimits.tool0=200,
 p=>p.desk.sizeLimits.unknown=120,p=>p.desk.settings[5][0]=801,p=>p.desk.nibSizes.pencil=801,
 p=>p.version=2,p=>p.actions[0][0].r=625,p=>p.actions[2][0].r=401]){
 const copy=structuredClone(piece);edit(copy);assert.throws(()=>checkProject(copy))
}
// Historical marks survive a later range reduction.
piece.desk.sizeLimits['nib-pencil']=120
piece.desk.nibSizes.pencil=piece.desk.settings[5][0]=9
assert.equal(checkProject(piece),piece)
console.log('PASS all slider positions, cap and numeric controls, independent limits, v3 history and rejection of invalid widths')
