'use strict'
const SelectionRoom=(()=>{
 function valid(e){
  return ['move','copy','erase'].includes(e.mode)&&Array.isArray(e.path)&&e.path.length>=3&&e.path.length<=512&&
   e.path.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(n=>Number.isInteger(n)&&n>=0&&n<=2048))&&
   [e.dx,e.dy].every(n=>Number.isInteger(n)&&Math.abs(n)<=2048)
 }
 // Pixel-centre even-odd scan conversion keeps crossed lassos deterministic.
 function area(w,h,path){
  const mask=new Uint8Array(w*h)
  let l=w,t=h,r=0,b=0
  for(let y=0;y<h;y++){
   const xs=[]
   for(let j=0,k=path.length-1;j<path.length;k=j++){
    const a=path[j],c=path[k]
    if((a[1]>y)===(c[1]>y))continue
    xs.push(clamp(Math.ceil(a[0]+(y+.5-a[1])*(c[0]-a[0])/(c[1]-a[1])-.5),0,w))
   }
   xs.sort((a,b)=>a-b)
   for(let j=0;j+1<xs.length;j+=2){
    const x=xs[j],end=xs[j+1]
    if(x>=end)continue
    mask.fill(1,y*w+x,y*w+end)
    l=Math.min(l,x);r=Math.max(r,end);t=Math.min(t,y);b=y+1
   }
  }
  return {mask,l,t,r,b}
 }
 function transfer(view,index,e){
  const s=view.surface(index),{w,h}=view,{rgb,z,ink}=s,{mode,dx,dy}=e
  const {mask,l,t,r,b}=area(w,h,e.path)
  // Read each source pixel before any overlapping destination can alter it.
  const reverse=dy>0||(!dy&&dx>0)
  for(let yy=t;yy<b;yy++)for(let xx=l;xx<r;xx++){
   const y=reverse?b-1-(yy-t):yy,x=reverse?r-1-(xx-l):xx
   const a=y*w+x,ai=4*a
   if(!mask[a]||!rgb[ai+3]||view.zones&&!view.zones[a])continue
   const dest=a+dy*w+dx,di=dest*4
   if(mode!=='erase'){
    if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h||dest===a||view.zones&&!view.zones[dest])continue
    const keep=1-rgb[ai+3]/255
    for(let c=0;c<3;c++){
     const fg=rgb[ai+c]-(index?0:view.base[ai+c]*keep)
     rgb[di+c]=fg+rgb[di+c]*keep
    }
    rgb[di+3]=rgb[ai+3]+rgb[di+3]*keep
    z[dest]=Math.max(0,z[a]-(index?0:view.bz[a]*keep))+z[dest]*keep
    if(ink[a]||keep<.5)ink[dest]=ink[a]
   }
   if(mode!=='copy'){
    if(index)rgb.fill(0,ai,ai+4)
    else for(let c=0;c<4;c++)rgb[ai+c]=view.base[ai+c]
    ink[a]=0;z[a]=index?0:view.bz[a]
   }
  }
 }
 function open(){
  if(!paint||!canMark())return
  const index=doc.layers.active,s=index?paint.extra?.[index]:paint
  if(!s||!s.rgb.some((v,k)=>k%4===3&&v)){
   modal('선택할 그림이 없어요','<p>그린 층을 고르거나, 사진 배경 자동 제거로 주인공을 꺼내 보세요. 글씨는 레이어에서 따로 움직여요.</p><button class="primary" id="chooseSheet">레이어 보기</button>')
   on('chooseSheet',layerMenu);return
  }
  modal('선택과 이동',`<div class="editRoom">
   <div class="editPad"><canvas id="areaCanvas" aria-label="그림 둘러 선택하고 끌어서 옮기기"></canvas></div>
   <section><button id="editSheet"></button>
    <div class="editRow"><button id="pickBox"><b class="selectGlyph"></b>네모</button><button id="pickLoop"><b class="loopGlyph"></b>올가미</button></div>
    <div class="editRow"><button id="pickAll">전체 선택</button><button id="pickReset">다시 선택</button></div>
    <p role="status" id="pickHint"></p>
    <div class="editRow"><button id="modeMove">이동</button><button id="modeCopy">복사</button><button id="modeErase">지우기</button></div>
    <div id="nudgeBox"><div class="editRow"><button id="leftStep">왼쪽</button><button id="rightStep">오른쪽</button><button id="upStep">위</button><button id="downStep">아래</button></div><small id="dropInfo"></small></div>
    <div class="editRow"><button id="cancelPick">취소</button><button id="applyPick" class="primary">적용</button></div>
   </section></div>`)
  const pad=$('areaCanvas'),ctx=pad.getContext('2d'),{w,h}=paint
  const stride=Math.ceil(Math.max(w,h)/1024)
  pad.width=Math.ceil(w/stride);pad.height=Math.ceil(h/stride)
  const back=canvas(pad.width,pad.height),front=canvas(pad.width,pad.height)
  const hint=$('pickHint')
  let loop=false,path=[],bounds=null,dx=0,dy=0,mode='move',drag=null
  $('editSheet').textContent=sheetTitle(index)+' 층 · 바꾸기'
  on('editSheet',layerMenu)
  function display(){
   ctx.drawImage(bounds&&mode!=='copy'?back:art,0,0,pad.width,pad.height)
   ctx.save();ctx.scale(pad.width/w,pad.height/h)
   if(mode!=='erase')ctx.translate(dx,dy)
   if(bounds&&mode!=='erase'&&(mode!=='copy'||dx||dy))ctx.drawImage(front,0,0,w,h)
   if(path.length>1){
    ctx.beginPath();for(const pt of path)ctx.lineTo(...pt)
    ctx.closePath();ctx.lineWidth=stride*2;ctx.strokeStyle='#142537';ctx.stroke()
    ctx.setLineDash([stride*6,stride*6]);ctx.strokeStyle=mode==='erase'?'#ff876b':'white';ctx.stroke()
    if(!bounds){ctx.fillStyle='#54baff42';ctx.fill('evenodd')}
   }
   ctx.restore()
   $('applyPick').disabled=!bounds||!!drag||mode!=='erase'&&!dx&&!dy
   $('pickBox').setAttribute('aria-pressed',!loop);$('pickLoop').setAttribute('aria-pressed',loop)
   for(const key of ['Move','Copy','Erase'])$('mode'+key).setAttribute('aria-pressed',mode===key.toLowerCase())
   $('nudgeBox').hidden=!bounds||mode==='erase'
   $('dropInfo').textContent='가로 '+dx+' px · 세로 '+dy+' px'
   $('applyPick').textContent=mode==='erase'?'지우기 적용':'적용'
   hint.textContent=bounds?(mode==='erase'?'선택한 부분만 지워요.':'끌어서 옮겨요. 아래 버튼으로 1픽셀씩 움직일 수 있어요.'):(loop?'그림 둘레를 그리면 끝이 이어져요.':'모서리에서 반대편까지 끌어 보세요.')
   if(bounds&&mode!=='erase'&&bounds.l===0&&bounds.r===w&&bounds.t===0&&bounds.b===h)hint.textContent='캔버스가 꽉 찼어요. 더 작은 부분을 다시 선택해 주세요.'
  }
  function reset(){bounds=null;dx=dy=0;drag=null;path=[];display()}
  function select(){
   const a=area(w,h,path)
   let found=false
   for(let j=0;j<a.mask.length;j++)if(a.mask[j]&&s.rgb[j*4+3]&&(!paint.zones||paint.zones[j])){found=true;break}
   if(!found){reset();hint.textContent='이 안에 그림이 없어요. 층을 확인하고 다시 골라요.';return}
   bounds=a
   // The two small previews are independent renders. Dragging never writes
   // into the work or history. The final operation uses full resolution.
   const v=Object.create(paint);v.stride=stride;v.view=back;v.ctx=back.getContext('2d')
   v.omit={index,mask:a.mask};v.light()
   v.view=front;v.ctx=front.getContext('2d');v.words=null;v.cutout=true
   v.layers={...paint.layers,show:Array.from({length:6},(_,i)=>i===index)}
   const outside=a.mask.slice();for(let i=0;i<outside.length;i++)outside[i]^=1
   v.omit={index,mask:outside};v.light()
   display()
  }
  function shift(x,y){
   if(!bounds)return
   dx=clamp(x,-bounds.l,w-bounds.r);dy=clamp(y,-bounds.t,h-bounds.b);display()
  }
  const xy=e=>{
   const b=pad.getBoundingClientRect()
   return [Math.round(w*clamp((e.clientX-b.left)/b.width)),Math.round(h*clamp((e.clientY-b.top)/b.height))]
  }
  pad.onpointerdown=e=>{
   if(drag||e.button)return
   e.preventDefault();pad.setPointerCapture(e.pointerId)
   const [x,y]=xy(e)
   drag={id:e.pointerId,x,y,dx,dy}
   if(!bounds)path=[[x,y]]
  }
  function move(e){
   if(e.pointerId!==drag?.id)return
   const [x,y]=xy(e),{x:u,y:v}=drag
   if(bounds){if(mode!=='erase')shift(drag.dx+x-u,drag.dy+y-v);return}
   if(loop){
    const [px,py]=path.at(-1)
    if(Math.hypot(px-x,py-y)<2)return
    if(path.length>=512)path=path.filter((_,i)=>!(i%2))
    path.push([x,y])
   }else path=[[u,v],[x,v],[x,y],[u,y]]
   display()
  }
  pad.onpointermove=move
  pad.onpointerup=e=>{if(e.pointerId!==drag?.id)return;move(e);drag=null;if(bounds)display();else if(path.length>=3)select();else reset()}
  pad.onlostpointercapture=pad.onpointercancel=e=>{
   if(e.pointerId!==drag?.id)return
   const prev=drag;drag=null
   if(bounds)shift(prev.dx,prev.dy);else reset()
  }
  on('pickBox',()=>{loop=false;reset()});on('pickLoop',()=>{loop=true;reset()})
  on('pickReset',reset)
  on('pickAll',()=>{
   let l=w,t=h,r=0,b=0
   for(let i=0;i<w*h;i++)if(s.rgb[i*4+3]){
    const x=i%w,y=Math.floor(i/w)
    l=Math.min(x,l);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1)
   }
   reset();path=[[l,t],[r,t],[r,b],[l,b]];select()
  })
  for(const key of ['Move','Copy','Erase'])on('mode'+key,()=>{mode=key.toLowerCase();display()})
  for(const [key,x,y] of [['up',0,-1],['down',0,1],['left',-1,0],['right',1,0]])on(key+'Step',()=>shift(dx+x,dy+y))
  on('cancelPick',()=>dialog.close())
  on('applyPick',()=>{
   if(!bounds||drag||!canMark())return
   if(mode==='erase'&&!confirm('선택한 부분만 지울까요? 실행 취소로 되돌릴 수 있어요.'))return
   Atelier.commit({kind:'pick',mode,path,dx,dy},index)
  })
  display()
 }
 return {valid,area,transfer,open}
})()
