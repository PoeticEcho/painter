'use strict'
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..'),base=fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
const code=id=>fs.readFileSync(path.join(base,id+'.js'),'utf8')
const controls={},$=id=>controls[id]??={isConnected:true,style:{},classList:{toggle(){}},setAttribute(){}}
const previewBlobs=new Map(),sent=[],pending=[]
let counter=0,hold=false,confirmSend=true
const png=body=>new Blob([body,Uint8Array.of(0,0,0,0,73,69,78,68,174,66,96,130)],{type:'image/png'})
function canvas(w,h){
 let stamp=false
 return {width:w,height:h,getContext:()=>({translate(){},arc(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},drawImage(src){if(src!==env.art)stamp=true}}),
  toBlob(fn){const done=()=>fn(png(stamp?'signed pixels':'image pixels'));if(hold)pending.push(done);else done()}}
}
const original={x:.5,y:.7,ink:'#333333',width:.1,lines:[[[1,2,.5],[51,21,.8]]]}
const env={doc:{signature:structuredClone(original),author:'나비',title:'private title'},art:canvas(100,80),
 window:{},$: $,TextEncoder,Blob,File,dialog:{open:true,addEventListener(){}},canvas,tau:2*Math.PI,
 on:(id,fn)=>$(id).onclick=fn,modal(){},canSendFile:()=>true,navigator:{share:async x=>sent.push(x)},
 URL:{createObjectURL:b=>{previewBlobs.set(++counter,b);return counter},revokeObjectURL:u=>previewBlobs.delete(u)},
 confirm:()=>confirmSend,newID:()=> '12345678123456781234567812345678',save(){}}
vm.runInNewContext(code('credits')+'\n;\n'+code('signature'),env)
const preview=()=>previewBlobs.get($('preview').src).text()
async function run(){
 await $('share').onclick()
 assert.equal($('includeAuthor').checked,false)
 assert.match(await preview(),/^signed pixels/);assert.doesNotMatch(await preview(),/나비|WorkID|ExportedUTC/)
 $('includeAuthor').checked=true;await $('includeAuthor').onchange()
 assert.match(await preview(),/나비/);assert.match(await preview(),/Impasto.WorkID/)
 hold=true
 $('includeInk').checked=false;const slow=$('includeInk').onchange()
 $('includeAuthor').checked=false;const fast=$('includeAuthor').onchange()
 assert($('download').disabled&&$('copyImg').disabled&&$('send').hidden)
 pending.pop()();await fast;pending.pop()();await slow
 assert.match(await preview(),/^image pixels/);assert.doesNotMatch(await preview(),/나비|WorkID|ExportedUTC/)
 confirmSend=false;await $('send').onclick();assert.equal(sent.length,0)
 confirmSend=true;await $('send').onclick();assert.deepEqual(Object.keys(sent[0]),['files'])
 assert.equal(sent[0].files[0].name,'Impasto.png')
 assert.equal(await sent[0].files[0].text(),await preview())
 assert.deepEqual(env.doc.signature,original);assert.equal(env.doc.author,'나비')
 assert.equal(previewBlobs.size,1)
 console.log('PASS optional signature, author opt-in, stale PNG cancellation, share confirmation and title omission')
}
run().catch(e=>{console.error(e);process.exitCode=1})
