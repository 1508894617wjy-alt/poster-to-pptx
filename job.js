'use strict';
// Shared export manifest for the desktop/local-agent package, never sent to a public server.
async function rebuildJob(opts){
 if(!img||$('work').hidden||(!rows.length&&(!(opts.art?.length||opts.boxes?.length)||$('notice').textContent.includes('手动模式'))))throw Error('文字识别没有返回区域。请核对图片和模型，不要把整页截图当作成功转换。');
 for(const b of opts.art||[]){
  if(!b.every(Number.isInteger)||b.length!==4||Math.min(...b)<0)throw Error('艺术字坐标错误');
  const old=layers.filter(l=>l.on&&l.kind==='art'&&intersect(b,l.box)>.65*area(l.box));
  for(const l of old)l.on=false;
  artManual(b)
 }
 for(const b of opts.boxes||[]){
  // An explicit product box takes precedence over a nearby auto icon.
  const stale=layers.filter(l=>l.on&&!l.manual&&['photo','icon'].includes(l.kind)&&intersect(b,l.box));
  for(const t of stale)t.on=false;
  commitSubject(await prepareSubject(b))
 }
 if(opts.edits?.length){
   for(const o of opts.edits){
    const r=rows[o.id-1];if(!r||r.text!==o.original)throw Error('校对编号或原文不符');
    if(o.text&&o.text!==r.text){
      if(owner(r)&&!owner(r).grid)throw Error('此处为受保护图片，不能自动改成普通文字');
      if(!enable(r))throw Error('文字区域重叠');
      r.text=o.text;r.changed=true;
    }
    if(o.enabled!==undefined&&!owner(r))r.enabled=o.enabled
   }
 }
 display();const list=selectedLayers();
 if($('save').disabled)throw Error('没有可安全分离的对象。请检查原图或补框。');
 const extra=[],counts={};
 const report={version:11,summary:$('stats').textContent,notice:$('notice').textContent,
  regions:rows.map(z=>({id:z.id+1,box:z.box,text:z.text,kind:owner(z)?.kind||(active(z)?'text':'background'),review:z.risk})),
  objects:list.map((l,order)=>{
   const index=counts[l.kind]=(counts[l.kind]||0)+1;
   const suffix=opts.high&&['subject','art'].includes(l.kind)?'.'+l.kind+'-'+index+'.png':null;
   if(suffix)extra.push([suffix,l.cv]);
   return {kind:l.kind,shapeName:(l.kind==='art'?'透明艺术字':kindName[l.kind])+' '+(order+1),regionIds:rows.filter(z=>owner(z)===l).map(z=>z.id+1),box:l.box,fill:l.reason,mae:l.mae,suffix,cells:l.grid?.map(row=>row.map(z=>z.text))}
  }),counts,office:'unchecked'};
 if(opts.high){
  const v=document.createElement('canvas');v.width=iw;v.height=ih;
  const g=v.getContext('2d');g.drawImage(img,0,0);
  rows.filter(z=>active(z)&&!owner(z)).forEach(z=>g.drawImage(z.patch,...z.box));
  for(const l of list)g.drawImage(l.patch,...l.box);
  extra.push(['.clean.png',v]);
  if(counts.art){
   const proof=document.createElement('canvas');proof.width=iw;proof.height=ih;
   const gc=proof.getContext('2d');gc.drawImage(img,0,0);
   for(const l of list.filter(z=>z.kind==='art'))gc.drawImage(l.patch,...l.box);
   extra.push(['.removed.png',proof])
  }
 }
 return {report,extra,deck:exportDeck()}
}
async function localJob(){
 const post=async(n,b)=>{const res=await fetch('./out'+n,{method:'POST',body:b});if(!res.ok)throw Error('写入失败 '+n)};
 try{
  const opts=await (await fetch('./job.json')).json();
  const data=await (await fetch('./input')).blob();await openFile(data);
  const {report,extra,deck}=await rebuildJob(opts);
  for(const [n,c] of extra)await post(n,await new Promise(ok=>c.toBlob(ok)));
  await post('.json',JSON.stringify(report,null,2));await post('.pptx',deck);
 }catch(e){await post('.error',String(e.message||e).slice(0,500))}
 window.close()
}
if(location.hostname==='127.0.0.1'&&location.search==='?batch')localJob();
