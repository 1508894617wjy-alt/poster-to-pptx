'use strict';
// Client-only inference. Models are gzip-compressed, unchanged PP-OCRv4 ONNX files.
importScripts('./ort.wasm.min.js');
let det, rec, dict;
const progress=message=>postMessage({message});
async function get(name,bytes){
 const res=await fetch('./'+name+'.bin',{cache:'force-cache'});
 if(!res.ok)throw Error(name+' '+res.status);
 const data=new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 if(data.length!==bytes)throw Error('模型不完整');
 return data
}
async function ready(){
 if(rec)return;
 progress('首次使用正在加载识别模型，约 17 MB…');
 const [wasm,d,r,chars]=await Promise.all([get('ort',11246032),get('det',4745517),get('rec',10857958),fetch('./chars.json').then(x=>x.json())]);
 dict=chars;ort.env.wasm.numThreads=1;ort.env.wasm.wasmBinary=wasm;ort.env.wasm.wasmPaths=new URL('./',location.href).href;
 const cfg={executionProviders:['wasm'],graphOptimizationLevel:'all'};
 progress('正在启动本机文字识别…');
 det=await ort.InferenceSession.create(d,cfg);rec=await ort.InferenceSession.create(r,cfg);
}
function raster(w,h){let cv=new OffscreenCanvas(w,h);return cv.getContext('2d',{willReadFrequently:true})}
function tensor(canvas,w,h,box,width=w){
 const t=raster(w,h);t.drawImage(canvas,...box,0,0,w,h);
 let data=t.getImageData(0,0,w,h).data,n=width*h,out=new Float32Array(n*3);
 for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
   let p=j*width+i;out[p]=data[k+2]/127.5-1;out[p+n]=data[k+1]/127.5-1;out[p+n*2]=data[k]/127.5-1
 }
 return new ort.Tensor('float32',out,[1,3,h,width])
}
async function run(session,input){let o=await session.run({[session.inputNames[0]]:input});return o[session.outputNames[0]]}
// Connected high-probability regions, expanded to include character edges.
function boxes(map,w,h,W,H){
 const binary=new Uint8Array(w*h),queue=new Int32Array(w*h),hits=[];
 for(let i=0;i<map.length;i++)if(map[i]>.30){binary[i]=1;if(i%w<w-1)binary[i+1]=1;if(i+w<binary.length){binary[i+w]=1;if(i%w<w-1)binary[i+w+1]=1}}
 for(let p=0;p<w*h;p++){
  if(!binary[p])continue;
  let l=w,r=0,t=h,b=0,head=0,tail=1,score=0;queue[0]=p;binary[p]=0;
  while(head<tail){
   const v=queue[head++],x=v%w,y=v/w|0;
   if(l>x)l=x;if(t>y)t=y;if(r<x)r=x;if(b<y)b=y;score+=map[v];
   for(let Y=Math.max(0,y-1);Y<=Math.min(h-1,y+1);Y++)for(let X=Math.max(0,x-1);X<=Math.min(w-1,x+1);X++){
    let id=Y*w+X;if(binary[id]){binary[id]=0;queue[tail++]=id}
   }
  }
  const u=r-l,v=b-t;
  if(Math.min(u,v)<3||score/tail<.49||tail<15)continue;
  const pad=.80*u*v/(u+v),x=Math.max(0,Math.round((l-pad)*W/w)),y=Math.max(0,Math.round((t-pad)*H/h));
  const rw=Math.min(W,Math.round((r+pad)*W/w)+1)-x,rh=Math.min(H,Math.round((b+pad)*H/h)+1)-y;
  if(rw>=5&&rh>=5)hits.push([x,y,rw,rh])
 }
 return hits.sort((a,b)=>a[1]-b[1]||a[0]-b[0])
}
function decode(o){
 const [n,steps,k]=o.dims,d=o.data;let text='',score=0,count=0,last=-1;
 for(let i=0;i<steps;i++){
  let index=0,p=i*k;for(let j=1;j<k;j++)if(d[p+j]>d[p+index])index=j;
  if(index!==0&&last!==index){text+=dict[index]||'';score+=d[p+index];count++}
  last=index
 }
 return {text:text.trim(),score:score/(count||1)}
}
onmessage=async({data})=>{
 try{
  await ready();const {bitmap}=data,W=bitmap.width,H=bitmap.height;
  progress('定位文字区域…');
  const scale=Math.min(1856/Math.max(W,H),Math.max(1,736/Math.min(W,H)));
  const w=Math.max(32,Math.round(W*scale/32)*32),h=Math.max(32,Math.round(H*scale/32)*32);
  const heat=await run(det,tensor(bitmap,w,h,[0,0,W,H]));
  const found=boxes(heat.data,w,h,W,H),lines=[],limit=Math.min(300,found.length);
  for(let i=0;i<limit;i++){
   if(i%4===0)progress('识别文字  '+(i+1)+' / '+limit);
   const box=found[i],tw=Math.max(8,Math.min(1600,Math.ceil(48*box[2]/box[3]))),z=decode(await run(rec,tensor(bitmap,tw,48,box,Math.max(320,tw))));
   if(z.text&&z.score>.50)lines.push({...z,box})
  }
  bitmap.close();postMessage({lines,truncated:limit<found.length})
 }catch(e){postMessage({error:String(e.message||e)})}
};
