'use strict'
// Minimal async transaction double. Abort discards staged puts and deletions.
module.exports=function memoryDB(){
 const entries=new Map(),writes=[]
 const db={entries,writes,fail:false,close(){},bound:(low,high)=>({low,high}),
 transaction(storeName,mode){
  const q=[],changed=[],write=mode==='readwrite'
  let abort=false
  const tx={objectStore:()=>store,abort(){abort=true}}
  function request(fn){const r={};q.push(()=>{r.result=structuredClone(fn());r.onsuccess?.()});return r}
  const keys=k=>Array.from(entries.keys()).filter(x=>x>=k.low&&x<=k.high).sort()
  const store={
   get:k=>request(()=>entries.get(k)),
   getAll:k=>request(()=>keys(k).map(id=>entries.get(id))),
   put:(v,k)=>{changed.push([k,structuredClone(v)])},
   add:(v,k)=>{if(entries.has(k))tx.abort();else store.put(v,k)},
   delete:k=>{for(const id of typeof k==='string'?[k]:keys(k))changed.push([id])}
  }
  queueMicrotask(()=>{
   for(const task of q)if(!abort)task()
   if(write&&db.fail){tx.error={name:'QuotaExceededError'};abort=true;db.fail=false}
   if(abort){tx.onabort?.();return}
   for(const [id,v] of changed){writes.push(id);if(v===undefined)entries.delete(id);else entries.set(id,v)}
   tx.oncomplete?.()
  })
  return tx
 }}
 return db
}
