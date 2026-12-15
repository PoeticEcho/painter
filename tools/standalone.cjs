'use strict'
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const base=fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
const read=f=>fs.readFileSync(path.join(base,f))
const mime={svg:'image/svg+xml',webp:'image/webp',json:'application/json',png:'image/png',ico:'image/x-icon'}
const assets={}
for(const file of [...fs.readdirSync(base).filter(f=>/\.(webp|svg|ico)$/.test(f)),...fs.readdirSync(path.join(base,'assets')).filter(f=>/\.(svg|json|webp)$/.test(f)).map(f=>'assets/'+f),'assets/apple-touch-icon.png']){
 assets[file]='data:'+mime[file.split('.').pop()]+';base64,'+read(file).toString('base64')
}
let html=read('index.html').toString().replace(/<meta (?:property="og:|name="twitter:)[^>]+>|<link rel="(?:manifest|canonical)"[^>]+>/g,'')
 .replace('<link rel="stylesheet" href="room15.css">',()=>'<style>'+read('room15.css')+'</style>')
 .replace('<script src="room15.js"></script>',()=>'<script>window.impastoAssets='+JSON.stringify(assets)+'</script>\n<script>'+read('room15.js').toString().replace(/<\/script/gi,'<\\/script')+'</script>')
html=html.replace(/(src|href)="([^"]+)"/g,(s,k,v)=>assets[v]?k+'="'+assets[v]+'"':s)
const target=process.argv[2]||path.join(root,'Impasto-v16.5-Offline.html')
fs.writeFileSync(target,html)
console.log('Offline HTML',Object.keys(assets).length,'assets',Buffer.byteLength(html),'bytes')
