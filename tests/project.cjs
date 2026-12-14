'use strict'
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
let base=path.join(__dirname,'..')
if(!fs.existsSync(path.join(base,'project.js')))base=path.join(base,'dist')
const src=['paint','pens','project'].map(f=>fs.readFileSync(path.join(base,f+'.js'),'utf8')).join('\n;\n')
const ctx={on:()=>{},$:()=>({}),configs:Array.from({length:7},(_,i)=>Array(i<4?4:3))}
const {Paint,nibs,checkProject}=vm.runInNewContext(src+';({Paint,nibs,checkProject})',ctx)
const line={tool:5,x:86,y:40,r:10,from:{x:20,y:40},color:[30,64,109],power:.6,begin:true,a:0,seed:2,vis:0,splash:0,cols:60}
const variations=new Set()
for(const nib of Object.keys(nibs)){
 const paint=new Paint({getContext(){}},100,100,new Uint8ClampedArray(40000))
 paint.rgb.fill(255);paint.impact({...line,nib})
 const first=paint.rgb.slice()
 variations.add(first.join(','))
 if(nib==='highlight'){
  paint.impact({...line,nib,begin:false})
  assert.deepEqual(first,paint.rgb)
  paint.impact({...line,nib})
  assert.notDeepEqual(first,paint.rgb)
 }
 paint.rgb.fill(255);paint.impact({...line,nib});assert.deepEqual(first,paint.rgb)
}
assert.equal(variations.size,5)
const valid={format:'Impasto',version:1,doc:{title:'검사',src:'frog.webp',paper:'#ffcb34',cols:60,mode:'photo'},
 actions:[[{...line,nib:'pencil'}]],desk:{activeNib:'pencil',family:'draw',tool:5,lastImpact:0,color:'#ff8811',future:[],
 settings:ctx.configs.map((s,i)=>[i===6?0:15,...Array(s.length-1).fill(0)]),
 nibSizes:Object.fromEntries(Object.keys(nibs).map(id=>[id,15]))}}
assert.equal(checkProject(valid),valid)
for(const edit of [o=>o.version=4,o=>o.doc.src='https://example.com/image.png',o=>o.actions[0][0].r=1e6,o=>o.desk.activeNib='unknown',o=>o.doc.signature={lines:[[]]},o=>o.desk.future=[[]]]){
 const data=structuredClone(valid);edit(data);assert.throws(()=>checkProject(data))
}
console.log('PASS distinct nib textures, deterministic replay, highlighter overlap, project and malformed file checks')
