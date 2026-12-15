'use strict'
const assert=require('node:assert/strict')
const Paint=Function(require('node:fs').readFileSync(__dirname+'/../paint.js','utf8')+';return Paint')()
for(const tool of [1,2]){
 function stroke(n){
  const w=256,h=88
  const s=Object.assign(Object.create(Paint.prototype),{w,h,rgb:new Uint8ClampedArray(w*h*4),z:new Float32Array(w*h),ink:new Uint8Array(w*h)})
  const color=[211,48,99]
  for(let i=1;i<=n;i++)s.bandStroke({from:{x:28+200*(i-1)/n,y:44},x:28+200*i/n,y:44,tool,r:32,r0:32,begin:i===1,vis:.6,power:.7,color,startInk:color})
  assert(s.z[44*w+140]>0)
  return [s.rgb,s.z,s.ink]
 }
 assert.deepEqual(stroke(1),stroke(50))
 console.log('PASS identical colour and relief across 1 and 50 straight segments for tool',tool)
}
