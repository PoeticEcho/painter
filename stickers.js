'use strict'
// All paths use the same 100-unit square in the picker and the paint engine.
// The first pigment is replaceable. Details stay legible in custom colours.
const stampGroups=[
 ['모양',['star','heart','flower','paw','music','cloud']],
 ['하늘',['sun','moon','rainbow','planet','rocket','spark']],
 ['자연',['butterfly','bee','leaf','pine','mushroom','tulip']],
 ['동물',['cat','bunny','fish','whale','bear','frog']]
]
const stickerParts=(()=>{
 const dot=(x,y,r)=>'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 -'+2*r+' 0Z'
 const dark='#39324b',cream='#fff6d9',white='#ffffff',pink='#ff8891',yellow='#ffca39',green='#59b88a'
 const cheeks=(y,g=20)=>[pink,dot(50-g,y,5)+dot(50+g,y,5)]
 const eyes=(y,g=13)=>[dark,dot(50-g,y,3.5)+dot(50+g,y,3.5)]
 const smile=y=>[dark,'M43 '+y+'q7 6 14 0q-7 15 -14 0Z']
 const glint=(x,y,s)=>'M'+x+' '+(y-s)+'q0 '+s+' '+s+' '+s+'q-'+s+' 0 -'+s+' '+s+'q0 -'+s+' -'+s+' -'+s+'q'+s+' 0 '+s+' -'+s+'Z'
 const all={}
 function add(id,title,base,path,...accents){
  if(title)motifs[id]=[title,base,path]
  all[id]=[[base,path],...accents]
 }
 const old=(id,...accents)=>add(id,null,motifs[id][1],motifs[id][2],...accents)
 old('star',cheeks(57,17),eyes(48,12),smile(56))
 old('heart',['#ffceca','M14 33Q16 13 36 18Q22 20 14 33Z'],eyes(43),smile(53))
 old('flower',[yellow,dot(50,50,17)],[cream,dot(44,45,5)])
 old('paw',[cream,'M50 81C26 67 45 59 50 67C55 59 74 67 50 81Z'])
 old('music',[cream,glint(53,20,7)+glint(15,30,12)])
 old('cloud',cheeks(61,23),eyes(54,15),smile(61))
 const rays=Array.from({length:12},(_,i)=>{
  const a=tau*i/12,p=(r,t)=>[50+r*Math.cos(t),50+r*Math.sin(t)].map(Math.round).join(' ')
  return 'M'+p(36,a-.15)+'L'+p(49,a)+'L'+p(36,a+.15)+'Z'
 }).join('')
 add('sun','햇님',yellow,dot(50,50,32),['#ff973f',rays],cheeks(56,19),eyes(47),smile(56))
 add('moon','달님','#ffdc73','M65 4A46 46 0 1 0 96 66Q31 76 65 4Z',
  ['#b599ff',glint(78,32,17)+glint(91,11,6)],[dark,'M18 49Q26 55 34 48Q27 64 18 49Z'],[pink,dot(26,61,5)])
 const bands=['#ff8177','#ffb14c','#f8df68','#67c995','#619df4','#a990f5']
 const arc=r=>'M'+(50-r)+' 72a'+r+' '+r+' 0 0 1 '+2*r+' 0h-6a'+(r-6)+' '+(r-6)+' 0 0 0 -'+(2*r-12)+' 0Z'
 add('rainbow','무지개',bands[0],arc(48),...bands.slice(1).map((c,i)=>[c,arc(42-6*i)]),
  ['#dcf5ff','M11 84C-4 83 -1 66 10 67C14 54 32 57 32 69C46 66 48 82 35 84ZM65 84C51 82 54 67 68 69C68 57 85 54 90 67C101 66 104 83 89 84Z'])
 add('planet','행성','#9b88ec',dot(50,50,34),['#7158c3','M21 33Q45 52 78 31L81 38Q50 60 18 41ZM29 76Q55 77 83 57L78 69Q61 83 40 82Z'],
  ['#ffcb81','M16 50C-29 93 137 22 80 31L76 27C154 10 -26 120 15 44Z'],[cream,glint(14,18,10)+dot(45,27,4)+glint(86,77,9)])
 add('rocket','로켓','#ff715f','M25 40Q6 44 2 66L27 61ZM58 72L54 98Q76 90 78 61ZM45 25Q68 2 96 5Q98 30 78 53Z',
  [yellow,'M19 64Q6 73 4 96Q23 93 37 80Z'],['#e4f2ff','M18 54L41 78Q63 71 83 42L58 17Q31 32 18 54Z'],
  ['#5a649c',dot(56,44,13)+'M17 58L37 79L31 84L12 64Z'],['#64dbed',dot(56,44,9)],[white,dot(53,41,3)])
 add('spark','반짝별','#f9be39',glint(41,54,40),['#fc889b',glint(77,20,17)],['#84d4ff',glint(83,81,13)],[cream,glint(41,54,19)])
 add('butterfly','나비','#f597c6','M50 47C12 -18 -16 31 20 53C-4 85 29 103 50 62C71 103 104 85 80 53C116 31 88 -18 50 47Z',
  ['#a56ac7',dot(24,36,11)+dot(76,36,11)],[cream,dot(27,66,8)+dot(73,66,8)+dot(21,32,4)+dot(79,32,4)],
  [dark,'M46 39Q41 68 50 77Q59 68 54 39L67 20L52 34L48 34L33 20Z'],[dark,dot(50,41,6)])
 add('bee','꿀벌','#ffcf45','M10 55Q11 29 51 29C95 29 101 82 54 84Q14 86 10 55Z',
  ['#c1edff','M39 31C-1 15 36 -11 46 27C64 -16 93 25 54 31Z'],
  [dark,'M26 36Q16 54 27 78L39 83Q24 54 39 31ZM45 30Q35 58 48 84H58Q45 63 54 29ZM11 50L1 58L13 62Z'+dot(72,50,4)],
  [pink,dot(71,63,6)])
 add('leaf','나뭇잎',green,'M17 81Q-3 18 91 6Q95 88 17 81Z',
  ['#317e5b','M8 89L73 26L13 97ZM35 66L26 37L39 60L66 60Z'],['#c5ee8c','M44 47L43 27L48 44L76 40Z'])
 add('pine','나무','#35ae87','M50 3L76 41H65L87 64H73L95 85H5L27 64H13L35 41H24Z',
  ['#955340','M43 85H57V98H43Z'],['#9ddd94','M50 3L76 41Q54 31 24 41Z'],[yellow,dot(33,57,5)+dot(67,72,5)],['#fc8487',dot(53,33,5)+dot(40,75,5)])
 add('mushroom','버섯','#fa7267','M6 57C-5 38 23 5 50 5C77 5 105 38 94 57Q77 68 6 57Z',
  [cream,'M34 58Q9 100 50 95Q91 100 66 58Z'+dot(29,34,9)+dot(54,21,7)+dot(73,41,11)],eyes(72,10),smile(79))
 add('tulip','튤립','#ff839d','M50 59Q15 58 18 9L36 23L50 3L64 23L82 9Q85 58 50 59Z',
  ['#dc4e79','M18 9Q23 49 50 59Q56 26 18 9Z'],[green,'M47 59V81Q36 62 9 62Q14 95 50 96Q86 95 91 58Q73 58 53 77V59Z'])
 add('cat','고양이','#ffb459','M12 38L14 6L38 22Q50 20 62 22L86 6L88 38C113 108 -13 108 12 38Z',
  [pink,'M21 33L21 19L32 27ZM79 33V19L68 27Z'],['#d47d46','M38 23L42 36L45 22ZM49 21L53 38L57 22Z'],
  [cream,dot(50,66,17)],cheeks(61,27),eyes(51,17),[dark,'M44 60H56L50 67ZM24 61L0 56L0 59ZM24 66L1 69V73ZM76 61L100 56V59ZM76 66L99 69V73Z'])
 add('bunny','토끼','#fff0df','M20 43C-3 -10 34 -15 42 36H58C66 -15 103 -10 80 43C132 113 -32 113 20 43Z',
  [pink,'M26 39Q13 -9 36 37ZM74 39Q87 -9 64 37Z'],cheeks(69,24),eyes(60,16),smile(69))
 add('fish','물고기','#52bddc','M74 40L98 21L92 51L98 80L74 60C20 125 -35 0 45 19Q62 21 74 40Z',
  ['#2a7fac','M36 44Q55 43 50 65Q38 59 36 44Z'],[cream,dot(23,44,10)],[dark,dot(21,44,5)],['#9ce4ee',dot(12,12,6)+dot(28,5,4)])
 add('whale','고래','#628fe5','M4 60C7 16 52 21 65 52Q86 75 82 43Q66 39 67 25Q78 21 85 33Q93 16 99 23Q99 40 90 43Q96 92 48 92Q6 94 4 60Z',
  ['#c3eeff','M6 69Q36 99 81 80Q31 110 6 69ZM32 23Q10 11 17 5Q28 1 32 23ZM37 23Q40 1 50 5Q57 11 37 23Z'],[dark,dot(25,53,4)],[pink,dot(32,64,6)])
 add('bear','곰','#bc8057','M11 43C-12 11 22 -7 35 17Q50 11 65 17C78 -7 112 11 89 43C108 111 -8 111 11 43Z',[cream,dot(50,66,17)],eyes(49,17),[dark,dot(50,61,6)],smile(69))
 add('frog','개구리','#88cc60','M6 53C-2 18 23 1 42 20H58C77 1 102 18 94 53Q100 92 50 92Q0 92 6 53Z',
  [white,dot(26,32,13)+dot(74,32,13)],eyes(32,24),cheeks(57,29),smile(61))
 all.bubble=[['#80ceff',dot(50,50,46)+dot(50,50,41)],['#ffa9cd','M12 60Q25 98 66 87Q32 93 12 60Z'],['#9be6f4','M13 41Q16 9 57 14Q27 14 13 41Z'],[white,dot(27,32,7)+dot(42,22,3)+glint(77,60,9)]]
 all.flake=[['#91d9fa',Array.from({length:6},(_,i)=>{
  const v=(x,y)=>[50+x*Math.cos(i*tau/6)-y*Math.sin(i*tau/6),50+x*Math.sin(i*tau/6)+y*Math.cos(i*tau/6)].map(Math.round).join(' ')
  return 'M'+[[0,-3],[22,-3],[30,-16],[36,-14],[30,-3],[46,-3],[46,3],[30,3],[36,14],[30,16],[22,3],[0,3]].map(a=>v(...a)).join('L')+'Z'
 }).join('')],[white,dot(50,50,6)]]
 all.diamond=[[yellow,glint(50,50,48)],[cream,glint(50,50,20)]]
 return all
})()
function stickerSVG(id,tint){
 return '<svg viewBox="0 0 100 100" aria-hidden="true">'+stickerParts[id].map(([c,path],i)=>'<path fill="'+(!i&&tint?tint:c)+'" fill-rule="evenodd" d="'+path+'"/>').join('')+'</svg>'
}
