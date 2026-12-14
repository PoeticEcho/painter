'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..'),base=fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
const scripts=['paint','atelier','selection','cut-photo','history'].map(name=>fs.readFileSync(path.join(base,name+'.js'),'utf8'))
const {Paint,Atelier,SelectionRoom:pick,CutPhoto,RecentPaint}=new Function(scripts.join('\n;')+';return {Paint,Atelier,SelectionRoom,CutPhoto,RecentPaint}')()
const w=96,h=96,raw=new Uint8ClampedArray(w*h*4),ctx={createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),putImageData(image){this.img=image.data}}
const view=new Paint({getContext:()=>ctx},w,h,raw)
view.underpaint('paper','#fafafa')
view.layers=Atelier.state({active:0,opacity:100,show:[true,true],locked:[false,false]})
view.layers.order=[1,2,3,4,5]
const p={x:35,y:35,layer:5,r:10,color:[240,30,48],tool:5,a:0,power:.8,splash:.35,vis:.3,seed:91,cols:60}
const pix=(x,y)=>y*w+x
const rgba=(s,x,y)=>Array.from(s.slice(4*pix(x,y),4*pix(x,y)+4))
const box=[[10,10],[60,10],[60,60],[10,60]]
for(const [dx,dy] of [[4,0],[-4,0],[0,2],[0,-2],[-5,2],[6,-2]]){
 view.resetAll()
 view.impact({...p,tool:1})
 const s=view.surface(5),z=s.z.slice(),rgb=s.rgb.slice()
 pick.transfer(view,5,{path:box,mode:'move',dx,dy})
 assert(z.some(v=>v>0))
 for(let y=10;y<60;y++)for(let x=10;x<60;x++){
  assert.deepEqual(rgba(s.rgb,x+dx,y+dy),rgba(rgb,x,y))
  assert.equal(s.z[pix(x+dx,y+dy)],z[pix(x,y)])
 }
}
console.log('PASS overlapping moves in six directions preserve premultiplied colour and paint height')
view.resetAll();view.impact({...p,layer:0,nib:'highlight',begin:true})
pick.transfer(view,0,{path:box,mode:'move',dx:38,dy:0})
assert.equal(rgba(view.rgb,35,35)[3],0);assert.equal(rgba(view.rgb,73,35)[3],96)
const lasso=[[20,20],[57,20],[39,52]]
const mask=pick.area(w,h,lasso).mask
assert(mask[pix(35,30)]);assert(!mask[pix(20,48)])
view.impact(p)
const s=view.surface(5)
view.zones=new Uint16Array(w*h).fill(1);view.zones[pix(70,35)]=0
pick.transfer(view,5,{path:lasso,mode:'move',dx:35,dy:0})
assert.equal(rgba(s.rgb,35,35)[3],255);assert.equal(rgba(s.rgb,70,35)[3],0)
assert.equal(rgba(s.rgb,71,35)[3],255)
view.zones=null
console.log('PASS bottom-layer highlighter alpha, triangular lasso mask and protected template edge')
view.resetAll()
view.impact({...p,layer:2,color:[0,0,255]});view.impact({...p,layer:4,color:[255,0,0]})
view.layers.strength[2]=50;view.layers.strength[4]=50
view.cutout=true;view.light()
const rgb=rgba(ctx.img,35,35)
assert.deepEqual(rgb,[171,0,85,191])
view.layers.show[2]=false;view.light()
assert.deepEqual(rgba(ctx.img,35,35),[255,0,0,128])
RecentPaint.begin(view);view.impact(p);const group=[p];RecentPaint.commit(group)
assert(RecentPaint.revert(view,group));assert.equal(rgba(view.surface(5).rgb,35,35)[3],0)
console.log('PASS partial opacity on multiple upper sheets, hidden layers and sixth-layer tile undo')
for(let k=0;k<w*h;k++){
 const x=k%w,y=Math.floor(k/w)
 raw.set(x>20&&x<70&&y>20&&y<70?[175,162,146,255]:[175,170,161,255],4*k)
}
const pic=CutPhoto.sample(view),m=CutPhoto.segment(pic,20)
assert.equal(m[pix(40,40)],255);assert.equal(m[pix(5,5)],0)
assert(!CutPhoto.valid({tolerance:50,lines:[{r:10,keep:true,pts:Array(4097).fill([1,1])}]}))
assert(!pick.valid({mode:'copy',path:Array(513).fill([1,1]),dx:0,dy:1}))
console.log('PASS pale object with similar brightness, bounded refinement and selection paths')
