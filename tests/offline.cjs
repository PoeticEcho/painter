'use strict'
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const base=fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
const read=f=>fs.readFileSync(path.join(base,f),'utf8'), manifest=JSON.parse(read('manifest.webmanifest'))
assert.equal(manifest.display,'standalone')
assert.equal(manifest.start_url,'./')
for(const icon of manifest.icons){
 const bytes=fs.readFileSync(path.join(base,icon.src))
 assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes)
}
async function run(){
 const scope='https://example.test/paint/',listeners={},saved=new Set(),deleted=[]
 const self={registration:{scope},addEventListener:(type,callback)=>listeners[type]=callback,clients:{claim(){}}}
 const caches={open:async()=>({addAll:async requests=>{
  for(const req of requests){
   assert.equal(req.cache,'reload')
   assert(req.url.startsWith(scope))
   assert(fs.statSync(path.join(base,req.url.slice(scope.length))).isFile())
   saved.add(req.url)
  }
 }}),keys:async()=>['other','impasto-shell-'+scope+'-old','impasto-shell-https://example.test/other/-old'],
 delete:async name=>deleted.push(name),match:async url=>saved.has(url)?'cached':undefined}
 const {files}=vm.runInNewContext(read('sw.js')+';({files})',{self,caches,URL,Request,fetch:()=>{throw Error('offline')}})
 for(const type of ['install','activate']){
  let operation
  listeners[type]({waitUntil:p=>operation=p});await operation
 }
 assert.deepEqual(deleted,['impasto-shell-'+scope+'-old'])
 const request=(url,mode='same-origin',method='GET')=>{
  let result;listeners.fetch({request:{url,mode,method},respondWith:r=>result=r});return result
 }
 assert.equal(await request(scope+'?paint=2','navigate'),'cached')
 assert.equal(await request(scope+'index.html','navigate'),'cached')
 assert.equal(await request(scope+'quiz/','navigate'),'cached')
 assert.equal(await request(scope+'quiz/index.html','navigate'),'cached')
 assert.equal(request(scope+'other','navigate'),undefined)
 assert.equal(request('https://other.test/a'),undefined)
 assert.equal(request(scope+'app.js','same-origin','POST'),undefined)
 assert.equal(request(scope+'my-photo.jpg'),undefined)
 for(const [,file] of read('index.html').matchAll(/(?:src|href)="([^"]+)"/g))if(!/^https?:\/\//.test(file))assert(files.includes(file),file)
 for(const f of ['assets/dog.svg','assets/dino.svg','assets/stars.svg','assets/garden.svg','assets/turtle.svg','assets/sub.svg','assets/fruit.svg','assets/train.svg','prepare.js','paint.js','frog-art.webp','rabbit-art.webp','assets/cat.svg','assets/wings.svg','assets/orbit.svg','assets/whale.svg','assets/starlight.json'])assert.equal(await request(scope+f),'cached')
 console.log('PASS install, manifest sizes, '+files.length+' offline assets, subpath routing, version cleanup and private file exclusion')
}
run().catch(e=>{console.error(e);process.exitCode=1})
