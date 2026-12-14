'use strict'
const sheetNames=['그림','꾸미기']
function sheetTitle(i){return doc.layers.names?.[i]||sheetNames[i]||('그림 '+i)}
function initSheets(){
 const state=doc.layers??{active:0,show:[true,true],locked:[false,false],opacity:100}
 doc.layers=paint.layers={...state,show:state.show.slice(),locked:state.locked.slice()}
 sheetIndicator()
}
function sheetIndicator(){
 const {active,show,locked}=doc.layers
 $('sheetName').textContent=active||doc.layers.names?.[0]?sheetTitle(active):'레이어'
 $('layerBtn').classList.toggle('on',active!==0)
 $('layerBtn').classList.toggle('blocked',!show[active]||locked[active])
 $('layerBtn').setAttribute('aria-label','레이어 · '+sheetTitle(active)+(!show[active]?' 숨김':locked[active]?' 잠김':''))
}
function canMark(){
 const {active,show,locked}=doc.layers
 if(show[active]&&!locked[active])return true
 note(sheetTitle(active)+' 층이 '+(!show[active]?'숨겨져 있어요. 눈을 눌러 주세요.':'잠겼어요. 자물쇠를 눌러 주세요.'),2600)
 layerMenu()
 return false
}
function sheetPreview(view,index){
 const source=index?paint.extra?.[index]:paint,factor=136/Math.max(paint.w,paint.h)
 const w=view.width=Math.max(1,Math.round(paint.w*factor)),h=view.height=Math.max(1,Math.round(paint.h*factor))
 if(!source)return
 const ctx=view.getContext('2d'),out=ctx.createImageData(w,h)
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
  const i=4*(Math.floor(y*paint.h/h)*paint.w+Math.floor(x*paint.w/w)),alpha=index?source.rgb[i+3]:255
  if(!alpha)continue
  for(let m=0;m<3;m++)out.data[k+m]=source.rgb[i+m]*255/alpha
  out.data[k+3]=alpha
 }
 ctx.putImageData(out,0,0)
}
function layerMenu(){
 if(!paint)return
 const state=doc.layers
 const ids=Atelier.indices(state).reverse()
 modal('레이어',`<div class="layersDesk"><section><div class="layerTools">
 <button id="newLayer">＋ 그림 층 추가</button><button id="openSelection"><b class="selectGlyph"></b>선택과 이동</button></div>
 <div class="layerRows">${ids.map(i=>`<div class="sheetRow" id="row${i}">
 <button id="selectLayer${i}"><span class="checkers"><canvas id="previewLayer${i}"></canvas></span><span><strong id="name${i}"></strong><small>${i?'투명한 그림 층':'배경 위에 그린 그림'}</small></span></button>
 <button id="eye${i}"></button><button id="lock${i}"></button></div>`).join('')}</div>
 <div id="opacityControl"></div>
 <div class="layerTools arrange"><button id="upLayer">위로</button><button id="downLayer">아래로</button><button id="cloneLayer">복제</button><button id="nameLayer">이름</button></div>
 <p id="layerStatus" role="status"></p><button id="finishLayers" class="primary">계속 그리기</button></section>
 <section><div id="wordList"></div>
 <div id="photoTools" ${doc.template||doc.manual&&doc.mode!=='photo'?'hidden':''}><button id="cutLayer">사진 배경 자동 제거</button><button id="paperToggle"></button></div>
 <button id="mergeVisible">보이는 층 합쳐 사본 만들기</button>
 <div class="layerTools danger"><button id="eraseSheet">이 층 비우기</button><button id="removeLayer">이 층 삭제</button></div>
 <p class="sheetHelp">그릴 층을 눌러요. 지우개와 선택은 그 층에만 적용돼요. 기본 두 층은 비울 수 있어요.</p></section></div>`)
 function extended(){
  if(!state.order)Object.assign(state,Atelier.state(state))
 }
 let pending=0
 function refresh(){
  for(const i of ids){
   $('name'+i).textContent=sheetTitle(i)
   $('row'+i).classList.toggle('chosen',state.active===i)
   $('selectLayer'+i).setAttribute('aria-pressed',state.active===i)
   for(const [id,v,label] of [['eye',state.show[i],['hidden','visible']],['lock',state.locked[i],['unlocked','locked']]]){
    const el=$(id+i)
    el.innerHTML=icon(label[+v])
    el.setAttribute('aria-pressed',v)
    el.title=sheetTitle(i)+' '+(id==='eye'?(v?'숨기기':'보이기'):(v?'잠금 풀기':'잠그기'))
    el.setAttribute('aria-label',el.title)
   }
  }
  const i=state.active,reason=state.locked[i]?'잠겨 있어요. 자물쇠를 눌러 풀어요.':!state.show[i]?'숨겨져 있어요. 눈을 눌러 보이게 해요.':''
  $('layerStatus').textContent=sheetTitle(i)+' 층'+(reason?'이 '+reason:'에 그려요. 보이는 층만 이미지에 담겨요.')
  $('eraseSheet').textContent=sheetTitle(i)+' 층 비우기'
  let hasInk=false
  for(let j=historyList.length-1;j>=0;j--){
   const p=historyList[j][0]
   if((p.layer??0)!==i||(p.letter&&p.letter.kind!=='merge'))continue
   if(p.edit?.kind==='order')continue
   hasInk=!p.clear&&!['add','remove'].includes(p.edit?.kind);break
  }
  $('eraseSheet').disabled=!!reason||!hasInk
  $('finishLayers').disabled=$('openSelection').disabled=!!reason
  $('removeLayer').disabled=i<2||state.locked[i]
  $('upLayer').disabled=!i||ids.indexOf(i)===0
  $('downLayer').disabled=!i||ids.indexOf(i)>=ids.length-2
  $('newLayer').disabled=$('cutLayer').disabled=ids.length>=6
  $('cloneLayer').disabled=ids.length>=6||!state.show[i]
  $('paperToggle').textContent=state.isolate?'원래 배경 보이기':'배경 대신 흰 종이'
  if(ids.length>=6)$('layerStatus').textContent+=' 그림 층은 최대 6개예요.'
  const opacity=range('layerOpacity','선택한 층 진하기',i===1?state.opacity:state.strength?.[i]??100,5,100,'%',v=>{
   if(i===1)state.opacity=v
   else{extended();state.strength[i]=v}
   if(!pending)pending=requestAnimationFrame(()=>{pending=0;if(doc.layers===state)paint.light()})
  })
  opacity.lastChild.onchange=()=>save()
  $('opacityControl').replaceChildren(opacity)
  if(typeof Lettering!=='undefined')Lettering.list()
  sheetIndicator()
 }
 for(const i of ids){
  sheetPreview($('previewLayer'+i),i)
  on('selectLayer'+i,()=>{state.active=i;refresh();save()})
  on('eye'+i,()=>{state.show[i]=!state.show[i];paint.light();refresh();save()})
  on('lock'+i,()=>{state.locked[i]=!state.locked[i];refresh();save()})
 }
 on('newLayer',()=>Atelier.change('add'))
 on('cloneLayer',()=>Atelier.change('duplicate'))
 on('removeLayer',()=>{if(confirm('선택한 층을 지울까요? 실행 취소로 되살릴 수 있어요.'))Atelier.change('remove')})
 on('upLayer',()=>Atelier.change('order',{step:1}))
 on('downLayer',()=>Atelier.change('order',{step:-1}))
 on('nameLayer',()=>{
  const i=state.active
  modal('층 이름','<input id="layerName" class="author" aria-label="층 이름" maxlength="20"><button id="renameLayer" class="primary">이름 적용</button><button id="noName">취소</button>')
  $('layerName').value=sheetTitle(i)
  on('renameLayer',()=>{extended();state.names[i]=$('layerName').value.trim().slice(0,20);save();layerMenu()})
  on('noName',layerMenu)
 })
 on('cutLayer',()=>CutPhoto.open())
 on('paperToggle',()=>{extended();state.isolate=!state.isolate;paint.light();refresh();save()})
 on('openSelection',()=>SelectionRoom.open())
 refresh()
 on('mergeVisible',()=>nextPage())
 on('finishLayers',()=>{dialog.close();original(false);save();note(sheetTitle(state.active)+' 층에 그려요')})
 on('eraseSheet',()=>{
  const i=state.active
  modal(sheetTitle(i)+' 층을 비울까요?','<p>다른 층과 배경은 남아요. 위쪽 실행 취소로 되돌릴 수 있어요.</p><button id="keepLayer" class="primary">그대로 두기</button><button id="clearLayer">이 층만 비우기</button>')
  on('keepLayer',layerMenu)
  on('clearLayer',()=>{
   if(paintedSamples>=600000)return nextPage()
   const p={...point({x:0,y:0},0,1),layer:i,r:1,tool:4,clear:true}
   paintedSamples++;RecentPaint.clear();historyList.push([p]);future=[];paint.impact(p);paint.light();controls();save();original(false);dialog.close()
   note('층을 비웠어요. 실행 취소로 되돌릴 수 있어요')
  })
 })
}
on('layerBtn',layerMenu)
