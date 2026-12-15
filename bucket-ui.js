'use strict'
const SmartBucket=(()=>{
 const box=$('fillDialog'),message=$('fillMessage'),apply=$('fillApply')
 const key='impasto-fill-v1'
 let job=null,settings={sample:'visible',gap:2,level:1,preview:true}
 try{
  const saved=JSON.parse(window.localStorage.getItem(key))
  if(saved&&['visible','current'].includes(saved.sample)&&[0,1,2,3].includes(saved.gap)&&
    [0,1,2].includes(saved.level)&&typeof saved.preview==='boolean')settings=saved
 }catch{}
 const keys={sample:['visible','current'],level:[0,1,2],gap:[0,1,2,3]}
 function display(){
  for(const field in keys)keys[field].forEach((v,i)=>{
   $('fill-'+field+i).setAttribute('aria-pressed',settings[field]===v)
  })
  $('fillPreview').setAttribute('aria-checked',settings.preview)
  $('fillPreview').textContent=settings.preview?'켬':'끔'
 }
 function set(field,value){
  settings[field]=value;display()
  try{window.localStorage.setItem(key,JSON.stringify(settings))}catch{}
 }
 for(const field in keys)keys[field].forEach((v,i)=>on('fill-'+field+i,()=>set(field,v)))
 on('fillPreview',()=>set('preview',!settings.preview))
 display()
 function stop(){
  if(!job)return
  job.worker?.terminate();clearTimeout(job.timeout)
  if(job.overlay){job.overlay.remove();job.overlay.width=job.overlay.height=1}
  job=null
  if(box.open)box.close()
  apply.disabled=true
 }
 on('fillCancel',stop)
 box.oncancel=e=>{e.preventDefault();stop()}
 window.addEventListener('pagehide',stop)
 function fail(){
  stop();note('범위를 확인하지 못했어요. 설정을 바꿔 다시 시도해 주세요.',3400)
 }
 function snapshot(view,p){
  const {w,h,zones,layers}=view,seed=Math.floor(p.y)*w+Math.floor(p.x)
  const visible=settings.sample==='visible'
  const current=p.layer?view.extra?.[p.layer]:view
  const rgba=visible?view.ctx.getImageData(0,0,w,h).data:current?.rgb.slice()||new Uint8ClampedArray(w*h*4)
  const mask=new Uint8Array(w*h)
  if(visible){
   if(layers.show[0])mask.set(view.ink)
   for(const i of layers.order||[1]){
    const sheet=view.extra?.[i]
    if(!layers.show[i]||!sheet)continue
    const opaque=(i===1?layers.opacity:layers.strength[i])===100
    for(let k=0;k<mask.length;k++){
     if(sheet.ink[k])mask[k]=1
     else if(opaque&&sheet.rgb[4*k+3]===255)mask[k]=0
    }
   }
   if(view.words?.size&&view.letterCache){
    const text=view.letterCache.getContext('2d').getImageData(0,0,w,h).data
    for(let k=0;k<mask.length;k++)if(text[k*4+3]>32)mask[k]=1
   }
  }else if(current)mask.set(current.ink)
  if(zones)for(let i=0;i<mask.length;i++){
   if(!zones[i])mask[i]=1
   else if(zones[i]!==zones[seed])mask[i]=2
  }
  return {w,h,seed,rgba,mask,gap:settings.gap,tolerance:[14,40,70][settings.level],alpha:!visible&&!!p.layer}
 }
 function preview(j,result){
  const {w,h}=j.view,{mask,left,right,top,bottom}=result
  const c=j.overlay=canvas(right-left,bottom-top)
  c.id='fillOverlay';c.setAttribute('aria-hidden','true')
  Object.assign(c.style,{left:left/w*100+'%',top:top/h*100+'%',width:c.width/w*100+'%',height:c.height/h*100+'%'})
  const ctx=c.getContext('2d'),img=ctx.createImageData(c.width,c.height),out=img.data
  const [r,g,b]=j.p.color
  for(let y=top,k=0;y<bottom;y++)for(let x=left;x<right;x++,k+=4){
   if(mask[y*w+x]!==4)continue
   out[k]=r;out[k+1]=g;out[k+2]=b;out[k+3]=210
  }
  ctx.putImageData(img,0,0);$('frame').append(c)
 }
 function commit(){
  const j=job
  if(!j?.result)return
  const {view,p,result}=j
  if(view!==paint||view.layers.active!==p.layer||view.layers.locked[p.layer]||!view.layers.show[p.layer])return stop()
  try{
   p.region=result.region||FillRecord.encode(result,view.w,view.h)
   RecentPaint.begin(view)
   strike(p)
   const seq=[p]
   RecentPaint.commit(seq);historyList.push(seq);paintedSamples++;future=[]
  }catch{
   RecentPaint.clear();fail();replay();return
  }
  stop();controls();save();fx.play('bucket',soundParams(.5))
 }
 on('fillApply',commit)
 function ready(j,result){
  if(job!==j)return
  clearTimeout(j.timeout);j.worker?.terminate()
  if(!result){stop();note('선 위나 좁은 틈을 피해 안쪽을 눌러 주세요.',2300);return}
  j.result=result
  const portion=result.count/(j.view.w*j.view.h)
  const large=portion>=.60
  if(!large&&!settings.preview)return commit()
  const pct=portion<.01?'1% 미만':Math.round(portion*100)+'%'
  message.textContent=(large?'넓은 범위예요. 선이 열려 있나요?':'채울 범위')+' · '+pct
  $('fillTarget').textContent=sheetTitle(j.p.layer)+' 층에만 적용'
  box.classList.toggle('wideFill',large)
  try{preview(j,result)}catch{return fail()}
  apply.disabled=false;apply.hidden=false
 }
 function start(p){
  if(job)return
  const j=job={view:paint,p}
  drawer(false)
  message.textContent='채울 범위를 찾고 있어요…'
  $('fillTarget').textContent=sheetTitle(p.layer)+' 층'
  apply.hidden=apply.disabled=true
  box.classList.remove('wideFill');box.showModal()
  function fallback(){
   if(j!==job||j.fallback)return
   j.fallback=true;clearTimeout(j.timeout);j.worker?.terminate()
   let it
   function step(){
    if(j!==job)return
    try{
     it??=findPaintRegion(snapshot(j.view,p))
     const end=performance.now()+7
     do{
      const r=it.next()
      if(r.done)return ready(j,r.value)
     }while(performance.now()<end)
     setTimeout(step,0)
    }catch{fail()}
   }
   setTimeout(step,0)
  }
  setTimeout(()=>{
   if(job!==j)return
   if(!window.Worker)return fallback()
   let url
   try{
    const src=[findPaintRegion.toString(),buildFillRecord.toString(),`
     onmessage=e=>{
      const it=findPaintRegion(e.data)
      let r
      do{r=it.next()}while(!r.done)
      if(r.value)r.value.region=buildFillRecord().encode(r.value,e.data.w,e.data.h)
      postMessage(r.value,r.value?[r.value.mask.buffer]:[])
     }`].join('\n')
    url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}))
    const worker=j.worker=new Worker(url)
    worker.onerror=e=>{e.preventDefault();fallback()}
    worker.onmessage=e=>{if(!j.fallback)ready(j,e.data)}
    const data=snapshot(j.view,p)
    worker.postMessage(data,[data.rgba.buffer,data.mask.buffer])
    j.timeout=setTimeout(fallback,9000)
   }catch{fallback()}finally{if(url)URL.revokeObjectURL(url)}
  },0)
 }
 return {start,stop,get active(){return !!job}}
})()
