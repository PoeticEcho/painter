importScripts('paint.js')
self.onmessage=({data:{w,h,raw,mode,paper}})=>{
 const brush=new Paint({getContext:()=>null},w,h,raw)
 brush.light=()=>{}
 brush.underpaint(mode,paper,null,true)
 self.postMessage({rgb:brush.rgb,z:brush.z},[brush.rgb.buffer,brush.z.buffer])
}
