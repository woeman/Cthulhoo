// Ascension. Puzzle state is JSON-serialisable, including the random stream.
// Daily puzzles and rewinds use the same draws, even after a page reload.
(function (root) {
  'use strict';
  function day() {
    const parts = new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Sydney', year:'numeric', month:'2-digit', day:'2-digit'
    }).formatToParts(new Date());
    const field = type => parts.find(p => p.type === type).value;
    return field('year') + '-' + field('month') + '-' + field('day');
  }
  function rotate(iso) {
    // Count calendar days, so the Sydney DST change cannot advance or repeat a daily.
    const delta = (Date.parse(iso+'T00:00:00Z') - Date.UTC(2026,11,16))/86400000;
    return (delta%5+5)%5;
  }
  function seed(iso) {
    let s = 0x811c9dc5;
    for (let i=0; i<iso.length; ++i) s = Math.imul(s^iso.charCodeAt(i), 0x01000193);
    return s >>> 0;
  }
  const score = moves => 100 + Math.max(0,20-moves)*8;
  function rules(n,need,colours,batch) {
    const windows=[], rays=[];
    const near=Array.from({length:n*n},()=>[]), through=near.map(()=>[]);
    const inside=(x,y)=>x>=0&&x<n&&y>=0&&y<n;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=y*n+x;
      for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1]]){
        if(inside(x+dx,y+dy))near[i].push(i+dy*n+dx);
      }
      // Scan each entire row, column and diagonal only once. A streak
      // longer than the minimum contributes one line no matter its length.
      for(const [dx,dy] of [[1,0],[0,1],[1,1],[-1,1]]){
        if(inside(x-dx,y-dy))continue;
        const ray=[];
        for(let a=x,b=y;inside(a,b);a+=dx,b+=dy)ray.push(a+b*n);
        if(ray.length<need)continue;
        rays.push(ray);
        for(let j=0;j<=ray.length-need;j++){
          const v=ray.slice(j,j+need);
          for(const k of v)through[k].push(windows.length);
          windows.push(v);
        }
      }
    }
    return {n,need,colours,batch,windows,rays,near,through};
  }
  const reef=rules(9,4,5,1);
  const board=b=>b.length===81?reef:null;
  function draw(s,count){
    s.rng=(s.rng+0x6D2B79F5)>>>0;
    let r=Math.imul(s.rng^(s.rng>>>15),s.rng|1);
    r^=r+Math.imul(r^(r>>>7),r|61);
    return Math.floor(count*((r^(r>>>14))>>>0)/4294967296);
  }
  function forecast(s,cfg){
    s.next=Array.from({length:cfg.batch},()=>draw(s,cfg.colours));
  }
  function deal(value){
    const cfg=reef;
    const {windows,near,n,need,colours,through}=cfg;
    const b=Array(n*n).fill(-1);
    const s={mode:'reef',b,rng:value>>>0,next:[]};
    // Keep the tutorial move genuinely reachable. The donor is outside the
    // line, connected to its gap by a short, reserved path in open water.
    const row=windows[draw(s,windows.length)], colour=draw(s,colours);
    const gap=row[draw(s,need)];
    for(const i of row)if(i!==gap)b[i]=colour;
    const reserve=new Set(row);
    let at=gap;
    for(let hops=1+draw(s,4);hops>0;--hops){
      const adjacent=near[at].filter(i=>!reserve.has(i));
      if(!adjacent.length)break;
      at=adjacent[draw(s,adjacent.length)];
      reserve.add(at);
    }
    b[at]=colour;
    const order=[];
    for(let c=0;c<colours;c++)if(c!==colour)order.push(c);
    for(let i=order.length;i>1;){
      const j=draw(s,i--);[order[i],order[j]]=[order[j],order[i]];
    }
    // 48 stones. The opening seal already contributes four of one kind.
    order.push(colour);
    const stock=[10,10,10,9,5];
    const free=b.map((_,i)=>i).filter(i=>!reserve.has(i));
    for(let k=0;k<stock.length;++k){
      const c=order[k];
      for(let j=0;j<stock[k];j++){
        let selected=-1;
        // Avoid a ready-made line. Prefer to leave only one opening.
        const start=draw(s,free.length);
        for(let d=0;d<free.length;d++){
          const t=(start+d)%free.length;
          let worst=0;
          for(const id of through[free[t]]){
            let count=1;
            for(const i of windows[id])if(b[i]===c)count++;
            if(count>worst)worst=count;
          }
          if(worst>=need)continue;
          selected=t;
          if(worst<need-1)break;
        }
        if(selected>=0)b[free.splice(selected,1)[0]]=c;
      }
    }
    forecast(s,cfg);
    return s;
  }
  function create(value){
    // Check the entire five-seal route against the actual forecast stream
    // before choosing a starting board. The player still has free choice
    // on each turn, and the guide adapts when their route diverges.
    const limit=18;
    for(let attempt=0;attempt<5;attempt++){
      const s=deal((value>>>0)+Math.imul(attempt,0x9e3779b9));
      const trial={...s,b:s.b.slice(),next:s.next.slice()};
      let remaining=5;
      for(let i=0;i<limit;i++){
        const pair=hint(trial);
        if(!pair)break;
        const result=turn(trial,pair[0],pair[1],remaining);
        if(!i&&!result.clearedBefore.length)break;
        remaining-=result.seals;
        if(remaining<=0)return s;
      }
    }
    // Seed 0 passes the same guide check in eight moves.
    return deal(0);
  }
  // One breadth-first search supplies both the reachable sockets and the
  // shortest visible route to a destination. Pieces cannot jump or cut corners.
  function flood(b,from,cfg,queue,prev){
    if(!cfg||!Number.isInteger(from)||!(b[from]>=0))return 0;
    prev.fill(-1);prev[from]=from;queue[0]=from;
    let used=1;
    for(let at=0;at<used;at++){
      for(const i of cfg.near[queue[at]]){
        if(b[i]<0&&prev[i]<0){
          prev[i]=queue[at];
          queue[used++]=i;
        }
      }
    }
    return used;
  }
  function reachable(b,from){
    const queue=[];
    flood(b,from,board(b),queue,new Int8Array(b.length));
    return queue.slice(1);
  }
  function path(b,from,to){
    if(!Number.isInteger(to)||b[to]!==-1)return null;
    const prev=new Int8Array(b.length);
    if(!flood(b,from,board(b),[],prev)||prev[to]<0)return null;
    const moves=[to];
    while(to!==from){to=prev[to];moves.push(to)}
    return moves.reverse();
  }
  function harvest(b,cfg){
    const marks=new Set();
    let seals=0;
    for(const ray of cfg.rays){
      let i=0;
      while(i<ray.length){
        const start=i,c=b[ray[i++]];
        while(i<ray.length&&b[ray[i]]===c)i++;
        if(c>=0&&i-start>=cfg.need){
          seals++;
          for(let j=start;j<i;j++)marks.add(ray[j]);
        }
      }
    }
    const cells=[];
    for(const i of marks){
      cells.push({i,c:b[i]});b[i]=-1;
    }
    return {seals,cells};
  }
  function turn(s,from,to,remaining=5){
    const b=s.b,route=path(b,from,to);
    if(!route)return null;
    const cfg=board(b);
    b[to]=b[from];b[from]=-1;
    const first=harvest(b,cfg),added=[];
    let second={seals:0,cells:[]};
    if(first.seals<remaining){
      const empty=[];
      for(let i=0;i<b.length;i++)if(b[i]===-1)empty.push(i);
      for(const c of s.next){
        if(!empty.length)break;
        const i=empty.splice(draw(s,empty.length),1)[0];
        added.push({i,c});b[i]=c;
      }
      forecast(s,cfg);
      // Resolve the whole arrival batch together. An automatic clear makes
      // no further arrivals, preventing chains of unearned random moves.
      second=harvest(b,cfg);
    }
    const cleared=[...new Set(first.cells.concat(second.cells).map(x=>x.i))];
    return {path:route,cleared,clearedBefore:first.cells,clearedAfter:second.cells,
      added,sealsBefore:first.seals,sealsAfter:second.seals,seals:first.seals+second.seals,full:!b.includes(-1)};
  }

  function hint(s){
    const b=s.b,cfg=board(b);
    if(!cfg)return null;
    const {colours,need,windows,through}=cfg;
    // Evaluate lanes once, then score legal routes from the changes to the
    // lanes they affect. Vacating a blocker can be as useful as filling a gap.
    const stock=new Int8Array(colours),weight=new Float32Array(colours);
    for(const c of b)if(c>=0)stock[c]++;
    for(let c=0;c<colours;c++){
      const soon=s.next.filter(v=>v===c).length;
      weight[c]=stock[c]>=need ? 1 : stock[c]+soon>=need ? .56 : .22**(need-stock[c]);
    }
    const level=[0,1,8,65,520,4160];level[need]=1000000;
    const penalty=[1,.21,.043,.009,.002,.0004];
    const add=new Float32Array(b.length*colours),loss=new Float32Array(b.length);
    const lanes=new Float32Array(windows.length*colours);
    const extra=new Float32Array(windows.length*colours);
    const count=new Int8Array(colours);
    for(let id=0;id<windows.length;id++){
      const lane=windows[id],base=id*colours;
      count.fill(0);let used=0;
      for(const i of lane)if(b[i]>=0){count[b[i]]++;used++}
      let current=0,blocked=0,freed=0;
      for(let c=0;c<colours;c++)if(count[c]){
        const a=count[c],other=used-a;
        current+=level[a]*penalty[other]*weight[c];
        blocked+=level[a]*penalty[other+1]*weight[c];
        freed+=level[a]*penalty[Math.max(0,other-1)]*weight[c];
      }
      for(let c=0;c<colours;c++){
        const a=count[c],other=used-a;
        // Adding c improves this colour's prospects and blocks every other.
        const plus=used>=need?0:blocked-current+weight[c]*(level[a+1]*penalty[other]-level[a]*penalty[other+1]);
        const minus=!a?0:freed-current+weight[c]*(level[a-1]*penalty[other]-level[a]*penalty[Math.max(0,other-1)]);
        lanes[base+c]=plus;
        extra[base+c]=plus+minus;
      }
      for(const i of lane){
        if(b[i]<0){
          for(let c=0;c<colours;c++)add[i*colours+c]+=lanes[base+c];
        }else loss[i]+=extra[base+b[i]]-lanes[base+b[i]];
      }
    }
    let best=-Infinity,suggestion=null;
    const queue=new Int8Array(b.length),prev=new Int8Array(b.length);
    const overlap=new Float32Array(b.length);
    for(let from=0;from<b.length;from++)if(b[from]>=0){
      const n=flood(b,from,cfg,queue,prev),c=b[from];
      if(n<=1)continue;
      overlap.fill(0);
      // A slide within a lane leaves its composition unchanged.
      for(const id of through[from]){
        const penalty=extra[id*colours+c];
        for(const i of windows[id])overlap[i]+=penalty;
      }
      for(let j=1;j<n;j++){
        const to=queue[j];
        const utility=add[to*colours+c]+loss[from]-overlap[to]-.0002*j;
        if(utility>best){best=utility;suggestion=[from,to]}
      }
    }
    return suggestion;
  }
  root.Tide={day,rotate,seed,score,create,reachable,path,hint,turn};
})(window);

;
/* Ascension • Under the fog. Five submerged voices, synthesised on first touch. */
(function () {
  'use strict';
  // Bass pitch in Hz, open drone intervals, five-note seal phrase, current speed.
  const scores = [
    [73.416, [0, 7, 12, 19], [12, 19, 15, 14, 24], .81], // Sleeper, D
    [69.296, [0, 7, 12, 13], [19, 24, 13, 16, 12], .93], // Sexton, C#
    [55.000, [0, 12, 19, 24], [24, 19, 14, 17, 12], .65], // Saint, A
    [87.307, [0, 7, 14, 21], [19, 14, 21, 26, 24], 1.2], // Veil, F
    [48.999, [0, 12, 19, 25], [24, 25, 19, 27, 12], .72] // Harbour, G
  ];
  const pitch = (hz, semis) => hz * Math.pow(2, semis / 12);
  const rand = (a, b) => a + Math.random() * (b - a);
  const floor = .00001;
  let ac, master, mix, output, sea, scene, musicTimer, sleepTimer;
  let index = 0, on = false, muted = false, surface = false, phrase = 0;
  let lastTap = -1, lastCall = -20, lastContact = -1, lastDropout = -20;

  function gain(v, dest) {
    const g = ac.createGain();
    g.gain.value = v;
    g.connect(dest);
    return g;
  }
  function pan(x, dest) {
    if (!ac.createStereoPanner) return dest;
    const p = ac.createStereoPanner();
    p.pan.value = x;
    p.connect(dest);
    return p;
  }
  function filter(type, hz, q, dest) {
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    f.connect(dest);
    return f;
  }
  function osc(type, hz, dest) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    o.connect(dest);
    return o;
  }
  function fade(param, v, time) {
    param.setTargetAtTime(v, ac.currentTime, time);
  }

  function setup() {
    output = window.Bellow.channel(harbour);
    ac = output.ac;
    master = gain(0, output.input);
    mix = gain(1, master);
    // Unequal, damped returns give the bells long stone reflections in stereo.
    for (const [sec, side] of [[.293, -.72], [.479, .72]]) {
      const delay = ac.createDelay(1);
      delay.delayTime.value = sec;
      mix.connect(delay);
      const wall = filter('lowpass', 819, .52, gain(.195, pan(side, master)));
      delay.connect(wall);
      wall.connect(gain(.42, delay));
    }
    // Shared free-running filtered wash. Taper both ends at the loop seam.
    sea = ac.createBuffer(2, Math.floor(ac.sampleRate * 5.6), ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const samples = sea.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < samples.length; i++) {
        last = .985 * last + rand(-.048, .048);
        samples[i] = last * Math.min(1, i / 2200, (samples.length - 1 - i) / 2200);
      }
    }
  }

let nave=null;
function hushNave(){if(!nave)return;fade(nave.out.gain,0,.024);nave=null}
function revealNave(t){
if(nave&&t-nave.time<2.6)return;hushNave();schedule(true);
const out=gain(.72,scene.room),r=scene.root,a=r*3;nave={time:t,out};
function swell(delay,attack,hold,tail,level,x){const g=gain(0,pan(x,out)),start=t+delay,peak=start+attack;g.gain.setValueAtTime(0,start);g.gain.linearRampToValueAtTime(level,peak);g.gain.linearRampToValueAtTime(level*.83,peak+hold);g.gain.exponentialRampToValueAtTime(floor,peak+hold+tail);return g}
function partial(hz,endHz,delay,attack,hold,tail,level,side){const o=osc('sine',hz,swell(delay,attack,hold,tail,level,side));o.frequency.setValueAtTime(hz,t+delay);o.frequency.exponentialRampToValueAtTime(endHz,t+delay+attack+hold+tail*.3);o.start(t+delay);o.stop(t+delay+attack+hold+tail+.03);return o}
const breath=ac.createBufferSource();breath.buffer=sea;
const throat=filter('bandpass',126,.95,swell(0,1.06,.05,.63,.34,0));throat.frequency.setValueAtTime(126,t);throat.frequency.exponentialRampToValueAtTime(677,t+1.12);breath.connect(throat);breath.start(t,.6);breath.stop(t+1.78);
partial(r*.69,r*.94,0,1.02,.04,.95,.071,0);partial(r*1.38,r*1.88,.05,.99,.04,.83,.027,.12);
partial(r*1.986,r*1.977,1.08,.086,.02,8.1,.044,-.35);partial(r*4.01,r*3.95,1.09,.067,.01,4.6,.015,-.35);partial(r*5.34,r*5.27,1.08,.042,.01,2.6,.005,-.35);
const wobble=ac.createGain();wobble.gain.value=5.2;const tremor=osc('sine',4.85,wobble);
for(const[k,level] of [[1,.019],[2,.014],[3,.003],[5,.004],[6,.0017]]){const o=partial(a*k*.987,a*k*1.004,.47,1.12,.81,3.7,level,.04);wobble.connect(o.detune)}tremor.start(t+.47);tremor.stop(t+6.22);
for(const side of [-1,1]){partial(a+side*.47,a+side*9.3,.29,1.55,.48,4.7,.011,side*.59);partial(2*a+side,2*a-side*12,.63,1.34,.4,4.3,.005,side*.41)}
}
  function change() {
    hushNave();
    hushAnswer();
    clearTimeout(musicTimer);
    const t = ac.currentTime;
    if (scene) {
      fade(scene.out.gain, 0, .24);
      for (const source of scene.bed) source.stop(t + 1.75);
    }
    const bed = [], out = gain(0, mix), [root, chord, , speed] = scores[index];
    // The water and distant voices retreat together, leaving the player's
    // close contact with the stone audible even in the quietest intervals.
    const room = gain(1, out), water = gain(.534, room);
    scene = { bed, out, root, room, answer: null, lastSeal: -1, sealedAt: -20 };
    lastCall = -20;
    lastContact = -1;
    lastDropout = -20;
    phrase = 0;
    fade(out.gain, 1, .48);
    const current = ac.createBufferSource();
    current.buffer = sea;
    current.loop = true;
    current.playbackRate.value = speed;
    const wash = filter('lowpass', 332 * speed, .79, gain(.202, water));
    current.connect(wash);
    current.start(t, rand(0, 4));
    bed.push(current);
    function drift(rate, range, param) {
      const mod = osc('sine', rate, gain(range, param));
      mod.start(t);
      bed.push(mod);
    }
    // Breath grows brighter just before its crest. The two cycles drift
    // against each other without hard gating or a conspicuous loop seam.
    drift(.073 * speed, .472, water.gain);
    drift(.079 * speed, 172 * speed, wash.frequency);
    drift(.028 * speed, 51 * speed, wash.frequency);
    chord.forEach((s, i) => {
      const level = [.076, .036, .023, .011][i];
      const g = gain(level, pan([0, -.22, .26, -.48][i], water));
      const o = osc(i === 1 ? 'triangle' : 'sine', pitch(root, s), g);
      drift((.033 + i * .014) * speed, level * .49, g.gain);
      drift(.048 + i * .021, i ? 6 : 2, o.detune);
      o.start(t);
      bed.push(o);
    });
    if (surface) fade(out.gain, .38, .8);
  }

  // One-shot envelopes always die away and stop, even across scene changes.
  function env(t, a, tail, level, side, dest = scene.out) {
    const g = gain(0, pan(side, dest));
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + a);
    g.gain.exponentialRampToValueAtTime(floor, t + a + tail);
    return g;
  }
  function sing(t, contour, a, tail, level, side = 0, type = 'sine', dest = scene.out) {
    const o = osc(type, contour[0], env(t, a, tail, level, side, dest));
    o.frequency.setValueAtTime(contour[0], t);
    for (let i = 1; i < contour.length; i++) {
      const secs = i / (contour.length - 1) * (a + tail * .55);
      o.frequency.exponentialRampToValueAtTime(contour[i], t + secs);
    }
    o.start(t);
    o.stop(t + a + tail + .03);
  }
  function surge(t, hz, a, tail, level, side = 0, dest = scene.out) {
    const n = ac.createBufferSource();
    n.buffer = sea;
    n.loop = true;
    n.connect(filter('bandpass', hz, 1.3, env(t, a, tail, level, side, dest)));
    n.start(t, rand(0, 3.7));
    n.stop(t + a + tail + .03);
  }
  function bell(t, hz, level, side = 0, span = 5, dest = scene.out) {
    // The slightly stretched partials and slow fall in pitch suggest submerged bronze.
    sing(t, [hz * 1.009, hz, hz * .997], .052, span, level, side, 'sine', dest);
    sing(t + .007, [hz * 2.018, hz * 2], .036, span * .69, level * .26, side, 'sine', dest);
    sing(t, [hz * 2.71, hz * 2.67], .029, span * .32, level * .085, side, 'sine', dest);
    sing(t, [hz * .501], .09, span * 1.16, level * .41, side, 'sine', dest);
  }

  // A small stone coming to rest in a wet socket. Two uneven resonances
  // share one contact, so a group of three arrivals still sounds like one move.
  function stone(t, weight, side) {
    const f = rand(314, 354);
    sing(t, [f * 1.38, f, f * .96], .0025, .095, weight * .041, side);
    sing(t + .003, [f * 2.71, f * 2.31], .0018, .061, weight * .019, side);
    surge(t, 1450, .003, .071, weight * .19, side);
  }

  // Five survey pings. Each direct ping has a slightly more bent, delayed
  // return. A near impact precedes the existing long bell by its attack time.
  function fracture(t, step) {
    const wear = step / 4, side = step % 2 ? .23 : -.23;
    const root = scene.root;
    const ping = pitch(root, 36 + [0, 2, 7, 9, 12][step]);
    stone(t, 1.22, side);
    sing(t + .008, [195, 93, 68], .011, .48, .073, 0, 'triangle');
    // One short slough of sediment, then isolated grains down the other side.
    surge(t + .035, 381, .067, .61, .32, side);
    for (let j = 0; j < 3; j++) {
      surge(t + .093 + j * .082 + rand(0, .028), rand(700, 1500),
        .003, .091 + .021 * j, .127 - .021 * j, -side * (1 + .4 * j));
    }
    sing(t + .063, [ping * 1.035, ping, ping], .009, .285, .034, -.08);
    const delay = t + .236 + .057 * wear;
    sing(delay, [ping * .992, ping * (1.006 - .029 * wear), ping * .96],
      .019, .477, .022, side);
    sing(delay + .018, [ping * 1.013, ping * .99], .012, .173, .007, -side);
  }

  function dropout(t, seals) {
    if (surface || t - lastDropout < 1.65) return;
    lastDropout = t;
    const wear = seals / 5, len = .058 + .072 * wear, side = rand(-.47, .47);
    // The failing receiver crackles without muting an ongoing cry.
    surge(t, 1080, .009, .122, .096, side);
    sing(t + .008, [673, 666, 468], .011, .081, .008, side);
    surge(t + len, 647, .008, .104, .068, -side);
  }

  // A strut twists very slowly, slips and resonates. The second mode
  // drifts across the first rather than ringing as a perfect harmonic.
  function strain(t, strength) {
    const r = scene.root * rand(1.87, 2.13), x = rand(.37, .66) * (phrase % 2 ? 1 : -1);
    const out = gain(strength, scene.room);
    const duration = rand(1.16, 1.76);
    const curve = [1, 1.024, 1.079, 1.083, 1.12, 1.063, .964];
    const flex = curve.map(f => f * r);
    sing(t, flex, duration, 2.45, .019, x, 'sine', out);
    sing(t + .07, flex.map((f,i) => f + 1.9 - i * .56), duration, 2.58, .010, x * .67, 'sine', out);
    sing(t + .42, flex.map(f => f * 2.47), duration * .75, 1.82, .0047, x, 'sine', out);
    surge(t, 263, duration * .88, 2.05, .11, x, out);
    surge(t + duration + .36, 529, .045, .49, .08, x * .62, out);
    sing(t + duration + .42, [r * 1.61, r * 1.42, r * 1.4], .092, 1.9, .008, -x * .52, 'sine', out);
  }

  function hushAnswer() {
    if (!scene || !scene.answer) return;
    fade(scene.answer.gain, 0, .035);
    scene.answer = null;
    const room = scene.room.gain;
    room.cancelScheduledValues?.(ac.currentTime);
    fade(room, 1, .31);
  }

  // After the fourth seal the nearest chamber falls quiet. Something
  // farther away repeats the survey ping much lower, in two soft breaths.
  function answer(t) {
    hushAnswer();
    const room = scene.room.gain;
    room.setTargetAtTime(.50, t + .18, .22);
    room.setTargetAtTime(1, t + 3.47, .91);
    const out = scene.answer = gain(1, scene.out);
    const a = t + 1.51, f = pitch(scene.root, 21) * .987;
    sing(a, [f * .928, f, f * .98], .29, 1.58, .011, -.48, 'sine', out);
    sing(a + .05, [f * 1.89, f * 2.01, f * 1.96], .29, .96, .0036, -.37, 'sine', out);
    surge(a + .086, 206, .28, 1.36, .042, -.4, out);
    sing(a + .73, [f * 1.02, f * .96, f * .871], .24, 2.07, .0071, -.16, 'sine', out);
  }

  function voice(t, strength) {
    if (t - lastCall < 3.6) return;
    lastCall = t;
    const r = scene.root, v = .069 * strength, p = rand(-.43, .43);
    const out = scene.room;
    switch (index) {
      case 0: // Pressure under the nave, then the octave answering from above.
        surge(t, 190, .92, 5, .52 * strength, p, out);
        sing(t, [r * 1.46, r, r * .77], .84, 6, v, p, 'triangle', out);
        bell(t + 1.06, r * 2, v * .54, -p, 8, out);
        break;
      case 1: // Paired steps and the slow scrape of a stone leg.
        for (const [i, delay] of [0, .27, 1.23, 1.43].entries()) {
          const x = i < 2 ? -.54 : .39;
          surge(t + delay, 705, .051, .68, .35 * strength, x, out);
          sing(t + delay, [r * (i % 2 ? 4 : 3), r * 1.35], .044, .72, v, x, 'sine', out);
        }
        surge(t + 1.54, 360, .47, 2, .38 * strength, .37, out);
        break;
      case 2: // A whale's glissando with a quieter delayed harmonic.
        for (const k of [1, 2, 3]) {
          sing(t + k * .08, [1.78, 2.05, 2.93, 2.8, 1.94, 1.49].map(u => r * k * u),
            1.3, 7, v / k, p + k * .08, 'sine', out);
        }
        surge(t + 2.6, 230, .46, 4, .35 * strength, -p, out);
        break;
      case 3: // A glasslike choir passes overhead as the fins sweep apart.
        [12, 19, 26, 33].forEach((s, i) => {
          const f = pitch(r, s);
          sing(t + i * .44, [f * .97, f, f * 1.007], 1.13, 6, v * .52, i * .42 - .63, 'sine', out);
        });
        surge(t, 730, 1.3, 4.2, .36 * strength, p, out);
        break;
      case 4: // A lure gives two near-identical signals. The second is much closer.
        bell(t, r * 8, v * .48, -.6, 3, out);
        bell(t + 1.52, r * 7.92, v * .83, .12, 4, out);
        sing(t + 1.79, [r * 2.4, r * 1.3, r], .31, 5.3, v, .13, 'triangle', out);
        break;
    }
  }

  function schedule(first) {
    clearTimeout(musicTimer);
    if (!on || muted || !scene || surface) return;
    musicTimer = setTimeout(function () {
      if (!on || muted || surface) return;
      const t = ac.currentTime + .04;
      if (t - scene.sealedAt > 5.1) {
        // An entire interval can pass with just the water and the player's turns.
        if (phrase % 5 === 1) voice(t, .52);
        else if (phrase % 5 !== 3) strain(t, rand(.79, 1));
        phrase++;
      }
      schedule(false);
    }, first ? 5600 : rand(10700, 18100));
  }

  function update() {
    if (!ac) return;
    clearTimeout(sleepTimer);
    clearTimeout(musicTimer);
    if (on && !muted) {
      output.set(master, true);
      if (!scene) change();
      fade(master.gain, .70, .12);
      schedule(true);
    } else {
      hushAnswer();hushNave();fade(master.gain, 0, .035);
      output.set(master, false);
      // Once the other frame takes over, retire this water bed's loops.
      sleepTimer = setTimeout(function () {
        if (!on && scene) {
          for (const source of scene.bed) source.stop(ac.currentTime);
          scene = null;
        }
      }, 240);
    }
  }
  function enable(v) {
    on = !!v;
    if (on && !ac) {
      try { setup(); } catch (_) { on = false; ac = null; return false; }
      if (!ac) { on = false; return false; }
    }
    update();return on;
  }
  function mute(v) { muted = !!v; update(); }
  function set(i) {
    hushAnswer();
    const next = Math.min(4, Math.max(0, i | 0));
    if (index === next && !surface) return;
    index = next;
    surface = false;
    if (ac && scene) { change(); schedule(true); }
  }
  function note(event, n) {
    if (event === 'start' || event === 'escape' || event === 'surface') hushAnswer();
    if (event === 'start') {surface=false;hushNave()}
    if (event === 'surface') surface = true;
    if (!ac || !on || muted || !scene) return;
    output.wake();
    const t = ac.currentTime + .012, r = scene.root;
    const step = Math.max(0, Math.min(4, (n | 0) - 1));
    const f = pitch(r, scores[index][2][step]);
    if(event==='vine'){
      const side=n===2?.4:-.4;
      surge(t,440+n*93,.05,.54,.38,side);
      surge(t+.073,1630,.009,.29,.18,-side);
      sing(t,[216,161,75],.047,.41,.048,-side);
    }else if (event === 'contact' || event === 'dropout') {
      const seals = Math.max(0, Math.min(5, n | 0));
      if (event === 'dropout') dropout(t, seals);
      else if (!surface && t - lastContact >= .115) {
        lastContact = t;
        stone(t, .64 + .025 * seals, rand(-.24, .24));
      }
    } else if (event === 'move' || event === 'select') {
      if (t - lastTap < .055) return;
      lastTap = t;
      if (event === 'select') sing(t, [f * 2, f * 2.028], .014, .28, .038, -.12);
      else sing(t, [f * 1.51, f * 1.81, f * 1.827], .018, .48, .045, .14);
    } else if(event==='nave'&&index===0){revealNave(t)} else if(event==='blink' && index===0){
      surge(t+.035,303,.17,.89,.27,-.19);
      sing(t+.079,[r*1.66,r*1.27,r*.82,r*.71],.21,1.76,.06,.07);
      surge(t+.31,732,.19,.74,.119,.24);
    } else if (event === 'start') {
      scene.lastSeal = -1;
      scene.sealedAt = -20;
      fade(scene.out.gain, 1, .36);
      surge(t, 435, .45, 3.2, .57);
      sing(t, [r * 4, r * 1.5, r * .9], .34, 4.8, .071);
      voice(t + .85, .76);
      schedule(true);
    } else if (event === 'seal') {
      // A chain clear can send the same seal number twice.
      if (step === scene.lastSeal && t - scene.sealedAt < 2.2) return;
      scene.lastSeal = step;
      scene.sealedAt = t;
      if (step === 3) answer(t); else hushAnswer();
      fracture(t, step);
      bell(t, f, .091, -.18, step === 3 ? 2.3 : 5.9, scene.room);
      if (step !== 3) bell(t + .31, f * 1.5, .042, .29, 4.7, scene.room);
      surge(t + .1, 462, .27, 2.4, .34, 0, scene.room);
      
      
    } else if (event === 'escape') {
      clearTimeout(musicTimer);
      surge(t, 770, 1.4, 3.8, .8);
      [7, 12, 19, 24, 26, 31].forEach((s, i) =>
        bell(t + i * .38, pitch(r, s), .083 - .006 * i, i * .19 - .47, 4.6));
    } else if (event === 'surface') {
      clearTimeout(musicTimer);
      fade(scene.out.gain, .38, 1.5);
      [12, 19, 28].forEach((s, i) =>
        bell(t + .49 * i, pitch(r, s), .125 - .014 * i, i * .31 - .31, 9));
    }
  }
  window.Song = { enable, set, note, mute, rite:()=>ac&&scene&&on&&!muted?{ac,master,scene,env,sing,surge,bell,gain,filter,pan,sea,fade,quiet:()=>clearTimeout(musicTimer)}:null };
})();

;
// Drowned Script inlays. Each metal has a distinct inscription even in monochrome.
window.Floats=[
 ['Eye','eye','#8bbab5','#245155'],['Fang','fang','#c87763','#632323'],
 ['Anchor','anchor','#c8a369','#674824'],['Spire','spire','#aa99bf','#493b5d'],
 ['Root','root','#a1ae78','#414f28'],['Coil','coil','#c78ba1','#622c4b'],
 ['Gate','gate','#d6cec1','#635d4c']
];

;
// Stone and glass use a shared coordinate system for both sizes of the board.
window.Tablet=(()=>{
const pi=Math.PI;
const fmt=x=>Math.round(x*10)/10;
const polar=(r,a,cx=50,cy=50)=>[fmt(cx+r*Math.cos(a)),fmt(cy+r*Math.sin(a))];
const line=(d,color,w=1,o=1)=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-linecap="round" stroke-width="'+w+'" opacity="'+o+'"/>';
const poly=(pts,c,o=1,stroke=0)=>'<polygon points="'+pts.map(p=>p.join(',')).join(' ')+'" fill="'+c+'" opacity="'+o+'" '+(stroke?'stroke="'+c+'" stroke-width="'+stroke+'"':'')+'/>';
function dice(seed){return ()=>{seed=Math.imul(seed,1664525)+1013904223>>>0;return seed/4294967296}}
function ring(n,r,offset=0){return Array.from({length:n},(_,i)=>polar(r,i/n*pi*2+offset))}
function arc(r,a,b){return 'M'+polar(r,a)+'A'+r+','+r+' 0 '+(b-a>pi?1:0)+' 1 '+polar(r,b)}
const gemCache=[];
function mineral(k,cx,cy,d){
  return '<g transform="translate('+fmt(cx-d*.5)+' '+fmt(cy-d*.5)+') scale('+(d/100)+')" clip-path="url(#die)"><use href="#orePlate" x="'+(-100*(k%3))+'" y="'+(-100*(k/3|0))+'"/></g>';
}
function gem(k){
 if(gemCache[k])return gemCache[k];
 const [,mark,hue,shade]=Floats[k];
 const carving=(x,y,c,opacity)=>'<g color="'+c+'" style="color:'+c+'" opacity="'+opacity+'"><use href="#g-'+mark+'" x="'+(x-2)+'" y="'+(y-3)+'" width="43" height="68"/></g>';
 let out='<circle cx="50" cy="52" r="48" fill="#010509" opacity=".92"/>'+mineral(k,50,49,97);
 // Salt and rust on the bevel, pigment retained in the cuts.
 out+='<circle cx="50" cy="49" r="42" fill="'+shade+'" opacity=".24"/>';
 out+='<circle cx="50" cy="49" r="39.7" stroke="'+hue+'" stroke-opacity=".33" stroke-width="9" fill="none"/>';
 out+=line(arc(46,3.25,5.19),hue,1.8,.61);
 out+=line(arc(36,-.53,1.77),'#080506',1.5,.55);
 out+=line(arc(36,.26,1.64),hue,.8,.44);
 out+=carving(30.9,20.4,'#060606',.99)+carving(29.4,16.5,'#050609',.98)+carving(30.3,18.4,hue,1);
 out+=carving(30.6,19.7,hue,.53);
 return gemCache[k]=out;
}
function glass(k){return '<span class="pearl" style="--glass:'+Floats[k][2]+'"><svg aria-hidden="true" viewBox="0 0 100 100">'+gem(k)+'</svg></span>'}
function hole(idx){
 let out='<circle cx="51" cy="51" r="46" fill="#040d11" opacity=".86"/>';
 out+=mineral(7,50,50,93);
 out+='<circle cx="50" cy="50" r="46" fill="#01141b" opacity=".42"/><circle cx="50" cy="50" r="36.5" fill="url(#mineralPit)" opacity=".61"/>';
 out+=line(arc(45,3.58+idx*.11,5.7),'#00050a',2,.86);
 out+=line(arc(45,.39+idx*.07,2.36),'#92a39c',1.2,.48)+line(arc(36,.55,2.66),'#a49574',.8,.29);
 out+=line('M50 43L57 50 50 57 43 50Z','#7a816d',1.45,.44);
 out+='<circle cx="50" cy="50" r="1.6" fill="#858873" opacity=".52"/>';
 return out
}
function inscription(){
 const signs=['eye','coil','gate','sleeper'];
 let out='<g transform="translate(600 42)"><path d="M-154 6 -133 -22 H133L154 6 131 31 H-131Z" stroke="#705a3b" stroke-width="2" fill="#081515" opacity=".93"/>';
 out+=line('M-133 -13H133','#968267',2.7,.82);
 signs.forEach((g,k)=>{
   out+='<g style="color:#c7b48b"><use href="#g-'+g+'" x="'+(-92+k*53)+'" y="-17" width="26" height="42"/></g>';
 });
 return out+'</g>';
}
function veins(n,margin,side){
 let s='';
 const rnd=dice(5114+n);
 const joint=(x,y)=>[fmt(x*side+margin),fmt(y*side+margin)];
 for(let j=1;j<n;j++)for(let i=0;i<n;i++){
    const pts=[[0,0],[.16,rnd()*.02],[.23,-.011],[.46,.002],[.71,.008],[.76,-rnd()*.035],[.86,.01],[1,0]];
    for(let sense=0;sense<2;sense++){
      const d='M'+pts.map(([a,b])=>sense?joint(i+a,j+b):joint(j+b,i+a)).join('L');
      s+='<g transform="translate(2,2)">'+line(d,'#91bbad',2.35,.55)+'</g>'+line(d,'#000911',3.3,.8);
    }
 }
 for(let j=1;j<n;j++)for(let i=0;i<n;i++){
   const [x,y]=joint(i,j);s+='<g transform="translate('+x+','+y+') rotate(45)"><rect x="-7" y="-7" width="14" height="14" fill="#060e13" stroke="#635d4c" stroke-width="1.2"/><rect x="-3" y="-3" width="6" height="6" fill="'+(rnd()<.28?'#8fe5d8':'#b09360')+'" opacity=".69"/></g>';
 }
 return s;
}
function surface(n){
 const margin=94,side=(1200-2*margin)/n,rand=dice(5243);
 let layers='<defs><radialGradient id="mineralPit" cx=".54" cy=".85" r=".65"><stop stop-color="#203033"/><stop offset=".54" stop-color="#0b191c"/><stop offset="1" stop-color="#02090e"/></radialGradient>';
 for(let k=0;k<4;k++)layers+='<g id="socket'+k+'">'+hole(k)+'</g>';
 layers+='</defs>'+veins(n,margin,side);
 for(let i=0;i<n*n;i++){
  let col=i%n,row=i/n|0,x=fmt(margin+side*col),y=fmt(margin+side*row);
  layers+='<g transform="translate('+x+' '+y+') scale('+(side/100)+')">';
  if(rand()<.47)layers+=poly([[2,1],[75,0],[1,39]],'#d6e5bf',.044);
  layers+='<use href="#socket'+(i%4)+'"/>';
  for(let a=0;a<4;a++){
   const p=1.57*a+.76;
   const a1=polar(52,p),a2=polar(59,p);
   layers+=line('M'+a1+'L'+a2,'#060e14',3,.84)+line('M'+a1+'L'+a2,'#d3b17b',1,.52);
  }
  layers+='</g>';
 }
 return layers+inscription();
}
function etch(n){return '<svg viewBox="0 0 1200 1200" aria-hidden="true">'+surface(n)+'</svg>'}
function bind(n,items){
 const out=[];
 let k=0;
 for(const a of items){
   for(const b of items){
    if(a.c!==b.c||a.i>=b.i)continue;
    let dx=Math.abs(a.i%n-b.i%n),dy=Math.abs((a.i/n|0)-(b.i/n|0));if(dx>1||dy>1)continue;
    const xyz=i=>fmt((i%n+.5)*100/n)+','+fmt(((i/n|0)+.5)*100/n);
    const d='M'+xyz(a.i)+'L'+xyz(b.i);
    out.push(line(d,Floats[a.c][2],1.4,.71)+line(d,'#c5b994',.29,.81));
   }
   for(let j=0;j<5;j++){
     let angle=(j*2.4+a.i*.32),dx=fmt(Math.cos(angle)*(6+1.7*(j%3))),dy=fmt(Math.sin(angle)*7-5);
     let p=fmt((a.i%n+.5)*100/n),q=fmt(((a.i/n|0)+.5)*100/n);
     out.push('<g transform="translate('+p+' '+q+')"><path d="M-.35 .32q-.32-2.2.4-3.3L.22.43Z" fill="'+(j%2?'#99876d':Floats[a.c][2])+'" style="--dx:'+dx+'px;--dy:'+dy+'px;--spin:'+fmt(angle*173)+'deg;animation-delay:'+((k++*13)%105)+'ms" class="shard"/></g>');
   }
 }
 return '<svg aria-hidden="true" viewBox="0 0 100 100">'+out.join('')+'</svg>';
}
return {gem,glass,etch,surface,bind};
})();
window.specimen=window.Tablet.glass;

;
// Camera symptoms sit in front of the reef, below the physical controls.
// All dropouts are tied to the animation clock, never to a random frame rate.
window.Optics=(()=>{
  const $=id=>document.getElementById(id),body=document.body;
  const cracks=[
    'M0 86 33 87 57 71 72 73 91 57 108 54 112 48 145 34 M31 87 42 105 84 115 100 135 M57 71 57 53 72 37',
    'M145 34 162 41 193 17 211 18 227 5 M91 57 117 67 122 84 165 112 M100 135 141 150 153 171 206 205 M84 115 82 96 91 87',
    'M0 80 29 98 43 98 72 141 99 147 133 184 155 189 M43 98 86 76 114 81 153 63 M72 141 61 161 76 189 71 211',
    'M0 93 16 113 19 128 35 139 48 196 76 212 86 257 M35 139 80 134 112 156 148 157 166 167 M16 113 42 105 M76 212 66 235',
    'M153 63 183 65 225 26 241 26 260 2 M155 189 190 228 203 226 227 250 M114 81 105 61 133 30 122 1 M29 98 18 135 0 145'
  ];
  const plate=(paths,side)=>'<svg viewBox="0 0 290 278" class="fracture '+side+'">'+paths.map((d,i)=>'<g opacity="'+(i?.65:.85)+'"><path d="'+d+'" stroke="#01070a" stroke-width="2.3"/><path d="'+d+'" transform="translate(-.45 -.84)" stroke="#c4fff5" stroke-width=".84"/><path d="'+d+'" transform="translate(1.6 1.4)" stroke="#d49e72" opacity=".64" stroke-width=".6" stroke-dasharray="4 2 13 5 9 2"/></g>').join('')+'</svg>';
  let last=-5,depth=-1,active=false;
  function enable(v){body.classList.toggle('damaged',!!v);if(!v)sync(false)}
  function sync(v){if(active===v)return;active=v;body.classList.toggle('desync',v)}
  function set(k,n,phase){
    if(phase==='won')sync(false);
    $('feedId').textContent='CAM 0'+(k+1);
    if(depth===n)return;depth=n;
    const power=5-n;
    $('connection').textContent=power?'LINK':'NO LINK';
    $('signalBars').innerHTML=Array.from({length:5},(_,i)=>'<i style="height:'+(4+i*2)+'px;opacity:'+(i<power?1:.21)+'"></i>').join('');
    $('readout').style.setProperty('--ink',n>=4?'#b59776':'#9daea8');
    $('glass').innerHTML=(!n?'':plate(cracks.slice(0,Math.min(2,n)).concat(n>=4?[cracks[3]]:[]),'port')+(n>=3?plate(n>=5?[cracks[2],cracks[4]]:[cracks[2]],'starboard'):''));
    body.style.setProperty('--noise',String(.049+n*.008));
  }
  function draw(ctx,source,t,n,age,close,hard){
    const sec=8.7-n*.78,burst=age>=0&&age<.225+.022*n;
    const slot=Math.floor((t+4)/sec),phase=t+4-sec*slot;
    const due=phase-.15-1.33*(.5+.5*Math.sin(slot*13.17));
    const ambient=due>=0&&due<.105+.015*n;
    if(!burst&&(!ambient||close)){sync(false);return}
    if(!source?.width||!source.height||source.hidden){sync(false);return}
    if(!active&&t-last>1.05){last=t;try{window.Song?.note('dropout',n)}catch{}}
    sync(true);
    const r=source.getBoundingClientRect(),w=r.width,h=r.height; 
    if(!(w>1&&h>1))return;
    const flicker=Math.floor(t*19),rate=hard?1.4:1;
    const noise=i=>{const a=Math.sin((i+34*flicker)*61.721)*98347.1;return a-Math.floor(a)};
    const strength=rate*(burst?1:.71)*(.82+n*.08);
    ctx.save();
    ctx.translate(r.left,r.top);
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    for(let i=0;i<(burst?Math.min(7,4+n):2+n*.38);i++){
      const y=Math.round(h*(.086+noise(i)*.75));
      const band=Math.ceil(1+noise(i+13)*h*.018*strength);
      const start=Math.floor(noise(i+17)*w*.46);
      const len=Math.floor(Math.min(w-start,w*(.16+.76*noise(i+37))));
      const dx=Math.round((4+noise(i+58)*w*.024)*strength)*(i%2?-1:1);
      ctx.globalAlpha=.54;
      try{
        ctx.drawImage(source,start/w*source.width,y/h*source.height,len/w*source.width,band/h*source.height,start+dx,y,len,band);
      }catch{}
      ctx.globalAlpha=.14*strength;ctx.fillStyle=i%2?'#7aa39d':'#ba7d62';
      ctx.fillRect(start+dx,y,len*.85,1);
      ctx.globalAlpha=.46*strength;
      for(let j=0;j<6;j++)ctx.fillRect(start+len*noise(i*8+j+98),y-1+Math.round(noise(i+51)*4),noise(i+j+149)*8+1,1);
      ctx.globalAlpha=.18*strength;ctx.fillStyle='#040b11';ctx.fillRect(start,y+band,len,2);
    }
    ctx.restore()
  }
  function route(n,path){
    if(!path||path.length<2)return '';
    const xy=i=>[(i%n+.5)*100/n,((i/n|0)+.5)*100/n];
    const pts=path.map(xy),off=30/n;
    for(const [a,b] of [[0,1],[pts.length-1,pts.length-2]])
      for(const axis of [0,1])pts[a][axis]+=off*Math.sign(pts[b][axis]-pts[a][axis]);
    const d='M'+pts.join('L');
    return '<svg viewBox="0 0 100 100"><path d="'+d+'" stroke="#010714" stroke-width="1.36" opacity=".74"/><path class="trail" d="'+d+'" stroke="#cdb893" stroke-width=".6" stroke-dasharray="1.4 1.3"/></svg>';
  }
  return {draw,set,enable,route};
})();

;
// The water is independent of the plate. Sample two drifting strata of
// suspended sediment, light shafts and local occlusion at the ray's near surface.
window.Murk=(()=>{
 const {sin,cos,floor,max,min,abs,sqrt}=Math;
 const clamp=a=>min(1,max(0,a));
 const smooth=a=>{a=clamp(a);return a*a*(3-2*a)};
 const bank=new Float32Array(256*256);let seq=2419;
 const rand=()=>{seq=(Math.imul(seq,1664525)+1013904223)>>>0;return seq/4294967296};
 for(let i=0;i<bank.length;i++)bank[i]=rand()-.5;
 function noise(u,v,mask=255){
   const x=floor(u),y=floor(v),l=x&mask,r=(x+1)&mask,h=(y&mask)<<8,d=((y+1)&mask)<<8;
   let a=u-x,b=v-y;a*=a*(3-2*a);b*=b*(3-2*b);
   return (bank[h+l]*(1-a)+bank[h+r]*a)*(1-b)+(bank[d+l]*(1-a)+bank[d+r]*a)*b;
 }
 // Continuous noise map built once. The layers have different vertical
 // grain and flow in opposing currents. Derivatives remain smooth at the seam.
 const plume=new Float32Array(256*256);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
   let s=.5;
   for(let f=1;f<=16;f*=2)s+=noise(x*2/f+8,y*2/f+26,Math.min(255,512/f-1))*.018*f;
   plume[x+(y<<8)]=s;
 }
 function drift(u,v){
   const x=floor(u),y=floor(v),l=x&255,r=(x+1)&255,h=(y&255)<<8,d=((y+1)&255)<<8;
   const a=u-x,b=v-y;
   return (plume[h+l]*(1-a)+plume[h+r]*a)*(1-b)+(plume[d+l]*(1-a)+plume[d+r]*a)*b;
 }
 function oval(x,y,cx,cy,rx,ry){
   const a=(x-cx)/rx,b=(y-cy)/ry;
   const z=max(0,1-a*a-b*b);return z*z*(3-2*z)
 }
 // Focal points expressed in the same 1024 x 1536 coordinate system as
 // the figure rigs. Hold the lamp, pupil and a few cutting edges in focus.
 function near(i,x,y){
   if(i===0)return .94*oval(x,y,326,371,244,164)+.28*oval(x,y,563,639,345,239);
   if(i===1)return .78*oval(x,y,475,350,205,197)+.48*oval(x,y,622,632,161,271);
   if(i===2)return .8*oval(x,y,361,375,312,292)+.32*oval(x,y,610,525,230,270);
   if(i===3)return .91*oval(x,y,514,496,286,231)+.26*oval(x,y,288,405,301,301);
   return .99*oval(x,y,160,592,166,180)+.91*oval(x,y,282,360,182,187)+.63*oval(x,y,655,201,158,125);
 }
 // A briefly recovered photographic plate. No blink or flash. With motion
 // reduced it is simply held in the glass until the fifth seal gives way.
 function apparition(n,phase,age,still,focus){
   if(n!==4 || !['play','peek'].includes(phase) || focus>.25)return 0;
   if(still)return .85;
   if(phase==='peek')return .91;
   if(age>5.35)return 0;
   return .986*smooth((age-.31)/1.08)*(1-smooth((age-3.35)/1.94));
 }
 const lamps=[.72,.7,.56,.5,.2];
 function sample(pix,w,h,t,frame){
   const {left,top,ww,hh,k,density,vis,age,focus}=frame;
   t+=(k-4)*3.17;
   const breath=.5+.5*sin(t*.8976),m=clamp(density);
   const veil=density>1?1.21:m;
   const curtain=age>=0&&age<1.4?sin(age*2.244)*.18:0;
   const beam=lamps[k],xstep=ww/w,ystep=hh/h;
   let p=0;
   for(let y=0;y<h;y++){
     const Y=(y+.5)/h,py=top+ystep*(y+.5),v=py/1024;
     const c1=sin(6*v+t*.26),c2=sin(2.3*v-t*.31),edgeY=abs(Y-.5)*2;
     for(let x=0;x<w;x++){
       const X=(x+.5)/w,px=left+(x+.5)*xstep,u=px/1024;
       const a=noise(3.7*u+.22*sin(t*.181)+6.8,5.1*v-t*.062+3.8);
       const n=drift(66*u+4*c1+t*2.9+2*a,117*v+8*a-t*.85+14.2);
       const b=drift(129*u-t*4.1+5*n+6.3,252*v+14*a+3*c2+t*1.2);
       const loft=noise(7*u-t*.13+2.8,13*v+2*a+.7*n+7.1);
       const turbulence=clamp(.43+.64*a+.54*(n-.5)+.36*(b-.5)+.24*loft);
       const shaft=u+v*.47+.008*c1;
       const beamlet=noise(shaft*26+2+t*.037,.75*v+1)+.5*noise(shaft*59-t*.058,1.6*v+7);
       const high=max(0,1-v*.99)*max(0,1-abs(shaft-beam-.15)*1.54);
       const far=.67*oval(u,v,.54,.86,.60,.39)+.44*oval(u,v,.76,.11,.46,.42);
       const front=min(.985,near(k,px,py))*(1-vis);
       const mist=clamp((.25+.56*turbulence+.21*far+.15*high+curtain+.065*breath)*(1-.86*front)*(1-.57*vis)*(1-.63*focus));
       const light=max(.085,.11+.41*turbulence+.23*far+high*(.57+.31*beamlet)+.12*loft+.038*breath);
       const caustic=.74*light*mist;
       const lamp=k===4?oval(px,py,160,593,300,286):0;
       // Blue-green backscatter and a narrow, dirty amber halo around the lure.
       const aperture=(abs(X-.46)*1.92)**2+edgeY*edgeY*.8;
       const border=.34*smooth((aperture-.53)*.99);
       const fade=1-border;
       pix[p++]=(7+61*caustic+66*lamp*mist)*fade;
       pix[p++]=(18+97*caustic+30*lamp*mist)*fade;
       pix[p++]=(24+99*caustic+7*lamp*mist)*fade;
       pix[p++]=255*min(.94,(mist+.13*turbulence*(1-front))*.98*veil+border);
     }
   }
 }
 function make(){
   const sea=document.getElementById('miasma'),other=document.getElementById('visitor');
   let field,ctx,last=-2,old='',width=0,height=0,previousOpacity=-1;
   return (s,t,k,age,left,top,ww,hh,focus)=>{
     if(!sea||!other)return;
     if(k===5){sea.hidden=other.hidden=true;return}
     const fog=s.fog===undefined?1:s.fog;
     const vis=apparition(s.level,s.activity,age,s.reduced,focus);
     if(vis!==previousOpacity){other.style.opacity=String(vis);previousOpacity=vis}
     other.hidden=vis<=0;
     sea.hidden=fog===0;
     if(!fog)return;
     const mark=s.low+'@'+k+'@'+s.level+'@'+fog+(s.reduced?1000:0)+s.activity+Math.round(focus*8)+Math.round(ww/37)+":"+Math.round(hh/24)+":"+Math.round(top/32);
     if(old===mark&&t-last<(s.reduced?1e5:.063))return;
     old=mark;last=t;
     const small=window.innerWidth<700;
     const sc=(s.low===2?96:s.low===1?122:small?138:174)/Math.max(ww,hh);
     const w=Math.max(40,Math.round(sc*ww)),h=Math.max(40,Math.round(sc*hh));
     if(!ctx)ctx=sea.getContext('2d');
     if(!ctx||!ctx.createImageData)return;
     if(w!==width||h!==height||!field){width=sea.width=w;height=sea.height=h;field=ctx.createImageData(w,h)}
     if(!field?.data)return;
     sample(field.data,w,h,t,{left,top,ww,hh,k,density:fog,vis,age:s.reduced?99:age,focus});
     ctx.putImageData(field,0,0);
   };
 }
 return {make,sample,apparition};
})();

;
/* Silver anchovies. A shared fusiform body, animated by a travelling tail
   beat. Each shoal follows a continuous path in depth with a delayed turn
   from its front to its back. There is a single draw call for all fish. */
window.makeSchool=function makeSchool(T,group,index){
  // False Harbour has its own lamp-lit, CPU-skinned school in makeLure.
  if(index===4)return ()=>{};
  const {PI,sin,cos,max,min,sqrt,pow}=Math;
  const tau=PI*2, sat=x=>min(1,max(0,x)), ease=x=>sat(x)**2*(3-2*sat(x));
  let seed=41871+index*8173;
  function rng(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296}
  const pos=[],rgb=[],faces=[],metal=[];
  function pt(x,y,z,col,m){
    const c=new T.Color(col);
    pos.push(x,y,z);rgb.push(c.r,c.g,c.b);metal.push(m);
    return metal.length-1;
  }
  const belly=0x72969a, silver=0xb3d4cf, slate=0x102c35;
  const tone=[0x1d5360,0x1a3f4d,silver,belly,0x456270,belly,silver,0x1a3f4d];
  // The high lateral line catches the light as the body banks.
  const rings=[[.50,.005,.006],[.395,.069,.049],[.225,.098,.078],
    [.04,.094,.066],[-.145,.058,.043],[-.296,.019,.012],[-.34,.016,.007]];
  for(let j=0;j<rings.length;j++){
    const [x,h,w]=rings[j];
    for(let i=0;i<8;i++){
      const a=i*PI*.25, k=pt(x,cos(a)*h+.01,sin(a)*w,tone[i],(i===2||i===6)?1:.21);
      if(j){
        const nxt=i===7?k-7:k+1;
        faces.push(k-8,nxt-8,k,nxt-8,nxt,k);
      }
    }
  }
  const base=pt(-.29,0,0,slate,.15),fork=pt(-.382,.008,0,0x82a0a3,.49);
  for(const side of [-1,1]){
    const lobe=pt(-.53,.01+.124*side,0,0x456779,.3);
    const tip=pt(-.43,.01+.082*side,0,0x8c9fa1,.4);
    faces.push(base,tip,lobe,lobe,fork,base);
    faces.push(pt(.223,.01,.078*side,slate,.3),pt(.05,-.042,.13*side,0x95b5b4,.62),
      pt(.147,-.04,.074*side,0x678686,.4));
    const e=pt(.377,.031,.057*side,0x05151d,0);
    pt(.344,.061,.061*side,0x082332,0);
    pt(.318,.025,.067*side,0x041a1f,0);
    pt(.348,.002,.068*side,0x09151a,0);
    faces.push(e,e+1,e+2,e,e+2,e+3);
  }
  faces.push(pt(.10,.092,0,0x37617a,.38),pt(-.08,.143,0,0x235059,.2),pt(-.146,.06,0,slate,.17));
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geom.setAttribute('argent',new T.Float32BufferAttribute(metal,1));
  geom.setIndex(faces);
  const beat={value:0}, flare={value:0}, tint={value:new T.Color(0x59aadd)};
  const mat=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide});
  mat.customProgramCacheKey=()=> 'shoal-shine-1';
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{shoalTime:beat,shoalPulse:flare,shoalColour:tint});
    s.vertexShader=`
      uniform float shoalTime,shoalPulse;
      uniform vec3 shoalColour;
      attribute float argent;
      attribute vec3 swim;
    `+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float tail=clamp(.35-position.x,0.,1.);
      float kick=sin(shoalTime*swim.y+swim.x+position.x*5.4);
      transformed.z+=kick*(tail*tail*.158+.012)*(1.+.52*shoalPulse);
      vec3 flank=instanceMatrix[2].xyz/max(.00001,length(instanceMatrix[2].xyz));
      float turn=abs(dot(flank,vec3(-.17,.318,.932)))+.015*kick;
      float glint=pow(clamp(turn,0.,1.),28.);
      vColor.rgb*=swim.z*(.44+.58*glint+.12*kick);
      vColor.rgb+=argent*(vec3(.46,.6,.61)*glint+shoalColour*.36*shoalPulse);
    `);
  };
  const fish=[], attributes=[];
  for(let k=0;k<3;k++){
    const n=[56,34,19][k];
    for(let j=0;j<n;j++){
      const phi=rng()*tau, r=sqrt(rng()), trail=r*cos(phi);
      const f={k,phi,trail,
        x:trail*99, y:sin(phi)*r*49,z:(rng()-.5)*51,
        speed:rng()*.25+.94, phase:rng()*tau,
        length:(k===2?18.7:k===1?10:13.4)*(.64+.76*rng())};
      fish.push(f);
      attributes.push(f.phase,12+6*rng(),.48+.5*rng());
    }
  }
  geom.setAttribute('swim',new T.InstancedBufferAttribute(new Float32Array(attributes),3));
  const shoal=new T.InstancedMesh(geom,mat,fish.length);
  shoal.name='Silver shoals';shoal.frustumCulled=false;
  shoal.instanceMatrix.setUsage(T.DynamicDrawUsage);
  group.add(shoal);
  const a=new T.Vector3(),b=new T.Vector3(),forward=new T.Vector3(),up=new T.Vector3(),fin=new T.Vector3();
  const M=new T.Matrix4(), scale=new T.Vector3(),sky=new T.Vector3(0,1,0);
  let lastProgress=0,sealAt=-99,lastPulse=0;
  function path(f,t,escape,out){
    const k=f.k, ph=f.phase, elapsed=t-sealAt;
    const u=t*[.235,.19,-.27][k]+[.13,3.37,1.95][k]-.33*f.trail;
    const drift=t*f.speed;
    let x=512+[367,523,478][k]*sin(u)+f.x*.53+7*sin(drift*1.6+ph);
    let y=[731,887,982][k]+[81,89,67][k]*sin(u*2+1.2*k)+f.y+6*sin(drift+ph);
    let z=[321,287,391][k]+[46,29,30][k]*cos(u)+f.z;
    if(index===0){
      y+=35*cos(2.14*u)+k*31;
    }else if(index===1){
      y-=76+43*cos(u)-39*sin(3*u);
      if(k===0)y-=73*Math.exp(-((x-563)**2)/7800);
    }else if(index===2){
      if(!k){
        x=634+205*sin(u)+f.x;
        y=786+77*cos(2*u)+.23*(x-583)+f.y*1.32;
      }
    }else if(index===3){
      y+=104+62*sin(2*u+.43);
    }
    const flight=sat((elapsed-.04*(1+sin(ph)))/2.76);
    const burst=ease(flight*7)*(1-ease((flight-.24)/.76));
    x+=burst*113*cos(f.phi);
    y+=burst*(sin(f.phi)*102+22);
    z+=burst*16*cos(ph);
    let size=1;
    // At the Saint's first intake the retreating fish are pulled backwards.
    if(index===2&&k===0&&elapsed>=0){
      const q=elapsed-f.trail*.4-.42;
      const draw=ease(q*.42), release=ease((q-2.25)*.82);
      const caught=draw*(1-release);
      x+=(346+f.x*.2-x)*caught;
      y+=(380+f.y*.34-y)*caught;
      z+=(236-z)*caught;
      size=1-ease((q-1.67)*1.6)+ease((q-3.20)*1.32);
    }
    y+=escape*(630+f.phase*54);
    z+=escape*21;
    const ratio=(1400-z)/1400;
    out.set((x-512)*ratio,(768-y)*ratio,z);
    return f.length*ratio*size;
  }
  function update(time,progress,pulse,c,hush,escape=0){
    const t=hush?0:time;
    // The camera eases continuously between integer seals. Fire a single
    // intake on the leading edge, never retrigger it during that easing.
    if(!hush&&(pulse>lastPulse+.15||(progress>lastProgress+.93&&t-sealAt>.8)))sealAt=t;
    if(hush)sealAt=-99;
    lastProgress=progress;lastPulse=pulse;
    beat.value=t;flare.value=hush?0:pulse;
    if(c)tint.value.set(c);
    for(let j=0;j<fish.length;j++){
      const f=fish[j], length=max(.0001,path(f,t,escape,a));
      path(f,t+.045,escape,b);
      forward.subVectors(b,a).normalize();
      const backwash=t-sealAt-f.trail*.4-.42;
      if(index===2&&f.k===0&&backwash>.16&&backwash<2.48){
        forward.set(.84+.12*sin(t*3+f.phase),-.6+.13*cos(t*4+f.phase),.25*cos(f.phi)).normalize();
      }
      const roll=.32*sin(t*1.7+f.trail+f.k*1.2)+.11*sin(t*3+f.phase);
      sky.set(0,cos(roll),sin(roll));
      fin.crossVectors(forward,sky).normalize();
      up.crossVectors(fin,forward).normalize();
      M.makeBasis(forward,up,fin).scale(scale.setScalar(length)).setPosition(a);
      shoal.setMatrixAt(j,M);
    }
    shoal.instanceMatrix.needsUpdate=true;
  }
  update(0,0,0,null,true,0);
  return update;
};

;
/* Thalassopolis, the living shelf. Coordinates in this nursery are the
   diver's image plane plus depth. Each ring is projected back to world
   space so a camera shift exposes the far side of every coral branch. */
window.makeReef = function makeReef(T, group, index) {
  const PI=Math.PI, TAU=2*PI, cos=Math.cos, sin=Math.sin, max=Math.max;
  let seed=520781+index*98219;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const r=(a,b)=>a+(b-a)*random();
  const u={ reefTime:{value:0}, reefPulse:{value:0}, reefRise:{value:0},
            reefColour:{value:new T.Color('#8ce9dc')} };
  const stone=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false,transparent:true});
  stone.forceSinglePass=true;
  const life=new T.PointsMaterial({size:1,sizeAttenuation:true,vertexColors:true,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.78,toneMapped:false});
  for (const mat of [stone,life]) {
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,u);
      s.vertexShader=`
        attribute vec3 organism;
        uniform float reefTime,reefPulse,reefRise;
        uniform vec3 reefColour;
      `+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float t=reefTime;
        float slowWave=sin(t*.66+position.x*.008+position.z*.022+position.y*.007);
        transformed.x+=organism.x*(.72*slowWave+.28*sin(t*1.13+position.y*.009+position.z*.01));
        transformed.z+=organism.x*.25*sin(t*.51+position.x*.01);
        float distanceToVent=clamp(abs(position.x)*.00063-position.y*.00023,0.,1.);
        float surge=1.-smoothstep(.0,.45,abs(1.2*(1.-reefPulse)-distanceToVent));
        float blaze=organism.y*sqrt(reefPulse)*(.16+.84*surge);
        vColor.rgb*=1.+organism.y*(.10*slowWave+.08*reefRise);
        vColor.rgb+=reefColour*blaze*blaze*.55;
      `);
      if(mat===stone){
        s.vertexShader='varying vec4 reefPosition;\n'+s.vertexShader.replace(
          '#include <project_vertex>', 'reefPosition=vec4(position,organism.z);\n#include <project_vertex>');
        s.fragmentShader='varying vec4 reefPosition;\n'+s.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 grain=fract(reefPosition.xyz*vec3(.17,.193,.071));
          grain+=dot(grain,grain.zyx+25.3);
          float mica=fract((grain.x+grain.y)*grain.z);
          float grey=reefPosition.w;
          diffuseColor.rgb*=.64+.73*mica;
          diffuseColor.a*=grey;
          if(diffuseColor.a<.012)discard;
        `);
      } else {
        s.vertexShader=s.vertexShader.replace('gl_PointSize = size;',`
          gl_PointSize=size*projectionMatrix[1][1]*organism.z*(1.+.66*blaze+.1*reefRise+.16*slowWave);
        `);
        s.fragmentShader=s.fragmentShader.replace('#include <map_particle_fragment>',`
          vec2 p=gl_PointCoord*2.0-1.;
          float d=dot(p,p);
          diffuseColor.a*=.82*exp(-37.*d)+.18*exp(-5.*d);
        `);
      }
    };
    mat.customProgramCacheKey=()=>mat===life?'reef-polyps-1':'reef-calcium-1';
  }
  let side=1;
  const palette=hex=>{const c=new T.Color(hex);return [c.r,c.g,c.b]};
  const fan=palette([0x612c2b,0x573330,0x541b23,0x4a2229,0x6f3327][index]);
  const horn=palette([0x244852,0x284f4e,0x2f4852,0x293f46,0x324b4b][index]);
  const fanTip=palette(0x945641), hornTip=palette(0x91a995), pearl=palette(0x9ba499),
    tubeBody=palette(0x84451d), gold=palette(0x9f7956), algae=palette(0x345244),
    basalt=palette(0x0a1c21), ochre=palette(0x735442);
  const blank=()=>({p:[],c:[],a:[],f:[]});
  let solids,dots;
  function vert(batch,x,y,z,col,v,flex,k,size=1){
    const ratio=(1400-z)/1400;
    batch.p.push(side*(x-512)*ratio,(768-y)*ratio,z);
    batch.c.push(col[0]*v,col[1]*v,col[2]*v);
    batch.a.push(flex*ratio,k,batch===solids?size:size*ratio);
  }
  function connect(a,b,n) {
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      solids.f.push(a+i,b+i,a+j,a+j,b+i,b+j);
    }
  }
  function build(buf,points){
    if(!buf.p.length)return;
    const geo=new T.BufferGeometry();
    for (const [name,items] of [['position',buf.p],['color',buf.c],['organism',buf.a]])
      geo.setAttribute(name,new T.Float32BufferAttribute(items,3));
    if(!points)geo.setIndex(buf.f);
    const m=points?new T.Points(geo,life):new T.Mesh(geo,stone);
    m.name=points?'Polyp light':'Coralline shelf';
    m.renderOrder=points?3:2;
    group.add(m);
  }
  /* A slightly concave drop-off keeps the centre passage open. */
  const shelf=x=>1115+max(-170,1.53*x+225)+side*37+42*sin(x*.011+side*1.9+index*.63);
  const floor=(x,z)=>shelf(x)+.46*(z-302);
  function escarpment(left,right){
    let last;
    let n=Math.ceil((right-left)/16);
    for(let i=0;i<=n;i++){
      const a=solids.p.length/3,h=left+(right-left)*i/n;
      for(let j=0;j<16;j++){
        const z=300+j*18+(i===0||i===n?0:r(-8,8)),
          x=h+(i===0||i===n?0:r(-8,8)), wave=Math.sin(.044*x+z*.142)+Math.cos(x*.072-z*.036);
        const y=floor(x,z)+wave*13+(j/15)**5*840;
        const v=r(.42,1.24)*(.97-.03*j)*(.9+.26*wave);
        const opacity=.75*Math.sin(Math.PI*j/15)**1.5;
        vert(solids,x,y,z,random()<.09?algae:basalt,v,0,0,opacity);
        if(j<7&&random()<.36)vert(dots,x,y-3,z+6,random()<.36?gold:hornTip,.42,0,.75,r(4,9));
        if(i&&j)solids.f.push(last+j-1,last+j,a+j-1,last+j,a+j,a+j-1);
      }
      last=a;
    }
  }
  /* Tapered 3D branches. A fork inherits the motion and depth of its
     own growth node, so free tips can drift without loosening the root. */
  function shoot(base,len,angle,bend,width,steps,depth,staghorn,lean) {
    const count=staghorn&&depth?5:3;
    let [x,y,z,flex]=base, prev;
    for(let j=0;j<=steps;j++){
      const t=j/steps;
      angle+=r(-.12,.12)+bend/steps;
      const ca=cos(angle),sa=sin(angle);
      if(j){
        x+=sa*len/steps;
        y-=ca*len/steps;
        z+=(lean+r(-.11,.11))*len/steps;
        flex+=len/steps*(staghorn?.005:.018);
      }
      const last=j===steps,tip=depth===0&&last;
      let w=width*(staghorn?1-.44*t:1-.66*t)*r(.88,1.13);
      if(tip)w*=staghorn?.55:.41;
      const c=staghorn?(tip?hornTip:horn):(tip?fanTip:fan);
      const ring=solids.p.length/3, k=(tip?.98:.10+.29*t)*(staghorn?1:.7);
      for(let i=0;i<count;i++){
        const a=i*TAU/count+.34;
        const n=cos(a),v=sin(a),q=w*r(.82,1.11);
        const diffuse=.49+.35*v-.23*n*(sa+.36*ca*side);
        const strength=depth===2?.68*t+.15:.94;
        vert(solids,x+ca*n*q,y+sa*n*q,z+v*q,c,max(.085,diffuse)*r(.59,1.4)*strength,flex,k,
          depth===2?Math.min(.9,t*2.55):.93);
      }
      if(j)connect(prev,ring,count);
      prev=ring;
      if(tip){
        for(let i=1;i<count-1;i++)solids.f.push(ring,ring+i,ring+i+1);
        if(staghorn||random()<.35)vert(dots,x,y,z+w+.5,staghorn?pearl:ochre,r(.43,.93),flex,1,staghorn?r(9,17):r(4,8));
      }
      if(depth&&j>=Math.round(steps*.34)&&((steps-j)%2===0||j===steps-1&&depth>1)){
        const sign=(Math.floor((steps-j)/2)+(j===steps-1?1:0))%2===0?-1:1;
        const dir=j===steps?.12:sign*r(.42,.98);
        const size=len*(j===steps?r(.32,.46):r(.28,.5));
        shoot([x,y,z,flex],size,angle+dir,-(angle+dir)*r(.22,.64),w*(staghorn?.81:.68),
          depth>1?5:2,depth-1,staghorn,r(-.27,.27));
      }
    }
  }
  function garden(px,z,height,hard){
    const y=floor(px,z)+24, tilt=r(-.2,.35);
    let n=hard?7:6;
    for(let i=0;i<n;i++){
      const f=2*i/(n-1)-1;
      const x=px+f*height*.085;
      shoot([x,y,z+r(-19,19),0],height*r(.43,.74)*(1-.25*Math.abs(f)),
        f*(hard?.87:1.12)+tilt,-f*r(.21,.83),height*(hard?.032:.015)*r(.71,1.11),8,2,hard,r(-.18,.18));
    }
  }
  /* The hollow tubes curl inward at the lip and darken down to the throat. */
  function sponges(px,z,s){
    for(let k=0;k<6;k++){
      const x=px+r(-38,38)*s,Z=z+r(-21,21);
      const y=floor(x,Z)+32, dx=r(-37,37)*s,h=r(63,149)*s,w=s*r(7,16);
      const rings=[[0,.42,.34],[.34,.97,.59],[.65,1,.74],[.95,.8,.87],[1,.85,1],
        [1,.63,.92],[.87,.62,.25],[.67,.46,.095],[.5,.01,.012]];
      let prev;
      for(let j=0;j<rings.length;j++){
        const [t,R,v]=rings[j], a=solids.p.length/3;
        for(let i=0;i<13;i++){
          const phi=TAU*i/13, d=cos(phi), b=sin(phi);
          const q=w*R*(1+sin(4*phi+k)*.063+r(-.056,.056));
          const X=x+dx*t+d*q,Y=y-h*t+b*q*.41+sin(phi*3+k)*R*2.3,zz=Z+q*b;
          const colour=j===4||j===5?gold:tubeBody;
          vert(solids,X,Y,zz,colour,v*(j===4?1:.6+.4*b)*r(.46,1.06),.58*t,j===4?.67:.10,
            Math.min(.92,t*t*1.36));
          if(j===4&&random()<.36)vert(dots,X,Y-1.3,zz+1.3,gold,.89,.6,.62,r(6,10));
        }
        if(j)connect(prev,a,13);
        prev=a;
      }
    }
  }
  function weed(x,z,longest){
    for(let i=0;i<7;i++){
      const dz=z+r(-15,15),root=x+r(-18,18),y=floor(root,dz)+40;
      const h=longest*r(.38,1.04),phase=r(-.31,.31),ribbon=r(2.2,6.1);
      let prev;
      for(let j=0;j<=21;j++){
        const f=j/21,w=ribbon*(.28+sin(f*PI))*(.69+.36*sin(f*16+i));
        const X=root+h*(phase*f+.075*sin(f*5+i*.43)*f);
        const a=solids.p.length/3;
        for(let m=-1;m<=1;m++){
          vert(solids,X+m*cos(f*6+i)*w,y-f*h+.38*m*w,dz+sin(f*8+i)*14+m*w*sin(f*6+i),
            algae,r(.21,.42)*(m===0?1.34:.77),f*f*19,.06);
        }
        if(j)for(let u=0;u<2;u++)solids.f.push(prev+u,a+u,prev+u+1,a+u,a+u+1,prev+u+1);
        prev=a;
      }
    }
  }
  /* Three depth sectors on each side allow the narrow phone frustum to
     cull the outer groves with no extra work in the animation loop. */
  for(side of [1,-1]){
    for(const [l,h,offset] of [[-1260,-600,0],[-600,-224,1],[-224,292,2]]){
      solids=blank();dots=blank();
      escarpment(l,h);
      const roots=[[-945,-736],[-537,-337],[-207,-54,67]][offset];
      for(const root of roots){
        const x=root+r(-22,16),wide=x<0;
        weed(x-50,332,r(220,335));
        garden(x,359,wide?r(225,335):r(172,246),false);
        garden(x+36,444,wide?r(133,184):r(134,176),true);
        if(root!==-54)sponges(x-17,484,r(.69,1.2));
      }
      build(solids,false);build(dots,true);
    }
  }
  return (time,progress,pulse,c,hush)=>{
    u.reefTime.value=hush?0:time;
    u.reefRise.value=progress;
    u.reefPulse.value=hush?0:Math.min(1,max(0,pulse));
    if(c)u.reefColour.value.set(c);
  };
};

;
/* Two asymmetric, articulated grasping arms. The suckers share the local
   moving frame of the mantle, with flared rims and dark recessed interiors. */
window.makeBinding=function(T,scene,texture,index){
 const {cos,sin,PI,max,min,pow}=Math, TAU=PI*2;
 const ringN=36, segments=128, top=new T.Group();scene.add(top);
 const arms=[];
 for (const side of [-1,1]){
   const geo=new T.BufferGeometry(),xyz=[],col=[],uv=[],triangles=[],anatomy=[];
   const tone=[new T.Color(0x6c6f80),new T.Color(0x334d51),new T.Color(0x405067),new T.Color(0x4a3751),new T.Color(0x362b44)][index];
   const pale=new T.Color(0xa98778),shine=new T.Color(0x88b7ad);
   const lid=new T.Color(0x131521);
   function add(row,angle,r,tang,along,colour){
     uv.push(.36*row/segments,cos(angle)*.15+.048*tang);xyz.push(0,0,0);col.push(...colour.toArray());anatomy.push({row,angle,r,tang,along});
   }
   function join(s,i,n){
     const j=(i+1)%n;
     triangles.push(s+i,s+j,s+i-n,s+i-n,s+j,s+j-n)
   }
   for(let n=0;n<=segments;n++){
     const u=n/segments;
     for(let j=0;j<ringN;j++){
       const v=j*TAU/ringN;
       // Longitudinal pigmentation and low, breathing transverse ridges.
       const light=.085+.32*max(0,cos(v+.88))+.16*max(0,cos(v*2-.6));
       const noise=(.79+.41*sin(n*12.3+j*16.16)+.27*cos(j*16.94+n*21.01))*(1+.36*sin(42*u+3*v)+.22*cos(183*u+5*v));
       const c=tone.clone().lerp(lid,.32+.24*cos(v*4+u*21)).lerp(pale,.24*pow(max(0,cos(v-.6)),3)).multiplyScalar(light*noise);
       if(j===ringN-4 || j===3)c.lerp(shine,.12*noise);
       if(j===ringN-3)c.lerp(shine,.04*noise);
       add(n,v,1+sin(n*.91)*.026+cos(3*v-13*u)*.04,0,0,c);
       if(n)join(n*ringN,j,ringN)
     }
   }
   // Oblique suckers set in two rows, smaller and closer near the tips.
   for(let n=10;n<120;n+=3){
     const u=n/segments;
     const theta=(n%2?1.24:.49)+.12*sin(14*u);
     let j0=anatomy.length;
     const levels=[[.925,.217,.14],[1.08,.245,.35],[1.125,.216,.60],[1.097,.153,.22],[1.012,.095,.03],[1.001,.001,.01]];
     for(let row=0;row<levels.length;row++){
       const [r,rr,brightness]=levels[row];
       for(let j=0;j<10;j++){
         const a=j*TAU/10,d=rr*(1+.11*sin(31*n));
         const c=pale.clone().lerp(shine,.15+.18*sin(23*u)).multiplyScalar((.51+.43*cos(a))*brightness);
         add(n,theta,r,d*sin(a),d*cos(a)*.87,c);
         if(row)join(j0+10*row,j,10)
       }
     }
   }
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setIndex(triangles);
   const arm=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
   arm.material.onBeforeCompile = shader=>{
     shader.vertexShader="varying vec3 mantle;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n mantle=vec3(uv,0.)*390.;");
     shader.fragmentShader="varying vec3 mantle;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
     #include <color_fragment>
     vec3 grain=fract(mantle*.381);
     float fleck=fract(dot(grain,grain.yzx*vec3(17.1,31.3,81.1)));
     diffuseColor.rgb*=.45+fleck*.68;
     diffuseColor.rgb+=vec3(.012,.023,.019)*pow(fleck,7.);
     `);
   };
   arm.material.customProgramCacheKey=()=> 'mantle-v4';
   arm.frustumCulled=false;arm.name='Mantle • '+side;top.add(arm);
   const path=new T.CatmullRomCurve3(Array.from({length:7},()=>new T.Vector3()));
   const centres=Array.from({length:segments+1},()=>new T.Vector3());
   const ts=centres.map(()=>new T.Vector3()),ns=ts.map(()=>new T.Vector3()),bs=ts.map(()=>new T.Vector3()),zc=new T.Vector3(0,0,1);
   const rads=[];
   arms.push((t,progress,pulse,escape,intro,cam)=>{
     const {left,top:vtop,ww,hh}=cam;
     const z0=side===1?629:724;
     const weight=.65+.35*min(1,hh/ww);
     let loose=progress*.043+escape*.6;
     if(side===1)loose+=.024;
     const phase=side===1?1.46:0;
     const cp=[[-.25,1.12],[-.01,.8],[.065,.72],[.026,.58],[.088,.45],[.143,.47],[.106,.502]];
     for(let n=0;n<7;n++){
       const f=n/6;
       const sine=sin(.93*t-3*f+phase);
       const grip=(cp[n][0]-loose+.032*sine*f+.18*intro*intro+.025*pulse*f)*weight;
       const y=cp[n][1]+.028*sin(1.16*t-3*f+phase)*f+(side===1?-.047:.025)*f+.075*pulse*f+progress*.01;
       const z=z0+91*cos(3*f+phase)+23*sine,scale=1-z/1400;
       const xw=left+ww*(side===1?1-grip:grip);
       path.points[n].set((xw-512)*scale,(768-(vtop+y*hh))*scale,z);
     }
     for(let n=0;n<=segments;n++){
       const u=n/segments;path.getPoint(u,centres[n]);
       rads[n]=min(ww,hh)*(.092*pow(1-u,1.22)+.0009)*(1-centres[n].z/1400)*(1+.06*sin(3*t-18*u)+.023*cos(n*2.7));
     }
     for(let n=0;n<=segments;n++){
       const dir=ts[n].subVectors(centres[min(segments,n+1)],centres[max(0,n-1)]).normalize();
       ns[n].crossVectors(dir,zc).normalize().multiplyScalar(-side);
       bs[n].crossVectors(ns[n],dir).normalize().multiplyScalar(-side);
     }
     const p=geo.attributes.position;
     for(let j=0;j<anatomy.length;j++){
       const {row:i,angle,r,tang,along}=anatomy[j],a=angle+.15*sin(t+i*.074+phase),ca=cos(a),sa=sin(a);
       const a1=rads[i]*(r*ca-tang*sa),a2=rads[i]*(r*sa+tang*ca),b=rads[i]*along,N=ns[i],M=bs[i],V=ts[i],O=centres[i];
       p.setXYZ(j,O.x+N.x*a1+M.x*a2+V.x*b,O.y+N.y*a1+M.y*a2+V.y*b,O.z+N.z*a1+M.z*a2+V.z*b)
     }
     p.needsUpdate=true;
   })
 }
 return (t,q,p,e,descent,cam,active)=>{
    top.visible=active&&q<4.6&&e<.4;
    if(top.visible)for(const bend of arms)bend(t,q,p,e,descent,cam)
 };
};

;
/* The returning bloom. One articulated model, five separately drifting
   instances. Diameter is one model unit. Positive Y points to the surface. */
window.makeGuides=function makeGuides(T,scene,index){
  const {cos,sin,PI,pow,min,max,sqrt}=Math, tau=2*PI;
  const xyz=[],rgba=[],strand=[],tri=[];
  const lerp=(a,b,f)=>a+(b-a)*f;
  const sat=x=>max(0,min(1,x));
  const ease=x=>sat(x)*sat(x)*(3-2*sat(x));
  function add(x,y,z,colour,alpha,tip=0,az=0){
    xyz.push(x,y,z);rgba.push(...colour,alpha);strand.push(tip,az);
  }
  const edge=[.42,.96,1],body=[.095,.45,.54],veil=[.27,.57,.73],
        pearl=[.79,1,.98],lilac=[.54,.52,.94];
  function join(n){
    const b=xyz.length/3-n,a=b-n;
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      tri.push(a+i,b+i,a+j,b+i,b+j,a+j);
    }
  }
  function ribbon(){
    const i=xyz.length/3-4;
    tri.push(i,i+1,i+3,i,i+3,i+2);
  }
  // The exumbrella, inner bell, scalloped lips and folded gauze underneath.
  function bell(t,a){
    const R=.5*sin(PI*t/2)*(1+.022*cos(12*a)*t*t);
    const fold=(.021*cos(12*a)+.009*cos(24*a))*pow(t,4);
    return [R*cos(a),.33*cos(t*PI/2)-fold,R*sin(a)];
  }
  const N=72;
  for(let j=0;j<=16;j++){
    for(let i=0;i<N;i++){
      const a=tau*i/N, t=j/16, [x,y,z]=bell(t,a);
      const grazing=1-Math.abs(sin(a))*t;
      const alpha=.045+.15*grazing*grazing+.05*pow(max(0,cos(12*a)),8);
      add(x,y,z,j<3?edge:body,j===16?.57:alpha);
    }
    if(j)join(N);
  }
  for(let j=1;j<=7;j++){
    for(let i=0;i<N;i++){
      const a=tau*i/N,[x,y,z]=bell(1,a);
      const s=1-j*.113;
      add(x*s,y*s-.019+j*j*.0039,z*s,j===1?pearl:veil,
        j===1?.43:j===2?.11:.042);
    }
    join(N);
  }
  // Twelve radial canals break into pairs over the lobes.
  for(let j=0;j<12;j++)for(let fork of [-1,1]){
    for(let i=0;i<=12;i++){
      let t=.074+i*.926/12;
      for(let s of [-1,1]){
        const a=j*tau/12+.03*sin(5*t+j)+fork*.158*ease((t-.41)/.59)+s*.011/max(.2,t);
        const [x,y,z]=bell(t,a);
        add(x,y+.003,z,edge,.14+.14*t);
      }
      if(i)ribbon();
    }
  }
  // A moon jelly's four horseshoe-shaped organs show through the mantle.
  for(let j=0;j<4;j++){
    const a=j*PI*.5;
    for(let i=0;i<=16;i++){
      const d=(i/16-.5)*PI*1.67;
      for(let s of [-1,1]){
        const r=.091+s*.017;
        const x=.133+r*cos(d),z=r*sin(d);
        add(x*cos(a)-z*sin(a),.203+.042*cos(d),x*sin(a)+z*cos(a),j%2?pearl:lilac,.34);
      }
      if(i)ribbon();
    }
  }
  // Frilled oral arms hang from the central manubrium. Fine fishing
  // strands carry small luminous bulbs along the periphery.
  for(let j=0;j<27;j++){
    const central=j<5, a=j*2.39996, steps=central?33:23;
    const length=central?.99+.30*sin(j+1):.72+1.06*(.5+.5*sin(25.63*j));
    for(let i=0;i<=steps;i++){
      const f=i/steps,depth=f*length;
      const rad=central?.088+.105*f+.034*sin(16*f+a):.46-.20*ease(f)+.038*sin(a+7*f);
      const y=(central?.14:0)-depth;
      const theta=a+(central?f*4.8:.12*sin(f*6+j));
      const w=(central?.037+.021*sin(f*43+a):.006+.0034*cos(f*10+j))*(1-.72*f);
      const twist=central?cos(f*24+j):0;
      const alpha=central?.28+.12*cos(f*21+j):.38;
      for(let s of [-1,1]){
        add(rad*cos(theta)+s*w*cos(twist),y+s*w*sin(31*f+j)*.4,rad*sin(theta)+s*w*sin(twist),
          central?(s===1?pearl:veil):edge,alpha*(1-.85*f*f),depth,a);
      }
      if(i)ribbon();
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
  geometry.setAttribute('tendril',new T.Float32BufferAttribute(strand,2));
  geometry.setAttribute('oar',new T.InstancedBufferAttribute(new Float32Array([0,2.4,3.92,1.06,5.2]),1));
  geometry.setIndex(tri);
  const timeU={value:0},charge={value:0},aura={value:new T.Color('#a9dfff')};
  const m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
    transparent:true,blending:T.AdditiveBlending,opacity:.75,depthWrite:false,toneMapped:false});
  m.forceSinglePass=true;
  m.customProgramCacheKey=()=> 'moon-jellies-1';
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{moonTime:timeU,moonCharge:charge,moonAura:aura});
    s.vertexShader=`
      attribute vec2 tendril;
      attribute float oar;
      uniform vec3 moonAura;
      uniform float moonTime,moonCharge;
    `+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float f=tendril.x;
      float phase=moonTime*2.35+oar;
      float contraction=pow(.5+.5*cos(phase-f*1.6),2.);
      float rim=1.-smoothstep(0.,.32,abs(position.y));
      transformed.xz*=1.-(.09+.16*rim)*contraction;
      transformed.y+=contraction*(.078*position.y-.035*rim);
      float sway=moonTime*1.86+oar-f*5.24;
      transformed.x+=f*(.096*sin(sway)+.037*sin(tendril.y+sway*1.25));
      transformed.z+=f*(.065*cos(sway*.87)+.047*sin(sway+tendril.y));
      transformed.y+=.032*f*sin(phase-2.2*f);
      vColor.rgb=mix(vColor.rgb,moonAura,.22*moonCharge);
      vColor.a*=.84+.19*contraction+.18*moonCharge;
    `);
  };
  const bloom=new T.InstancedMesh(geometry,m,5);
  bloom.name='Tide guides';bloom.instanceMatrix.setUsage(T.DynamicDrawUsage);
  bloom.frustumCulled=false;bloom.renderOrder=4;bloom.visible=false;scene.add(bloom);
  // Projected rest positions, chosen to avoid each creature's eyes.
  const berths=[
    [[587,374],[225,540],[672,507],[541,247],[369,540]],
    [[271,390],[724,339],[345,545],[680,475],[507,487]],
    [[692,401],[260,523],[735,527],[395,328],[561,451]],
    [[266,368],[746,422],[350,281],[657,305],[571,631]],
    [[459,433],[186,319],[543,541],[276,244],[350,521]]
  ][index]||[];
  const rig=new T.Object3D(),born=[null,null,null,null,null];
  function update(time,progress,pulse,c,hush,escape=0){
    const clock=hush?0:time;
    const count=max(0,min(5,Math.ceil(progress-.00001)));
    bloom.visible=count>0;
    bloom.count=count;
    for(let i=count;i<5;i++)born[i]=null;
    if(!count)return;
    timeU.value=clock;
    charge.value=hush?0:pulse;
    if(c)aura.value.set(c);
    for(let j=0;j<count;j++){
      if(born[j]===null)born[j]=clock-(progress>=j+.97?4:0);
      const age=hush?5:max(0,clock-born[j]);
      const phase=clock*2.35+[0,2.4,3.92,1.06,5.2][j];
      const wave=clock*.67+j*2.17;
      const s=ease(age/(4.06-.19*j)), falloff=ease(age/.83);
      const [X,Y]=berths[j];
      const release=ease(escape*(1.02+.088*j));
      const stream=index===4?339:index===0?439:512;
      const x=lerp(X+(1-s)*((j%2)?-61:67),stream+122*sin(j*3.8),release)
        +25*sin(wave)+8*cos(clock*.53+j*.4);
      const y=lerp(737+27*j,Y,s)+17*sin(.43*clock+j)+4.2*cos(phase+1)
        -release*(293+42*j);
      const z=435+21*j+36*cos(wave*.81)+release*183;
      const d=(1400-z)/1400;
      const diameter=[79,58,49,67,89][j]*d*(.63+.37*falloff)*(1+.36*release);
      rig.position.set((x-512)*d,(768-y)*d,z);
      rig.rotation.set(.36+.16*sin(.76*clock+j),.46*cos(wave)+j*.19,
        .18*sin(wave+.6)+.1*cos(phase*.49)+.17*(1-s)*(1-2*(j%2)));
      rig.scale.setScalar(max(.0001,diameter*ease(age/.38)));
      rig.updateMatrix();bloom.setMatrixAt(j,rig.matrix);
    }
    bloom.instanceMatrix.needsUpdate=true;
  }
  return update;
};

;
/* The Sleeper. Anatomical reference frame aligned with the cathedral.
   Positions on a spherical globe are solved by camera ray intersection.
   The margins of the two lids ride separate concentric shells, not a
   transform on the face. Projection coordinates are in the 1024x1536 plate. */
(function(){
'use strict';
const {sqrt,min,max,abs,exp,sin,cos,PI,pow,asin}=Math;
const unit=x=>max(0,min(1,x));
function ramp(a,b,x){const f=unit((x-a)/(b-a));return f*f*(3-2*f)}
function arc(samples,u){
 const n=samples.length-1,x=unit(u)*n,i=min(n-1,Math.floor(x)),v=x-i;
 const a=samples[max(0,i-1)],b=samples[i],c=samples[i+1],d=samples[min(n,i+2)];
 return b+.5*v*((c-a)+v*((2*a-5*b+4*c-d)+(3*b-3*c+d-a)*v));
}
const valley=x=>exp(-x*x);
const hi=[416,397,379,365,350,336,323,312,301,292,285,279,276,274,275,278,282,289,299,310,324];
const lo=[416,439,449,459,468,475,480,483,485,485,483,480,475,468,459,447,432,412,387,358,324];
const events=[[2.74,.26,.078,.68,1],[10.38,.19,.043,.44,.82],[11.65,.23,.083,.78,1],[22.48,.31,.105,.84,1],[31.76,.24,.06,.55,.94],[39.51,.25,.086,.68,1]];
function blink(t){
 let b=0,down=0,after=0,tear=0,L=t%51.73;
 for(const [at,shut,hold,reopen,amount] of events){
  const r=L-at;
  if(r<-.26||r>shut+hold+reopen+.71)continue;
  // Orbicular tension pre-empts the actual closure. The upper lid drops
  // quickly, presses into the lower lid and reopens with a small recoil.
  const d=ramp(0,shut,r),h=r-shut-hold;
  const release=unit(h/reopen),pull=1-pow(1-release,2.14)*(1+release*.82);
  b=amount*d*(1-pull);
  down=amount*ramp(-.079,shut+.013,r)*(1-ramp(-.012,reopen*.85,h));
  tear=amount*ramp(-.09,.128,h)*(1-ramp(.115,reopen+.29,h));
  after=ramp(-.24,.014,r)*(1-ramp(.20,reopen*.83+.22,h));
 }
 return {b,down,after,tear}
}
window.makeIris=function(T,scene,original){
 const tissue=new T.TextureLoader().load(ART[6]), pigment=new T.TextureLoader().load(ART[7]);
 for(let tx of [tissue,pigment])tx.colorSpace=T.SRGBColorSpace;
 function sheet(name,cols,rows,texture,transparent,order,additive=false){
    const geo=new T.PlaneGeometry(1,1,cols,rows),mat=new T.MeshBasicMaterial({
     map:texture,side:T.DoubleSide,vertexColors:true,transparent,depthWrite:!additive,toneMapped:false,
     blending:additive?T.AdditiveBlending:T.NormalBlending});
    mat.forceSinglePass=true;
    const obj=new T.Mesh(geo,mat);
    obj.frustumCulled=false;obj.renderOrder=order;obj.name=name;scene.add(obj);
    const a=geo.attributes;
    const c=new T.BufferAttribute(new Float32Array(a.position.count*4),4);
    geo.setAttribute('color',c);
    a.position.setUsage(T.DynamicDrawUsage);c.setUsage(T.DynamicDrawUsage);
    return {obj,cols,rows,p:a.position,uv:a.uv,c,finish(){a.position.needsUpdate=c.needsUpdate=true;if(texture&&name.indexOf("Iris •")!==0)a.uv.needsUpdate=true}}
 }
 const orbit=sheet('Deep pigment bowl',100,52,null,false,0);
 const gloss=sheet('Cornea • cathedral glint',76,56,original,true,1,true);
 const film=sheet('Cornea • limbal sheen',100,52,null,true,1,true);
 const wet=sheet('Tear film • caustics',48,24,null,true,2,true);
 const lids=[-1,1].map(side=>sheet(side===-1?'Upper eyelid • tarsal fold':'Lower eyelid • meniscus',106,side<0?43:29,tissue,true,side<0?3:2));
 const eyeX=326,eyeY=378, R=212,D=1400;
 const cx=(eyeX-512)*(1-R*R/(D*D)), cy=(768-eyeY)*(1-R*R/(D*D));
 // Tangent coordinate frame is tipped slightly with the animal's head.
 const view=new T.Vector3(-cx,-cy,D).normalize();
 const U=new T.Vector3(1,.18,0);U.addScaledVector(view,-U.dot(view)).normalize();
 const V=new T.Vector3().crossVectors(view,U).normalize();
 let dy=0,depth=0;
 function hit(x,y,r=R){
    const vx=(x-512)/D,vy=(768-y)/D,b=D+cx*vx+cy*vy,a=1+vx*vx+vy*vy;
    const s=sqrt(max(1,b*b-a*(D*D+cx*cx+cy*cy-r*r)));
    const dist=(b-s)/a;
    return D-dist;
 }
 function set(p,i,x,y,z){
    const depthScale=1-z/D;
    p.setXYZ(i,(x-512)*depthScale,(768-y)*depthScale+dy,z+depth);
 }
 const columns=new Map();
 function compute(n){
   const arr=[];
   for(let i=0;i<=n;i++){
     const u=i/n,x=134+382*u,top=arc(hi,u),bottom=arc(lo,u);
     const rim=sqrt(max(0,sin(u*PI))),h=bottom-top;
     const closed=top+h*(.70+.044*sin(u*5+.6)+.016*cos(u*9.1))+.95*rim*sin(u*31);
     arr.push({x,u,top,bottom,closed,h,rim,up:top,low:bottom})
   }
   columns.set(n,arr);return arr
 }
 for(let mesh of [orbit,...lids])if(!columns.has(mesh.cols))compute(mesh.cols);
 // Store actual globe normals so rotating the iris is independent of lid motion.
 let normals=[];
 for(let i=0;i<=orbit.cols;i++){
   const {x,top,bottom}=columns.get(orbit.cols)[i];
   for(let j=0;j<=orbit.rows;j++){
      const y=top+(bottom-top)*j/orbit.rows,z=hit(x,y),scale=(1-z/D);
      const N=new T.Vector3(((x-512)*scale-cx)/R,((768-y)*scale-cy)/R,z/R);
      normals.push({x,y,z,idx:i+j*(orbit.cols+1),a:N.dot(U),b:N.dot(V),c:N.dot(view),col:i})
   }
 }
 // Two stromal fans fold backwards around a real opening. These registries
 // follow the borders of the fibres in the pigment plate, in texels.
 const border=[
  [433,436,440,444,448,452,455,458,459,460,459,456,453,448,441,435,428,422,418,417,418,421,425,433,441,449,458,465,470,472,473,472,469,463,455,446,437,428,422,418,415,415,417,421,426,433,440,446,451,453,456,456,456,455,453,450,446,442,438,433,429],
  [433,436,440,445,451,456,462,467,470,473,475,475,474,471,468,463,458,454,452,452,453,457,463,472,481,492,501,507,512,515,515,514,511,506,498,488,479,469,461,455,451,450,450,452,456,461,465,468,471,472,472,470,468,465,460,455,450,443,438,433,429]
 ];
 const bands=[0,.002,.007,.014,.023,.036,.053,.081,.127,.185,.27,.36,.46,.565,.67,.792,.91,1];
 const plates=[1,-1].map((sign,j)=>{
   const M=sheet(sign>0?'Iris • dorsal frill':'Iris • ventral frill',272,bands.length-1,pigment,true,-1);
   M.obj.material.alphaTest=.002;
   const points=[];
   for(let i=0;i<=M.cols;i++){
     const angle=PI*(i/M.cols-.5),s=sin(angle),w=cos(angle),u=.5+.5*s;
     const ridge=w*(.15*sin(i*.45+sign*2.7)+.23*cos(i*1.123+sin(16*s)+sign*.67)+.39*sin(1.912*i+sign*2.1)+.22*cos(i*5.23+12*s));
     const crypt=sin(i*.27+.89*sin(s*14)+sign*1.55);
     const flake=sin(93.42*i+sign*27)*cos(i*39.2+sign*2.2);
     // Asymmetric cuttlefish aperture. The central recess opens first,
     // the lateral horns hold their shape even under full constriction.
     const middle=-.032+.081*valley((s+.482)/.32)+.078*valley((s-.594)/.232)
                    -.067*valley((s+.058)/.287)-.016*s+.006*sin(11*s+4)+.004*sin(18*s+.41);
     const inner=w*(.024+.083*valley((s+.083)/.6)+.027*valley((s-.47)/.38)+.024*valley((s+.7)/.21)
                    -.012*valley((s+.44)/.18)+.005*sin(13*s+2));
     const mucosa=sign*(.007*ridge+.0033*w*crypt+.0028*w*flake);
     const edge=arc(border[j],u),edgeX=70+805*u;
     for(let n=0;n<bands.length;n++){
       const f=bands[n],back=1-f,near=valley(f/.13),bump=valley((f-.033)/.026);
       const x0=s*(.505*back+.835*f)+w*back*.01*sin(s*7.7+f*3);
       const y0=middle*back+sign*w*f*.829+mucosa*near+.032*w*valley((s+.04)/.39)*back*(sign>0?.51:1.17)
           -.012*w*valley((s-.62)/.26)*back;
       const line=sign*inner*back*back;const threshold=back*back*w*(sign*(.092+.086*valley((s+.014)/.315))+.076*valley((s+.07)/.32)+.011);
       const xx=edgeX*back+(476+s*468)*f+2.48*w*sin(17*s+f*13+3*ridge)*near;
       const yy=(edge-sign*(2.75+ridge*1.4))*back+(476-sign*w*466)*f;
       const idx=i+n*(M.cols+1);
       M.uv.setXY(idx,xx/952,1-yy/952);
       const r=207.7+f*1.4+2.33*bump+near*(1.22*ridge+.37*crypt)-8.1*valley(f/.019)-4.1*valley(f/.13);
       const relief=.037+.963*ramp(.003,.027,f);
       const turn=.75*ridge+.36*crypt+.51*flake;
       const fibre=1+(.39*near+.149*back)*turn;
       const collar=(.25+turn*.44)*bump;
       const trough=valley((f-.061-.015*crypt)/.019);
       const glow=.25*valley((f-.13-.025*crypt)/.07);
       const lumin=relief*fibre*(1+collar+glow-.18*trough);
       points.push({idx,x0,y0,line,threshold,r,lumin,near,bump:collar,back,s,w});
     }
   }
   M.points=points;
   return M;
 });
 function irisLight(x,y,surface,k){
   const f=(x-134)*orbit.cols/382,n=max(0,min(orbit.cols-1,f|0));
   const cols=columns.get(orbit.cols),L=cols[n],H=cols[n+1],u=unit(f-n);
   const up=y-L.up-(H.up-L.up)*u,low=L.low+(H.low-L.low)*u-y;
   const lx=(L.rim+(H.rim-L.rim)*u);
   const aperture=ramp(-2,7,up)*ramp(-2,5,low);
   if(aperture===0)return 0;
   const diffuse=ramp(-7,75,up)*ramp(-3,38,low);
   const caustic=sin(.032*x+.021*y+k*.85+1.4*sin(.05*y+.021*x-.56*k));
   const caustic2=sin(.057*x-.031*y+1.79*sin(.034*y-.57*k));
   const causticGain=1+.13*caustic+.08*caustic2+.4*valley((caustic+.8*caustic2-1.65)/.235);
   const bounce=.75+.17*(x-180)/235+.43*(y-275)/190;
   return (.018+1.27*diffuse+.085*aperture)*bounce*(.08+.92*lx)*(.48+.52*surface)*causticGain;
 }
 function colourIris(t,ay,by,ax,bx,pulse,B,open){
   const C=columns.get(orbit.cols);
   for(let M of plates){
     const list=M.points;
     for(let j=0;j<list.length;j++){
       const {idx,x0,y0,line,threshold,r,lumin,bump,near,back,s}=list[j];
       const a=x0+.014*s*back*(open-1),b=y0+line*open+threshold*apparition;
       const c=sqrt(max(0,1-a*a-b*b)),tilt=ax*c-bx*b;
       const A=ay*a+by*tilt,E=ax*b+bx*c,F=ay*tilt-by*a;
       const radius=r-2.16*B.b;
       const X=cx+radius*(A*U.x+E*V.x+F*view.x);
       const Y=cy+radius*(A*U.y+E*V.y+F*view.y);
       const z=radius*(A*U.z+E*V.z+F*view.z),inv=D/(D-z);
       M.p.setXYZ(idx,X,Y+dy,z+depth);
       const x=512+X*inv,y=768-Y*inv,h=(x-134)*orbit.cols/382;
       if(h<0||h>=orbit.cols){M.c.setXYZW(idx,0,0,0,0);continue}
       const i=h|0,m=C[i],n=C[i+1],f=h-i;
       const cover=ramp(-.8,3,y-(m.top+(n.top-m.top)*f))*ramp(-.8,3,(m.bottom+(n.bottom-m.bottom)*f)-y);
       if(cover<.001){M.c.setXYZW(idx,0,0,0,0);continue}
       const val=irisLight(x,y,F,t)*lumin*(1+.18*pulse)*(1+apparition*(-.57+1.14*near));
       M.c.setXYZW(idx,val*(.66+.59*near+bump*.32)*(1-.26*apparition),val*(.96+.055*near),val*(1.0-.37*near+.23*apparition),cover)
     }
     M.finish();
   }
 }

 // A very narrow rolled rim between each lid and the clear cap. Highlights
 // break into small pools as the pressure subsides on reopening.
 const margins=[-1,1].map(sign=>{
   const M=sheet(sign<0?'Inner lip • veil':'Meniscus • refluent water',288,7,null,true,5,true);
   M.wells=[];
   for(let i=0;i<=M.cols;i++){
     const u=i/M.cols;
     const variation=.7+.19*sin(39*u+3*cos(7*u))+.21*cos(130*u+1.35*sin(49*u))+.16*sin(279*u)+.115*cos(565*u);
     const salt=.46*valley((u-.733)/.005)+.57*valley((u-.712)/.008)+.68*valley((u-.347)/.009)+.63*valley((u-.462)/.0037)
             +.51*valley((u-.832)/.012)+.26*valley((u-.937)/.014)+.51*valley((u-.58)/.008);
     M.wells.push({u,variation,salt});
   }
   return M;
 });
 function water(t,B,wakeAge){
   const tension=B.tear+.96*ramp(.56,1.35,wakeAge)*(1-ramp(1.36,2.7,wakeAge));
   const data=columns.get(lids[0].cols);
   for(let j=0;j<margins.length;j++){
     const M=margins[j],sign=j?1:-1;
     for(let i=0;i<=M.cols;i++){
       const {u,variation,salt}=M.wells[i];
       const c=u*lids[0].cols,k=min(lids[0].cols-1,c|0),f=c-k;
       const A=data[k],H=data[k+1],up=A.up+(H.up-A.up)*f,low=A.low+(H.low-A.low)*f;
       const x=A.x+(H.x-A.x)*f,y=j?low:up,dist=low-up,open=ramp(.18,44,dist);
       const luster=valley((u-.724-.034*sin(.77*t))/.134)+.42*valley((u-.34+.015*sin(1.1*t))/.16);
       const band=sqrt(max(0,sin(PI*u)));
       const reflect=(.074+.24*luster+.54*salt)*max(.012,variation-.27+.13*sin(58*u+t*1.45));
       const shine=(j?1:.52)*band*(.42+.58*open)*reflect*(.72+1.47*tension);
       const crest=2.16+.76*variation+.62*cos(u*18)+tension*(.83+.76*sin(7.8*u));
       for(let n=0;n<=M.rows;n++){
         const idx=i+n*(M.cols+1),g=n/M.rows;
         const d=g*9-3.58,yy=y+sign*(d+.36*cos(u*29.4)+.18*sin(125*u));
         set(M.p,idx,x,yy,hit(x,yy,R+(j?13.8:17.8)));
         const pool=valley((d+1.12+.43*variation)/(1.24+tension*.54))*(.18+.78*open);
         const gel=valley((d-crest*.89)/.91)*(.38+.3*open+.65*salt);
         const mirage=valley((d+1.2)/.64)*salt*3.1*open;
         M.c.setXYZW(idx,.44,.711,.85,min(.74,shine*(pool+gel+mirage)));
       }
     }
     M.finish();
   }
 }

 // The spire, nave and shafts of light are mirrored by a second, shallow
 // corneal surface. Fresnel falloff and eyelid occlusion confine the image.
 const reflection=sheet('Cornea • reflected nave',60,32,original,true,1,true);
 function nave(t,focus,tilt,B){
   const L=reflection,C=columns.get(orbit.cols);
   const swell=2.1*sin(t*.78),squall=.58*B.tear;
   for(let j=0;j<=L.rows;j++){
     const v=j/L.rows,dy1=v-.5;
     for(let i=0;i<=L.cols;i++){
       const u=i/L.cols,dx=u-.5,idx=i+j*(L.cols+1);
       const x=328+235*dx+8*dy1+29*focus+swell+6.5*dx*dy1;
       const y=377+138*dy1-26*dx+45*dx*dx-14*tilt+2*cos(t*.76)+B.tear*2.3;
       const z=hit(x,y,R+3.2);
       set(L.p,idx,x,y,z);
       const m=(x-134)*orbit.cols/382,k=m|0,h=m-k;
       const top=C[k].up*(1-h)+C[k+1].up*h,low=C[k].low*(1-h)+C[k+1].low*h;
       const aperture=ramp(5,41,y-top)*ramp(1,29,low-y);
       const s=1+.67*(dx*dx+dy1*dy1);
       const tx=757-425*dx*s+64*dy1+4*sin(t*.46+6*dy1);
       const ty=213+390*dy1*s+72*dx*dx+15*dx+(1+14*squall)*sin(19*u-4*t+21*v);
       L.uv.setXY(idx,unit(tx/1024),1-unit(ty/1536));
       const rim=ramp(0,.32,u)*ramp(1,.72,u)*ramp(0,.21,v)*ramp(1,.46,v);
       const strength=(1-.94*apparition)*aperture*rim*(.258+.047*sin(.78*t)+squall*.22);
       L.c.setXYZW(idx,.58,.82,1.06,strength);
     }
   }
   L.finish();
 }

 // A few grains caught in mucus break free as the folds part. The points
 // travel towards the lens and disperse with quadratic water drag.
 const grains=(()=>{
   const N=92,directions=[],pieces=[],faces=[];
   const G=new T.BufferGeometry(),positions=new T.BufferAttribute(new Float32Array(N*9*3),3);
   const shades=new T.BufferAttribute(new Float32Array(N*9*4),4);
   positions.setUsage(T.DynamicDrawUsage);shades.setUsage(T.DynamicDrawUsage);
   let seed=96531;
   const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
   for(let j=0;j<8;j++)directions.push([cos(j*PI*.25),sin(j*PI*.25)]);
   for(let i=0;i<N;i++){
     const n=i*9,fog=random(),closeness=random();
     const u=.07+.86*random(),x=134+382*u;
     const c=columns.get(orbit.cols)[Math.round(u*orbit.cols)];
     pieces.push({x,y:c.closed+5*(random()-.5),z:hit(x,c.closed,R+26)+closeness*125,
       vx:13*(random()-.57),vy:random()*14-4,burst:random(),phase:random()*6.28,
       rad:.53+1.64*fog*fog,opacity:.21+.46*random(),delay:random()*.59,warm:random()<.35});
     for(let j=0;j<8;j++)faces.push(n,n+j+1,n+(j+1)%8+1);
   }
   G.setAttribute('position',positions);G.setAttribute('color',shades);G.setIndex(faces);
   const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending});
   mat.forceSinglePass=true;
   const dust=new T.Mesh(G,mat);dust.frustumCulled=false;dust.renderOrder=6;dust.name='Silt • displaced by the eyelid';
   scene.add(dust);
   let released=-1000,oldTear=0;
   return (t,B,wake,still)=>{
     if(B.tear>.24&&oldTear<=.24)released=t;
     oldTear=B.tear;
     const a=min(t-released,wake-.13);
     dust.visible=!still&&a>=0&&a<3.15;
     if(!dust.visible)return;
     for(let i=0;i<N;i++){
       const p=pieces[i],n=i*9,age=max(0,a-p.delay);
       const ease=1-exp(-age*2.5);
       const lift=p.burst*ease;
       const x=p.x+age*p.vx+sin(2.7*age+p.phase)*4+lift*(p.x-326)*.088;
       const y=p.y+age*p.vy-41*lift+sin(3.4*age+p.phase)*4;
       const z=p.z+ease*65+lift*174;
       const size=p.rad*(.67+.59*ease+.93*lift*lift);
       const alpha=p.opacity*ramp(0,.28,age)*(1-ramp(.55,2.55,age))*(.8+.18*cos(age*4.7+p.phase))*(1-.61*lift);
       set(positions,n,x,y,z);shades.setXYZW(n,p.warm?1:.37,p.warm?.74:.73,p.warm?.47:1,alpha);
       for(let j=0;j<8;j++){
         const m=n+j+1;
         set(positions,m,x+size*directions[j][0],y+size*directions[j][1],z);
         shades.setXYZW(m,p.warm?1:.37,p.warm?.74:.73,p.warm?.47:1,0);
       }
     }
     positions.needsUpdate=shades.needsUpdate=true;
   }
 })();


// Light from the drowned nave sits between the pigment bowl and the iris.
// The chamber has a recessed aisle, raised side walls and converging steps.
const chamberMap=new T.TextureLoader().load(ART[8]);chamberMap.colorSpace=T.SRGBColorSpace;
const hall=sheet('Nave behind the iris',70,40,chamberMap,true,-4);
hall.obj.material.depthWrite=false;
let apparition=0;
const limbs=[];
function strand(name,pts,rad,sides=8,black=.002){
 const o=sheet(name,sides,pts.length-1,null,true,-3);
 o.obj.material.depthWrite=true;
 limbs.push({o,pts,rad,black});
}
const tw=n=>sin(73.3*n+.25)*.5+.5;
// Head, folded cowl, robe, sleeves, hands and dragging filaments.
strand('The cantor',[[0,45,0],[0,44,1],[0,41,1],[0,37,2],[0,34,1],[0,32,1],[0,30,0],[0,28,0],[0,25,0],[0,22,0],[1,17,0],[1,7,0],[0,0,0],[-2,-9,-1],[-4,-20,-2],[-3,-34,-3],[0,-46,-3]], [.3,3.5,5.4,5.1,4.5,3.4,3.1,6.4,10.1,10,8.2,6.9,7.5,9,9.4,7.5,2],14);
for(const d of [-1,1]){
 const b=d>0?3:0;
 strand('Sleeve',[[7*d,24,0],[10*d,22,1],[13*d,17,1],[17*d,12+b,1],[22*d,8+b,2],[24*d,8+b,4],[27*d,6+b,5],[30*d,3+b,6],[32*d,1+b,6]], [4.5,4.3,3.7,2.65,2.5,2.15,1.15,1.65,.87]);
 for(let j=0;j<4;j++)strand('Fingers',[[30*d,j*.62+1+b,6],[d*(31.7+j*.91),-1.6+j*.5+b,6],[d*(32+j*.91),-3.2+j*.25+b,7]],[.43,.36,.11],4);
}
for(let j=0;j<36;j++){
 const a=j*2.399,r=3.2+tw(j)*4.5;
 let x=sin(a)*r,y=cos(a)*3;
 if(j<16)strand('Hair',[[x*.56,39,y],[x,36,y],[x*1.41,29,y-2],[x*1.95,17-tw(j)*11,y-3],[x*2.3,5-tw(j)*18,y-3]],[.75,.72,.61,.4,.03],5);
 else strand('Frayed habit',[[x*.77,7,y],[x,-7,y],[x*1.5,-23,y],[x*2.03,-42-tw(j)*26,y],[x*2.13,-54-tw(j)*36,y]],[1.3,2.37,1.65,.55,.02],5);
}
const halo=sheet('Reliquary',76,4,null,true,-3);
halo.obj.material.depthWrite=false;
function visit(t,elapsed,b,amount,level=0){
 halo.obj.visible=amount>.001;
 const visible=amount>.001;hall.obj.visible=visible;
 for(const z of limbs)z.o.obj.visible=visible;
 if(!visible)return;
 const edge=j=>{const o=plates[j].p,i=plates[j].cols>>1,f=D/(D-o.getZ(i)+depth);return [512+o.getX(i)*f,768-(o.getY(i)-dy)*f]};
 const a=edge(0),c=edge(1),x0=(a[0]+c[0])*.5,y0=(a[1]+c[1])*.5;
 const u0=x0+(324-x0)*.46,v0=y0-2;
 const approach=ramp(.52,3.43,elapsed),pull=1+.087*approach;
 const drift=sin(t*.89)*1.9;
 for(let j=0;j<=hall.rows;j++)for(let i=0;i<=hall.cols;i++){
   const u=i/hall.cols,v=j/hall.rows,dx=(u-.5)*2,dv=(v-.5)*2,h=i+j*(hall.cols+1);
   const wall=unit(max(abs(dx),abs(dv))-.15);
   const x=u0+dx*151*pull+wall*drift,y=v0+dv*79*pull-dx*6.3;
   const z=hit(x,y)-26.4+4.1*wall;
   set(hall.p,h,x,y,z);
   hall.uv.setXY(h,u,1-v);
   const lit=(.82+.15*sin(1.26*t+dx*3.8)+.13*sin(21*dx+3*dv+2.11*t))*ramp(-.95,-.3,dv)*ramp(1,.64,dv);
   const m=amount*unit(1-b)*ramp(1,.72,abs(dx))*ramp(1,.79,abs(dv));
   hall.c.setXYZW(h,lit*.88,lit*.89,lit*1.02,.96*m)
 }
 hall.finish();
 const sc=.22+.605*approach+min(3,max(0,level-1))*.047*(1-.36*approach),turn=.34*sin(elapsed*1.53)-.35,dr=sin(turn),dc=cos(turn);
 const xo=u0+drift+1.2*cos(elapsed*2.3),yo=v0-8+3*approach;
 for(let i=0;i<=halo.cols;i++)for(let j=0;j<=4;j++){
  const a=i/halo.cols*2*PI;
  const idx=i+j*(halo.cols+1),r=(15.7+(j-2)*.72+.35*sin(5*a+t)) *sc;
  const X=xo+cos(a)*r*(.9+.1*dc)-2*sc*dr,Y=yo+38*sc+sin(a)*r;
  set(halo.p,idx,X,Y,hit(X,Y)-24);
  const v=.44+.33*sin(a*7+t)+.21*cos(a*22);
  const l=(j===2?1:j===0||j===4?0:.22)*v;
  halo.c.setXYZW(idx,.85,.48,.141,l*amount*approach)
 }
 halo.finish();
 for(const {o,pts,rad,black} of limbs){
  for(let j=0;j<pts.length;j++){
   const [a,h,z]=pts[j],f=unit((-h+6)/70);
   const bend=sin(3.4*f-1.69*t+z*.38)*(f*8)+3.8*f*f;
   const spread=abs(a)>11?Math.sign(a)*(abs(a)-11)*(.56*approach-.29):0;
   for(let i=0;i<=o.cols;i++){
    const phi=2*PI*i/o.cols,idx=j*(o.cols+1)+i;
    const rad1=rad[j]*(1+.089*sin(5*phi+f*2.5));
    const x=a+rad1*sin(phi)+bend+spread,d=z+rad1*cos(phi);
    const X=xo+(x*dc+d*dr)*sc,Y=yo+sc*(h+.052*x*sin(t*.83)+sin(5*phi)*f+abs(spread)*.71+unit((abs(a)-11)/22)*(a<0?15:8)*sin(1.96*elapsed+a*.06));
    const Z=hit(X,Y)-19.35+.19*(d*dc-x*dr);
    set(o.p,idx,X,Y,Z);
    const rim=valley((sin(phi+turn)-.995)/.18)+.4*valley((sin(phi+turn)+.985)/.13);
    const l=black+(.0027+.007*rim)*(1.2-.8*approach);
    o.c.setXYZW(idx,l*.55,l*1.12,l*1.27,amount*(1-b))
   }
  }
  o.finish();
 }
}

 let waking=false,start=-1,from=-1,last=-1,gx=0,gy=0;
 function update(t,q,pulse,tracking,active,still,look,ring,blinkAge=Infinity){
   if(from<0)from=t;
   const dt=last<0?0:min(.14,max(0,t-last));last=t;
   const resting=active&&q<.0001;
   if(resting){waking=true;start=-1}
   let wake=1;
   if(waking&&active){
     if(resting)wake=0;
     else{
       if(start<0)start=t;
       const age=t-start;
       wake=.17*ramp(.04,.46,age)+.85*ramp(.29,1.49,age)-.02*ramp(1.48,1.82,age);
       if(age>1.84)waking=false
     }
   }
   if(!active||still){waking=false;wake=resting?0:1;start=-1}
   let B=blink(active&&start>=0?max(0,t-start-1.75):max(0,t-from));
   if(Number.isFinite(blinkAge))B=blink(2.74+max(0,blinkAge));
   if(still||resting||waking)B={b:0,down:0,after:0,tear:0};
   if((look==='escape'||window.flourish)&&!still){
     // A sustained flinch driven by both articulated eyelids.
     const pain=unit((window.torment||window.flourish||0)*1.35);
     B={b:max(B.b,pain),down:max(B.down,pain),after:B.after,tear:max(B.tear,pain*.74)};
   }
   const wakeAge=start<0?1e3:t-start;
   const age=Number.isFinite(blinkAge)?blinkAge:active&&q>1.001&&q<4.99&&look!=='escape'&&ring>0&&ring<3.3?ring*1.4:Infinity;
   apparition=still?Number.isFinite(blinkAge)?1:0:ramp(.46,1.87,age)*(1-ramp(3.54,4.51,age));
   if(resting)apparition=0;
   const tr=tracking||{x:0,y:0};
   const breath=sin(t*.92);
   dy=3.45*breath;depth=11.8*breath;
   // Damp approach to the specimen. Brief globe withdrawal during a blink.
   const damp=still?1:1-exp(-dt*12);
   const fix=still?0:(.025*sin(t*.47)+.046*ramp(.32,.52,sin(t*.66))-.018)*(1-.77*apparition);
   gx+=(unit((tr.x||0)*.5+.5)*.264-.132+fix-gx)*damp;
   gy+=(-.086*(tr.y||0)+.013*cos(t*1.28)+.054*B.b-gy)*damp;
   const wakeLook=1-ramp(.89,1.23,wakeAge);
   const yaw=gx-.016+.079*wakeLook,pitch=gy-.017-.09*wakeLook+.033*apparition;
   const ay=cos(yaw),by=sin(yaw),ax=cos(pitch),bx=sin(pitch);
   const breathing=still?0:.015*(.7+.45*breath+sin(.51*t));

   for(const arr of columns.values()){
     for(const m of arr){
       const {u,h,rim,top,bottom,closed}=m;
       const seal=closed+rim*(1.06*sin(1.82*t)-3.4*B.after+1.4*cos(u*18))
           -4*valley((u-.105)/.1)+4*valley((u-.94)/.075);
       const corner=(u-.53)*.131;
       const A=unit(B.b+corner*B.b*(1-B.b)*3.7);
       const L=unit(B.down+corner*B.down*(1-B.down)*2.1);
       const upperWake=unit(wake-(.39-.7*u)*wake*(1-wake));
       m.up=(seal+2*rim)*(1-upperWake*(1-A))+(top+h*(.097+breathing-.16*gy+.021*pulse+.025*B.after+.012*sin(u*10.3)+.01*cos(u*4.1)-.008*cos(u*24)))*upperWake*(1-A);
       m.low=(seal-1.25*rim)*(1-wake*(1-L))+(bottom-h*(.046+.012*B.after+gy*.077+.006*sin(u*18+2.4)))*wake*(1-L);
       // Rounded tissue at the two corners continues to press on the globe.
       const flare=ramp(0,.127,u)*ramp(1,.894,u);
       const cornerGap=h*(1-flare)*.295*wake;
       m.up-=5*rim*apparition*(1-A);m.low+=4*rim*apparition*(1-L);m.up+=cornerGap*(1-A)+h*(.036*sin(7*u+.3)+.037*valley((u-.21)/.113)-.03*valley((u-.67)/.094))*(1-A)*wake;
       m.low-=cornerGap*(1-L)+h*(.019*sin(11*u+.35)+.027*valley((u-.771)/.159))*(1-L)*wake;
       if(m.up>m.low+3*rim)m.up=m.low+3*rim;

     }
   }
   // Resting eye. The opaque folded skin hides the optical layers.
   // Keep the bowl visible at the corners and skip the occluded geometry.
   const optical=!resting;
   film.obj.visible=reflection.obj.visible=wet.obj.visible=gloss.obj.visible=optical;
   plates[0].obj.visible=plates[1].obj.visible=optical;
   const O=orbit,org=columns.get(O.cols);
   const tension=still?0:(.46*(1-ramp(.89,1.82,wakeAge))+.36*B.tear-.25*pulse+.07*sin(t*1.31)-.25*ramp(.1,.77,abs(tr.x)+abs(tr.y)));
   const dilate=.862+tension*(1-.88*apparition);
   if(optical)colourIris(t,ay,by,ax,bx,pulse,B,dilate);visit(t,age,B.b,apparition,active?q:0);
   for(let i=0;i<normals.length;i++){
      const {x,y,z,idx,a,b,c,col}=normals[i];
      const Y=org[col],a1=ay*a-by*c,b1=ax*b-bx*(ay*c+by*a);
      set(O.p,idx,x,y,z-29-1.64*B.b);
      if(!optical){O.c.setXYZW(idx,.0002,.0004,.0007,1);continue}
      const glint=valley((a1+.145)/.197)*valley((b1+.149)/.087);
      const inside=valley((b1+.069)/.184)*valley((a1+.08)/.398);
      O.c.setXYZW(idx,.00026+glint*.0014,.00043+inside*.00041+glint*.003,.001+inside*.0012+glint*.0039,1);
      // A thin layer of water on the convex surface. Its highlights stay
      // on the lit side while the pupil rotates underneath it.
      set(film.p,idx,x,y,hit(x,y,R+2.3));
      const glancing=(1-c)*(1-c), lower=Y.low-y, upper=y-Y.up;
      const penumbra=ramp(-2,31,upper)*ramp(-2,15,lower);
      const wetline=valley((lower-5.4)*.243)*ramp(6,50,upper);
      const blue=valley((x-401+4*sin(t*.7))/101)*valley((y-357)/54);
      const fleck=valley((x-442+1.9*sin(.7*t))/17)*valley((y-356)/6);
      const fine=(.43+.37*sin(x*.196+1.5*sin(x*.089+t*.43))+.23*cos(.56*x+.7*sin(t)));
      const glaucous=valley((a+.13)/.45)*valley((b-.003+.072*sin(a*7+.23*t)+.11*a)/.06);
      const channel=valley((a+.12)/.61)*valley((b-.16*a+.15-.012*sin(t*.82+5*a))/.16);
      const silvery=valley((a+.02)/.37)*valley((b+.047+.043*sin(a*5+.48*t)+.14*a)/.085);
      const reflected=(.022+.18*glancing+.085*blue+.033*fine*blue+.13*fleck+.052*glaucous+.018*channel+.027*silvery)*penumbra+.12*wetline*fine*Y.rim;
      film.c.setXYZW(idx,.17,.45,.61,max(0,reflected))
   }
   O.finish();if(optical)film.finish();
   // Shallow transparent outer lens. A real rose-window sample and a
   // pair of much smaller secondary highlights slide across it at a lower
   // speed than the pigment. Upper lid shadows cut off the reflection.
   if(optical)for(let layer of [gloss,wet]){
     const rose=layer===gloss;
     const dx=gx*26+2.9*sin(.58*t)+1.9*B.tear, offset=gy*14+1.8*cos(t*.63)-2.7*B.tear;
     for(let j=0;j<=layer.rows;j++){
       const f=j/layer.rows;
       for(let i=0;i<=layer.cols;i++){
         const u=i/layer.cols,ind=i+j*(layer.cols+1);
         const xx=rose?317+171*u:275+85*u,yy=rose?266+120*f:309+74*f;
         const x=xx+dx+(rose?.047*(yy-323):0),y=yy-offset+.0009*(xx-380)**2+.44*sin(xx*.16+t)+.44*sin(yy*.26+t*1.7);

         const z=hit(x,y,R+3.4);
         set(layer.p,ind,x,y,z);
         const Y=org[Math.max(0,Math.min(orbit.cols,Math.round((x-134)*orbit.cols/382)))];
         const occlusion=ramp(1,29,y-Y.up)*ramp(0,12,Y.low-y);
         if(rose){
           const mask=valley((xx-409)/42)*valley((yy-324)/32);
           layer.uv.setXY(ind,xx/1024,1-yy/1536);
           layer.c.setXYZW(ind,.9,1,1.06,min(.87,(1-.71*apparition)*.88*mask*occlusion*(.9+.075*sin(1.18*t))))
         }else{
           const ax=(xx-312),ay=yy-347;
           let reflect=1.36*valley((ax+.8*ay)/3.1)*valley(ay/1.59)+.54*valley((ax-6)/1.75)*valley((ay+11)/2.8)
             +.47*valley((ax-3)/1.08)*valley((ay-5)/1.34)+.32*valley((ax+8)/1.24)*valley((ay-5)/1.15)
             +.08*valley((ax+.56*ay)/8)*valley(ay/3.65)
             +.095*valley(ax/19)*valley(ay/14);
           layer.c.setXYZW(ind,.55,.82,1,reflect*occlusion)
         }
       }
     }
     layer.finish()
   }
   for(let s=0;s<2;s++){
     const U=s===0,L=lids[s],dir=U?-1:1;
     const data=columns.get(L.cols);
     for(let i=0;i<=L.cols;i++){
        const {x,u,rim,up,low,top,bottom,closed}=data[i];
        const seam=U?up:low;
        const anchor=(U?top:bottom)+dir*(U?68:57)*(.41+.59*rim);
        const len=abs(anchor-seam),slack=unit((len-(U?40:31))/(U?150:78));
        const freshness=unit((low-up)/70),diffuse=.58+.3*u+.08*sin(8*u);
        const theta0=asin(max(-.995,min(.995,(seam-378)/R)));
        const theta1=asin(max(-.995,min(.995,(anchor-378)/R)));
        const lidSine=sin(7*u),deepFold=7*sin(6*u)+3*sin(15*u);
        const hoodCenter=5*sin(7*u+2),hoodSpan=14+16*(1-freshness);
        const cap=valley((u-.634)/.25),ringCosine=cos(u*12);
        const lineWeight=(.36+.42*rim+.22*sin(17*u))*(.81+.39*sin(98*u+2*sin(53*u)))*freshness;
        const rimWidth=6.35+.92*sin(33*u),lacrima=6.75+2.1*sin(28*u)+.8*sin(68*u);
        const catchLight=25+4.8*sin(14*u)+1.2*sin(66*u);
        const overhang=14*u+.8*sin(u*22),micro=3.7*cos(9*u);
        const spec=(.45+.35*cos(159*u+1.4*sin(72*u)));
        const slick=.56+.41*sin(u*9.3);
        const warp=1.64+.38*sin(21*u),twist=.24+.11*sin(u*22),wave=5.4*u;
        const glow=valley((u-.63+.028*cos(.73*t))/.27);
        const span=abs(anchor-(U?top:bottom))-.1;
        const opacity=ramp(0,.026,u)*ramp(1,.974,u);
        for(let j=0;j<=L.rows;j++){
           const f=j/L.rows,idx=i+j*(L.cols+1);
           const a=theta0+(theta1-theta0)*f;
           const y=378+R*sin(a)+rim*(.48*sin(47*u+2*f)+.29*sin(138*u))*freshness;
           const width=abs(y-seam);
           const foldDist=width+(1-slack)*(U?8:4);
           const root=hit(x,y,R+(U?9:7));
           const wrinkle=(U?.86:.64)*(1-.6*slack)*rim;
           const curve=sin(.084*foldDist+2.2*u)*3.5+1.25*sin(.24*foldDist+overhang);
           const lip=valley((width-rimWidth)/4.3);
           const crease=valley((width-(U?16.5:13)-4*lidSine+1.3*cos(13*u+f*3.9))/(U?3.6:2.86));
           const z=max(24,root)+lip*2.55+wrinkle*curve-crease*1.25+(U?4:0);
           set(L.p,idx,x,y,z);
           // The skin gathers beneath the brow. A smaller amount turns
           // around the rim as the folded lid unfurls over the cornea.
           const fu=.037+.917*u+.009*sin(f*4.9+u*9);
           const apparent=(width+f*(1-slack)*(U?46:17));
           const fv=(U?.684:.685)+dir*apparent/(U?340:348)+.095*(u-.5)+.024*sin(8*u+f*2.8);
           L.uv.setXY(idx,fu,1-fv);
           const light=(U?.27:.52)+.18*sin(u*PI)+.1*cos(.033*y+u*.5);
           const contact=.062+.938*ramp(.08,7.8,width);
           const soft=1-(U?.59:.46)*crease+.48*lip+.05*curve;
           const rimlight=(U?.58:.99)*valley((width-(U?4:3.4))/1.35)*lineWeight;
           const mainCrease=valley((width-22-deepFold)/(U?3.9:3.1));
           const creaseLight=valley((width-27-deepFold)/(U?3.2:3.7));
           const stipple=(1-.42*mainCrease+.21*creaseLight+.07*sin(20*u+4*f)+.035*cos(50*u-7*f));
           const hood=U?1-.53*valley((y-top+2+hoodCenter)/hoodSpan):1;
           const softSeam=valley((width-28+5*ringCosine)/(4+4*slack));
           const strain=(1-freshness)*rim;
           const pinch=U?1:1-.8*strain*valley((width-2.1)/11);
           const scatter=(.91+.16*cos(u*14+2*f+.51*t)+.07*sin(54*u-7*f+.37*t));
           const wrinkleLit=1+twist*sin((width-2)*.23+micro+.95*sin(26*u+width*.05))*valley((width-32)/(22+slack*6));
           const lightPool=U?.56*glow*valley((y-347)/52):.26*valley((u-.64)/.23);
           const brightness=(1-.25*apparition)*light*(.46+.66*rim)*diffuse*soft*contact*stipple*hood*pinch*(scatter+lightPool+.065*curve-.16*softSeam+.07*slack)*wrinkleLit;
           const edgeWet=spec+.25*sin(314*u+1.2*f+.48*t);
           const gleam=valley((width-lacrima)/1.89)*edgeWet*(.064+.24*strain)*slick;
           const wetLid=valley((width-catchLight)/warp)*cap*edgeWet*.19;
           const dew=max(0,gleam+wetLid);
           // Feather only past the socket. Interior lid tissue must remain opaque
           // even as the shadow boundary passes over the iris.
           const outside=U?top-y:y-bottom;
           const alpha=(1-ramp(3,span,outside))*opacity;
           L.c.setXYZW(idx,brightness*.91+rimlight*.69+dew*.47,brightness*.98+rimlight+dew*.9,brightness*1.03+rimlight*1.25+dew*1.64,alpha);
        }
     }
     L.finish()
   }
   water(t,B,wakeAge);if(optical)nave(t,gx,gy,B);grains(t,B,wakeAge,still||resting);
 };
 update.ready=()=>!!(pigment.image&&tissue.image&&chamberMap.image);
 return update
};
})();

;
/* The Mourning Veil. The cathedral has its own material and geometry.
   Each contour below is measured on the original creature plate, in
   plate pixels. The fin roots drive two articulated outer joints apiece.
   The whip is a separate tapered tube with a delayed travelling bend. */
window.makeVeil=function makeVeil(T,scene,skin){
  'use strict';
  const {sin,cos,PI,hypot,sqrt,max,min,exp,abs,floor,ceil}=Math;
  const sat=v=>max(0,min(1,v));
  const ease=v=>{v=sat(v);return v*v*(3-2*v)};
  const bell=(x,y,cx,cy,rx,ry)=>ease(1-((x-cx)/rx)**2-((y-cy)/ry)**2);
  const nodes=[],faces=[],uv=[];
  const v3=(x,y,z)=>new T.Vector3(x,y,z);
  function point(x,y,z){
    const s=1-z/1400;
    return v3((x-512)*s,(768-y)*s,z);
  }
  function section(x,y){
    const X=x-541,Y=y-514;
    const bite=Y+.223*X-17;
    const jaw=bell(X,bite,0,0,188,83);
    const singer=bell(X,bite,0,0,143,51);
    const horns=bell(x,y,312,499,82,106)+bell(x,y,745,421,75,96);
    const gill=bell(x,y,481,660,128,154)+bell(x,y,682,627,68,142);
    const membrane=bell(x,y,181,359,267,292);
    const dome=bell(x,y,563,538,406,311);
    const crown=bell(X,bite,3,-39,230,112);
    const spine=bell(x,y,647,337,142,184);
    // Each span is measured perpendicular to its hinge, in the rest pose.
    const a=.895*(392-x)+.377*(410-y);
    const b=.835*(x-772)+.616*(y-518);
    const port=ease((a+17)/135),starboard=ease((b+35)/124);
    const z=101+102*dome+33*crown+40*horns-33*singer+26*spine+
       27*membrane+88*starboard-34*ease((a-175)/260)+42*ease((y-777)/193);
    const rest=point(x,y,z);
    const n={x,y,rest,jaw,singer,horns,gill,membrane,dome,spine,bite,port,starboard,
      weights:[port,ease((a-76)/150),ease((a-216)/126),
               starboard,ease((b-46)/105),ease((y-676)/132)*ease((x-603)/103)],
      side:x<541?-1:1,
      flap:ease((540-x)/300)+ease((x-590)/265),
      wrinkle:sin(.17*bite+.027*X),ribs:sin((y+.45*x)*.054),
      lower:Math.tanh(bite/23),twist:sin(.027*x+.016*y)};
    nodes.push(n);
    // The right wing continues past the crop. Carry the dark outer
    // membrane on past the frustum, so a bank cannot reveal a square end.
    const tx=x>1023?1023-min(90,(x-1023)*.73):max(1,x);
    const ty=y+max(0,x-1023)*.245;
    uv.push(tx/1024,1-ty/1536);
    return nodes.length-1;
  }
  // Loft rows of different widths. Shared rows are joined vertex for
  // vertex at the two saddles in the silhouette; no background fragments.
  function row(y,l,r){
    const count=max(2,ceil((r-l)/(y>340&&y<725?7:10)));
    const ids=[];
    for(let i=0;i<=count;i++)ids.push(section(l+(r-l)*i/count,y));
    return ids;
  }
  function stitch(A,B){
    let i=0,j=0;const n=A.length-1,m=B.length-1;
    while(i<n||j<m){
      if(j===m||i<n&&(i+1)*m<=(j+1)*n){faces.push(A[i],B[j],A[i+1]);i++}
      else{faces.push(A[i],B[j],B[j+1]);j++}
    }
  }
  function loft(keys,prev){
    let [y,l,r]=keys[0],a=prev||row(y,l,r);
    for(let i=1;i<keys.length;i++){
      const [Y,L,R]=keys[i],steps=max(1,ceil(max((Y-y)/7,abs(L-l)/12,abs(R-r)/12)));
      for(let j=1;j<=steps;j++){
        const w=j/steps,b=row(y+(Y-y)*w,l+(L-l)*w,r+(R-r)*w);
        stitch(a,b);a=b;
      }
      y=Y;l=L;r=R;
    }
    return a;
  }
  const port=loft([
    [25,49,49.5],[36,48,58],[59,45,76],[85,45,103],[110,50,132],
    [139,56,169],[166,60,196],[191,62,223],[209,66,244],[224,67,265],
    [238,68,297],[251,69,317],[265,69,335],[280,68,359],[294,66,384],
    [304,65,400],[310,64,418],[315,63,435],[322,62,450],[330,61,464],
    [336,60,484],[342,59,506],[345,58.5,524],[347,58,552]
  ]);
  const back=loft([
    [201,630,636],[211,634,647],[229,646,669],[243,654,687],
    [256,661,705],[271,665,730],[282,665,748],[295,660,769],
    [307,650,792],[319,636,811],[331,616,831],[340,592,839],
    [345,572,846],[347,552,848]
  ]);
  const chest=loft([
    [347,58,848],[362,55,860],[370,53,876],[386,48,899],
    [396,44,916],[402,42,925]
  ],port.concat(back.slice(1)));
  const tip=loft([
    [348,1114,1114.3],[357,1063,1129],[368,1023,1137],[372,1008,1140],[382,980,1136],[397,937,1146],[402,925,1150]
  ]);
  loft([
    [402,42,1150],[419,37,1159],[430,31,1164],[438,22,1166],[442,13,1168],
    [445,-1,1169],[450,-5,1170],[469,21,1170],[500,57,1150],[521,72,1130],
    [541,83,1100],[565,92,1072],[580,101,1060],[589,117,1056],[599,148,1049],
    [610,180,1040],[620,207,1032],[632,233,1024],[648,268,995],[666,300,965],
    [687,337,938],[708,372,916],[731,405,899],[749,438,884],[760,471,881],
    [773,510,867],[790,548,832],[807,576,817],[818,615,806],[832,633,790],
    [851,652,777],[871,669,756],[883,674,746],[910,676,728],[937,679,715],
    [964,684,707],[986,691,703],[999,696,704],[1011,702,707],
    [1023,709,713],[1034,719,722],[1040,727,727.6]
  ],chest.concat(tip.slice(1)));
  function geometry(name,count,indices,texture,texcoords){
    const g=new T.BufferGeometry();
    const p=new T.BufferAttribute(new Float32Array(count*3),3);
    const c=new T.BufferAttribute(new Float32Array(count*4),4);
    p.setUsage(T.DynamicDrawUsage);c.setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',p);g.setAttribute('color',c);g.setIndex(indices);
    if(texcoords)g.setAttribute('uv',new T.Float32BufferAttribute(texcoords,2));
    const m=new T.MeshBasicMaterial({vertexColors:true,map:texture,side:T.DoubleSide,toneMapped:false});
    const mesh=new T.Mesh(g,m);mesh.name=name;mesh.frustumCulled=false;scene.add(mesh);
    return {p,c,mesh};
  }
  const body=geometry('The Mourning Veil • mantle and fins',nodes.length,faces,skin,uv);
  const chains=[
    [386,410,136,.304,-.874,.378],[278,352,134,.228,-.815,.533],
    [143,242,94,.183,-.813,.549],
    [774,517,158,.56,.766,-.347],[843,576,185,.648,.69,-.341],
    [749,743,190,.921,.283,.266]
  ].map(([x,y,z,u,v,w])=>({pivot:point(x,y,z),axis:v3(u,v,w).normalize(),rot:new T.Quaternion()}));
  const spine=new T.CatmullRomCurve3([
    [650,229,70],[640,211,81],[630,196,93],[624,181,90],[627,155,82],
    [644,130,69],[674,108,50],[708,91,29],[738,76,11],[765,60,7]
  ].map(p=>point(...p)));
  const N=46,M=10,loops=[],whip=[],axes=[],dirs=[];
  for(let i=0;i<=N;i++){
    whip.push(spine.getPointAt(i/N));axes.push(v3());dirs.push(v3());
    if(i>0)for(let j=0;j<M;j++){
      const a=i*M+j,b=i*M+(j+1)%M;
      loops.push(a-M,b-M,a,a,b-M,b);
    }
  }
  const tail=geometry('The Mourning Veil • whip',whip.length*M,loops,null);
  const V=v3(),W=v3(),A=v3(),B=v3(),Z=v3(0,0,1);
  const rot=new T.Quaternion(),move=v3(),centre=point(542,513,154);
  const euler=new T.Euler();
  function world(p){
    p.sub(centre).applyQuaternion(rot).add(centre).add(move);
    // As the diver escapes, the fin tips slow before reaching the masonry.
    if(p.z< -79)p.z=-79-49*Math.tanh((-79-p.z)/49);
  }
  function update(t,q,pulse,escaped,tracking,active,still,look,ring){
    const travel=still?0:1;
    if(still){t=0;pulse=0;escaped=0}
    const rush=travel*sat((q-4)*.82+escaped);
    const exit=look==='escape'&&!still?window.departAt||0:0;
    const phase=t*1.27+.19*sin(t*.58)+.18*sin(t*.217)+rush*1.3+5.25*ease((exit-1.6)/1.43);
    const soar=sin(phase-.76),turn=sin(.61*t+.5);
    const inhale=sin(phase*1.34+.5),call=active?pulse:0;
    const pain=!still&&(look==='escape'||window.flourish)?(window.torment||window.flourish||0):0;
    const throat=.36*inhale+.4*call+.09*sin(3.7*t)+1.15*pain;
    const grow=active?q/5:0,flash=active&&ring>0&&ring<1?sin(PI*ring):0;
    // Each distal hinge lags its neighbour during both stroke and recovery.
    const angles=[.158*sin(phase)+.065*call,.219*sin(phase-.79),.23*sin(phase-1.58),
        -.238*sin(phase+.08)-.039*call,-.17*sin(phase-.69),-.36*sin(phase-1.49)];
    // Stroke the outer fins, leaving every vertex of the nave untouched.
    angles[0]+=.39*pain;angles[1]+=.29*pain;angles[2]+=.2*pain;
    angles[3]-=.33*pain;angles[4]-=.25*pain;angles[5]-=.17*pain;
    for(let i=0;i<6;i++)chains[i].rot.setFromAxisAngle(chains[i].axis,angles[i]*travel);
    euler.set(.032*turn,.076*sin(t*.46+.12)+.023*(tracking?.x||0),
              .038*turn+.016*soar-.10*rush);
    rot.setFromEuler(euler);if(still)rot.identity();
    move.set(travel*(13*sin(t*.45)-32*rush),travel*(-13*soar+5*turn+10*call-95*escaped),
             travel*(18*sin(t*.65)+14*call)+15*grow-128*escaped);
    const lift=1+.048*soar+.095*flash;
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i],w=n.weights;
      V.copy(n.rest);
      const stretch=n.gill*(sin(phase*1.34+.76-n.y*.011)+.35*inhale);
      V.x+=travel*(n.horns*n.side*(-4.7*inhale+3.7*turn)+1.76*stretch*n.side);
      V.y+=travel*(-19*n.jaw*n.lower*throat+n.horns*5*turn+2.5*stretch*n.wrinkle);
      V.z+=travel*(n.gill*4.2*inhale+5*stretch*n.wrinkle-10*throat*n.singer
        +n.horns*8*cos(phase*.86)+n.spine*3.8*turn);
      // Work from the tip back to the root, retaining each joint's rest pivot.
      for(let j=5;j>=0;j--)if(w[j]>0){
        const bone=chains[j];
        W.copy(V).sub(bone.pivot).applyQuaternion(bone.rot).add(bone.pivot);
        V.lerp(W,w[j]);
      }
      world(V);body.p.setXYZ(i,V.x,V.y,V.z);
      const edge=n.membrane*max(0,.48+.42*soar+.18*n.ribs+.35*call);
      const veil=n.starboard*(.18+.12*sin(phase-1.07)+.12*flash);
      const c=1+.033*sin(.032*V.x+.021*V.y-t*.92)+.16*flash-.09*stretch+
              .07*n.dome*inhale+.032*n.twist-.26*n.singer*throat;
      body.c.setXYZW(i,c*lift+.326*edge+.27*veil,c*.992+.108*edge+.65*veil,
                  c*(1.055+.08*grow)+.06*edge+.64*veil,1);
    }
    body.p.needsUpdate=body.c.needsUpdate=true;
    // Dorsal whip. Advect the centreline and sweep a tapering circular section.
    for(let i=0;i<=N;i++){
      const u=i/N,v=travel*u*u;
      const phi=phase*1.23-3.2*u;
      axes[i].copy(whip[i]);
      axes[i].x+=v*(44*sin(phi)+13*cos(t*.91));
      axes[i].y+=v*(24*cos(phi)+7*sin(t*2.21));
      axes[i].z+=v*47*sin(phi-.3);
      world(axes[i]);
    }
    for(let i=0;i<=N;i++){
      const u=i/N;
      const r=.27+2.43*(1-u)+7.9*exp(-u*8);
      dirs[i].subVectors(axes[min(N,i+1)],axes[max(0,i-1)]).normalize();
      A.crossVectors(dirs[i],Z).normalize();B.crossVectors(A,dirs[i]).normalize();
      for(let j=0;j<M;j++){
        const a=j*PI*2/M,idx=i*M+j;
        V.copy(axes[i]).addScaledVector(A,cos(a)*r).addScaledVector(B,sin(a)*r);
        tail.p.setXYZ(idx,V.x,V.y,V.z);
        const glint=.013+.013*sin(a)+.117*max(0,cos(a+.05))**7;
        tail.c.setXYZW(idx,glint*.46,glint*1.41,glint*1.91,1);
      }
    }
    tail.p.needsUpdate=tail.c.needsUpdate=true;
  }
  return update;
};

;
/* The False Harbour. All positions are authored in a 1024 × 1536 chart.
   Fins, forked tails, scales, lamps and silt use shared indexed meshes.
   The canvas and WebGL paths read the same deformed 3D vertices. */
window.makeLure=function makeLure(T,scene,texture){
  'use strict';
  const {sin,cos,max,min,abs,pow,PI,sqrt,exp,hypot}=Math,tau=2*PI;
  const sat=v=>max(0,min(1,v)),smooth=x=>{x=sat(x);return x*x*(3-2*x)};
  const fade=(a,b,v)=>smooth((v-a)/(b-a));
  const mix=(a,b,f)=>a+(b-a)*f;
  const oval=(x,y,u,v,w,h)=>smooth(1-((x-u)/w)**2-((y-v)/h)**2);
  const bulb=[[293,64,11,12],[151,129,16,20],[61,179,11,13],[34,312,16,21],[83,416,13,18],[162,592,46,61]];
  const cache=[],hot=Array(6).fill(1),lit=Array(6).fill(1);
  function interp(p,x){
    for(let i=2;i<p.length;i+=2)if(x<p[i])
      return mix(p[i-1],p[i+1],sat((x-p[i-2])/(p[i]-p[i-2])));
    return p[p.length-1];
  }
  // Jaw pivot, the upper and lower arches, their isolated fangs,
  // and the two arcs of the illicium. Nothing moves on the belfry.
  const roof=[162,352,244,272,310,244,352,199,480,157,555,124,650,64,780,-21];
  const palate=[170,383,256,357,363,321,481,308,548,322,620,363,710,353,835,277];
  const jaw=[293,566,337,514,404,456,490,410,596,357,735,324,826,279];
  const throat=[303,565,390,545,509,511,600,471,688,445,761,401,831,337];
  const arch=[48,200,78,138,111,93,158,62,207,43,260,30,317,31,366,39,414,55,459,77,500,101,564,148];
  const stem=[100,101,155,79,204,68,262,69,317,78,361,92,422,123,477,147,531,160,595,162];
  function segment(x,y,a,b,c,d){
    const u=c-a,v=d-b,l=sat(((x-a)*u+(y-b)*v)/(u*u+v*v));
    return hypot(x-a-u*l,y-b-v*l);
  }
  const field=(d,w)=>fade(w,w*.37,d);
  function weights(x,y,i){
    if(i!=null&&cache[i])return cache[i];
    const out={top:0,jaw:0,rod:0,eye:0,gill:0,edge:0,lamp:-1,light:0,depth:0};
    if(y<810&&x<868){
      const mantle=fade(119,178,x)*fade(867,670,x)*fade(32,-36,interp(roof,x)-y);
      const archSoft=fade(61,-16,y-interp(palate,x)), fang=max(
        field(segment(x,y,250,354,248,423),53),field(segment(x,y,248,422,273,507),42),
        field(segment(x,y,271,504,304,572),27),field(segment(x,y,184,362,191,407),25),
        field(segment(x,y,311,325,328,389),32),field(segment(x,y,480,303,505,379),37));
      const incisor=max(field(segment(x,y,361,504,359,424),38),
        field(segment(x,y,357,431,376,368),25),field(segment(x,y,440,440,420,345),29));
      const tendon=fade(282,326,x)*fade(786,680,x);
      const mandible=max(fade(-51,-3,y-interp(jaw,x))*tendon,incisor)*fade(65,-2,y-interp(throat,x));
      const top=max(mantle*archSoft,fang), jawWeight=mandible*(1-fang);
      const joint=1/max(1,top+jawWeight);
      out.top=top*joint;out.jaw=jawWeight*joint;
      out.eye=oval(x,y,615,201,55,36);
      out.gill=oval(x,y+(x-572)*.41,572,440,147,77);
      if(x<580&&y<710){
        // Keep bright lamps attached to the stalk, with a softer transition
        // through the dark water between the line and the animal.
        let rod=0;
        if(y<246)rod=field(abs(y-interp(arch,x)),45)*fade(577,463,x)*fade(36,78,x);
        if(x<253&&y>90)rod=max(rod,field(abs(x-interp(stem,y)),52)*fade(92,153,y)*fade(677,577,y),
          field(segment(x,y,34,309,63,227),38),field(segment(x,y,82,415,80,347),35),
          field(segment(x,y,149,128,163,56),43),field(segment(x,y,59,178,96,115),33));
        if(x>244&&x<334&&y<111)rod=max(rod,field(segment(x,y,293,62,293,32),34));
        for(let j=0;j<6;j++){
          const a=bulb[j],u=(x-a[0])/a[2],v=(y-a[1])/a[3];
          const d=u*u+v*v;
          if(d<13){
            rod=max(rod,fade(j===5?6.1:11,1.22,d));
            const glow=fade(j===5?2.51:5.4,.51,d);
            if(glow>out.light){out.lamp=j;out.light=glow}
          }
        }
        out.rod=rod*(1-top)*(1-jawWeight);
      }
      out.depth=199*(out.top+out.jaw)+105*out.eye+31*out.gill
        +(154+172*fade(88,538,y))*out.rod
        *max(fade(495,455,y),fade(1.55,.99,((x-162)/48)**2+((y-592)/64)**2),
                 field(abs(x-interp(stem,y)),17)*fade(565,498,y));
      out.edge=fade(0,38,y)*fade(0,43,x);
    }
    if(i!=null)cache[i]=out;
    return out;
  }
  const depth=(x,y,i)=>weights(x,y,i).depth;
  let breath=0, inhale=0, strike=0, curl=0, yaw=0, bodyX=0,bodyY=0,headTilt=0, progress=0;
  let gazeX=0,gazeY=0,scatter=0, rodPitch=0, rodYaw=0, rodSway=0, gill=0;
  const vertex=(x,y,t,q,pulse,escaped,tracking,active,still,look,ring,i)=>{
    const w=weights(x,y,i);
    let dx=0,dy=0,dz=0,m=1;
    if(w.top||w.jaw){
      const b=w.top+w.jaw;
      const bend=(w.top*headTilt+w.jaw*curl);
      dx=b*bodyX+(y-339)*bend+gazeX*w.eye;
      dy=b*bodyY+(x-668)*bend+gazeY*w.eye+w.gill*gill*5.8;
      dz=b*(yaw+progress*2.5)+w.gill*gill*12;
      m+=w.gill*(.22+.26*gill)+b*(.085*breath+.18*strike)+w.eye*(.55+.19*breath+.24*progress+strike);
    }
    if(w.rod){
      const f=fade(510,90,x),v=fade(35,550,y);
      dx+=w.rod*(bodyX*(1-.87*f)+rodYaw*(.24*f+.76*v)+rodSway*v*v);
      dy+=w.rod*(bodyY*(1-.77*f)+rodPitch*(.37*f+.63*v)-v*(rodYaw+rodSway)*.28);
      dz+=w.rod*(yaw+9*inhale*v);
    }
    if(w.lamp>=0)m*=1+(lit[w.lamp]*(1+.33*hot[w.lamp])-.9996)*w.light;
    return [dx*w.edge,dy*w.edge,dz*w.edge,m];
  };

  function mesh(name,n,faces,alpha=false){
    const geo=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(n*3),3),
       c=new T.BufferAttribute(new Float32Array(n*4),4);
    p.setUsage(T.DynamicDrawUsage);c.setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position',p);geo.setAttribute('color',c);geo.setIndex(faces);
    const mat=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide,depthWrite:!alpha,
      blending:alpha?T.AdditiveBlending:T.NormalBlending,transparent:alpha});
    mat.forceSinglePass=true;
    const obj=new T.Mesh(geo,mat);obj.name=name;obj.frustumCulled=false;obj.renderOrder=alpha?6:0;scene.add(obj);
    return {p,c,obj,ready(){p.needsUpdate=c.needsUpdate=true}};
  }
  const lamp=bulb.map(()=>({x:0,y:0,z:0}));
  const shineFaces=[],steps=32,radii=[0,.18,.36,.58,.8,1],falloff=[.7,.38,.16,.055,.012,0];
  for(let b=0;b<7;b++)for(let r=0;r<radii.length-1;r++)for(let i=0;i<steps;i++){
    const a=(b*radii.length+r)*steps,u=a+i,v=a+(i+1)%steps;
    shineFaces.push(u,u+steps,v,v,u+steps,v+steps);
  }
  const shine=mesh('Living lamps',7*radii.length*steps,shineFaces,true);
  function lights(t,q,pulse,escape,tracking,active,still,look,ring){
    for(let j=0;j<7;j++){
      const bulbInfo=j===6?[615,201,5,4]:bulb[j],[x,y,w,h]=bulbInfo;
      const [dx,dy,dz]=vertex(x,y,t,q,pulse,escape,tracking,active,still,look,ring);
      const d=1-(-140+depth(x,y))/1400,z=-140+depth(x,y)+dz+(j===5?14:65),k=1-z/1400;
      const X=((x-512)*d+dx)*k/(d-dz/1400),Y=((768-y)*d+dy)*k/(d-dz/1400);
      if(j<6){lamp[j].x=512+X/k;lamp[j].y=768-Y/k;lamp[j].z=z}
      const strength=j===6?.49+.4*breath+.4*strike:.59*hot[j]*lit[j];
      for(let r=0;r<radii.length;r++)for(let i=0;i<steps;i++){
        const a=tau*i/steps, radius=radii[r]*(j===5?3.05:3.84)*(.86+.23*strength);
        const n=(j*radii.length+r)*steps+i;
        shine.p.setXYZ(n,X+cos(a)*radius*w*k,Y+sin(a)*radius*h*k,z);
        shine.c.setXYZW(n,1,.42,.115,strength*falloff[r]);
      }
    }
    shine.ready();
  }
  // A single batch of skinned baitfish. Every silhouette has a curved back,
  // narrow caudal peduncle, two independent lobes, eyes, and pectoral fins.
  const nodes=[],faces=[];
  function pin(x,y,z,colour,flash=0){
    const n=nodes.length;
    nodes.push({x,y,z,colour,flash,tail:pow(sat(.44-x),2.6),bend:5.8*x});
    return n;
  }
  const rings=[[.493,.014,.009,.008],[.396,.071,.053,.004],[.251,.099,.075,.001],[.09,.098,.069,.006],
               [-.083,.073,.047,.013],[-.204,.042,.028,.015],[-.327,.017,.012,.007]];
  const scale=[.91,.135,.66,.083,.045,.132,.045,.083,.66,.135];
  for(let j=0;j<rings.length;j++){
    const [x,h,w,y]=rings[j];
    for(let i=0;i<10;i++){
      const a=tau*i/10,n=pin(x,y+h*cos(a),w*sin(a),scale[i],i===0?1.3:i===2||i===8?.77:i===3||i===7?.17:.07);
      if(j){
        const k=i===9?n-9:n+1;
        faces.push(n-10,n,k-10,k-10,n,k);
      }
    }
  }
  for(const s of [-1,1]){
    const root=pin(-.302,.007,0,.36), fork=pin(-.422,.006,0,.29);
    const tail=pin(-.556,.009+.142*s,0,.25,.4), fan=pin(-.443,.01+.091*s,0,.57,.5);
    faces.push(root,fork,tail,root,tail,fan);
    faces.push(pin(.212,-.009,.079*s,.11),pin(.045,-.075,.142*s,.45,.32),pin(.114,-.027,.065*s,.2));
    const pupil=pin(.377,.021,.064*s,.008);
    pin(.35,.046,.062*s,.008);pin(.327,.023,.073*s,.008);pin(.35,.002,.07*s,.008);
    faces.push(pupil,pupil+1,pupil+2,pupil,pupil+2,pupil+3);
  }
  faces.push(pin(.115,.093,0,.18),pin(-.072,.15,0,.49,.14),pin(-.1,.066,0,.13));
  faces.push(pin(-.073,-.046,0,.23),pin(-.18,-.078,0,.41),pin(-.196,-.017,0,.09));
  const fish=[],join=[],N=nodes.length;
  let seed=0xe1534f;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // Staggered cohorts leave water between them. Most of the light is on
  // one side, so the back half of the shoal recedes into dark bronze.
  for(const [count,lead,arc,rad,far] of [[15,.98,1.89,121,0],[10,3.38,1.4,106,0],[9,5.61,1.58,133,0],[6,6.91,4.97,182,1]]){
    for(let i=0;i<count;i++){
      const n=fish.length*N,r=rad+(rand()-.5)*34;
      fish.push({
        phase:lead-(i+rand()*.32)*arc/count, r, far, y:12+34*rand()+far*55,
        a:rand()*tau, b:rand()*tau, c:rand()*tau,
        z:rand()*36-18, size:19+rand()*13+(i%8===1?6:0), kick:14+(rand()*9|0)
      });
      for(const ix of faces)join.push(n+ix);
    }
  }
  const shoal=mesh('The lantern shoal',fish.length*N,join);
  function course(f,s,burst,escape,pos){
    const school=s+f.phase+.072*sin(2*s+f.phase)+.049*sin(3*s+f.c)+.03*sin(s+f.a);
    // The back arc passes behind the bright glass, the near arc dives below it.
    const W=f.r+5*cos(s*3+f.b)+burst*(38+33*cos(f.c));
    const xo=W*sin(school)+7*sin(s*2+f.a)+.92*escape*(80+114*cos(f.c));
    const yo=(63+W*.135)*cos(school+.06)+f.y+12*sin(2*school+f.a)-xo*.128
      +burst*(47+37*sin(f.b))+escape*(290+110*sin(f.b));
    const Z=lamp[5].z-11+f.z+108*cos(school)+13*sin(3*s+f.a)-f.far*56+escape*34;
    const d=(1400-Z)/1400;
    pos.set((lamp[5].x+xo-512)*d,(768-lamp[5].y-yo)*d,Z);
  }
  // Flecks of plankton briefly catch the lamp as the shoal disturbs them.
  const drift=[],speckFaces=[];
  for(let n=0;n<174;n++){
    const k=n*4;
    speckFaces.push(k,k+1,k+2,k+2,k+3,k);
    drift.push({a:tau*rand(),b:tau*rand(),c:tau*rand(),r:42+rand()*143,h:.33+rand()**3*1.15});
  }
  const dust=mesh('Lamp plankton',drift.length*4,speckFaces,true);
  function eddy(s){
    const l=lamp[5];
    for(let n=0;n<drift.length;n++){
      const a=drift[n],w=a.a+sin(s+a.c)*.18+.09*sin(s*2+a.b);
      const x=(a.r+scatter*21)*cos(w),y=a.r*.85*sin(w)+18*sin(s+a.b);
      const z=132+91*sin(a.c+cos(s+a.a)*.28),k=1-z/1400;
      const X=(l.x+x-512)*k,Y=(768-l.y-y)*k,sz=a.h*k;
      const opacity=(.31+hot[5]*.26)*(.58+.42*cos(2*s+a.a))*fade(194,73,a.r);
      const j=4*n;
      dust.p.setXYZ(j,X-sz,Y,z);dust.p.setXYZ(j+1,X+sz*.2,Y+sz*1.47,z);
      dust.p.setXYZ(j+2,X+sz,Y,z);dust.p.setXYZ(j+3,X-sz*.2,Y-sz*1.63,z);
      for(let u=0;u<4;u++)dust.c.setXYZW(j+u,1,.51,.113,opacity*(u===1?.92:.47));
    }
    dust.ready();
  }
  const p0=new T.Vector3(),p1=new T.Vector3(),dir=new T.Vector3(),up=new T.Vector3(),side=new T.Vector3(),sky=new T.Vector3();
  function swim(s,escaped){
    const {p,c}=shoal;
    let n=0;
    for(const f of fish){
      const burst=scatter*(.87+.13*cos(f.b));
      course(f,s,burst,escaped,p0);
      course(f,s+.022,burst,escaped,p1);
      dir.subVectors(p1,p0).normalize();
      const roll=.4*sin(2*s+f.phase+f.c)+.15*sin(s*5+f.a)+burst*.51;
      sky.set(0,cos(roll),sin(roll));
      side.crossVectors(dir,sky).normalize();up.crossVectors(side,dir).normalize();
      const beat=s*f.kick+f.b+.7*sin(2*s+f.a);
      const near=fade(44,295,p0.z),length=f.size*(.64+.264*near)*(1-.21*f.far);
      const brightness=(.32+.59*near+.22*hot[5])*(1-.35*f.far);
      const shine=pow(sat(abs(side.z*.91-side.y*.403)+.052*sin(s*5+f.b)),22)*1.92;
      const gold=sat((.69+.28*hot[5]+.13*cos(f.a+2*s)+.06*sin(f.b+4*s))*(1-f.far*.54));
      const r=mix(.15,1.82,gold),g=mix(.37,.67,gold),b=mix(.53,.084,gold);
      for(const v of nodes){
        const wave=sin(beat+v.bend),x=v.x+.022*v.tail*abs(wave),y=v.y+.017*v.tail*cos(beat+f.b),
          z=v.z+wave*(.004+v.tail*(.153+.12*burst))+.052*v.tail*sin(s*3+f.a);
        p.setXYZ(n,p0.x+length*(dir.x*x+up.x*y+side.x*z),
                   p0.y+length*(dir.y*x+up.y*y+side.y*z),
                   p0.z+length*(dir.z*x+up.z*y+side.z*z));
        const base=v.colour*brightness*(.61+.31*sin(s*3+f.b+v.bend*.3));
        const glaze=brightness*shine*v.flash*(.77+.22*wave)+max(0,v.y-.053)*12*brightness;
        c.setXYZW(n++,base*r+glaze,base*g+.73*glaze,base*b+glaze*(.59-.32*gold),1);
      }
    }
    shoal.ready();
  }
  function update(t,q,pulse,escaped,tracking,active,still,look,ring){
    const s=(still?0:t)*tau/6.25;
    const reaction=still?0:pulse;
    progress=active?q:0;
    breath=sin(s+.42);inhale=sin(2*s-.22);
    strike=reaction*(1-fade(.14,.32,ring))*fade(0,.09,ring);
    scatter=still||ring<=0?0:fade(.005,.209,ring)*(1-fade(.205,1.4,ring));
    // Open at the jaw joint with a short double intake, then a long exhale.
    const swallow=pow(.5+.5*cos(s-1.27),13);
    curl=.049*breath+.014*inhale-.065*swallow-.062*strike+.004*progress;
    headTilt=-.010*inhale+.011*swallow+.006*strike;
    gill=.68*inhale-.27*breath+.4*swallow;
    bodyX=4.35*cos(s)+1.55*sin(2*s)-7*strike;
    bodyY=5.3*breath+1.95*inhale+2*strike;
    yaw=5.68*breath-2*inhale;
    if((look==='escape'||window.flourish)&&!still){
      const pain=window.torment||window.flourish||0;
      yaw+=33*pain;bodyY+=18*pain;headTilt+=.03*pain;curl-=.098*pain;gill+=1.33*pain;
      if(look==='escape'){const kick=sin(8.6*(window.departAt||0))*sat(((window.departAt||0)-1.68)*1.7);yaw+=34*kick;headTilt+=.064*kick}
    }
    gazeX=(still?0:3.2*(tracking?.x||0))+1.4*sin(3*s);
    gazeY=(still?0:-2.4*(tracking?.y||0))+.8*cos(2*s);
    rodPitch=5.5*sin(s+1.32)+2*sin(3*s)+7*strike;
    rodYaw=9.5*cos(s+.64)+3.5*sin(2*s-.91);
    rodSway=5.8*cos(2*s-1.26)+1.3*sin(3*s)+7*strike;
    for(let j=0;j<6;j++){
      lit[j]=active?1-smooth(q-j):1;
      hot[j]=.38+.17*sin(3*s-j*.56)+.20*sin(s-.38*j)+.065*sin(7*s-j*.89)+.43*reaction;
    }
    lights(t,q,pulse,escaped,tracking,active,still,look,ring);
    swim(s,escaped);eddy(s);
  }
  return {update,vertex,depth,outline:(x,y)=>{const w=weights(x,y);return max(w.rod,w.top,w.jaw,w.light)}};
};

;
// Hatch in display space. The line weight follows the light on the moving surface.
window.etch=function(material,etching){
  material.customProgramCacheKey=()=>'cth-etched-hadal-v3';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{inkPixel:etching.pixel,inkLight:etching.light,inkAmount:etching.amount});
    shader.fragmentShader=`
      uniform float inkPixel;
      uniform float inkAmount;
      uniform vec3 inkLight;
      float groove(float v,float weight){
        return 1.-smoothstep(weight,weight+.135,abs(fract(v)-.5));
      }
    `+shader.fragmentShader.replace('#include <colorspace_fragment>',`
      #include <colorspace_fragment>
      if(inkAmount>.001){
        vec2 page=gl_FragCoord.xy / max(.5,inkPixel);
        vec3 inkSource=gl_FragColor.rgb;
        vec3 phosphor=sqrt(max(inkLight,vec3(.0)));
        float key=clamp(dot(inkSource,vec3(.24,.64,.12)),0.,1.);
        float water=(page.y+1.5*sin(page.x*.116+.7*sin(page.y*.053)))/5.8;
        float h1=groove(water, .043+.11*key);
        float h2=groove(dot(page,vec2(-.5,.866)) /5.2, .033+.089*(1.-key));
        float h3=groove(dot(page,vec2(.819,.574)) /6.3,.035);
        float lineTone=.42*(h1-.27)+(1.-smoothstep(.12,.51,key))*.35*(h2-.24)+(1.-smoothstep(.05,.22,key))*.21*(h3-.21);
        float weight=smoothstep(.002,.09,key)*(1.-smoothstep(.58,.94,key));
        vec3 wash=inkSource*.92+key*mix(vec3(.82,.9,1.),phosphor,.75)*.123;
        vec3 engraved=wash+(.055+key*.49)*lineTone*(.75*phosphor+.24);
        gl_FragColor.rgb=mix(inkSource,engraved,weight*inkAmount*smoothstep(.39,1.,inkPixel));
      }
    `);
  };
};

;
// Keep the encounter interactive in a canvas-only viewer. The optical
// geometry, timing, loading and projection are shared with the WebGL game.
window.makePaintedEye=function(T,c,files,k,landscape){
const ART=[],list=[],world={add:m=>list.push(m)};
for(const i of k===0?[0,6,7,8,9]:k===3?[3,9]:[k,9])ART[i]=new T.TextureLoader().load(files[i]);
const loader=class{load(url){return ART[files.indexOf(url)]}};
const local={...T,TextureLoader:loader};
const iris=null;
const rig=landscape(local,world,ART[k===3?9:k],k,ART[3],true);
let draw=null,failed=false;
list.sort((a,b)=>a.material.transparent-b.material.transparent||a.renderOrder-b.renderOrder);
function raster(list,ART){
const lut=new Float32Array(4096);
for(let i=0;i<lut.length;i++)lut[i]=(i/1024)**.4545;
return (x,y,w,h,W,H,pix,buf)=>{
buf.fill(0);pix.fill(0);
for(const o of list){
if(!o.visible)continue;
const geo=o.geometry,idx=geo.index.array,m=o.material,paint=m.map,ad=m.blending===T.AdditiveBlending,depth=m.depthWrite;
const points=geo.attributes.position.array,col=geo.attributes.color.array,uv=geo.attributes.uv?.array,channels=geo.attributes.color.itemSize;
const proj=geo.proj||=new Float32Array(points.length);
for(let i=0;i<points.length;i+=3){
let X=points[i],Y=points[i+1],Z=points[i+2];
const tr=o.departure;
if(tr){
 const x0=X,y0=Y,z0=Z;
 X=tr[0]*x0+tr[4]*y0+tr[8]*z0+tr[12];
 Y=tr[1]*x0+tr[5]*y0+tr[9]*z0+tr[13];
 Z=tr[2]*x0+tr[6]*y0+tr[10]*z0+tr[14];
}
let d=1400/(1400-Z);
proj[i]=(X*d+512-x)*W/w+W*.5-.5;
proj[i+1]=(768-Y*d-y)*H/h+H*.5-.5;
proj[i+2]=d;
}
for(let i=0;i<idx.length;i+=3){
const A=idx[i],B=idx[i+1],D=idx[i+2],a=A*3,b=B*3,c=D*3;
const ax=proj[a],ay=proj[a+1],bx=proj[b],by=proj[b+1],cx=proj[c],cy=proj[c+1];
let left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),right=Math.min(W-1,Math.floor(Math.max(ax,bx,cx)));
if(left>right)continue;
let top=Math.max(0,Math.ceil(Math.min(ay,by,cy))),bottom=Math.min(H-1,Math.floor(Math.max(ay,by,cy)));
if(top>bottom)continue;
const area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
if(Math.abs(area)<1e-7)continue;
const du=(by-cy)/area,dv=(cy-ay)/area,eu=(cx-bx)/area,ev=(ax-cx)/area;
for(let j=top;j<=bottom;j++){
let u=du*(left-cx)+eu*(j-cy),v=dv*(left-cx)+ev*(j-cy);
for(let l=left;l<=right;l++,u+=du,v+=dv){
const z=1-u-v;if(u<-.000001||v<-.000001||z<-.000001)continue;
const k=j*W+l,d=u*proj[a+2]+v*proj[b+2]+z*proj[c+2];
if(d<buf[k])continue;
const alpha=channels<4?1:col[4*A+3]*u+col[4*B+3]*v+col[4*D+3]*z;
if(alpha<.001)continue;
if(depth)buf[k]=d;
let K=0;
if(paint){
const tx=Math.min(paint.w-1,Math.max(0,(uv[A*2]*u+uv[B*2]*v+uv[D*2]*z)*paint.w|0));
const ty=Math.min(paint.h-1,Math.max(0,(1-uv[A*2+1]*u-uv[B*2+1]*v-uv[D*2+1]*z)*paint.h|0));
K=(ty*paint.w+tx)*4;
}
for(let ch=0;ch<3;ch++){
let val=col[A*channels+ch]*u+col[B*channels+ch]*v+col[D*channels+ch]*z;
pix[k*4+ch]=pix[k*4+ch]*(ad?1:1-alpha)+(paint?paint.raw[K+ch]:255)*lut[Math.min(4095,Math.max(0,val*1024|0))]*alpha;
}
pix[k*4+3]=255
}
}
}
}
}
}
function software(c){
const ctx=c.getContext('2d',{alpha:false});
for(const img of ART)if(img){
const v=document.createElement('canvas'),a=v.getContext('2d');
img.w=v.width=img.image.width;img.h=v.height=img.image.height;
a.drawImage(img.image,0,0);img.raw=a.getImageData(0,0,v.width,v.height).data
}
const run=raster(list,ART);
let buf,pix;
return(x,y,w,h)=>{
if(!pix||pix.width!==c.width||pix.height!==c.height){pix=ctx.createImageData(c.width,c.height);buf=new Float32Array(c.width*c.height)}
run(x,y,w,h,c.width,c.height,pix.data,buf);ctx.putImageData(pix,0,0);
}
}
;

return {
 ready(){return !failed&&(rig?rig.ready():!!ART[0].image&&iris.ready())},
 render(t,q,pulse,eye,playing,still,look,ring,blinkAge,left,top,ww,hh,escape,engraving){
   if(failed)return;
   try{
    if(!draw)draw=software(c);
    if(iris)iris(t,q,pulse,eye,playing,still,look,ring,blinkAge);
    if(rig)rig(t,q,pulse,escape,eye,playing,still,look,ring,blinkAge);
    draw(left+.5*ww,top+.5*hh,ww,hh);
    c.hidden=false;
   }catch(e){failed=true;c.hidden=true;console.warn('Unable to draw the live eye',e)}
 },
 available(){return !failed}
}
};

;
/* Thalassopolis. Perspective scene, hand-authored relief surfaces, three-dimensional
   joint motion, articulated lids, foreground reef, shoals and currents. */
(function(){
'use strict';
const {sin,cos,PI,exp,sqrt,max,min,abs,hypot,pow}=Math;
const clamp=a=>min(1,max(0,a)),smooth=a=>{a=clamp(a);return a*a*(3-2*a)};
const ell=(x,y,a,b,w,h)=>{const u=(x-a)/w,v=(y-b)/h;return smooth(1-u*u-v*v)};
function dist(x,y,a,b,c,d){const dx=c-a,dy=d-b,q=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy));return hypot(x-a-q*dx,y-b-q*dy)}
// The sunken architecture never rides the swimming skeleton. Before the
// swimmer turns, separate its relief from the stationary, receding water.
// Only the joints and the marked part of the surface inherit the pivot.
// An identically projected distant nave catches light behind the body.
function partWater(T,scene,rig,self,g,rest,k,deep){
  const bodies=rig.parts;
  const full=g.index, n=rest.length;
  const mix=(a,b,f)=>a+(b-a)*f;
  const S=(lo,hi,v)=>smooth((v-lo)/(hi-lo));
  const points=new T.Vector3(),A=new T.Matrix4(),pivot=new T.Matrix4();
  const rotation=new T.Euler();
  let coast=null,back=null,skin=null,marks=null,leaving=false;
  function trace(x,y){
    if(k===0){
      const brow=max(0,1-dist(x,y,-61,27,387,338)/216);
      const temple=max(0,1-dist(x,y,355,466,946,660)/112);
      const arch=max(0,1-dist(x,y,545,538,757,925)/120);
      return max(brow,temple,arch,ell(x,y,200,362,475,311),ell(x,y,22,152,340,470));
    }
    if(k===1){
      const limbs=[
       [-26,502,165,96,71],[165,96,308,345,69],[217,360,420,317,73],
       [338,317,541,406,144],[504,345,869,97,90],[862,79,1014,499,105],
       [936,372,791,356,62],[780,367,642,495,74],[651,448,554,901,74],
       [141,393,34,608,39],[279,302,108,488,64],[348,94,379,290,47]
      ];
      let p=max(ell(x,y,451,329,274,219),ell(x,y,503,256,139,190));
      for(const [a,b,c,d,z] of limbs)p=max(p,1-dist(x,y,a,b,c,d)/z);
      return p;
    }
    if(k===2){
      const lip=685+.29*(x-301)+75*sin(x*.006);
      return max(S(lip+52,lip-72,y)*S(-60,42,x),1-dist(x,y,773,192,971,769)/146);
    }
    if(k===4){
      // The amber bulbs travel with the rod, including its almost invisible return.
      const d=rest[0].lure;
      return max(d?d(x,y):0,ell(x,y,602,285,426,230),ell(x,y,724,80,431,168),
         ell(x,y,348,405,136,145),ell(x,y,485,440,185,123),ell(x,y,162,589,108,126));
    }
    return 1;
  }
  function divide(){
    if(k===3||marks)return;
    const shore=g.clone(),vert=shore.attributes.position,band=new Float32Array(n*4);
    const faces=full.array,take=[],f=new Float32Array(n);
    for(let i=0;i<n;i++){
      const v=rest[i],z=trace(v.x,v.y);
      f[i]=max(0,z);
      const v0=4*i;
      // Scatter the light above the nave so the empty water fills the
      // whole silhouette. A ghost outline of an arm would give it away.
      const roof=[805,919,926,0,801][k]+55*sin(v.x*.006+.35*k)+27*cos(v.x*.013);
      const sky=S(roof+151,roof-195,v.y);
      const aperture=max(sky,S(.0,.23,z));
      band[v0]=band[v0+1]=band[v0+2]=.96-.52*aperture;
      band[v0+3]=1-aperture;
      // Push the stationary rim back without moving its projected stones.
      vert.setXYZ(i,(v.x-512)*2.32,(768-v.y)*2.32,-1848);
    }
    for(let i=0;i<faces.length;i+=3){
      if((f[faces[i]]+f[faces[i+1]]+f[faces[i+2]])>.085)take.push(faces[i],faces[i+1],faces[i+2]);
    }
    marks=f;
    skin=new T.BufferAttribute(new Uint16Array(take),1);
    shore.setAttribute('color',new T.BufferAttribute(band,4));
    coast=new T.Mesh(shore,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map:self.material.map,transparent:true,depthWrite:false}));
    coast.name='Nave · fixed shore';coast.frustumCulled=false;coast.renderOrder=-7;
    coast.material.forceSinglePass=true;coast.visible=false;scene.add(coast);
    const well=new T.PlaneGeometry(3310,4965,6,9),values=[];
    for(let i=0;i<well.attributes.position.count;i++){
      well.attributes.position.setZ(i,-2830);
      const u=well.attributes.uv.getX(i),v=well.attributes.uv.getY(i);
      const s=.123+.272*(v*v)*(.42+.58*pow(cos(u*4),2));
      values.push(.46*s,.79*s,.84*s);
    }
    well.setAttribute('color',new T.BufferAttribute(new Float32Array(values),3));
    back=new T.Mesh(well,new T.MeshBasicMaterial({map:deep,vertexColors:true,side:T.DoubleSide}));
    back.name='Nave · water beyond';back.frustumCulled=false;back.renderOrder=-42;back.visible=false;scene.add(back);
  }
  // Loading the separate background and building the joint masks here
  // avoids texture creation or recompilation during the last roar.
  divide();
  if(k!==3)bodies.push(self);
  const routes=[
    [-178,399,15, -675,615,-1260, -.45,-.18,.23],
    [ -42,421,60,  537,910,-1260,  .39,-.47,-.22],
    [  21,458,54, -215,875,-1180, -.54,.33,.14],
    [  34,295,115,-960,566,-920, -.34,.89,.7],
    [  35,435,95,  870,528,-1240,  .28,-.46,-.32]
  ];
  function place(matrix){
    for(const o of bodies){
      o.matrixAutoUpdate=false;
      o.matrix.copy(matrix);o.matrixWorldNeedsUpdate=true;o.frustumCulled=false;
      o.departure=leaving?o.matrix.elements:null;
    }
  }
  return (t,quiet)=>{
    if(t<1.12){
      if(leaving){
        leaving=false;
        if(coast){coast.visible=back.visible=false;g.setIndex(full)}
        place(A.identity());
      }
      return;
    }
    if(!leaving){
       leaving=true;
       if(coast){coast.visible=back.visible=true;g.setIndex(skin)}
    }
    const lunge=S(1.14,1.69,t)*(1-S(1.72,2.28,t));
    const turn=S(1.72,2.78,t),flight=S(2.09,3.99,t);
    const displace=quiet?.08:1;
    const [cx,cy,cz,dx,dy,dz,pitch,yaw,bank]=routes[k];
    const fold=sin(turn*PI);
    const dist=flight*displace;
    const x=cx+dx*dist+displace*(dx*.141*fold-31*lunge);
    const y=cy+dy*dist+displace*(-42*lunge+59*fold);
    const z=cz+dz*dist+displace*(156*lunge-109*turn);
    rotation.set(displace*(pitch*turn+.079*lunge),displace*yaw*turn,displace*(bank*turn+.057*fold),'YXZ');
    A.makeRotationFromEuler(rotation);
    const scale=1-.38*flight-(quiet?.32:0)*flight;
    A.scale(points.setScalar(scale));A.setPosition(x,y,z);
    A.multiply(pivot.makeTranslation(-cx,-cy,-cz));place(A);
    if(marks){
      const v=g.attributes.color.array;
      const loss=1-.996*S(1.91,3.28,t);
      for(let i=0;i<n;i++){
        const w=loss*(.16+.84*S(0,.27,marks[i]));
        v[3*i]*=w;v[3*i+1]*=w;v[3*i+2]*=w;
      }
    }
  };
}

function landscape(T,scene,tex,k,rayTexture,software=false){
  const joint={parts:[],add(obj){scene.add(obj);this.parts.push(obj)}};
  const lureRig=k===4?window.makeLure(T,joint,tex):null;
  const surf=k===5, W=surf?1536:1024,H=surf?1024:1536;
  const g=new T.PlaneGeometry(1,1,surf?140:k===3?54:software?103:144,surf?105:k===3?81:software?155:216),p=g.attributes.position;
  const mat=new T.MeshBasicMaterial({map:tex,vertexColors:true,side:T.DoubleSide});
  const self=new T.Mesh(g,mat);self.name="Drowned architecture";self.renderOrder=-8;scene.add(self);
  const v=new Float32Array(p.count*3);v.fill(1);g.setAttribute('color',new T.BufferAttribute(v,3));
  const curve=[], h=H/2,w=W/2;
  for(let i=0;i<p.count;i++){
    const x=g.attributes.uv.getX(i)*W,y=(1-g.attributes.uv.getY(i))*H;
    let z=-140,body=0,catcher=0,span=0,limb=0,detail=0,lamp=-1,ember=0;
    const edge=smooth((y-680)/650);
    if(k===0){
      body=ell(x,y,234,317,610,400);
      const cliff=smooth((490-y+.21*x)/145)*smooth((990-x)/400);
      span=ell(x,y,316,378,219,149);
      limb=max(0,1-dist(x,y,530,527,794,750)/160);
      catcher=ell(x,y,316,374,152,88);
      z+=cliff*135+body*88+span*24+limb*80-88*ell(x,y,326,379,255,196);
    }else if(k===1){
      body=ell(x,y,466,259,341,236);
      span=ell(x,y,450,389,138,117);
      limb=max(smooth(1-dist(x,y,907,114,546,864)/106),ell(x,y,634,610,152,298));
      catcher=smooth(1-dist(x,y,219,114,35,580)/100);
      detail=ell(x,y,574,745,130,220);
      z+=body*279+span*28+limb*255+catcher*153;
    }else if(k===2){
      body=smooth((760-y+.12*(x-500))/252);
      limb=smooth(1-dist(x,y,709,223,875,642)/141);
      span=ell(x,y,381,367,419,279);
      detail=ell(x,y,422,526,380,262);
      catcher=ell(x,y,675,178,91,65);
      z+=body*(265-185*span)+98*limb+detail*44;
    }else if(k===3){
      z=-260; // Fixed cathedral. No movement weights are shared with the ray.
    }else if(k===4){
      z+=lureRig.depth(x,y,i);
    }else{
      body=clamp((y-589)/435);z=-520+body*1175+ell(x,y,775,541,477,314)*100;
    }
    if(!surf&&k!==3)z+=edge*(200+154*(abs(x-512)/512));
    const d=(1400-z)/1400;
    p.setXYZ(i,(x-w)*d,(h-y)*d,z);
    curve.push({x,y,z,X:(x-w)*d,Y:(h-y)*d,body,limb,span,catcher,detail,lamp,ember,edge});
  }
  g.computeBoundingSphere();
  const iris=k===0?window.makeIris(T,joint,tex):null;
  const veil=k===3?window.makeVeil(T,joint,rayTexture):null;
  if(k===4)curve[0].lure=lureRig.outline;
  const dark=surf||k===3?null:new T.TextureLoader().load(ART[9]);
  if(dark)dark.colorSpace=T.SRGBColorSpace;
  const slip=surf?null:partWater(T,scene,joint,self,g,curve,k,dark);
  const updateSurface=function(t,q,pulse,escaped,tracking,active,still,look,ring,blinkAge=Infinity){
    const cry=!still&&(look==='escape'||window.flourish)?(window.torment||window.flourish||0):0;
    const breath=sin(t*.92),lift=sin(t*.61),inhale=sin(t*.8+.22*q);
    const gaze=active?smooth(q):1;

    const dh=breath*4;
    if(iris)iris(t,q,pulse,tracking,active,still,look,ring,blinkAge);

    const flight=look==='escape'&&!still?smooth(((window.departAt||0)-1.56)/1.41):0;
    const step=sin(q*PI)+sin(flight*PI*2.45)*flight;
    if(veil)veil(t,q,pulse,escaped,tracking,active,still,look,ring);
    if(lureRig)lureRig.update(t,q,pulse,escaped,tracking,active,still,look,ring);
    for(let i=0;i<curve.length;i++){
      const {x,y,z,X,Y,body:B,limb:L,span:A,catcher:C,detail:F,lamp,ember,edge}=curve[i];
      let dz=0,dx=0,dy=0,m=1,blue=0;
      if(k===0){
        dy=B*dh+L*(7*sin(t*.79+y*.006)+pulse*24);
        dx=L*(5*breath-9*q)+L*cry*(52*sin(7*t-y*.011)+26);
        dy+=L*cry*81*cos(t*5-y*.012);
        
        dz=13*B*breath+L*(16*lift+21*pulse);
        m+=A*(.16*breath+.5*pulse-.82*(1-gaze));
      }else if(k===1){
        // Shoulders and distal leg move out of phase while the weight shifts forward.
        dx=step*(L*-31+C*18)+sin(t*.76)*9*B;
        dy=(B*6*lift+4*breath*A)+F*(max(step,0)*96-min(step,0)*17)+C*max(-step,0)*50+L*7*lift;
        dz=(B+L+C)*q*12+F*34*step+B*14*breath;
        // Buckle the shoulder as the two legs wrench up and inward.
        dx+=cry*(C*44-L*31+F*26);dy+=cry*(F*99+C*62+B*24-L*16);
        dz+=cry*(66*B-36*L+44*C);
        m+=A*(.22*breath+pulse*.49)+F*.22*step;
      }else if(k===2){
        dy=10*B*lift+L*13*sin(t*.88+y*.006)-F*(14*inhale+q*8);
        dx=L*16*sin(.87*t+y*.006)+4*B*inhale;
        dz=B*(14*breath+9*q)+F*11*inhale;
        // The lower lip drops. The side of the throat shivers with the cry.
        dy+=cry*(B*16-F*48+L*7*sin(14*t-y*.018));
        dx+=cry*(A*(x-387)*.15+L*23);dz+=cry*(B*47-A*69);
        m-=A*cry*.24;
        m+=.11*B*inhale-A*(.28+.23*inhale)+.55*C*pulse;
      }else if(k===3){
        m+=.026*lift; // The cathedral only receives light.
      }else if(k===4){
        [dx,dy,dz,m]=lureRig.vertex(x,y,t,q,pulse,escaped,tracking,active,still,look,ring,i);
      }else if(B>0){
        const a=sin((x*.011+y*.064)-t*1.33)+.54*cos(x*.024-y*.082-t*1.46)+.28*sin(.04*x+.16*y+t*2.1);
        dy=B*a*5.4;dz=B*a*10;m+=a*.15*B+.15*sin(.18*y+t*2)*B;
      }
      if(!surf){
        const light=sin((x+y*.29)*.019+.59*t+sin(y*.014-.39*t)*2);
        m+=.07*light+.18*pow(max(0,light),6)+pulse*.12;
        blue=.035*max(0,light)*edge;
        if(ring>0&&ring<1){const r=hypot(x-502,(y-814)*.8);
          m+=pow(max(0,1-abs(r-ring*920)/125),2)*.88*(1-ring)}
      }
      const rim=k===4?1:smooth(min(x,W-x,y,H-y)/115);
      p.setXYZ(i,X+dx*rim,Y+dy*rim,z+dz*rim);
      v[3*i]=max(.001,m);v[3*i+1]=max(.001,m+blue);v[3*i+2]=max(.001,m+2*blue);
    }
    p.needsUpdate=true;g.attributes.color.needsUpdate=true;
    if(slip)slip(look==='escape'?window.departAt||0:0,still);
  };
  updateSurface.ready=()=>!!tex.image&&(!iris||iris.ready())&&(!veil||!!rayTexture.image);
  return updateSurface;
}
function makeMotes(T,scene){
  const n=530,g=new T.BufferGeometry(),a=new Float32Array(n*3),col=new Float32Array(n*3);
  const points=[];
  for(let i=0;i<n;i++){
    const x=Math.random()*1540-770,y=Math.random()*1900,z=Math.random()*776+76;
    points.push({x,y,z,rate:5+Math.random()*18});
    const f=(.21+Math.random()*.58)*(i%7===0?1:.63);
    col[i*3]=f*.54;col[i*3+1]=f*.94;col[i*3+2]=f;
  }
  const mat=new T.PointsMaterial({size:3.45,vertexColors:true,blending:T.AdditiveBlending,opacity:.52,transparent:true,depthWrite:false});
  g.setAttribute('position',new T.BufferAttribute(a,3));g.setAttribute('color',new T.BufferAttribute(col,3));
  const fog=new T.Points(g,mat);fog.frustumCulled=false;scene.add(fog);
  return (t,q,pulse,escape,progress,close=0)=>{
    for(let i=0;i<n;i++){
      const {x,y,z,rate}=points[i], j=i*3, f=(1400-z)/1400;
      const stream=(1-escape)*progress;
      a[j]=(x+19*sin(.53*t+i*.43)+sin(t*.84+y*.01)*14)*f;
      a[j+1]=(((y+t*rate+stream*810-escape*4200+12000+1300*pulse*escape)%1900)-950)*f;
      a[j+2]=z+16*sin(.27*t+i);
    }
    g.attributes.position.needsUpdate=true;mat.opacity=(.27+.09*pulse+.27*escape)*(1-.94*close);
  }
}
function clean(group){
  const materials=new Set(),geos=new Set();
  group.traverse(m=>{if(m.material)materials.add(m.material);if(m.geometry)geos.add(m.geometry)});
  geos.forEach(g=>g.dispose());materials.forEach(m=>{if(m.map)m.map.dispose();m.dispose()});
}
window.createAbyss=function(root,files,onFallback){
  const T=window.THREE,canvas=document.getElementById('sea'),fx=document.getElementById('fx'),ctx=fx.getContext('2d');
  let clk=0,last=0,scene,renderer=null,camera,build,reef,fish,motes,grip,guides,tex,animal=null,drift=0;
  let target={x:0,y:0},eye={x:0,y:0},q=0,prev=-1,k=-1,width=1,height=1;
  let lampView=false,lampZoom=0,close=false,focus=0,blinkAt=-Infinity,blinkQueued=false,aim=null,naveAt=Infinity;
  const paint=document.getElementById('paint');
  const murk=window.Murk.make();
  let fallback=null,softwareIndex=-1,measure=true,waterline=0;
  const hasSoftware=i=>i>=0&&i<=4;
  function startSoftware(){
    if(!fallback||softwareIndex!==k){softwareIndex=k;fallback=window.makePaintedEye(T,paint,files,k,landscape)}
    fitSoftware();
  }
  function fitSoftware(){
    if(!fallback||renderer||!hasSoftware(k))return;
    const scale=min(1,(k===0?600:520)/width,(k===0?760:680)/height)*(s.low===0?1:s.low===1?.82:.55);
    paint.width=max(2,Math.round(width*scale));paint.height=max(2,Math.round(height*scale));
    paint.style.imageRendering=s.low>0?'pixelated':'auto';
  }
  const engraving={pixel:{value:1},light:{value:new T.Color(0x58d3ea)},amount:{value:.55}};
  const s={level:0,activity:'menu',at:0,hit:-100000,tint:'#8fece7',mode:0,low:0,reduced:false,tear:true};
  try{
    renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:true,powerPreference:'low-power'});
    renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0x000000,0);
    camera=new T.PerspectiveCamera(50,1,1,5000);camera.position.z=1400;
  }catch(err){renderer=null;canvas.hidden=true}
  function resize(){
    measure=true;width=root.clientWidth||1;height=root.clientHeight||1;
    const px=min(window.devicePixelRatio||1,1.65)*(s.low===0?1:s.low===1?.62:.34);
    engraving.pixel.value=px;
    if(renderer){renderer.setPixelRatio(px);renderer.setSize(width,height,false)}
    canvas.style.imageRendering=s.low>0?'pixelated':'auto';
    fitSoftware();fx.width=innerWidth;fx.height=innerHeight;
  }
  function display(i){
    root.style.backgroundImage='url('+files[i]+')';
    if(i===k)return;
    k=i;paint.hidden=true;document.getElementById('visitor').hidden=document.getElementById('miasma').hidden=true;
    if(!renderer){if(hasSoftware(k))startSoftware();return}
    renderer.clear();
    if(scene)clean(scene);
    scene=new T.Scene();
    tex=new T.TextureLoader().load(files[k===3?9:k]);tex.colorSpace=T.SRGBColorSpace;
    animal=k===3?new T.TextureLoader().load(files[k]):null;
    if(animal)animal.colorSpace=T.SRGBColorSpace;
    build=landscape(T,scene,tex,k,animal);
    if(k!==5)scene.traverse(o=>{if(o.material?.map===tex||(animal&&o.material?.map===animal))window.etch(o.material,engraving)});
    if(k!==5){
      const bed=new T.Group();scene.add(bed);reef=window.makeReef?.(T,bed,k);
      fish=window.makeSchool?.(T,scene,k);motes=makeMotes(T,scene);grip=window.makeBinding?.(T,scene,tex,k);guides=window.makeGuides?.(T,scene,k);
    }
  }
  function frame(now){
    requestAnimationFrame(frame);
    if(document.hidden||k<0||window.shutter)return;
    if(now-last<(s.reduced?95:!renderer?44:k===0?15:(s.activity==='play'&&innerWidth<700?38:28)))return;
    let dt=min(.14,(now-last)/1000);last=now;
    const w=fx.width,h=fx.height,reduced=s.reduced;
    const a=(now-s.at)/1000,age=(now-s.hit)/1000;
    const pulse=reduced?0:clamp(1-age/1.75),bang=reduced?0:clamp(1-age/.52),surf=k===5;
    const intro=s.activity==='dive'?1-smooth(a/2.65):0;
    const depart=window.departAt||0;
    const escape=!reduced&&s.activity==='escape'?.36*smooth((depart-.8)/1.1)*(1-.72*smooth((depart-1.85)/1.35)):0;
    const playing=s.activity==='play'||s.activity==='peek'||s.activity==='escape'||s.activity==='dive';
    const fxForce=(s.mode===2?1.10:.47)*(reduced?0:1);
    if(!reduced)clk+=dt;
    const t=clk;
    const damping=1-exp(-dt*4.3);
    q+=(s.level-q)*(reduced?1:damping);
    // A single short saccade after a disturbance. Do not continuously
    // follow a pointer, or mix gallery targets with puzzle selection.
    if(close){
      const elapsed=t-blinkAt;
      const aimWeight=!reduced&&aim?smooth((elapsed-.305)/.25)*(1-smooth((elapsed-1.26)/.39)):0;
      const lag=1-exp(-dt*19);
      eye.x+=(aimWeight*(aim?.x||0)-eye.x)*lag;
      eye.y+=(aimWeight*(aim?.y||0)-eye.y)*lag;
    }else{
      eye.x+=(target.x-eye.x)*damping;eye.y+=(target.y-eye.y)*damping;
    }
    if(renderer?tex&&tex.image&&build.ready():hasSoftware(k)&&fallback?.ready()){
      const viewW=surf?1536:1024,viewH=surf?1024:1536;
      const aspect=width/height;
      let ww=min(viewW,aspect*viewH),hh=ww/aspect;
      const climb=playing?q/5:0;
      let zoom=1.072+(reduced?0:.024*sin(.31*t)+.028*climb+.185*intro+.35*escape+.023*bang);
      if(k===3)zoom=1.039+(reduced?0:.185*intro+.35*escape+.016*bang);
      ww/=zoom;hh/=zoom;
      let left=max(18,(viewW-ww)*(k===4?.055:k===0?.32:.50));
      const room=viewH-hh;
      let top=surf?room*.45:min(room-18,max(21,room*(k===4?.022:.11+.022*(k===1))+(reduced?0:(intro*253-climb*48-escape*415))));
      if(k===3)top=Math.max(10,Math.min(room-10,room*.135+(reduced?0:intro*170-escape*222)));
      if(k===4&&hh<840)top=Math.max(14,Math.min(365,677-hh)+(lookDown()*161));
      function lookDown(){return reduced?0:intro}
      if(k===4){
        lampZoom=reduced?Number(lampView):clamp(lampZoom+(lampView?dt/1.55:-dt/1.05));
        const n=smooth(lampZoom),fw=min(512,aspect*1235),fh=fw/aspect;
        left+=(max(12,160-fw*.41)-left)*n;top+=(max(18,590-fh*.432)-top)*n;
        ww+=(fw-ww)*n;hh+=(fh-hh)*n;
      }
      // Keep the lamp or the near edge of the animal above the inscription on a phone.
      if(s.activity==='play'&&innerWidth<=innerHeight*1.1){
        if(measure){measure=false;waterline=document.getElementById('arrange').getBoundingClientRect().top}
        if(waterline>0){
          const landmark=[373,343,361,466,592][k];
          const aim=max(74,waterline*(k===4?.76:.59));
          const cropped=max(14,min(room-18,landmark-aim*ww/width));
          top=max(cropped,top);
        }
      }
      // The close-up moves the actual camera into the iris. On tall phones,
      // keep the upper boundary in the painting and the gaze above the caption.
      focus=reduced?Number(close):clamp(focus+(close?dt/1.26:-dt/.86));
      const near=smooth(focus);
      if(near>0){
        const apparitionAge=t-blinkAt;
        const stage=reduced?1:smooth((apparitionAge-.45)/2.67)*(1-smooth((apparitionAge-3.68)/1.35));
        const detailW=min(510-stage*128,aspect*(viewH-48)),detailH=detailW/aspect;
        left+=(325-detailW*.5-left)*near;
        top+=(max(21,380-detailH*.435)-top)*near;
        ww+=(detailW-ww)*near;hh+=(detailH-hh)*near;
        if(close&&blinkQueued&&!reduced&&near>=.992&&t-blinkAt>.945){
          blinkAt=t;blinkQueued=false;
          if(window.Song)window.Song.note('blink',0);naveAt=t+.39;
        }
      }
      if(renderer){
      camera.fov=2*Math.atan(viewH/2800)*180/PI;
      camera.setViewOffset(viewW,viewH,left,top,ww,hh);
      camera.position.set(reduced?0:sin(t*.29)*9+cos(age*69)*bang*8*fxForce,
        reduced?0:sin(t*.42)*7+sin(age*53)*bang*10*fxForce,1400);
      camera.rotation.z=reduced?0:.003*sin(t*.27)+.008*bang*cos(51*age)*fxForce;
      if(near>0){const damp=1-.77*near;camera.position.x*=damp;camera.position.y*=damp;camera.rotation.z*=damp}
      if(k===3){camera.position.x*=bang;camera.position.y*=bang;camera.rotation.z*=bang}
      camera.updateProjectionMatrix();
      }
      try{
        if(t>=naveAt){if(!reduced&&k===0&&(close||playing))window.Song.note('nave',0);naveAt=Infinity}
        const inside=close?(reduced?3.13:t-blinkAt):Infinity;
        const ring=reduced?0:age/1.4;
        engraving.amount.value=(s.etch===false||surf?0:.69)*(1-.73*near);
        if(s.zone)engraving.light.value.set(s.zone);
        if(renderer){
        build(t,q,pulse,escape,eye,playing,reduced,s.activity,ring,inside);
        if(!surf){reef?.(t,q,pulse,s.tint,reduced);fish?.(t,q,pulse,s.tint,reduced,escape);motes(t,q,pulse,escape,1-intro,near);grip?.(t,q,pulse,escape,intro,{left,top,ww,hh},playing&&!close);guides?.(t,q,pulse,s.tint,reduced,escape)}
        renderer.render(scene,camera);
        }else {fallback.render(t,q,pulse,eye,playing,reduced,s.activity,ring,inside,left,top,ww,hh,escape,engraving)}
        if(depart>.93&&depart<5.78&&s.activity==='escape')window.wakeGlass?.remember(renderer?canvas:paint);
        murk(s,t,k,age,left,top,ww,hh,near);
      }catch(err){console.warn('Falling back to the painted view',err);canvas.hidden=true;renderer=null;if(hasSoftware(k))startSoftware();onFallback?.()}
    }
    const ctx2=ctx; if(!ctx2)return;ctx.clearRect(0,0,w,h);if(reduced)return;
    if(!surf&&s.tear&&!(s.level===4&&(age<5.4||s.activity==='peek')))window.Optics.draw(ctx,renderer?canvas:paint,t,s.level,age,close,s.mode===2);
    if((pulse>0||intro>0||escape>0)&&!surf){
      ctx.save();
      ctx.globalAlpha=.17*pulse;const g=ctx.createRadialGradient(w*.5,h*.42,h*.07,w*.5,h*.42,h*.78);
      g.addColorStop(0,'transparent');g.addColorStop(1,s.tint);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      const amount=escape>0?164:intro>0?54:31;
      ctx.strokeStyle=escape>0?'#abfafe':s.tint;
      ctx.lineWidth=1;
      for(let n=1;n<=amount;n++){
        const z=(n*73%101)/101,v=((n*.618+(.14+z*.19)*t+escape*3.25-intro*1.3)%1+1)%1;
        let x=w*(.5+.51*sin(n*792.11))+10*sin(t+n*4.33),y=h*(1-v);
        if(k===1&&escape) x+=sin(t+n)*36;
        if(k===2&&escape)x+=(w*.33-x)*v;
        if(k===3&&escape)x+=w*.13*cos(v*PI*2+z);
        if(k===4&&escape)ctx.strokeStyle=n%3?'#9be6f1':'#ffd886';
        ctx.globalAlpha=(escape>0?.55:intro>0?.36:.42*pulse)*z;
        ctx.beginPath();ctx.arc(x,y,1+z*z*(escape?10:5),0,PI*2);ctx.stroke();
      }
      if(escape>.57){ctx.fillStyle='#e2f9ec';ctx.globalAlpha=smooth((escape-.57)/.43);ctx.fillRect(0,0,w,h)}
      ctx.restore();
    }
    if(surf&&a<1.7){ctx.fillStyle='rgba(232,246,237,'+(1-smooth(a/1.7))+')';ctx.fillRect(0,0,w,h)}
  }
  addEventListener('resize',resize);if(window.ResizeObserver){new ResizeObserver(resize).observe(root);new ResizeObserver(()=>measure=true).observe(document.getElementById('arrange'))}
  resize();requestAnimationFrame(frame);
  return {
    phase(i,name,level=0){
      lampView=false;lampZoom=0;close=false;focus=0;blinkAt=-Infinity;blinkQueued=false;aim=null;naveAt=Infinity;
      s.at=performance.now();s.activity=name;
      if(i!==k||level<s.level||name==='dive'){s.hit=-10000;q=level;target={x:0,y:0}}
      s.level=level;display(i);resize();
    },
    look(n,size=6){const mid=(size-1)/2;target=n<0?{x:0,y:0}:{x:(n%size-mid)/mid,y:(Math.floor(n/size)-mid)/mid}},
    zone(color){s.zone=color},
    hit(level,c){s.hit=performance.now();s.level=level;s.tint=c;if(k===0&&!s.reduced&&level>1&&level<5)naveAt=clk+.48},
    lamp(on){lampView=!!(on&&k===4&&(renderer||fallback?.available()));return lampView},
    inspect(on){
      close=!!(on&&(renderer||fallback?.available())&&k===0&&(s.activity==='gallery'||(s.activity==='peek'&&s.level>0)));
      blinkAt=-Infinity;blinkQueued=close&&!s.reduced;aim=null;
      return close;
    },
    blink(event){
      if(!close||s.reduced)return;
      if(event?.detail&&Number.isFinite(event.clientX)&&Number.isFinite(event.clientY)){
         const rect=(renderer?canvas:paint).getBoundingClientRect(),size=min(rect.width,rect.height*510/1488);
         const ix=rect.left+rect.width*.5,iy=rect.top+min(rect.height*.5,size*349/510);
         aim={x:clamp((event.clientX-ix)/(.77*size)+.5)*2-1,
              y:clamp((event.clientY-iy)/(.51*size)+.5)*2-1};
      }else aim=null;
      blinkQueued=true;
    },
    config(cfg){Object.assign(s,cfg);if(s.reduced){blinkQueued=false;blinkAt=-Infinity}else if(close&&blinkAt===-Infinity)blinkQueued=true;resize()},
    hasGL(){return !!renderer},canInspect(){return k===0&&!!(renderer||fallback?.available())}
  }
};
})();

;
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
// The camera is inside the turning circle. Project cross-sections of the
// animal along its spine, shaded in surface coordinates. The nearer flank
// swims past while the distant end has already banked into the dark.
window.Flank=(()=>{
 'use strict';
 const {sin,cos,max,min,pow,sqrt,round,PI,abs}=Math;
 const S=(a,b,t)=>{let f=min(1,max(0,(t-a)/(b-a)));return f*f*(3-2*f)};
 const hill=(a,b,c,d,t)=>S(a,b,t)*(1-S(c,d,t));
 const mix=(a,b,v)=>a+(b-a)*v;
 // Local height, pores and scars. Share a small field between visits.
 let skin;
 function build(){
   let seed=417293;
   const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
   const N=512,n=N*N,temp=new Float32Array(n);
   skin=new Uint8Array(n);
   for(let step=64;step>=1;step>>=1){
     const h=N/step,j=h-1,grid=new Float32Array(h*h);
     for(let i=0;i<grid.length;i++)grid[i]=(rnd()-.5)*pow(step,.48);
     for(let y=0,i=0;y<N;y++){
       let v=y/step,Y=v|0,a=Y*h,b=((Y+1)&j)*h;
       v-=Y;v=v*v*(3-2*v);
       for(let x=0;x<N;x++,i++){
         const f=x/step,X=f|0,R=(X+1)&j,t=f-X;
         temp[i]+=mix(mix(grid[a+X],grid[a+R],t),mix(grid[b+X],grid[b+R],t),v);
       }
     }
   }
   for(let y=0,i=0;y<N;y++){
     for(let x=0;x<N;x++,i++){
       const v=temp[i],q=temp[((y+2)&511)*512+((x+1)&511)]-v;
       const r=temp[((y+3)&511)*512+((x+3)&511)]-v;
       const pore=abs(v-.46),cut=abs(v+2.55);
       const light=max(0,q+.31*r-1.04);
       skin[i]=min(255,max(5,61+5.7*v+17*q+8*light*light+37*max(0,1-pore*2)-21*max(0,1-cut*3)));
     }
   }
 }
 const palettes=[[.88,.98,1.12],[.94,1,.91],[.82,.95,1.15],[1,.94,1.12],[.78,.98,1.03]];
 const ribs=[7,6,4,13,8],reverse=[false,true,false,false,true];
 return function Flank(canvas){
  const ctx=canvas.getContext('2d',{alpha:true});
  let buf,W,H,clean=true;
  if(!skin&&typeof window.requestIdleCallback==="function")window.requestIdleCallback(()=>{if(!skin)build()});
  function clear(){
    if(clean)return;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.globalAlpha=1;clean=true;
  }
  function draw(t,w,h,quiet=false,chosen=0){
   if(t<=1.71||t>=5.32||w<1||h<1){clear();return}
   if(!skin)build();
   const k=chosen|0;
   const ratio=min(1,368/max(w,h),sqrt(54400/(w*h)));
   const a=max(1,round(w*ratio)),b=max(1,round(h*ratio));
   if(W!==a||H!==b){
     W=canvas.width=a;H=canvas.height=b;
     buf=ctx.createImageData(W,H);
   }
   const p=buf.data;
   p.fill(0);clean=false;
   const q=quiet?.15:1, T=quiet?2.94+.38*(t-2.94):t;
   const roll=S(1.81,3.55,T),turn=hill(1.78,2.58,2.92,4.31,T);
   const lead=.013+.226*S(1.77,2.77,T)+.494*S(2.48,4.18,T)+.52*S(3.49,5.29,T);
   const tide=sin(roll*PI);
   const scale=.69+.49*turn-.29*S(3.24,4.54,T);
   const L=(W*1.21+H*1.50)*scale, D=H*(1+.12*S(.78,1.72,W/H));
   const from=W*.49-lead*L;
   const alpha=hill(1.71,2.47,3.79,5.32,t)*(quiet?.72:1);
   const [r,g,bv]=palettes[k],sink=S(3.13,4.72,T);
   const crest=1.88*roll,side=reverse[k];
   const phases=k*.85;
   function spine(u){
     const arc=sin((u-.28)*5.2-1.76*T+phases*.19);
     const lag=sin(10.8*u-2.42*T+.9);
     const coil=sin(u*9.4-roll*3.28+.64);
     const base=.34+.23*(u-lead)+.074*tide-.31*sink;
     return H*(base+.097*arc+.09*lag*(.24+.92*u)+.055*coil);
   }
   function breadth(u){
     const trunk=hill(-.27,.16,.262,.75,u),tail=hill(.273,.53,.72,1.06,u);
     const jowl=hill(.005,.19,.224,.48,u);
     const wave=cos(17*u-4.7*T+phases);
     let rad=(.297*trunk+.070*tail+.062*jowl)*(1+.035*wave);
     if(k===3)rad=rad*.60+.148*hill(.13,.26,.28,.53,u);
     if(k===1)rad*=.87+.109*pow(.5+.5*sin(58*u+.82),3);
     if(k===4)rad*=1+.17*hill(.11,.21,.24,.41,u);
     if(k===2)rad*=1.14;
     return D*scale*rad;
   }
   function dorsal(u){
     const bone=sin((u+.18)*118+sin(u*68)+phases);
     const barb=pow(max(0,bone),4)*hill(.11,.24,.59,.77,u);
     return 1+.039*sin(33*u+phases)+.012*sin(57*u)+.007*cos(194*u+1)+
       .004*sin(431*u+sin(u*133))+(k===4?.17:k===1?.106:k===3?.009:.024)*barb;
   }
   for(let x=0;x<W;x++){
     const u=(x-from)/L;
     if(u<-.269||u>1.06)continue;
     const y=spine(u),d=breadth(u),top=d*dorsal(u),bottom=d*(.84+.053*sin(41*u+.45*roll)+.044*sin(20*u));
     if(top<.1)continue;
     const lo=max(0,(y-top)|0),hi=min(H,Math.ceil(y+bottom));
     const edge=S(-.25,.04,u)*(1-S(.77,1.06,u));
     const opacity=alpha*edge;
     const light=(.64+.28*sin(u*18.3+phases+.4)+.1*cos(42.6*u-crest))*turn+.42;
     const spin=crest*56-24*sin(7*u-crest)+21*sin(u*11+T);
     const fold=sin(u*12.7-crest)+.35*cos(u*28+T);
     const v1=round((u+.06)*1240),sp=round(spin+phases*34);
     const profile=.55+.45*hill(-.06,.111,.45,.83,u);
     const foil=.39+.54*turn+.12*sin(12*u+phases);
     const xx=side?W-x-1:x;
     let idx=4*(lo*W+xx);
     for(let j=lo;j<hi;j++,idx+=W*4){
       const z=(j+1-y+top)/(top+bottom);
       const v=sqrt(max(0,z)), bend=v*(2-v);
       const U=(v1+round(66*bend+38*fold*z+7*v))&511;
       const V=round(sp+428*v-97*z)&511;
       const relief=skin[(V<<9)|U]*.013;
       const grain=skin[(((V*3)&511)<<9)|((U*3)&511)]*.01;
       // Broad planes rotate into light. Deep-grooved plates and
       // muscles travel around the flank as the belly disappears.
       let m=(v+.082*fold+.038*roll)*ribs[k]+.13*relief;
       let ridge=m-(m|0);
       if(ridge<0)ridge++;
       const gill=max(0,1-5*abs(ridge-.36)),cut=max(0,1-6*abs(ridge-.65));
       const lift=max(0,1-abs(v-.27-.043*fold)*2.46);
       const wet=max(0,1-abs(v-.19+.055*fold)*10);
       const rim=max(0,1-22*z);
       const core=max(0,1-1.83*z);
       const spot=max(0,relief-1.79),pearl=spot*spot;
       const diffuse=core*(.36+.47*relief+.25*grain)*(.64+gill*.7-.59*cut);
       const glint=(rim*29+lift*lift*19+wet*8)*(relief*.68+pearl*.44);
       const Y=(4+diffuse*14+glint*1.36+grain*core*4)*light*profile*foil;
       const cool=(rim*rim*15+wet*6)*light;
       p[idx]=1.5+Y*r+.47*sink;
       p[idx+1]=5+Y*g+cool+8*sink;
       p[idx+2]=7+Y*bv+cool*1.22+7*sink;
       p[idx+3]=255*opacity*min(1,max(0,z*71),max(0,(1-z)*36));
     }
   }
   ctx.putImageData(buf,0,0);
   ctx.save();
   if(side)ctx.setTransform(-1,0,0,1,W,0,0);
   ctx.globalAlpha=alpha;
   const color=(v,a=1)=>'rgba('+((v*r)|0)+','+((4+v*g)|0)+','+((7+v*bv)|0)+','+a+')';
   function fin(u,direction,length,width,curl,i,jointed){
     const root=from+L*u,c=spine(u),br=breadth(u);
     const y=c+direction*(br*(direction<0?.86:.71));
     const xspan=L*length;
     if(root>W+.1*L||root+xspan<0)return;
     const foil=.39+.54*turn+.12*sin(12*u+phases),phase=1.56*T+2.71*i;
     const tx=root+xspan,ty=y+direction*D*scale*curl+H*.08*q*sin(phase);
     const bend=sin(phase+1.3)*H*.033*q;
     const nx=root+.24*xspan,ny=y+direction*D*scale*curl*(jointed?1.21:.6)+bend;
     const mx=root+.61*xspan,my=ty-direction*.04*D*scale+bend*2;
     const thick=width*D*scale;
     const line=(a,b,c)=>{
       ctx.beginPath();ctx.moveTo(root-thick*.21*a,y+direction*thick*a);
       if(jointed){ctx.bezierCurveTo(root+.063*xspan,y+direction*(.11*D+a*thick),nx-.055*xspan,ny+direction*b*thick,nx,ny+direction*b*thick);ctx.quadraticCurveTo(mx,my+direction*c*thick,tx,ty)}
       else ctx.bezierCurveTo(nx,ny+direction*thick*b,mx,my+direction*thick*c,tx,ty);
     };
     const gr=ctx.createLinearGradient(root,y,tx,ty);
     gr.addColorStop(0,color(15,0));gr.addColorStop(.145,color(10,.9));gr.addColorStop(.21,color(12));gr.addColorStop(.69,color(4));gr.addColorStop(1,color(1,.45));
     line(.44,.77,.36);
     ctx.bezierCurveTo(mx,my-direction*thick*.31,nx,ny-direction*thick*.54,root+thick*.48,y-direction*thick*.74);
     ctx.closePath();ctx.fillStyle=gr;ctx.fill();
     for(let h=0;h<6;h++){
       line(.44-h*.19,.77-h*.214,.36-h*.12);
       ctx.lineWidth=(h===0?1.17:.58)*foil;
       ctx.strokeStyle=color(h===0?57:29,(h===0?.59:.31)*foil);ctx.stroke();
     }
   }
   if(k===1){
     for(let i=0;i<3;i++){
       fin(.18+i*.084,1,.36-.045*i,.054,.256-.043*i,i,true);
       fin(.16+i*.08,-1,.29-i*.051,.051,.198-.022*i,i+1,true);
     }
   }else if(k===3){
     fin(.14,1,.33,.156,.304,1,false);
     fin(.21,-1,.36,.115,.265,3,false);
     fin(.45,-1,.59,.031,.133,5,false);
   }else{
     const count=k===4?9:k===2?3:6;
     for(let i=0;i<count;i++){
       const n=i/count;
       fin(.201+n*.39,-1,k===4?.126:.18,.026+.012*sin(i*4.1),(.149-.089*n)*(k===2?.55:1),i,false);
     }
     if(k!==0)fin(.256,1,.311,.112,.147,3,false);
     for(let i=0;i<(k===0?5:2);i++)fin(.29+i*.054,1,.47-i*.06+.021*sin(i*2),.037-i*.004,.08+i*.021,i,false);
   }
   ctx.restore();
  }
  return {draw,clear};
 };
})();

;
// The crossing. The animal turns into the dark above the nave.
// Its roots leave before its tips know that the water has turned.
window.Passage=(()=>{
 'use strict';
 const {sin,cos,PI,min,max,abs,sqrt,round,exp,ceil}=Math;
 const T=2*PI,step=(a,b,x)=>{const u=max(0,min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
 const n=112,rows=[],atlas=typeof Image==='function'?new Image():null;
 const pitch=1380,height=119;
 if(atlas){
  atlas.onload=()=>{
   try{
    const c=document.createElement('canvas');c.width=pitch;c.height=height;
    const g=c.getContext('2d',{willReadFrequently:true});
    g.drawImage(atlas,0,0,pitch,height);
    const data=g.getImageData(0,0,pitch,height).data;
    for(let j=0;j<7;j++){
     const pixels=new Uint32Array(pitch*height);
     const lum=[.36,.52,.69,.88,1.05,1.24,1.49][j],depth=1-j/6;
     for(let i=0;i<pixels.length;i++){
      const k=i*4,t=(i/pitch)|0;
      if(data[k+3]<97)continue;
      const a=(t-59)/40,shine=max(0,1-abs(a+.90)*5.3)*(.51+.49*cos(i*.79))*lum;
      const r=min(230,3+data[k]*lum+24*shine)|0;
      const b=min(250,depth*11+data[k+2]*lum*.87+46*shine)|0;
      const h=min(250,depth*8+data[k+1]*lum+45*shine)|0;
      pixels[i]=0xff000000|(b<<16)|(h<<8)|r;
     }
     rows.push(pixels);
    }
   }catch{rows.length=0}
  };
  atlas.src='undertow/traces.webp';
 }
 function train(){
  let seed=282464;
  const R=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const arr=[];
  function add(lane,start,length,reach,body,phase,twist,bend,arc,flash){
    arr.push({lane,start,length,reach,body,phase,twist,bend,arc,flash,
      width:1.23+R()*.19,rate:1.31+R()*.86,mark:R()*976,swim:8.13+R()*3.92,
      shift:R()*T,flip:R()>.5?1:-1});
  }
  for(let tier=0;tier<2;tier++){
   const N=tier===0?10:7;
   for(let j=0;j<N;j++){
    const exit=R();
    add(tier,1.9+.66*R()+tier*.18,1.44+R()*.69,1.03+.73*exit,
      (tier?.071:.037)*(.64+.74*R()),T*R(),.48+.44*R(),.68+.16*R(),
      (R()>.5?1:-1)*(2.3+4*R()),tier*2);
   }
  }
  add(2,2.04,2.14,1.89,.118,1.89,.65,.78,4.7,2);
  add(2,2.46,1.91,1.29,.136,2.86,.81,.64,-5.2,3);
  add(2,2.2,2.58,1.77,.089,5.91,.57,.73,3.9,2);
  add(2,2.81,2.03,1.83,.126,.72,.93,.75,-4.8,3);
  add(3,2.18,2.06,1.82,.191,4.81,.71,.68,4.24,4);
  add(3,2.76,2.39,1.63,.172,1.27,.67,.73,-4.83,4);
  return arr;
 }
 const clutch=train();
 return function Passage(canvas){
  const g=canvas.getContext('2d',{alpha:true});
  let w=0,h=0,D=0,clean=true,out,pix,rest=false;
  const ax=new Float32Array(n+1),ay=ax.slice(),rad=ax.slice(),ux=ax.slice();
  const lx=ax.slice(),rx=ax.slice(),ly=ax.slice(),ry=ax.slice(),sh=ax.slice();
  function clear(){
    if(clean)return;
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.clearRect(0,0,w,h);clean=true;rest=false;
  }
  // Each cut of skin follows its own two banks. Carrying the grain around
  // the tight bends keeps the cups rooted even where a tip curls back on itself.
  function ribbon(str){
   const mirror=str.flip;
   for(let j=1;j<=n;j++){
    const a=j-1;
    const lim=rad[a]*1.55;
    if((ax[j]<-lim&&ax[a]<-lim)||(ay[j]<-lim&&ay[a]<-lim)||(ax[j]>w+lim&&ax[a]>w+lim)||(ay[j]>h+lim&&ay[a]>h+lim))continue;
    const p0=lx[a],p1=ly[a],p2=rx[a],p3=ry[a],p4=lx[j],p5=ly[j],p6=rx[j],p7=ry[j];
    const bottom=min(h-1,(max(p1,p3,p5,p7)+.4)|0),top=max(0,ceil(min(p1,p3,p5,p7)-.4));
    if(bottom<top)continue;
    const left=max(0,ceil(min(p0,p2,p4,p6)-.4)),right=min(w-1,(max(p0,p2,p4,p6)+.4)|0);
    if(left>right)continue;
    let vecx=ax[j]-ax[a],vecy=ay[j]-ay[a];
    const length=sqrt(vecx*vecx+vecy*vecy)||.001;
    vecx/=length;vecy/=length;
    const nx=vecy,ny=-vecx,mid=(rad[a]+rad[j])*.5,rl=max(.1,mid*1.51);
    const spread=max(1,mid*1.6),r0=1/(rad[a]*3.02),r1=1/(rad[j]*3.02);
    const ax0=(p2-p0)*r0,ay0=(p3-p1)*r0,ax1=(p6-p4)*r1,ay1=(p7-p5)*r1;
    const q=(ux[j]-ux[a]),f=ux[a];
    const sample=rows[sh[j]|0],ink=0xff191413;
    const mul=mirror*58.9/rl;
    for(let y=top;y<=bottom;y++){
     let L=left,R=right;
     if(abs(vecx)>.018){
      const minx=ax[a]-(y-ay[a])*vecy/vecx,maxx=minx+length/vecx;
      const slack=.9+max(abs(ax0*vecx+ay0*vecy),abs(ax1*vecx+ay1*vecy))*spread;
      L=max(left,(min(minx,maxx)-slack/abs(vecx))|0);R=min(right,ceil(max(minx,maxx)+slack/abs(vecx)));
     }
     const z=y*w;
     let v=(L-ax[a])*nx+(y-ay[a])*ny,front=(L-ax[a])*ay0-(y-ay[a])*ax0;
     let back=(ax[j]-L)*ay1-(ay[j]-y)*ax1;
     for(let x=L;x<=R;x++,v+=nx,front+=ay0,back-=ay1){
      if(front<-.36||back<-.36||pix[z+x])continue;
      if(abs(v)>rl)continue;
      const t=front/max(.001,front+back);
      const U=f+t*q;
      const X=U<1378?U|0:U<2756?(2756-U)|0:abs((U+1378)%2756-1378)|0;
      if(!sample){if(abs(v)<mid)pix[z+x]=ink;continue}
      const Y=(59+v*mul)|0,c=sample[Y*pitch+X];
      if(c)pix[z+x]=c;
     }
    }
   }
  }
  function distribution(o,wide){
    // Integrate projected arclength when each station crosses the glass.
    // Freeze those coordinates, preserving the changing foreshortening later.
    const mat=new Float32Array(n+1);mat[0]=o.mark;
    const X=w*o.length*(wide?.997:1.192),Y=h*o.reach*1.78,sd=D*o.body*1.133;
    for(let j=1;j<=n;j++){
     const u=j/n,t=o.start+(.62+u*1.71)/1.076,rate=t*o.rate;
     const wave=sin(o.swim*u-rate+o.phase),p=o.shift;
     const sway=.5*sin(14*u-1.13*rate+p)+.22*cos(21*u-rate*.93+o.phase);
     const bend=.092+1.77*exp(-u*3.52)+o.twist*(wave+.51*sway);
     const chord=sqrt(X*X*cos(bend)**2+Y*Y*sin(bend)**2);
     const radius=sd*(1-u)*(1.04-.56*u);
     const dist=41*chord/max(radius,.14*sd)/n;
     const base=(488+2004*u+1641*u*u)*(wide?1.19:1)/n;
     mat[j]=mat[j-1]+.33*base+.67*min(73,dist);
    }
    return mat;
   }
   function limb(o,t,wide){
    const dt=t-o.start;if(dt<-.19)return;
    const offset=o.shift,phase=o.phase;
    if(w!==o.lastW||h!==o.lastH){
      o.skin=distribution(o,wide);o.lastW=w;o.lastH=h;
    }
    const pull=step(3.82,5.68,t);
    ax[0]=w*(1.16-1.076*dt-.62*pull);
    ay[0]=h*(-.326-.067*cos(offset)-.34*pull);
    const size=D*o.body*1.133*(1+.063*sin(t*1.9+phase));
    const rate=t*o.rate;
    let far=-10,near=w+10,low=0;
    for(let j=0;j<=n;j++){
     const u=j/n,tail=1-u;
     const lilt=sin(o.swim*u-rate+phase);
     const sway=.5*sin(14*u-1.13*rate+offset)+.22*cos(21*u-rate*.93+phase);
     const twist=o.arc*(1+.31*sin(2.47*t+offset))*step(o.bend,1.05,u);
     const ang=.092+1.77*exp(-u*3.52)+o.twist*(lilt+.51*sway)+twist-.23*pull;
     if(j>0){
       ax[j]=ax[j-1]+cos(ang)*o.length*w/n*(wide?.997:1.192);
       ay[j]=ay[j-1]+sin(ang)*o.reach*h/n*1.78;
     }
     const scale=1+.075*sin(21*u-6*t+offset)+.049*lilt;
     const radius=.38+size*tail*(1.04-.56*u)*scale;
     rad[j]=radius;
     ux[j]=o.skin[j];
     far=max(far,ax[j]+radius*1.47);near=min(near,ax[j]-radius*1.47);low=max(low,ay[j]+radius*1.47);
     sh[j]=o.flash+(o.lane===3?1.49+.98*sin(rate-4*u):.85+.83*sin(5*u+offset-rate));
    }
    if(far<=0||near>w||low<=0)return;
    for(let j=0;j<=n;j++){
     const l=max(0,j-1),r=min(n,j+1),dx=ax[r]-ax[l],dy=ay[r]-ay[l];
     const k=rad[j]*1.51/(sqrt(dx*dx+dy*dy)||.00001);
     lx[j]=ax[j]+dy*k;ly[j]=ay[j]-dx*k;
     rx[j]=ax[j]-dy*k;ry[j]=ay[j]+dx*k;
    }
    ribbon(o);
  }
  function draw(t,W,H,quiet=false){
    if(t<1.8||t>=5.8||W<=0||H<=0){clear();return}
    const scale=min(1.36,sqrt(170000/(W*H)),969/max(W,H));
    const a=round(W*scale),b=round(H*scale);
    if(w!==a||h!==b){
      rest=false;
      canvas.width=w=a;canvas.height=h=b;D=min(w,h);
      out=g.createImageData(w,h);pix=new Uint32Array(out.data.buffer);
    }
    if(!quiet||!rest){
      pix.fill(0);
      for(let j=clutch.length-1;j>=0;j--)limb(clutch[j],quiet?3.43:2.17+.69*(t-1.98),w>h);
      rest=quiet;
    }
    g.putImageData(out,0,0);
    const fade=step(1.8,quiet?3.03:2.17,t)*(1-step(quiet?4.2:5.28,5.78,t));
    if(fade<1){
      g.globalCompositeOperation='destination-out';g.globalAlpha=1-fade;
      g.fillStyle='#000';g.fillRect(0,0,w,h);g.globalAlpha=1;g.globalCompositeOperation='source-over';
    }
    clean=false;
  }
  return {draw,clear};
 };
})();
;
;
// Black impression of the engraved moon and the ruled sea from the title.
// The water returns an impossible reflection. Its rings run the other way.
window.Eclipse=function(canvas) {
 const g=canvas.getContext('2d',{alpha:true});
 const {min,max,cos,sin,PI,exp,sqrt,abs,floor,pow}=Math,TAU=2*PI;
 let seed=9971749;
 const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const sat=x=>min(1,max(0,x)),ink=a=>'rgba(234,234,232,'+sat(a)+')';
 const marks=Array.from({length:433},()=>[rng(),rng(),rng(),rng()*TAU]);
 const disk=document.createElement('canvas');disk.width=disk.height=308;
 const m=disk.getContext('2d'),field=m.createImageData(308,308);
 // Cut an oblique crescent into a textured sphere. Progressively finer cuts
 // follow the limb. The dark side of the moon holds a second horizon.
 for(let j=0,k=0;j<308;j++) for(let i=0;i<308;i++,k+=4){
   const u=(i-153.5)/152,v=(j-153.5)/152,d=u*u+v*v;
   if(d>1)continue;
   const z=sqrt(1-d),a=u*.57+v*.82,b=u*.82-v*.57;
   const s=b*.98-.20*z-.18*a;
   const maria=.4*sin(13*b+sin(v*10)+3*sin(4*u))+.2*cos(42*a+2*sin(u*15))+rng()*.5;
   const hair=sin((a+z*.31)*132+sin(12*b)*.48+1.34*maria);
   const hatch=sin(141*b-7*z+1.3*maria);
   const l=sat(.074+1.22*s+.15*maria);
   let q=.014+.084*(1-z)+sat(l*1.28+(hair-.73)*.57)*(.82+.18*hatch)+.032*rng();
   if(s<0)q*=.56;
   q+=.56*sat(1-z*6.5)+.024*(hair+hatch);
   field.data[k]=field.data[k+1]=field.data[k+2]=sat(q)*242;field.data[k+3]=255;
 }
 m.putImageData(field,0,0);
 const path=(w,a)=>{g.lineWidth=w;g.strokeStyle=ink(a);g.stroke()};
 function draw(t,w,h,still){
   if(still)t=2.37;
   const f=min(2,1700/max(w,h),sqrt(1310000/(w*h)));
   const W=Math.round(f*w),H=Math.round(f*h);
   if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
   g.setTransform(f,0,0,f,0,0);g.globalAlpha=1;g.fillStyle='#020203';g.fillRect(0,0,w,h);
   const wide=h<=520&&w>h*1.18;
   const x=wide?w*.213:w*.5,y=wide?h*.418:h*(h<650?.132:.152);
   const r=wide?min(w*.072,h*.139):min(w*.127,h*(h<650?.063:.068));
   const shore=y+r*1.32;
   g.save();g.beginPath();g.rect(0,0,w,shore);g.clip();
   const sky=g.createRadialGradient(x,y,r*.34,x,y,r*5.5);
   sky.addColorStop(0,'#59595a');sky.addColorStop(.15,'#2b2b2c');sky.addColorStop(.6,'#101011');sky.addColorStop(1,'#040405');
   g.fillStyle=sky;g.fillRect(0,0,w,shore+1);
   // Twisted linework on the sky, in the direction of the title's hatching.
   for(let i=-shore;i<=w+shore;i+=4.8){
     g.beginPath();
     for(let j=0;j<shore+7;j+=6){
       const u=i-j*.62,dd=((u-x)**2+(j-y)**2)/(r*r);
       g.lineTo(u+r*.65*exp(-.10*dd)*sin(dd*.21+t*.6)+1.1*cos(i*.06+j*.15+t*.47),j);
     }
     path(.75,.084);
   }
   for(const [u,v,d,p] of marks){
     const a=.4+.6*d*d,px=u*w,py=v*shore;
     g.fillStyle=ink(a*(.7+.3*sin(t*.96+p)));g.fillRect(px,py,a,a);
     if(d>.972){g.fillRect(px-.9,py+.35,2.8,.45);g.fillRect(px+.24,py-1.2,.55,3.2)}
   }
   // Interlaced ripples open and contract, as if the light itself were inhaling.
   const amplitude=r*.023,breath=.64+.34*sin(t*.64);
   for(let i=0;i<66;i++){
    const a0=i*.073;
    const scale=1.065+a0+a0*a0*.095;
    g.beginPath();
    for(let k=0;k<=144;k++){
      const a=k*TAU/144,phase=6.9*a0-t*.98;
      const warp=(1-exp(-a0*2.1))*(.65+.35*breath);
      const rad=r*scale+amplitude*warp*(3.2*sin(2*a+phase)+1.8*cos(7*a+t*.38+a0*3)+1.16*sin(a*11-a0*1.4+t*.33)+.5*sin(21*a+t+a0));
      const xx=x+rad*cos(a),yy=y+rad*sin(a);
      if(!k)g.moveTo(xx,yy);else g.lineTo(xx,yy);
    }
    path(max(.59,min(1.33,r*.022))*(1+.29*sin(3.2*a0-t)),exp(-.46*a0)*(.43+.25*sin(phaseFor(i,t))+.19*cos(i*1.32-t*.69)));
   }
   for(let i=0;i<260;i++){
    const a=i*TAU/260,k=i%10===0?.275:i%2===0?.092:.049;
    const r1=r*(1.095+.027*sin(6*a+.48*t));
    g.beginPath();g.moveTo(x+cos(a)*r1,y+sin(a)*r1);g.lineTo(x+cos(a)*(r1+k*r),y+sin(a)*(r1+k*r));path(.72,.62);
   }
   g.drawImage(disk,x-r*1.014,y-r*1.014,r*2.028,r*2.028);
   g.beginPath();g.arc(x,y,r,0,TAU);path(.97,.98);
   g.restore();
   g.fillStyle=ink(.53);g.fillRect(0,shore,w,.88);
   const depth=wide?h-shore:min(r*2.2,h-shore);
   for(let i=0;i<84;i++){
    const p=i/84,dy=(.38*p+.62*p*p)*depth,b=1-p;
    const cy=shore+dy;
    if(cy>h)break;
    g.beginPath();
    for(let k=0;k<=w+6;k+=5){
     const wave=sin(k*.098+1.51*t+dy*.41)+.46*sin(k*.23-t*.81-i*.53)+.72*cos(k*.044+.35*i+.62*t);
     g.lineTo(k,cy+(.36+1.18*p)*wave);
    }
    path(min(1.14,.38+1.27*p),b*b*(.34+.24*sin(i*1.58+t*.62)));
    const w1=(r*(.13+.75*p+.16*sin(43*p+t)))*(.54+.37*cos(4.36*i+t));
    const x0=x+r*(.104+.24*sin(i*.628+t*1.31)+.49*p*sin(1.903*i+t*.61));
    g.beginPath();g.moveTo(x0-w1,cy);g.lineTo(x0,cy+.53*cos(i));g.lineTo(x0+w1,cy);path(.62+1.25*p,b*b*.97);
   }
   // Set the print into black paper, leaving threads of foam at the foot.
   if(!wide){
    for(let i=0;i<41;i++){
     g.beginPath();
     for(let j=0;j<=w+8;j+=6){
      const u=j/w-.5,phase=i*.28+t*.42+u*7;
      const edge=pow(abs(2*u),2.6);
      g.lineTo(j,h-2.82*i+h*.059-h*.29*edge*(.56+.16*cos(phase)+.08*cos(phase*2.3))+.058*h*sin(phase*.55));
     }
     path(.68,.075+.052*sin(i*.3+t));
    }
   }
 }
 function phaseFor(i,t){return i*.58-.88*t+.2*sin(t*.34)}
 return {draw};
};
;
;
// Wrack bound to the altar. Six reliefs grown from the same blades as the
// descent. A continuous shear along each stipe lets the tips trail a swipe.
window.Fronds=(()=>{
 'use strict';
 const {sin,cos,min,max,hypot,PI}=Math, W=420,H=988;
 const sat=x=>min(1,max(0,x)),ramp=(a,b,x)=>{const v=sat((x-a)/(b-a));return v*v*(3-2*v)};
 // A single decoded resource for both the knots and the returning thicket.
 let loaded=false,atlas=null;
 if(typeof Image==='function'){
   atlas=new Image();
   atlas.onload=()=>{loaded=true};
   atlas.src='undertow/wrack.webp';
 }
 const lines=[
 // knot, relief, x, y, rotation, span, thickness, phase
 [2,3,.21,.48,.32,1.68,.85,2.8],[2,4,.54,.50,-.21,1.48,.92,4.9],[2,1,.80,.44,.45,1.49,.86,5.7],
 [1,2,.51,.69,1.12,1.61,1.00,3.9],[1,5,.47,.31,1.91,1.61,1.11,.4],
 [0,3,.54,.51,.84,1.89,.73,2.5],[0,0,.59,.57,-.74,1.78,1.03,0],[0,4,.44,.45,.83,1.80,.86,1.8]];
 let seed=1630037;
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const dust=Array.from({length:80},()=>[rand(),rand(),rand(),rand()*6.28]);
 return function Fronds(canvas){
  const g=canvas.getContext('2d',{alpha:true});
  let w=0,h=0,dim=0,shadow=null,light=null;
  function clear(){
   g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;
   g.clearRect(0,0,canvas.width,canvas.height);
  }
  function stage(x,y,area){
   const scale=min(window.devicePixelRatio||1.7,2,Math.sqrt(area/max(x*y,1)),1500/max(x,y,1));
   const a=max(1,Math.round(x*scale)),b=max(1,Math.round(y*scale));
   if(canvas.width!==a||canvas.height!==b||!w||!h){
    canvas.width=w=a;canvas.height=h=b;dim=min(w,h);
    g.imageSmoothingQuality="low";g.setTransform(w,0,0,h,0,0);
    shadow=g.createRadialGradient(.5,.5,.1,.5,.5,.65);
    shadow.addColorStop(0,'#03060642');shadow.addColorStop(.7,'#091b1869');shadow.addColorStop(1,'#030705be');
    light=g.createRadialGradient(.5,.51,.059,.5,.51,.721);
    light.addColorStop(0,'#03090afa');light.addColorStop(.34,'#03080ae5');
    light.addColorStop(.62,'#0c181581');light.addColorStop(.84,'#040a091f');light.addColorStop(1,'#010503bb');
   }
   clear();
  }
  function wash(c,a){
   if(a<=0)return;
   g.setTransform(w,0,0,h,0,0);g.globalAlpha=min(1,a);g.fillStyle=c;g.fillRect(0,0,1,1);
  }
  function blade(id,x,y,a,L,B,phase,t,drag,alpha=1,n=10){
   if(alpha<.01||!loaded)return;
   const u=cos(a),v=sin(a),ox=W*(id%3),oy=id<3?0:H;
   n=min(n,5);
   const speed=t*(.72+.13*sin(phase))+phase;
   const f=p=>B*(.035*sin(6.8*p-speed)+.024*cos(3.8*p+speed*.82))+drag*L*sin(3.47*p+.7*sin(phase));
   g.globalAlpha=alpha;
   let x0=f(0);
   for(let j=0;j<n;j++){
    const x1=f((j+1)/n),dh=L/n,dx=(x1-x0)/dh,F=x0-B*.5,G=L*(j/n-.5);
    g.setTransform(u,v,dx*u-v,dx*v+u,x+F*u-G*v,y+F*v+G*u);
    g.drawImage(atlas,ox,oy+j*H/n,W,H/n,0,0,B,dh+.82);
    x0=x1;
   }
  }
  function flecks(t,alpha,jet,pale){
   if(alpha<.01)return;
   g.setTransform(1,0,0,1,0,0);
   g.fillStyle=pale?'#aad5bc':'#dcbe82';
   for(let i=0;i<dust.length;i++){
    const [a,b,c,f]=dust[i],s=dim*(.0009+.0039*c*c),q=f+t*(c+.4);
    const x=w*(a+.038*sin(q)+jet*.09*cos(f)),y=h*((b+.03*cos(q*.66)-t*(.009+.014*c)-jet*.14+1e4)%1);
    g.globalAlpha=alpha*(.04+.42*c)*(.68+.32*sin(2*q));
    g.fillRect(x,y,s,s*.72);
   }
  }
  function draw(t,x,y,clears=[0,0,0],quiet=false,directions){
   stage(x,y,306000);
   const total=3-clears[0]-clears[1]-clears[2];
   if(total<=0)return;
   if(quiet)t=1;
   const fade=min(1,total),energy=quiet?0:Math.abs(sin(total*PI));
   wash('#02110f',(.19+.122*total)*fade);
   for(const [i,id,ax,ay,ang,len,b,ph] of lines){
    const value=sat(clears[i]);
    if(value>=1)continue;
    const d=directions?.[i]??(i===1?1:-1);
    let dx=typeof d==='number'?d:d[0]??d.x??-1,dy=typeof d==='number'?0:d[1]??d.y??0;
    const mag=hypot(dx,dy)||1;dx/=mag;dy/=mag;
    const p=quiet?0:ramp(0,1,value),surge=sin(p*PI);
    const A=ang+.026*cos(ph+t*.86)+surge*.31*sin(ph+1);
    const lift=(dx*cos(ang)+dy*sin(ang))*surge;
    const pos=p*(1.18+.25*cos(ph));
    const X=w*(ax+.009*cos(t+ph)+pos*dx),Y=h*(ay+.009*sin(t*.68+ph)+pos*dy);
    const height=len*dim;
    blade(id,X,Y,A,height,dim*b*(.59-.13*surge),ph,t,lift*.147,1-ramp(quiet?0:.49,1,value));
   }
   wash(shadow,.66*fade);
   flecks(t,fade*(.71+.29*energy),energy,false);
   g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;
  }
  function curtain(t,x,y,progress,quiet=false){
   stage(x,y,280000);
   const p=sat(progress);if(!p)return;
   if(quiet)t=2.7;
   const sweep=quiet?1:p,veil=quiet?ramp(0,.88,p):1;
   wash('#040b0d',ramp(.04,.90,p));
   for(let level=0;level<2;level++){
    for(let edge=0;edge<4;edge++){
     const axis=edge%2===0,sign=edge<2?-1:1,reach=axis?w:h,span=axis?h:w;
     const count=1;
     for(let j=0;j<count;j++){
       const n=edge*3+level*9+j;
       const ph=n*2.38+level*1.8;
       const rise=ramp(.02+(n%5)*.028,.79+.11*sin(ph),sweep);
       if(rise<=0)continue;
       const curl=sin(rise*PI);
       const location=level?.42:.238;
       const dd=sign*(location+(1-rise)*(.42+.53*span/reach)+.017*sin(ph+.62*t)-.14*curl);
       const X=axis?w*(.5+dd):w*.5,Y=axis?h*.5:h*(.5+dd);
       const A=(axis?0:PI/2)+.20*cos(ph)+.047*sin(.63*t+ph)+sign*curl*.31;
       const ratio=span*(level?1.4:1.55);
       blade((edge*5+j*2+level)%6,X,Y,A,ratio,min(span*.58,reach*.82),ph,t,-sign*curl*.075,veil*(level?.96:.87),level?5:4);
     }
    }
    if(level===0)wash('#00120e',.39*veil*ramp(.12,.85,sweep));
   }
   // Several fronds drift into the near field before the trunk
   // of the kelp closes. The thinner tips cut across rows of suckers.
   const pull=ramp(.06,.186,p)*(1-ramp(.40,.71,p));
   if(pull>.001){
      const cross=quiet?.4:ramp(2.4,4.96,t),ss=min(w,h),wide=w>h;
      for(let i=0;i<5;i++){
        const side=i%2?1:-1,alpha=(i<2?.86:.71)*pull;
        const phase=i*1.97+4.5;
        const x=w*(.5+side*(.59-(i===4?.44:i<2?.22:.11)*pull+.065*cos(phase+t*1.41))) +.18*w*(.5-cross);
        const y=h*(.5+.25*sin(phase+cross));
        const a=side*.28+sin(phase+t*1.54)*.19+(i%2?PI:0)+.34*cross;
        const len=h*(wide?1.91:1.72);
        blade((i*5)%6,x,y,a,len,ss*(wide?.34:.30),phase,t,side*.102,alpha);
      }
   }
   wash(light,veil*ramp(.07,.94,sweep));
   flecks(t,.89*veil*ramp(.25,.98,sweep),sin(sweep*PI),true);
   g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;
  }
    // The opening fronds occupy the entire lens. Peel one distance layer
  // per stroke. The blades at the edge travel last and overshoot their roots.
  function bind(t,x,y,clears=[0,0,0],quiet=false,directions){
   stage(x,y,375000);
   const left=3-clears[0]-clears[1]-clears[2];
   if(left<=0)return;
   if(quiet)t=2.1;
   const vertical=h>=w;
   const span=vertical?w:h,reach=vertical?h:w;
   const fade=min(1,left);
   wash('#020d0d',.33*fade);
   for(let layer=2;layer>=0;layer--){
    const k=clears[layer],side=directions[layer]||1;
    if(k>=1)continue;
    const n=layer===2?5:4;
    for(let j=0;j<n;j++){
     const seed=layer*17+j*29.331,p=ramp(.035*j,.82+.049*j,k);
     const wave=quiet?0:sin(PI*p);
     const c=(j+.5)/n+.05*cos(seed+.59*t);
     const long=.49+.094*sin(seed*2+.39*t);
     const u=(vertical?c:long)*w+(quiet?0:side*p*(w+.47*h));
     const v=(vertical?long:c)*h+.19*wave*h*cos(seed);
     const flow=.12*sin(.47*t+seed)+.036*cos(.7*t+seed)*sin(seed*1.42);
     const ang=(vertical?0:PI*.5)+(layer===2?.12:layer===1?-.44:.55)+flow+wave*side*.32+((j+layer)%2?PI:0);
     const thickness=span*(.47+.23*sin(seed*3.3+1.2)**2)+reach*.088;
     blade((j+layer*2)%6,u,v,ang,reach*(1.39+.26*sin(seed)),thickness,seed,t,side*wave*.135,(layer===2?.85:1)*(1-ramp(quiet?0:.52,1,p)));
    }
    if(layer)wash('#07100d',(.16+.053*sin(t*.54+layer))*(1-k));
   }
   wash(shadow,.61*fade);
   flecks(t,fade,quiet?0:sin(PI*left)**2,false);
   g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;
  }

  return {bind,draw,curtain,clear};
 }
})();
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
(()=>{
'use strict';
const creatures=[
 {name:'The Cathedral Sleeper',where:'The drowned acropolis',line:'The city was built over an eye. They thought it was a well.',
 tale:['A bell rings on the other side of the pupil.','The singer is one arch closer.','Your breath returns as a second voice.','Its fingers touch the inside of the glass.','The bell falls silent.'],
 escape:'A breath lifts the cathedral. Slip past the spires.',end:'The abbey on the hill has opened the same window.'},
 {name:'The Sexton',where:'The cemetery road',line:'The gravedigger is still at work. Tonight, the graves are empty.',
 tale:['A buttress lifts out of the silt.','A second foot finds the road.','The graves are one step nearer.','Its shadow covers the last tomb.','A path opens between its feet.'],
 escape:'Stone feet part. A current pours out of the tombs.',end:'On the shore, eight long furrows end at the tide line.'},
 {name:'The Hollow Saint',where:'The processional way',line:'Every statue faces the mouth. Every fish swims away.',
 tale:['A shoal swims backwards.','The tide changes direction.','The saints begin to hum.','The water stills between breaths.','The great throat opens.'],
 escape:'Its breath reverses. Ride the outgoing tide.',end:'Something sings beneath the harbour. The bells answer.'},
 {name:'The Mourning Veil',where:'The chapel of glass',line:'The last of the stained glass is warm. Watch it breathe.',
 tale:['A vein of colour stirs.','The window folds inwards.','The altar falls into shadow.','One wing brushes the vault.','Daylight slips through the glass.'],
 escape:'In the wake of a wing, the sea rises through the roof.',end:'A red shadow crosses the sun. There are no clouds above you.'},
 {name:'The False Harbour',where:'The sunken quay',line:'Five lamps lead the lost home. The sixth belongs to something else.',
 tale:['One lamp goes dark.','The quay moves in the current.','Three lamps remain.','Something taller than the spires moves in the fog.','Only the lure is left.'],
 escape:'The last light draws it away. Rise past the bell tower.',end:'For a moment, the lighthouse bends towards you.'}
];
const $=id=>document.getElementById(id),vis=(id,b)=>{$(id).hidden=!b},txt=(id,str)=>{$(id).textContent=str};
const names=Floats.map(c=>c[0]),colors=Floats.map(c=>c[2]);
const KEY0='cthulhooThalassopolisCallV2';
let rules='reef';

let KEY=KEY0+'-'+rules;
let storeOK=true,saved={};
try{
 const data=harbour.store.getItem(KEY);
 if(data)saved=JSON.parse(data)||{};
 else{
   // Keep previously earned Insight on a shared origin without carrying
   // over incompatible six-row boards or their undo histories.
   const v1=JSON.parse(harbour.store.getItem('cthulhooThalassopolisCallV1-reef')||'null');
   if(v1){
     saved={total:Number(v1.total)||0,day:v1.day,cfg:v1.cfg};
     if(v1.last){const {day,practice,chosen,n,seals,points}=v1.last;saved.last={day,practice,chosen,n,seals,points}}
   }
 }
 if(saved.active?.grid?.b?.length!==81)delete saved.active;
}catch{storeOK=false}
const cfg=Object.assign({mode:0,low:0,fog:1,etch:true,tear:true,reduced:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false,vibrate:false},saved.cfg||{});
let audio=false,day=Tide.day(),today=Tide.rotate(day),chosen=today,run=null,stage='menu',held=-1,to=-1,locked=false,waiting=0,night=0,flash=0;
let lampView=false,inspecting=false,explicitMute=false;
function ring(){
  if(!audio&&!explicitMute)sound(true);
  if(cfg.reduced)note('nave',0);
}
const gl=window.createAbyss($('theatre'),ART,()=>{inspecting=false;syncInspection()});
function syncInspection(){
  const inDive=stage==='peek'&&run?.seals>0;
  const offered=!(stage==='peek'&&run?.seals===4)&&(((stage==='gallery'||inDive)&&chosen===0&&gl.canInspect())||(chosen===4&&(stage==='gallery'||stage==='peek')));
  document.body.classList.toggle('sleeperGallery',offered);
  document.body.classList.toggle('eyeview',inspecting);
  vis('inspect',offered);
  vis('event',!inspecting);
  vis('replayBlink',inspecting&&!cfg.reduced);
  vis('blinkCue',inspecting&&!cfg.reduced);
  vis('sealName',!!(inDive&&inspecting));
  if(inDive&&inspecting)txt('sealName',['First seal','Second seal','Third seal','Fourth seal'][run.seals-1]+'  ·  '+depths[run.seals]+' m');
  if(stage==='gallery'||stage==='peek')vis('depth',!offered);
  txt('inspectLabel',(inspecting||lampView)?'Pull back':chosen===4?'See lure':'Look closer');
  $('inspect').setAttribute('aria-pressed',String(inspecting||lampView));
  $('home').setAttribute('aria-label',stage==='peek'?'Return to puzzle':inspecting?'Return to view':'Return to the reef');
}
function inspect(on){
  if(chosen===4)lampView=gl.lamp(on);else inspecting=gl.inspect(on);
  syncInspection();
}
$('inspect').onclick=()=>{clearTimeout(waiting);inspect(!(inspecting||lampView))};
$('replayBlink').onclick=event=>{if(inspecting&&!cfg.reduced){clearTimeout(waiting);ring();gl.blink(event)}};
const bank=()=>{txt('total',(saved.total||0).toLocaleString('en-AU'));$('career').title=storeOK?'Career Insight on this browser':'Session only'};
function write(){
  saved.cfg=cfg;
  try{
    const other=JSON.parse(harbour.store.getItem(KEY)||'null');
    if(other?.day&&(!saved.day||other.day>saved.day)){saved.day=other.day;saved.last=other.last;if(saved.active?.day===other.day)delete saved.active}
    saved.total=Math.max(saved.total||0,other?.total||0);
    // A tab that was last at the shrine yesterday must not erase a newer log.
    if(other?.day===saved.day&&Array.isArray(other?.recent))saved.recent=other.recent;
    harbour.store.setItem(KEY,JSON.stringify(saved))
  }catch{if(storeOK)notice('Local saves are unavailable. This session still works.');storeOK=false}
  bank();
}
function notice(value){clearTimeout(flash);txt('flashnote',value);vis('flashnote',true);flash=setTimeout(()=>vis('flashnote',false),2900)}
function sound(on){
 if(!on){window.Howls.stop();window.Bellow.stop()}
 audio=on;
 try{audio=!!Song.enable(on)}catch{audio=false}
 $('speaker').setAttribute('href',audio?'#i-sound-on':'#i-sound-off');
 $('sound').setAttribute('aria-label',audio?'Mute sound':'Enable sound');
 $('sound').setAttribute('aria-pressed',String(audio));$('aud').checked=audio;
}
function note(event,n){if(audio)Song.note(event,n)}
function vibrate(big=false){if(cfg.vibrate&&!cfg.reduced)try{navigator.vibrate?.(big?[55,65,80]:26)}catch{}}
function prefs(){
 gl.config({fog:cfg.fog,etch:cfg.etch,low:cfg.low,mode:cfg.mode,reduced:cfg.reduced,tear:cfg.tear});
 syncInspection();
 $('fog').value=cfg.fog;Optics.enable(cfg.tear&&!cfg.reduced);
 $('etch').checked=cfg.etch;document.body.classList.toggle('etched',!!cfg.etch);$('mode').value=cfg.mode;$('low').value=cfg.low;$('tear').checked=cfg.tear;$('haptic').checked=cfg.vibrate;
 $('reduce').checked=cfg.reduced;$('tear').disabled=cfg.reduced;$('haptic').disabled=cfg.reduced;
 vis('haprow',!!navigator.vibrate);
 for(const [n,b] of Object.entries({psy:cfg.mode===1,hard:cfg.mode===2,goth:cfg.mode===3,quiet:cfg.reduced}))document.body.classList.toggle(n,b);
 txt('render',(gl.hasGL()?'':'Software view · limited reef motion. ')+(storeOK?'':'Progress lasts for this session. ')+(cfg.reduced?'Camera shake, glitches and vibration are off.':'Hardcore intensifies contrast and camera shake.'));
}
function showPanel(guide){
  if(stage==='peek'||stage==='witness')clearTimeout(waiting);
  prefs();txt('sheetTitle',guide?'How to play':'Atmosphere');vis('effects',!guide);vis('guide',guide);
  if(!$('sheet').open)$('sheet').showModal();
}
$('sound').onclick=()=>{explicitMute=audio;sound(!audio);lastTone=audio};
$('aud').onchange=()=>{explicitMute=!$('aud').checked;sound(!explicitMute);lastTone=audio};
for(const id of ['mode','low','tear','etch','fog','reduce','haptic'])$(id).onchange=()=>{
  cfg[{reduce:'reduced',haptic:'vibrate'}[id]||id]=id==='mode'||id==='low'||id==='fog'?Number($(id).value):$(id).checked;
  prefs();write();if(id==='haptic')vibrate()
};
$('settings').onclick=()=>showPanel(false);
$('instructions').onclick=$('help').onclick=()=>showPanel(true);
$('done').onclick=$('x').onclick=()=>$('sheet').close();
function initLesson(){
 $('lesson').innerHTML=Array(rules==='classic'?5:4).fill(0).map(i=>specimen(i)).join('');
 $('reef').setAttribute('aria-pressed',String(rules==='reef'));
 $('classic').setAttribute('aria-pressed',String(rules==='classic'));
}
function switchRules(mode){
 if(mode===rules||stage!=='menu')return;
 rules=mode;KEY=KEY0+'-'+rules;saved={};
 try{harbour.store.setItem(KEY0,rules);saved=JSON.parse(harbour.store.getItem(KEY)||'{}')||{}}catch{storeOK=false}
 initLesson();menu(chosen);note('select',rules==='classic'?2:1)
}
$('reef').onclick=()=>switchRules('reef');$('classic').onclick=()=>switchRules('classic');
const portraits=creatures.map((c,i)=>{
  let b=document.createElement('button'),p=document.createElement('span');
  b.setAttribute('aria-label',c.name);b.title=c.name;
  p.style.backgroundImage='url('+ART[i]+')';p.style.backgroundSize=['161%','130%','150%','141%','133%'][i];
  p.style.backgroundPosition=['20% 12%','43% 6%','35% 12%','48% 23%','26% 8%'][i];
  b.append(p);b.onclick=()=>{menu(i);note('select',i+1)};$('portraits').append(b);
  return b
});
let cells=[];
$('reliquary').addEventListener('click',ev=>{
 if(ev.target!==$('reliquary')||stage!=='play'||locked||ev.detail===0)return;
 const box=$('board').getBoundingClientRect(),n=9;
 if(!(box.width>0&&box.height>0))return;
 const x=n*(ev.clientX-box.left)/box.width,y=n*(ev.clientY-box.top)/box.height;
 if(!Number.isFinite(x+y)||x<-.29||y<-.29||x>=n+.29||y>=n+.29)return;
 const edge=v=>Math.max(0,Math.min(n-1,Math.floor(v)));
 move(edge(x)+n*edge(y));
});
function mountBoard(){
 const count=run.grid.b.length;
 if(cells.length===count)return;
 $('engraving').innerHTML=Tablet.etch(Math.sqrt(count));$('reliquary').dataset.size=String(Math.sqrt(count));
 $('board').innerHTML='';$('board').dataset.size=String(Math.sqrt(count));
 cells=Array.from({length:count},(_,i)=>{
   let b=document.createElement('button');b.type='button';b.onclick=()=>move(i);$('board').append(b);return b
 });
}
const light={twilight:'#a78c5d',midnight:'#789894',abyss:'#657e7f',hadal:'#647d83',surface:'#7a5810'};
function setZone(){
 const s=run?.seals||0;
 const zone=stage==='menu'||stage==='gallery'?'twilight':stage==='won'?'surface':['hadal','hadal','abyss','midnight','twilight','twilight'][s];
 document.body.dataset.zone=zone;
 Optics.set(chosen,s,stage);
 gl.zone(light[zone]);
}
const setWait=(fn,n)=>{clearTimeout(waiting);waiting=setTimeout(fn,n)};
const depths=['10,924','8,739','6,554','4,370','2,185','0'];
function refreshDate(){day=Tide.day();today=Tide.rotate(day)}
function phase(k){
  clearTimeout(waiting);stage=k;$('route').innerHTML='';$('burst').innerHTML='';setZone();
  const menu=k==='menu',playing=k==='play',won=k==='won',peek=k==='peek'||k==='gallery';
  document.body.dataset.page=menu?'menu':playing?'play':won?'won':'wide';
  vis('lobby',menu);vis('play',playing);vis('result',won);vis('panorama',!menu&&!playing&&!won);
  vis('brand',menu);vis('home',!menu);vis('career',menu||won);vis('depth',playing||peek||k==='dive');
  vis('prev',k==='gallery');vis('next',k==='gallery');
  txt('depth',k==='gallery'?'THALASSOPOLIS':depths[run?.seals||0]+' m');
  if(!won)gl.phase(chosen,k,run?.seals||0);
  lampView=false;inspecting=false;syncInspection();
  if(k!=='play')gl.look(-1);
}
function menu(i){
 refreshDate();chosen=i??today;
 run=null;held=to=-1;locked=false;phase('menu');Song.set(chosen);bank();
 const c=creatures[chosen],daily=chosen===today,done=saved.day===day,ongoing=saved.active?.day===day;
 const stamp=new Date(day+'T12:00:00Z').toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 txt('date',daily?'Daily dive   ·   '+stamp:'Practice   ·   '+c.where);
 txt('which',c.name);txt('loreText',c.line);
 const bell=chosen===0&&gl.canInspect();
 txt('viewLabel',bell?'Ring the bell':chosen===4?'Watch the shoal':chosen===3?'Watch the ray':'See reef');$('viewIcon').setAttribute('href',bell?'#bell':'#watch');
 $('begin').querySelector('span').textContent=daily?(done?'Today’s result':ongoing?'Resume daily dive':'Begin daily dive'):'Begin practice';
 txt('alt',daily?'Practice dive':'Back to daily');
 portraits.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===chosen)));
}
function home(){leave(false)}
$('home').onclick=()=>stage==='peek'?play():inspecting?inspect(false):home();
$('exit').onclick=home;
$('alt').onclick=()=>chosen===today?begin(true):home();
$('gallery').onclick=()=>{panorama(false);if(chosen===4)inspect(true);if(chosen===0&&gl.canInspect()){ring();inspect(true)}};
$('begin').onclick=()=>{if(day!==Tide.day()){home();notice('A new daily dive is ready.');return}
 if(chosen===today&&saved.day===day){run=saved.last;return result(true)}
 begin(chosen!==today)
};
function caption(title,sub,line,label,action){
 txt('district',sub);txt('who',title);txt('story',line);txt('continue',label);$('continue').onclick=action
}
function panorama(inGame){
 if(locked)return;
 phase(inGame?'peek':'gallery');
 const c=creatures[chosen];
 if(inGame&&run.seals===4){caption('The fourth seal','Thalassopolis','Five things were named in the log. This makes six.','Return to puzzle',play);return}
 caption(c.name,c.where,inGame&&run.seals?c.tale[run.seals-1]:c.line,inGame?'Return to puzzle':$('begin').querySelector('span').textContent,()=>inGame?play():$('begin').click());
}
function browse(delta){menu((chosen+delta+5)%5);panorama(false)}
$('prev').onclick=()=>browse(-1);$('next').onclick=()=>browse(1);$('peek').onclick=()=>{if(!untying&&!locked&&stage==='play'){panorama(true);if(run.seals===4)return;if(chosen===4)inspect(true);if(chosen===0&&run.seals&&gl.canInspect()){ring();inspect(true)}}};
function checkpoint(){if(run&&!run.practice){saved.active=run;write()}}
function begin(practice,restart=false){
 let resume=!restart&&!practice&&saved.active?.day===day;
 if(resume)run=saved.active;
 else{
   const seed=restart?run.seed:practice?Math.floor(Math.random()*4294967296):Tide.seed(day);
   run={practice,day,chosen,seed,grid:Tide.create(seed,rules),n:0,seals:0,hist:[]};
 }
 held=to=-1;locked=false;checkpoint();Song.set(chosen);
 play()
}
function play(){
 phase('play');mountBoard();
 txt('kind',(run.practice?'Practice':'Daily')+'   ·   Match 4');
 txt('beast',creatures[chosen].name);draw();answer.seep()
}
function draw(msg,board=run.grid.b){
 const b=board,n=Math.sqrt(b.length);
 $('route').innerHTML=held>=0&&to>=0?Optics.route(n,Tide.path(b,held,to)):'';
 const legal=held>=0?new Set(Tide.reachable(b,held)):null;
 const full=!b.includes(-1)&&!locked;
 for(let i=0;i<b.length;i++){
   const el=cells[i],j=b[i];
   el.className=[j>=0?'full':'',held===i?'picked':held>=0&&j===b[held]?'kin':'',to===i?'to':'',legal?.has(i)?'legal':''].join(' ');
   if(el.dataset.c!==String(j)){
     el.dataset.c=String(j);el.innerHTML=j>=0?specimen(j):'';
     if(j>=0){el.style.setProperty('--sp',colors[j]);el.style.setProperty('--rim',colors[j]+'70');el.style.setProperty('--under',colors[j]+'33')}
   }
   el.setAttribute('aria-label',(j<0?'Empty':names[j])+', row '+(1+Math.floor(i/n))+', column '+(i%n+1)+(to===i?', suggested move':legal?.has(i)?', reachable':''));
   el.setAttribute('aria-pressed',String(held===i));
 }
 txt('depth',depths[run.seals]+' m');
 const bell=chosen===0&&run.seals>0&&gl.canInspect();
 txt('peekLabel',run.seals===4?'See shadow':bell?'Ring bell':chosen===4?'See lure':'Look up');$('peekIcon').setAttribute('href',bell?'#bell':'#watch');
 txt('moves',run.n+(run.n===1?' move':' moves'));txt('sealed',run.seals+' / 5 seals');
 $('seals').innerHTML=[0,1,2,3,4].map(i=>'<i class="'+(i<run.seals?'lit':'')+'"></i>').join('');
 $('incoming').innerHTML=run.grid.next.map(specimen).join('');
 $('incoming').setAttribute('aria-label',run.grid.next.map(i=>names[i]).join(', '));
 const count='four';
 txt('call',full?'Board full. Undo a move or restart.':msg||(held>=0?(legal.size?names[b[held]]+' selected. Tap a marked socket.':'No open path. Choose another stone.'):run.n===0?'Tap a stone, then a marked socket. Match 4.':'Line up '+count+' across, down or diagonally.'));
 $('undo').disabled=locked||!run.hist.length;
 $('hint').disabled=locked||full;$('peek').disabled=locked;vis('retry',full);vis('hint',!full);
 gl.look(held,n);
}
function motion(path){
 if(cfg.reduced)return 0;
 const a=cells[path[0]],p=a.querySelector('.pearl');
 const ms=Math.min(400,90+path.length*24);
 if(!p?.animate)return 0;
 const frames=path.map(i=>({transform:'translate('+(cells[i].offsetLeft-a.offsetLeft)+'px,'+(cells[i].offsetTop-a.offsetTop)+'px)'}));
 a.classList.add('sailing');
 p.animate(frames,{duration:ms,easing:'ease-in-out'});
 return ms;
}
function move(i){
 if(untying||locked||stage!=='play'||!run.grid.b.includes(-1))return;
 const g=run.grid,b=g.b;
 to=-1;
 if(b[i]>=0){held=held===i?-1:i;note('select',b[i]+1);draw();return}
 if(held<0){draw('Tap a carved stone first.');return}
 const a=held,c=b[a],before={...g,b:b.slice(),next:g.next.slice()},prior=run.seals;
 const turn=Tide.turn(g,a,i,5-prior);
 if(!turn){draw('That path is blocked. Tap a marked socket.');return}
 run.n++;held=-1;locked=true;
 if(turn.seals){
   run.seals=Math.min(5,prior+turn.seals);run.hist=[];
 }else{
   run.hist.push(before);if(run.hist.length>60)run.hist.shift();
 }
 if(run.seals<5)checkpoint();else {record();tell('solved',{seals:run.seals})}
 $('hint').disabled=$('peek').disabled=$('undo').disabled=true;
 const ms=motion(turn.path);
 const afterMotion=()=>{
   const after=before.b.slice();after[i]=c;after[a]=-1;
   const tale=turn.seals?creatures[chosen].tale[run.seals-1]:'';
   const clear=(board,pieces,then)=>{
     if(!pieces.length)return then();
     draw(tale,board);
     for(const p of pieces)cells[p.i].classList.add('clearing');
     $('burst').innerHTML=cfg.reduced?'':Tablet.bind(Math.sqrt(board.length),pieces);
     answer.trigger(pieces===turn.clearedBefore?turn.sealsBefore:turn.sealsAfter,prior+(pieces===turn.clearedBefore?0:turn.sealsBefore));note('seal',run.seals);gl.hit(run.seals,colors[pieces[0].c]);vibrate(run.seals===5);
     setWait(()=>{$('burst').innerHTML='';then()},cfg.reduced?60:595)
   };
   const finish=()=>{
     locked=false;
     if(run.seals===5){locked=true;setWait(escape,answer.wait());return}
     draw(tale);
     if(turn.added.length&&!turn.clearedAfter.length)note('contact',run.seals);
     for(let p of turn.added)if(b[p.i]>=0)cells[p.i].classList.add('arrived');
  
   };
   if(!turn.seals)note('move',c+1);setZone();
   clear(after,turn.clearedBefore,()=>{
     if(!turn.clearedAfter.length)return finish();
     const arrived=b.slice();for(const p of turn.clearedAfter)arrived[p.i]=p.c;
     draw('A new stone completes a line.',arrived);note('contact',run.seals);
     for(const p of turn.added)cells[p.i].classList.add('arrived');
     setWait(()=>clear(arrived,turn.clearedAfter,finish),cfg.reduced?70:365)
   });
 };
 if(ms)setWait(afterMotion,ms);else afterMotion()
}
$('undo').onclick=()=>{
 if(untying||locked||stage!=='play'||!run.hist.length)return;
 run.grid=run.hist.pop();held=to=-1;run.n--;draw();checkpoint()
};
$('retry').onclick=()=>{if(!untying&&!locked&&stage==='play'&&!run.grid.b.includes(-1))begin(run.practice,true)};
$('hint').onclick=()=>{
 if(untying||locked||stage!=='play')return;
 const suggestion=Tide.hint(run.grid);if(!suggestion){draw('Undo a move to open a path.');return}
 [held,to]=suggestion;draw('Move the '+names[run.grid.b[held]].toLowerCase()+' to the diamond.');note('select',run.grid.b[held]+1)
};

function record(){
 run.points=Tide.score(run.n);
 if(run.practice)return;
 let other;try{other=JSON.parse(harbour.store.getItem(KEY)||'{}')}catch{}
 if(other?.day===run.day){saved=other;run=saved.last;bank();return}
 if(other?.day>run.day){saved=other;run.practice=true;bank();return}
 // The full board and undo stack are only needed for the last result.
 // Keep the seven latest daily wins as short entries, including the last
 // score from before the Logbook could show them.
 const prior=other?.last?other:saved, previous=Array.isArray(prior.recent)?prior.recent:[];
 const days=new Map();
 for(const win of [run,prior.last,...previous]){
   if(!win||win.practice||!win.points||!win.day||days.has(win.day))continue;
   const {day,chosen,n,points}=win;
   days.set(day,{day,chosen,n,points});
   if(days.size===7)break;
 }
 saved.recent=[...days.values()];
 saved.total=(other?.total||saved.total||0)+run.points;saved.day=run.day;saved.last=run;delete saved.active;write()
}
// Send each *line*, including an arrival or intersection, to the animal.
// The game logic can finish calculating a turn ahead of its visible strikes.
const answer=(()=>{
 const pigment=window.Silt($('backwash')),glass=$('backwash'),host=$('theatre');
 let frame=0,epoch=-1e5,last=-Infinity,number=0,queue=[],drift=false,waiter=0;
 const parts=['theatre','monitor','shade','fx','hud','arrange'];
 function resetPose(){
  window.flourish=0;
  for(const id of parts){const st=$(id).style;st.translate='';st.rotate='';st.scale=''}
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;clearTimeout(waiter);waiter=0;queue=[];
  pigment.clear();glass.hidden=true;epoch=-1e5;number=0;drift=false;resetPose();
 }
 function hit(now,i){
   epoch=now;number=i;drift=i===4;last=-Infinity;
   if(audio)window.Bellow.play(window.Song.rite(),'line',chosen,i);
   glass.hidden=false;
   if(i===5){window.departAt=0;document.body.classList.add('lastSeal')}
 }
 function next(){
   waiter=0;
   if(!visible||stage!=='play'||!queue.length)return;
   const now=performance.now();
   if(now+1<queue[0].at){waiter=setTimeout(next,queue[0].at-now);return}
   const line=queue.shift();hit(now,line.id);
   if(queue.length)waiter=setTimeout(next,Math.max(140,queue[0].at-now));
   if(!frame)update(now);
 }
 function trigger(amount,base){
   if(!amount||base>=5)return;
   const now=performance.now();
   for(let id=base+1;id<=Math.min(5,base+amount);id++){
     const tail=queue[queue.length-1];
     const at=Math.max(now,(tail?tail.at:epoch)+(id===5?920:735));
     queue.push({at,id});
   }
   if(!waiter)next();
 }
 function wait(){
   const now=performance.now();
   return Math.max(0,(queue.length?queue[queue.length-1].at:epoch)+635-now);
 }
 // The last growl is already in progress when the tablet falls.
 function transfer(){
   const now=performance.now();
   if(number!==5)hit(now,5);
   const t=epoch;
   stop();
   return t;
 }
 function seep(){
   if(!run||run.seals!==4||number===4||queue.length||stage!=='play')return;
   // A saved board or returning from the optional close-up.
   stop();number=4;epoch=performance.now()-5300;drift=true;last=-Infinity;
   glass.hidden=false;update(performance.now());
 }
 const strike=(t,a,b,c)=>easeCut(a,b,t)*(1-easeCut(b,c,t));
 function update(now){
   if(!visible||stage!=='play'){stop();return}
   const t=Math.max(0,(now-epoch)*.001),q=cfg.reduced,i=number;
   if(t>=3.72&&!drift&&!queue.length){stop();return}
   const s=strike;
   let force=0,x=0,y=0,roll=0;
   // A flinch, two snaps at the glass, a rising shudder, a four-beat
   // tantrum, then the beginning of the long final cry.
   if(i===1){
     force=.34*s(t,0,.16,.83);x=Math.sin(36*t);y=.6*Math.cos(29*t);roll=.53*x;
   }else if(i===2){
     const a=s(t,0,.15,.52),b=s(t,.41,.63,1.19);
     force=.49*a+.59*b;x=Math.sin(33*t)+.3*(a-b);y=.8*Math.cos(52*t);roll=x-y*.3;
   }else if(i===3){
     force=.79*s(t,0,.76,1.74)+.18*s(t,1.27,1.52,1.93);
     x=.85*Math.cos(17*t+17*t*t);y=Math.sin(28*t+9*t*t);roll=Math.sin(t*15.5+.4);
   }else if(i===4){
     force=.77*s(t,0,.19,.48)+.91*s(t,.33,.55,.82)+1.08*s(t,.68,.95,1.83)+.45*s(t,1.25,1.71,2.47);
     x=.91*Math.sin(45*t)+.34*Math.cos(28*t);y=Math.cos(31*t)+.28*Math.sin(69*t);
     roll=.55*(x-y)+.42*Math.sin(8*t);
   }else if(i===5){
     force=1.25*s(t,0,.17,.53)+1.12*easeCut(.24,.67,t);
     x=Math.sin(39*t)+.35*Math.cos(53*t);y=Math.sin(46*t)+.32*Math.cos(67*t);roll=.65*(x-y);
   }
   const power=q?0:force;
   window.flourish=power*.73;
   if(t<2.8){
    for(const id of parts){
     const board=id==='arrange',amount=board?Math.min(4.6,innerWidth*.009):id==='hud'?6:Math.min(13,innerWidth*.024);
     const st=$(id).style;
     st.translate=power?(amount*x*power).toFixed(2)+'px '+(amount*y*power).toFixed(2)+'px':'';
     st.rotate=power?(power*roll*(board?.21:.98)).toFixed(3)+'deg':'';
     st.scale=power&&!board&&id!=='hud'?String(1+.143*power):'';
    }
   }else if(drift)resetPose();
   if(now-last>=(q?140:t>4?78:42)){
    last=now;
    const w=host.clientWidth||innerWidth,h=host.clientHeight||innerHeight;
    const u=easeCut(.98,3.47,t);
    const fogClock=t*(i===4?.68:1.47)+i*3.282;
    if(i===4&&t>=.66){
      // The fourth blast thins, then the bank of silt creeps back in.
      // This cloud is a child of the creature viewport, behind all 81 stones.
      const ooze=easeCut(2.88,13.38,t),breath=q?0:Math.sin(.61*t)*.034;
      const aperture=.70*u-(.47+breath)*ooze;
      const density=1-.75*u+(.53+breath)*ooze;
      const cx=.52-(q?.13:ooze*(.14+.06*Math.sin(.44*t)));
      pigment.draw(fogClock,w,h,density,aperture,q,cx,h>innerHeight*.88?.45:.32);
    }else if(i===5){
      pigment.draw(fogClock,w,h,.58+.42*easeCut(0,.49,t),.21*(1-easeCut(0,.4,t)),q);
    }else{
      const density=easeCut(0,.31,t)*(1-easeCut(1.42,3.55,t));
      if(t<.69)pigment.lift(fogClock,w,h,density,easeCut(0,.55,t),.18*(1-easeCut(.1,.55,t)),q);
      else pigment.draw(fogClock,w,h,density,u,q);
    }
   }
   frame=requestAnimationFrame(update);
 }
 return {trigger,stop,wait,transfer,seep};
})();

// Nothing about the answering creature, including its name, is exposed on
// the glass until all three knots have left and the cloud starts to settle.
const pull=$('pull'),canopy=window.Fronds($('vines')),shroud=window.Fronds($('wrackEnd'));
const veilAsh=window.HadalAsh($('chaff')),sediment=window.Silt($('bankDust')),glass=$('glassFilm');
let tangles=0,untying=false,vineFrame=0,closingFrame=0,ending=false,endedAt=0,unfurl=0;
const reels=[0,0,0],rippedAt=[-1,-1,-1],dir=[-1,1,-1];
const easeCut=(a,b,x)=>{const v=Math.min(1,Math.max(0,(x-a)/(b-a)));return v*v*(3-2*v)};
const seals=[ $('snag0'),$('snag1'),$('snag2') ];
let coatedAt=0,passing=-1,heldOnGlass=null;
function freeInscription(){
 untying=false;heldOnGlass=null;
 cancelAnimationFrame(vineFrame);vineFrame=0;
 canopy.clear();sediment.clear();vis('glassFilm',false);
 $('board').inert=false;$('arrange').inert=false;$('hud').inert=false;pull.disabled=true;
 document.body.classList.remove('unveiling');
}
function coat(){
 freeInscription();untying=true;passing=-1;tangles=0;coatedAt=performance.now();
 for(let i=0;i<3;i++){reels[i]=0;rippedAt[i]=-1;seals[i].classList.remove('done')}
 $('arrange').inert=true;$('board').inert=true;$('hud').inert=true;
 txt('knotCount','Tap to clear the kelp');
 pull.setAttribute('aria-label','Tap to clear the kelp. Three knots.');
 glass.dataset.stage='covered';vis('glassFilm',true);
 let lastDust=-Infinity,lastVines=-Infinity;
 const html=document.body.style;
 function drawGlass(now){
  if(!untying)return;
  const t=Math.max(0,(now-coatedAt)*.001);
  const age=passing<0?-1:Math.max(0,(now-passing)*.001);
  if(age>=.97&&stage==='witness'){
   // The game starts under an absolutely opaque cloud, only once.
   document.body.classList.add('unveiling');
   window.shutter=false;openTablet();
   glass.dataset.stage='clearing';
  }
  const horizon=cfg.reduced?7.4:10.25;
  const u=easeCut(1.82,horizon,age);
  const hole=Math.pow(u,1.13);
  if(age>=horizon+1.42){
   freeInscription();note('contact',0);
   if(document.activeElement===pull)cells.find(c=>c.dataset.c!=='-1')?.focus?.({preventScroll:true});
   return;
  }
  if(age>=.97){
    html.setProperty('--stone',easeCut(1.92,4.25,age).toFixed(4));
    html.setProperty('--dread',easeCut(.24,.96,u).toFixed(4));
    html.setProperty('--words',easeCut(.57,.96,u).toFixed(4));
  }
  if(now-lastDust>=(cfg.reduced?100:48)){
    lastDust=now;
    sediment.draw(t,innerWidth,innerHeight,1-easeCut(horizon-.33,horizon+1.36,age),hole,cfg.reduced);
  }
  if(age<1.32&&now-lastVines>=(cfg.reduced?75:42)){
    lastVines=now;
    for(let i=0;i<tangles;i++)reels[i]=Math.min(1,Math.max(0,(now-rippedAt[i])/(cfg.reduced?460:935)));
    canopy.bind(t,innerWidth,innerHeight,reels,cfg.reduced,dir);
  }else if(age>=1.32&&reels[2]<1){reels[2]=1;canopy.clear()}
  vineFrame=requestAnimationFrame(drawGlass);
 }
 drawGlass(coatedAt);
}
function tapGlass(dx){
 if(!untying||pull.disabled||tangles>=3||stage!=='witness'||glass.dataset.stage!=='waiting')return;
 const k=tangles++;
 dir[k]=Math.abs(dx)>12?Math.sign(dx):k===1?1:-1;
 rippedAt[k]=performance.now();seals[k].classList.add('done');
 if(lastTone&&!explicitMute){if(!audio)sound(true);else if(Song.rite()?.ac?.state!=='running')Song.enable(true)}
 note('vine',k+1);vibrate();
 if(tangles===3){
   passing=rippedAt[2];pull.disabled=true;glass.dataset.stage='lifting';
   note('contact',0);
 }else{
   txt('knotCount',tangles===1?'Two knots left':'One knot left');
   pull.setAttribute('aria-label',tangles===1?'Tap again. Two knots.':'Tap again. One knot.');
 }
}
pull.addEventListener('pointerdown',e=>{
 if(!untying||e.isPrimary===false||e.button>0||pull.disabled||heldOnGlass)return;
 e.preventDefault();heldOnGlass={x:e.clientX,id:e.pointerId};
 pull.setPointerCapture?.(e.pointerId);
});
pull.addEventListener('pointerup',e=>{
 if(!heldOnGlass||e.pointerId!==heldOnGlass.id)return;
 const dx=e.clientX-heldOnGlass.x;heldOnGlass=null;tapGlass(dx);
});
const drop=()=>{heldOnGlass=null};
for(const type of ['pointercancel','lostpointercapture'])pull.addEventListener(type,drop);
pull.addEventListener('contextmenu',e=>e.preventDefault());
pull.addEventListener('click',e=>{if(e.detail===0&&!e.pointerType)tapGlass(0)});
addEventListener('blur',drop);

const calmWater=()=>{
 window.torment=0;
 for(const id of ['theatre','monitor','shade','chaff','wrackEnd','fx']){
  const style=$(id).style;
  style.translate='';style.rotate='';style.scale='';
 }
};
function clearRitual(){
 answer.stop();endWake();
 cancelAnimationFrame(closingFrame);cancelAnimationFrame(unfurl);
 freeInscription();calmWater();ending=false;
 document.body.classList.remove('convulsion','deathCry','spent','going');
 shroud.clear();veilAsh.clear();vis('chaff',false);vis('wrackEnd',false);vis('ascent',false);
 $('hud').inert=false;
 window.Howls.stop();
}
const procession=window.Passage($('migration')),wakeCloud=window.Silt($('chaff'));
const leviathan=window.Flank($('titan'));
const wakeGlass=window.wakeGlass=window.Undercurrent($('overturn'),true);
let exitTide=null;
function settleWake(){
  document.body.classList.remove('liveWake');
  leviathan.clear();wakeGlass.clear();vis('overturn',false);
}
function veilTurn(t,w,h,quiet){
  const open=easeCut(1.18,1.73,t),swept=easeCut(3.04,3.87,t),settled=easeCut(4.21,5.52,t);
  const cross=easeCut(1.84,2.19,t)*(1-easeCut(2.19,2.64,t));
  const density=(1-.78*open)+.26*cross+.34*swept+.42*settled;
  const hole=(.64*open-.43*cross-.4*swept)*(1-easeCut(3.94,5.22,t));
  const drift=chosen===1||chosen===4?1:-1;
  wakeCloud.draw(16.95+t*1.34,w,h,density,hole,quiet,.5+(quiet?0:drift*.12*cross),.35);
  leviathan.draw(t,w,h,quiet,chosen);
  if(t>=2.36&&t<5.02)procession.draw(t,w,h,quiet);else procession.clear();
  if(t>=1.07){
    wakeGlass.draw(t,w,h,quiet,[$('titan'),$('migration'),$('chaff')],chosen);
    document.body.classList.add('liveWake');vis('overturn',true);
  }
  const reach=.14*easeCut(1.84,2.72,t)+.19*easeCut(3.09,3.83,t)+.67*easeCut(4.21,5.63,t);
  shroud.curtain(t,w,h,reach,quiet);
}

function endWake(){
  settleWake();procession.clear();wakeCloud.clear();shroud.clear();
  for(const id of ['migration','overturn','chaff','wrackEnd']){
   const st=$(id).style;st.translate='';st.rotate='';st.scale='';st.opacity='';
  }
  vis('migration',false);window.departAt=0;
  document.body.classList.remove('lastSeal');
}
function escape(){
 if(ending)return;
 const onset=answer.transfer();
 locked=ending=true;
 if($('sheet').open)$('sheet').close();
 $('hud').inert=true;
 document.body.classList.add('convulsion');
 let last=-Infinity,struck=false,wide=false,unbound=false;
 vis('chaff',true);vis('migration',true);vis('wrackEnd',true);
 // Keep the camera and the animal on the same time axis as the fifth line.
 // The crests at 1.6 and 2.1 are in a single breath.
 function convulse(now){
  if(!ending||wide&&stage!=='escape')return;
  const t=Math.max(0,(now-onset)*.001),quiet=cfg.reduced;
  if(!wide&&t>=1.02){
    phase('escape');wide=true;
    document.body.classList.add('deathCry');
  }
  const lunge=easeCut(.25,1.65,t)*(1-easeCut(1.74,2.34,t));
  const recoil=easeCut(1.63,2.12,t)*(1-easeCut(2.14,2.88,t));
  window.departAt=t;window.torment=quiet?0:lunge+.65*recoil;
  const blast=quiet?0:(1-easeCut(2.26,3.61,t))*(.8+.65*lunge+.65*recoil)+.33*easeCut(3.23,3.65,t)*(1-easeCut(3.65,4.74,t));
  if(t>1.34&&!struck){struck=true;vibrate(true);gl.hit(5,'#9ac7bc')}
  if(!quiet){
   const x=blast*(Math.sin(39*t)+.35*Math.cos(53*t)),y=blast*(Math.sin(46*t)+.32*Math.cos(67*t));
   const dx=Math.min(innerWidth*.032,17),dy=Math.min(innerHeight*.028,18);
   for(const id of ['theatre','monitor','shade','chaff','migration','overturn','wrackEnd','fx']){
     const style=$(id).style,base=id==='wrackEnd'?.21:id==='chaff'?.6:id==='overturn'?.71:id==='migration'?.43:1;
     style.translate=(base*x*dx).toFixed(2)+'px '+(base*y*dy).toFixed(2)+'px';
     style.rotate=(base*(x-y)*.92).toFixed(3)+'deg';
     style.scale=String(1+.139*base*blast);
   }
  }
  if(now-last>=(quiet?72:41)||t>=6.45){
    last=now;
    const w=innerWidth,h=innerHeight;
    if(t<5.78){
      veilTurn(t,w,h,quiet);
    }else{
      if(!unbound){
        settleWake();unbound=true;procession.clear();vis('migration',false);
        wakeCloud.clear();window.shutter=true;
        exitTide=window.Eclipse($('chaff'));
      }
      // The current lets go. The final strips peel down over the moon.
      exitTide.draw(t-5.78,w,h,quiet);
      const peel=easeCut(5.78,6.45,t);
      shroud.curtain(t,w,h,1,quiet);
      $('wrackEnd').style.opacity=String(1-easeCut(.1,.98,peel));
      if(!quiet)$('wrackEnd').style.translate='0 '+(peel*77).toFixed(2)+'%';
    }
  }
  if(t>=6.45){endWake();result(false);return}
  closingFrame=requestAnimationFrame(convulse);
 }
 convulse(performance.now());
}
function result(replay){
 locked=false;ending=true;calmWater();veilAsh.clear();vis('chaff',false);
 window.shutter=true;
 endedAt=performance.now();
 document.body.classList.remove('convulsion','deathCry');
 document.body.classList.add('spent');
 phase('won');vis('home',false);$('hud').inert=false;
 txt('wonPlace',(run.practice?'Practice':'Daily')+'  ·  '+creatures[chosen].name);
 txt('wonTitle','The water stills');
 txt('endnote',[
   'Somewhere beneath the weed, a lid closes over the city.',
   'The last footfall dies away. The graves begin to fill with sand.',
   'For one long breath, every fish in the city hangs still.',
   'A single red vein in the chapel glass goes dark.',
   'Five lamps go out. The sixth sinks into the weed.'
 ][chosen]);
 txt('earned',run.practice?'—':'+'+run.points);txt('distance','10,924 m');txt('steps',run.n);
 txt('account',(saved.total||0).toLocaleString('en-AU')+' career Insight'+(harbour.fromDive?' · Dare the ascent unlocked':''));
 vis('wrackEnd',true);
 let last=-Infinity,w=0,h=0;
 const tide=window.Eclipse($('wrackEnd'));
 function canopyEnd(now){
  if(!ending||stage!=='won')return;
  if(w!==innerWidth||h!==innerHeight||(!cfg.reduced&&now-last>42)){
   last=now;w=innerWidth;h=innerHeight;
   tide.draw(.67+(now-endedAt)*.001,w,h,cfg.reduced);
  }
  closingFrame=requestAnimationFrame(canopyEnd);
 }
 canopyEnd(endedAt);
 if(document.activeElement&&document.activeElement!==document.body)$('again').focus?.({preventScroll:true});
}
function surface(){
 if(stage!=='won'||locked||!visible)return;
 locked=true;ending=false;
 cancelAnimationFrame(closingFrame);window.Howls.stop();
 document.body.classList.add('going');vis('ascent',true);
 $('returnLink').inert=true;
 const beginAt=performance.now(),duration=cfg.reduced?360:2140;
 if(audio)note('surface',5);
 function rise(now){
  const p=Math.min(1,Math.max(0,(now-beginAt)/duration)),s=easeCut(0,1,p);
  $('ascent').style.setProperty('--topside',s);
  $('ascent').style.color=s>.37?'#0c2c31':'#f2dfb9';
  txt('toAir',Math.round(10924*(1-s)).toLocaleString('en-AU')+' m');
  if(p<1){unfurl=requestAnimationFrame(rise);return}
  txt('toAir','The surface');vis('remain',true);$('returnLink').inert=false;$('returnLink').focus?.({preventScroll:true});
  
  tell('ascend');
 }
 vis('remain',false);rise(beginAt);
}
$('remain').onclick=()=>{
 document.body.classList.remove('going');vis('ascent',false);locked=false;result(true);
};

document.addEventListener('visibilitychange',()=>{
 Song.mute(document.hidden);
 if(!document.hidden&&stage==='menu'&&Tide.day()!==day)home()
});
document.addEventListener('keydown',e=>{
 if($('sheet').open)return;
 if(e.key==='Escape'){
   if(stage==='peek')play();else if(inspecting)inspect(false);else if(stage!=='menu')home();else if(chosen!==today)home()
 }
 if(stage==='gallery'&&(e.key==='ArrowRight'||e.key==='ArrowLeft'))browse(e.key==='ArrowRight'?1:-1);
 if(stage==='play'&&!untying){
   const i=cells.indexOf(document.activeElement);
   const size=Math.sqrt(cells.length),d={ArrowLeft:-1,ArrowRight:1,ArrowDown:size,ArrowUp:-size}[e.key];
   if(i>=0&&d){e.preventDefault();cells[(i+d+cells.length)%cells.length].focus()}
 }
});
// The tablet and its five animated guardians share the earlier Ascension rules.
let prepared=false, visible=false, ticket=-1, lastTone=false, waitingIndex=-1;
function tell(kind, fields={}){
 window.parent.postMessage({place:'Thalassopolis',kind,ticket,...fields},'*');
}
function leave(again=false,roam=false){
 if(locked||!visible)return;clearRitual();
 visible=false;prepared=false;document.body.classList.remove('revelation','unsealed','seen');clearTimeout(waiting);
 if($('sheet').open)$('sheet').close();
 const wasOn=audio||lastTone&&!explicitMute;
 sound(false);window.shutter=true;
 tell('return',{again,...(roam?{roam:true}:{}),sound:wasOn,reduced:cfg.reduced});
}
function stageGuardian(data){
 if(prepared&&data.ticket===ticket){tell('ready',{chosen});return}
 if(visible)return;
 clearTimeout(waiting);ticket=data.ticket;window.shutter=true;
 refreshDate();chosen=data.index>=0&&data.index<5?data.index:today;
 lastTone=data.sound;explicitMute=!lastTone;
 held=to=-1;locked=false;run=null;
 cfg.vibrate=harbour.haptics;cfg.etch=true;cfg.fog=Math.max(1,cfg.fog);cfg.reduced=data.reduced;
 cfg.low=1;
 if(data.hard){cfg.tear=true;cfg.mode=2}else cfg.mode=0;
 Song.set(chosen);prefs();bank();phase('witness');prepared=true;
 document.body.classList.add('revelation');
 $('panorama').inert=true;txt('who','');txt('story','');txt('district','');txt('beast','');
 txt('depth','10,924 m');
 // Prime the textures, keeping the entire creature behind the shutter.
 // An inactive frame can be throttled until it is brought to the front.
 let signalled=false;
 function warmed(){
  if(signalled||!prepared||visible||ticket!==data.ticket)return;
  signalled=true;clearTimeout(fallback);
  window.shutter=true;tell('ready',{chosen});
 }
 const fallback=setTimeout(warmed,360);
 requestAnimationFrame(()=>requestAnimationFrame(warmed));
}
function openTablet(){
 if(!visible||stage!=='witness')return;
 clearTimeout(waiting);
 document.body.classList.remove('revelation');$('panorama').inert=false;
 if(lastTone&&!explicitMute&&!audio)sound(true);
 const normal=chosen===today&&saved.day!==day;
 begin(!normal);tell('playing');
}
function reveal(data){
 if(visible||!prepared||data.ticket!==ticket)return;
 lastTone=data.sound;explicitMute=!lastTone;
 visible=true;
 cfg.reduced=data.reduced;cfg.mode=data.hard?2:0;prefs();window.shutter=true;
 gl.phase(chosen,'witness',0);
 document.body.classList.add('unsealed');coat();
 if(lastTone){try{sound(true);note('start',0)}catch{}}
 tell('shown',{chosen});
}
function thin(){
 if(!visible||stage!=='witness')return;
 if(glass.dataset.stage!=='covered')return;
 glass.dataset.stage='waiting';pull.disabled=false;
}
window.addEventListener('message',ev=>{
 if(ev.source!==window.parent||ev.data?.place!=='Reef')return;
 const d=ev.data;
 if(d.kind==='prime')stageGuardian(d);
 if(d.ticket!==ticket)return;
 if(d.kind==='reveal')reveal(d);
 if(d.kind==='thin')thin();
});
addEventListener('pointerdown',()=>{
 if(visible&&audio&&!explicitMute&&Song.rite()?.ac?.state!=='running')Song.enable(true)
},{passive:true});
$('returnLink').onclick=()=>tell('ascend');
$('linger').onclick=()=>leave(false,true);$('again').onclick=()=>leave(true);$('exit').onclick=surface;
$('home').onclick=()=>stage==='peek'?play():inspecting?inspect(false):leave(false);
window.shutter=true;
initLesson();tell('online');

})();
