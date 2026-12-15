// Run after editing any app file, before serving or packaging.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const root=path.join(__dirname,'..')
const folder=fs.existsSync(path.join(root,'index.html'))?root:path.join(root,'dist')
// Keep the standalone source modules editable, but require just two render-blocking files.
const groups={
 js:'brush-io codec history journal smart-fill paint pigment sound pens pen-input app kids stickers wonder patterns studio credits signature lettering atelier cut-photo selection sheets project brushes vault offline toolbox workspace bucket-ui fluid lab boards bridge play-source',
 css:'style kids studio desk wonder brushes vault atelier patterns toolbox workspace lab'
}
const bundled=new Set()
for(const [ext,modules] of Object.entries(groups)){
 const target=path.join(folder,'room15.'+ext)
 const source=modules.split(' ').map(name=>{
  const file=name+'.'+ext
  bundled.add(file)
  return fs.readFileSync(path.join(folder,file),'utf8')
 }).join(ext==='js'?'\n;\n':'\n')
 if(process.argv.includes('--check')){
  if(!fs.existsSync(target)||fs.readFileSync(target,'utf8')!==source)throw Error('Rebuild '+target)
 }else fs.writeFileSync(target,source)
}
bundled.delete('paint.js') // Also used by prepare.js.
// Same-origin recovery path also works with legacy root-only navigation handlers.
const entry=path.join(folder,'start','index.html')
const fallback=fs.readFileSync(path.join(folder,'index.html'),'utf8').replace('<head>','<head><base href="../">')
if(process.argv.includes('--check')){
 if(!fs.existsSync(entry)||fs.readFileSync(entry,'utf8')!==fallback)throw Error('Rebuild start/index.html')
}else{
 fs.mkdirSync(path.dirname(entry),{recursive:true})
 fs.writeFileSync(entry,fallback)
}
// Normalize Windows separators first so the og.* exclusion also applies there.
const files=fs.readdirSync(folder,{recursive:true}).map(f=>f.replaceAll('\\','/')).filter(f=>!bundled.has(f)&&f!=='sw.js'&& !f.startsWith('assets/og.')&&
 (/^[^/\\]+\.(html|js|css|webmanifest|ico|webp|svg)$/.test(f)||/^(?:assets|start|quiz)[/\\]/.test(f))&&fs.statSync(path.join(folder,f)).isFile()).sort()
const worker=path.join(folder,'sw.js')
const digests=Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(folder,f))).digest('hex')]))
const template=fs.readFileSync(worker,'utf8').replace(/^const build=.*/m,"const build='pending'").replace(/^const files=.*/m,'const files='+JSON.stringify(files)).replace(/^const digests=.*/m,'const digests='+JSON.stringify(digests))
const hash=crypto.createHash('sha256').update(template)
for(const f of files)hash.update(fs.readFileSync(path.join(folder,f)))
const result=template.replace("const build='pending'","const build='"+hash.digest('hex').slice(0,16)+"'")
if(process.argv.includes('--check')){
 if(fs.readFileSync(worker,'utf8')!==result)throw Error('Run node tools/refresh-sw.cjs')
}else fs.writeFileSync(worker,result)
console.log(files.length+' offline files indexed')
