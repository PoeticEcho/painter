'use strict';
function download(blob,filename){let u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)}
(()=>{
const empty=()=>({ink:'#28232a',lines:[],width:.22,x:.95,y:.96})
const padW=1000,padH=330
let previewURL,includeInk=true,includeAuthor=false,revision=0
function release(){revision++;if(previewURL){URL.revokeObjectURL(previewURL);previewURL=null}}
dialog.addEventListener('close',release)
function line(ctx,points,color){
 if(!points.length)return
 ctx.strokeStyle=ctx.fillStyle=color;ctx.lineCap=ctx.lineJoin='round'
 let last=points[0]
 for(let pt of points){
  let r=2+3.5*pt[2];ctx.lineWidth=r*2;ctx.beginPath();ctx.moveTo(last[0],last[1]);ctx.lineTo(pt[0],pt[1]);ctx.stroke()
  ctx.beginPath();ctx.arc(pt[0],pt[1],r,0,tau);ctx.fill();last=pt
 }
}
function inkImage(s){
 let lx=padW,ly=padH,rx=0,ry=0
 for(let stroke of s.lines)for(let [x,y] of stroke){lx=Math.min(lx,x);ly=Math.min(ly,y);rx=Math.max(rx,x);ry=Math.max(ry,y)}
 lx=Math.max(0,Math.floor(lx)-7);ly=Math.max(0,Math.floor(ly)-7)
 let c=canvas(Math.max(1,Math.min(padW,Math.ceil(rx)+8)-lx),Math.max(1,Math.min(padH,Math.ceil(ry)+8)-ly)),ctx=c.getContext('2d')
 ctx.translate(-lx,-ly);s.lines.forEach(pts=>line(ctx,pts,s.ink));return c
}
function rect(s,w,h,img){
 let width=Math.min(w*s.width,h*.72*img.width/img.height),height=width*img.height/img.width
 return {x:(w-width)*s.x,y:(h-height)*s.y,w:width,h:height}
}
window.refreshSignature=()=>{
 const el=$('signatureLayer'),s=doc?.signature;el.hidden=!s
 if(!s)return
 let img=inkImage(s),r=rect(s,art.width,art.height,img)
 el.src=img.toDataURL();el.style.left=r.x/art.width*100+'%';el.style.top=r.y/art.height*100+'%';el.style.width=r.w/art.width*100+'%';el.style.height=r.h/art.height*100+'%'
}
function metadata(){
 modal('작가 기록','<label for="authorName">PNG에 넣을 작가명 또는 필명</label><input id="authorName" class="author" maxlength="80" placeholder="예: 재빠른참외" autocomplete="off"><p>실명 대신 별명을 써 보세요. PNG 파일에 작가명, 작품 ID, 내보낸 시각을 기록합니다. 그림에는 표시되지 않아요. 비워두면 기록을 넣지 않습니다.</p><button class="primary" id="applyAuthor">기록 설정 저장</button>')
 $('authorName').value=doc.author||''
 on('applyAuthor',()=>{doc.author=$('authorName').value.replace(/[\u0000-\u001f\u007f]/g,'').trim();includeAuthor=!!doc.author;save();sharing()})
}
function editor(s){
 modal('손서명','<small>손가락이나 펜으로 서명하세요. 체크무늬는 투명 영역입니다.</small><canvas id="sigPad" width="1000" height="330" aria-label="손서명 입력 영역"></canvas><div class="sigRow"><label class="customInk">잉크<input id="sigColor" type="color"></label><button id="backStroke">한 획 취소</button><button id="clearSig">다시 쓰기</button></div><button class="primary" id="locate">작품에 배치</button><button id="backShare">취소</button>')
 const c=$('sigPad'),ctx=c.getContext('2d');let active=null
 const redraw=()=>{ctx.clearRect(0,0,padW,padH);s.lines.forEach(p=>line(ctx,p,s.ink));$('locate').disabled=$('backStroke').disabled=$('clearSig').disabled=!s.lines.length}
 let input
 function point(e){PenInput.update(input,e);const r=c.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width)*padW,clamp((e.clientY-r.top)/r.height)*padH,clamp(input.value??.55,.1,1)]}
 c.onpointerdown=e=>{if(active!==null||e.button!==0||PenInput.ignore(e))return;e.preventDefault();input=PenInput.begin(e);active=e.pointerId;c.setPointerCapture(active);s.lines.push([point(e)]);redraw()}
 c.onpointermove=e=>{if(active!==e.pointerId)return;const pts=s.lines.at(-1);let samples=e.getCoalescedEvents?.();for(const ev of samples?.length?samples:[e]){let pt=point(ev),last=pts.at(-1);if(Math.hypot(last[0]-pt[0],last[1]-pt[1])<.65)continue;pts.push(pt);line(ctx,[last,pt],s.ink)}}
 c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{if(active===e.pointerId)active=null}
 $('sigColor').value=s.ink;$('sigColor').oninput=e=>{s.ink=e.target.value;redraw()}
 on('backStroke',()=>{s.lines.pop();redraw()});on('clearSig',()=>{s.lines=[];redraw()});on('locate',()=>place(s));on('backShare',sharing);redraw()
}
function place(s){
 modal('서명 배치','<div class="placebox"><canvas id="placeArt" aria-label="서명 위치 조정"></canvas></div><p>서명을 끌거나 원하는 곳을 탭하세요.</p><div id="scaleRow"></div><button class="primary" id="stamp">서명 적용</button><button id="rewrite">서명 다시 편집</button>')
 let img=inkImage(s),c=$('placeArt'),size=900/Math.max(art.width,art.height)
 c.width=Math.max(1,Math.round(art.width*size));c.height=Math.max(1,Math.round(art.height*size));let ctx=c.getContext('2d'),bg=canvas(c.width,c.height);bg.getContext('2d').drawImage(art,0,0,c.width,c.height)
 function draw(){let r=rect(s,c.width,c.height,img);ctx.drawImage(bg,0,0);ctx.drawImage(img,r.x,r.y,r.w,r.h)}
 let drag=null
 function xy(e){let r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]}
 function move(e){if(!drag||e.pointerId!==drag.id)return;let [x,y]=xy(e),r=rect(s,c.width,c.height,img);s.x=clamp((x-drag.x)/(c.width-r.w));s.y=clamp((y-drag.y)/(c.height-r.h));draw()}
 c.onpointerdown=e=>{if(drag||e.button!==0)return;e.preventDefault();let [x,y]=xy(e),r=rect(s,c.width,c.height,img),hit=x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h
 drag={id:e.pointerId,x:hit?x-r.x:r.w*.5,y:hit?y-r.y:r.h*.5};c.setPointerCapture(e.pointerId);move(e)}
 c.onpointermove=move;c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
 $('scaleRow').append(range('signatureScale','서명 너비',Math.round(s.width*100),5,65,'%',v=>{s.width=v/100;draw()}))
 on('stamp',()=>{doc.signature=s;includeInk=true;window.refreshSignature();save();sharing()});on('rewrite',()=>editor(s));draw()
}
function toBlob(c,mime='image/png'){return new Promise((res,rej)=>c.toBlob(b=>b&&b.type===mime?res(b):rej(Error('encode')),mime,.94))}
let output
function geometry(source){
 const swap=output.angle%180!==0,w=swap?source.height:source.width,h=swap?source.width:source.height
 const ratio=output.crop||w/h
 const width=Math.max(1,Math.round(Math.min(w,h*ratio))),height=Math.max(1,Math.round(Math.min(h,w/ratio)))
 const x=Math.round((w-width)*output.offset),y=Math.round((h-height)*output.offset)
 return {width,height,x,y,w,h}
}
function transform(source,signature){
 const {w,h,width,height,x,y}=geometry(source)
 if(!signature&&output.size===1&&!output.crop&&!output.flip&&!output.angle)return source
 const c=canvas(Math.max(1,Math.round(width*output.size)),Math.max(1,Math.round(height*output.size))),ctx=c.getContext('2d')
 if(output.size===1&&!output.crop&&!output.flip&&!output.angle)ctx.drawImage(source,0,0)
 else{
  ctx.save();ctx.imageSmoothingQuality='high';ctx.scale(c.width/width,c.height/height)
  ctx.translate(w/2-x,h/2-y)
  if(output.flip)ctx.scale(-1,1)
  ctx.rotate(output.angle*Math.PI/180);ctx.drawImage(source,-source.width/2,-source.height/2);ctx.restore()
 }
 if(signature){
  const img=inkImage(signature),r=rect(signature,c.width,c.height,img)
  ctx.drawImage(img,r.x,r.y,r.w,r.h)
 }
 return c
}
function sharing(){
 release()
 modal('이미지 저장 · 공유',`<div class="exportRoom"><section>
 <div class="exportPaper" id="exportPaper"><img id="preview" hidden alt="내보낼 작품"></div>
 <p id="status" role="status">이미지 준비 중…</p>
 <div class="exportBar"><button id="rotateImg">↻ 90° 회전</button><button id="flipImg">좌우 반전</button><button id="resetImg">원래대로</button></div>
 <div class="exportFields"><label>자르기<select id="exportCrop"><option value="0">전체</option><option value="1">정사각형</option><option value="1.3333333333">가로 4:3</option><option value=".75">세로 3:4</option><option value="1.7777777778">가로 16:9</option><option value=".5625">세로 9:16</option></select></label>
 <label>크기<select id="exportScale"><option value="1">100%</option><option value=".75">75%</option><option value=".5">50%</option><option value=".25">25%</option></select></label></div>
 <label id="cropShift" hidden>잘라낼 위치<input type="range" min="0" max="100" value="50" id="cropOffset"></label>
 <small>완성 이미지에만 적용해요. 서명은 변환 후에 얹어요.</small></section>
 <section><div class="exportBar" aria-label="파일 형식">
 <button id="asPng">PNG</button><button id="asClear">투명 PNG</button><button id="asJpg">JPG</button></div><p id="formatHint"></p>
 <div class="sigRow"><button id="addSig"></button><button id="authorBtn">작가 기록</button></div>
 <div id="sigOps" class="sigRow"><button id="editInk">서명 다시 쓰기</button><button id="saveInk">서명만 PNG</button><button id="removeInk">서명 삭제</button></div>
 <div id="exportChoices"><strong>이번 이미지에 담을 내용</strong>
 <label id="inkChoice"><input type="checkbox" id="includeInk">손서명 표시</label>
 <label id="creditChoice"><input type="checkbox" id="includeAuthor">작가 기록 넣기</label>
 <small id="creditStatus"></small></div>
 <div class="sigRow exportActions"><button id="copyImg" disabled>이미지 복사</button><button id="download" class="primary" disabled>PNG 저장</button></div>
 <button id="send" hidden>다른 앱으로 공유</button><small>글씨를 계속 고치려면 저장에서 .impasto 파일을 만드세요.</small></section></div>`)
 const preview=$('preview'),status=$('status'),s=doc.signature
 const ink=$('includeInk'),author=$('includeAuthor'),copy=$('copyImg'),downloadBtn=$('download'),send=$('send')
 $('addSig').textContent=s?'서명 위치·크기':'＋ 서명 추가';$('sigOps').hidden=!s
 $('inkChoice').hidden=!s;$('creditChoice').hidden=!doc.author
 $('exportChoices').hidden=!s&&!doc.author
 ink.checked=!!s&&includeInk;author.checked=!!doc.author&&includeAuthor
 const formats={asPng:'PNG',asClear:'투명 PNG',asJpg:'JPG'}
 for(const key of Object.keys(formats))on(key,()=>{output.format=key;return render()})
 const size=$('exportScale'),crop=$('exportCrop'),shift=$('cropOffset')
 const sync=()=>{size.value=output.size;crop.value=output.crop;shift.value=Math.round(output.offset*100)}
 sync()
 size.onchange=()=>{output.size=+size.value;return render()}
 crop.onchange=()=>{output.crop=+crop.value;output.offset=.5;shift.value=50;return render()}
 shift.onchange=()=>{output.offset=+shift.value/100;return render()}
 on('rotateImg',()=>{output.angle=(output.angle+90)%360;return render()})
 on('flipImg',()=>{output.flip=!output.flip;return render()})
 on('resetImg',()=>{output={...output,size:1,angle:0,flip:false,crop:0,offset:.5};sync();return render()})
 const clone=()=>JSON.parse(JSON.stringify(s||empty()))
 on('addSig',()=>s?place(clone()):editor(empty()));on('editInk',()=>editor(clone()))
 on('saveInk',async()=>download(await toBlob(inkImage(s)),'impasto-signature.png'))
 on('removeInk',()=>{
  if(!confirm('작품에서 서명을 지울까요? 이번에만 빼려면 손서명 표시를 꺼 주세요.'))return
  delete doc.signature;window.refreshSignature();save();sharing()
 })
 on('authorBtn',metadata)
 ink.onchange=()=>{includeInk=ink.checked;return render()}
 author.onchange=()=>{includeAuthor=author.checked;return render()}
 async function render(){
  release()
  const current=revision,visible=()=>current===revision&&preview.isConnected&&dialog.open
  const jpg=output.format==='asJpg',clear=output.format==='asClear',type=formats[output.format]
  const filename=jpg?'Impasto.jpg':clear?'Impasto-transparent.png':'Impasto.png'
  const signature=ink.checked?s:null,by=!jpg&&author.checked?doc.author:''
  for(const key of Object.keys(formats))$(key).setAttribute('aria-pressed',output.format===key)
  $('flipImg').setAttribute('aria-pressed',output.flip)
  $('cropShift').hidden=!output.crop
  $('creditChoice').hidden=jpg||!doc.author;$('authorBtn').disabled=jpg
  $('exportChoices').hidden=!s&&(jpg||!doc.author)
  $('exportPaper').classList.toggle('alpha',clear)
  $('formatHint').textContent=clear?'체크무늬는 투명해요. 배경 사진·종이·밑칠·도안 선을 빼고, 오린 사진과 보이는 그림·글씨를 담아요.':jpg?'사진에 알맞은 가벼운 이미지예요. 배경이 포함되며 작가 기록은 빠져요.':'배경과 보이는 층을 그대로 담아요. 작가 기록을 추가할 수 있어요.'
  downloadBtn.textContent=type+' 저장'
  copy.textContent=jpg?'이미지 복사 (PNG)':'이미지 복사'
  copy.disabled=downloadBtn.disabled=true;send.hidden=preview.hidden=true
  copy.onclick=downloadBtn.onclick=send.onclick=null
  $('creditStatus').textContent=(by?'파일에서 읽을 수 있어요 · '+by+' · 작품 ID · 내보낸 시각':'작가 기록을 넣지 않아요.')+' 원본은 그대로예요.'
  status.textContent=type+' 준비 중…'
  let c=art,source=art
  try{
   if(clear)source=paint.output(true)
   c=transform(source,signature)
   if(by&&!doc.workId){doc.workId=newID();save()}
   const blob=jpg?await toBlob(c,'image/jpeg'):await PngCredits.add(await toBlob(c),by,doc.workId,new Date().toISOString())
   if(!visible())return
   preview.onload=()=>{if(visible())preview.hidden=false}
   preview.src=previewURL=URL.createObjectURL(blob)
   status.textContent=c.width+' × '+c.height+' px · '+filename+(signature?' · 서명 포함':'')+(by?' · 작가 기록 포함':'')
   downloadBtn.disabled=false;downloadBtn.onclick=()=>download(blob,filename)
   const copyBlob=jpg?await toBlob(c):blob
   if(!visible())return
   copy.disabled=false;copy.onclick=async()=>{
    try{if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error();await navigator.clipboard.write([new ClipboardItem({'image/png':copyBlob})]);if(visible())status.textContent='이미지를 복사했어요.'}
    catch{if(visible())status.textContent='이 환경에서는 복사할 수 없어요. PNG 저장을 이용하세요.'}
   }
   if(canSendFile(blob,filename)){
    const f=new File([blob],filename,{type:blob.type})
    send.hidden=false
    send.onclick=async()=>{
     if(!confirm('다른 앱으로 완성 그림을 보내요. 어른과 함께 그림 속 얼굴, 이름, 서명을 확인했나요?'))return
     try{await navigator.share({files:[f]})}catch(e){if(visible()&&e.name!=='AbortError')status.textContent='저장 버튼을 이용해 주세요.'}
    }
   }
  }catch{if(visible())status.textContent='이미지를 준비하지 못했어요. 창을 닫고 다시 시도해 주세요.'}
  finally{
   if(c!==art)c.width=c.height=1
   if(source!==art&&source!==c)source.width=source.height=1
  }
 }
 return render()
}
on('share',()=>{output={format:'asPng',size:1,angle:0,flip:false,crop:0,offset:.5};includeInk=true;includeAuthor=false;return sharing()})
})()
