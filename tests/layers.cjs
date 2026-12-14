// Run with node tests/layers.cjs from the repository or the GitHub source export.
'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
let root=path.resolve(__dirname,'..')
if(!fs.existsSync(path.join(root,'paint.js')))root=path.join(root,'dist')
const globals={atob,on(){},$:()=>({append(){}}),configs:Array.from({length:7},(_,i)=>Array(i<4?4:3))}
const js=['paint','pens','kids','stickers','wonder','studio','project'].map(k=>fs.readFileSync(path.join(root,k+'.js'),'utf8')).join('\n;\n')
const {Paint,checkProject,stampGroups,motifs,specials,playbackBuffer}=vm.runInNewContext(js+';({Paint,checkProject,stampGroups,motifs,specials,playbackBuffer})',globals)
const keys=stampGroups.flatMap(([,ids])=>ids)
assert.equal(keys.length,24);assert.equal(new Set(keys).size,24)
assert(keys.every(id=>Object.hasOwn(motifs,id)))
assert.equal(Object.keys(specials).length,11)
const file=JSON.parse(fs.readFileSync(path.join(root,'assets/starlight.json'),'utf8'))
checkProject(file)
assert.equal(file.version,2)
assert.equal(file.actions.length,174)
for(const modify of [f=>f.doc.layers.active=2,f=>f.doc.layers.locked[1]=1,f=>f.doc.layers.opacity=200,f=>f.desk.toys.kind='noSuchTool',f=>f.actions[0][0].layer=2,f=>f.actions[0][0].design=true]){
 const bad=structuredClone(file);modify(bad);assert.throws(()=>checkProject(bad))
}
const result={}
const view={getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:img=>result.pixels=img.data})}
const paint=new Paint(view,100,100,new Uint8ClampedArray(40000))
paint.layers={show:[true,true],opacity:100}
paint.underpaint('paper','#ffffff')
const get=(x=50,y=50)=>{paint.light();let k=(y*100+x)*4;return Array.from(result.pixels.slice(k,k+3))}
const mark={x:50,y:50,color:[255,0,0],tool:5,r:12}
const lower={...mark,layer:0},upper={...mark,layer:1,color:[0,0,255]}
paint.impact(lower)
assert(!paint.overlay);assert.deepEqual(get(),lower.color)
paint.impact(upper);assert.deepEqual(get(),upper.color)
paint.layers.show[1]=false;assert.deepEqual(get(),lower.color)
paint.layers.show[1]=true;paint.layers.opacity=50;assert.deepEqual(get(),[128,0,128])
paint.layers.opacity=100;paint.impact({...upper,tool:4,r:18});assert.deepEqual(get(),lower.color)
paint.impact({...upper,tool:6,color:[0,0,0]});assert.deepEqual(get(),[0,0,0]);assert.deepEqual(get(10,10),[0,0,0])
paint.impact({...upper,clear:true});assert.deepEqual(get(),lower.color)
paint.layers.show[0]=false;assert(get()[1]>220);paint.layers.show[0]=true
paint.impact({...upper,nib:'highlight',begin:true});assert.deepEqual(get(),[159,0,96])
const player=playbackBuffer(paint,view)
player.impact(lower);player.impact({...upper,nib:'highlight',begin:true})
assert.deepEqual(paint.overlay.rgb,player.overlay.rgb)
player.resetAll();assert(player.overlay.rgb.every(n=>!n));assert.deepEqual(get(),[159,0,96])
paint.resetAll()
const ribbon={...upper,ribbon:true,begin:true,from:{x:10,y:50}}
paint.impact(ribbon);paint.impact({...ribbon,begin:false,x:90,from:{x:50,y:50}})
assert.deepEqual(get(42),get(50));assert.deepEqual(get(50),get(61))
console.log('PASS 24 stamps, 11 pens, v2 sample, validation, isolated layers, eraser, bucket, opacity, ribbon joins, playback')
