'use strict'
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..'),base=fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
const read=f=>fs.readFileSync(path.join(base,f))
async function run(){
 const scope='https://example.test/kids/',listeners={},saved=new Set(),fetched=[]
 const self={registration:{scope},addEventListener:(key,fn)=>listeners[key]=fn}
 const caches={open:async()=>({keys:async()=>Array.from(saved,url=>({url})),put:async url=>saved.add(url)})}
 let bad=false
 const fetch=async url=>{assert(url.startsWith(scope));fetched.push(url);return new Response(bad?'new release':read(url.slice(scope.length)))}
 const {files}=vm.runInNewContext(read('sw.js')+';({files})',{self,URL,caches,fetch,crypto})
 const ask=async data=>{
  let op,answer
  listeners.message({data,ports:[{postMessage:r=>answer=r}],waitUntil:p=>op=p})
  await op;return answer
 }
 for(const f of files)saved.add(scope+f)
 saved.delete(scope+'assets/dog.svg');saved.add(scope+'private.impasto')
 assert.equal((await ask('impasto-check')).found,files.length-1)
 assert.equal(fetched.length,0)
 assert.equal(await ask('anything'),undefined)
 bad=true;assert.equal((await ask('impasto-repair')).found,files.length-1)
 bad=false;assert.equal((await ask('impasto-repair')).found,files.length)
 assert.deepEqual(fetched,[scope+'assets/dog.svg',scope+'assets/dog.svg'])
 saved.clear()
 assert.equal((await ask('impasto-repair')).found,files.length)
 assert.equal(saved.size,files.length)
 console.log('PASS missing offline files, wrong-build refusal, exact repair of all '+files.length+' assets, private data excluded')
 const data=new Map([['last','current work'],['journal-revision','session']])
 let counter=0,abort=false
 const transaction=async (write,fn)=>{
  assert(write)
  const draft=new Map(data)
  const req=fn({add:(v,k)=>{assert(!draft.has(k));draft.set(k,v)},get:k=>({result:draft.get(k)}),delete:k=>draft.delete(k)})
  if(abort)throw Error()
  assert.deepEqual(draft,data)
  return req.result
 }
 const probe=vm.runInNewContext(read('offline.js')+';probeStorage',{transaction,newID:()=>String(++counter),window:{addEventListener(){}}})
 await probe();abort=true;await assert.rejects(probe())
 assert.deepEqual([...data],[['last','current work'],['journal-revision','session']])
 console.log('PASS storage probe success and abort leave current work and revision intact')
}
run().catch(e=>{console.error(e);process.exitCode=1})
