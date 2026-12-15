'use strict'
// Render the exact same path twice, using the legacy and current mark formats.
const fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas')
const read=f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')
const {Paint,P}=new Function(read('paint')+'\n;'+read('pigment')+'\nreturn {Paint,P:Pigment}')()
const sheet=createCanvas(1440,860),ctx=sheet.getContext('2d')
ctx.fillStyle='#f3f5fa';ctx.fillRect(0,0,1440,860)
function label(s,x,y,px,bold=true,ink='#1e2c43'){
 ctx.fillStyle=ink;ctx.font=(bold?'bold ':'')+px+'px "Noto Sans CJK KR", sans-serif';ctx.fillText(s,x,y)
}
label('Impasto    /    붓 자국 비교',48,62,34)
label('같은 경로와 굵기, 같은 간격으로 그은 결과',48,101,20,false)
label('v16.3',230,165,28)
label('v16.4',849,165,28,true,'#1c58c5')
const ink=[34,45,66]
function brush(nib,modern,variant){
 const w=586,h=108,cv=createCanvas(w,h),bg=new Uint8ClampedArray(w*h*4).fill(255)
 const paint=new Paint(cv,w,h,bg)
 paint.rgb.set(bg)
 const rainbow=nib==='rainbow'
 const rec=variant?P.recipe([4,0,0,4,0,0,0,0],'fluid',1,85):null
 if(rec){rec.brush.pickup=[[241,88,27],[27,100,220]];rec.brush.split=true}
 let distance=0,prev
 for(let n=0;n<=21;n++){
  const t=n/21,x=43+500*t,y=54+15*Math.cos(2*Math.PI*t)
  const start=distance
  if(prev)distance+=Math.hypot(x-prev.x,y-prev.y)
  const p={x,y,from:prev,begin:n===1,tool:5,r:nib==='marker'?33:nib==='pencil'?16:22,nib:rainbow?undefined:nib,power:.55,color:ink,vis:0,splash:0,seed:1}
  if(rec){p.recipe=rec;p.color=P.rgb(rec.pigmentsQ4)}
  if(modern){p.sweep=true;p.power0=.55}
  if(variant==='roll')p.pose=[0,0,Math.PI*(n-1)/21,0,0,Math.PI*t]
  if(rainbow){
   p.color=[0,2,4].map(i=>Math.round(154+101*Math.cos(2*Math.PI*(distance/660-i/6))))
   if(modern)p.spectrum=start
  }
  if(n)paint.impact(p)
  prev={x,y}
 }
 paint.light()
 return cv
}
for(const [i,[nib,title]] of [['water','물감붓'],['marker','마커'],['pencil','연필'],['rainbow','레인보우펜'],['water','두 색 유화붓']].entries()){
 const y=190+124*i
 label(title,48,y+62,23)
 for(let j=0;j<2;j++){
  const x=220+j*616
  ctx.save();ctx.beginPath();ctx.roundRect(x,y,586,108,15);ctx.clip()
  ctx.drawImage(brush(nib,!!j,i===4?j?'roll':'fixed':null),x,y)
  ctx.restore()
 }
}
label('마지막 줄은 두 색을 고정한 획과 축 회전을 0°에서 180°까지 모의 입력한 획입니다.',220,836,18,false)
fs.writeFileSync(process.argv[2]||'qa/Impasto-v16.4-Strokes.png',sheet.toBuffer('image/png'))
