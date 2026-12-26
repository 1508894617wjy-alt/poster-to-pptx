'use strict';
// Pure typed array kernels shared by the browser worker, offline package and evaluation.
function cutSubject(src,w,h,net,size,brush=null){
 const N=w*h,clip=a=>Math.min(1,Math.max(0,a)),abs=Math.abs;
 const p=new Float32Array(N),alpha=new Float32Array(N),fg=new Uint8ClampedArray(4*N),bg=src.slice();
 for(let y=0;y<h;y++){
  const Y=Math.max(0,Math.min(size-1,(y+.5)*size/h-.5)),j=Y|0,q=Y-j,k=Math.min(size-1,j+1);
  for(let x=0;x<w;x++){
   const X=Math.max(0,Math.min(size-1,(x+.5)*size/w-.5)),i=X|0,t=X-i,l=Math.min(size-1,i+1);
   p[y*w+x]=((1-q)*((1-t)*net[j*size+i]+t*net[j*size+l])+q*((1-t)*net[k*size+i]+t*net[k*size+l]))/255
  }
 }
 // Fit each channel of a smooth backdrop using border samples and reject outliers.
 const samples=[];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if((x<2||x>=w-2||y<2||y>=h-2)&&p[y*w+x]<.24)samples.push([y*w+x,x/(w-1)-.5,y/(h-1)-.5]);
 let fit=[],valid=samples;
 const predict=(x,y,k)=>fit[k][0]+fit[k][1]*x+fit[k][2]*y;
 for(let iter=0;iter<3;iter++){
  let a=valid.length+.001,b=0,c=0,d=.001,e=0,f=.001;
  const z=[[0,0,0],[0,0,0],[0,0,0]];
  for(const [i,x,y]of valid){
   b+=x;c+=y;d+=x*x;e+=x*y;f+=y*y;
   for(let k=0;k<3;k++){const v=src[4*i+k];z[k][0]+=v;z[k][1]+=x*v;z[k][2]+=y*v}
  }
  const det=a*(d*f-e*e)-b*(b*f-e*c)+c*(b*e-d*c);
  fit=z.map(([u,v,t])=>[(u*(d*f-e*e)+v*(c*e-b*f)+t*(b*e-c*d))/det,(u*(c*e-b*f)+v*(a*f-c*c)+t*(b*c-a*e))/det,(u*(b*e-c*d)+v*(b*c-a*e)+t*(a*d-b*b))/det]);
  valid=samples.filter(([i,x,y])=>[0,1,2].every(k=>abs(src[4*i+k]-predict(x,y,k))<10))
 }
 const simple=valid.length>samples.length*.80&&samples.length>2.75*(w+h);
 const distance=new Float32Array(N);let seed=0;
 for(let i=0;i<N;i++){
  const x=i%w/(w-1)-.5,y=(i/w|0)/(h-1)-.5;
  for(let k=0;k<3;k++)distance[i]=Math.max(distance[i],abs(src[4*i+k]-predict(x,y,k)));
  if(p[i]>.52)seed++
 }
 // Seeded connectivity recovers appendages without including every object in the crop.
 const keep=new Uint8Array(N),queue=new Int32Array(N);
 let a=0,t=0;
 if(simple){
  for(let i=0;i<N;i++)if(p[i]>.67&&distance[i]>15){keep[i]=1;queue[t++]=i}
  while(a<t){const i=queue[a++],x=i%w;
   for(const j of [i-w,i+w,x?i-1:-1,x<w-1?i+1:-1])if(j>=0&&j<N&&!keep[j]&&(distance[j]>40||distance[j]>10&&p[j]>.22)){keep[j]=1;queue[t++]=j}
  }
 }
 // Rescue small icons where the saliency model mistakes light interior details for holes.
 let icon=false;
 if(Math.min(w,h)<180&&samples.length>.6*(w+h)){
  const ch=[0,1,2].map(k=>samples.map(([i])=>src[4*i+k]).sort((a,b)=>a-b)[samples.length>>1]);
  for(let i=0;i<N;i++)distance[i]=Math.max(...ch.map((u,k)=>abs(src[4*i+k]-u)));
  icon=samples.filter(([i])=>distance[i]<18).length>.48*samples.length&&Math.max(...ch)-Math.min(...ch)<38&&seed>.04*N;
  if(icon){
   fit=ch.map(x=>[x,0,0]);a=t=0;keep.fill(0);
   for(let i=0;i<N;i++)if(p[i]>.63&&distance[i]>34){keep[i]=1;queue[t++]=i}
   while(a<t){const i=queue[a++],x=i%w;
    for(const j of [i-w,i+w,x?i-1:-1,x<w-1?i+1:-1])if(j>=0&&j<N&&!keep[j]&&(distance[j]>32||distance[j]>12&&p[j]>.26)){keep[j]=1;queue[t++]=j}
   }
  }else if(simple)for(let i=0;i<N;i++)distance[i]=Math.max(...[0,1,2].map(k=>abs(src[i*4+k]-predict(i%w/(w-1)-.5,(i/w|0)/(h-1)-.5,k))))
 }
 const smooth=(simple||icon)&&t<N*.80&&t>seed*.25;
 let count=0,border=0;
 for(let i=0;i<N;i++){
  let v=clip((p[i]-.06)/.87);
  if(smooth){
   const chroma=clip((distance[i]-3)/24);
   v=(keep[i]||v>.2)?Math.max(v*.85,keep[i]?(distance[i]>(icon?31:52)?1:clip(v*1.06+.03)):0)*chroma:0
  }else if(v>.02&&v<.98&&i>=w&&i<N-w&&i%w&&i%w!==w-1){
   let den=0,num=0;
   for(let j of [i-1,i+1,i-w,i+w,i]){
    let d=0;for(let k=0;k<3;k++)d+=abs(src[i*4+k]-src[j*4+k]);
    let weight=1/(1+d*.08);den+=weight;num+=p[j]*weight
   }
   v=clip((num/den-.06)/.87)
  }
  if(brush?.[i])v=brush[i]===1?1:0;
  alpha[i]=v;if(v>.5){count++;if(i%w<2||i%w>=w-2||i<2*w||i>=N-2*w)border++}
 }
 // Dilate before filling to cover antialiasing and soft shadows.
 const rad=Math.max(icon?4:2,Math.min(12,Math.round(Math.min(w,h)*.016)));
 const hole=new Uint8Array(N),tmp=new Uint8Array(N);
 for(let y=0;y<h;y++)for(let x=0,n=0;x<w+rad;x++){
  if(x<w&&alpha[y*w+x]>.018)n++;
  if(x>2*rad&&alpha[y*w+x-2*rad-1]>.018)n--;
  if(x>=rad)tmp[y*w+x-rad]=n>0?1:0
 }
 for(let x=0;x<w;x++)for(let y=0,n=0;y<h+rad;y++){
  if(y<h)n+=tmp[y*w+x];
  if(y>2*rad)n-=tmp[(y-2*rad-1)*w+x];
  if(y>=rad)hole[(y-rad)*w+x]=n>0?1:0
 }
 if(smooth){
  for(let i=0;i<N;i++)if(hole[i])for(let k=0;k<3;k++)bg[4*i+k]=predict(i%w/(w-1)-.5,(i/w|0)/(h-1)-.5,k)
 }else{
  // Coarse-to-fine interpolation uses only known background samples.
  function fill(image,mask,W,H){
   if(W<2||H<2)return;
   const u=Math.ceil(W/2),v=Math.ceil(H/2),small=new Uint8ClampedArray(u*v*4),missing=new Uint8Array(u*v);
   for(let y=0;y<v;y++)for(let x=0;x<u;x++){
    let n=0,r=0,g=0,b=0;const i=y*u+x;
    for(let j=y*2;j<Math.min(y*2+2,H);j++)for(let k=x*2;k<Math.min(x*2+2,W);k++){
     const z=j*W+k;if(mask[z])continue;n++;r+=image[4*z];g+=image[4*z+1];b+=image[4*z+2]
    }
    if(n){small[i*4]=r/n;small[i*4+1]=g/n;small[i*4+2]=b/n}else missing[i]=1
   }
   if(missing.includes(1))fill(small,missing,u,v);
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    let i=y*W+x;if(!mask[i])continue;
    const X=Math.max(0,(x-.5)/2),Y=Math.max(0,(y-.5)/2),j=X|0,k=Y|0,l=Math.min(u-1,j+1),m=Math.min(v-1,k+1),dx=X-j,dy=Y-k;
    for(let c=0;c<3;c++)image[4*i+c]=(1-dy)*((1-dx)*small[(k*u+j)*4+c]+dx*small[(k*u+l)*4+c])+dy*((1-dx)*small[(m*u+j)*4+c]+dx*small[(m*u+l)*4+c])
   }
  }
  fill(bg,hole,w,h)
 }
 for(let i=0;i<N;i++){
  const v=alpha[i];fg[4*i+3]=v*255;
  if(v)for(let k=0;k<3;k++){const j=4*i+k;fg[j]=bg[j]+(src[j]-bg[j])/Math.max(.09,v)}
  if(brush?.[i]===2)for(let k=0;k<3;k++)bg[4*i+k]=src[4*i+k]
 }
 return {fg,bg,ratio:count/N,border:border/(4*(w+h)),smooth}
}
if(typeof module!=='undefined')module.exports=cutSubject;
