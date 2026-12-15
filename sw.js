// Only cache the public app shell. Never cache imports, exports, private
// documents, remote requests, or routes outside this installation's scope.
const build='e4c54a3e3631980b'
const files=["assets/apple-touch-icon.png","assets/cat.svg","assets/crystal.svg","assets/dino.svg","assets/dog.svg","assets/fruit.svg","assets/garden.svg","assets/icon-192.png","assets/icon-512.png","assets/icon-mask.png","assets/lotus.svg","assets/orbit.svg","assets/starlight.json","assets/starlight.webp","assets/stars.svg","assets/sub.svg","assets/sunwheel.svg","assets/train.svg","assets/turtle.svg","assets/whale.svg","assets/wings.svg","favicon.ico","favicon.svg","frog-art.webp","frog.webp","index.html","logo.svg","manifest.webmanifest","paint.js","prepare.js","quiz/icon-192.png","quiz/icon-512.png","quiz/icon-mask.png","quiz/index.html","quiz/manifest.webmanifest","rabbit-art.webp","rabbit.webp","room15.css","room15.js","start/index.html"]
const prefix='impasto-shell-'+self.registration.scope+'-'
const version=prefix+build
const absolute=path=>new URL(path,self.registration.scope).href
const assets=new Set(files.map(absolute))
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(version)
  await cache.addAll(files.map(f=>new Request(absolute(f),{cache:'reload'})))
 })())
})
// No skipWaiting. Leave the running editor and its current drawing alone.
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
  await self.clients.claim()
 })())
})
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET')return
 const navigation=req.mode==='navigate'
 let key=req.url
 if(navigation){
  const u=new URL(key);u.search='';u.hash=''
  if(u.href===absolute('./')||u.href===absolute('index.html'))key=absolute('index.html')
  else if(u.href===absolute('start/')||u.href===absolute('start/index.html'))key=absolute('start/index.html')
  else if(u.href===absolute('quiz/')||u.href===absolute('quiz/index.html'))key=absolute('quiz/index.html')
  else return
 }
 if(!assets.has(key))return
 event.respondWith((async()=>{
  let live
  if(navigation){
   // Browser navigation requests can reject a cached, redirected index.
   // Prefer a fresh document online; a slow network must not block offline use.
   try{
    live=await Promise.race([fetch(req),new Promise(resolve=>setTimeout(resolve,3500))])
    if(live?.ok&&live.headers.get('content-type')?.includes('text/html'))return live
   }catch{}
  }
  try{
   const cached=await caches.match(key,{cacheName:version,ignoreVary:true})
   if(cached){
    if(navigation&&cached.redirected){
     const headers=new Headers(cached.headers)
     for(const h of ['content-encoding','content-length','location'])headers.delete(h)
     return new Response(cached.body,{status:200,headers})
    }
    return cached
   }
  }catch{}
  return live||fetch(req)
 })())
})

// Only report totals. The page cannot choose the cache, paths or response data.
const digests={"assets/apple-touch-icon.png":"eb2bf67d361681fdbf4c64e1163497a103668dd51a2a112570d726af93c1387b","assets/cat.svg":"44b0afe30d29e53a8c0801fa39366c210367f1eadd5a1895de755e9b01c883ef","assets/crystal.svg":"d22792a435d4e10bf249d91283abd669457f58a6b8258e5e43506c83f01fc2e8","assets/dino.svg":"a374224d3fd3e1f47d1b089e52b780075e0b8c445f51a20f8c3ff1a5af4b20d4","assets/dog.svg":"80cda4c2a4d92f4e42a4fc717eafd392b2a306debef65fb1d740e59ed3e6a618","assets/fruit.svg":"6ab80fe2240d81128a87116e014da6df4dac31627c02c448ea496805e0f71d7b","assets/garden.svg":"c9fd6254ce1bfcad8deeb9b69f72bfed7f49126162c1ee3cd877c8a32f75a703","assets/icon-192.png":"65a2b4c027550caaa34ad5a0b5cdccc7134e984767de0a99b5d3925666087f70","assets/icon-512.png":"eb314624c9da5fb9ddb0fa93feddc49d516fa3e1ab9410d3b03e011f1508e2ca","assets/icon-mask.png":"62ead610bb750f078dcc07bce57b520422ca838e9820a5dadc27c21f053dc238","assets/lotus.svg":"42049fbc77265ce51e823676c06ab025c11e16c26a78451b3fa63a088e4627c3","assets/orbit.svg":"f3dc9055a7245b373637345084206d9a938905870d59126dbcf6efa614473ea1","assets/starlight.json":"10732958284e4da1f76e1d8e9bad91e395e107fe99aea7548ccf341109a04a12","assets/starlight.webp":"a4e324d9422f1604495fa3e5283ae156ac1e2663cac8bf793310a17c74aaebf9","assets/stars.svg":"7e06ae66c0c8ad9b5de4d597b7e06da108b277d55b0b2aa94c4d223ce8a49c23","assets/sub.svg":"f1ba5f09d0e5428aa92c3fb71f7370bd486017ae2195d64b99fd885882c328ce","assets/sunwheel.svg":"a52d1ffeca8f32ad8cb79074d6944269186379f9eb2516707052426b8466fb9c","assets/train.svg":"56e232005ac0c1fd954a396011b4cf9cb6bd3b521a5c9eb0763779c52f78fba6","assets/turtle.svg":"12cf452af858ea96f04d195fcabba4ba41e1f982c6237bcae8b196b34c0034a0","assets/whale.svg":"6c62f3fd8ab0cc3d31631354d10e6935a791aa62d34fc2d2cfb16cd3b38cbd8a","assets/wings.svg":"9ae9d43a5c0f5b925cdd04887a9f57138d5b6672d1ba6877b8a4112acb6bff9e","favicon.ico":"095a13f91252cdeb61cb0324f957595d122644ef0aeeee0c43bdb0f6269ec28a","favicon.svg":"12844e046c9113ae94d2c3c5e8c5fee6cbbc87a9e51c3543aae31ac159a7ea63","frog-art.webp":"ab17468531f7508cc943ee64c43fb6a2352465578b733d4b3d1a11e3d924f766","frog.webp":"efe9e20e5ffe29cc254795f3d794e4c0f73e07cad6c53afc8ca2945e105e3a5b","index.html":"10a9e2ecc6b26ade9fdcfbbfc09f54aeb3bd70e6772ea7b0a0e3432eca907618","logo.svg":"8cbbf2163ed3ebc4f8a5a8c719129da915c8ea4349900bb11a510c78d291653d","manifest.webmanifest":"b990897aaec47b537315dd6251f703f98d2f18077e7d42ebf01a1a98bcfd43b5","paint.js":"68e868491d65a3941711d589d78acbccb850829306a538632de9e3f3e0d7f820","prepare.js":"f8f3fe7719dd5ace23ff9fc904c6f18c1eca9230f6c94a7dfb9f26b839f0a314","quiz/icon-192.png":"65a2b4c027550caaa34ad5a0b5cdccc7134e984767de0a99b5d3925666087f70","quiz/icon-512.png":"eb314624c9da5fb9ddb0fa93feddc49d516fa3e1ab9410d3b03e011f1508e2ca","quiz/icon-mask.png":"62ead610bb750f078dcc07bce57b520422ca838e9820a5dadc27c21f053dc238","quiz/index.html":"13d42aea03a5a030a5441d73513f8f1a9f5fb8c9228e18e692577f266b935156","quiz/manifest.webmanifest":"7d3d8fa60720cc829d89244202842d7f12f6c0f140c5c6f2c9b2de9fc531fa63","rabbit-art.webp":"d7e0cd5dd24df2922c9f563ab0e01c5ef525bc0688e0e5e77aa33064f587a68a","rabbit.webp":"50310b2fd6549e4bcb5081dbccfb413d6b42146cb01b957cde613ebf6f52893d","room15.css":"1c1ac0b2f0b1573ac2e93326eb30e2202c135583eabb32289af53ba3406d9075","room15.js":"fa7c022a72e4aa7c99c7bf09624b7edb08f17c44c823bcaa8b022c8ac70b6581","start/index.html":"4afaa1c6ad9e57ff3d453ce9db8993417ce6e2230e04a80db45b512ae170b6ae"}
async function inventory(repair=false){
 const cache=await caches.open(version)
 const keys=new Set((await cache.keys()).map(r=>r.url))
 let found=0
 for(const file of files){
  const url=absolute(file)
  if(keys.has(url)){found++;continue}
  if(!repair)continue
  // Reject an error page or a newer build served while this editor is open.
  try{
   const response=await fetch(url,{cache:'reload',redirect:'error'})
   if(!response.ok)continue
   const hash=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer())
   const actual=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
   if(actual!==digests[file])continue
   await cache.put(url,response);found++
  }catch{}
 }
 return {found,total:files.length}
}
self.addEventListener('message',event=>{
 const port=event.ports?.[0]
 if(!port||!['impasto-check','impasto-repair'].includes(event.data))return
 event.waitUntil(inventory(event.data==='impasto-repair').then(
  result=>port.postMessage(result),()=>port.postMessage(null)
 ))
})
