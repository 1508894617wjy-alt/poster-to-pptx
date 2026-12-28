'use strict';
const $=id=>document.getElementById(id),page=$('page'),c=page.getContext('2d'),zoom=$('zoom').getContext('2d');
let img,rows=[],selected=-1,mode='edit',pending=false,drawing=false,anchor=null,busy=false;
function bitmap(src){const i=new Image();i.src=src;return i.decode().then(()=>i)}
const current=()=>rows[selected], active=z=>{if(keepCell(z))return !!z.changed&&z.enabled;const l=owner(z);return l?l.kind==='table':z.enabled&&(!$('only').checked||z.changed||z.manual)};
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
  if(manual||dist[j]>(Math.min(img.width,img.height)<520?Math.max(9,contrast*.09):Math.max(6,contrast*.036)))for(let k=0;k<3;k++)p[4*j+k]=bg(j,k)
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
 fitGlyphs(r,dist,contrast);return {...r,original:{...r},patch}
}
$('manual').onclick=()=>skip?.();
async function openFile(f){
 if(busy||!f)return;if(f.size>25000000)return error(Error('文件不能超过 25 MB'));
 if((rows.some(z=>z.changed)||layers.some(l=>l.manual||!l.on))&&!confirm('换图会清空当前修改，确定继续吗？'))return;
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
  $('keep').checked=false;$('only').checked=false;layers=[];if(rows.length)try{inspectLayers();harmonize();try{artAuto()}catch(e){console.warn('艺术字保留原图',e)}}catch(e){layers=[];$('notice').textContent='分层未完成，仍可改字或手动框选。'}else{iw=w;ih=h;pixels=g.getImageData(0,0,w,h).data}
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
 if(mode!=='orig'){for(let r of picked)c.drawImage(r.patch,...r.box);if(mode==='edit')for(let r of picked)paint(r);else for(let l of selectedLayers())c.drawImage(l.patch,...l.box)}
 const r=current();
 if(r){let [x,y,w,h]=r.box,scale=Math.min(480/w,98/h,7);zoom.fillStyle='#edf2fa';zoom.fillRect(0,0,560,145);zoom.drawImage(page,280-(x+w/2)*scale,72-(y+h/2)*scale,page.width*scale,page.height*scale)}
 if(mode==='edit'){
  selectedLayers().forEach(l=>frame(l.box,'#009a77',true));rows.forEach(z=>frame(z.box,active(z)?'#278fffaa':'#e69822bb',false));if(r)frame(r.box,'#0856eb',true)
 }
 for(let v of ['edit','clean','orig'])$(v+'View').classList.toggle('on',mode===v);
 $('stats').textContent='识别 '+rows.filter(z=>!z.manual).length+' 处 · '+picked.filter(z=>!owner(z)).length+' 文本框 · '+selectedLayers().filter(l=>l.grid).length+' 表格 · '+selectedLayers().filter(l=>!l.grid).length+' 图片及图标（含 '+selectedLayers().filter(l=>l.kind==='art').length+' 组艺术字）';
 $('save').disabled=busy||(!picked.length&&!selectedLayers().length)||picked.some(z=>!z.text.trim());
 $('tip').textContent= r&&owner(r)?.kind==='art'?'已保留为透明图片，导出后可移动。改成普通文字会丢失字效。':r?(!r.text.trim()&&active(r)?'请输入文字或取消选区。':(r.risk?r.risk+'，请对照原图。':'')+(!active(r)?'当前保留原图，输入新字即可启用。':'')):'';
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
 layerList();if(r){const l=owner(r);const art=l?.kind==='art';$('word').readOnly=art;
 $('artEdit').hidden=!art;
 for(const i of ['ink','font','bold','size'])$(i).disabled=art;
 $('use').disabled=!!l||!!keepCell(r)&&!r.changed;$('useLabel').textContent=l?.grid?'表格单元格':l?'已并入图片':keepCell(r)?'只转换改过的单元格':'转成文本框';$('word').value=r.text;$('use').checked=l?!!l.grid:keepCell(r)?active(r):r.enabled;$('size').max=r.box[3]*1.5;for(let k of ['ink','size','font'])$(k).value=r[k];$('bold').checked=r.bold}
 $('status').textContent='';list();display();
 const el=$('regions').querySelector('.on');if(el)$('regions').scrollTop=el.offsetTop-$('regions').firstChild.offsetTop-45;
 if(focus&&r&&!$('word').readOnly){$('word').focus({preventScroll:true});$('word').select();if(innerWidth<920)$('editor').scrollIntoView({block:'center'})}
}
$('artEdit').onclick=()=>{
 const z=current(),l=owner(z);if(l?.kind!=='art')return;
 if(!confirm('转成普通文字会失去渐变、描边和金属质感。继续吗？'))return;
 l.on=false;
 if(!enable(z)){l.on=true;return}
 z.risk='已改用普通文字';z.changed=true;z.restoreArt=l;
 z.savedBox={patch:z.patch,box:z.box};z.patch=l.patch;z.box=l.box;
 select(selected,true)
};
function overlap(a,b){let [x,y,w,h]=a,[X,Y,W,H]=b;return Math.max(0,Math.min(x+w,X+W)-Math.max(x,X))*Math.max(0,Math.min(y+h,Y+H)-Math.max(y,Y))/Math.min(w*h,W*H)>.12}
function enable(z){
 if(owner(z)?.grid){z.enabled=true;return true}if(owner(z)){error(Error('请先取消图片分层。'));return false}if(rows.some(r=>r!==z&&active(r)&&overlap(z.box,r.box))){error(Error('此处与已启用文字重叠，请先取消原框。'));return false}
 z.enabled=true;return true
}
for(let k of ['word','font','size','bold','ink','use'])$(k).oninput=()=>{
 let r=current();$('notice').textContent='';$('status').textContent='';mode='edit';
 if(k==='use'&&!$('use').checked)r.enabled=false;
 else if(!enable(r)){select(selected);return}
 else if(k!=='use'){r.changed=true;r.text=$('word').value;r.bold=$('bold').checked;r.font=$('font').value;r.ink=$('ink').value;r.size=+$('size').value}
 if(keepCell(r)&&r.changed)$('use').disabled=false;$('use').checked=!!owner(r)?.grid||r.enabled;display();list()
};
$('reset').onclick=()=>{const r=current();if(r.restoreArt){
 const t=r.restoreArt;if(layers.some(l=>l.on&&intersect(l.box,t.box)))return error(Error('请先取消相交图层。'));
 t.on=true;Object.assign(r,r.savedBox);delete r.restoreArt;delete r.savedBox
 }if(r.manual){rows.splice(selected,1);rows.forEach((z,i)=>{z.id=i;z.original.id=i});select(rows.length?0:-1);return}else Object.assign(r,r.original,{patch:r.patch,changed:false});select(selected)};
$('keep').onchange=$('only').onchange=()=>{setDrawing(false);select(selected)};$('search').oninput=list;
$('pending').onclick=()=>{pending=true;list()};$('all').onclick=()=>{pending=false;list()};
function setZoom(b){page.style.width=b?'200%':'100%';$('bigger').textContent=b?'适应宽度':'放大 2 倍';page.style.touchAction=b?'pan-x pan-y':'none'}
$('bigger').onclick=()=>{setZoom(page.style.width!=='200%');display()};
function setDrawing(b){drawing=b;for(let [k,v] of [['draw','text'],['addArt','art'],['addPhoto','photo'],['addIcon','icon'],['protect','doc'],['subjectBtn','subject']])$(k).classList.toggle('on',b&&tool===v);page.style.cursor=b?'crosshair':'pointer';page.style.touchAction=b?'none':'pan-x pan-y';$('guide').textContent=b&&tool==='subject'?'拖框圈住一个主体，四周留出空白。框内文字将跟随图片移动。':b&&tool!=='text'?'拖出完整的'+kindName[tool]+'边界，避开其他文字和图层。':b?'按住拖动，框住一行字。选区内会用周围底色填充，请避开照片和边线。':'点击文字直接改。漏识别时选「补框」。预览与实际字体可能略有差异。'}

for(let v of ['edit','clean','orig'])$(v+'View').onclick=()=>{mode=v;setDrawing(false);display()};
function pos(e){let b=page.getBoundingClientRect();return [Math.round(Math.max(0,Math.min(page.width,(e.clientX-b.left)*page.width/b.width))),Math.round(Math.max(0,Math.min(page.height,(e.clientY-b.top)*page.height/b.height)))]}
function rect(e){let [x,y]=pos(e),[a,b]=anchor;return [Math.min(a,x),Math.min(b,y),Math.abs(a-x),Math.abs(b-y)]}
page.onpointerdown=e=>{if(!e.isPrimary||busy)return;anchor=pos(e);page.setPointerCapture(e.pointerId)};
page.onpointermove=e=>{if(anchor&&drawing&&e.isPrimary){display();frame(rect(e),'#1755f0',true)}};
page.onpointercancel=()=>{anchor=null;display()};
page.onpointerup=async e=>{
 if(!anchor||!e.isPrimary)return;let b=rect(e);anchor=null;$('notice').textContent='';
 if(!drawing){
  let [x,y]=pos(e);if(selectedLayers().some(l=>l.kind==='doc'&&hit(l.box,x,y)))return error(Error('此处已整图保护。点击对应图层标签可解除。'));let hits=rows.filter(z=>{let [a,b,w,h]=z.box;return a<=x&&x<a+w&&b<=y&&y<b+h});let r=hits.find(active)||hits[0];if(r)select(r.id,true);return
 }
 display();if(Math.min(b[2],b[3])<5)return;
 if(tool!=='text')return addCrop(b);
 if(!$('only').checked&&layers.some(l=>l.on&&overlap(b,l.box)))return error(Error('请先取消对应图层。'));
 if(rows.some(r=>active(r)&&overlap(b,r.box)))return error(Error('请先取消重叠的原文字框。'));
 busy=true;try{const z=analyze({box:b,text:''},rows.length,true);rows.push(z);setDrawing(false);select(z.id,true)}catch(e){error(e)}finally{busy=false;display()}
};
$('save').onclick=async()=>{
 if(busy)return;busy=true;$('notice').textContent='';$('status').textContent='正在生成…';display();
 try{
 let picked=rows.filter(active).map(({id,text,font,bold,ink,size})=>({id,text,font,bold,ink,size}));let data=exportDeck();
 let a=document.createElement('a');a.href=URL.createObjectURL(data);a.download='PPT-Rebuild-'+picked.length+'处.pptx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 $('status').textContent='下载已开始。请在 PPT 中移动图片或编辑单元格。'
 }catch(e){error(e);$('status').textContent=''}finally{busy=false;display()}
}

const kindName={art:'艺术字',subject:'独立主体',doc:'整图保护',photo:'图片',icon:'图标',table:'表格'};
function keepCell(z){return $('keep').checked&&!$('only').checked&&layers.some(l=>l.on&&l.grid?.some(row=>row.includes(z)))}
function selectedLayers(){return $('only').checked?[]:layers.filter(l=>l.on&&(!l.grid||!$('keep').checked))}
function owner(z){return selectedLayers().find(l=>l.kind==='table'?l.grid.some(row=>row.includes(z)):hit(l.box,midX(z),midY(z)))}
function layerList(){
 $('keepLabel').hidden=!layers.some(t=>t.on&&t.grid);$('keep').disabled=$('only').checked;
 const list=$('cuts');list.replaceChildren();
 layers.forEach((l,i)=>{
  const box=document.createElement('button');
  box.className=l.on?'on':'';box.disabled=$('only').checked;
  box.setAttribute('aria-pressed',String(l.on));
  box.textContent=(l.on?'✓ ':'＋ ')+kindName[l.kind]+(l.grid?' '+l.grid.length+'×'+l.grid[0].length:' '+(1+layers.slice(0,i).filter(t=>l.kind===t.kind).length));
  box.onmouseenter=()=>{if(mode==='edit'){display();frame(l.box,'#009a77',true)}};
  box.onmouseleave=display;
  box.onclick=()=>{
   if(l.kind==='art'&&!l.on&&rows.some(z=>z.changed&&intersect(z.box,l.box)))return error(Error('请先点「恢复这处」。'));
   if(!l.on&&layers.some(t=>t.on&&overlap(t.box,l.box)))return error(Error('请先关掉重叠图层。'));
   if(l.manual){layers.splice(i,1);for(const old of l.restore||[])if(!layers.some(t=>t.on&&overlap(t.box,old.box)))old.on=true}else l.on=!l.on;
   $('notice').textContent='';select(selected)
  };
  list.append(box)
 });
 $('addArt').disabled=$('subjectBtn').disabled=$('protect').disabled=$('addPhoto').disabled=$('addIcon').disabled=$('only').checked;
 $('cutsInfo').textContent=$('only').checked?'仅改字模式已暂停分层。':layers.length?'点击标签取消或恢复。手动框选的图层点一次即可移除。':'未找到可靠的独立图层，可手动框选图片或图标。';
}
function addCrop(b){
 if(tool==='art'){try{artManual(b);setDrawing(false);select(selected)}catch(e){error(e)}return}
 if(tool==='subject')return startSubject(b);
 if(tool==='doc'){
  if(rows.some(z=>z.changed&&hit(b,midX(z),midY(z))))return error(Error('区域内有改动，请先恢复对应文字。'));
  const conflicts=layers.filter(l=>l.on&&overlap(l.box,b));
  if(conflicts.some(l=>intersect(l.box,b)<.82*area(l.box)))return error(Error('请框住完整对象，或先关闭相交图层。'));
  for(const l of conflicts)l.on=false;
  const l=cut('doc',b,true);l.restore=conflicts;layers.push(l);setDrawing(false);select(selected);return
 }
 if(layers.some(l=>l.on&&overlap(l.box,b)))return error(Error('请先关掉重叠图层，再重新框选。'));
 if(rows.some(z=>active(z)&&overlap(z.box,b)))return error(Error('框内有可编辑文字，请先取消对应文字框。'));
 if(layers.length>=60)return error(Error('本页图层过多。'));
 layers.push(cut(tool,b,true));setDrawing(false);select(selected)
}
for(const [id,kind] of [['addArt','art'],['addPhoto','photo'],['addIcon','icon'],['protect','doc'],['subjectBtn','subject'],['draw','text']])$(id).onclick=()=>{
 const next=!drawing||tool!==kind;tool=kind;setDrawing(next);mode='edit';display()
};
// Match glyph ink against the actual crop, excluding the invisible advance after punctuation.
const probe=document.createElement('canvas'),pg=probe.getContext('2d',{willReadFrequently:true});
function fitGlyphs(r,dist,contrast){
 const [x,y,w,h]=r.rect,[X,Y,W]=r.box;
 if(Math.min(img.width,img.height)<520||contrast<55||h<12||w*h>170000||!r.text||r.text.length>64||r.manual)return;
 const chinese=/[\u3400-\u9fff]/.test(r.text);
 const faces=chinese?['微软雅黑','宋体','楷体']:['Times New Roman','Arial'];
 let best=.29,win;
 probe.width=w;probe.height=h;
 for(const face of faces)for(const bold of [true,false]){
  pg.setTransform(1,0,0,1,0,0);pg.clearRect(0,0,w,h);
  pg.font=(bold?'bold ':'')+'48px "'+face+'"';
  const m=pg.measureText(r.text),mw=m.actualBoundingBoxLeft+m.actualBoundingBoxRight,mh=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  if(mw<1||mh<1)continue;
  pg.scale(w/mw,h/mh);pg.fillText(r.text,m.actualBoundingBoxLeft,m.actualBoundingBoxAscent);
  const data=pg.getImageData(0,0,w,h).data;
  let sum=0,n=0,u=0,v=0;
  for(let j=0;j<h;j+=h>40?2:1)for(let i=0;i<w;i+=w>280?2:1){
    const a=clamp(dist[(y-Y+j)*W+x-X+i]/contrast,0,1),b=data[4*(j*w+i)+3]/255;
    sum+=a*b;n+=a*a;u+=b*b;v+=(a-b)*(a-b)
  }
  const score=(sum-.2*v)/Math.max(1,Math.sqrt(n*u));
  if(score>best){
   best=score;
   const natural=w*48/mw;
   const advance=clamp(w*m.width/mw,w,w+h*.83);
   const center=clamp(w*(m.width/2+m.actualBoundingBoxLeft)/mw-w/2,-.35*h,.43*h);
   win={font:face,bold,size:clamp(natural,r.size*.94,r.size*1.09),rect:[x+w/2+center-advance/2,y,advance,h]}
  }
 }
 if(win){
  // Only trust strongly correlated face matches. Do not amplify bold text from slight edge noise.
  if(!chinese||best<.68)win.font=r.font;
  win.bold=r.bold;
  if(!chinese&&best>.46)win.bold=win.bold&&r.bold;
  Object.assign(r,win)
 }
}

function harmonize(){
 const groups=[];
 for(const r of rows){
  if(!r.enabled||owner(r)||!/[\u4e00-\u9fff]/.test(r.text)||Math.min(iw,ih)<520)continue;
  let group=groups.find(([s])=>Math.abs(s.rect[0]-r.rect[0])<r.size*.44&&Math.abs(s.size-r.size)<r.size*.14&&Math.abs(s.rect[1]-r.rect[1])<r.size*14&&s.bold===r.bold);
  if(!group)groups.push([r]);else group.push(r)
 }
 for(const group of groups){
  const font=group.filter(r=>r.font==='宋体').length>group.length/2?'宋体':'微软雅黑',size=median(group.map(z=>z.size));
  for(const r of group)Object.assign(r,Object.assign(r.original,{font,size}))
 }
 for(const l of selectedLayers().filter(l=>l.grid)){
  const all=l.grid.flat();
  for(let a=0;a<l.grid.length;a++)for(let j=0;j<l.grid[a].length;j++){
   const z=l.grid[a][j],num=/^[\d.,+% -]+$/.test(z.text);
   const similar=all.filter(t=>num?/^[\d.,+% -]+$/.test(t.text):/[\u4e00-\u9fff]/.test(t.text));
   const size=median(similar.map(v=>v.rect[3]))*(num?1.38:1.04);
   Object.assign(z,Object.assign(z.original,{font:num?'Times New Roman':'宋体',bold:true,size:num&&z.rect[3]*1.38<size*1.13?z.rect[3]*1.38:size||z.size}))
  }
 }
}


async function applyPlan(plan){
 const prev=layers.slice();
 layers=plan.map(t=>{
  let l;
  if(t.kind==='table'){
   if(t.legacy)l=prev.find(o=>o.grid&&o.box.join()===t.box.join());
   else l=table(t.indices.map(r=>r.map(i=>rows[i])),t.xs,t.ys);
  }else l=cut(t.kind,t.box);
  if(!l)throw Error('原表格与提案不匹配');
  l.reason=t.reason||'原始识别';return l
 });
 harmonize();
 for(const t of plan.filter(x=>x.indices)){
  const l=layers[plan.indexOf(t)];
  l.guided=true;
  l.grid.forEach((row,i)=>row.forEach((z,j)=>{
   const numeric=/^[0-9.,+% -]+$/.test(z.text);
   const size=Math.min(z.rect[3]*(numeric?1.32:1.044),.67*(l.ys[i+1]-l.ys[i]));
   Object.assign(z,{font:'微软雅黑',size,bold:i===0&&l.grid.length>4});
  }))
 }
 select(selected);display()
}
