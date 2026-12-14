const fs=require('fs'),path=require('path'),vm=require('vm')
let root=path.join(__dirname,'..'),file=path.join(root,'paint.js')
if(!fs.existsSync(file))file=path.join(root,'dist','paint.js')
const Paint=vm.runInThisContext(fs.readFileSync(file,'utf8')+';Paint')
const assert=require('node:assert/strict')
const view={getContext(){return {}}}
function test(w,h){
 const app=new Paint(view,w,h,new Uint8ClampedArray(w*h*4))
 app.paper('#fffaf0');let seed=app.rgb.slice()
 const line=(x1,y1,x,y,width=1)=>app.impact({tool:5,x,y,r:width/2,from:{x:x1,y:y1},color:[252,243,243]})
 const fill=(x,y,color=[218,52,43])=>app.fill({x,y,color})
 const get=(x,y)=>Array.from(app.rgb.slice(4*(y*w+x),4*(y*w+x)+3))
 let rect=[[50,50],[150,50],[150,150],[50,150],[50,50]]
 for(let i=1;i<rect.length;i++)line(...rect[i-1],...rect[i])
 assert.equal(fill(90,90),99*99)
 assert.deepEqual(get(149,90),[218,52,43])
 assert.deepEqual(get(50,110),[252,243,243])
 assert.deepEqual(get(20,130),Array.from(seed.slice(4*(130*w+20),4*(130*w+20)+3)))
 assert.equal(fill(90,90,[1,2,3]),9801)
 assert.equal(fill(0,0),w*h-101*101)
 assert.deepEqual(get(90,90),[1,2,3])
 app.rgb.set(seed);app.ink.fill(0)
 line(120,20,220,120);line(220,120,120,220);line(120,220,20,120);line(20,120,120,20)
 assert(fill(120,120)<20500);assert.deepEqual(get(120,120),[218,52,43]);assert.notDeepEqual(get(20,20),[218,52,43])
 app.rgb.set(seed);app.ink.fill(0);console.time('fill');assert.equal(fill(w-1,h-1),w*h);console.timeEnd('fill')
 assert.equal(fill(0,0),w*h)
 console.log('PASS closed 1px, similar colors, outside, refill, diagonals, corner, full paper',w,h)
}
test(256,256);test(2048,1536)

// Two regions separated by a permanent outline. A wide pen crosses the line.
{
 const w=128,h=96,raw=new Uint8ClampedArray(w*h*4).fill(255)
 for(let j=0;j<h;j++)raw.fill(38,(j*w+62)*4,(j*w+65)*4)
 const p=new Paint(view,w,h,raw);p.rgb.set(raw)
 assert.equal(p.prepareZones(),2)
 assert.equal(p.fill({x:63,y:28,color:[251,81,71]}),0)
 assert.equal(p.fill({x:13,y:28,color:[251,81,71]}),62*h)
 p.impact({tool:5,x:94,y:24,from:{x:20,y:24},r:12,color:[24,25,26],zone:p.zones[24*w+20]})
 const red=x=>p.rgb[4*(24*w+x)]
 assert.equal(red(20),24);assert.equal(red(63),38);assert.equal(red(94),255)
 console.log('PASS colouring sheet outline, locked section and bucket')
}
