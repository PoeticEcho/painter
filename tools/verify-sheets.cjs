'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createCanvas,loadImage}=require('@napi-rs/canvas')
const root=path.resolve(__dirname,'..')
const base=fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
const Paint=new Function(fs.readFileSync(path.join(base,'paint.js'),'utf8')+';return Paint')()
async function verify(){
 for(const name of ['lotus','crystal','sunwheel']){
  const image=await loadImage(path.join(base,'assets',name+'.svg'))
  const w=2048,c=createCanvas(w,w),ctx=c.getContext('2d')
  ctx.drawImage(image,0,0,w,w)
  const p=new Paint(c,w,w,ctx.getImageData(0,0,w,w).data)
  const zones=p.prepareZones()
  const counts=new Uint32Array(zones+1)
  for(const z of p.zones)counts[z]++
  const usable=counts.slice(1).filter(size=>size>800).length
  assert(usable>35)
  assert(counts[0]>1000)
  console.log('PASS '+name+' '+usable+' colouring regions larger than 800 pixels')
 }
}
verify().catch(e=>{console.error(e);process.exitCode=1})
