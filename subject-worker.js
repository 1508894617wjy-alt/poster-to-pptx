'use strict';
importScripts('ort.wasm.min.js','matte.js');
let session,mask,src,w,h;
async function bytes(file){
 const r=await fetch(file);if(!r.ok)throw Error('资源不可用 '+file);
 return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
async function init(){
 if(session)return;
 const [wasm,model]=await Promise.all([bytes('ort.bin'),bytes('u2p.bin')]);
 if(model.length!==4574861)throw Error('抠图模型未完整载入');
 ort.env.wasm.numThreads=1;ort.env.wasm.wasmBinary=wasm;ort.env.wasm.wasmPaths=new URL('./',location.href).href;
 session=await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'all'})
}
async function predict(raw){
 const origin=new OffscreenCanvas(w,h),canvas=new OffscreenCanvas(320,320),g=canvas.getContext('2d');
 origin.getContext('2d').putImageData(new ImageData(raw,w,h),0,0);g.imageSmoothingQuality='high';g.drawImage(origin,0,0,320,320);
 const a=g.getImageData(0,0,320,320).data,n=320*320,tensor=new Float32Array(3*n);
 let m=1;for(let i=0;i<a.length;i+=4)m=Math.max(m,a[i],a[i+1],a[i+2]);
 for(let i=0;i<n;i++){tensor[i]=(a[4*i]/m-.485)/.229;tensor[i+n]=(a[4*i+1]/m-.456)/.224;tensor[i+2*n]=(a[4*i+2]/m-.406)/.225}
 const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',tensor,[1,3,320,320])},[session.outputNames[0]]);
 const v=out[session.outputNames[0]].data;let lo=1,hi=0;
 for(const x of v){lo=Math.min(lo,x);hi=Math.max(hi,x)}
 if(hi-lo<.005)throw Error('未找到明确主体，请缩小框选范围。');
 return Uint8Array.from(v,x=>Math.round((x-lo)*255/(hi-lo)))
}
onmessage=async({data})=>{
 try{
  if(data.src){await init();w=data.w;h=data.h;src=data.src;mask=await predict(src)}
  const r=cutSubject(src,w,h,mask,320,data.brush);
  postMessage(r,[r.fg.buffer,r.bg.buffer])
 }catch(e){postMessage({error:e.message})}
};
