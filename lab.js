'use strict'
function paintLab(root,host){
 const P=Pigment,Q=P.one(-1),clone=v=>JSON.parse(JSON.stringify(v))
 const $=id=>root.querySelector('#pl-'+id)
 const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('impasto16-'+key))??fallback}catch{return fallback}}
 let volatile=false
 function put(k,v){try{localStorage.setItem('impasto16-'+k,JSON.stringify(v))}catch{volatile=true}}
 const levels=['쉬움','보통','어려움','전문가'],modes=['자유 연습','다섯 색 도전','오늘의 색']
 const today=()=>{const d=new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()}
 const pct=n=>n<0?'—':(n/10).toFixed(1)+'%'
 const str=q=>q.map((a,i)=>a?P.names[i]+' '+a/4:'').filter(Boolean).join(' · ')
 const tone=q=>P.label(P.rgb(q))
 const recipeTitle=v=>P.pairLabels(v)?.join(' + ')||tone(v.pigmentsQ4)
 let pins=[],saveTimer
 function appearance(){
  const w=Number(get('hudWidth',0)),alpha=Number(get('hudOpacity',100))
  if(w>=300&&w<=560)root.style.setProperty?.('--panelSize',w+'px')
  if(alpha>=55&&alpha<=100)root.style.setProperty?.('--panelOpacity',alpha/100)
 }
 function brushes(){
  const {all,recent,active}=host.choices()
  const stars=get('favouriteBrushes',[])
  const fav=Array.isArray(stars)?stars.filter(k=>all.some(([id])=>id===k)).slice(0,5):[]
  const ordered=[...new Set([...fav,...recent,...all.map(a=>a[0])])].map(id=>all.find(a=>a[0]===id)).filter(Boolean)
  popup('붓 바꾸기','<div class="pl-brushes">'+ordered.map(([id,label],i)=>'<div>'+tag('changeBrush'+i,name(label),active===id?'sel':'')+tag('star'+i,fav.includes(id)?'★':'☆')+'</div>').join('')+'</div>',()=>{
   ordered.forEach(([id,label],i)=>{
    on('changeBrush'+i,()=>{$('popup').close();host.choose(id)})
    $('star'+i).setAttribute('aria-label',label+' 즐겨찾기')
    on('star'+i,()=>{
     if(fav.includes(id))fav.splice(fav.indexOf(id),1)
     else{fav.unshift(id);fav.length=Math.min(5,fav.length)}
     put('favouriteBrushes',fav);ordered.forEach(([key],j)=>$('star'+j).textContent=fav.includes(key)?'★':'☆')
    })
   })
  })
 }
 let wetDraft=null,openPickup=null,afterStroke=null,brushChanged=null
 const empty=()=>P.recipe(Q,'water',0,65)
 const which=r=>r.medium.kind==='water'?'수채화':r.medium.kind==='gel'?'유화 · 젤':'유화 · 오일'
 const tag=(id,title,cls='')=>'<button type="button" class="'+cls+'" id="pl-'+id+'">'+title+'</button>'
 const group=items=>'<div class="pl-row">'+items.join('')+'</div>'
 const name=(v)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const on=(id,fn)=>{if($(id))$(id).onclick=e=>{if(!hold&&!hand)return fn(e)}}
 const say=msg=>{if(!$('notice'))return;$('notice').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>{if($('notice'))$('notice').textContent=''},3400)}
 let timer,page,board,undo=[],redo=[],hand=null,knife=true,hold,stopHolding=()=>{}
 let draft=get('draft',null),game=get('game',null),level=get('level',0)
 if(!P.valid(draft))draft=null
 let r=draft?clone(draft):empty()
 if(!Number.isInteger(level)||!P.levels[level])level=0
 if(game&&(!P.validQ(game.q)||!Array.isArray(game.targets)||!game.targets.every(P.validQ)||!P.levels[game.level]||!Array.isArray(game.cards)||!game.finished&&!game.targets[game.i]))game=null
 const memory={water:[0,65,false],fluid:[0,65,false],gel:[8,90,false]}
 let stats=get('stats',{wins:0,perfect:0,run:0,longest:0,days:{}}),shelf=get('shelf',[])
 shelf=Array.isArray(shelf)?shelf.filter(P.valid).slice(0,120):[]
 let sound=get('sound',true),quiet=get('quiet',false)
 let family=get('family',0),leftHand=get('left',false),quality=get('quality',1)===2?2:1
 if(!stats?.days||typeof stats.days!=='object')stats={wins:0,perfect:0,run:0,longest:0,days:{}}
 for(const [key,v] of Object.entries(stats.days))if(!/^\d{8}$/.test(key)||!P.validQ(v?.q)||!Number.isInteger(v.best))delete stats.days[key]
 const press=(id,state)=>$(id)?.setAttribute('aria-pressed',String(!!state))
 function popup(title,html,init){
  const box=$('popup')
  box.innerHTML='<div class="pl-top"><strong>'+title+'</strong>'+tag('dismiss','닫기')+'</div>'+html
  on('dismiss',()=>box.close());init();box.showModal()
 }
 function settings(){
  const toggle=(id,title)=>tag(id,'<span>'+title+'</span><span id="pl-'+id+'State"></span><i aria-hidden="true"></i>','pl-toggle')
  popup('물감실 설정','<div class="pl-config"><strong>물감판 해상도</strong><div class="pl-resolution">'+tag('quality1','고해상도')+tag('quality2','일반')+'</div>'+
   toggle('quiet','물감 움직임')+toggle('sound','효과음')+toggle('left','왼손 모드')+(host?.choices&&['mix','shelf'].includes(page)?'<label>창 크기 <input type="range" min="300" max="560" id="pl-hudWidth"></label><label>불투명도 <input type="range" min="55" max="100" id="pl-hudOpacity"></label>':'')+'</div>',()=>{
   for(const id of ['hudWidth','hudOpacity'])if($(id)){
    $(id).value=Number(get(id,id==='hudWidth'?root.clientWidth:100))
    $(id).oninput=()=>{put(id,Number($(id).value));appearance()}
   }
   function sync(){
    for(const [id,value] of [['sound',sound],['quiet',!quiet],['left',leftHand]]){
     $(id).setAttribute('role','switch')
     $(id).setAttribute('aria-checked',String(value))
     $(id+'State').textContent=value?'켬':'끔'
    }
    for(const i of [1,2]){press('quality'+i,i===quality);$('quality'+i).classList.toggle('sel',i===quality)}
    root.classList?.toggle('pl-left',!!leftHand)
   }
   on('quiet',()=>{quiet=!quiet;put('quiet',quiet);board?.quiet(quiet);sync()})
   on('sound',()=>{sound=!sound;put('sound',sound);sync();chime()})
   on('left',()=>{leftHand=!leftHand;put('left',leftHand);sync();host?.align?.()})
   for(const i of [1,2])on('quality'+i,()=>{if(quality===i)return
    quality=i;put('quality',i)
    if(board&&page==='mix'){
     const surface=board.snapshot(true)
     board.destroy();board=pigmentBoard($('pool'),()=>r,i);board.quiet(quiet);board.restore(surface)
     persist()
    }else board?.quality(i)
    sync()})
   sync()
  })
 }
 const families=['모든 색','따뜻한 색','시원한 색','차분한 색']
 function familyFor(q){
  const [,a,b]=P.lab(q)
  if(Math.hypot(a,b)<31)return 3
  return a+b>0?1:2
 }
 let ac
 function chime(won=false){
  if(!sound)return
  if(host&&!host.sound())return
  try{
   ac??=new AudioContext()
   if(ac.state==='suspended')ac.resume().catch(()=>{})
   const t=ac.currentTime
   for(const f of won?[523,659,784]:[420]){
    const osc=ac.createOscillator(),g=ac.createGain(),a=t+(won?[523,659,784].indexOf(f)*.085:0)
    osc.frequency.setValueAtTime(f,a);osc.frequency.exponentialRampToValueAtTime(won?f:720,a+.08)
    g.gain.setValueAtTime(.0001,a);g.gain.exponentialRampToValueAtTime(.044*(host?host.sound():1),a+.01);g.gain.exponentialRampToValueAtTime(.0001,a+(won?.36:.09))
    osc.connect(g);g.connect(ac.destination);osc.start(a);osc.stop(a+.4)
   }
  }catch{}
 }
 function persist(){
  if(page==='game'){game.q=r.pigmentsQ4.slice();put('game',game);put('stats',stats)}
  if(page==='mix'){draft=clone(r);put('draft',draft);if(host){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(!hand&&!hold)rememberSurface()},900)}}
 }
 function rememberSurface(){
  if(page==='mix'&&board){
   const field=P.valid(r)?board.snapshot(true):null
   wetDraft=field?{field,q:r.pigmentsQ4.slice()}:null
   clearTimeout(saveTimer);saveTimer=null
   let thumb=''
   if(field&&host&&typeof canvas==='function'){
    const cv=canvas(192,108),ctx=cv.getContext('2d')
    ctx.fillStyle='#fffaf2';ctx.fillRect(0,0,192,108);ctx.drawImage($('pool'),0,0,192,108)
    thumb=cv.toDataURL('image/jpeg',.86)
   }
   host?.remember?.(clone(r),field,clone(pins),thumb)
  }
 }
 function stop(){
  stopHolding();rememberSurface()
  board?.destroy();board=null;hand=null;clearTimeout(timer);openPickup=null;afterStroke=null;brushChanged=null
 }
 function shell(next,body){
  stop();page=next;root.scrollTop=0
  root.classList?.toggle('pl-left',!!leftHand)
  const hud=host?.layout&&(next==='mix'||next==='shelf')
  if(host?.layout)root.classList.remove('pl-sampling','pl-onMedia')
  const top=hud?'<div class="pl-handle"><div id="pl-grip" title="끌어서 이동 · 두 번 눌러 위치 초기화"><i></i>내 물감판</div>'+tag('brushes','붓')+tag('book','보관함')+tag('prefs','설정')+tag('fold','−')+tag('close','×')+'</div>'+
   '<div class="pl-nav">'+tag('quick','찍어서 쓰기')+tag('mix','색 섞기',next==='mix'?'sel':'')+tag('shelf','내 물감',next==='shelf'?'sel':'')+'</div>':''
  root.innerHTML=`<div class="pl-wrap pl-page-`+next+`">`+(top||`<div class="pl-head">
  <button id="pl-brand" aria-label="색 맞추기 홈"><span class="pl-icon"></span><span class="pl-word">Impasto</span></button>
  <nav>`+[ ['home','색 맞추기'],['mix','색 섞기'],['shelf','내 물감'] ].map(([k,t])=>tag(k,t,(next===k||k==='home'&&['game','end'].includes(next))?'sel':'')).join('')+
  '</nav>'+tag('prefs','설정')+(host?tag('close','✕'):'')+'</div>')+body+
  '<dialog id="pl-popup" aria-label="상세 보기"></dialog><div id="pl-notice" role="status"></div><input type="file" id="pl-file" accept=".impastopaint,.json" hidden></div>'
  on('brand',home);on('home',home)
  on('mix',()=>{if(page!=='mix')mix();else openPickup?.(false)})
  on('quick',()=>{
   if(page!=='mix')mix()
   if(P.sum(r.pigmentsQ4))openPickup?.(true)
   else say('먼저 아래 튜브에서 물감을 짜 보세요.')
  })
  on('shelf',()=>showShelf())
  on('brushes',brushes)
  on('book',()=>{rememberSurface();boardLibrary(root,host.snapshot(),b=>{
   host.stash(host.snapshot())
   mix(b.recipe,Boards.decode(b),b.pins);openPickup?.(true);if(r.brush.pickup)host.apply(clone(r),true);rememberSurface()
  },host.previous())})
  host?.layout?.(next);if(hud)appearance()
  if(hud)$('fold').setAttribute('aria-label','물감판 접기')
  on('prefs',settings)
  if(host){$('close').setAttribute('aria-label','그림으로 돌아가기');on('close',host.close)}
  $('file').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   try{
    if(file.size>16384)throw Error()
    const rec=JSON.parse(await file.text())
    if(!P.valid(rec))throw Error()
    mix(rec);say('불러온 물감을 확인하고 저장하거나 칠해 보세요.')
   }catch{say('읽을 수 없는 물감 파일이에요. 기존 배합은 그대로예요.')}
   e.target.value=''
  }
  if(volatile)say('저장 공간이 부족해요. 물감 파일로 보관해 주세요.')
 }
 function home(){
  const current=game&&!game.finished,day=stats.days[today()]
  const date=new Date()
  let streak=0
  if(!day)date.setDate(date.getDate()-1)
  while(stats.days[date.getFullYear()*10000+(date.getMonth()+1)*100+date.getDate()]){
   streak++;date.setDate(date.getDate()-1)
  }
  shell('home',`<div class="pl-hero"><div class="pl-splash"><canvas id="pl-art" aria-hidden="true"></canvas></div>
   <div><span class="pl-kicker">COLOR CHALLENGE &nbsp; / &nbsp; `+String(today()).slice(4,6)+'.'+String(today()).slice(6)+`</span>
   <h1>오늘은 어떤 색을<br>만들어 볼까?</h1><p>95%면 성공, 99%면 Perfect!</p>
   `+group([tag('day',day?'오늘의 색  ·  '+pct(day.best):'오늘의 색  →','go'),current?tag('resume','이어서 · '+(game.i+1)+'번'):''])+`</div></div>
   <div class="pl-choices"><div class="pl-level"><strong>난이도</strong>`+group(levels.map((n,i)=>tag('l'+i,n,i===level?'sel':'')))+`</div>
   <div class="pl-filter"><span>연습 색</span>`+families.map((n,i)=>tag('family'+i,n,i===family?'sel':'')).join('')+`</div>
   </div><div class="pl-games">`+[['practice','01','자유 연습','마음껏 섞고 힌트도 받아요'],['five','05','다섯 색 도전','다섯 칸을 채워 나만의 팔레트 완성'],['freemix','∞','자유롭게 섞기','수채화와 유화로 시험해 봐요']].map(([id,n,t,d])=>tag(id,'<em>'+n+'</em><strong>'+t+'</strong><small>'+d+'</small>')).join('')+
   '</div><div class="pl-stats"><span>성공 '+stats.wins+'회　·　Perfect '+stats.perfect+'회</span>'+tag('records','내 기록')+(game?.finished?tag('review','지난 도전'):'')+'</div>')
  on('records',()=>{
   const days=Object.entries(stats.days).reverse().slice(0,14)
   let start=0
   function history(){
    const set=days.slice(start,start+4)
    popup('내 기록','<div>최장 연속 성공 '+stats.longest+'회 · 오늘의 색 '+streak+'일 연속</div><div class="pl-days">'+(set.length?set.map(([d,v])=>tag('day'+d,'<span style="background:'+P.css(v.q)+'"></span>'+d.slice(4,6)+'.'+d.slice(6)+' · '+pct(v.best))).join(''):'오늘의 색에 도전해 보세요.')+'</div>'+group([tag('prevDay','이전'),tag('nextDay','다음')]),()=>{
     for(const [d,v] of set)on('day'+d,()=>mix(P.recipe(v.q)))
     $('prevDay').disabled=!start;$('nextDay').disabled=start+4>=days.length
     for(const [id,step] of [['prevDay',-4],['nextDay',4]])on(id,()=>{start+=step;$('popup').close();history()})
    })
   }
   history()
  })
  families.forEach((_,i)=>press('family'+i,i===family))
  levels.forEach((_,i)=>press('l'+i,i===level))
  families.forEach((_,i)=>on('family'+i,()=>{family=i;put('family',i);home()}))
  on('review',()=>results())
  levels.forEach((_,i)=>on('l'+i,()=>{level=i;put('level',i);home()}))
  on('day',()=>{if(game?.kind===2&&game.date===today()&&!game.finished)play();else begin(2)})
  on('practice',()=>begin(0));on('five',()=>begin(1));on('freemix',()=>mix());on('resume',play)
  const cover=P.recipe(Q,'gel',4)
  const demo=pigmentBoard($('art'),()=>cover,quality)
  demo.poster([0,3,2])
  demo.destroy()
 }
 function begin(kind){
  if(game&&!game.finished&&(game.i||game.bestQ||game.q.some(Boolean))&&!confirm('진행 중인 도전을 새 문제로 바꿀까요? 저장한 물감은 남아요.'))return
  const date=today(),difficulty=kind===2?1:level,targets=[],seed=kind===2?date:Date.now()>>>0
  // Give a new player a chromatic first challenge. Keep achievable whole-drop
  // targets, stored sessions and the unobstructed neutral family option.
  for(let i=0;i<(kind===1?5:1);i++){
   const base=seed+i*137617
   let pick,best=-Infinity
   for(let trial=0;trial<36;trial++){
    const q=P.mission(difficulty,base+127*trial,targets)
    const [L,a,b]=P.lab(q),chroma=Math.hypot(a,b)
    const fits=kind!==0||!family||familyFor(q)===family
    const desired=kind===0&&family===3?0:difficulty>=2?0:kind===1?[55,42,32,15,0][i]:55
    const grade=(fits?200:0)+Math.min(desired,chroma)-(desired?Math.max(0,37-L):0)
    if(grade>best){pick=q;best=grade}
    if(fits&&grade>=200+desired)break
   }
   targets.push(pick)
  }
  game={kind,date,level:difficulty,targets,i:0,cards:[],q:Q.slice(),best:-1}
  play()
 }
 function play(){
  stop();r=P.recipe(game.q);editor(true)
 }
 function mix(rec,field,points){
  stop();pins=points||(!rec||rec===host?.current?.()?host?.pins?.():null)||[]
  r=clone(rec||host?.current?.()||draft||empty())
  if(!host&&!field&&wetDraft&&wetDraft.q.every((n,i)=>r.pigmentsQ4[i]===n))field=wetDraft.field
  editor(false,field||host?.fieldFor?.(r))
 }
 function grade(){
  const q=r.pigmentsQ4,g=game,s=P.score(q,g.targets[g.i])
  if(s>g.best){g.best=s;g.bestQ=q.slice()}
  if(!g.revealed){
   if(s>=950&&!g.first){
    g.first=q.slice();chime(true)
    stats.wins++;stats.run++;stats.longest=Math.max(stats.longest,stats.run)
   }
   if(s>=990&&!g.perfect){g.perfect=true;stats.perfect++;if(str(g.first)!==str(q))chime(true)}
   if(g.kind===2&&s>=0&&s>(stats.days[g.date]?.best??-1))stats.days[g.date]={best:s,q:q.slice()}
  }
  $('match').textContent=pct(s)
  $('best').textContent='최고 '+pct(g.best)
  $('best').disabled=!g.bestQ
  $('first').hidden=!g.first
  $('flag').textContent=g.revealed?'예시 연습':g.perfect?'Perfect!':g.first?'성공! 99% 도전':'95% 도전'
  $('flag').classList.toggle('success',!!g.first)
  $('meter').style.width=Math.max(0,s/10)+'%'
  $('next').textContent=g.first||g.revealed?(g.i+1===g.targets.length?'결과 보기':'다음 색 →'):'건너뛰기'
  $('clue').textContent=g.revealed?'예시 · '+str(g.targets[g.i]):''
  $('toMix').disabled=!P.sum(q)
  $('match').setAttribute('aria-label','일치율 '+pct(s)+' '+$('flag').textContent)
  $('my').setAttribute('aria-label',P.sum(q)?'내 색 '+tone(q):'내 색 없음')
  $('target').setAttribute('aria-label','목표색 '+tone(g.targets[g.i]))
 }
 function advance(){
  const g=game
  if(!g.first&&!g.revealed)stats.run=0
  g.cards.push({target:g.targets[g.i],best:g.best,q:g.bestQ,first:g.first,revealed:g.revealed})
  g.i++
  if(g.i===g.targets.length){g.finished=true;persist();results();return}
  Object.assign(g,{best:-1,q:Q.slice(),bestQ:null,first:null,perfect:false,revealed:false,hints:0})
  play()
 }
 function hint(){
  const q=r.pigmentsQ4,t=game.targets[game.i],base=P.score(q,t)
  let best=base,msg='최고 배합을 불러와서 다시 조절해 봐요.'
  if(!game.hints&&base>=0){
   const [l,a,b]=P.lab(q),[L,A,B]=P.lab(t)
   const d=[L-l,A-a,B-b],j=d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs)))
   msg='조금 더 '+(d[j]>0?['밝게','붉게','노랗게']:['어둡게','초록빛으로','파랗게'])[j]+' 섞어 봐요.'
  }else for(const i of P.levels[game.level][0])for(const n of [4,-4]){
   const test=q.slice();test[i]+=n
   if(!P.validQ(test))continue
   const s=P.score(test,t)
   if(s>best){best=s;msg=P.names[i]+' 한 방울 '+(n>0?'더 짜 볼까요?':'덜어 볼까요?')}
  }
  if(best===base&&base<1000&&game.hints){
   const i=t.findIndex((v,i)=>v>0&&!q[i])
   msg=i>=0?P.names[i]+'도 섞어 보세요.':'한 방울씩 덜어 비율을 바꿔 보세요.'
  }
  game.hints=(game.hints||0)+1
  $('clue').textContent=base===1000?'완벽하게 맞았어요!':msg
 }
 function results(index=0){
  const cards=game.cards,success=cards.filter(c=>c.first),perfect=success.filter(c=>c.best>=990)
  const c=cards[index]
  shell('end','<div class="pl-final"><div class="pl-top"><h1>나의 색 기록</h1><span>성공 '+success.length+' / '+cards.length+'　·　Perfect '+perfect.length+'회</span></div>'+
   '<div class="pl-strip">'+cards.map((v,i)=>tag('pick'+i,'<span style="background:'+P.css(v.target)+'"></span>'+(i+1),i===index?'sel':'')).join('')+'</div>'+
   '<div class="pl-report"><div class="pl-twins"><span style="background:'+P.css(c.target)+'"><b>목표색</b></span><span style="background:'+(c.q?P.css(c.q):'#eceef3')+'"><b>'+(c.q?'내 최고 색':'빈 팔레트')+'</b></span></div>'+
   '<div><strong>'+tone(c.target)+' · '+pct(c.best)+' · '+(c.revealed?'연습':!c.first?'미완성':'성공')+'</strong><small>예시　'+str(c.target)+'</small><small>내 색　'+(c.q?str(c.q):'—')+'</small>'+
   group([tag('card'+index,'다시 도전'),c.q?tag('take'+index,'최고 색 쓰기'):'',c.q?tag('save'+index,'저장'):''])+'</div></div>'+
   group([tag('again','한 판 더','go'),tag('bank','모두 저장'),tag('main','처음으로')])+'</div>')
  $('bank').disabled=!cards.some(c=>c.q)
  cards.forEach((v,i)=>{on('pick'+i,()=>results(i));press('pick'+i,i===index)})
  cards.forEach((c,i)=>{
   on('take'+i,()=>mix(P.recipe(c.q)))
   on('save'+i,()=>bank([P.recipe(c.q,'water',0,65,false,tone(c.q))]))
   on('card'+i,()=>{game={level:game.level,kind:0,targets:[c.target],i:0,q:Q.slice(),cards:[],best:-1};play()})
  })
  on('bank',()=>bank(cards.filter(c=>c.q).map(c=>P.recipe(c.q,'water',0,65,false,tone(c.q)))))
  on('again',()=>begin(game.kind));on('main',home)
 }

 // Vector metal tube with a wet bead, threaded neck, foil seam and real pigment band.
 let serial=0
 function tubeArt(i){
  const ink=P.css(P.one(i)),id='foil-'+(++serial),label=i===6||i===0||i===4?'#172242':'#fff'
  return `<svg class="pl-paintTube" viewBox="0 0 92 162" aria-hidden="true" focusable="false">
   <defs>
    <linearGradient id="${id}steel"><stop stop-color="#666974"/><stop offset=".12" stop-color="#d9dbdd"/><stop offset=".27" stop-color="#fff"/><stop offset=".55" stop-color="#d6d5ce"/><stop offset=".81" stop-color="#9c9da1"/><stop offset="1" stop-color="#e6e3d9"/></linearGradient>
    <linearGradient id="${id}skin"><stop stop-color="#0c163e" stop-opacity=".36"/><stop offset=".14" stop-color="#1d2243" stop-opacity="0"/><stop offset=".23" stop-color="#fff" stop-opacity=".29"/><stop offset=".46" stop-color="#fff" stop-opacity="0"/><stop offset=".85" stop-color="#122046" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity=".28"/></linearGradient>
    <radialGradient id="${id}bead" cx=".34" cy=".25" r=".79"><stop stop-color="white"/><stop offset=".25" stop-color="${ink}"/><stop offset=".78" stop-color="${ink}"/><stop offset="1" stop-color="#101224" stop-opacity=".24"/></radialGradient>
   </defs>
   <g stroke="#2b3442" stroke-width="1.1" stroke-opacity=".35" fill="url(#${id}steel)">
    <path d="M32 36V18Q46 13 60 18V36Z"/>
    <path d="M17 50Q17 43 31 35H61Q75 43 75 50Z"/>
    <rect x="29" y="30" width="34" height="5" rx="2"/>
    <path d="M32 21L60 19M32 25L60 23M32 29L60 27" stroke-width="2.4"/>
   </g>
   <path class="pl-bead" fill="${ink}" d="M31 19Q29 13 37 9Q44 7 50 1Q50 7 56 10Q62 14 61 19Q44 22 31 19Z"/>
   <path fill="url(#${id}bead)" d="M31 19Q29 13 37 9Q44 7 50 1Q50 7 56 10Q62 14 61 19Q44 22 31 19Z"/>
   <path fill="#faf9f4" stroke="#252636" stroke-opacity=".28" d="M17 49Q46 44 75 49L82 149H10Z"/>
   <path fill="${ink}" d="M17 49Q46 44 75 49L79 113Q46 119 13 113ZM12 130Q46 134 80 130L81 142H11Z"/>
   <g fill="${label}">
    <path d="M48 57C49 68 58 68 58 77A12 12 0 1 1 34 77C34 71 41 68 48 57Z"/>
    <path d="M23 97Q40 93 69 97V100H23Z" opacity=".9"/>
   </g>
   <path d="M39 76Q39 80 42 81" stroke="${ink}" stroke-width="3" stroke-linecap="round" fill="none"/>
   <path fill="url(#${id}skin)" d="M17 49Q46 44 75 49L82 149H10Z"/>
   <path d="M24 119H68M31 124H61" stroke="#192340" stroke-width="2" opacity=".75"/>
   <path d="M12 131L35 149M21 133L43 147M79 138L62 146" stroke="white" stroke-width="3" opacity=".25"/>
   <rect x="8" y="146" width="76" height="12" rx="2" fill="url(#${id}steel)" stroke="#b0ada5"/>
   <path d="M11 152H81" stroke="#171721" opacity=".32" stroke-dasharray="1 2" stroke-width="9"/>
  </svg>`
 }

 function tube(i){
  const color=P.css(P.one(i)),label=P.names[i]
  return `<div class="pl-tube" style="--pig:`+color+`">
   <button id="pl-t`+i+'" aria-label="'+label+` 한 방울 짜기">`+tubeArt(i)+`
   <span>`+label+' <strong id="pl-n'+i+'">0</strong></span></button>'+
   group([tag('minus'+i,'−'),tag('plus'+i,'+')])+'</div>'
 }
 // Vector art is shared by the floating workbench and the standalone mixer.
 function mixingBar(hud){
  const paths={
   hand:'<path fill="#ffd3a4" stroke="#ad6645" d="M12 29c-2-2-3-6-7-10-2-3 1-5 3-3l3 3V5a2.5 2.5 0 0 1 5 0v8c2-2 4-1 5 1 2-1 4 0 4 2 3-1 4 1 3 5l-2 8Z"/><path stroke="#c68553" d="M16 13v4m5-3v4m4-2v3"/>',
   knife:'<path fill="#e1e8f1" stroke="#9caec4" d="M3 28Q1 26 7 17l5-6 7 7-6 5Q5 30 3 28Z"/><path stroke="#fff" d="m5 25 9-10"/><path stroke="#adbbcd" stroke-width="2.6" d="m16 16 2-5 5-2"/><path fill="#ffaf76" stroke="#c87950" d="M19 9 26 2q2-2 4 0t0 4l-7 7Z"/><path stroke="#805032" d="m20 8 4 4"/>',
   even:['#ff7168','#ffb558','#ffdc63','#62d997','#63cbff','#bd91ff'].map((c,i)=>'<path transform="rotate('+i*60+' 16 16)" d="M16 2C25 2 30 14 16 16Q23 10 16 2Z" fill="'+c+'" stroke="none"/>').join('')+'<circle cx="16" cy="16" r="3.2" fill="#fff2ca" stroke="none"/>',
   undo:'<path d="M11 6 4 13l7 7M5 13h12q10 0 10 9v3" stroke-width="2.8"/>',
   redo:'<path d="m21 6 7 7-7 7m6-7H15Q5 13 5 22v3" stroke-width="2.8"/>',
   clear:'<g stroke="#ffb09e" stroke-width="2.3"><path d="M5 8h22M12 8V4h8v4M8 11l1 15q0 2 2 2h10q2 0 2-2l1-15M13 14v9m6-9v9"/></g>',
   pick:'<path d="M9 18 21 6l5 5-12 12-7 2Z" stroke-width="2.5"/><path d="m17 6 9 9" stroke-width="3"/><circle fill="#ffb789" stroke="none" cx="6" cy="27" r="3"/>'
  }
  const button=(id,label)=>tag(id,'<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+paths[id]+'</svg><span>'+label+'</span>')
  return '<div class="pl-bar" role="group" aria-label="물감판 도구">'+button('hand','손')+button('knife','나이프')+button('even','고루 섞기')+(hud?'':button('pick','찍어서 쓰기'))+
   button('undo','이전')+button('redo','이후')+button('clear','비우기')+'<span id="pl-total" role="status"></span></div>'
 }
 function editor(quiz,field){
  const g=game,ids=quiz?P.levels[g.level][0]:[0,1,2,3,4,5,6,7]
  const left=quiz?`<div class="pl-top"><span>`+modes[g.kind]+'　/　'+levels[g.level]+'</span><strong>'+(g.i+1)+' / '+g.targets.length+'</strong></div>':''
  const hud=!!host?.layout&&!quiz
  const picker=`<div id="pl-pickBar" hidden>
    <span id="pl-pickHint" role="status"></span>`+tag('pickCancel',hud?'색 섞기':'취소')+`</div>
    <div id="pl-pickDeck" hidden>
     <div class="pl-samples">`+tag('slot0','① 첫 색')+tag('flip','⇄')+tag('slot1','② 두 번째 색')+`</div>
     <canvas id="pl-streak" aria-label="두 색을 묻힌 붓의 시험 획"></canvas>
     <div class="pl-commit">`+tag('autoPair','자동 선택')+tag('pickDone','붓에 묻히기','go')+`</div>
    </div>`+(hud?'<div id="pl-recent"></div>':'')
  const boardHTML='<div class="pl-main">'+mixingBar(hud)+`<div class="pl-well">
    <canvas id="pl-pool" aria-label="물감판"></canvas>
    <span class="pl-pin" id="pl-pin0" hidden>1</span><span class="pl-pin" id="pl-pin1" hidden>2</span><span id="pl-aim" hidden></span><span id="pl-guide">튜브를 누르거나 이곳으로 끌어 보세요</span>`+(quiz?'<p id="pl-clue" aria-live="polite"></p>':'')+'</div>'+
    '<div class="pl-tubes" style="--tubes:'+ids.length+'">'+ids.map(tube).join('')+'</div>'+picker+'</div>'
  const compare=`<div class="pl-compare"><div><span id="pl-mineLabel">`+(quiz?'내 색':'다 섞이면')+`</span><div id="pl-my" role="img"></div></div>`+
   (quiz?'<div><span>목표 · '+tone(g.targets[g.i])+'</span><div id="pl-target" role="img" style="background:'+P.css(g.targets[g.i])+'"></div></div>':'<div id="pl-recipe"></div><button type="button" id="pl-repick">찍어서 쓰기</button>')+'</div>'
  const gamePanel=quiz?'<div class="pl-round">'+left+'</div>'+`<div class="pl-meter"><span id="pl-meter"></span></div><div class="pl-top"><strong id="pl-match" aria-live="polite"></strong><span id="pl-flag"></span></div>`+
   group([tag('best','최고 —'),tag('first','첫 성공')])+
   group([tag('hint','힌트'),tag('reveal','예시'),tag('next','다음 색','go')])+tag('toMix','그림에 쓰기 →','full'):''
  const materials=`<div class="pl-type">`+group([tag('water','수채화'),tag('fluid','유화'),tag('gel','유화 젤')])+`</div>
    <div class="pl-presets" id="pl-presets"></div>
    <label class="pl-range"><span id="pl-medium"></span><input type="range" min="0" step="1" max="64" id="pl-amount" aria-label="매질 양"></label>
    <label class="pl-range"><span id="pl-loadLabel"></span><input type="range" min="1" max="100" id="pl-load" aria-label="붓에 묻힌 양"></label>
    <div class="pl-paper"><canvas id="pl-paper" aria-label="시험지에 직접 그어 보세요"></canvas>
    `+group([tag('wet','마른 종이'),tag('split','두 색 결'),tag('wipe','지우기')])+'</div>'+
    group([tag('plain',host?'색만 쓰기':'HEX 복사'),tag('apply',host?'물감째 쓰기':'작업실로 보내기','go')])+
    '<div class="pl-save"><input id="pl-name" type="text" maxlength="40" placeholder="내 물감 이름" aria-label="물감 이름">'+tag('save','저장')+tag('export','파일 받기')+'</div>'+
    group([tag('import','불러오기'),tag('double','두 배로'),host?tag('simple','간편 혼합'):''])+
    '<small id="pl-info">팔레트 전체를 고르게 섞은 색을 사용해요.</small>'
  shell(quiz?'game':'mix',(quiz?'':'<div class="pl-tabs">'+tag('boardTab','물감판','sel')+tag('mediaTab',hud?'매질 · 저장':'재료와 시험지')+'</div>')+'<div id="pl-editor" class="pl-editor '+(quiz?'game':'free')+'">'+boardHTML+'<div class="pl-side">'+compare+(quiz?gamePanel:materials)+'</div></div>'+(hud?'<div class="pl-use"><span id="pl-inkChip"></span><div><strong id="pl-current"></strong><small id="pl-detail"></small></div>'+tag('useNow','물감째 쓰기','go')+'</div>':''))
  for(const [id,title] of [['hand','손으로 섞기'],['knife','미술 나이프로 섞기'],['even','고루 섞기'],['undo','이전 · 실행 취소'],['redo','이후 · 다시 실행'],['clear','물감판 비우기'],['best','최고 배합 복구'],['first','첫 성공 배합 복구']])$(id)?.setAttribute('title',title)
  function tab(second){
   root.classList?.toggle('pl-onMedia',second)
   const id=second?'mediaTab':'boardTab'
   $('editor').classList.toggle('pl-material',second)
   for(const tab of ['boardTab','mediaTab']){$(tab).classList.toggle('sel',tab===id);press(tab,tab===id)}
  }
  if(!quiz)for(const id of ['boardTab','mediaTab'])on(id,()=>{if(!picking)tab(id==='mediaTab')})
  let picking=null,showingMedia=false,fillRecent
  if(hud){
   on('useNow',()=>{
    const v=clone(r)
    v.brush.split=false;delete v.brush.pickup
    if(host.apply(v,true))say(tone(v.pigmentsQ4)+' · 그림에 바로 칠해 보세요')
   })
   openPickup=want=>{
    if(want===!!picking){if(!want)tab(false);return}
    tab(false);pickMode(want)
   }
   function updateRecent(){
    // Only pinned recipes belong here. Used paint remains available on
    // the separate history tab, even when a saved card has been deleted.
    const list=shelf.slice(0,5)
    $('recent').innerHTML=list.map((v,i)=>{
     const duo=v.brush.split&&v.brush.pickup
     const face=duo?'linear-gradient(120deg,rgb('+duo[0]+') 49%,rgb('+duo[1]+') 51%)':P.css(v.pigmentsQ4)
     return tag('recent'+i,'<i style="background:'+face+'"></i><small>'+name(recipeTitle(v))+'</small>')
    }).join('')
    list.forEach((v,i)=>{
     $('recent'+i).title=(v.name||recipeTitle(v))+' · 바로 쓰기'
     on('recent'+i,()=>{if(host.apply(clone(v),true))say(recipeTitle(v)+' · 붓에 묻혔어요')})
    })
   }
   fillRecent=updateRecent
  }
  undo=[];redo=[]
  board=pigmentBoard($('pool'),()=>r,quality);board.quiet(quiet);if(field)board.restore(field)
  else if(!quiz&&P.pair(r.pigmentsQ4))board.layOut()
  else board.even()
  function snapshot(){return {r:clone(r),pins:clone(pins),field:board.snapshot(true)}}
  function mark(){undo.push(snapshot());if(undo.length>12)undo.shift();redo=[]}
  function restore(from,to){
   if(!from.length||hold||hand)return
   to.push(snapshot());const prev=from.pop();r=prev.r;pins=prev.pins;board.restore(prev.field);refresh()
  }
  function replace(q){mark();r.pigmentsQ4=q.slice();board.even();refresh()}
  function add(i,n,xy,commit=true,repeat=0){
   if(picking||hand||hold?.preview)return
   const q=r.pigmentsQ4
   if(q[i]+n<0||q[i]+n>1024)return
   if(commit)mark()
   q[i]+=n
   if(n>0){
    board.drop(i,n,xy?.[0],xy?.[1],repeat)
   }
   else{board.reconcile();board.draw()}
   refresh()
  }
  function refresh(){
   const q=r.pigmentsQ4,total=P.sum(q),col=P.css(q)
   if(volatile&&$('notice')&&!$('notice').textContent)say('이 기기에서는 기록이 저장되지 않아요. 물감 파일을 받아 두세요.')
   if(!quiz&&!total)delete r.brush.pickup
   if(!quiz&&$('name').value!==r.name)$('name').value=r.name
   if(quiz)$('mineLabel').textContent=total?'내 색 · '+tone(q):'내 색'
   $('my').setAttribute('aria-label',total?tone(q):'빈 팔레트')
   $('my').style.background=total?col:'repeating-linear-gradient(45deg,#edece8 0 8px,#fff 8px 16px)'
   $('guide').hidden=!!total
   $('total').textContent=total/4+'방울'+(quiz?'':'  ·  ±¼ 조절')
   $('undo').disabled=!undo.length;$('redo').disabled=!redo.length
   if($('pick'))$('pick').disabled=!total
   $('even').disabled=$('clear').disabled=!total
   ids.forEach(i=>{
    $('n'+i).textContent=q[i]/4
    $('t'+i).setAttribute('aria-label',P.names[i]+' '+q[i]/4+'방울, 한 방울 추가')
    $('t'+i).setAttribute('aria-keyshortcuts',String(ids.indexOf(i)+1))
    $('minus'+i).disabled=!q[i];$('plus'+i).disabled=q[i]===1024
    $('t'+i).classList.toggle('filled',!!q[i])
   })
   if(quiz)grade()
   else{
    $('repick').disabled=!total
    $('name').placeholder=total?recipeTitle(r):'내 물감 이름'
    $('recipe').innerHTML=total?'<strong>'+tone(q)+' · '+col.toUpperCase()+'</strong><small>'+str(q)+'</small>':'<strong>나만의 물감</strong><small>탭 1방울 · 꾹 눌러 더 짜기</small>'
    for(const k of ['save','export','plain','apply','double'])$(k).disabled=!total
    if(hud){
     $('current').textContent=total?tone(q):'물감을 짜 보세요'
     $('inkChip').style.background=total?col:'transparent'
     $('detail').textContent=which(r)+' · '+r.medium.amountQ4/4+'방울 · 붓 '+r.brush.loadPct+'%'
     $('useNow').disabled=!total
    $('useNow').textContent=r.brush.split?'전체 색 쓰기':'물감째 쓰기'
    }
    materialUI();paper()
   }
   persist()
  }
  function tools(){
   $('knife').classList.toggle('sel',knife);$('hand').classList.toggle('sel',!knife)
   press('knife',knife);press('hand',!knife)
  }
  tools()
  on('knife',()=>{knife=true;tools()});on('hand',()=>{knife=false;tools()})

  on('undo',()=>restore(undo,redo));on('redo',()=>restore(redo,undo))
  on('even',()=>{if(hold||hand)return;mark();board.even();refresh()})
  on('clear',()=>{if(hold||hand)return;mark();r=empty();pins=[];board.even();refresh()})
  const pool=$('pool')
  const hex=color=>'#'+color.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
  const toPaint=()=>{
   const q=r.pigmentsQ4
   return P.recipe(q,'water',Math.min(1024,P.sum(q)),60,false)
  }
  function carry(colors){
   const next=toPaint()
   if(colors){next.brush.split=true;next.brush.pickup=colors}
   // Keep the swirls intact when moving from a live challenge to the studio.
   mix(next,board.snapshot(true))
   $('mediaTab').onclick()
  }
  const locationOf=e=>{
   const a=pool.getBoundingClientRect()
   return [(e.clientX-a.left)/a.width,(e.clientY-a.top)/a.height]
  }
  function position(el,[u,v],c){
   el.hidden=false
   Object.assign(el.style,{left:100*u+'%',top:100*v+'%',background:c?hex(c):'transparent'})
  }
  function hover(e){
   const point=locationOf(e),color=board.sample(...point,host?.reach?.())
   position($('aim'),point,color)
   $('pickHint').textContent=color?(picking.index+1)+'번 · '+P.label(color)+' '+hex(color):'물감 위로 옮겨 주세요'
  }
  function take(pos){
   const color=board.sample(...pos,host?.reach?.())
   $('aim').hidden=true
   if(!color){$('pickHint').textContent='빈 곳이에요. 물감을 찍어 주세요.';return}
   const {slots,index}=picking
   picking.cursor=pos
   if(picking.fresh)slots.fill(null)
   slots[index]={pos,color}
   picking.fresh=false
   picking.index=1-index
   if(hud)loadPicks()
   else showPicks()
  }
  function sampledRecipe(){
   const v=clone(r),first=picking.slots.find(Boolean)
   if(!first)return null
   // A single point coats both edges with the same colour. The second
   // slot stays empty in the UI and the stored brush stays compatible.
   v.brush.split=true
   v.brush.pickup=picking.slots.map(s=>s?.color||first.color)
   return v
  }
  function loadPicks(){
   const v=sampledRecipe()
   if(!v||!host.apply(v,true)){showPicks();return}
   pins=picking.slots.map(s=>s?.pos||null);r=v;persist()
   if(picking.slots.every(Boolean)){picking.fresh=true;picking.index=0}
   showPicks()
  }
  // Only a committed artwork stroke ends a pending two-colour selection.
  // A pan, cancelled pointer or tap on bare paper is not a paint stroke.
  if(hud)brushChanged=()=>{
   if(picking)showPicks()
   else if($('editor').classList.contains('pl-material'))paper()
  }
  if(hud)afterStroke=()=>{
   if(!picking||!picking.slots.some(Boolean))return
   picking.index=0;picking.fresh=true
   $('slot0').classList.add('pl-active');press('slot0',true)
   $('slot1').classList.remove('pl-active');press('slot1',false)
   $('pickHint').textContent='다음 색은 1번부터 찍어요'
  }

  function showPicks(){
   const {slots,index}=picking,ready=slots.every(Boolean)
   for(let i=0;i<2;i++){
    const s=slots[i],btn=$('slot'+i),pin=$('pin'+i)
    btn.innerHTML='<span style="background:'+(s?hex(s.color):'#ffffff')+'"></span>'+(i+1)+' '+(s?P.label(s.color):i?'두 번째 색':'첫 색')
    btn.title=s?P.label(s.color)+' · '+hex(s.color):'물감판에서 색을 찍어요'
    btn.classList.toggle('pl-active',index===i);press('slot'+i,index===i)
    pin.hidden=true
    if(s?.pos)position(pin,s.pos,s.color)
   }
   const any=slots.some(Boolean)
   $('flip').disabled=!ready
   $('pickDone').disabled=!any
   $('pickHint').textContent=ready?'두 색이 준비됐어요':any?'한 색을 골랐어요. 한 번 더 찍으면 두 색이 돼요':'원하는 색을 찍어 보세요'
   if(hud){
    $('pickDone').textContent=any?'다시 묻히기':'찍어서 쓰기'
    $('autoPair').hidden=true
    $('pickHint').textContent=ready?'두 색을 묻혔어요 · 바로 그려요':any?'바로 그리거나 한 색 더 찍어요':'한 번 찍으면 한 색, 연달아 찍으면 두 색'
   }
   const cv=$('streak')
   const first=slots.find(Boolean)
   cv.hidden=!first
   if(!first)return
   const preview=quiz?toPaint():clone(r)
   preview.brush.split=true;preview.brush.pickup=slots.map(s=>s?.color||first.color)
   // Use the painting engine, including water, gel and brush load.
   const w=480,h=132
   const base=P.rgb(preview.pigmentsQ4),radius=25*P.params(preview).width
   const sw=new Paint(cv,w,h,new Uint8ClampedArray(4*w*h).fill(255))
   sw.rgb.fill(255)
   let prev
   for(let x=36;x<=444;x+=8){
    const pos={x,y:66+16*Math.sin(x/67)}
    if(!hud||!host.preview?.(sw,preview,prev,pos,25))sw.impact({...pos,from:prev||pos,begin:!prev,sweep:true,power0:.68,tool:5,nib:'water',recipe:preview,color:base,power:.68,r:radius})
    prev=pos
   }
   sw.light()
  }
  function pickMode(open){
   if(hud){
    root.classList.toggle('pl-sampling',open)
    $('quick').classList.toggle('sel',open);$('mix').classList.toggle('sel',!open)
    if(open)fillRecent()
    $('recent').hidden=!open
    root.scrollTop=0
    if(!open)refresh()
   }
   $('editor').classList.toggle('pl-picking',open)
   $('pickBar').hidden=$('pickDeck').hidden=!open
   for(const id of ['boardTab','mediaTab'])if($(id))$(id).disabled=open
   const side=root.querySelector('.pl-side')
   if(side)side.inert=open
   if(open){
    board.stop()
    // A saved brush can have one side replaced even on a fresh palette.
    const slots=(r.brush.split?r.brush.pickup:null)?.map((color,i)=>({color,pos:pins[i]}))||[null,null]
    if(slots[0]&&P.pairLabels(r)?.length===1)slots[1]=null
    picking={slots,index:0,cursor:[.5,.5],fresh:hud}
    $('autoPair').hidden=!r.brush.pickup
    pool.tabIndex=0
    pool.setAttribute?.('aria-label','물감판. 방향키로 이동하고 Enter로 색을 찍어요.')
    pool.focus?.({preventScroll:true})
    showPicks()
   }else{
    picking=null;pool.tabIndex=-1
    pool.setAttribute?.('aria-label','물감판')
    for(const id of ['pin0','pin1','aim'])$(id).hidden=true
   }
  }
  pool.onkeydown=e=>{
   if(!picking||hand)return
   const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
   if(!move&&e.key!=='Enter'&&e.key!==' ')return
   e.preventDefault();e.stopPropagation()
   if(!move){if(!e.repeat)take(picking.cursor);return}
   const pos=picking.cursor.map((n,i)=>clamp(n+move[i]*(e.shiftKey?.055:.01)))
   picking.cursor=pos
   const color=board.sample(...pos,host?.reach?.())
   position($('aim'),pos,color)
   $('pickHint').textContent=color?P.label(color)+' · Enter로 선택':'빈 곳 · 방향키로 이동'
  }
  for(const id of ['pick','repick'])on(id,()=>{
   if(picking||!P.sum(r.pigmentsQ4))return
   showingMedia=id==='repick'
   if(!quiz)tab(false)
   pickMode(true)
  })
  for(let i=0;i<2;i++)on('slot'+i,()=>{picking.index=picking.slots.some(Boolean)?i:0;picking.fresh=false;showPicks()})
  $('flip').setAttribute('aria-label','두 색 순서 바꾸기')
  $('flip').setAttribute('title','두 색 순서 바꾸기')
  on('flip',()=>{picking.slots.reverse();if(hud)loadPicks();else showPicks()})
  on('pickCancel',()=>{
   pickMode(false)

   if(!quiz)tab(showingMedia)
   $(hud?'quick':showingMedia?'repick':'pick')?.focus?.({preventScroll:true})
  })
  on('autoPair',()=>{
   pickMode(false);mark();delete r.brush.pickup;r.brush.split=!!P.pair(r.pigmentsQ4)
   refresh();tab(true)
  })
  on('pickDone',()=>{
   if(!picking?.slots.some(Boolean))return
   if(hud)return loadPicks()
   const colors=sampledRecipe().brush.pickup
   pickMode(false)
   if(quiz){carry(colors);return}
   mark();r.brush.split=true;r.brush.pickup=colors
   refresh()

   tab(true)
  })

  const penOK=e=>!(host&&host.pen()&&e.pointerType==='touch')
  pool.onpointerdown=e=>{
   if(hand||hold||!penOK(e)||!P.sum(r.pigmentsQ4))return
   if(picking){
    if(e.button!==0)return
    hand={id:e.pointerId,sampling:true};pool.setPointerCapture?.(e.pointerId)
    hover(e);return
   }
   mark();hand={id:e.pointerId,xy:board.xy(e)};pool.setPointerCapture(e.pointerId);$('undo').disabled=false
  }
  pool.onpointermove=e=>{
   if(hand?.id!==e.pointerId)return
   if(hand.sampling){hover(e);return}
   const [x,y]=board.xy(e),[a,b]=hand.xy
   const n=Math.min(12,Math.ceil(Math.hypot(x-a,y-b)/4))
   for(let j=0;j<n;j++)board.push(a+(x-a)*j/n,b+(y-b)*j/n,(x-a)/n,(y-b)/n,knife)
   hand.xy=[x,y]
  }
  pool.onpointerup=e=>{
   if(hand?.id!==e.pointerId)return
   const sampling=hand.sampling;hand=null
   if(sampling){const pos=locationOf(e);take(pos);return}
   $('redo').disabled=!redo.length;persist()
  }
  pool.onpointercancel=pool.onlostpointercapture=e=>{if(hand?.id===e.pointerId){
   const sampling=hand.sampling;hand=null
   if(sampling){$('aim').hidden=true;showPicks()}else restore(undo,redo)
  }}
  stopHolding=(commit=false)=>{
   if(!hold)return
   if(hold.preview){
    board.endDrag(false)
    $('guide').hidden=!!P.sum(r.pigmentsQ4)
    $('total').textContent=P.sum(r.pigmentsQ4)/4+'방울'+(quiz?'':'  ·  ±¼ 조절')
   }
   const h=hold
   clearTimeout(h.timer);h.btn.classList.remove('press');h.ghost?.remove();hold=null
   if(h.n){
    if(commit){
     undo.push(h.before);if(undo.length>12)undo.shift();redo=[]
    }else{r=h.before.r;board.restore(h.before.field)}
    refresh()
   }
  }
  for(const i of ids){
   const btn=$('t'+i),unit=quiz?4:1
   $('minus'+i).setAttribute('aria-label',P.names[i]+' '+unit/4+'방울 덜기')
   $('plus'+i).setAttribute('aria-label',P.names[i]+' '+unit/4+'방울 추가')
   on('minus'+i,()=>add(i,-unit));on('plus'+i,()=>add(i,unit))
   btn.onclick=e=>{if(!e.detail&&!hold)add(i,4)}
   btn.oncontextmenu=e=>e.preventDefault()
   btn.onpointerdown=e=>{
    if(picking||hand||hold||e.button!==0||r.pigmentsQ4[i]>1020)return
    btn.setPointerCapture(e.pointerId);btn.classList.add('press')
    const h=hold={id:e.pointerId,x:e.clientX,y:e.clientY,n:0,btn}
    function auto(){
     if(hold!==h||h.drag||r.pigmentsQ4[i]>1020)return
     if(!h.n)h.before=snapshot()
     r.pigmentsQ4[i]+=4;board.drop(i,4,undefined,undefined,h.n);h.n++
     $('guide').hidden=true;$('n'+i).textContent=r.pigmentsQ4[i]/4
     $('total').textContent='짜는 중 +'+h.n+'방울'
     $('my').style.background=P.css(r.pigmentsQ4)
     if(quiz)$('mineLabel').textContent='내 색 · '+tone(r.pigmentsQ4)
     if(h.n<8)h.timer=setTimeout(auto,135)
    }
    h.timer=setTimeout(auto,350)
   }
   btn.onpointermove=e=>{
    if(hold?.id!==e.pointerId||!penOK(e))return
    if(hold.n>=8)return
    if(hold.n&&!hold.drag){
     const a=btn.getBoundingClientRect()
     if(e.clientX>=a.left&&e.clientX<=a.right&&e.clientY>=a.top&&e.clientY<=a.bottom)return
    }
    if(hold.drag||Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>8){
     hold.drag=true
     if(!hold.ghost){
      hold.ghost=document.createElement('span');hold.ghost.className='pl-nozzle'
      hold.ghost.innerHTML=tubeArt(i);root.append(hold.ghost)
     }
     const box=pool.getBoundingClientRect()
     Object.assign(hold.ghost.style,{left:e.clientX+'px',top:e.clientY+'px'})
     if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)return
     if(!hold.preview&&!hold.n)hold.before=snapshot()
     const drops=board.extend(i,board.xy(e),Math.min(8-hold.n,Math.floor((1024-r.pigmentsQ4[i])/4)),e.pressure||.5)
     if(!drops)return
     hold.preview=true;$('guide').hidden=true
     $('total').textContent='짜는 중  +'+drops+'방울'
    }
   }
   btn.onpointerup=e=>{
    if(hold?.id!==e.pointerId)return
    const rect=pool.getBoundingClientRect()
    const inside=e.clientX>=rect.left&&e.clientX<rect.right&&e.clientY>=rect.top&&e.clientY<rect.bottom
    if(hold.preview&&inside){
     board.extend(i,board.xy(e),Math.min(8-hold.n,Math.floor((1024-r.pigmentsQ4[i])/4)),e.pressure||.5)
     const n=board.endDrag(true)
     if(!hold.n){undo.push(hold.before);if(undo.length>12)undo.shift();redo=[]}
     hold.preview=false;r.pigmentsQ4[i]+=4*n;if(!hold.n)refresh()
    }else if(!hold.n&&(!hold.drag||inside))add(i,4,hold.drag?board.xy(e):null)
    stopHolding(!hold.drag||inside);chime()
   }
   btn.onlostpointercapture=btn.onpointercancel=e=>{if(hold?.id===e.pointerId)stopHolding()}
  }
  if(quiz){
   on('next',advance);on('first',()=>replace(g.first));on('best',()=>replace(g.bestQ));on('hint',hint)
   on('reveal',()=>{
    if(!g.first&&!g.revealed&&!confirm('예시를 보면 이번 문제는 연습으로 바뀌어요. 볼까요?'))return
    if(!g.first){g.revealed=true;stats.run=0;grade()}
    $('clue').textContent='예시 · '+str(g.targets[g.i]);persist()
   })
   on('toMix',()=>carry())
  }
  let paperPaint
  function paper(){
   const cv=$('paper'),w=960,h=278
   if(!paperPaint){
   const data=new Uint8ClampedArray(w*h*4).fill(255)
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    if(i>344&&i<451||i>552&&i<560)data.fill(i<480?174:40,(j*w+i)*4,(j*w+i)*4+3)
   }
   paperPaint=new Paint(cv,w,h,data)
   }
   paperPaint.rgb.set(paperPaint.raw);paperPaint.z.fill(0);paperPaint.ink.fill(0)
   if(P.sum(r.pigmentsQ4)){
    let a
    for(let i=60;i<905;i+=12){
     const b={x:i,y:112+42*Math.cos(i*.01)}
     swatch(b,a,38);a=b
    }
   }
   paperPaint.light()
  }
  function swatch(b,a,size,pose){
   if(hud&&host.preview?.(paperPaint,r,a,b,size,pose))return
   paperPaint.impact({...b,from:a||b,begin:!a,sweep:true,pose,power0:.66,tool:5,nib:'water',recipe:r,color:P.rgb(r.pigmentsQ4),power:.66,r:size*P.params(r).width})
  }
  function adjust(...args){
   const next=P.recipe(...args)
   if(r.brush.pickup)next.brush.pickup=clone(r.brush.pickup)
   if(r.brush.split)next.brush.split=true
   if(r.brush.finite&&next.material==='oil')next.brush.finite=true
   return next
  }
  function materialUI(){
   const kind=r.medium.kind,water=kind==='water',m=r.medium.amountQ4
   for(const k of ['water','fluid','gel'])$(k).classList.toggle('sel',k===kind)
   $('wet').textContent=water?(r.surface==='wet'?'젖은 종이':'마른 종이'):(r.brush.finite?'한 붓 소진':'자동 충전')
   const sampled=r.brush.pickup,pair=sampled||P.pair(r.pigmentsQ4),dual=pair&&r.brush.split
   const single=sampled&&sampled[0].every((n,i)=>n===sampled[1][i])
   $('split').textContent=sampled?(single?'찍은 한 색':'찍은 두 색'):'두 색 결'
   $('repick').innerHTML=sampled?'<span class="pl-patches">'+sampled.map(color=>'<span style="background:'+hex(color)+'"></span>').join('')+'</span>다시 찍기':'찍어서 쓰기'
   $('repick').setAttribute('aria-label',sampled?sampled.map(hex).join(', ')+' 다시 찍기':'물감판에서 색 찍기')
   $('split').disabled=!pair
   press('split',dual);$('split').classList.toggle('sel',!!dual)
   $('info').textContent=dual&&sampled?recipeTitle(r)+(single?' · 직접 찍은 한 색':' · 직접 찍은 두 색'):dual?pair.map(i=>P.names[i]).join(' + ')+' 결로 칠해요.':!water&&r.brush.finite?'붓을 떼고 새로 그으면 다시 채워져요.':'두 색 결은 가장 많이 짠 두 안료를 나란히 묻혀요.'
   $('medium').textContent=(water?'물':kind==='gel'?'젤':'오일')+' '+m/4+'방울 · '+Math.round(P.params(r).m*100)+'%'
   $('amount').max=Math.max(64,Math.min(1024,4*P.sum(r.pigmentsQ4)),m);$('amount').value=m
   $('loadLabel').textContent='붓에 묻히기 '+r.brush.loadPct+'%';$('load').value=r.brush.loadPct
   for(const key of ['amount','load']){
    const input=$(key)
    input.style?.setProperty?.('--v',100*input.value/input.max+'%')
   }
   $('presets').innerHTML=(water?['진하게','맑게','번지게']:['튜브 그대로','부드럽게','두껍게']).map((v,i)=>tag('preset'+i,v)).join('')
   for(let i=0;i<3;i++)on('preset'+i,()=>{
    mark();const q=r.pigmentsQ4
    r=adjust(q,water?'water':i===2?'gel':'fluid',Math.min(1024,Math.round((P.sum(q)||16)*(water?[.25,1,3]:[0,.25,.5])[i])),(water?[75,60,80]:[65,60,90])[i],water&&i===2,r.name)
    board.draw();refresh()
   })
  }
  if(!quiz){
   if(soloFile())$('apply').textContent='그림용 파일 받기'
   $('name').value=r.name;$('name').oninput=()=>{r.name=$('name').value;persist()}
   for(const k of ['water','fluid','gel'])on(k,()=>{
    if(k===r.medium.kind)return
    mark();memory[r.medium.kind]=[r.medium.amountQ4,r.brush.loadPct,r.surface==='wet']
    r=adjust(r.pigmentsQ4,k,...memory[k],r.name);board.draw();refresh()
   })
   for(const id of ['amount','load']){
    let started=false
    $(id).oninput=()=>{if(!started){mark();started=true}
     if(id==='amount')r.medium.amountQ4=+$(id).value;else r.brush.loadPct=+$(id).value
     board.draw();refresh()}
    $(id).onchange=()=>{started=false}
   }
   on('wet',()=>{
    mark()
    if(r.medium.kind==='water')r.surface=r.surface==='wet'?'dry':'wet'
    else r.brush.finite=!r.brush.finite
    refresh()
   })
   on('split',()=>{mark();r.brush.split=!r.brush.split;refresh()})
   on('double',()=>{
    if(Math.max(...r.pigmentsQ4,r.medium.amountQ4)>512)return say('한 가지당 최대 256방울이에요.')
    mark();r.pigmentsQ4=r.pigmentsQ4.map(n=>n*2);r.medium.amountQ4*=2;board.reconcile();board.draw();refresh()
   })
   const cv=$('paper')
   let last,testInput,testId
   function trace(e){
    const box=cv.getBoundingClientRect(),b={x:cv.width*(e.clientX-box.left)/box.width,y:cv.height*(e.clientY-box.top)/box.height}
    if(last)PenInput.update(testInput,e)
    swatch(b,last,22,r.brush.split?PenInput.orientation(testInput):undefined);last=b;paperPaint.light()
   }
   cv.onpointerdown=e=>{if(testId==null&&penOK(e)&&P.sum(r.pigmentsQ4)){testId=e.pointerId;testInput=PenInput.begin(e);cv.setPointerCapture(e.pointerId);last=null;trace(e)}}
   cv.onpointermove=e=>{if(testId===e.pointerId&&cv.hasPointerCapture(e.pointerId))trace(e)}
   cv.onpointerup=cv.onpointercancel=cv.onlostpointercapture=e=>{if(testId===e.pointerId){testId=null;last=testInput=null;paperPaint.endSweep()}}
   on('wipe',()=>{paperPaint.rgb.set(paperPaint.raw);paperPaint.z.fill(0);paperPaint.ink.fill(0);paperPaint.light()});on('simple',()=>host.simple())
   on('save',()=>bank([r]));on('import',()=>$('file').click());on('export',()=>send(r))
   on('plain',async()=>{
    if(host){if(host.apply(clone(r),false))say(tone(r.pigmentsQ4)+' · 색만 가져왔어요');return}
    try{await navigator.clipboard.writeText(P.css(r.pigmentsQ4));say('기본색을 복사했어요.')}catch{prompt('색상 코드',P.css(r.pigmentsQ4))}
   })
   on('apply',()=>{
    if(host){if(host.apply(clone(r),true))say(recipeTitle(r)+' · 바로 그려요');return}
    if(soloFile()){send(r);say('작업실의 색 섞기에서 물감 파일을 불러오세요.');return}
    const v=clone(r);v.name=''
    location.href='../#paint='+encodeURIComponent(JSON.stringify(v))
   })
  }
  refresh()
 }

 function soloFile(){return !host&&(location.protocol==='file:'||!window.impastoParent)}
 function send(rec){
  const a=document.createElement('a');a.download='Impasto-'+(rec.name||tone(rec.pigmentsQ4))+'.impastopaint'
  a.href=URL.createObjectURL(new Blob([JSON.stringify(rec)],{type:'application/json'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 async function saveShelf(next){
  if(next.length>120){say('내 물감은 120개까지 담을 수 있어요.');return false}
  try{
   if(host)await host.write(next)
   else localStorage.setItem('impasto16-shelf',JSON.stringify(next))
   shelf=next;return true
  }catch{say('저장하지 못했어요. 파일 받기로 따로 보관해 주세요.');return false}
 }
 async function bank(list){
  const next=shelf.slice()
  for(const rec of list){
   const v=clone(rec)
   if(!P.valid(v))continue
   v.name=v.name.trim()||recipeTitle(v)+' '+which(v)
   if(!next.some(x=>JSON.stringify(v)===JSON.stringify(x)))next.unshift(v)
  }
  if(next.length===shelf.length)return say('새로 담을 배합이 없어요.')
  if(await saveShelf(next))say('내 물감에 담았어요.')
 }
 function showShelf(offset=0,history=false){
  const list=history&&host?host.used():shelf
  const filter=host?'<div class="pl-library">'+tag('saved','저장한 물감',history?'':'sel')+tag('used','그림에 쓴 물감',history?'sel':'')+'</div>':''
  offset=Math.min(offset,Math.max(0,Math.floor((list.length-1)/2)*2))
  const batch=list.slice(offset,offset+2)
  shell('shelf','<div class="pl-final"><div class="pl-top"><h1>내 물감</h1>'+group([tag('import','파일 불러오기'),tag('new','새 물감','go')])+'</div>'+
   filter+(!list.length?'<p class="pl-empty">'+(history?'이 그림에 물감으로 칠하면 여기에 남아요.':'저장한 물감이 없어요. 색 섞기에서 마음에 드는 배합을 저장해 보세요.')+'</p>':'')+
   '<div class="pl-cards">'+batch.map((v,j)=>{const i=offset+j;return '<div>'+tag('open'+i,'<canvas width="620" height="184" id="pl-sample'+i+'"></canvas><strong>'+(history?'작품 속 · ':'')+name(v.name||recipeTitle(v))+'</strong><small>'+recipeTitle(v)+' · '+str(v.pigmentsQ4)+'</small><small>'+which(v)+' '+v.medium.amountQ4/4+'방울 · 붓 '+v.brush.loadPct+'%</small>')+group([tag('file'+i,'받기'),!history?tag('del'+i,'🗑️ 삭제','pl-delete'):tag('keep'+i,'저장'),host?tag('use'+i,'바로 쓰기'):''])+'</div>'}).join('')+'</div>'+(list.length>2?group([tag('prev','← 이전'),'<span>'+(offset/2+1)+' / '+Math.ceil(list.length/2)+'</span>',tag('more','다음 →')]):'')+'</div>')
  on('saved',()=>showShelf());on('used',()=>showShelf(0,true))
  if(list.length>2){
   $('prev').disabled=!offset;$('more').disabled=offset+2>=list.length
   on('prev',()=>showShelf(offset-2,history));on('more',()=>showShelf(offset+2,history))
  }
  batch.forEach((v,j)=>{
   const i=offset+j
   const sheet=new Paint($('sample'+i),620,184,new Uint8ClampedArray(620*184*4).fill(255));sheet.rgb.fill(255)
   sheet.impact({tool:5,nib:'water',recipe:v,color:P.rgb(v.pigmentsQ4),x:552,y:86,from:{x:68,y:100},begin:true,power:.7,r:42*P.params(v).width});sheet.light()
   on('open'+i,()=>mix(v));on('file'+i,()=>send(v));on('use'+i,()=>{if(host.apply(clone(v),true))say(recipeTitle(v)+' · 바로 그려요')})
   if(!history){
    const title=v.name||recipeTitle(v)
    $('del'+i).setAttribute('aria-label',title+' 삭제')
    on('del'+i,()=>popup('이 물감을 삭제할까요?',
     '<div class="pl-remove"><i style="background:'+P.css(v.pigmentsQ4)+'"></i><strong>'+name(title)+'</strong></div>'+
     '<small>내 물감에서 이 배합만 지워요. 그림과 붓에 묻은 색은 그대로 남아요.</small>'+
     group([tag('cancelDelete','취소'),tag('deletePaint','🗑️ 삭제하기','pl-delete')]),()=>{
      const box=$('popup')
      on('cancelDelete',()=>box.close())
      on('deletePaint',async()=>{
       const btn=$('deletePaint')
       if(btn.disabled)return
       btn.disabled=true
       if(await saveShelf(shelf.filter(x=>x!==v))){
        box.close();showShelf(offset);say(title+' · 내 물감에서 삭제했어요')
       }else{btn.disabled=false;box.close()}
      })
     }))
   }
   on('keep'+i,async()=>{await bank([v]);showShelf()})
  })
  on('import',()=>$('file').click());on('new',()=>mix(empty()))
 }
 root.onkeydown=e=>{
  if(e.target?.type==='text'||$('popup')?.open||hand||hold||e.altKey)return
  if(host?.layout&&['mix','shelf'].includes(page)&&e.key==='Escape'){e.preventDefault();e.stopPropagation();host.close();return}
  if($('pickBar')&&!$('pickBar').hidden){
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();$('pickCancel').click()}
   return
  }
  let id
  if(e.ctrlKey||e.metaKey){if(e.key.toLowerCase()==='z')id=e.shiftKey?'redo':'undo'}
  else if(page==='game'||page==='mix'){
   const ids=page==='game'?P.levels[game.level][0]:[0,1,2,3,4,5,6,7]
   if(/^[1-8]$/.test(e.key)&&ids[+e.key-1]!==undefined)id='t'+ids[+e.key-1]
   if(e.key.toLowerCase()==='h')id='hint'
  }
  if(id&&$(id)){e.preventDefault();e.stopPropagation();if(!e.repeat)$(id).click()}
 }
 const release=()=>{stopHolding();if(hand)$('pool').onpointercancel({pointerId:hand.id});board?.stop()}
 const invisible=()=>{if(document.hidden){release();rememberSurface()}}
 document.addEventListener?.('visibilitychange',invisible)
 window.addEventListener('orientationchange',release)
 window.addEventListener('blur',release)
 return {flush(){if(!hand&&!hold&&saveTimer)rememberSurface()},painted(){afterStroke?.()},brushChanged(){brushChanged?.()},open(next,rec){if(host)shelf=host.shelf();if(next==='pickup'&&host){
    mix(rec);if(P.sum(r.pigmentsQ4))openPickup(true)
   }else if(next==='mix')mix(rec);else if(next==='shelf')showShelf();else home()},
  destroy(){stop();document.removeEventListener?.('visibilitychange',invisible);window.removeEventListener('orientationchange',release);window.removeEventListener('blur',release);root.onkeydown=null;ac?.close().catch(()=>{});root.replaceChildren()}}
}
