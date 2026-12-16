
(() => {
 'use strict';
 const T = window.THREE;
 const { PI, sin, cos, abs, min, max, sqrt, hypot, floor, round, atan2, pow } = Math;
 const TAU = PI * 2;
 const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
 const lerp = (a, b, t) => a + (b - a) * t;
 const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
 const fract = x => x - floor(x);
 const el = id => document.getElementById(id);

 let _seed = 109242026;
 function rand() { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; }
 const rnd = (a, b) => a + (b - a) * rand();

 // The four channels of the reef.
 const PSY_TIERS = [
  { label: 'Subtle', val: 0.45 },
  { label: 'Vivid', val: 1.30 },
  { label: 'Ultra-Trip', val: 2.25 },
  { label: 'Flux', val: 3.30 }
 ];
 const PIX_TIERS = [
  { label: '31%', scale: 0.31 },
  { label: '21%', scale: 0.21 },
  { label: '15%', scale: 0.15 },
  { label: '65%', scale: 0.095 },
  { label: '100%', scale: 0.39 }
 ];
 const GLITCH_TIERS = [
  { label: 'Faint', rgb: 0, scan: 0.08, shake: 0 },
  { label: 'CRT', rgb: 0.9, scan: 0.17, shake: 0.0025 },
  { label: 'Split', rgb: 2.8, scan: 0.27, shake: 0.0075 },
  { label: 'Rift', rgb: 5.5, scan: 0.38, shake: 0.017 }
 ];
 const GOTHIC_TIERS = [
  { label: 'Gloam', val: 0.70, fog: 0.0044, storm: 0.0 },
  { label: 'Surge', val: 1.20, fog: 0.0055, storm: 0.28 },
  { label: 'Maelstrom', val: 1.85, fog: 0.0068, storm: 0.75 },
  { label: 'LEVIATHAN', val: 2.70, fog: 0.0082, storm: 1.40 }
 ];
 const fx = { psyIdx: 1, pixIdx: 0, glitchIdx: 1, gothicIdx: 1, hardcore: false, mode: harbour.reduced ? 'steady' : 'tide'  };

 const uTime = { value: 0 };
 const uPsy = { value: 1.30 };
 const uGothic = { value: 1.20 };
 const uPhasePulse = { value: 0.0 };
 const uHazelEdge = { value: 0.0 };
 const uBeastBgCol = { value: new T.Color(0x050c1c) };
 const baseAbyssFogCol = new T.Color(0x030b1e);
 const hazelEdgeFogCol = new T.Color(0x5e4820);
 const baseHemiSkyCol = new T.Color(0x28e8ff);
 const hazelHemiSkyCol = new T.Color(0xc99f4a);
 const baseHemiGndCol = new T.Color(0x18062e);
 const hazelHemiGndCol = new T.Color(0x38260e);
 let ventFlash = 0.0, nextVentFlashAt = 4.2, shrineAwakened = 0.0;

 function computeHazelEdgeFactor(x, z) {
  const side = smoothstep(15.0, 40.0, abs(x));
  const south = smoothstep(55.0, 74.0, z);
  const ribbon=smoothstep(5,29,z-trenchRimZ(x));
  return max(side,south)*ribbon;

 }

 // ==================== RENDERER, SCENE, CAMERA & PROCEDURAL MULTI-STYLE TEXTURES ====================
 const canvas = el('abyssCanvas');
 let renderer;
 try {renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });}
 catch(e){harbour.fail();return;}
 renderer.setPixelRatio(1);
 renderer.shadowMap.enabled=false;
 renderer.shadowMap.type = T.BasicShadowMap;
 renderer.toneMapping = T.ACESFilmicToneMapping;
 renderer.toneMappingExposure = 0.96;
 if ('outputColorSpace' in renderer && T.SRGBColorSpace) renderer.outputColorSpace = T.SRGBColorSpace;
 else if ('outputEncoding' in renderer && T.sRGBEncoding) renderer.outputEncoding = T.sRGBEncoding;

 const scene = new T.Scene();
 scene.fog = new T.FogExp2(0x030b1e, 0.0055);
 const cam = new T.PerspectiveCamera(65, window.innerWidth / max(1, window.innerHeight), 0.15, 2200);
 cam.rotation.order = 'YXZ';

 // The undertow. The camera renders to one plate. Two smaller memories trade
 // places so the afterimage has inertia independent of the camera or fish.
 const vision=(()=>{
   const image=new T.WebGLRenderTarget(1,1,{magFilter:T.NearestFilter,minFilter:T.NearestFilter});
   image.texture.encoding=T.sRGBEncoding; image.texture.generateMipmaps=false;
   const memories=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter}));
   let mem=0,warm=false;
   const post=new T.Scene(), plateCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
   const uniforms={
     plate:{value:image.texture},echo:{value:null},grid:{value:new T.Vector2(1,1)},size:{value:new T.Vector2(1,1)},
     age:{value:0},prism:{value:0},rift:{value:0},bend:{value:0},memory:{value:0},
     midnight:{value:0},separation:{value:0},tide:{value:0},whirl:{value:0},passage:{value:0},charge:{value:0},shock:{value:0},beacon:{value:0},gate:{value:0}
   };
   const vertexShader=`varying vec2 p; void main(){p=uv; gl_Position=vec4(position.xy,0.,1.);}`;
   const project=new T.ShaderMaterial({uniforms,toneMapped:false,depthTest:false,depthWrite:false,vertexShader,
     fragmentShader:`
     uniform sampler2D plate,echo;
     uniform vec2 grid,size;
     uniform float age,prism,rift,bend,memory,midnight,separation,tide;
     uniform float whirl,passage,charge,shock,beacon,gate;
     varying vec2 p;
     float hash(float s){vec3 q=fract(vec3(s)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
     vec2 bounds(vec2 v){return 1.-abs(1.-mod(v,2.));}
     vec2 cell(vec2 v){return (floor(bounds(v)*grid)+.5)/grid;}
     mat2 twist(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
     vec3 dye(vec3 a,float phase){
       vec3 axis=normalize(vec3(1.));
       return a*cos(phase)+cross(axis,a)*sin(phase)+axis*dot(axis,a)*(1.-cos(phase));
     }
     float fognoise(vec2 p){
       vec2 node=floor(p);vec2 u=fract(p);u=u*u*(3.-2.*u);
       float a=dot(node,vec2(1.,113.));
       return mix(mix(hash(a),hash(a+1.),u.x),mix(hash(a+113.),hash(a+114.),u.x),u.y);
     }
     void main(){
       float t=age;
       vec2 ratio=vec2(size.x/size.y,1.);
       vec2 r=(p-.5)*ratio;
       float d=length(r);
       // Rhythms of cold and brackish water refract differently.
       vec2 drift=vec2(.053*t,.025*t);
       vec2 pool=p*ratio*3.7;
       float n=fognoise(pool+drift);
       float n2=fognoise(pool*2.62-drift*1.83+n*1.75);
       float mist=.47*n+.32*n2+.21*fognoise(pool*7.8+n2*2.+.47*drift);
       float path=atan(r.y,r.x+.00001)+d*10.-passage*10.;
       float teeth=sin(path*5.+.87*sin(path*2.));
       float caul=sin(path*3.+n2*3.)*.5+.5;
       float ring=fract(1.72/(d+.28)+passage*3.);
       float flank=smoothstep(.036,.44,d);
       float torque=whirl*(.215+flank*2.37-.4*sin(passage*5.)+caul*.46);
       r=twist(torque+.18*charge*flank)*r;
       r*=1.-whirl*(.27+.075*teeth+.11*ring)-.064*shock;
       r+=vec2(mist-.5,n2-.5)*(.018+.015*flank+.047*whirl+.024*charge);

       // Refraction contracts at the centre and turns in the other direction at the glass.
       float lens=sin(d*9.-t*1.57+tide)*.32+sin(t*.86+d*2.)*.31;
       vec2 s=(twist(bend*(lens*.42+.29*sin(t*.76)))*r)*(1.-bend*(.13+.084*cos(11.*d-t*1.92)));
       vec2 v=s/ratio+.5;
       // Glass squeezed under pressure, with a slow echo in the outer lens.
       float glass=sin(d*29.-.7*t+n*3.4);
       v+=r*(.028*glass+.034*flank+.027*sin(d*42.-t*1.83)*charge)/ratio;
       v.y+=shock*.04*sin(32.*v.y+9.*n2);

       v+=vec2(.018*sin(13.*p.y-t*2.1+cos(t*.9)),.011*cos(10.*p.x+t*1.87))*bend;
       float scan=floor(p.y*grid.y);
       float line=hash(scan+floor(t*7.)*43.);
       float bank=floor(p.y*17.+t*.54);
       float code=hash(bank+floor(t*4.5)*57.);
       float tear=smoothstep(.3,.99,code);
       float pass=abs(fract(p.y+t*.176+sin(t*.97)*.12)-.5);
       float pulse=exp(-pass*42.);
       float offset=(line-.5)*.014+tear*(code-.66)*.23+pulse*.062*cos(3.*t);
       v.x+=offset*rift;
       v.y+=floor((line-.5)*2.25)*rift*pulse*.035;
       float shift=separation/size.x + rift*(.0026+tear*.014+.017*pulse);
       vec2 sep=vec2(shift,shift*.34*sin(t*2.33))*vec2(1.,ratio.x);
       vec3 c=texture2D(plate,cell(v)).rgb;
       c.r=texture2D(plate,cell(v+sep)).r;
       c.b=texture2D(plate,cell(v-sep*.88)).b;
       vec2 rc=(v-.5);
       vec2 spread=vec2(.0037,.0051)/ratio+vec2(.001);
       vec2 ray=rc*(.038+whirl*.12+charge*.035);
       vec3 haze=(texture2D(plate,bounds(v+spread+ray)).rgb+
                  texture2D(plate,bounds(v-spread-ray)).rgb+
                  texture2D(plate,bounds(v+vec2(-1.,1.)*spread*2.)).rgb+
                  texture2D(plate,bounds(v+vec2(1.,-1.)*spread*2.)).rgb)*.25;
       vec3 mirrored=texture2D(plate,bounds(.5+twist(-torque*.86+.055)*(vec2(-r.x,r.y)*.98)/ratio)).rgb;
       c=mix(c,haze,.29+.18*flank);
       c=mix(c,mirrored,.075+whirl*.245+.12*charge);
       float phase=prism*(1.39*sin(t*.63+1.5*d)+.7*cos(d*12.-t*1.34)+.41*sin(8.*p.y+1.6*t));
       c=dye(c,phase+.22+whirl*(passage*6.28+.94*teeth));
       float l=clamp(dot(max(vec3(0.),c),vec3(.24,.55,.21)),0.,1.);
       float fire=smoothstep(.35,.9,l);
       float staining=.34+.26*min(prism,1.)+.38*whirl;
       vec3 ink=mix(vec3(.007,.014,.021),vec3(.09,.29,.31),smoothstep(.0,.43,l));
       ink=mix(ink,vec3(.70,.72,.57),fire);
       vec3 glaze=clamp(c,0.,1.)*vec3(.74,.89,.85);
       c=mix(ink,glaze,staining);
       c+=haze*.11+vec3(.012,.027,.035);
       vec3 cloud=mix(vec3(.013,.034,.058),vec3(.104,.218,.191),mist);
       c=mix(c,cloud,clamp(.12+.44*smoothstep(.24,.8,mist)+flank*.11-charge*.11,0.,.74));
       vec3 moss=mix(vec3(.14,.096,.028),vec3(.014,.22,.202),n2);
       c+=moss*.76*smoothstep(.35,.73,mist)*(.48+.52*glass);
       // The arms narrow and open in the direction of travel.
       vec3 nacre=.47+.49*cos(vec3(.24,2.40,4.56)+path*2.+6.28*ring+2.98*passage);
       c+=whirl*nacre*(.034+.24*pow(caul,4.)+.24*pow(ring,7.))*(.16+.84*flank);
       float pulseRing=exp(-abs(d-(.31-.275*charge))*(70.+25.*n2));
       float hot=beacon*exp(-d*16.)+charge*exp(-d*6.);
       c+=vec3(.34,.24,.116)*hot+charge*(pulseRing*vec3(.57,.62,.45)+moss*mist);
       c+=vec3(.015,.024,.031)*midnight*(1.-smoothstep(.0,.26,l));
       float grain=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))+floor(t*9.)*.056));
       float hatch=step(.81,fract((p.x+p.y*1.64)*size.y*.23+n*.94));
       c=c*(1.-hatch*.085)+.035*(grain-.5)+.031*rift*(line-.5);
       c*=1.-.29*smoothstep(.24,.74,d);

       vec2 ghost=.5+(twist(.012*sin(t*1.12)*tide)*r)*(1.-.019*tide)/ratio;
       ghost.x+=.005*sin(t*1.54+p.y*4.)*tide;
       vec3 h=texture2D(echo,bounds(ghost)).rgb;
       c=mix(c,h,memory);
       gl_FragColor=vec4(clamp(c,0.,1.),1.);
     }`});
   const transfer=new T.ShaderMaterial({uniforms:{film:{value:null}},depthTest:false,depthWrite:false,toneMapped:false,vertexShader,
    fragmentShader:'varying vec2 p;uniform sampler2D film;void main(){gl_FragColor=texture2D(film,p);}'});
   const quad=new T.Mesh(new T.PlaneGeometry(2,2),project);quad.frustumCulled=false;post.add(quad);
   const signals={roll:0,zoom:0,shake:0,storm:0,ink:0,fog:.006,scale:1,stage:'Clear',glitch:0,psy:0};
   // Asymmetric envelopes overlay long colour tides with abrupt losses of resolution.
   // A pulse at the shrine or the impact of a tentacle can break the cycle early.
   let origin=0, shown='', lastUpdate=-1;
   const swell=(v,a,b,c,d)=>smoothstep(a,b,v)*(1-smoothstep(c,d,v));
   function sample(t,dt){
     const a=t-origin, g=uniforms;
     const steady=fx.mode==='steady',auto=fx.mode==='tide',hard=fx.hardcore;
     const danger=1-smoothstep(-24,14,pz-trenchRimZ(px));
     const sprout=computeHazelEdgeFactor(px,pz);
     const beat=beastState.slapImpactFlash;
     const event=max(beat,shrineAwakened*.85,uPhasePulse.value);
     const tempo=auto?(hard?1.28:1):0;
     const section=(a*tempo+1.3*sin(a*tempo*.385))%42;
     const coarse=max(swell(section,2.5,5.2,7.6,10.8),swell(section,19,19.8,21.4,22.4),swell(section,27,32,35,40.2));
     const trip=max(swell(section,6.8,10.5,15.1,20.2),swell(section,23.4,29,36,39.3));
     const wreck=max(swell(section,4.4,6.1,7.15,8.2),swell(section,15.9,18.8,20.3,23.9),swell(section,30,32.3,34.5,36.5));
     const howl=swell(section,26,31.5,34.4,39.6);
     const surge=auto?smoothstep(.55,.96,.5+.26*sin(1.051*a-1)+.24*cos(1.93*a+1.4)):0;
     let psy=PSY_TIERS[fx.psyIdx].val, scale=PIX_TIERS[fx.pixIdx].scale;
     let rift=GLITCH_TIERS[fx.glitchIdx].rgb/5.5, intensity=GOTHIC_TIERS[fx.gothicIdx].val;
     let stage='Manual',memory=0;
     if(steady){psy=.22;scale=1;intensity=.7;rift=0;stage='Steady';}
     else if(auto){
       const stress=clamp(.58*danger+.84*surge+event+.54*howl,0,1);
       psy=.46+trip*2.12+stress*.55+sprout*trip*.44+hard*.64;
       scale=.92/(1+coarse*5.1+howl*2.7+max(event,surge)*3+danger*1.12+hard*1.8);
       rift=.026+.77*wreck+.35*stress+event*.6+.13*sprout*trip+hard*.21;
       intensity=.85+trip*.85+stress*.79+howl*.42+hard*.43;
       stage=beat>.1?'Impact':event>.35?'Resonance':howl>.47?'Hadal overload':wreck>.35?'Signal loss':trip>.34?'Prism tide':coarse>.28?'Pixel drift':danger>.52?'Cold current':'Slack water';
       memory=clamp(.04+trip*.48+howl*.17+stress*.18+danger*.32+hard*.13,0,.86);
     }
     const {whirl,pressure,shock,light,passage,shrine}=rite.veil;
     g.whirl.value=whirl;g.passage.value=passage;g.charge.value=pressure;
     g.shock.value=steady?0:shock;g.beacon.value=light;g.gate.value=shrine;
     // Even reduced-motion play retains refraction, a damaged raster and the ink wash.
     scale=clamp(min(scale,steady?.291:auto?.36-.055*sprout:.395)/(1+.56*whirl+.33*pressure+.4*shock),.086,.398);
     if(auto&&!hard&&shrine>.94)scale=max(.175,scale);
     rift=steady?.062:clamp(.09+.77*rift+whirl*.19+.06*pressure+shock*.27,.13,1.34);
     const tour=(rite.veil.tour||0)*(hard?.54:1);
     if(tour>0){
       scale=lerp(scale,.354,tour*.89);
       memory*=1-tour*.71;
       rift*=1-tour*.58;
     }
     const k=clamp(psy/3.3,0,1.3);

     let bend=steady?.096:.089+(auto?(.015+trip*.55+howl*.31+danger*.18+event*.31+hard*.22):pow(k,2)*.82);
     bend*=1.-tour*.66;
     const m=steady?0:auto?memory:.43*k;
     g.age.value=steady?2.32:t;g.tide.value=bend+.65*danger;
     g.memory.value=warm&&!steady?pow(min(.78,.155+.72*m+.25*whirl),clamp(dt*32,.36,2.4)):0;
     g.bend.value=bend;g.midnight.value=danger;
     g.rift.value=steady?.065:clamp(rift,0,1.48);
     g.prism.value=steady?.23:.26+(auto?trip*.86+howl*.34+event*.38+hard*.17:pow(k,2)*.78);
     g.separation.value=rift*(auto?3.4:5.5);
     const blocks=max(1,1/scale);
     g.grid.value.set(min(image.width,max(40,round(window.innerWidth/blocks))),min(image.height,max(36,round(window.innerHeight/blocks))));
     uPsy.value=psy;uGothic.value=intensity;
     signals.roll=steady?0:bend*(.152*sin(t*1.13)+.084*cos(t*.74));
     signals.zoom=steady?0:sin(t*.96)*2.3*psy+bend*10*sin(t*1.74);
     signals.shake=steady?0:.010*rift;
     signals.fog=.0078+.002*intensity;
     signals.storm=steady?0:max(0,intensity-.82)*.52;
     signals.glitch=rift;signals.psy=psy;signals.scale=scale;signals.stage=stage;
     if(shown!==stage||t-lastUpdate>.19){
       lastUpdate=t;shown=stage;
       el('abyssVignette').style.setProperty('--scan-op',String(min(.34,.04+rift*.25)));
       el('currentTag').textContent=stage+'  ·  '+round(scale*100)+'%';
     }
   }
   return {
     signals,sample,
     clear(){warm=false;origin=clockSec;shown='';},
     resize(w,h){
       image.setSize(w,h);for(const m of memories)m.setSize(w,h);
       uniforms.size.value.set(w,h);warm=false;
     },
     draw(){

       const next=1-mem;
       renderer.setRenderTarget(image);renderer.render(scene,cam);
       uniforms.echo.value=memories[mem].texture;quad.material=project;
       renderer.setRenderTarget(memories[next]);renderer.render(post,plateCam);
       renderer.setRenderTarget(null);transfer.uniforms.film.value=memories[next].texture;quad.material=transfer;
       renderer.render(post,plateCam);mem=next;warm=true;
     }
   };
 })();

 function syncViewport() {
  const w = max(1, window.innerWidth), h = max(1, window.innerHeight);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  const sc=min(1,Math.sqrt(678000/(w*h)),1320/max(w,h));
  const wide=max(1,round(w*sc)),tall=max(1,round(h*sc));
  renderer.setSize(wide,tall,false);
  vision.resize(wide,tall);

 }
 syncViewport();
 addEventListener('resize', syncViewport);

 const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
 function makeDitherTex(w, h, rx, ry, drawFn, clampWrap = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  drawFn(g, w, h);
  const img = g.getImageData(0, 0, w, h), d = img.data, step = 255 / 15;
  for (let y = 0; y < h; y++) {
   for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (d[i + 3] < 24) { d[i + 3] = 0; continue; }
    const b = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * (step * 0.9);
    d[i] = clamp(round((d[i] + b) / step) * step, 0, 255);
    d[i + 1] = clamp(round((d[i + 1] + b) / step) * step, 0, 255);
    d[i + 2] = clamp(round((d[i + 2] + b) / step) * step, 0, 255);
    d[i + 3] = 255;
   }
  }
  g.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = clampWrap ? T.ClampToEdgeWrapping : T.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.magFilter = T.NearestFilter;
  tex.minFilter = T.NearestFilter;
  tex.generateMipmaps = false;
  if ('colorSpace' in tex && T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
  else if ('encoding' in tex && T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
 }

 // 1. Sunken Barnacle- & Biolum-Veined Cyclopean Stone Masonry Texture
 const sunkenStoneTex = makeDitherTex(96, 96, 3, 3, (g, w, h) => {
  g.fillStyle = '#091326'; g.fillRect(0, 0, w, h);
  const cols = ['#162642', '#1d3152', '#132238', '#22385c', '#1a2a47', '#24224a'];
  let y = 0, row = 0;
  while (y < h) {
   const rh = 12 + (row * 5) % 8;
   let x = -((row * 13) % 18);
   while (x < w) {
    const bw = 16 + ((x * 7 + row * 11) & 15);
    g.fillStyle = cols[(row * 3 + x) % cols.length];
    g.fillRect(x + 1, y + 1, bw - 2, rh - 2);
    if (((row + x) & 7) === 0) {
     g.fillStyle = (row & 1) ? '#00e6cc' : '#d426ff';
     g.fillRect(x + 2, y + rh - 3, max(3, bw * 0.45), 2);
    }
    x += bw;
   }
   y += rh; row++;
  }
 });

 // 2. Mosaic Seafloor Flagstone Texture
 const mosaicRoadTex = makeDitherTex(96, 96, 4, 18, (g, w, h) => {
  g.fillStyle = '#0d1a30'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 12) {
   for (let x = 0; x < w; x += 12) {
    g.fillStyle = ((x + y) % 24 === 0) ? '#1f365c' : '#162744';
    g.fillRect(x + 1, y + 1, 10, 10);
    if (((x * 3 + y * 5) % 36) === 0) {
     g.fillStyle = '#18f0d8'; g.fillRect(x + 4, y + 4, 4, 4);
    }
   }
  }
 });

 // 3. Stained-Glass Cathedral Rose-Mosaic Texture (Art Style C Coral & Sea-Turtle Carapaces!)
 const stainedGlassTex = makeDitherTex(64, 64, 2, 2, (g, w, h) => {
  g.fillStyle = '#070812'; g.fillRect(0, 0, w, h);
  const panes = ['#ff1ead', '#00ffe5', '#ffb81c', '#9b2eff', '#4aff38', '#ff4757', '#00a8ff'];
  for (let py0 = 0; py0 < h; py0 += 8) {
   for (let px0 = 0; px0 < w; px0 += 8) {
    const jx = ((py0 * 3) % 4) - 2;
    g.fillStyle = panes[((px0 / 8) * 3 + (py0 / 8) * 5) % panes.length];
    g.fillRect(px0 + 1 + jx * 0.3, py0 + 1, 6, 6);
   }
  }
 });

 // 4. Retro 16-Bit Pixel-Art Gorgonian Lace Sea-Fan Sprite Texture (Art Style B!)
 const pixelFanSpriteTex = makeDitherTex(32, 32, 1, 1, (g) => {
  g.clearRect(0, 0, 32, 32);
  const branch = (x0, y0, dx, dy, len, colStr) => {
   g.fillStyle = colStr;
   for (let s = 0; s < len; s++) {
    const px0 = round(x0 + dx * s), py0 = round(y0 + dy * s);
    if (px0 >= 1 && px0 < 31 && py0 >= 1 && py0 < 31) g.fillRect(px0, py0, 2, 2);
   }
  };
  branch(15, 30, 0, -1, 18, '#ff26b8');
  branch(15, 22, -0.8, -0.8, 12, '#ff62d8');
  branch(15, 22, 0.8, -0.8, 12, '#ff62d8');
  branch(15, 15, -0.9, -0.6, 11, '#00ffe5');
  branch(15, 15, 0.9, -0.6, 11, '#00ffe5');
  branch(10, 16, -0.5, -0.9, 10, '#ffe63b');
  branch(20, 16, 0.5, -0.9, 10, '#ffe63b');
  for (let i = 0; i < 22; i++) {
   g.fillStyle = (i & 1) ? '#00ffe5' : '#fff37a';
   g.fillRect(4 + (i * 11) % 24, 3 + (i * 7) % 20, 2, 2);
  }
 }, true);

 // 5. Retro 16-Bit Pixel-Art Glowing Seahorse / Sea-Dragon Sprite Texture (Art Style B Sea-Life!)
 const pixelSeahorseTex = makeDitherTex(32, 32, 1, 1, (g) => {
  g.clearRect(0, 0, 32, 32);
  const rows = [
   "............11111...............",
   "..........112222211.............",
   ".........12223322221111.........",
   ".........122332222222221........",
   "..........112222111111..........",
   "...........12221................",
   "..........12232211..............",
   ".........1223332231.............",
   "........122332332331............",
   "........12233333211.............",
   "........1223323321..............",
   ".........12233321...............",
   "..........122321................",
   "...........12221................",
   "............1221..111...........",
   "............1221.12221..........",
   ".............122121.121.........",
   "..............12221111..........",
   "...............1111............."
  ];
  const pal = { '1': '#09152b', '2': '#ff9e1c', '3': '#00ffe5' };
  for (let y = 0; y < rows.length; y++) {
   const r = rows[y];
   for (let x = 0; x < r.length; x++) {
    const ch = r[x];
    if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y + 6, 1, 1); }
   }
  }
 }, true);

 // 6. Spotted Woodcut / Polka-Dot Pattern Texture (Art Style A & F Nudibranchs, Rays & Mushrooms!)
 const polkaWoodcutTex = makeDitherTex(64, 64, 2, 2, (g, w, h) => {
  g.fillStyle = '#22093b'; g.fillRect(0, 0, w, h);
  const dots = ['#00ffe5', '#ff2ad4', '#ffe63b', '#7dff2b'];
  for (let i = 0; i < 20; i++) {
   g.fillStyle = dots[i % dots.length];
   g.beginPath(); g.arc(6 + (i * 17) % 52, 6 + (i * 29) % 52, 4 + (i % 4), 0, TAU); g.fill();
  }
 });

 // 7. Ribbed Leathery Brown Macrocystis Kelp & Sargassum Blade Texture
 const brownKelpBladeTex = makeDitherTex(64, 128, 1, 2, (g, w, h) => {
  g.fillStyle = '#3b250c'; g.fillRect(0, 0, w, h);
  const tones = ['#291807', '#4a2f10', '#5c3c14', '#6e4919', '#7d5620'];
  for (let y = 0; y < h; y += 4) {
   g.fillStyle = tones[(y >> 2) % tones.length];
   g.fillRect(0, y, w, 3);
   // Diagonal corrugated kelp frond ribs
   g.fillStyle = ((y >> 2) & 1) ? '#78521d' : '#241405';
   for (let x = 2; x < w - 2; x += 8) {
    g.fillRect(x, y + ((x >> 3) & 1) * 2, 5, 2);
   }
  }
  // Central dark umber stipe midrib + golden-hazel pneumatocyst bladders
  g.fillStyle = '#1f1104'; g.fillRect(28, 0, 8, h);
  g.fillStyle = '#8f6524'; g.fillRect(2, 0, 4, h); g.fillRect(w - 6, 0, 4, h);
  for (let b = 10; b < h; b += 22) {
   g.fillStyle = '#855c1f';
   g.beginPath(); g.arc(24, b, 5, 0, TAU); g.fill();
   g.beginPath(); g.arc(40, b + 11, 5, 0, TAU); g.fill();
   g.fillStyle = '#b58638';
   g.fillRect(22, b - 2, 2, 2); g.fillRect(38, b + 9, 2, 2);
  }
 });

 // Three translucent stipes share the old amber palette. Empty water between
 // individual blades lets the next stand of kelp show through at every depth.
 function cutFronds(seed,pairs){
  const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const t=makeDitherTex(256,1024,1,1,(g,w,h)=>{
   const spine=s=>128+9*sin(15*s)+5*sin(24*s+1);
   const path=(nodes,color,width)=>{
     g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';g.lineCap='round';
     g.beginPath();nodes.forEach(([x,y],k)=>k?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
   };
   const axis=Array.from({length:121},(_,i)=>[spine(i/120),h*(1-i/120)]);
   path(axis,'#241604',10);path(axis,'#91632e',6.8);path(axis.map(([x,y])=>[x-2,y]),'#d89b48',1.4);
   for(let j=0;j<pairs*2;j++){
     const s=(j+.35+r()*.6)/(pairs*2+1);
     const sign=j%2?-1:1,x=spine(s),y=h*(1-s);
     const length=(.57+r()*.43)*(1-.6*smoothstep(.85,1,s));
     const dx=sign*min(113,106*length*(1+.13*sin(j))),dy=min(y-2,(74+89*r())*length);
     const belly=(8+r()*11)*(1-.34*s),freq=5+r()*5,phase=TAU*r();
     const line=[],one=[],two=[];
     for(let i=0;i<=30;i++){
       const v=i/30;
       const m=sin(v*PI);
       const mx=x+dx*pow(v,.88)+m*(9*sin(freq*v+phase)+5*sin(v*24+phase));
       const my=y-dy*v+.1*dy*m*cos(freq*v+phase);
       const thick=belly*pow(max(0,m),.61)*(.87+.17*sin(v*42+phase)+.18*r());
       line.push([mx,my]);one.push([mx+sign*thick,my+thick*.32]);two.push([mx-sign*thick,my-thick*.33]);
     }
     const paint=g.createLinearGradient(x,y,x+dx,y-dy);
     paint.addColorStop(0,'#321f08');paint.addColorStop(.54,r()>.52?'#815226':'#75602c');paint.addColorStop(1,r()>.56?'#bd8a3c':'#6a5928');
     g.fillStyle=paint;g.beginPath();[...one,...two.slice().reverse()].forEach(([x0,y0],i)=>i?g.lineTo(x0,y0):g.moveTo(x0,y0));g.fill();
     path(one,'#b28c43',1.3);path(two,'#35250e',1.9);path(line,'#c48f3e',1.35);
     for(let m=3;m<24;m+=3)path([two[m+2],line[m],one[m+2]],'#3b250d80',1);
     if(r()<.79){let cx=x+sign*9;g.fillStyle='#a4742e';g.beginPath();g.ellipse(cx,y-8,5.8,10.2,sign*.5,0,TAU);g.fill();path([[cx-1,y-10],[cx+1,y-13]],'#f0c76f',2);}
   }
  },true);
  t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;return t;
 }
 const longWrack=cutFronds(926677,24),shortWrack=cutFronds(657007,12);

 // 8. Impenetrable Tangled Brown Seaweed & Hazel-Murk Curtain Texture (Ragged Kelp Canopy Crown + Opaque Thicket Body!)
 const thickSeaweedWallTex = makeDitherTex(128, 128, 3, 1, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  // Solid murky hazel-umber underlayer across lower 86% so no clear background peeks through!
  const bgGr = g.createLinearGradient(0, 14, 0, h);
  bgGr.addColorStop(0.0, 'rgba(66, 48, 19, 0.96)');
  bgGr.addColorStop(0.45, 'rgba(52, 36, 13, 1.0)');
  bgGr.addColorStop(1.0, 'rgba(34, 22, 8, 1.0)');
  g.fillStyle = bgGr;
  g.fillRect(0, 18, w, h - 18);

  // 34 Overlapping Jagged Brown Kelp Columns, Broad Fronds & Sargassum Clusters reaching up into ragged crown tips
  const kelpCols = ['#261606', '#38230b', '#4d3110', '#5e3e15', '#704b1a', '#855c22', '#423012'];
  for (let k = 0; k < 34; k++) {
   const kx = (k * 19) % w;
   const topY = 2 + (k * 11) % 20;
   const kw = 6 + (k * 7) % 8;
   g.fillStyle = kelpCols[k % kelpCols.length];
   for (let y = topY; y < h; y += 3) {
    const sway = Math.round(Math.sin(y * 0.09 + k * 0.8) * 4.5);
    const curW = y < topY + 12 ? Math.max(2, Math.round(kw * ((y - topY + 2) / 14))) : kw;
    const drawX = ((kx + sway) % w + w) % w;
    g.fillRect(drawX, y, curW, 4);
    if (drawX + curW > w) g.fillRect(0, y, (drawX + curW) - w, 4);
    // Broad side kelp blades branching off stipe
    if (((y + k * 5) % 9) < 3 && y > 10) {
     g.fillStyle = kelpCols[(k + 2) % kelpCols.length];
     const bladeW = 9 + (k % 7);
     const bx = ((drawX - 4) % w + w) % w;
     g.fillRect(bx, y, bladeW, 3);
    }
   }
  }
 });
 thickSeaweedWallTex.wrapS = T.RepeatWrapping;
 thickSeaweedWallTex.wrapT = T.ClampToEdgeWrapping;

 // 9. Retro 16-Bit Pixel-Art Brown Bladder-Wrack & Coral-Polyp Hybrid Seaweed Sprite (Bridges Pixel Reef Art -> Brown Kelp!)
 const pixelBrownWrackTex = makeDitherTex(32, 32, 1, 1, (g) => {
  g.clearRect(0, 0, 32, 32);
  const stem = (x0, y0, dx, dy, len, colStr) => {
   g.fillStyle = colStr;
   for (let s = 0; s < len; s++) {
    const px0 = round(x0 + dx * s), py0 = round(y0 + dy * s);
    if (px0 >= 1 && px0 < 31 && py0 >= 1 && py0 < 31) g.fillRect(px0, py0, 2, 2);
   }
  };
  stem(15, 31, 0, -1, 24, '#36210a');
  stem(15, 24, -0.75, -0.8, 13, '#543512');
  stem(15, 24, 0.75, -0.8, 13, '#543512');
  stem(15, 17, -0.85, -0.65, 12, '#734b1a');
  stem(15, 17, 0.85, -0.65, 12, '#734b1a');
  stem(11, 16, -0.45, -0.9, 10, '#8c5e22');
  stem(19, 16, 0.45, -0.9, 10, '#8c5e22');
  // Pixelated golden-hazel bladders + muted rose/teal symbiotic reef buds
  for (let i = 0; i < 18; i++) {
   g.fillStyle = (i % 5 === 0) ? '#c97a63' : ((i % 4 === 0) ? '#5ca894' : '#b88535');
   g.fillRect(4 + (i * 11) % 23, 3 + (i * 7) % 22, 2, 2);
  }
 }, true);

 // 10. Tortoiseshell-Amber & Sepia Stained-Glass Kelp Mosaic Texture (Bridges Stained-Glass Corals -> Brown Seaweed!)
 const amberKelpGlassTex = makeDitherTex(64, 64, 2, 2, (g, w, h) => {
  g.fillStyle = '#120b04'; g.fillRect(0, 0, w, h);
  const panes = ['#523412', '#754e1b', '#966827', '#423314', '#8a4f2a', '#634819', '#a67b33'];
  for (let py0 = 0; py0 < h; py0 += 8) {
   for (let px0 = 0; px0 < w; px0 += 8) {
    g.fillStyle = panes[((px0 / 8) * 3 + (py0 / 8) * 5) % panes.length];
    g.fillRect(px0 + 1, py0 + 1, 6, 6);
   }
  }
 });

 // 11. Sepia & Ochre Woodcut Polka Texture (Bridges Polka-Woodcut Reef Mushrooms -> Brown Kelp Forest!)
 const sepiaWoodcutTex = makeDitherTex(64, 64, 2, 2, (g, w, h) => {
  g.fillStyle = '#291908'; g.fillRect(0, 0, w, h);
  const dots = ['#8c6223', '#b58438', '#634618', '#b06a49'];
  for (let i = 0; i < 20; i++) {
   g.fillStyle = dots[i % dots.length];
   g.beginPath(); g.arc(6 + (i * 17) % 52, 6 + (i * 29) % 52, 4 + (i % 4), 0, TAU); g.fill();
  }
 });

 // ==================== LIGHTING: HADAL CAUSTIC SUN-RAYS, TRENCH MAGMA GLOW & SHRINE BEACONS ====================
 const hemiLight = new T.HemisphereLight(0x28e8ff, 0x18062e, 0.76);
 const dirLight = new T.DirectionalLight(0x4cf5ff, 1.48);
 dirLight.position.set(28, 115, 22);
 dirLight.castShadow = true;
 dirLight.shadow.mapSize.set(768,768);
 dirLight.shadow.camera.near = 5;
 dirLight.shadow.camera.far = 260;
 dirLight.shadow.camera.left = -85;
 dirLight.shadow.camera.right = 85;
 dirLight.shadow.camera.top = 95;
 dirLight.shadow.camera.bottom = -95;
 scene.add(hemiLight, dirLight, dirLight.target);

 const trenchUpLight = new T.DirectionalLight(0xd91eff, 0.85);
 trenchUpLight.position.set(0, -120, -145);
 scene.add(trenchUpLight);

 const shrineBeaconLight = new T.PointLight(0xff1ead, 4.4, 52, 1.8);
 shrineBeaconLight.position.set(0, 19.5, -54.0);
 scene.add(shrineBeaconLight);

 const arrivalLight = new T.PointLight(0x00ffe1, 3.6, 34, 1.8);
 arrivalLight.position.set(0, 4.0, 65.5);
 scene.add(arrivalLight);

 // ==================== OVERHEAD PSYCHEDELIC HADAL WATER-COLUMN & CAUSTIC NEBULA DOME ====================
 const waterDome = new T.Mesh(
  new T.SphereGeometry(1150, 22, 16),
  new T.ShaderMaterial({
   side: T.BackSide,
   depthWrite: false,
   fog: false,
   uniforms: { uTime, uPsy, uGothic, uPhase: uPhasePulse, uHazelEdge },
   vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
   fragmentShader: `
    uniform float uTime, uPsy, uGothic, uPhase, uHazelEdge;
    varying vec3 vDir;
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vCaustic(vec2 p, float t){
     vec2 i = p; float c = 0.0;
     for (int n = 0; n < 3; n++) {
      float fn = float(n + 1);
      i = p + vec2(cos(t * 0.55 * fn - i.x * 1.9) + sin(t * 0.65 * fn + i.y * 2.1),
                   sin(t * 0.50 * fn - i.y * 2.0) + cos(t * 0.72 * fn + i.x * 1.8)) * (0.45 * uPsy);
      c += 1.0 / max(0.20, length(vec2(sin(i.x * 2.8 + t), cos(i.y * 2.8 - t))));
     }
     return clamp(pow(c * 0.115, 2.3), 0.0, 1.2);
    }
    vec3 pal(float t){
     return 0.52 + 0.48 * cos(6.28318 * (t + vec3(0.48, 0.18, 0.78)));
    }
    void main(){
     vec3 d = normalize(vDir);
     float y = clamp(d.y, -0.65, 1.0);
     // Exact match to deep-trench blackout void vec3(0.004, 0.007, 0.015) so no distant trench edge or horizon line is ever visible!
     vec3 trenchAbyss = vec3(0.004, 0.007, 0.015);
     vec3 midOcean    = vec3(0.014, 0.070, 0.18);
     vec3 upperCrown  = vec3(0.03, 0.26, 0.38);
     vec3 col = mix(trenchAbyss, midOcean, smoothstep(0.02, 0.34, y));
     col = mix(col, upperCrown, smoothstep(0.22, 0.95, y));

     float ang = atan(d.z, d.x);
     if (y > 0.01) {
      vec2 uvC = d.xz / max(0.18, y + 0.20) * 1.45;
      float caust = vCaustic(uvC, uTime * 0.75);
      float shafts = pow(0.5 + 0.5 * sin(ang * 11.0 + sin(y * 9.0 - uTime * 0.6) * 2.2), 3.0) * smoothstep(0.06, 0.78, y);
      vec3 iri = pal(caust * 0.65 + ang * 0.16 - uTime * 0.06 + uPhase * 0.5);
      col += mix(vec3(0.0, 0.95, 0.88), iri, clamp(0.42 * uPsy, 0.0, 0.9)) * caust * (0.28 + 0.22 * uPsy) * smoothstep(0.02, 0.42, y);
      col += vec3(0.12, 0.88, 0.96) * shafts * 0.18 * uGothic;
     }

     float transRing = exp(-pow(abs(y - (0.08 + fract(uTime * 0.09 + uPhase) * 0.92)) * 8.5, 2.0)) * smoothstep(0.04, 0.22, y);
     col += pal(ang * 0.32 + uTime * 0.15) * transRing * (0.16 + 0.16 * uPsy);

     // Only the north-facing part opens on the trench. From deep inside the
     // forest all bearings close over with silt.
     float drop=(1.-smoothstep(-.79,.14,d.z))*(1.-smoothstep(-53.,12.,cameraPosition.z));
     float outAtSea=1.-smoothstep(-96.,-47.,cameraPosition.z);
     float band=(1.-smoothstep(.05,.68,y));
     float kelp=(1.-max(drop,outAtSea))*(.83+.17*uHazelEdge);
     float wash=.5+.5*sin(ang*6.+uTime*.18+sin(y*11.-uTime*.22)*1.5);
     vec3 umber=mix(vec3(.368,.282,.125),vec3(.45,.373,.154),wash*smoothstep(.03,.4,y));
     vec3 horizon=mix(trenchAbyss,umber,kelp*smoothstep(-.43,-.06,y));
     horizon+=vec3(.009,.088,.122)*drop*(.48+.52*wash)*smoothstep(-.8,.025,y);
     col=mix(col,horizon,band);
     col=mix(col,umber,uHazelEdge*(.91-.38*smoothstep(.5,1.,y)));

     float bands = max(10.0, 21.0 - uPsy * 2.2);
     col = mix(col, floor(col * bands + h2(gl_FragCoord.xy) * 0.9) / bands, .32);
     gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }`
  })
 );
 waterDome.frustumCulled = false;
 scene.add(waterDome);

 // ==================== SEAFLOOR & MARIANA TRENCH CANYON TOPOGRAPHY (-340m ABYSSAL DROP-OFF!) ====================
 function trenchRimZ(x) {
  const prom = 21.0 * Math.exp(-(x * x) / (26.0 * 26.0));
  const crag = 2.6 * sin(x * 0.14) + 1.5 * cos(x * 0.29) + smoothstep(30,90,abs(x))*(6.5*sin(x*.047)+3.8*sin(x*.071));
  return -43.5 - prom + crag;
 }

 function seabedH(x, z) {
  const rimZ = trenchRimZ(x);
  let shelfY = 0.4 + clamp((58.0 - z) / 112.0, 0.0, 1.15) * 14.1;
  const aveMask = 1.0 - smoothstep(5.5, 13.5, abs(x));
  const flankRidge = (1.0 - aveMask) * (2.4 * sin(x * 0.11 + z * 0.08) + 1.8 * cos(x * 0.19 - z * 0.14) + 2.2 * smoothstep(14.0, 42.0, abs(x)));
  shelfY += flankRidge + smoothstep(65,115,hypot(x,z))*(1.2*sin(z*.094+x*.031)+2.3*cos(x*.056+z*.062));

  const wPlaza = 1.0 - smoothstep(6.5, 13.5, hypot(x, z - 62.0));
  shelfY = lerp(shelfY, 0.60, wPlaza);

  const wShrine = 1.0 - smoothstep(6.2, 11.2, hypot(x * 1.1, z + 54.0));
  shelfY = lerp(shelfY, 14.50, wShrine);

  if (z < rimZ + 4.0) {
   const over = (rimZ + 4.0) - z;
   // Endless bottomless gullet drop-off with ZERO rising farWall so no back edge of the trench is ever visible!
   const cliffDrop = smoothstep(0.0, 26.0, over) * 285.0 + smoothstep(22.0, 195.0, over) * 135.0 + over * 0.22;
   const ledges = sin(over * 0.48 + x * 0.17) * 5.5 * smoothstep(2.0, 14.0, over) * (1.0 - smoothstep(95.0, 210.0, over));
   return shelfY - cliffDrop + ledges;
  }
  return shelfY;
 }

 // Local world grid. Move on integral grid steps so the same points
 // always sample the same strata as the camera crosses into a new patch.
 let placeGround;
 {
  const tGeo = new T.PlaneGeometry(360,360,180,180);
  tGeo.rotateX(-PI/2);
  const pos=tGeo.attributes.position;

  const seabedMat = new T.ShaderMaterial({
   transparent:true, depthWrite:true, uniforms: {
    uTime, uPsy, uGothic, uPhase: uPhasePulse, uHazelEdge,
    uFogCol: { value: new T.Color(0x030b1e) },
    uHazelFogCol: { value: new T.Color(0x5e4820) }
   },
   vertexShader: `
    varying vec3 vWPos;
    varying vec3 vWNorm;
    void main(){
     vec4 wp = modelMatrix * vec4(position, 1.0);
     vWPos = wp.xyz;
     vWNorm = normalize(mat3(modelMatrix) * normal);
     gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
   fragmentShader: `
    uniform float uTime, uPsy, uGothic, uPhase, uHazelEdge;
    uniform vec3 uFogCol, uHazelFogCol;
    varying vec3 vWPos;
    varying vec3 vWNorm;
    vec3 pal(float t){ return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.50, 0.18, 0.80))); }
    void main(){
     vec3 N = normalize(vWNorm);
     float depthFade = clamp((vWPos.y + 300.0) / 316.0, 0.0, 1.0);
     vec3 shelfSand = vec3(0.05, 0.14, 0.25);
     vec3 basaltCliff = vec3(0.03, 0.04, 0.095);
     vec3 base = mix(basaltCliff, shelfSand, smoothstep(0.55, 0.88, N.y) * smoothstep(-18.0, 2.0, vWPos.y));

     // Organic Patchy Reef-to-Brown-Seaweed Mosaic Turf Transition (Weaves islands of brown sargassum wrack into the coral sand from |x|=7.5m!)
     float shelfMask = smoothstep(-32.0, -2.0, vWPos.y);
     float patchN = 0.5 + 0.30 * sin(vWPos.x * 0.37 + cos(vWPos.z * 0.31) * 2.1) + 0.20 * cos(vWPos.z * 0.53 - vWPos.x * 0.41);
     float edgeRaw = max(smoothstep(7.5, 23.5, abs(vWPos.x) + (patchN - 0.5) * 8.5), smoothstep(52.0, 69.5, vWPos.z + (patchN - 0.5) * 8.5));
     float brinkFringe = (1.0-smoothstep(-46.0,-36.0,vWPos.z)) * smoothstep(9.0, 18.0, abs(vWPos.x));
     float kelpTurfMask = clamp(max(edgeRaw, brinkFringe), 0.0, 1.0) * shelfMask;
     float turfMottle = 0.5 + 0.5 * sin(vWPos.x * 0.85 + sin(vWPos.z * 0.7) * 1.8);
     vec3 brownKelpTurf = mix(vec3(0.13, 0.082, 0.026), vec3(0.27, 0.178, 0.062), turfMottle);
     // Subtle warm amber-coral polyp flecks along the inner transition margin where reef artwork blends into seaweed!
     float blendMargin = sin(clamp((abs(vWPos.x) - 8.5) / 15.0, 0.0, 1.0) * 3.14159) * shelfMask;
     vec3 polypFlecks = mix(vec3(0.45, 0.24, 0.16), vec3(0.18, 0.38, 0.32), turfMottle) * pow(patchN, 3.0) * blendMargin * 0.55;
     base = mix(base, brownKelpTurf + polypFlecks, kelpTurfMask * 0.96);

     float c1 = sin(vWPos.x * 0.34 + sin(vWPos.z * 0.28 + uTime * 1.1) * 2.2 + uTime * 0.9);
     float c2 = cos(vWPos.z * 0.38 - cos(vWPos.x * 0.31 - uTime * 0.95) * 2.2 + uTime * 1.15);
     float caust = pow(clamp(c1 * c2 * 0.5 + 0.5, 0.0, 1.0), 3.0) * smoothstep(-32.0, 4.0, vWPos.y) * max(0.15, N.y);
     vec3 innerCaustCol = mix(vec3(0.0, 0.96, 0.86), pal(vWPos.x * 0.015 + vWPos.z * 0.015 - uTime * 0.08), clamp(0.45 * uPsy, 0.0, 0.9));
     vec3 caustCol = mix(innerCaustCol, vec3(0.66, 0.50, 0.20), kelpTurfMask * 0.88);
     base += caustCol * caust * (0.36 + 0.26 * uPsy) * (1.0 - kelpTurfMask * 0.45);

     // Deep Obsidian Gullet Floor (-40m .. -440m): pitch-dark volcanic throat with faint near-brink fissures that die out in the distance
     if (vWPos.y < -35.0) {
      base *= mix(1.0, 0.25, (1.0-smoothstep(-135.0,-35.0,vWPos.y)));
      float nearGullet = 1.0 - (1.0-smoothstep(-215.0,-145.0,vWPos.z));
      float fissure = pow(clamp(sin(vWPos.x * 0.075 + sin(vWPos.z * 0.065) * 3.0) * cos(vWPos.z * 0.085 + uTime * 0.4) * 0.5 + 0.5, 0.0, 1.0), 6.2);
      vec3 ventCol = mix(vec3(0.82, 0.06, 0.22), vec3(0.04, 0.72, 0.65), 0.5 + 0.5 * sin(vWPos.x * 0.05 + uTime));
      base += ventCol * fissure * (1.0-smoothstep(-155.0,-35.0,vWPos.y)) * nearGullet * (0.55 + 0.40 * uGothic);
     }

     if (uPhase > 0.01) {
      float rShrine = length(vWPos.xz - vec2(0.0, -54.0));
      float waveR = (1.0 - uPhase) * 220.0;
      float ring = exp(-pow(abs(rShrine - waveR) * 0.18, 2.0)) * uPhase * (1.0 - (1.0-smoothstep(-230.0,-165.0,vWPos.z)));
      base += pal(rShrine * 0.03 - uTime * 0.5) * ring * 1.45;
     }

     float ndl = max(dot(N, normalize(vec3(0.24, 0.92, 0.18))), 0.0);
     vec3 lit = base * (0.55 + ndl * 0.95) * (0.28 + 0.72 * depthFade);

     float dist = length(cameraPosition - vWPos);
     vec3 abyssVoid = vec3(0.004, 0.007, 0.015);
     // Smooth vertical transition between hazel shelf mist & abyssal black so ZERO cliff-lip stripe outlines the outer reef edge!
     float hazelSpatial = clamp(max(smoothstep(15.0, 34.0, abs(vWPos.x)), smoothstep(55.0, 72.0, vWPos.z)), 0.0, 1.0);
     float vertShelf = smoothstep(-68.0, -8.0, vWPos.y);
     float hMix = clamp(max(hazelSpatial, uHazelEdge) * vertShelf, 0.0, 1.0);
     float deepMask = (1.0-smoothstep(-78.0,-10.0,vWPos.y));

     float haze = 1.0-exp(-dist*mix(.006,.031,hMix));
     vec3 shelfFog=mix(uFogCol,uHazelFogCol,max(hazelSpatial,uHazelEdge));
     vec3 targetFog=mix(abyssVoid,shelfFog,vertShelf);
     vec3 outC=mix(lit,targetFog,haze);
     // The last visible metres dissolve into the same water dome as the horizon.
     float endRange=mix(157.,85.,hMix);
     float through=1.-smoothstep(endRange*.62,endRange,dist); if(through<.002)discard;
     gl_FragColor=vec4(outC,through);

    }`
  });
  const seabed = new T.Mesh(tGeo, seabedMat);
  seabed.receiveShadow = true;
  scene.add(seabed);
  seabed.renderOrder=-50;seabed.frustumCulled=false;
  let cx=Infinity,cz=Infinity;
  placeGround=(x,z)=>{
    const mx=round(x/16)*16,mz=round(z/16)*16;
    if(cx===mx&&cz===mz)return;
    cx=mx;cz=mz;seabed.position.set(cx,0,cz);
    for(let i=0;i<pos.count;i++)pos.setY(i,seabedH(pos.getX(i)+cx,pos.getZ(i)+cz));
    pos.needsUpdate=true;tGeo.computeVertexNormals();
  };
 }

 // ==================== WALKABLE SURFACES, ROOFTOP PLATFORMS & COLLISION REGISTRY ====================

 const boxCols = [];
 const cylCols = [];
 const walkDeckBoxes = [];

 function addBoxCol(minX, maxX, minZ, maxZ, maxY = 40, minY = -20) {
  boxCols.push({ minX, maxX, minZ, maxZ, maxY, minY });
 }
 function addCylCol(x, z, r, maxY = 40, minY = -20) {
  cylCols.push({ x, z, r, maxY, minY });
 }
 function addWalkDeck(minX, maxX, minZ, maxZ, topY) {
  walkDeckBoxes.push({ minX, maxX, minZ, maxZ, topY });
 }

 function getSurfaceY(x, z, curFootY) {
  let best = seabedH(x, z);
  for (let i = 0; i < walkDeckBoxes.length; i++) {
   const d = walkDeckBoxes[i];
   if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
    if (curFootY === null || curFootY >= d.topY - 1.35) {
     if (d.topY > best) best = d.topY;
    }
   }
  }
  return best;
 }

 function isBlocked(x, z, footY) {
  const R = 0.48;
  for (let i = 0; i < boxCols.length; i++) {
   const b = boxCols[i];
   if (footY < b.maxY - 0.15 && footY + 1.65 > b.minY) {
    if (x + R > b.minX && x - R < b.maxX && z + R > b.minZ && z - R < b.maxZ) return true;
   }
  }
  for (let i = 0; i < cylCols.length; i++) {
   const c = cylCols[i];
   if (footY < c.maxY - 0.15 && footY + 1.65 > c.minY) {
    if (hypot(x - c.x, z - c.z) < c.r + R) return true;
   }
  }
  return false;
 }

 // ==================== SHARED & MULTI-ART-STYLE SHADER MATERIALS ====================
 const matAncientStone = new T.MeshStandardMaterial({ map: sunkenStoneTex, color: 0x6f94ba, roughness: 0.78, metalness: 0.12, flatShading: true });
 const matDarkObsidian = new T.MeshStandardMaterial({ map: sunkenStoneTex, color: 0x263554, roughness: 0.45, metalness: 0.36, flatShading: true });
 const matRoadMosaic   = new T.MeshStandardMaterial({ map: mosaicRoadTex, color: 0x7aa4cc, roughness: 0.68, metalness: 0.16, flatShading: true });
 const matBone         = new T.MeshStandardMaterial({ color: 0xc2d4d8, roughness: 0.72, metalness: 0.08, flatShading: true });
 const matVerdigris    = new T.MeshStandardMaterial({ color: 0x228f7e, emissive: 0x072e29, emissiveIntensity: 0.4, roughness: 0.42, metalness: 0.65, flatShading: true });
 const glowCyan        = new T.MeshBasicMaterial({ color: 0x00ffe5 });
 const glowMagenta     = new T.MeshBasicMaterial({ color: 0xff1ead });
 const glowGold        = new T.MeshBasicMaterial({ color: 0xffe63b });
 const glowViolet      = new T.MeshBasicMaterial({ color: 0xa82eff });
 const glowLime        = new T.MeshBasicMaterial({ color: 0x7dff2b });
 const glowCoralOrange = new T.MeshBasicMaterial({ color: 0xff5e1a });
 const matTransientWire = new T.MeshBasicMaterial({ color: 0x24fff0, wireframe: true, transparent: true, opacity: 0.52 });

 // ART STYLE A SHADER: Bold Cel-Shaded / Woodcut Comic-Ink Posterized Material!
 function makeCelToonMat(hexBase, hexRim) {
  return new T.ShaderMaterial({
   uniforms: {
    uBase: { value: new T.Color(hexBase) },
    uRim: { value: new T.Color(hexRim) },
    uTime, uHazelEdge
   },
   vertexShader: `
    varying vec3 vN;
    varying vec3 vV;
    varying float vRange;
    void main(){
     vec4 localP = vec4(position, 1.0);
     vec3 localN = normal;
     #ifdef USE_INSTANCING
      localP = instanceMatrix * localP;
      localN = mat3(instanceMatrix) * localN;
     #endif
     vec4 wp = modelMatrix * localP;
     vN = normalize(mat3(modelMatrix) * localN);
     vV = normalize(cameraPosition - wp.xyz);
     vRange=length(cameraPosition-wp.xyz);
     gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
   fragmentShader: `
    uniform vec3 uBase, uRim;
    varying vec3 vN, vV;
    varying float vRange; uniform float uHazelEdge;
    void main(){
     vec3 N = normalize(vN), V = normalize(vV);
     float ndl = dot(N, normalize(vec3(0.3, 0.9, 0.25))) * 0.5 + 0.5;
     // Hard 3-band woodcut cel-shading + thick black comic-ink contour rim!
     float band = ndl > 0.72 ? 1.15 : (ndl > 0.38 ? 0.78 : 0.38);
     float fres = 1.0 - max(dot(N, V), 0.0);
     vec3 col = uBase * band;
     if (fres > 0.72) col = vec3(0.02, 0.01, 0.06); // Bold dark comic-ink outline!
     else if (fres > 0.54) col = uRim * 1.25;
     float occlusion=smoothstep(14.,56.,vRange)*uHazelEdge;
     col=mix(col,vec3(.368,.282,.125),occlusion);
     if(smoothstep(78.,146.,vRange)>fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))))discard;
     gl_FragColor = vec4(col,1.);
    }`
  });
 }

 // ART STYLE D SHADER: Iridescent Holographic Soap-Bubble / Fresnel Glass Material!
 const matIridescentGlass = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  uniforms: { uTime, uPsy },
  vertexShader: `
   varying vec3 vN;
   varying vec3 vV;
   varying vec3 vWPos;
   void main(){
    vec4 localP = vec4(position, 1.0);
    vec3 localN = normal;
    #ifdef USE_INSTANCING
     localP = instanceMatrix * localP;
     localN = mat3(instanceMatrix) * localN;
    #endif
    vec4 wp = modelMatrix * localP;
    vWPos = wp.xyz;
    vN = normalize(mat3(modelMatrix) * localN);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
   }`,
  fragmentShader: `
   uniform float uTime, uPsy;
   varying vec3 vN, vV, vWPos;
   void main(){
    float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.75);
    float phase = fres * 2.2 + vWPos.y * 0.14 - uTime * 0.35;
    vec3 rainbow = 0.55 + 0.45 * cos(6.28318 * (phase + vec3(0.0, 0.33, 0.67)));
    float alpha = clamp(0.24 + fres * 0.74, 0.22, 0.94);
    alpha*=1.-smoothstep(48.,106.,length(cameraPosition-vWPos));
    gl_FragColor = vec4(floor(rainbow * 14.0) / 14.0 * (1.0 + 0.25 * uPsy), alpha);
   }`
 });

 // DEEP TRENCH MEGASTRUCTURE MATERIAL: Readable in the near/mid gullet below the Shrine, fading 100% into pitch-black abyssal void in the distance!
 function makeTrenchFloorMat(hexBase, hexRim, rimStrength = 0.72) {
  return new T.ShaderMaterial({
   fog: false,
   side: T.DoubleSide,
   uniforms: {
    uBase: { value: new T.Color(hexBase) },
    uRim: { value: new T.Color(hexRim) },
    uRimStr: { value: rimStrength },
    uGothic
   },
   vertexShader: `
    varying vec3 vN;
    varying vec3 vV;
    varying vec3 vWPos;
    void main(){
     vec4 localP = vec4(position, 1.0);
     vec3 localN = normal;
     #ifdef USE_INSTANCING
      localP = instanceMatrix * localP;
      localN = mat3(instanceMatrix) * localN;
     #endif
     vec4 wp = modelMatrix * localP;
     vWPos = wp.xyz;
     vN = normalize(mat3(modelMatrix) * localN);
     vV = normalize(cameraPosition - wp.xyz);
     gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
   fragmentShader: `
    uniform vec3 uBase, uRim;
    uniform float uRimStr, uGothic;
    varying vec3 vN, vV, vWPos;
    void main(){
     vec3 N = normalize(vN), V = normalize(vV);
     float ndl = max(dot(N, normalize(vec3(0.2, 0.85, 0.35))), 0.0);
     float fres = pow(1.0 - abs(dot(N, V)), 2.1);
     vec3 lit = uBase * (0.42 + ndl * 0.78) + uRim * fres * uRimStr * (0.65 + 0.30 * uGothic);
     float dist = length(cameraPosition - vWPos);
     float nearHaze = clamp(1.0 - exp(-dist * 0.0042), 0.0, 0.78);
     float farBlackout=smoothstep(85.,185.,dist);
     float haze = clamp(max(nearHaze, farBlackout), 0.0, 1.0);
     vec3 col = mix(lit, vec3(0.004, 0.007, 0.015), haze);
     gl_FragColor=vec4(col,1.);
    }`
  });
 }

 // Distance-Attenuated Trench Emissive / Wireframe Shader so distant wreck lights & vent plumes dissolve into the dark gulf!
 function makeTrenchGlowMat(hexCol, isWire = false, baseOp = 1.0) {
  return new T.ShaderMaterial({
   fog: false,
   wireframe: isWire,
   transparent: baseOp < 0.99 || isWire,
   uniforms: {
    uCol: { value: new T.Color(hexCol) },
    uOp: { value: baseOp }
   },
   vertexShader: `
    varying vec3 vWPos;
    void main(){
     vec4 wp = modelMatrix * vec4(position, 1.0);
     vWPos = wp.xyz;
     gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
   fragmentShader: `
    uniform vec3 uCol;
    uniform float uOp;
    varying vec3 vWPos;
    void main(){
     float dist = length(cameraPosition - vWPos);
     float fade=1.-smoothstep(58.,161.,dist);
     vec3 col = mix(vec3(0.004, 0.007, 0.015), uCol, fade);
     gl_FragColor=vec4(col,uOp*fade);
    }`
  });
 }

 // PITCH-BLACK VOLCANIC OBSIDIAN SHADER (Used for the Enormous Maw Teeth Below & the Colossal Slapping Tentacle!)
 // Jet-black #020204 core with razor-crisp glassy volcanic facet glints & subtle crimson under-glint from the Red Eyes deep below!
 function makePitchBlackObsidianMat(fadeOutStart = 210.0, fadeOutEnd = 360.0) {
  return new T.ShaderMaterial({
   fog: false,
   side: T.DoubleSide,
   uniforms: {
    uFade0: { value: fadeOutStart },
    uFade1: { value: fadeOutEnd },
    uHazelEdge
   },
   vertexShader: `
    varying vec3 vN;
    varying vec3 vV;
    varying vec3 vWPos;
    void main(){
     vec4 localP = vec4(position, 1.0);
     vec3 localN = normal;
     #ifdef USE_INSTANCING
      localP = instanceMatrix * localP;
      localN = mat3(instanceMatrix) * localN;
     #endif
     vec4 wp = modelMatrix * localP;
     vWPos = wp.xyz;
     vN = normalize(mat3(modelMatrix) * localN);
     vV = normalize(cameraPosition - wp.xyz);
     gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
   fragmentShader: `
    uniform float uFade0, uFade1, uHazelEdge;
    varying vec3 vN, vV, vWPos;
    void main(){
     vec3 N = normalize(vN), V = normalize(vV);
     vec3 L1 = normalize(vec3(0.22, 0.92, 0.26));
     vec3 H1 = normalize(L1 + V);
     // Ultra-dark jet-black volcanic obsidian base + sharp cold glassy specular facet glint!
     vec3 obsidianCore = vec3(0.003, 0.003, 0.006);
     float spec = pow(max(dot(N, H1), 0.0), 26.0);
     float fres = pow(1.0 - abs(dot(N, V)), 3.0);
     float redUnder = pow(max(0.0, -N.y * 0.65 + 0.35), 2.4) * (1.0-smoothstep(-160.0,-20.0,vWPos.y));
     vec3 glassSheen = vec3(0.085, 0.105, 0.135) * spec * 1.35 + vec3(0.048, 0.058, 0.078) * fres;
     vec3 bloodGlint = vec3(0.055, 0.003, 0.008) * redUnder;
     vec3 lit = obsidianCore + glassSheen + bloodGlint;

     float dist = length(cameraPosition - vWPos);
     float voidFade = smoothstep(uFade0, uFade1, dist);
     // If glimpsed through outer hazel seaweed mist near shelf level, tint distant haze subtly dark hazel-black
     float flankMask = clamp(smoothstep(42.0, 88.0, abs(vWPos.x)) * smoothstep(-65.0, 12.0, vWPos.y), 0.0, 1.0);
     vec3 voidBg = mix(vec3(0.004, 0.007, 0.015), vec3(0.16, 0.12, 0.05), flankMask * max(0.35, uHazelEdge));
     vec3 col = mix(lit, voidBg, clamp(voidFade, 0.0, 0.97));
     gl_FragColor = vec4(floor(col * 24.0 + 0.5) / 24.0, 1.0);
    }`
  });
 }

 function addM(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
 }

 // The original sunken processional avenue.
 const cityGroup = new T.Group();
 scene.add(cityGroup);
 const transientFloatingRuins = [];
 const swayingKelpAndFans = [];
 const clamPearls = [];

 // A. Stepped Processional Mosaic Causeway
 {
  const segs = 28;
  for (let i = 0; i < segs; i++) {
   const z0 = lerp(56.0, -45.0, i / segs), z1 = lerp(56.0, -45.0, (i + 1) / segs);
   const zc = (z0 + z1) * 0.5, len = abs(z1 - z0) + 0.25;
   const yC = (seabedH(0, z0) + seabedH(0, z1)) * 0.5 + 0.14;
   const tilt = atan2(seabedH(0, z1) - seabedH(0, z0), abs(z1 - z0));
   addM(cityGroup, new T.BoxGeometry(8.4, 0.36, len), matRoadMosaic, 0, yC, zc, tilt, 0, 0);
   if (i % 2 === 0) {
    for (const sx of [-4.45, 4.45]) {
     const py0 = seabedH(sx, zc);
     addM(cityGroup, new T.BoxGeometry(0.58, 1.15, 0.58), matAncientStone, sx, py0 + 0.56, zc);
     addM(cityGroup, new T.OctahedronGeometry(0.22, 0), (i % 4 === 0) ? glowCyan : glowMagenta, sx, py0 + 1.32, zc, 0, 0, 0, false);
    }
   }
  }
 }

 // C. 12 Ancient Sunken Gothic-Atlantean Stone Buildings
 function buildAncientSunkenBuilding(cfg) {
  const { x, z, w, d, h, rotY = 0, spireH = 5.5, glowMat = glowCyan, hasRibRoof = false, tiltZ = 0 } = cfg;
  const baseY = seabedH(x, z) - 0.35;
  const bGrp = new T.Group();
  bGrp.position.set(x, baseY, z);
  bGrp.rotation.set(0, rotY, tiltZ);
  cityGroup.add(bGrp);

  addM(bGrp, new T.BoxGeometry(w + 1.0, 0.85, d + 1.0), matDarkObsidian, 0, 0.42, 0);

  for (const sx of [-1, 1]) {
   for (const sz of [-1, 1]) {
    const cx0 = sx * (w * 0.5), cz0 = sz * (d * 0.5);
    addM(bGrp, new T.CylinderGeometry(0.58, 0.74, h + 0.8, 6), matAncientStone, cx0, (h + 0.8) * 0.5, cz0);
    addM(bGrp, new T.ConeGeometry(0.72, 2.2, 6), matDarkObsidian, cx0, h + 1.9, cz0);
    addM(bGrp, new T.OctahedronGeometry(0.18, 0), glowMat, cx0, h + 3.15, cz0, 0, 0, 0, false);
    if (abs(tiltZ) < 0.05 && abs(rotY) < 0.08) {
     addCylCol(x + cx0, z + cz0, 0.72, baseY + h + 1.2, baseY);
    }
   }
  }

  for (const sz of [-1, 1]) {
   addM(bGrp, new T.BoxGeometry(w - 0.4, h * 0.42, 0.48), matAncientStone, 0, h * 0.79, sz * (d * 0.48));
   for (const lx of [-w * 0.28, w * 0.28]) {
    addM(bGrp, new T.BoxGeometry(w * 0.24, h * 0.58, 0.48), matAncientStone, lx, h * 0.29, sz * (d * 0.48));
    addM(bGrp, new T.BoxGeometry(0.36, h * 0.34, 0.54), glowMat, lx, h * 0.56, sz * (d * 0.48), 0, 0, 0, false);
   }
  }
  for (const sx of [-1, 1]) {
   addM(bGrp, new T.BoxGeometry(0.48, h * 0.42, d - 0.4), matAncientStone, sx * (w * 0.48), h * 0.79, 0);
   for (const lz of [-d * 0.26, d * 0.26]) {
    addM(bGrp, new T.BoxGeometry(0.48, h * 0.58, d * 0.22), matAncientStone, sx * (w * 0.48), h * 0.29, lz);
    addM(bGrp, new T.BoxGeometry(0.54, h * 0.32, 0.36), glowMat, sx * (w * 0.48), h * 0.55, lz, 0, 0, 0, false);
   }
  }

  addM(bGrp, new T.BoxGeometry(w + 0.5, 0.46, d + 0.5), matRoadMosaic, 0, h + 0.05, 0);
  if (abs(tiltZ) < 0.05 && abs(rotY) < 0.08) {
   addWalkDeck(x - (w * 0.5 + 0.2), x + (w * 0.5 + 0.2), z - (d * 0.5 + 0.2), z + (d * 0.5 + 0.2), baseY + h + 0.28);
  }

  if (hasRibRoof) {
   for (let r = -2; r <= 2; r++) {
    for (const s of [-1, 1]) {
     addM(bGrp, new T.ConeGeometry(0.20, 3.6, 5), matBone, s * (w * 0.36), h + 1.65, r * (d * 0.18), 0, 0, s * 0.56);
    }
   }
  } else if (spireH > 0.5) {
   addM(bGrp, new T.ConeGeometry(min(w, d) * 0.32, spireH, 6), matDarkObsidian, 0, h + 0.28 + spireH * 0.5, 0);
   addM(bGrp, new T.CylinderGeometry(0.05, 0.10, 2.2, 5), matVerdigris, 0, h + spireH + 1.2, 0);
   addM(bGrp, new T.OctahedronGeometry(0.28, 0), glowMat, 0, h + spireH + 2.4, 0, 0, 0, 0, false);
   const ghost = addM(bGrp, new T.ConeGeometry(min(w, d) * 0.36, spireH * 1.06, 6), matTransientWire, 0, h + 0.32 + spireH * 0.5, 0, 0, 0, 0, false);
   transientFloatingRuins.push({ mesh: ghost, baseY: h + 0.32 + spireH * 0.5, seed: x * 0.3 + z * 0.2, spin: 0.35, amp: 0.22 });
  }
 }

 const BUILDINGS = [
  { x: -12.5, z: 46.0, w: 7.4, d: 7.0, h: 7.8, spireH: 5.2, glowMat: glowCyan, hasRibRoof: false },
  { x:  12.8, z: 44.5, w: 7.6, d: 6.8, h: 8.4, spireH: 5.8, glowMat: glowMagenta, hasRibRoof: true },
  { x: -14.2, z: 29.0, w: 8.2, d: 7.6, h: 10.2, spireH: 6.8, glowMat: glowViolet, hasRibRoof: false },
  { x:  14.0, z: 27.5, w: 8.0, d: 7.4, h: 9.6, spireH: 6.4, glowMat: glowCyan, hasRibRoof: false },
  { x: -13.0, z: 11.5, w: 7.8, d: 7.2, h: 11.4, spireH: 0.0, glowMat: glowGold, hasRibRoof: true },
  { x:  13.2, z: 10.5, w: 7.8, d: 7.2, h: 12.0, spireH: 7.2, glowMat: glowMagenta, hasRibRoof: false },
  { x: -15.4, z: -6.5, w: 8.6, d: 7.8, h: 13.0, spireH: 7.8, glowMat: glowCyan, hasRibRoof: false },
  { x:  15.2, z: -7.5, w: 8.4, d: 7.6, h: 12.6, spireH: 0.0, glowMat: glowViolet, hasRibRoof: true },
  { x: -13.8, z: -24.5, w: 7.4, d: 6.8, h: 13.8, spireH: 8.4, glowMat: glowMagenta, hasRibRoof: false },
  { x:  13.8, z: -25.0, w: 7.4, d: 6.8, h: 14.2, spireH: 8.6, glowMat: glowCyan, hasRibRoof: false },
  { x: -27.5, z: 18.0, w: 6.2, d: 6.2, h: 15.5, spireH: 8.5, glowMat: glowLime, tiltZ: 0.09 },
  { x:  28.0, z: -15.0, w: 6.4, d: 6.4, h: 16.2, spireH: 9.0, glowMat: glowMagenta, tiltZ: -0.08 }
 ];
 BUILDINGS.forEach(buildAncientSunkenBuilding);

 // D. 3 Overhead Walkable Sunken Gothic Aqueduct Bridges
 for (const [az, ayLift, gMat] of [[28.2, 10.6, glowCyan], [10.8, 12.2, glowMagenta], [-7.0, 13.5, glowViolet]]) {
  const baseA = seabedH(0, az);
  const topY = baseA + ayLift;
  addM(cityGroup, new T.BoxGeometry(19.6, 0.72, 3.4), matRoadMosaic, 0, topY - 0.36, az);
  for (const sx of [-1, 1]) {
   addM(cityGroup, new T.BoxGeometry(6.8, 0.55, 3.2), matAncientStone, sx * 5.2, topY - 1.55, az, 0, 0, -sx * 0.32);
  }
  for (let rx = -8.5; rx <= 8.5; rx += 3.4) {
   for (const sz of [-1.55, 1.55]) {
    addM(cityGroup, new T.BoxGeometry(0.36, 0.85, 0.36), matAncientStone, rx, topY + 0.42, az + sz);
    addM(cityGroup, new T.OctahedronGeometry(0.14, 0), gMat, rx, topY + 1.0, az + sz, 0, 0, 0, false);
   }
  }
  addWalkDeck(-9.8, 9.8, az - 1.7, az + 1.7, topY);
 }

 // E. 28 Levitating "Transient Phase-Ruins"
 for (let i = 0; i < 28; i++) {
  const rx = sin(i * 2.3) * 32.0, rz = lerp(54.0, -70.0, i / 27.0);
  const ry = max(4.5, seabedH(rx, rz) + 7.5 + (i % 4) * 4.8);
  const fg = new T.Group();
  fg.position.set(rx, ry, rz);
  const solid = addM(fg, new T.OctahedronGeometry(1.05 + (i % 3) * 0.38, 0), i % 2 ? matAncientStone : matDarkObsidian, 0, 0, 0);
  solid.scale.set(0.85, 1.85, 0.85);
  const wire = addM(fg, new T.OctahedronGeometry(1.22 + (i % 3) * 0.40, 0), matTransientWire, 0, 0, 0, 0, 0, 0, false);
  wire.scale.set(0.92, 1.95, 0.92);
  const runeRing = addM(fg, new T.TorusGeometry(1.55, 0.05, 5, 10), (i % 3 === 0) ? glowCyan : (i % 3 === 1 ? glowMagenta : glowGold), 0, 0, 0, PI / 3, 0, 0, false);
  cityGroup.add(fg);
  transientFloatingRuins.push({ mesh: fg, ring: runeRing, baseY: ry, seed: i * 1.37, spin: 0.35 + (i % 3) * 0.2, amp: 0.85 });
 }

 // ==================== 2. SUPER CREEPY GOTHIC SHRINE ON THE VERGE OF THE MARIANA TRENCH (X = 0, Z = -54.0, Y = 14.50m) ====================
 const shrineEyes = [];
 let weepingEffigy = null;
 {
  const shY = 14.50, shZ = -54.0;
  const shrine = new T.Group();
  shrine.position.set(0, shY, shZ);
  scene.add(shrine);

  addM(shrine, new T.CylinderGeometry(10.2, 11.8, 1.1, 8), matDarkObsidian, 0, -0.55, 0);
  addM(shrine, new T.CylinderGeometry(8.6, 9.2, 0.24, 8), matRoadMosaic, 0, 0.12, 0);
  addWalkDeck(-9.5, 9.5, shZ - 9.2, shZ + 9.2, shY + 0.24);

  // Cantilevered North Trench Abyss Overlook Balcony jutting out over the 300m+ Mariana Trench Chasm!
  addM(shrine, new T.BoxGeometry(6.4, 0.44, 7.2), matDarkObsidian, 0, 0.04, -11.4);
  addM(shrine, new T.BoxGeometry(5.8, 0.08, 6.6), glowCyan, 0, 0.27, -11.4, 0, 0, 0, false);
  addM(shrine, new T.BoxGeometry(5.6, 0.10, 6.4), matRoadMosaic, 0, 0.29, -11.4);
  addWalkDeck(-3.1, 3.1, shZ - 14.9, shZ - 7.8, shY + 0.32);
  for (let bx = -2.8; bx <= 2.8; bx += 0.93) {
   if(abs(bx)<1.25)continue;
   addM(shrine, new T.ConeGeometry(0.14, 1.15, 5), matBone, bx, 0.85, -14.85);
  }
  addBoxCol(-3.2,-1.45,shZ-15.05,shZ-14.65,shY+1.25,shY);
  addBoxCol(1.45,3.2,shZ-15.05,shZ-14.65,shY+1.25,shY);

  for (let p = 0; p < 8; p++) {
   const a = (p / 8) * TAU + PI / 8;
   const px0 = cos(a) * 7.8, pz0 = sin(a) * 7.8;
   const pil = new T.Group();
   pil.position.set(px0, 0, pz0);
   pil.rotation.y = -a + PI / 2;
   shrine.add(pil);
   addM(pil, new T.CylinderGeometry(0.38, 0.58, 9.5, 6), matDarkObsidian, 0, 4.75, 0);
   addM(pil, new T.ConeGeometry(0.34, 12.8, 5), matDarkObsidian, 0, 14.6, -3.2, -0.52, 0, 0);
   addM(pil, new T.ConeGeometry(0.22, 4.2, 5), matBone, 0, 8.8, 1.35, 0.65, 0, 0);
   addM(pil, new T.CylinderGeometry(0.26, 0.38, 1.85, 6), matAncientStone, 0, 1.1, -0.75);
   addM(pil, new T.ConeGeometry(0.30, 0.62, 6), matAncientStone, 0, 2.22, -0.75);
   for (const ex of [-0.07, 0.07]) {
    addM(pil, new T.OctahedronGeometry(0.038, 0), glowMagenta, ex, 2.06, -0.98, 0, 0, 0, false);
   }
   addCylCol(px0, shZ + pz0, 0.68, shY + 10.0, shY);
  }
  addM(shrine, new T.ConeGeometry(1.15, 7.5, 6), matDarkObsidian, 0, 22.8, 0);
  addM(shrine, new T.OctahedronGeometry(0.55, 0), glowMagenta, 0, 27.1, 0, 0, 0, 0, false);

  addM(shrine, new T.CylinderGeometry(2.3, 2.7, 0.36, 8), matDarkObsidian, 0, 0.42, 0);
  addM(shrine, new T.BoxGeometry(2.35, 1.05, 1.35), matDarkObsidian, 0, 1.12, 0);
  addM(shrine, new T.BoxGeometry(2.55, 0.18, 1.55), matBone, 0, 1.72, 0);
  for (let sk = 0; sk < 8; sk++) {
   const sa = (sk / 8) * TAU;
   addM(shrine, new T.OctahedronGeometry(0.16, 0), matBone, cos(sa) * 2.05, 0.72, sin(sa) * 2.05);
   addM(shrine, new T.ConeGeometry(0.07, 0.32, 5), sk % 2 ? glowCyan : glowMagenta, cos(sa) * 2.05, 1.02, sin(sa) * 2.05, 0, 0, 0, false);
  }
  addBoxCol(-1.35, 1.35, shZ - 0.85, shZ + 0.85, shY + 2.2, shY);

  weepingEffigy = new T.Group();
  weepingEffigy.position.set(0, 4.4, -1.35);
  shrine.add(weepingEffigy);
  addM(weepingEffigy, new T.ConeGeometry(0.88, 3.4, 6), matDarkObsidian, 0, -0.3, 0, PI, 0, 0);
  addM(weepingEffigy, new T.DodecahedronGeometry(0.52, 0), matBone, 0, 1.75, 0.12).scale.set(0.78, 1.32, 0.88);
  for (let cr = -3; cr <= 3; cr++) {
   addM(weepingEffigy, new T.ConeGeometry(0.06, 0.95 + (3 - abs(cr)) * 0.25, 4), matBone, cr * 0.16, 2.65, 0.05, 0, 0, -cr * 0.16);
  }
  for (const s of [-1, 1]) {
   addM(weepingEffigy, new T.OctahedronGeometry(0.09, 0), glowMagenta, s * 0.16, 1.82, 0.52, 0, 0, 0, false);
   addM(weepingEffigy, new T.BoxGeometry(0.04, 0.85, 0.04), glowCyan, s * 0.16, 1.32, 0.50, 0, 0, 0, false);
   for (let w = 0; w < 3; w++) {
    addM(weepingEffigy, new T.ConeGeometry(0.16, 3.2 - w * 0.45, 4), matBone, s * (1.35 + w * 0.35), 1.45 - w * 0.42, -0.25, 0.2, 0, -s * (0.95 + w * 0.24));
   }
  }
  for (let e = 0; e < 7; e++) {
   const eyeGrp = new T.Group();
   const sclera = addM(eyeGrp, new T.OctahedronGeometry(0.32, 0), matBone, 0, 0, 0, 0, 0, 0, false);
   sclera.scale.set(1.25, 0.82, 0.75);
   addM(eyeGrp, new T.OctahedronGeometry(0.18, 0), e % 2 ? glowMagenta : glowCyan, 0, 0, 0.22, 0, 0, 0, false);
   addM(eyeGrp, new T.BoxGeometry(0.05, 0.28, 0.08), matDarkObsidian, 0, 0, 0.33, 0, 0, 0, false);
   weepingEffigy.add(eyeGrp);
   shrineEyes.push({ grp: eyeGrp, ang: (e / 7) * TAU });
  }
 }

 // ==================== 3. MASSIVELY POPULATED & WILDLY VARIED MULTI-ART-STYLE CORAL REEF (~2,280+ CORAL ITEMS!) ====================
 const reefGroup = new T.Group();
 scene.add(reefGroup);

 // Style Materials Inventory:
 const matToonCoralPink  = makeCelToonMat(0xff2e9a, 0xffe63b);
 const matToonCoralTeal  = makeCelToonMat(0x00e8c6, 0xff2ad4);
 const matToonCoralAmber = makeCelToonMat(0xff8c1a, 0x00ffe5);
 const matStainedGlass   = new T.MeshStandardMaterial({ map: stainedGlassTex, emissiveMap: stainedGlassTex, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.3, flatShading: true });
 const matPolkaWoodcut   = new T.MeshStandardMaterial({ map: polkaWoodcutTex, emissiveMap: polkaWoodcutTex, emissive: 0xffffff, emissiveIntensity: 0.65, roughness: 0.55, flatShading: true });
 const matPixelFan       = new T.MeshBasicMaterial({ map: pixelFanSpriteTex, alphaTest: 0.5, side: T.DoubleSide });
 const matWireNeonPink   = new T.MeshBasicMaterial({ color: 0xff2ad4, wireframe: true });
 const matWireNeonLime   = new T.MeshBasicMaterial({ color: 0x8cff24, wireframe: true });
 const matVoxelCyan      = new T.MeshStandardMaterial({ color: 0x00f5d4, emissive: 0x00665c, roughness: 0.35, flatShading: true });
 const matVoxelCoral     = new T.MeshStandardMaterial({ color: 0xff3b7f, emissive: 0x780c36, roughness: 0.35, flatShading: true });
 const matVoxelGold      = new T.MeshStandardMaterial({ color: 0xffc824, emissive: 0x704800, roughness: 0.35, flatShading: true });

 function pickReefCoord(padAve = 5.3) {
  // Concentrate the vibrant 6-style coral gardens along the sunken city terraces (|x| <= 23.5, with natural transition clumps to 27m),
  // while the rest of the outer sea reef on either side is blanketed in thick brown seaweed & misty hazel water!
  const spanX = rand() < 0.88 ? 22.8 : 27.2;
  let cx = rnd(-spanX, spanX), cz = rnd(-60, 66.5);
  if (abs(cx) < padAve && cz > -50 && cz < 68) cx += (cx >= 0 ? (padAve + rnd(0.8, 4.8)) : -(padAve + rnd(0.8, 4.8)));
  if (hypot(cx, cz + 54.0) < 9.5) cx += (cx >= 0 ? 10.2 : -10.2);
  const rimZ = trenchRimZ(cx);
  if (cz < rimZ - 1.5) cz = rimZ + rnd(0.5, 12.0);
  return [cx, seabedH(cx, cz), cz];
 }

 // A. 430 Sculpted Multi-Part Hero Reef Formations spanning ALL 6 Distinct Art Styles!
 const sporeCloudPositions = [];
 for (let i = 0; i < 430; i++) {
  const [cx, cy, cz] = pickReefCoord(5.4);
  const style = i % 8;
  const cg = new T.Group();
  cg.position.set(cx, cy - 0.10, cz);
  const sc = rnd(0.85, 2.25);
  cg.scale.setScalar(sc);

  if (style === 0) {
   // STYLE A (Cel-Shaded Comic-Ink): Towering Pagoda Lotus Table-Coral & Horned Staghorns!
   const tm = (i & 1) ? matToonCoralPink : matToonCoralTeal;
   for (let t = 0; t < 4; t++) {
    addM(cg, new T.CylinderGeometry(1.05 - t * 0.18, 0.20, 0.18, 7), tm, sin(t) * 0.18, 0.4 + t * 0.48, cos(t) * 0.15, 0, t * 0.8, 0, false);
   }
   addM(cg, new T.OctahedronGeometry(0.24, 0), glowGold, 0, 2.35, 0, 0, 0, 0, false);
  } else if (style === 1) {
   // STYLE B1 (Retro 16-Bit Pixel-Art Crossed Sprite Billboards): Giant Pixel Gorgonian Lace Sea-Fans!
   const fh = rnd(1.8, 3.2);
   addM(cg, new T.PlaneGeometry(fh, fh), matPixelFan, 0, fh * 0.48, 0, 0, rnd(0, PI), 0, false);
   addM(cg, new T.PlaneGeometry(fh, fh), matPixelFan, 0, fh * 0.48, 0, 0, rnd(0, PI) + PI / 2, 0, false);
   swayingKelpAndFans.push({ grp: cg, seed: i * 0.55 });
  } else if (style === 2) {
   // STYLE B2 (Chunky Stepped Voxel-Block Reef Architecture): Minecraft/Voxel Coral Arches & Pixel Castles!
   const vm = (i % 3 === 0) ? matVoxelCyan : (i % 3 === 1 ? matVoxelCoral : matVoxelGold);
   for (let vx0 = -1; vx0 <= 1; vx0++) {
    const colH = 2 + ((i + vx0 + 3) % 4);
    for (let vy0 = 0; vy0 < colH; vy0++) {
     addM(cg, new T.BoxGeometry(0.44, 0.44, 0.44), vm, vx0 * 0.46, 0.22 + vy0 * 0.45, ((vy0 + vx0) & 1) * 0.22, 0, 0, 0, false);
    }
    addM(cg, new T.BoxGeometry(0.28, 0.28, 0.28), glowCyan, vx0 * 0.46, 0.28 + colH * 0.45, 0, 0, 0, 0, false);
   }
  } else if (style === 3) {
   // STYLE C (Stained-Glass Cathedral Mosaic): Glowing Rose-Window Brain-Coral Domes & Barrel Sponges!
   const dome = addM(cg, new T.DodecahedronGeometry(0.92, 1), matStainedGlass, 0, 0.52, 0, 0, rnd(0, TAU), 0, false);
   dome.scale.set(1.2, 0.85, 1.15);
   addM(cg, new T.TorusGeometry(0.72, 0.06, 5, 10), matDarkObsidian, 0, 0.52, 0, PI / 2, 0, 0, false);
  } else if (style === 4) {
   // STYLE D (Iridescent Soap-Bubble Fresnel Glass): Giant Breathing Pearl-Clams & Opalescent Glass Lotuses!
   const lowerShell = addM(cg, new T.CylinderGeometry(0.95, 0.55, 0.28, 7), matToonCoralAmber, 0, 0.18, 0, 0, 0, 0, false);
   lowerShell.scale.set(1.25, 1, 0.92);
   const upperShell = addM(cg, new T.SphereGeometry(0.92, 7, 4, 0, TAU, 0, PI * 0.48), matIridescentGlass, 0, 0.35, -0.32, -0.55, 0, 0, false);
   const pearl = addM(cg, new T.OctahedronGeometry(0.32, 1), matIridescentGlass, 0, 0.56, 0.08, 0, 0, 0, false);
   addM(pearl, new T.OctahedronGeometry(0.16, 0), glowCyan, 0, 0, 0, 0, 0, 0, false);
   clamPearls.push({ upperShell, pearl, seed: i * 1.3 });
  } else if (style === 5) {
   // STYLE E (Sacred-Geometry Haeckel Wireframe & Romanesco Fractal Spirals):
   const wm = (i & 1) ? matWireNeonPink : matWireNeonLime;
   for (let k = 0; k < 7; k++) {
    const ka = k * 0.95, kr = 0.12 + k * 0.08, ky = 0.25 + k * 0.28;
    addM(cg, new T.ConeGeometry(0.36 - k * 0.03, 0.65, 5), wm, cos(ka) * kr, ky, sin(ka) * kr, 0.2, ka, 0, false);
   }
   addM(cg, new T.IcosahedronGeometry(0.45, 0), matIridescentGlass, 0, 2.25, 0, 0, 0, 0, false);
  } else if (style === 6) {
   // STYLE F1 (Polka-Dot Woodcut Bioluminescent Sea-Mushroom Trees + Pointillist Spore Halos!):
   addM(cg, new T.CylinderGeometry(0.14, 0.24, 1.65, 6), matBone, 0, 0.82, 0, 0, 0, 0.08, false);
   const cap = addM(cg, new T.ConeGeometry(1.15, 0.68, 8), matPolkaWoodcut, 0.06, 1.78, 0, 0, 0, 0.08, false);
   cap.scale.set(1.1, 0.85, 1.1);
   for (let sp = 0; sp < 8; sp++) {
    const sa = (sp / 8) * TAU;
    sporeCloudPositions.push(cx + cos(sa) * 1.2 * sc, cy + (1.4 + rnd(-0.4, 0.8)) * sc, cz + sin(sa) * 1.2 * sc);
   }
  } else {
   // STYLE F2 (Towering Swaying Multi-Ribbon Bioluminescent Kelp & Crinoid Feather-Lilies!):
   const kh = rnd(5.2, 11.5);
   for (let seg = 0; seg < 6; seg++) {
    addM(cg, new T.BoxGeometry(0.20, kh / 6, 0.08), matToonCoralTeal, sin(seg) * 0.14, (seg + 0.5) * (kh / 6), 0, 0, seg * 0.55, 0, false);
    addM(cg, new T.ConeGeometry(0.28, 0.95, 4), (seg & 1) ? glowCyan : glowLime, 0.26, (seg + 0.6) * (kh / 6), 0, 0, 0, -0.85, false);
   }
   swayingKelpAndFans.push({ grp: cg, seed: i * 0.7 });
  }
  reefGroup.add(cg);
 }

 // Pointillist Glowing Spore-Halo Cloud around the Reef Mushroom Trees!
 if (sporeCloudPositions.length > 0) {
  const spGeo = new T.BufferGeometry();
  spGeo.setAttribute('position', new T.Float32BufferAttribute(sporeCloudPositions, 3));
  scene.add(new T.Points(spGeo, new T.PointsMaterial({ color: 0xffe63b, size: 0.34, transparent: true, opacity: 0.88, blending: T.AdditiveBlending, depthWrite: false })));
 }

 // B. 1,850 GPU-Instanced Reef Carpet Items across 5 Distinct Art-Style Meshes (Zero FPS Hit, Lush Reef Floor Coverage!)
 {
  const dummy = new T.Object3D();
  const instConfigs = [
   // 1. 450 Cel-Shaded Toon Coral Horns
   { count: 450, geo: new T.ConeGeometry(0.26, 1.55, 5), mat: matToonCoralPink, syMin: 0.7, syMax: 2.2 },
   // 2. 400 Voxel-Cube Stepped Coral Pillars
   { count: 400, geo: new T.BoxGeometry(0.42, 1.15, 0.42), mat: matVoxelCyan, syMin: 0.6, syMax: 2.4 },
   // 3. 350 Stained-Glass Mosaic Reef Boulders
   { count: 350, geo: new T.DodecahedronGeometry(0.48, 0), mat: matStainedGlass, syMin: 0.7, syMax: 1.7 },
   // 4. 350 Neon Sacred-Geometry Wireframe Sea-Crystals
   { count: 350, geo: new T.OctahedronGeometry(0.44, 0), mat: matWireNeonLime, syMin: 0.9, syMax: 2.5 },
   // 5. 300 Iridescent Fresnel Soap-Bubble Sea-Pods
   { count: 300, geo: new T.IcosahedronGeometry(0.38, 0), mat: matIridescentGlass, syMin: 0.8, syMax: 2.0 }
  ];
  instConfigs.forEach((ic) => {
   const im = new T.InstancedMesh(ic.geo, ic.mat, ic.count);
   for (let i = 0; i < ic.count; i++) {
    const [ix, iy, iz] = pickReefCoord(4.9);
    const sx = rnd(0.65, 1.65), sy = rnd(ic.syMin, ic.syMax);
    dummy.position.set(ix, iy + sy * 0.32, iz);
    dummy.rotation.set(rnd(-0.28, 0.28), rnd(0, TAU), rnd(-0.28, 0.28));
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
   }
   im.instanceMatrix.needsUpdate = true;
   reefGroup.add(im);
  });
 }

 // ==================== 3A-BLEND. MULTI-ART-STYLE REEF-TO-BROWN-SEAWEED ECOTONE & SUNKEN BUILDING OVERGROWTH ====================
 // Bridges the clashing 6-style coral reef artwork organically into the surrounding brown seaweed forest across |x| = 6.5m..32m:
 // cel-shaded comic-ink bull-kelp, 16-bit pixel brown bladder-wrack sprites, tortoiseshell-amber stained-glass kelp pods,
 // sepia-woodcut kelp mushrooms, brown voxel kelp blocks, coral-encrusted kelp holdfasts, and creeping kelp vines on the buildings!
 const reefKelpBlendGroup = new T.Group();
 scene.add(reefKelpBlendGroup);
 let updateOutreef;
 {
  const matToonKelpUmber  = makeCelToonMat(0x5c3a11, 0xc99238);
  const matToonKelpOlive  = makeCelToonMat(0x473610, 0x9e7424);
  const matPixelBrownFan  = new T.MeshBasicMaterial({ map: pixelBrownWrackTex, alphaTest: 0.5, side: T.DoubleSide });
  const matAmberKelpGlass = new T.MeshStandardMaterial({ map: amberKelpGlassTex, emissiveMap: amberKelpGlassTex, emissive: 0xffd28a, emissiveIntensity: 0.34, roughness: 0.38, flatShading: true });
  const matSepiaWoodcut   = new T.MeshStandardMaterial({ map: sepiaWoodcutTex, emissiveMap: sepiaWoodcutTex, emissive: 0xdba858, emissiveIntensity: 0.28, roughness: 0.6, flatShading: true });
  const matVoxelUmber     = new T.MeshStandardMaterial({ color: 0x593912, emissive: 0x1f1204, roughness: 0.5, flatShading: true });
  const matVoxelHazel     = new T.MeshStandardMaterial({ color: 0x8a5f22, emissive: 0x2b1b06, roughness: 0.45, flatShading: true });
  const matWireBronze     = new T.MeshBasicMaterial({ color: 0xc48f36, wireframe: true });

  function pickBlendZoneCoord() {
   // Concentrated across the coral-to-seaweed ecotone belt (|x| in [8.5, 29.5], z in [-52, 71]) & outer brink lip!
   const side = rand() < 0.5 ? -1 : 1;
   let bx = side * rnd(8.5, 29.5);
   let bz = rnd(-54.0, 71.0);
   if (rand() < 0.16) {
    bx = rnd(-26.0, 26.0);
    bz = rnd(54.0, 71.5);
    if (hypot(bx, bz - 65.8) < 6.8) bx += (bx >= 0 ? 7.2 : -7.2);
   }
   if (hypot(bx, bz + 54.0) < 9.8) bx += side * 9.5;
   const rim = trenchRimZ(bx);
   if (bz < rim + 0.6) bz = rim + rnd(0.8, 8.0);
   return [bx, seabedH(bx, bz), bz];
  }

  // 1. 280 Sculpted Multi-Art-Style Brown-Seaweed & Coral-Symbiote Hybrid Formations!
  for (let i = 0; i < 280; i++) {
   const [bx, by, bz] = pickBlendZoneCoord();
   const bg = new T.Group();
   bg.position.set(bx, by - 0.12, bz);
   const sc = rnd(0.95, 2.35);
   bg.scale.setScalar(sc);
   const st = i % 6;

   if (st === 0) {
    // Style A Bridge: Cel-Shaded Comic-Ink Bull-Kelp Whip & Floating Pneumatocyst Bulb + Symbiotic Coral Polyp Ring!
    const km = (i & 1) ? matToonKelpUmber : matToonKelpOlive;
    for (let s = 0; s < 5; s++) {
     addM(bg, new T.CylinderGeometry(0.11 + s * 0.03, 0.09 + s * 0.02, 0.72, 6), km, sin(s * 0.5) * 0.18, 0.34 + s * 0.66, cos(s * 0.4) * 0.12, 0.12, s * 0.5, 0.1, false);
    }
    addM(bg, new T.SphereGeometry(0.38, 7, 5), km, 0.24, 3.65, 0.12, 0, 0, 0, false);
    for (let f = 0; f < 3; f++) {
     addM(bg, new T.ConeGeometry(0.28, 1.85, 4), km, 0.35 + f * 0.18, 3.95, (f - 1) * 0.24, 0, 0, -0.95 - f * 0.18, false);
    }
    // Small cel-shaded coral shelf fused onto the kelp holdfast!
    addM(bg, new T.CylinderGeometry(0.62, 0.22, 0.16, 6), (i & 1) ? matToonCoralAmber : matToonCoralTeal, 0, 0.36, 0, 0, 0, 0, false);
    swayingKelpAndFans.push({ grp: bg, seed: i * 0.63 });
   } else if (st === 1) {
    // Style B1 Bridge: Retro 16-Bit Pixel-Art Brown Bladder-Wrack Crossed Sprite Billboards!
    const fh = rnd(2.2, 4.2);
    addM(bg, new T.PlaneGeometry(fh, fh), matPixelBrownFan, 0, fh * 0.46, 0, 0, rnd(0, PI), 0, false);
    addM(bg, new T.PlaneGeometry(fh, fh), matPixelBrownFan, 0, fh * 0.46, 0, 0, rnd(0, PI) + PI / 2, 0, false);
    swayingKelpAndFans.push({ grp: bg, seed: i * 0.41 });
   } else if (st === 2) {
    // Style B2 Bridge: Stepped Voxel Brown-Kelp & Coral-Polyp Overgrown Pillars!
    for (let vx0 = -1; vx0 <= 1; vx0++) {
     const ch = 3 + ((i + vx0 + 3) % 4);
     for (let vy0 = 0; vy0 < ch; vy0++) {
      const vm = ((vy0 + vx0) & 1) ? matVoxelUmber : matVoxelHazel;
      addM(bg, new T.BoxGeometry(0.46, 0.46, 0.46), vm, vx0 * 0.44 + sin(vy0) * 0.12, 0.23 + vy0 * 0.45, cos(vy0) * 0.12, 0, 0, 0, false);
     }
     if (vx0 === 0) addM(bg, new T.BoxGeometry(0.28, 0.28, 0.28), matVoxelGold, 0, 0.30 + ch * 0.45, 0, 0, 0, 0, false);
    }
   } else if (st === 3) {
    // Style C Bridge: Tortoiseshell-Amber Stained-Glass Kelp Float Clusters wrapped in Brown Sargassum Ribbons!
    const pod = addM(bg, new T.DodecahedronGeometry(0.78, 1), matAmberKelpGlass, 0, 0.75, 0, 0, rnd(0, TAU), 0, false);
    pod.scale.set(0.95, 1.35, 0.95);
    for (let r = 0; r < 4; r++) {
     const ra = (r / 4) * TAU;
     addM(bg, new T.ConeGeometry(0.22, 1.75, 4), matToonKelpUmber, cos(ra) * 0.62, 0.85, sin(ra) * 0.62, sin(ra) * 0.35, 0, -cos(ra) * 0.35, false);
    }
   } else if (st === 4) {
    // Style E Bridge: Bronze-Hazel Haeckel Wireframe Kelp Bladders with Iridescent Glass Cores!
    for (let k = 0; k < 5; k++) {
     const ka = k * 1.15, ky = 0.35 + k * 0.48;
     addM(bg, new T.OctahedronGeometry(0.42 - k * 0.04, 0), matWireBronze, cos(ka) * 0.22, ky, sin(ka) * 0.22, 0, ka, 0, false);
    }
    addM(bg, new T.IcosahedronGeometry(0.30, 0), matIridescentGlass, 0, 1.35, 0, 0, 0, 0, false);
   } else {
    // Style F Bridge: Sepia-Polka Woodcut Kelp-Toadstools draped in Hanging Brown Wrack Fronds!
    addM(bg, new T.CylinderGeometry(0.16, 0.28, 1.95, 6), matToonKelpOlive, 0, 0.95, 0, 0, 0, 0.09, false);
    const cap = addM(bg, new T.ConeGeometry(1.25, 0.75, 8), matSepiaWoodcut, 0.08, 2.02, 0, 0, 0, 0.09, false);
    cap.scale.set(1.15, 0.85, 1.15);
    for (let g0 = 0; g0 < 5; g0++) {
     const ga = (g0 / 5) * TAU;
     addM(bg, new T.BoxGeometry(0.12, 0.95, 0.05), matToonKelpUmber, cos(ga) * 0.92, 1.42, sin(ga) * 0.92, 0, ga, 0.15, false);
    }
   }
   reefKelpBlendGroup.add(bg);
  }

  // 2. Creeping Brown Kelp Vines & Hanging Sargassum Garlands Draped Directly Over the 12 Sunken Stone Buildings & 3 Aqueduct Bridges!
  BUILDINGS.forEach((b, idx) => {
   const baseY = seabedH(b.x, b.z) - 0.35;
   const vg = new T.Group();
   vg.position.set(b.x, baseY, b.z);
   vg.rotation.set(0, b.rotY || 0, b.tiltZ || 0);
   // Outer wall & corner column brown-kelp vine wraps + roof-edge hanging sargassum fringes
   const outerSide = b.x < 0 ? -1 : 1;
   for (let c = 0; c < 5; c++) {
    const vz0 = lerp(-b.d * 0.48, b.d * 0.48, c / 4.0);
    const vh = rnd(b.h * 0.55, b.h + 2.4);
    addM(vg, new T.CylinderGeometry(0.16, 0.32, vh, 5), (c & 1) ? matToonKelpUmber : matToonKelpOlive, outerSide * (b.w * 0.52), vh * 0.5, vz0, 0, 0, -outerSide * 0.06, false);
    addM(vg, new T.PlaneGeometry(2.2, 2.6), matPixelBrownFan, outerSide * (b.w * 0.56), min(b.h, vh) * 0.72, vz0, 0, PI / 2, 0, false);
   }
   reefKelpBlendGroup.add(vg);
   swayingKelpAndFans.push({ grp: vg, seed: idx * 1.1 });
  });

  for (const [az, ayLift] of [[28.2, 10.6], [10.8, 12.2], [-7.0, 13.5]]) {
   const topY = seabedH(0, az) + ayLift;
   for (let gx = -8.4; gx <= 8.4; gx += 2.1) {
    if (abs(gx) < 2.2) continue; // Keep central arch headroom clear while draping flanks in hanging brown kelp!
    const hg = new T.Group();
    const dropL = rnd(2.2, 4.8) * (0.6 + abs(gx) / 10.0);
    hg.position.set(gx, topY - 0.5, az + (gx > 0 ? 1.65 : -1.65));
    addM(hg, new T.ConeGeometry(0.32, dropL, 5), matToonKelpUmber, 0, -dropL * 0.5, 0, PI, 0, 0, false);
    addM(hg, new T.PlaneGeometry(1.8, dropL), matPixelBrownFan, 0, -dropL * 0.48, 0, 0, gx * 0.7, 0, false);
    reefKelpBlendGroup.add(hg);
    swayingKelpAndFans.push({ grp: hg, seed: gx + az });
   }
  }
 // Satellites of the city reef grow on exposed patches of sea floor. Cells
 // are stable on return, their edges hidden behind three bands of fronds.
 updateOutreef=(()=>{
   const salt=(x,z)=>Math.imul(x,881677)^Math.imul(z,6317553)^0xfc112485;
   let seed=0;
   const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const pose=new T.Object3D();
   const mesh=(shape,mat,count)=>{
     const shell=mat.clone();
     shell.onBeforeCompile=(shader)=>{
       shader.vertexShader='varying float vSeaRange;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vSeaRange=length(mvPosition.xyz);');
       shader.fragmentShader='varying float vSeaRange;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(smoothstep(45.,67.,vSeaRange)>fract(52.982*fract(dot(gl_FragCoord.xy,vec2(0.0671,0.00584)))))discard;');
     };
     shell.customProgramCacheKey=()=> 'outreef';
     const m=new T.InstancedMesh(shape,shell,count);
     m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(m);return m;
   };
   const hold=mesh(new T.DodecahedronGeometry(1,0),matAmberKelpGlass,420);
   const lace=mesh(new T.PlaneGeometry(1,1),matPixelFan,1100);
   const basin=mesh(new T.CylinderGeometry(1,.23,.41,9),matStainedGlass,740);
   const nail=mesh(new T.CylinderGeometry(.048,.135,1,6),matBone,740);
   const crown=mesh(new T.ConeGeometry(1,.6,8),matSepiaWoodcut,740);
   const beds=[hold,lace,basin,nail,crown];
   function put(m,x,y,z,w,h,d,ry,rz){
     if(m.count===m.instanceMatrix.array.length/16)return;
     pose.position.set(x,y,z);pose.scale.set(w,h,d);
     pose.rotation.set(0,ry,rz);pose.updateMatrix();m.setMatrixAt(m.count++,pose.matrix);
   }
   let lx=Infinity,lz=Infinity;
   return function(x,z){
     const cx=floor(x/21),cz=floor(z/21);
     if(cx===lx&&cz===lz)return;
     lx=cx;lz=cz;
     for(const m of beds)m.count=0;
     for(let ax=cx-4;ax<=cx+4;ax++)for(let az=cz-4;az<=cz+4;az++){
       seed=salt(ax,az);r();r();r();
       const u=21*(ax+.11+.78*r()),v=21*(az+.11+.78*r());
       if(hypot(u+71,v-45)<8||(abs(u)<32&&v<78)||v<trenchRimZ(u)+16||hypot(u-cx*21-10.5,v-cz*21-10.5)>94)continue;
       const size=.65+r()*.85,bloom=r();
       for(let i=0;i<5;i++){
         const k=r()*TAU,rad=(i?1+r()*4:0)*size;
         const sx=u+cos(k)*rad,sz=v+sin(k)*rad;
         const h=seabedH(sx,sz),s=size*(i?.38+.54*r():1.24);
         put(hold,sx,h+.15*s,sz,1.25*s,.81*s,s,k,r()*.4);
         if(i===0||r()<.43){
           const w=s*(2.45+r()*1.43);
           for(let j=0;j<2;j++)put(lace,sx,h+.5*w,sz,w*.92,w,1,k+j*PI/2,.11);
         }
         if(bloom>.57||i===1){
           for(let j=0;j<3;j++){
             const a=k+j*2.15;
             put(basin,sx+cos(a)*.38*s,h+(.65+j*.32)*s,sz+sin(a)*.38*s,s*(1-.17*j),s*.56,s*(1-.17*j),a,.12);
           }
         }else{
           const scale=(1.55+r())*s;
           put(nail,sx,h+scale*.5,sz,s,scale,s,k,.07);
           put(crown,sx,h+scale,sz,s*1.06,s*.9,s,k,.07);
         }
       }
     }
     for(const m of beds){m.instanceMatrix.needsUpdate=true;m.visible=m.count>0;}
   }
 })();

 }

 // Moving forest, four instanced layers plus one cloud of silt.
 const seaweedEdgeGroup = new T.Group();
 scene.add(seaweedEdgeGroup);
 const hazelMistGroup = new T.Group();
 scene.add(hazelMistGroup);
 const updateForest = (()=>{
  // Procedural Multi-Plane 3D Crossed / Rosette Seaweed Geometry Builder (Thick Silhouette from Every Viewing Angle!)
  function makeCrossedSeaweedGeo(numPlanes, segY, width, height, curlAmp, radialFlare) {
   const vertsPerPlane = (segY + 1) * 2;
   const trisPerPlane = segY * 2;
   const posArr = new Float32Array(numPlanes * vertsPerPlane * 3);
   const nrmArr = new Float32Array(numPlanes * vertsPerPlane * 3);
   const uvArr  = new Float32Array(numPlanes * vertsPerPlane * 2);
   const idxArr = new Uint16Array(numPlanes * trisPerPlane * 3);
   let vi = 0, ui = 0, ii = 0;

   for (let p = 0; p < numPlanes; p++) {
    const ang = radialFlare > 0.01 ? (p / numPlanes) * TAU : (p / numPlanes) * PI;
    const ca = cos(ang), sa = sin(ang);
    const nx = -sa, nz = ca;
    const baseV = p * vertsPerPlane;

    for (let j = 0; j <= segY; j++) {
     const v = j / segY;
     const y = v * height;
     const profile = 0.36 + 0.80 * sin(pow(v, 0.62) * PI * 0.93);
     const halfW = width * 0.5 * profile;
     const curl = sin(v * 4.4 + p * 1.85) * curlAmp * v;
     const lean = radialFlare * pow(v, 0.85);
     const ox = nx * (curl + lean);
     const oz = nz * (curl + lean);

     for (let side = 0; side < 2; side++) {
      const s = side === 0 ? -halfW : halfW;
      posArr[vi]     = ca * s + ox;
      posArr[vi + 1] = y;
      posArr[vi + 2] = sa * s + oz;
      nrmArr[vi]     = nx * 0.92;
      nrmArr[vi + 1] = 0.38;
      nrmArr[vi + 2] = nz * 0.92;
      vi += 3;
      uvArr[ui]     = side;
      uvArr[ui + 1] = v;
      ui += 2;
     }

     if (j < segY) {
      const r0 = baseV + j * 2, r1 = r0 + 1, r2 = r0 + 2, r3 = r0 + 3;
      idxArr[ii++] = r0; idxArr[ii++] = r1; idxArr[ii++] = r2;
      idxArr[ii++] = r1; idxArr[ii++] = r3; idxArr[ii++] = r2;
     }
    }
   }
   const geo = new T.BufferGeometry();
   geo.setAttribute('position', new T.BufferAttribute(posArr, 3));
   geo.setAttribute('normal', new T.BufferAttribute(nrmArr, 3));
   geo.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
   geo.setIndex(new T.BufferAttribute(idxArr, 1));
   return geo;
  }

  // GPU Vertex-Swaying Brown Seaweed & Kelp Curtain Shader blended directly into Misty Hazel Edge Water!
  function makeBrownSeaweedMat(tex, hexTint, hexRim, swayAmp, alphaCut) {
   return new T.ShaderMaterial({
    fog: false,
    side: T.DoubleSide,
    transparent: false,
    uniforms: {
     uTex: { value: tex },
     uTint: { value: new T.Color(hexTint) },
     uRim: { value: new T.Color(hexRim) },
     uHazelCol: { value: new T.Color(0x5e4820) },
     uSway: { value: swayAmp },
     uAlphaCut: { value: alphaCut },
     uTime,
     uHazelEdge
    },
    vertexShader: `
     uniform float uTime, uSway;
     varying vec2 vUv;
     varying vec3 vWPos;
     varying vec3 vWNorm;
     varying float vRootRange;
     void main(){
      vUv = uv;
      vec4 localP = vec4(position, 1.0);
      vec3 localN = normal;
      vRootRange = 0.0;
      #ifdef USE_INSTANCING
       vRootRange = length(instanceMatrix[3].xz - cameraPosition.xz);
       localP = instanceMatrix * localP;
       localN = mat3(instanceMatrix) * localN;
      #endif
      vec4 wp = modelMatrix * localP;
      float flex = clamp(vUv.y, 0.0, 1.0); flex=flex*.92+.035;
      float sway1 = sin(uTime * 1.25 + wp.x * 0.16 + wp.z * 0.14) * uSway * flex;
      float sway2 = cos(uTime * 1.85 - wp.z * 0.21 + wp.x * 0.11) * (uSway * 0.55) * flex * flex;
      wp.x += sway1 + sway2 * 0.5;
      wp.z += sway2 - sway1 * 0.35;
      vWPos = wp.xyz;
      vWNorm = normalize(mat3(modelMatrix) * localN);
      gl_Position = projectionMatrix * viewMatrix * wp;
     }`,
    fragmentShader: `
     uniform sampler2D uTex;
     uniform vec3 uTint, uRim, uHazelCol;
     uniform float uAlphaCut, uTime, uHazelEdge;
     varying vec2 vUv;
     varying vec3 vWPos;
     varying vec3 vWNorm;
     varying float vRootRange;
     void main(){
      vec4 tx = texture2D(uTex, vUv);
      if (tx.a < uAlphaCut) discard;
      vec3 N = normalize(vWNorm);
      vec3 V = normalize(cameraPosition - vWPos);
      float ndl = dot(N, normalize(vec3(0.25, 0.88, 0.22))) * 0.5 + 0.5;
      float patchVar = 0.72 + 0.39 * (0.5 + 0.5 * sin(vWPos.x * 0.23 + vWPos.z * 0.19));
      vec3 kelpBase = tx.rgb * uTint * patchVar * (0.48 + ndl * 0.78);
      // Warm backlit golden-hazel kelp edge translucency
      float fres = pow(max(0.0, 1.0 - abs(dot(N, V))), 1.85);
      kelpBase += uRim * (fres * 0.42 + smoothstep(0.55, 1.0, vUv.y) * 0.16);

      // Distance to the root is shared by all vertices, including the canopy.
      // Ordered coverage keeps depth writes without sorting hundreds of blades.
      float dist = length(cameraPosition - vWPos);
      float fade = (1.0 - smoothstep(45.0, 66.0, vRootRange)) * smoothstep(0.85, 2.32, dist);
      float grain = fract(52.982 * fract(dot(floor(gl_FragCoord.xy),vec2(0.06711056,0.00583715))));
      if (fade <= grain) discard;
      vec3 water = uHazelCol * (0.86 + 0.22 * smoothstep(0.0, 24.0, vWPos.y));
      float mistF = 1.0 - exp(-dist * mix(0.023, 0.045, uHazelEdge));
      vec3 col = mix(kelpBase, water, mistF);
      gl_FragColor = vec4(floor(col * 16.0 + 0.5) / 16.0, 1.0);
     }`
   });
  }

  const matGiantBrownKelp = makeBrownSeaweedMat(longWrack, 0xd4a45a, 0x9e7128, 1.15, 0.25);
  const matBushySargassum = makeBrownSeaweedMat(shortWrack, 0xb8863d, 0x875e1e, 0.65, 0.25);
  const matCanopyWrack    = makeBrownSeaweedMat(shortWrack, 0xc99649, 0xa87a2c, 1.45, 0.25);
  const matHazelMistBank = new T.ShaderMaterial({
   fog: false,
   transparent: true,
   depthWrite: false,
   side: T.DoubleSide,
   uniforms: { uTime, uHazelEdge },
   vertexShader: `
    varying vec2 vUv;
    varying vec3 vWPos;
    void main(){
     vUv = uv;
     vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
     vWPos = wp.xyz;
     gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
   fragmentShader: `
    uniform float uTime, uHazelEdge;
    varying vec2 vUv;
    varying vec3 vWPos;
    void main(){
     float edgeSoft = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159) * smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
     float n1 = sin(vUv.x * 5.5 + uTime * 0.38 + vWPos.z * 0.06) * cos(vUv.y * 4.5 - uTime * 0.26 + vWPos.x * 0.05);
     float n2 = sin((vUv.x + vUv.y) * 9.0 - uTime * 0.52 + vWPos.x * 0.08);
     float cloud = 0.58 + 0.26 * n1 + 0.16 * n2;
     vec3 hazelDark  = vec3(0.35, 0.265, 0.115);
     vec3 hazelLight = vec3(0.66, 0.52, 0.245);
     vec3 col = mix(hazelDark, hazelLight, clamp(cloud, 0.0, 1.0));
     float dist = length(cameraPosition - vWPos);
     // Fade very close planes (<3.5m) gently so walking through a mist sheet feels seamless & volumetric!
     float nearFade = smoothstep(0.8, 4.8, dist);
     float alpha = clamp(edgeSoft * cloud * (0.29 + 0.14 * uHazelEdge) * nearFade * (1.0-smoothstep(35.0,53.0,dist)), 0.0, 0.68);
     if (alpha < 0.015) discard;
     gl_FragColor = vec4(floor(col * 16.0 + 0.5) / 16.0, alpha);
    }`
  });

  // The torus is indexed by world cell. A crossing invalidates just one
  // row or column, and revisiting a cell reproduces its original clumps.
  const CELL = 14, R = 5, N = 2*R+1, COUNT = N*N;
  const limit = [12,10,5,1], moteLimit = 16;
  const mistGeo = new T.PlaneGeometry(20,39);
  mistGeo.translate(0,17,0);
  const meshes = [
   new T.InstancedMesh(makeCrossedSeaweedGeo(3,7,1,1,.14,0),matGiantBrownKelp,COUNT*limit[0]),
   new T.InstancedMesh(makeCrossedSeaweedGeo(5,4,1,1,.18,.34),matBushySargassum,COUNT*limit[1]),
   new T.InstancedMesh(makeCrossedSeaweedGeo(4,4,1,1,.22,.28),matCanopyWrack,COUNT*limit[2]),
   new T.InstancedMesh(mistGeo,matHazelMistBank,COUNT)
  ];
  meshes.forEach((m,i)=>{
   m.count=0;
   m.frustumCulled=false;
   m.instanceMatrix.setUsage(T.DynamicDrawUsage);
   (i===3?hazelMistGroup:seaweedEdgeGroup).add(m);
  });
  const moteGeo=new T.BufferGeometry();
  const motePos=new T.BufferAttribute(new Float32Array(COUNT*moteLimit*3),3).setUsage(T.DynamicDrawUsage);
  moteGeo.setAttribute('position',motePos);
  moteGeo.setDrawRange(0,0);
  const motes=new T.Points(moteGeo,new T.ShaderMaterial({
   uniforms:{uTime,uHeight:{value:240}},transparent:true,depthWrite:false,fog:false,
   vertexShader:
    'uniform float uHeight,uTime; varying vec4 vTint; void main(){'+
    'float seed=fract(dot(position,vec3(.317,.458,.293)));'+
    'float t=uTime*(.4+.7*seed), a=seed*6.283185;'+
    'vec3 p=position+vec3(1.45*sin(.65*t+a),.95*cos(.5*t+a),1.45*cos(.58*t+a*1.3));'+
    'vec4 eye=modelViewMatrix*vec4(p,1.);float d=length(eye.xyz);'+
    'vTint=vec4(mix(vec3(.62,.47,.19),vec3(.88,.73,.4),seed),.72*smoothstep(.4,2.,d)*(1.-smoothstep(21.,45.,d)));'+
    'gl_Position=projectionMatrix*eye;gl_PointSize=clamp(.18*uHeight/max(1.,-eye.z),1.,6.);}',
   fragmentShader:'varying vec4 vTint;void main(){gl_FragColor=vTint;}'
  }));
  motes.frustumCulled=false;
  hazelMistGroup.add(motes);

  const pool=Array.from({length:COUNT},()=>({
   ix:NaN,iz:NaN,visible:false,
   matrix:limit.map(n=>new Float32Array(n*16)),n:new Uint8Array(4),
   dust:new Float32Array(moteLimit*3),dustCount:0,bounds:new T.Box3()
  }));
  const dummy=new T.Object3D(), clip=new T.Frustum(), pv=new T.Matrix4();
  let state;
  function random(){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   return state/4294967296;
  }
  const range=(a,b)=>a+(b-a)*random();
  function allowed(x,z,buffer){
   if(z<trenchRimZ(x)+buffer) return false;
   if(abs(x)<15.5 && z<69) return false;
   if(hypot(x,z-65.8)<10.2 || hypot(x,z+54)<16) return false;
   if(hypot(x+71,z-45)<5.6 || hypot(x+27.5,z-18)<4 || hypot(x-28,z+15)<4.2) return false;
   return true;
  }
  function grow(cell,ix,iz){
   cell.ix=ix;cell.iz=iz;cell.n.fill(0);cell.dustCount=0;
   state=(Math.imul(ix,0x9e3779b1)^Math.imul(iz,0x85ebca77)^0x5ea71)>>>0;
   state=Math.imul(state^(state>>>16),0x7feb352d);
   state=Math.imul(state^(state>>>15),0x846ca68b);
   state^=state>>>16;
   const left=ix*CELL, front=iz*CELL, cx=left+CELL/2, cz=front+CELL/2;
   const base=seabedH(cx,max(cz,trenchRimZ(cx)+6));
   cell.bounds.min.set(cx-21,base-15,cz-21);
   cell.bounds.max.set(cx+21,base+70,cz+21);
   const ax=range(2,12),az=range(2,12),bx=range(2,12),bz=range(2,12);
   for(let k=0;k<4;k++){
    for(let i=0;i<limit[k];i++){
     // Some stalks share holdfasts. Other shoots seed the intervening water.
     const knot=(i%3!==0&&k<3);
     const x=left+(knot?clamp((i&1?ax:bx)+range(-3.4,3.4),0,14):14*random());
     const z=front+(knot?clamp((i&1?az:bz)+range(-3.4,3.4),0,14):14*random());
     if(!allowed(x,z,k===3?25:k===1?11:16))continue;
     if(k===3 && (random()<.38 || computeHazelEdgeFactor(x,z)<.3)) continue;
     const y=seabedH(x,z), edge=computeHazelEdgeFactor(x,z);
     const w=k===0?range(2.4,4.8):k===1?range(2.8,5.6):k===2?range(3.6,6.8):range(.8,1.1);
     const h=k===0?range(18,40)+14*edge:k===1?range(4.5,14):k===2?range(7.5,18.5):range(.9,1.32);
     const lean=k===0?.08:k===1?.14:k===2?.32:0;
     dummy.position.set(x,y+(k===2?range(7,34):k===1?-.5:-1.2),z);
     dummy.rotation.set(range(-lean,lean),TAU*random(),range(-lean,lean));
     dummy.scale.set(w,h,k===3?1:w);
     dummy.updateMatrix();
     dummy.matrix.toArray(cell.matrix[k],cell.n[k]++*16);
    }
   }
   for(let i=0;i<moteLimit;i++){
    const x=left+14*random(),z=front+14*random();
    if(!allowed(x,z,10))continue;
    const j=cell.dustCount++*3;
    cell.dust[j]=x;cell.dust[j+1]=seabedH(x,z)+range(.6,26);cell.dust[j+2]=z;
   }
  }
  let lastX=NaN,lastZ=NaN;
  return function updateForest(x,y,z,time,dt){
   const a=floor(x/CELL), b=floor(z/CELL);
   let dirty=false;
   if(lastX!==a || lastZ!==b){
    lastX=a;lastZ=b;
    for(let i=a-R;i<=a+R;i++)for(let j=b-R;j<=b+R;j++){
     const c=pool[((i%N+N)%N)*N+(j%N+N)%N];
     if(c.ix!==i||c.iz!==j){grow(c,i,j);dirty=true;}
    }
   }
   motes.material.uniforms.uHeight.value=canvas.height;
   cam.updateMatrixWorld();
   clip.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
   for(const c of pool){
    const dx=(c.ix+.5)*CELL-x,dz=(c.iz+.5)*CELL-z;
    const seen=dx*dx+dz*dz<77*77&&clip.intersectsBox(c.bounds);
    if(c.visible!==seen){dirty=true;c.visible=seen;}
   }
   if(!dirty)return;
   for(const m of meshes)m.count=0;
   let count=0;
   for(const c of pool){
    if(!c.visible)continue;
    for(let k=0;k<4;k++){
     const m=meshes[k],n=c.n[k];
     if(n===0)continue;
     m.instanceMatrix.array.set(c.matrix[k].subarray(0,n*16),m.count*16);
     m.count+=n;
    }
    if(c.dustCount){
     motePos.array.set(c.dust.subarray(0,c.dustCount*3),count*3);
     count+=c.dustCount;
    }
   }
   for(const m of meshes){
    m.visible=m.count>0;
    if(m.visible){m.instanceMatrix.updateRange.count=16*m.count;m.instanceMatrix.needsUpdate=true;}
   }
   motes.visible=count>0;
   moteGeo.setDrawRange(0,count);
   if(count){motePos.updateRange.count=count*3;motePos.needsUpdate=true;}
  };
 })();

 // Stratified rock growing down the scarp. Every sample is in world coordinates.
 // Wrecks and whale falls share their exact contact points with the plinths below them.
 const reefsOfStone = (() => {
  const anchors=[];
  function bed(x,z,level,rx,rz){
    anchors.push([x,z,level,rx,rz]); return level;
  }
  // A deterministic sketch of the layers left behind by old sea levels.
  function build(){
    const grain = new T.ShaderMaterial({
      uniforms:{uTime,uGothic},side:T.DoubleSide,
      vertexShader:`
        varying vec3 w,n;
        void main(){
          mat4 pose = modelMatrix * instanceMatrix;
          vec4 wp=pose*vec4(position,1.);
          mat3 ts=mat3(pose);
          n=normalize(ts*(normal/vec3(dot(ts[0],ts[0]),dot(ts[1],ts[1]),dot(ts[2],ts[2]))));
          w=wp.xyz;
          gl_Position=projectionMatrix*viewMatrix*wp;
        }`,
      fragmentShader:`
        uniform float uTime,uGothic;
        varying vec3 w,n;
        void main(){
          float d=distance(cameraPosition,w);
          vec3 N=normalize(n);
          float lit=max(.0,dot(N,normalize(vec3(-.46,.75,.53))));
          float drift=sin(w.x*.31+w.z*.12)+sin(w.z*.7+w.x*.4)*.3;
          float layer=w.y*.78+drift+sin(w.x*.03)*4.;
          float veins=pow(.5+.5*sin(layer*.8+sin(layer*1.8)*.65),8.);
          float moss=smoothstep(.52,.95,N.y)*(.6+.4*cos(w.x*.49+w.z*.86));
          float cracks=pow(abs(sin(w.x*.55+w.z*.46+sin(layer*.2)*.46)),28.);
          vec3 a=mix(vec3(.021,.035,.078),vec3(.075,.235,.265),lit);
          float fissure=sin(w.z*3.74+w.y*1.14+sin(w.x*4.30+w.y*.43))+sin(w.x*2.57-w.y*2.3+cos(w.z*2.));
          float chips=fract(52.982*fract(dot(floor(w.xy*11.+w.z*8.),vec2(0.06711056,0.00583715))));
          a*=.52+.158*sin(layer)+.12*drift+.18*veins-.21*cracks+.095*fissure+.19*chips;
          a+=moss*vec3(.031,.082,.063)*(.5+chips+.23*fissure);
          float filament=veins*smoothstep(.33,.91,sin(w.x*.34+w.z*.25+w.y*.14-uTime*.43));
          a+=vec3(.027,.192,.202)*filament*(.21+.37*uGothic);
          a*=.33+.67*smoothstep(-152.,2.,w.y);
          a+=vec3(.008,.039,.08)*smoothstep(15.,92.,d);
          float lost=max(smoothstep(53.,165.,d),1.-smoothstep(-172.,-70.,w.y));
          gl_FragColor=vec4(mix(a,vec3(.004,.007,.015),lost),1.);
        }`
    });
    // Irregular rings, erosion notches, changing axes and broken silhouettes.
    function cliff(kind){
      const verts=[], ids=[], N=kind===0?10:8;
      const rings=kind===0?[[0,1.4],[.25,1.16],[.76,.8],[.83,.74],[.93,1],[.996,.86],[1,.01]]:
        [[0,1.42],[.29,1.12],[.59,.93],[.64,.84],[.70,.88],[.90,.55],[.985,.49],[1,.02]];
      rings.forEach(([h,r],k)=>{
        for(let j=0;j<N;j++){
          const a=j*TAU/N, c=cos(a),s=sin(a);
          const noise=.83+.16*sin(74*j)+.095*sin(53*k+j*22);
          const lift=(k<rings.length-2?.013:.0)*cos(j*57+k*91);
          verts.push(c*r*noise+(1-h)*.23, h+lift, s*r*noise+(h-1)*.35);
          const v=k*N+j,u=k*N+(j+1)%N;
          if(k)ids.push(v-N,v,u, v-N,u,u-N);
        }
      });
      const a=new T.BufferGeometry();
      a.setAttribute('position',new T.Float32BufferAttribute(verts,3));
      a.setIndex(ids);
      const b=a.toNonIndexed(); b.computeVertexNormals(); a.dispose();return b;
    }
    const dummy=new T.Object3D(), bodies=[0,1].map(i=>{
      const m=new T.InstancedMesh(cliff(i),grain,800);
      m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(m);return m;
    });
    function pillar(k,x,y,z,rx,rz,h,angle=0,lean=0){
      const m=bodies[k];dummy.position.set(x,y,z);dummy.rotation.set(0,angle,lean);
      dummy.scale.set(rx,h,rz);dummy.updateMatrix();
      m.setMatrixAt(m.count++,dummy.matrix);
    }
    let last=NaN;
    return function(x,y,z){
      const near=z<135;
      for(const m of bodies)m.visible=near;
      if(!near)return;
      const cell=floor(x/30);
      if(cell===last)return;
      last=cell;
      for(const m of bodies)m.count=0;
      for(const [wx,wz,wy,rx,rz] of anchors){
        if(abs(wx-x)>220)continue;
        pillar(0,wx,wy-205,wz,rx,rz,205);
        pillar(1,wx-rx*.44,wy-145,wz+rz*.48,rx*.66,rz*.62,142,.21);
      }
      for(let i=cell-7;i<=cell+7;i++){
        let state=Math.imul(i^0x5be8c29d,0x9e3779b1);
        const r=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
        for(let j=0;j<6;j++){
          const sx=i*30+j*5+r()*3,sz=trenchRimZ(sx);
          const tier=r(), top=-3-47*tier;
          const reach=7+r()*7;
          pillar(0,sx,top-162,sz-reach,4+r()*8,5+r()*7,162,r()*.45);
          pillar(1,sx+1,top-95,sz-reach-6,2+r()*5,4,89+r()*11,r()*.8);
          // Successively submerged terraces. Never build a wall across the line of sight.
          if(r()<.62)pillar(0,sx,top-182,sz-23-r()*9,6+r()*13,10+r()*13,95+r()*38,r()*.52);
        }
        for(let j=0;j<3;j++){
          const sx=i*30+r()*30,sz=trenchRimZ(sx)-38-r()*98;
          const h=-18-r()*93-.25*abs(sz+90);
          for(let g=0;g<4;g++){
            const rr=3+8*r();
            pillar(1,sx+r()*12,h-190,sz+r()*14,rr,rr*1.25,190-r()*22,r()*TAU,(r()-.5)*.085);
          }
        }
      }
      for(const m of bodies)m.instanceMatrix.needsUpdate=true;
    }
  }
  return {bed,build};
 })();

 // ==================== 3B. POPULATED MARIANA TRENCH CANYON FLOOR (-120m to -335m DISTANT MEGASTRUCTURES!) ====================
 const trenchFloorGroup = new T.Group();
 scene.add(trenchFloorGroup);
 const ventPlumeColumns = [];
 {
  const matWreckTimber = makeTrenchFloorMat(0x2b1d2e, 0x00ffe5, 0.72);
  const matGhostSail=makeTrenchGlowMat(0x5bb5b1,false,.23);matGhostSail.side=T.DoubleSide;matGhostSail.depthWrite=false;
  const matTrenchBone  = makeTrenchFloorMat(0x8aa2b8, 0x588490, 0.36);
  const matTrenchStone = makeTrenchFloorMat(0x1f2d4d, 0x3591ab, 0.56);
  const matSmokerRock  = makeTrenchFloorMat(0x161029, 0x9c482e, 0.46);
  const matNoFogCyan   = makeTrenchGlowMat(0x56bdbe, false, 1.0);
  const matNoFogMag    = makeTrenchGlowMat(0xba5537, false, 1.0);
  const matNoFogGold   = makeTrenchGlowMat(0xc98737, false, 1.0);

  // 1. 8 Colossal Sunken Wooden & Ironclad Galleon Shipwrecks resting across the Mariana Trench Floor & Ledges!
  const wreckSpots = [
   [-28,-100,.45,.81], [37,-86,-.51,.74], [-8,-131,.93,1.16],
   [74,-145,-1.1,1.18], [-88,-133,.25,1.11], [18,-165,1.42,1.18],
   [-58,-156,-.4,.98], [96,-95,.65,1.14]

  ];
  wreckSpots.forEach(([wx, wz, wry, sc], idx) => {
   const wy=reefsOfStone.bed(wx,wz,[-26,-39,-55,-83,-74,-110,-68,-47][idx],17*sc,16*sc);
   const wg = new T.Group();
   wg.position.set(wx, wy + 1.2, wz);
   wg.rotation.set(0.12 * ((idx % 3) - 1), wry, 0.18 * (idx % 2 ? 1 : -1));
   wg.scale.setScalar(sc);
   // Split keeled galleon hull + stern castle + bowsprit
   const hull = addM(wg, new T.CylinderGeometry(3.8, 2.1, 24.0, 7), matWreckTimber, 0, 2.6, 0, PI / 2, 0, 0, false);
   hull.scale.set(1.15, 1.0, 0.72);
   addM(wg, new T.BoxGeometry(7.2, 5.4, 6.8), matWreckTimber, 0, 5.8, -8.2, 0, 0, 0, false);
   addM(wg, new T.ConeGeometry(0.45, 9.5, 5), matWreckTimber, 0, 5.4, 14.5, 1.15, 0, 0, false);
   // Hull rib timbers & glowing porthole rows
   for (let r = -3; r <= 3; r++) {
    addM(wg, new T.TorusGeometry(3.6, 0.24, 4, 8, PI), matTrenchBone, 0, 3.6, r * 2.6, 0, 0, PI, false);
    addM(wg, new T.OctahedronGeometry(0.42, 0), (r & 1) ? matNoFogCyan : matNoFogGold, 3.8, 3.4, r * 2.6, 0, 0, 0, false);
    addM(wg, new T.OctahedronGeometry(0.42, 0), (r & 1) ? matNoFogCyan : matNoFogGold, -3.8, 3.4, r * 2.6, 0, 0, 0, false);
   }
   // 2 Broken Towering Masts, Yardarms & Tattered Spectral Ghost-Sails!
   for (const [mz, mh, tilt] of [[-1.5, 22.0, 0.12], [5.8, 17.5, -0.18]]) {
    addM(wg, new T.CylinderGeometry(0.28, 0.48, mh, 5), matWreckTimber, 0, mh * 0.5 + 2.5, mz, 0, 0, tilt, false);
    addM(wg, new T.BoxGeometry(11.5, 0.35, 0.35), matWreckTimber, 0, mh * 0.78 + 2.5, mz, 0, 0, tilt, false);
    addM(wg, new T.PlaneGeometry(10.6, mh * 0.45, 4, 4), matGhostSail, 0, mh * 0.56 + 2.5, mz + 0.4, 0.15, 0, tilt, false);
   }
   trenchFloorGroup.add(wg);
  });

  // 2. 9 Colossal Bleached Whale-Fall / Elder-Leviathan Ribcage Skeletons spanning the Trench Floor!
  const boneSpots = [
   [13,-93,.74,.69],[-45,-77,-.64,.83],[56,-128,.75,.92],
   [-68,-125,1.15,1.11],[3,-152,.1,.8],[-36,-142,-.8,1.13],
   [64,-85,.4,.8],[-122,-107,1.35,.9],[132,-122,-.3,1.08]

  ];
  boneSpots.forEach(([bx, bz, bry, sc],idx) => {
   const by=reefsOfStone.bed(bx,bz,[-17,-25,-60,-59,-89,-93,-46,-42,-53][idx],17*sc,17*sc);
   const bg = new T.Group();
   bg.position.set(bx, by + 0.8, bz);
   bg.rotation.y = bry;
   bg.scale.setScalar(sc);
   // 34m Vertebral Spine + 9 Pairs of Towering Arched Ribs + Horned Abyssal Skull!
   for (let v = -5; v <= 5; v++) {
    addM(bg, new T.CylinderGeometry(0.95, 0.95, 2.2, 6), matTrenchBone, 0, 2.2 + cos(v * 0.3) * 1.2, v * 2.8, PI / 2, 0, 0, false);
    if (abs(v) <= 4) {
     for (const s of [-1, 1]) {
      const ribH = 8.5 - abs(v) * 0.9;
      addM(bg, new T.ConeGeometry(0.46, ribH, 5), matTrenchBone, s * (3.6 - abs(v) * 0.25), ribH * 0.48, v * 2.8, 0, 0, -s * 0.52, false);
     }
    }
   }
   const skull = addM(bg, new T.DodecahedronGeometry(3.8, 0), matTrenchBone, 0, 3.4, 18.5, 0, 0, 0, false);
   skull.scale.set(0.9, 0.85, 1.65);
   for (const s of [-1, 1]) {
    addM(bg, new T.OctahedronGeometry(0.75, 0), matNoFogMag, s * 1.8, 3.8, 20.4, 0, 0, 0, false);
    addM(bg, new T.ConeGeometry(0.65, 7.5, 5), matTrenchBone, s * 2.8, 5.6, 17.5, 0.35, 0, -s * 0.65, false);
   }
   trenchFloorGroup.add(bg);
  });

  // 3. 26 Towering Black-Smoker Hydrothermal Vent Chimneys + Rising Glowing Magma-Plume Columns!
  for (let i = 0; i < 26; i++) {
   const vx0=i===0?-12:i===1?28:rnd(-135,135), vz0=i===0?-87:i===1?-104:trenchRimZ(vx0)-rnd(32,104);
   const vy0=reefsOfStone.bed(vx0,vz0,i===0?-34:i===1?-58:-rnd(42,115),6.5,6.4);

   const vh = rnd(12.0, 28.0);
   const vg = new T.Group();
   vg.position.set(vx0, vy0 - 1.0, vz0);
   addM(vg, new T.ConeGeometry(rnd(2.4, 4.4), vh, 6), matSmokerRock, 0, vh * 0.5, 0, 0, rnd(0, TAU), 0, false);
   const craterMat = (i % 3 === 0) ? matNoFogMag : (i % 3 === 1 ? matNoFogCyan : matNoFogGold);
   addM(vg, new T.OctahedronGeometry(0.75, 0), craterMat, 0, vh + 0.4, 0, 0, 0, 0, false);
   ventPlumeColumns.push({g:vg,vh});

   trenchFloorGroup.add(vg);
  }

  // 4. 16 Toppled Sunken Cyclopean Colossus Heads, Drowned Obelisks & Broken Cathedral Arches on the Trench Floor!
  for (let i = 0; i < 16; i++) {
   const rx=i===0?4:rnd(-137,137),rz=i===0?-112:trenchRimZ(rx)-rnd(48,118);
   const ry=reefsOfStone.bed(rx,rz,-rnd(47,96),10,11);

   const rg = new T.Group();
   rg.position.set(rx, ry + 0.5, rz);
   rg.rotation.set(rnd(-0.35, 0.35), rnd(0, TAU), rnd(-0.4, 0.4));
   if (i % 2 === 0) {
    // Giant Weathered Stone Colossus Head with Glowing Hollow Eyes staring up from the Abyss!
    const head = addM(rg, new T.DodecahedronGeometry(5.2, 0), matTrenchStone, 0, 4.2, 0, 0, 0, 0, false);
    head.scale.set(0.85, 1.35, 0.92);
    addM(rg, new T.ConeGeometry(4.6, 5.5, 6), matTrenchStone, 0, 9.8, 0, 0, 0, 0, false);
    for (const s of [-1, 1]) addM(rg, new T.OctahedronGeometry(0.82, 0), matNoFogCyan, s * 1.65, 5.2, 4.2, 0, 0, 0, false);
   } else {
    // Drowned Gothic Spire Tower & Giant Glowing Trench Crystal Cluster!
    addM(rg, new T.CylinderGeometry(2.2, 3.2, 18.0, 6), matTrenchStone, 0, 8.5, 0, 0, 0, 0, false);
    addM(rg, new T.ConeGeometry(2.8, 9.5, 6), matTrenchStone, 0, 22.0, 0, 0, 0, 0, false);
    for (let c = 0; c < 4; c++) {
     const ca = (c / 4) * TAU;
     addM(rg, new T.ConeGeometry(1.1, 8.5, 5), (c & 1) ? matNoFogMag : matNoFogCyan, cos(ca) * 3.2, 3.8, sin(ca) * 3.2, sin(ca) * 0.45, 0, -cos(ca) * 0.45, false);
    }
   }
   trenchFloorGroup.add(rg);
  }
 }

 const placeStone=reefsOfStone.build();
 // Smallbillows rise from the vent throat, widen, drift and dissolve.
 // Draw all steam on one instanced layer with soft noise and no wire cages.
 const steam = (() => {
   let h=2417;
   const r=()=>((h=(Math.imul(h,1664525)+1013904223)>>>0)/4294967296);
   const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
   const origin=[],vein=[];
   for(const [i,v] of ventPlumeColumns.entries()){
     for(let j=0;j<16;j++){
       origin.push(v.g.position.x,v.g.position.y+v.vh,v.g.position.z,(j+r())/16);
       vein.push(r()*TAU, r()*2-1, .64+.48*r(), i%4===1?1:0);
     }
   }
   geo.setAttribute('well',new T.InstancedBufferAttribute(new Float32Array(origin),4));
   geo.setAttribute('ash',new T.InstancedBufferAttribute(new Float32Array(vein),4));
   geo.instanceCount=origin.length/4;
   const plume=new T.Mesh(geo,new T.ShaderMaterial({
     uniforms:{uTime,uGothic},transparent:true,depthWrite:false,
     vertexShader:`
       uniform float uTime,uGothic;attribute vec4 well,ash;
       varying vec2 q; varying vec4 tint;
       void main(){
         float t=fract(well.w+uTime*(.098+.024*ash.z));
         vec3 w=well.xyz+vec3((sin(t*8.+ash.x)*ash.y*3.+4.)*t, t*32.*ash.z, t*cos(t*7.+ash.x)*3.);
         vec4 eye=viewMatrix*vec4(w,1.);
         float theta=ash.x+t*3.;
         q=mat2(cos(theta),-sin(theta),sin(theta),cos(theta))*(uv-.5)*2.;
         eye.xy+=position.xy*(2.6+t*11.)*vec2(1.,1.3);
         vec3 embers=mix(vec3(.18,.89,.83),vec3(.98,.36,.18),ash.w);
         vec3 smoke=mix(embers,vec3(.054,.15,.19),smoothstep(0.,.54,t));
         float op=(.55-.31*t)*(1.-smoothstep(.48,1.,t))*(1.-smoothstep(47.,142.,length(eye.xyz)));
         tint=vec4(smoke*(.78+.23*uGothic),op);
         gl_Position=projectionMatrix*eye;
       }`,
     fragmentShader:`
       varying vec2 q; varying vec4 tint;
       void main(){
         float wriggle=.10*sin(11.*q.x+sin(6.*q.y))+.08*sin(14.*q.y-q.x*7.);
         float cloud=1.-smoothstep(.08,.90,length(q)+wriggle);
         gl_FragColor=vec4(tint.rgb,cloud*cloud*tint.a);
       }`
   }));plume.frustumCulled=false;trenchFloorGroup.add(plume);return plume;
 })();

 // ==================== 3C. COLOSSAL SUBMERGED OBSIDIAN MAW & 52 ENORMOUS BLACK-OBSIDIAN TEETH CRADLING THE ENTIRE REEF ====================
 // The entire Thalassopolis coral reef & drowned city rests inside the open mouth of a continent-sized pitch-black obsidian monster!
 // Looking down over the brink (or off the reef flanks), enormous curved black-obsidian fangs jut up from the jaw ridges below!
 const obsidianMawGroup = new T.Group();
 scene.add(obsidianMawGroup);
 {
  const matObsidianToothNear = makePitchBlackObsidianMat(210.0, 365.0);
  const matObsidianToothFar  = makePitchBlackObsidianMat(175.0, 315.0);

  // Sculpted Low-Poly Faceted Curved Obsidian Fang Geometry (6-fluted volcanic glass saber tooth curving along +Z)
  function makeCurvedObsidianFangGeo(baseR, height, curveZ, radSeg = 6, hSeg = 8) {
   const pos = [];
   const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
   };
   const ringAt = (t) => {
    const y = t * height;
    const cz = pow(t, 1.75) * curveZ;
    const r = baseR * pow(max(0.0, 1.0 - t), 0.78);
    const pts = [];
    for (let s = 0; s < radSeg; s++) {
     const a = (s / radSeg) * TAU;
     // Slight flattened blade cross-section + fluted obsidian ridge
     const flute = (s & 1) ? 0.86 : 1.06;
     pts.push([cos(a) * r * 0.88 * flute, y, cz + sin(a) * r * 1.12 * flute]);
    }
    return pts;
   };
   let prev = ringAt(0);
   for (let j = 1; j <= hSeg; j++) {
    const t = j / hSeg;
    if (j === hSeg) {
     const tip = [0, height, curveZ];
     for (let s = 0; s < radSeg; s++) {
      const a = prev[s], b = prev[(s + 1) % radSeg];
      pushTri(a[0], a[1], a[2], b[0], b[1], b[2], tip[0], tip[1], tip[2]);
     }
    } else {
     const cur = ringAt(t);
     for (let s = 0; s < radSeg; s++) {
      const s1 = (s + 1) % radSeg;
      const a0 = prev[s], b0 = prev[s1], a1 = cur[s], b1 = cur[s1];
      pushTri(a0[0], a0[1], a0[2], b0[0], b0[1], b0[2], a1[0], a1[1], a1[2]);
      pushTri(b0[0], b0[1], b0[2], b1[0], b1[1], b1[2], a1[0], a1[1], a1[2]);
     }
     prev = cur;
    }
   }
   const nrm = new Float32Array(pos.length);
   for (let i = 0; i < pos.length; i += 9) {
    const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2];
    const vx0 = pos[i + 6] - pos[i], vy0 = pos[i + 7] - pos[i + 1], vz0 = pos[i + 8] - pos[i + 2];
    let nx = uy * vz0 - uz * vy0, ny = uz * vx0 - ux * vz0, nz = ux * vy0 - uy * vx0;
    const nl = hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    for (let k = 0; k < 3; k++) {
     nrm[i + k * 3] = nx; nrm[i + k * 3 + 1] = ny; nrm[i + k * 3 + 2] = nz;
    }
   }
   const geo = new T.BufferGeometry();
   geo.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
   geo.setAttribute('normal', new T.BufferAttribute(nrm, 3));
   return geo;
  }

  const unitFangGeo = makeCurvedObsidianFangGeo(1.0, 1.0, 0.26, 6, 8);
  const jawBlockGeo = new T.DodecahedronGeometry(1.0, 0);

  // 1. 24 Enormous Inner-Lip Black-Obsidian Fangs right below the Mariana Trench Reef Brink (x in [-126, +126])!
  //    Rooted in a submerged obsidian gum-ridge (-95m..-145m) and curving inward beneath the reef shelf!
  for (let i = 0; i < 24; i++) {
   const u = (i / 23.0) * 2.0 - 1.0; // -1 .. +1
   const tx = u * 126.0 + sin(i * 2.1) * 2.4;
   const rim = trenchRimZ(tx);
   const tz = rim - (9.5 + (i % 3) * 4.5 + abs(u) * 6.0);
   const fangH = lerp(116.0, 78.0, abs(u) * 0.72) * rnd(0.90, 1.12);
   const fangR = lerp(10.8, 7.2, abs(u) * 0.65) * rnd(0.90, 1.12);
   // Place tip between y = -14m and y = +3.5m right below the cliff rim so looking down reveals massive obsidian teeth cradling the reef!
   const tipTargetY = lerp(-3.5, -15.0, abs(u) * 0.7) - (i % 2) * 6.0;
   const rootY = tipTargetY - fangH;

   const fg = new T.Group();
   fg.position.set(tx, rootY, tz);
   // Curve inward toward the reef center (0, +15)
   fg.rotation.y = atan2(-tx * 0.45, 15.0 - tz) + rnd(-0.10, 0.10);
   fg.rotation.x = rnd(-0.06, 0.08);
   fg.rotation.z = -u * 0.14 + rnd(-0.05, 0.05);

   const tooth = new T.Mesh(unitFangGeo, matObsidianToothNear);
   tooth.scale.set(fangR, fangH, fangR);
   fg.add(tooth);

   // Faceted Black-Obsidian Mandible / Socket Buttress locking the fang root into the lower jaw
   const socket = new T.Mesh(jawBlockGeo, matObsidianToothNear);
   socket.position.set(0, 6.0, -fangR * 0.35);
   socket.scale.set(fangR * 1.65, 14.0, fangR * 1.45);
   fg.add(socket);

   obsidianMawGroup.add(fg);
  }

  // 2. 12 Enormous Flanking Cheek Fangs curving around the West & East Outer Reef Drop-Offs (x ~ +-96..+-116, z in [-36, +68])!
  for (const side of [-1, 1]) {
   for (let i = 0; i < 6; i++) {
    const fz = lerp(-34.0, 66.0, i / 5.0);
    const fx0 = side * (95.0 + (i % 2) * 10.0);
    const fangH = rnd(72.0, 98.0), fangR = rnd(7.5, 10.5);
    const rootY = min(-6.0, seabedH(side * 78.0, fz) - 10.0) - fangH + rnd(-8.0, 0.0);
    const fg = new T.Group();
    fg.position.set(fx0, rootY, fz);
    fg.rotation.y = atan2(-fx0, -fz * 0.25);
    fg.rotation.z = side * 0.12;
    const tooth = new T.Mesh(unitFangGeo, matObsidianToothNear);
    tooth.scale.set(fangR, fangH, fangR);
    fg.add(tooth);
    obsidianMawGroup.add(fg);
   }
  }

  // 3. 16 Gargantuan Opposite-Jaw Abyssal Fangs (125m - 175m tall!) looming dimly across the Yawning Gullet (z ~ -136..-192)!
  for (let i = 0; i < 16; i++) {
   const u = (i / 15.0) * 2.0 - 1.0;
   const ox = u * 158.0 + cos(i * 1.9) * 4.0;
   const oz = -142.0 - cos(u * PI * 0.48) * 44.0 + (i % 2) * 8.0;
   const fangH = lerp(172.0, 122.0, abs(u) * 0.75) * rnd(0.92, 1.08);
   const fangR = lerp(16.5, 11.2, abs(u) * 0.7) * rnd(0.92, 1.08);
   const rootY = -295.0 - (1.0 - abs(u)) * 35.0;
   const fg = new T.Group();
   fg.position.set(ox, rootY, oz);
   // Curve inward toward the reef shelf!
   fg.rotation.y = atan2(-ox * 0.55, -25.0 - oz);
   fg.rotation.x = 0.08;
   const tooth = new T.Mesh(unitFangGeo, matObsidianToothFar);
   tooth.scale.set(fangR, fangH, fangR);
   fg.add(tooth);
   obsidianMawGroup.add(fg);
  }
 }

 // ==================== 4. VAST ARRAY OF SEA LIFE (~880+ CREATURES ACROSS 13 SPECIES & VARIED ART STYLES!) ====================
 const creatures = {
  jellies: [],
  mantas: [],
  anglers: [],
  ctenos: [],
  serpents: [],
  leviathans: [],
  turtles: [],
  pixelSprites: [],
  puffers: [],
  cuttles: [],
  crabs: [],
  fishSchools: []
 };

 // Species 1: 52 Giant Multi-Style Medusae Jellyfish (Glass, Cel-Toon & Wireframe Radiolarian Bells!)
 {
  const jellyMats = [
   matIridescentGlass,
   makeCelToonMat(0xff2ad4, 0x00ffe5),
   new T.MeshBasicMaterial({ color: 0x00ffe5, wireframe: true }),
   new T.MeshStandardMaterial({ color: 0xa638ff, emissive: 0x6814c8, emissiveIntensity: 0.95, transparent: true, opacity: 0.76, flatShading: true })
  ];
  for (let i = 0; i < 52; i++) {
   const jg = new T.Group();
   const jm = jellyMats[i % jellyMats.length];
   const sc = rnd(0.75, 2.55);
   const bell = addM(jg, new T.SphereGeometry(0.95, 8, 5, 0, TAU, 0, PI * 0.58), jm, 0, 0, 0, 0, 0, 0, false);
   addM(jg, new T.OctahedronGeometry(0.36, 0), (i & 1) ? glowGold : glowCyan, 0, -0.15, 0, 0, 0, 0, false);
   const tents = [];
   for (let t = 0; t < 6; t++) {
    const ta = (t / 6) * TAU;
    const tent = addM(jg, new T.CylinderGeometry(0.035, 0.012, 2.4, 4), jm, cos(ta) * 0.52, -1.25, sin(ta) * 0.52, 0, 0, 0, false);
    tents.push(tent);
   }
   jg.scale.setScalar(sc);
   const bx = rnd(-70, 70), bz = rnd(-94, 72);
   const by = max(3.5, seabedH(bx, clamp(bz, -58, 66)) + rnd(3.0, 29.0));
   jg.position.set(bx, by, bz);
   scene.add(jg);
   creatures.jellies.push({ grp: jg, bell, tents, bx, by, bz, sc, seed: i * 1.4 });
  }
 }

 // Species 2: 22 Winged Ghost-Manta, Spotted Woodcut Eagle-Rays & Neon Hammerhead Devil-Rays!
 {
  const mantaMats = [
   new T.MeshStandardMaterial({ color: 0x16325c, emissive: 0x0a2b4d, emissiveIntensity: 0.65, roughness: 0.4, flatShading: true }),
   matPolkaWoodcut,
   makeCelToonMat(0x00d8ff, 0xff2ad4)
  ];
  for (let i = 0; i < 22; i++) {
   const mg = new T.Group();
   const mm = mantaMats[i % mantaMats.length];
   const body = addM(mg, new T.OctahedronGeometry(0.75, 0), mm, 0, 0, 0, 0, 0, 0, false);
   body.scale.set(0.9, 0.28, 1.85);
   if (i % 3 === 2) {
    // Hammerhead cephalofoil bar with glowing tips!
    addM(mg, new T.BoxGeometry(1.65, 0.16, 0.34), mm, 0, 0.04, 1.25, 0, 0, 0, false);
    for (const s of [-1, 1]) addM(mg, new T.OctahedronGeometry(0.11, 0), glowGold, s * 0.84, 0.05, 1.28, 0, 0, 0, false);
   }
   const lw = new T.Group(), rw = new T.Group();
   const wMeshL = addM(lw, new T.ConeGeometry(1.15, 2.35, 4), mm, -1.1, 0, 0, 0, 0, PI / 2, false);
   wMeshL.scale.set(0.22, 1.0, 1.25);
   addM(lw, new T.OctahedronGeometry(0.14, 0), glowCyan, -1.45, 0.08, 0.15, 0, 0, 0, false);
   const wMeshR = addM(rw, new T.ConeGeometry(1.15, 2.35, 4), mm, 1.1, 0, 0, 0, 0, -PI / 2, false);
   wMeshR.scale.set(0.22, 1.0, 1.25);
   addM(rw, new T.OctahedronGeometry(0.14, 0), glowCyan, 1.45, 0.08, 0.15, 0, 0, 0, false);
   addM(mg, new T.CylinderGeometry(0.04, 0.01, 2.4, 4), glowMagenta, 0, 0, -2.1, PI / 2, 0, 0, false);
   mg.add(lw, rw);
   mg.scale.setScalar(rnd(0.85, 1.75));
   scene.add(mg);
   creatures.mantas.push({
    grp: mg, lw, rw,
    cx: rnd(-46, 46), cy: rnd(7.5, 32.0), cz: rnd(-82, 54),
    rx: rnd(14, 34), rz: rnd(12, 26), spd: rnd(0.16, 0.30) * (i % 2 ? 1 : -1), ph: i * 0.9
   });
  }
 }

 // Species 3: 16 Prowling Fanged Deep-Sea Anglerfish
 {
  const angMat = new T.MeshStandardMaterial({ color: 0x1e1330, emissive: 0x160824, emissiveIntensity: 0.5, roughness: 0.65, flatShading: true });
  for (let i = 0; i < 16; i++) {
   const ag = new T.Group();
   const torso = addM(ag, new T.DodecahedronGeometry(0.85, 0), (i & 1) ? angMat : matToonCoralPink, 0, 0, 0, 0, 0, 0, false);
   torso.scale.set(0.88, 0.95, 1.28);
   for (let f = -2; f <= 2; f++) {
    addM(ag, new T.ConeGeometry(0.045, 0.34, 4), matBone, f * 0.14, -0.22, 0.92, 0.2, 0, 0, false);
   }
   for (const s of [-1, 1]) addM(ag, new T.OctahedronGeometry(0.08, 0), glowCyan, s * 0.42, 0.26, 0.78, 0, 0, 0, false);
   addM(ag, new T.CylinderGeometry(0.025, 0.04, 1.15, 4), angMat, 0, 0.72, 0.78, 0.75, 0, 0, false);
   const lure = addM(ag, new T.OctahedronGeometry(0.22, 0), glowGold, 0, 0.96, 1.32, 0, 0, 0, false);
   const tail = addM(ag, new T.ConeGeometry(0.46, 0.95, 4), glowMagenta, 0, 0, -1.25, -PI / 2, 0, 0, false);
   tail.scale.set(0.25, 1.0, 1.1);
   ag.scale.setScalar(rnd(0.85, 1.50));
   scene.add(ag);
   creatures.anglers.push({
    grp: ag, lure, tail,
    cx: (i % 2 ? 1 : -1) * rnd(10, 56),
    cz: lerp(54, -72, i / 15),
    cy: rnd(3.2, 18.5),
    r: rnd(5.0, 12.0), spd: rnd(0.22, 0.42), ph: i * 1.3
   });
  }
 }

 // Species 4: 32 Holographic Ctenophore Comb-Jellies & Winged Clione Sea-Angels!
 {
  for (let i = 0; i < 32; i++) {
   const cg = new T.Group();
   const podMat = new T.MeshBasicMaterial({ color: 0x24ffe0, wireframe: true, transparent: true, opacity: 0.76 });
   const pod = addM(cg, new T.OctahedronGeometry(0.62, 1), podMat, 0, 0, 0, 0, 0, 0, false);
   pod.scale.set(0.75, 1.35, 0.75);
   const coreMat = new T.MeshBasicMaterial({ color: 0xff2ad4 });
   addM(cg, new T.OctahedronGeometry(0.24, 0), coreMat, 0, 0, 0, 0, 0, 0, false);
   if (i % 2 === 0) {
    // Sea-Angel translucent flutter wings
    for (const s of [-1, 1]) addM(cg, new T.ConeGeometry(0.32, 0.85, 4), matIridescentGlass, s * 0.55, 0.15, 0, 0, 0, -s * 1.25, false);
   }
   const bx = rnd(-64, 64), bz = rnd(-82, 66);
   const by = rnd(3.2, 27.0);
   cg.position.set(bx, by, bz);
   scene.add(cg);
   creatures.ctenos.push({ grp: cg, podMat, coreMat, bx, by, bz, seed: i * 1.1 });
  }
 }

 // Species 5: 10 Sinuous 14-Metre Iridescent Oarfish & Dragon-Fin Ribbon Sea-Serpents
 {
  for (let i = 0; i < 10; i++) {
   const segs = [];
   const sg = new T.Group();
   scene.add(sg);
   for (let s = 0; s < 14; s++) {
    const rad = s === 0 ? 0.46 : max(0.08, 0.40 * (1 - s / 15));
    const sm = addM(sg, new T.OctahedronGeometry(rad, 0), (s % 2 === 0) ? glowCyan : (i & 1 ? glowMagenta : glowLime), 0, 0, 0, 0, 0, 0, false);
    if (s < 5) addM(sm, new T.ConeGeometry(0.10, 0.92, 4), glowGold, 0, rad + 0.36, 0, 0, 0, 0, false);
    segs.push(sm);
   }
   creatures.serpents.push({
    segs,
    cx: rnd(-42, 42), cy: rnd(10.0, 29.0), cz: lerp(48, -82, i / 9),
    rx: rnd(14, 28), rz: rnd(10, 22), spd: rnd(0.30, 0.50), ph: i * 1.6
   });
  }
 }

 // Species 6 (NEW — Stained-Glass Art Style!): 14 Ancient Mosaic-Carapace Sea-Turtles gliding over the Reef!
 {
  for (let i = 0; i < 14; i++) {
   const tg = new T.Group();
   const shell = addM(tg, new T.DodecahedronGeometry(0.75, 1), matStainedGlass, 0, 0, 0, 0, 0, 0, false);
   shell.scale.set(1.05, 0.48, 1.32);
   addM(tg, new T.OctahedronGeometry(0.26, 0), matToonCoralTeal, 0, 0.04, 1.08, 0, 0, 0, false);
   const flL = addM(tg, new T.ConeGeometry(0.26, 1.05, 4), matToonCoralTeal, -0.88, -0.04, 0.42, 0, 0, 1.35, false);
   const flR = addM(tg, new T.ConeGeometry(0.26, 1.05, 4), matToonCoralTeal, 0.88, -0.04, 0.42, 0, 0, -1.35, false);
   tg.scale.setScalar(rnd(0.9, 1.55));
   scene.add(tg);
   creatures.turtles.push({
    grp: tg, flL, flR,
    cx: rnd(-52, 52), cy: rnd(3.5, 16.5), cz: rnd(-55, 62),
    rx: rnd(10, 22), rz: rnd(10, 22), spd: rnd(0.14, 0.24) * (i & 1 ? 1 : -1), ph: i * 1.2
   });
  }
 }

 // Species 7 (NEW — 16-Bit Pixel-Sprite Art Style!): 26 Bobbing Pixel-Art Seahorses & Sea-Dragons!
 {
  const shSpriteMat = new T.SpriteMaterial({ map: pixelSeahorseTex, transparent: true });
  for (let i = 0; i < 26; i++) {
   const sp = new T.Sprite(shSpriteMat);
   const [sx, sy, sz] = pickReefCoord(6.2);
   const sc = rnd(1.35, 2.45);
   sp.scale.set(sc, sc, 1);
   const by = sy + rnd(1.4, 5.2);
   sp.position.set(sx, by, sz);
   scene.add(sp);
   creatures.pixelSprites.push({ sp, bx: sx, by, bz: sz, seed: i * 0.9 });
  }
 }

 // Species 8 (NEW — Cel-Shaded Comic-Ink Art Style!): 18 Inflating Spiny Pufferfish & Geometric Boxfish!
 {
  for (let i = 0; i < 18; i++) {
   const pg = new T.Group();
   const pm = (i & 1) ? matToonCoralAmber : matToonCoralPink;
   addM(pg, new T.IcosahedronGeometry(0.48, 0), pm, 0, 0, 0, 0, 0, 0, false);
   for (let sp = 0; sp < 8; sp++) {
    const a = (sp / 8) * TAU;
    addM(pg, new T.ConeGeometry(0.06, 0.32, 4), glowGold, cos(a) * 0.52, sin(a * 2) * 0.25, sin(a) * 0.52, sin(a), 0, -cos(a), false);
   }
   for (const s of [-1, 1]) addM(pg, new T.OctahedronGeometry(0.09, 0), glowCyan, s * 0.24, 0.14, 0.42, 0, 0, 0, false);
   const [bx, by0, bz] = pickReefCoord(6.0);
   const by = by0 + rnd(1.8, 7.5);
   pg.position.set(bx, by, bz);
   scene.add(pg);
   creatures.puffers.push({ grp: pg, bx, by, bz, seed: i * 1.35 });
  }
 }

 // Species 9 (NEW — Psychedelic Color-Morphing Cuttlefish / Vampire Squids!): 16 Hovering Cephalopods!
 {
  for (let i = 0; i < 16; i++) {
   const cg = new T.Group();
   const cMat = new T.MeshStandardMaterial({ color: 0xff2ad4, emissive: 0x6b088a, roughness: 0.35, flatShading: true });
   const mantle = addM(cg, new T.ConeGeometry(0.48, 1.55, 6), cMat, 0, 0, -0.25, -PI / 2, 0, 0, false);
   mantle.scale.set(1.1, 1.0, 0.72);
   for (const s of [-1, 1]) addM(cg, new T.OctahedronGeometry(0.09, 0), glowLime, s * 0.34, 0.12, 0.48, 0, 0, 0, false);
   for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * TAU;
    addM(cg, new T.ConeGeometry(0.055, 0.72, 4), glowCyan, cos(ang) * 0.22, sin(ang) * 0.18, 0.82, PI / 2 + sin(ang) * 0.25, 0, 0, false);
   }
   const bx = rnd(-58, 58), bz = rnd(-65, 60), by = max(3.0, seabedH(bx, bz) + rnd(2.2, 11.0));
   cg.position.set(bx, by, bz);
   scene.add(cg);
   creatures.cuttles.push({ grp: cg, cMat, bx, by, bz, seed: i * 1.5 });
  }
 }

 // Species 10 (NEW — Seafloor Crawlers!): 20 Giant Bioluminescent Japanese Spider-Crabs & Crystal Lobsters!
 {
  for (let i = 0; i < 20; i++) {
   const cr = new T.Group();
   const cm = (i & 1) ? matToonCoralPink : matVoxelCoral;
   const cara = addM(cr, new T.DodecahedronGeometry(0.46, 0), cm, 0, 0.52, 0, 0, 0, 0, false);
   cara.scale.set(1.2, 0.65, 1.0);
   for (const s of [-1, 1]) {
    addM(cr, new T.OctahedronGeometry(0.07, 0), glowGold, s * 0.18, 0.68, 0.38, 0, 0, 0, false);
    for (let lg = -1; lg <= 1; lg++) {
     addM(cr, new T.CylinderGeometry(0.03, 0.02, 0.95, 4), cm, s * 0.68, 0.32, lg * 0.28, 0, 0, -s * 0.78, false);
    }
   }
   const [bx, by, bz] = pickReefCoord(6.5);
   cr.position.set(bx, by, bz);
   scene.add(cr);
   creatures.crabs.push({ grp: cr, bx, bz, seed: i * 1.7 });
  }
 }

 // Species 11 (NEW — 600 GPU-Instanced 3D Low-Poly Darting Reef-Fish across 10 Swirling Multi-Colored Schools!):
 {
  const fishGeo = new T.OctahedronGeometry(0.24, 0);
  fishGeo.scale(0.45, 0.85, 1.85);
  const schoolCenters = [
   [-16, 4.5, 48, 0x00ffe5], [16, 5.2, 42, 0xff2ad4], [-24, 6.8, 22, 0xffe63b],
   [24, 7.5, 16, 0x7dff2b], [-18, 9.5, -4, 0xff5e1a], [20, 10.2, -12, 0x00d8ff],
   [-26, 12.5, -28, 0xb829ff], [25, 13.0, -34, 0x00ffe5], [-14, 16.5, -58, 0xff2ad4],
   [14, 17.5, -62, 0xffe63b]
  ];
  const perSchool = 60;
  const totalFish = schoolCenters.length * perSchool;
  const fishMat = new T.MeshBasicMaterial({ color: 0xffffff });
  const fishInst = new T.InstancedMesh(fishGeo, fishMat, totalFish);
  fishInst.frustumCulled = false;
  const cObj = new T.Color();
  for (let s = 0; s < schoolCenters.length; s++) {
   const [scx, scy, scz, hex] = schoolCenters[s];
   for (let f = 0; f < perSchool; f++) {
    const idx = s * perSchool + f;
    cObj.setHex(hex).offsetHSL((f % 5 - 2) * 0.04, 0, 0);
    if (fishInst.setColorAt) fishInst.setColorAt(idx, cObj);
    creatures.fishSchools.push({
     idx, cx: scx, cy: scy + rnd(-2.2, 3.2), cz: scz,
     rx: rnd(3.2, 9.5), rz: rnd(3.2, 9.5), spd: rnd(0.55, 1.15) * (s & 1 ? 1 : -1), ph: rnd(0, TAU)
    });
   }
  }
  scene.add(fishInst);
  creatures.fishInst = fishInst;
 }

 // Species 12: 2 Colossal 48-Metre Abyssal Trench Leviathans patrolling deep inside the Mariana Trench Canyon!
 {
  const levMat = makeTrenchFloorMat(0x11244a, 0x00ffe5, 0.92);
  for (let i = 0; i < 2; i++) {
   const segs = [];
   const lg = new T.Group();
   scene.add(lg);
   for (let s = 0; s < 16; s++) {
    const rad = s === 0 ? 3.2 : max(0.55, 3.4 * sin(PI * (s + 1.5) / 17.5));
    const node = new T.Group();
    const hull = addM(node, new T.DodecahedronGeometry(rad, 0), levMat, 0, 0, 0, 0, 0, 0, false);
    hull.scale.set(0.88, 0.78, 1.35);
    addM(node, new T.ConeGeometry(rad * 0.25, rad * 1.1, 4), (i === 0) ? glowCyan : glowMagenta, 0, rad * 0.95, 0, -0.35, 0, 0, false);
    if (s === 0) {
     for (const side of [-1, 1]) {
      for (let e = 0; e < 3; e++) {
       addM(node, new T.OctahedronGeometry(0.34, 0), glowGold, side * (rad * 0.78), 0.35 - e * 0.25, 1.2 - e * 0.75, 0, 0, 0, false);
      }
      const fin = addM(node, new T.ConeGeometry(2.4, 9.5, 4), levMat, side * 5.2, -0.6, -0.5, 0.2, 0, -side * 1.35, false);
      fin.scale.set(0.28, 1.0, 1.2);
     }
    }
    lg.add(node);
    segs.push(node);
   }
   creatures.leviathans.push({
    segs,
    cx: (i === 0 ? -12 : 18),
    baseY: (i === 0 ? -38.0 : -72.0),
    cz: (i === 0 ? -108.0 : -154.0),
    rx: 68.0 + i * 22.0,
    rz: 26.0 + i * 12.0,
    spd: (i === 0 ? 0.14 : -0.11),
    ph: i * PI
   });
  }
 }

 // Species 13: 1,350 Rising Bioluminescent Plankton & Hydrothermal Bubble Motes!
 const moteCount = 1350;
 const moteGeo = new T.BufferGeometry();
 const motePos = new Float32Array(moteCount * 3);
 const moteCol = new Float32Array(moteCount * 3);
 const moteSeeds = [];
 for (let i = 0; i < moteCount; i++) {
  const bx = rnd(-84, 84), bz = rnd(-155, 80), by = rnd(-48, 44);
  motePos[i * 3] = bx; motePos[i * 3 + 1] = by; motePos[i * 3 + 2] = bz;
  const c = new T.Color(i % 4 === 0 ? 0x24ffe5 : (i % 4 === 1 ? 0xff45d8 : (i % 4 === 2 ? 0x9b42ff : 0xffe63b)));
  moteCol[i * 3] = c.r; moteCol[i * 3 + 1] = c.g; moteCol[i * 3 + 2] = c.b;
  moteSeeds.push([bx, by, bz, rnd(0.8, 2.8), rnd(0, TAU)]);
 }
 moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3));
 moteGeo.setAttribute('color', new T.BufferAttribute(moteCol, 3));
 scene.add(new T.Points(moteGeo, new T.PointsMaterial({ size: 0.28, vertexColors: true, transparent: true, opacity: 0.80, blending: T.AdditiveBlending, depthWrite: false })));

 // ==================== 4B. THE COLOSSAL SUBMERGED PITCH-BLACK OBSIDIAN MONSTER & SINGLE SLAPPING TENTACLE ====================
 // Continent-sized pitch-black obsidian horror permanently submerged deep beneath the reef (y <= -155m — NEVER fully emerges!).
 // Only his titanic blazing RED EYES smolder up through the abyssal depths below, and ONLY his gargantuan 175m pitch-black
 // obsidian tentacle reaches up out of the depths to violently SLAP you back down onto the reef whenever you cross a boundary!
 const uBeastClarity = { value: 0.18 };
 const beastState = {
  clarity: 0.18,
  dread: 0.0,
  edgeDist: 70.0,
  dirX: 0.0,
  dirZ: -1.0,
  pullActive: false,
  pullT: 0.0,
  pullDur: 2.28,
  slapHitPlayed: false,
  slapImpactFlash: 0.0,
  startX: 0, startY: 0, startZ: 0,
  destX: 0, destY: 0, destZ: 0,
  strikeX: 0, strikeZ: 0, strikeYaw: 0,
  pullCount: 0
 };

 const beastGroup = new T.Group();
 beastGroup.frustumCulled = false;
 scene.add(beastGroup);
 const beastEyeHalos = [];

 // Colossal Pitch-Black Obsidian Slapping Tentacle Rig (+ 2 Massive Flanking Obsidian Tentacles with Off-Pink Sucker Rings!)
 const obsidianTentacleGroup = new T.Group();
 obsidianTentacleGroup.frustumCulled = false;
 scene.add(obsidianTentacleGroup);
 const obsidianTentacleJoints = [];
 const flankingObsidianTentacles = [];
 let suckerRingTotalCount = 0;
 {
  // Pitch-Black Submerged Obsidian Bulk Shader (Zero Fluoro — dead, light-drinking #010103 volcanic obsidian!)
  const matSubmergedObsidian = new T.ShaderMaterial({
   fog: false,
   transparent: true,
   side: T.DoubleSide,
   uniforms: { uClarity: uBeastClarity, uBgCol: uBeastBgCol },
   vertexShader: `
    varying vec3 vN;
    varying vec3 vV;
    void main(){
     vec4 wp = modelMatrix * vec4(position, 1.0);
     vN = normalize(mat3(modelMatrix) * normal);
     vV = normalize(cameraPosition - wp.xyz);
     gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
   fragmentShader: `
    uniform float uClarity;
    uniform vec3 uBgCol;
    varying vec3 vN, vV;
    void main(){
     vec3 N = normalize(vN), V = normalize(vV);
     float fres = pow(1.0 - abs(dot(N, V)), 3.5);
     vec3 obsidianHide = vec3(0.002, 0.002, 0.004) + vec3(0.024, 0.028, 0.035) * fres * uClarity;
     vec3 col = mix(uBgCol, obsidianHide, clamp(0.28 + uClarity * 0.70, 0.25, 0.96));
     gl_FragColor = vec4(col, clamp(0.30 + uClarity * 0.68, 0.28, 0.96));
    }`
  });

  // Cold, Sinister, Non-Fluoro Deep Blood-Crimson Eye Shader (Razor-narrow vertical pitch-black pupil in dark blood-ember sclera!)
  const matBeastEyeCore = new T.ShaderMaterial({
   fog: false,
   transparent: true,
   uniforms: { uClarity: uBeastClarity },
   vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
   fragmentShader: `
    uniform float uClarity;
    varying vec2 vUv;
    void main(){
     vec2 p = (vUv - 0.5) * 2.0;
     float r = length(p);
     if (r > 1.0) discard;
     float pupilMask = smoothstep(0.055, 0.115, abs(p.x)) + smoothstep(0.74, 0.95, abs(p.y));
     // Deep non-fluoro arterial blood red (NO neon orange, NO fluoro pink!)
     vec3 bloodRed = mix(vec3(0.76, 0.025, 0.035), vec3(0.42, 0.0, 0.012), clamp(r, 0.0, 1.0));
     vec3 col = mix(vec3(0.001, 0.001, 0.002), bloodRed * (0.62 + 0.52 * uClarity), clamp(pupilMask, 0.0, 1.0));
     float edgeFade = 1.0 - smoothstep(0.76, 1.0, r);
     gl_FragColor = vec4(col, clamp((0.26 + uClarity * 0.74) * edgeFade, 0.0, 1.0));
    }`
  });

  // Matte Pale Fleshy OFF-PINK Sucker-Ring Shader (Zero Fluoro, Zero Emissive Bloom — unsettling dead corpse-rose cartilage rings!)
  const matOffPinkSuckerRing = new T.ShaderMaterial({
   fog: false,
   side: T.DoubleSide,
   uniforms: { uFade0: { value: 220.0 }, uFade1: { value: 390.0 } },
   vertexShader: `
    varying vec3 vN;
    varying vec3 vV;
    varying vec3 vWPos;
    void main(){
     vec4 wp = modelMatrix * vec4(position, 1.0);
     vWPos = wp.xyz;
     vN = normalize(mat3(modelMatrix) * normal);
     vV = normalize(cameraPosition - wp.xyz);
     gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
   fragmentShader: `
    uniform float uFade0, uFade1;
    varying vec3 vN, vV, vWPos;
    void main(){
     vec3 N = normalize(vN), V = normalize(vV);
     float ndl = dot(N, normalize(vec3(0.20, 0.82, 0.38))) * 0.5 + 0.5;
     float rimShade = pow(1.0 - abs(dot(N, V)), 2.0);
     // Desaturated pale dusty off-pink / ashen rose (#b5868d lit -> #573a40 shadow — strictly non-fluoro!)
     vec3 paleOffPink = mix(vec3(0.34, 0.22, 0.245), vec3(0.71, 0.53, 0.56), clamp(ndl * 0.85 + 0.15, 0.0, 1.0));
     paleOffPink -= vec3(0.10, 0.08, 0.08) * rimShade;
     float dist = length(cameraPosition - vWPos);
     float voidFade = smoothstep(uFade0, uFade1, dist);
     vec3 col = mix(paleOffPink, vec3(0.004, 0.007, 0.015), clamp(voidFade, 0.0, 0.96));
     gl_FragColor = vec4(floor(col * 22.0 + 0.5) / 22.0, 1.0);
    }`
  });

  // 1. Titanic 480m-Wide Submerged Pitch-Black Obsidian Cranium Deep in the Gullet (y <= -160m — NEVER Emerges!)
  const headCenter = new T.Group();
  beastGroup.add(headCenter);
  const browMass = addM(headCenter, new T.DodecahedronGeometry(155.0, 1), matSubmergedObsidian, 0, -52.0, -24.0, 0, 0, 0, false);
  browMass.scale.set(1.62, 0.62, 1.15);
  for (const s of [-1, 1]) {
   const cheekMass = addM(headCenter, new T.DodecahedronGeometry(102.0, 1), matSubmergedObsidian, s * 155.0, -60.0, 28.0, 0, 0, 0, false);
   cheekMass.scale.set(1.18, 0.58, 1.25);
  }

  // 2. 8 Cold, Sinister Deep-Crimson Slit Eyes Deep Below (Tight subtle ember halos — ZERO fluoro bloom!)
  const eyeTex = makeDitherTex(64, 64, 1, 1, (g) => {
   const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
   gr.addColorStop(0.0, 'rgba(185, 10, 20, 0.85)');
   gr.addColorStop(0.35, 'rgba(125, 4, 12, 0.42)');
   gr.addColorStop(0.72, 'rgba(55, 0, 5, 0.12)');
   gr.addColorStop(1.0, 'rgba(10, 0, 1, 0.0)');
   g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }, true);

  const eyeLayout = [
   [-28.0, 6.0, 68.0, 13.5, 44.0],  [28.0, 6.0, 68.0, 13.5, 44.0],
   [-62.0, 14.0, 54.0, 7.8, 28.0],  [62.0, 14.0, 54.0, 7.8, 28.0],
   [-52.0, -8.0, 60.0, 7.0, 25.0],  [52.0, -8.0, 60.0, 7.0, 25.0],
   [-86.0, 4.0, 40.0, 6.2, 22.0],   [86.0, 4.0, 40.0, 6.2, 22.0]
  ];
  eyeLayout.forEach(([ex, ey, ez, er, haloSc]) => {
   const eyeMesh = addM(headCenter, new T.OctahedronGeometry(er, 1), matBeastEyeCore, ex, ey, ez, 0, 0, 0, false);
   eyeMesh.scale.set(1.38, 0.68, 0.45);
   const haloMat = new T.SpriteMaterial({ map: eyeTex, color: 0x990611, transparent: true, opacity: 0.24, blending: T.AdditiveBlending, depthWrite: false, fog: false });
   const halo = new T.Sprite(haloMat);
   halo.position.set(ex, ey, ez + 3.0);
   halo.scale.set(haloSc, haloSc * 0.56, 1);
   headCenter.add(halo);
   beastEyeHalos.push({ halo, haloMat, baseSc: haloSc });
  });

  // Helper to build a Colossal Jet-Black Obsidian Tentacle studded along its +Z ventral striking face with Double Rows of Pale Off-Pink Sucker Rings!
  const matObsidianTentacle = makePitchBlackObsidianMat(280.0, 460.0);
  const suckerTorusGeo = new T.TorusGeometry(1.0, 0.32, 6, 12);
  const suckerPitGeo   = new T.CylinderGeometry(0.84, 0.68, 0.55, 10);
  suckerPitGeo.rotateX(PI / 2);

  function buildObsidianSuckerTentacle(rootGrp, baseRadius, baseSegLen, jointCount) {
   const jointsOut = [];
   let parentJoint = rootGrp;
   for (let j = 0; j < jointCount; j++) {
    const segLen = baseSegLen - j * (baseSegLen * 0.042);
    const r0 = max(1.6, baseRadius * pow(1.0 - j / (jointCount + 0.6), 0.78));
    const r1 = max(1.0, baseRadius * pow(1.0 - (j + 1) / (jointCount + 0.6), 0.78));
    const pivot = new T.Group();
    pivot.position.set(0, j === 0 ? 0 : (baseSegLen - (j - 1) * (baseSegLen * 0.042)) * 0.91, 0);

    const segGeo = new T.CylinderGeometry(r1, r0, segLen, 8, 1);
    if (segGeo.toNonIndexed) {
     const flatSeg = segGeo.toNonIndexed();
     flatSeg.computeVertexNormals();
     const sm = addM(pivot, flatSeg, matObsidianTentacle, 0, segLen * 0.5, 0, 0, 0, 0, false);
     sm.frustumCulled = false;
    } else {
     addM(pivot, segGeo, matObsidianTentacle, 0, segLen * 0.5, 0, 0, 0, 0, false);
    }

    // Double Staggered Rows of Anatomical Pale OFF-PINK Sucker Rings + Pitch-Black Hollow Cup Centers on the +Z Ventral Face!
    const pairs = j < 9 ? 2 : 1;
    for (let row = 0; row < pairs; row++) {
     const fracY = pairs === 2 ? (0.28 + row * 0.46) : 0.50;
     const sy = segLen * fracY;
     const rHere = lerp(r0, r1, fracY);
     for (const side of [-1, 1]) {
      const angOff = side * 0.30 + (row & 1 ? side * 0.05 : -side * 0.05);
      const sx = sin(angOff) * rHere * 0.95;
      const sz = cos(angOff) * rHere * 0.96;
      const ringR = max(0.45, rHere * 0.27);

      const ringMesh = addM(pivot, suckerTorusGeo, matOffPinkSuckerRing, sx, sy, sz + ringR * 0.14, 0, angOff, 0, false);
      ringMesh.scale.set(ringR, ringR * 1.08, ringR * 0.95);
      ringMesh.frustumCulled = false;

      const pitMesh = addM(pivot, suckerPitGeo, matObsidianTentacle, sx, sy, sz + ringR * 0.04, 0, angOff, 0, false);
      pitMesh.scale.set(ringR, ringR * 1.05, ringR);
      pitMesh.frustumCulled = false;
      suckerRingTotalCount++;
     }
    }

    // Jagged Pitch-Black Obsidian Dorsal Spines along the -Z back of the limb
    if (j >= 1 && j <= jointCount - 2) {
     const ridge = addM(pivot, new T.ConeGeometry(r0 * 0.26, segLen * 0.50, 4), matObsidianTentacle, 0, segLen * 0.52, -r0 * 0.90, -0.52, 0, 0, false);
     ridge.frustumCulled = false;
    }
    parentJoint.add(pivot);
    jointsOut.push(pivot);
    parentJoint = pivot;
   }
   return jointsOut;
  }

  // Primary Monstrous 25m-Wide, ~198m-Long Slapping Tentacle!
  const mainJoints = buildObsidianSuckerTentacle(obsidianTentacleGroup, 12.4, 20.5, 12);
  mainJoints.forEach(j => obsidianTentacleJoints.push(j));

  // 2 Massive Secondary Flanking Dark-Obsidian Tentacles with Off-Pink Sucker Rings coiling partway out of the murky depths!
  for (const side of [-1, 1]) {
   const fGrp = new T.Group();
   fGrp.frustumCulled = false;
   scene.add(fGrp);
   const fJoints = buildObsidianSuckerTentacle(fGrp, 9.2, 16.5, 10);
   flankingObsidianTentacles.push({ grp: fGrp, joints: fJoints, side });
  }
 }

 // The living midwater. Two instanced draws share no state with the reef's random stream.
 const updateTrenchLife=(()=>{
  let seed=0x71abbb37;
  const toss=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const signed=()=>toss()*2-1;
  const tide={value:0}, fear={value:0};
  function batch(name,count,isJelly){
   const geom=new T.InstancedBufferGeometry(), points=[], paint=[], triangles=[];
   const v=(x,y,z,ink,glint,glow=0)=>{
    points.push(x,y,z); paint.push(ink,glint,glow); return points.length/3-1
   };
   function seam(a,b,n){
    for(let i=0;i<n;i++){
     const j=(i+1)%n;
     triangles.push(a+i,a+j,b+i,b+i,a+j,b+j)
    }
   }
   function halo(x,y,z,rad){
    let a=v(x,y,z,-1,-1,rad);
    v(x,y,z,1,-1,rad);v(x,y,z,1,1,rad);v(x,y,z,-1,1,rad);
    triangles.push(a,a+1,a+2,a,a+2,a+3)
   }
   if(!isJelly){
    // Skull, operculum, gut and caudal peduncle. The swimming wave travels back from the gills.
    const x=[.475,.418,.32,.195,.03,-.148,-.27,-.352,-.392];
    const depth=[.009,.065,.102,.124,.113,.077,.035,.021,.023];
    for(let j=0;j<x.length;j++){
     for(let k=0;k<8;k++){
      const a=k*TAU/8, d=depth[j];
      v(x[j],d*cos(a)+.009*sin(j),.66*d*sin(a),.12+.23*(1+cos(a)),k===2||k===6?.34:.02);
     }
     if(j)seam((j-1)*8,j*8,8)
    }
    for(const side of [-1,1]){
     triangles.push(v(-.325,.01,0,.32,.16),v(-.583,.154*side,0,.47,.52),v(-.492,.005,0,.12,.18));
     triangles.push(v(.202,.014,.056*side,.15,.3),v(-.084,-.015,.16*side,.35,.32),v(.052,-.047,.066*side,.29,.08));
     // Subocular light and a row of much smaller photophores under the lateral line.
     halo(.343,.025,.067*side,.108);
     for(let q=0;q<5;q++)halo(.158-q*.084,-.061+q*.009,side*(.078-q*.01),.052)
    }
    triangles.push(v(.097,.114,0,.07,.18),v(-.089,.195,0,.21,.39),v(-.109,.075,0,.06,.12));
   }else{
    // Siphonophore: paired swimming bells, a common stem and three fine trailing tentilla.
    for(let k=0;k<3;k++){
     let prev;
     for(let j=0;j<43;j++){
      const f=j/42, theta=f*12+k*TAU/3, radius=.021+f*f*.048;
      const x=cos(theta)*radius, z=sin(theta)*radius, w=.0037*(1-.92*f);
      const m=v(x-w,-f,z,.07,.18);v(x+w,-f,z+.4*w,.14,.35);
      if(j)triangles.push(prev,prev+1,m,m,prev+1,m+1);prev=m;
     }
    }
    for(let j=0;j<22;j++){
     const f=j/22,theta=j*2.39996,r=.024+.018*f;
     const x=cos(theta)*r,y=-f*.75,z=sin(theta)*r;
     const size=.022*(1-.8*f);
     const a=v(x,y+.035,z,.16,.32);
     for(let k=0;k<6;k++)v(x+size*cos(k*TAU/6),y,z+size*sin(k*TAU/6),.36,.93);
     const b=v(x,y-.012,z,.09,.27);
     for(let k=0;k<6;k++)triangles.push(a,a+1+k,a+1+(k+1)%6,b,a+1+k,a+1+(k+1)%6);
     halo(x,y,z,size*3.4)
    }
   }
   geom.setIndex(triangles);
   geom.setAttribute('position',new T.Float32BufferAttribute(points,3));
   geom.setAttribute('stain',new T.Float32BufferAttribute(paint,3));
   const attrib=['originSize','bearing','livingTint'].map(key=>{
    const att=new T.InstancedBufferAttribute(new Float32Array(4*count),4);
    att.setUsage(T.DynamicDrawUsage);geom.setAttribute(key,att);return att;
   });
   geom.instanceCount=0;
   const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,fog:false,toneMapped:false,
    blending:isJelly?T.AdditiveBlending:T.NormalBlending,
    defines:isJelly?{COLONY:1}:{},
    uniforms:{tLife:tide,hush:fear},
    vertexShader:`
     attribute vec4 originSize, bearing, livingTint;
     attribute vec3 stain;
     uniform float tLife, hush;
     varying vec4 pigment;
     varying vec3 phosphor;
     void main(){
      vec3 p=position;
      float phase=livingTint.w;
      float wave;
      #ifdef COLONY
       float lag=-p.y;
       float a=phase+.74*tLife-lag*4.2;
       p.x+=sin(a)*(.026+.11*lag);
       p.z+=cos(a*.77+lag*2.)*(.03+.096*lag);
       wave=pow(max(.0,cos(phase+lag*12.-tLife*1.68)),6.);
       p.xz*=.94+.12*wave;
       vec3 colour=livingTint.rgb*(stain.x+stain.y*(.28+wave*.55));
       float opacity=.57;
      #else
       float tail=1.-smoothstep(-.58,.28,p.x);
       float beat=tLife*(8.1+sin(phase)*1.4)+phase+5.8*p.x;
       p.z+=tail*tail*(.136+.094*bearing.w)*sin(beat);
       p.y*=.79+.23*cos(phase);
       vec3 f=normalize(bearing.xyz);
       vec3 side=normalize(vec3(-f.z,0.,f.x));
       vec3 up=cross(side,f);
       float bank=.21*sin(beat*.42)+.32*f.y;
       p=f*p.x+up*(p.y-p.z*bank)+side*(p.z+p.y*bank);
       wave=pow(max(0.,sin(phase+2.45*tLife+originSize.x*.11)),6.);
       float silver=pow(abs(dot(side,normalize(cameraPosition-originSize.xyz))),3.);
       vec3 colour=vec3(.007,.02,.054)+livingTint.rgb*(stain.x*(.29+.5*silver)+stain.y*(.54+wave*.65));
       float opacity=.94;
      #endif
      vec3 world=originSize.xyz+p*originSize.w;
      vec4 eye=viewMatrix*vec4(world,1.);
      float range=length(eye.xyz);
      float visibility=smoothstep(2.,7.,range)*(1.-smoothstep(74.,154.,range))*(1.-smoothstep(151.,216.,-world.z));
      float lamp=1.-.86*hush;
      phosphor=vec3(0.);
      if(stain.z>0.){
       eye.xy+=stain.xy*stain.z*originSize.w;
       phosphor=vec3(stain.xy,1.);
       colour=livingTint.rgb*(1.24+.6*wave)+vec3(.14);
       opacity=.92;
      }
      gl_Position=projectionMatrix*eye;
      pigment=vec4(mix(vec3(.004,.007,.015),colour,exp(-range*.006)*lamp),opacity*visibility);
     }`,
    fragmentShader:`
     varying vec4 pigment;
     varying vec3 phosphor;
     void main(){
      float d=dot(phosphor.xy,phosphor.xy);
      float veil=mix(1.,.69*exp(-16.*d)+.31*exp(-4.*d),phosphor.z);
      gl_FragColor=vec4(pigment.rgb,pigment.a*veil);
     }`
   });
   const mesh=new T.Mesh(geom,mat);
   mesh.frustumCulled=false; mesh.name=name; mesh.visible=false;
   scene.add(mesh);
   let i=0;
   return {
    put(x,y,z,r,vx,vy,vz,alarm,tint,phase){
     attrib[0].setXYZW(i,x,y,z,r);attrib[1].setXYZW(i,vx,vy,vz,alarm);
     attrib[2].setXYZW(i,tint[0],tint[1],tint[2],phase); i++;
    },
    flush(){mesh.visible=i>0;geom.instanceCount=i;if(i)for(const a of attrib)a.needsUpdate=true;i=0}
   };
  }
  const fish=batch('Trench · migrating lanternfish',3*4*32,false);
  const lanterns=batch('Trench · pelagic colonies',18,true);
  const colours=[[.23,.94,.96],[.72,.53,1.],[.97,.62,.29]];
  const fleets=[], swarms=[];
  for(let k=0;k<3;k++)for(let i=0;i<4;i++){
   const members=[], count=[32,23,18][k];
   for(let n=0;n<count;n++){
    const a=TAU*toss(),r=sqrt(toss());
    members.push({u:signed()*12,v:r*cos(a)*3,w:r*sin(a)*5,phase:toss()*TAU,
     size:[1.31,1.93,2.38][k]*(.66+.65*toss()),lastX:0,lastY:0,lastZ:0});
   }
   fleets.push({k,members,x:i*111+(k-1)*8+signed()*8,speed:[3.38,-2.60,1.96][k],
    phase:TAU*toss(),delay:10+toss()*19,period:27+toss()*17,last:-100});
  }
  for(let i=0;i<18;i++)swarms.push({x:i*24+signed()*9,z:34+toss()*47,y:6-toss()*52,scale:5+toss()*10,a:toss()*TAU});
  let startle=0;
  return function(x,y,z,time,dt){
   tide.value=time;fear.value=Math.min(1,beastState.dread);
   const threat=Math.max(beastState.pullActive?1:0,uPhasePulse.value);
   startle+=(threat-startle)*(1-Math.exp(-Math.min(dt,.1)*(threat>startle?8:1.5)));
   // Wrap well outside the shader's visibility range. Each formation stays together at the seam.
   for(const f of fleets){
    const k=f.k, a=f.phase+time*.29;
    const raw=f.x+time*f.speed+2.7*sin(a);
    const cx=raw+444*round((x-raw)/444);
    if(abs(cx-x)>186){f.last=-100;continue}
    const rim=trenchRimZ(cx);
    const lap=(time+f.delay)/f.period;
    const cycle=floor(lap), age=lap-cycle;
    const dive=smoothstep(.43,.76,age)*(1-smoothstep(.76,1.,age));
    const dz=32+25*k+sin(.43*a)*4+21*dive;
    const cy=6-k*18+sin(.54*a)*4-46*dive;
    if(hypot(cx-x,cy-y,rim-dz-z)>186){f.last=-100;continue}
    const wake=age*f.period-4.3*sin(29.87*cycle+f.phase)-8;
    const pulse=smoothstep(.0,.73,wake)*(1-smoothstep(.75,4.8,wake));
    const alarm=max(startle,pulse);
    const history=time>f.last&&time-f.last<.18;
    for(const m of f.members){
     const p=m.phase+time*.82;
     const xx=cx+m.u*(1+.48*alarm)+sin(p)*.82;
     const zz=rim-dz+m.w*(1+alarm)+1.64*cos(.58*p)+2.5*sin(a+.094*m.u);
     const yy=cy+m.v*(1+1.75*alarm)+.78*sin(p*.81)+1.64*cos(a*.69+.29*m.u);
     const vx=history?xx-m.lastX:f.speed;
     const vy=history?yy-m.lastY:0;
     const vz=history?zz-m.lastZ:0;
     m.lastX=xx;m.lastY=yy;m.lastZ=zz;
     if(abs(xx-x)>155||abs(zz-z)>155||abs(yy-y)>155)continue;
     fish.put(xx,yy,zz,m.size,abs(vx)+abs(vz)<.00001?f.speed:vx,vy,vz,alarm,colours[k],m.phase);
    }
    f.last=time;
   }
   for(const s of swarms){
    const xx=s.x+432*round((x-s.x)/432)+3*sin(.17*time+s.a);
    const yy=s.y+2.85*sin(time*.19+s.a), zz=trenchRimZ(xx)-s.z+3.4*cos(time*.16+s.a);
    if(hypot(xx-x,yy-y,zz-z)<172)lanterns.put(xx,yy,zz,s.scale,0,0,0,0,colours[round(s.a*6)%3],s.a);
   }
   fish.flush(); lanterns.flush();
  };
 })();

 // Fixed bearings along the drowned processional way.
 const SPOTS = [
  {name:'Thalassopolis',x:0,z:18,y:6.52,yaw:0,pitch:.174},
  {name:'Drowned Avenue',x:0,z:19.5,y:null,yaw:0,pitch:.10},
  {name:'The Aqueduct',x:0,z:10.8,y:seabedH(0,10.8)+12.2,yaw:0,pitch:-.11},
  {name:'The Trench',x:0,z:-68.32,y:14.82,yaw:0,pitch:-.805},
  {name:'The Weeping Shrine',x:0,z:-48.2,y:14.74,yaw:0,pitch:.14},
  {name:'The Wrack',x:-71,z:45,y:null,yaw:-1.7,pitch:.19}

 ];

 let px = SPOTS[0].x, pz = SPOTS[0].z, py = getSurfaceY(px, pz, null);
 let yaw = SPOTS[0].yaw, pitch = SPOTS[0].pitch;
 let clockSec=0,toastUntil=0,soundOn=false,autoTone=!harbour.muted;

 function showToast(msg, dur = 3.4) {
  const t = el('abyssToast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  toastUntil = clockSec + dur;
 }

 function speaker(){
    el('btnAudio').setAttribute('aria-pressed',String(soundOn||autoTone));
    el('btnAudio').setAttribute('aria-label',(autoTone||soundOn)?'Mute sound':'Turn sound on');
    el('arrivalSound').textContent=autoTone?'Tap for sound':soundOn?'Mute':'Enable sound';
 }
 function unlockSea(){
    if(autoTone){autoTone=false;soundOn=window.RiteAudio.set(true);speaker();}
    else if(soundOn)window.Song.enable(true);
 }
 function toggleAudio(){const needed=!(autoTone||soundOn);autoTone=false;soundOn=window.RiteAudio.set(needed);speaker();}
 el('btnAudio').onclick=toggleAudio;speaker();

 const btn=(id)=>el(id);
 function applyAbyssFxUI() {
   document.body.dataset.quiet=String(fx.mode==='steady');const auto=fx.mode==='tide',quiet=fx.mode==='steady';
   const labels=[
     ['btnPsy','Psychedelic',PSY_TIERS[fx.psyIdx].label],
     ['btnPix','Pixels',Math.round(PIX_TIERS[fx.pixIdx].scale*100)+"%"],
     ['btnGlitch','Glitch',GLITCH_TIERS[fx.glitchIdx].label],
     ['btnGothic','Abyss',GOTHIC_TIERS[fx.gothicIdx].label]
   ];
   for(const [id,name,setting] of labels){
     const e=btn(id);e.textContent=name+(quiet||auto?'':'  ·  '+setting);e.classList.toggle('active',!quiet&&!auto);
   }
   for(const [id,on] of [['btnFlow',auto],['btnStill',quiet],['btnHardcore',fx.hardcore]]){
     btn(id).classList.toggle('active',on);
     btn(id).setAttribute('aria-pressed',String(on));
   }
   const vig=el('abyssVignette');
   vig.style.setProperty('--vig-edge',quiet?'.67':'.8');vig.style.setProperty('--vig-mid',quiet?'.25':'.36');
   if(quiet)ventFlash=0;
 }
 function setMode(mode,hard=false){
    fx.mode=mode;fx.hardcore=hard;
    vision.clear();applyAbyssFxUI();
    showToast(mode==='steady'?'Low motion  ·  Distortion retained':hard?'Hardcore undertow':'Undertow  ·  Effects change with the current',2.2);
 }
 function toggleMenu(){el('abyssToast').hidden=true;
    btn('channels').hidden=!btn('channels').hidden;
    btn('btnFX').setAttribute('aria-expanded',String(!btn('channels').hidden));
 }

 btn('btnFX').onclick=toggleMenu;
 btn('btnStill').onclick=()=>setMode(fx.mode==='steady'?'tide':'steady');
 btn('btnFlow').onclick=()=>setMode('tide');
 btn('btnHardcore').onclick=()=>setMode('tide',!fx.hardcore);
 for(const [id,key,bank,name] of [
    ['btnPsy','psyIdx',PSY_TIERS,'Psychedelic'],['btnPix','pixIdx',PIX_TIERS,'Pixels'],
    ['btnGlitch','glitchIdx',GLITCH_TIERS,'Glitch'],['btnGothic','gothicIdx',GOTHIC_TIERS,'Abyss']
 ]){
   btn(id).onclick=()=>{
     fx.mode='manual';fx.hardcore=false;fx[key]=(fx[key]+1)%bank.length;
     vision.clear(); applyAbyssFxUI();
   };
 }

 // A single clock governs the gauge, the pressure cues and the three knots of wrack.
 // The live dive and the visor use independent layers. A different plate,
 // camera seed or stretch of ink never changes the hand-off.
 const arrival=(()=>{
  const layer=el('descent'),rake=el('rake'),wrack=el('wrack'),water=el('ink');
  const arm=window.Grasp(el('grasp')),silt=window.Silt(el('loam'));
  const embrace=el('embrace'),clutch=window.Embrace(embrace),visor=window.Undercurrent(el('pressurePrint'),false);
  const beats=[[5.85,-1,.79],[6.57,1,.94],[7.15,-1,1.12],[7.94,1,1.14],[8.65,-1,1.22],[9.28,1,1]];
  let cup=0,lastWrap=-100;
  const nodes=el('knots').querySelectorAll('b');
  const note=(event,i)=>{if(soundOn)window.Song.note(event,i);};
  let state='boot',time=0,last=0,lastInk=-100,lastLoam=-99,lastKelp=-100;
  let turn=0,part=0,from=0,side=1,at=-99,pressed=null,grip=false,plunge=false,impact=false;
  let disappear=0;
  const still=()=>fx.mode==='steady';
  function title(){
    el('arrivalSound').textContent=autoTone?'Tap for sound':soundOn?'Mute':'Unmute';
    el('arrivalSound').setAttribute('aria-pressed',String(soundOn||autoTone));
    el('introStill').textContent=still()?'Full motion':'Low motion';
  }
  function frame(t,force=false){
    const w=window.innerWidth,h=window.innerHeight,q=still();
    const sink=smoothstep(6.82,10.11,t);
    const tow=smoothstep(4.01,7.03,t)*(1-smoothstep(8.23,9.68,t));
    const shake=q?0:(.11*tow+smoothstep(6.73,7.34,t)*(1-smoothstep(7.36,8.8,t)))*.95;
    const depth=9996+4*smoothstep(0,1.38,t)+924*(q?pow(sink,1.38):.342*smoothstep(6.91,7.98,t)+.658*smoothstep(7.92,10.11,t));
    el('fathoms').textContent=round(depth).toLocaleString('en-AU');
    el('meter').style.opacity=String(1-smoothstep(5.84,8.63,t));
    el('freeTitle').style.opacity=String(1-smoothstep(1.42,3.6,t));
    // The first tether lists the mask. The other takes up slack, arrests it
    // for a fraction of a second then drags it through the water in two pulls.
    const S=(a,b)=>smoothstep(a,b,t), bell=(a,b,c,d)=>S(a,b)*(1-S(c,d));
    const span=min(w,h),stillness=q?0:1;
    const left=bell(5.51,6.12,6.16,6.86),right=bell(6.31,6.72,6.74,7.32);
    const first=bell(6.96,7.43,7.45,8.31),lastHaul=bell(7.89,8.91,8.93,10.43);
    const yaw=stillness*(-.086*left+.061*right-.249*first+.18*lastHaul-.065*bell(9.25,9.91,9.95,11.63));
    let impactX=0,impactY=0,kick=0;
    for(let k=0;k<beats.length;k++){
      const [at,side,weight]=beats[k],u=t-at;
      if(u<0||u>1.17||q)continue;
      const gain=weight*smoothstep(0,.038,u)*Math.exp(-u*(k<2?6.8:4.66));
      kick+=gain;
      impactX+=side*gain*(cos((21+k*2.57)*u)+.32*sin(58*u));
      impactY+=gain*(-sin((33+k)*u+.46)+.18*cos(61*u));
    }
    const yank=stillness*bell(6.88,7.22,9.16,10.48);
    const slack=stillness*bell(4.2,5.88,10.08,12.8);
    const Jx=span*(.049*impactX+.011*yank*sin(25*t)+.32*yaw);
    const Jy=span*(.052*impactY+.015*yank*cos(47*t)-stillness*(.092*first+.065*lastHaul));
    const cant=yaw+.052*impactX+.031*slack*sin(2.18*t);
    const pressure=kick*.14+yank*.20+abs(cant)*1.41+slack*.081;
    const movePane=(n,base)=>{
      const st=el(n).style;
      st.transform=q||!pressure?'none':'translate3d('+(Jx*base).toFixed(2)+'px,'+(Jy*base).toFixed(2)+'px,0) rotate('+(cant*base).toFixed(4)+'rad) scale('+(1+pressure*base).toFixed(3)+')';
    };
    movePane('loam',.77);movePane('grasp',.64);const st=el('pressurePrint').style;
    st.transform=q||!pressure?'none':'translate3d('+(Jx*.09).toFixed(2)+'px,'+(Jy*.09).toFixed(2)+'px,0) rotate('+(cant*.071).toFixed(4)+'rad) scale('+(1+pressure*.092).toFixed(3)+')';
    el('meter').style.translate=q?'':(Jx*.66)+'px '+(Jy*.67)+'px';
    el('diveBar').style.translate=q?'':(Jx*.27)+'px '+(Jy*.25)+'px';
    el('arrivalLine').style.opacity=String(1-.46*min(1,kick+yank*.23));

    if(t<9.36){
      // Glide in the existing Free Dive coordinate system, with acceleration
      // concentrated at the moment the sucker rows cinch down.
      const drop=2.65*t+(q?sink*224:87*S(7.01,7.76)+137*S(7.96,9.52));
      if(!q)water.style.backgroundPosition='50% '+(50+drop*.16)+'%';
      const roll=q?0:.095*tow*sin(2.12*t)+shake*.033*cos(23*t)+cant;
      water.style.transform='scale('+(1.004+(q?0:tow*.20+shake*.08+pressure))+') rotate('+roll+'rad) translate('+(6*shake*cos(36*t)+Jx)+'px,'+(13*shake*sin(44*t)+Jy)+'px)';
    }
    // The diver's lamp catches a veil of disturbed material behind the
    // near feelers. They emerge as intermittent silhouettes, never a head.
    if(t<9.5){
       const cloud=smoothstep(3.33,6.27,t)*(1-smoothstep(7.09,9.16,t));
       el('lanternSilt').style.opacity=String(.57*cloud);
       el('lanternSilt').style.transform=q?'none':'translate3d('+4*sin(t*1.91)+'%,'+(-13*cloud)+'%,0)';
    }
    if(force||t-lastInk>=.048){
      lastInk=t;arm.draw(t,w,h,q);
    }
    if(t>7.6&&(force||t-lastKelp>=.038)){
      lastKelp=t;const drawTime=q?2.8:1.33*t+.7*sin(t*.84);
      window.Kelp.draw(wrack,w,h,drawTime,part,side,q);
      wrack.style.opacity=String(smoothstep(8.16,9.32,t)*(1-smoothstep(2.77,3,part)));
      wrack.style.transform=q?'none':'scale('+(1.095-.056*smoothstep(9.1,15.5,t))+') rotate('+(.022*cos(t*.86))+'rad)';
    }
    // Two turbulent passes. Both fully opaque frames occur while the
    // scene behind them changes; arms survive the change and then retract.
    if(force||t-lastLoam>=.048){
      lastLoam=t;
      // The silt has a moving front, thickest at the bottom. It gets a
      // two-second head start on the first feelers and travels faster.
      const front=smoothstep(.52,5.17,t),burst=smoothstep(7.14,8.98,t);
      const settling=smoothstep(10.06,15.94,t),thin=smoothstep(15.3,18.47,t);
      const gripMist=.94-(.112+(q?0:.067*cos(2.04*t)))*smoothstep(3.42,5.95,t);
      const strength=smoothstep(.52,2.22,t)*lerp(gripMist,1,burst)*(1-.67*settling)*(1-.31*thin)*(1-smoothstep(1.85,3,part));
      const flow=(.43+.21*smoothstep(4.51,6.35,t))*(1-burst)+.29*settling;
      if(strength>.003)silt.lift(t,w,h,strength,front,flow,q);else silt.clear();
    }
    if(force||t-lastWrap>=(q?.073:.038)){
      lastWrap=t;clutch.draw(t,w,h,q);
      if(t>3.45&&t<14.27){
        visor.draw(t,w,h,q,[el('grasp'),el('loam'),embrace],0,{lean:cant,x:Jx/span,y:Jy/span,kick});
        layer.classList.add('wetGlass');
      }else if(layer.classList.contains('wetGlass')){
        layer.classList.remove('wetGlass');visor.clear();
      }
    }
    if(t>=9.36&&water.style.opacity!=='0'){water.style.opacity='0';document.documentElement.classList.remove('crossing')}
  }
  function growl(){
   if(soundOn)window.Bellow.play(window.Song.rite(),'drag',0);
  }
  function start(){
    window.Bellow.stop();
    if(state==='open'){rite.refresh('intro');vision.clear()}
    el('channels').hidden=true;el('btnFX').setAttribute('aria-expanded','false');el('abyssHud').hidden=true;
    el('abyssToast').hidden=true;el('skip').disabled=false;
    state='fall';cup=0;lastWrap=-100;time=1.38;grip=plunge=impact=false;turn=from=part=0;side=1;pressed=null;at=-99;
    lastInk=lastLoam=lastKelp=-100;
    rake.hidden=true;wrack.style.opacity='0';layer.hidden=false;layer.classList.remove('land','leaving');
    for(const n of nodes)n.classList.remove('done');
    el('rakeWord').textContent='Part the kelp';el('tip').textContent='Swipe or tap three times';
    el('originName').textContent='The Undertow';
    title();if(soundOn)window.RiteAudio.set(true);
    water.style.opacity='1';water.style.transform='none';arm.clear();clutch.clear();silt.clear();visor.clear();layer.classList.remove('wetGlass');el('lanternSilt').style.opacity='0';
    last=performance.now();note('cross');frame(time,true);
  }
  function finish(){
    if(state==='open'||state==='fade')return;
    document.documentElement.classList.remove('crossing');window.Bellow.stop();state='fade';layer.classList.add('leaving');disappear=performance.now();
    vision.clear();lastT=performance.now();note('bloom');
  }
  function step(now){
    if(state==='boot'){
      if(autoTone){
        soundOn=window.RiteAudio.set(true);
        autoTone=!(soundOn&&window.Song.rite()?.ac.state==='running');speaker();
      }
      if(harbour.fromDive)start();
      else{state='open';layer.hidden=true;rite.refresh('reef')}
      harbour.ready();return;
    }
    if(state==='open')return;

    if(state==='loading'){if(now-last<1400)return;state='fall';last=now;}
    if(state==='fade'){
      if(now-disappear>1200){
        state='open';layer.hidden=true;arm.clear();clutch.clear();silt.clear();visor.clear();layer.classList.remove('wetGlass');rite.refresh('reef');
      }
      return;
    }
    const delta=clamp((now-last)/1000,0,.116);last=now;time+=delta;
    if(state==='fall'){
      if(!grip&&time>=5.39){grip=true;note('grasp');growl();}
      while(cup<beats.length&&time>=beats[cup][0]){
        if(soundOn)window.Bellow.suck(window.Song.rite(),min(1,beats[cup][2]));
        if(harbour.haptics&&!still()&&window.navigator?.vibrate)try{window.navigator.vibrate(cup<2?33:[54,32,40])}catch{}
        cup++;
      }
      if(!plunge&&time>=6.94){plunge=true;note('fall');}
      if(!impact&&time>=9.24){impact=true;note('kelp',0);}
      if(time>=15.95){state='wrack';rake.hidden=false;layer.classList.add('land');note('kelp',0)}
    }
    if(state==='wrack'){
      part=lerp(from,turn,smoothstep(0,still()?.29:.86,time-at));
      if(turn===3&&part>=3){finish();return}
    }
    frame(time);
  }
  function sweep(dir){
    if(state!=='wrack'||turn>=3)return;
    unlockSea();title();at=time;from=part;side=dir||((turn%2)?1:-1);
    nodes[turn].classList.add('done');turn++;note('kelp',turn);
    el('tip').textContent=['','Two strands left','One strand left',''][turn];
    if(turn===3)el('rakeWord').textContent='';
  }
  rake.addEventListener('pointerdown',e=>{
    if(e.isPrimary===false||e.button>0)return;
    e.preventDefault();pressed=[e.pointerId,e.clientX];rake.setPointerCapture?.(e.pointerId);
  });
  rake.addEventListener('pointerup',e=>{
    if(pressed&&pressed[0]===e.pointerId){
      const d=e.clientX-pressed[1];pressed=null;sweep(abs(d)>11?Math.sign(d):0);
    }
  });
  rake.addEventListener('pointercancel',()=>pressed=null);
  rake.addEventListener('click',e=>{if(e.detail===0&&!e.pointerType)sweep(0)});
  layer.addEventListener('pointerup',e=>{
    if(autoTone&&e.target===layer){unlockSea();title();if(time<1.44)note('cross');if(grip&&time<8.1)growl()}
  });
  el('arrivalSound').onclick=()=>{
    if(autoTone)unlockSea();else toggleAudio();
    title();if(!soundOn)window.Bellow.stop();else if(grip&&time<8.1)growl();if(soundOn)note(state==='wrack'||impact?'kelp':plunge?'fall':grip?'grasp':'cross',turn);
  };
  el('introStill').onclick=()=>{setMode(still()?'tide':'steady');title();el('abyssToast').hidden=true};
  el('skip').onclick=()=>{unlockSea();title();finish()};
  el('replay').onclick=()=>{if(state==='open')start()};

  for(const id of ['openWater','chooseWater']){
    el(id).textContent=harbour.fromDive?'Keep diving':'Return to the surface';
    el(id).onclick=()=>harbour.leave();
  }
  el('land').onclick=()=>harbour.surface();
  document.addEventListener('visibilitychange',()=>{last=performance.now()});
  return {step,skip:finish,sweep,locked:()=>state!=='open',freeze:()=>state==='fall'||state==='loading'};
 })();

 // The water, viewpoint and summoned encounter run on one film clock.

 let lastT = performance.now();
 const fishDummy = new T.Object3D();

 function tick(now) {
  requestAnimationFrame(tick);
  if(document.hidden||rite.phase()==='room'){lastT=now;return;}
  const dt=clamp((now-lastT)*.001,.0001,.135);
  // Render the first reef frame before starting its film, keeping shader
  // compilation out of the critical 3.6 second sequence.
  if(started){
    arrival.step(now);
    if(arrival.freeze()){lastT=now;return;}
  }
  lastT = now;
  clockSec += dt;
  uTime.value = clockSec;
  if(!rite.step(dt))return;
  vision.sample(clockSec,dt);
  const optics=vision.signals, still=fx.mode==='steady';
  uPhasePulse.value = max(0, uPhasePulse.value - dt * 0.28);
  shrineAwakened = max(0, shrineAwakened - dt * 0.06);

  // ==================== UPDATE SUBMERGED BLACK-OBSIDIAN MONSTER (RED EYES BELOW) & SINGLE SLAPPING TENTACLE ====================
  {
   // Only a plunge into the abyss provokes a strike. There is no lateral leash.
   const minEdge=min(pz-trenchRimZ(px)+43,py+42);
   beastState.edgeDist=minEdge;
   const targetDirX=0,targetDirZ=-1;

   beastState.dirX = lerp(beastState.dirX, targetDirX, 1 - Math.exp(-dt * 2.2));
   beastState.dirZ = lerp(beastState.dirZ, targetDirZ, 1 - Math.exp(-dt * 2.2));
   const dLen = max(0.001, hypot(beastState.dirX, beastState.dirZ));
   const ndx = beastState.dirX / dLen, ndz = beastState.dirZ / dLen;

   // Red-eye & tentacle dread clarity escalates monotonically from 18% (faint abyssal red eyes below) -> 98% near any boundary!
   const proxFactor = 1.0 - smoothstep(0.0, 34.0, max(0.0, minEdge));
   const targetClarity = beastState.pullActive ? 0.99 : (0.18 + proxFactor * 0.80);
   beastState.clarity = lerp(beastState.clarity, targetClarity, 1 - Math.exp(-dt * 6.0));
   uBeastClarity.value = beastState.clarity;

   // Keep submerged obsidian bulk background matched to pitch-black abyssal void (#010204)!
   uBeastBgCol.value.setRGB(0.004, 0.007, 0.015);

   // CRITICAL: The Monster HIMSELF stays permanently submerged deep down in the abyss (y = -195m .. -158m — NEVER emerges!)
   // His titanic glowing red eyes shift silently beneath the reef gullet toward whichever edge you approach, staring UP at you!
   const eyeHorizDist = lerp(155.0, 96.0, proxFactor);
   const submergedDepthY = lerp(-192.0, -158.0, proxFactor) + sin(clockSec * 0.45) * 3.0;
   beastGroup.position.set(px*.78+ndx*eyeHorizDist+px*.22*smoothstep(20,60,abs(px)),submergedDepthY,min(-98,pz+ndz*eyeHorizDist));
   beastGroup.lookAt(px, py + 12.0, pz);

   for (let i = 0; i < beastEyeHalos.length; i++) {
    const eh = beastEyeHalos[i];
    const pulse = 0.88 + 0.16 * sin(clockSec * 3.6 + i);
    eh.haloMat.opacity = clamp((0.24 + beastState.clarity * 0.76) * pulse, 0.20, 1.0);
    eh.halo.scale.set(eh.baseSc * (0.78 + beastState.clarity * 0.52) * pulse, eh.baseSc * 0.62 * pulse, 1);
   }

   // Dread factor drains the Reef's bright disco exposure into cold oppressive darkness near the Beast & during the Slap!
   const targetDread = beastState.pullActive ? 1.0 : smoothstep(0.18, 0.95, proxFactor) * 0.78;
   beastState.dread = lerp(beastState.dread, targetDread, 1 - Math.exp(-dt * 7.0));

  }

  // Animate Transient Ruins, Swaying Kelp, Breathing Iridescent Pearl-Clams & Trench Hydrothermal Plumes!
  const hueT = fract(clockSec * 0.11 + uPhasePulse.value * 0.5);
  matTransientWire.color.setHSL(hueT, 1.0, 0.58);
  matTransientWire.opacity = 0.28 + 0.36 * (0.5 + 0.5 * sin(clockSec * 2.6)) * min(1.5, uPsy.value * 0.65);

  for (let i = 0; i < transientFloatingRuins.length; i++) {
   const tr = transientFloatingRuins[i];
   const sp = tr.spin * (0.7 + uPsy.value * 0.55);
   tr.mesh.rotation.y = clockSec * sp + tr.seed;
   tr.mesh.position.y = tr.baseY + sin(clockSec * 1.45 + tr.seed) * tr.amp;
   if (tr.ring) tr.ring.rotation.z = -clockSec * sp * 1.6;
  }
  for (let i = 0; i < swayingKelpAndFans.length; i++) {
   const kf = swayingKelpAndFans[i];
   kf.grp.rotation.z = sin(clockSec * 1.5 + kf.seed) * 0.11;
   kf.grp.rotation.x = cos(clockSec * 1.2 + kf.seed) * 0.08;
  }
  for (let i = 0; i < clamPearls.length; i++) {
   const cp = clamPearls[i];
   const open = 0.5 + 0.5 * sin(clockSec * 1.1 + cp.seed);
   cp.upperShell.rotation.x = -0.25 - open * 0.68;
   cp.pearl.position.y = 0.45 + open * 0.36;
   cp.pearl.rotation.y = clockSec * 1.4;
  }

  // Animate Creepy Weeping Gothic Shrine Effigy & 7 Watching Abyssal Eyes
  if (weepingEffigy) {
   weepingEffigy.position.y = 4.4 + sin(clockSec * 1.7) * 0.38 + shrineAwakened * 1.1;
   weepingEffigy.rotation.y = sin(clockSec * 0.5) * 0.22;
   for (let i = 0; i < shrineEyes.length; i++) {
    const se = shrineEyes[i];
    const ea = se.ang + clockSec * (0.65 + shrineAwakened * 1.8);
    se.grp.position.set(cos(ea) * 2.45, 1.75 + sin(ea * 2.0 + clockSec) * 0.45, sin(ea) * 0.95);
    se.grp.lookAt(px, py + 1.65, pz);
   }
  }

  // Animate All 13 Marine & Deep-Sea Creature Species!
  for (let i = 0; i < creatures.jellies.length; i++) {
   const jl = creatures.jellies[i];
   const pulse = sin(clockSec * 2.4 + jl.seed);
   jl.grp.position.y = jl.by + sin(clockSec * 0.55 + jl.seed) * 2.8;
   jl.grp.position.x = jl.bx + cos(clockSec * 0.32 + jl.seed) * 2.2;
   jl.bell.scale.set(1.0 + pulse * 0.14, 1.0 - pulse * 0.16, 1.0 + pulse * 0.14);
   for (let t = 0; t < jl.tents.length; t++) jl.tents[t].rotation.z = sin(clockSec * 3.1 + jl.seed + t) * 0.22;
  }
  for (let i = 0; i < creatures.mantas.length; i++) {
   const m = creatures.mantas[i];
   const a = clockSec * m.spd + m.ph;
   const nx = m.cx + cos(a) * m.rx, nz = m.cz + sin(a * 2.0) * m.rz * 0.55, ny = m.cy + sin(a * 1.5) * 2.2;
   m.grp.position.set(nx, ny, nz);
   m.grp.rotation.y = atan2(-sin(a) * m.rx * m.spd, cos(a * 2.0) * m.rz * 1.1 * m.spd);
   const flap = sin(clockSec * 3.4 + m.ph) * 0.36;
   m.lw.rotation.z = flap; m.rw.rotation.z = -flap;
  }
  for (let i = 0; i < creatures.anglers.length; i++) {
   const ag = creatures.anglers[i];
   const a = clockSec * ag.spd + ag.ph;
   ag.grp.position.set(ag.cx + cos(a) * ag.r, ag.cy + sin(clockSec * 1.2 + ag.ph) * 0.9, ag.cz + sin(a) * ag.r);
   ag.grp.rotation.y = atan2(-sin(a) * ag.spd, cos(a) * ag.spd);
   ag.tail.rotation.y = sin(clockSec * 7.5 + ag.ph) * 0.42;
   ag.lure.scale.setScalar(0.85 + 0.35 * sin(clockSec * 6.0 + ag.ph));
  }
  for (let i = 0; i < creatures.ctenos.length; i++) {
   const ct = creatures.ctenos[i];
   ct.grp.position.y = ct.by + sin(clockSec * 0.9 + ct.seed) * 1.8;
   ct.grp.rotation.y = clockSec * 0.8 + ct.seed;
   ct.grp.rotation.x = sin(clockSec * 0.6 + ct.seed) * 0.35;
   ct.podMat.color.setHSL(fract(clockSec * 0.18 + i * 0.08), 1.0, 0.58);
   ct.coreMat.color.setHSL(fract(clockSec * 0.18 + i * 0.08 + 0.45), 1.0, 0.60);
  }
  for (let i = 0; i < creatures.serpents.length; i++) {
   const sp = creatures.serpents[i];
   for (let s = 0; s < sp.segs.length; s++) {
    const tLag = clockSec * sp.spd - s * 0.14 + sp.ph;
    sp.segs[s].position.set(sp.cx + cos(tLag) * sp.rx, sp.cy + sin(tLag * 3.2 + s * 0.4) * 1.6, sp.cz + sin(tLag) * sp.rz);
    sp.segs[s].rotation.y = -tLag;
   }
  }
  for (let i = 0; i < creatures.turtles.length; i++) {
   const tt = creatures.turtles[i];
   const a = clockSec * tt.spd + tt.ph;
   tt.grp.position.set(tt.cx + cos(a) * tt.rx, tt.cy + sin(a * 2.0) * 1.1, tt.cz + sin(a) * tt.rz);
   tt.grp.rotation.y = atan2(-sin(a) * tt.rx * tt.spd, cos(a) * tt.rz * tt.spd);
   const stroke = sin(clockSec * 2.6 + tt.ph) * 0.42;
   tt.flL.rotation.x = stroke; tt.flR.rotation.x = stroke;
  }
  for (let i = 0; i < creatures.pixelSprites.length; i++) {
   const ps = creatures.pixelSprites[i];
   ps.sp.position.y = ps.by + sin(clockSec * 1.8 + ps.seed) * 0.75;
   ps.sp.position.x = ps.bx + cos(clockSec * 0.9 + ps.seed) * 0.65;
  }
  for (let i = 0; i < creatures.puffers.length; i++) {
   const pf = creatures.puffers[i];
   const puff = 0.85 + 0.35 * (0.5 + 0.5 * sin(clockSec * 2.2 + pf.seed));
   pf.grp.scale.setScalar(puff);
   pf.grp.position.y = pf.by + sin(clockSec * 1.3 + pf.seed) * 0.8;
   pf.grp.rotation.y = clockSec * 0.5 + pf.seed;
  }
  for (let i = 0; i < creatures.cuttles.length; i++) {
   const cu = creatures.cuttles[i];
   cu.grp.position.x = cu.bx + sin(clockSec * 0.7 + cu.seed) * 2.8;
   cu.grp.position.y = cu.by + cos(clockSec * 1.1 + cu.seed) * 1.1;
   cu.grp.rotation.y = cos(clockSec * 0.7 + cu.seed) * 1.2;
   cu.cMat.color.setHSL(fract(clockSec * 0.25 + i * 0.11), 0.95, 0.55);
  }
  for (let i = 0; i < creatures.crabs.length; i++) {
   const cr = creatures.crabs[i];
   const nx = cr.bx + sin(clockSec * 0.45 + cr.seed) * 2.6;
   const nz = cr.bz + cos(clockSec * 0.35 + cr.seed) * 1.8;
   cr.grp.position.set(nx, seabedH(nx, nz), nz);
   cr.grp.rotation.y = sin(clockSec * 0.45 + cr.seed) * 0.6;
  }
  if (creatures.fishInst) {
   for (let i = 0; i < creatures.fishSchools.length; i++) {
    const fs = creatures.fishSchools[i];
    const a = clockSec * fs.spd + fs.ph;
    const fx0 = fs.cx + cos(a) * fs.rx + sin(clockSec * 3.1 + fs.ph) * 0.55;
    const fz0 = fs.cz + sin(a) * fs.rz;
    const fy0 = fs.cy + sin(a * 2.0 + fs.ph) * 1.35;
    fishDummy.position.set(fx0, fy0, fz0);
    fishDummy.rotation.set(0, atan2(-sin(a) * fs.rx * fs.spd, cos(a) * fs.rz * fs.spd), sin(clockSec * 9.0 + fs.ph) * 0.18);
    fishDummy.updateMatrix();
    creatures.fishInst.setMatrixAt(fs.idx, fishDummy.matrix);
   }
   creatures.fishInst.instanceMatrix.needsUpdate = true;
  }
  for (let i = 0; i < creatures.leviathans.length; i++) {
   const lv = creatures.leviathans[i];
   const rise = shrineAwakened * 44.0;
   for (let s = 0; s < lv.segs.length; s++) {
    const tLag = clockSec * lv.spd - s * 0.11 + lv.ph;
    const lx = lv.cx + cos(tLag) * lv.rx, lz = lv.cz + sin(tLag * 2.0) * lv.rz;
    const ly = lv.baseY + rise + sin(tLag * 2.4 - s * 0.35) * 5.5;
    lv.segs[s].position.set(lx, ly, lz);
    lv.segs[s].rotation.y = atan2(-sin(tLag) * lv.rx * lv.spd, cos(tLag * 2.0) * lv.rz * 2.0 * lv.spd);
   }
  }

  for (let i = 0; i < moteCount; i++) {
   const [bx, by, bz, sp, ph] = moteSeeds[i];
   const ny = ((by + 48 + clockSec * sp) % 92) - 48;
   motePos[i * 3] = bx + sin(clockSec * 0.8 + ph) * 0.7;
   motePos[i * 3 + 1] = ny;
   motePos[i * 3 + 2] = bz + cos(clockSec * 0.7 + ph) * 0.7;
  }
  moteGeo.attributes.position.needsUpdate = true;

  const hazelNow = computeHazelEdgeFactor(px, pz);
  uHazelEdge.value = lerp(uHazelEdge.value, hazelNow, 1 - Math.exp(-dt * 6.5));
  const hAmt = uHazelEdge.value;
  scene.fog.color.copy(baseAbyssFogCol).lerp(hazelEdgeFogCol, hAmt * 0.96);
  scene.fog.density=optics.fog+hAmt*.024;
  hemiLight.color.copy(baseHemiSkyCol).lerp(hazelHemiSkyCol, hAmt * 0.78);
  hemiLight.groundColor.copy(baseHemiGndCol).lerp(hazelHemiGndCol, hAmt * 0.82);
  const hmEl = el('hazelMistOverlay');
  if(hmEl)hmEl.style.opacity=(hAmt*.54).toFixed(3);

  // Periodic Hydrothermal Bioluminescent Flashes (Suppressed completely when the Beast's cold dread encroaches — ZERO fluoro!)
  const dreadSuppress = 1.0 - clamp(beastState.dread * 1.35, 0.0, 1.0);
  const gStorm=optics.storm*dreadSuppress;
  if (gStorm > 0.05 && clockSec > nextVentFlashAt) {
   ventFlash=.19+rand()*.34*gStorm;
   nextVentFlashAt = clockSec + max(1.8, (6.5 - gStorm * 3.0) * (0.6 + rand() * 0.8));
  }
  ventFlash=still?0:max(0,ventFlash-dt*.98)*dreadSuppress;
  const twEl = el('transientWave');
  if(twEl)twEl.style.opacity=still?'0':clamp((ventFlash*.32+uPhasePulse.value*.3)*dreadSuppress,0,.43).toFixed(3);
  // Drain exposure downward from 0.96 -> 0.54 as the Beast's cold obsidian horror swallows the Reef's disco light!
  renderer.toneMappingExposure=(.95+ventFlash*.25+uPhasePulse.value*.18)*(1-beastState.dread*.39);

  rite.move(cam,optics,still);
  waterDome.position.copy(cam.position);

  placeGround(px,pz);placeStone(px,py,pz);
  updateForest(cam.position.x,cam.position.y,cam.position.z,clockSec,dt);
  updateTrenchLife(px,py,pz,clockSec,dt);
  updateOutreef(px,pz);

  dirLight.target.position.set(px, py, pz);
  dirLight.position.set(px + 24, py + 95, pz + 18);
  dirLight.target.updateMatrixWorld();

  if(clockSec>toastUntil||arrival.locked()||!el('channels').hidden)el('abyssToast').hidden=true;

  if(!started || now-lastDraw>=22 || (!arrival.locked()&&rite.phase()==='approach')){vision.draw();lastDraw=now;}
  if(!started){started=true;arrival.step(performance.now());}

 }

 applyAbyssFxUI();
 // Combine solid, fixed detail once. Keep animated subtrees, instanced beds and
 // transparent surfaces independent so their motion and draw order survive.
 {
  const live = new Set([weepingEffigy]);
  for (const { mesh } of transientFloatingRuins) live.add(mesh);
  for (const { grp } of swayingKelpAndFans) live.add(grp);
  for (const { upperShell, pearl } of clamPearls) { live.add(upperShell); live.add(pearl); }

  function batchSolidDetail(root) {
   root.updateWorldMatrix(true, true);
   const fromWorld = new T.Matrix4().copy(root.matrixWorld).invert();
   const buckets = new Map();
   function collect(obj) {
    if (!obj.visible || live.has(obj)) return;
    if (obj.isGroup) {
     for (const child of obj.children) collect(child);
     return;
    }
    if (!obj.isMesh || obj.isInstancedMesh || obj.children.length) return;
    const mat = obj.material, g = obj.geometry, a = g.attributes;
    if (Array.isArray(mat) || mat.transparent || !a.normal || !a.uv ||
        Object.keys(a).length !== 3 || g.drawRange.count !== Infinity) return;
    const local = new T.Matrix4().multiplyMatrices(fromWorld, obj.matrixWorld);
    if (local.determinant() <= 0) return;
    // Depth bands keep frustum and shadow culling useful down the avenue.
    const key = [mat.id, obj.castShadow, obj.receiveShadow, obj.renderOrder,
                 Math.floor(local.elements[14] / 32)].join('/');
    let b = buckets.get(key);
    if (!b) buckets.set(key, b = { parts: [], n: 0, indices: 0 });
    b.parts.push({ obj, local });
    b.n += a.position.count;
    b.indices += g.index ? g.index.count : a.position.count;
   }
   collect(root);
   const normalMatrix = new T.Matrix3(), v = new T.Vector3();
   for (const { parts, n, indices } of buckets.values()) {
    if (parts.length < 2 || n > 65535) continue;
    const first = parts[0].obj;
    const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2), index = new Uint16Array(indices);
    let offset = 0, k = 0;
    for (const { obj, local } of parts) {
     const g = obj.geometry, a = g.attributes;
     // The reef's cel shader uses mat3(modelMatrix). Built-in materials
     // instead transform normals by the inverse transpose.
     if (obj.material.isShaderMaterial) normalMatrix.setFromMatrix4(local);
     else normalMatrix.getNormalMatrix(local);
     for (let i = 0; i < a.position.count; i++) {
      const out = (offset + i) * 3;
      v.fromBufferAttribute(a.position, i).applyMatrix4(local).toArray(positions, out);
      v.fromBufferAttribute(a.normal, i).applyMatrix3(normalMatrix).normalize().toArray(normals, out);
     }
     uv.set(a.uv.array, offset * 2);
     const len = g.index ? g.index.count : a.position.count;
     for (let i = 0; i < len; i++) index[k++] = offset + (g.index ? g.index.array[i] : i);
     offset += a.position.count;
     let parent = obj.parent;
     parent.remove(obj);
     while (parent !== root && !parent.children.length) {
      const next = parent.parent;
      next.remove(parent);
      parent = next;
     }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(positions, 3));
    g.setAttribute('normal', new T.BufferAttribute(normals, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(new T.BufferAttribute(index, 1));
    g.computeBoundingSphere();
    const merged = new T.Mesh(g, first.material);
    merged.castShadow = first.castShadow;
    merged.receiveShadow = first.receiveShadow;
    merged.renderOrder = first.renderOrder;
    merged.matrixAutoUpdate = false;
    root.add(merged);
   }
  }
  batchSolidDetail(reefGroup);
  batchSolidDetail(reefKelpBlendGroup);
  batchSolidDetail(cityGroup);

 }

 // The eight ribs give way in pairs. Keep this shrine out of the static batch.
 const fall = (() => {
  const shrine = weepingEffigy.parent;
  const piers = shrine.children.filter(o => o.isGroup && o !== weepingEffigy);
  const spire = shrine.children.filter(o => o.isMesh && o.position.y > 20);
  const teeth = shrine.children.filter(o => o.isMesh && o.geometry.type === 'ConeGeometry' && o.position.z < -13);
  const altar = shrine.children.filter(o => o.isMesh && o.position.y > .3 && o.position.y < 2 && abs(o.position.z) < 3);
  const living = new T.Group();
  shrine.add(living);
  living.add(weepingEffigy); // The original eye tracking and breathing stay live inside the pivot.
  const bits = weepingEffigy.children.filter(o => o.isMesh && o.geometry.type === 'ConeGeometry' && o.position.y > 0);
  const still = new Map(), inks = new Map(), surfaces = [];
  const remember = o => {
   still.set(o,{p:o.position.clone(), q:o.quaternion.clone()});
   return o;
  };
  for (const o of [...piers,...spire,...teeth,...altar,living]) {
   remember(o);
   o.traverse(m => {
    if (!m.isMesh || !m.material.color) return;
    const mat=m.material;
    if (!inks.has(mat)) inks.set(mat,mat.clone());
    surfaces.push([m,mat,inks.get(mat)]);
   });
  }
  for (const o of bits) remember(o);
  const axes = piers.map((o,i) => {
   // The front ribs shear sideways rather than passing through the lens.
   const a=atan2(o.position.z,o.position.x)+(i%2 ? .17 : -.15);
   remember(o.children[1]);
   remember(o.children[2]);
   return new T.Vector3(-sin(a),0,cos(a));
  });
  const spin=new T.Quaternion(), axisX=new T.Vector3(1,0,0),axisZ=new T.Vector3(0,0,1);
  let seed=0x3fa76;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // A single draw for splinters shed by the crown, idol and two rear buttresses.
  const pieces=[];
  for(let i=0;i<186;i++){
   const group=i%6, k=group&1?1:-1;
   const a=random()*TAU, force=1.4+random()*8, s=.035+pow(random(),3)*.27;
   const x=group<2?k*(2.8+random()*.54):group<4?k*(.8+random()*.5):(random()-.5)*.7;
   const y=group<2?5+random()*6:group<4?4+random()*2:6.6+random()*1.3;
   const z=group<2?-7.1:-1.2+random()*.43;
   const launch=(group<2?.94:group<4?1.19:1.05)+random()*.21;
   const vx=cos(a)*force-(group<2?k*3:0), vy=1+random()*4.5, vz=(group<2?5:2.5)+sin(a)*2.6;
   const g=36+random()*18, floorY=.27+s*.45;
   const hit=(vy+sqrt(vy*vy+2*g*(y-floorY)))/g;
   pieces.push({x,y,z,vx,vy,vz,g,hit,floorY,launch,s,thin:.26+.55*random(),long:1.2+random()*2,angle:a,rate:(random()-.5)*21});
  }
  const shardGeo=new T.OctahedronGeometry(1,0);
  const positions=shardGeo.attributes.position;
  for(let i=0;i<positions.count;i++){
   const y=positions.getY(i);
   positions.setX(i,positions.getX(i)+y*.24);
   positions.setY(i,y<0?y*.52:y);
  }
  shardGeo.computeVertexNormals();
  const splinters=new T.InstancedMesh(shardGeo,new T.MeshStandardMaterial({
    color:0x213847,emissive:0x02060a,roughness:.72,metalness:.4,flatShading:true
  }),pieces.length);
  splinters.frustumCulled=false;
  splinters.visible=false;
  splinters.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shrine.add(splinters);
  const dummy=new T.Object3D(), dark=new T.Color(0x06131c), bone=new T.Color(0x375059);
  let active=false;

  function restore(){
   for(const [obj,base] of still){
    obj.position.copy(base.p);
    obj.quaternion.copy(base.q);
   }
  }
  function reset(){
   if(!active)return;
   restore();
   for(const [o,mat] of surfaces)o.material=mat;
   splinters.visible=false;
   active=false;
  }
  function step(t,hold,elapsed,reduced){
   const e=elapsed;
   if(e<0 && hold<=0){reset();return;}
   if(!active){
    active=true;
    for(const [o,,ink] of surfaces)o.material=ink;
   }
   restore();
   const pressure=e<0?hold*hold:1-smoothstep(.9,1.36,e);
   const tremor=reduced?0:pressure*(.42+.58*smoothstep(.57,.98,hold)+.68*smoothstep(.4,.92,e));
   const darken=.19*pressure+.96*smoothstep(.78,1.65,e);
   for(const [normal,ink] of inks){
    ink.color.copy(normal.color).lerp(normal===matBone?bone:dark,clamp(darken,0,1));
   }
   for(let i=0;i<piers.length;i++){
    const o=piers[i], back=o.position.z<0;
    const onset=(back?.9:1.025)+(i%3)*.041;
    const p=clamp((e-onset)/.79,0,1);
    const tilt=p*p*(1.63+.14*sin(i*5))+.006*tremor*sin(t*37+i*2.3);
    o.quaternion.premultiply(spin.setFromAxisAngle(axes[i],tilt));
    o.position.y-=smoothstep(onset+.34,1.99,e)*(reduced?11:5.3);
    o.position.x+=.023*tremor*sin(t*44+i);
    const rib=o.children[1], fang=o.children[2];
    const split=smoothstep(onset+.07,onset+.63,e);
    rib.position.y-=split*split*7.7;
    rib.position.x+=(i%2?1:-1)*split*1.4;
    rib.quaternion.premultiply(spin.setFromAxisAngle(axisZ,(i%2?1:-1)*split*.77));
    fang.position.y-=split*4.8;
    fang.position.x+=cos(i*4)*split*2.2;
    fang.quaternion.premultiply(spin.setFromAxisAngle(axisX,split*2.4));
   }
   const descent=clamp((e-.908)/.88,0,1);
   for(const o of spire){
    o.position.y-=31*descent*descent;
    o.position.x+=.028*tremor*sin(t*47)+descent*1.26;
    o.position.z-=3.8*descent;
    o.quaternion.premultiply(spin.setFromAxisAngle(axisZ,-1.8*descent*descent));
   }
   const bow=clamp((e-1.19)/.76,0,1);
   living.position.set(.04*tremor*sin(t*42)-bow*1.5,.033*tremor*cos(t*51)-9*bow*bow,-2.1*bow);
   living.rotation.set(-.62*bow,.32*bow,.55*bow+.01*tremor*sin(t*28));
   for(let i=0;i<bits.length;i++){
    const o=bits[i], k=clamp((e-1.015-(i%4)*.039)/.62,0,1);
    const side=o.position.x>=0?1:-1;
    o.position.x+=side*k*(1+.32*(i%5));
    o.position.y+=k*(1.48-6.7*k);
    o.position.z+=k*(1.32+cos(i*4)*2.1);
    o.quaternion.premultiply(spin.setFromAxisAngle(axisZ,-side*k*(2.5+sin(i))));
   }
   for(const [i,o] of teeth.entries()){
    const k=clamp((e-.93-.067*i)/.65,0,1);
    o.position.z-=2.1*k;
    o.position.y+=k*(.7-5.7*k);
    o.quaternion.premultiply(spin.setFromAxisAngle(axisX,-k*3.3));
   }
   for(const [i,o] of altar.entries()){
    const k=clamp((e-1.42-(i%3)*.033)/.48,0,1);
    o.position.y-=3*k*k;
    o.position.x+=k*.47*sin(3*i+1);
    o.quaternion.premultiply(spin.setFromAxisAngle(axisZ,k*.52*cos(4*i)));
   }

   let n=0;
   if(e>.94)for(let i=0;i<pieces.length;i+=reduced?7:1){
    const f=pieces[i], age=min(2,e)-f.launch;
    if(age<0)continue;
    // Ballistic first impact followed by one damped rebound and a short skid.
    const u=min(age,f.hit), after=max(0,age-f.hit);
    const rebound=(f.g*f.hit-f.vy)*.16, bounce=min(after,2*rebound/f.g);
    const motion=u+.06*(1-Math.exp(-after*8));
    const y=age<f.hit?f.y+f.vy*u-.5*f.g*u*u:f.floorY+max(0,rebound*bounce-.5*f.g*bounce*bounce);
    dummy.position.set(f.x+f.vx*motion,y,f.z+f.vz*motion);
    dummy.rotation.set(f.angle+motion*f.rate,3*f.angle+7*motion,1.1*f.angle-f.rate*motion*.73);
    dummy.scale.set(f.s,f.s*f.long,f.s*f.thin);
    dummy.updateMatrix();
    splinters.setMatrixAt(n++,dummy.matrix);
   }
   splinters.count=n;
   splinters.visible=n>0;
   if(n)splinters.instanceMatrix.needsUpdate=true;
  }
  return {step,reset};
 })();

 // Before the first escape the altar is the only destination. A touch anywhere on the water takes
 // the player through the arch. All navigation stays independent of FPS.
 const rite=(()=>{
   const room=el('chamber'), hud=el('abyssHud'),zone=el('zoneTitle'), surface=el('tapSea');
   const glyph=el('oath'), caption=el('prayer'), target=el('destination'), curtain=el('bloom');
   const ash=window.HadalAsh(el('ash'));
   const veil={whirl:0,passage:0,pressure:0,shock:0,light:0,shrine:0};
   const sound=(name,n)=>{if(soundOn)window.RiteAudio.cue(name,n)};
   const quiet=()=>fx.mode==='steady';
   let state='intro',spot=0,startAt=0,lastTouch=null,t0=0,sent=false,isReady=false;
   let roomLoad=0,online=false,loaded=false,ticket=0,pending=false,prime=-1;
   let revealed=false,shown=false,arrivalTime=0,champion=-1;
   let progress=0,elapsed=-1,chargeAt=0,interrupted=false,handoff=false;
   let lastSeen=-1,played=new Set(),swapAt=-10,source=0;
   const travel=11, charge=2.7;
   function copy(kind,details={}){
     if(room.contentWindow)room.contentWindow.postMessage({place:'Reef',kind,ticket,...details},'*');
   }
   function opts(){return {sound:soundOn,reduced:quiet(),hard:fx.hardcore};}
   function arm(){
     if(online&&pending&&!sent){
       sent=true;
       copy('prime',{...opts(),index:prime});
     }
   }
   function load(){
     if(loaded)return;
     loaded=true;
     const attempt=++roomLoad;
     fetch('undertow/tablet.html').then(res=>{
       if(!res.ok)throw Error('shrine');
       return res.text();
     }).then(html=>{
       if(attempt===roomLoad)room.srcdoc=html;
     }).catch(()=>{if(attempt===roomLoad){loaded=false;el('delay').hidden=false}});

   }
   function summon(){
     if(pending)return;
     isReady=sent=shown=revealed=handoff=false;ticket++;pending=true;arrivalTime=0;
     if(played.size>=5)played.clear();
     const bag=[0,1,2,3,4].filter(i=>!played.has(i)&&i!==lastSeen);
     prime=lastSeen>=0?bag[floor(Math.random()*bag.length)]:-1;
     load();arm();
   }
   // A movement is one stroke, relative to where the diver is looking.
   // The causeway bends in around side chapels. Silt conceals the far bank.
   const current=(()=>{
     let gx=0,gz=0,heading=0,look=0,freeAt=0,strokeAt=-9,tapped=false;
     let finger=null,rising=false,ascended=false,holdAt=0,releaseAt=0,force=0;
     const splash=el('touchWake'),light=el('airlight'),port=el('toTitle');
     function limit(z){
       const caps=smoothstep(-44,-36,z)*(1-smoothstep(35,44,z));
       return 3.46+caps*(1.48+.42*cos((z-2)*.35));
     }
     function coast(){
       return pz<=-34?'The Weeping Shrine':pz<-15?'The Sunken Choir':pz<1?'The Violet Arch':pz<21?'The Aqueduct':pz<34?'The Lantern Bridge':'The Wrack';
     }
     function enter(){
       gx=px=0;gz=pz=13.6;heading=yaw=0;pitch=look=.08;
       py=seabedH(px,pz)+1.38;
       progress=0;holdAt=0;freeAt=clockSec;strokeAt=-12;releaseAt=0;
       rising=ascended=tapped=false;force=0;finger=null;
       caption.textContent='Tap to swim';target.textContent='Hold to ascend';
       zone.textContent=coast();el('driftHint').textContent='Tap left or right to turn · Tap low to back up';
       el('depthTag').textContent='10,924 m';el('channels').hidden=true;
       el('btnFX').setAttribute('aria-expanded','false');
       surface.setAttribute('aria-label','Tap a direction to swim. Tap low to back up. Hold to ascend.');
       glyph.setAttribute('stroke-dashoffset','100');hud.dataset.lifting='no';
       light.hidden=true;splash.hidden=true;
       if(soundOn)window.Song.note('bloom');
     }
     function tap(x,y){
       const horizontal=clamp((x-.5)*2,-1,1);
       const turn=Math.sign(horizontal)*smoothstep(.10,.97,abs(horizontal))*1.12;
       const back=y>.735&&abs(horizontal)<.62;
       const distance=back?-4.45:(5.95-2.28*abs(turn))*(1.08-.23*y);
       heading=yaw+turn;
       if(abs(turn)<.004)heading=yaw;
       // The pointer lands on a bearing, not a fixed spot in world space.
       const h=yaw+turn*1.19;
       let tx=px+sin(h)*distance,tz=pz-cos(h)*distance;
       const blocked=abs(tx)>limit(tz)+.13||tz<-44||tz>44;
       gz=clamp(tz,-44,44);gx=clamp(tx,-limit(gz),limit(gz));
       look=back?.035:clamp(.095+(.39-y)*.46,-.15,.26);
       strokeAt=clockSec;tapped=true;
       const caught=blocked&&hypot(gx-px,gz-pz)<.91;
       if(caught){
         // At a bank a tap dead ahead turns the diver along the growth.
         if(!back&&abs(turn)<.25){
           const inward=abs(tz)>44? (tz<0?PI:0) : px>0?-PI*.5:PI*.5;
           const dif=atan2(sin(inward-yaw),cos(inward-yaw));
           heading=yaw+clamp(dif,-1.18,1.18);
         }
       }
       el('driftHint').textContent=caught?'The kelp closes in. Turn or back away.':'Tap left or right to turn · Tap low to back up';
       splash.style.left=(100*x)+'%';splash.style.top=(100*y)+'%';splash.hidden=false;
       if(soundOn)window.Song.note('contact',1);
     }
     function press(id,ev){
       if(finger||rising)return;
       const x=ev&&Number.isFinite(ev.clientX)?clamp(ev.clientX/window.innerWidth,0,1):.5;
       const y=ev&&Number.isFinite(ev.clientY)?clamp(ev.clientY/window.innerHeight,0,1):.37;
       if(id==='access'){tap(x,y);return}
       finger={id,x,y};holdAt=performance.now();force=0;
     }
     function release(id,cancel){
       if(!finger||finger.id!==id)return;
       const dt=performance.now()-holdAt,{x,y}=finger;finger=null;
       if(!cancel&&dt>=1850){ascent();return}
       if(!cancel&&dt<405)tap(x,y);
       glyph.setAttribute('stroke-dashoffset','100');
       caption.textContent='Tap to swim';target.textContent='Hold to ascend';hud.dataset.lifting='no';
     }
     function cancel(){if(finger)release(finger.id,true)}
     function ascent(){
       if(rising)return;
       cancel();rising=true;ascended=false;releaseAt=clockSec;
       light.hidden=false;light.style.opacity='0';port.hidden=true;
       el('skyDepth').textContent='10,924 m';
       el('channels').hidden=true;el('compass').inert=true;surface.disabled=true;
       hud.dataset.lifting='away';
       if(soundOn)window.Song.note('surface',5);
     }
     el('keepSwimming').onclick=()=>{
       rising=ascended=false;force=0;light.hidden=true;
       el('compass').inert=false;surface.disabled=false;hud.dataset.lifting='no';
       pitch=look;py=seabedH(px,pz)+1.48;
       swapAt=clockSec;surface.focus({preventScroll:true});
     };
     el('roamAgain').onclick=()=>{if(state==='roam'&&!rising){cancel();refresh('altar');swapAt=clockSec;}};
     el('roamRise').onclick=()=>{if(state==='roam'&&!rising)ascent()};
     function frame(dt){
       const t=clockSec,rest=quiet(),now=performance.now();
       if(finger){
         const age=now-holdAt;
         force=smoothstep(340,1850,age);
         if(age>=340){
          hud.dataset.lifting='yes';caption.textContent='Keep holding';target.textContent='Release to stay';
          glyph.setAttribute('stroke-dashoffset',String(100-100*force));
         }
         if(age>=1850)ascent();
       }else if(!rising) force*=Math.exp(-dt*7.4);
       const air=rising?smoothstep(0,rest?.86:2.73,t-releaseAt):0;
       const swim=1-Math.exp(-dt*(rest?5.2:2.9));
       pz=clamp(lerp(pz,gz,swim),-44,44);
       px=clamp(lerp(px,gx,swim),-limit(pz),limit(pz));
       const turn=heading-yaw;
       yaw+=turn*(1-Math.exp(-dt*(rest?4.4:3.24)));
       const dtap=max(0,t-strokeAt),stroke=rest?0:sin(min(1,dtap/1.35)*PI);
       const baseLook=look+.085*smoothstep(29,43,-pz);
       pitch=lerp(pitch,baseLook,1-Math.exp(-dt*2.75))+(rest?0:.00095*stroke);
       const bob=rest?0:.123*sin(t*.96)+.039*sin(1.9*t)+.226*stroke+.31*force;
       py=seabedH(px,pz)+1.39+bob;
       if(!rest){
         pitch=lerp(pitch,1.48,smoothstep(.01,.53,air));py+=air*air*18;
       }
       const place=coast();if(zone.textContent!==place)zone.textContent=place;
       if(!splash.hidden){
          const ripple=smoothstep(0,.78,dtap);
          splash.style.opacity=String(.94*(1-ripple));
          splash.style.transform='translate(-50%,-50%) scale('+(rest?1:.4+ripple*2.3)+')';
          if(ripple>=1)splash.hidden=true;
       }
       const explain=!tapped||dtap<3.35;
       hud.dataset.sailed=explain?'no':'yes';
       curtain.style.opacity=String(1-smoothstep(.025,1.23,t-swapAt));
       Object.assign(veil,{pressure:0,whirl:0,passage:0,shock:0,tour:0,heading:yaw,shrine:smoothstep(23,44,-pz),light:.63+.135*sin(t*1.4)});
       if(rising){
         light.style.opacity=String(smoothstep(.02,.49,air));
         light.style.setProperty('--air',String(air));
         el('skyDepth').textContent=round(10924*(1-air)).toLocaleString('en-AU')+' m';
         if(air>=1){
           el('skyDepth').textContent='The surface';
           if(!ascended){
            ascended=true;port.hidden=false;
            harbour.surface();
           }
         }
       }
       return air<.55;
     }
     return {frame,enter,press,release,cancel,tap};
   })();

   function mode(name){
     state=name;hud.dataset.phase=name;startAt=clockSec;
     const byAltar=name==='altar'||name==='hold';
     surface.disabled=!(byAltar||name==='reef'||name==='roam');
     el('landmarks').hidden=byAltar||name==='roam';
     if(name==='roam'){el('compass').inert=false;current.enter();return;}
     if(name==='reef'||name==='altar'){
       glyph.setAttribute('stroke-dashoffset','100');
       caption.textContent=byAltar?'Hold to summon':'Tap to approach';
       target.textContent=byAltar?'The beast below':'The Weeping Shrine';
       surface.setAttribute('aria-label',byAltar?'Hold to summon the beast':'Tap to approach the Weeping Shrine');
       zone.textContent=byAltar?'The Weeping Shrine':SPOTS[spot].name;
       el('depthTag').textContent='10,924 m';
       el('compass').inert=false;
       el('channels').hidden=true;
       el('btnFX').setAttribute('aria-expanded','false');
       if(byAltar)summon();
     }else el('compass').inert=true;
   }
   function restGlass(){
     hud.style.transform='';el('ash').style.transform='';el('abyssVignette').style.transform='';
   }
   function refresh(seat){
     current.cancel();el("touchWake").hidden=true;restGlass();
     elapsed=-1;progress=chargeAt=0;lastTouch=null;interrupted=false;
     fall.reset();ash.clear();spot=0;
     uPhasePulse.value=0;shrineAwakened=0;vision.clear();ventFlash=0;
     el('abyssToast').hidden=true;
     el('delay').hidden=true;curtain.style.opacity='0';
     for(const b of document.querySelectorAll('[data-spot]'))b.classList.toggle('active',+b.dataset.spot===0);
     mode(seat);
     if(seat!=='intro'){hud.hidden=false;load();}
   }
   function back(d){
     if(state!=='room'&&state!=='emerge')return;
     pending=false;room.inert=true;room.setAttribute('aria-hidden','true');room.classList.remove('active','witness');
     if(d.reduced!==quiet())setMode(d.reduced?'steady':'tide');
     soundOn=!!d.sound&&window.RiteAudio.set(true);autoTone=false;speaker();
     refresh(d.roam?'roam':d.again?'altar':'reef');
     swapAt=clockSec;
     curtain.style.opacity='1';lastT=performance.now();
     surface.focus({preventScroll:true});
   }
   addEventListener('message',event=>{
     const d=event.data;
     if(event.source!==room.contentWindow||event.origin!==window.origin||d?.place!=='Thalassopolis')return;
     if(d.kind==='online'){online=true;arm();return;}
     if(!pending||d.ticket!==ticket)return;
     if(d.kind==='ready'){
       isReady=true;champion=d.chosen;
     }else if(d.kind==='shown')shown=true;
     else if(d.kind==='return')back(d);
     else if(d.kind==='solved'&&state==='room'&&d.seals===5){
       harbour.solved();
       el('openWater').textContent=el('chooseWater').textContent='Return to the surface';
     }
     else if(d.kind==='ascend'&&state==='room'){
       harbour.surface();
     }
   });
   el('retryRite').onclick=()=>{
     roomLoad++;
     pending=online=loaded=false;elapsed=-1;
     refresh('altar');
   };
   function view(i){
     if(state!=='reef')return;
     spot=i;vision.clear();swapAt=clockSec;
     curtain.style.opacity='1';
     for(const b of document.querySelectorAll('[data-spot]'))b.classList.toggle('active',+b.dataset.spot===i);
     mode('reef');
   }
   for(const b of document.querySelectorAll('[data-spot]'))b.onclick=()=>view(+b.dataset.spot);
   el('resume').onclick=()=>toggleMenu();
   function start(id,ev){
     if(!el('channels').hidden){toggleMenu();return;}
     if(lastTouch!==null||arrival.locked())return;
     if(state==='roam'){current.press(id,ev);return}
     if(state==='reef'){
       source=spot;mode('approach');summon();sound('approach');el('abyssToast').hidden=true;
       return;
     }
     if(state!=='altar')return;
     el('abyssToast').hidden=true;lastTouch=id;chargeAt=performance.now();
     progress=0;interrupted=false;
     mode('hold');caption.textContent='Keep holding';target.textContent='The stone is listening';
     sound('hold');
   }
   function shatter(){
     if(state!=='hold')return;
     lastTouch=null;progress=1;mode('ruin');elapsed=0;interrupted=false;
     glyph.setAttribute('stroke-dashoffset','0');sound('dust');
     shrineAwakened=1;
   }
   function release(id,cancel=false){
     if(state==='roam'){current.release(id,cancel);return}
     if(lastTouch!==id||state!=='hold')return;
     if(!cancel&&performance.now()-chargeAt>=charge*1000){shatter();return;}
     sound('cancel');progress=0;lastTouch=null;mode('altar');ash.clear();fall.reset();
     target.textContent='Hold until the ring closes';
   }
   surface.addEventListener('contextmenu',e=>e.preventDefault());
   surface.addEventListener('pointerdown',e=>{
     if(e.button>0||e.isPrimary===false)return;
     e.preventDefault();if((state==='altar'||state==='roam')&&surface.setPointerCapture)surface.setPointerCapture(e.pointerId);
     unlockSea();start(e.pointerId,e);
   });
   addEventListener('pointerup',e=>release(e.pointerId));
   addEventListener('pointercancel',e=>release(e.pointerId,true));
   surface.addEventListener('lostpointercapture',e=>release(e.pointerId,true));
   // Assistive activation can also latch the hold without continuous pressure.
   surface.addEventListener('click',e=>{if(e.detail===0&&!e.pointerType&&state!=='hold')start('access');});
   const abort=()=>{current.cancel();if(lastTouch!==null)release(lastTouch,true);};
   addEventListener('blur',abort);
   document.addEventListener('visibilitychange',()=>{
     if(document.hidden)abort();
     lastT=performance.now();
     if(soundOn&&state!=='room')window.Song.mute(document.hidden);
   });
   addEventListener('keydown',e=>{
      const k=e.code;
      
      if(k==='Escape'){
        if(arrival.locked())arrival.skip();else if(!el('channels').hidden)toggleMenu();else abort();
        return;
      }
      if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
      if(state==='roam'&&el('channels').hidden&&/^Arrow/.test(k)&&!surface.disabled){const direction={ArrowLeft:[0,.46],ArrowRight:[1,.46],ArrowUp:[.5,.23],ArrowDown:[.5,.94]}[k];if(direction){e.preventDefault();current.tap(...direction);return;}}
      if(k==='Space'||k==='Enter'){
        if(e.target?.tagName==='BUTTON'&&e.target!==surface&&!e.target.disabled)return;
        e.preventDefault();
        if(arrival.locked()){arrival.sweep(0);return;}
        unlockSea();start('key');
      }
   });
   addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter')release('key')});
   // Viewpoints are portraits, not a steering mode. All three flow to the same altar.
   function camera(){
     const t=clockSec,rest=quiet(),p=state==='approach'?clamp((t-startAt)/(rest?3.4:travel),0,1):0;
     // Broad turn beneath the high crossing. Stay in the clear centre of the arch
     // until the east aisle comes around for the second time.
     const panorama=rest?0:smoothstep(0,.17,p)*(1-smoothstep(.62,.77,p));
     const f=clamp((p-.018)/.71,0,1);
     const arc=f<.14?f*f/.28:f>.86?.86-(1-f)*(1-f)/.28:f-.07;
     const heading=rest?0:TAU*arc/.86;
     const u=.34*smoothstep(.026,.765,p)+.66*smoothstep(.596,.998,p);
     const swirl=state==='approach'?smoothstep(.644,.822,p)*(1-smoothstep(.838,.993,p)):0;
     let amount=(state==='intro'||state==='reef')?0:state==='approach'?u:1;
     if(rest&&state==='approach')amount=+(p>.50);
     const pos=state==='approach'?source:spot;
     let anchor=SPOTS[pos];
     const cut=state==='approach'&&pos!==0;
     if(cut&&p>.059)anchor=SPOTS[0];
     const aY=anchor===SPOTS[0]?8.2:(anchor.y??seabedH(anchor.x,anchor.z))+1.68;
     const drift=rest?0:.084*sin(t*.64)+.028*sin(t*1.9);
     const flow=rest?0:swirl;
     px=lerp(anchor.x,0,amount)+1.22*panorama*sin(heading)+flow*.66*sin(2*PI*u);
     pz=lerp(anchor.z,-46.5,amount)+.69*panorama*cos(heading);
     py=lerp(aY,16.2,amount)-1.68+panorama*.62+flow*.51*sin(PI*u)+drift;
     yaw=lerp(anchor.yaw,0,amount)+heading-.025*flow*sin(TAU*u);
     pitch=lerp(anchor.pitch,.39,smoothstep(.05,1,amount))+(rest?0:.004*cos(t*.6))-.033*flow+panorama*(.024+.194*sin(heading+.38));
     const crack=elapsed<0?0:smoothstep(1.44,2.085,elapsed)*(1-smoothstep(2.23,3.52,elapsed));
     const fade=rest&&state==='approach'?smoothstep(0,.46,p)*(1-smoothstep(.52,1,p)):
       cut?smoothstep(.004,.05,p)*(1-smoothstep(.067,.135,p)):0;
     curtain.style.opacity=String(max(fade,1-smoothstep(.012,.59,t-swapAt)));
     veil.tour=panorama;veil.heading=heading;veil.whirl=flow;veil.passage=p;veil.pressure=progress;veil.shock=crack;
     veil.shrine=amount;
     veil.light=rest?.52:.63+.23*cos(t*1.82)+.1*sin(4.5*t);
     if(state==='approach'&&p>=1){
       spot=0;source=0;mode('altar');sound('altar');
     }
   }
   function step(dt){
     if(state==='roam')return current.frame(dt);
     const t=clockSec;
     if(state==='hold'){
       progress=clamp((performance.now()-chargeAt)/(charge*1000),0,1);
       glyph.setAttribute('stroke-dashoffset',String(100*(1-progress)));
       if(progress>=1)shatter();
     }
     if(state==='ruin'){
       elapsed=t-startAt;
       if(elapsed>=2.0&&!interrupted){sound('break');interrupted=true;}
       if(elapsed>=3.34&&isReady&&!revealed){revealed=true;copy('reveal',opts());}
       if(elapsed>=3.65&&shown){
         restGlass();mode('emerge');played.add(champion);lastSeen=champion;arrivalTime=t;
         sound('appear',champion);
         room.classList.add('witness');hud.hidden=true;
       }else if(elapsed>11&&!shown)el('delay').hidden=false;
     }
     if(state==='emerge'){
       elapsed=3.65+t-arrivalTime;
       if(elapsed>5.98&&!handoff){
         handoff=true;sound('handoff');
       }
       ash.draw(t,1,2.05+(elapsed-3.65)*.505,quiet());
       if(elapsed>=8.19){
         mode('room');ash.clear();
         room.inert=false;room.setAttribute('aria-hidden','false');room.classList.add('active');
         copy('thin');room.focus({preventScroll:true});
       }
       return false;
     }
     if(state==='room')return false;
     camera();
     if(state==='hold'||state==='ruin'){
       const film=elapsed<0?-1:elapsed<2?.93*elapsed/2:.93+(elapsed-2)*1.11/1.65;
       ash.draw(t,progress,min(2.04,film),quiet());
     }
     return !(state==='ruin'&&elapsed>3.62);
   }
   function move(view,optics,still){
     const f=veil.whirl,q=veil.pressure,c=veil.shock,t=clockSec;
     const tour=veil.tour||0;
     const ramp=elapsed>=0?smoothstep(0,2.03,elapsed):0;
     const impact=still?0:q*q*.0105+ramp*.017+c*.032;
     const horizontal=(sin(31*t+.66*sin(4*t))+.4*sin(71*t))*impact;
     const vertical=(sin(41*t)+.48*cos(t*29))*impact;
     const rattle=impact?('translate3d('+(horizontal*133)+'px,'+(vertical*112)+'px,0) rotate('+(horizontal*.28)+'rad)'):'';
     hud.style.transform=rattle;
     el('ash').style.transform=impact?'scale(1.056) '+rattle:'';
     el('abyssVignette').style.transform=rattle;
     const roll=still?0:optics.roll*(.57-.32*tour)-.086*tour*sin(veil.heading+.6)+.39*f*sin(veil.passage*8.14)+horizontal*.83+optics.shake*.45*sin(10*t);
     view.position.set(px+horizontal*1.38,py+1.68+vertical,pz);
     view.rotation.set(pitch+vertical*.66,-yaw+horizontal*.6,roll,'YXZ');
     const aim=clamp(65+(still?0:optics.zoom*(.43-.27*tour)+tour*13+f*22*sin((veil.passage-.62)*12.1)-q*9+c*16),42,92);
     if(abs(view.fov-aim)>.04){view.fov=aim;view.updateProjectionMatrix();}
     fall.step(t,q,elapsed<0?-1:elapsed<2?.93*elapsed/2:.93+(elapsed-2)*1.11/1.65,still);
   }
   return {step,move,veil,refresh,view,phase:()=>state};
 })();

  obsidianTentacleGroup.visible=false;
  for(const f of flankingObsidianTentacles)f.grp.visible=false;
  let started=false,lastDraw=0;
 
 canvas.focus({ preventScroll: true });
 el('abyssHud').hidden=true;
 canvas.addEventListener('webglcontextlost',()=>harbour.fail());
 requestAnimationFrame(tick);
})();