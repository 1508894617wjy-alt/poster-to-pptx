'use strict';
// Everything is in source pixels. Tables own their OCR cells, pictures own their crop.
let layers=[],tool='text',pixels,iw,ih;
const midX=z=>z.box[0]+z.box[2]/2,midY=z=>z.box[1]+z.box[3]/2;
const area=b=>b[2]*b[3],hit=(b,x,y)=>x>=b[0]&&y>=b[1]&&x<b[0]+b[2]&&y<b[1]+b[3];
const clamp=(a,l,h)=>Math.max(l,Math.min(h,a));
function intersect(a,b){return Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]))}
function pixel(x,y,k){return pixels[4*(clamp(y|0,0,ih-1)*iw+clamp(x|0,0,iw-1))+k]}
const rgbAt=(x,y)=>[0,1,2].map(k=>pixel(x,y,k)),hex8=v=>v.map(toHex).join('').toUpperCase();
function surface(b){
 const [x,y,w,h]=b,t=[],d=[],l=[],r=[];
 for(let i=0;i<w;i+=Math.max(1,w>>7)){t.push(rgbAt(x+i,y-2));d.push(rgbAt(x+i,y+h+1))}
 for(let j=0;j<h;j+=Math.max(1,h>>7)){l.push(rgbAt(x-2,y+j));r.push(rgbAt(x+w+1,y+j))}
 const m=a=>[0,1,2].map(k=>median(a.map(c=>c[k])));
 const left=m(l),right=m(r),top=m(t),bottom=m(d),D=(a,b)=>Math.max(...a.map((v,k)=>Math.abs(v-b[k])));
 const hor=D(left,right)<D(top,bottom);
 const corners=[left,right,top,bottom].map((a,i)=>[...a]);
 const neutral=m(corners);
 const [from,to]=hor?[left,right]:[top,bottom];
 return (g)=>{
  const grad=g.createLinearGradient(x,y,x+(hor?w:0),y+(hor?0:h));
  grad.addColorStop(0,'#'+hex8(D(from,to)>88?neutral:from));grad.addColorStop(1,'#'+hex8(D(from,to)>88?neutral:to));
  g.fillStyle=grad;g.fillRect(...b)
 }
}
function patchFor(b){
 let cv=document.createElement('canvas');cv.width=b[2];cv.height=b[3];let g=cv.getContext('2d');g.translate(-b[0],-b[1]);surface(b)(g);return cv
}
function cut(kind,b,manual=false){
 const [x,y,w,h]=b,patch=patchFor(b),cv=document.createElement('canvas');cv.width=w;cv.height=h;
 const g=cv.getContext('2d');g.drawImage(img,-x,-y);
 // Remove the estimated background from icon pixels; preserve dark and light strokes.
 if(kind==='icon'){
  const raw=g.getImageData(0,0,w,h),d=raw.data,base=patch.getContext('2d').getImageData(0,0,w,h).data;
  for(let i=0;i<d.length;i+=4){
   const v=Math.max(Math.abs(d[i]-base[i]),Math.abs(d[i+1]-base[i+1]),Math.abs(d[i+2]-base[i+2]));
   const a=clamp((v-3)/30,0,1);
   if(a>0&&a<1)for(let k=0;k<3;k++)d[i+k]=base[i+k]+(d[i+k]-base[i+k])/a;
   d[i+3]=a*255
  }g.putImageData(raw,0,0)
 }
 return {kind,box:b,patch,cv,on:true,manual}
}
function cellColor(b,z){
 let [x,y,w,h]=b,v=[];
 for(let j=2;j<h-1;j+=Math.max(1,h>>4))for(let i=2;i<w-1;i+=Math.max(1,w>>5)){
   if(z&&hit(z.rect,x+i,y+j))continue;
   v.push(rgbAt(x+i,y+j))
 }
 return hex8(v.length?[0,1,2].map(k=>median(v.map(t=>t[k]))):rgbAt(x+2,y+2))
}
function table(grid,xs,ys,manual=false){
 const box=[xs[0],ys[0],xs.at(-1)-xs[0],ys.at(-1)-ys[0]];
 const fills=grid.map((row,i)=>row.map((z,j)=>cellColor([xs[j],ys[i],xs[j+1]-xs[j],ys[i+1]-ys[i]],z)));
 return {kind:'table',box,grid,xs,ys,fills,on:true,manual,patch:patchFor(box)}
}
function detectTables(){
 const lines=[...rows].sort((a,b)=>midY(a)-midY(b)),bands=[];
 for(const z of lines){
  const tail=bands.at(-1);
  if(!tail||Math.abs(tail.y-midY(z))>Math.min(tail.h,z.box[3])*.40)bands.push({y:midY(z),h:z.box[3],items:[z]});
  else tail.items.push(z)
 }
 const result=[];
 for(const first of bands){
  const top=first.items.slice().sort((a,b)=>midX(a)-midX(b));
  if(top.length<3)continue;
  // Repeated centres reveal the table even when another column of prose shares a baseline.
  for(const next of bands){
   const gap=median(next.items.map(midY))-median(first.items.map(midY));
   if(gap<first.h*.84||gap>first.h*2.7)continue;
   const near=(x,y)=>lines.find(z=>Math.abs(midX(z)-x)<gap*.36&&Math.abs(midY(z)-y)<gap*.31);
   const cols=top.filter(z=>near(midX(z),first.y+gap)&&near(midX(z),first.y+2*gap));
   let groups=[];
   for(const z of cols){let a=groups.at(-1);if(!a||midX(z)-midX(a.at(-1))>gap*5.8)groups.push([z]);else a.push(z)}
   for(let group of groups){
    if(group.length<3)continue;
    const centers=group.map(midX),grid=[group];
    for(let j=1;j<30;j++){
     const row=centers.map(x=>near(x,first.y+j*gap));
     if(row.includes(undefined)||new Set(row).size!==row.length)break;
     grid.push(row)
    }
    if(grid.length<3)continue;
    const all=grid.flat();
    if(all.filter(z=>/[0-9]/.test(z.text)).length<all.length*.36)continue;
    const cy=grid.map(row=>median(row.map(midY))),cx=group.map((z,j)=>median(grid.map(row=>midX(row[j]))));
    const pitch=(cy.at(-1)-cy[0])/(cy.length-1);
    let ys=cy.map((v,j)=>j?(v+cy[j-1])/2:v-pitch/2);ys.push(cy.at(-1)+pitch/2);
    const gaps=cx.slice(1).map((x,i)=>x-cx[i]),step=median(gaps.slice());
    if(step<pitch*.82||gaps.some(s=>s<step*.52||s>step*2.25))continue;
    const xs=cx.slice(1).map((v,i)=>i===0&&cx.length>2&&v-cx[0]>step*1.16?v-step/2:(v+cx[i])/2);
    xs.unshift(cx[0]*2-xs[0]);xs.push(cx.at(-1)+step/2);
    const bound=(ar,limit)=>ar.map(x=>clamp(Math.round(x),0,limit));
    const X=bound(xs,iw),Y=bound(ys,ih);
    // Prefer real grid strokes to extrapolated centres, especially at unequal column widths.
    function snap(v,from,to,vert,span,side){
      let best=0,pos=v;
      for(let p=v-span;p<=v+span;p++){
       let sum=0,n=0;
       for(let q=from+3;q<to-3;q+=2){
        const at=vert?q*iw+p:p*iw+q,offset=vert?1:iw;
        let d=0;for(let k=0;k<3;k++)d=Math.max(d,Math.abs(pixels[at*4+k]-pixels[(at-offset)*4+k]));
        sum+=Math.min(d,90);n++
       }
       const score=sum/n-1.6*Math.abs(p-v);
       if(score>best){pos=p;best=score}
      }
      return best>12?pos+side:v
    }
    for(let j=0;j<X.length;j++)X[j]=clamp(snap(X[j],Y[0],Y.at(-1),true,Math.min(10,Math.floor(step*.12)),!j?-1:j===X.length-1?1:0),0,iw);
    for(let j=0;j<Y.length;j++)Y[j]=clamp(snap(Y[j],X[0],X.at(-1),false,Math.min(6,Math.floor(pitch*.14)),!j?-1:j===Y.length-1?1:0),0,ih);
    if(grid.some((r,i)=>r.some((z,j)=>z.rect[2]>1.12*(X[j+1]-X[j])||z.rect[3]>1.16*pitch)))continue;
    const box=[X[0],Y[0],X.at(-1)-X[0],Y.at(-1)-Y[0]];
    if(rows.some(r=>!all.includes(r)&&hit(box,midX(r),midY(r))))continue;
    result.push({box,grid,X,Y})
   }
  }
 }
 result.sort((a,b)=>b.grid.flat().length-a.grid.flat().length);
 for(const v of result)if(!layers.some(l=>overlap(l.box,v.box)))layers.push(table(v.grid,v.X,v.Y))
}
// Local edge density and connected components after masking OCR, inspired by scene_layers.
function detectArt(){
 const s=Math.max(2,Math.round(Math.max(iw,ih)/480)),w=Math.floor(iw/s),h=Math.floor(ih/s);
 const base=new Float32Array(w*h),mask=new Uint8Array(w*h),deny=new Uint8Array(w*h);
 const block=([x,y,u,v])=>{for(let j=Math.floor(y/s);j<Math.min(h,Math.ceil((y+v)/s));j++)deny.fill(1,j*w+Math.floor(x/s),j*w+Math.min(w,Math.ceil((x+u)/s)))};
 rows.forEach(z=>block(z.box));layers.forEach(l=>block(l.box));
 const d=pixels;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  if(deny[y*w+x])continue;
  let n=0;
  for(let j=0;j<s;j++)for(let k=0;k<s;k++){
   let i=4*((y*s+j)*iw+x*s+k),a=i+4,b=i+4*iw;
   if(Math.abs(d[i]-d[a])+Math.abs(d[i+1]-d[a+1])+Math.abs(d[i+2]-d[a+2])>58||
    Math.abs(d[i]-d[b])+Math.abs(d[i+1]-d[b+1])+Math.abs(d[i+2]-d[b+2])>58)n++;
  }
  base[y*w+x]=n/(s*s)
 }
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  let i=y*w+x,t=0;if(deny[i])continue;
  for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)t+=base[i+j*w+k];
  if(t>2.48)mask[i]=1
 }
 const original=mask.slice();
 for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
  let i=y*w+x;if(!mask[i])continue;let support=0;
  for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++)support+=original[i+j*w+k];
  if(support<18)mask[i]=0;
 }
 const candidates=[];
 for(let i=0;i<mask.length;i++){
  if(!mask[i])continue;mask[i]=0;let q=[i],x1=w,x2=0,y1=h,y2=0,tex=0;
  for(let k=0;k<q.length;k++){
   const pos=q[k],x=pos%w,y=pos/w|0;
   tex+=base[pos];x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);
   for(let j=-1;j<=1;j++)for(let t=-1;t<=1;t++){let id=pos+j*w+t;if(mask[id]){mask[id]=0;q.push(id)}}
  }
  let u=x2-x1+1,v=y2-y1+1,f=q.length/(u*v),a=u*v/(w*h);
  if(Math.min(u,v)<Math.max(5,h*.032)||a<.0008||a>.24||u/v<.44||u/v>5||q.length<22||f<.18)continue;
  const b=[x1*s,y1*s,u*s,v*s];
  if(rows.some(z=>intersect(z.rect,b)>.12*area(z.rect))||layers.some(l=>intersect(l.box,b)))continue;
  const kind=a<.0075&&u/v<2.35?'icon':'photo';
  candidates.push({kind,b,f,tex:tex/q.length})
 }
 return candidates
}

function findArt(){
 let proposals=frames();
 for(const {kind,b,f,tex} of detectArt()){
  const [x,y,w,h]=b;
  if(x<iw*.009||y<ih*.015||f<.33)continue;
  if(kind==='icon'){
   if(Math.min(iw,ih)<520||f<.40||w<iw*.023&&h<ih*.043||w/h>1.8||h/w>1.55||w<iw*.023)continue;
   const pad=Math.round(Math.min(w,h)*.36);
   let e=[Math.max(0,x-pad),Math.max(0,y-pad),Math.min(iw,x+w+pad)-Math.max(0,x-pad),Math.min(ih,y+h+pad)-Math.max(0,y-pad)];
   const perimeter=[];
   for(let m=0;m<12;m++)for(let n of [0,1]){
    perimeter.push(rgbAt(e[0]+m*e[2]/12,e[1]+n*e[3]),rgbAt(e[0]+n*e[2],e[1]+m*e[3]/12))
   }
   const mid=[0,1,2].map(k=>median(perimeter.map(c=>c[k])));
   if(perimeter.filter(p=>Math.max(...mid.map((v,k)=>Math.abs(v-p[k])))<32).length<34)continue;
   // Tighten to the foreground against the local support colour.
   let a=x+w,d=x,j=y+h,k=y;
   for(let Y=Math.max(0,e[1]-5);Y<e[1]+e[3];Y++)for(let X=e[0];X<e[0]+e[2];X++){
    let idx=4*(Y*iw+X);
    if(Math.max(...mid.map((v,c)=>Math.abs(v-pixels[idx+c])))>46){
     a=Math.min(a,X);d=Math.max(d,X);j=Math.min(j,Y);k=Math.max(k,Y)
    }
   }
   if(d>a&&k>j)proposals.push({kind,b:[a-1,j-1,d-a+3,k-j+3]});
   continue
  }
  if(w/h<.6||w/iw<.065||h/ih<.05||tex<.41)continue;
  // Split a connected strip of photos at low-texture gaps.
  let runs=[],start=null,last=0;
  for(let Y=y;Y<y+h;Y++){
   let n=0,edge=0;
   for(let X=x;X<x+w;X++){
    const i=(Y*iw+X)*4;
    if(Math.abs(pixels[i]-pixels[i+4])+Math.abs(pixels[i+1]-pixels[i+5])+Math.abs(pixels[i+2]-pixels[i+6])>46)n++;
    edge+=Math.abs(pixels[i+1]-pixels[i+iw*4+1])
   }
   if(n/w>.112){if(start===null)start=Y;last=Y}
   if(start!==null&&(Y-last>4||Y===y+h-1||edge/w>80&&Y-start>ih*.10&&w>iw*.32)){
    if(last-start>ih*.042&&w/(last-start)<5)runs.push([start,last]);start=null
   }
  }
  for(const [a,d] of runs)if(d-a>h*.24||runs.length>1){
   let b2=[x-1,Math.max(0,a-2),w+2,Math.min(ih-1,d+3)-Math.max(0,a-2)];
   proposals.push({kind,b:b2});
  }
 }
 return proposals.filter(({b})=>b[0]>=0&&b[1]>=0&&b[0]+b[2]<=iw&&b[1]+b[3]<=ih&&!rows.some(r=>intersect(r.rect,b)>.08*area(r.rect))).sort((a,b)=>area(b.b)-area(a.b))
}
function inspectLayers(){
 iw=img.width;ih=img.height;pixels=img.getContext('2d').getImageData(0,0,iw,ih).data;layers=[];
 detectTables();
 for(const e of findArt()){
  if(layers.length>=24)break;
  if(!layers.some(l=>intersect(l.box,e.b)))layers.push(cut(e.kind,e.b))
 }
}

function frames(){
 // Search for paired straight horizontal borders, then confirm the side edges and texture.
 let segments=[];
 for(let y=2;y<ih-2;y++){
  let left=-1,last=-1,n=0;
  for(let x=0;x<iw;x++){
   const p=(y*iw+x)*4,q=p+iw*4;
   const edge=Math.max(Math.abs(pixels[p]-pixels[q]),Math.abs(pixels[p+1]-pixels[q+1]),Math.abs(pixels[p+2]-pixels[q+2]));
   if(edge>42){if(left<0)left=x;n++;last=x}
   if(left>=0&&(x-last>4||x===iw-1)){
    let len=last-left;
    if(len>iw*.065&&len<iw*.58&&n/len>.83)segments.push({x:left,r:last,y});
    left=-1;n=0;
   }
  }
 }
 if(segments.length>2200)return [];
 let proposals=[],tries=0;
 for(let i=0;i<segments.length;i++){
  const t=segments[i],w=t.r-t.x;
  for(let j=i+1;j<segments.length;j++){
   const b=segments[j],h=b.y-t.y;
   if(h>ih*.32)break;
   if(h<ih*.065||w/h>4.5||w/h<.75||Math.abs(b.x-t.x)+Math.abs(b.r-t.r)>.28*w)continue;
   if(++tries>1500)return proposals;
   if(segments.slice(i+1,j).some(s=>s.y>t.y+6&&s.y<b.y-6&&Math.abs(s.x-t.x)+Math.abs(s.r-t.r)<.26*w))continue;
   if(proposals.length>120)return proposals;
   const side=(a,sign)=>{
    let best=0,x0=null;
    for(let x=Math.max(1,a-Math.round(h*.18));x<Math.min(iw-1,a+Math.round(h*.18));x++){
     let total=0;
     for(let y=t.y+Math.round(h*.15);y<b.y-Math.round(h*.15);y++){
      const k=(y*iw+x)*4;
      const v=Math.max(Math.abs(pixels[k]-pixels[k+4]),Math.abs(pixels[k+1]-pixels[k+5]),Math.abs(pixels[k+2]-pixels[k+6]));
      total+=Math.min(v,115);
     }
     total*=Math.exp(-Math.abs(a-x)/Math.max(10,h*.24));if(total>best){best=total;x0=x}
    }
    return best/h>17?x0:null
   };
   let a=side(t.x,-1),d=side(t.r,1);
   if(!a||!d||d-a<iw*.07)continue;
   const box=[a-1,t.y-1,d-a+4,h+4];
   if(box[1]+box[3]>ih||rows.some(z=>intersect(box,z.rect)>.16*area(z.rect)))continue;
   let points=0,hits=0,colors=new Set();
   for(let y=t.y+5;y<b.y-5;y+=3)for(let x=a+6;x<d-6;x+=3){
    const p=(y*iw+x)*4;
    points++;if(Math.abs(pixels[p+1]-pixels[p+13])>14)hits++;
    colors.add(((pixels[p]>>5)<<6)+((pixels[p+1]>>5)<<3)+(pixels[p+2]>>5))
   }
   if(hits/points>.12&&colors.size>15)proposals.push({kind:'photo',b:box})
  }
 }
 return proposals.sort((a,b)=>area(b.b)-area(a.b))
}
