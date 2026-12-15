'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const dir=path.resolve(__dirname,'..')
const src=f=>fs.readFileSync(path.join(dir,f),'utf8')
const folder=path.join(dir,'quiz')
const js=['paint','pigment','pen-input','fluid','lab'].map(k=>src(k+'.js')).join('\n;\n')
const top='<!doctype html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#1a1a1d"><title>Impasto · 색 맞추기</title>'
const body='<style>body{background:#1a1a1d;margin:0}main#paintLab{position:fixed}'+src('lab.css')+'</style></head><body><main id="paintLab"></main><script>'+js.replace(/<\/script/gi,'<\\/script')+'\n;paintLab(document.querySelector("#paintLab"),null).open("home");'
const end='</script></body></html>'
const offline=top+body+end
const meta='<meta name="description" content="나의 튜브 팔레트로 오늘의 색을 섞어 맞추는 색깔 퀴즈."><meta property="og:type" content="website"><meta property="og:locale" content="ko_KR"><meta property="og:title" content="Impasto · 색 맞추기"><meta property="og:description" content="나의 튜브 팔레트로 오늘의 색을 섞어 맞추는 색깔 퀴즈."><meta property="og:url" content="https://kidpainter.vercel.app/quiz/"><link rel="canonical" href="https://kidpainter.vercel.app/quiz/"><meta property="og:image" content="https://kidpainter.vercel.app/assets/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="https://kidpainter.vercel.app/assets/og.png">'
const page=top+meta+'<link rel="icon" href="icon-192.png"><link rel="manifest" href="manifest.webmanifest">'+body+'window.impastoParent=true;if(navigator.serviceWorker&&isSecureContext)navigator.serviceWorker.register("../sw.js",{scope:"../"}).catch(()=>{});'+end
fs.mkdirSync(folder,{recursive:true})
for(const f of ['icon-192.png','icon-512.png','icon-mask.png'])fs.copyFileSync(path.join(dir,'assets',f),path.join(folder,f))
const manifest=JSON.parse(src('manifest.webmanifest'))
Object.assign(manifest,{name:'Impasto · 색 맞추기',short_name:'색 맞추기',description:'나의 튜브 팔레트와 오늘의 색',background_color:'#1a1a1d',theme_color:'#1a1a1d'})
for(const icon of manifest.icons)icon.src=icon.src.split('/').pop()
fs.writeFileSync(path.join(folder,'manifest.webmanifest'),JSON.stringify(manifest,null,2))
fs.writeFileSync(path.join(folder,'index.html'),page)
if(process.argv[2])fs.writeFileSync(process.argv[2],offline)
if(process.argv[3]){
 const out=process.argv[3];fs.cpSync(folder,out,{recursive:true})
 fs.writeFileSync(path.join(out,'index.html'),page.replace('impastoParent=true','impastoParent=false').replace('../sw.js','./sw.js').replace('scope:"../"','scope:"./"'))
 const files=fs.readdirSync(folder)
 const digests=Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(out,f))).digest('hex')]))
 const hash=crypto.createHash('sha256').update(JSON.stringify(digests)).digest('hex').slice(0,16)
 fs.writeFileSync(path.join(out,'sw.js'),src('sw.js').replace(/^const build=.*/m,"const build='"+hash+"'").replace(/^const files=.*/m,'const files='+JSON.stringify(files)).replace(/^const digests=.*/m,'const digests='+JSON.stringify(digests)))
}
