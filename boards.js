'use strict'
// Each non-empty pigment channel is a run of exact float bits. Negative
// words count empty cells. No image resampling is used to save a board.
const Boards=(()=>{
 const key='paint-boards-v1',cap=14*1024*1024
 const cells=[224,352,528,704].map(w=>w*w*9/16)
 function encode(f){
  return {seq:f.seq,n:f.parts[0][1].length,parts:f.parts.map(([id,a])=>{
   const raw=new Uint32Array(a.buffer,a.byteOffset,a.length),out=new Int32Array(a.length)
   let n=0
   for(let i=0;i<a.length;){
    if(a[i]>0){out[n++]=raw[i++];continue}
    const start=i++
    while(i<a.length&&!(a[i]>0))i++
    out[n++]=start-i
   }
   const bytes=new Uint8Array(out.buffer,0,n*4)
   let str=''
   for(let i=0;i<bytes.length;i+=24576)str+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)))
   return [id,str,BrushIO.crc32(bytes)]
  })}
 }
 function decode(b){
  if(!b||!Pigment.valid(b.recipe)||!cells.includes(b.field?.n)||!Number.isSafeInteger(b.field.seq)||b.field.seq<0)throw Error('물감판 정보 오류')
  const {seq,n,parts}=b.field,ids=new Set()
  if(!Array.isArray(parts)||parts.length!==b.recipe.pigmentsQ4.filter(Boolean).length)throw Error()
  return {seq,parts:parts.map(([id,str,crc])=>{
   if(!Number.isInteger(id)||!b.recipe.pigmentsQ4[id]||ids.has(id)||typeof str!=='string'||str.length>n*6)throw Error()
   ids.add(id)
   const s=atob(str),bytes=new Uint8Array(s.length)
   for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i)
   if(BrushIO.crc32(bytes)!==crc)throw Error('물감판 손상')
   const words=new Int32Array(bytes.buffer),a=new Float32Array(n),bits=new Uint32Array(a.buffer)
   let k=0
   for(const v of words){
    if(v<0)k-=v
    else bits[k++]=v
    if(k>n)throw Error()
   }
   if(k!==n||!a.every(v=>Number.isFinite(v)&&v>=0&&v<1e9))throw Error()
   return [id,a]
  })}
 }
 function valid(b){
  try{
   if(!b||typeof b.id!=='string'||!/^[a-f0-9]{32}$/.test(b.id)||typeof b.name!=='string'||b.name.length>32||!Number.isSafeInteger(b.rev)||b.rev<1)return false
   if(b.thumb&&(!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(b.thumb)||b.thumb.length>120000))return false
   if(b.brush&&(!Array.isArray(b.brush.values)||b.brush.values.length>5||!b.brush.values.every(Number.isFinite)||typeof b.brush.id!=='string'||b.brush.id.length>100))return false
   if(b.pins&&(!Array.isArray(b.pins)||b.pins.length>2||!b.pins.every(pt=>pt===null||Array.isArray(pt)&&pt.length===2&&pt.every(x=>Number.isFinite(x)&&x>=0&&x<=1))))return false
   decode(b);return true
  }catch{return false}
 }
 function fits(list){return Array.isArray(list)&&list.length<=24&&JSON.stringify(list).length<=cap}
 function check(list){return fits(list)&&list.every(valid)}
 async function read(){
  if(!db)return []
  const rows=await transaction(false,s=>s.get(key))||[]
  if(!check(rows))throw Error('물감판을 읽지 못했어요')
  return rows
 }
 async function write(list){
  if(!db||!check(list))throw Error()
  await Journal.preferences(s=>s.put(list,key))
 }
 function snapshot(recipe,field,pins,thumb){
  return {id:newID(),rev:1,name:'최근 물감판',recipe,field:encode(field),pins,thumb}
 }
 return {read,write,check,valid,decode,snapshot,key,fits}
})()

async function boardLibrary(root,current,openBoard,previous){
 const panel=document.createElement('dialog')
 panel.className='boardBook';root.append(panel)
 panel.addEventListener('close',()=>panel.remove(),{once:true})
 panel.innerHTML='<p>물감판을 불러오는 중…</p>';panel.showModal()
 let list,undo=null,locked=false
 const node=id=>panel.querySelector('#bk-'+id)
 const button=(id,title)=>'<button id="bk-'+id+'">'+title+'</button>'
 const bind=(id,fn)=>{if(node(id))node(id).onclick=()=>{if(!locked)fn()}}
 try{list=await Boards.read()}catch{panel.innerHTML='<p>물감판을 읽을 수 없어요.</p>'+button('close','닫기');bind('close',()=>panel.close());return}
 async function commit(next,msg,deleted=null){
  if(!Boards.fits(next)){node('msg').textContent='보관함이 가득 찼어요. 다른 판을 정리해 주세요.';return}
  locked=true
  try{await Boards.write(next);list=next;undo=deleted;draw(msg)}
  catch{node('msg').textContent='저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요.'}
  finally{locked=false}
 }
 function draw(msg=''){
  panel.innerHTML='<header><strong>내 물감판 · '+list.length+'</strong>'+button('close','닫기')+'</header>'+
    (current?'<section><img alt="현재 판" id="bk-preview"><div><input id="bk-name" aria-label="새 물감판 이름" maxlength="32" placeholder="물감판 이름">'+button('store','새 판으로 저장')+'</div></section>':'')+
    (previous?button('back','직전 물감판으로 돌아가기'):'')+'<div class="bk-status"><span id="bk-msg" role="status"></span>'+(undo?button('undo','삭제 취소'):'')+'</div><div id="bk-list"></div>'
  node('msg').textContent=msg||(list.length?'판을 열면 현재 붓으로 바로 찍을 수 있어요.':'색 섞기에서 물감을 짠 뒤 여기에 담아 보세요.')
  bind('close',()=>panel.close())
  if(current){
   node('preview').src=current.thumb
   bind('store',()=>commit([{...current,id:newID(),rev:1,name:node('name').value.trim()||'나의 물감판 '+(list.length+1)},...list],'새 물감판을 저장했어요.'))
  }
  bind('back',()=>{panel.close();openBoard(previous)})
  bind('undo',()=>commit(undo,'삭제를 취소했어요.'))
  list.forEach((b,i)=>{
   const item=document.createElement('article')
   item.innerHTML='<button class="openBoard"><img alt=""><span></span><small>열기 ›</small></button><div class="bk-actions">'+button('rename'+i,'이름')+button('copy'+i,'복제')+(current?button('change'+i,'덮어쓰기'):'')+button('del'+i,'삭제')+'</div>'
   if(b.thumb)item.querySelector('img').src=b.thumb
   item.querySelector('span').textContent=b.name
   item.querySelector('button').onclick=()=>{if(!locked){panel.close();openBoard(b)}}
   node('list').append(item)
   const replace=value=>list.map((a,j)=>j===i?value:a)
   bind('copy'+i,()=>commit([{...b,name:b.name.slice(0,28)+' 사본',id:newID(),rev:1},...list],'판을 복제했어요.'))
   bind('rename'+i,()=>{
    const label=item.querySelector('span'),input=document.createElement('input')
    input.maxLength=32;input.value=b.name;input.setAttribute('aria-label','새 이름')
    item.querySelector('button').hidden=true;item.prepend(input);input.select()
    node('rename'+i).textContent='완료'
    bind('rename'+i,()=>commit(replace({...b,name:input.value.trim()||b.name,rev:b.rev+1}),'이름을 바꿨어요.'))
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)node('rename'+i).click()}
   })
   bind('del'+i,()=>commit(list.filter((a,j)=>i!==j),'보관함에서만 지웠어요.',list))
   bind('change'+i,()=>{
    node('change'+i).textContent='덮어쓰기 확인'
    bind('change'+i,()=>commit(replace({...current,id:b.id,name:b.name,rev:b.rev+1}),'현재 판으로 바꿨어요.'))
   })
  })
 }
 draw()
}
