'use strict'
// Captions live above both pixel layers. Every edit is a single history group.
// Merge replays the same glyphs into the decoration surface at that point in time.
const Lettering=(()=>{
 const fonts=['"Apple SD Gothic Neo","Malgun Gothic",sans-serif','Georgia,"AppleMyungjo","Batang",serif','"Arial Rounded MT Bold","NanumSquareRound","Comic Sans MS",cursive','"Courier New",monospace']
 const names=['고딕','명조','둥근 글씨','타자기']
 const limit=16
 function draw(ctx,t,w,h,select=false){
  if(!t.visible)return
  ctx.save()
  const angle=t.rotation*Math.PI/180,lines=t.text.split('\n'),em=t.size
  ctx.font=(t.italic?'italic ':'')+(t.bold?'700 ':'400 ')+em+'px '+fonts[t.font]
  const line=em*1.28,pad=em*.16,boxW=Math.max(1,...lines.map(v=>ctx.measureText(v).width))+pad*2,boxH=lines.length*line+pad*2
  const a=Math.abs(Math.cos(angle)),b=Math.abs(Math.sin(angle))
  const bw=a*boxW+b*boxH,bh=b*boxW+a*boxH,scale=Math.min(1,w/bw,h/bh)
  const dx=scale*bw/2,dy=scale*bh/2
  ctx.translate(clamp(t.x*w,dx,w-dx),clamp(t.y*h,dy,h-dy))
  ctx.rotate(angle);ctx.scale(scale,scale)
  ctx.textBaseline='middle';ctx.textAlign=t.align;ctx.fillStyle=t.color
  ctx.lineJoin='round';ctx.globalAlpha=t.opacity/100
  const x=t.align==='left'?-boxW/2+pad:t.align==='right'?boxW/2-pad:0
  ctx.lineWidth=em*.105;ctx.strokeStyle=t.outline
  for(let i=0;i<lines.length;i++){
   const y=(i-(lines.length-1)/2)*line
   if(t.stroke)ctx.strokeText(lines[i],x,y)
   ctx.fillText(lines[i],x,y)
  }
  if(select){
   ctx.globalAlpha=1;ctx.lineWidth=3/scale
   ctx.strokeStyle='#171421';ctx.setLineDash([12/scale,10/scale]);ctx.strokeRect(-boxW/2,-boxH/2,boxW,boxH)
   ctx.lineDashOffset=12/scale;ctx.strokeStyle='white';ctx.strokeRect(-boxW/2,-boxH/2,boxW,boxH)
  }
  ctx.restore()
 }
 function render(w,h,words){
  const c=canvas(w,h),ctx=c.getContext('2d')
  for(const t of words.values())draw(ctx,t,w,h)
  return c
 }
 function apply(view,event){
  const words=view.words??=new Map(),{id,kind}=event
  if(event.value)words.set(id,event.value)
  if(kind==='front'&&words.has(id)){
   const old=words.get(id);words.delete(id);words.set(id,old)
  }
  if(kind==='merge'&&words.has(id)){
   const t=words.get(id),w=view.w,h=view.h
   const mask=render(w,h,new Map([[id,t]])),ctx=mask.getContext('2d')
   const layer=view.surface(1)
   // Small stripes avoid a second full-size readback allocation.
   for(let y=0;y<h;y+=128){
    const data=ctx.getImageData(0,y,w,Math.min(128,h-y)).data
    for(let i=0;i<data.length;i+=4){
     const alpha=data[i+3]/255
     if(!alpha)continue
     const k=y*w+(i>>2),at=k*4
     for(let m=0;m<3;m++)layer.rgb[at+m]+=(data[i+m]-layer.rgb[at+m])*alpha
     layer.rgb[at+3]+=(255-layer.rgb[at+3])*alpha
     layer.z[k]*=1-alpha
     if(alpha>=.23)layer.ink[k]=1
    }
   }
   mask.width=mask.height=1
  }
  if(kind==='drop'||kind==='merge')words.delete(id)
  if(view.letterCache)view.letterCache.width=view.letterCache.height=1
  view.letterCache=null
 }
 function commit(event,stay=false){
  if(paintedSamples>=600000||historyList.filter(g=>g[0].letter).length>=4096){nextPage();return}
  if(event.kind==='set'&&!paint.words?.has(event.id)&&paint.words?.size>=limit){note('글씨는 16개까지예요. 글씨를 합치거나 지워 주세요.');return}
  const op={letter:event,x:0,y:0,a:0,tool:5,r:1,power:1,vis:0,splash:0,cols:doc.cols,layer:1,color:null,seed:0}
  RecentPaint.clear();paint.impact(op);paint.light()
  historyList.push([op]);paintedSamples++;future=[];controls();original(false);save()
  if(stay){
   const y=$('wordList').scrollTop,top=dialog.scrollTop
   layerMenu();$('wordList').scrollTop=y;dialog.scrollTop=top
  }
  else dialog.close()
 }
 function list(){
  const host=$('wordList')
  host.replaceChildren()
  const add=document.createElement('button')
  add.className='newWord';add.textContent='＋ 글씨 추가';add.disabled=paint.words?.size>=limit
  add.onclick=()=>edit(null,true);host.append(add)
  for(const [id,t] of [...(paint.words||[])].reverse()){
   const row=document.createElement('div')
   row.className='sheetRow wordRow'
   const label=document.createElement('button'),badge=document.createElement('b'),title=document.createElement('span')
   badge.textContent='T';badge.style.color=t.color
   title.textContent=t.text;label.append(badge,title)
   label.disabled=t.locked||!t.visible;label.onclick=()=>edit(id,true)
   row.append(label)
   for(const [key,glyph,name] of [['visible',t.visible?'visible':'hidden',t.visible?'숨기기':'보이기'],['locked',t.locked?'locked':'unlocked',t.locked?'잠금 해제':'잠금']]){
    const b=document.createElement('button')
    b.innerHTML=icon(glyph);b.title='글씨 '+name;b.setAttribute('aria-label',b.title+' · '+t.text.slice(0,20));b.setAttribute('aria-pressed',t[key])
    b.onclick=()=>commit({kind:'set',id,value:{...t,[key]:!t[key]}},true)
    row.append(b)
   }
   host.append(row)
  }
 }
 function edit(id=null,fromLayers=false){
  if(!paint)return
  const existing=paint.words?.get(id)
  if(existing&&(existing.locked||!existing.visible))return layerMenu()
  if(!existing&&paint.words?.size>=limit)return layerMenu()
  const t=existing?{...existing}:{x:.5,y:.5,text:'',size:Math.max(24,Math.round(Math.min(paint.w,paint.h)*.12)),rotation:0,font:0,bold:true,italic:false,stroke:false,outline:'#ffffff',align:'center',color:color||'#263247',opacity:100,visible:true,locked:false}
  modal(existing?'글씨 고치기':'글씨 넣기',`<div class="typeStudio">
    <section><div class="typePad"><canvas id="typePreview" aria-label="글씨를 끌어서 위치 조절"></canvas></div>
    <div class="typeHint"><span>미리보기에서 톡 누르거나 끌어 보세요</span><button id="typeCenter">가운데</button></div>
    <div class="typeEditActions"><button id="seeWords">레이어 보기</button>
    ${existing?'<button id="wordCopy">복제</button><button id="wordTop">맨 앞으로</button><button id="wordDrop">삭제</button>':''}</div></section>
    <section><textarea id="wordText" rows="2" maxlength="240" placeholder="여기에 글씨를 써요" aria-label="글씨 내용"></textarea>
    <div class="formatRow"><select aria-label="글꼴" id="typeFont">${names.map((n,i)=>'<option value="'+i+'">'+n+'</option>').join('')}</select>
    <button id="typeBold" aria-label="굵게">가</button><button id="typeItalic" aria-label="기울임">가</button>
    <label>색<input type="color" aria-label="글씨 색" id="wordColor"></label></div>
    <div class="formatRow"><select aria-label="글 정렬" id="typeAlign"><option value="left">왼쪽 정렬</option><option value="center">가운데 정렬</option><option value="right">오른쪽 정렬</option></select>
    <button id="typeOutline">테두리</button><label>색<input type="color" aria-label="테두리 색" id="wordEdge"></label></div>
    <div id="wordSliders"></div><p id="wordStatus" role="status"></p>
    <div class="typeEditActions"><button id="cancelType">취소</button><button class="primary" id="applyType">글씨 적용</button></div>
    ${existing?'<button id="mergeType">꾸미기 층에 합치기</button>':''}</section></div>`)
  const pad=$('typePreview'),ctx=pad.getContext('2d'),area=$('wordText'),applyBtn=$('applyType')
  const factor=Math.min(1,1152/Math.max(paint.w,paint.h))
  pad.width=Math.max(1,Math.round(paint.w*factor));pad.height=Math.max(1,Math.round(paint.h*factor))
  const back=canvas(pad.width,pad.height),bg=back.getContext('2d'),base=existing?paint.output(false,false):art
  bg.drawImage(base,0,0,back.width,back.height)
  if(existing){base.width=base.height=1}
  area.value=t.text
  function update(){
   if(!pad.isConnected)return
   const lines=t.text.split('\n').length,valid=!!t.text.trim()&&lines<=6
   applyBtn.disabled=!valid
   if(existing){
    $('wordTop').disabled=!valid
    $('wordCopy').disabled=!valid||paint.words.size>=limit
    $('mergeType').disabled=!valid||doc.layers.locked[1]||!doc.layers.show[1]
   }
   $('wordStatus').textContent=lines>6?'여섯 줄까지 쓸 수 있어요.':existing&&(doc.layers.locked[1]||!doc.layers.show[1])?'합치려면 꾸미기 층을 보이게 하고 잠금을 풀어 주세요.':'레이어에서 다시 편집할 수 있어요. 긴 글은 화면에 맞춰 작아져요.'
   ctx.drawImage(back,0,0);ctx.save();ctx.scale(pad.width/paint.w,pad.height/paint.h)
   const shown={...t,text:valid?t.text:'글씨'}
   if(existing)for(const [key,word] of paint.words)draw(ctx,key===id?shown:word,paint.w,paint.h,key===id)
   else draw(ctx,shown,paint.w,paint.h,true)
   ctx.restore()
  }
  area.oninput=()=>{t.text=area.value.slice(0,240);update()}
  for(const [control,key] of [['typeBold','bold'],['typeItalic','italic'],['typeOutline','stroke']]){
   const b=$(control);b.setAttribute('aria-pressed',t[key])
   b.onclick=()=>{t[key]=!t[key];b.setAttribute('aria-pressed',t[key]);update()}
  }
  for(const [control,key] of [['wordColor','color'],['wordEdge','outline'],['typeFont','font'],['typeAlign','align']]){
   const b=$(control);b.value=t[key];b.oninput=b.onchange=()=>{t[key]=key==='font'?+b.value:b.value;if(key==='outline'){t.stroke=true;$('typeOutline').setAttribute('aria-pressed',true)}update()}
  }
  for(const [key,name,min,max,unit] of [['size','글씨 크기',12,560,'px'],['rotation','회전',-180,180,'°'],['opacity','진하기',5,100,'%']]){
   $('wordSliders').append(range('type'+key,name,t[key],min,max,unit,n=>{t[key]=n;update()}))
  }
  let drag=null
  const move=e=>{
   if(e.pointerId!==drag)return
   const b=pad.getBoundingClientRect()
   t.x=clamp((e.clientX-b.left)/b.width);t.y=clamp((e.clientY-b.top)/b.height);update()
  }
  pad.onpointerdown=e=>{if(e.button||drag!==null)return;e.preventDefault();drag=e.pointerId;pad.setPointerCapture(drag);move(e)}
  pad.onpointermove=move
  pad.onpointercancel=pad.onpointerup=pad.onlostpointercapture=e=>{if(e.pointerId===drag)drag=null}
  on('typeCenter',()=>{t.x=t.y=.5;update()})
  on('cancelType',()=>fromLayers?layerMenu():dialog.close())
  const initial=JSON.stringify(t)
  on('seeWords',()=>{
   if(initial===JSON.stringify(t)||confirm('적용하지 않은 글씨 변경을 취소하고 레이어를 볼까요?'))layerMenu()
  })
  applyBtn.onclick=()=>commit({kind:'set',value:{...t},id:id||newID()})
  if(existing){
   on('wordCopy',()=>commit({kind:'set',id:newID(),value:{...t,x:clamp(t.x+.04),y:clamp(t.y+.05)}}))
   on('wordDrop',()=>{if(confirm('이 글씨를 지울까요? 실행 취소로 되살릴 수 있어요.'))commit({kind:'drop',id})})
   on('wordTop',()=>commit({kind:'front',id,value:{...t}}))
   on('mergeType',()=>{
    if(!confirm('이 글씨를 꾸미기 층에 합칠까요? 합친 뒤에는 지우개로 지울 수 있어요. 다시 고치려면 실행 취소를 누르세요. 꾸미기 진하기와 도안 선이 적용돼요.'))return
    commit({kind:'merge',id,value:{...t}})
   })
  }
  update()
 }
 return {draw,render,apply,list,edit}
})()
on('textBtn',()=>Lettering.edit())
