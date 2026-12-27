'use strict';
let cutter=null,subject=null,paintKind=1,pen=false,locked=false;
function runMatte(payload){
 if(locked)return Promise.reject(Error('请等待上一项完成'));
 locked=true;
 return new Promise((resolve,reject)=>{
  if(!cutter)cutter=new Worker('./subject-worker.js');
  const done=(v,e)=>{clearTimeout(timeout);locked=false;if(e){cutter.terminate();cutter=null;reject(Error(e))}else resolve(v)};
  const timeout=setTimeout(()=>done(null,'抠图超时，请缩小选区再试。'),120000);
  cutter.onmessage=e=>done(e.data,e.data.error);
  cutter.onerror=()=>done(null,'模型未载入。请检查网络或使用离线安装包。');
  cutter.postMessage(payload)
 })
}
function canvasOf(data,w,h){
 const v=document.createElement('canvas');v.width=w;v.height=h;v.getContext('2d').putImageData(new ImageData(data,w,h),0,0);return v
}
async function prepareSubject(b){
 const [x,y,w,h]=b;
 if(b.some(t=>!Number.isInteger(t))||Math.min(x,y)<0||x+w>iw||y+h>ih||Math.min(w,h)<24||area(b)>5000000)throw Error('请框住一个完整主体，选区宽高至少 24 像素且不超过 500 万像素。');
 if(layers.length>=60)throw Error('本页图层过多');
 if(rows.some(z=>z.changed&&overlap(z.box,b)))throw Error('选区内已有文字修改，请先恢复或避开它。');
 if(layers.some(t=>t.on&&t.kind==='subject'&&intersect(t.box,b)))throw Error('请避开已有抠图，或先取消该图层。');
 const conflicts=layers.filter(t=>t.on&&intersect(t.box,b)>0);
 if(conflicts.some(t=>intersect(t.box,b)<.80*area(t.box)||t.grid))throw Error('框选与其他图层相交，请先点击图层标签取消对应分层。');
 if(rows.some(z=>active(z)&&overlap(z.box,b)&&!hit(b,midX(z),midY(z))))throw Error('选区切到了文字边缘，请调整。');
 const src=img.getContext('2d').getImageData(...b).data;
 const result=await runMatte({src,w,h});
 if(result.ratio<.001||result.ratio>.96)throw Error('主体与背景难区分，请多留一点四周背景。');
 return {b,conflicts,src,brush:new Uint8Array(w*h),result}
}
function commitSubject(q){
 const {b,conflicts,result:r}=q,[x,y,w,h]=b;
 if(r.ratio<.001||r.ratio>.96)throw Error('选区内没有足够的前景或背景。');
 for(const t of conflicts)t.on=false;
 layers.push({kind:'subject',on:true,box:b,manual:true,restore:conflicts,cv:canvasOf(r.fg,w,h),patch:canvasOf(r.bg,w,h),reason:r.smooth?'平滑底色':'纹理估计'});
 setDrawing(false);select(selected);
 $('status').textContent='已添加独立主体。可点「检查底图」查看移走后的画面。'
}
async function startSubject(b){
 if(busy)return;
 busy=true;setDrawing(false);$('status').textContent='正在本机提取主体…';display();
 try{
  subject=await prepareSubject(b);$('matteDialog').showModal();showCut();$('status').textContent=''
 }catch(e){error(e);$('status').textContent=''}finally{busy=false;display()}
}
function showCut(){
 if(!subject)return;
 const {b:[x,y,w,h],result:r}=subject;
 for(const [k,raw] of [['foreground',r.fg],['backdrop',r.bg]]){
  const v=$(k);v.width=w;v.height=h;const g=v.getContext('2d');
  if(k==='foreground'){g.globalAlpha=.19;g.drawImage(img,-x,-y);g.globalAlpha=1}
  g.drawImage(canvasOf(raw,w,h),0,0)
 }
 $('cutHint').textContent=(r.border>.022?'主体触边，建议扩大选区。':'')+(r.smooth?'按周围底色补背景。':'纹理补底是估计值，请检查残影。')+' 左侧淡影为修边参考，导出时不保留。';
}
function stroke(e){
 const cv=$('foreground'),q=subject,rect=cv.getBoundingClientRect(),w=cv.width,h=cv.height;
 const x=Math.round((e.clientX-rect.left)*w/rect.width),y=Math.round((e.clientY-rect.top)*h/rect.height),r=Math.max(1,Math.round(+$('penSize').value*w/rect.width));
 const g=cv.getContext('2d');
 for(let j=Math.max(0,y-r);j<=Math.min(h-1,y+r);j++)for(let i=Math.max(0,x-r);i<=Math.min(w-1,x+r);i++)if((j-y)**2+(i-x)**2<=r*r)q.brush[j*w+i]=paintKind;
 g.fillStyle=paintKind===1?'#00bd8e80':'#ed355480';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
}
async function refine(){
 if(!subject||locked)return;
 const s=subject;$('acceptCut').disabled=true;$('cutHint').textContent='正在修边…';
 try{s.result=await runMatte({brush:s.brush});showCut()}catch(e){$('cutHint').textContent=e.message}finally{$('acceptCut').disabled=false}
}
function penMode(mode){paintKind=mode;$('includePen').classList.toggle('on',mode===1);$('excludePen').classList.toggle('on',mode===2)}
$('includePen').onclick=()=>penMode(1);$('excludePen').onclick=()=>penMode(2);
$('foreground').onpointerdown=e=>{if(locked||!e.isPrimary)return;pen=true;e.currentTarget.setPointerCapture(e.pointerId);stroke(e)};
$('foreground').onpointermove=e=>{if(pen&&e.isPrimary)stroke(e)};
$('foreground').onpointercancel=$('foreground').onpointerup=()=>{if(pen){pen=false;refine()}};
$('resetCut').onclick=()=>{if(locked)return;subject.brush.fill(0);refine()};
$('acceptCut').onclick=()=>{try{commitSubject(subject);$('matteDialog').close()}catch(e){$('cutHint').textContent=e.message}};
$('cancelCut').onclick=()=>$('matteDialog').close();
$('matteDialog').onclose=()=>{subject=null;pen=false;penMode(1)};
$('pngCut').onclick=()=>{const a=document.createElement('a');a.href=canvasOf(subject.result.fg,subject.b[2],subject.b[3]).toDataURL();a.download='PPT-Rebuild-独立主体.png';a.click()};
