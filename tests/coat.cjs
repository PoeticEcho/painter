'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const src=['brush-io','paint','pigment','brushes'].map(f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')).join('\n;\n')
const {Paint,P,Tips}=new Function(src+';return {Paint,P:Pigment,Tips}')()
const tips=Tips.starters(),red=[242,29,28],blue=[17,52,223]
function sample(tool,tip,a,b,load,pose){
 const s=new Paint({getContext(){}},192,192,new Uint8ClampedArray(192*192*4).fill(255))
 s.rgb.fill(255);s.tips=tips
 const recipe=P.recipe(P.one(5),'gel',4,load)
 // Green is the underlying mixture. No green should leak into the two picked colours.
 Object.assign(recipe.brush,{split:true,pickup:[a,b]})
 s.impact({x:96,y:96,tool,tip,a:0,r:60,vis:.5,splash:0,power:.7,seed:987,color:P.rgb(recipe.pigmentsQ4),recipe,pose})
 let top=0,bottom=0,total=0,z=0
 for(let i=0;i<s.z.length;i++){
  const diff=s.rgb[i*4]-s.rgb[i*4+2]
  if(i<96*192)top+=diff
  else bottom+=diff
  total+=Math.abs(diff);z+=s.z[i]
 }
 return {top,bottom,total,z}
}
for(const [tool,tip] of [[0],[1],[2],[3],[5,0],[5,1],[5,2]]){
 const pair=sample(tool,tip,red,blue,90),light=sample(tool,tip,red,blue,10)
 const single=sample(tool,tip,blue,blue,90)
 const rotated=sample(tool,tip,red,blue,90,[0,0,Math.PI,0,0,Math.PI])
 assert(pair.top>0&&pair.bottom<0)
 assert(single.top<0&&single.bottom<0)
 assert(pair.z>light.z&&pair.total>light.total)
 assert(rotated.top<0&&rotated.bottom>0)
}
console.log('PASS rendered pickup pixels, two sides, load and 180-degree roll for four paint tools and three custom brushes')
