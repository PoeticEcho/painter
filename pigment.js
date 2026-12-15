'use strict'
// Six virtual reflectance samples (two per display channel). Artistic, not measured.
// Invert K/S once per band after accumulating all pigments, never mix preview pixels.
const Pigment=(()=>{
 const names=['노랑','빨강','마젠타','파랑','시안','초록','하양','검정']
 const bands=[
  [255,255,238,183,9,43],[249,225,98,28,31,66],[254,186,26,44,130,172],
  [17,38,25,187,244,190],[9,20,155,242,250,217],[17,42,183,168,44,119],
  [255,254,254,253,249,245],[28,40,33,42,43,55]
 ]
 const ks=bands.map(row=>row.map(v=>(255-v)**2/(510*v)))
 const strength=[1,.94,.87,.85,.72,.88,2.35,.53]
 const one=i=>names.map((_,j)=>i===j?4:0)
 const sum=q=>q.reduce((a,b)=>a+b,0)
 function rgb(q){
  const a=[0,0,0,0,0,0]
  let t=0
  for(let i=0;i<8;i++){
   if(!q[i])continue
   const w=q[i]*strength[i];t+=w
   for(let j=0;j<6;j++)a[j]+=ks[i][j]*w
  }
  if(!t)return [255,255,255]
  const f=i=>{const k=a[i]/t;return 255/(1+k+Math.sqrt(k*k+2*k))}
  return [0,2,4].map(i=>Math.round((f(i)+f(i+1))*.5))
 }
 function css(q){return '#'+rgb(q).map(x=>x.toString(16).padStart(2,'0')).join('')}
 function lab(q){return toLab(rgb(q))}
 function toLab(values){
  const [r,g,b]=values.map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  const f=v=>v>(6/29)**3?Math.cbrt(v):v*841/108+4/29
  const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047)
  const y=f(.2126729*r+.7151522*g+.072175*b)
  const z=f((.0193339*r+.119192*g+.9503041*b)/1.08883)
  return [116*y-16,500*(x-y),200*(y-z)]
 }
 function delta([l,a,b],[L,A,B]){
  const rad=Math.PI/180,cos=x=>Math.cos(x*rad),sin=x=>Math.sin(x*rad)
  const gain=x=>Math.sqrt(x**7/(x**7+25**7))
  const factor=1+.5*(1-gain((Math.hypot(a,b)+Math.hypot(A,B))/2))
  a*=factor;A*=factor
  const c=Math.hypot(a,b),C=Math.hypot(A,B),m=(c+C)/2
  const h=(Math.atan2(b,a)/rad+360)%360,H=(Math.atan2(B,A)/rad+360)%360
  let d=H-h,v=h+H
  if(!c||!C)d=0
  else{if(Math.abs(d)>180){d+=d>0?-360:360;v+=v<360?360:-360}v/=2}
  const t=1-.17*cos(v-30)+.24*cos(2*v)+.32*cos(3*v+6)-.2*cos(4*v-63)
  const u=((l+L)/2-50)**2
  const dl=(L-l)/(1+.015*u/Math.sqrt(20+u)),dc=(C-c)/(1+.045*m)
  const dh=2*Math.sqrt(c*C)*sin(d/2)/(1+.015*m*t)
  return Math.sqrt(dl*dl+dc*dc+dh*dh-2*gain(m)*sin(60*Math.exp(-(((v-275)/25)**2)))*dc*dh)
 }
 function points(x){
  const curve=[[0,1000],[.8,990],[3,950],[10,800],[30,400],[70,0]]
  for(let i=1;i<curve.length;i++){
   const [a,b]=curve[i-1],[c,d]=curve[i]
   if(x<=c)return Math.floor(b+(d-b)*(x-a)/(c-a)+1e-9)
  }
  return 0
 }
 const score=(q,target)=>sum(q)?points(delta(lab(q),lab(target))):-1
 const levels=[[[0,1,3,6],2,2,2,5],[[0,1,2,3,4,6],2,3,4,9],[[0,1,2,3,4,5,6,7],3,4,6,14],[[0,1,2,3,4,5,6,7],4,5,8,18]]
 function mission(level,seed,previous=[]){
  const random=rng(seed),pick=n=>Math.floor(random()*n)
  const [ids,lo,hi,min,max]=levels[level]
  for(let attempt=0;attempt<300;attempt++){
   const pool=ids.slice(),k=lo+pick(hi-lo+1),q=one(-1)
   const used=Array.from({length:k},()=>pool.splice(pick(pool.length),1)[0])
   const total=min+pick(max-min+1)
   for(const i of used)q[i]=4
   for(let j=k;j<total;j++)q[used[pick(k)]]+=4
   if(ids.some(i=>score(one(i),q)>=950)||previous.some(p=>score(p,q)>840))continue
   if(level>=2&&attempt<120&&used.some(i=>score(q.map((v,j)=>j===i?0:v),q)>=950))continue
   return q
  }
  return [4,0,0,4,0,0,0,0]
 }
 const integer=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max
 const validQ=q=>Array.isArray(q)&&q.length===8&&q.every(v=>integer(v,1024))
 const validPickup=pair=>Array.isArray(pair)&&pair.length===2&&pair.every(rgb=>
  Array.isArray(rgb)&&rgb.length===3&&rgb.every(byte=>integer(byte,255)))
 function valid(r){
  return !!r&&r.format==='ImpastoPaint'&&r.version===1&&r.profile==='studio-eight-v1'&&r.mixer==='ks6-v1'&&r.renderer===1&&
   typeof r.name==='string'&&r.name.length<=40&&validQ(r.pigmentsQ4)&&sum(r.pigmentsQ4)>0&&
   (r.brush?.pickup===undefined||validPickup(r.brush.pickup))&&
   (r.brush?.split===undefined||typeof r.brush.split==='boolean')&&
   (r.brush?.finite===undefined||typeof r.brush.finite==='boolean')&&
   integer(r.medium?.amountQ4,1024)&&integer(r.brush?.loadPct,100)&&r.brush.loadPct>0&&['dry','wet'].includes(r.surface)&&
   (r.material==='watercolor'&&r.medium.kind==='water'&&r.brush.kind==='round'||
    r.material==='oil'&&['fluid','gel'].includes(r.medium.kind)&&['flat','knife'].includes(r.brush.kind))
 }
 function recipe(q,mode='water',amount=0,load=65,wet=false,name=''){
  return {format:'ImpastoPaint',version:1,profile:'studio-eight-v1',mixer:'ks6-v1',renderer:1,
   name:name.slice(0,40),pigmentsQ4:q.slice(),material:mode==='water'?'watercolor':'oil',
   medium:{kind:mode,amountQ4:amount},brush:{kind:mode==='water'?'round':mode==='gel'?'knife':'flat',loadPct:load},
   surface:wet?'wet':'dry'}
 }
 // Stable ordering also fixes the two sides of a stroke when quantities tie.
 function pair(q){
  const ids=q.map((n,i)=>i).filter(i=>q[i]).sort((a,b)=>q[b]-q[a]||a-b)
  return ids.length>1?ids.slice(0,2):null
 }
 function params(r){
  const p=sum(r.pigmentsQ4),m=r.medium.amountQ4/(p+r.medium.amountQ4||1),water=r.material==='watercolor'
  const wet=water&&r.surface==='wet',gel=r.medium.kind==='gel'
  return {water,wet,gel,m,white:r.pigmentsQ4[6]/(p||1),load:r.brush.loadPct/100,
   width:water?1+m*(wet?.68:.22):gel?1:1+.15*m}
 }
 // CSS Color Module Level 4, named sRGB coordinates, https://www.w3.org/TR/css-color-4/#named-colors
 // Copyright © 2026 World Wide Web Consortium. https://www.w3.org/copyright/software-license-2023/
 // Changes: resolved CSS keywords via Canvas, collapsed aliases, authored Korean labels
 // and added the studio's own paint and swatch anchors. Provided as-is without warranty.
 const chart={"191970":"밤하늘","663399":"가지보라","696969":"진회색","708090":"먹구름색","778899":"푸른회색","800000":"밤색","800080":"자주","808000":"올리브","808080":"회색","f0f8ff":"얼음하늘","faebd7":"바닐라","00ffff":"밝은청록","7fffd4":"맑은민트","f0ffff":"물빛하양","f5f5dc":"베이지","ffe4c4":"살구크림","000000":"검정","ffebcd":"아몬드","0000ff":"파랑","8a2be2":"푸른보라","a52a2a":"적갈색","deb887":"모래색","5f9ea0":"잿빛청록","7fff00":"형광연두","d2691e":"황갈색","ff7f50":"산호색","6495ed":"수레국화","fff8dc":"옥수수빛","dc143c":"진홍색","00008b":"짙은파랑","008b8b":"짙은청록","b8860b":"진한황토","a9a9a9":"잿빛회색","006400":"진초록","bdb76b":"겨자색","8b008b":"진자주","556b2f":"쑥색","ff8c00":"진주황","9932cc":"포도보라","8b0000":"짙은빨강","e9967a":"감빛살구","8fbc8f":"풀잎초록","483d8b":"밤보라","2f4f4f":"짙은쑥빛","00ced1":"푸른청록","9400d3":"진보라","ff1493":"진분홍","00bfff":"진하늘","1e90ff":"맑은파랑","b22222":"벽돌색","fffaf0":"우윳빛","228b22":"숲초록","ff00ff":"자홍색","dcdcdc":"구름회색","f8f8ff":"푸른하양","ffd700":"황금색","daa520":"꿀색","008000":"초록","adff2f":"연두","f0fff0":"민트하양","ff69b4":"핫핑크","cd5c5c":"말린장미","4b0082":"남보라","fffff0":"아이보리","f0e68c":"밀짚색","e6e6fa":"라벤더","fff0f5":"분홍하양","7cfc00":"잔디연두","fffacd":"레몬크림","add8e6":"연하늘","f08080":"산호분홍","e0ffff":"연한물빛","fafad2":"크림노랑","90ee90":"새싹초록","d3d3d3":"연회색","ffb6c1":"벚꽃분홍","ffa07a":"연어살구","20b2aa":"바다청록","87cefa":"하늘색","b0c4de":"안개파랑","ffffe0":"연노랑","00ff00":"형광초록","32cd32":"잔디초록","faf0e6":"아마색","66cdaa":"옥빛초록","0000cd":"진파랑","ba55d3":"난초보라","9370db":"제비보라","3cb371":"비취색","7b68ee":"보랏빛파랑","00fa9a":"민트초록","48d1cc":"청록","c71585":"꽃자주","f5fffa":"민트크림","ffe4e1":"연분홍","ffe4b5":"복숭아빛","ffdead":"연한살구","000080":"남색","fdf5e6":"크림색","6b8e23":"이끼초록","ffa500":"주황","ff4500":"다홍색","da70d6":"꽃분홍","eee8aa":"연한겨자","98fb98":"연한초록","afeeee":"연한청록","db7093":"장미분홍","ffefd5":"살구우유","ffdab9":"복숭아색","cd853f":"캐러멜","ffc0cb":"분홍","dda0dd":"자두분홍","b0e0e6":"물빛하늘","ff0000":"빨강","bc8f8f":"분홍갈색","4169e1":"왕파랑","8b4513":"고동색","fa8072":"연어색","f4a460":"황토색","2e8b57":"바다초록","fff5ee":"조개빛","a0522d":"흙갈색","c0c0c0":"은회색","87ceeb":"하늘색","6a5acd":"보라파랑","fffafa":"눈하양","00ff7f":"봄초록","4682b4":"바다파랑","d2b48c":"모래갈색","008080":"청록","d8bfd8":"연보라","ff6347":"토마토색","40e0d0":"청록민트","ee82ee":"연자주","f5deb3":"밀색","ffffff":"하양","f5f5f5":"흐린하양","ffff00":"노랑","9acd32":"풀빛연두"}
 const anchors={"262b37": "먹색", "ffffff": "하양", "9b6348": "갈색", "ea4252": "빨강", "ff863d": "주황", "ffcb36": "노랑", "99ce49": "연두", "28ad86": "초록", "59d5e1": "청록", "389bff": "파랑", "414bc9": "남색", "9856cf": "보라", "f15ca9": "분홍", "ffb2ac": "살구", "ffe7ac": "크림", "cceba1": "연한 초록", "ace3fa": "하늘", "c7b7fa": "연보라", "a4a8b3": "회색", "ee3943": "빨강", "ffd42b": "노랑", "245ee8": "파랑", "242339": "검정", "24b977": "초록", "a35cdd": "보라", "ff8736": "주황", "4a801f": "풀잎색", "88533d": "흙갈색", "563b35": "초콜릿", "462b58": "짙은보라", "341c26": "검붉은색", "635f42": "카키색", "284720": "짙은초록", "424e52": "먹회색", "47423b": "잿빛갈색", "37343f": "먹보라", "d9864f": "감귤색", "807330": "올리브", "72913b": "풀색", "f1691d": "주황", "965078": "자줏빛", "e3b79a": "살구베이지"}
 for(let i=0;i<8;i++)anchors[css(one(i)).slice(1)]=names[i]
 const colors=Object.entries({...chart,...anchors})
 const chips=colors.map(([key,text])=>[toLab([0,2,4].map(i=>parseInt(key.slice(i,i+2),16))),text])
 const labels=new Map(colors)
 function label(value){
  if(!value)return '사진 색'
  const rgb=typeof value==='string'?[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)):value
  if(!Array.isArray(rgb)||rgb.length!==3||!rgb.every(Number.isFinite))return '내 색'
  const safe=rgb.map(v=>Math.max(0,Math.min(255,Math.round(v))))
  const key=safe.map(n=>n.toString(16).padStart(2,'0')).join('')
  if(labels.has(key))return labels.get(key)
  const sample=toLab(safe)
  let shortest=Infinity,word=''
  for(const [point,text] of chips){
   const distance=delta(point,sample)
   if(distance<shortest){shortest=distance;word=text}
  }
  if(labels.size>=1024)labels.delete(labels.keys().next().value)
  labels.set(key,word)
  return word
 }
 function pairLabels(r){
  if(!r?.brush?.split)return null
  const duo=r.brush.pickup
  if(duo&&duo[0].every((n,i)=>n===duo[1][i]))return [label(duo[0])]
  return duo?.map(label)||pair(r.pigmentsQ4)?.map(i=>names[i])||null
 }
 return {label,pairLabels,names,one,sum,pair,rgb,css,lab,delta,points,score,levels,mission,validQ,valid,recipe,params}
})()
let loadedPaint=null
function hasPaint(actions,state){
 return !!state.paintRecipe||actions.some(g=>g.some(p=>p.recipe))||state.future?.some(g=>g.some(p=>p.recipe))
}
