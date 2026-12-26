const fs=require('fs'),{PNG}=require('pngjs'),cut=require('./matte.js'),split=process.argv[2],res=[];
const png=(p)=>PNG.sync.read(fs.readFileSync(p)),save=(p,im,v)=>fs.writeFileSync(p,PNG.sync.write({width:im.width,height:im.height,data:Buffer.from(v)}));
for(const z of [{name:'input'}]){
 const d=split+'/',src=png(d+'source.png'),fg=png(d+'fg.png'),bg=png(d+'bg.png');
 for(const [m,n] of [['u2netp',320]]){
 const mask=fs.readFileSync(d+m+'.mask');
 const r=cut(new Uint8ClampedArray(src.data),src.width,src.height,mask,n);
 save(d+m+'-fg.png',src,r.fg);save(d+m+'-bg.png',src,r.bg);
 let tp=0,p=0,t=0,mae=0,pix=0,spill=0,t2=0,ghost=0,changes=0,delta=0,opaque=0;
 for(let i=0;i<fg.data.length;i+=4){
 const a=fg.data[i+3]/255,b=r.fg[i+3]/255,det=b>=.5,truth=a>=.5;
 tp+=Number(det&&truth);p+=Number(det);t+=Number(truth);
 let diff=0,org=0;
 for(let j=i;j<i+3;j++){
 diff+=Math.abs(r.bg[j]-bg.data[j])/3;org+=Math.abs(src.data[j]-bg.data[j])/3;
 delta+=Math.abs(src.data[j]-(r.bg[j]*(1-b)+r.fg[j]*b))/3
 }
 if(a>.05){pix++;mae+=diff;if(org>20){opaque++;if(diff>Math.max(12,org*.50))ghost++}}
 if(!a){t2++;spill+=diff;changes+=Number(diff>12)}
 }
 let v={id:z.name,model:m,IoU:tp/Math.max(t+p-tp,1),recall:tp/t,precision:tp/(p||1),bgMAE:mae/pix,ghost:ghost/(opaque||1),spill:changes/t2,render:delta/(fg.data.length/4),smooth:r.smooth};
 v.pass=v.IoU>=.85&&v.recall>=.9&&v.precision>=.9&&v.bgMAE<=10&&v.ghost<=.05&&v.spill<=.02&&v.render<=3;
 res.push(v)
 }
}
console.log(JSON.stringify(res,null,2));
