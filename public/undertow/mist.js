// Drifting kelp sediment on the outside of the glass. The faintest glints
// sit close to the lens. Further back the occluding banks drift in parallax.
window.Silt=(()=>{
 'use strict';
 const {sin,cos,abs,min,max,floor,round,sqrt,pow,PI,exp}=Math,TAU=2*PI;
 const sat=v=>v<0?0:v>1?1:v,s=v=>v*v*(3-2*v),fade=(a,b,x)=>s(sat((x-a)/(b-a)));
 let seed=1732947;
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);

 // A baked copy of the cloud fields appears before the first wisp.
 // Slow decoders can use the same procedural sampler below.
 const tiles=[[0,0,287,287],[289,0,169,169],[460,0,169,169],[631,0,169,169],[289,173,238,238],[529,173,204,204],[769,173,20,20],[0,289,96,38],[98,289,96,38],[0,329,96,38],[98,329,96,38],[0,369,96,38],[98,369,96,38],[0,409,96,38],[98,409,96,38],[0,449,96,38],[98,449,96,38],[0,489,96,38],[98,489,96,38],[0,529,96,38]];
 let atlas=null,ready=false;
 if(typeof Image==='function'){
  atlas=new Image();
  atlas.onload=()=>{ready=true};
  atlas.src='undertow/silt.webp';
 }
 function sprite(i){
  const [x,y,w,h]=tiles[i],im=document.createElement('canvas');im.width=w;im.height=h;
  im.getContext('2d').drawImage(atlas,x,y,w,h,0,0,w,h);return im;
 }
 let maps;
 function bank(){
  if(maps)return maps;
  let fields,hole,grit,dust,bits;
  if(ready){
   fields=[0,1,2,3].map(sprite);hole=sprite(4);grit=sprite(5);dust=sprite(6);bits=Array.from({length:13},(_,i)=>sprite(i+7));
  }else{
  const table=Float32Array.from({length:65536},()=>rand()-.5);
  const n=(x,y)=>{
   const i=floor(x),j=floor(y),u=s(x-i),v=s(y-j);
   const a=i&255,b=(i+1)&255,c=(j&255)*256,d=((j+1)&255)*256;
   return (table[c+a]*(1-u)+table[c+b]*u)*(1-v)+(table[d+a]*(1-u)+table[d+b]*u)*v;
  };
  function roll(x,y){
   let z=0,amp=1;
   for(let i=0;i<6;i++){
    z+=amp*n(x,y);
    const v=x;
    x=1.66*x-1.37*y+12.53;y=1.37*v+1.66*y-82.5;
    amp*=.553;
   }
   return z;
  }
  function img(w,h,paint){
   const c=document.createElement('canvas');c.width=w;c.height=h;
   const g=c.getContext('2d'),a=g.createImageData(w,h),d=a.data;
   for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4)paint((i+.5)*2/w-1,(j+.5)*2/h-1,d,k);
   g.putImageData(a,0,0);return c;
  }
  function cloud(id){
   const side=id===0?287:169;
   return img(side,side,(u,v,d,k)=>{
    let x=u*(id===0?3.1:2.3)+id*31,y=v*(id===0?3.5:2.3)-53*id;
    const a=n(x,y),b=n(x+83,y+3);
    let i=x+1.25*b+.35*n(x*2+a,y*2+b),j=y-1.3*a+.35*n(x*2-35,y*2+1);
    // A second fold curls the margins of each suspended plume.
    const r=roll(i,j);
    const f=roll(x+r*.9+.46*b+12,y-.97*r+.38*a-60);
    const grain=(rand()-.5)*.09+rand()**19*.095;
    const g=f*.81+r*.25+grain;
    const an=fade(1,.32,u*u+v*v);
    const shape=an*fade(-.37,.11,g+.14*an);
    const sun=fade(.65,-.54,g)*(.82-.17*v);
    const thin=exp(-abs(g+.17)*6.7)*.28;
    let light=sat(sun*sun+thin+grain*.67);
    if(id===0){
     light=sat((.29+.74*sun+.26*r+grain)*(.97-.33*v)-.26*(u*u+v*v));
    }else light*=id===1?.91:id===2?.60:.19;
    // Green light dies behind thick banks. Warm silt still scatters amber.
    const deep=id===0?fade(.44,-.80,v)*max(0,.44-g)*.57:0;
    d[k]=5+132*light;d[k+1]=8+90*light+12*deep;
    d[k+2]=9+41*light+23*deep;d[k+3]=id===0?255:shape*255;
   });
  }
  fields=[0,1,2,3].map(cloud);
  hole=img(238,238,(u,v,d,k)=>{
   const x=u*4,y=v*4,a=n(x+83,y),b=n(x,y+3);
   const r=sqrt(u*u+v*v);
   const q=r+(.23*roll(x+b,y-a)+.10*n(x*9,y*9)+.046*(rand()-.5))*fade(.08,.73,r);
   d[k+3]=255*fade(.965,.39,q)*fade(1,.8,r);
  });
  grit=img(204,204,(_,__,d,k)=>{
   const light=rand()>.44;
   d[k]=light?192:1;d[k+1]=light?144:1;d[k+2]=light?77:1;
   d[k+3]=rand()**8*(light?119:248);
  });
  dust=img(20,20,(x,y,d,k)=>{
   const q=x*x+y*y;d[k]=252;d[k+1]=205;d[k+2]=141;
   d[k+3]=255*fade(.95,.03,q)*(.078/(.078+q));
  });
  bits=Array.from({length:13},(_,m)=>img(96,38,(x,y,d,k)=>{
   const z=m*4.56,j=n(8*x,z),a=n(25*x,z+1)+n(59*x,2*z)*.47;
   const mid=.27*sin(z+3.7*x)+.13*sin(z*2+7.6*x)+.083*j;
   const width=(m<6?.05+.08*j+.036*a:.33+.42*j+.164*a+.1*sin(z+7*x))*sqrt(1-x*x);
   const v=(y-mid)/max(.029,width),edge=fade(1.17,.74,abs(v));
   if(!edge)return;
   const q=z+6*x+v*.65,sun=fade(-.5,.9,sin(q))*fade(1.34,.13,v);
   const tip=.5*fade(.49,1,-v),gold=(m%3===1?.34:1);
   const l=gold*max(0,.06+.45*sun+.16*n(z+15*x,y*5)+tip+.16*sin(q*.5)+.11*rand());
   d[k]=6+175*l;d[k+1]=9+119*l;d[k+2]=8+61*l;d[k+3]=255*edge*fade(.98,.87,abs(x));
  }));
  }
  seed=2547512976;
  const eddies=Array.from({length:16},(_,i)=>({
   a:TAU*(i+.9*rand())/8,phase:rand()*TAU,
   r:.09+.43*rand(),k:.27+.21*rand(),speed:(.054+.105*rand())*(i<8?1:-1),
   sprite:fields[1+(i*2%3)]
  }));
  const particles=Array.from({length:338},(_,i)=>({
   a:rand()*TAU,r:sqrt(rand())*.722,z:rand(),rate:.46+rand(),
   p:rand()*TAU,d:rand(),scale:i<90?.009+.132*rand()**2:.003+rand()**2*.012,
   sprite:i<90?bits[i%13]:dust
  }));
  atlas=null;maps={fields,hole,grit,dust,particles,eddies};return maps;
 }
 return function Silt(canvas){
  const g=canvas.getContext('2d',{alpha:true});
  const c=document.createElement('canvas');c.width=c.height=180;
  const m=c.getContext('2d',{alpha:true});
  let W=0,H=0,D=0,clean=true,gradient;
  function fit(w,h){
   const scale=min(1.36,1040/max(w,h),sqrt(204000/max(1,w*h)));
   const x=max(1,round(w*scale)),y=max(1,round(h*scale));
   if(x===W&&y===H&&canvas.width===x&&canvas.height===y)return;
   canvas.width=W=x;canvas.height=H=y;D=sqrt(W*H);
   g.imageSmoothingQuality='low';g.setTransform(W,0,0,H,0,0);
   gradient=g.createRadialGradient(.49,.42,.09,.5,.47,.705);
   gradient.addColorStop(0,'#03050400');gradient.addColorStop(.48,'#05060514');
   gradient.addColorStop(.73,'#05080958');gradient.addColorStop(.94,'#020607d1');
   gradient.addColorStop(1,'#020608f7');
   clean=true;
  }
  function reset(){
   g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;
  }
  function clear(){
   if(clean)return;
   reset();g.clearRect(0,0,W,H);clean=true;
  }
  // Opacity is applied after all suspended layers, so 1 / 0 is a sealed
  // visor and 0 / any is a clean surface, even after a mid-shot resize.
  function draw(t,w,h,opacity=1,opening=0,quiet=false,cx=.5,cy=.5){
   if(opacity<=0){clear();return}
   fit(w,h);const {fields,hole,grit,eddies,particles}=bank();
   const a=sat(opacity),p=sat(opening);
   t=quiet?2.2:t;
   reset();clean=false;
   g.fillStyle='#0e0b08';g.fillRect(0,0,W,H);
   // Backscatter. The recesses move more slowly than the adjacent debris.
   g.drawImage(fields[0],(-.14+.085*sin(t*.17))*W,(-.22+.12*cos(t*.15))*H,W*1.30,H*1.44);
   const ox=W*(cx+.011*sin(.77*t)),oy=H*(cy+.011*cos(t*.86));
   for(let i=0;i<11;i++){
    const e=eddies[i],k=e.phase;
    const angle=e.a+e.speed*t+.097*sin(k+.54*t);
    const r=e.r+.086*sin(.41*t+k)+p*.16;
    const x=ox+W*r*cos(angle),y=oy+H*r*sin(angle);
    const theta=k+angle+.31*sin(t*.48+k);
    const u=cos(theta),v=sin(theta);
    const rad=D*e.k*(1.04+.18*sin(.31*t+k)),high=rad*(.70+.14*cos(t*.37+k));
    g.globalAlpha=.83+.13*sin(k+.61*t);
    g.setTransform(u,v,-v,u,x,y);
    g.drawImage(e.sprite,-rad,-high,2*rad,2*high);
   }
   // Small suspended specks travel at different speeds towards the glass.
   for(let i=0;i<particles.length;i+=(i<100?1:2)){
    const e=particles[i],sliver=i<90,theta=e.p+t*e.rate;
    const b=e.a+t*(.054+.24*(1-e.r))*e.rate+.077*sin(theta)+.7*p;
    const r=e.r+.045*cos(theta)+p*(.065+.16*e.d);
    const x=ox+r*cos(b)*W,y=oy+r*sin(b)*H+.032*H*sin(theta*.74);
    const d=D*e.scale*(.73+e.z*.51);
    if(x<-d||y<-d||x>W+d||y>H+d)continue;
    const phi=b+e.p+theta*(sliver?.52:.016)+.57*sin(.78*theta);
    const u=cos(phi),v=sin(phi),high=sliver?d*(.325*cos(theta*1.22)+.063):d*.76;
    if(abs(high)<.65)continue;
    g.globalAlpha=(sliver?.46+.49*e.z:.13+.67*e.z)*(.77+.23*cos(theta*2.1));
    g.setTransform(u,v,-v,u,x,y);
    g.drawImage(e.sprite,-d*.5,-abs(high)*.5,d,abs(high));
   }
   g.setTransform(1,0,0,1,0,0);
   g.globalAlpha=.24;
   g.drawImage(grit,0,0,W,H);
   g.globalAlpha=1;g.setTransform(W,0,0,H,0,0);
   g.fillStyle=gradient;g.fillRect(0,0,1,1);
   if(p>0||a<1){
    m.setTransform(1,0,0,1,0,0);m.clearRect(0,0,180,180);
    const reveal=fade(0,.235,p);
    const r=.062+.801*p+.122*p*p;
    for(let i=0;p>0&&i<2;i++){
     const theta=i===0?.076*t:-.091*t+2.76,u=cos(theta),v=sin(theta);
     const radius=r*(i===0?1:.906);
     m.globalAlpha=(i===0?1:.61)*reveal;
     const sw=180*radius/119,sh=sw;
     m.setTransform(sw*u,sh*v,-sw*v,sh*u,180*ox/W,180*oy/H);
     m.drawImage(hole,-119,-119);
    }
    if(a<1){
     m.setTransform(1,0,0,1,0,0);m.globalAlpha=1-a;m.fillStyle='#000';
     m.fillRect(0,0,180,180);
    }
    g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='destination-out';
    g.drawImage(c,0,0,W,H);
   }
   reset();
  }
  // The rising front is advected separately from the pigment. Air and
  // torn scraps get ahead of the main plume, which boils up in fingers.
  let foam=null,noiseMap=null;
  const N=128;
  function billow(t,rise,thickness,quiet) {
   if(!foam){
    foam=m.createImageData(N,N);noiseMap=new Float32Array(4096);
    let seed=616912;
    for(let k=0;k<4096;k++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;noiseMap[k]=seed/4294967296-.5}
   }
   const field=(x,y)=>{
    const i=floor(x),j=floor(y),a=i&63,b=(i+1)&63,f=(j&63)<<6,h=((j+1)&63)<<6;
    const u=s(x-i),v=s(y-j);
    return (noiseMap[a+f]*(1-u)+noiseMap[b+f]*u)*(1-v)+(noiseMap[a+h]*(1-u)+noiseMap[b+h]*u)*v;
   };
   const A=foam.data,wt=quiet?0:t*.225;
   const R=1.31-rise*1.66;
   for(let y=0,k=3;y<N;y++){
    const v=y/N,z=3.15*v+wt;
    for(let x=0;x<N;x++,k+=4){
     const u=x/N,q=2.84*u;
     const dx=field(q+4,z*1.5+42),dy=field(35+q,z-dx);
     const a=q+.66*dx+.38*dy,b=z+.65*dy-.54*dx;
     const e=field(a,b)+.52*field(2.3*b,-2.21*a+wt*.4)+.27*field(a*5+wobble(t,quiet),5*b)+.14*field(b*11,a*11);
     const front=v-R+.39*e+.38*(u-.47)**2;
     const curtain=fade(-.195,.14,front)*.87+.13*fade(-.4,-.06,front);
     const vail=sat(.80+.48*e+.28*dy+.08*dx);
     A[k]=255*curtain*(1-(1-vail)*thickness);
    }
   }
   m.setTransform(1,0,0,1,0,0);m.globalAlpha=1;m.putImageData(foam,0,0);
   g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='destination-in';
   g.drawImage(c,0,0,N,N,0,0,W,H);reset();
  }
  function wobble(t,quiet){return quiet?0:t*.08}
  function lift(t,w,h,opacity,rise,flow,quiet=false){
   draw(t,w,h,opacity,0,quiet);
   if(!opacity||!W)return;
   if(rise<1||flow>.001)billow(t,rise,flow,quiet);
   if(quiet)return;
   const {particles,dust,fields}=bank();
   const level=1.30-1.65*rise;
   // Ejecta traverse the lens. Near fragments leave the frame faster.
   const vis=fade(.02,.63,opacity);
   for(let i=0;i<7;i++){
    const f=particles[37+i],a=f.p+1.5*t*f.rate;
    const x=W*((i+.42)/7+.115*sin(a*.49));
    const y=H*(level+.14*cos(a*.82)+.03);
    const d=D*(.34+.23*f.d);
    g.globalAlpha=vis*.77;g.drawImage(fields[1+i%3],x-d*.5,y-d*.46,d,d);
   }
   for(let i=0;i<particles.length;i++){
    const f=particles[i],age=(f.z+t*(.112+.15*f.rate))%1;
    const y=1.14-age*1.34;
    const opacity=vis*fade(level-.37,level+.08,y)*(.54+.46*sin(f.p+t*f.rate))*fade(0,.22,age);
    if(y<-.04||y>1.05||opacity<.008)continue;
    const x=W*(f.d+.08*sin(f.p+t*1.8* f.rate)+.09*sin(f.p+age*4));
    const d=D*(i<68?.012+.083*f.scale*5:.002+.012*f.z**3);
    g.globalAlpha=opacity*(i<68?.82:.65);
    const theta=f.a+t*f.rate*1.82;
    g.setTransform(cos(theta),sin(theta),-sin(theta),cos(theta),x,y*H);
    if(i<68)g.drawImage(f.sprite,-d*.5,-d*.13,d,d*.26);
    else g.drawImage(dust,-d*.6,-d*.6,d*1.2,d*1.2);
   }
   reset();
  }
  return {draw,lift,clear};
 };
})();
