// One water column in front of the visor. Both the original ink wash and
// the moving limbs are refracted through the same changing field of silt.
// Sample an intermediate at phone resolution only during the two shots.
window.Undercurrent=function(canvas,retreat){
 'use strict';
 const {min,max,abs,round,sin,cos,sqrt,floor,PI}=Math;
 const S=(a,b,t)=>{let v=min(1,max(0,(t-a)/(b-a)));return v*v*(3-2*v)};
 const cut=(x)=>min(1,max(0,x));
 const frame=()=>document.createElement('canvas');
 const out=canvas.getContext('2d'),plate=frame(),g=plate.getContext('2d',{willReadFrequently:true});
 const reef=frame(),tape=reef.getContext('2d');
 const wave=new Float32Array(2048),noise=new Float32Array(256*256);
 let w=0,h=0,d=0,buf,blank=true,exposed=false,contrast=null,damp=1,late=0;
 let seed=47135731;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<2048;i++)wave[i]=sin(i*PI/1024);
 const clouds=new Float32Array(4096);
 for(let i=0;i<clouds.length;i++)clouds[i]=rand()*2-1;
 for(let i=0;i<65536;i++){
   let x=i&255,y=i>>8,v=0;
   for(let grid=4;grid<=64;grid*=2){
     let u=x*grid/256,j=y*grid/256;
     let a=u|0,b=j|0,c=(a+1)%grid,e=(b+1)%grid;
     u=S(0,1,u-a);j=S(0,1,j-b);
     v+=( (clouds[a+b*64]*(1-u)+clouds[c+b*64]*u)*(1-j)+(clouds[a+e*64]*(1-u)+clouds[c+e*64]*u)*j )*(2/sqrt(grid));
   }
   noise[i]=v;
 }
 const bubbles=Array.from({length:180},(_,i)=>({x:rand(),y:rand(),z:.12+.88*rand(),u:rand()*6.28,a:rand(),v:rand()}));
 function fit(W,H){
   const r=min(1.17,sqrt((retreat?112000:147000)*damp/max(1,W*H)),752/max(W,H));
   let x=max(4,round(W*r)),y=max(4,round(H*r));
   if(w===x&&h===y)return;
   plate.width=canvas.width=w=x;plate.height=canvas.height=h=y;d=min(w,h);
   buf=out.createImageData(w,h);
   contrast=g.createRadialGradient(.48*w,.42*h,d*.17,.49*w,.46*h,max(w,h)*.72);
   contrast.addColorStop(0,'rgba(0,0,2,0)');contrast.addColorStop(.72,'rgba(1,6,7,.29)');contrast.addColorStop(1,'rgba(2,4,6,.71)');
 }
 function clear(){
   if(!blank){out.clearRect(0,0,w,h);blank=true}
   exposed=false;
 }
 // Just after the live articulated scene is painted (before WebGL discards
 // its buffer), take a small, same-origin sample for the departing wake.
 function remember(scene){
   if(!scene||!scene.width||!scene.height)return;
   let r=min(1,sqrt(156000/(scene.width*scene.height)));
   let a=round(scene.width*r),b=round(scene.height*r);
   if(reef.width!==a||reef.height!==b){reef.width=a;reef.height=b}
   tape.clearRect(0,0,a,b);tape.drawImage(scene,0,0,a,b);exposed=true;
 }
 function layer(im,o,zoom=1,angle=0,x=0,y=0,mirror=false){
   if(o<=.001||!im||!im.width||!im.height)return;
   g.setTransform(1,0,0,1,0,0);g.translate(w/2+d*x,h/2+d*y);g.rotate(angle);
   g.scale(mirror?-zoom:zoom,zoom);g.globalAlpha=cut(o);
   g.drawImage(im,-w/2,-h/2,w,h);g.globalAlpha=1;g.setTransform(1,0,0,1,0,0);
 }
 function scatter(t,p,dir,q){
   if(q||p<.002)return;
   g.save();
   const u=retreat?t-1.7:t-5.84;
   const flight=retreat?S(.09,2.55,u):.19*S(-.46,1.28,u)+1.93*S(1.06,4.45,u);
   const foam=retreat?.144:.132;
   g.fillStyle=retreat?'#9ab9a6':'#c4bea5';g.lineCap='round';
   for(const e of bubbles){
     const z=e.z, v=e.y+6-.053*t-(.25+z)*flight;
     const y=(v%1)*h,x=(e.x+.09*sin(e.u+t+v*3)+(retreat?dir*.43*flight*z:0))*w;
     if(x<0||x>w)continue;
     const trail=d*z*foam*p*(.27+.62*e.v);
     const a=e.u+t*.94+z*p*1.8,r=d*(.00095+.0041*Math.pow(e.a,5))*z;
     const turn=retreat?dir*.46:.16;
     g.globalAlpha=(.21+.67*e.v)*z*p;
     if(e.a<.78){
       g.lineWidth=max(.4,r*.91);g.strokeStyle=e.v<.72?'#a8a992':'#e8eee0';
       g.beginPath();g.moveTo(x,y);g.lineTo(x-trail*(turn+.34*sin(a)),y+trail*(.26+.62*e.v));g.stroke();
     }else{
       g.beginPath();g.arc(x,y,r*1.94,0,2*PI);g.fillStyle='rgba(0,7,8,.65)';g.fill();
       g.lineWidth=max(.5,r*.51);g.strokeStyle='#b6d6c6';
       g.beginPath();g.arc(x,y,r*1.66,3.9+.29*sin(a),5.36);g.stroke();
       g.fillStyle='#e7e0d1';g.fillRect(x-r*.6,y-r*1.54,.57,.66);
     }
   }
   g.restore();
 }
 function process(t,power,twist,noiseAmt,veil,dir,quiet){
    const read=g.getImageData(0,0,w,h).data,px=buf.data;
    const sec=quiet?.667:t;
    const tick=floor(sec*12),salt=tick*29,tf=sec*1.71,ss=sin(tf);
    const dx=w*(.5+dir*.11*ss),dy=h*(.43+.072*cos(.97*sec));
    const ix=1/d,cloud=134*ix,heat=quiet?0:noiseAmt;
    const fall=retreat?.29:.44;
    const fx=cos(tf*2.7)*heat,warp=twist*dir;
    const crest=quiet?0:(retreat?.98:.59)*heat*heat;
    const scope=retreat?1.63:.96;
    const step=max(1,round(1+power*d*.024));
    const hue=quiet?0:.38+.62*sin(t*4.14+dir);
    let i=0;
    for(let y=0;y<h;y++){
      let band=((y*73/h+tick*.61)|0),n=wave[(band*529+salt*63)&2047];
      const signal=n>.96?(n-.96)*25:n<-.974?(n+.974)*38:0;
      const cutLine=heat*(signal*.151+.009*wave[(y*38+salt*71)&2047]);
      const defect=abs(signal)*heat;
      const pix=step+round(defect*d*.018);
      const ylock=(y/pix|0)*pix+pix*.5;
      const Y=(ylock-dy)*ix, a=((ylock*cloud+sec*38)&255)<<8;
      const e=((ylock*cloud*.84-sec*13)&255)<<8;
      const arc=wave[(ylock*5+sec*361)&2047];
      const bandLight=1+defect*.36-.035*(y&1);
      for(let x=0;x<w;x+=pix){
        const xx=x+.5*pix,X=(xx-dx)*ix;
        const m=noise[a+((xx*cloud+sec*12)&255)],j=noise[e+((xx*cloud*.81+ss*13)&255)];
        const r=X*X+Y*Y,rim=min(1,r*1.65);
        const whirl=warp/(1+4.88*r)+heat*.068*m;
        const angle=(whirl*326)|0,s=wave[angle&2047],c=wave[(angle+512)&2047];
        const scale=1/(1+abs(whirl)*.36+power*.081);
        const smear=(.0029+heat*.023)*scope;
        let U=(dx+d*((X*c-Y*s)*scale+cutLine+m*smear+arc*heat*.008))|0;
        let V=(dy+d*((X*s+Y*c)*scale+j*smear-fx*.009))|0;
        if(U<0||U>=w)U=abs((U+2*w)%(2*w)-w),U=w-1-U;
        if(V<0||V>=h)V=abs((V+2*h)%(2*h)-h),V=h-1-V;
        U=max(0,min(w-1,U));V=max(0,min(h-1,V));
        const id=(U+V*w)<<2;
        const bleed=(d*heat*(.007+.021*rim+.033*defect+.021*abs(j)))|0;
        const p=id+(min(bleed,w-1-U)<<2),q=id-(min(bleed,U)<<2);
        const red=read[id]*.44+read[p]*.56,green=read[id+1],blue=read[id+2]*.49+read[q+2]*.51;
        const diff=read[p+1]-read[q+1],bright=(red+green*2+blue)*.25;
        const iris=heat*(.57+.43*wave[(1200*m+sec*910+600*j)&2047])*(.37+.63*rim);
        // Let a pearl-green fringe split into violet on isolated highlights.
        // Shadows are inked into the amber or blue-grey wash of the print.
        const haze=cut(.51*m-.23*j+.23)*veil*(.56+.62*rim);
        const curve=bandLight*(1-.12*rim+bright*.0014-.07*power);
        let a0=read[id+3],lume=haze*(retreat?32:23),b0=bright*fall;
        let R=(red*(1-fall)+b0)*curve+iris*(.62*diff+hue*.32*bright)+lume*(retreat?.52:1.02);
        let G=(green*(1-fall)+b0)*curve+iris*(.26*bright-.31*diff)+lume*(retreat?.92:.93);
        let B=(blue*(1-fall)+b0)*curve+iris*(.64*bright+.6*diff)+lume*(retreat?1:.75);
        const moss=retreat?.17:.105;
        R+=bright*(retreat?-.09:.014);G+=bright*(moss*.48);B+=bright*(retreat?.061:-.04);
        // A pressure wake catches the lamp along folds in the water. Each
        // coloured arc is a different wavelength of the same moving crest.
        if(crest>.002){
          const span=1/(.15+r);
          const z=wave[(((X*c-Y*s)*470+(X*s+Y*c)*1170+span*746*dir-sec*1026+103*m+43*j)|0)&2047];
          const curl=(r+.066*j-.034*m+.088*z-.404-.039*arc);
          const band=curl*16;
          const gap=.43+.32*wave[((X*1467+sec*1906+span*518)|0)&2047]+.21*j;
          const foam=max(.06,.87+.62*m+.26*j);
          const v=crest*max(0,gap)*foam;
          const rimLight=v*(.56/(1+band*band)+.24/(1+curl*curl*24));
          const spec=wave[((1084*m-sec*690+1533*X+1472*Y)|0)&2047];
          const mist=spec*spec*spec*spec*rimLight;
          const amber=1/(1+(band-.98)*(band-.98));
          const cold=1/(1+(band+1.28)*(band+1.28));
          R+=rimLight*17+mist*34+amber*v*(retreat?52:32);
          G+=rimLight*54+mist*61+cold*v*35;
          B+=rimLight*44+mist*55+cold*v*56+amber*v*72;
        }
        const end=i+4*min(pix,w-x);
        for(;i<end;i+=4){
          const grit=wave[(i*247+salt*4829+(i>>4)*41)&2047]*(1.49+1.7*heat);
          px[i]=R+grit;px[i+1]=G+grit;px[i+2]=B+grit;px[i+3]=a0;
        }
      }
    }
    out.putImageData(buf,0,0);blank=false;
 }
 function draw(t,W,H,q,imgs,k=0,rig={}){
   const start=performance.now();
   fit(W,H);
   const rise=(a,b)=>S(a,b,t),pulse=(a,b,c,z)=>rise(a,b)*(1-rise(c,z));
   let twist=0,heat=0,shred=0,fog=0,dir=-1,flow=0;
   g.clearRect(0,0,w,h);
   if(!retreat){
     const {lean=0,x=0,y=0,kick=0}=rig;
     const [young,silt,arms]=imgs;
     const s=pulse(3.6,5.36,12.24,14);
     const first=pulse(5.79,5.94,6,6.34),second=pulse(6.52,6.68,6.75,7.06);
     const billow=pulse(6.86,7.74,8.22,10.02),fall=pulse(7.8,8.78,9.43,10.74);
     const pull=pulse(6.88,7.28,9.81,11.08);
     flow=q?0:cut(.17*s+.22*first+.34*second+pull*.86+kick*.36);
     heat=q?0:cut(.08*s+.46*kick+.34*pull+.25*fall);
     twist=q?0:.11*first-.14*second+.68*billow-.91*fall+.15*lean;
     shred=q?0:cut(.46*first+.36*second+.68*pulse(7.05,7.21,7.29,7.48)+.34*pulse(7.92,8.1,8.18,8.53)+.81*pulse(8.47,8.96,9.21,9.88));
     fog=.34*s+.35*pull;
     const angle=lean*.78, bleed=1+abs(angle)*max(w/h,h/w)+2.03*max(abs(x),abs(y));
     // Nearest limbs remain attached while the cloud and thinner arms accelerate.
     layer(young,1,bleed,angle,x,y);
     layer(silt,.98,bleed+.025*s,angle,x*.94,y*.95);
     const hold=pulse(5.13,5.96,7.22,8.8);
     const strength=(.71+.25*hold-.4*fall-.31*rise(10.25,12.69));
     layer(arms,strength,1+.033*kick,.064*lean,.042*x,.042*y);
     // A second, much nearer plume crosses the subject; only the contacts
     // briefly clear. Move it against the motion of the midwater column.
     const turn=q?0:sin(t*2.13);
     layer(silt,(.4-.24*hold+.21*fall+.14*rise(9.1,12.41))*s,1.53,-.23*turn,.13*turn,.16*(1-2*rise(6,9.8)),true);
   }else{
     const [flank,tendrils,mist]=imgs;
     dir=k===1||k===4?1:-1;
     const lurch=pulse(1.22,1.57,1.68,1.95),turn=pulse(1.88,2.16,2.27,2.67);
     const pass=pulse(2.53,2.81,3.11,3.55),tail=pulse(3.07,3.62,4.1,4.99);
     const fold=pulse(3.76,4.36,4.61,5.39);
     const motion=q?0:1;
     twist=motion*(.14*lurch-.51*turn+.092*pass+1.23*tail-1.19*fold);
     heat=motion*cut(.07+.41*lurch+.73*turn+.086*pass+.75*tail+.6*fold);
     shred=motion*cut(.24*lurch+.63*turn+.71*pulse(3.17,3.59,3.63,3.94)+.34*tail+.53*pulse(3.96,4.21,4.32,4.69));
     flow=motion*cut(.27*lurch+.63*turn+.19*pass+.92*tail+.37*fold);
     fog=.09+.19*turn+.38*tail+.16*fold+.13*pass;
     // In the clear beat the shoulder eclipses the light. Its ridges turn
     // away before a few scraps of the following limbs break through.
     if(exposed){
       let r=max(w/reef.width,h/reef.height)*(1+.19*turn+.12*lurch+.19*tail);
       let x=w-r*reef.width,y=h-r*reef.height;
       g.fillStyle='#041418';g.fillRect(0,0,w,h);
       g.globalAlpha=1-.18*tail;
       g.drawImage(reef,x*.5,y*.18,w-x,h-y);
       g.globalAlpha=1;
     }
     if(exposed&&t>2.02){
       g.globalAlpha=.77*pulse(2,2.38,3.77,4.58);
       const rim=g.createRadialGradient(.51*w,.17*h,0,.51*w,.17*h,.87*d);
       rim.addColorStop(0,'#4a8c81');rim.addColorStop(.4,'#25655c83');rim.addColorStop(1,'#16465000');
       g.fillStyle=rim;g.fillRect(0,0,w,h);g.globalAlpha=1;
     }
     layer(flank,.99,1.04,0,0,-.017);
     const trail=pulse(2.39,3.09,4.34,4.98);
     const flicker=.16+.21*tail+.09*sin(t*13);
     layer(tendrils,trail*(q?.12:flicker),1.61,dir*(q?.32:.27+.19*tail),dir*(.18-.51*tail),.07,dir>0);
     layer(mist,1);
   }
   scatter(t,flow,dir,q);
   g.globalAlpha=retreat?.88:.6;g.fillStyle=contrast;g.fillRect(0,0,w,h);g.globalAlpha=1;
   process(t,shred,twist,heat,fog,dir,q);
   // Trim the temporary raster independently of the game on slow devices.
   if(performance.now()-start>19)late++;else late=max(0,late-1);
   if(late>=4&&damp>.51){late=0;damp*=.70}
 }
 return {draw,clear,remember};
};

;
// Two larger feeding arms. Each flexes along a material centreline.
// Separate rows of infundibula flatten and seal against the glass.
window.Embrace=(()=>{
 'use strict';
 const {min,max,sin,cos,sqrt,abs,floor,round,hypot,PI}=Math;
 const mix=(a,b,p)=>a+(b-a)*p;
 const s=(a,b,z)=>{const p=max(0,min(1,(z-a)/(b-a)));return p*p*(3-2*p)};
 const cat=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
 let ready=false,atlas=null;
 if(typeof Image==='function'){
   atlas=new Image();atlas.onload=()=>{ready=true};
   atlas.src='undertow/grip.webp';
 }

 // A close forearm in profile. The distal portion twists back through suspended
 // sediment. All coordinates refer to the same point of flesh in every frame.
 const left=[-.446,1.27,-.185,1.028,.057,.821,.178,.659,.167,.519,.148,.372,.219,.255,.357,.182,.539,.141,.737,.138,.833,.195,.882,.286];
 const right=[1.45,1.09,1.185,.901,.882,.846,.726,.746,.698,.629,.764,.55,.914,.490,1.048,.413,1.078,.342,1.014,.306,.883,.291,.711,.318];
 const wideL=[-.22,1.35,-.031,1.019,.139,.88,.236,.693,.256,.496,.227,.275,.22,.091,.265,-.055,.393,-.13,.488,-.111,.575,-.071,.633,.022];
 const wideR=[1.18,1.367,1.026,1.099,.894,.758,.79,.631,.741,.477,.731,.292,.806,.095,.836,.014,.806,-.092,.734,-.161,.654,-.153,.568,-.06];
 const N=104,count=11,stroke=[5.85,6.57,7.15,7.94,8.65,9.28];
 return function Embrace(canvas){
   const g=canvas.getContext('2d',{alpha:true});
   const x=new Float32Array(N+1),y=x.slice(),rad=x.slice(),nu=x.slice(),nv=x.slice(),path=x.slice(),key=x.slice();
   const pts=new Float32Array(24);
   let w=0,h=0,d=0,wide=0,clean=true;
   function clear(){
    if(clean)return;
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.clearRect(0,0,w,h);clean=true;
   }
   function hull(id,t,quiet){
    const start=id?4.48:3.88,hit=stroke[id],letgo=id?9.92:10.47,end=id?13.1:13.85;
    if(t<=start||t>=end)return;
    const path0=id?right:left,path1=id?wideR:wideL;
    const face=id?-1:1,phase=id?4.72:.5,amp=quiet?.08:1;
    const climb=s(start,hit+.05,t),dive=s(7.08,8.26,t),ease=s(letgo,end,t);
    const grip=s(hit-.31,hit+.083,t)*(1-s(letgo,letgo+.87,t));
    const time=quiet?5.8:t;
    const anchor=id?.213:.259;
    const f0=id?.348:.379;
    // Tension wave travels from the arm base towards the suckers. Glass contact
    // pins the near folds while the root pulls and stretches beneath the skin.
    function surge(f){
      if(quiet)return 0;
      let pulse=0;
      for(let k=id;k<stroke.length;k+=2){
       const age=t-stroke[k]-.385*(f-anchor);
       if(age>-.24&&age<.86)pulse+=s(-.24,.057,age)*(1-s(.057,.82,age));
      }
      return pulse;
    }
    for(let k=0;k<=count;k++){
     const f=k/count,j=k*2,tip=s(.36,.96,f);
     const rise=s(start+.37*(.28-f),hit+.14*(.28-f),t);
     const peel=s(letgo-.19+.36*f,end+.85*(f-.51),t);
     const seal=grip*(1-s(.035,.251,abs(f-anchor)));
     const swim=(1-.95*seal)*amp,water=swim*(.029+.057*tip),pull=surge(f)*swim;
     const reach=1-rise,drift=sin(phase+f*6-time*2.1);
     let X=mix(path0[j],path1[j],wide),Y=mix(path0[j+1],path1[j+1],wide);
     X+=face*(-.47*reach-.26*peel+.147*amp*sin(reach*4.59+phase)*reach+.059*pull+.08*dive*tip-.139*tip*peel)+water*drift;
     Y+=(1.231*reach+1.14*peel)+water*sin(phase+f*7-time*2.29)+.058*pull+.014*dive+.125*dive*tip+.14*tip*reach;
     pts[j]=X*w;pts[j+1]=Y*h;
    }
    const fat=d*(id?.287:.362)*(1+.163*wide);
    const width=fat*(.407+.461*climb+.149*grip-.29*ease);
    let arc=0;
    for(let j=0;j<=N;j++){
     const f=j/N,u=f*count,i=min(count-1,floor(u)),a=max(0,i-1)*2,b=2*i,c=b+2,e=min(2*count,b+4),p=u-i;
     x[j]=cat(pts[a],pts[b],pts[c],pts[e],p);y[j]=cat(pts[a+1],pts[b+1],pts[c+1],pts[e+1],p);
     const beat=surge(f),push=amp*grip*(.043*sin(8.2*t-f*14+phase)+.021*cos(11*t-f*21)+.127*beat);
     const bend=(1-.611*f-.335*s(.22,.754,f))*(1-.918*s(.69,1,f));
     rad[j]=max(.7,width*bend*(1+.033*sin(20*f+phase)+push));
     if(j){
       const dx=x[j]-x[j-1],dy=y[j]-y[j-1],dist=max(.001,hypot(dx,dy));
       nu[j]=dx/dist;nv[j]=dy/dist;
       path[j]=dist;
       // Cups are material landmarks, independent of how the arm bows.
       const d0=(mix(path0[b],path1[b],wide)-mix(path0[c],path1[c],wide))*w;
       const d1=(mix(path0[b+1],path1[b+1],wide)-mix(path0[c+1],path1[c+1],wide))*h;
       arc+=hypot(d0,d1)*count/N/max(d*.012,fat*bend);
       key[j]=arc;
     }
    }
    const fade=s(start,start+.78,t)*(1-s(end-.98,end,t));
    g.globalAlpha=fade;
    for(let j=N;j>=1;j--){
      const cx=(x[j]+x[j-1])*.5,cy=(y[j]+y[j-1])*.5;
      const r=(rad[j]+rad[j-1])*.5;
      if(cx<-1.5*r||cy<-1.5*r||cx>w+1.5*r||cy>h+1.5*r)continue;
      const c=nu[j],u=nv[j],length=path[j];
      const delta=max(j>1?abs(c*nv[j-1]-u*nu[j-1]):0,j<N?abs(c*nv[j+1]-u*nu[j+1]):0);
      const pad=min(length*1.59+.8,delta*r*.61+.95),dist=length+pad*2;
      g.globalAlpha=fade*(.92-.71*s(.43,.845,j/N));
      const mid=(id*477+41+24*(key[j]+key[j-1]))%4390;
      const q=mid>2195?1:-1,pivot=46+(mid>2195?4390-mid:mid);
      const span=min(45,max(1,24*(key[j]-key[j-1])*dist/length));
      g.setTransform(c*q,u*q,-u*face,c*face,cx,cy);
      g.drawImage(atlas,pivot-span,176,span*2,144,-dist*.5,-r*1.16,dist,r*2.32);
    }
    // A flexible row attaches in a travelling wave. The inner throat dilates
    // on contact while the rim splays and tiny gas pockets escape sideways.
    for(let row=0;row<2;row++){
     let j=1;
     for(let i=0;i<84;i++){
       const mark=.327+i*1.013+row*.48+.045*sin(i*41+phase+row);
       while(j<N&&key[j]<mark)j++;
       if(j>=N)break;
       const f=j/N,dt=(mark-key[j-1])/max(.001,key[j]-key[j-1]);
       const r=mix(rad[j-1],rad[j],dt);
       if(r<3.78)break;
       const beat=surge(f),tension=amp*grip;
       const contact=hit+.11*(mark-5.6)+.12*row,release=letgo+.13*max(0,6-mark)+row*.173;
       const age=t-contact,press=s(-.181,.09,age)*(1-s(0,.393,t-release));
       // As the tentacle rolls, a cluster at the elbow faces the viewer. Most
       // cups fall back into occlusion on the opposite side of the muscle.
       const curl=sin(phase-1.6*time+f*7);
       const a=(row?-.435:.435)*face+face*((id?1:-1)*1.787*sin(5.9*(f-f0))+.148+.264*curl*amp*(1-.9*grip)+.81*(1-press)+.049*sin(i*5.1+phase+row));
       if(abs(a)>1.46||f>.695)continue;
       const speed=sin(time*8.4-14*f+phase+.39*i);
       const offset=r*.944*sin(a),C=nu[j],S=nv[j];
       const cx=mix(x[j-1],x[j],dt)-S*offset,cy=mix(y[j-1],y[j],dt)+C*offset;
       if(cx<-r||cy<-r||cx>w+r||cy>h+r)continue;
       const cup=r*(.337+.046*sin(i*39+row*9+phase))*(.738+.266*press+.058*amp*speed+.062*beat*tension);
       const form=(cos(a)*.78+.152*press+.018)*(1-.08*beat*tension);
       const alpha=fade*(.266+.643*press)*(.156+.844*s(.094,.94,cos(a)))*(1-s(.394,.695,f));
       g.globalAlpha=alpha;
       // A compressed fold on the inside of the elbow shortens the leading lip.
       const j0=max(1,j-2),j1=min(N,j+2);
       const warp=1-offset*(nu[j0]*nv[j1]-nv[j0]*nu[j1])/(.01+path[j]*(j1-j0));
       const foreshorten=max(.48,min(1.067,warp+.065));
       const radius=cup*1.294,idx=(i*3+row*7+id*4)%8;
       g.setTransform(C*foreshorten,S*foreshorten,-S*form,C*form,cx,cy);
       g.drawImage(atlas,idx*172,0,168,168,-radius,-radius,radius*2,radius*2);
       if(r>21&&press>.05&&form>.585){
         const hole=cup*(.229+.112*press+.069*speed*amp+.127*beat*tension);
         g.fillStyle='rgba(2,5,6,.94)';g.beginPath();g.arc(0,0,hole,0,PI*2);g.fill();
         // The seal squashes, trembling along its trapped meniscus.
         if(cup>12&&!quiet){
           const spasm=amp*(.37*speed+.63*beat),film=cup*(.85+.044*spasm);
           g.strokeStyle='rgba(2,9,11,.43)';g.lineWidth=1.37;g.beginPath();g.arc(0,0,film,0,PI*2);g.stroke();
           g.strokeStyle='rgba(204,230,222,.47)';g.lineWidth=.58;g.beginPath();g.arc(0,0,film+.79,3.56+spasm*.21,4.89+.27*spasm);g.stroke();
           g.fillStyle='rgba(154,180,181,.57)';g.beginPath();g.arc(0,0,hole*.91,3.7,4.73);g.fill();
         }
         g.globalAlpha=alpha*press*(.78+.21*speed*amp);
         g.strokeStyle='#fcdbb4';g.lineWidth=.56;
         g.beginPath();g.arc(-.017*cup,.03*cup,cup*.699,3.725,4.69);g.stroke();
         g.strokeStyle='#afdad8';g.beginPath();g.arc(0,0,cup*.767,.61,1.02);g.stroke();
         g.globalAlpha=alpha;
       }
       if(!quiet&&r>20&&((age>0&&age<.49)||(t>release&&t<release+.435))){
         const u=s(0,.49,t>release?t-release:age);
         const l=cup*(.68+u*1.48);
         g.globalAlpha=alpha*(1-u)*.68;
         g.strokeStyle='#c1cdc0';g.lineWidth=.61;
         g.beginPath();g.arc(0,0,l,i*1.61,i*1.61+2.2);g.stroke();
         g.beginPath();g.arc(0,0,l*.93,i*1.61+2.9,i*1.61+4.08);g.stroke();
         g.fillStyle='#d8ecdb';
         for(let b=0;b<6;b++){
           const theta=i+b*13.21,v=l*(1+.16*sin(i+b));
           g.fillRect(v*cos(theta),v*sin(theta),.81+b*.14,.73+b*.14);
         }
         g.globalAlpha=alpha;
       }
     }
    }
   }
   function draw(t,W,H,quiet=false){
    clear();
    if(!ready||t<=3.85||t>=13.9||W<1||H<1)return;
    const rat=min(window.devicePixelRatio||1.5,1.39,1220/max(W,H),sqrt(357000/(W*H)));
    const a=round(W*rat),b=round(H*rat);
    if(w!==a||h!==b){canvas.width=w=a;canvas.height=h=b;d=min(w,h);wide=s(.61,1.7,w/h)}
    hull(0,t,quiet);hull(1,t,quiet);
    g.globalAlpha=1;g.setTransform(1,0,0,1,0,0);clean=false;
   }
   return {draw,clear};
 };
})();
;
// Cthulhoo · A bloom of grasping cirri.
// Each filament bends along its length. A muscular travelling wave passes
// through the stalk while a second, faster pulse winds up the distal hook.
// The larger forms use the cylindrical skin atlas of the earlier 3-D grasp.
window.Grasp=(()=>{
 'use strict';
 const {min,max,abs,sin,cos,sqrt,round,PI}=Math,T=2*PI;
 const ease=(a,b,x)=>{const f=max(0,min(1,(x-a)/(b-a)));return f*f*(3-2*f)};
 const hide=typeof Image==='function'?new Image():null;
 let tissue=null;
 if(hide){
   hide.onload=()=>{
     if(typeof document!=='undefined')try{
       const m=document.createElement('canvas');
       m.width=1340;m.height=116;
       m.getContext('2d').drawImage(hide,0,0,4020,346,0,0,1340,116);
       tissue=m.getContext('2d').getImageData(0,0,1340,116).data;
     }catch{/* Silhouette and pin cups also work on a readback-restricted canvas. */}
   };
   hide.src='undertow/tendrils.webp';
 }
 function shoal(wide){
   let z=102274;const c=[];
   const rng=()=>((z=(Math.imul(1664525,z)+1013904223)>>>0)/4294967296);
   function strand(x,delay,reach,girth,k,order){
     const pale=rng(),hook=!!k||rng()<.72;
     c.push({x,delay,reach,girth,k,order,
       phase:T*rng(),roll:T*rng(),lean:(rng()-.5)*.51,
       turn:rng()>.51?1:-1,pale,
       speed:k?1.06+.36*rng():1.5+rng()*.85,
       wave:k?7.5+3*rng():10+10*rng(),dist:k?.35+.21*rng():.42+.24*rng(),
       second:.1+.28*rng(),src:110+1230*rng(),flip:rng()<.5?-1:1,
       coil:hook?(k?4.2:2.5)+rng()*(k?1.86:3.4):rng()*.6,
       bend:k?.68+.075*rng():.76+.13*rng(),
       gather:rng(),letgo:rng(),grip:rng()});
   }
   for(let lane=0;lane<3;lane++){
     // Interleave a clutch of hair-fine sentries with a much heavier,
     // later-arriving fringe. Keep a channel of clear water overhead.
     const n=[13,12,8][lane]+(wide?[8,8,6][lane]:0);
     for(let i=0;i<n;i++){
       const x=(i+.09+.87*rng())/n;
       strand(x,lane===0&&(i===3||i===8)?0:.01+.49*lane+1.09*rng(),
         (.49+rng()*.36+.12*abs(2*x-1))*(1-.139*lane),
         [ .009,.018,.028 ][lane]*(.80+.81*rng()),0,lane*1.7+rng());
     }
   }
   strand(.125,.57,.78,.078,1,1.08);
   strand(.818,.73,.889,.073,1,1.58);
   strand(.341,1.21,.575,.090,1,3.19);
   strand(.95,1.42,.544,.074,1,3.74);
   strand(.625,1.55,.445,.064,1,3.04);
   if(wide){
     strand(.25,1.17,.744,.060,1,1.12);
     strand(.50,1.44,.573,.070,1,3.72);
     strand(.716,1.47,.62,.045,1,1.89);
   }
   return c.sort((a,b)=>a.order-b.order);
 }
 const few=shoal(false),many=shoal(true);
 return function Grasp(canvas){
   const g=canvas.getContext('2d',{alpha:true});
   let w=0,h=0,d=0,clean=true;
   const x=new Float32Array(129),y=x.slice(),r=x.slice(),uv=x.slice();
   function clear(){
     if(clean)return;
     g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.clearRect(0,0,w,h);clean=true;
   }
   // Rasterise into a single transparent buffer. Sampling the tiny muscle
   // fibres here avoids hundreds of camera-space transforms on the phone.
   let pixels=null,out=null;
   function filament(n,o,shade,cloud){
     const hero=!!o.k;
     const opacity=shade*(hero?1:.77+.22*o.pale);
     for(let j=n;j>0;j--){
       let ax=x[j-1],ay=y[j-1],dx=x[j]-ax,dy=y[j]-ay;
       const a=r[j-1],b=r[j],m=max(a,b),margin=m*1.15+1;
       if(ay>h+margin&&y[j]>h+margin)continue;
       const len=sqrt(dx*dx+dy*dy)||.00001,inv=1/len;
       dx*=inv;dy*=inv;
       const prev=max(0,j-2),next=min(n,j+1);
       const delta=max(abs((ax-x[prev])*dy-(ay-y[prev])*dx),abs((x[next]-x[j])*dy-(y[next]-y[j])*dx))*inv;
       const over=min(m+.6,1.02+delta*m*.67);
       const wx=abs(dy)*(m+.7)+abs(dx)*over,wy=abs(dx)*(m+.7)+abs(dy)*over;
       const x0=max(0,(min(ax,x[j])-wx)|0),x1=min(w,(max(ax,x[j])+wx+1)|0);
       const y0=max(0,(min(ay,y[j])-wy)|0),y1=min(h,(max(ay,y[j])+wy+1)|0);
       const slope=(b-a)*inv;
       const u0=uv[j-1],us=(uv[j]-u0)*inv;
       const roll=.41*sin(j*.15+o.roll+cloud*.84);
       for(let iy=y0;iy<y1;iy++){
         const py=iy+.5-ay,px=x0+.5-ax;
         let t=px*dx+py*dy,s=py*dx-px*dy,k=4*(iy*w+x0);
         for(let ix=x0;ix<x1;ix++,k+=4,t+=dx,s-=dy){
           const d=t>len?t-len:t<0?t:0;
           if(abs(d)>over)continue;
           const rr=a+slope*(t-d);
           if(abs(s)>(rr+.65)||abs(d)>rr+.65)continue;
           const gdist=d===0?abs(s):sqrt(s*s+d*d);
           const alpha=min(1,rr+.61-gdist);
           if(alpha<=0)continue;
           const edge=s/rr;
           let cr=4,cg=8,cb=10;
           if(hero&&tissue){
             const u=u0+us*t;
             const U=max(0,min(1339,(u>4012?8024-u:u)/3|0)),V=(58+o.flip*edge*38)|0;
             if(V>=0&&V<116){
               const i=(U+1340*V)*4;
               cr=tissue[i];cg=tissue[i+1];cb=tissue[i+2];
             }
           }else if(rr>2.3){
             // Specular lip of a single organic row of pin-head cups.
             const q=(edge-roll)*4,delta=(t*inv+(j%2)-.65)*11/rr;
             const lamp=max(0,1-abs(q*q+delta*delta-.6));
             cr+=132*lamp;cg+=117*lamp;cb+=81*lamp;
           }
           const a0=max(0,1-abs(edge+(hero?.91:.77))*(hero?7:3.4));
           const b0=max(0,1-abs(edge-.79)*4.2);
           cr+=a0*184+b0*42;cg+=a0*164+b0*72;cb+=a0*119+b0*83;
           const f=opacity*alpha,p=pixels[k+3]*(1-f)/255,z=f+p;
           if(z>0){
             const blend=f/z;
             pixels[k]+=(cr-pixels[k])*blend;
             pixels[k+1]+=(cg-pixels[k+1])*blend;
             pixels[k+2]+=(cb-pixels[k+2])*blend;
             pixels[k+3]=z*255;
           }
         }
       }
     }
   }
   function rise(o,t,quiet){
     const start=2.8+o.delay,crest=6.82+.87*o.gather;
     const release=9.65+1.48*o.letgo,end=13.05+2.45*o.grip;
     if(t<=start||t>=end)return;
     const grip=ease(6.18+.46*o.grip,8.02+.57*o.gather,t);
     const sink=ease(release,end,t),back=ease(8.2,release+1.24,t);
     const rising=(.77*ease(start,crest,t)+.23*ease(start,crest-1.63,t))*(1-sink);
     const tiny=!o.k, n=tiny?66:72;
     const a=o.phase,time=quiet?4.32+.08*t:t;
     const phase=time*o.speed+a,sign=o.turn;
     const cloud=(sin(1.21*time+o.roll)+cos(1.17*time-a))*.5;
     const pulldown=ease(7.6,9.22,t)*(.07+.16*o.grip);
     const radius=o.girth*d*(1+.09*grip-.08*back);
     const curl=sign*(o.coil*(.78+.24*grip-.22*sink)+.81*sin(phase*1.69)+.26*cos(1.72*phase-a));
     const slant=o.lean+.085*sin(.84*time)+(.5-o.x)*(.62*grip-.30*back);
     const step=(o.reach+.06)*h/n;
     const side=min(1.14,.57+1.04*w/h)*min(1,w/(.55*h));
     const base=(o.src+74*grip+28*sin(.54*time+a)-57*back);
     let lo=0,xa=0,xb=0;
     x[0]=y[0]=0;r[0]=radius;uv[0]=base;
     for(let j=1;j<=n;j++){
       const u=j/n,m=(j-.5)/n;
       const wave=o.dist*sin(m*o.wave-phase)+o.second*sin(1.72*m*o.wave-1.43*phase+o.roll);
       const feel=(tiny?.26:.18)*sin(m*39-2.04*phase)*m*m;
       const theta=slant+wave+feel+curl*Math.pow(max(0,(m-o.bend)/(1-o.bend)),1.44);
       x[j]=x[j-1]+step*side*sin(theta);
       y[j]=y[j-1]-step*cos(theta);
       lo=min(lo,y[j]);xa=min(xa,x[j]);xb=max(xb,x[j]);
       const v=1-u;
       r[j]=(tiny?.71:.51)+radius*v*(.71+.29*v)*(1+.068*sin(22*u-2*phase)+.024*cos(62*u-phase));
       uv[j]=base+1910*u+1980*u*u*u;
     }
     // Hoist the entire arc instead of stretching it in from a point.
     const bottom=h-lo*(1-rising)+radius*1.4*(1-rising)+h*rising*(.02+pulldown+.016*cloud);
     if(bottom+lo>h+1)return;
     const x0=max(.036*w-xa,min(.964*w-xb,o.x*w+.022*d*sin(phase*.55)));
     for(let j=0;j<=n;j++){
       x[j]+=x0;y[j]+=bottom;
     }
     filament(n,o,quiet?.8:1,cloud);
   }
   function draw(t,W,H,quiet=false){
     if(t<=2.8||t>=15.5||W<=0||H<=0){clear();return}
     const rate=min(window.devicePixelRatio||1.5,1.20,sqrt((W>1.15*H?189000:222000)/(W*H)),964/max(W,H));
     const a=max(1,round(W*rate)),b=max(1,round(H*rate));
     if(a!==w||b!==h){
       canvas.width=w=a;canvas.height=h=b;d=min(w,h);
       out=g.createImageData(w,h);pixels=out.data;
     }
     pixels.fill(0);
     for(const o of w>h*1.15?many:few)rise(o,t,quiet);
     g.putImageData(out,0,0);clean=false;
   }
   return {draw,clear};
 };
})();
;
/* Breath in the stone. A glottal source feeds three moving throat
   resonances, over a low pressure wave. The shock and silt are part of
   the same sample clock, including on devices with uneven frame rates. */
(function (w) {
  'use strict';
  const M=Math, sr=16000, tau=2*M.PI;
  let active=null, cached=null;
  // Pitch, mouth opening, vocal weight. A shared call, then five replies.
  // The two sets of folds do not close in synchrony.
  const call=[
    [0,46,.04,0],[.39,51,.11,.09],[1.03,62,.28,.32],[1.4,57,.33,.39],
    [1.87,69,.5,.49],[2.42,65,.43,.53],[2.71,63,.46,.59],[3.16,83,.70,.78],
    [3.65,76,.82,.89],[4.24,65,.94,1],[4.65,56,.68,.93],[4.93,47,.49,.65],
    [5.38,41,.20,.31],[6.12,35,.05,0],[6.36,33,.04,0]];
  const cries=[
   // The Sleeper wakes slowly, then breaks into an upper register.
   [[0,57,.1,0],[.31,83,.29,.38],[.82,142,.58,.68],[1.11,131,.64,.82],
    [1.28,196,.92,1],[1.7,170,.91,.95],[2.17,156,.79,.89],[2.62,104,.42,.66],[3.52,48,.15,0]],
   // Paired catches like the Sexton's stone legs.
   [[0,67,.15,0],[.29,134,.65,.47],[.5,114,.51,.26],[.81,170,.75,.73],[1.1,144,.58,.52],
    [1.29,239,.90,1],[1.44,176,.67,.83],[1.68,219,.94,1],[2.1,162,.84,.8],[2.53,117,.55,.65],[3.3,55,.14,0]],
   // The Saint sings a rising interval which folds down into its own octave.
   [[0,69,.1,0],[.32,98,.31,.37],[.91,166,.54,.82],[1.35,221,.72,1],[1.62,216,.84,.96],
    [1.98,238,.97,.91],[2.28,190,.72,.83],[2.66,102,.49,.49],[3.7,57,.14,0]],
   // The Veil has a thin glass register and two broad sweeps.
   [[0,96,.08,0],[.55,173,.53,.44],[.93,148,.47,.59],[1.31,248,.93,1],
    [1.67,267,.81,.99],[1.99,221,.72,.70],[2.35,256,.84,.84],[2.91,144,.42,.35],[3.59,75,.16,0]],
   // The Harbour begins like a distant lure, then the jaw drops.
   [[0,149,.26,0],[.32,206,.45,.46],[.61,167,.30,.2],[.83,223,.46,.72],[1.16,182,.81,.95],
    [1.34,119,.98,1],[1.8,107,.94,.87],[2.09,127,.78,.80],[2.41,86,.69,.67],[3.58,42,.09,0]]
  ];
  function render(ac, i) {
    const summoning=i<0, shape=summoning?call:cries[i];
    const end=summoning?6.36:4.34, hit=summoning?4.7:1.30;
    const size=M.round(sr*end), b=ac.createBuffer(1,size,sr), samples=b.getChannelData(0);
    let seed=0xe9215ad3+(i+3)*8191;
    function rand(){seed=(M.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
    // A pair of poles with fixed bandwidth. Shape the noise from the
    // larynx as well as the voiced signal, so torn breaths follow the vowel.
    function resonator(width){
      const r=M.exp(-M.PI*width/sr);
      let a=0,c=0,m=0,g=0;
      return {
        tune(hz){const p=tau*hz/sr;m=2*r*M.cos(p);g=(1-r)*2*M.sin(p)},
        feed(x){const y=g*x+m*a-r*r*c;c=a;a=y;return y}
      };
    }
    const chest=resonator(79), mouth=resonator(124), head=resonator(183);
    const scale=summoning?.81:[.94,1.12,.99,1.19,.82][i];
    const rasp=summoning?.65:[.69,1,.41,.29,.98][i];
    const companion=summoning?.51:[.497,.657,.499,.753,.409][i];
    let phase=0,fold=.38,pulse=1,slip=0,hiss=0,rough=0,low=0,grain=0,bed=0,after=0;
    let a=0,z=1,j=0,r=shape[0],s=shape[1],f0=0,weight=0,open=0,drive=0;
    let drift=0,roll=0,undertow=0,rumble=0,gasp=0,peak=.001,compression=0;
    // Warm in small frames during the journey or the first moves on the board.
    // If a gesture arrives early, finish the same job once and play immediately.
    let cursor=0;
    return function fill(count){
      const limit=M.min(size,cursor+count);
      for(let h=cursor;h<limit;h++){
        const t=h/sr;
        // Control-rate interpolation is followed by audio-rate smoothing.
        if((h&15)===0){
          if(t>s[0]&&j<shape.length-2){r=shape[++j];s=shape[j+1]}
          a=M.min(1,(t-r[0])/(s[0]-r[0]));a=a*a*(3-2*a);z=1-a;
          open=z*r[2]+a*s[2];weight=z*r[3]+a*s[3];
          const vibrato=M.sin(t*31+1.3*M.sin(t*5))+rasp*.7*M.sin(t*51.6);
          f0=(r[1]*z+s[1]*a)*(1+.021*vibrato+.025*M.sin(t*13));
          const cavity=open+.026*vibrato;
          chest.tune(scale*(183+297*cavity));
          mouth.tune(scale*(540+455*cavity+33*M.sin(t*8)));
          head.tune(scale*(1040+387*cavity));
          const d=t-hit;
          const rise=M.min(1,t/hit), shock=d<0?0:M.min(1,d/.04)*M.exp(-d*2.3);
          const veil=d<0?0:M.min(1,d/.46)*M.exp(-d*1.15);
          const roof=1+.13*M.sin(71*t)+.12*M.sin(t*32+.2*M.sin(t*13))+.09*M.sin(t*18);
          rumble=roof*((.11*rise+.58*rise*rise)*(d>0?M.exp(-d*1.55):1)+.66*shock+.22*veil);
          gasp=shock*.46+veil*.74+weight*.115;
          drift=48+12*rise+5*M.sin(11*t)+37*shock;
        }
        const n=rand();
        rough+=.029*(n-rough);
        phase+=f0*(1+slip+.015*rough)/sr;
        if(phase>=1){phase-=1;slip=rand()*(.015+.048*rasp);pulse=1+rand()*.16*rasp}
        fold+=f0*(companion+.012*M.sin(12*t)+.019*rough)/sr;
        if(fold>=1)fold-=1;
        // Slow opening, abrupt closure. The astable lower fold alternately
        // chokes the main pulse and introduces a rough, lower octave.
        const block=M.sin(tau*fold);
        const glottis=phase<.55?M.sin(phase*5.712):phase<.76?-2.6*M.sin((phase-.55)*14.96):0;
        const tube=glottis*pulse*(.73+.36*block+rough*rasp)+.51*block+.083*M.sin(tau*phase*2);
        hiss+=.49*(n-hiss);
        const y=tube+hiss*(.44+rasp)*(.48+.35*block+.51*open);
        const voice=.143*tube+.94*chest.feed(y)+.79*mouth.feed(y)+.47*head.feed(y);
        drive+=.009*(weight-drive);
        // A cavernous, broken pressure wave with harmonics in phone speaker range.
        low+=.048*(n-low);grain+=.117*(n-grain);
        bed+=.024*(rand()-bed);roll+=drift/sr;
        undertow+=.02*(rumble-undertow);after+=.035*(gasp-after);
        const base=1.15*low+1.4*bed+.19*M.sin(tau*roll)+.12*M.sin(roll*12.67+bed*3);
        const rock=undertow*(base+.31*grain+.13*M.sin(roll*25.18+grain*2))+after*(.49*grain+.36*hiss);
        const sound=rock+drive*(voice*(summoning?.98:.86)+.22*block);
        compression+=.005*(M.abs(sound)-compression);
        const v=sound/(1+.52*M.abs(sound)+compression*.44);
        samples[h]=v*M.min(1,h/320,(size-1-h)/1900);
        peak=M.max(peak,M.abs(samples[h]));
      }
      cursor=limit;
      if(limit<size)return null;
      const level=(summoning?.265:.324)/peak;
      for(let h=0;h<size;h++)samples[h]*=level;
      return b;
    }
  }
  function stop(){
    const a=active;active=null;
    if(a)try{
      a.out.gain.setTargetAtTime(0,a.ac.currentTime,.013);
      a.node.stop(a.ac.currentTime+.091);
    }catch(_){}
  }
  function prepare(i=-1,warming=false){
    const k=w.Song?.rite?.();
    if(!k)return;
    if(!cached||cached.ac!==k.ac||cached.i!==i)cached={ac:k.ac,i,fill:render(k.ac,i)};
    const job=cached;
    function advance(){
      if(cached!==job||job.b)return;
      job.b=job.fill(2048);
      if(!job.b)w.requestAnimationFrame(advance);
      else job.fill=null;
    }
    if(!job.b){
      if(warming&&w.requestAnimationFrame){
        if(!job.started){job.started=true;w.requestAnimationFrame(advance)}
      }else{ job.b=job.fill(Infinity);job.fill=null; }
    }
    return k;
  }
  function say(i){
    try{
      const k=prepare(i);
      if(!k)return false;
      const {ac,scene,filter,gain}=k;
      if(active&&active.i===i&&ac.currentTime-active.t<.15)return false;
      stop();k.quiet?.();
      const t=ac.currentTime+.008;
      const out=gain(1,scene.out),node=ac.createBufferSource();
      const wall=filter('lowpass',i<0?1050:1630,.7,out);
      wall.frequency.setValueAtTime(i<0?1050:1630,t+(i<0?4.69:1.74));
      wall.frequency.exponentialRampToValueAtTime(225,t+(i<0?6.13:3.18));
      node.buffer=cached.b; node.connect(wall);
      node.onended=()=>{if(active?.node===node)active=null;out.disconnect?.()};
      node.start(t); node.stop(t+node.buffer.duration+.01);
      active={ac,node,out,t,i};
      return true;
    }catch(_){stop();return false}
  }
  w.Howls={
    warm(i=-1){try{prepare(i,true)}catch(_){}},
    call:()=>say(-1),
    scream:i=>say(M.max(0,M.min(4,i|0))),
    stop
  };
})(window);
;
/* Dust from the buried bell. A few turbulent albedo/opacity maps, cut kelp
   fragments and backlit grains are seeded once. No per-frame pixel work. */
window.HadalAsh = function HadalAsh(canvas){
 'use strict';
 const ctx=canvas.getContext('2d',{alpha:true}),{sin,cos,min,max,pow,sqrt,floor,PI}=Math;
 let seed=0x6d29b531, boundsW=0,boundsH=0, W=0,H=0,D=0, clean=true;
 function rng(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const sat=x=>min(1,max(0,x)), ease=x=>x*x*(3-2*x), step=(a,b,x)=>ease(sat((x-a)/(b-a)));
 function map(w,h,paint){
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  const g=c.getContext('2d'),im=g.createImageData(w,h),d=im.data;
  for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4)paint((x+.5)*2/w-1,(y+.5)*2/h-1,d,j);
  g.putImageData(im,0,0);return c;
 }
 const noiseTable=Float32Array.from({length:65536},()=>rng()-.5);
 function noise(x,y){
  let u=floor(x),v=floor(y),a=ease(x-u),b=ease(y-v);
  const l=u&255,r=(u+1)&255, m=(v&255)*256,n=((v+1)&255)*256;
  return (noiseTable[l+m]*(1-a)+noiseTable[r+m]*a)*(1-b)+(noiseTable[l+n]*(1-a)+noiseTable[r+n]*a)*b;
 }
 function plume(i){
  let z=67*i+12;
  return map(160,160,(u,v,d,k)=>{
   let x=u*3.1+z, y=v*3.1+z;
   const j=noise(x*.85,y*.85), l=noise(7+x*.85,16+y*.85);
   x+=1.47*l+.25*noise(2*x,2*y);y+=1.3*j+.23*noise(2*x+13,2*y);
   const a=noise(x,y),b=noise(2*x,2*y),c=noise(4*x,4*y),f=noise(8*x,8*y),e=noise(16*x,16*y);
   const grain=.9*a+.54*b+.27*c+.15*f+.10*e+.072*(rng()-.5);
   const thick=sat(.52+.92*grain),shape=step(0,.68,1-u*u-v*v+.26*j)*step(.99,.77,u*u+v*v);
   const edge=pow(sat(1-thick*.83),2)*(.92+.42*l+f*.28)+.045*e;
   const glow=i===0?1:i===1?.58:.2;
   d[k]=5+215*edge*glow;d[k+1]=8+141*edge*glow;d[k+2]=9+64*edge*glow;
   d[k+3]=shape*sat(thick*1.32-.11)*255;
  });
 }
 const clouds=[plume(0),plume(1),plume(2)];
 const flakes=Array.from({length:7},(_,i)=>map(96,46,(u,v,d,k)=>{
  const a=i*2.17, rag=noise(u*24+a,3*i+v*4),g=noise(u*6,24+i);
  const mid=.28*sin(a+u*3.6)+.13*cos(a-u*6.8);
  const w=(.28+.22*sin(u*3.8+a)+.17*g+.16*rag)*(.42+.58*sqrt(1-u*u));
  const t=(v-mid)/max(.03,w);
  const mask=step(1,.77,Math.abs(t))*step(1,.81,Math.abs(u)+.15*noise(14*v,a));
  if(mask<=.04)return;
  const vein=step(.12,0,Math.abs(v-mid)),rim=step(.62,.95,-t);
  const s=sin(4*u+a+1.8*t);
  const light=(i%3===0?.48:1)*(.09+.39*max(0,s)+.35*vein+.53*rim+.32*rag+.20*g+.13*(rng()-.5));
  d[k]=7+182*light;d[k+1]=7+134*light;d[k+2]=6+52*light;d[k+3]=255*mask;
 }));
 const glint=map(24,16,(u,v,d,k)=>{
  const q=u*u+v*v*1.35;
  d[k]=250;d[k+1]=171+38*step(.25,0,q);d[k+2]=78+56*step(.25,0,q);
  d[k+3]=255*step(.96,.4,q)*(.18/(.18+q))*(.85+.3*rng());
 });
 const banks=Array.from({length:24},(_,i)=>({angle:(i%8+rng()*.61)*PI/4,depth:floor(i/8),phase:rng()*PI*2,width:.61+.26*rng(),rate:.27+rng()*.21,im:clouds[(i+floor(i/8))%3]}));
 const chips=Array.from({length:228},(_,i)=>({
  a:rng()*2*PI,r:sqrt(rng()),z:rng(), phase:6.28*rng(),v:.53+rng()*.89,
  scale:i<80?.021+.104*pow(rng(),2):.004+.014*rng(),img:i<80?flakes[i%flakes.length]:glint
 }));
 function resize(){
  const w=canvas.clientWidth||window.innerWidth||1,h=canvas.clientHeight||window.innerHeight||1;
  if(w===boundsW&&h===boundsH)return;
  boundsW=w;boundsH=h;
  const s=min(1.13,900/max(w,h),sqrt(410000/(w*h)));
  canvas.width=W=max(1,Math.round(w*s));canvas.height=H=max(1,Math.round(h*s));
  D=sqrt(W*H);
 }
 function clear(){
  if(clean)return;
  ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.clearRect(0,0,W,H);clean=true;
 }
 function draw(t,hold,elapsed,reduced){
  const e=elapsed, charge=e<0?sat(hold):1;
  if(charge<=0||e>=4.3){clear();return;}
  resize();
  const up=step(0,1.22,e),breakage=step(.88,1.94,e),out=step(2.43,4.28,e);
  const opacity=(1-out)*step(0,.55,charge);
  const cover=step(1.32,1.93,e)*(1-step(2.38,3.60,e));
  const speed=reduced?.13:1;
  const age=max(0,e), spin=speed*(t*.54+up*.52+breakage*.68-out*.54);
  const flow=(.54*charge+.12*up+.34*breakage);
  const breath=t*speed, rise=age>0?1-Math.exp(-age*1.32):0;
  const tx=W*(.5+.026*sin(breath*.82)),ty=H*(.53+.032*sin(breath*1.23));
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,W,H);clean=false;
  ctx.fillStyle='#050809';ctx.globalAlpha=max(cover,.11*opacity*flow);ctx.fillRect(0,0,W,H);
  for(let layer=0;layer<3;layer++){
   for(let i=layer*8;i<layer*8+8;i++){
    const b=banks[i],ph=b.phase, theta=b.angle+spin*(.47+b.rate+layer*.14);
    const r=.61-flow*(.24+.065*layer)+.19*out+.073*sin(breath*.8+ph);
    const x=tx+cos(theta)*W*r;
    const y=ty+sin(theta)*H*r+H*(.12-.025*layer)*(1-flow);
    const a=theta+1.43+.34*sin(ph+.64*breath);
    const u=cos(a),v=sin(a),width=b.width*D*(.49+.72*flow);
    const height=width*(.52+.12*cos(ph+spin*.43));
    ctx.setTransform(u,v,-v,u,x,y);ctx.globalAlpha=opacity*flow*(.5+.20*cos(ph+spin*.35)+.23*breakage);
    ctx.drawImage(b.im,-width*.5,-height*.5,width,height);
   }
   for(let i=layer;i<chips.length;i+=3){
    const b=chips[i],ph=b.phase,grain=i>=80;
    const a=b.a+spin*(1.74-b.r*.73)*b.v+.21*sin(ph+breath*1.6);
    const strength=opacity*step(b.z*.62,.95,flow); if(strength<.035)continue;
    const r=.16+b.r*.58-.18*flow+out*.29+.036*sin(ph+breath*2.1);
    const x=tx+cos(a)*W*r;
    const y=ty+sin(a)*H*r+H*(.18*(1-charge)-.12*rise+.029*cos(ph+breath*2));
    if(x<-.08*D||y<-.08*D||x>W+.08*D||y>H+.08*D)continue;
    const tilt=grain?a+1.57:a+1.45+ph+spin*(b.v*2.8-2.6);
    const u=cos(tilt),v=sin(tilt),size=b.scale*D*(.65+.42*flow);
    const tall=size*(grain?.7:.50*cos(ph+spin*3.8));
    if(Math.abs(tall)<.52)continue;
    const flip=tall<0?-1:1;
    ctx.setTransform(u,v,-v*flip,u*flip,x,y);
    ctx.globalAlpha=strength*(grain?.58+.414*sin(ph+spin*2):.96);
    ctx.drawImage(b.img,-size*.5,-tall*.5*flip,size,tall*flip);
   }
  }
  ctx.globalAlpha=1;ctx.setTransform(1,0,0,1,0,0);
 }
 return {draw,clear};
};
;
/* The passage through the arches and the breaking of the inscription.
   All sound, including the moving water, uses the existing Song context. */
(function (w) {
  'use strict';
  let enabled = false, stage = '', tail = 0, shot = null, serial = 0;
  const voices = [73.416, 69.296, 55, 87.307, 48.999];
  const stages = ['approach','altar','hold','cancel','dust','break','appear','handoff','stop'];

  function silence(tau = .025) {
    if (shot) shot.g.gain.setTargetAtTime(0, shot.ac.currentTime, tau);
    shot = null;
  }
  function set(on) {
    ++serial;
    clearTimeout(tail);
    if (!on || stage === 'handoff') { silence(); w.Howls?.stop(); stage = ''; }
    try {
      enabled = !!w.Song?.enable(!!on);
    } catch (_) { enabled = false; }
    return enabled;
  }
  function handoff() {
    stage = 'handoff';
    const token = ++serial;
    const k = w.Song.rite?.();
    if (k) {
      k.quiet();
      k.master.gain.setTargetAtTime(0, k.ac.currentTime, .111);
    }
    // The delayed disable also suspends the parent's context. A reset or
    // another gesture always invalidates this timer before restarting audio.
    tail = setTimeout(() => {
      if (enabled && token === serial) set(false);
    }, k ? 700 : 520);
  }
  // Older builds still play the closest score accents without requesting
  // another Web Audio context or fetching any external audio.
  function fallback(name, i) {
    const notes = { approach:'bloom',altar:'contact',hold:'kelp',cancel:'wipe',
      dust:'wipe',break:'wrath',appear:'awaken' };
    if (name === 'appear') w.Song.set(i);
    w.Song.note(notes[name], name === 'hold' ? 2 : 1);
  }

  function score(k, name, i) {
    const { ac, scene, sing, bell, gain, filter, pan, env, sea } = k;
    k.quiet();
    // A finger lifting cancels the whole hold, including the tones that
    // have not sounded yet. Each source also has a finite stop time.
    silence(name === 'cancel' ? .012 : name === 'appear' ? .18 : .069);
    const out = gain(1, scene.out);
    shot = { ac, g: out };
    const t = ac.currentTime + .009, r = scene.root;
    function tone(d, contour, attack, decay, v, x=0, shape='sine') {
      sing(t+d, contour, attack, decay, v, x, shape, out);
    }
    function current(d, low, high, rise, decay, amp, side, speed=1) {
      const start = t+d;
      const glint = filter('bandpass',low,1.3,env(start,rise,decay,amp,side,out));
      glint.frequency.setValueAtTime(low,start);
      glint.frequency.exponentialRampToValueAtTime(high,start+rise+decay*.27);
      const n = ac.createBufferSource();
      n.buffer = sea; n.loop = true; n.playbackRate.value = speed;
      n.connect(glint); n.start(start, .4+3.7*Math.random());
      n.stop(start+rise+decay+.04);
    }
    function grit(d, level, x) {
      const f = 690+Math.random()*310;
      current(d,f,292,.006,.132,.149*level,x,1.6);
      tone(d,[f*.61,f*.47],.004,.093,.014*level,x);
    }

    switch (name) {
      case 'approach':
        w.Howls?.warm();
        // The first half travels in a wide circle, with the surfacing
        // harmonics of the arches following the turn. Then the spiral tightens.
        current(0,133,474,2.03,6.9,.41,-.14,.84);
        tone(0,[r*1.54,r*1.78,r*1.98,r*1.071],2.43,7.17,.041,0,'triangle');
        [0,2.21,4.47,6.37,7.9,8.99].forEach((d,j)=>{
          const x = [-.18,-.59,-.29,.25,.59,.24][j], f = r*[3,4,4.5,2.98,4,3][j];
          current(d,201,645,.53,1.91,.23,x,1.13);
          current(d+.59,716,169,.41,1.43,.20,-x,1.28);
          tone(d+.08,[f*.9,f,f*.991],.79,2.02,.021,x);
          tone(d+.38,[f*1.016,f*.966],.49,1.85,.012,-x);
        });
        current(5.13,172,593,3.78,2.16,.49,.11,1.32);
        tone(5.42,[r*.94,r*1.43,r*1.07,r*.74],3.42,3.08,.046,0,'triangle');
        tone(9.49,[r*2.03,r*1.997,r*1.98],.66,1.46,.026,-.17);
        break;
      case 'altar':
        current(0,326,137,.074,.72,.26,-.12);
        bell(t+.034, r*3, .034, -.2, 3.72, out);
        tone(.17,[r*1.98,r*2.013],.71,2.87,.021,.29);
        w.Howls?.warm();
        break;
      case 'hold':
        // The moan continues under the crumbling tablet. Keep its gain
        // independent of the short accents so a cancelled hold falls silent.
        current(0,145,597,2.56,.69,.31,.1,1.28);
        tone(0,[r*.97,r*1.1,r*1.24],2.24,1.23,.032);
        for (const x of [-1,1]) {
          const f = r*3;
          tone(.04,[f*(1+x*.053),f+x*4.4,f],2.37,.86,.015,x*.36);
        }
        [.18,.94,1.58,2.03,2.38,2.615].forEach((d,j)=>
          tone(d,[r*2.21,r*1.01],.021,.46,.021+.005*j,j%2?.2:-.2,'triangle'));
        w.Howls?.call();
        break;
      case 'cancel':
        w.Howls?.stop();
        current(0,513,170,.025,.35,.13,-.11);
        tone(.014,[r*2.73,r*1.78],.025,.31,.014,.13);
        break;
      case 'dust':
        current(0,1238,213,.15,.94,.39,-.28,1.75);
        current(.136,521,902,.23,.58,.21,.38,1.38);
        current(.51,133,367,1.36,.7,.46,.12,.89);
        for(let j=0;j<11;j++)grit(.026+j*.182+Math.random()*.065,.49+j*.05,(j-5)*.105);
        tone(.14,[r*3,r*2.92,r*2.93],.32,.93,.017,.11);
        break;
      case 'break':
        // First the stone, then its much larger reflection below the altar.
        current(0,893,137,.011,.83,.56,.04,1.52);
        tone(0,[240,107,57],.009,.76,.092,.09,'triangle');
        for (const [j,d] of [0,.04,.092,.185,.23,.37,.56].entries()) {
          grit(d,1.12-j*.072,j%2?.41:-.3);
        }
        bell(t+.059,r*2.018,.052,-.18,2.52,out);
        current(.31,136,325,.32,.87,.38,.31,.86);
        tone(.236,[r*1.1,r*.93,r*.77],.18,1.21,.063);
        for(const [j,d] of [.595,.77,1.01,1.26].entries()){
          const x=j%2?.48:-.55;
          current(d,480,142,.02,.62,.33-.041*j,x,.93);
          tone(d,[190-j*9,66,46],.017,.77,.047-.005*j,x,'triangle');
        }
        break;
      case 'appear': {
        const f = voices[i];
        current(.01,137,602,.31,1.85,.42,-.13,.89);
        tone(.05,[f*1.62,f*1.42,f],.23,2.39,.046,0,'triangle');
        if (i === 0) {
          bell(t+.16,f*2,.058,-.21,5.9,out);
          tone(.31,[f*2.018,f*2.01],.53,2.2,.024,.35);
        } else if (i === 1) {
          [0,.208,.64,.78].forEach((d,j)=>{
            const x = j<2?-.42:.42;
            current(d,656,174,.025,.45,.34,x);
            tone(d,[f*3.74,f*1.09],.039,.61,.039,x);
          });
        } else if (i === 2) {
          for (const h of [1,2,3]) {
            tone(h*.034,[1.45,2.34,2.21,1.36].map(v=>v*h*f),.66,2.51,.048/h,.1*h);
          }
        } else if (i === 3) {
          [2,3,4.5,6].forEach((v,j)=>tone(j*.133,[f*v*.949,f*v,f*v*.997],.48,2.3,.022,j*.28-.42));
        } else {
          bell(t+.015,f*8,.037,-.46,2.5,out);
          bell(t+.61,f*7.94,.057,.17,3.21,out);
        }
        break;
      }
    }
  }

  function cue(name, value) {
    if (name === 'stop') return set(false);
    if (!enabled || !w.Song || !stages.includes(name) || name === stage || stage === 'handoff') return;
    if (name === 'cancel' && stage !== 'hold') return;
    try {
      if (name === 'handoff') return handoff();
      const i = Math.max(0, Math.min(4, value|0));
      stage = name;
      if (!w.Song.rite) return fallback(name,i);
      const k = w.Song.rite();
      if (k) score(k,name,i);
    } catch (_) {
      silence();
    }
  }
  w.RiteAudio = { set, cue };
})(window);
