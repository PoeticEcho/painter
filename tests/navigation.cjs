'use strict'
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const base=fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
const read=f=>fs.readFileSync(path.join(base,f),'utf8')
const scope='https://example.test/paint/',listeners={}
const self={registration:{scope},addEventListener:(type,cb)=>listeners[type]=cb}
let mode,key
const caches={match:async url=>{
 key=url
 const r=new Response('fallback',{headers:{location:scope,'content-length':'150','content-encoding':'gzip','content-type':'text/html'}})
 Object.defineProperty(r,'redirected',{value:true})
 return r
}}
function fetch(){
 if(mode==='slow')return new Promise(()=>{})
 if(mode==='lost')return Promise.reject(Error('offline'))
 return new Response('fresh',{status:mode==='bad'?503:200,headers:{'content-type':'text/html; charset=utf-8'}})
}
vm.runInNewContext(read('sw.js'),{self,caches,URL,Headers,Response,fetch,setTimeout:cb=>setTimeout(cb,2)})
async function run(){
 assert.equal(read('start/index.html'),read('index.html').replace('<head>','<head><base href="../">'))
 for(const name of ['','start/'])for(mode of ['online','lost','slow','bad']){
  let result
  key=null
  listeners.fetch({request:{url:scope+name+'?retry=14',method:'GET',mode:'navigate'},respondWith:p=>result=p})
  const r=await result
  assert.equal(r.redirected,false)
  assert.equal(r.headers.get('content-encoding'),null)
  assert.equal(r.headers.get('location'),null)
  assert.equal(r.headers.get('content-length'),null)
  assert.equal(await r.text(),mode==='online'?'fresh':'fallback')
  assert.equal(key,mode==='online'?null:scope+name+'index.html')
 }
 console.log('PASS normal and recovery navigation, online, offline, slow, HTTP 503 and cached redirect handling')
}
run().catch(e=>{console.error(e);process.exitCode=1})
