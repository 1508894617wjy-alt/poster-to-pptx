'use strict';
const $=id=>document.getElementById(id),page=$('page'),c=page.getContext('2d'),zoom=$('zoom').getContext('2d');
let img,rows=[],selected=-1,mode='edit',pending=false,drawing=false,anchor=null,busy=false;
function bitmap(src){const i=new Image();i.src=src;return i.decode().then(()=>i)}
const current=()=>rows[selected], active=z=>z.enabled&&(!$('only').checked||z.changed||z.manual);
function error(e){$('notice').textContent=e.message||'操作失败，请重试。'}

let worker,skip;
function readImage(source){
 return new Promise(async (resolve,reject)=>{
  let timer;
  const finish=(res,err)=>{clearTimeout(timer);skip=null;if(err){worker?.terminate();worker=null;reject(err)}else resolve(res)};
  try{
   const bitmap=await createImageBitmap(source);
   if(!worker)worker=new Worker('./ocr.js');
   skip=()=>finish(null,Error('手动模式'));
   const arm=()=>{clearTimeout(timer);timer=setTimeout(skip,120000)};
   worker.onerror=e=>{console.warn(e.message);skip?.()};
   worker.onmessage=({data})=>{
    if(data.message){$('progress').textContent=data.message;arm();return}
    if(data.error){console.warn(data.error);skip?.();return}
    finish(data,null)
   };
   arm();worker.postMessage({bitmap},[bitmap])
  }catch(e){finish(null,e)}
 })
}
const median=a=>a.sort((x,y)=>x-y)[a.length>>1];
const toHex=n=>Math.min(255,Math.max(0,Math.round(n))).toString(16).padStart(2,'0');
function analyze(z,id,manual=false){
 const [x,y,w,h]=z.box,raw=img.getContext('2d').getImageData(x,y,w,h);
 const p=raw.data,edge=[],n=w*h;
 for(let j=0;j<n;j++)if(j<w||j>=n-w||j%w===0||j%w===w-1)edge.push(j);
 const rgb=[0,1,2],med=rgb.map(k=>median(edge.map(i=>p[4*i+k])));
 const delta=(j,b)=>Math.max(...rgb.map(k=>Math.abs(p[j*4+k]-b[k])));
 const noise=edge.filter(j=>delta(j,med)>32).length/edge.length;
 // Robust fitted plane in each colour channel. Exclude edge strokes from the fit.
 const good=edge.filter(j=>delta(j,med)<Math.max(24,noise>.3?65:42));
 const cx=(w-1)/2,cy=(h-1)/2;
 const slopes=rgb.map(k=>{
  let vx=0,vy=0,dx=0,dy=0;
  for(let i of good){const u=i%w-cx,v=(i/w|0)-cy,d=p[i*4+k]-med[k];vx+=u*u;vy+=v*v;dx+=u*d;dy+=v*d}
  return [dx/(vx||1),dy/(vy||1)]
 });
 const bg=(j,k)=>med[k]+(j%w-cx)*slopes[k][0]+((j/w|0)-cy)*slopes[k][1];
 const dist=new Uint8ClampedArray(n),hist=new Uint32Array(256);
 for(let j=0;j<n;j++){
  dist[j]=Math.max(Math.abs(p[4*j]-bg(j,0)),Math.abs(p[4*j+1]-bg(j,1)),Math.abs(p[4*j+2]-bg(j,2)));
  hist[dist[j]]++
 }
 let contrast=255,count=0;while(contrast>0&&(count+=hist[contrast])<.05*n)contrast--;
 let left=w,top=h,right=0,bottom=0,ink=0,hits=0,pixels=[0,0,0],touch=0;
 for(let j=0;j<n;j++){
  let col=j%w,row=j/w|0;
  if(dist[j]>Math.max(20,.4*contrast)){
   left=Math.min(left,col);top=Math.min(top,row);right=Math.max(right,col);bottom=Math.max(bottom,row);ink++;
   if(!row||row===h-1)touch++
  }
  if(dist[j]>Math.max(15,contrast*.82)){for(let k=0;k<3;k++)pixels[k]+=p[4*j+k];hits++}
  if(manual||dist[j]>Math.max(9,contrast*.09))for(let k=0;k<3;k++)p[4*j+k]=bg(j,k)
 }
 const patch=document.createElement('canvas');patch.width=w;patch.height=h;patch.getContext('2d').putImageData(raw,0,0);
 const rect=manual||!ink?z.box:[x+left,y+top,right-left+1,bottom-top+1],numeric=/^[-+0-9,.%:/¥￥$ ]+$/.test(z.text);
 const color=hits?'#'+pixels.map(a=>toHex(a/hits)).join(''):'#172440',risk=[];
 if(!manual){
  if(z.score<.94)risk.push('识别待核对');
  if(noise>.22||ink/n>.56||contrast<42||touch/w>.29)risk.push('底色或边线复杂');
  if(h>1.75*z.typical)risk.push('大标题保留原字形');
  if(w<h*.66||z.text.length===1&&!numeric)risk.push('短字或竖排')
 }
 const r={id,rect,box:z.box,text:z.text,font:numeric?'Times New Roman':'微软雅黑',bold:numeric||(z.text.length<7&&ink/n>.27&&h>=24),ink:color,size:manual?.82*h:Math.min(rect[3]*(numeric?1.38:1.01),h*1.1),manual,enabled:risk.length===0,risk:risk.join('、')};
 return {...r,original:{...r},patch}
}
$('manual').onclick=()=>skip?.();
async function openFile(f){
 if(busy||!f)return;if(f.size>25000000)return error(Error('文件不能超过 25 MB'));
 if(rows.some(z=>z.changed)&&!confirm('换图会清空当前修改，确定继续吗？'))return;
 busy=true;$('notice').textContent='';$('loader').hidden=false;$('work').hidden=$('start').hidden=$('open').hidden=true;
 $('progress').textContent='读取图片…';$('manual').disabled=true;
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(f.type))throw Error('请选择 PNG、JPG 或 WebP 图片');
  const url=URL.createObjectURL(f);let decoded;
  try{decoded=await bitmap(url)}finally{URL.revokeObjectURL(url)}
  const w=decoded.naturalWidth,h=decoded.naturalHeight;
  if(Math.min(w,h)<40||Math.max(w/h,h/w)>12||w*h>18000000||Math.max(w,h)>8000)throw Error('请使用长边不超过 8000 像素、总像素小于 1800 万且长宽比不超过 12 的清晰图片。');
  img=document.createElement('canvas');img.width=w;img.height=h;
  const g=img.getContext('2d',{willReadFrequently:true});g.fillStyle='white';g.fillRect(0,0,w,h);g.drawImage(decoded,0,0);
  rows=[];page.width=w;page.height=h;
  $('manual').disabled=false;
  let data;
  try{data=await readImage(img)}catch(e){data={lines:[]};$('notice').textContent='已进入手动模式。点「补框」框住一行字，再输入文字。若模型未加载，请换用新版 Edge 或 Chrome 后重试。'}
  const typical=median(data.lines.map(z=>z.box[3]));
  data.lines.forEach((z,i)=>{
   const r=analyze({...z,typical},i);
   if(rows.some(t=>t.enabled&&overlap(t.box,r.box))){r.enabled=r.original.enabled=false;r.risk=r.original.risk='框有重叠'}
   rows.push(r)
  });
  $('work').hidden=false;$('search').value='';$('only').checked=false;pending=false;setZoom(false);setDrawing(false);
  select(rows.findIndex(r=>r.enabled)>=0?rows.findIndex(r=>r.enabled):rows.length?0:-1);
  if(!rows.length&&!$('notice').textContent)$('notice').textContent='未识别到文字，请点「补框」自行选取一行。';
  if(data.truncated)$('notice').textContent='内容较多，本次已处理前 300 个候选区域。可用「补框」添加遗漏。'
 }catch(e){error(e);$('start').hidden=false;rows=[]}finally{busy=false;$('open').hidden=$('work').hidden;$('loader').hidden=true;displaySafe()}
}
function displaySafe(){if(!$('work').hidden)display()}
$('example').onclick=async()=>{try{const r=await fetch('./source.png');if(!r.ok)throw Error();await openFile(await r.blob())}catch{error(Error('示例图片暂未载入，可以直接选择自己的图片。'))}};
$('open').onclick=$('pick').onclick=()=>$('file').click();
$('file').onchange=e=>{openFile(e.target.files[0]);e.target.value=''};
document.ondragover=e=>e.preventDefault();document.ondrop=e=>{e.preventDefault();openFile(e.dataTransfer.files[0])};
document.onpaste=e=>{if(e.clipboardData.files[0])openFile(e.clipboardData.files[0])};
function paint(z){
 let [x,y,w,h]=z.rect,fs=z.size;
 c.fillStyle=z.ink;c.textAlign='center';c.textBaseline='middle';
 const font=()=>c.font=(z.bold?'bold ':'')+fs+'px "'+z.font+'",sans-serif';font();
 fs=Math.min(fs,fs*w*1.035/Math.max(1,c.measureText(z.text).width));font();
 if('letterSpacing' in c&&z.text.length>1&&!z.changed)c.letterSpacing=Math.max(-fs*.04,Math.min(fs*.28,(w-c.measureText(z.text).width)/(z.text.length-1)))+'px';
 c.fillText(z.text,x+w/2,y+h/2);c.letterSpacing='0px'
}
function frame(box,col,thick){
 const k=page.width/(page.clientWidth||900);c.lineWidth=k*(thick?2.5:1);c.strokeStyle=col;c.strokeRect(...box)
}
function display(){
 if(!img)return;
 c.drawImage(img,0,0);let picked=rows.filter(active);
 if(mode!=='orig'){for(let r of picked)c.drawImage(r.patch,...r.box);if(mode==='edit')for(let r of picked)paint(r)}
 const r=current();
 if(r){let [x,y,w,h]=r.box,scale=Math.min(480/w,98/h,7);zoom.fillStyle='#edf2fa';zoom.fillRect(0,0,560,145);zoom.drawImage(page,280-(x+w/2)*scale,72-(y+h/2)*scale,page.width*scale,page.height*scale)}
 if(mode==='edit'){
  rows.forEach(z=>frame(z.box,active(z)?'#278fffaa':'#e69822bb',false));if(r)frame(r.box,'#0856eb',true)
 }
 for(let v of ['edit','clean','orig'])$(v+'View').classList.toggle('on',mode===v);
 $('stats').textContent='识别 '+rows.filter(z=>!z.manual).length+' 处 · 导出 '+picked.length+' 个文本框';
 $('save').disabled=busy||picked.length===0||picked.some(z=>!z.text.trim());
 $('tip').textContent=r?(!r.text.trim()&&active(r)?'请输入文字或取消选区。':(r.risk?r.risk+'，请对照原图。':'')+(!active(r)?'当前保留原图，输入新字即可启用。':'')):'';
}
function list(){
 $('all').classList.toggle('on',!pending);$('pending').classList.toggle('on',pending);
 const box=$('regions');box.replaceChildren();
 for(let z of rows){
 if(pending&&!z.risk||!z.text.toLowerCase().includes($('search').value.toLowerCase()))continue;
 const b=document.createElement('button'),s=document.createElement('span'),e=document.createElement('em');
 b.className=z.id===selected?'on':'';s.textContent=(active(z)?'✓ ':'○ ')+(z.text||'补框');e.textContent=z.risk?'核对':'';b.append(s,e);b.onclick=()=>select(z.id,true);box.append(b)
 }
 if(!box.children.length)box.textContent='没有匹配的文字'
}
function select(i,focus=false){
 selected=i;mode='edit';const r=current();$('editor').hidden=!r;
 if(r){$('word').value=r.text;$('use').checked=r.enabled;$('size').max=r.box[3]*1.5;for(let k of ['ink','size','font'])$(k).value=r[k];$('bold').checked=r.bold}
 $('status').textContent='';list();display();
 const el=$('regions').querySelector('.on');if(el)$('regions').scrollTop=el.offsetTop-$('regions').firstChild.offsetTop-45;
 if(focus&&r){$('word').focus({preventScroll:true});$('word').select();if(innerWidth<920)$('editor').scrollIntoView({block:'center'})}
}
function overlap(a,b){let [x,y,w,h]=a,[X,Y,W,H]=b;return Math.max(0,Math.min(x+w,X+W)-Math.max(x,X))*Math.max(0,Math.min(y+h,Y+H)-Math.max(y,Y))/Math.min(w*h,W*H)>.12}
function enable(z){
 if(rows.some(r=>r!==z&&active(r)&&overlap(z.box,r.box))){error(Error('此处与已启用文字重叠，请先取消原框。'));return false}
 z.enabled=true;return true
}
for(let k of ['word','font','size','bold','ink','use'])$(k).oninput=()=>{
 let r=current();$('notice').textContent='';$('status').textContent='';mode='edit';
 if(k==='use'&&!$('use').checked)r.enabled=false;
 else if(!enable(r)){select(selected);return}
 else if(k!=='use'){r.changed=true;r.text=$('word').value;r.bold=$('bold').checked;r.font=$('font').value;r.ink=$('ink').value;r.size=+$('size').value}
 $('use').checked=r.enabled;display();list()
};
$('reset').onclick=()=>{const r=current();if(r.manual){rows.splice(selected,1);rows.forEach((z,i)=>{z.id=i;z.original.id=i});select(rows.length?0:-1);return}else Object.assign(r,r.original,{patch:r.patch,changed:false});select(selected)};
$('only').onchange=()=>{display();list()};$('search').oninput=list;
$('pending').onclick=()=>{pending=true;list()};$('all').onclick=()=>{pending=false;list()};
function setZoom(b){page.style.width=b?'200%':'100%';$('bigger').textContent=b?'适应宽度':'放大 2 倍';page.style.touchAction=b?'pan-x pan-y':'none'}
$('bigger').onclick=()=>{setZoom(page.style.width!=='200%');display()};
function setDrawing(b){drawing=b;$('draw').classList.toggle('on',b);page.style.cursor=b?'crosshair':'pointer';page.style.touchAction=b?'none':'pan-x pan-y';$('guide').textContent=b?'按住拖动，框住一行字。选区内会用周围底色填充，请避开照片和边线。':'点击文字直接改。漏识别时选「补框」。预览与实际字体可能略有差异。'}
$('draw').onclick=()=>{setDrawing(!drawing);mode='edit';display()};
for(let v of ['edit','clean','orig'])$(v+'View').onclick=()=>{mode=v;setDrawing(false);display()};
function pos(e){let b=page.getBoundingClientRect();return [Math.round(Math.max(0,Math.min(page.width,(e.clientX-b.left)*page.width/b.width))),Math.round(Math.max(0,Math.min(page.height,(e.clientY-b.top)*page.height/b.height)))]}
function rect(e){let [x,y]=pos(e),[a,b]=anchor;return [Math.min(a,x),Math.min(b,y),Math.abs(a-x),Math.abs(b-y)]}
page.onpointerdown=e=>{if(!e.isPrimary||busy)return;anchor=pos(e);page.setPointerCapture(e.pointerId)};
page.onpointermove=e=>{if(anchor&&drawing&&e.isPrimary){display();frame(rect(e),'#1755f0',true)}};
page.onpointercancel=()=>{anchor=null;display()};
page.onpointerup=async e=>{
 if(!anchor||!e.isPrimary)return;let b=rect(e);anchor=null;$('notice').textContent='';
 if(!drawing){
  let [x,y]=pos(e);let hits=rows.filter(z=>{let [a,b,w,h]=z.box;return a<=x&&x<a+w&&b<=y&&y<b+h});let r=hits.find(active)||hits[0];if(r)select(r.id,true);return
 }
 display();if(Math.min(b[2],b[3])<5)return;
 if(rows.some(r=>active(r)&&overlap(b,r.box)))return error(Error('请先取消重叠的原文字框。'));
 busy=true;try{const z=analyze({box:b,text:''},rows.length,true);rows.push(z);setDrawing(false);select(z.id,true)}catch(e){error(e)}finally{busy=false;display()}
};
$('save').onclick=async()=>{
 if(busy)return;busy=true;$('notice').textContent='';$('status').textContent='正在生成…';display();
 try{
 let picked=rows.filter(active).map(({id,text,font,bold,ink,size})=>({id,text,font,bold,ink,size}));let data=exportDeck();
 let a=document.createElement('a');a.href=URL.createObjectURL(data);a.download='冰果PPT-'+picked.length+'处.pptx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 $('status').textContent='已生成 '+picked.length+' 个原生文本框。'
 }catch(e){error(e);$('status').textContent=''}finally{busy=false;display()}
}
