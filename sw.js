'use strict';
const prefix='ppt-rebuild-core-',cacheName=prefix+'11.0',files=["art.js","app.js","chars.json","det.bin","icon.jpg","index.html","LICENSE-APACHE.txt","LICENSE-ORT.txt","NOTICE.txt","ocr.js","ort-wasm-simd-threaded.mjs","ort.bin","ort.wasm.min.js","pptx.js","rec.bin","ThirdPartyNotices.txt","layers.js","app-192.png","app-512.png","manifest.webmanifest","source.png","install.js","subject-worker.js","subjects.js","matte.js","u2p.bin","LICENSE-U2NET.txt"];
const urls=files.map(n=>new URL(n,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k);
 const st=await caches.open(cacheName);
 await Promise.all(['source.png','pptx.js','index.html'].map(async n=>{
  const path=new URL(n,self.registration.scope).href;
  if(!await st.match(path))return;
  try{const res=await fetch(new Request(path,{cache:'reload'}));if(res.ok)await st.put(path,res)}catch{}
 }));
 await self.clients.claim()
})()));
self.addEventListener('message',e=>e.waitUntil((async()=>{
 const port=e.ports[0];if(!port)return;
 try{
  const store=await caches.open(cacheName);
  if(e.data==='prepare')await store.addAll(urls.map(u=>new Request(u,{cache:'reload'})));
  port.postMessage((await Promise.all(urls.map(u=>store.match(u)))).every(Boolean))
 }catch{port.postMessage(false)}
})()));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);url.search='';url.hash='';
 const path=url.href===self.registration.scope?new URL("index.html",self.registration.scope).href:url.href;
 if(e.request.method!=='GET'||!urls.includes(path))return;
 e.respondWith((async()=>{
   const hit=await (await caches.open(cacheName)).match(path);
   if(hit){
     // Revalidate branding on existing offline installs without redownloading the models.
     if(path.endsWith('/index.html')||path.endsWith('/manifest.webmanifest')){
       try{
         const updated=await fetch(new Request(path,{cache:'no-cache'}));
         if(updated.ok&&updated.type==='basic'){
           await (await caches.open(cacheName)).put(path,updated.clone());
           return updated;
         }
       }catch{}
     }
     return hit;
   }
   return fetch(e.request)
 })())
});
