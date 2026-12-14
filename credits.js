// UTF-8, uncompressed PNG international text. Pixel data is left unchanged.
const PngCredits=(()=>{
 const enc=new TextEncoder(),table=Uint32Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0})
 function chunk(key,value){
  let body=enc.encode(key+'\0\0\0\0\0'+value),out=new Uint8Array(body.length+12),v=new DataView(out.buffer)
  v.setUint32(0,body.length);out.set([105,84,88,116],4);out.set(body,8)
  let crc=0xffffffff;for(let i=4;i<out.length-4;i++)crc=table[(crc^out[i])&255]^(crc>>>8)
  v.setUint32(out.length-4,(crc^0xffffffff)>>>0);return out
 }
 async function add(blob,author,id,when){
  if(!author)return blob
  let end=new Uint8Array(await blob.slice(-12).arrayBuffer())
  if(end[4]!==73||end[5]!==69||end[6]!==78||end[7]!==68)throw Error('PNG end missing')
  return new Blob([blob.slice(0,-12),chunk('Author',author),chunk('Software','Impasto'),chunk('Impasto.WorkID',id),chunk('Impasto.ExportedUTC',when),end],{type:'image/png'})
 }
 return {add}
})()
