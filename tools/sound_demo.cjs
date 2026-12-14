// Render a dry preview with the same waveforms and playback rates as the app.
// Run with node tools/sound_demo.cjs demo.wav
const path=require('node:path'),vm=require('node:vm'),fs=require('node:fs')
let base=path.join(__dirname,'..')
if(!fs.existsSync(path.join(base,'sound.js')))base=path.join(base,'dist')
const audio=vm.runInNewContext(fs.readFileSync(path.join(base,'sound.js'),'utf8')+';StudioAudio')
const hz=audio.rate,voices=Object.keys(audio.materials)
const track=new Float32Array(hz*voices.length)
voices.forEach((id,i)=>{
 const demo=audio.example(id)
 for(let j=0;j<demo.length;j++)track[i*hz+1200+j]=demo[j]
 console.log(i+'s',audio.materials[id][0])
})
// Preview file uses a fixed listening gain. Device master is independent.
const peak=track.reduce((p,v)=>Math.max(p,Math.abs(v)),0)
for(let i=0;i<track.length;i++)track[i]*=.42/peak
const out=Buffer.alloc(track.length*2+44)
out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16)
out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(hz,24);out.writeUInt32LE(hz*2,28)
out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(out.length-44,40)
track.forEach((v,i)=>out.writeInt16LE(Math.round(32767*Math.min(1,Math.max(-1,v))),44+2*i))
fs.writeFileSync(process.argv[2]||'Impasto-sounds.wav',out)
