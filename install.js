'use strict';
const setup=document.getElementById('setup'),hint=document.getElementById('installInfo');
let deferred;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;document.getElementById('install').hidden=false});
document.getElementById('install').onclick=async()=>{if(deferred){await deferred.prompt();deferred=null;document.getElementById('install').hidden=true}};
const ready='已准备离线转换。请保留网站数据。清理缓存或版本更新后，请重新准备。';
async function offline(action){
 const reg=await navigator.serviceWorker.ready;
 const channel=new MessageChannel();
 return new Promise(resolve=>{
  const id=setTimeout(()=>resolve(false),action==='prepare'?140000:5000);
  channel.port1.onmessage=e=>{clearTimeout(id);resolve(e.data)};
  reg.active.postMessage(action,[channel.port2])
 })
}
if(location.hostname==='127.0.0.1'){
 setup.parentElement.hidden=true;
 document.querySelector('a[href="example.html"]')?.remove();
 document.querySelector('a[href="auto-layers.html"]')?.remove();
 const note=document.querySelector('#start .desc');if(note)note.textContent='离线版 · 识别与抠图模型已内置。艺术字可独立移动，复杂背景请检查底图。';
}else if('serviceWorker' in navigator&&window.isSecureContext){
 navigator.serviceWorker.register('./sw.js').then(async()=>{
   setup.hidden=false;
   if(await offline('status')){hint.textContent=ready;setup.textContent='更新离线文件'}
 }).catch(()=>{hint.textContent='当前浏览器未开放离线缓存，仍可在线使用。'});
 setup.onclick=async()=>{
  setup.disabled=true;hint.textContent='正在保存程序和识别模型，约 24 MB…';
  try{if(await offline('prepare')){hint.textContent=ready;setup.textContent='更新离线文件'}
  else throw Error()}catch{hint.textContent='未能完成缓存，请检查网络及可用空间后重试。'}finally{setup.disabled=false}
 }
}
