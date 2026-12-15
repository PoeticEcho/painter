'use strict'
// v5 containers wrap a validated v1–v4, v6, v7, v8, v9 or v10 document. User brush tips require schema v4.
// Local album identities are not portable. Each import gets its own entry.
const projectOpLimit=600000
// Read dimensions before handing untrusted image bytes to the browser decoder.
function imageBounds(bytes,maxPixels=24000000,maxSide=8192){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 function accept(w,h,type){
  if(!w||!h||w*h>maxPixels||Math.max(w,h)>maxSide)throw Error('이미지가 너무 커요. 크기를 줄여 주세요.')
  return type
 }
 if(bytes.length>=33&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(8)===13&&v.getUint32(12)===0x49484452)
  return accept(v.getUint32(16),v.getUint32(20),'png')
 if(bytes.length>=4&&v.getUint16(0)===0xffd8){
  let i=2
  while(i+8<bytes.length&&bytes[i++]===255){
   while(bytes[i]===255)i++
   const marker=bytes[i++]
   if(marker===218||marker===217||i+7>bytes.length)break
   const n=v.getUint16(i)
   if(n<2||i+n>bytes.length)break
   if([192,193,194].includes(marker)&&n>=8)return accept(v.getUint16(i+5),v.getUint16(i+3),'jpeg')
   i+=n
  }
 }
 throw Error('일반 JPG 또는 PNG 파일을 골라 주세요.')
}
function embeddedImage(src,small=false){
 const comma=src.indexOf(',')
 if(comma<0||src.length>(small?300000:40*1048576))throw Error('그림 파일의 크기를 확인해 주세요.')
 const header=src.slice(comma+1,comma+1+(src.startsWith('data:image/png;')?48:1398100))
 const bytes=Uint8Array.from(atob(header),x=>x.charCodeAt(0))
 const type=imageBounds(bytes,small?262144:16777216,small?512:8192)
 if(src.slice(0,comma)!=='data:image/'+type+';base64'||small&&type!=='jpeg')throw Error('이미지 형식이 맞지 않아요.')
}

function deskState(){
 const sizes=settings.map(s=>s.slice())
 const stamp=magic.startsWith('stamp'),special=Object.hasOwn(specials,magic)
 const toys={kind:stamp||special?magic:'',stampSize:stamp?settings[5][0]:stampSize,stampTint,stampTrail,lastStamp,
  sizes:{...wonderSizes,...(special?{[magic]:settings[5][0]}:{})}}
 if(stamp||special)sizes[5][0]=penSize
 return {...(typeof PaintBridge!=='undefined'&&PaintBridge.snapshot()?{paletteBoard:PaintBridge.snapshot()}:{}),...(typeof playRoom!=='undefined'&&playRoom?.mode?{playMode:playRoom.mode}:{}),...(typeof loadedPaint!=="undefined"&&loadedPaint?{paintRecipe:loadedPaint}:{}),...(isShape()?{shape:{kind:magic,regular,solid}}:{}),...(activeNib==='custom'?{selectedTip}:{}),sizeLimits:{...sizeLimits},toys,activeNib,nibSizes:{...nibSizes,[activeNib]:sizes[5][0]},settings:sizes,tool,color,family,lastImpact,future}
}
function restoreDesk(state){
 sizeLimits={...state.sizeLimits}
 if(state.activeNib==='custom')selectedTip=state.selectedTip
 activeNib=state.activeNib;nibSizes={...state.nibSizes};settings=state.settings.map(v=>v.slice())
 family=state.family;lastImpact=state.lastImpact
 setColor(state.color);selectTool(state.tool)
 const t=state.toys
 if(t){
  stampSize=t.stampSize;stampTint=t.stampTint;stampTrail=t.stampTrail
  lastStamp=t.lastStamp;wonderSizes={...startingSizes,...t.sizes}
  $('stampTool').innerHTML=stickerSVG(lastStamp)+'도장'
  if(t.kind)activate(t.kind,true)
 }
 if(state.shape){
  regular=state.shape.regular;solid=state.shape.solid;activate(state.shape.kind,true)
 }
 if(state.paintRecipe&&Pigment.valid(state.paintRecipe)&&paintNibActive()){loadedPaint=state.paintRecipe;selectTool(tool)}
 future=state.future;if(state.paletteBoard)PaintBridge.bind(state.paletteBoard);playRoom?.restore(state.playMode||'');controls()
}
function layered(data,actions,future=[]){
 return !!data.layers?.order||actions.some(g=>g[0]?.edit)||future.some(g=>g[0]?.edit)
}
function hasRegion(a,b=[]){return a.some(g=>g[0]?.region)||b.some(g=>g[0]?.region)}
function hasWords(actions,future=[]){
 return actions.some(g=>g[0]?.letter)||future.some(g=>g[0]?.letter)
}
function projectData(title){
 if(typeof PaintBridge!=='undefined')PaintBridge.flush?.()
 const data={...doc,title}
 delete data.uid;delete data.initial
 const desk=deskState()
 if(!data.tips?.length){
  delete desk.sizeLimits['nib-custom'];delete desk.nibSizes.custom
 }
 return {format:'Impasto',version:desk.paletteBoard||[historyList,desk.future||[]].some(a=>a.some(g=>g[0]?.band))?12:hasPlay(historyList,desk)?11:hasPaint(historyList,desk)?10:hasRegion(historyList,desk.future)?9:data.rosette||data.starSky?8:layered(data,historyList,desk.future)?7:hasWords(historyList,desk.future)?6:data.tips?.length?4:3,doc:data,actions:historyList,desk}
}
function checkProject(obj){
 const need=ok=>{if(!ok)throw Error('invalid project')}
 const number=(v,min=0,max=1)=>Number.isFinite(v)&&v>=min&&v<=max
 const integer=(v,min,max)=>Number.isInteger(v)&&number(v,min,max)
 const tint=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)
 const nib=v=>typeof v==='string'&&Object.hasOwn(nibs,v)
 const xy=p=>number(p.x,-4096,4096)&&number(p.y,-4096,4096)
 need(obj?.format==='Impasto'&&[1,2,3,4,6,7,8,9,10,11,12].includes(obj.version))
 const {doc:d,desk:s}=obj
 need(d&&s&&typeof d==='object'&&!Array.isArray(d)&&typeof s==='object'&&!Array.isArray(s))
 if(s.paintRecipe!==undefined)need(obj.version>=10&&Pigment.valid(s.paintRecipe)&&takesPaint(s.tool,s.activeNib)&&s.color===Pigment.css(s.paintRecipe.pigmentsQ4))
 if(d.rosette!==undefined)need(obj.version>=8&&Patterns.valid(d.rosette))
 if(d.starSky!==undefined)need(obj.version>=8&&Patterns.validSky(d.starSky))
 const wide=obj.version>=3
 if(obj.version===4||obj.version>=6&&d.tips!==undefined){
  need(Array.isArray(d.tips)&&d.tips.length>0&&d.tips.length<=128&&d.tips.every(BrushIO.valid))
 }else need(d.tips===undefined)
 const isTip=i=>!!d.tips&&integer(i,0,d.tips.length-1)
 // Validate historical radii against absolute tool capacities, even when a
 // smaller user preference was saved after the stroke was made.
 const radiusCap=[0,1,2,3,4,5,6].map(i=>maxWidth(i)*(i===5 ? .5 : i===4 ? .55 : 1.3))
 const limits=wide?s.sizeLimits:{}
 need(limits&&typeof limits==='object'&&!Array.isArray(limits))
 for(const [key,n] of Object.entries(limits)){
  const impact=/^tool[0-3]$/.test(key)
  need(impact||key==='nib-custom'||key==='tool4'||key==='stamp'||key.startsWith('nib-')&&nib(key.slice(4))||
    key.startsWith('wonder-')&&Object.hasOwn(specials,key.slice(7)))
  need(sizeSteps.includes(n)&&n<=maxWidth(impact?0:5))
 }
 const maxFor=(key,i=5)=>wide?(limits[key]??(i<4?280:480)):280
 if(obj.version>=7&&d.layers?.order){need(Atelier.valid(d.layers))}
 else if(d.layers!==undefined){
  need(!d.layers.order&&!d.layers.strength&&!d.layers.names&&!d.layers.isolate)
  const l=d.layers
  need(integer(l.active,0,1)&&integer(l.opacity,5,100))
  for(const a of [l.show,l.locked])need(Array.isArray(a)&&a.length===2&&a.every(b=>typeof b==='boolean'))
 }
 if(s.shape!==undefined){
  need(s.shape&&s.tool===5&&!s.toys?.kind&&['line','oval','box','triangle'].includes(s.shape.kind))
  need(typeof s.shape.regular==='boolean'&&typeof s.shape.solid==='boolean')
 }
 const toys=s.toys
 if(toys!==undefined){
  need(typeof toys.lastStamp==='string'&&Object.hasOwn(motifs,toys.lastStamp))
  need(integer(toys.stampSize,1,maxFor('stamp'))&&typeof toys.stampTint==='boolean'&&typeof toys.stampTrail==='boolean')
  need(typeof toys.kind==='string'&&(!toys.kind||s.tool===5&&(Object.hasOwn(specials,toys.kind)||toys.kind.startsWith('stamp:')&&Object.hasOwn(motifs,toys.kind.slice(6)))))
  if(toys.kind==='starshower'||toys.kind==='mandala')need(obj.version>=8&&(toys.kind==='starshower'?d.starSky:d.rosette))
  for(const key of Object.keys(specials)){
   if((key==='mandala'||key==='starshower')&&toys.sizes[key]===undefined&&toys.kind!==key)continue
   need(integer(toys.sizes[key],1,maxFor('wonder-'+key)))
  }
 }
 need(typeof d.title==='string'&&d.title.length>0&&d.title.length<=256&&tint(d.paper)&&integer(d.cols,12,180))
 need(['paper','photo','ref','burst','oil'].includes(d.mode))
 const sample=/^(frog|rabbit)\.webp$/.test(d.src)
 const page=/^assets\/([a-z]+)\.svg$/.exec(d.src)
 const builtIn=!!page&&Object.hasOwn(typeof pages==='undefined'?{cat:1,whale:1,orbit:1,wings:1}:pages,page[1])
 const template=builtIn||d.template===true&&d.manual===true&&d.src?.startsWith?.('data:image/png;base64,')===true
 need(typeof d.src==='string'&&(sample||template||/^data:image\/(?:png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(d.src)))
 if(!sample&&!builtIn)embeddedImage(d.src)
 need(d.ref==null||sample&&d.ref===d.src.replace('.webp','-art.webp'))
 need(d.mode!=='ref'||d.ref)
 need(!!d.template===template&&(!template||d.mode==='photo'))
 need(d.idea==null||integer(d.idea,0,prompts.length-1))
 need(d.author==null||typeof d.author==='string'&&d.author.length<=128)
 need(d.workId==null||typeof d.workId==='string'&&/^[0-9a-f]{32}$/.test(d.workId))
 if(d.signature){
  const g=d.signature
  need(tint(g.ink)&&number(g.x)&&number(g.y)&&number(g.width,.05,.65)&&Array.isArray(g.lines)&&g.lines.length)
  let count=0
  for(const line of g.lines){
   need(Array.isArray(line)&&line.length)
   for(const v of line)need(++count<=150000&&Array.isArray(v)&&v.length===3&&number(v[0],0,1000)&&number(v[1],0,330)&&number(v[2]))
  }
 }
 need((nib(s.activeNib)||s.activeNib==='custom'&&isTip(s.selectedTip))&&integer(s.tool,0,6)&&integer(s.lastImpact,0,3)&&['draw','impact'].includes(s.family))
 need(tint(s.color)||s.color===null&&!d.manual&&s.tool!==6)
 if(s.activeNib==='custom'||s.nibSizes.custom!==undefined)need(integer(s.nibSizes.custom,1,maxFor('nib-custom')))
 for(const name of Object.keys(nibs))need(integer(s.nibSizes[name],1,maxFor('nib-'+name)))
 need(Array.isArray(s.settings)&&s.settings.length===7)
 s.settings.forEach((v,i)=>{
  need(Array.isArray(v)&&v.length===configs[i].length&&integer(v[0],minWidth(i),i===6?0:maxFor(i===5?'nib-'+s.activeNib:'tool'+i,i)))
  need(v.slice(1).every(k=>integer(k,0,100)))
 })
 let count=0,edits=0,changes=0,refinements=0
 if(s.paletteBoard!==undefined)need(obj.version===12&&Boards.valid(s.paletteBoard))
 if(s.playMode!==undefined)need(obj.version>=11&&['manual','source'].includes(s.playMode))
 let hasRef=false,refBytes=0,refCount=0
 const liveSheets=new Set([0,1])
 const live=new Set()
 need(Array.isArray(s.future)&&s.future.length<=projectOpLimit)
 for(const stack of [obj.actions,s.future.slice().reverse()]){
  if(stack!==obj.actions&&obj.version>=7){
   if(s.playMode==='source')need(hasRef)
   const current=Atelier.indices(d.layers||{})
   need(current.length===liveSheets.size&&current.every(i=>liveSheets.has(i)))
  }
  need(Array.isArray(stack))
  for(const group of stack){
   need(Array.isArray(group)&&group.length)
   for(const p of group){
    if(++count>projectOpLimit)throw Error('60만 점을 넘었어요. 새 종이에 이어 그려 주세요.')
    need(p&&integer(p.tool,0,6)&&integer(p.cols,12,180)&&xy(p))
    need(number(p.a,-7,7)&&number(p.power)&&number(p.vis)&&number(p.splash)&&number(p.r,0,wide?radiusCap[p.tool]:366)&&integer(p.seed,0,4294967295))
    need(p.color===null||Array.isArray(p.color)&&p.color.length===3&&p.color.every(v=>number(v,0,255)))
    need(p.tool!==6||p.color)
    const coatedTip=p.tool<4&&!p.nib&&p.tip===undefined||p.tool===5&&isTip(p.tip)&&!p.nib
    if(p.recipe!==undefined)need(obj.version>=10&&(coatedTip||p.tool===5&&p.nib==='water')&&p.color&&Pigment.valid(p.recipe)&&!p.shape&&!p.stamp&&!p.prism&&!p.ribbon&&!p.edit&&!p.letter&&!p.clear)
    if(p.spent!==undefined)need(coatedTip&&p.recipe?.material==='oil'&&p.recipe.brush.finite&&number(p.spent,0,1e10))
    if(p.region!==undefined){
     need(obj.version>=9&&group.length===1&&p.tool===6&&p.region&&!p.edit&&!p.letter)
     FillRecord.scan(p.region)
    }
    need(p.from==null||xy(p.from));need(p.nib==null||nib(p.nib))
    need(p.zone==null||integer(p.zone,0,4194304))
    need(p.tool===6||p.r>0)
    if(p.band!==undefined)need(obj.version===12&&p.band===true&&[1,2].includes(p.tool)&&p.from&&typeof p.begin==='boolean'&&number(p.r0,.5,wide?radiusCap[p.tool]:366)&&(p.startInk===null||Array.isArray(p.startInk)&&p.startInk.length===3&&p.startInk.every(v=>number(v,0,255))))
    if(p.r0!==undefined)need((p.tool===5||p.band)&&p.from&&number(p.r0,.5,wide?radiusCap[p.tool]:366)&&!p.shape&&!p.stamp&&!p.ribbon&&!p.prism)
    if(p.prism!==undefined){
     need(obj.version>=8&&d.starSky&&p.tool===5&&p.color&&!p.nib&&!p.edit&&!p.letter&&!p.ribbon&&!p.shape&&!p.stamp&&p.tip===undefined)
     const u=p.prism
     need(Array.isArray(u)&&u.length===3&&number(u[0],0,360)&&number(u[1],0,18000)&&integer(u[2],0,4))
    }
    if(p.sweep!==undefined)need(p.sweep===true&&p.tool===5&&p.from&&typeof p.begin==='boolean'&&
     (p.spectrum!==undefined||['marker','pencil','water'].includes(p.nib))&&
     !p.shape&&!p.stamp&&!p.ribbon&&!p.prism&&!p.edit&&!p.letter&&p.tip===undefined&&number(p.power0))
    if(p.power0!==undefined)need(p.sweep===true)
    if(p.spectrum!==undefined)need(p.sweep&&!p.nib&&!p.recipe&&p.color&&number(p.spectrum,0,660))
    if(p.pose!==undefined)need((p.sweep||coatedTip)&&p.recipe?.brush?.split&&Array.isArray(p.pose)&&p.pose.length===6&&
     p.pose.every((value,i)=>i%3===2?number(value,-7,7):number(value,-1,1)))
    if(p.begin!==undefined)need(typeof p.begin==='boolean')
    if(p.tip!==undefined||p.shape||p.stamp||p.ribbon)need(p.tool===5)
    need(p.ribbon===undefined||p.ribbon===true&&p.tool===5&&!p.nib)
    if(p.tip!==undefined)need(isTip(p.tip)&&p.tool===5&&!p.nib&&!p.from&&!p.shape&&!p.design&&!p.stamp&&!p.clear&&!p.ribbon)
    need(p.layer===undefined||integer(p.layer,0,obj.version>=7?5:1))
    if(p.spawn!==undefined){
     need(obj.version>=11&&group[0]===p&&p.tool<4&&p.spawn?.after?.active===p.spawn?.before?.active&&p.spawn?.kind==='add')
     Atelier.verify(p.spawn,p.layer,need,liveSheets)
    }
    if(p.playInk!==undefined)need(obj.version>=11&&hasRef&&p.tool<4&&p.color&&!p.recipe&&Array.isArray(p.playInk)&&p.playInk.length===9&&p.playInk.every(c=>Array.isArray(c)&&c.length===3&&c.every(v=>integer(v,0,255))))
    if(p.edit?.kind==='source'){
     need(obj.version>=11&&++refCount<=32&&validateSource(p.edit)&&['','manual','source'].includes(p.edit.prior)&&(refBytes+=p.edit.bytes.length)<=48*1024*1024)
     hasRef=true
    }
    if(p.edit!==undefined){
     need(obj.version>=7&&++changes<=512&&group.length===1&&p.tool===5&&p.layer!==undefined&&p.letter===undefined&&
      !p.clear&&!p.shape&&!p.stamp&&p.tip===undefined&&!p.nib&&!p.from&&!p.ribbon)
     Atelier.verify(p.edit,p.layer,need,liveSheets)
     if(p.edit.kind==='photo')need(!template&&(refinements+=Atelier.weight(p.edit))<=65536)
    }else need(liveSheets.has(p.layer??0))
    need(p.clear===undefined||p.clear===true&&group.length===1&&p.tool===4)
    if(p.letter!==undefined){
     need(obj.version>=6&&group.length===1&&p.tool===5&&p.layer===1&&!p.shape&&!p.stamp&&p.tip===undefined&&!p.nib&&!p.from&&!p.ribbon)
     const {id,kind,value:v}=p.letter
     need(++edits<=4096&&typeof id==='string'&&/^[a-f0-9]{32}$/.test(id))
     need(['set','drop','merge','front'].includes(kind)&&(kind==='set'||live.has(id)))
     if(kind==='drop')need(v===undefined)
     else{
      need(v&&typeof v.text==='string'&&v.text.length<=240&&v.text.trim()&&v.text.split('\n').length<=6)
      need(number(v.x)&&number(v.y)&&integer(v.size,12,560)&&integer(v.rotation,-180,180)&&integer(v.opacity,5,100))
      need(integer(v.font,0,3)&&['left','center','right'].includes(v.align)&&tint(v.color)&&tint(v.outline))
      need(['stroke','bold','italic','visible','locked'].every(k=>typeof v[k]==='boolean'))
     }
     if(kind==='drop'||kind==='merge')live.delete(id)
     else live.add(id)
     need(live.size<=16)
    }
    if(p.design)need(p.design===true&&typeof p.stamp==='string'&&Object.hasOwn(stickerParts,p.stamp))
    else need(!p.stamp||Object.values(motifs).some(m=>m[2]===p.stamp))
    if(p.shape){
     need(p.color&&typeof p.shape==='string'&&p.shape.length<500&&/^M[0-9. e+MLHVAZ-]+$/.test(p.shape))
     need(p.shape.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g)?.every(n=>number(+n,-4096,4096)))
     need(Array.isArray(p.bounds)&&p.bounds.length===4&&p.bounds.every(v=>integer(v,0,2048)))
     need(p.bounds[2]>p.bounds[0]&&p.bounds[3]>p.bounds[1])
     if(typeof Path2D==='function')new Path2D(p.shape)
    }
   }
  }
 }
 return obj
}
function saveWork(){
 if(!doc)return
 modal('작품 저장','<div class="now"><img id="cover" alt=""><div><label for="workName">그림 이름</label><div class="rename"><input id="workName" maxlength="64"></div></div></div><div class="saveHere"><button id="keepVersion">'+icon('album')+'내 그림에 사본 보관</button><small id="draftMessage"></small></div><button id="saveFile" class="primary">'+icon('save')+'작품 파일 만들기 · .impasto</button><p id="fileStatus" role="status"></p><p>사진, 숨긴 층, 서명, 작가 이름, 사용한 붓이 함께 담겨요. 글씨를 다시 고치려면 작품 파일을 저장하세요.</p><button id="saveImage">'+icon('share')+'이미지 저장 · PNG / 투명 PNG / JPG</button><details><summary>보호자용 · 그린 기록과 이어 그리기</summary><div id="workMeter"></div><button id="extendWork">새 종이에 이어 그리기</button></details><button id="manageFiles" class="vaultLink">저장 공간 · 전체 백업</button>')
 const status=$('fileStatus'),name=$('workName')
 $('cover').src=thumbnail().src;name.value=doc.title
 const n=actionCount()
 $('workMeter').textContent='그린 기록 '+n.toLocaleString()+' / 600,000점 · 다시 실행 포함'
 status.textContent=unsaved?'자동 저장을 확인할 수 없어요. 꼭 파일을 저장해 주세요.':n>=480000?'그린 기록이 많아요. 작품 파일을 남기고 새 종이에 이어 그려 보세요.':''
 const version=$('keepVersion')
 version.disabled=!db||Journal.info().locked
 const draft=$('draftMessage')
 draft.textContent=DeskUI.saveLabel(true)
 on('keepVersion',async()=>{
  if(version.disabled||dialog.classList.contains('working'))return
  version.disabled=true
  const done=busyDialog()
  try{
   const title=(name.value.trim().replace(/\.impasto$/i,'').slice(0,57)||'나의 그림')+' · 보관본'
   draft.textContent='사본을 보관하고 있어요…'
   await Journal.snapshot(title)
   dialog.close();note('내 그림에 사본을 남겼어요. 지금 그림은 계속 그릴 수 있어요.',3200)
  }catch(e){
   version.disabled=!db||Journal.info().locked
   draft.textContent=storageMessage(e,'보관하지 못했어요. 작품 파일로 저장해 주세요.')
  }finally{done()}
 })
 on('saveImage',()=>$('share').click())
 on('manageFiles',openVault);on('extendWork',nextPage)
 on('saveFile',async()=>{
  const title=name.value.trim().replace(/\.impasto$/i,'').slice(0,64)||'나의 그림'
  const done=busyDialog()
  try{
   status.textContent='작품을 담고 있어요…'
   const blob=await StudioFiles.encode(projectData(title),n=>status.textContent=n.toLocaleString()+'점 담았어요')
   doc.title=$('title').textContent=title;save()
   readyDownloads('작품 파일이 준비됐어요',[{name:title.replace(/[\\/:*?"<>|]/g,'_')+'.impasto',blob}],saveWork)
  }catch(e){status.textContent=storageMessage(e,'작품 파일을 만들 수 없어요. 그림을 PNG로도 저장해 주세요.')}
  finally{done()}
 })
}
function nextPage(){
 modal('새 종이에 이어 그릴까요?','<img id="preview" alt=""><p>보이는 층을 한 장으로 합쳐요. 합친 뒤에는 이전 선과 글씨를 따로 고칠 수 없고, 숨긴 층과 서명은 빠져요. 편집 가능한 원본을 남길지 골라 주세요.</p><button class="primary" id="makePage">보관하고 합치기</button><button id="flattenOnly" class="discardChoice">보관하지 않고 합치기</button><button id="backPage">돌아가기</button>')
 $('preview').src=thumbnail().src
 on('backPage',()=>dialog.close())
 async function flatten(decision){
  const src=art.toDataURL('image/png')
  if(!src.startsWith('data:image/png;base64,')){note('새 종이를 준비하지 못했어요');return}
  if(await switchWork({src,title:doc.title.slice(0,48)+' 이어서',manual:true,mode:'photo',paper:'#ffffff',cols:60},[],decision))
   note('보이는 층을 합쳤어요')
 }
 on('makePage',()=>flatten('keep'))
 on('flattenOnly',()=>confirmDiscard(()=>flatten('discard'),nextPage,true))
}
function chooseWork(){$('workFile').click()}
on('saveWork',saveWork)
$('workFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f||switching)return
 const done=busyDialog()
 try{
  if([StudioFiles.box,'IMPBOX2\n'].includes(await StudioFiles.tag(f).catch(()=>''))){done();return await showRestore(f)}
  const {doc:data,actions,desk}=await StudioFiles.decode(f)
  delete data.initial;data.uid=newID()
  done()
  if(await switchWork(data,actions,'ask',desk))note('그림을 열었어요. 이어서 그려 보세요!')
 }catch{
  modal('작품 파일을 확인해 주세요','<p>Impasto에서 저장한 작품 파일을 골라 주세요. 손상되었거나 너무 큰 파일은 열 수 없어요.</p><button class="primary" id="retryFile">다시 고르기</button>')
  on('retryFile',chooseWork)
 }finally{done()}
}
