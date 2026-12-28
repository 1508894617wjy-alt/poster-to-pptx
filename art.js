'use strict';
// Transparent lettering, v11. Only split when the margins predict the empty
// background. A failed matte must not silently become a rectangular crop.
function artEstimate(box,force=false){
 const [x,y,w,h]=box,n=w*h;
 if(!box.every(Number.isInteger)||x<0||y<0||x+w>iw||y+h>ih||w<12||h<12||n>1250000)return null;
 const cv=document.createElement('canvas'),patch=document.createElement('canvas');
 cv.width=patch.width=w;cv.height=patch.height=h;
 const g=cv.getContext('2d'),bg=patch.getContext('2d');
 const rgba=img.getContext('2d').getImageData(...box),d=rgba.data;
 const p=bg.createImageData(w,h),base=p.data;
 const ix=(u,v)=>4*(v*w+u);
 const sample=(u,v,k)=>d[ix(u,v)+k];
 // Interpolate each column or row. Use bilinear and a blended boundary
 // surface as alternatives. Check against held-out inner edge pixels.
 function fit(m){
  let hits=0,fail=0,total=0,rough=0,outer=0;
  const a=new Uint8ClampedArray(4*n);
  for(let j=0;j<h;j++){
   const t=j/(h-1);
   for(let i=0;i<w;i++){
    const s=i/(w-1),off=ix(i,j);
    let e=0,edge=0;
    for(let k=0;k<3;k++){
     const v=sample(i,0,k)*(1-t)+sample(i,h-1,k)*t;
     const u=sample(0,j,k)*(1-s)+sample(w-1,j,k)*s;
     const bl=(sample(0,0,k)*(1-s)+sample(w-1,0,k)*s)*(1-t)+(sample(0,h-1,k)*(1-s)+sample(w-1,h-1,k)*s)*t;
     a[off+k]=m===0?v:m===1?u:m===2?bl:v+u-bl;
     e=Math.max(e,Math.abs(d[off+k]-a[off+k]));
     if(i)edge=Math.max(edge,Math.abs(a[off+k]-a[off+k-4]));
     if(j)edge=Math.max(edge,Math.abs(a[off+k]-a[off+k-4*w]));
    }
    if(edge>8)rough++;
    if(e<=3)hits++;
    if(i<2||i>=w-2||j<2||j>=h-2){total++;if(e>7)fail++;if(e>18)outer++}
    a[off+3]=255;
   }
  }
  return {a,hits,noise:fail/total,outer,rough,score:hits-rough*.12-fail*12};
 }
 function repeated(){
  // Continuous line accents are predictable if opposing margins agree.
  if(best.rough>n*.17)return false;
  const match=(along)=>{
   const u=along?w:h,v=along?h:w;
   for(let i=0;i<u;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++){
    const at=t=>along?sample(i,t,k):sample(t,i,k);
    if(Math.abs(at(j)-at(v-1-j))>3||Math.abs(at(j)-at(0))>3)return false
   }
   return true
  };return match(true)||match(false)
 }
 let best=fit(0);
 for(let m=1;m<4;m++){let t=fit(m);if(t.score>best.score)best=t}
 if(best.noise>.012||best.outer>0||best.hits<n*.19||(best.rough>0&&!repeated()))return null;
 base.set(best.a);
 const strength=new Uint8Array(n);
 let peak=0,ink=0;
 for(let j=0;j<n;j++){
  let s=0;for(let k=0;k<3;k++)s=Math.max(s,Math.abs(d[4*j+k]-base[4*j+k]));
  strength[j]=s;peak=Math.max(peak,s);if(s>22)ink++;
 }
 if(peak<36||ink<n*.022||ink>n*.8)return null;
 // Exclude antialiasing pixels from the colour vote. Distinct interior
 // colours indicate gradient, outline or multitone decoration.
 const colors=[[],[],[]];let core=0,halo=0;
 for(let j=w+1;j<n-w-1;j++){
  const s=strength[j];if(s<12)continue;
  const lo=Math.min(strength[j-1],strength[j+1],strength[j+w],strength[j-w],s);
  if(lo<10)continue;
  if(s<peak*.28){halo++;continue}
  if(s-lo>25)continue;
  core++;
  for(let k=0;k<3;k++)colors[k].push(d[j*4+k])
 }
 if(core<14&&!force)return null;
 let swing=0;
 for(let channel of colors){
  const hist=new Uint32Array(256);
  for(let v of channel)hist[v]++;
  let sum=0,lo=-1;
  for(let k=0;k<256;k++){
   sum+=hist[k];if(lo<0&&sum>core*.065)lo=k;
   if(sum>core*.935){swing=Math.max(swing,k-lo);break}
  }
 }
 const styled=swing>=22||halo>Math.max(40,core*.22);
 if(!styled&&!force)return {ordinary:true};
 const src=new Uint8ClampedArray(d);
 for(let v=0;v<h;v++)for(let u=0;u<w;u++){
    const i=ix(u,v),s=strength[i/4];
    if(s<=3){d.fill(0,i,i+4);continue}
    let a=1,score=-1;
    const inner=(u>1&&u+2<w&&v>1&&v+2<h&&Math.min(strength[i/4-1],strength[i/4+1],strength[i/4-w],strength[i/4+w])>=s-6&&s>=peak*.45);
    if(!inner)for(let dy=-3;dy<=3;dy++)for(let dx=-4;dx<=4;dx++){
      if(u+dx<0||u+dx>=w||v+dy<0||v+dy>=h)continue;
      const j=ix(u+dx,v+dy),m=strength[j/4];
      if(m<=s+3)continue;
      let dot=0,len=0;
      for(let k=0;k<3;k++){
        const fg=src[j+k]-base[i+k];dot+=fg*(src[i+k]-base[i+k]);len+=fg*fg;
      }
      const alpha=dot/(len||1);if(alpha<=0||alpha>=1)continue;
      let err=0;
      for(let k=0;k<3;k++)err=Math.max(err,Math.abs(base[i+k]+alpha*(src[j+k]-base[i+k])-src[i+k]));
      if(err>Math.max(3,.024*s))continue;
      const rank=m-4*err-6*Math.abs(dy)-Math.abs(dx);
      if(rank>score){score=rank;a=alpha}
    }
    for(let k=0;k<3;k++)d[i+k]=base[i+k]+(src[i+k]-base[i+k])/a;
    d[i+3]=255*a;
 }
 g.putImageData(rgba,0,0);bg.putImageData(p,0,0);
 const proof=document.createElement('canvas');proof.width=w;proof.height=h;
 const pc=proof.getContext('2d');pc.drawImage(patch,0,0);pc.drawImage(cv,0,0);
 const comp=pc.getImageData(0,0,w,h).data;
 let err=0,max=0;
 for(let i=0;i<d.length;i++)if(i%4!==3){const v=Math.abs(src[i]-comp[i]);err+=v;max=Math.max(max,v)}
 if(max>9||err/(3*n)>1.55)return null;
 return {kind:'art',box,cv,patch,on:true,reason:force?'指定艺术字':'多色或光影字形',mae:+(err/(3*n)).toFixed(3),edge:best.noise}
}
function artTryBox(b,force=false,ignore=null){
 if(layers.some(l=>l!==ignore&&l.on&&intersect(b,l.box)>0))return null;
 if(rows.some(z=>(z.changed||z.manual)&&intersect(z.box,b)>0))return null;
 return artEstimate(b,force)
}
function artAuto(){
 if(!rows.length)return;
 let typical=median(rows.map(z=>z.box[3])),budget=13000000;
 const candidates=rows.filter(z=>z.text.trim()&&z.box[3]>=Math.max(25,Math.min(ih*.078,1.38*typical))&&z.box[2]>=16&&!owner(z))
   .sort((a,b)=>b.box[3]-a.box[3]);
 for(const r of candidates){
  const [x,y,w,h]=r.box;if(budget<=0||layers.length>=50||owner(r)||w*h>1000000)continue;
  let chosen=null,ordinary=false;
  for(const [sx,sy] of [[.10,.14],[0,.15],[.05,.055],[0,0],[.20,.25],[.36,.43]]){
   let dx=Math.ceil(h*sx),dy=Math.ceil(h*sy);
   let b=[Math.max(0,x-dx),Math.max(0,y-dy),0,0];
   b[2]=Math.min(iw,x+w+dx)-b[0];b[3]=Math.min(ih,y+h+dy)-b[1];
   // OCR may have included the whitespace before a neighbouring unit.
   for(const z of rows){
    if(z===r||!intersect(b,z.rect))continue;
    const right=z.rect[0];if(right>x+.8*w&&right<x+w+dx)b[2]=Math.floor(right)-b[0]-2;
   }
   if(rows.some(z=>z!==r&&intersect(b,z.rect)>0))continue;
   budget-=area(b);const t=artTryBox(b);if(!t)continue;
   if(t.ordinary){ordinary=true;break}
   chosen=t;break;
  }
  if(chosen){r.enabled=false;r.risk='艺术字独立图片';r.original.enabled=false;r.original.risk=r.risk;layers.push(chosen)}
  else if(ordinary&&r.risk==='大标题保留原字形'&&!rows.some(z=>z!==r&&intersect(z.box,r.box))){r.enabled=r.original.enabled=true;r.risk=r.original.risk=''}
  else if(!ordinary&&h>=Math.max(32,Math.min(ih*.058,typical*1.63))){
   r.enabled=r.original.enabled=false;r.risk=r.original.risk='字形或底色复杂，保留在底图'
  }
 }
}
function artManual(b){
 if(layers.length>=60||rows.some(z=>intersect(b,z.rect)>0&&intersect(b,z.rect)<area(z.rect)*.8))throw Error('请框住完整字形，避开其他内容。');
 const t=artTryBox(b,true);
 if(!t)throw Error('边缘或底图不可靠。请调整范围，避开线条并留出空白，或保留原图。');
 t.manual=true;layers.push(t);return t
}
