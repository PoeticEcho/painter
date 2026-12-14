'use strict'
const tips={
 starshower:'검은 밤하늘에 무지개를 그려 보세요',mandala:'점선 사이에 그리면 무늬가 피어나요',
 rainbow:'길게 그을수록 무지개색으로 변해요',mirror:'한쪽에 그리면 반대편에도 나타나요',petals:'가운데에서 바깥으로 그려 보세요',
 starlight:'밤하늘에 반짝이는 별을 뿌려 보세요',bubbles:'손가락을 따라 비눗방울이 떠올라요',garland:'알록달록 작은 꽃이 피어나요',
 stream:'손을 움직여 두 가지 색 리본을 만들어요',confetti:'색종이를 흩뿌려 축하해요',snow:'하늘에서 눈꽃이 내려요'
}
const startingSizes={starshower:16,mandala:9,mirror:14,petals:14,rainbow:24,starlight:78,bubbles:110,garland:88,stream:55,confetti:95,snow:84}
let wonderSizes={...startingSizes},stampTint=false,stampTrail=false,lastStamp='star'
const isTrail=()=>magic.startsWith('stamp:')||['starlight','bubbles','garland','stream','confetti','snow'].includes(magic)
const festival=['#ff657b','#ffb342','#5bcca0','#62bdf5','#b697ff','#ff95d6']
function stampMenu(){
 let group=-1,tint=stampTint,trail=stampTrail
 modal('도장 고르기',`<div class="stampTabs seg"><button id="allStamps">전체</button>${stampGroups.map(([name],i)=>'<button id="group'+i+'">'+name+'</button>').join('')}</div>
 <div class="toyGrid" id="stickerGrid"></div>
 <div class="stampOptions"><div class="seg"><button id="asIs">원래 색</button><button id="tinted"><i></i>내 색</button></div>
 <div class="seg"><button id="solo">하나씩</button><button id="repeat">줄줄이</button></div></div>
 <p id="stampHelp"></p>`)
 function refresh(){
  $('allStamps').setAttribute('aria-pressed',group===-1)
  on('allStamps',()=>{group=-1;refresh()})
  stampGroups.forEach((g,i)=>{
   $('group'+i).setAttribute('aria-pressed',group===i)
   on('group'+i,()=>{group=i;refresh()})
  })
  for(const [id,active] of [['asIs',!tint],['tinted',tint],['solo',!trail],['repeat',trail]])$(id).setAttribute('aria-pressed',active)
  const ids=group<0?stampGroups.flatMap(g=>g[1]):stampGroups[group][1]
  $('stickerGrid').innerHTML=ids.map(id=>'<button id="stamp-'+id+'" aria-pressed="'+(magic==='stamp:'+id)+'">'+stickerSVG(id,tint?(color||lastInk):null)+motifs[id][0]+'</button>').join('')
  for(const id of ids)on('stamp-'+id,()=>{stampTint=tint;stampTrail=trail;activate('stamp:'+id)})
  $('stampHelp').textContent=trail?'모양을 고르고 쭉 밀어 보세요. 한 번에 되돌릴 수 있어요.':'모양을 고른 뒤 캔버스를 톡 눌러요.'
 }
 on('asIs',()=>{tint=false;refresh()});on('tinted',()=>{tint=true;refresh()})
 on('solo',()=>{trail=false;refresh()});on('repeat',()=>{trail=true;refresh()})
 refresh()
}
function wonderMenu(){
 const copies=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
 const star=(id,x,y,w)=>'<g transform="translate('+x+' '+y+') scale('+w/100+')">'+stickerSVG(id).replace(/^<svg[^>]*>|<\/svg>$/g,'')+'</g>'
 const art={
  mirror:'<path d="M43 26C0 4 1 89 43 76ZM57 26C100 4 99 89 57 76Z" fill="#83dbcc"/><path d="M50 5V95" stroke="#ccfff9" stroke-width="4" stroke-dasharray="7 6"/>',
  petals:copies(6,i=>'<ellipse rx="11" ry="21" cx="50" cy="26" fill="'+(i%2?'#f697aa':'#ffbc92')+'" transform="rotate('+60*i+' 50 50)"/>')+'<circle cx="50" cy="50" r="11" fill="#ffe6a4"/>',
  rainbow:star('rainbow',0,-2,100),
  starlight:star('spark',1,0,92)+star('diamond',6,6,22),
  bubbles:star('bubble',1,30,64)+star('bubble',54,4,45)+star('bubble',69,63,23),
  garland:star('flower',2,44,52)+star('flower',27,14,42).replace('#fca6da','#ff8d81')+star('flower',58,34,40).replace('#fca6da','#9984f5'),
  stream:'<path d="M14 66Q31 8 51 52T88 30" stroke="#fc868f" fill="none" stroke-width="22" stroke-linecap="round"/><path d="M14 66Q31 8 51 52T88 30" stroke="#ffd6b8" fill="none" stroke-width="7" stroke-linecap="round"/>',
  confetti:copies(12,i=>'<rect x="'+(10+i*23%79)+'" y="'+(16+i*37%66)+'" width="9" height="18" rx="4" fill="'+festival[i%6]+'" transform="rotate('+(i*41%70-35)+' 50 50)"/>'),
  snow:star('flake',1,2,73)+star('flake',54,55,42)
 }
 modal('신기한 펜',Patterns.cards()+'<div class="toyGrid" id="wonderGrid">'+Object.entries(art).map(([id,pic])=>'<button id="magic-'+id+'" aria-pressed="'+(magic===id)+'"><svg viewBox="0 0 100 100">'+pic+'</svg>'+specials[id]+'</button>').join('')+'</div><p>마음에 드는 펜을 고르고 길게 그어 보세요.</p>')
 on('magic-starshower',Patterns.stars);on('magic-mandala',Patterns.menu)
 for(const id of Object.keys(art))on('magic-'+id,()=>activate(id))
}
function drawTrail(q,power,from){
 const p=point(q,0,power),size=p.r*2
 const zone=paint.zones?.[Math.floor(down.start.y)*paint.w+Math.floor(down.start.x)]
 function apply(op){
  if(op.r<=0)return
  const from=op.from||op,pad=op.r+5
  const l=Math.max(0,Math.floor(Math.min(op.x,from.x)-pad)),t=Math.max(0,Math.floor(Math.min(op.y,from.y)-pad))
  const r=Math.min(paint.w,Math.ceil(Math.max(op.x,from.x)+pad)),b=Math.min(paint.h,Math.ceil(Math.max(op.y,from.y)+pad))
  if(l>=r||t>=b)return
  if(zone&&!magic.startsWith('stamp'))op.zone=zone
  paint.impact(op);down.list.push(op);paint.lightLine(from,op,pad)
 }
 if(magic==='stream'){
  const base=p.color||paint.sample(q.x,q.y)
  apply({...p,from,color:base,begin:!down.list.length,ribbon:true})
  return
 }
 const stamp=magic.startsWith('stamp')
 const rand=rng(p.seed)
 function dab(x,y){
  const design=(id,x,y,d,c)=>apply({...p,x,y,r:Math.max(1,d)/2,stamp:id,design:true,tint:!!c,color:c||p.color})
  if(stamp){design(magic.slice(6),x,y,size,stampTint?p.color:null);return}
  const sx=x+size*(rand()-.5)*.56,sy=y+size*(rand()-.5)*.56
  const d=size*(.5+.5*rand()),c=hex(festival[Math.floor(rand()*festival.length)])
  if(magic==='confetti'){
   for(let i=0;i<3;i++){
    const u=x+(rand()-.5)*size,v=y+(rand()-.5)*size,a=rand()*tau
    apply({...p,x:u,y:v,r:Math.max(.7,d*.065),from:{x:u+d*.14*Math.cos(a),y:v+d*.14*Math.sin(a)},color:hex(festival[Math.floor(rand()*festival.length)])})
   }
  }else if(magic==='starlight'){
   design('diamond',sx,sy,d*.94,rand()>.65?c:null)
   design('diamond',x+.43*size,y-size*.28,d*.36,hex('#ff987e'))
  }else if(magic==='garland')design('flower',sx,sy,d,c)
  else if(magic==='bubbles')design('bubble',sx,sy,d)
  else if(magic==='snow')design('flake',sx,sy,d)
 }
 // Place marks at even canvas-space intervals regardless of input event rate.
 if(!down.list.length)dab((from||q).x,(from||q).y)
 if(!from)return
 const dx=q.x-from.x,dy=q.y-from.y,length=Math.hypot(dx,dy)
 const step=Math.max(5,size*(stamp?1.08:magic==='confetti'?.38:.77))
 let d=down.nextDab??step
 for(;d<=length;d+=step)dab(from.x+dx*d/length,from.y+dy*d/length)
 down.nextDab=d-length
}
$('tools').append($('pickInk'))
$('stampTool').innerHTML=stickerSVG('star')+'도장'
$('wonderTool').innerHTML=stickerSVG('rainbow')+'신기한 펜'
on('stampTool',stampMenu)
on('wonderTool',wonderMenu)
