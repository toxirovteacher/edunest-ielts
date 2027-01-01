
const CLOUD_URL = "https://tuffyskazbkbezsghgtk.supabase.co/functions/v1/api-ielts";
const ST='edunest_ielts:';
const LOGO=new URL('img/logo.png',document.baseURI).href;const PHOTO=new URL('img/photo.jpg',document.baseURI).href;
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls={get:k=>{try{return localStorage.getItem(ST+k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(ST+k):localStorage.setItem(ST+k,v)}catch(e){}}};
const ss={get:k=>{try{return sessionStorage.getItem(ST+k)}catch(e){return null}},set:(k,v)=>{try{v==null?sessionStorage.removeItem(ST+k):sessionStorage.setItem(ST+k,v)}catch(e){}}};
/* filled in by build.py: the feel engine (feel.js, as on Multi-Level), the test files and scoring (shared/crypt.js, shared/score.js) */
/* ===================== FEEL: sound, vibration and press feedback (26.11.2026) =====================
   One engine for the Multi-Level pages (index, mashq, grammar). Source: platform/feel.js + platform/feel.css;
   build.py puts both into each page (placeholder FEEL_JS / FEEL_CSS).
   - Sounds are synthesized once, in code (no sound files, nothing downloaded), kept as audio buffers and played
     through one output: instant, the same every time, never piling up (the same sound within 50 ms plays once).
   - Vibration: Android = navigator.vibrate; iPhone (iOS 18+) = the system tick of a hidden switch (only inside a tap).
   - Press: a pressed button or card shrinks by a few pixels and springs back. On touch it waits 70 ms, so scrolling
     a list does not press its cards. Web Animations only: the page's own CSS (transform, transition) stays untouched.
   - Settings on this device: <ns>snd (sounds) and <ns>hap (vibration); both on unless switched off (IELTS redesign, 10.12.2026:
     init({snd:false}) makes sounds off until switched on, so no AudioContext is made before that tap).
   - quiet(): the page says when sounds must wait (an audio track is playing, a mock exam is running); vibration still works.
   - off: no feedback at all on that page (AI Writing / AI Speaking keep exactly their own behaviour).
   ============================================================================================== */
const FEEL=(()=>{
  const TAU=Math.PI*2,nav=navigator,root=document.documentElement;
  let ns='edunest_mlb:',quiet=()=>false,off=false,amb=false,on=false,ctx=null,out=null,idle=0,sw=null,hLast=0,pt='mouse',pr=null,cand=null,tm=0,sx=0,sy=0,prep=false,sndDef=true;
  const P={snd:true,hap:true},BUF={},LAST={};
  const rd=k=>{try{return localStorage.getItem(ns+k)}catch(e){return null}};
  const wr=(k,v)=>{try{localStorage.setItem(ns+k,v)}catch(e){}};
  const load=()=>{const s=rd('snd');P.snd=s==null?sndDef:s!=='0';P.hap=rd('hap')!=='0'};
  const mm=q=>!!(window.matchMedia&&matchMedia(q).matches);
  const VIB=typeof nav.vibrate==='function';
  const IOS=!VIB&&(/iPhone|iPad|iPod/.test(nav.userAgent)||(nav.platform==='MacIntel'&&nav.maxTouchPoints>1));
  const later=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:500}):f=>setTimeout(f,60);
  const quietly=p=>{if(p&&p.catch)p.catch(()=>{})};
  /* nothing plays or vibrates before the first real tap on this page: the browser blocks it anyway (vibrate logs an error, and a sound
     would wait and then play late, on that first tap), e.g. a mock exam whose time ran out finishing as the page opens */
  const tapped=()=>!nav.userActivation||nav.userActivation.hasBeenActive;

  /* ---------- synthesis (fixed noise seeds: every sound is identical each time) ---------- */
  const rng=s=>()=>((s=(s*1664525+1013904223)>>>0)/2147483648-1);
  // a struck note. parts: [frequency ratio, level, decay factor]; tau: decay time of the main partial (s);
  // att: attack (s); gl: [end ratio, glide time s] bends the pitch
  function note(d,sr,t0,f,vol,tau,parts,att,gl){
    att=att||.003;const i0=Math.round(t0*sr),A=Math.max(1,att*sr);
    if(gl){const n=Math.min(d.length,i0+Math.ceil((att+tau*7*Math.max(...parts.map(p=>p[2])))*sr));   // a bending pitch: phase step by step
      const ph=parts.map(()=>0),lv=parts.map(p=>f*p[0]<sr*.45?p[1]:0),k=parts.map(p=>Math.exp(-1/(tau*p[2]*sr)));
      for(let i=i0;i<n;i++){const j=i-i0,fm=f*Math.pow(gl[0],Math.min(1,j/(gl[1]*sr)));let s=0;
        for(let q=0;q<parts.length;q++){ph[q]+=TAU*fm*parts[q][0]/sr;s+=lv[q]*Math.sin(ph[q]);lv[q]*=k[q]}
        d[i]+=vol*s*(j<A?j/A:1)}return}
    for(const p of parts){if(f*p[0]>=sr*.45)continue;   // a steady pitch: the sine by recurrence (no Math.sin per sample), each partial only as long as it sounds
      const w=TAU*f*p[0]/sr,c=2*Math.cos(w),k=Math.exp(-1/(tau*p[2]*sr)),n=Math.min(d.length,i0+Math.ceil((att+tau*p[2]*7)*sr));let y0=0,y1=Math.sin(w),e=vol*p[1];
      for(let i=i0;i<n;i++){const j=i-i0;d[i]+=e*y1*(j<A?j/A:1);const y2=c*y1-y0;y0=y1;y1=y2;e*=k}}}
  // filtered noise: low-pass lp Hz (gliding to lp2), high-pass hp Hz; attack att, then decay tau
  function hiss(d,sr,t0,vol,att,tau,lp,hp,lp2,seed){
    const i0=Math.round(t0*sr),n=Math.min(d.length,i0+Math.ceil((att+tau*7)*sr)),r=rng(seed),ch=Math.exp(-TAU*hp/sr),A=Math.max(1,att*sr);
    let l=0,x1=0,y=0;
    for(let i=i0;i<n;i++){const j=i-i0,fc=lp2?lp*Math.pow(lp2/lp,Math.min(1,j/((att+tau)*sr))):lp;
      l+=(1-Math.exp(-TAU*fc/sr))*(r()-l);y=ch*(y+l-x1);x1=l;
      d[i]+=vol*y*(j<A?j/A:Math.exp(-(j-A)/(tau*sr)))}}
  // a little room: a few quiet echoes (ms, level)
  function room(d,sr,taps){const o=Float32Array.from(d);taps.forEach(([ms,g])=>{const k=Math.round(ms*sr/1000);for(let i=k;i<d.length;i++)o[i]+=g*d[i-k]});return o}
  // the same loudness for every sound (peak), and a 15 ms fade at the end
  function level(d,sr,peak){let m=0;for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>m)m=a}
    const g=m?peak/m:0,f=Math.min(d.length,Math.round(.015*sr));for(let i=0;i<d.length;i++)d[i]*=g;for(let i=1;i<=f;i++)d[d.length-i]*=(i-1)/f;return d}
  const GLASS=[[1,1,1],[2.76,.16,.32],[5.4,.05,.18]],WOOD=[[1,1,1],[3.93,.12,.22],[9.4,.03,.1]],SOFT=[[1,1,1],[2,.45,.5],[3,.18,.3]];
  const C5=523.25,E5=659.26,G5=783.99,C6=1046.5,E6=1318.51,G6=1567.98,A6=1760,B6=1975.53,E7=2637.02;
  // name: [length s, peak, how it is made, room echoes]
  const SND={
    tick:[.05,.2,(d,r)=>{hiss(d,r,0,1,.0003,.0011,7500,1800,0,3);note(d,r,0,1850,.4,.006,[[1,1,1]],.0004)}],                      // a chip, a switch, zoom
    pop:[.15,.26,(d,r)=>note(d,r,0,520,1,.03,[[1,1,1],[2,.12,.5]],.0015,[1.75,.03])],                                            // something switched on
    open:[.6,.28,(d,r)=>{hiss(d,r,0,.25,.07,.05,600,300,5000,11);note(d,r,.045,C6,.75,.13,GLASS);note(d,r,.11,G6,.62,.19,GLASS)},[[67,.12]]],  // a section or sheet opens
    deny:[.42,.3,(d,r)=>{[[0,293.66],[.1,246.94]].forEach(([t,f],i)=>{hiss(d,r,t,.6,.001,.006,1200,90,0,17+i);note(d,r,t,f,1,.075,SOFT,.002,[.96,.06])})}],  // locked / not yet
    wrong:[.36,.26,(d,r)=>{hiss(d,r,0,.5,.001,.006,1100,90,0,19);note(d,r,0,277.18,1,.09,SOFT,.002,[.94,.08])}],                 // a wrong answer
    warn:[.4,.24,(d,r)=>{note(d,r,0,440,1,.07,SOFT,.004);note(d,r,.13,440,.85,.08,SOFT,.004)}],                                   // look again (empty answers)
    correct:[.55,.28,(d,r)=>{note(d,r,0,E6,.8,.11,GLASS,.002);note(d,r,.065,A6,.75,.2,GLASS,.002)},[[61,.1]]],                     // a right answer
    success:[1.1,.32,(d,r)=>{note(d,r,0,C6,.7,.19,GLASS);note(d,r,.075,E6,.62,.19,GLASS);note(d,r,.15,G6,.6,.4,GLASS);note(d,r,.15,G6*2,.05,.1,[[1,1,1]],.002)},[[61,.14],[113,.07]]],  // done well
    complete:[.8,.3,(d,r)=>{note(d,r,0,G5,.8,.2,WOOD);note(d,r,.1,C6,.8,.32,WOOD)},[[67,.1]]],                                    // finished (a calm result)
    celebrate:[2.3,.45,(d,r)=>{[C5,E5,G5,C6,E6,G6].forEach((f,i)=>note(d,r,i*.065,f,.5,.26,GLASS));                              // the whole journey / a gift / 100%
      [C5,E5,G5,C6].forEach(f=>{note(d,r,.4,f,.16,.75,[[1,1,1],[2,.15,.5]],.09);note(d,r,.4,f*1.003,.12,.75,[[1,1,1]],.09)});
      const q=rng(29),sp=[2093,2637.02,3135.96,4186.01];for(let k=0;k<7;k++)note(d,r,.46+k*.11+q()*.03,sp[k%4],.07,.06,[[1,1,1]],.001)},[[73,.24],[127,.16],[181,.1],[241,.06]]],
    /* the IELTS redesign's three (10.12.2026; app/sound.js) */
    crack:[.6,.32,(d,r)=>{hiss(d,r,0,1,.0004,.01,9500,1400,0,61);const q=rng(67);                                                // an ice block cracks
      for(let k=0;k<6;k++)hiss(d,r,.018+k*.034+q()*.018,.5-k*.06,.0003,.003+q()*.004,7600,2200,0,71+k);
      note(d,r,0,170,.55,.045,[[1,1,1],[2.3,.25,.5]],.001,[.72,.1]);hiss(d,r,0,.22,.004,.07,1500,140,420,79)},[[43,.1]]],
    chime:[1.3,.28,(d,r)=>{note(d,r,0,E6,.7,.3,GLASS,.002);note(d,r,0,E6*1.004,.22,.28,[[1,1,1]],.002);                       // a crystal chimes
      note(d,r,.06,B6,.55,.34,GLASS,.002);note(d,r,.12,E7,.32,.4,GLASS,.002);
      const q=rng(53),sp=[3135.96,3951.07,4186.01,5274.04];for(let k=0;k<5;k++)note(d,r,.17+k*.07+q()*.02,sp[k%4],.05,.05,[[1,1,1]],.001)},[[71,.16],[131,.09]]],
    click:[.04,.16,(d,r)=>{hiss(d,r,0,1,.0004,.0014,5200,900,0,41);note(d,r,0,1240,.32,.006,[[1,1,1]],.0005)}]                   // a soft click
  };
  // vibration: Android pattern (ms); iPhone [ticks, gap ms] (everything else = 1 tick)
  const VIBP={tap:10,tick:8,pop:8,open:12,deny:[16,60,16,60,16],wrong:[20,60,20],warn:[24,110,24],correct:[10,60,16],success:[12,70,22],complete:[14,90,14],celebrate:[14,80,14,80,40]};
  const IOSP={deny:[3,70],wrong:[2,70],warn:[2,120],correct:[2,80],success:[2,90],complete:[2,120],celebrate:[3,110]};
  const LIGHT={tap:1,tick:1,pop:1};

  /* ---------- sound ---------- */
  function ac(){if(ctx)return ctx;const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;
    try{if(amb&&nav.audioSession)nav.audioSession.type='ambient'}catch(e){}   // iPhone: mixes with the student's music, silent switch = silent
    try{ctx=new A({latencyHint:'interactive'})}catch(e){try{ctx=new A()}catch(e2){return null}}
    out=ctx.createGain();out.gain.value=.9;out.connect(ctx.destination);return ctx}
  function buf(k){if(BUF[k])return BUF[k];const s=SND[k];if(!s||!ctx)return null;const sr=ctx.sampleRate;
    let d=new Float32Array(Math.ceil(s[0]*sr));s[2](d,sr);if(s[3])d=room(d,sr,s[3]);level(d,sr,s[1]);
    const b=ctx.createBuffer(1,d.length,sr);b.getChannelData(0).set(d);return BUF[k]=b}
  function prepAll(){const k=Object.keys(SND).find(x=>!BUF[x]);if(!k||!ctx)return;buf(k);later(prepAll)}
  // called on every tap: phones only start audio inside a tap
  function wake(){if(off||!P.snd)return;const c=ac();if(!c)return;
    if(c.state!=='running'){quietly(c.resume());try{const s=c.createBufferSource();s.buffer=c.createBuffer(1,1,c.sampleRate);s.connect(c.destination);s.start(0)}catch(e){}}
    if(!prep){prep=true;later(prepAll)}}
  function sound(k){if(off||!P.snd||document.hidden||!SND[k]||!tapped())return;try{if(quiet())return}catch(e){}
    const c=ac();if(!c)return;const now=performance.now();if(now-(LAST[k]||0)<50)return;LAST[k]=now;
    if(c.state!=='running')quietly(c.resume());const b=buf(k);if(!b)return;
    try{const s=c.createBufferSource();s.buffer=b;s.connect(out);s.start()}catch(e){}
    clearTimeout(idle);idle=setTimeout(()=>{if(ctx&&ctx.state==='running')quietly(ctx.suspend())},15000)}   // let the phone's audio sleep when nothing plays

  /* ---------- vibration ---------- */
  function tickIOS(){try{if(!sw){sw=document.createElement('label');sw.setAttribute('aria-hidden','true');sw.style.display='none';
      sw.innerHTML='<input type="checkbox" switch tabindex="-1">';sw.addEventListener('click',e=>e.stopPropagation());document.head.appendChild(sw)}
    sw.click()}catch(e){}}
  function haptic(k){if(off||!P.hap||document.hidden||!tapped())return;const now=performance.now(),near=now-hLast<70;
    if(VIB){if(near&&LIGHT[k])return;hLast=now;try{nav.vibrate(VIBP[k]||10)}catch(e){}return}
    if(!IOS)return;const p=IOSP[k]||[1,0];if(near&&p[0]===1)return;
    hLast=now;for(let j=near?1:0;j<p[0];j++)j?setTimeout(tickIOS,j*p[1]):tickIOS()}   // near: the tap's own tick already counts as the first

  /* ---------- press ---------- */
  const PRESS='button,a[href],[role="button"],[role="tab"],[role="switch"],[data-go],[data-press],summary';
  function pressable(t){if(!t||!t.closest||(sw&&sw.contains(t)))return null;let el=t.closest(PRESS);
    if(!el)for(let e=t,i=0;e&&e!==document.body&&i<5;e=e.parentElement,i++)if(typeof e.onclick==='function'&&getComputedStyle(e).cursor==='pointer'){el=e;break}   // a card or the brand with its own click
    if(!el||el.disabled||el.getAttribute('aria-disabled')==='true'||el.closest('[data-nopress]'))return null;return el}
  const MINE=new WeakMap();   // element -> its running press/release animation (so a new press starts from the element's own CSS)
  const run=(el,a)=>{const o=MINE.get(el);if(o&&o!==a)try{o.cancel()}catch(e){}MINE.set(el,a);return a};
  function down(el){if(pr)up();const r=el.getBoundingClientRect();if(!r.width||!el.animate)return;run(el,null);
    const cs=getComputedStyle(el),soft=cs.display==='inline'||mm('(prefers-reduced-motion: reduce)'),t0=cs.transform==='none'?'':cs.transform+' ',s=+(1-Math.min(.05,5/Math.max(r.width,r.height))).toFixed(4);
    try{pr={el,soft,t0,s,a:run(el,soft?el.animate({opacity:[1,.6]},{duration:90,fill:'forwards'}):el.animate({transform:[t0+'scale(1)',t0+'scale('+s+')']},{duration:110,easing:'cubic-bezier(.2,.8,.3,1)',fill:'forwards'}))}}catch(e){pr=null}}
  function up(){const p=pr;if(!p)return;pr=null;
    const back=()=>{if(MINE.get(p.el)!==p.a)return;   // pressed again meanwhile: that press owns the element now
      try{run(p.el,p.soft?p.el.animate({opacity:[.6,1]},{duration:220,easing:'ease-out'}):p.el.animate({transform:[p.t0+'scale('+p.s+')',p.t0+'scale(1)']},{duration:420,easing:'cubic-bezier(.34,1.56,.64,1)'}))}catch(e){}};
    if(p.a.playState==='running'&&p.a.finished)p.a.finished.then(back,()=>{});else back()}   // a quick tap still shows the whole press
  function cancel(){clearTimeout(tm);cand=null;up()}

  function init(o){o=o||{};if(o.ns)ns=o.ns;if(o.quiet)quiet=o.quiet;amb=!!o.ambient;sndDef=o.snd!==false;load();if(o.off)setOff(true);
    if(on)return;on=true;if(!off)root.classList.add('fx');
    const opt={capture:true,passive:true};
    addEventListener('pointerdown',e=>{pt=e.pointerType||'mouse';if(off||e.button>0)return;if(pt==='mouse')wake();
      const el=pressable(e.target);clearTimeout(tm);cand=el;if(!el)return;sx=e.clientX;sy=e.clientY;
      if(pt==='mouse')down(el);else tm=setTimeout(()=>{if(cand===el)down(el)},70)},opt);
    addEventListener('pointermove',e=>{if(cand&&pt!=='mouse'&&(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10))cancel()},opt);
    addEventListener('pointerup',e=>{clearTimeout(tm);if(off)return;if(e.pointerType!=='mouse')wake();const el=cand;cand=null;if(!el)return;
      if(!pr&&e.pointerType!=='mouse')down(el);up()},opt);
    addEventListener('pointercancel',cancel,opt);
    addEventListener('scroll',()=>{if(cand&&pt!=='mouse')cancel()},opt);
    addEventListener('click',e=>{if(off||!e.isTrusted||e.detail===0||pt==='mouse')return;if(pressable(e.target))haptic('tap')},true);   // touch: a light tick on every tap
    addEventListener('change',e=>{const t=e.target;if(!off&&e.isTrusted&&t&&t.matches&&t.matches('input[type="checkbox"],input[type="radio"],select'))haptic('tick')},true);
    addEventListener('keydown',e=>{if(off||e.repeat||(e.key!=='Enter'&&e.key!==' '))return;wake();const el=pressable(e.target);if(el&&el===document.activeElement)down(el)},true);
    addEventListener('keyup',e=>{if(e.key==='Enter'||e.key===' ')up()},true);
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&ctx&&ctx.state==='running')quietly(ctx.suspend())});
    addEventListener('storage',e=>{if(e.key===ns+'snd'||e.key===ns+'hap')load()})}
  function setOff(v){off=!!v;root.classList.toggle('fx',on&&!off);if(off){cancel();if(ctx&&ctx.state==='running')quietly(ctx.suspend())}}

  return {init,sound,haptic,
    play(k){sound(k);haptic(k)},
    get:k=>P[k],
    set(k,v){P[k]=!!v;wr(k,v?'1':'0');if(k==='snd'&&v)wake()},
    canHaptic:()=>(VIB&&nav.maxTouchPoints>0)||IOS,   // phones and tablets only
    off:setOff,
    _render:k=>{if(!ac())return null;return buf(k)},names:()=>Object.keys(SND)};
})();

/* ===== the IELTS test files (shared by the test player and the app, 01.12.2026; moved out of test.html unchanged) =====
   A file is "EDN1" + salt (16) + iv (12) + AES-GCM data; the key comes from the IELTS key (ik, sent by the server after the sign-in)
   with PBKDF2-SHA256, 150 000 rounds. fetchBin reports the download progress when the server sends the file's length.
   quiet (ms): a line that brings not one byte for so long is given up (on a phone a dead line can hang for ever without an error); without it nothing is given up. */
async function decrypt(buf,ik){
  if(String.fromCharCode(...buf.slice(0,4))!=='EDN1')throw new Error('bad');
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(ik),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:buf.slice(4,20),iterations:150000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(20,32)},key,buf.slice(32)));
}
async function fetchBin(name,onp,quiet){
  const ac=quiet?new AbortController():null;let tm=0;
  /* every byte winds the clock up again; a clock that rings much too late: the page slept, so the line gets its time once more */
  const beat=()=>{if(!ac)return;clearTimeout(tm);const at=Date.now();tm=setTimeout(()=>{if(Date.now()-at>quiet*1.5)beat();else ac.abort()},quiet)};
  try{beat();
    const r=await fetch(name+'.bin',ac?{cache:'no-cache',signal:ac.signal}:{cache:'no-cache'});if(!r.ok)throw new Error('net');beat();
    const total=+r.headers.get('content-length')||0;if(!r.body||!ac&&(!total||!onp)){clearTimeout(tm);return new Uint8Array(await r.arrayBuffer())}
    const rd=r.body.getReader();const chunks=[];let got=0;
    for(;;){const {done,value}=await rd.read();if(done)break;chunks.push(value);got+=value.length;beat();if(total&&onp)onp(got/total)}
    const out=new Uint8Array(got);let o=0;for(const c of chunks){out.set(c,o);o+=c.length}return out;
  }finally{clearTimeout(tm)}
}
/* a whole test (questions, passages, the key) as an object */
async function loadDoc(file,ik,quiet){return JSON.parse(new TextDecoder().decode(await decrypt(await fetchBin(file,null,quiet),ik)))}
/* ===== IELTS scoring (shared by the test player, Xatolarim and the teacher's view, 01.12.2026; the player's rules, moved unchanged) =====
   - a written answer is right when, ignoring case, accents, spaces and punctuation, it equals one of the key's answers
   - "Choose TWO/THREE" sets (doc.groups: [{q:[11,12],ans:['E','C']}]): the chosen letters are kept on each question of the set;
     every chosen letter that is in the key = 1 mark, given to the set's first questions in order
   - the band: the official raw-score tables (Listening / Academic Reading) */
const BANDS={listening:[[39,9],[37,8.5],[35,8],[32,7.5],[30,7],[26,6.5],[23,6],[18,5.5],[16,5],[13,4.5],[10,4],[8,3.5],[6,3],[4,2.5],[1,1],[0,0]],
             reading:[[39,9],[37,8.5],[35,8],[33,7.5],[30,7],[27,6.5],[23,6],[19,5.5],[15,5],[13,4.5],[10,4],[8,3.5],[6,3],[4,2.5],[1,1],[0,0]]};
/* 06.12.2026: a test with n questions (n ≠ 40) is scaled to 40 first: band(k, raw, n) = the band of round(raw × 40 / n) */
const band=(k,raw,n)=>{const r=n&&n!==40?Math.round(raw*40/n):raw;return BANDS[k].find(([m])=>r>=m)[1]};
/* V2 (local, 06.12.2026, IEL-03): a point or colon between two digits is kept as one mark, so "5.96" is not "596" and "1.5" is not
   "15" (keys such as "7:45 pm" / "7.45 pm" stay equal); commas and spaces are still ignored ("62,000" = "62000") */
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/(\d)\s*[.:]\s*(?=\d)/g,'$1d').replace(/[^a-z0-9]/g,'');
const isAnswered=(A,n)=>String((A||{})[n]||'').trim()!=='';
function scoreAll(doc,A){
  A=A||{};const ok={};let raw=0;const N=doc.parts[doc.parts.length-1].to;
  for(let q=1;q<=N;q++)ok[q]=isAnswered(A,q)&&(doc.answers[q]||[]).some(a=>norm(a)===norm(A[q]));
  (doc.groups||[]).forEach(g=>{const ch=String(A[g.q[0]]||'').split('').slice(0,g.q.length);const k=ch.filter(c=>g.ans.includes(c)).length;g.q.forEach((q,i)=>ok[q]=i<k)});
  for(let q=1;q<=N;q++)if(ok[q])raw++;
  return {ok,raw,parts:doc.parts.map(p=>{let c=0;for(let q=p.from;q<=p.to;q++)if(ok[q])c++;return c})};
}
/* "Choose TWO/THREE": the numbers of a set g whose own letter is not among the chosen ones s. The marks go to the set's first numbers, so a number that is wrong says nothing
   about its letter: what belongs to a missed answer («Shu joyni eshitish») goes by this (24.12.2026) */
const setMiss=(doc,g,s)=>{const ch=String(s||'').split('').slice(0,g.q.length);return g.q.filter(q=>!ch.includes((doc.answers[q]||[])[0]))};
/* a small object kept on this device (localStorage, JSON); {} when missing or broken */
const devGet=k=>{try{const o=JSON.parse(localStorage.getItem(k)||'{}');return o&&typeof o==='object'&&!Array.isArray(o)?o:{}}catch(e){return {}}};
const devSet=(k,o)=>{try{localStorage.setItem(k,JSON.stringify(o))}catch(e){}return o};
/* 24.12.2026: Listening keys corrected (19) or widened by more ways of writing them (6) after students had done the test (found in the recordings by IELTS materials; the teacher's «Yes,
   change them» and «Yes, accept them»): how many in each test. A result saved
   before that was marked with the old key, so it may be that much higher than its answers give today: that alone does not mean that answers were lost when they were saved (isCut). A key
   corrected again: count it here, then the mistakes kept on a phone for that test (app/data.js attId) are worked out anew too.
   28.12.2026: with number 8: ten more keys of five tests only widened (the teacher's «Yes, fix them all»): l1 +1, l3 +1, l7 +3, l10 +4, lp1 +1;
   after it the other tests, Reading too: 71 keys of 38 tests; in two of them the right answer itself changed (lp10 no. 6, lp18 no. 3: a test finished before keeps its point, server/api-ielts/mark.ts, the field was)
   01.01.2027: four more keys only widened (the teacher's «Yes to all»): lp20 no. 8, l10 no. 21, l9 no. 27, rp16 no. 33 */
const KEYFIX={l1:2,l3:1,l6:1,l7:4,l9:4,l10:8,lp1:3,lp4:1,lp5:1,lp6:2,lp7:2,lp8:1,lp9:3,lp10:1,lp11:2,lp13:1,lp14:7,lp15:4,lp16:5,lp17:1,lp18:2,lp19:2,lp20:3,lp21:3,lp22:1,lp23:1,lp24:1,lp25:3,lp26:1,lp28:5,lp29:1,lp30:4,r5:1,r6:1,rp3:4,rp6:2,rp7:1,rp8:1,rp9:1,rp16:2,rp17:4,rp21:2,rp23:2,rp25:4,rp28:1,rp30:3};
const isCut=(id,raw,saved)=>raw+(KEYFIX[id]||0)<+saved;
/* 23.12.2026: an attempt counts for the accuracy by question type only with at least 20 answers (the km rule) */
const ansN=r=>{const A=r&&r.ans;return A&&typeof A==='object'?Object.keys(A).filter(n=>isAnswered(A,n)).length:0};
const attOk=r=>ansN(r)>=20;
/* 25.12.2026: the mistakes that come back need no 20 answers (many attempts have fewer, and gave the student nothing the next day). L = one test's attempts, newest first → the one whose mistakes come back:
   the newest with at least 20 answers, so a short new try hides no fuller one; only short ones: the one with the most answers (of two alike the newer); null = nothing was answered. Of it come back the questions that
   were answered (isAnswered) and are wrong, never the empty ones. One rule for Asosiy, Xatolarim (app/data.js attBack, app/xato.js xList) and the player's redo, review and result (test.html, tahlil/edn.js) */
const attRet=L=>L.find(attOk)||L.reduce((b,r)=>ansN(r)>ansN(b)?r:b,null);
/* 27.12.2026: its places in «Shu joyni eshitish»: of the wrong numbers ns of attempt r all, but of a short attempt only what was answered, as in Xatolarim (the result, the scene and the page «Dars» count the same) */
const attPl=(r,ns)=>attOk(r)?ns:ns.filter(n=>isAnswered(r&&r.ans,n));
/* 23.12.2026 (BIG-STEPS Part 5e): a mistake comes back after 1, 3, 7 and 14 days. One item per wrong question of a test's latest attempt,
   kept on this device (and on the server: revSync) (edunest_ielts:rev:<uid> = {"<test>:<n>": {a: that attempt's time, l: the step 0–4, d: the day it is due, c: the
   day it was last checked}}; days are Tashkent days). Step 0 comes back the day after the attempt; checked right on (or after) its day it
   goes on (1 → 3 → 7 → 14 days, then learned, l = 4); checked wrong it comes back the next day (step 0); a right answer before its day
   changes nothing. A new attempt of the test starts its mistakes again. Practice only: never a result, a band, km or a place. */
const REV_D=[1,3,7,14],REV_MAX=5;   /* 25.12.2026: five a day, done after five (before: 20) */
const revDay=t=>Math.floor((+t+5*36e5)/864e5);
function revItem(o,test,n,at){const x=o&&o[test+':'+n];return x&&x.a===+at&&x.l>=0?x:{a:+at,l:0,d:revDay(at)+REV_D[0]}}
const revDue=(x,now)=>x.l<REV_D.length&&revDay(now)>=x.d;
function revStep(x,ok,now){const c=revDay(now);if(!ok)return {a:x.a,l:0,d:c+REV_D[0],c};if(!revDue(x,now))return x;
  const l=x.l+1;return {a:x.a,l,d:l<REV_D.length?c+REV_D[l]:x.d,c}}
const revKey=uid=>'edunest_ielts:rev:'+uid,revGet=uid=>devGet(revKey(uid));
/* res: [[n, right?], …] of one test's attempt (its time at), checked at now */
function revMark(uid,test,at,res,now){const o=revGet(uid);res.forEach(([n,ok])=>{o[test+':'+n]=revStep(revItem(o,test,n,at),ok,now)});return devSet(revKey(uid),o)}
/* 25.12.2026: a repair right after a test that failed again (test.html check, tahlil/edn.js) comes back tomorrow, too. It is no review: it has no day of a check (c), so it takes nothing from today's five
   and the server does not get it (one that keeps a check of today, k, has its c and goes there with it, as {a, l, d, c}); w = when it failed (this device only), the first of today counts. A check of today stays noted, also when it was of an older attempt of the test: today's five stay done */
function revFail(uid,test,at,ns,now){const o=revGet(uid),c=revDay(now);ns.forEach(n=>{const x=revItem(o,test,n,at),y=o[test+':'+n],k=x.c||(y&&y.c===c?c:0);if((x.w&&revDay(x.w)===c)||(x.c===c&&!x.l))return;o[test+':'+n]=Object.assign({a:+at,l:0,d:c+REV_D[0],w:+now},k?{c:k}:{})});return devSet(revKey(uid),o)}
const revK=x=>x.w?1:!x.c?3:x.l?2:0;
/* today's review of the mistakes L = [{id, at, ns: the wrong numbers}] (newest attempt first): at most REV_MAX questions a day, the ones
   already checked today count; first those that were wrong at their last check (so «ertaga yana chiqadi» is true), then the failed repairs (the first ones first), then the others already
   in the cycle, then new ones in L's order (revK).
   → {G: [{id, ns}], n (questions today), left (due, but over today's limit), next (the first later day something is due, or null), nn (how
   many come that day, never more than the limit), w (how many mistakes are on each step: 1, 3, 7, 14 days, learned)} */
function revPlan(o,L,now){const day=revDay(now),due=[],w=[0,0,0,0,0],at={};let next=null;
  L.forEach((g,i)=>g.ns.forEach(n=>{const x=revItem(o,g.id,n,g.at);w[Math.min(x.l,4)]++;
    if(revDue(x,now))due.push({i,n,k:revK(x),w:x.w||0});else if(x.l<REV_D.length){at[x.d]=(at[x.d]||0)+1;if(next==null||x.d<next)next=x.d}}));
  due.sort((a,b)=>a.k-b.k||a.w-b.w||a.i-b.i||a.n-b.n);
  const T=due.slice(0,Math.max(0,REV_MAX-Object.values(o||{}).filter(x=>x&&x.c===day).length)),left=due.length-T.length;
  return {G:L.map((g,i)=>({id:g.id,ns:T.filter(x=>x.i===i).map(x=>x.n).sort((a,b)=>a-b)})).filter(g=>g.ns.length),n:T.length,left,next:left?day+1:next,
    nn:Math.min(REV_MAX,left?left+(at[day+1]||0):at[next]||0),w}}
/* how many of these failed repairs (revFail) are sure to be among tomorrow's five, so the result may say «ertaga»: the reviews go before them, both those that were wrong already and those that can still be
   wrong today. old: there are mistakes of an older attempt that may be due today and have no note here; live(test, at): is this note's attempt the one whose mistakes come back (without it every note counts) */
function revSure(uid,test,at,ns,now,old,live){const o=revGet(uid),day=revDay(now),mine=(k,x)=>x.a===+at&&k.split(':')[0]===test,X=Object.keys(o).map(k=>[k,o[k]]).filter(([k,x])=>x&&x.l<REV_D.length&&(mine(k,x)||!live||live(k.split(':')[0],x.a)));
  const no=X.filter(([,x])=>!revK(x)),today=Object.values(o).filter(x=>x&&x.c===day).length,open=Math.max(0,REV_MAX-today-no.filter(([,x])=>x.d<=day).length),may=old?open:Math.min(open,X.filter(([,x])=>revK(x)&&x.d<=day).length);
  const Q=X.filter(([,x])=>x.w&&x.d<=day+1).sort(([j,x],[k,y])=>x.w-y.w||+j.split(':')[1]-+k.split(':')[1]).slice(0,Math.max(0,REV_MAX-no.length-may));
  return Q.filter(([k,x])=>mine(k,x)&&ns.includes(+k.split(':')[1])).length}
/* the same days on every device (SITE & SERVER's idue / idues, 23.12.2026): the server keeps the newest record of each mistake, as this log
   has it. Newer = a newer attempt, else a later check, else the lower step (a wrong answer that day): the same rule there and here, so
   sending twice, late or from two devices is safe. revSync takes what is newer there and sends what is newer here (at most 1000 at a time,
   the rest at the next visit) → how many records came; null = no answer in 8 s, or the server before this: this device goes on alone.
   A mistake this device had checked before and another one has answered wrong since is not «Tuzatildi» here any more (revUnfix: the numbers
   the player keeps in edunest_ielts:fix:<uid>:<test>:<attempt>).
   A check of a day that has not come (this phone's date was ahead for a while) would win over every later one and keep its mistake away for
   weeks. The server never takes one (due.ts): what it did not take, and what is a day to come by this phone's date too, goes. What it has or
   takes is real, also when this phone's date is behind */
const revUnfix=(uid,id,at)=>{const [t,n]=id.split(':'),k='edunest_ielts:fix:'+uid+':'+t+':'+at;try{const a=JSON.parse(localStorage.getItem(k)||'[]');
  if(Array.isArray(a)&&a.some(x=>+x===+n))localStorage.setItem(k,JSON.stringify(a.filter(x=>+x!==+n)))}catch(e){}};
const revNew=(x,y)=>!y||x.a>y.a||(x.a===y.a&&((x.c||0)>(y.c||0)||((x.c||0)===(y.c||0)&&x.l<y.l)));
async function revSync(url,uid,t){
  const ask=rev=>Promise.race([(rev?fetch(url,{method:'POST',body:JSON.stringify({action:'idues',id:uid,t,rev})}):fetch(url+'?'+new URLSearchParams({action:'idue',id:uid,t}))).then(r=>r.json()).catch(()=>null),
    new Promise(r=>setTimeout(r,8e3,null))]);
  const j=await ask(),R=j&&j.ok&&j.rev;if(!R||typeof R!=='object')return null;
  const o=revGet(uid);let n=0;Object.keys(R).forEach(k=>{const x=R[k],y=o[k];if(!x||!revNew(x,y))return;if(y&&y.a===x.a&&x.c&&!x.l)revUnfix(uid,k,x.a);o[k]=x;n++});if(n)devSet(revKey(uid),o);
  const up=Object.entries(o).filter(([k,x])=>x&&x.c&&revNew(x,R[k])).slice(0,1000);if(!up.length)return n;
  const w=await ask(Object.fromEntries(up)),K=w&&w.ok&&w.rev;if(!K||typeof K!=='object')return n;
  const q=revGet(uid),m=revDay(Date.now())+1;let g=0;up.forEach(([k,x])=>{const y=q[k];if(!y||y.a!==x.a||y.c!==x.c||y.c<=m||!revNew(y,K[k]))return;if(K[k])q[k]=K[k];else delete q[k];g++});
  if(g)devSet(revKey(uid),q);return n+g}
/* 23.12.2026 (Part 5a): the last score of each practised set (Savol turlari), on this device only:
   edunest_ielts:prac:<uid> = {"<test>:<its first question>": [when, right, questions, question type]} */
const pracKey=uid=>'edunest_ielts:prac:'+uid,pracGet=uid=>devGet(pracKey(uid));
function pracMark(uid,test,n,right,q,now,type){const o=pracGet(uid);o[test+':'+n]=[+now,right,q,type||''];return devSet(pracKey(uid),o)}
/* 28.12.2026 «Bitta qism»: Part 1 of a Listening test alone: [from, to (seconds in the recording that the site plays), its questions 1 to n]. The seconds: IELTS materials' ready/part1-times/part1.json; Listening 9: the recording with
   its parts in the right order (ready/listening-9-order), never the older one. No row here = the test is not offered in pieces. Kept in the practice log as <test>:q1 */
const QISM={l1:[1.45,288.8,10],l2:[51,423.6,10],l3:[53.4,434.65,10],l5:[50.95,522.1,10],l6:[44.25,418.05,10],l7:[43.55,342.7,10],l8:[45.6,342.7,10],l9:[0,349.5,10],l10:[.45,294.7,10],lp1:[50,410.65,13]};
/* 25.12.2026: the days with a finished small step: a round of «Dars» (app/dars.js), a review, a set of one type or one text, a repair of mistakes (test.html). Kept on this device only until the
   server keeps them: edunest_ielts:ish:<uid> = {"<Tashkent day, revDay>": 1}. The steps' own notes hold only the last time of each thing, so the days are collected from them at every step's end and
   whenever they are shown: the last check of each mistake (also the ones another device sent, revSync), each set's last practice, each kind's last round; now = this moment too, for a repair, which
   keeps no day of its own. A day that has not come (this phone's date was ahead) never counts. → the day numbers */
const workKey=uid=>'edunest_ielts:ish:'+uid;
function workDays(uid,now){const o=devGet(workKey(uid)),to=revDay(Date.now()),n=Object.keys(o).length,V=x=>Object.values(x||{});
  [now?revDay(now):0,...V(revGet(uid)).map(x=>x&&x.c),...V(pracGet(uid)).map(x=>x&&revDay(x[0])),...V(devGet('edunest_ielts:krt:'+uid).d)].forEach(d=>{if(d>0&&d<=to)o[d]=1});
  const L=Object.keys(o);if(L.length>n)devSet(workKey(uid),o);return L.map(Number).filter(d=>d>0&&d<=to)}
/* the small sounds (ovoz/: one free set by 3 MAIN PLATFORMS for the three sites, one home for every page of this one; the big night, 23.12.2026). A sound answers a press: never by itself, never before the first press, never in a
   running test, a recording or a Writing task. One setting on this device (edunest-ovoz: on unless switched off). ovozOn(address) brings them when the first card or the result is on screen;
   ovoz(name) plays one (which sound when: sfx's README: tap a choice, right, wrong, crack the ice breaks, page the next question, melt a repaired mistake, win once at the end, all right); ovozBtn(b, address) makes an empty button the small speaker */
let OVZ=null,OVQ=false;const ovozQuiet=v=>{OVQ=!!v;if(self.Sfx)self.Sfx.quiet(OVQ)};   /* true: nothing can sound, also when the file comes later (test.html, tahlil/edn.js: everywhere but on the clear result) */
const ovoz=n=>{if(self.Sfx)self.Sfx.play(n)};
const ovozOn=u=>self.Sfx?Promise.resolve():OVZ||(OVZ=new Promise((ok,no)=>{const s=document.createElement('script');s.dataset.names='tap right wrong crack page join melt win';s.onload=()=>{if(!self.Sfx)return no(new Error('sfx'));if(OVQ)self.Sfx.quiet(true);self.Sfx.load('right wrong crack');ok()};s.onerror=()=>{OVZ=null;s.remove();no(new Error('sfx'))};s.src=u;document.head.append(s)}));
const ovozBtn=(b,u)=>{b.hidden=true;if(u)ovozOn(u).then(()=>{self.Sfx.button(b);b.hidden=false},()=>{})};
/* ===== V2 (local, not live; 06.12.2026, IEL-01): a finished attempt is kept on this device until the server says it saved it =====
   ob:<uid> = [{aid, test, at, raw, band, parts, mins, ans, secs, free, first, an, F, st, tries}] — one list per signed-in student, so
   another student signing in on the same phone never sees or sends it. It is written BEFORE the running test's state is cleared and is
   removed only when the server answers ok, or when the student's own saved results already hold it (the answer to an earlier send was
   lost after the server saved it). The body sent is the old `ires` body (+ lv, redesign v10).
   st: 'local' (kept here, not sent yet / no internet) · 'sending' · 'fail' (the server refused or did not answer)
   Redesign (api-ielts v10, 10.12.2026): the server marks the answers itself and answers {ok, raw, band, parts, at}; its figure is kept
   in OB.saved[aid] (this page's memory only). An attempt may carry lv (how many times the student left the test page: only counted). */
const OB={
  key:uid=>ST+'ob:'+uid,
  /* can this browser keep anything (private mode, storage full or blocked)? */
  can:(()=>{try{const k=ST+'ob:__t';localStorage.setItem(k,'1');localStorage.removeItem(k);return true}catch(e){return false}})(),
  list(uid){try{const a=JSON.parse(localStorage.getItem(this.key(uid))||'[]');return Array.isArray(a)?a.filter(x=>x&&x.aid&&x.test):[]}catch(e){return []}},
  put(uid,L){try{if(L.length)localStorage.setItem(this.key(uid),JSON.stringify(L));else localStorage.removeItem(this.key(uid));return true}catch(e){return false}},
  add(uid,a){const L=this.list(uid).filter(x=>x.aid!==a.aid);L.push(a);return this.put(uid,L)&&this.list(uid).some(x=>x.aid===a.aid)},
  get(uid,aid){return this.list(uid).find(x=>x.aid===aid)||null},
  set(uid,aid,patch){const L=this.list(uid),x=L.find(y=>y.aid===aid);if(!x)return;Object.assign(x,patch);this.put(uid,L)},
  /* an entry is dropped only once the server holds it (ok, or seen). One made by Tahlil olami's save hook (via 't') also leaves its id
     in tdone:<uid> (the last 30), whichever page sent it (the home page sends every kept attempt): so the hook answers 'ok' to the same
     attempt (t0) again and never sends it a second time (09.12.2026, one flow) */
  drop(uid,aid){const L=this.list(uid),x=L.find(y=>y.aid===aid),s=this.saved[aid];if(x&&x.via==='t')this.done(uid,aid);if(x&&s&&+s.at>0)this.fixTo(ST+'fix:'+uid+':'+x.test+':',+x.at,+s.at);this.put(uid,L.filter(y=>y.aid!==aid))},
  /* mistakes repaired before the result was sent are kept under this device's time (fix:<uid>:<test>:<at>); Xatolarim looks under the saved result's own */
  fixTo(k,a,b){if(a!==b)try{const g=t=>{const v=JSON.parse(localStorage.getItem(k+t)||'[]');return Array.isArray(v)?v:[]},L=g(a);if(!L.length)return;localStorage.setItem(k+b,JSON.stringify([...new Set(g(b).concat(L))].sort((x,y)=>x-y)));localStorage.removeItem(k+a)}catch(e){}},
  dkey:uid=>ST+'tdone:'+uid,
  dlist(uid){try{const a=JSON.parse(localStorage.getItem(this.dkey(uid))||'[]');return Array.isArray(a)?a.filter(x=>typeof x==='string'):[]}catch(e){return []}},
  done(uid,aid){try{localStorage.setItem(this.dkey(uid),JSON.stringify(this.dlist(uid).filter(x=>x!==aid).concat(aid).slice(-30)))}catch(e){}},
  newId:(uid,test)=>uid+'-'+test+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),
  /* the server already has it: only for an attempt sent before (tries > 0), and only a saved result of the same test and minutes,
     saved after the attempt was frozen (2 minutes' slack for the phone's clock), with the same answers when the saved result carries
     any (the non-empty ones, trimmed: the server marks them itself, so its raw can differ from this device's), else with the same raw
     score (today's rule). match gives that saved result (the newest when several match: most likely this attempt's own row), or null */
  ansKey:x=>JSON.stringify(Object.keys(x&&typeof x==='object'?x:{}).map(k=>[k,String(x[k]==null?'':x[k]).trim()]).filter(p=>p[1]!=='').sort((p,q)=>p[0]<q[0]?-1:p[0]>q[0]?1:0)),
  match(a,res){if(!(+a.tries>0))return null;const k=OB.ansKey(a.ans);
    return (res||[]).filter(r=>r&&r.test===a.test&&+r.mins===+a.mins&&+r.at>=+a.at-120000&&(OB.ansKey(r.ans)!=='[]'?OB.ansKey(r.ans)===k:+r.raw===+a.raw))
      .reduce((x,r)=>!x||+r.at>+x.at?r:x,null)},
  seen(a,res){const m=OB.match(a,res);if(m&&!OB.saved[a.aid])OB.saved[a.aid]={raw:+m.raw,band:+m.band,parts:m.parts,at:+m.at};return !!m},
  saved:{},
  busy:{},
  /* send one attempt ONCE. No quick automatic retries: when an answer is lost after the server saved, every retry would be one more
     saved result (the server has no attempt id). A later send first checks the student's saved results (seen). Returns 'ok' | 'fail' |
     'auth' | 'busy' (already being sent) */
  async send(uid,t,a,url){
    if(this.busy[a.aid])return 'busy';this.busy[a.aid]=1;
    try{const tries=(+a.tries||0)+1;a.tries=tries;this.set(uid,a.aid,{st:'sending',tries});
      const body={action:'ires',id:uid,t,test:a.test,raw:a.raw,band:a.band,parts:a.parts,mins:a.mins,ans:a.ans};
      if(a.lv!=null)body.lv=a.lv;
      try{const j=await fetch(url,{method:'POST',body:JSON.stringify(body)}).then(r=>r.json());
        if(j&&j.ok){if(j.raw!=null)this.saved[a.aid]={raw:+j.raw,band:+j.band,parts:j.parts,at:+j.at};this.drop(uid,a.aid);return 'ok'}
        if(j&&j.ok===false&&/auth|token|sign/i.test(String(j.error||''))){this.set(uid,a.aid,{st:'fail'});return 'auth'}}catch(e){}
      this.set(uid,a.aid,{st:'fail'});return 'fail'}
    finally{delete this.busy[a.aid]}}
};
/* ---- The student's bands (redesign "Break the Ice", 10.12.2026, plan Task 13) ----
   Built into js/app.js (Asosiy) and js/test.js (the result's crystal) by build.py, so both pages count the same way.
   scoresAt(results, at?, ai?) → {L?, R?, S?}: the newest band of each skill at or before `at` (no `at`: the newest of all): a result's test id
     l… → L, r… → R, the AI Speaking entries (aiBands) → S. A band that is not a number from 0 to 9 is skipped, so nothing shows NaN.
   overall(sc) → the overall band only when all four skills have one (IELTS needs four), the mean rounded as IELTS does (a fraction under .25
     down, under .75 to .5, else up); otherwise null. Writing has no page on IELTS yet, so today there is never an overall band.
   aiEntries(checks) → [{band, at, tag}]: IELTS AI's Speaking results (iaih's checks, newest first) worked out exactly as their page
     speaking.js shows its history ("Natijalar": groupHist + combine, their answer 10.12.2026): a check of one part = one entry, its own band,
     tag '1' | '2' | '3'; the rows of one full mock (the same mock id) = one entry at its newest row's place and time, counted only once all
     three parts are there, tag 'full', its band from the criteria: each criterion the rounded mean over the parts, the band the IELTS-rounded
     mean of the four (never the mean of the parts' bands); a row without a result is ignored. A band may be null (the entry is still listed).
   AI_SPIRE: the Speaking band is shown only while this is on. IELTS AI agreed 10.12.2026 (HANDOFF.md, Task 4): the newest entry of any kind,
     the same number their Speaking page shows.
   aiBands(url, id, t) → Promise<[{band, at, tag}]>: [] with no request while AI_SPIRE is off; else the read-only GET iaih (the call
     speaking.html makes) and the entries whose band is a number from 0 to 9; [] on a refusal, no network or a slow server (15 s). */
let AI_SPIRE=true;
const ieltsRound=v=>{const f=Math.floor(v),d=v-f;return d<.25?f:d<.75?f+.5:f+1};
const bandOk=b=>{if(b==null||b==='')return null;b=+b;return b>=0&&b<=9?b:null};
function scoresAt(results,at,ai){
  const lim=at==null?Infinity:+at,o={},t={};
  const put=(k,b,w)=>{b=bandOk(b);w=+w||0;if(b==null||w>lim)return;if(t[k]==null||w>t[k]){t[k]=w;o[k]=b}};
  (results||[]).forEach(r=>{if(!r)return;const c=String(r.test||'')[0];if(c==='l'||c==='r')put(c==='l'?'L':'R',r.band,r.at)});
  (ai||[]).forEach(e=>{if(e)put('S',e.band,e.at)});
  return o}
function overall(sc){if(!sc)return null;const v=['L','R','W','S'].map(k=>sc[k]);
  return v.every(x=>typeof x==='number'&&isFinite(x))?ieltsRound(v.reduce((a,b)=>a+b,0)/4):null}
const AI_CRIT=['fluency','vocabulary','grammar','pronunciation'];
function aiEntries(checks){
  const out=[],mocks={};
  (checks||[]).forEach(c=>{if(!c||!c.r)return;
    if(c.mock){const m=mocks[c.mock]=mocks[c.mock]||{at:c.at,rows:[]};m.rows.push(c);if(m.rows.length===1)out.push({mock:c.mock})}
    else out.push(c)});
  return out.map(c=>{
    if(!c.mock)return {band:c.r.band==null?null:+c.r.band,at:+c.at||0,tag:String(c.r.part||String(c.type||'').replace(/^s/,''))};
    const m=mocks[c.mock],rs=m.rows.map(x=>x.r);
    if(rs.length<3)return null;
    const sc=AI_CRIT.map(k=>Math.round(rs.reduce((a,r)=>a+((r.scores||{})[k]||0),0)/rs.length));
    return {band:ieltsRound(sc.reduce((a,b)=>a+b,0)/4),at:+m.at||0,tag:'full'}}).filter(Boolean)}
async function aiBands(url,id,t){
  if(!AI_SPIRE||!url||!id||!t)return [];
  const c=new AbortController(),tm=setTimeout(()=>c.abort(),15000);
  try{const r=await fetch(url+'?'+new URLSearchParams({action:'iaih',id,t}),{signal:c.signal}),j=await r.json();
    return j&&j.ok&&Array.isArray(j.checks)?aiEntries(j.checks).filter(e=>bandOk(e.band)!=null):[]}
  catch(e){return []}
  finally{clearTimeout(tm)}}

function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('on'),2600)}
async function cget(p,ms){const c=new AbortController();const tm=setTimeout(()=>c.abort(),ms||20000);try{const r=await fetch(CLOUD_URL+'?'+new URLSearchParams(p),{signal:c.signal});return await r.json()}finally{clearTimeout(tm)}}
/* ms: give up after that long (the sign-in forms); without it the request waits as long as the browser does */
async function cpost(b,ms){const c=new AbortController(),tm=ms?setTimeout(()=>c.abort(),ms):0;try{const r=await fetch(CLOUD_URL,{method:'POST',body:JSON.stringify(b),signal:c.signal});return await r.json()}finally{clearTimeout(tm)}}
/* the teacher's photo always in full quality (teacher.jpg); the small built-in copy only if that file fails */
const tph=i=>{i.addEventListener('error',()=>{if(i.src!==PHOTO)i.src=PHOTO});i.src='teacher.jpg'};
document.querySelectorAll('img.lg').forEach(i=>i.src=LOGO);document.querySelectorAll('img.tph').forEach(tph);

const TGI='<svg class="tgi" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.4 13.2l-4.7-1.5c-1-.3-1-1 .2-1.5L20.5 3c.9-.3 1.6.2 1.4 1.3z"/></svg>';
/* the test library (TESTS, NO, TN …) and the student's data: src/ielts/app/data.js (02.12.2026) */
/* in-page links (the landing's sections, the results wall's button): smooth scroll without changing the #/ route (lpScrollTo:
   app/landing.js, Lenis when it runs) */
document.querySelectorAll('[data-scroll]').forEach(a=>a.onclick=e=>{const t=document.getElementById(a.dataset.scroll);if(!t)return;e.preventDefault();lpScrollTo(t)});
/* landing menu on phones and tablets (Multi-Level 27.11.2026, on IELTS since 01.12.2026): the same links as the desktop bar;
   closes on a link, an outside tap, Esc or a page change */
{const bar=$('#lpBar'),b=$('#lpMenu'),nav=$('#lpNav');if(bar&&b&&nav){
  const set=o=>{bar.classList.toggle('open',o);b.setAttribute('aria-expanded',String(o))},isOpen=()=>bar.classList.contains('open');
  b.onclick=e=>{e.stopPropagation();set(!isOpen())};
  nav.addEventListener('click',e=>{if(e.target.closest('a'))set(false)});
  document.addEventListener('click',e=>{if(isOpen()&&!bar.contains(e.target))set(false)});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen()){set(false);b.focus()}});
  addEventListener('hashchange',()=>set(false));
  addEventListener('resize',()=>{if(isOpen()&&innerWidth>899)set(false)},{passive:true})}}
/* teacher certificates (Multi-Level page): papers on a desk, a magnifier on hover, and a full-quality viewer */
{const S=document.getElementById('cfStage'),P=S?[...S.querySelectorAll('.cf-paper')]:[];
if(P.length){const T=[...document.querySelectorAll('.cf-tile')];
  const front=i=>{S.dataset.front=i;T.forEach(t=>t.classList.toggle('on',+t.dataset.doc===i))};
  [...P,...T].forEach(b=>{const i=+b.dataset.doc;b.addEventListener('pointerenter',()=>front(i));b.addEventListener('focus',()=>front(i))});
  if(matchMedia('(hover:hover) and (pointer:fine)').matches)P.forEach(p=>{const L=p.querySelector('.cf-lens'),Z=2.5;let bg=0;
    p.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;
      if(!bg){bg=1;const s=p.querySelector('img');L.style.backgroundImage=`url("${p.dataset.full}"),url("${s.currentSrc||s.src}")`}
      const x=e.offsetX,y=e.offsetY;L.style.backgroundSize=`${p.offsetWidth*Z}px ${p.offsetHeight*Z}px`;
      L.style.backgroundPosition=`${75-x*Z}px ${75-y*Z}px`;L.style.translate=`${x}px ${y}px`;p.classList.add('lz')});
    p.addEventListener('pointerleave',()=>p.classList.remove('lz'))});
  const ic=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const lb=document.createElement('div');lb.className='cf-lb';lb.hidden=true;lb.setAttribute('role','dialog');lb.setAttribute('aria-modal','true');lb.setAttribute('aria-labelledby','cfLbT');
  lb.innerHTML=`<div class="cf-lb-bar"><div class="cf-lb-ttl"><b id="cfLbT"></b><small></small></div><span class="cf-lb-hd" title="To‘liq sifatdagi nusxa">HD</span>`+
    `<button type="button" data-a="z" aria-label="Kattalashtirish" aria-pressed="false">${ic('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/><path class="cf-zv" d="M11 8v6"/>')}</button>`+
    `<button type="button" data-a="x" aria-label="Yopish">${ic('<path d="M6 6l12 12M18 6 6 18"/>')}</button></div>`+
    `<div class="cf-lb-view"><img class="cf-lb-img" width="960" height="1358" alt="" draggable="false"></div>`+
    `<div class="cf-lb-foot"><button type="button" data-a="p" aria-label="Oldingi hujjat">${ic('<path d="m15 6-6 6 6 6"/>')}</button>`+
    `<p><b class="cf-lb-n"></b><span class="cf-lb-cap"></span></p>`+
    `<button type="button" data-a="n" aria-label="Keyingi hujjat">${ic('<path d="m9 6 6 6-6 6"/>')}</button></div>`;
  document.body.appendChild(lb);
  const q=s=>lb.querySelector(s),img=q('.cf-lb-img'),view=q('.cf-lb-view'),hd=q('.cf-lb-hd'),zb=q('[data-a="z"]');let cur=0,back=null,tok=0,off=[],drag=null,moved=0,sx=null;
  const zoom=(z,fx,fy)=>{lb.classList.toggle('zoom',z);zb.setAttribute('aria-pressed',z);zb.setAttribute('aria-label',z?'Kichraytirish':'Kattalashtirish');
    if(z){view.scrollLeft=fx*img.offsetWidth-view.clientWidth/2;view.scrollTop=fy*img.offsetHeight-view.clientHeight/2}else view.scrollTop=view.scrollLeft=0};
  const show=i=>{cur=(i+P.length)%P.length;const p=P[cur],s=p.querySelector('img'),t=++tok;zoom(false);
    img.src=s.currentSrc||s.src;img.alt=p.dataset.alt;q('#cfLbT').textContent=p.dataset.title;q('.cf-lb-ttl small').textContent=p.dataset.sub;
    q('.cf-lb-n').textContent=(cur+1)+' / '+P.length;hd.classList.remove('on');
    const cap=q('.cf-lb-cap');cap.textContent='';if(p.dataset.no){const a=document.createElement('a');a.href=p.dataset.verify;a.target='_blank';a.rel='noopener';a.dataset.copy=p.dataset.no;
      a.textContent='sertifikat.uzbmb.uz saytida tekshirish ↗';cap.append('Raqam '+p.dataset.no+' · ',a)}else cap.textContent='Shaxsiy raqamlar yashirilgan · rasmni bosib kattalashtiring';
    const f=new Image();f.src=p.dataset.full;f.decode().then(()=>{if(t===tok){img.src=f.src;hd.classList.add('on')}}).catch(()=>{});front(cur)};
  const open=i=>{back=document.activeElement;show(i);lb.hidden=false;off=[...document.body.children].filter(c=>c!==lb&&!c.inert);off.forEach(c=>c.inert=true);
    document.documentElement.classList.add('cf-lock');requestAnimationFrame(()=>lb.classList.add('in'));q('[data-a="x"]').focus()};
  const close=()=>{lb.classList.remove('in');lb.hidden=true;off.forEach(c=>c.inert=false);off=[];document.documentElement.classList.remove('cf-lock');if(back&&back.focus)back.focus()};
  document.querySelectorAll('[data-doc]').forEach(b=>b.addEventListener('click',()=>open(+b.dataset.doc)));
  /* certificate number: the copy button copies it, and the verify link copies it too, ready to paste on the official site */
  document.addEventListener('click',e=>{const c=e.target.closest('[data-copy]');if(!c)return;const n=c.dataset.copy,b=c.classList.contains('cf-copy')?c:null;
    const ok=()=>{if(b){b.textContent='Nusxalandi ✓';clearTimeout(b._t);b._t=setTimeout(()=>b.textContent='Nusxa olish',2000)}},
      no=()=>{const k=b&&b.parentNode.querySelector('.cf-no');if(k){const r=document.createRange();r.selectNodeContents(k);const s=getSelection();s.removeAllRanges();s.addRange(r)}};
    try{navigator.clipboard.writeText(n).then(ok,no)}catch(_){no()}});
  lb.addEventListener('click',e=>{const a=e.target.closest('[data-a]');if(a){const k=a.dataset.a;if(k==='x')close();else if(k==='z')zoom(!lb.classList.contains('zoom'),.5,0);else show(cur+(k==='n'?1:-1))}
    else if(e.target===view)close()});
  img.addEventListener('click',e=>{if(moved){moved=0;return}const r=img.getBoundingClientRect();zoom(!lb.classList.contains('zoom'),(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)});
  view.addEventListener('pointerdown',e=>{moved=0;if(e.pointerType==='mouse'&&lb.classList.contains('zoom'))drag={x:e.clientX,y:e.clientY,l:view.scrollLeft,t:view.scrollTop}});
  addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)moved=1;view.scrollLeft=drag.l-dx;view.scrollTop=drag.t-dy});
  addEventListener('pointerup',()=>{drag=null});
  view.addEventListener('touchstart',e=>{sx=lb.classList.contains('zoom')||e.touches.length>1?null:[e.touches[0].clientX,e.touches[0].clientY]},{passive:true});
  view.addEventListener('touchend',e=>{if(!sx)return;const t=e.changedTouches[0],dx=t.clientX-sx[0],dy=t.clientY-sx[1];sx=null;if(Math.abs(dx)>50&&Math.abs(dx)>1.5*Math.abs(dy))show(cur+(dx<0?1:-1))},{passive:true});
  document.addEventListener('keydown',e=>{if(lb.hidden)return;
    if(e.key==='Escape'){e.preventDefault();close()}else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(cur+(e.key==='ArrowRight'?1:-1))}
    else if(e.key==='Tab'){const f=[...lb.querySelectorAll('button')],a=f[0],z=f[f.length-1],o=document.activeElement;
      if(!lb.contains(o)){e.preventDefault();a.focus()}else if(e.shiftKey&&o===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&o===z){e.preventDefault();a.focus()}}})}}

/* ---------- session ---------- */
let S=null;try{S=JSON.parse(ls.get('session')||'null')}catch(e){}
/* a page change: the student app's look (st-mode, dark, st-night: Task 20's vault) is put back on by stShow() in src/ielts/app/shell.js. Redesign (Task 8): the
   landing and #/ustoz are dark (body.lpx-dark), the sign-in screen adds body.lpx-signin itself (login, tgBack); leaving the landing stops its
   motion (landingStop, app/landing.js) */
function show(id){['#landing','#ustoz','#guide','#app'].forEach(x=>$(x).classList.toggle('hide',x!==id));delete document.documentElement.dataset.lp;delete document.documentElement.dataset.app;/* the head boot's marks end here: upgrade U8's data-lp (app/boot.js lpFirst) and the app flag's data-app (appFirst; for Asosiy stShow() puts body.st-mode on right after, in the same step) */document.body.classList.remove('st-mode','dark','lpx-signin','st-night');
  document.body.classList.toggle('lpx-dark',id==='#landing'||id==='#ustoz');if(id!=='#landing')landingStop();scrollTo(0,0)}
/* nothing of this student stays for the next one on this device: the results kept for a quick start, the email that was typed or saved */
function forget(){if(S){if(kartaIs())qadamOut(S.uid);store(ST+'p:'+S.uid,null);store(ST+'xato:s:'+S.uid,null)}S=null;P=null;ui.krE='';ui.em=null;ui.nw=''}
function out(){forget();ls.set('session',null);ss.set('tk',null);location.hash='#/'}

/* ---------- routes ---------- */
function route(){
  const h=location.hash.replace(/^#\/?/,'').split('/');
  clearTimeout(ui.poll);ui.flow++;
  if(h[0]==='guide'||h[0]==='c1'){show('#guide');document.title='Listening qo‘llanmasi · A\'zamjon Toxirov · EDUNEST IELTS';return}
  document.title='EDUNEST IELTS · A\'zamjon Toxirov';
  if(h[0]==='teacher'){let id='';try{id=h[1]==='u'?decodeURIComponent(h[2]||''):''}catch(e){id=h[2]||''}teacher(id,h[1]==='ai'||h[1]==='lenta'?h[1]:'');return}   /* #/teacher, #/teacher/u/<uid>, #/teacher/ai, #/teacher/lenta */
  /* V2 (IEL-04): #/login/listening and #/login/reading keep the chosen skill through the sign-in (this tab only) */
  if(h[0]==='login'){if(SK[h[1]])ss.set('want',h[1]);if(S&&h[1]!=='unutdim'){if(kartaIs())darsKeep(S.uid);location.replace('#/me')}else login(h[1]);return}   /* signed in already: what was answered on savol/ as a visitor goes along */
  if(h[0]==='savol'&&kartaIs()){location.replace('savol/'+(h[1]?'#'+h[1]:''));return}   /* «5 savol · 4 daqiqa» has its own small page */
  if(h[0]==='parol'){parol(h[1]);return}   /* the link in the reset mail, signed in or not */
  if(h[0]==='me'){S?me(h):location.replace('#/login');return}
  /* the teacher page (redesign Task 8): public, the same for everyone, so it comes before the signed-in redirect */
  if(h[0]==='ustoz'){show('#ustoz');document.title='Ustoz · A\'zamjon Toxirov · EDUNEST IELTS';ustozStart();return}
  if(S&&!h[0]){location.replace('#/me');return}
  show('#landing');landingStart();
}
const ui={flow:0,poll:0};
addEventListener('hashchange',route);

/* ---------- sign-in: Telegram, or an email and a password ---------- */
const STAT={wait:'Telegram’da botni oching va <b>START</b> tugmasini bosing.',contact:'Botda <b>«📱 Raqamni yuborish»</b> tugmasini bosing, so‘ng shu sahifaga qayting.',expired:'Vaqt tugadi. Qaytadan boshlang.'};
/* 23.12.2026 (his «Approve»): Telegram first, and beside it an email with a password. One card (.ie-lcard.kr), an address for each screen, so
   the phone's Back button works: #/login (Kirish), #/login/yangi (Ro‘yxatdan o‘tish), #/login/unutdim (Parolni tiklash; for a signed-in
   student too, from Profil), #/parol/<k> (Yangi parol, the link in the reset mail). Looks and texts: IELTS design, next/landing.css .kr and
   9-ielts-design/notes/2026-12-23-email-kirish.md; the server: api-ielts mail.ts (imup, imin, imask, imset; Profil: imget, imadd). The email
   that was typed goes from screen to screen (ui.krE, in memory only); a password never does */
const KR_EYE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/><path class="x" d="M4.5 4.5l15 15"/></svg>';
const KR_NEW='Parol (kamida 8 ta belgi)',KR_NO='Ulanib bo‘lmadi. Internetni tekshirib, qayta urining.';
/* the server's answers: the text and the field it is about; any other answer (fail, not ready, an older server) = KR_LATER; no answer at all =
   KR_NO (it is about the internet) */
const KR_LATER='Hozir bo‘lmadi. Birozdan keyin qayta urining.',KR_TEACHER='<a href="https://t.me/teachertx" target="_blank" rel="noopener">@teachertx</a>';
const KR_T={bad:'Email yoki parol noto‘g‘ri. Tekshirib, qayta yozing.',wait:'Juda ko‘p urinish. Keyinroq qayta urinib ko‘ring.',email:'Emailni lotin harflarida, to‘liq yozing, masalan: ism@gmail.com',
  pw:'Parol kamida 8 ta belgidan iborat bo‘lsin.',easy:'Bu parolni topish oson. Boshqasini o‘ylab toping.',name:'Ism va familiyangizni yozing.',
  taken:'Bu email band. Hisobingiz bo‘lsa, <a href="#/login">shu yerdan kiring</a>.',auth:'Kirish muddati tugagan. Hisobdan chiqib, qayta kiring.',
  nomail:'Hozir xat yubora olmaymiz. Ustozga yozing: '+KR_TEACHER};
const KR_F={bad:'krP',pw:'krP',easy:'krP',email:'krE',taken:'krE',name:'krN'};
const krMail=v=>`<label for="krE">Email</label><input id="krE" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" value="${esc(v||'')}">`;
const krPw=(id,l,ac)=>`<label for="${id}">${l}</label><span class="kr-pw"><input id="${id}" name="password" type="password" autocomplete="${ac}" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="100"><button class="kr-eye" type="button" aria-pressed="false" aria-label="Parolni ko‘rsatish">${KR_EYE}</button></span>`;
const krForm=(f,b)=>`<form class="kr-f" novalidate>${f}<p class="kr-err" id="krErr" role="alert"></p>${b}</form>`;
const krGo=t=>`<button class="lp-btn ie-tgbtn ie-wide" type="submit">${t}</button>`;
const krLn=(...a)=>`<p class="kr-ln">${a.map(([h,t])=>`<a href="${h}">${t}</a>`).join('')}</p>`;
const krV=id=>$('#'+id).value.trim();
const krKeep=()=>{const e=$('.ie-lcard #krE');if(e)ui.krE=e.value.trim()};
/* the card on the page. A link to the address we are at («Boshqa usul bilan kirish», «Boshqa email yozish») changes no address: its screen is
   drawn here. say: the card changed under the student's hands, so a screen reader goes on from its heading */
function krCard(html,say){
  show('#app');document.body.classList.add('lpx-signin');$('#appSub').textContent='IELTS platformasi';
  $('#view').innerHTML=`<div class="ie-login"><div class="ie-lcard kr">${html}</div></div>`;const c=$('.ie-lcard');
  c.onclick=e=>{const a=e.target.closest('a[href^="#/"]');if(a&&a.getAttribute('href')===location.hash){e.preventDefault();route()}};
  if(say){const h=c.querySelector('h1');h.tabIndex=-1;h.style.outline='none';h.focus({preventScroll:true})}
}
/* a form at work. o: busy (the button's words while it waits), body() (what is sent), done(answer), opt (a field that may stay empty), T and F
   (this screen's own texts and fields), as(error) (the error this screen makes of it), fail(error) (true = the screen deals with it). One
   request at a time, the fields wait with it; no answer in 20 s = no connection; an answer that comes after the student left the screen is
   not used. A Cyrillic letter in the email's domain: the browser gives «…@xn--…», an address of nobody that the server would take */
function krBind(f,o){
  const b=f.querySelector('[type=submit]'),er=f.querySelector('.kr-err'),I=[...f.querySelectorAll('input')];let on=false;
  const say=(t,bad)=>{er.innerHTML=t;I.forEach(i=>bad&&bad.includes(i)?i.setAttribute('aria-invalid','true'):i.removeAttribute('aria-invalid'));if(bad&&bad[0])bad[0].focus()};
  f.oninput=e=>e.target.removeAttribute('aria-invalid');
  f.querySelectorAll('.kr-eye').forEach(e=>{const i=e.previousElementSibling;
    e.onmousedown=x=>x.preventDefault();   /* the field keeps the focus, so the phone's keyboard stays open */
    e.onclick=()=>{const v=i.type==='password';i.type=v?'text':'password';e.setAttribute('aria-pressed',String(v))}});   /* its name stays: a screen reader says «pressed» */
  f.onsubmit=async e=>{e.preventDefault();if(on)return;
    const none=I.filter(i=>i!==o.opt&&!i.value.trim());if(none.length){say('Hamma maydonni to‘ldiring.',none);return}
    const m=I.find(i=>i.id==='krE');if(m&&/@(.*\.)?xn--/i.test(m.value)){say(KR_T.email,[m]);return}
    on=true;I.forEach(i=>{i.readOnly=true});say('');const t=b.innerHTML,flow=ui.flow;b.textContent=o.busy;b.setAttribute('aria-busy','true');
    let j=null;try{j=await cpost(o.body(),20000)}catch(x){}
    on=false;I.forEach(i=>{i.readOnly=false});b.innerHTML=t;b.removeAttribute('aria-busy');
    if(flow!==ui.flow||!f.isConnected)return;
    if(j&&j.ok){o.done(j);return}
    const x=j&&(o.as?o.as(j.error):j.error);if(o.fail&&o.fail(x))return;
    const w=Object.assign({},KR_T,o.T)[x],i=w&&f.querySelector('#'+(Object.assign({},KR_F,o.F)[x]||'_'));
    say(w||(j?KR_LATER:KR_NO),i?[i]:null)};
}
/* signed in, whichever way: the same session. Another student's page may have been open here (the link of a reset mail).
   ui.nw: this page has just signed this student in (memory only: a reload, a saved sign-in and tgAdopt never count). me() asks it about the opening film */
function enter(r,hi){
  if(S&&S.uid!==r.uid)forget();
  S={uid:r.uid,t:r.t,name:r.user.name,tgu:r.user.tgu};ls.set('session',JSON.stringify(S));ui.krE='';ui.nw=S.uid;
  const n=kartaIs()?darsKeep(S.uid):0;   /* the five questions of savol/: what the visitor answered is the student's now */
  toast(ui.hi=(hi||'')+'Xush kelibsiz, '+S.name.split(' ')[0]+'!'+(n?` ${n} ta javobingiz saqlandi.`:''));   /* ui.hi: said again after the film (app/shell.js) */
}
function login(k){
  krKeep();const home=r=>{enter(r);location.hash='#/me'};
  if(k==='yangi'){
    krCard('<h1>Ro‘yxatdan o‘tish</h1><p class="ie-muted"><b>Avval Telegram orqali kirganmisiz?</b> Unda Telegram bilan kiring va emailni Profil’da qo‘shing: natijalaringiz saqlanadi.</p>'
      +krForm('<label for="krN">Ism va familiya</label><input id="krN" name="name" type="text" autocomplete="name" maxlength="60">'+krMail(ui.krE)+krPw('krP',KR_NEW,'new-password'),krGo('Ro‘yxatdan o‘tish'))
      +krLn(['#/login','Hisobim bor: kirish']));
    krBind($('.kr-f'),{busy:'Ochilmoqda…',body:()=>({action:'imup',name:krV('krN'),email:krV('krE'),pw:$('#krP').value}),done:home});return}
  if(k==='unutdim'){
    const back=S?['#/me/profil','Profilga qaytish']:['#/login','Kirishga qaytish'];
    krCard('<h1>Parolni tiklash</h1><p class="ie-muted">Emailingizni yozing. Yangi parol qo‘yish uchun havola yuboramiz.</p>'+krForm(krMail(ui.krE),krGo('Havolani yuborish'))+krLn(back));
    /* the server never says whether the email is known */
    krBind($('.kr-f'),{busy:'Yuborilmoqda…',body:()=>({action:'imask',email:krV('krE')}),done:()=>{krKeep();
      krCard(`<h1>Pochtangizni oching</h1><p class="ie-muted">Shu email bilan hisob bo‘lsa, havola bir necha daqiqada keladi: <b>${esc(ui.krE)}</b></p>
        <ul class="kr-ul"><li>Xat EDUNEST IELTS nomidan keladi.</li><li>Ko‘rinmasa, Spam papkasini qarang.</li><li>Havola 30 daqiqa ishlaydi, faqat bir marta.</li><li>Xat 10 daqiqada kelmasa, ustozga yozing: ${KR_TEACHER}</li></ul>
        <a class="lp-btn ie-tgbtn ie-wide" href="${back[0]}">${back[1]}</a>`+krLn(['#/login/unutdim','Boshqa email yozish']),1)}});return}
  krCard(`<h1>EDUNEST IELTS’ga kirish</h1><p class="ie-muted">O‘zingizga qulay usulni tanlang.</p>
    <div id="tgBox"><button class="lp-btn ie-tgbtn ie-wide" id="tgGo" type="button">${TGI}Telegram orqali kirish</button></div><p class="kr-or">yoki</p>`
    +krForm(krMail(ui.krE)+krPw('krP','Parol','current-password'),krGo('Email orqali kirish'))+krLn(['#/login/unutdim','Parolni unutdim'],['#/login/yangi','Ro‘yxatdan o‘tish'])
    +`<ul class="ie-why"><li>Telefon raqamingiz faqat ustoz bilan bog‘lanish uchun saqlanadi.</li><li>Sizga reklama yoki spam yuborilmaydi.</li></ul>
    <p class="kr-ln kr-bk"><a href="#/login">Boshqa usul bilan kirish</a></p><a class="ie-tlink" href="#/teacher">Ustoz paneli</a>`);
  /* .tg: only Telegram's steps on the card, its two lines about the number and the way back */
  $('#tgGo').onclick=()=>{$('.ie-lcard').classList.add('tg');tgFlow()};
  krBind($('.kr-f'),{busy:'Tekshirilmoqda…',body:()=>({action:'imin',email:krV('krE'),pw:$('#krP').value}),done:home,T:{wait:'Ko‘p urinish bo‘ldi. 15 daqiqadan keyin qayta urining.'}});
}
/* the link in the reset mail. Its key leaves the address, and so the browser's history, at once; it waits in this tab only (a phone that loads
   the page again while the student looks for a password keeps the form) and goes when it is used or dead. «+» after it: a try was
   sent and no answer has come (a lost one, or the page was loaded again while it waited), so the new password may be saved already and the
   link used up */
function parol(k){
  const drop=()=>{ui.pk='';ss.set('pk',null)};
  if(k!==undefined){history.replaceState(null,'','#/parol');drop();if(/^[0-9a-f]{64}$/.test(k)){ui.pk=k;ss.set('pk',k)}}
  const kept=ui.pk||ss.get('pk')||'',key=kept.slice(0,64);let lost=kept.length>64;
  if(!key&&k===undefined&&S){location.replace('#/me');return}
  krKeep();
  const old=say=>{drop();krCard('<h1>Havola eskirgan</h1><p class="ie-muted">Havola 30 daqiqa va faqat bir marta ishlaydi. Yangisini so‘rang.</p><a class="lp-btn ie-tgbtn ie-wide" href="#/login/unutdim">Yangi havola olish</a>'+krLn(['#/login','Kirish']),say)};
  const maybe=()=>{drop();krCard('<h1>Yangi parol saqlangan bo‘lishi mumkin</h1><p class="ie-muted">Internet uzilib, javob kelmadi. Avval yangi parolingiz bilan kirib ko‘ring. Kirmasa, yangi havola so‘rang.</p><a class="lp-btn ie-tgbtn ie-wide" href="#/login">Kirish</a>'+krLn(['#/login/unutdim','Yangi havola olish']),1);
    if(S)$('.ie-lcard .ie-tgbtn').onclick=()=>{forget();ls.set('session',null)}};   /* somebody is signed in here: #/login would open their page, not the form */
  if(!key){old();return}
  krCard('<h1>Yangi parol</h1><p class="ie-muted">Yangi parolni yozing. Saqlangach, hisobingiz shu yerda ochiladi.</p>'+krForm(krPw('krP','Yangi parol (kamida 8 ta belgi)','new-password'),krGo('Parolni saqlash')));
  krBind($('.kr-f'),{busy:'Saqlanmoqda…',body:()=>{ui.pk=key+'+';ss.set('pk',ui.pk);return {action:'imset',k:key,pw:$('#krP').value}},done:r=>{drop();enter(r,'Parol yangilandi. ');location.replace('#/me')},
    fail:x=>{if(x==='expired'){if(lost)maybe();else old(1);return true}
      if(!x)lost=true;else if(!lost){ui.pk=key;ss.set('pk',key)}return false}});
}
async function tgFlow(){
  const box=$('#tgBox'),flow=++ui.flow;box.innerHTML='<div class="ie-wait"><span class="ie-spin"></span>Tayyorlanmoqda…</div>';
  let j=null;try{j=await cpost({action:'tgStart',site:'ielts'})}catch(e){}
  if(flow!==ui.flow)return;
  if(!j||!j.ok){box.innerHTML='<p class="ie-err">Telegram bilan ulanib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.</p><button class="lp-btn ie-tgbtn ie-wide" id="tgGo" type="button">'+TGI+'Qayta urinish</button>';$('#tgGo').onclick=tgFlow;return}
  box.innerHTML=`<ol class="ie-steps"><li>Botni oching</li><li><b>START</b> ni bosing</li><li>Raqamingizni yuboring va shu sahifaga qayting</li></ol>
    <a class="lp-btn ie-tgbtn ie-wide" href="https://t.me/${esc(j.bot)}?start=${esc(j.nonce)}" target="_blank" rel="noopener">${TGI}Botni ochish</a>
    <p class="ie-stat" id="tgStat" aria-live="polite"><span class="dot"></span><span>${STAT.wait}</span></p>`;
  const end=Date.now()+14*60e3;
  while(flow===ui.flow&&Date.now()<end){
    let r=null;try{r=await cpost({action:'tgPoll',nonce:j.nonce})}catch(e){await new Promise(z=>setTimeout(z,1500))}
    if(flow!==ui.flow)return;
    if(r&&!r.ok){if(tgAdopt())return;$('#tgStat').innerHTML='<span>'+STAT.expired+'</span>';return}
    if(r&&r.st==='done'&&r.t){enter(r);location.hash='#/me';return}
    if(r&&STAT[r.st])$('#tgStat').innerHTML='<span class="dot"></span><span>'+STAT[r.st]+'</span>';
    await new Promise(z=>setTimeout(z,400));
  }
  if(flow===ui.flow)$('#tgStat').innerHTML='<span>'+STAT.expired+'</span>';
}
/* the bot's "🌐 Saytga qaytish" button opens <site>/?tgn=<nonce> (06.12.2026, his "Yes, add the button"):
   finish the sign-in here, in whichever browser Telegram opened. Since api-ielts v7 (09.12.2026) a finished nonce is kept
   120 s, so both tabs can collect it; after that it is 'expired': this browser's saved session, else a gentle "go back" card. */
const saved=()=>{let s=null;try{s=JSON.parse(ls.get('session')||'null')}catch(e){}return s&&s.t?s:null};
function tgAdopt(){const s=saved();if(!s)return false;S=s;ui.flow++;tgGo('#/me');return true}
function tgGo(h){if(location.hash===h)route();else location.hash=h}
async function tgBack(n){
  history.replaceState(null,'',location.pathname+location.hash);
  if(S&&S.t){tgGo('#/me');return}
  show('#app');document.body.classList.add('lpx-signin');$('#appSub').textContent='IELTS platformasi';
  $('#view').innerHTML='<div class="ie-login"><div class="ie-lcard"><h1>EDUNEST IELTS’ga kirish</h1><div class="ie-wait"><span class="ie-spin"></span>Kirilmoqda…</div></div></div>';
  let ex=false;
  for(let i=0;i<3;i++){let r=null;try{r=await cpost({action:'tgPoll',nonce:n})}catch(e){await new Promise(z=>setTimeout(z,1500));continue}
    if(r&&r.st==='done'&&r.t){enter(r);tgGo('#/me');return}
    if(r&&!r.ok){ex=r.error==='expired';break}}
  if(tgAdopt())return;
  if(ex){$('#view').innerHTML='<div class="ie-login"><div class="ie-lcard" id="tgDone"><h1>Kirish tugallandi</h1><p class="ie-muted">Avvalgi oynaga qayting — u yerda allaqachon kirgansiz.</p><a class="lp-btn ie-tgbtn ie-wide" href="#/login">Qaytadan kirish</a></div></div>';return}
  tgGo('#/login')}

/* ---------- student app: src/ielts/app/*.js (Multi-Level home, tabs, 02.12.2026); the old dashboard is gone ---------- */
/* ---------- teacher panel: src/ielts/app/teacher.js (table + km, a student's page with Xatolar, 02.12.2026) ---------- */

/* ---------- share ---------- */
$('#c1share').onclick=async()=>{const url=location.origin+location.pathname+'#/guide',text='Listening’ni 1.5 oyda 5.0 dan 7.5–8.0 ga chiqargan usul — A\'zamjon Toxirov, EDUNEST';
  if(navigator.share){try{await navigator.share({title:'EDUNEST IELTS',text,url})}catch(e){}}else window.open('https://t.me/share/url?url='+encodeURIComponent(url)+'&text='+encodeURIComponent(text),'_blank','noopener')};
/* filled in by build.py: the student app's modules (src/ielts/app/*.js) */

/* ================= IELTS 2.0: the tests and the student's data (02.12.2026) ================= */
/* the test library: same ids and minutes as TESTS in test.html (build.py checks they match).
   The ids keep the numbers of the teacher's pack (Listening 4 has no audio and Reading 9's answer key is wrong, so l4 and r9 are missing on purpose);
   the number students see is the test's place among its skill here (NO: 1–9 with no gaps, his wish 01.12.2026); a test added later goes at the end.
   02.12.2026: r27 = Reading 27 of the Dec–Jan predictions; a test with its own name shows that name instead of "Test N" (his words:
   "the two 27 tests are called December-January Prediction Test 27"); Listening 27 (l27) comes when its audio is here.
   09.12.2026: the Dec–Jan Prediction tests 11–30 (lp11–lp30, rp11–rp30, made by IELTS materials) + l27 with its audio, in number order
   (r27 between rp26 and rp28); they all have names, so the numbers of the unnamed tests above do not change. */
const TESTS=[
 {k:'listening',id:'l1',min:35},{k:'listening',id:'l2',min:39},{k:'listening',id:'l3',min:41},{k:'listening',id:'l5',min:34},
 {k:'listening',id:'l6',min:30},{k:'listening',id:'l7',min:26},{k:'listening',id:'l8',min:28},{k:'listening',id:'l9',min:26},
 {k:'listening',id:'l10',min:26},
 {k:'listening',id:'lp1',min:43,name:'December-January Prediction Test 1'},
 {k:'listening',id:'lp2',min:45,name:'December-January Prediction Test 2'},
 {k:'listening',id:'lp3',min:45,name:'December-January Prediction Test 3'},
 {k:'listening',id:'lp4',min:45,name:'December-January Prediction Test 4'},
 {k:'listening',id:'lp5',min:43,name:'December-January Prediction Test 5'},
 {k:'listening',id:'lp6',min:46,name:'December-January Prediction Test 6'},
 {k:'listening',id:'lp7',min:43,name:'December-January Prediction Test 7'},
 {k:'listening',id:'lp8',min:46,name:'December-January Prediction Test 8'},
 {k:'listening',id:'lp9',min:43,name:'December-January Prediction Test 9'},
 {k:'listening',id:'lp10',min:44,name:'December-January Prediction Test 10'},
 {k:'listening',id:'lp11',min:32,name:'December-January Prediction Test 11'},
 {k:'listening',id:'lp12',min:39,name:'December-January Prediction Test 12'},
 {k:'listening',id:'lp13',min:30,name:'December-January Prediction Test 13'},
 {k:'listening',id:'lp14',min:26,name:'December-January Prediction Test 14'},
 {k:'listening',id:'lp15',min:41,name:'December-January Prediction Test 15'},
 {k:'listening',id:'lp16',min:42,name:'December-January Prediction Test 16'},
 {k:'listening',id:'lp17',min:44,name:'December-January Prediction Test 17'},
 {k:'listening',id:'lp18',min:44,name:'December-January Prediction Test 18'},
 {k:'listening',id:'lp19',min:42,name:'December-January Prediction Test 19'},
 {k:'listening',id:'lp20',min:38,name:'December-January Prediction Test 20'},
 {k:'listening',id:'lp21',min:39,name:'December-January Prediction Test 21'},
 {k:'listening',id:'lp22',min:28,name:'December-January Prediction Test 22'},
 {k:'listening',id:'lp23',min:41,name:'December-January Prediction Test 23'},
 {k:'listening',id:'lp24',min:41,name:'December-January Prediction Test 24'},
 {k:'listening',id:'lp25',min:34,name:'December-January Prediction Test 25'},
 {k:'listening',id:'lp26',min:32,name:'December-January Prediction Test 26'},
 {k:'listening',id:'l27',min:31,name:'December-January Prediction Test 27'},
 {k:'listening',id:'lp28',min:32,name:'December-January Prediction Test 28'},
 {k:'listening',id:'lp29',min:30,name:'December-January Prediction Test 29'},
 {k:'listening',id:'lp30',min:31,name:'December-January Prediction Test 30'},
 {k:'reading',id:'r1',min:60},{k:'reading',id:'r2',min:60},{k:'reading',id:'r3',min:60},{k:'reading',id:'r4',min:60},
 {k:'reading',id:'r5',min:60},{k:'reading',id:'r6',min:60},{k:'reading',id:'r7',min:60},{k:'reading',id:'r8',min:60},
 {k:'reading',id:'r10',min:60},{k:'reading',id:'rp1',min:60,name:'December-January Prediction Test 1'},
 {k:'reading',id:'rp2',min:60,name:'December-January Prediction Test 2'},
 {k:'reading',id:'rp3',min:60,name:'December-January Prediction Test 3'},
 {k:'reading',id:'rp4',min:60,name:'December-January Prediction Test 4'},
 {k:'reading',id:'rp5',min:60,name:'December-January Prediction Test 5'},
 {k:'reading',id:'rp6',min:60,name:'December-January Prediction Test 6'},
 {k:'reading',id:'rp7',min:60,name:'December-January Prediction Test 7'},
 {k:'reading',id:'rp8',min:60,name:'December-January Prediction Test 8'},
 {k:'reading',id:'rp9',min:60,name:'December-January Prediction Test 9'},
 {k:'reading',id:'rp10',min:60,name:'December-January Prediction Test 10'},
 {k:'reading',id:'rp11',min:60,name:'December-January Prediction Test 11'},
 {k:'reading',id:'rp12',min:60,name:'December-January Prediction Test 12'},
 {k:'reading',id:'rp13',min:60,name:'December-January Prediction Test 13'},
 {k:'reading',id:'rp14',min:60,name:'December-January Prediction Test 14'},
 {k:'reading',id:'rp15',min:60,name:'December-January Prediction Test 15'},
 {k:'reading',id:'rp16',min:60,name:'December-January Prediction Test 16'},
 {k:'reading',id:'rp17',min:60,name:'December-January Prediction Test 17'},
 {k:'reading',id:'rp18',min:60,name:'December-January Prediction Test 18'},
 {k:'reading',id:'rp19',min:60,name:'December-January Prediction Test 19'},
 {k:'reading',id:'rp20',min:60,name:'December-January Prediction Test 20'},
 {k:'reading',id:'rp21',min:60,name:'December-January Prediction Test 21'},
 {k:'reading',id:'rp22',min:60,name:'December-January Prediction Test 22'},
 {k:'reading',id:'rp23',min:60,name:'December-January Prediction Test 23'},
 {k:'reading',id:'rp24',min:60,name:'December-January Prediction Test 24'},
 {k:'reading',id:'rp25',min:60,name:'December-January Prediction Test 25'},
 {k:'reading',id:'rp26',min:60,name:'December-January Prediction Test 26'},
 {k:'reading',id:'r27',min:60,name:'December-January Prediction Test 27'},
 {k:'reading',id:'rp28',min:60,name:'December-January Prediction Test 28'},
 {k:'reading',id:'rp29',min:60,name:'December-January Prediction Test 29'},
 {k:'reading',id:'rp30',min:60,name:'December-January Prediction Test 30'}];
const SK={listening:'Listening',reading:'Reading'};
/* questions per part: Listening 4 × 10, Reading 13 + 13 + 14, the same in every test but those in PSZT (build.py checks each test file
   against these two) */
const PSZ={listening:[10,10,10,10],reading:[13,13,14]};
/* the tests whose parts have other sizes (02.12.2026: Reading 27's passages are 14 + 13 + 13 questions) */
/* 06.12.2026: the Dec–Jan Prediction tests 1–10 (lp1–lp10, rp1–rp10, made by session 6) keep every question of the papers (his
   choice: "full tests"): 40–49 questions; QN = a test's number of questions */
const PSZT={r27:[14,13,13],lp1:[13,13,13,10],lp2:[13,13,10,13],lp3:[13,13,10,13],lp4:[10,13,13,13],lp5:[13,10,13,13],lp6:[10,13,13,13],lp7:[13,13,13,10],lp8:[13,13,10,13],lp9:[13,10,13,13],lp10:[13,13,13,7],rp1:[16,16,14],rp2:[13,16,16],rp3:[13,16,17],rp4:[16,13,17],rp5:[16,16,14],rp7:[16,16,14],rp8:[16,13,17],rp9:[16,13,17],
  rp14:[13,14,14],rp19:[14,13,13],rp23:[13,14,13],rp24:[14,13,13],rp25:[14,13,13],rp26:[14,13,13]};   /* 09.12.2026: + the Dec–Jan tests 11–30 whose parts are not 13/13/14 (rp14 has 41 questions) */
const pszOf=id=>PSZT[id]||PSZ[skOf(id)];
const QN=id=>pszOf(id).reduce((a,b)=>a+b,0);
const NO=id=>{const x=TESTS.find(t=>t.id===id);return x?TESTS.filter(t=>t.k===x.k).indexOf(x)+1:String(id).slice(1)};
/* the name students see: "Test N" (N = NO), or the test's own name; the number on small badges (Xatolarim's L1 / R10 squares, the
   Ustoz paneli's T10): N, or the last number of the test's own name (r27 → 27) */
const NM=id=>{const x=TESTS.find(t=>t.id===id);return x&&x.name?x.name:'Test '+NO(id)};
const NUM=id=>{const x=TESTS.find(t=>t.id===id);return x&&x.name?(x.name.match(/\d+$/)||[''])[0]:NO(id)};
const TN=id=>{const x=TESTS.find(t=>t.id===id);return x?SK[x.k]+' · '+NM(id):String(id)};
const bestOf=(res,id)=>{const r=(res||[]).filter(x=>x.test===id);return r.length?r.reduce((a,b)=>+b.band>+a.band?b:a):null};
/* the skill of a test id (a result of a test that is not in TESTS any more still has a skill: its first letter) */
const skOf=id=>{const x=TESTS.find(t=>t.id===id);return x?x.k:String(id||'')[0]==='r'?'reading':'listening'};

/* days in Tashkent (UTC+5 all year, the server's days too) */
const TZO=5*36e5;
const tday=ms=>new Date(ms+TZO).toISOString().slice(0,10);
const dnum=d=>Math.round(Date.parse(d+'T00:00:00Z')/864e5);
const dstr=n=>new Date(n*864e5).toISOString().slice(0,10);
const WD=['Ya','Du','Se','Ch','Pa','Ju','Sh'];
const agoUz=t=>{if(!t)return 'hech qachon';const d=(Date.now()-t)/60000;if(d<2)return 'hozirgina';if(d<60)return Math.round(d)+' daqiqa oldin';if(d<1440)return Math.round(d/60)+' soat oldin';const n=Math.round(d/1440);return n===1?'kecha':n+' kun oldin'};
/* the days with at least one saved test, oldest first */
function testDays(res){return [...new Set((res||[]).filter(r=>r.at).map(r=>tday(r.at)))].sort()}
/* 25.12.2026: a day of work = a test day or a day with a finished small step (shared/score.js workDays: this device only, so the teacher's panel counts the tests alone) */
const actDays=p=>{if(typeof qadamSeen==='function')qadamSeen(p.user.uid);   /* a lesson finished since the last look: its day first (dars.js) */
  return [...new Set(testDays(p.res).concat(workDays(p.user.uid).map(dstr)))].sort()};
/* days of work in a row: cur = the run that ends today (or yesterday: today is not over yet), best = the longest run */
const WORK_T='5 savol, xatolarni takrorlash yoki bitta test. Shulardan bittasini qilsangiz, bugungi kun sanaladi.';   /* what a day needs: said wherever there is no row yet */
function streak(p,now){const D=actDays(p).map(dnum),set=new Set(D),t=dnum(tday(now||Date.now()));
  let best=0,run=0,prev=null;for(const n of D){run=prev!=null&&n===prev+1?run+1:1;if(run>best)best=run;prev=n}
  let d=set.has(t)?t:t-1,cur=0;while(set.has(d)){cur++;d--}
  return {cur,best}}
/* the best result of each skill (the highest band; the same band: more right answers) */
function bests(res){const o={listening:null,reading:null};
  (res||[]).forEach(r=>{const k=skOf(r.test),b=o[k];if(!b||+r.band>+b.band||(+r.band===+b.band&&+r.raw>+b.raw))o[k]=r});return o}
const doneSet=res=>new Set((res||[]).map(r=>r.test));
/* 28.12.2026: with those finished on this phone whose result still waits here (shared/outbox.js): none of them is offered as a new test */
const doneNow=res=>{const s=doneSet((res||[]).filter(Boolean));if(S)OB.list(S.uid).forEach(a=>s.add(a.test));return s};

/* ---- 23.12.2026 (BIG-STEPS Part 5 b–e): the wrong questions of the saved attempts ----
   An attempt's wrong question numbers, worked out once from its saved answers and the test file with the player's own scoring (scoreAll),
   then kept on this device: ST+'att:'+uid = {"<test>:<at>": [n, …]} (the empty ones, too); 0 = not all of its answers were saved, so it is
   not counted. For the accuracy an attempt counts with at least 20 answers (attOk), for the mistakes that come back with one (attRet: both in
   shared/score.js, the player has the same rules). */
const attId=r=>r.test+':'+r.at+(KEYFIX[r.test]?':k'+KEYFIX[r.test]:'');   /* a corrected key (shared/score.js): its list is worked out anew */
let ATT=null;   /* {uid, o}: read from the device once a page load */
const attAll=uid=>(ATT&&ATT.uid===uid?ATT:(ATT={uid,o:devGet(ST+'att:'+uid)})).o;
const attSave=uid=>devSet(ST+'att:'+uid,attAll(uid));
/* the attempts that count for a skill's accuracy by type: each exam-format test's (40 questions) first one (a second try knows the answers),
   the newest 10 tests */
const attFirst=(p,k)=>{const o={};p.res.slice().sort((a,b)=>(+a.at||0)-(+b.at||0)).forEach(r=>{if(!o[r.test]&&skOf(r.test)===k&&QN(r.test)===40&&TESTS.some(x=>x.id===r.test)&&attOk(r))o[r.test]=r});
  return Object.values(o).sort((a,b)=>(+b.at||0)-(+a.at||0)).slice(0,10)};
/* is there anything to count for the accuracy: else Tahlil does not ask for the tag file or a test file */
const attAny=p=>p.res.some(r=>TESTS.some(x=>x.id===r.test)&&attOk(r));
/* the attempts whose mistakes come back (Bugun takrorlash): one of each test (attRet, as Xatolarim's xList),
   the newest 10 tests and the older ones already in the review's days (a limit: the home page must not load every test of a long history; at
   most REV_MAX mistakes a day come back anyway) */
const attBack=p=>{const o=revGet(p.user.uid),on=new Set(Object.keys(o).map(k=>attId({test:k.split(':')[0],at:(o[k]||{}).a})));return xList(p).filter(ansN).filter((r,i)=>i<10||on.has(attId(r)))};
const attHas=p=>attBack(p).length>0;   /* can anything come back: else Asosiy makes no plan */
/* their mistakes, as revPlan (shared/score.js) wants them: only what was answered */
const attRev=p=>{const o=attAll(p.user.uid);return attBack(p).filter(r=>Array.isArray(o[attId(r)])).map(r=>({id:r.test,at:+r.at,ns:o[attId(r)].filter(n=>isAnswered(r.ans,n))}))};
/* the attempts of both kinds not worked out yet */
const attMiss=p=>[...new Set([...attBack(p),...attFirst(p,'listening'),...attFirst(p,'reading')])].filter(r=>attAll(p.user.uid)[attId(r)]===undefined);
/* works them out in the background, three test files at a time, then calls then(); a file that did not open is asked for again after 30 s
   at the earliest (ATF: when it failed; every visit of a page calls this). The days of the mistakes (revSoon) can come meanwhile and need an
   older attempt too: it goes on with that one, never by itself with one that failed (on a very weak line it would go round for ever) */
let ATJ=null;
const ATF={},attNew=p=>attMiss(p).filter(r=>!(Date.now()-ATF[attId(r)]<3e4));
/* is there one that was never tried since this page was opened: what is worth waiting for */
const attWait=p=>attMiss(p).some(r=>!ATF[attId(r)]);
function attSoon(p,then){const uid=p.user.uid,ik=p.ik;if(!ik)return;
  if(!ATJ){const N=attNew(p);if(!N.length)return;const o=attAll(uid);let i=0;
    const one=async()=>{while(i<N.length){const r=N[i++];try{const s=scoreAll(await docOf(r.test,ik),Object.assign({},r.ans)),w=[];
      for(let n=1;n<=QN(r.test);n++)if(!s.ok[n])w.push(n);o[attId(r)]=isCut(r.test,s.raw,r.raw)?0:w}catch(e){ATF[attId(r)]=Date.now()}}};
    ATJ=Promise.all([one(),one(),one()]).then(()=>{const keep=new Set(p.res.map(attId));Object.keys(o).forEach(k=>{if(!keep.has(k))delete o[k]});devSet(ST+'att:'+uid,o);ATJ=null})}
  ATJ.then(()=>{if(P&&P.user.uid===uid&&attWait(P))attSoon(P,then);then()})}
/* the days the mistakes come back, the same on every device (shared/score.js revSync): asked once after each load of the student's data, by
   Asosiy and Xatolarim; then(how many records came) when it ends. No answer (no internet, an older server): this device goes on alone, asked
   again at a later visit. revKnown: asked since these data came (p.at; a page can stay open overnight), so the day's plan is made from the
   right days */
let RVS=null;
const revKnown=p=>!!RVS&&RVS.uid===p.user.uid&&RVS.at===p.at&&!!RVS.end;
function revSoon(p,then){const uid=p.user.uid;if(!p.ik||!S)return;
  if(!RVS||RVS.uid!==uid||(RVS.end&&(RVS.at!==p.at||(RVS.n===null&&Date.now()-RVS.end>3e4)))){const o=RVS={uid,at:p.at,end:0,n:null};
    o.j=revSync(CLOUD_URL,uid,S.t).then(n=>{o.n=n;o.end=Date.now()})}
  const o=RVS;if(!o.end){o.at=p.at;o.j.then(()=>then(o.n))}}
/* this student in the race (api-ielts v2's board): km all time / this week / last week, the place (equal km = the same place),
   how many runners, km to the next place; null when the server sends no board (api-ielts v1) */
function kmMe(p){const R=p&&p.board&&p.board.rows;if(!R||!R.length)return null;const me=R.find(r=>r.me);if(!me)return null;
  const better=R.filter(r=>r.T>me.T);
  return {T:+me.T||0,w:+me.w||0,l:+me.l||0,place:better.length+1,n:R.length,gap:better.length?Math.min(...better.map(r=>r.T))-me.T:0,
    wplace:me.w>0?R.filter(r=>r.w>me.w).length+1:0}}

/* a test begun and not finished on this device: when it was begun, or 0 (the player keeps it until its timer would have ended; 09.12.2026:
   also one inside Tahlil olami, tRun); running = the newest of them. 23.12.2026: not a second try without a clock (free: 30 days in the
   player, for ever in Tahlil olami): it never counts, and begun and left it would be the next step, and today's plan never done, for weeks;
   Imtihon xonasi's tile still says «Davom etmoqda» */
function runOf(id){if(!S)return 0;let b=0;try{const s=JSON.parse(ls.get('run:'+S.uid+':'+id)||'null');if(s&&!s.free&&s.end>Date.now())b=+s.start||1}catch(e){}
  const t=tRun(id);return t&&t.end!==Infinity&&t.end>Date.now()?Math.max(b,t.start):b}
function running(){let best=null;TESTS.forEach(x=>{const st=runOf(x.id);if(st&&(!best||st>best.start))best={x,start:st}});return best&&best.x}
/* 09.12.2026 (one flow, his words: "the student need to do the test before entering to the tahlil olami ... the tahlil olami need to
   open only after the student finishes the test"): the Reading tests with Tahlil olami (AN: build.py copies test.html's list here) are
   taken in reading-tahlil.html#<id>, the test first, then its analysis. Only an attempt the old player (test.html) already holds on this
   device for one of them (half-done, or finished and not yet sent: oldRun, the same rule as test.html's and the loader's) is finished
   there. testHref = the link that opens a test (mode 'review' | 'redo': test.html's views of the latest saved attempt). */
const AN=['rp1','rp2','rp3','rp4','rp5','rp6','rp7','rp8','rp9','rp10','rp11','rp12','rp13','rp14','rp15','rp16','rp17','rp18','rp19','rp20','rp21','rp22','rp23','rp24','rp25','rp26','r27','rp28','rp29','rp30','r1','r2','r3','r4','r5','r6','r7','r8','r10'];
function oldRun(id){if(!S)return false;if(OB.list(S.uid).some(a=>a.test===id&&a.via!=='t'))return true;
  try{const s=JSON.parse(ls.get('run:'+S.uid+':'+id)||'null');return !!(s&&s.A&&s.end&&(s.end>Date.now()||Object.keys(s.A).some(k=>String(s.A[k]).trim())))}catch(e){return false}}
const testHref=(id,mode)=>AN.includes(id)&&!oldRun(id)?'reading-tahlil.html#'+id:'test.html#'+id+(mode?'/'+mode:'');
const inTahlil=id=>testHref(id).startsWith('reading-tahlil');
/* Tahlil olami of test id is open: a finished attempt with answers, saved (res) or kept on this device (the loader's rule) */
const ansIn=x=>!!x&&typeof x==='object'&&Object.keys(x).some(k=>String(x[k]==null?'':x[k]).trim()!=='');
const anOpen=(id,res)=>(res||[]).some(r=>r.test===id&&ansIn(r.ans))||!!(S&&OB.list(S.uid).some(a=>a.test===id&&ansIn(a.ans)));
/* an exam in progress inside Tahlil olami: IELTS materials' page keeps each student's progress under this key (their note, 09.12.2026):
   {v:1, st, t0, dl, free, ans, …}; in progress = v 1, st 'exam', t0 > 0; it ends at dl (ms), an untimed re-take (free) never.
   → {start, end} or null (also for a test the old player is finishing: oldRun) */
function tRun(id){if(!S||!inTahlil(id))return null;
  try{const s=JSON.parse(localStorage.getItem('edunest-reading-analysis-'+id+'-v1-'+S.uid)||'null');
    return s&&s.v===1&&s.st==='exam'&&+s.t0>0?{start:+s.t0,end:s.free?Infinity:+s.dl||0}:null}catch(e){return null}}
/* the first test of skill k not done yet (done: a Set of test ids): the 40-question exam-format tests first, in TESTS order, then the
   long extra sets (his answer 13.12.2026, "40-question first"; the want branch below and test.html's result screen already did so) */
const newTest=(k,done)=>TESTS.find(t=>t.k===k&&!done.has(t.id)&&QN(t.id)===40)||TESTS.find(t=>t.k===k&&!done.has(t.id));
/* what to do next: an unfinished test, else the first new test (newTest) of the skill with less progress, else the weakest test */
function nextTest(res){
  const run=running();if(run)return {x:run,why:'Tugallanmagan test — qolgan joyidan davom ettiring.',go:'Davom ettirish'};
  const done=doneNow(res),L=TESTS.filter(x=>x.k==='listening'),R=TESTS.filter(x=>x.k==='reading');
  /* V2 (IEL-04): the skill chosen before signing in (#/login/listening | reading): its first 40-question test not done yet */
  const w=ss.get('want');if(SK[w]){const x=TESTS.find(t=>t.k===w&&!done.has(t.id)&&QN(t.id)===40)||TESTS.find(t=>t.k===w&&!done.has(t.id));if(x)return {x,want:1,why:`Siz ${SK[w]}’ni tanladingiz — mana shu bo‘limdagi navbatdagi test.`,go:'Boshlash'}}
  const pl=L.filter(x=>done.has(x.id)).length/L.length,pr=R.filter(x=>done.has(x.id)).length/R.length;
  for(const k of (pl<=pr?['listening','reading']:['reading','listening'])){const x=newTest(k,done);if(x)return {x,why:done.size?'Hali ishlanmagan test. Listening va Reading’ni navbatma-navbat ishlash eng foydali.':'Birinchi testdan boshlang: natija va sertifikat darhol chiqadi.',go:'Boshlash'}}
  const x=TESTS.filter(t=>bestOf(res,t.id)).sort((a,b)=>+bestOf(res,a.id).band-+bestOf(res,b.id).band)[0]||TESTS[0];
  return {x,why:'Barcha testlarni ishladingiz! Eng past natijangizni qayta ishlab, yaxshilang.',go:'Qayta ishlash'};
}

/* the student's data: P = {user, ik, res (newest first), board|null, v2, at}.
   imy (api-ielts v2) gives every own result with its answers; the old server (v1) answers imy with 'bad request', then ime
   (the newest 20 results, no answers). The race board (iboard) comes in parallel; without it (v1, or no network) there is no race.
   A copy without the IELTS key stays on this device (ST+'p:'+uid) for a quick first paint next time. */
let P=null;
const pKey=uid=>ST+'p:'+uid;
function pCached(){if(!S)return null;try{const p=JSON.parse(localStorage.getItem(pKey(S.uid))||'null');return p&&p.user&&p.user.uid===S.uid&&Array.isArray(p.res)?p:null}catch(e){return null}}
function pSave(){if(!P)return;try{localStorage.setItem(pKey(P.user.uid),JSON.stringify(Object.assign({},P,{ik:null})))}catch(e){}}
/* redesign Task 13: the student's target band (Maqsad on Asosiy: 4.0–9.0 in halves, or none). Saved on the server (api-ielts v10 igoal,
   edu.ielts_users.goal), so it follows the student to another phone; imy gives it back as user.goal. With no answer at all (no internet)
   it is kept on this device (ST+'goal:'+uid, the value as JSON) and shown, and sent on the next load or when the internet comes back;
   a refusal (an old server, an expired sign-in) keeps the server's goal. goalSet → true when the server saved it. */
const GOALS=[4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9];   /* 01.01.2027: + 4.0 and 4.5 (api-ielts v19 takes them; the older server answers 'goal' and the page says: later) */
const goalKey=uid=>ST+'goal:'+uid;
function goalPending(uid){const v=store(goalKey(uid));if(v==null)return undefined;try{const g=JSON.parse(v);return g===null||GOALS.includes(g)?g:undefined}catch(e){return undefined}}
function goalNow(p){const u=(p&&p.user)||{},uid=u.uid||(S&&S.uid),q=uid?goalPending(uid):undefined;if(q!==undefined)return q;
  const g=u.goal==null||u.goal===''?NaN:+u.goal;return GOALS.includes(g)?g:null}
let goalNo='';   /* why the last goal was refused: 'goal' = a server that does not take 4.0 or 4.5 yet */
async function goalSend(uid,t,g){let j=null;goalNo='';try{j=await cpost({action:'igoal',id:uid,t,goal:g})}catch(e){j=null}
  if(j&&j.ok){store(goalKey(uid),null);if(P&&P.user&&P.user.uid===uid){P.user.goal=g;pSave()}return true}
  if(j){store(goalKey(uid),null);goalNo=String(j.error||'')}return false}
async function goalSet(g){if(!S)return false;const uid=S.uid;store(goalKey(uid),JSON.stringify(g));return goalSend(uid,S.t,g)}
function goalFlush(){if(!S)return;const g=goalPending(S.uid);if(g!==undefined)goalSend(S.uid,S.t,g)}
addEventListener('online',goalFlush);
async function load(){
  const uid=S.uid,q={id:uid,t:S.t},ask=a=>cget(Object.assign({action:a},q)).catch(()=>null);
  /* redesign Task 13: + AI Speaking's entries (shared/bands.js aiBands: IELTS AI's read-only iaih, the Speaking band on Asosiy) */
  const [a,b,ai]=await Promise.all([ask('imy'),ask('iboard'),aiBands(CLOUD_URL,S.uid,S.t)]);
  let j=a;
  if(j&&j.ok===false&&j.error==='bad request')j=await ask('ime');   /* api-ielts v1 */
  if(!j||!S||S.uid!==uid)return null;   /* another student signed in here meanwhile: not theirs */
  if(j.ok===false)return j.error==='auth'?{auth:true}:null;
  const res=(j.results||[]).filter(r=>r&&r.test).slice().sort((x,y)=>(y.at||0)-(x.at||0)),prev=P&&P.user&&P.user.uid===S.uid?P:pCached();
  P={user:j.user||{uid:S.uid,name:S.name,tgu:S.tgu},ik:j.ik||null,res,
    /* the board: a refusal (the old server: 'bad request') = no race; no answer at all (network) = keep the one this device had */
    board:b&&b.ok&&Array.isArray(b.rows)?{wk:b.wk,now:b.now,rows:b.rows,last:Array.isArray(b.last)?b.last:[]}:b?null:(prev&&prev.board)||null,
    /* AI checks are never taken away, so an empty answer after entries this device has seen = no answer: keep them */
    ai:ai.length||!(prev&&Array.isArray(prev.ai)&&prev.ai.length)?ai:prev.ai,
    v2:!!(a&&a.ok),at:Date.now()};
  const nm=P.user.name||S.name,tg=P.user.tgu||'';if(nm!==S.name||tg!==(S.tgu||'')){S.name=nm;S.tgu=tg;ls.set('session',JSON.stringify(S))}
  pSave();goalFlush();return P;
}
/* app/navigator.js: the band navigator's numbers (upgrade U3, 13.12.2026, IELTS - WORK - JS). From the student's own results and goal:
   how many more right answers reach the goal (navGap), the part scores a result keeps (navParts), the weakest part over the newest
   results (navWeak) and the next test with its reason (navNext). Where the navigator has nothing to add (a test running, a skill chosen
   before sign-in, no goal, a skill with no result, the goal reached) it gives today's nextTest (data.js) unchanged. Asosiy shows them
   (U4). Uses band (shared/score.js) and TESTS, pszOf, QN, skOf, newTest, nextTest, running (data.js). */
const NAV_K=['listening','reading'];
/* the right answers still missing for the goal: the smallest r ≥ raw whose band reaches it, minus raw (a set of n questions counts
   as n of 40, as band() does); 0 when already there; null with no goal or when even n of n does not reach it */
function navGap(k,raw,n,goal){
  if(goal==null||!isFinite(goal)||!(n>0))return null;raw=Math.max(0,Math.floor(+raw||0));
  for(let r=raw;r<=n;r++)if(band(k,r,n)>=goal)return r-raw;
  return null;
}
/* the newest result of skill k */
const navLatest=(res,k)=>(res||[]).filter(r=>r&&skOf(r.test)===k).reduce((a,b)=>!a||(+b.at||0)>(+a.at||0)?b:a,null);
/* a result's right answers per part (its parts, a list or its JSON text), or null when missing or not this test's parts */
function navParts(r){
  let p=r&&r.parts;if(typeof p==='string'){try{p=JSON.parse(p)}catch(e){return null}}
  const z=r&&pszOf(r.test);if(!Array.isArray(p)||!z||p.length!==z.length)return null;
  return p.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=z[i])?p.slice():null;
}
const navPartName=(k,i)=>(k==='reading'?'Passage ':'Part ')+(i+1);
/* the weakest part: per skill the 3 newest results with parts (a skill with fewer than 2 is left out); the part with the lowest share
   of right answers wins, Listening Part 1–4 then Reading Passage 1–3 (a tie: the first). {k, i, n, size (one size for every part of
   the counted results, else null), avg (mean right in the part), oth (mean right per other part), pct, opct (the two shares in %)} */
function navWeak(res){
  let best=null;
  for(const k of NAV_K){
    const rs=(res||[]).filter(r=>r&&skOf(r.test)===k).sort((a,b)=>(+b.at||0)-(+a.at||0)).map(r=>({r,p:navParts(r)})).filter(o=>o.p).slice(0,3);
    if(rs.length<2)continue;
    const m=rs[0].p.length,right=Array(m).fill(0),size=Array(m).fill(0),sizes=new Set();
    rs.forEach(o=>{const z=pszOf(o.r.test);o.p.forEach((v,i)=>{right[i]+=v;size[i]+=z[i];sizes.add(z[i])})});
    const R=right.reduce((a,b)=>a+b,0),Z=size.reduce((a,b)=>a+b,0);
    for(let i=0;i<m;i++){const sh=right[i]/size[i];if(best&&sh>=best.sh)continue;
      best={k,i,n:rs.length,size:sizes.size===1?[...sizes][0]:null,avg:right[i]/rs.length,oth:(R-right[i])/(rs.length*(m-1)),
        pct:Math.round(sh*100),opct:Math.round((R-right[i])/(Z-size[i])*100),sh}}
  }
  if(!best)return null;delete best.sh;return best;
}
/* the next test: the skill with the larger gap to the goal (a tie: the one whose latest result is older), its first test not done
   (newTest: the 40-question tests first; none left: the other skill's); the reason names the gap and, when it is in that skill, the
   weakest part */
function navNext(res,goal){
  const base=nextTest(res);
  if(base.want||running()||goal==null)return base;
  const g={};
  for(const k of NAV_K){const r=navLatest(res,k);if(!r||!isFinite(+r.raw))return base;g[k]={at:+r.at||0,gap:navGap(k,+r.raw,QN(r.test),goal)}}
  if(!(g.listening.gap>0)&&!(g.reading.gap>0))return base;
  const gl=g.listening.gap||0,gr=g.reading.gap||0;
  const first=gl!==gr?(gl>gr?'listening':'reading'):(g.listening.at<=g.reading.at?'listening':'reading');
  const done=doneNow(res);
  for(const k of [first,NAV_K.find(s=>s!==first)]){
    if(!(g[k].gap>0))continue;
    const x=newTest(k,done);if(!x)continue;
    const w=navWeak(res);
    return {x,why:`Maqsadgacha yana ${g[k].gap} ta to‘g‘ri javob`+(w&&w.k===k?` · ${navPartName(k,w.i)} ni shu testda mashq qiling`:''),go:'Boshlash'};
  }
  return base;
}
/* ---- Lite mode (redesign "Break the Ice", 10.12.2026, plan Task 3) ----
   Every 3D effect has a calm, still version. Lite is on by itself when the device can't or shouldn't run 3D, and the student can turn it on
   or off in the footer (remembered). liteWhy decides from the facts, in this order (the first that applies wins):
     no WebGL2 → 'webgl2'; reduced motion → 'motion' (both always Lite); ?lite=1 → 'url'; ?lite=0 → full; footer switch on → 'pref';
     footer switch off → full; Data Saver → 'data'; ≤ 2 GB memory → 'mem'; ≤ 2 cores → 'cores'; otherwise full ('').
   At load: LITE = {on, why, probe} and <html data-lite="<why>|off">; probe = full and nobody chose full, so the 3D may still drop to Lite
   when its first 2 s run under 30 frames per second (fpsProbe) or its WebGL context is lost: liteSwitch('fps' | 'lost') then switches the
   page in place and fires the window event 'lite'. */
function liteWhy(e){
  if(!e.webgl2)return 'webgl2';
  if(e.reduce)return 'motion';
  if(e.q==='1')return 'url';
  if(e.q==='0')return '';
  if(e.pref==='1')return 'pref';
  if(e.pref==='0')return '';
  if(e.saveData)return 'data';
  if(e.mem!=null&&e.mem<=2)return 'mem';
  if(e.cores!=null&&e.cores<=2)return 'cores';
  return '';
}
function liteEnv(){
  let webgl2=false;
  try{const c=document.createElement('canvas').getContext('webgl2');webgl2=!!c;
    if(c){const x=c.getExtension('WEBGL_lose_context');if(x)x.loseContext()}}catch(e){}   // only asked, then given back at once
  let pref=null;try{pref=localStorage.getItem(ST+'lite')}catch(e){}
  const n=navigator,cn=n.connection||{};
  return {webgl2,reduce:!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches),q:new URLSearchParams(location.search).get('lite'),
    pref:pref==='1'||pref==='0'?pref:null,saveData:!!cn.saveData,mem:typeof n.deviceMemory==='number'?n.deviceMemory:null,
    cores:typeof n.hardwareConcurrency==='number'&&n.hardwareConcurrency>0?n.hardwareConcurrency:null};
}
let LITE={on:false,why:'',probe:false};
function liteSwitch(why){
  if(LITE.on)return;
  LITE={on:true,why:why,probe:false};document.documentElement.setAttribute('data-lite',why);
  window.dispatchEvent(new Event('lite'));
}
function litePref(v){
  try{if(v==null)localStorage.removeItem(ST+'lite');else localStorage.setItem(ST+'lite',v)}catch(e){}
  location.reload();
}
/* average frames per second over ms of VISIBLE time (a hidden tab draws no frames: a pause longer than half a second starts the count again) */
function fpsProbe(ms){
  ms=ms||2000;
  return new Promise(res=>{let n=0,t0=0,last=0;
    const tick=t=>{if(!t0||t-last>500){t0=t;n=0}else n++;last=t;
      if(n&&t-t0>=ms)return res(n*1000/(t-t0));requestAnimationFrame(tick)};
    requestAnimationFrame(tick)});
}
if(typeof document!=='undefined'){
  const e=liteEnv(),why=liteWhy(e);
  LITE={on:!!why,why:why,probe:!why&&e.q!=='0'&&e.pref!=='0'};
  document.documentElement.setAttribute('data-lite',why||'off');
}
/* ================= Sound (redesign "Break the Ice", plan Task 21, 10.12.2026) =================
   SND: the site's three sounds: crack (an ice-story block cracks: app/landing.js), chime (band9 turns the landing's crystal gold; a vault
   crystal opens: app/xazina.js) and click (the header's and the nav's buttons and links, and the app's own taps: shell.js sfx). Chime and
   click are made in code; the crack is the real ice of ovoz/ (the cards' and the clear result's player, shared/score.js ovozOn; 24.12.2026:
   the old one was made up, and the same four times). Its file comes only with the sound: SND.ice(), from the switch, or from the ice story
   when the sound was on already; without it a crack is silent. Off by default: on only after the student switches it on (the header switches [data-snd]: the landing's
   #lpSnd, the app's #sndSw; Profil's "Ovozlar" is the same setting), remembered on this device (localStorage <ST>snd = '1').
   Chime and click are played by FEEL (platform/feel.js: his sound engine; sine partials and filtered noise rendered once into buffers, one output,
   the same sound within 50 ms plays once, nothing before the page's first tap). FEEL.init({snd:false}) in shell.js: its AudioContext is
   made on the first switch-on, inside that tap, and never before. Never in test.html: it has neither FEEL nor this file. */
const SND={
  get on(){return !!FEEL.get('snd')},
  toggle(){const v=!FEEL.get('snd');FEEL.set('snd',v);if(self.Sfx)self.Sfx.on=v;else try{localStorage.setItem('edunest-ovoz',v?'1':'0')}catch(e){}sndApply();if(v){SND.ice();SND.click()}},   /* the card player's small sounds follow it (shared/score.js ovoz) */
  ice(){const u=self.KARTA_SRC&&KARTA_SRC.sfx;if(SND.on&&LP.on&&u)ovozOn(u).catch(()=>{})},   /* on the landing only: inside the app nothing cracks before a card opens, and the card brings its own */
  crack(){if(SND.on)ovoz('crack')},
  /* the player has its own switch (edunest-ovoz), on other pages too: the daily card, the map, a result. Switched off there: off here as well, so the speaker never says «on» while a crack is silent (25.12.2026) */
  same(){let s=null;try{s=localStorage.getItem('edunest-ovoz')}catch(e){}if(SND.on&&s==='0')SND.toggle()},
  chime(){FEEL.sound('chime')},
  click(){FEEL.sound('click')}
};
addEventListener('storage',e=>{if(e.key==='edunest-ovoz')SND.same()});addEventListener('pageshow',()=>SND.same());   /* another tab; the phone's Back */
/* the click of the header's and the nav's buttons and links (the switches play their own, once on); heard before the element's own
   handler runs (capture), because a handler may redraw the button (the theme button changes its icon) and leave the target outside it */
addEventListener('click',e=>{const t=e.target;
  if(t&&t.closest&&t.closest('.lpx-bar a,.lpx-bar button,.lp-bar a,#stBar button,#stBar .brand,.stnav a')&&!t.closest('[data-snd]'))SND.click()},true);
/* ================= Frost transitions and the small touches (redesign "Break the Ice", plan Task 21, 10.12.2026) =================
   frostGo(href, from): a change to another view of this page (a #/ route) as frost, under 600 ms. With the View Transitions API the old
   view frosts over while the new one is revealed by a circle that grows from the pressed element (next/theme.css: frOld, frNew; 0.32 s);
   without it a frost overlay grows from the pressed element (transform only), the view changes under it and the frost clears (about
   0.45 s; it is taken away at 560 ms whatever happens). Lite: a quick crossfade (the API's, frFade 0.2 s), or plain without the API.
   Plain: test.html, reading-tahlil.html and speaking.html (never into or inside a test: their links are not #/ routes), any other page,
   a second change while one runs, and reduced motion. The page's #/ links go through it (one listener, after the links' own handlers);
   go() and everything else navigate as before.
   The small touch, for a mouse only ((hover: hover) and (pointer: fine), checked when the page loads) and never under reduced motion:
   the magnetic buttons (.lpx-btn, the app's .btn.big: they lean toward the pointer, at most 6 px, with the CSS translate property, so
   their own transform stays theirs). The red underline that draws on a link's hover is CSS (next/landing.css).
   18.12.2026: the ice-dot that followed the pointer is gone, at his word («I DONT LIKE THE REDDISH SQUARE APPEARING? DOT LIKE
   SOMETHING»): no .icedot element, no FR.dot. */
const FR={busy:false};
const FR_PLAIN=/(^|\/)(test|reading-tahlil|speaking)\.html/i;
const frMotion=()=>!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
/* the hash change, and the route drawn under it: after hashchange (the route's own listener runs first), or 250 ms at most; no
   requestAnimationFrame here, because the page does not paint while a view transition waits for this */
function frRoute(href){return new Promise(res=>{let done=false;
  const fin=()=>{if(done)return;done=true;removeEventListener('hashchange',h);res()},h=()=>setTimeout(fin,0);
  addEventListener('hashchange',h);setTimeout(fin,250);location.hash=href})}
function frostGo(href,from){
  href=String(href||'');const hash=href.charAt(0)==='#';
  if(!hash||FR_PLAIN.test(href)||FR.busy||!frMotion()){if(hash)location.hash=href;else location.href=href;return}
  if(href===location.hash)return;
  const r=from&&from.getBoundingClientRect?from.getBoundingClientRect():null;
  const x=Math.round(r&&r.width?r.left+r.width/2:innerWidth/2),y=Math.round(r&&r.height?r.top+r.height/2:innerHeight/2),de=document.documentElement;
  if(typeof document.startViewTransition==='function'){
    de.style.setProperty('--frx',x+'px');de.style.setProperty('--fry',y+'px');de.classList.toggle('vt-lite',!!LITE.on);
    let t;FR.busy=true;
    try{t=document.startViewTransition(()=>frRoute(href))}catch(e){FR.busy=false;de.classList.remove('vt-lite');location.hash=href;return}
    t.finished.then(()=>{},()=>{}).then(()=>{FR.busy=false;de.classList.remove('vt-lite')});
    return}
  if(LITE.on){location.hash=href;return}
  FR.busy=true;
  const ov=document.createElement('div');ov.className='frost-ov';ov.setAttribute('aria-hidden','true');
  if(document.body.classList.contains('dark')||document.querySelector('#landing:not(.hide),#ustoz:not(.hide)'))ov.classList.add('night');
  ov.style.setProperty('--frx',x+'px');ov.style.setProperty('--fry',y+'px');
  ov.style.setProperty('--frr',Math.ceil(Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)))+'px');
  document.body.appendChild(ov);
  const end=()=>{if(ov.isConnected)ov.remove();FR.busy=false};
  setTimeout(end,560);
  void ov.offsetWidth;ov.classList.add('in');
  setTimeout(()=>frRoute(href).then(()=>{ov.classList.add('out');setTimeout(end,190)}),210);
}
/* the page's own #/ links */
addEventListener('click',e=>{
  if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const a=e.target&&e.target.closest&&e.target.closest('a[href^="#/"]');
  if(!a||a.target||a.hasAttribute('download'))return;
  const h=a.getAttribute('href');if(h===location.hash)return;
  e.preventDefault();frostGo(h,a);
});
/* the magnetic buttons */
(function frTouches(){
  if(!window.matchMedia||!matchMedia('(hover: hover) and (pointer: fine)').matches||!frMotion())return;
  let mag=null;
  const unlean=()=>{if(mag){mag.style.translate='';mag=null}};
  addEventListener('pointermove',e=>{
    if(e.pointerType&&e.pointerType!=='mouse')return;
    const t=e.target&&e.target.closest?e.target:null;
    const m=t&&t.closest('.lpx-btn,#app .btn.big');
    if(mag&&mag!==m)unlean();
    if(m&&!m.disabled){const b=m.getBoundingClientRect(),tr=(m.style.translate||'0px 0px').split(' ').map(parseFloat),
        cx=b.left-(tr[0]||0)+b.width/2,cy=b.top-(tr[1]||0)+b.height/2,
        lx=Math.max(-1,Math.min(1,(e.clientX-cx)/(b.width/2)))*6,ly=Math.max(-1,Math.min(1,(e.clientY-cy)/(b.height/2)))*6;
      m.style.translate=lx.toFixed(2)+'px '+ly.toFixed(2)+'px';mag=m}
  },{passive:true});
  document.documentElement.addEventListener('mouseleave',unlean);
  addEventListener('blur',unlean);
})();
/* ---- Kinetic type (redesign "Break the Ice", 10.12.2026, plan Task 8) ----
   kineticInit(root): every [data-kt] headline inside root rises line by line as it scrolls in (GSAP SplitText, masked lines, with
   ScrollTrigger; once). Lite (or the libraries missing): a plain fade as it scrolls in. Reduced motion: nothing moves, the text just shows.
   Each element is set up once (data-kt-on); SplitText keeps the words readable to screen readers (it labels the element, hides the copies).
   rollUp(el, to, {dec, ms}): the number in el counts up to `to` (dec decimals, ms long), ending exactly on it, then data-rolled="1";
   a second rollUp on the same element takes over from the value shown; a value that is not a number leaves the text as it is (never NaN);
   Lite and reduced motion show the value at once. */
function ktCalm(){return LITE.why==='motion'||!!(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches)}
/* the headline blink (13.12.2026, IELTS - DESIGN - CSS's report): first.css paints the landing before js/app.js arrives (EDN_BOOT from
   app/boot.js: lp set). When no loader is in front of it as this runs (a returning visit, or a first visit whose loader left before a
   late or dropped js/app.js came: boot.js then sets loader false), a [data-kt] of the landing already on screen keeps its words where
   they are: no rise, no Lite dim. The first visit (it rises as the loader leaves), the headlines further down and the pages route()
   shows (#/ustoz) are unchanged */
function ktShown(e){
  const B=globalThis.EDN_BOOT;if(!B||!B.lp||B.loader||typeof e.getBoundingClientRect!=='function'||!(e.closest&&e.closest('#landing')))return false;
  const r=e.getBoundingClientRect();return r.height>0&&r.bottom>0&&r.top<(globalThis.innerHeight||0)}
function kineticInit(root){
  if(!root||!root.querySelectorAll)return;
  const els=[...root.querySelectorAll('[data-kt]')].filter(e=>!e.dataset.ktOn);
  if(!els.length)return;
  els.forEach(e=>{e.dataset.ktOn='1'});
  if(ktCalm())return;
  const go=els.filter(e=>!ktShown(e));if(!go.length)return;   // the headline blink: see ktShown
  const G=globalThis.gsap,ST=globalThis.ScrollTrigger,SP=globalThis.SplitText;
  if(LITE.on||!G||!ST||!SP){ktFade(go);return}
  G.registerPlugin(ST,SP);
  go.forEach(e=>SP.create(e,{type:'lines',mask:'lines',linesClass:'kt-l',autoSplit:true,
    onSplit:s=>G.from(s.lines,{yPercent:110,duration:.9,ease:'expo.out',stagger:.08,scrollTrigger:{trigger:e,start:'top 88%',once:true}})}));
}
function ktFade(els){
  if(typeof IntersectionObserver!=='function')return;
  const io=new IntersectionObserver(es=>es.forEach(x=>{if(x.isIntersecting){x.target.classList.add('kt-in');io.unobserve(x.target)}}),{rootMargin:'0px 0px -6% 0px'});
  els.forEach(e=>{e.classList.add('kt-f');io.observe(e)});
}
function rollUp(el,to,o){
  if(!el||typeof to!=='number'||!isFinite(to))return;
  o=o||{};const dec=o.dec|0,ms=Math.max(1,+o.ms||1200),fmt=v=>v.toFixed(dec);
  const tok=el._roll=(el._roll||0)+1;
  if(LITE.on||ktCalm()){el.textContent=fmt(to);el.dataset.rolled='1';return}
  const from=el._rolling&&isFinite(parseFloat(el.textContent))?parseFloat(el.textContent):0;
  el._rolling=true;el.dataset.rolled='';
  const t0=performance.now(),ease=k=>1-Math.pow(1-k,3);
  const step=t=>{if(el._roll!==tok)return;
    const k=Math.min(1,Math.max(0,(t-t0)/ms));
    el.textContent=fmt(k<1?Math.min(to,Math.max(from,from+(to-from)*ease(k))):to);
    if(k<1)requestAnimationFrame(step);else{el._rolling=false;el.dataset.rolled='1'}};
  requestAnimationFrame(step);
}
/* ---- The band crystal (redesign "Break the Ice", 10.12.2026, plan Task 17; new shape 24.12.2026) ----
   One source for both views. crystalModel(sc, seed, o) works out the crystal from the student's bands (sc = {L, R, W, S}: a band from 0
   to 9 each; anything else, or none, = that skill has no band yet) and a seed (seedOf(uid, at): the student's id and the result's time,
   never shown): on a round plate of ice four places L, R, W, S. A skill with a band is one broad sawn block of ice there, wider than it is
   high, bigger and clearer for a higher band; a skill with no band is only a flat dark place in the plate. NOTHING tall, thin or pointed, and
   no small pieces beside a tall one, in any state: students laughed at the old towers (the teacher, 24.12.2026). The blocks' cuts and 5–9
   flat chips along the plate's edge come from rng(seed), so the same inputs always give the same crystal. o.hot = the skill just tested (the
   block stays ice, with a red light under it); o.gold = the band9 easter egg; o.goal = Asosiy's small card (cryGoal). crystalSVG draws the model (Lite, the landing's sample, the
   share card without 3D); fx/crystal.js builds the same faces in 3D under the same camera (crystalModel is a global of the page's script:
   js/app.js and js/test.js both have this file). The SVG's colours are the page's (var(--red), var(--frost)…) with the same colours as
   fallbacks, so it looks the same drawn as a picture (the share card), where the page's variables do not reach.
   CRYSTAL_URL, CRYSTAL_DEPS (build.py): js/crystal.js?v=… and the Three.js files it imports; crystalMod() fetches them whole (fetchRetry,
   where the page has it: a file cut halfway is fetched again) and imports js/crystal.js, once (again after a failure). */
const CRYSTAL_URL=new URL('js/crystal2.js?v=1fefc11f41',document.baseURI).href,CRYSTAL_DEPS=['vendor/three-0.187.0/three.module.js?v=104f561458','vendor/three-0.187.0/three.core.js'];   // build.py: js/crystal.js?v=… and the Three.js files it imports
let CRY_MOD=null;
function crystalMod(){
  if(!CRY_MOD){
    const get=typeof fetchRetry==='function'?u=>fetchRetry(u,{onBytes(){}}):()=>Promise.resolve();
    CRY_MOD=Promise.all([CRYSTAL_URL].concat(CRYSTAL_DEPS.map(u=>new URL(u,document.baseURI).href)).map(get)).then(()=>import(CRYSTAL_URL));
    CRY_MOD.catch(()=>{CRY_MOD=null});
  }
  return CRY_MOD;
}
/* FNV-1a, 32 bit (over the text's UTF-16 code units), and mulberry32 */
function fnv1a(s){s=String(s);let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)}return h>>>0}
function seedOf(uid,at){return fnv1a(uid+'|'+at)}
function rng(seed){let s=seed>>>0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const CRY_K=['L','R','W','S'],CRY_NAME={L:'Listening',R:'Reading',W:'Writing',S:'Speaking'};
const CRY_AT={L:[-.56,-.56],R:[.56,.56],W:[.56,-.56],S:[-.56,.56]};   // each block's middle on the plate (x, z; + z = towards the viewer), before the plate's turn
/* the one camera of both views (fx/crystal.js sets Three.js's by it): the plate turned by yaw, seen from a little above; the plate fits the picture's width however it turns */
const CRY_CAM={yaw:.52,fov:30,at:[0,3.85,6.95],to:[0,.12,0]};
const CRY_RIM=[1.53,1.58,1.46,1.57,1.5,1.58,1.47,1.57].map((R,i)=>[Math.cos(i*Math.PI/4+.05*(i%3))*R,Math.sin(i*Math.PI/4+.05*(i%3))*R]),CRY_THICK=.13;
/* a band: a number (or a number as text) from 0 to 9; else null */
function cryBand(v){if(typeof v==='string'&&v.trim()!=='')v=+v;return typeof v==='number'&&isFinite(v)&&v>=0&&v<=9?v:null}
const cryDot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cryUnit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)},cryMid=P=>[0,1,2].map(i=>P.reduce((s,p)=>s+p[i],0)/P.length),cryMix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),
  cryX=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],cryArea=P=>P.reduce((n,p,i)=>{const c=cryX(p,P[(i+1)%P.length]);return n.map((v,j)=>v+c[j]/2)},[0,0,0]),cryN=P=>cryUnit(cryArea(P));   // cryN: where a flat face looks
/* one straight cut through a solid (its flat faces): what lies on the side n·p > c falls off, the cut becomes a new face */
function cryCut(F,n,c){n=cryUnit(n);const cap=[],out=[];
  F.forEach(P=>{const Q=[];P.forEach((p,i)=>{const q=P[(i+1)%P.length],a=cryDot(n,p)-c,b=cryDot(n,q)-c;if(a<=0)Q.push(p);if(a*b<0){const x=cryMix(p,q,a/(a-b));Q.push(x);cap.push(x)}});if(Q.length>2)out.push(Q)});
  const C=cap.filter((p,i)=>cap.findIndex(q=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<1e-6)===i);if(C.length<3)return out;
  const m=cryMid(C),u=cryUnit(cryX(n,Math.abs(n[1])<.9?[0,1,0]:[1,0,0])),v=cryX(n,u),an=p=>{const d=p.map((x,i)=>x-m[i]);return Math.atan2(cryDot(d,v),cryDot(d,u))};
  out.push(C.sort((a,b)=>an(a)-an(b)));return out}
/* a sawn block of ice, w wide and h high (h is always clearly less than w), its foot on y = 0: four sides that lean in a little, a flat top at a slant, two broken upright edges and one broken top
   corner. Never a tower, never a point (the teacher's word, 24.12.2026). Every face looks outwards; there is no face underneath */
function cryBlock(r,w,h){const R=(a,b)=>a+r()*(b-a),s=w/2,B=(x,y,z)=>[x*s*1.5,y,z*s*1.5],K=[[1,1],[-1,1],[-1,-1],[1,-1]];
  let F=[[B(-1,0,-1),B(1,0,-1),B(1,0,1),B(-1,0,1)],[B(-1,2,-1),B(-1,2,1),B(1,2,1),B(1,2,-1)]].concat(K.map(([x,z],i)=>{const [a,c]=K[(i+1)%4];return [B(x,0,z),B(a,0,c),B(a,2,c),B(x,2,z)]}));
  [[1,0],[-1,0],[0,1],[0,-1]].forEach(([x,z])=>{const n=cryUnit([x+z*R(-.07,.07),R(.03,.11),z+x*R(-.07,.07)]);F=cryCut(F,n,s*R(.95,1.02)*Math.hypot(n[0],n[2]))});
  const t=r()*6.283,k=R(.1,.2)*Math.min(1,h/w/.4),n=cryUnit([Math.cos(t)*k,1,Math.sin(t)*k]);F=cryCut(F,n,(h-s*k)*n[1]);
  const o=Math.floor(r()*4);[o,(o+(r()<.5?1:3))%4].forEach(i=>{const [x,z]=K[i],q=cryUnit([x*R(.75,1.3),R(.05,.2),z]);F=cryCut(F,q,(Math.abs(q[0])+Math.abs(q[2]))*s*R(.8,.92))});
  const [x,z]=K[(o+2)%4],q=cryUnit([x*R(.6,1),R(.9,1.3),z*R(.6,1)]);F=cryCut(F,q,((Math.abs(q[0])+Math.abs(q[2]))*s+q[1]*h)*R(.8,.87));
  const m=cryMid(F.flat());return F.map(P=>cryDot(cryN(P),cryMid(P).map((v,i)=>v-m[i]))<0?P.slice().reverse():P).filter(P=>cryN(P)[1]>-.9)}
/* Asosiy's card (132 px wide) shows how far the goal is, so its blocks are measured from the goal: at the goal always the same broad block, .74 of its width high; every half band under it is .12
   lower (about 4 px in the card, seen at a glance), more than two and a half bands under it the steps get smaller; over the goal it grows a little. Everywhere else the size is the band's own */
const cryGoal=(band,g)=>{const d=(g-band)*2;return d<0?.74+.03*Math.min(3,-d):d<=5?.74-.12*d:.06+.08*.8**(d-5)};
function crystalModel(sc,seed,o){
  sc=sc||{};o=o||{};const r=rng(seed),goal=cryBand(o.goal);
  const blocks=CRY_K.map(k=>{const band=cryBand(sc[k]),stub=band===null,h=stub?0:.3+.7*band/9,w=stub?.8:goal!==null?1:.6+.4*h,q=rng(fnv1a(seed+k)),t=(q()-.5)*.24,c=Math.cos(t),s=Math.sin(t),at=CRY_AT[k];
    const put=p=>[at[0]+p[0]*c+p[2]*s,p[1],at[1]-p[0]*s+p[2]*c],faces=stub?[]:cryBlock(q,w,goal!==null?cryGoal(band,goal):w*(.36+.36*h)).map(P=>P.map(put)),marks=[];
    /* what is seen inside clear ice: two planes from the edges of every bigger face (a face has no hollows, so they stay inside it) */
    faces.forEach((P,f)=>{if(Math.hypot(...cryArea(P))>.1)[1,0].forEach(light=>{const a=Math.floor(q()*P.length),v=P[a],z=P[(a+2+Math.floor(q()*Math.max(1,P.length-3)))%P.length];
      marks.push({f,light,p:[v,cryMix(v,P[(a+1)%P.length],.25+q()*.5),cryMix(v,z,.45+q()*.35)]})})});
    return {k,band,h,w,at:[at[0],0,at[1]],stub,hot:!stub&&o.hot===k,faces,marks,place:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>put([x*w*.46,0,z*w*.46]))}});
  /* the chips lie flat along the plate's edge: never a small piece at a block's foot */
  const n=5+Math.floor(r()*5),chips=[];
  for(let i=0;i<n;i++){const x=r()*2-1,y=r(),s=.5+r()*.5,a=r()*360,t=a*Math.PI/180,z=.04+.05*s;
    chips.push({x,y,s,a,p:[0,2.1,3.9].map((e,j)=>[Math.cos(t)*1.36+Math.cos(e+x*3)*z*(j?1:1.5),0,Math.sin(t)*1.36+Math.sin(e+x*3)*z*(j?1:1.5)])})}
  return {blocks,chips,gold:!!o.gold,rim:CRY_RIM,thick:CRY_THICK,cam:CRY_CAM};
}
/* a point of the plate on the picture (240 × 300), exactly as Three.js's camera sees it */
const cryEye=(()=>{const {yaw,fov,at,to}=CRY_CAM,f=cryUnit(to.map((v,i)=>v-at[i])),u=cryX(cryX(f,[0,1,0]),f),T=Math.tan(fov*Math.PI/360),l=1/Math.hypot(...cryX(f,[0,1,0])),c=Math.cos(yaw),s=Math.sin(yaw);
  return {turn:p=>[p[0]*c+p[2]*s,p[1],-p[0]*s+p[2]*c],see(p){const d=this.turn(p).map((v,i)=>v-at[i]),z=cryDot(d,f);return [120+150*d[0]/z/T,150-150*cryDot(d,u)*l/z/T]},
    faces(P){const m=this.turn(cryMid(P));return cryDot(this.turn(cryN(P)),at.map((v,i)=>v-m[i]))>0}}})();
const CRY_SUN=cryUnit([-.55,.95,.42]),CRY_ICE=[[34,72,98],[84,138,168],[150,198,222],[212,235,246],[255,255,255]],CRY_GOLD=[[92,58,14],[150,102,28],[208,152,52],[240,196,96],[255,236,178]];
/* the light on a face: n = where it looks (in the picture), q = the band's share of 9: a low band is milky and dull, a high one clear and bright */
const cryShade=(n,q,gold)=>{const G=gold?CRY_GOLD:CRY_ICE,t=Math.max(0,Math.min(3.999,(.16+.84*Math.max(0,.5+.5*cryDot(n,CRY_SUN)))**1.5*4)),i=Math.floor(t),d=(1-q)*.5;
  return 'rgb('+cryMix(cryMix(G[i],G[i+1],t-i),gold?[150,112,48]:[118,146,166],d).map(Math.round).join()+')'};
/* the SVG: viewBox 240 × 300; the plate, the dark places of the skills with no band, then the blocks from the back to the front; each .cs group can grow (CSS scaleY from its foot: the landing, the
   result screen). The block just tested stays ice: a red light under it and in its foot. o.line = only the outlines (Asosiy's goal), without the hidden parts */
function crystalSVG(sc,seed,o){
  o=o||{};const m=crystalModel(sc,seed,o),G=m.gold,f=n=>(+n).toFixed(1),E=cryEye,see=P=>P.map(p=>E.see(p)),pt=P=>P.map(p=>f(p[0])+','+f(p[1])).join(' ');
  const have=m.blocks.filter(b=>!b.stub),far=b=>E.turn(b.at)[2],L=have.slice().sort((a,b)=>far(a)-far(b));
  const label='Band kristalli: '+(have.length?have.map(s=>CRY_NAME[s.k]+' '+f(s.band)).join(', '):'hali natija yo‘q');
  const svg=(cls,h)=>`<svg viewBox="0 0 240 300" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg" class="cry${cls}">${h}</svg>`;
  if(o.line)return svg('',cryLines(L.map(b=>b.faces.filter(P=>E.faces(P)).map(see))).map(P=>`<path d="M${P.map(p=>f(p[0])+' '+f(p[1])).join('L')}"/>`).join(''));
  const id='c'+fnv1a([seed,G,o.hot].concat(m.blocks.map(b=>b.band)).join('|')).toString(36),ice=G?'#E8B54A':'var(--frost,#D6E2EC)',deep=G?'#3A2405':'#0B2A3E',red='var(--red,#E3101F)',hot=have.find(b=>b.hot);
  const stops=(c,a,p)=>`<stop offset="${p}" style="stop-color:${c}" stop-opacity="0"/><stop offset="1" style="stop-color:${c}" stop-opacity="${a}"/></linearGradient>`;
  let s=`<defs><linearGradient id="${id}d" x1="0" y1="0" x2="0" y2="1">${stops(deep,.62,.35)}`+(hot?`<linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1">${stops(red,.92,.3)}<radialGradient id="${id}g"><stop offset=".5" style="stop-color:${red}" stop-opacity=".7"/><stop offset="1" style="stop-color:${red}" stop-opacity="0"/></radialGradient>`:'')+'</defs>';
  const top=m.rim.map(([x,z])=>[x,0,z]),low=m.rim.map(([x,z])=>[x,-m.thick,z]);
  s+=top.map((p,i)=>[low[i],p,top[(i+1)%8],low[(i+1)%8]]).filter(P=>E.faces(P)).map(P=>`<polygon class="cb" points="${pt(see(P))}" style="fill:${ice}" fill-opacity=".3"/>`).join('')+
    `<polygon class="cb" points="${pt(see(top))}" style="fill:${ice}" fill-opacity=".14" stroke="${G?'#E8B54A':'#D6E2EC'}" stroke-opacity=".5"/>`;
  s+=m.chips.map(c=>`<polygon class="cc" points="${pt(see(c.p))}" style="fill:${G?'#E8B54A':'var(--snow,#F4F8FB)'}" fill-opacity=".5"/>`).join('');
  m.blocks.filter(b=>b.stub).forEach(b=>{const P=see(b.place),near=P.slice().sort((a,c)=>c[1]-a[1]).slice(0,3).sort((a,c)=>a[0]-c[0]);
    s+=`<g class="cs stub" data-k="${b.k}"><polygon class="f1" points="${pt(P)}" style="fill:${G?'#2A1B05':'#04090F'}" fill-opacity=".62"/><polyline points="${pt(near)}" fill="none" stroke="${ice}" stroke-opacity=".42" stroke-width="1.2"/></g>`});
  L.forEach(b=>{const q=b.band/9,c=E.see(b.at);
    s+=`<g class="cs${b.hot?' hot':''}" data-k="${b.k}">`+(b.hot?`<ellipse cx="${f(c[0])}" cy="${f(c[1]+4)}" rx="${f(b.w*68)}" ry="${f(b.w*40)}" fill="url(#${id}g)"/>`:'');
    b.faces.map((P,i)=>({P,i,n:E.turn(cryN(P))})).filter(x=>E.faces(x.P)).sort((a,c)=>a.n[1]-c.n[1]).forEach(({P,i,n})=>{const p=pt(see(P)),up=n[1]>.6;
      s+=`<polygon class="${up?'f2':'f1'}" points="${p}" style="fill:${cryShade(n,q,G)}" stroke="#fff" stroke-opacity="${f(.35+.4*q)}" stroke-width="1" stroke-linejoin="round"/>`+
        b.marks.filter(k=>k.f===i).map(k=>`<polygon class="fi" points="${pt(see(k.p))}" fill="${k.light?'#fff':deep}" fill-opacity="${f((k.light?.2:.1)+.18*q)}"/>`).join('')+
        (up?'':`<polygon class="fd" points="${p}" fill="url(#${id}${b.hot?'r':'d'})"/>`)});
    s+='</g>'});
  return svg(G?' gold':'',s);
}
/* the blocks' outlines (B: for each block its visible faces on the picture, the back one first) as open lines, without what a nearer block hides */
function cryLines(B){const out=[],K=p=>p[0].toFixed(2)+','+p[1].toFixed(2),inP=(P,p)=>{const s=P.map((a,i)=>{const b=P[(i+1)%P.length];return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])});return s.every(v=>v>=0)||s.every(v=>v<=0)};
  B.forEach((F,i)=>{const M=new Map(),near=B.slice(i+1).flat();   // an edge of two visible faces lies inside; an edge of one is the outline
    F.forEach(P=>P.forEach((a,j)=>{const b=P[(j+1)%P.length],k=[K(a),K(b)].sort().join();M.set(k,M.has(k)?null:[a,b])}));
    const E=[...M.values()].filter(Boolean),S=E.splice(0,1);
    while(E.length){const e=K(S[S.length-1][1]),j=E.findIndex(x=>K(x[0])===e||K(x[1])===e);if(j<0)break;const [a,b]=E.splice(j,1)[0];S.push(K(a)===e?[a,b]:[b,a])}
    let run=null;S.forEach(([a,b])=>{const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2));
      for(let j=0;j<n;j++){if(near.some(P=>inP(P,cryMix(a,b,(j+.5)/n)))){run=null;continue}
        if(!run)out.push(run=[cryMix(a,b,j/n)]);else if(j)run.pop();run.push(cryMix(a,b,(j+1)/n))}})});
  return out}
/* app/voice.js: the teacher's voice cards (upgrade U6, 13.12.2026, IELTS - WORK - JS). Short notes he recorded (audio/ustoz/NN.aac, made
   by tools/voice/convert.mjs); a card shows only for a note that exists: VOICE = {N: {s: seconds}}, filled by build.py from voice.json
   (no notes: {} and no card anywhere). Which note where: the landing = note 1; Asosiy = voicePickHome (11 back after a week, 10 the goal
   reached, 2 the first result) and the weak card's part (voiceWeak); the result screen = voicePickRes (10 the goal reached, 2 the first
   result, else the attempt's weakest part). One <audio> for every card, no request before a tap; tap = play / pause; a second tap within
   0.4 s is the same tap. In js/app.js (body.html) and js/test.js (test.html). The card's look: IELTS - DESIGN - CSS (night plan §5 U6). */
const VOICE={};
const VOICE_T=[,'Bu platforma nima uchun bepul va qanday ishlaydi','Birinchi natijangiz: endi nima qilamiz',
  'Listening Part 1: eng ko‘p uchraydigan xato','Listening Part 2: eng ko‘p uchraydigan xato','Listening Part 3: eng ko‘p uchraydigan xato','Listening Part 4: eng ko‘p uchraydigan xato',
  'Reading Passage 1: eng ko‘p uchraydigan xato','Reading Passage 2: eng ko‘p uchraydigan xato','Reading Passage 3: eng ko‘p uchraydigan xato',
  'Maqsadga yetdingiz: endi nima qilamiz','Qaytganingizdan xursandman','Imtihon kuni: kompyuterdagi IELTS'];
const voiceHas=n=>!!(n&&VOICE[n]);
const voiceDur=s=>{const t=Math.max(0,Math.round(+s||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
/* a drawn waveform: 28 bars, the same for the same note */
function voiceWave(n){let h=2166136261^n,o='';for(let i=0;i<28;i++){h=Math.imul(h^i,16777619)>>>0;const v=4+(h%17);o+=`<rect x="${i*4}" y="${(24-v)/2}" width="2" height="${v}" rx="1"/>`}
  return `<svg viewBox="0 0 112 24" width="112" height="24" focusable="false">${o}</svg>`}
/* the card ('' without the note), as mockups b and c: the round play button (its icon: .vc-pl play, .vc-pa pause, the look shows one),
   then kicker "Ustozdan", the title and the waveform (.vc-b), the length (.vc-d), the error line (.vc-e). While it plays: .is-playing,
   aria-pressed="true" and --vp (0–1, how far it is); a file that does not open: .is-err and the text in .vc-e */
function voiceHTML(n,o){if(!voiceHas(n))return '';const t=VOICE_T[n]||'';
  return `<div class="vc${o&&o.dark?' vc-dark':''}" data-n="${n}"><button class="vc-p" type="button" aria-pressed="false" aria-label="Ustozning ovozli xabarini tinglash: ${t}">`
    +`<svg class="vc-i" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path class="vc-pl" d="M6 4l14 8-14 8z"/><path class="vc-pa" d="M6 4h4v16H6zm8 0h4v16h-4z"/></svg></button>`
    +`<span class="vc-b"><span class="vc-k">Ustozdan</span><span class="vc-t">${t}</span><span class="vc-w" aria-hidden="true">${voiceWave(n)}</span></span>`
    +`<span class="vc-d">${voiceDur(VOICE[n].s)}</span><span class="vc-e" role="status"></span></div>`}
/* which note: the result screen (o = {first, reached, k, parts, sizes}); Asosiy (p = the app's data); the weak card (navWeak's answer) */
function voicePickRes(o){o=o||{};if(o.reached&&voiceHas(10))return 10;if(o.first&&voiceHas(2))return 2;
  const p=o.parts,z=o.sizes;if(!Array.isArray(p)||!Array.isArray(z)||!p.length||p.length!==z.length)return null;
  let i=0;for(let j=1;j<p.length;j++)if(p[j]/z[j]<p[i]/z[i])i=j;
  const n=(o.k==='reading'?7:3)+i;return voiceHas(n)?n:null}
function voicePickHome(p){const res=(p&&p.res)||[];if(!res.length)return null;
  if(Date.now()-Math.max(...res.map(r=>+r.at||0))>=7*864e5&&voiceHas(11))return 11;
  const g=goalNow(p);
  if(g!=null&&voiceHas(10)){const sc=scoresAt(res),ks=['L','R'].filter(k=>typeof sc[k]==='number');if(ks.length&&ks.every(k=>sc[k]>=g))return 10}
  return res.length===1&&voiceHas(2)?2:null}
const voiceWeak=w=>{if(!w)return null;const n=(w.k==='reading'?7:3)+w.i;return voiceHas(n)?n:null};
/* playing: one <audio> in the page for every card; a note stops when its card is gone or hidden (another view), and follows its card
   when the view is drawn again (voiceBind) */
const VC={a:null,card:null,t:0};
const voiceOn=c=>!!c&&c.isConnected&&c.getClientRects().length>0;
function voiceAudio(){if(VC.a)return VC.a;const a=document.createElement('audio');a.preload='none';a.hidden=true;a.id='vcAudio';document.body.append(a);
  a.addEventListener('playing',()=>voiceState('play'));a.addEventListener('pause',()=>voiceState('stop'));a.addEventListener('error',()=>voiceState('err'));
  a.addEventListener('timeupdate',()=>{const c=VC.card;if(!voiceOn(c)){if(!a.paused)a.pause();return}
    if(a.duration)c.style.setProperty('--vp',(a.currentTime/a.duration).toFixed(3))});
  return VC.a=a}
function voicePressed(c,on){c.classList.toggle('is-playing',on);const b=c.querySelector('.vc-p');if(b)b.setAttribute('aria-pressed',on?'true':'false')}
function voiceState(s){const c=VC.card;if(!c)return;const e=c.querySelector('.vc-e');voicePressed(c,s==='play');
  if(s==='err'){c.classList.add('is-err');if(e)e.textContent='Ovoz ochilmadi — qayta bosing'}
  else if(s==='play'){c.classList.remove('is-err');if(e)e.textContent=''}}
function voiceTap(card){const now=Date.now();if(VC.card===card&&now-VC.t<400)return;VC.t=now;   /* a second tap within 0.4 s is the same tap */
  const a=voiceAudio();
  if(VC.card===card&&!a.paused){a.pause();return}
  if(VC.card!==card||card.classList.contains('is-err')){
    if(VC.card&&VC.card!==card){a.pause();voicePressed(VC.card,false);VC.card.style.removeProperty('--vp')}
    VC.card=card;a.src='audio/ustoz/'+String(+card.dataset.n).padStart(2,'0')+'.aac'}
  card.classList.remove('is-err');const e=card.querySelector('.vc-e');if(e)e.textContent='';
  const pr=a.play();if(pr&&pr.catch)pr.catch(()=>{if(VC.card===card&&a.error)voiceState('err')})}
/* the cards in root get their button (safe to call again); a note still playing moves to its card drawn again */
function voiceBind(root){root=root||document;
  root.querySelectorAll('.vc').forEach(c=>{const b=c.querySelector('.vc-p');if(b)b.onclick=()=>voiceTap(c)});
  const o=VC.card;if(o&&!o.isConnected){const c=root.querySelector('.vc[data-n="'+o.dataset.n+'"]');if(c){VC.card=c;voicePressed(c,!!VC.a&&!VC.a.paused)}}}
/* stops the note playing (only when its card is inside sel, if given) */
function voiceStop(sel){const c=VC.card;if(VC.a&&!VC.a.paused&&(!sel||(c&&c.closest(sel))))VC.a.pause()}
/* ---- The share card (redesign "Break the Ice", 10.12.2026, plan Task 17) ----
   shareCard(o) draws, in the browser, when the student taps share (nothing is stored on a server), a 1080 × 1920 PNG: the night, the
   crystal (o.img: the 3D crystal's own picture, from mountCrystal's png(); else crystalSVG drawn), the band in Unbounded, the test's name,
   the student's own name in Inter (drawn as text, never as HTML: "O'Neil <b>&" stays as written; it shrinks from 72 px to fit 960 px, at
   most two lines, then "…"; a word too long for a line is broken inside), their @username, the EDUNEST logo and the site's address.
   It waits for the fonts. o = {sc, seed, hot?, gold?, name, tgu?, band, test, img?}.
   shareOut(b, file): the phone's share sheet with the picture as a file where the browser can share files (Web Share), else a download.
   'shared' (also when the student closes the sheet), or 'saved'. */
const SHARE_W=1080,SHARE_H=1920,SHARE_MAX=960;
function shareImg(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('image'));i.src=src})}
/* the text's letters as the reader sees them (an emoji or a letter with its accent is one), so a cut never splits one */
function shareGraphemes(s){
  if(typeof Intl!=='undefined'&&Intl.Segmenter)return [...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s)].map(g=>g.segment);
  return Array.from(s);
}
/* s in the context's current font, cut with "…" to fit max */
function shareCut(x,s,max){
  if(x.measureText(s).width<=max)return s;
  const g=shareGraphemes(s);let lo=0,hi=g.length;
  while(lo<hi){const m=(lo+hi+1)>>1;if(x.measureText(g.slice(0,m).join('').trimEnd()+'…').width<=max)lo=m;else hi=m-1}
  return g.slice(0,lo).join('').trimEnd()+'…';
}
/* the words of s in lines of at most max (the context's current font); a word wider than a line: null, or (hard) broken inside */
function shareWrap(x,s,max,hard){
  const out=[];let cur='';
  for(const w of s.split(' ')){
    const t=cur?cur+' '+w:w;
    if(x.measureText(t).width<=max){cur=t;continue}
    if(cur)out.push(cur);cur='';
    if(x.measureText(w).width<=max){cur=w;continue}
    if(!hard)return null;
    let part='';
    for(const g of shareGraphemes(w)){if(!part||x.measureText(part+g).width<=max)part+=g;else{out.push(part);part=g}}
    cur=part;
  }
  if(cur)out.push(cur);
  return out;
}
/* the name: one line, else two, from 72 px down to 44 px; at 44 px what does not fit in two lines ends with "…" */
function shareName(x,name){
  for(let z=72;z>=44;z-=4){
    x.font='700 '+z+'px Inter, sans-serif';
    if(x.measureText(name).width<=SHARE_MAX)return {z,lines:[name]};
    const L=shareWrap(x,name,SHARE_MAX,false);if(L&&L.length<=2)return {z,lines:L};
  }
  x.font='700 44px Inter, sans-serif';
  const L=shareWrap(x,name,SHARE_MAX,true);
  if(L.length<=2)return {z:44,lines:L};
  return {z:44,lines:[L[0],shareCut(x,name.slice(L[0].length).trim(),SHARE_MAX)]};   // L[0] is the start of the name (one space between words)
}
async function shareCard(o){
  o=o||{};
  const c=document.createElement('canvas');c.width=SHARE_W;c.height=SHARE_H;
  const x=c.getContext('2d');
  const name=String(o.name==null?'':o.name).replace(/\s+/g,' ').trim()||'EDUNEST';
  const bn=o.band==null||o.band===''?NaN:+o.band,band=isFinite(bn)?bn.toFixed(1):'—';
  const test=String(o.test||''),tgu=o.tgu?'@'+String(o.tgu).replace(/^@/,''):'',site='toxirovteacher.github.io/edunest-ielts';
  if(document.fonts&&document.fonts.load)try{await Promise.all([document.fonts.load('700 220px Unbounded',band+'EDUNEST IELTS'),
    document.fonts.load('700 72px Inter',name),document.fonts.load('600 44px Inter',test+tgu+site)])}catch(e){}
  // the night, a soft cold light behind the crystal
  x.fillStyle='#0A0E14';x.fillRect(0,0,SHARE_W,SHARE_H);
  const gl=x.createRadialGradient(540,780,30,540,780,640);gl.addColorStop(0,'rgba(113,147,179,.30)');gl.addColorStop(1,'rgba(10,14,20,0)');
  x.fillStyle=gl;x.fillRect(0,0,SHARE_W,SHARE_H);
  // the logo and the name of the school, at the top
  x.textAlign='center';x.textBaseline='alphabetic';
  let ty=300;   // the logo on its own rounded tile (as in the site's header), the school's name below it
  if(typeof LOGO==='string')try{const lg=await shareImg(LOGO),lw=120,lh=Math.round(lw*(lg.naturalHeight||lg.height)/(lg.naturalWidth||lg.width||1));
    x.save();x.beginPath();if(x.roundRect)x.roundRect(540-lw/2,100,lw,lh,24);else x.rect(540-lw/2,100,lw,lh);x.clip();x.drawImage(lg,540-lw/2,100,lw,lh);x.restore();ty=100+lh+66}catch(e){}
  x.fillStyle='#F4F8FB';x.font='700 40px Unbounded, sans-serif';x.fillText(shareCut(x,'EDUNEST IELTS',SHARE_MAX),540,ty);
  // the crystal: its plate (0.763 of the picture's height, crystal-svg.js) ends on y = 1190; the empty edges of the picture are see-through
  let url=null;
  try{
    let im;const w=940;
    if(o.img)im=await createImageBitmap(o.img);
    else{url=URL.createObjectURL(new Blob([crystalSVG(o.sc||{},o.seed,{hot:o.hot,gold:o.gold}).replace('<svg ','<svg width="940" height="1175" ')],{type:'image/svg+xml'}));
      im=await shareImg(url)}
    const h=w*im.height/im.width;x.drawImage(im,540-w/2,1190-h*.763,w,h);
  }catch(e){}finally{if(url)URL.revokeObjectURL(url)}
  // the band (a score: a short red line under it), the test
  x.fillStyle='#F4F8FB';x.font='700 220px Unbounded, sans-serif';x.fillText(shareCut(x,band,SHARE_MAX),540,1470);
  x.fillStyle='#E3101F';x.fillRect(490,1508,100,8);
  x.fillStyle='#A3B3C2';x.font='600 44px Inter, sans-serif';x.fillText(shareCut(x,test,SHARE_MAX),540,1584);
  // the student's own name and @username
  const nm=shareName(x,name);
  x.fillStyle='#F4F8FB';x.font='700 '+nm.z+'px Inter, sans-serif';
  nm.lines.forEach((l,i)=>x.fillText(l,540,1690+i*Math.round(nm.z*1.18)));
  const y2=1690+(nm.lines.length-1)*Math.round(nm.z*1.18);
  if(tgu){x.fillStyle='#A3B3C2';x.font='600 40px Inter, sans-serif';x.fillText(shareCut(x,tgu,SHARE_MAX),540,y2+64)}
  x.fillStyle='#5B6B7F';x.font='600 32px Inter, sans-serif';x.fillText(shareCut(x,site,SHARE_MAX),540,1872);
  return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('png')),'image/png'));
}
async function shareOut(b,file){
  const f=typeof File==='function'?new File([b],file,{type:b.type||'image/png'}):null;
  if(f&&navigator.canShare&&navigator.share&&navigator.canShare({files:[f]})){
    try{await navigator.share({files:[f]});return 'shared'}
    catch(e){if(e&&e.name==='AbortError')return 'shared'}   // the student closed the share sheet; another error: saved instead
  }
  const u=URL.createObjectURL(b),a=document.createElement('a');
  a.href=u;a.download=file;a.rel='noopener';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),60000);
  return 'saved';
}
/* ===== The watermark (redesign, plan Task 18, 10.12.2026; spec 8.2). The signed-in student's own name (and Telegram @username when
   the sign-in gives it), faint, diagonal and repeated, as the background picture of a part of the page: behind the words, never covering
   one, never text (it cannot be selected or copied). Where: the Reading passage in test.html (the exam, the review, a redo; never on
   Listening, never on the public demo), IELTS materials' passages through window.EDN_WMARK (the Tahlil save hook), and the guide's
   signed-in part if it is hidden (Task 14). Never on a public page. One text in three places: js/app.js, js/test.js and the save hook
   (build.py puts it there), so it holds no script tag and no HTML comment opener.
   wmarkSVG(text, dark) → the tile: the text XML-escaped, turned −30°, fill rgba(14,20,27,.07) on light pages, rgba(244,248,251,.06) on
   dark ones; five copies (the middle and the four corners), so the repeated tiles join into unbroken rows.
   wmark(el, name, tgu) → sets the tile as el's background (a data URI, encodeURIComponent; it scrolls with el's text), light or dark
   from body.dark, and marks el with data-wm; an empty name and @username takes it away. ===== */
/* only what XML allows (no control characters, no half of an emoji) and at most 60 characters, cut between characters; no look-behind
   in the patterns (older iPhones, Safari before 16.4, would refuse the whole script) */
function wmarkTxt(s){
  return Array.from(String(s==null?'':s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F￾￿]/g,'').replace(/\s+/g,' ').trim())
    .filter(c=>!(c.length===1&&c.charCodeAt(0)>=0xD800&&c.charCodeAt(0)<=0xDFFF)).slice(0,60).join('')}
function wmarkSVG(text,dark){
  const t=wmarkTxt(text),e=t.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
  /* the tile fits the turned text with room around it (about 9.5 px a character at 16 px; wide letters and emoji use the margin) */
  const L=Math.max(120,Array.from(t).length*9.5),W=Math.round(L*.87+120),H=Math.round(L*.5+110);
  const at=[[W/2,H/2],[0,0],[W,0],[0,H],[W,H]].map(([x,y])=>'<text transform="translate('+x+' '+y+') rotate(-30)">'+e+'</text>').join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'"><g fill="'+(dark?'rgba(244,248,251,.06)':'rgba(14,20,27,.07)')
    +'" font-family="Inter, system-ui, sans-serif" font-size="16" font-weight="600" text-anchor="middle" dominant-baseline="middle">'+at+'</g></svg>'}
function wmark(el,name,tgu){
  if(!el||!el.style)return;
  const n=wmarkTxt(name),g=wmarkTxt(tgu).replace(/^@+/,''),t=n+(n&&g?' · ':'')+(g?'@'+g:'');
  if(!t){el.style.backgroundImage='';delete el.dataset.wm;return}
  const dark=!!(document.body&&document.body.classList.contains('dark'));
  try{el.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(wmarkSVG(t,dark))+'")';el.style.backgroundRepeat='repeat';el.style.backgroundAttachment='local';el.dataset.wm='1'}catch(x){}}
/* ---- The landing's behaviour (redesign "Break the Ice", 10.12.2026, plan Task 8) ----
   landingStart(): route() calls it each time the landing shows. It waits for the deferred libraries (GSAP, ScrollTrigger, SplitText,
   Lenis: deferred scripts in index.html's head, run after this file), then starts, once each: the marquee's copy for its seamless loop,
   the ice blocks' cracks (a block cracks once when its card comes into view), the kinetic type, the Lite switch; and Lenis smooth
   scrolling (landing only, never in Lite). The 3D slots (#lpHeroGL, #lpStoryGL, #lpCrystal) are started here by Tasks 10, 11, 17
   (the crystal's sample is drawn at once, as SVG, and band9 is listened for: lpCrystal).
   landingStop(): show() calls it for every other view: Lenis is destroyed (its html classes go with it).
   ustozStart(): the teacher page #/ustoz (public, no student data: it makes no server call), the kinetic type only.
   The first-visit loader (Task 9, app/boot.js in the head): landingStart tells it the landing is on screen (lplReady) and starts the
   kinetic type and Lenis only when it leaves (event 'lpl:out'), so the headline rises as the veil lifts, not under it.
   lpScrollTo(el): the in-page links (data-scroll in body.html): Lenis when it runs, else the browser's own scrolling; both stop the
   header's height above the section, from its scroll-margin-top (landing.css; Lenis 1.3 reads it itself, so no offset here). */
const LP={lenis:null,on:false,tick:null,hero:false,heroP:null,story:false,cry:false};
function lpWhenReady(f){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',f,{once:true});else f()}
function landingStart(){
  LP.on=true;
  if(typeof tryStart==='function')tryStart();frontStart();   /* upgrade U1 (13.12.2026): the try-it card fills now (demo.json is preloaded), once per page load */
  /* upgrade U6 (13.12.2026): his welcome note (note 1) in IELTS - DESIGN - CSS's slot under his name (never on or beside his photo),
     shown only when the note is recorded (app/voice.js) */
  {const lv=$('#lpVoice');if(lv&&!lv.firstElementChild&&typeof voiceHTML==='function'){const h=voiceHTML(1,{dark:true});lv.innerHTML=h;lv.hidden=!h;voiceBind(lv)}}
  lpWhenReady(()=>{
    if(!LP.on)return;
    lpMarquee();lpBlocks();lpLiteSw();lpCrystal();
    if(typeof lplReady==='function')lplReady();
    lplAfter(()=>{
      if(!LP.on)return;
      const L=$('#landing');kineticInit(L);
      lpLenis();
      if(!LITE.on&&globalThis.ScrollTrigger)ScrollTrigger.refresh();   // positions measured while the landing was hidden are 0
      lpHero();
      lpStory();
    });
  });
}
/* ---- the hero (plan Task 10) ----
   lpHero(), once, after the first screen (landingStart, when the first-visit loader has gone, then when the browser is idle). Lite off:
   the frost (js/frost.js, fetched first with fetchRetry, as a failed import() address can stay failed in the browser, then imported);
   frostHero draws on a canvas in #lpHeroGL over his photo, its handle in window.EDN_FX.hero; the canvas fades in, so the photo freezes
   over. If the file never comes, his warm photo simply stays. A lost WebGL context, at the start or later, switches the page to Lite
   (liteSwitch('lost')); on the window event 'lite' the frost stops, its canvas goes and the Lite hero takes over. Lite on: lpHeroLite. */
const FROST_URL=new URL('js/frost.js?v=4c103e2cc6',document.baseURI).href;   // build.py: the full address of js/frost.js?v=<its hash>
function lpHero(){
  if(LP.hero)return;
  LP.hero=true;window.EDN_FX=window.EDN_FX||{};
  addEventListener('lite',lpHeroToLite);
  if(LITE.on){lpHeroLite();return}
  const img=$('#tPhoto'),slot=$('#lpHeroGL');if(!img||!slot)return;
  const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:1200}):f=>setTimeout(f,200);
  LP.heroP=new Promise(done=>idle(()=>fetchRetry(FROST_URL).then(()=>import(FROST_URL)).then(m=>img.decode().then(()=>m)).then(m=>{
    if(LITE.on||EDN_FX.hero)return;
    const c=document.createElement('canvas');slot.appendChild(c);
    c.addEventListener('webglcontextlost',()=>liteSwitch('lost'));
    try{EDN_FX.hero=m.frostHero(c,img,{dpr:Math.min(window.devicePixelRatio||1,matchMedia('(max-width: 700px)').matches?1.5:2)})}
    catch(e){c.remove();liteSwitch('lost');return}
    requestAnimationFrame(()=>requestAnimationFrame(()=>c.classList.add('on')));
  }).catch(()=>{}).then(done)));   // no file: no frost, and nothing to see but his warm photo; either way the hero has settled
}
function lpHeroToLite(){
  const h=EDN_FX.hero;if(h){EDN_FX.hero=null;h.stop()}
  const c=$('#lpHeroGL canvas');if(c)c.remove();
  lpHeroLite();
}
/* the Lite hero: below, the photo frozen by CSS (.lpx-frozen: grey, softer, lighter); above, the same photo warm through an SVG mask of
   gooey circles (blurred, then their edge made sharp again by an alpha threshold, so circles near each other flow into one blob) that
   follow the mouse or a finger, and after 3 s with no pointer a slow path (the frost's own). Paused off screen and in a hidden tab.
   Reduced motion: nothing is added (the warm photo alone, still). Its handle: window.EDN_FX.heroLite = {stop(), running(), maskAt(x, y)},
   as the frost's (x and y from 0 to 1 across the photo). */
function lpHeroLite(){
  window.EDN_FX=window.EDN_FX||{};
  if(EDN_FX.heroLite||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
  const ph=$('#lpPortrait .lpx-ph'),img=$('#tPhoto');if(!ph||!img)return;
  const W=1086,H=1448,RAD=[150,132,116,102,90,78],NS='http://www.w3.org/2000/svg';
  const sv=document.createElementNS(NS,'svg');
  sv.setAttribute('class','lpx-goo');sv.setAttribute('viewBox','0 0 '+W+' '+H);sv.setAttribute('aria-hidden','true');sv.setAttribute('focusable','false');
  sv.innerHTML='<defs><filter id="lpGooF" filterUnits="userSpaceOnUse" x="0" y="0" width="'+W+'" height="'+H+'" color-interpolation-filters="sRGB">'+
    '<feGaussianBlur stdDeviation="28"/><feColorMatrix type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 30 -13"/></filter>'+
    '<mask id="lpGooM" maskUnits="userSpaceOnUse" x="0" y="0" width="'+W+'" height="'+H+'"><g filter="url(#lpGooF)" fill="#fff">'+
    RAD.map(()=>'<circle cx="'+W/2+'" cy="'+H/2+'" r="0"/>').join('')+'</g></mask></defs><image width="'+W+'" height="'+H+'" mask="url(#lpGooM)"/>';
  sv.querySelector('image').setAttribute('href',img.currentSrc||img.src);
  ph.classList.add('lpx-frozen');ph.appendChild(sv);
  const C=[...sv.querySelectorAll('circle')],P=C.map(()=>[W/2,H/2]),S=C.map(()=>[0,0,0]);
  let ptr=null,idle=performance.now(),pathT=0,scale=0,raf=0,shown=false,hidden=document.hidden,stopped=false,prev=0;
  const sm=x=>x*x*(3-2*x);
  const rel=(cx,cy)=>{const r=ph.getBoundingClientRect();return r.width?[Math.min(W,Math.max(0,(cx-r.left)/r.width*W)),Math.min(H,Math.max(0,(cy-r.top)/r.height*H))]:null};
  const onMove=e=>{if(e.pointerType==='touch')return;const p=rel(e.clientX,e.clientY);if(p){ptr=p;idle=performance.now()}};
  const onLeave=e=>{if(e.pointerType==='touch')return;ptr=null;idle=performance.now()};
  const onTouch=e=>{const t=e.changedTouches&&e.changedTouches[0],p=t&&rel(t.clientX,t.clientY);if(p){ptr=p;idle=performance.now()}};
  ph.addEventListener('pointermove',onMove);ph.addEventListener('pointerleave',onLeave);
  ph.addEventListener('touchstart',onTouch,{passive:true});ph.addEventListener('touchmove',onTouch,{passive:true});
  const want=()=>shown&&!hidden&&!stopped;
  function frame(now){
    raf=0;if(!want())return;
    const dt=prev?Math.min(.25,(now-prev)/1000):0;prev=now;
    let t=null;
    if(now-idle>=3000){pathT+=dt;t=[W*(.5+.3*Math.sin(.6*pathT)),H*(.5+.3*Math.sin(.9*pathT+1.1))]}
    else if(ptr)t=ptr;
    if(t){if(scale<.02)P.forEach(p=>{p[0]=t[0];p[1]=t[1]});   // a melt starts where it is, not by sliding in from the last one
      const k=1-Math.exp(-dt*12);
      P.forEach((p,i)=>{const q=i?P[i-1]:t;p[0]+=(q[0]-p[0])*k;p[1]+=(q[1]-p[1])*k})}
    scale+=((t?1:0)-scale)*(1-Math.exp(-dt*6));
    C.forEach((c,i)=>{const r=RAD[i]*scale,s=S[i];
      if(Math.abs(s[0]-P[i][0])>.5||Math.abs(s[1]-P[i][1])>.5||Math.abs(s[2]-r)>.5){s[0]=P[i][0];s[1]=P[i][1];s[2]=r;
        c.setAttribute('cx',s[0].toFixed(1));c.setAttribute('cy',s[1].toFixed(1));c.setAttribute('r',r.toFixed(1))}});
    raf=requestAnimationFrame(frame);
  }
  function sync(){if(want()){if(!raf){prev=0;raf=requestAnimationFrame(frame)}}else if(raf){cancelAnimationFrame(raf);raf=0}}
  const io=new IntersectionObserver(es=>{shown=es[es.length-1].isIntersecting;sync()});io.observe(sv);
  const onVis=()=>{hidden=document.hidden;sync()};document.addEventListener('visibilitychange',onVis);
  EDN_FX.heroLite={
    stop(){if(stopped)return;stopped=true;sync();io.disconnect();document.removeEventListener('visibilitychange',onVis);
      ph.removeEventListener('pointermove',onMove);ph.removeEventListener('pointerleave',onLeave);
      ph.removeEventListener('touchstart',onTouch);ph.removeEventListener('touchmove',onTouch);sv.remove();ph.classList.remove('lpx-frozen')},
    running:()=>raf!==0,
    maskAt(x,y){const X=x*W,Y=y*H;let m=0;
      C.forEach((c,i)=>{const r=RAD[i]*scale;if(r<1)return;const d=Math.hypot(X-P[i][0],Y-P[i][1]);m=Math.max(m,1-sm(Math.min(1,Math.max(0,(d-.8*r)/(.3*r)))))});
      return m}
  };
}
/* ---- the ice story's 3D (plan Task 11) ----
   lpStory(), once, after the hero. Lite off: after the page's load event and after the hero has settled (its frost shown, or no frost:
   LP.heroP; at most 6 s), when the browser is idle, js/story.js and the Three.js files are fetched whole (fetchRetry reads each body, so
   a file cut halfway is fetched again and import() then finds it in the browser's cache), then imported. iceStory draws on a canvas in
   #lpStoryGL (sticky, behind the cards), its handle in window.EDN_FX.story, and #lpStory gets .gl-on (landing.css: each card on its own
   panel, sliding in when its block is in view; the SVG ice hidden, its place kept for the 3D). LITE.probe (full 3D that nobody chose):
   the first 2 s under 30 frames per second → liteSwitch('fps'). A lost context → liteSwitch('lost'). On the 'lite' event the 3D stops
   and Task 8's SVG story is back. If the files never come, the SVG story simply stays. */
const STORY_URL=new URL('js/story.js?v=624f7ce97a',document.baseURI).href,STORY_DEPS=['vendor/three-0.187.0/three.module.js?v=104f561458','vendor/three-0.187.0/three.core.js'];   // build.py: js/story.js?v=… and the Three.js files it imports
function lpStory(){
  if(LP.story)return;
  LP.story=true;window.EDN_FX=window.EDN_FX||{};
  addEventListener('lite',lpStoryToLite);
  if(LITE.on)return;
  const sec=$('#lpStory'),slot=$('#lpStoryGL');if(!sec||!slot)return;
  const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:1500}):f=>setTimeout(f,300);
  const go=()=>idle(()=>Promise.all([STORY_URL].concat(STORY_DEPS.map(u=>new URL(u,document.baseURI).href)).map(u=>fetchRetry(u,{onBytes(){}})))
    .then(()=>import(STORY_URL)).then(m=>{
      if(LITE.on||EDN_FX.story)return;
      const c=document.createElement('canvas');slot.appendChild(c);
      c.addEventListener('webglcontextlost',()=>liteSwitch('lost'));
      try{EDN_FX.story=m.iceStory(c,[...sec.querySelectorAll('.lp-block')],{dpr:Math.min(window.devicePixelRatio||1,matchMedia('(max-width: 700px)').matches?1.5:2)})}
      catch(e){c.remove();liteSwitch('lost');return}
      sec.classList.add('gl-on');   // the same heights as the Lite story: nothing below moves
      requestAnimationFrame(()=>requestAnimationFrame(()=>c.classList.add('on')));   // the 3D fades in as the SVG ice fades out
      if(LITE.probe)fpsProbe(2000).then(f=>{if(f<30)liteSwitch('fps')});
    }).catch(()=>{}));   // no files: no 3D, and the SVG story stays
  const loaded=new Promise(r=>{if(document.readyState==='complete')r();else addEventListener('load',r,{once:true})});
  Promise.all([loaded,LP.heroP&&Promise.race([LP.heroP,new Promise(r=>setTimeout(r,6000))])]).then(go);
}
function lpStoryToLite(){
  const s=EDN_FX.story;if(s){EDN_FX.story=null;s.stop()}
  const c=$('#lpStoryGL canvas');if(c)c.remove();
  const sec=$('#lpStory');if(sec)sec.classList.remove('gl-on');
}
/* ---- the band crystal (plan Task 17) ----
   lpCrystal(), once: the made-up sample (Listening 7.5, Reading 8.0; Writing and Speaking with no band yet) drawn at once by crystalSVG in #lpCrystal
   (its place is kept from the start: nothing moves), growing when a third of it comes into view (CSS, scaleY; still under reduced motion).
   Lite off: after the page's load event, when the crystal comes within a screen of view, js/crystal.js and Three.js are fetched whole
   (crystalMod) and mountCrystal draws the 3D sample on a canvas over the SVG, which keeps its place (.gl-on: it fades out as the canvas
   fades in) and its name for screen readers moves to the canvas; it grows (growCrystal). Its handle: window.EDN_FX.crystal. A lost
   context → liteSwitch('lost'); on the 'lite' event the 3D stops and the SVG is back. band9, typed on the landing anywhere but in a text
   field, turns the crystal gold for the visit (data-gold="1") with SND.chime (Task 21). */
const LP_CRY={sc:{L:7.5,R:8},seed:20261210,mod:null},LP_B9={s:''};
function lpCryDraw(){
  const f=$('#lpCrystal'),v=f&&f.querySelector('.lpx-cry-v');if(!v)return null;
  const old=v.querySelector('svg.cry');if(old)old.remove();
  v.insertAdjacentHTML('afterbegin',crystalSVG(LP_CRY.sc,LP_CRY.seed,{gold:f.dataset.gold==='1'}));
  const s=v.querySelector('svg.cry');
  if(!f.classList.contains('in')&&!ktCalm())s.classList.add('wait');   // grows when it comes into view
  return s;
}
function lpCrystal(){
  if(LP.cry)return;
  const f=$('#lpCrystal'),v=f&&f.querySelector('.lpx-cry-v');if(!v)return;
  LP.cry=true;window.EDN_FX=window.EDN_FX||{};
  lpCryDraw();
  const seen=()=>{f.classList.add('in');const s=v.querySelector('svg.cry.wait');if(s){s.classList.remove('wait');s.classList.add('grow')}};
  if(typeof IntersectionObserver!=='function')seen();
  else{const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();seen()}},{threshold:.34});io.observe(f)}
  v.addEventListener('webglcontextlost',()=>liteSwitch('lost'),true);   // the canvas is mountCrystal's: its event is caught on the way down
  addEventListener('keydown',lpBand9);
  addEventListener('lite',lpCrystalToLite);
  if(LITE.on)return;
  const loaded=new Promise(r=>{if(document.readyState==='complete')r();else addEventListener('load',r,{once:true})});
  const near=new Promise(r=>{if(typeof IntersectionObserver!=='function'){r();return}
    const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();r()}},{rootMargin:'100% 0px'});io.observe(f)});
  Promise.all([loaded,near]).then(()=>{if(!LITE.on&&!EDN_FX.crystal)return crystalMod().then(lpCrystalGL)}).catch(()=>{});   // no files: the SVG stays
}
function lpCrystalGL(m){
  const f=$('#lpCrystal'),v=f&&f.querySelector('.lpx-cry-v');
  if(!v||LITE.on||EDN_FX.crystal)return;
  LP_CRY.mod=m;
  let h;
  try{h=m.mountCrystal(v,LP_CRY.sc,LP_CRY.seed,{gold:f.dataset.gold==='1'})}catch(e){liteSwitch('lost');return}
  EDN_FX.crystal=h;
  const c=v.querySelector('canvas.cry-gl'),s=v.querySelector('svg.cry');
  if(c){c.setAttribute('role','img');c.setAttribute('aria-label',s?s.getAttribute('aria-label'):'Band kristalli')}
  f.classList.add('gl-on');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{if(c)c.classList.add('on')}));
  m.growCrystal(h.group,2000);
}
function lpCrystalToLite(){
  const h=EDN_FX.crystal;if(h){EDN_FX.crystal=null;h.stop()}
  const f=$('#lpCrystal');if(f)f.classList.remove('gl-on');
}
function lpBand9(e){
  const t=e.target;
  if(e.ctrlKey||e.metaKey||e.altKey||!e.key||e.key.length!==1||(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))))return;
  LP_B9.s=(LP_B9.s+e.key.toLowerCase()).slice(-5);
  const f=$('#lpCrystal'),L=$('#landing');
  if(LP_B9.s!=='band9'||!f||f.dataset.gold==='1'||!L||L.classList.contains('hide'))return;
  f.dataset.gold='1';SND.chime();
  lpCryDraw();
  const h=EDN_FX.crystal;
  if(h&&LP_CRY.mod){EDN_FX.crystal=null;h.stop();lpCrystalGL(LP_CRY.mod)}
}
/* f now, or when the first-visit loader leaves if it is still on the screen */
function lplAfter(f){const H=document.documentElement;if(H.classList.contains('lpl-on')&&!H.classList.contains('lpl-out'))addEventListener('lpl:out',f,{once:true});else f()}
function landingStop(){
  LP.on=false;
  if(typeof voiceStop==='function')voiceStop('#lpVoice');   /* upgrade U6: his welcome note stops with the landing */
  if(LP.lenis){if(LP.tick&&globalThis.gsap)gsap.ticker.remove(LP.tick);LP.tick=null;LP.lenis.destroy();LP.lenis=null}
}
function ustozStart(){lpWhenReady(()=>kineticInit($('#ustoz')))}
function lpLenis(){
  if(LP.lenis||LITE.on||typeof Lenis!=='function')return;
  const l=new Lenis({autoRaf:false});LP.lenis=l;
  if(globalThis.gsap&&globalThis.ScrollTrigger){
    l.on('scroll',ScrollTrigger.update);
    LP.tick=t=>l.raf(t*1000);gsap.ticker.add(LP.tick);gsap.ticker.lagSmoothing(0);
  }else{const f=t=>{if(LP.lenis!==l)return;l.raf(t);requestAnimationFrame(f)};requestAnimationFrame(f)}
}
function lpScrollTo(el){
  if(LP.lenis){LP.lenis.resize();LP.lenis.scrollTo(el);return}   // measured again first: the page may have grown a moment ago (fonts, pictures, the 3D)
  el.scrollIntoView({behavior:ktCalm()?'auto':'smooth',block:'start'});
}
/* the marquee: a second, hidden copy right after it, so the row can slide by half its width and start again with no jump */
function lpMarquee(){
  const m=$('#lpMarquee');if(!m||m.dataset.cl)return;m.dataset.cl='1';
  const c=m.cloneNode(true);c.removeAttribute('id');c.removeAttribute('data-cl');c.setAttribute('aria-hidden','true');m.after(c);
}
/* the ice story: .in on a block when a third of it is in view (its cracks draw in, landing.css), once, with SND.crack (Task 21) */
function lpBlocks(){
  const B=[...document.querySelectorAll('#landing .lp-block')].filter(b=>!b.dataset.io);
  if(!B.length)return;B.forEach(b=>{b.dataset.io='1'});SND.ice();
  if(typeof IntersectionObserver!=='function'){B.forEach(b=>b.classList.add('in'));return}
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);SND.crack()}}),{threshold:.34});
  B.forEach(b=>io.observe(b));
}
/* the footer switch: pressed = Lite on. A tap stores the choice and reloads (litePref); with no WebGL2 or with reduced motion Lite cannot
   be turned off, so the switch stays pressed and a tap says why. A ?lite= in the address would win over the stored choice: it is dropped. */
const LITE_WHY={webgl2:'Bu qurilmada 3D ishlamaydi, shuning uchun yengil rejim doim yoqilgan.',
  motion:'Qurilmangizda «harakatni kamaytirish» yoqilgan, shuning uchun yengil rejim doim yoqilgan.'};
function lpLiteSw(){
  const b=$('#liteSw');if(!b||b.dataset.on)return;b.dataset.on='1';
  const set=()=>b.setAttribute('aria-pressed',String(LITE.on));set();addEventListener('lite',set);
  const locked=LITE_WHY[LITE.why];
  if(locked){b.setAttribute('aria-disabled','true');b.title=locked}
  b.onclick=()=>{
    if(LITE_WHY[LITE.why]){toast(LITE_WHY[LITE.why]);return}
    const v=LITE.on?'0':'1';
    if(new URLSearchParams(location.search).has('lite')){try{localStorage.setItem(ST+'lite',v)}catch(e){}location.replace(location.pathname+location.hash);return}
    litePref(v);
  };
}
/* app/tryit.js: the landing's try-it card (upgrade U1, 13.12.2026, IELTS - WORK - JS). One real IELTS question in the hero, with no
   sign-in: question 1 of the public demo (demo.json: its passage, answer, proof, reason and trap; index.html's <head> preloads it, so
   this fetch is its one request). Tap an answer: the right one and the student's are marked, the proof is highlighted in the paragraph,
   the reason and the trap open (focus moves there), then the two ways on: Telegram, or the 3-question demo, which starts with this
   answer (sessionStorage demoq1, read by test.html: U2). One answer per page load; nothing is sent or saved but that hand-over.
   demo.json not read after fetchRetry's tries, or not the expected question: the card's fail block. The markup is IELTS - DESIGN -
   CSS's (body.html #lpTry, night plan §5); this file only fills it and switches its states (.is-ready, .is-done, .is-fail). */
const TRY_URL='demo.json';
const TRYC={p:null,busy:false,done:false};
const TRY_TF=['TRUE','FALSE','NOT GIVEN'];
/* text of an HTML piece (tags out, the common entities read) */
const tryText=h=>String(h).replace(/<[^>]*>/g,'').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(m,c)=>{c=c.toLowerCase();
  return c[0]==='#'?String.fromCodePoint(c[1]==='x'?parseInt(c.slice(2),16):+c.slice(1)):{amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}[c]}).replace(/\s+/g,' ').trim();
const tryEsc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
/* the card's question from the demo: {title, para (the inside of the passage's first <p> that holds the proof), q, opts, ans, ev, why,
   trap}, or null when anything is missing or question 1 is not TRUE / FALSE / NOT GIVEN */
function tryPick(doc){
  try{
    const part=doc.parts[0],e=doc.evid['1'],ev=e.ev[0],ans=doc.answers['1'][0];
    if(typeof ev!=='string'||!ev.trim())return null;
    const title=tryText((part.passage.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)||[])[1]||'');
    const para=(part.passage.match(/<p[\s>][\s\S]*?<\/p>/gi)||[]).map(x=>x.replace(/^<p[^>]*>/i,'').replace(/<\/p>$/i,'')).find(x=>x.includes(ev)||x.includes(tryEsc(ev)));
    const q1=(part.questions.match(/data-n="1"[^>]*>[\s\S]*?(?=data-n="2"|$)/)||[''])[0];
    const q=tryText((q1.match(/data-k="qtext"[^>]*>([\s\S]*?)<\/div>/)||[])[1]||'').replace(/^1\s+/,'');
    const vals=(q1.match(/<input[^>]*>/gi)||[]).filter(x=>/name="q1"/.test(x)).map(x=>(x.match(/value="([^"]*)"/)||[])[1]);
    if(vals.length!==3||!TRY_TF.every(v=>vals.includes(v))||!TRY_TF.includes(ans))return null;
    if(!title||!para||!q||typeof e.why!=='string'||!e.why||typeof e.trap!=='string'||!e.trap)return null;
    return {title,para,q,opts:TRY_TF.slice(),ans,ev,why:e.why,trap:e.trap};
  }catch(x){return null}
}
/* the landing shows (landingStart, on every visit of it): fill the card once per page load */
function tryStart(){
  const box=$('#lpTry');if(!box||TRYC.busy||TRYC.p||box.classList.contains('is-fail'))return;
  TRYC.busy=true;
  fetchRetry(TRY_URL).then(r=>r.json()).then(d=>{const p=tryPick(d);if(!p)throw new Error('demo.json: no question');TRYC.p=p;tryFill(p)})
    .catch(()=>tryFail()).finally(()=>{TRYC.busy=false});
}
/* p.para is HTML from demo.json, the site's own file (the test player shows the same passage the same way) */
function tryFill(p){
  const h=document.createElement('h3'),para=document.createElement('p');h.textContent=p.title;para.innerHTML=p.para;
  $('#lpTryPass').replaceChildren(h,para);
  $('#lpTryQ').textContent=p.q;
  $('#lpTryOpts').replaceChildren(...p.opts.map(v=>{const b=document.createElement('button');b.type='button';b.className='lpx-opt';b.dataset.v=v;b.textContent=v;b.onclick=()=>tryAnswer(v);return b}));
  $('#lpTry').classList.add('is-ready');
}
function tryFail(){const box=$('#lpTry');if(!box)return;box.classList.add('is-fail');const f=$('#lpTryFail');if(f)f.hidden=false}
/* the one answer: both options marked, the proof highlighted, the reason and the trap shown, focus on them; the choice is handed to
   the 3-question demo */
function tryAnswer(choice){
  const p=TRYC.p,box=$('#lpTry');if(!p||TRYC.done||!box||!p.opts.includes(choice))return;
  TRYC.done=true;try{ss.set('demoq1',choice)}catch(e){}
  box.querySelectorAll('#lpTryOpts .lpx-opt').forEach(b=>{const v=b.dataset.v;b.disabled=true;if(v!==p.ans&&v!==choice)return;
    b.classList.add(v===p.ans?'ok':'bad');const t=document.createElement('span');t.className='lpx-opt-tag';t.textContent=v===p.ans?'To‘g‘ri javob':'Sizning javobingiz';b.append(t)});
  const para=$('#lpTryPass p');if(para){const e=[p.ev,tryEsc(p.ev)].find(x=>p.para.includes(x));if(e)para.innerHTML=p.para.replace(e,()=>'<mark>'+e+'</mark>')}
  const w=$('#lpTryWhy');
  w.querySelector('.lpx-why-h').textContent=choice===p.ans?'To‘g‘ri!':'Nega '+p.ans+'?';
  w.querySelector('.lpx-why-t').textContent=p.why;w.querySelector('.lpx-why-trap').textContent=p.trap;
  w.hidden=false;$('#lpTryAfter').hidden=false;box.classList.add('is-done');w.focus();
}

/* ================= IELTS 2.0: the student app shell (Multi-Level's, 02.12.2026) =================
   Signed-in students get the Multi-Level top bar (brand, 🌙, 🚪), the bottom tabs and dark mode. The sign-in and teacher pages keep
   their own landing-style bar (body without .st-mode) and stay light, like the landing and the guide (they have no dark styles). */
function store(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){return null}}
const view=()=>$('#view');
function go(h,replace){if(location.hash===h){route();return}if(replace){history.replaceState(null,'',h);route()}else location.hash=h}
function setBack(parent,label){ui.parent=parent;const b=$('#backBtn');b.classList.toggle('hide',!parent);b.innerHTML=`<span class="ar">←</span>${label||'Orqaga'}`}
/* a small window with buttons (Multi-Level's); onClose (Task 20, the vault's dialog): called once it is closed, however that happens */
function modal(html,btns,onClose){closeModals();const bg=document.createElement('div');bg.className='modal-bg';bg._close=onClose||null;
  bg.innerHTML=`<div class="card modal" role="dialog" aria-modal="true">${html}<div class="mbtns">${(btns||[]).map((b,i)=>`<button class="btn ${b.cls||'ghost'} big" data-i="${i}" type="button">${b.t}</button>`).join('')}</div></div>`;
  document.body.appendChild(bg);bg.onclick=e=>{if(e.target===bg)closeModals()};
  bg.querySelectorAll('[data-i]').forEach(x=>x.onclick=()=>{const b=btns[+x.dataset.i];closeModals();if(b.f)b.f()});
  const f=bg.querySelector('[data-i]');if(f)f.focus()}
function closeModals(){document.querySelectorAll('.modal-bg').forEach(m=>{m.remove();if(typeof m._close==='function')m._close()})}
addEventListener('keydown',e=>{if(e.key==='Escape'&&document.querySelector('.modal-bg'))closeModals()});
addEventListener('hashchange',closeModals);

const IC={
 home:'<svg viewBox="0 0 24 24"><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/></svg>',
 test:'<svg viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2.2"/><path d="M9 3.5h6v3H9zM8.5 11h7M8.5 15h5"/></svg>',
 book:'<svg viewBox="0 0 24 24"><path d="M3 5.5c2.7-1.4 5.7-1.4 9 .6 3.3-2 6.3-2 9-.6v13c-2.7-1.4-5.7-1.4-9 .6-3.3-2-6.3-2-9-.6z"/><path d="M12 6.1v13"/></svg>',
 gem:'<svg viewBox="0 0 24 24"><path d="M7 4.5h10l4.5 5.7L12 20 2.5 10.2z"/><path d="M2.5 10.2h19M8.5 10.2 12 20l3.5-9.8"/></svg>',
 user:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
 moon:'<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
 sun:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
 out:'<svg viewBox="0 0 24 24"><path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M10 8l-4 4 4 4M6 12h10"/></svg>',
 sound:'<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
 mute:'<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6M22 9l-5 6"/></svg>'};
/* the skills' colour and icons (Multi-Level's Listening / Reading); the redesign (plan Task 12) gives both skills the palette's slate
   (next/theme.css --skc): one hot red for actions and scores, nothing purple or teal; each skill keeps its icon and name */
const SKC={listening:'var(--skc)',reading:'var(--skc)'};
const SKI={listening:'<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.6"/></svg>',
  reading:'<svg viewBox="0 0 24 24"><path d="M3 5.5c2.7-1.4 5.7-1.4 9 .6 3.3-2 6.3-2 9-.6v13c-2.7-1.4-5.7-1.4-9 .6-3.3-2-6.3-2-9-.6z"/><path d="M12 6.1v13"/></svg>'};
/* initials avatar: the first letters of the first two words (any alphabet), else the name's first sign */
const initials=n=>{const w=String(n||'').trim().split(/\s+/).filter(Boolean),f=s=>(s.replace(/[^\p{L}\p{N}]/gu,'').match(/./u)||[''])[0];
  return ((f(w[0]||'')+f(w[1]||''))||(String(n||'').trim().match(/./u)||['O'])[0]).toUpperCase()};
const avHTML=(name,cls)=>`<span class="avf frx ${cls?'z'+cls:''}" aria-hidden="true"><span class="avi">${esc(initials(name))}</span></span>`;
/* a ring (Multi-Level's): drawn empty, filled by ringAnim() after the page is on screen */
function ring(v,max,col){const r=52,c=2*Math.PI*r,p=max?Math.min(1,v/max):0;return `<svg viewBox="0 0 128 128" class="bx-ringsvg" aria-hidden="true"><circle cx="64" cy="64" r="${r}" fill="none" stroke="var(--track)" stroke-width="12"/><circle cx="64" cy="64" r="${r}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-o="${c*(1-p)}" class="bx-rg" transform="rotate(-90 64 64)"/></svg>`}
function ringAnim(){requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelectorAll('.bx-rg').forEach(e=>e.style.strokeDashoffset=e.dataset.o)))}

/* sound + vibration + press feedback: the FEEL engine (platform/feel.js), as on Multi-Level; the test player stays silent.
   Redesign plan Task 21: sounds are off until the student switches them on ({snd:false}: no AudioContext before that tap), and the
   app's own taps (sfx) sound as SND's soft click, the site having three sounds (app/sound.js); their vibration stays as it was */
FEEL.init({ns:ST,ambient:true,snd:false});
const SFX={tap:'tick',open:'open',lock:'deny',win:'success',grand:'celebrate',done:'success'};
function sfx(k){FEEL.haptic(SFX[k]||k);SND.click()}

/* dark mode: the student's choice (or the device's), on the student pages only; a night page (VIEWS night, Task 20: the vault,
   body.st-night) is always dark, and the switch is hidden there (next/theme.css) */
const darkPref=()=>{const v=store(ST+'dark');return v==='1'||(v==null&&!!(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches))};
function themeApply(){const B=document.body.classList,d=B.contains('st-mode')&&(B.contains('st-night')||darkPref());document.body.classList.toggle('dark',d);
  const b=$('#themeToggle');if(b){b.innerHTML=d?IC.sun:IC.moon;b.setAttribute('aria-pressed',String(d))}}
function setTheme(d){store(ST+'dark',d?'1':'0');themeApply()}
$('#themeToggle').onclick=()=>setTheme(!document.body.classList.contains('dark'));   // its click sound: the header's (app/sound.js)
/* the sound switches ([data-snd]: the app header's #sndSw, plan Task 12; the landing header's #lpSnd and, on phones, its menu's row
   #lpSndM, Task 21) show and change SND's one setting on this device (<ST>snd, the same as Profil's "Ovozlar"); another tab's change
   shows here too. The icon goes in the switch's .snd-ic when it has one (the row keeps its label) */
function sndApply(){const on=SND.on;document.querySelectorAll('[data-snd]').forEach(b=>{(b.querySelector('.snd-ic')||b).innerHTML=on?IC.sound:IC.mute;b.setAttribute('aria-pressed',String(on));
  b.title=on?'Ovozni o‘chirish':'Ovozni yoqish'})}
document.querySelectorAll('[data-snd]').forEach(b=>{b.onclick=()=>SND.toggle()});
addEventListener('storage',e=>{if(e.key===ST+'snd'){if(self.Sfx)self.Sfx.on=SND.on;SND.ice();sndApply()}});
SND.same();sndApply();
try{const mq=matchMedia('(prefers-color-scheme: dark)');mq.addEventListener?mq.addEventListener('change',themeApply):mq.addListener(themeApply)}catch(e){}   /* older iPhones: addListener */
$('#backBtn').onclick=()=>frostGo(ui.parent||'#/me',$('#backBtn'));   // a change between views: frost (app/transition.js)
$('#brandHome').onclick=()=>go('#/me');
$('#logoutBtn').onclick=()=>modal('<h3>Hisobdan chiqasizmi?</h3>',[{t:'Yo‘q'},{t:'Ha, chiqish',cls:'red',f:out}]);
$('#logoutBtn').innerHTML=IC.out;

/* the tabs (redesign, plan Task 12: Asosiy, Imtihon xonasi, Dars xonasi, Kristallar xazinasi, Profil); each page registers itself in
   VIEWS: {html(P), bind(), nav (the tab it lights), cls, night (always dark: Kristallar xazinasi)}. The pages with no tab of their own light the tab they are reached from:
   Reyting (Asosiy's km, Profil) lights Asosiy; Tahlil and Xatolarim (Dars xonasi) light Dars. A tab whose page is not built yet opens
   Asosiy (me(): an unknown page is the home page). */
const STABS=[['home','Asosiy',IC.home],['xona','Imtihon',IC.test],['dars','Dars',IC.book],['xazina','Kristallar',IC.gem],['profil','Profil',IC.user]];
const NAVOF={liga:'home',tahlil:'dars',xato:'dars'};
const VIEWS={};
function stNav(tab){
  return `<nav class="stnav" aria-label="Bo‘limlar">${STABS.map(([k,l,ic])=>`<a href="#/me${k==='home'?'':'/'+k}" class="${k===tab?'on':''}"${k===tab?' aria-current="page"':''}>${ic}<span>${l}</span></a>`).join('')}</nav>`}
function stShow(night){show('#app');document.body.classList.add('st-mode');document.body.classList.toggle('st-night',!!night);themeApply()}
/* 23.12.2026: a page's own work in the background that needs the key (VIEWS.x.data): once a visit, after the first draw that has the key,
   also when the fresh data left the page's html as it was (then drawMe does not bind again) */
const viewData=()=>{const V=VIEWS[ui.stab];if(P&&P.ik&&V&&V.data)V.data()};
/* Savol turlari and Xatolarim need the key: drawn from this device's own copy while the load failed (ui.off), or when the tag file does not
   open, they show one card (the words: IELTS design's). Its button, and the browser's «online», load again; retry: the page's own way */
const errHTML=t=>`<div class="xb-e qt-err"><b>${t} ochilmadi</b>Internetni tekshirib, qayta urinib ko‘ring.<br><button class="btn red" type="button">Qayta urinish</button></div>`;
function errBind(retry){const b=$('#view .qt-err button');if(b)b.onclick=()=>{if(ui.off||!retry)route();else retry()}}
addEventListener('online',()=>{const b=$('#view .qt-err button');if(b&&location.hash.startsWith('#/me'))b.click();obSoon(4)});   /* after signing out the card is still there, hidden */
/* 28.12.2026: a result that waits on this phone goes out by itself, as its card on Asosiy says (home.js obHTML). Some seconds later: the test's own page, when it is open too, sends it at once (then nothing waits
   here any more), and a phone says «online» before it really is. The load comes first (me(), flushOB): what the server has is never sent again. One more try when that load failed */
function obSoon(s,again){setTimeout(()=>{if(!S||!location.hash.startsWith('#/me')||!OB.list(S.uid).length||(again&&lastFetch))return;lastFetch=0;if(!meBusy())route();if(!again)obSoon(20,1)},s*1e3+Math.random()*2e3)}
let lastFetch=0;
/* the phone's Back button can bring this page back from the browser's memory (no new page load): ask again at once, as a page load does */
addEventListener('pageshow',e=>{if(e.persisted&&location.hash.startsWith('#/me')){lastFetch=0;route()}});
/* 28.12.2026: a page left open until another day (a phone's tab in the background, a laptop that slept): the plan, the row of days, the week and the race are the day's (ui.day: drawMe), so all is asked again
   when the student comes back. Not over something they are in the middle of (a round of «Dars», an open window, a field they write or choose in): then it comes with their next step */
const meBusy=()=>!!$('.modal-bg')||(typeof darsKind==='function'&&ui.stab==='dars'&&!!darsKind())||/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'');
function meDay(){if(document.hidden||!S||!P||!ui.day||ui.day===tday(Date.now())||!location.hash.startsWith('#/me'))return;lastFetch=0;if(!meBusy())route()}
document.addEventListener('visibilitychange',meDay);addEventListener('focus',meDay);
/* ===== the opening film (26.12.2026, the teacher: «FILM IN ALL PLATFORMS WHEN A STUDENT SIGNS IN FOR THE FIRST TIME»; rule: sessions/film-2612/RULE.md) =====
   A student who has just signed in on this page (ui.nw, body.html enter()) and surely has no finished work yet sees it once, before the home opens.
   intro/edunest-intro.js, one file for the three platforms, decides the rest: seen by this ID on this device, the Telegram app, skip, 8 s for
   its pictures and sound. It is loaded only here and at «Maqtanish» in Profil. Whatever happens to it, the home opens exactly once, and only
   while this student is still on it. FILM_URL: build.py's address, with ?v= */
const FILM_URL=new URL('intro/edunest-intro.js?v=548a41761c',document.baseURI).href;
let filmP=null;   /* the file on its way, or here; a lost one is forgotten, so the next press asks again */
function filmGet(ms){
  const p=filmP||(filmP=new Promise((yes,no)=>{const e=document.createElement('script'),bad=()=>{filmP=null;e.remove();no(new Error('film'))};
    e.onerror=bad;e.onload=()=>{const E=self.EdunestIntro;try{if(!E.signedIn||!E.play)throw 0;E.init({platform:'ielts'})}catch(x){bad();return}yes(E)};
    e.src=FILM_URL;document.head.append(e)}));
  return new Promise((yes,no)=>{const t=setTimeout(()=>no(new Error('late')),ms);p.then(E=>{clearTimeout(t);yes(E)},x=>{clearTimeout(t);no(x)})})}
/* finished work: a result, one that still waits on this phone, a Speaking band */
const worked=p=>!!(p.res.length||(p.ai||[]).length||OB.list(p.user.uid).length);
/* work the student's data does not show: AI Writing, a Speaking mock not finished. Asked only for a student without results; true = surely none (no answer: not sure) */
const noAI=()=>Promise.all([{},{k:'w'}].map(k=>cget(Object.assign({action:'iaih',id:S.uid,t:S.t},k),4000).then(j=>!!j&&j.ok===true&&Array.isArray(j.checks)&&!j.checks.length))).then(a=>a.every(Boolean),()=>false);
async function filmFirst(uid,open){
  const here=()=>!!S&&S.uid===uid&&location.hash.startsWith('#/me'),hi=ui.hi;let went=false,on=false;
  const home=()=>{if(went)return;went=true;if(here()){open();if(on)toast(hi)}};   /* the film was over the greeting of enter(): it comes again, on the open home */
  const [E,none]=await Promise.all([filmGet(4000).catch(()=>null),noAI()]);   /* no «skip» can be pressed before the film is here: so a short limit */
  if(!E||!none||!here()){home();return}
  try{on=E.signedIn({id:uid,fresh:true,then:home})}catch(e){home()}}
/* «Maqtanish»: the film again, for a friend */
async function filmShow(b){
  if(b.disabled)return;b.disabled=true;let E=null;try{E=await filmGet(8000)}catch(e){}b.disabled=false;
  if(!b.isConnected)return;if(E)E.play({mode:'show'});else toast('Ochilmadi. Internetni tekshirib, qayta urinib ko‘ring.')}
async function me(h){
  const tab=VIEWS[h[1]]?h[1]:'home';ui.stab=tab;ui.sub=h[2]?decodeURIComponent(h[2]):'';ui.sub2=h[3]||'';
  const dv=tab==='turlar'||tab==='xato'||tab==='tahlil';if(!dv)ui.dars=tab==='dars';   /* these three opened by their door in Dars (app/dars.js darsMore): the way back is Dars */
  stShow(VIEWS[tab].night);if(dv&&ui.dars)setBack('#/me/dars','Dars');else setBack(VIEWS[tab].back||null,VIEWS[tab].backLabel);
  if(!P||P.user.uid!==S.uid){P=pCached();lastFetch=0}
  if(ui.nw===S.uid){if(P&&worked(P))ui.nw='';else{P=null;lastFetch=0}}   /* just signed in, no work known yet: the home waits for the student's data, then maybe the film */
  ui.meHtml=null;ui.off=0;ui.xsDone=0;   /* Imtihon xonasi lands on the tapped skill once per visit (xona.js xonaBind) */
  ui.tlAt=Date.now();   /* Tahlil: when this visit began (a scroll after it: tahlil.js TLM) */
  if(P){drawMe();viewData()}else view().innerHTML='<div class="wrap"><div class="loading" style="margin-top:60px"><div class="spin"></div>Yuklanmoqda…</div></div>';
  /* every imy / ime the server answers adds 1 to the teacher's "Kirishlar" (visits): a page load asks once, tab changes within 10 minutes reuse the data */
  if(P&&P.ik&&Date.now()-lastFetch<600000&&(P.board||tab!=='liga'))return;   /* 28.12.2026: Reyting without its table asks again at every visit */
  const uid=S.uid;let r=null;try{r=await load()}catch(e){}
  if(!S||S.uid!==uid||!location.hash.startsWith('#/me'))return;
  if(r&&r.auth){const s=saved();if(s&&s.t!==S.t){forget();S=s;route();return}   /* a new password in another tab gave this browser a new key */
    toast('Qaytadan kiring');out();return}
  if(!r){if(!P&&(P=pCached()))ui.nw='';if(!P){view().innerHTML=`<div class="wrap"><div class="card sec"><h3>Internet aloqasi yo‘q</h3><p class="muted">Aloqani tekshirib, qayta urinib ko‘ring.</p><button class="btn red big" id="meRetry" type="button">Qayta urinish</button></div></div>`;
    $('#meRetry').onclick=()=>{lastFetch=0;route()}}else if(!P.ik||(ui.stab==='liga'&&!P.board)){ui.off=1;drawMe()}return}
  ui.off=P.ik?0:1;lastFetch=Date.now();
  const home=()=>{drawMe();viewData();document.body.dataset.meAt=String(lastFetch);flushOB()},first=ui.nw===uid&&!worked(P);
  if(ui.nw===uid)ui.nw='';
  if(first)filmFirst(uid,home);else home();
}
function drawMe(){
  if(!P)return;ui.day=tday(Date.now());const tab=ui.stab,V=VIEWS[tab]||VIEWS.home;
  const html=`<div class="wrap st anim${V.cls?' '+V.cls:''}">${V.html(P)}</div>`+stNav(tab==='turlar'&&ui.dars?'dars':V.nav||NAVOF[tab]||tab);
  if(ui.meHtml===html&&view().firstElementChild)return;   /* fresh data with the same numbers: the page stays as it is */
  ui.meHtml=html;view().innerHTML=html;
  document.querySelectorAll('#view img.tph').forEach(tph);
  if(V.bind)V.bind();
}

/* ================= KNOWLEDGE GLOBE (Multi-Level, 25.11.2026; on IELTS since 02.12.2026 with two places: Listening, Reading) =================
   Copied from the Multi-Level page by src/ielts/tools/port_globe.py; only the places, the panel and the student id differ.
   13.12.2026: the panel's place (after .glb-layout) and its groups were changed here, not in port_globe.py (its template is older).
   Feedback: the long list of sections made students forget what was at the top. Now every kind of task is a place on
   a small planet: tap its pin (or its chip under the planet) and the planet turns, zooms in and that kind's tasks open
   below. The real continents (Natural Earth map) on one 2D canvas, no library. "Ro‘yxat" brings the old list back (remembered per student, on this device only). */
const GREG={listening:['🎧','#9B6BFF'],reading:['📖','#19B5BA']};
const homeView=()=>store(ST+'hv:'+S.uid)==='list'?'list':'globe';
const viewTog=cur=>`<div class="vtog" role="group" aria-label="Ko‘rinish">${[['globe','🌍','Sayyora'],['list','☰','Ro‘yxat']].map(([k,e,l])=>`<button data-hv="${k}" class="${cur===k?'on':''}" aria-pressed="${cur===k}"><i aria-hidden="true">${e}</i><span>${l}</span></button>`).join('')}</div>`;
/*GAMES{*/
/* 04.12.2026 (his "I WANT THE GAME TO BE ON MULTI LEVEL PLATFFORM, GLOBE, IN JAPAN, AS IT CALLED GAMES"): one more place on the globe,
   "Games", for every signed-in Multi-Level student (also with no maps). It is always LAST in the list and has its own pin at Japan
   (r.at), so every other place keeps the pin it had (ANC[i%ANC.length]). Its card is a plain link to game/ (Detective Passport): no km.
   General English 3 never gets it: platform/build.py puts the old text back there (byte-identical). */
const GAMES=()=>({k:'games',l:'Games',e:'🎮',c:'#FF8A3D',ts:[],d:0,n:0,open:false,game:true,at:[138.5,36.2]});
const gameCardHTML=()=>`<a class="tcard gmcard" href="game/" style="text-decoration:none">${coverHTML('',0,'<span class="tnum" aria-hidden="true">🔍</span><span class="tbadge">Listening</span>',{k:'O‘yin',w:'GAMES',c1:'#2B1A5E',c2:'#FF8A3D',art:'dots'})}
      <div class="tbody"><b>Detective Passport</b><small>Detektiv o‘yini · Listening</small><span class="tgo">O‘ynash →</span></div></a>`;
const gamePanelHTML=r=>`<div class="glbp" style="--gc:${r.c}"><div class="glbp-h"><span class="glbp-e" aria-hidden="true">${r.e}</span><div><h2>Games</h2>
    <small>1 ta o‘yin</small></div><button class="glbp-x" data-gx aria-label="Yopish">×</button></div>
    <div class="tgrid">${gameCardHTML()}</div></div>`;
/*}GAMES*/
function globeRegions(p){const done=doneSet(p.res);
  return ['listening','reading'].map(k=>{const ts=TESTS.filter(x=>x.k===k),d=ts.filter(x=>done.has(x.id)).length;
    return {k,l:SK[k],ts,e:GREG[k][0],c:GREG[k][1],d,n:ts.length,open:d<ts.length}})}
function globeHTML(p){
  const R=globeRegions(p);ui.greg=R;
  return `<section class="glb" aria-label="Bilim sayyorasi">
    <div class="glbh"><div><h2>🌍 Bilim sayyorasi 2.0</h2><small>Bo‘limni bosing: sayyora yaqinlashadi va testlar ochiladi</small></div>${viewTog('globe')}</div>
    <div class="glb-layout"><div class="glb-stage"><div class="glbc"><canvas id="glbCv" tabindex="0" role="img" aria-label="Bo‘limlar sayyorasi. Strelkalar bilan aylantiring, + yoki − bilan masofani o‘zgartiring. Bo‘limni pastdagi tugmalar orqali oching."></canvas>
      <button class="glbback" id="glbBack">↺ Butun sayyora</button>
      <div class="glbz"><button data-gz="1" aria-label="Yaqinlashtirish">+</button><button data-gz="-1" aria-label="Uzoqlashtirish">−</button></div>
      <span class="glbhint" aria-hidden="true">👆 Har tomonga aylantiring, belgini bosing</span></div>
    </div><nav class="glb-nav" aria-labelledby="glbNavTitle"><h3 id="glbNavTitle">Bo‘limlar</h3><div class="glbchips">${R.map((r,i)=>`<button class="glbchip" data-gi="${i}" style="--gc:${r.c}" aria-pressed="false"><i aria-hidden="true">${r.e}</i>${esc(r.l)}<small>${r.d}/${r.n}</small></button>`).join('')}</div>
  </nav></div><div id="glbPanel"></div></section>`}   /* 06.12.2026: Knowledge Planet 2.0 layout (ML dda1099): the panel opens under the globe, the places in a side list.
   13.12.2026 (the globe's bigger tiles, his «Start today»): the panel opens under both, the full width (#glbPanel after .glb-layout) */
/* the place's panel: its tests in «Ro‘yxat»'s groups (xona.js libHTML, 13.12.2026) */
function gpanelHTML(r){
  return `<div class="glbp" style="--gc:${r.c}"><div class="glbp-h"><span class="glbp-e" aria-hidden="true">${r.e}</span><div><h2>${esc(r.l)}</h2>
    <small>${r.ts.length} ta test · ${r.d}/${r.n} ishlangan</small></div><button class="glbp-x" data-gx aria-label="Yopish">×</button></div>
    ${libHTML(r.ts,P.res)}</div>`}
/* ===== Earth globe (26.11.2026): a green hologram of the real continents (Natural Earth 1:110m land): the land as a fine grid
   of light, glowing coasts, light orbits round it. One 2D canvas, no WebGL, no library.
   Spins freely in every direction (trackball + inertia), pinch / ctrl+wheel / +− zoom. A tapped section flies to the front
   with north up; left alone, the globe settles upright and turns slowly on its own axis. ===== */
const GEO_LAND='nlB_xBFJFJpBCrBAXGACLEuBAqBBQIKI.vjD1xBlBBZGLIBALGMImBDUFOF.nc3wBaJILCHCJfFfFlBDpBDvBAZIEIqBGSGMIKIMGMKKAeE.3rC9tBaDYELFRFbCTGEI.vuC9tBgBHLCZCbEOG.79B9sBWDWCMJPCXBXCbBTEJIMEaD.5qBrsBEHDHFHXBVDZAKIXBVDPGAIWIOCWAGKCIAQKKSCMHEFIJIH.vwD90BCAQMkBHECECICGCCAEACAcHaIEA6BEUDKBeH4BDuBFsCF6BG2CDwBF0BG4BGEItCChCEPI1BEEKIIGGDKfEPIdGwBBuBEeFiBGiBGQIHIZEbGpBCjBClBCNIZGPIFWKBSFiBCgBCQHgBCaEaGWGeCAIHIGGaEMFeEYEcAaCcGWEYEQBOAcCcDaAcEaBeBcAcAeAcAUGYEaDYCWIMFIHMFUGYHcBWFeCYEeBcBcDKINIJGXCLIDGHQQDaAaAYBUFIHcAaCaEaCUDaCSOQHWDaCQHaAYBYFQIIIUHcCUDOHaCUEWGYCcEaCSEMGGKDIFIFGFIFIAICIIGIKEGDKBIIIMGMIOGQGIIMGMGUAMGOEQCOGMGQCMDHHTFHDPEPBNDNFJFBHAHKFNDRBLFLFLJDHIHKFQDQFIHEHGHKFGHCRGHCHGHBJLHLFZDHFNHdFZDXDbDPHfBjBCfBfAGHeDWFMFVFhBCbFBHAHYFEHYHsBBkBFcFkBFyBDwBDiBFmBHUHKHYGgBGkBGqBGiBGyBAyBBoBFMIcG0BCmBEmBEqBCsBEeGNGHIAGlBApBDlBAFICQKEcEiBEYGYGSIcEaCOCgBCcCaEYEWGcGSGSGGIVEIIOIUCWGUGQIKKOEYAKHYAAIKIWBGHYBaEYCWAKHWGUEWCWCWGWCQGMGQDUCQJKFYEIIUEaAIHQIWCYAWAWBWBIFOFWEWAYAWAUEWCQGUCUCQGKMMGUDIFSDUAOFOFWGGISEWGSCYEQEQGQESBSGOGSASECISGQCUESCSBUBQDCJQFMFYBOFQFUAQESISDUBSDUAUAQVADBJTDPHCHYADHJFJJQFYBWEMIGIMGMGEGMKMCWCUCUCKIGIOIUEQEMIMCOEUBSCUCWAOEKOIFIJSBSBUCUBSAOCQBQDSEWASCUBOGKGOGYOOBOFOFaLUBSAWEUCSGMGYAOEQDKFOFWAODYFYBWCQGMGSCSBWBSCSASBSBSEWEUAWAUCSCEKCIMFEHGHIHSDWCaASCaAUAaAWBOFDHMFWDWFaDcBUDWAOGSDOFSFYBYBKHWDQHWBWAWBYAYAWDWDUDOFBHJFJJFFJJZBLHZDJHLFPHHHDFBJAHMHEFIHmBBIJjBBdDlBBRJDJHHJFaHKHSHYFcFeFuBFKJ6BDEBOF4BEuBF.rqBzhBaNcDHJTAJGFHPFVCPGTCZMTKbYSDcNaHKKGOUIOBGJ.xkB9fQHFHbFHIRJJKYKQD.-rBhffBAMEIAEOFSDCD.86CvZUFKCQEMBCXHFBPFGNNDANCLQBOLQAK.ksDxZEHQIEHAJFHNPJHIJPAPFFNLTPJJDRALGVCDGKQaUMEQGQMMKKOIGCKOK.ktDzWOTCOIFEPQFMBMIKBDRFLPCFFCJBDHJJNPHBGHCKQFMVICIOGCQAMHOAEJINSJOIAMJOF.uoD7NHDJGNINMLODGKAKHKFGFQL.wvD5KGFBLNBJCBKIGIB.vwDrK0gHDNDBIKEGAzgHGECBJ.8oDpKFBFIAG.uoDpJEPFCDBBGBQ.qfvICXGHBJDFFMDFEPBHFDBRHVJbLlBHbHVPFRHLGPGDKBSHQAOCQKCAIKOCOFIDOASGKCOKAMEIEIAMMQMGKBIIBKOCMGKGJGH.45CzIGNOGGHKHBHERCJGBGRBJGNWJOJMHBDMNITIEIJEEEVOLKHQPEPCJBNKPBRDJDRAJDNJTNHHPFJFRHJDNDNCFLHVARHJHLHPILECKJDRNRGJCLCTGLMDQDKJITCGKDOJNRDMMCMIKBOPRLFHPPIAMLOJIEEZMNATKjBBZFVHTCTJRFDJFHRALBRENBNBLJFAJDJHNCNATMLEAMKCEEAICOBMJUDMAKHOAGHIDQJQDIKHHSKFGHAKJQBGDGCMEECKBMIOCNIOSGIIQIKCEBQGMCEGGAKAWGKKGKKKCIAKOSIRKEHKGKKDCOKKGIKEAGIBAEKCKEOJMLMAMBDMKQIEBGIMMGKBSEAKPGMEMFMHQDGCMFMEIAECKJFJHHFACHFJHJCFQLQFKFOLGAKFEFSFOGEMEICMGQBIAGBMEQCEBGEKEMAGIGGJCLEBCHGJCL.qlDxGGFNAHMMD.urCrGHBZOSEKFIF.ykDlGHALCFECIODGD.ilD_FDDNSDMGAIP.4tCpGPFBECGIMUICEQGOAICGBFFVHPF.2pChFIFMCEHVDNBLAIKKC.6sChFBLdDbCAIQEMFOA.-jDlFADPIJGHIECIFQH.uiDxEDBHEHIAEMH.8jCnEmBBGIkBHINeDYLVHVKRBVCREXINCHDjBIDKRAOUYBQFIB.m0C7DJNBQEGEIEF.uhDnEFBHIJMDQECCFGFILKF.g_CtDJBDDJFLDJAPGLGCGSDKCEKCACJMAGIKGBMMCEDAL.wvClCFFNEDIUC.yxC9BGPPKPALANAEMaA.2_C5CFFDMDIHGLKNGEEMFGDIDIJIF.6zCXGfWLQWWMSASHOFWDiBNmBLOJKJELgBLGJRBENSLMVMAAHODFDWHBFNBDGRCTEPMJMLQZKPFLFCPPFJCVCRQTEDFZAIQOGFWJQlBSPAdUFJHBDIAIPKWGOABGdAHMREHKcEKGgBH.ouCcPTNDTEfARDDNSRMIkBIAJJEHLRHUZDFSXALLFHGKQTHDGCINMCUNFCXAbLDHGGSDUHAFOIOCOKgBEISOQFYBYAUO.uwCWBPJCBNIJFBHMFaEQGICLMB.kiC1DVAPSZQHMPQJOPcPSFQHQROJQPMTWBKMBgBDSRONMHSVWAQNMPOJHPMHIACNIJOBKNDX.2pCkBWRXBFNARRNBTHdBGVHHMNCJGXHHKNAPCBaJGJQBSCSMOOFQEEQIEYEOQKMIISKOOKQIAKJCHMFSFBHNAEJNHLROR.gvCoFCLALFRHUHJGPFHXMFOGKLIFHJCNLDGIQMGMIGJQGEKOABQQJCJ.4yB8DRDHQDcIgBOJKNKVDT.hmBqGRBDCGGAIMCEA.wtCuGHHFLFFLOEGEGCMMADLQS.iqC6FZRKOOMMOKUEPNL.msCuHMFMAAHJJLFAKAK.uuC0HGXPGAFGLJFAOFCDMMBAILQSB.-rCmIDRJKJQSB.6rCyLMFGGCFBHGNDPLHDPEPMBICaJBLGDBJPKHMDHNMRDJGCIGEFGBHJMDIAUIHCgBGS._oBsLDDPALBAKCCQAKB.hwBmLFDLEJGCGIAEAOBKDEF.rtBuMSDCEQAMFEAEFMABFKAKHHHJEHAHABDHADEFBHNFEAENEHBNCHDLGCIUDOBIGJIAILCEG.-kC2LPJPGBSKIWGMAEHHH.lhD-LDDDEAEDICCCEAEACCBIBEBCBGHHF.xhD8MFADEBCCCGBGB._hDoNABJAAC.xiDqNBAFADEACGCCA.xjD4NDBFECACCEA.5xBoOIHUCGDSLMJGAMDBFQAOHBDNDLANCdBOKHGLAHGDMLAREFEZEHEIETCNJHADFHBJCMGEIIEKEQCECSBQA.twB8OFBDMHGEMGAIR.4rCoOJPJQBQMSQQKFDL.zwB0QVDBIKCOB.jwB0QDNDCCKJIAC.k0CqVEFLLHGJDFLLGAKKMMDIK.0VqWNJCBABTHJCDIIACACGQA.6OqWKFQAQABDMCBFdBAEXE.2J8XFPCFDJPIJCbKEKWBWC.4F4ZMNBZJAHFHGAYDMKB.k4CmXHPEJJNZHjBBbVNGAQjBDVJXAUPNfLJJIESLGHOUGKMUMOMoBGWDUkBOJeUKIOYDYIMWEKbAPRT.gGsaHPHEFOEGOI.-5C0bODOIEVbFRTfOJVVADUKOWCGcGQWV.5nBidQBSAJHHAXIFGIG.zmB2eJAZGRKGCaFWH.ltCqeJBhBIFIPGDGVEFKAGWDMDSBIHKHUH.hjB2fNROGMDFFSFIGUHFNOECJINJPHBNEEQDEXRLAOKTETAnBABGMIHEQMUgBOMQGKADF.9yC4hBUCHVSPHALIHKJGBKAG.45C2fWhBdGLbSVANPMLNDQCUBWEOCcLSCcSKHIKEENITBR.nE2gBjBLbCQWJUcQOISCULJNEN.-H4iBLPVMBIeG.z_C2jBTHJGDKSGMEMBKF.7B0kBVTUCWADPRRUBUZOBMXGHYDBLLFIJRJZAhBFJELJRCNFLEeUSEfEFIWGLKEOeBEMNMXEFGIIFGLJAULKIUQQQA.vnDulBLBLCNGUEQB.xxB8mBHLHCFGCCIGIA.lzBmnBXJNADGQIaA.prD8nBMDMCQFUBBBNDPEHERBDC.n1BipBEJKEMFWFYFAJQCOHRFdGLITJbJHKZBQKEQGS.hJypBDNWNZN5BNRDZC3BIUIrBKkBEAGpBEMOgBCeNeMaFgBK.tvB-pBVADKIKSEQFAHBD.vwDkrByBP0BTBLOFFQ2BDoBRTJfBBRHDRAPGZGDKTCXBJGEIXDKJLHghHAZJZCSJMPKFCHFFjBE3BNRBfPbLHHbOzBPJIRJbEFNXTCHWDBbTBHPIHhBLHVdDFVbRHOHeLsBKcSMAIgBGiBYkBUkBQQeXBLRzBVPazBHxBfQNrBDdBAOdEZJ7BChCF_BlBtCvBgBBKLUDMKWBcVCRPTBXHfdbHNZXbVLLbLLALKbNBHHCHHFFANJDDDHFLDJDAJBBIBMJQXGLAXHJRDPHRBBKEQJUQENQJEBBFBBEDAFEGIEEBCGMBELCHEbFPHTFKKDIQMLKPFXNLLTBJJMLQDAJQDWOSHOACLbDJLRJJNUJITMROPAPLDELMFDPDPLBNTPbRXbRbPVBLJHGLHbJTDHVJAFOGIbGJBZRPRDNOVUZSLMPIlBBhBPNXLPRXRHMGOPMPCHMJURIRAEQRABVJdFPAPOAIRERKJMDKJGBMLILANBJCFCLIFGRAFNBRQXQBKLMBSHKCODKHGDKJMJKDLDKEOGSBQGOHMCWHKFYDaHQNJVNLCLEGaDSPYEGLENQFKBKDKHMRACHFLJEBBFCHCBHNAXDAPJJbNXXNLTNAHJFRFJBFPEZCPHRAhBLBHPGFRFHLHFRSJcHUFKJSFaDMRcHmBFaAYDUbLNCZYIIFGVSPEFQNOlBDfAbBlBGVEVCHaJCPBTJXGTQTGLSPaJBNGFHLCEJBDGNIRKDEHOHAHBHCFGFEFCDBOGKGCGFALDLEHECAFQEQAMBOOOMOOGGCBBHBDCPINMFODMBKLEFIDADHLBFHFHNJCDFBJCLBDJALFBJDDLAHFAHJFLCLFJANFDJAFTHfJRNJBFCJHNDPBFADFFABFJAFBNAFMCMDGDOFIECBICEAIBKHGAIJGLSFQNOHCNUBOCMLWJIJEFMAEFKFEFQNQJOJAEKAIEIBCFHDPDJFDFIJINeBBIVMTQfIJGLSVDBANYREDGTDDCTIXIDKHMXGRKJcRKLMLGFKFEFAHLFIDIDEHIJKAUGUCSGKCIEKAIAIEMCIGIAAFBJALDFDVJVLZRdRVVZTRdRTPVXDJDFNHFHFBDNFHDLHHJXCLMFCFFLCFBJGLKTGDEJBTEPAfEJFNHNLLTHVJVVHBNPHDBNKPEJAFEABTBHEDBHJHPFXLHFCHEBBJDPBPFJNJDBHJFJJNXVNLNHVHJBBDLCJDVELBHAVHPBLHJAHGFCJIABDECMHOGEAOLUJQPaNQHODUFOFeAYBMHIJQLYDOPSBQBMESGSCKGSEIMMGKCOAMFGFMDMAEGIFUDOJMCEBGFQPUTUNSLUAGEGGQEODEGWEQHMJEDKDCAGTHHCHFPCJMHONONARAPDPDfLLFRFRGHANELAXDNFTHDCFATIRQRKLOFCNIJKDIBOJMHIDCFEBKBEFCLKHADGAEFEBEBQCIHQJGIEKOEKBMGKESDUBKCKDKLICIAKIGGKAGGOMOGCGMAKIOMGOUKISCQOKGQQDaIQCMMMUKQIOUGOOAMJUCUDIAUKWEMIUGiBEgBCKDUIUAIDOAWKODAJQICDJJAJGDBRLJCJMAEJIDYFICQDaHKRSDcHWJKEKKFQGIQKMCcDGHIAGDUBGFaAUFSFKBQGIGSCODGJEIQFQAKEGGBCGKEOCGIQKOBQEIFKIILBRENLdBPKVCDHNDTMVALUNKKQLKWSeCIOmBBYMYGiBAiBNcHYESBYKCKDMLILCFGZSXIPKOEQQJIcIAGRDPBLFTBPFALKFUCDHVDZJLEEITGCEUIFEfEAITBFLPNAFJDFCDXLHFNGLCHSFDDXBHFPJHICENCJAXDOLJBLAJKDDGLKJHDKJKFAJREGJLBIRNAPIHQDOHKJKAGDCAELIBICOCGBEDCFGJERGLIRGPOECJIAILCFHFGAIECPCPFCJBFGJSJKPWPQAGFFDSFOFSJCDDHLKPCHLOHBJJBJPHBAGEMEEHKFKHEFILEJINCPIRONKFUJCPIJDLHHBRLlBGdFBLALRNZDBFLLHPILLHDNNDNNZATALHHHJCFIFKTEHFJEJBEQBMJCDGCOIIAIEMAIDGAIAOHIcOYBcAWDQCgBBKMEoBTWPKdIBOaEiBFFYSJuBQGQSEQEKGSecIQAEEQAEDOKDIBMHKAUEGEGSCIEQGBJDFCFKBDHFCPNGJAHUDAHWEKGWHKFOGgBIYIUDCFUAEKcGDQAQKMSIQPQAEQCMFBNGBMaGaCUDWCWKTKjBBjBFfFLMTGEUHSIMSMuBWOEBIbKhBFTNELfPnBRNbONUJRVVFHhBJRXCLPXAFSPWPeLMnBXZDbKHWFuBSM2BSmBUmBcwBmBgBQ4BYsBKgBBeQmBAkBE-BNZFWLUGiBL2BDsCXQHANVJfF5CQNDgBNCdaFQDCILKOGwBLQGLOuBUSBUFKOPMKMNM4BHKJXBALOFgBEEMqBKmCSQBTLYBOGmBCeIWLYMVMMI6BHcFoCVOKTKBGXCIILQAGkBSOSOE2BDELTPOFGNDbWLJNlBbWBIGWGGKSKLKIOVCDKQUZQkBODOKCKLHTWBJOiBIqBAkBLRSBUkBGwBBqBCPMYMWAoBK0BEGE2BCQDsBKmBAEKUIwBIiBFbFuBBEJUE6BAsBJQHDJVFzBJPFYDeDSEKNKGgBEgCDEJ0CBCOqBBgBAgBLKLLHYPgBHUUgBHiBGmBHOGiBBPScI0FLSL0BPwCEoBBQHBPYFcEkBCkBDmBCkBRYGPOKI-BFqBC6BJ.2e6ZKNKBGDPBDPDHFDAJGNSDOJeDeGCEDOEWPGGONAESUFQINMFKPDBPFOBEGIDIXGHSLGAGUBAOSEQBESDOTBPEXHRDJLRDTTSRBNWX.37BmrBNFZGPBbISGOIUDMDGD.vwD2sBghHNVADG.vwD2sBCCSAcFBDTDZB.x4BurBATaQYNFNUNUOOSCWcBeBaJCJPLOJBJlBNbBVGFJRRFHXNbBPHBLVDZPTVHPBXeBITKNcEmBHUHOJYFWHgBBWBBPGTOVeTQGKWJeNMgBIWOMOBONSXOYWJSFeOGiBFUBSESFYLGHkBAARGXSDOLeMUWMIQRaXWXHNaJSLgBFOFIPODIFCXNFNHhBFXRhBBrBEdATBPNZHdbVRQEgBaqBQeCSJRLGVGPaJiBEUWANOHXLtBLRHXPNCBSkBQfAVDCFTJVFTFLNBBALGJIABGGDBFLBJAPDHALBPFeEGDbFNAAEFFGBDNNPBGDAFGEJEDAHFHJPBCGMJIDQBHELNCOFARGBCFETNPTFNLJAJHBFVNLJHLDNENGPKNAJIVANAHFLFBJCBIHGJQJQDIEODKPQHETJDCJKLEVBRCPBHBEFAHEDDBHCHDNANMRBNELBRDRPTHJJFHANCJEFHRDNBbBJEJGJEPONELIJWDIJSGOCQEMEMIGMAQEGOGWEQAMAGDAJLJDNEBDJDNFEDAABEBADDJCBBHCBDJDDBBDFGDCEGDCAEEGACBCAKAKAGCCCGAGBEAECKBCBGDGDIBGFBBBDCHDFBHBJCDAJBBBHAFDDCFCDGJIHKHGHADIACAGDKCIEMEGGMABBMBIDIFGDMBOOICAIEQMKMACEQBQKIGIIIAGFDFBFJBGHALJJIPIAGQHGAQYIBIIIGNOBOJAFSBWCKHQBMGAEYCYAPFGJQAQJCPKAIDOHMNAJIAMJIFYDCEQAUDIDODWPCHIAELMhBKDCNPPGFkBBATQMYFiBNKJDLYGmBJeAePaVOFSAIHGXELHhBJLbbNXNPFBFNClBFdBNFHDZTZBTRJDLVAdHPHVFVPRTBNCLDTDJNJVjBRPNHHTNLHLVLPEJBRKNBLMBJaRDNOHBJRZdJnBDVCELDPEJLFVDRIHFCTOFKIGLRFPLBTFJRAPLFNUNUDHRXLLXRHHHGVMLHCRAHDRHDRHBXIVOXKHOGMJMBiBIUWQdGSQGiBYHKqBNGFZLEGcGmBKMFUBWICMgBOgBKeFeGQBYMaEmBGqBGsBBgBDeTKBIlBUjBWPOHQCGPaTkBRoBHKHONOPIIIJUGOQMKODKHJLKEEBSGEEMIOBIMEMIBGICBKGGKCIMIKHGEMDSEEDSHKFGDMEEDCDGJGJBDFHFDABDKLFBBBJBDMBDFCDIHCFCHAADDCJEDGCCAGFEHEFCBGFECFDDDEHCBEAGCIDCEEHGHIDGJIJICEEDCCDGFCBFLCFCJEJAFEJELAJEJIXWJGPGLBPFJBNENERKPCVKRIDGLCTGHIVMJMDKGCBGEGAGFKBIFKRUTOJORIBECMJGLKDOLALMHKBGJOHQCIPIFBLGBHCJCNIHONEFCAEHCAELGFGFMJGTGHGJAJKAIJIHADJHBAFMNMNKJEAQBKJGNKBDDGNELMCCIBIIAKNOLGHMHMHQHSDKLMJCBGLCFETCDEBMTUPcAEJGNSDQJKEQASFQISEkBDcFQFKCEeHKRGGDQFQDAlBUNIjBILSEMZKDQXOAKLIRGDSZQLSRCfAXGpBUREjBIbBlBKXIVDENLBVDRFVDDKKUWGFGZLNLbNOJRPVHTFFHdJFJXHNARDTHRFhBFBEWISGWMYCKIcMEEQICOMMXFFELHLKFFHKTHLABMEGLIZDRKLEBMNIIMQKGKQCOBQIQAOGDIJEOILAVDFFNGdDbGHIZMcIsBKQABJqBAPMXINKTIbIMKkBAYKGKUIUCmBKSBeMeFQHIEiBBBDgBDUCqBFmBBQBaEeFWDmBDgBJUBSIYGeBeIgBGOHOEGKOBgBRcOCPYEIGYBgBHuBHcDUCaJbJkBD2BCSEULWKTIMIYASCQDULWCiBJgBEeADMSEgBHARMQQAKUVMXICWYOaBUJcVRJ.rnC2tBJHuBGaJYKSHQRKINUSCUBWHMTGNiBJkBJBHfBMHFFjBCjBGVBlBF7BDZBLKZGRBXQMCgBCcAaElBErBBbAJIuBIfAhBGQOOI2BM.phC8tBRLdOGCaA.1vB2tBAFTCVAVDFCVKCIICuBB.j2B4tBQNSQ0BKiBVDLoBGUIsBLcHCJmBGUNwBHSHSRjBJuBLgBFeReAFNhBXXIfUZBBLULcJIDMTFNZExBQcPWLCH1BIpBMXKGGdKbKAF5BDRIOOmBAoBEFGIKYUDIHIdKpBGOEVORAPIJFjBDnCGrBGfCPIUIbAFUQSUI0BG.3-BkuBYDkBEGFTJgBHDRhBHRCNGxBQAGqBBVO.45C4tBdApBCBCSIaCcH.n6BwtBVPVCLQAKKKUEqBAmBDdR.prC0sBzBJJItBMGGQQSOTMkCCcDyBAUFWHZFvBNZN.m-C-uBVHfClBIGGkBD.v6B8uBLHbCXEKKcESF.26CovBPPpCAfDnBOKMaE2BA.x9B-vBQHALJNfBVEAKfABOWAeGcA.zjC0vBIHSEUAEJLJjCBxBJdADGqBK5CDbEcUSG4BHkBLiBAbSSIUB.-jBmsBLB_BEFIjBGBKUEBMoBQREwBQFKuBKiCOiCCiBIoBCOHNFnCJ7BH9BTdTfRER.l7BmwBWFoBASFFHYFMDcAcBgBEoBCiBBUHGHNDbFZE5BDnBAhBCzBGHMBKTIpBCVIII.zoCwwBBNPHRAlBHfDbEiBQqBMeA.z6BuwBJAlBCDEoBAOD.7kCywBlBFbGQIcCcD.uP2wBrBJjBGOELIqBEIH.xkCkxBXDfAAEUGKB.77B6wBdFPGJIAIaBKAYH.x-B-wBIHfCfGtBCUGXEBIoBB2BH.2hC-wBxDHmBaQCOA0BL.uL6xBgCNxBHJPRDJPXApBMSGdGnBSPQ4BGKFcAIGeC.8PoyBoBFdL5BB5BEDEbCVI-BGcDUG.-fqyBZBRBBBXDVEMItBAoBEeAEFMGSCeD.u-BqxBpBB3BEhBIPOZE0BOqBGoBLuBR.r2B6xBYHbFjBNjBBpBCVKCGQGlBAVGLKOIOGUCHEuBCaLiBDgBD.5qB-zB2BBqBBkBFADvBJxBDRDsBAtBLhBFhBPnBDND7BBcBNDQJRFfFJHbFEDiBAAD1BLzBG5BDdClBCBKkBEJOOC0BJZOhBEQIkBEGGbIHM2BBQBgBItBClCBjBIPIXGDGeEYAmBEeIYBWFQMaCkBC8BCMB6BCqBA.9Qm0B-DPlBHrCArDBKDmCC-BFmBGQHVJ0BGgDI8BDMHxCNJF_BBuBBXNPLAXYLdBhBFmBJERVAaRrBBYHHFbDbAaNAHnBIJFcDaLGPhBDPIXKGLXL2BAcB1BP1BP7BHVATHbTrBNLBbDbDRNANJLfPIPJPJTbBdSnBARKNUhBYJODSbSIONIUYeGIIEQVFLDRBXGBOIKUAoBDhBMRGTBPGWSLIPOXUZIAI1BMpBC1BBvBAXGhBM0BGoBCzCEtBICIsCKqCKII1BGSIkCOeCHKuBE-BE-BAWF0BKwBFcBqBFvBKCIkCMmCAaGmCC';   /* land outlines: Natural Earth 1:110m (public domain) via world-atlas@2.0.2; 0.1° steps, delta-coded */
const GEO={};   /* decoded once per page: coastlines, the land mask and the dot grid */
function geoData(){
  if(GEO.coast)return GEO;
  const rad=Math.PI/180,A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_',T=new Uint8Array(128);
  for(let i=0;i<64;i++)T[A.charCodeAt(i)]=i;
  const rings=GEO_LAND.split('.').map(s=>{let i=0,x=0,y=0;const r=[];
    const rd=()=>{let v=0,sh=0,c;do{c=T[s.charCodeAt(i++)];v|=(c&31)<<sh;sh+=5}while(c&32);return v&1?-((v+1)>>1):v>>1};
    while(i<s.length){x+=rd();y+=rd();r.push(x/10,y/10)}return r});
  const V=(lo,la)=>[Math.cos(la*rad)*Math.sin(lo*rad),Math.sin(la*rad),Math.cos(la*rad)*Math.cos(lo*rad)];
  /* coastlines as one flat list of unit vectors; b[k]=1 where a new line starts */
  const p=[],b=[];
  for(const r of rings){const n=r.length/2;let on=false;
    for(let k=1;k<=n;k++){const i=2*(k-1),j=2*(k%n),a0=r[i],a1=r[i+1],c0=r[j],c1=r[j+1];
      if(Math.abs(a0)>179.95&&Math.abs(c0)>179.95){on=false;continue}   /* the map is cut along 180° (Wrangel Island): not a coast */
      if(!on){p.push(...V(a0,a1));b.push(1);on=true}p.push(...V(c0,c1));b.push(0)}}
  GEO.coast={p:new Float32Array(p),b:new Uint8Array(b)};
  /* land mask (equirectangular, 0.25°): rings unwrapped across 180°, Antarctica closed round the pole, the Caspian left as water */
  const mw=1440,mh=720,mc=document.createElement('canvas');mc.width=mw;mc.height=mh;const mx=mc.getContext('2d');
  mx.beginPath();
  for(const r of rings){const n=r.length/2,L=[r[0]];let sl=r[1];
    for(let k=1;k<n;k++){let lo=r[2*k];const p=L[k-1];while(lo-p>180)lo-=360;while(lo-p<-180)lo+=360;L.push(lo);sl+=r[2*k+1]}
    let d=r[0]-L[n-1];while(d>180)d-=360;while(d<-180)d+=360;const sw=L[n-1]+d-L[0],pole=sl<0?-90:90;
    for(const o of[-360,0,360]){const X=lo=>(lo+o+180)/360*mw,Y=la=>(90-la)/180*mh;
      mx.moveTo(X(L[0]),Y(r[1]));for(let k=1;k<n;k++)mx.lineTo(X(L[k]),Y(r[2*k+1]));
      if(Math.abs(sw)>180){mx.lineTo(X(L[0]+sw),Y(r[1]));mx.lineTo(X(L[0]+sw),Y(pole));mx.lineTo(X(L[0]),Y(pole))}
      mx.closePath()}}
  mx.fillStyle='#fff';mx.fill('evenodd');
  const im=mx.getImageData(0,0,mw,mh).data,mask=new Uint8Array(mw*mh);for(let i=0;i<mask.length;i++)mask[i]=im[4*i+3]>127?1:0;
  GEO.land=(lo,la)=>mask[Math.min(mh-1,Math.max(0,Math.floor((90-la)/180*mh)))*mw+((Math.floor((lo+180)/360*mw)%mw+mw)%mw)];
  GEO.dc={};
  return GEO}
function geoDots(n){   /* an even grid of dots over the land (Fibonacci sphere), as unit vectors */
  const G=geoData();if(G.dc[n])return G.dc[n];
  const o=[],ga=Math.PI*(3-Math.sqrt(5)),dg=180/Math.PI;
  for(let i=0;i<n;i++){const y=1-2*(i+.5)/n,r=Math.sqrt(1-y*y),t=ga*i,x=Math.cos(t)*r,z=Math.sin(t)*r;
    if(G.land(Math.atan2(x,z)*dg,Math.asin(y)*dg))o.push(x,y,z)}
  return G.dc[n]=new Float32Array(o)}
/* 16.12.2026 the home "Orbita" shows the planet alone (no .glb, chips, panel, Butun sayyora or +/−): there a tap on a place opens Imtihon xonasi at it */
/* 23.12.2026 Muzobod, the frozen town (3 MAIN PLATFORMS' page on the Multi-Level site): one more place in the snowy north, on the home's planet
   alone (home.js homeHTML adds it; Imtihon xonasi keeps its two). No count, no km, nothing sent. A press opens its card (look: next/theme.css
   «Muzobod»). muzDoor = their door.js (24.12: a plain first line for a new visitor instead of its joke): the town's own notes on this phone, as all our sites share one web address. */
let MUZ_ON=true;   /* the switch: false = the home exactly as before (two places, no button, the greeting row's own presses) */
const MUZ_URL='https://toxirovteacher.github.io/edunest-multilevel/muzobod/';
const MUZ=()=>({k:'muz',l:'Muzobod',e:'❄️',c:'#9DD8FF',ts:[],d:0,n:0,open:false,game:true,at:innerWidth>700?[29,62]:[34,68]});   /* where nothing lies on it: Finland on wide screens, Kola on phones */
const muzDoor=()=>{let d={};try{d=JSON.parse(localStorage.getItem('muzobod-1')||'{}')||{}}catch(e){}
  const w=d.wake||{},n=['square','telegraph','library','news','teahouse','ship','radio'].filter(k=>w[k]).length,t=new Date(),day=Math.floor((t-t.getTimezoneOffset()*6e4)/864e5);
  return{n,line:!n?'Muzlagan shahar. Inglizcha yozib, odamlarni uyg‘oting.':n<7?n+' / 7 joy uyg‘oq':d.day&&day>d.day?'Bugun yana bir kishi muzlab qoldi':'Butun shahar uyg‘oq'}};
function muzOpen(){const was=document.activeElement;sfx('open');
  modal(`<img class="mz-p" src="${MUZ_URL}card.jpg" width="720" height="405" alt=""><h3 id="mzH">Muzobod</h3><p class="mz-l">${muzDoor().line}</p>
    <a class="btn red block mz-go" href="${MUZ_URL}?from=ielts">O‘ynash <i aria-hidden="true">→</i></a><button class="mz-x" type="button" aria-label="Yopish">×</button>`,[],()=>{if(was&&was.isConnected)was.focus({preventScroll:true})});
  const bg=$('.modal-bg'),d=bg.querySelector('.modal');bg.classList.add('mz');d.setAttribute('aria-labelledby','mzH');
  bg.querySelector('.mz-p').onerror=e=>{e.target.style.visibility='hidden'};bg.querySelector('.mz-x').onclick=closeModals;
  d.tabIndex=-1;d.focus();   /* the card itself: on the button the browser draws the keyboard's frame after a finger too */
  bg.style.pointerEvents='none';setTimeout(()=>{bg.style.pointerEvents='';if(!d.contains(document.activeElement))d.focus()},400)}   /* the click a phone sends after the finger would close it at once */
addEventListener('pageshow',e=>{const l=e.persisted&&$('.mz-l');if(l)l.textContent=muzDoor().line});   /* back from the town with the phone's Back button */
/* 24.12.2026 the fuller planet (IELTS design; the teacher of the sketch: «Yes, I like it»), on the home alone. The student's own work lights it: every test has its own town, for good; a dark one waits as a small cold
   point, a finished one is lit (Listening violet, Reading teal) and the land round it takes that colour; the next one of each skill waits with a quiet ring; a press on a light says its test for two seconds.
   Two more places, «Bugungi savol» and «Qadam-baqadam»: each stands in the first of its spots where the opening view has room for its badge and its name (rooms() in globeInit), else it is not drawn. On a computer the menu stands at both sides of the planet (tablets, and 1600 px and more: ON it) and the planet turns towards the right one: «Qadam-baqadam» starts there in Arabia, so that it meets the menu's rows late.
   26.12.2026 (the teacher of «Dars»: «why these are not in the globe?») «Parafraz» and «Bir xilmi?» (far): Dars's two other exercises, on the planet's other side, so the opening view stays as it is; they come as the planet turns, by itself or
   under a finger, on every screen, and go out of sight under whatever lies over the planet. Every place stands on land, never on water.
   No server call: the lights are P.res. A new test in data.js needs a town here (id, longitude, latitude); without one it has no light. Check: server/test/pages-next/sayyora.mjs */
let FULL_ON=true;   /* the switch: false = the planet exactly as before: three places, no lights, one unseen button */
const TOWN={};`l1 67 39.7 l2 72.9 19.1 l3 36.8 -1.3 l5 29 41 l6 55.3 25.2 l7 77.2 28.6 l8 31.2 30 l9 71.4 51.2 l10 38.7 9 lp1 79.9 6.9 lp2 37.6 55.8 lp3 28 -26.2 lp4 51.4 35.7 lp5 88.4 22.6 lp6 32.5 15.6 lp7 12.5 41.9 lp8 100.5 13.8 lp9 82.9 55 lp10 47.5 -18.9 lp11 3.4 6.5 lp12 116.4 39.9 lp13 139.7 35.7 lp14 151.2 -33.9 lp15 -74 40.7 lp16 -46.6 -23.5 lp17 -99.1 19.4 lp18 -118.2 34.1 lp19 -77 -12 lp20 115.9 -32 lp21 121 14.6 lp22 106.8 -6.2 lp23 -79.4 43.7 lp24 -74.1 4.7 lp25 -58.4 -34.6 lp26 -123.1 49.3 l27 145 -37.8 lp28 129.7 62 lp29 -17.4 14.7 lp30 -149.9 61.2 r1 46.7 24.7 r2 77.6 13 r3 15.3 -4.3 r4 30.5 50.5 r5 67 24.9 r6 44.4 33.3 r7 76.9 43.2 r8 45.3 2 r10 39.3 -6.8 rp1 28.3 -15.4 rp2 69.2 34.5 rp3 91.1 29.7 rp4 60.6 56.8 rp5 13.4 52.5 rp6 44.2 15.4 rp7 15 12.1 rp8 13.2 32.9 rp9 32.6 -25.9 rp10 13.2 -8.8 rp11 87.6 43.8 rp12 121.5 31.2 rp13 127 37.5 rp14 105.8 21 rp15 101.7 3.1 rp16 18.4 -33.9 rp17 -3.7 40.4 rp18 2.3 48.9 rp19 18 59.3 rp20 -87.6 41.9 rp21 -80.2 25.8 rp22 -95.4 29.8 rp23 -70.7 -33.4 rp24 -43.2 -22.9 rp25 -47.9 -15.8 rp26 -66.9 10.5 r27 -105 39.7 rp28 153 -27.5 rp29 174.8 -36.8 rp30 -21.9 64.1`.split(' ').forEach((x,i,a)=>{if(i%3===0)TOWN[x]=[+a[i+1],+a[i+2]]});
const MORE=()=>[{k:'bugun',l:'Bugungi savol',e:'🖼️',c:'#FFC861',href:'bugun/',need:6,spots:()=>[...(innerWidth<1024?[]:[[38,8]]),[20,16],[16,28],[38,8],[36,-4],[24,22],[30,28]]},
  {k:'qadam',l:'Qadam-baqadam',e:'🧭',c:'#6FE3A5',href:self.KARTA_SRC&&KARTA_SRC.qadam?KARTA_SRC.qadam+'?from=ielts':'',need:12,spots:()=>[...(innerWidth<1024?[]:[[44,24]]),[78,20],[79,21],[76,19],[46,-19],[68,60],[98,28]]},
  ...(kartaIs()?[{k:'juft',l:'Parafraz',e:'🔄',c:'#FF9FB8',href:'#/me/dars/juft',far:true,at:[-83,43]},{k:'teng',l:'Bir xilmi?',e:'⚖️',c:'#8DB8FF',href:'#/me/dars/teng',far:true,at:[159,56]}]:[])].filter(r=>r.href).map(r=>({...r,at:r.at||r.spots()[0],ts:[],d:0,n:0,open:false,game:true}));
/* the home's places: Imtihon xonasi's two, Muzobod, the two above */
const homeGreg=R=>[...R,...(MUZ_ON?[MUZ()]:[]),...(FULL_ON?MORE():[])];
const globeOpen=k=>{const m=FULL_ON&&MORE().find(r=>r.k===k);if(m){if(k==='qadam'&&S)qadamTap(S.uid);sfx('open');location.href=m.href;return}if(k==='muz')return muzOpen();ui.gsec=k;sfx('open');location.hash='#/me/xona/'+k};   /* Imtihon xonasi on that skill alone (xona.js) */
function globeInit(){
  const cv=$('#glbCv'),R=ui.greg||[];if(!cv||!R.length)return;
  const box=cv.parentNode,host=box.closest('.glb'),panel=$('#glbPanel'),back=$('#glbBack'),RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const chips=host?[...host.querySelectorAll('.glbchip')]:[];
  let closeRegion=()=>showRegion(-1);
  function showRegion(i){
    const region=R[i];
    ui.gsec=region?.k??null;
    chips.forEach((chip,index)=>{
      chip.classList.toggle('on',index===i);
      chip.setAttribute('aria-pressed',index===i);
    });
    if(!panel)return;
    panel.innerHTML=region?gpanelHTML(region):'';
    if(region){
      panel.querySelector('[data-gx]').onclick=()=>{sfx('tap');closeRegion();chips[i].focus()};
    }
  }
  const ctx=cv.getContext('2d');
  if(!ctx||typeof Path2D!=='function'){
    box.hidden=true;
    const reset=()=>showRegion(-1);
    chips.forEach((chip,i)=>chip.onclick=()=>{
      if(ui.gsec===R[i].k)reset();
      else showRegion(i);
    });
    showRegion(R.findIndex(r=>r.k===ui.gsec));
    return;
  }
  const rad=Math.PI/180,TAU=Math.PI*2;
  const TAN=.5,DH=3.15,DSEL=2.45,DMIN=2.05,DMAX=5,GR=1.25,HM=1.13,AUTO=.0001;
  /* quaternion helpers: the globe's turn is one quaternion, so it can spin in any direction without locking */
  const qm=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
  const qa=(x,y,z,g)=>{const s=Math.sin(g/2);return[Math.cos(g/2),x*s,y*s,z*s]};
  const qn=q=>{const l=Math.hypot(q[0],q[1],q[2],q[3])||1;return[q[0]/l,q[1]/l,q[2]/l,q[3]/l]};
  const qs=(a,b,t)=>{let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];if(d<0){b=b.map(v=>-v);d=-d}
    if(d>.9995)return qn(a.map((v,i)=>v+(b[i]-v)*t));const th=Math.acos(d),s=Math.sin(th),wa=Math.sin((1-t)*th)/s,wb=Math.sin(t*th)/s;return a.map((v,i)=>v*wa+b[i]*wb)};
  const qmat=q=>{const[w,x,y,z]=q;return[1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)]};
  const ease=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
  const G=geoData();
  /* the places stand on real land: Listening in Tashkent, Reading in Britain */
  const ANC=[[69.3,41.3],[-1.3,52.4]];
  const C=R.map((r,i)=>{const a=r.at||ANC[i%ANC.length],lo=a[0]*rad,la=a[1]*rad;return{lo,la,v:[Math.cos(la)*Math.sin(lo),Math.sin(la),Math.cos(la)*Math.cos(lo)]}});
  let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
  const STARS=Array.from({length:300},()=>{const z=rnd()*2-1,t=rnd()*TAU,r=Math.sqrt(1-z*z);return[r*Math.cos(t),z,r*Math.sin(t),rnd()*TAU,.6+rnd()*.9]});
  const NDOT=22000;   /* dots over the whole sphere; the land keeps about 29% of them */
  /* the towns of the finished tests, the land's dots by colour (0 nobody's, 1 Listening, 2 Reading: the nearest lit town within 10 degrees; worked out once), one ready-made picture of a light for each skill */
  const full=FULL_ON&&!host,done=full?doneSet(P&&P.res):new Set(),V3=(lo,la)=>[Math.cos(la*rad)*Math.sin(lo*rad),Math.sin(la*rad),Math.cos(la*rad)*Math.cos(lo*rad)];
  const TOWNS=full?R.flatMap(r=>r.ts.filter(x=>TOWN[x.id]).map(x=>({id:x.id,v:V3(...TOWN[x.id]),j:r.k==='reading'?1:0,c:r.c,on:done.has(x.id),t:r.l+' · '+NM(x.id).replace('December-January Prediction Test','Dec-Jan Test')}))):[];
  const LIT=TOWNS.filter(o=>o.on),NEXT=full?['listening','reading'].map(k=>{const x=newTest(k,doneNow(P&&P.res));return x&&TOWNS.find(o=>o.id===x.id)}).filter(Boolean):[],LAND={};   /* the ring = the new test the red button names (data.js newTest: 40 questions first) */
  if(full)cv.dataset.next=NEXT.map(o=>o.id).join(' ');
  const land=n=>{if(LAND[n])return LAND[n];const d=geoDots(n),o=[[],[],[]];for(let i=0;i<d.length;i+=3){let b=.9835,w=0;for(const l of LIT){const c=l.v[0]*d[i]+l.v[1]*d[i+1]+l.v[2]*d[i+2];if(c>b){b=c;w=l.j+1}}o[w].push(d[i],d[i+1],d[i+2])}return LAND[n]=o.map(a=>new Float32Array(a))};
  const LAMP=LIT.length?['#B98CFF','#35E0DC'].map(c=>{const s=document.createElement('canvas');s.width=s.height=96;const x=s.getContext('2d'),q=x.createRadialGradient(48,48,0,48,48,48);[[0,'#fff'],[.1,'#fff'],[.2,c],[.45,c+'66'],[1,c+'00']].forEach(a=>q.addColorStop(...a));x.fillStyle=q;x.fillRect(0,0,96,96);return s}):[];
  const homeQ=qm(qa(1,0,0,.38),qa(0,1,0,-55*rad));
  const S={q:homeQ,w:[0,0,0],sp:0,D:DH,Dt:DH,sel:-1,tw:null,drag:null,pinch:null,hover:false,vis:true,
    hit:[],time:0,pf:[],warm:20,lq:0,rel:0};
  const DPRQ=[2,1.5,1];
  let W=0,H=0,dpr=1,last=performance.now(),M=qmat(S.q);
  const size=()=>{const b=box.getBoundingClientRect(),w=Math.round(b.width),h=Math.round(b.height),d=Math.min(DPRQ[S.lq],devicePixelRatio||1);
    if(w===W&&h===H&&d===dpr)return;W=w;H=h;dpr=d;cv.width=Math.max(1,Math.round(W*dpr));cv.height=Math.max(1,Math.round(H*dpr));
    if(W&&H)draw(last)};   /* redraw at once: a resized canvas is blank until drawn */
  const ro=window.ResizeObserver?new ResizeObserver(size):null;if(ro)ro.observe(box);
  const io=window.IntersectionObserver?new IntersectionObserver(es=>{S.vis=es[es.length-1].isIntersecting;S.pf=[];S.warm=10}):null;if(io)io.observe(box);
  const rv=v=>[M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[3]*v[0]+M[4]*v[1]+M[5]*v[2],M[6]*v[0]+M[7]*v[1]+M[8]*v[2]];
  const pill=(x,y,w,h,r)=>{ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()};
  const BUF={};
  function draw(t){
    if(!W||!H)return;
    const cx=W/2,cy=H/2,F=Math.min(W,H)/2/TAN,D=S.D,Rs=F*GR/Math.sqrt(Math.max(.05,D*D-GR*GR)),zc=GR*GR/D,k0=F/DH;
    const zp=S.sel>=0?Math.max(0,Math.min(1,(DH-D)/(DH-DSEL))):0,lo=S.lq>=2,sc=Math.sqrt(Rs/(F*GR/Math.sqrt(DH*DH-GR*GR)));
    const m=M.map(v=>v*GR),pj=q=>{const k=F/Math.max(.2,D-q[2]);return[cx+q[0]*k,cy-q[1]*k,k]};
    const proj=(src,key)=>{let b=BUF[key];if(!b||b.length!==src.length)b=BUF[key]=new Float32Array(src.length);
      for(let i=0,n=src.length;i<n;i+=3){const x=src[i],y=src[i+1],z=src[i+2],X=m[0]*x+m[1]*y+m[2]*z,Y=m[3]*x+m[4]*y+m[5]*z,Z=m[6]*x+m[7]*y+m[8]*z,k=F/Math.max(.2,D-Z);
        b[i]=cx+X*k;b[i+1]=cy-Y*k;b[i+2]=Z}return b};
    const path=(L,b,front)=>{ctx.beginPath();let on=false;const f=L.b;
      for(let k=1,n=f.length;k<n;k++){if(f[k]){on=false;continue}const i=3*k-3,j=3*k,z=(b[i+2]+b[j+2])/2;
        if(front?z>zc:z<=zc){if(!on){ctx.moveTo(b[i],b[i+1]);on=true}ctx.lineTo(b[j],b[j+1])}else on=false}};
    const dots=(b,front,sz,col,a0,a1)=>{const nb=front?4:1,span=GR-zc,P=[];for(let q=0;q<nb;q++)P.push(new Path2D());
      for(let i=0,n=b.length;i<n;i+=3){const z=b[i+2];if(front?z<=zc:z>zc)continue;
        const q=front?Math.min(nb-1,((z-zc)/span*nb)|0):0,s=sz*(front?.55+.45*(q+.5)/nb:.8);P[q].rect(b[i]-s/2,b[i+1]-s/2,s,s)}
      ctx.fillStyle=col;for(let q=0;q<nb;q++){ctx.globalAlpha=a0+(a1-a0)*(q+.5)/nb;ctx.fill(P[q])}ctx.globalAlpha=1};
    const disc=r=>{ctx.beginPath();ctx.arc(cx,cy,r,0,TAU)};
    const glow=(r0,r1,st,ox,oy)=>{const g=ctx.createRadialGradient(cx+(ox||0),cy+(oy||0),r0,cx,cy,r1);st.forEach(s=>g.addColorStop(s[0],s[1]));ctx.fillStyle=g;disc(r1);ctx.fill()};
    const ORB=[[1.3,1.2,.4,1],[1.5,-.45,2.2,-1],[1.72,.18,4.1,1]];   /* [radius, tilt, phase, direction] of the light orbits (hologram) */
    const orbits=front=>{const fa=1-.75*zp;ctx.lineCap='round';
      for(const[r0,tl,a0,dr]of ORB){const ph=a0+(RM?0:S.time*.00003*dr),cp=Math.cos(ph),sp=Math.sin(ph),ct=Math.cos(tl),st=Math.sin(tl),r=r0*GR;
        const at=th=>{const x=Math.cos(th)*r,z0=Math.sin(th)*r,z1=z0*ct;return[x*cp+z1*sp,-z0*st,-x*sp+z1*cp]};
        ctx.strokeStyle='#BB9CFF';ctx.lineWidth=1;ctx.globalAlpha=fa*.26;ctx.beginPath();
        let p=at(0),ps=pj(p);
        for(let n=1;n<=96;n++){const q=at(n/96*TAU),s=pj(q);if((p[2]+q[2]<0)!==front){ctx.moveTo(ps[0],ps[1]);ctx.lineTo(s[0],s[1])}p=q;ps=s}
        ctx.stroke();
        if(!RM){const h=a0*3+S.time*.00055*dr;ctx.lineWidth=2;
          for(let n=0;n<18;n++){const q0=at(h-dr*n*.035),q1=at(h-dr*(n+1)*.035);if((q0[2]+q1[2]<0)===front)continue;const s0=pj(q0),s1=pj(q1);
            ctx.globalAlpha=fa*(1-n/18)*.9;ctx.strokeStyle=n<3?'#E6FFF8':'#BB9CFF';ctx.beginPath();ctx.moveTo(s0[0],s0[1]);ctx.lineTo(s1[0],s1[1]);ctx.stroke()}}}
      ctx.globalAlpha=1};
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
    /* stars far away: they turn with the globe, hidden behind it */
    ctx.fillStyle='#B9FFEA';
    for(const s of STARS){const q=rv(s);if(q[2]>-.25)continue;const k=F/-q[2],x=cx+q[0]*k,y=cy-q[1]*k;
      if(x<0||y<0||x>W||y>H||Math.hypot(x-cx,y-cy)<Rs*1.04)continue;ctx.globalAlpha=RM?.35:.12+.3*Math.abs(Math.sin(t/1700+s[3]));ctx.fillRect(x,y,s[4],s[4])}
    ctx.globalAlpha=1;
    /* the hologram: a glass globe, the land as a fine grid of light, glowing coasts, light orbits; the far side shows faintly through */
    glow(Rs*.9,Rs*1.4,[[0,'rgba(164,112,245,.22)'],[1,'rgba(164,112,245,0)']]);
    orbits(false);
    const bd=proj(geoDots(lo?Math.round(NDOT*.6):NDOT),'d'),bc=proj(G.coast.p,'c');
    dots(bd,false,1.1*sc,'#BB9CFF',.1,.1);
    path(G.coast,bc,false);ctx.strokeStyle='rgba(180,142,255,.16)';ctx.lineWidth=1;ctx.stroke();
    glow(0,Rs,[[0,'rgba(25,13,72,.98)'],[.75,'rgba(53,34,108,.96)'],[1,'rgba(99,69,164,.98)']]);
    glow(Rs*.7,Rs,[[0,'rgba(180,142,255,0)'],[1,'rgba(180,142,255,.3)']]);
    if(LIT.length){const nd=lo?Math.round(NDOT*.6):NDOT,L=land(nd);dots(proj(L[0],'l0'),true,1.5*sc,'#BB9CFF',.3,.8);
      for(const j of[1,2])if(L[j].length)dots(proj(L[j],'l'+j),true,2.3*sc*Math.max(1,Math.sqrt(Rs/190)),j===1?'#C79BFF':'#2FD9D6',.55,1)}
    else dots(bd,true,1.5*sc,'#BB9CFF',.3,.95);
    path(G.coast,bc,true);ctx.globalCompositeOperation='lighter';
    if(!lo){ctx.strokeStyle='rgba(180,142,255,.28)';ctx.lineWidth=3.2;ctx.stroke()}
    ctx.strokeStyle='rgba(236,219,255,.85)';ctx.lineWidth=1.1;ctx.stroke();ctx.globalCompositeOperation='source-over';
    ctx.strokeStyle='rgba(208,175,255,.55)';ctx.lineWidth=1.4;disc(Rs);ctx.stroke();
    if(full){const on=v=>{const u=rv(v),q=[u[0]*GR,u[1]*GR,u[2]*GR];return q[2]>zc+.04?[...pj(q),Math.min(1,(q[2]-zc)/(GR-zc)*2.2)]:null},dark=new Path2D(),m=Math.sqrt(sc);S.lit=[];
      for(const o of TOWNS){const s=on(o.v);if(!s)continue;if(o.on)S.lit.push([s[0],s[1],s[3],o]);else{dark.moveTo(s[0]+1.9*m,s[1]);dark.arc(s[0],s[1],1.9*m,0,TAU)}}
      ctx.globalAlpha=.85;ctx.fillStyle='#EFE6FF';ctx.fill(dark);
      for(const o of NEXT){const s=on(o.v);if(!s)continue;const u=RM?.4:(t/2600+o.j*.5)%1;ctx.fillStyle=ctx.strokeStyle=o.j?'#35E0DC':'#C79BFF';ctx.globalAlpha=1;ctx.beginPath();ctx.arc(s[0],s[1],2.8*m,0,TAU);ctx.fill();
        ctx.globalAlpha=(1-u)*.9;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(s[0],s[1],(4+9*u)*m,0,TAU);ctx.stroke()}
      ctx.globalCompositeOperation='lighter';
      for(const[x,y,a,o]of S.lit){const r=Math.max(15*m,Rs*.078)*(RM?1:1+.07*Math.sin(t/900+o.v[0]*9));ctx.globalAlpha=.35+.65*a;ctx.drawImage(LAMP[o.j],x-r,y-r,2*r,2*r)}
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1}
    orbits(true);
    /* the sections: a glass badge on a thin stem above its place, back to front */
    S.hit=[];const zt=GR/D;
    const pins=C.map((c,i)=>{const v=rv(c.v),b0=[v[0]*GR,v[1]*GR,v[2]*GR],q=[b0[0]*HM,b0[1]*HM,b0[2]*HM];return{i,fz:v[2],b:pj(b0),q,s:pj(q)}}).sort((a,b)=>a.q[2]-b.q[2]);
    for(const o of pins){const r=R[o.i],sel=o.i===S.sel,x=o.s[0],y=o.s[1];
      let al=Math.max(0,Math.min(1,(o.fz-zt+.1)/.28));if(S.sel>=0&&!sel)al*=1-.8*zp;if(sel)al=1;if(r.spots)al*=r.room||0;
      if(al<.03)continue;
      const pr=20*Math.min(1.25,Math.max(.8,o.s[2]/k0))*(sel?1.08:1),under=a=>S.men?Math.max(0,Math.min(1,r.far?(apart([a],S.on)+3)/8:(apart([a],S.cov)+14)/12)):1;   /* the planet turns its places under the menu's buttons and under the day's card (S.cov, 01.01.2027): a badge, or a name, goes out of sight there, never half of it */
      if((al*=under([x-pr,y-pr,2*pr,2*pr]))<.03)continue;
      ctx.globalAlpha=al*.85;ctx.strokeStyle=r.c;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(o.b[0],o.b[1]);ctx.lineTo(x,y);ctx.stroke();
      ctx.globalCompositeOperation='lighter';
      let g=ctx.createRadialGradient(o.b[0],o.b[1],0,o.b[0],o.b[1],7);g.addColorStop(0,r.c);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(o.b[0],o.b[1],7,0,TAU);ctx.fill();
      g=ctx.createRadialGradient(x,y,pr*.7,x,y,pr*2.1);g.addColorStop(0,r.c);g.addColorStop(1,'rgba(0,0,0,0)');ctx.globalAlpha=al*.4;ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,pr*2.1,0,TAU);ctx.fill();
      ctx.globalCompositeOperation='source-over';
      if((r.open||sel)&&!RM){const ph=(t/1500+o.i*.27)%1;ctx.strokeStyle=r.c;ctx.globalAlpha=al*(1-ph)*.8;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,pr+ph*14,0,TAU);ctx.stroke()}
      ctx.globalAlpha=al;ctx.fillStyle='rgba(7,13,30,.9)';ctx.beginPath();ctx.arc(x,y,pr,0,TAU);ctx.fill();ctx.lineWidth=sel?3:2;ctx.strokeStyle=r.c;ctx.stroke();
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.font=Math.round(pr*1.02)+'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';ctx.fillText(r.e,x,y+1);
      const sub=r.game?'':r.d+'/'+r.n;ctx.font='700 13px Inter,system-ui,sans-serif';const w1=ctx.measureText(r.l).width;ctx.font='600 12px Inter,system-ui,sans-serif';
      const w=w1+(sub?ctx.measureText(sub).width+26:20),dn=Math.min(y+pr+7,H-26),hi=y-pr-30,lx=Math.max(4,Math.min(W-4-w,x-w/2));   /* keep the whole label inside the frame */
      /* the name stands under its badge; where a button of the menu covers that place and the one over the badge is free, it moves there (r.hi: where it belongs, r.up: how far it has moved, out of sight halfway) */
      r.hi=!!S.men&&hi>2&&apart([[lx,dn,w,23]],S.men)<(r.hi?8:0)&&apart([[lx,hi,w,23]],S.on)>(r.hi?-2:3);if(RM)r.up=r.hi?1:0;
      const u=r.up||0,ly=u<.5?dn:hi,la=(sel?1:full?al:al*Math.max(0,Math.min(1,(o.fz-zt)/.25)))*under([lx,ly,w,23])*Math.abs(1-2*u);let nb=null;
      if(la>.05){if(la>.3)nb=[lx,ly,w,23];ctx.globalAlpha=la;ctx.fillStyle=full?'#0A0F22':'rgba(8,13,32,.86)';pill(lx,ly,w,23,11.5);ctx.fill();
        ctx.strokeStyle=r.c;ctx.lineWidth=1.5;ctx.stroke();ctx.textAlign='left';ctx.fillStyle='#fff';ctx.font='700 13px Inter,system-ui,sans-serif';ctx.fillText(r.l,lx+10,ly+12);
        ctx.fillStyle=full?(r.k==='reading'?'#5FE3E0':'#C9ABFF'):r.c;ctx.font='600 12px Inter,system-ui,sans-serif';ctx.fillText(sub,lx+16+w1,ly+12)}
      ctx.globalAlpha=1;
      if(al>.5)S.hit.push({i:o.i,x,y,r:pr,nb})}
    const tip=S.tip&&t<S.tip[1]&&S.lit.find(l=>l[3]===S.tip[0]);
    if(tip){const s=tip[3].t;ctx.font='700 13px Inter,system-ui,sans-serif';const w=ctx.measureText(s).width+20,lx=Math.max(4,Math.min(W-4-w,tip[0]-w/2)),ly=tip[1]-36;
      ctx.fillStyle='#0A0F22';pill(lx,ly,w,25,12.5);ctx.fill();ctx.strokeStyle=tip[3].c;ctx.lineWidth=1.5;ctx.stroke();ctx.fillStyle='#fff';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(s,lx+10,ly+13)}
  }
  /* where MORE's places stand: the badge and the name in the opening view, against the photo, the name, the red card or the day's plan, the menu and the other places. Looked at again twice a second (the plan comes
     a moment after the first draw, a phone's bars come and go); a place keeps its spot as long as that is free. The list of spots is asked for each time: a window made wider or narrower gets the spots of its new width */
  const MINE=R.filter(r=>r.spots),VIEW0=qmat(homeQ);
  const stand=(at,l)=>{const v=V3(...at),F=Math.min(W,H)/2/TAN,k0=F/DH,g=GR*HM,q=[0,3,6].map(i=>(VIEW0[i]*v[0]+VIEW0[i+1]*v[1]+VIEW0[i+2]*v[2])*g),k=F/Math.max(.2,DH-q[2]),x=W/2+q[0]*k,y=H/2-q[1]*k,pr=20*Math.min(1.25,Math.max(.8,k/k0));
    ctx.font='700 13px Inter,system-ui,sans-serif';let w=ctx.measureText(l.l).width+20;if(!l.game){ctx.font='600 12px Inter,system-ui,sans-serif';w+=ctx.measureText(l.d+'/'+l.n).width+6}
    return[[x-pr-2,y-pr-2,2*pr+4,2*pr+4],[Math.max(4,Math.min(W-4-w,x-w/2)),Math.min(y+pr+7,H-26),w,23]]};
  const apart=(A,B)=>Math.min(...A.flatMap(a=>B.map(b=>Math.max(b[0]-a[0]-a[2],a[0]-b[0]-b[2],b[1]-a[1]-a[3],a[1]-b[1]-b[3]))));
  function rooms(t){
    S.look=t;const c=cv.getBoundingClientRect(),st=box.closest('.ob-stage');if(!W||!H||!st)return;
    const see=q=>[...st.querySelectorAll(q)].map(e=>{let b=e;if(/^(H1|SMALL)$/.test(e.tagName)){b=document.createRange();b.selectNodeContents(e)}b=b.getBoundingClientRect();return[b.left-c.left,b.top-c.top,b.width,b.height]}).filter(b=>b[2]>2);
    S.men=see('.ob-i,.ob-sp');S.cov=[...S.men,...see('.ob-day,.as-next')];const on=[...S.men,...see('.as-hi .avi,.as-hi h1,.as-hi small,.ob-day,.as-next')];S.on=[...on];
    R.forEach((r,i)=>{if(!r.spots&&!r.far)on.push(...stand(r.at||ANC[i%ANC.length],r))});
    MINE.forEach(r=>{const free=at=>{const A=stand(at,r);return Math.min(apart(A,on),apart(A,[[-9e3,-9e3,9e3,2e4],[W,-9e3,9e3,2e4],[-9e3,-9e3,2e4,9e3]]))};
      if(!(r.ok&&free(r.at)>=r.need-2)){const at=r.spots().find(a=>free(a)>=r.need);r.ok=!!at;if(at&&at!==r.at){r.at=at;C[R.indexOf(r)]={lo:at[0]*rad,la:at[1]*rad,v:V3(...at)};r.room=0}}
      if(r.ok)on.push(...stand(r.at,r))});
  }
  /* left alone, the globe comes back upright (north up, tilted at most a little) */
  function upright(dt){
    const Q=qmat(S.q),n=[Q[1],Q[4],Q[7]];let a=Math.atan2(n[2],n[1]);a=Math.max(-.35,Math.min(.55,a));
    const nt=[0,Math.cos(a),Math.sin(a)],c=[n[1]*nt[2]-n[2]*nt[1],n[2]*nt[0]-n[0]*nt[2],n[0]*nt[1]-n[1]*nt[0]],l=Math.hypot(c[0],c[1],c[2]),d=n[0]*nt[0]+n[1]*nt[1]+n[2]*nt[2];
    const g=Math.atan2(l,d);if(g<1e-4)return;const ax=l>1e-6?[c[0]/l,c[1]/l,c[2]/l]:[1,0,0];
    S.q=qn(qm(qa(ax[0],ax[1],ax[2],g*(1-Math.exp(-dt/700))),S.q))}
  function frame(t){
    if(!cv.isConnected){if(ro)ro.disconnect();if(io)io.disconnect();return}
    requestAnimationFrame(frame);
    const raw=t-last,dt=Math.min(50,raw);last=t;if(!S.vis||!W)return;
    /* motion: a flight to a place, or the free spin (finger speed after a swipe), then the slow turn on the globe's own axis */
    if(S.tw){const k=Math.min(1,(t-S.tw.t0)/S.tw.d);S.q=qs(S.tw.q0,S.tw.q1,ease(k));if(k>=1)S.tw=null}
    else if(!S.drag){const wm=Math.hypot(S.w[0],S.w[1],S.w[2]),kk=1-Math.exp(-dt/(wm>AUTO*1.5?1100:500));
      S.w=S.w.map(v=>v*(1-kk));const m=wm*(1-kk);
      if(m>1e-8)S.q=qn(qm(qa(S.w[0]/m,S.w[1]/m,S.w[2]/m,m*dt),S.q));
      const ts=S.sel<0&&!RM&&!S.pinch?(S.hover?.3:1)*AUTO:0;S.sp+=(ts-S.sp)*(1-Math.exp(-dt/900));
      if(S.sp>1e-7)S.q=qn(qm(S.q,qa(0,1,0,S.sp*dt)));
      if(S.sel<0&&!S.pinch&&m<AUTO*3&&t-S.rel>1500)upright(dt)}
    const dD=S.Dt-S.D;S.D=Math.abs(dD)<1e-4||RM?S.Dt:S.D+dD*(1-Math.exp(-dt/240));
    M=qmat(S.q);
    if(!RM)S.time+=dt;
    if(MINE.length){if(!(t-S.look<500))rooms(t);MINE.forEach(r=>{const g=r.ok?1:0,o=r.room||0;r.room=RM?g:o+Math.max(-dt/300,Math.min(dt/300,g-o))})}
    if(!RM)R.forEach(r=>{const o=r.up||0;r.up=o+Math.max(-dt/320,Math.min(dt/320,(r.hi?1:0)-o))});
    const t0=performance.now();draw(t);const cost=performance.now()-t0;
    /* adaptive quality: when drawing is slow or frames come slower than ~25 fps, draw fewer pixels, then fewer dots and no glow
       (a steady 30 fps alone is not slow: phones in power saving mode cap the frame rate there) */
    if(raw<400){if(S.warm>0)S.warm--;else S.pf.push([raw,cost])}   /* a long gap = tab was hidden, not a slow frame */
    if(S.pf.length>=40){let a=0,c=0;S.pf.forEach(p=>{a+=p[0];c+=p[1]});a/=S.pf.length;c/=S.pf.length;S.pf=[];box.dataset.ms=c.toFixed(1);
      if((a>40||c>14)&&S.lq<2){S.lq++;S.warm=15;box.dataset.q='q'+S.lq;size()}}}
  const DIRF=(()=>{const l=Math.hypot(0,.2,1);return[0,.2/l,1/l]})();
  let scrollTimer;
  function mark(i){
    clearTimeout(scrollTimer);
    showRegion(i);
    box.classList.toggle('zoomed',i>=0);
  }
  closeRegion=unpick;
  /* fly to the place: it comes to the front, north up, and the globe zooms in */
  function pick(i,anim){
    if(i===S.sel&&anim){unpick();return}
    const q1=qn(qm(qa(1,0,0,C[i].la-Math.asin(DIRF[1])),qa(0,1,0,-C[i].lo)));
    S.sel=i;ui.gsec=R[i].k;S.w=[0,0,0];S.Dt=DSEL;
    if(!anim||RM){S.q=q1;S.tw=null;S.D=DSEL}else S.tw={t0:performance.now(),d:1100,q0:S.q.slice(),q1};
    mark(i);
    if(anim){sfx('open');scrollTimer=setTimeout(()=>{if(!panel.isConnected)return;const b=panel.getBoundingClientRect();
      if(b.top>innerHeight*.8)scrollTo({top:scrollY+b.top-innerHeight*.5,behavior:RM?'auto':'smooth'})},RM?0:750)}}
  function unpick(){S.sel=-1;S.tw=null;S.Dt=DH;S.w=[0,0,0];S.rel=performance.now();mark(-1)}
  function resetView(){
    unpick();
    S.sp=0;
    if(RM){S.q=homeQ;S.D=DH}
    else S.tw={t0:performance.now(),d:550,q0:S.q.slice(),q1:homeQ};
  }
  /* pointers: one finger/mouse turns the globe in any direction (it follows the finger), two fingers pinch-zoom, a tap opens a place */
  const pts=new Map(),clampD=v=>Math.max(DMIN,Math.min(DMAX,v));
  const begin=(x,y)=>{S.drag={sx:x,sy:y,x,y,t:performance.now(),moved:false,tap:true};S.w=[0,0,0]};
  cv.addEventListener('pointerdown',e=>{if(pts.size>=2||(e.pointerType==='mouse'&&e.button!==0))return;pts.set(e.pointerId,[e.clientX,e.clientY]);try{cv.setPointerCapture(e.pointerId)}catch(_){}
    if(pts.size===1)begin(e.clientX,e.clientY);
    else if(pts.size===2){S.tw=null;const[a,b]=[...pts.values()];S.pinch={d0:Math.hypot(a[0]-b[0],a[1]-b[1])||1,D0:S.Dt};if(S.drag)S.drag.tap=false;box.classList.add('used')}});
  cv.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,[e.clientX,e.clientY]);
    if(S.pinch&&pts.size>=2){const[a,b]=[...pts.values()];S.Dt=clampD(S.pinch.D0*S.pinch.d0/(Math.hypot(a[0]-b[0],a[1]-b[1])||1));return}
    const d=S.drag;if(!d)return;
    if(!d.moved&&Math.hypot(e.clientX-d.sx,e.clientY-d.sy)>7){d.moved=true;d.tap=false;S.tw=null;box.classList.add('used')}
    if(!d.moved)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y,l=Math.hypot(dx,dy),now=performance.now();if(l<.01)return;
    const F=Math.min(W,H)/2/TAN,g=l*S.D/(F*1.3),ax=dy/l,ay=dx/l;
    S.q=qn(qm(qa(ax,ay,0,g),S.q));
    const it=g/Math.max(8,now-d.t),wi=[ax*it,ay*it,0];S.w=S.w.map((v,i)=>v*.4+wi[i]*.6);
    const wm=Math.hypot(S.w[0],S.w[1],S.w[2]);if(wm>.012)S.w=S.w.map(v=>v*.012/wm);
    d.x=e.clientX;d.y=e.clientY;d.t=now});
  const end=e=>{const had=pts.delete(e.pointerId);if(!had)return;S.rel=performance.now();
    if(S.pinch){if(pts.size<2)S.pinch=null;if(pts.size===1){const[p]=[...pts.values()];begin(p[0],p[1]);S.drag.tap=false;S.drag.moved=true}else S.drag=null;return}
    const d=S.drag;S.drag=null;if(!d)return;
    if(d.moved){if(RM||performance.now()-d.t>90)S.w=[0,0,0];return}
    if(!d.tap||e.type!=='pointerup')return;
    box.classList.add('used');const b=cv.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;let best=null,bd=1e9;
    /* what is under the finger: a badge (14 px round it count too) or its name (6 px round it); between two the one the finger is nearer to, then the nearer badge */
    S.hit.forEach(h=>{const c=Math.hypot(h.x-x,h.y-y),n=h.nb,p=Math.max(0,c-h.r),l=n?Math.hypot(Math.max(n[0]-x,x-n[0]-n[2],0),Math.max(n[1]-y,y-n[1]-n[3],0)):99;
      if(p<14||l<6){const q=Math.min(p,l)+c/1e4;if(q<bd){bd=q;best=h}}});
    if(best){if(host)pick(best.i,true);else globeOpen(R[best.i].k)}else if(S.sel>=0)unpick();
    else if(full){let m=18;S.lit.forEach(l=>{const q=Math.hypot(l[0]-x,l[1]-y);if(q<m){m=q;S.tip=[l[3],performance.now()+2200]}})}};
  cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);cv.addEventListener('lostpointercapture',end);
  cv.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')S.hover=true});
  cv.addEventListener('pointerleave',()=>{S.hover=false});
  cv.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();S.Dt=clampD(S.Dt*Math.exp(e.deltaY*.002));box.classList.add('used')},{passive:false});
  function zoom(inward){
    S.Dt=clampD(S.Dt*(inward?.8:1.25));
    box.classList.add('used');
  }
  const turns={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};
  cv.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const turn=turns[e.key];
    if(turn){
      S.tw=null;S.w=[0,0,0];S.rel=performance.now();
      S.q=qn(qm(qa(turn[0],turn[1],0,12*rad),S.q));
      box.classList.add('used');
    }else if(e.key==='+'||e.key==='=')zoom(true);
    else if(e.key==='-')zoom(false);
    else if(e.key==='Home')resetView();
    else return;
    e.preventDefault();
  });
  box.querySelectorAll('[data-gz]').forEach(b=>b.onclick=()=>{sfx('tap');zoom(b.dataset.gz==='1')});
  chips.forEach((chip,i)=>chip.onclick=()=>pick(i,true));
  if(back)back.onclick=()=>{sfx('tap');resetView()};
  box.dataset.q='q0';
  size();
  const k0=R.findIndex(r=>r.k===ui.gsec);if(k0>=0&&host)pick(k0,false);
  setTimeout(()=>box.classList.add('hinted'),5000);   /* the hint fades by itself so it never covers a label for long */
  requestAnimationFrame(frame)}
/* The row of three broad ice blocks after a result (IELTS - DESIGN - CSS, 28.12.2026), in place of today's tiles (home.js asBandsHTML). Only the drawing: every number comes in, nothing is counted from the tables here.
   d = {k: 'reading' | 'listening' | 'speaking', has: the skills with a result (two or more: the switch), now: its band, goal: number or null, pick: true after «Boshqa»;
        Listening and Reading: raw, n: the latest test, next: the next half band or null, gap: the answers to it (navGap), types: [[name, right, all, tests, code]] (xona.js accGet, typName);
        Speaking: tag: the part of the last AI Speaking result (home.js AS_TAG) or none; its «Hozir» block alone}; no result: null -> ''. goals: the list the server takes */
const UQ_K={reading:'Reading',listening:'Listening',speaking:'Speaking'},uqE=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
/* the site's own names of the types, short enough for a block */
const uqName=s=>({'TRUE / FALSE / NOT GIVEN':'True, False, Not Given','YES / NO / NOT GIVEN':'Yes, No, Not Given','Multiple choice (one answer)':'Multiple choice','Multiple choice (two or more answers)':'Multiple choice, 2+'}[s]||s);
function uqTypes(d){const T=(d.types||[]).filter(t=>t[2]>=10),pc=t=>t[1]/t[2],lost=t=>(t[2]-t[1])/(t[3]||1);   /* fewer than 10 answers say too little (xona.js accLv) */
  const best=T.slice().sort((a,b)=>pc(b)-pc(a)||b[2]-a[2])[0],strong=best&&pc(best)>=.6?best:null;   /* under 60 % the site itself calls a type weak */
  return {strong,weak:T.filter(t=>t!==strong&&t[2]>t[1]).sort((a,b)=>lost(b)-lost(a))[0]||null}}
/* one goal control at a time, always in the same place under the blocks: the question (no goal yet, or it is reached), else the chooser */
function uqGoal(d,goals,ask){const v=ask&&d.next.toFixed(1);
  return ask?`<div class="uq-q"><p>${d.goal==null?`Maqsad ${v} bo‘lsinmi?`:`Maqsadga yetdingiz. Endi ${v} bo‘lsinmi?`}</p><button type="button" class="uq-o" data-uqb>Boshqa</button><button type="button" class="uq-y" data-uqha="${d.next}">Ha</button></div>`
    :`<label class="uq-q uq-g"><span>Maqsad</span><select id="asGoal"><option value=""${d.goal==null?' selected':''}>Tanlanmagan</option>${goals.map(g=>`<option value="${g}"${d.goal===g?' selected':''}>${g.toFixed(1)}</option>`).join('')}</select></label>`}
function qatorHTML(d,goals){if(!d||typeof d.now!=='number')return '';
  const sp=d.k==='speaking',{strong,weak}=uqTypes(d),up=!sp&&d.next!=null&&d.gap>0,ask=up&&!d.pick&&goals.includes(d.next)&&(d.goal==null||d.goal<=d.now),b=(c,h)=>`<li class="uq-b${c}"><div>${h}</div></li>`,K=Object.keys(UQ_K).filter(k=>d.has.includes(k));   /* a goal already higher is never made lower */
  return `<section class="uq" data-k="${d.k}" aria-labelledby="uqH">${K.length>1?`<h2 id="uqH" class="uq-v">Oxirgi natija</h2><div class="uq-k" role="group" aria-label="Qaysi qism">${K.map(k=>`<button type="button" data-uq="${k}" aria-pressed="${k===d.k}">${UQ_K[k]}</button>`).join('')}</div>`:`<h2 id="uqH">${UQ_K[d.k]}</h2>`}
  <ul class="uq-r">${b('',`<span>Hozir</span><b class="uq-n">${d.now.toFixed(1)}</b>`)}${strong?b('',`<span>Kuchli</span><b>${uqE(uqName(strong[0]))}</b>`):''}${up?b(' uq-up',`<span>Keyingi <strong>${d.next.toFixed(1)}</strong></span><b>yana\u00A0${d.gap}\u00A0ta javob</b>`):''}</ul>
  ${uqGoal(d,goals,ask)}
  ${sp?'':weak?`<a class="uq-go" href="#/me/turlar/${d.k}${weak[4]?'/'+uqE(weak[4]):''}">Mashq: ${uqE(uqName(weak[0]))}</a>`:`<a class="uq-go" href="#/me/turlar/${d.k}">Savol turlari bo‘yicha mashq</a>`}
  <p class="uq-t">${sp?`Taxminiy: AI Speaking bahosi${d.tag?', '+uqE(d.tag):''}.`:`Taxminiy: oxirgi ${UQ_K[d.k]} testida ${d.raw} / ${d.n}.`}</p></section>`}

/* ================= IELTS 2.0: the home ("Testlar" tab), Multi-Level's home with IELTS data (02.12.2026) =================
   Every number comes from the student's own saved results; the race numbers (place, km) only from the server's board (api-ielts v2):
   without a board (the old server) they show "–" and there is no race line. */
const band1=v=>(+v||0).toFixed(1);
const firstName=p=>(String((p.user&&p.user.name)||(S&&S.name)||'').trim().split(/\s+/)[0])||'O‘quvchi';

/* ================= Asosiy: the student's home (redesign "Break the Ice", 10.12.2026, plan Task 13) =================
   PLAN's cockpit: the greeting; ONE big red button "Keyingi qadam: <test>" (nextTest: an unfinished test, else the next new one, else the
   weakest) on the first screen; the unsent-attempts notice; the newest band of each skill (shared/bands.js scoresAt: Listening and Reading
   from the saved results, Speaking from IELTS AI's newest entry, with its part), the target band (Maqsad, data.js goalSet) and the gap to
   it; km this week and all time with the race place (Reyting); test days in a row; the AI Speaking card. The numbers count up once per
   page load (rollUp; Lite and reduced motion: at once). Writing has no page on IELTS yet, so it has no tile and there is no overall band. */
const AS_SK=[['L','Listening','#/me/tahlil/listening'],['R','Reading','#/me/tahlil/reading'],['S','Speaking','speaking.html']];
const AS_TAG={'1':'Part 1','2':'Part 2','3':'Part 3',full:'To‘liq imtihon'};
const AS_KK={L:'listening',R:'reading'};
const ruN=(v,dec,a)=>`<b data-ru="${+v}" data-dec="${dec}"${a||''}>${(+v).toFixed(dec)}</b>`;
const asPct=v=>Math.max(0,Math.min(100,Math.round(v/9*1000)/10));
function asHiHTML(p){const u=p.user||{},h=new Date().getHours(),hi=h<11?'Xayrli tong':h<17?'Salom':'Xayrli kech';
  return `<header class="as-hi"><a class="sthav" href="#/me/profil" aria-label="Profil">${avHTML(u.name||S.name,'md')}</a><div><small>${hi},</small><h1>${esc(firstName(p))}</h1>${u.tgu?`<span class="as-meta">${esc(u.tgu)}</span>`:''}</div></header>`}
/* upgrade U4 (13.12.2026): Keyingi qadam is the band navigator's pick (navigator.js navNext: today's nextTest when it has nothing to add) */
function asNextHTML(p){const n=navNext(p.res,goalNow(p)),x=n.x,m=ss.get('want')==='listening'?null:mtFirst(p),w=MATN_ON&&!p.res.length&&!running()&&mtWait();   /* 28.12.2026: a new student: one text first (xona.js mtFirst); who chose Listening gets their Listening test */
  if(m)return `<a class="as-next" href="${mtHref(m)}"><span class="as-nt">Keyingi qadam: <b>Bitta matn</b></span><small>${m.on?'Boshlagan matningiz: javoblaringiz joyida.':`Reading, ${m.ns.length}\u00a0savol, ${MT_MIN}\u00a0daqiqa.`}</small><i aria-hidden="true">→</i></a>`;
  const y=w||x;return `<a class="as-next" href="${testHref(y.id)}"><span class="as-nt">Keyingi qadam: <b>${esc(TN(y.id))}</b></span><small>${w?'Vaqt tugagan — topshiring':esc(n.why)}</small><i aria-hidden="true">→</i></a>`}
/* ---- «Bugungi reja» (BIG-STEPS Part 5d, 23.12.2026), in the place of Keyingi qadam: today's review (Xatolarim), one set of a weak question
   type (Savol turlari), «5 savol · 4 daqiqa» (app/dars.js; the big night, 23.12: a whole test every day was too much for a weak student, who saw "2 of 3"
   every evening; without the player, KARTA_ON=false: the next test, navNext, as before), each with its reason. The first one not done is the red button; a half-done test on this
   device is always the red one. The plan is made once a day (Tashkent) and kept on this device, ST+'day:'+uid = {d, T: [{t: 'rev', n} | {t:
   'type', k, c, en, a: [right, questions], w: the weakest of all, id, ns} | {t: 'savol'} | {t: 'test', id}]}, so the same tasks stay until midnight.
   Without a plan (no answer in any test yet, data.js attHas; the plan is not ready yet, or the tag file does not open): dayDoor. Keyingi
   qadam alone, as before: the skill chosen before signing in (once). A practice still never counts anywhere. The markup and the words: IELTS design's
   (9-ielts-design/notes/2026-12-23-bugungi-reja.md). */
const dayKey=uid=>ST+'day:'+uid;
const dayTest=x=>TESTS.some(t=>t.id===x.id);
const dayGet=p=>{const o=devGet(dayKey(p.user.uid)),T=o.T;return o.d===revDay(Date.now())&&Array.isArray(T)&&(T.length===2||T.length===3||T.length===1&&T[0].t==='savol')
  &&T.every(x=>x&&(x.t==='rev'||x.t==='savol'&&kartaIs()||x.t==='test'&&dayTest(x)||x.t==='type'&&dayTest(x)&&Array.isArray(x.ns)&&Array.isArray(x.a)))?T:null};
/* the plan, or null when its numbers are not there yet (or are 10 minutes old: a page left open overnight; me() is asking for new ones) or
   give fewer than two tasks. Of the 3 weakest types, the one practised the longest ago: the days take turns */
function dayMake(p){const D=qtDoc(),uid=p.user.uid;if(!D||Date.now()-(+p.at||0)>=6e5||!accGet(p)||attMiss(p).length||!revKnown(p))return null;const L=[],T=[];
  Object.keys(SK).forEach(k=>qtTypes(D,k,p).forEach(x=>{const S=x.pc==null?[]:qtSets(D,k,x.c,p),s=qtNext(S);
    if(s)L.push({k,c:x.c,en:x.en,a:x.a,pc:x.pc,s,last:Math.max(...S.map(y=>y.last?+y.last[0]:0))})}));
  L.sort((a,b)=>a.pc-b.pc);
  const n=xPlan(p).n,x=L.slice(0,3).sort((a,b)=>a.last-b.last)[0];
  if(n)T.push({t:'rev',n});
  if(x)T.push({t:'type',k:x.k,c:x.c,en:x.en,a:x.a,w:x.pc===L[0].pc&&accLv(x.a)==='weak'?1:0,id:x.s.id,ns:x.s.ns});
  T.push(kartaIs()?{t:'savol'}:{t:'test',id:navNext(p.res,goalNow(p)).x.id});
  if(T.length<2&&T[0].t!=='savol')return null;devSet(dayKey(uid),{d:revDay(Date.now()),T});return T}
/* the test finished today: the plan's own, else another one; null = none */
const dayRes=(x,p)=>{const td=revDay(Date.now()),A=p.res.concat(OB.list(p.user.uid)).filter(r=>r.at&&revDay(r.at)===td);return A.find(r=>r.test===x.id)||A[0]||null};
/* done: no mistake is due any more; a set of that type practised today (this one or another); a test finished today and none half-done */
function dayDone(x,p){const td=revDay(Date.now());
  if(x.t==='rev')return !xPlan(p).n;
  if(x.t==='savol')return darsDone(p.user.uid);
  if(x.t==='type'){const o=pracGet(p.user.uid);return Object.keys(o).some(q=>Array.isArray(o[q])&&o[q][3]===x.c&&skOf(q.split(':')[0])===x.k&&revDay(o[q][0])===td)}
  return !running()&&!!dayRes(x,p)}
/* 25.12.2026: the types in Uzbek, short enough for the small cards (three lines at 320 px), after IELTS materials' names in the tag file; the exam's own name stands in the reason. TRUE / FALSE / NOT GIVEN and
   YES / NO / NOT GIVEN stay as the exam prints them */
const DAY_UZ={mcq:'Bitta javobli test',mcq_multi:'Bir nechta javobli test',headings:'Sarlavha topish',match_info:'Ma’lumotni topish',match_feat:'Moslashtirish',match_end:'Gap oxirini topish',sentence:'Gapni to‘ldirish',
  summary:'Qisqa matnni to‘ldirish',note:'Qaydlarni to‘ldirish',table:'Jadvalni to‘ldirish',form:'Anketani to‘ldirish',flow:'Sxemani to‘ldirish',diagram:'Diagrammani belgilash',map:'Xaritani belgilash',short:'Qisqa javobli savollar'};
/* a task's [link, name, why]; a type with its skill first, as a test's name: most types are in both */
function dayTxt(x,p,done){
  if(x.t==='rev')return ['#/me/xato',`Xatolarim: ${done?+x.n||0:xPlan(p).n} ta`,'Takrorlash kuni bugun.'];
  if(x.t==='type'){const u=DAY_UZ[x.c],en=String(x.en||''),w=x.w&&x.a[1]>=20;
    return [qtHref(x,x.c),SK[x.k]+' · '+(u||en),`${u?`${en}:${w?' eng zaif turingiz,':''}`:w?'Eng zaif turingiz:':'Shu turda'} ${+x.a[1]} tadan ${+x.a[0]} tasi to‘g‘ri.`]}
  if(x.t==='savol'){const u=p.user.uid,l=krtOpen(u,'savol'),n=krtBack(u,'savol',darsDay());return ['#/me/dars/savol','5 savol · 4 daqiqa',l?`${l.res.length+1}-savolda qolgansiz.`:n?`${n} ta savol qaytdi.`:'Tuzoqlarni tanishga o‘rganasiz.']}
  const run=running(),r=done?dayRes(x,p):null;if(r)return [testHref(r.test,p.res.includes(r)?'review':''),TN(r.test),''];
  if(run)return [testHref(run.id),TN(run.id),'Boshlagan testingiz: tugatib qo‘ying.'];
  const g=goalNow(p),k=skOf(x.id),l=navLatest(p.res,k),gap=g!=null&&l&&isFinite(+l.raw)?navGap(k,+l.raw,QN(l.test),g):null;
  return [testHref(x.id),TN(x.id),gap>0?`Maqsadgacha yana ${gap} ta to‘g‘ri javob.`:p.res.some(q=>q.test===x.id)?nextTest(p.res).why:'Hali ishlanmagan test.']}
/* the red door of a student without a plan: today's small steps one after the other (dars.js darsStep), only then a test; a half-done test goes first */
const dayDoor=p=>{const x=!running()&&darsStep(p.user.uid);return x?darsDoor(x):asNextHTML(p)};
/* the skill chosen before the sign-in (body.html, 'want'): the home shows its test once; 25.12.2026: left or closed, the home forgets it, else it would hide the small steps for as long as the tab lives */
const wantOff=()=>{if(ui.want){ui.want=0;ss.set('want',null)}};
addEventListener('hashchange',()=>{if(!/^#\/me(\/home)?$/.test(location.hash))wantOff()});addEventListener('pagehide',wantOff);
function asDayHTML(p){
  if(nextTest(p.res).want){ui.want=1;return asNextHTML(p)}
  let T=attHas(p)&&(dayGet(p)||dayMake(p));if(!T||T.length===1)return dayDoor(p);
  const half=running();if(half)T=T.map(x=>x.t==='savol'?{t:'test',id:half.id}:x);   /* a half-done test takes the place of the five questions */
  const D=T.map(x=>dayDone(x,p)),k=D.filter(Boolean).length,rt=running()?T.findIndex(x=>x.t==='test'):-1,cur=rt<0?D.indexOf(false):rt;
  if(cur<0){const q=darsStep(p.user.uid),m=!q&&mtNext(p),n=navNext(p.res,goalNow(p)).x;   /* 25.12.2026: the next small step; then one text not tried yet (xona.js mtNext); then the next whole test */
    return `<section class="ob-day fin" aria-label="Bugungi reja"><a class="od-fin" href="${q?q.h:m?mtHref(m):testHref(n.id)}"${q?q.a:''}><i aria-hidden="true">✓</i><b>Bugungi reja bajarildi</b><small>${q?`Yana mashq: ${q.b}`:m?`Yana ${MT_MIN} daqiqangiz bormi? Bitta matn, ${m.ns.length} savol`:`Yana mashq: ${esc(TN(n.id))}`} →</small></a></section>`}
  return `<section class="ob-day" aria-labelledby="odH"><h2 class="od-h" id="odH">Bugungi reja <span>${k} / ${T.length} bajarildi</span></h2><ol class="od-l">${T.map((x,i)=>{const [h,b,s]=dayTxt(x,p,D[i]);
    return i===cur?`<li class="on"><a class="as-next" href="${h}"><span class="as-nt"><b>${esc(b)}</b></span><small>Nega shu? ${esc(s)}</small><i aria-hidden="true">→</i></a></li>`
      :`<li${D[i]?' class="ok"':''}><a class="od-c" href="${h}"><i aria-hidden="true">${D[i]?'✓':i+1}</i><b>${esc(b.replace('December-January Prediction Test','Dec-Jan Test'))}</b><small>${D[i]?'Bajarildi':'Nega shu? '+esc(s)}</small></a></li>`}).join('')}</ol></section>`}
/* the plan and the way to the goal are ready a moment after the first draw: only these two cards are drawn again, the planet goes on */
function dayPatch(){if(ui.stab!=='home'||!P||!location.hash.startsWith('#/me'))return;
  const e=$('#view .ob-stage>.ob-day')||$('#view .ob-stage>.as-next'),was=ui.dayH,h=asDayHTML(P);
  if(e&&was&&h!==was){const on=e.contains(document.activeElement);e.outerHTML=h;ui.dayH=h;if(ui.meHtml)ui.meHtml=ui.meHtml.replace(was,()=>h);
    if(on){const a=$('#view .ob-stage a.as-next')||$('#view .ob-stage a.od-fin');if(a)a.focus({preventScroll:true})}}
  const c0=ui.stH,c=$('#view .as-st'),ci=c&&c0?asStIn(P):c0;if(ci!==c0){c.innerHTML=ci;ui.stH=ci;if(ui.meHtml)ui.meHtml=ui.meHtml.replace(c0,()=>ci)}   /* the row of days (the server can bring one) and the line about tomorrow */
  const w0=ui.wayH,w=asWayHTML(P),duo='<div class="as-duo">',o=$('#view .asosiy>.gw')||$('#view .asosiy>.as-wk'),d=$('#view .asosiy>.as-duo');
  uqPatch();if(w0==null||w===w0||!d)return;if(o)o.remove();d.insertAdjacentHTML('beforebegin',w);ui.wayH=w;if(ui.meHtml)ui.meHtml=ui.meHtml.replace(w0+duo,()=>w+duo);voiceBind()}
/* ---- the row of three broad ice blocks after a result (01.01.2027; IELTS design's yol/qator.js draws it, yol/NOTE.md is the contract) ---- in the place of the three tiles: «Hozir», «Kuchli» and the next
   band with the right answers still missing for it (no goal needed), then the one question or the goal chooser (#asGoal, the site's only one), then the red button to the weakest type. No result: nothing.
   QATOR_ON=false = the tiles as they were. One skill at a time (ui.uq = the one pressed; else the latest test's) */
const QATOR_ON=false,UQ_S={L:'listening',R:'reading',S:'speaking'};
function uqD(p){const sc=scoresAt(p.res,undefined,p.ai||[]),has=Object.keys(UQ_S).filter(k=>typeof sc[k]==='number').map(k=>UQ_S[k]);if(!has.length)return null;
  const at=k=>{const r=navLatest(p.res,k);return r?+r.at||0:0},T=has.filter(k=>k!=='speaking').sort((a,b)=>at(b)-at(a)),k=has.includes(ui.uq)?ui.uq:T[0]||'speaking',d={k,has,now:sc[Object.keys(UQ_S).find(x=>UQ_S[x]===k)],goal:goalNow(p),pick:!!ui.uqP};
  if(k==='speaking'){const e=(p.ai||[]).slice().sort((a,b)=>(+b.at||0)-(+a.at||0))[0];return Object.assign(d,{tag:(e&&AS_TAG[e.tag])||''})}
  const r=navLatest(p.res,k),A=accGet(p),S=A&&A[k];d.raw=+r.raw||0;d.n=QN(r.test);d.next=d.gap=null;
  for(let q=d.raw+1;q<=d.n;q++){const b=band(k,q,d.n);if(b>d.now){d.next=b;d.gap=navGap(k,d.raw,d.n,b);break}}   /* the next band the table really has: under 2.5 there is no half step */
  d.types=S?Object.keys(S.by).map(c=>[typName(c,k,(A.en||{})[c]),S.by[c][0],S.by[c][1],S.n,c]):[];return d}
const uqHTML=p=>ui.uqH=qatorHTML(uqD(p),GOALS);
/* drawn again alone: another skill pressed, «Boshqa», or the types came a moment later (never under an open chooser: then when it is left) */
function uqPatch(to){const e=QATOR_ON&&$('#view .asosiy>.uq'),was=ui.uqH;if(!e||!was)return;const a=document.activeElement,h=qatorHTML(uqD(P),GOALS);if(!h||h===was)return;
  if(!to&&a&&a.id==='asGoal'){a.addEventListener('blur',()=>setTimeout(()=>uqPatch()),{once:true});return}
  const f=to||(!e.contains(a)?'':a.dataset.uq?`[data-uq="${a.dataset.uq}"]`:a.matches('.uq-go')?'.uq-go':a.matches('[data-uqha]')?'[data-uqha]':a.matches('[data-uqb]')?'[data-uqb]':'');
  e.outerHTML=ui.uqH=h;if(ui.meHtml)ui.meHtml=ui.meHtml.replace(was,()=>h);uqBind();if(f){const x=$('#view .uq '+f);if(x)x.focus({preventScroll:true})}}
/* Maqsad: saved at once; with no internet it is kept on this device and sent later (data.js goalSet) */
async function goalPick(v,e){e.disabled=true;sfx('tap');
  const ok=await goalSet(v),kept=!ok&&!!S&&goalPending(S.uid)!==undefined;ui.uqP=0;
  toast(ok?(v==null?'Maqsad olib tashlandi':'Maqsad saqlandi: '+v.toFixed(1)):kept?'Internet yo‘q: maqsad shu qurilmada saqlandi va internet bo‘lganda yuboriladi':goalNo==='goal'&&v!=null?`${v.toFixed(1)} hozircha saqlanmadi. Keyinroq yana tanlang, shu paytgacha mashqni davom ettiring.`:'Maqsad saqlanmadi — qayta urinib ko‘ring');
  ui.meHtml=null;drawMe()}
function uqBind(){const gs=$('#asGoal'),ha=$('#view [data-uqha]'),bq=$('#view [data-uqb]');
  if(gs)gs.onchange=()=>goalPick(gs.value===''?null:+gs.value,gs);if(ha)ha.onclick=()=>goalPick(+ha.dataset.uqha,ha);if(bq)bq.onclick=()=>{sfx('tap');ui.uqP=1;uqPatch('#asGoal')};
  document.querySelectorAll('#view [data-uq]').forEach(b=>{b.onclick=()=>{if(b.getAttribute('aria-pressed')==='true')return;sfx('tap');ui.uq=b.dataset.uq;uqPatch(`[data-uq="${ui.uq}"]`);dayPatch()}})}   /* dayPatch: «Maqsadga yo‘l» goes or comes with the skill shown */
function asBandsHTML(p){if(QATOR_ON)return uqHTML(p);
  const sc=scoresAt(p.res,undefined,p.ai||[]),g=goalNow(p),ai=(p.ai||[]).slice().sort((a,b)=>(+b.at||0)-(+a.at||0))[0];
  /* upgrade U4: Listening and Reading count right answers: the gap to the goal from the latest test (navGap) and that test's score;
     the bar = raw ÷ (raw + gap) (the goal reached: full; no goal: the band bar). Speaking keeps its band, → the goal, no count */
  const tile=([k,nm,href])=>{const b=sc[k],has=typeof b==='number';let line,bar=has?asPct(b)/100:0;
    if(!has)line='Hali natija yo‘q';
    else if(k==='S')line=(g!=null?`→ ${g.toFixed(1)} · `:'')+'AI Speaking bahosi';
    else if(g==null)line='Maqsadni tanlang: nechta to‘g‘ri javob kerakligini ko‘rasiz';
    else{const sk=AS_KK[k],r=navLatest(p.res,sk),raw=r?+r.raw:NaN,n=r?QN(r.test):0,gap=isFinite(raw)?navGap(sk,raw,n,g):null;
      if(gap==null)line=isFinite(raw)?`oxirgi test: ${raw} / ${n}`:'oxirgi natija';
      else if(gap>0){line=`Maqsadgacha yana <b>${gap} ta to‘g‘ri javob</b> · oxirgi test: <span class="as-sc">${raw} / ${n}</span>`;bar=raw/(raw+gap)}
      else{line=`Maqsadga yetdingiz ✓ · oxirgi test: <span class="as-sc">${raw} / ${n}</span>`;bar=1}}
    return `<a class="as-t${has?'':' none'}" data-k="${k}" href="${href}"><span class="as-n">${nm}</span>${has?ruN(b,1):'<b>—</b>'}
      <span class="as-bar" aria-hidden="true"><i style="--p:${bar.toFixed(3)}"></i></span>
      <small class="as-gapl">${line}</small>${k==='S'&&has&&ai&&AS_TAG[ai.tag]?`<small class="as-tag">AI Speaking · ${AS_TAG[ai.tag]}</small>`:''}</a>`};
  return `<section class="card as-bands" aria-labelledby="asBH">
    <div class="as-bh"><h2 id="asBH">Oxirgi natijalar</h2><label class="as-goal"><span>Maqsad</span><select id="asGoal">
      <option value=""${g==null?' selected':''}>Tanlanmagan</option>${GOALS.map(v=>`<option value="${v}"${g===v?' selected':''}>${v.toFixed(1)}</option>`).join('')}</select></label></div>
    <div class="as-sk">${AS_SK.map(tile).join('')}</div></section>`}
/* one line about tomorrow (25.12.2026), once today has its work: the small rounds' questions (dars.js krtTm) and the mistakes (revPlan) that come back then. Nothing comes back, or a test's mistakes are
   not read yet: not a word. The rounds are kept on this device only, so another phone may say another number */
function tmTxt(p){const uid=p.user.uid,A=attAll(uid);if(!actDays(p).includes(tday(Date.now()))||attBack(p).some(r=>A[attId(r)]===undefined))return '';
  const n=krtTm(uid)+revPlan(revGet(uid),attRev(p),Date.now()+864e5).n;return n?`<br>Ertaga ${n} ta savol qaytadi.`:''}
const asStIn=p=>{const st=streak(p);   /* no number for a zero: what counts as a day instead */
  return `<h2>Ketma-ket kunlar</h2>${st.cur?`<div class="as-sn">${ruN(st.cur,0)}<span>kun</span></div><small>Eng uzun seriya: ${st.best} kun${tmTxt(p)}</small>`:`<small>${WORK_T}</small>`}`};
const asStreakHTML=p=>`<div class="card as-st">${ui.stH=asStIn(p)}</div>`;
/* the numbers count up (and the bars grow) once per page load; a redraw (a new goal, fresh data) shows them at once */
function asRoll(){const anim=!ui.asRolled,root=$('#view .asosiy');ui.asRolled=1;
  if(!anim&&root)root.classList.add('still');
  document.querySelectorAll('#view .asosiy [data-ru]').forEach(e=>{const to=+e.dataset.ru,dec=+e.dataset.dec||0;
    if(!anim){e.dataset.rolled='1';return}e.textContent=(0).toFixed(dec);rollUp(e,to,{dec,ms:900})})}

/* "Xatolarim": every wrong answer in one place (#/me/xato). The numbers are from the student's last visit of that page (a short summary
   on this device); before the first visit, and after a newer test (28.12.2026: «Hamma xatolar tuzatilgan» stood there right after a test
   full of mistakes), the card only says what the page is. */
const XICON='<svg viewBox="0 0 24 24"><path d="M6 3.5h10.5A2.5 2.5 0 0 1 19 6v14.5H7.5A2.5 2.5 0 0 1 5 18V4.5a1 1 0 0 1 1-1z"/><path d="M5 18a2.5 2.5 0 0 1 2.5-2.5H19"/><path d="M9.5 7.5l4 4M13.5 7.5l-4 4"/></svg>';
/* the old server (api-ielts v1) sends no saved answers: no Xatolarim then */
function xatoCard(p){if(!p.v2)return '';let s=null;try{s=JSON.parse(store(ST+'xato:s:'+p.user.uid)||'null')}catch(e){}
  const n=s&&s.sig===xSig(p)?+s.due||0:null;
  return `<a class="card dxato" href="#/me/xato"><span class="dx-ic" aria-hidden="true">${XICON}</span><span class="dx-t"><b>Xatolarim</b><small>${n==null?'Listening va Reading testlaringizdagi xatolar bir joyda: savol, javobingiz va to‘g‘ri javob':n?`${n} ta xato tuzatishni kutmoqda`:'Hamma xatolar tuzatilgan 👏'}</small></span><span class="dx-go"><span>${n?'Ishlash':'Ochish'}</span><i aria-hidden="true">→</i></span></a>`}

/* "Bu hafta" (Monday to Sunday, Tashkent days) next to last week: days of work (data.js actDays), tests, minutes, km; the weekly race place. No number for a zero: «–» */
function weekHTML(p){const res=p.res.filter(r=>r.at),A=actDays(p),km=kmMe(p),td=tday(Date.now()),tn=dnum(td),mon=tn-(new Date(td+'T12:00:00Z').getUTCDay()+6)%7;
  const inW=(at,w)=>{const n=dnum(tday(at));return n>=mon-7*w&&n<=mon-7*w+6};
  const cnt=w=>{const R=res.filter(r=>inW(r.at,w));return {days:A.filter(d=>dnum(d)>=mon-7*w&&dnum(d)<=mon-7*w+6).length,tests:R.length,min:R.reduce((s,r)=>s+(+r.mins||0),0)}};
  const c=cnt(0),l=cnt(1),z=v=>v||'–',had=A.some(d=>dnum(d)<mon);   /* "last week" only for a student who was here before this week */
  const cmp=(x,y)=>had&&y?`<small class="${x>y?'up':x<y?'dn':''}">o‘tgan hafta: ${y}</small>`:'';
  const days=new Set(A);
  let cells='';for(let i=0;i<7;i++){const n=mon+i,on=days.has(dstr(n));cells+=`<span class="dw-d${on?' on':''}${n===tn?' td':''}${n>tn?' fu':''}"><i aria-hidden="true">${on?'✓':''}</i><small>${WD[(i+1)%7]}</small></span>`}
  const dd=n=>dstr(n).slice(8,10)+'.'+dstr(n).slice(5,7);
  const race=km?`<a class="dw-r" href="#/me/liga"><span>🏁 Hafta poygasi: ${km.wplace?`<b>${km.wplace}-o‘rin</b> · ${km.n} kishi ichida`:'<b>start chizig‘idasiz</b> — birinchi kilometrni bosib o‘ting'}</span><i aria-hidden="true">→</i></a>`:'';
  return `<section class="card dweek" aria-label="Bu hafta">
    <div class="dw-h"><h2>Bu hafta</h2><small>${dd(mon)} – ${dd(mon+6)}</small></div>
    <div class="dw-days" role="img" aria-label="${c.days?`Bu hafta ${c.days} kun mashq qildingiz`:'Bu hafta hali mashq qilmagansiz'}">${cells}</div>
    <div class="dw-n"><div><b>${c.days?c.days+'<i>/7</i>':'–'}</b><span>mashq kuni</span>${cmp(c.days,l.days)}</div><div><b>${z(c.tests)}</b><span>test ishlandi</span>${cmp(c.tests,l.tests)}</div>
      <div><b>${z(c.min)}</b><span>daqiqa</span>${cmp(c.min,l.min)}</div><div><b>${km?z(km.w):'–'}</b><span>km</span>${km?cmp(km.w,km.l):''}</div></div>
    ${race}</section>`}

/* "Ko‘nikmalarim": Listening and Reading — the last band, how many results, the change since the result before */
function skTileHTML(p,k){const R=p.res.filter(r=>skOf(r.test)===k).sort((a,b)=>(a.at||0)-(b.at||0));
  if(!R.length)return `<a class="dsk-t none" href="#/me/tahlil/${k}" style="--sc:${SKC[k]}"><span class="dsi" aria-hidden="true">${SKI[k]}</span><b class="dsk-n">${SK[k]}</b><strong class="na">—</strong><span class="dsk-s">Hali natija yo‘q</span></a>`;
  const l=R[R.length-1],pv=R.length>1?R[R.length-2]:null,tr=pv?Math.round((+l.band-+pv.band)*10)/10:null;
  return `<a class="dsk-t" href="#/me/tahlil/${k}" style="--sc:${SKC[k]}"><span class="dsi" aria-hidden="true">${SKI[k]}</span><b class="dsk-n">${SK[k]}</b>
    <strong>${band1(l.band)}<small> band</small></strong><span class="dsk-s">oxirgi natija · ${R.length} ta natija</span><span class="dsk-bar" aria-hidden="true"><i style="width:${Math.max(4,Math.min(100,Math.round(+l.band/9*100)))}%"></i></span>
    ${tr!=null?`<span class="dsk-tr ${tr>0?'up':tr<0?'dn':''}">${tr>0?'▲ +'+tr.toFixed(1):tr<0?'▼ '+tr.toFixed(1):'= 0'} <small>oldingi natijadan</small></span>`:''}</a>`}
const skillsHTML=p=>`<section class="dsk" aria-label="Ko‘nikmalarim"><div class="dsk-h"><h2>Ko‘nikmalarim</h2></div><div class="dsk-g">${skTileHTML(p,'listening')}${skTileHTML(p,'reading')}</div></section>`;

/* 06.12.2026: Speaking AI (session 8's page speaking.html; his "Yes, connect it" typed in session 5) */
const speakHTML=()=>`<a class="card dxato iesp" id="spCard" href="speaking.html"><span class="dx-ic" aria-hidden="true">🎙️</span><span class="dx-t"><b>Speaking AI</b><small>Gapiring — AI IELTS ekzaminatori kabi baholaydi</small></span><span class="dx-go"><em class="iesp-b">Part 1 · 2 · 3</em><i aria-hidden="true">→</i></span></a>`
  /* 19.12.2026 Writing AI (IELTS AI's page writing.html; his go typed in IELTS AI), right after it */
  +`<a class="card dxato iesp iewr" id="wrCard" href="writing.html"><span class="dx-ic" aria-hidden="true">✍️</span><span class="dx-t"><b>Writing AI</b><small>Yozing — AI IELTS ekzaminatori kabi baholaydi</small></span><span class="dx-go"><em class="iesp-b">Task 1 · 2</em><i aria-hidden="true">→</i></span></a>`;

/* the free guide and the teacher (as on the home before 02.12.2026) */
const extrasHTML=()=>`<div class="ie-duo">
  <a class="ie-guidecard" href="#/guide"><img src="c1-guide.png" alt="" loading="lazy"><div><small>Bepul qo‘llanma</small><b>Listening’ni 1.5 oyda 7.5–8.0 ga chiqargan usul</b><span>O‘qish →</span></div></a>
  <div class="ie-teach"><img class="tph" alt="A'zamjon Toxirov"><div><b>A'zamjon Toxirov</b><span>C1 o‘qituvchi, EDUNEST Academy</span>
    <div class="ie-tlinks"><a href="https://t.me/teachertx" target="_blank" rel="noopener">Telegram’da yozish</a><a href="tel:+998507178400">Qo‘ng‘iroq</a></div></div></div>
</div>`;

/* 06.12.2026 (Multi-Level §62): Xatolarim, Bu hafta and Ko‘nikmalarim live on Tahlil (tahlil.js draws them with the functions above) */
/* V2 (IEL-01): finished attempts kept on this device that the server has not confirmed yet; flushOB() sends them after every load */
function obHTML(){if(!S)return '';const L=OB.list(S.uid);if(!L.length)return '';
  return `<section class="card v2-ob" role="status"><b>${L.length} ta natija hali ustozga yuborilmagan</b><small>Ular shu qurilmada saqlangan va internet bo‘lishi bilan avtomatik yuboriladi.</small>${L.map(a=>`<a href="${esc(testHref(a.test))}">${esc(TN(a.test))} · ${+a.raw}/${QN(a.test)} · ${a.st==='fail'?'yuborilmadi — ochib qayta yuboring':'yuborilmoqda'} →</a>`).join('')}</section>`}
async function flushOB(){if(!S||!OB.can)return;const uid=S.uid,res=(P&&P.res)||[];OB.list(uid).filter(a=>OB.seen(a,res)).forEach(a=>OB.drop(uid,a.aid));
  const L=OB.list(uid);if(!L.length)return;let sent=0;for(const a of L){if(!OB.get(uid,a.aid))continue;   /* sent meanwhile by another page of the site */
    const r=await OB.send(uid,S.t,a,CLOUD_URL);if(r==='ok')sent++;if(r==='auth')break}
  if(!S||S.uid!==uid)return;if(sent){toast(sent+' ta natija ustozga yuborildi ✓');lastFetch=0;route()}else if(ui.stab==='home'){ui.meHtml=null;drawMe()}}
/* Asosiy; after it, until Dars xonasi comes (Task 14), the guide card, with the teacher card (kept: the student's way to write to or call
   the teacher). The test library is Imtihon xonasi's (app/xona.js, Task 15). */
/* upgrade U4 (13.12.2026): the goal crystal (with at least one result): his crystal now (the result crystal's drawing, shared/bands.js
   scoresAt + crystal-svg.js, seeded by his newest result) and, with a goal, the same seed's crystal at the goal over it as an outline
   (the dashes: IELTS - DESIGN - CSS's theme.css on svg.as-cry-goal). Both measured from the goal ({goal}, crystal-svg.js cryGoal): half a band is seen */
function asCryHTML(p){const res=p.res||[];if(!res.length)return '';
  const nw=res.reduce((a,b)=>(+b.at||0)>(+a.at||0)?b:a),g=goalNow(p),seed=seedOf((p.user&&p.user.uid)||(S&&S.uid)||'',+nw.at||0);
  const now=crystalSVG(scoresAt(res,undefined,p.ai||[]),seed,{goal:g}).replace('class="cry','class="as-cry-now cry');
  const goal=g!=null?crystalSVG({L:g,R:g,S:g},seed,{line:true,goal:g}).replace('<svg','<svg aria-hidden="true"').replace('class="cry','class="as-cry-goal cry'):'';
  return `<section class="card as-cry" aria-labelledby="asCryH">${now}${goal}<h2 id="asCryH">${g!=null?'Kristallingiz va maqsadingiz':'Kristallingiz'}</h2>
    <p>Kristall oxirgi natijalaringizni ko‘rsatadi.${g!=null?' Shtrix chiziqqa yetsangiz — maqsadga yetdingiz.':''}</p>
    <p class="as-cry-leg">${g!=null?`- - - maqsad: ${g.toFixed(1)}`:'Maqsadni tanlang: kristallda maqsad chizig‘i chiqadi.'}</p></section>`}
/* upgrade U4: the weak card (navigator.js navWeak: the part where most points go, over the 3 newest results with part scores); U6: .as-wk-v
   holds the teacher's note on that part (app/voice.js voiceWeak), and is there only when that note is recorded */
const asF=v=>{const s=(Math.round(v*10)/10).toFixed(1);return s.endsWith('.0')?s.slice(0,-2):s};
function asWeakHTML(p){const w=navWeak(p.res);if(!w)return '';const v=voiceHTML(voiceWeak(w));
  const t=w.size!=null?`Oxirgi ${w.n} ta testda o‘rtacha ${asF(w.avg)} / ${w.size}. Boshqa qismlarda o‘rtacha ${asF(w.oth)} / ${w.size}.`
    :`Oxirgi ${w.n} ta testda o‘rtacha ${w.pct}%. Boshqa qismlarda o‘rtacha ${w.opct}%.`;
  return `<section class="card as-wk" aria-labelledby="asWkH"><h2 id="asWkH">Ball eng ko‘p shu yerda ketyapti</h2><p class="as-wk-part">${SK[w.k]} · ${navPartName(w.k,w.i)}</p><p class="as-wk-txt">${t}</p>${v?`<div class="as-wk-v">${v}</div>`:''}</section>`}
/* ---- «Maqsadga yo‘l» (BIG-STEPS Part 5c, 23.12.2026; the markup and the words: IELTS design's, notes/2026-12-23-maqsadga-yol.md) ----
   How many more right answers the goal needs in skill k (navGap, from the latest test), and which question types can give them: a type's
   number = its wrong answers per counted test on average (xona.js accGet; types with at least 10 answers), rounded, the largest first, at
   most 3 types, never more than what is still missing; the rest = other types. '' when there is no goal, it is reached, or no type has the
   numbers. id: '' on Asosiy, the skill on Tahlil (two cards there); voice: the teacher's note as the card's last child */
function gwHTML(p,k,id,voice){const A=accGet(p),g=goalNow(p),l=navLatest(p.res,k),n=l?QN(l.test):0,gap=A&&g!=null&&l&&isFinite(+l.raw)?navGap(k,+l.raw,n,g):null;if(!(gap>0))return '';
  const S=A[k],T=[];let rest=gap;
  Object.keys(S.by).filter(c=>accLv(S.by[c])!=='none').map(c=>({c,a:S.by[c],x:(S.by[c][1]-S.by[c][0])/S.n})).sort((a,b)=>b.x-a.x||a.a[0]/a.a[1]-b.a[0]/b.a[1])
    .forEach(w=>{const m=Math.min(rest,Math.round(w.x));if(m>0&&T.length<3){T.push([w.c,w.a,m]);rest-=m}});
  if(!T.length)return '';const sf=id?'-'+id:'';
  return `<section class="card gw"${id?` id="gw-${id}"`:''} data-k="${k}" aria-labelledby="gwH${sf}"><h2 id="gwH${sf}">Maqsadga yo‘l</h2><p class="gw-t"><b>${SK[k]}</b>: yana <b>${gap} ta to‘g‘ri javob</b> kerak. ${gap===1?'Uni':'Ularni'} shu savol ${T.length===1?'turidan':'turlaridan'} olish mumkin:</p>`
    +`<ol class="gw-l"><li class="gw-a"><b>${band1(l.band)}</b><span>Hozir · ${+l.raw} / ${n}</span></li>${T.map(([c,a,m])=>`<li><a href="#/me/turlar/${k}/${c}"><em>+${m}</em><span><b>${esc(typName(c,k,(A.en||{})[c]))}</b><small>${a[1]} tadan ${a[0]} tasi to‘g‘ri</small></span><i aria-hidden="true">→</i></a></li>`).join('')}`
    +`${rest?`<li class="gw-r"><em>+${rest}</em><span>Boshqa turlardan</span></li>`:''}<li class="gw-z"><b>${g.toFixed(1)}</b><span>Maqsad · ${+l.raw+gap} / ${n}</span></li></ol><p class="gw-n">Taxminiy hisob: oxirgi testlaringizdagi javoblarga qarab.</p>${voice?`<div class="as-wk-v">${voice}</div>`:''}</section>`}
/* on Asosiy: the skill that misses more, of those with the numbers (the teacher's note only when it is about a part of that skill); with
   none the weak part's card stays */
function asWayHTML(p){const w=navWeak(p.res),g=goalNow(p),L=Object.keys(SK).map(k=>{const l=navLatest(p.res,k);return {k,gap:g!=null&&l&&isFinite(+l.raw)?navGap(k,+l.raw,QN(l.test),g)||0:0}}).sort((a,b)=>b.gap-a.gap);
  const q=QATOR_ON?uqD(p):null;   /* the row above names this very number already (3 MAIN PLATFORMS, 28.12.2026): not twice */
  for(const x of L){if(q&&q.k===x.k&&q.gap===x.gap)continue;const h=x.gap>0?gwHTML(p,x.k,'',w&&w.k===x.k?voiceHTML(voiceWeak(w)):''):'';if(h)return h}
  return asWeakHTML(p)}
/* upgrade U6: the teacher's note right after Keyingi qadam (app/voice.js voicePickHome: 11 back after a week, 10 the goal reached, 2 the
   first result), only when recorded */
/* 16.12.2026 the home "Orbita" (his pick of the mockups, B; IELTS design's contract: next/theme.css "Asosiy: Orbita"): a night page whose first
   screen (.ob-stage) is Imtihon xonasi's planet behind (globe.js's canvas only), the greeting, Keyingi qadam, the unsent results and the menu:
   Speaking AI, then the eight sections. No Kilometrlar card (a student's feedback 15.12: km and place only in Profil and Reyting).
   The icons: IELTS design's (whome.mjs IC), as they are. */
const OB_IC=Object.fromEntries([
  ['S','<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'],
  ['W','<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M8 13h4M8 17h6"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L14 13l-4 1 1-4z"/>'],   /* 19.12.2026 Writing AI: IELTS design's (ba48f5b), a page with lines + a pen */
  ['L','<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="5" height="7" rx="2"/><rect x="16" y="14" width="5" height="7" rx="2"/>'],
  ['R','<path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z"/><path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z"/>'],
  ['X','<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>'],
  ['T','<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'],
  ['D','<path d="M2 6s3-2 10 0 10 0 10 0v13s-3-2-10 0-10 0-10 0z"/><path d="M12 6v13"/>'],
  ['K','<path d="M7 4.5h10l4.5 5.7L12 20 2.5 10.2z"/><path d="M2.5 10.2h19M8.5 10.2 12 20l3.5-9.8"/>'],
  ['Y','<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4"/>'],
  ['P','<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>']
].map(([k,d])=>[k,`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`]));
function obMenuHTML(R){const I=(k,l,h,e)=>`<a class="ob-i" data-k="${k}" href="${h}"><i class="ob-ic">${OB_IC[k]}</i><b>${l}</b>${e?`<em>${e}</em>`:''}</a>`;
  return `<nav class="ob-menu" aria-label="Bo‘limlar"><a class="ob-sp" href="speaking.html"><i class="ob-ic">${OB_IC.S}</i><b>Speaking AI</b><small>Gapiring — AI IELTS ekzaminatori kabi baholaydi</small><em>Part 1 · 2 · 3</em></a>`
    +`<a class="ob-sp ob-wr" href="writing.html"><i class="ob-ic">${OB_IC.W}</i><b>Writing AI</b><small>Yozing — AI IELTS ekzaminatori kabi baholaydi</small><em>Task 1 · 2</em></a>`   /* 19.12.2026 IELTS AI's writing.html */
    +I('L','Listening','#/me/xona/listening',R[0].d+'/'+R[0].n)+I('R','Reading','#/me/xona/reading',R[1].d+'/'+R[1].n)+I('X','Xatolarim','#/me/xato')+I('T','Tahlil','#/me/tahlil')
    +I('D','Dars','#/me/dars')+I('K','Kristallar','#/me/xazina')+I('Y','Reyting','#/me/liga')+I('P','Profil','#/me/profil')
    +(MUZ_ON?'<button class="ob-mz" type="button" data-g="muz" aria-haspopup="dialog">Muzobod</button>':'')
    +(FULL_ON?MORE().map(r=>`<button class="ob-mz" type="button" role="link" data-g="${r.k}">${r.l}</button>`).join(''):'')+'</nav>'}   /* 23.12.2026 the planet's third place for the keyboard and a screen reader: seen only with the focus */
function homeHTML(p){const R=globeRegions(p);ui.greg=homeGreg(R);   /* the menu's counts: the same as Imtihon xonasi's; the planet's places: those, Muzobod, today's question and the lessons (globe.js homeGreg) */
  return `<section class="asosiy ob${MUZ_ON||FULL_ON?' ob-m':''}" aria-label="Asosiy"><div class="ob-stage"><div class="ob-sky" aria-hidden="true"><div class="glbc"><canvas id="glbCv"></canvas></div></div>`
    +`${asHiHTML(p)}${ui.dayH=asDayHTML(p)}${obHTML()}${obMenuHTML(R)}</div>${voiceHTML(voicePickHome(p))}${asCryHTML(p)}${asBandsHTML(p)}${ui.wayH=asWayHTML(p)}<div class="as-duo">${asStreakHTML(p)}</div></section>`
  +extrasHTML()}
function homeBind(){asRoll();voiceBind();   /* upgrade U6: the voice cards' buttons */
  globeInit();   /* Orbita: the planet behind the menu; a tap on a place opens it on Imtihon xonasi (globe.js globeOpen) */
  document.querySelectorAll('.ob-mz').forEach(b=>{b.onclick=()=>globeOpen(b.dataset.g)});
  uqBind()}   /* Maqsad: the chooser, and the row's buttons */
VIEWS.home={html:homeHTML,bind:homeBind,data:()=>{if(!attHas(P)){if(!darsStep(P.user.uid)&&mtFirst(P))typSoon(P,()=>{});return}   /* the red door leads to one text: its next ones by their topics (qtNote) */

  const need=()=>{if(P&&ui.stab==='home'&&(!dayGet(P)||!accGet(P)))typSoon(P,dayPatch);else if(P&&ui.stab==='home'&&attMiss(P).length)attSoon(P,dayPatch)};   /* the plan is there, a new attempt is not read yet: the line about tomorrow waits for it */
 revSoon(P,()=>{dayPatch();need()});need()},night:true};   /* Orbita: always the night look */

/* ================= Imtihon xonasi: every test (redesign "Break the Ice", 10.12.2026, plan Task 15) =================
   The test library moved here from the home page (Asosiy keeps the one next step): the list of every test, then the AI Speaking card
   (IELTS AI's speaking.html, never changed here).
   19.12.2026 (his «AFTER CLICKING WE DON'T NEED ANOTHER PLANET»): no second planet here and no Sayyora/Ro‘yxat switch; the list only,
   whatever an old 'hv' key says. The Orbita home keeps its own planet. A tap on Listening or Reading there (the menu, or a place on its
   planet: ui.gsec) lands on that skill's list, under the top bar, its heading focused; the tab alone shows the list from the top.
   19.12.2026 (his «WHEN I ENTER LISTENING, READING NOT NEED TO SHOWN THEY NEED TO BE SEPARATE»): one skill at a time, in the URL
   (#/me/xona/listening, #/me/xona/reading: back and forward follow it); a Listening | Reading switch (.xsw) changes it without going
   home; the tab alone (#/me/xona) opens the skill last opened (ui.gsec), or Listening the first time. */
/* one test tile (the same tile as before 02.12.2026: in the globe's panel and in the list) */
/* V2 (local): the tile also says the mode (40 = exam format; more = extra practice) and the state on this device (in progress / not sent) */
/* 09.12.2026 (one flow): a test taken in Tahlil olami shows that page's exam (tRun), not this player's run state */
const tileState=id=>{if(!S)return '';if(OB.list(S.uid).some(a=>a.test===id))return 'Natija yuborilmagan';
  if(inTahlil(id)){const t=tRun(id);return t?(t.end>Date.now()?'Davom etmoqda':'Vaqt tugagan — topshiring'):''}try{const s=JSON.parse(ls.get('run:'+S.uid+':'+id)||'null');if(s&&s.A&&s.end)return s.end>Date.now()?'Davom etmoqda':'Vaqt tugagan — topshiring'}catch(e){}return ''};
/* 09.12.2026 (one flow): a test with Tahlil olami opens it (testHref) and says whether its analysis is open yet.
   Redesign Task 15: a test never done says "Yangi"; a test started on this device and not finished says "Davom ettirish". */
/* 13.12.2026 (the globe's bigger tiles, his «Start today»): the title is "Test" + the number (NO: the 1–9 rule); a test with its own name
   ("December-January Prediction Test 27") shows "Test 27" with the rest of its name under it → [the title, the line under it or ''] */
const tileName=x=>{const m=x.name?/^(.*?)\s*(Test\s+\d+)$/.exec(x.name):null;return x.name?(m?[m[2],m[1]]:[x.name,'']):['Test '+NO(x.id),'']};
function tileHTML(x,res){const b=bestOf(res,x.id),q=QN(x.id),st=tileState(x.id),run=st==='Davom etmoqda'||st==='Vaqt tugagan — topshiring',wt=st==='Natija yuborilmagan',an=AN.includes(x.id),ao=an&&anOpen(x.id,res),[tt,tu]=tileName(x);return `<a class="ie-tile ie-${x.k}${b?' done':''}" href="${testHref(x.id)}">
  <span class="ie-tn"><small>${SK[x.k]}${q>40?' · mashq':''}</small>${esc(tt)}</span>${tu?`<span class="ie-tname">${esc(tu)}</span>`:''}<span class="ie-tm">${q} savol · ${x.k==='listening'?'~':''}${x.min} daqiqa${st?` · <b class="ie-tst">${st}</b>`:''}</span>
  <span class="ie-tbest">${b?`Eng yaxshi: <b>${(+b.band).toFixed(1)}</b> · ${b.raw}/${QN(x.id)}`:wt?'Topshirilgan':'Yangi'}</span>${an?`<span class="ie-tan${ao?' on':''}">${ao?'🔓 Tahlil olami ochiq':'🔒 Tahlil olami · test tugagach ochiladi'}</span>`:''}<span class="ie-tgo">${run?'Davom ettirish':ao&&inTahlil(x.id)?'Tahlil olami':wt?'Natijani ko‘rish':b?'Qayta ishlash':'Boshlash'} →</span></a>`}
/* a skill's tiles g in groups (V2 I2-01): the 40-question exam-format mocks first, then the longer sets as extra practice. The list view
   and, since 13.12.2026, the globe's panel (globe.js gpanelHTML) show the same groups */
function libHTML(g,res){const ex=g.filter(x=>QN(x.id)===40),px=g.filter(x=>QN(x.id)!==40);
  return `<h3 class="ie-mode">Imtihon formati · 40 savol · vaqt bilan</h3><div class="ie-lib">${ex.map(x=>tileHTML(x,res)).join('')}</div>${px.length?`<h3 class="ie-mode">Qo‘shimcha mashq · ${Math.min(...px.map(x=>QN(x.id)))}–${Math.max(...px.map(x=>QN(x.id)))} savol · band rasmiy jadvalga to‘g‘ri kelmaydi</h3><div class="ie-lib">${px.map(x=>tileHTML(x,res)).join('')}</div>`:''}`}
/* the skill shown: the URL's, else the one last opened, else Listening */
const xsk=()=>SK[ui.sub]?ui.sub:SK[ui.gsec]?ui.gsec:'listening';
/* the switch: two links, the shown skill marked (aria-current) */
const xswHTML=cur=>`<nav class="xsw${ltHas()?' x3':''}" aria-label="Bo‘limlar">${['listening','reading'].concat(ltHas()?'tahlil':[]).map(k=>`<a href="#/me/xona/${k}"${k===cur?' class="on" aria-current="page"':''}>${SK[k]||'Listening tahlili'}</a>`).join('')}</nav>`;
/* ---- «Listening tahlili» (31.12.2026, the teacher: "we need to have a separate tab called listening analysis"): #/me/xona/tahlil = every Listening test with the full scene, in the same two groups as on the approved private
   page. A finished test opens its analysis (test.html#<id>/tahlil), one that is not done leads to the test itself (the teacher's rule for Tahlil olami: first the test). Off: savol/make.py TAHLIL ---- */
const ltHas=()=>typeof ltTests==='function'&&ltTests().length>0,ltOn=()=>ui.sub==='tahlil'&&ltHas();
function ltRows(p){const L=ltTests(),wait=new Set(OB.list(p.user.uid).map(a=>a.test));return TESTS.filter(x=>L.includes(x.id)).map(x=>{const R=p.res.filter(r=>r.test===x.id),r=attRet(R)||R[0],[t,u]=tileName(x);
  return Object.assign({t,u},r&&ansN(r)?{h:'test.html#'+x.id+'/tahlil',k:'ok',s:`${+r.raw||0} / ${QN(x.id)}`}:wait.has(x.id)?{h:testHref(x.id),k:'wait',s:'Natija yuborilmagan'}:{h:'test.html#'+x.id,k:'new',s:'Avval testni ishlang'})})}
const ltHTML=p=>{const R=ltRows(p),n=R.filter(x=>x.k==='ok').length,g=(h,L)=>L.length?`<h3 class="ie-mode">${h}</h3><div class="lt-g">${L.map(x=>`<a class="lt-t ${x.k}" href="${x.h}"><b>${x.t}</b><small>${x.s}</small></a>`).join('')}</div>`:'';
  return `<div class="vtogrow"><h2 class="sech">Barcha testlar</h2>${xswHTML('tahlil')}</div><section class="ie-skill"><div class="ie-sh"><h2 class="ie-h2" id="xs-tahlil" tabindex="-1">Listening tahlili</h2><span>${n} / ${R.length} ochiq</span></div>${g('Listening testlari',R.filter(x=>!x.u))}${g('December–January Prediction',R.filter(x=>x.u))}</section>`};
/* ---- «Bitta matn» (the big night, 23.12.2026, 3 MAIN PLATFORMS): one text of a Reading test, about 20 minutes, instead of a whole test. #/me/xona/reading/matn = the texts with their topics (the
   tag file's parts[].topic); a text opens in the player as a practice (test.html#<id>/mashq/<numbers>/matn): no attempt, no band, no km, nothing sent, the whole test stays as new as it was.
   MATN_ON=false takes it away: no switch, no texts on Asosiy. mtList: {id, p: the passage, ns, topic, last: this device's last try [when, right, questions] or null, seen: the whole test is done},
   best next first: begun and left (on), then never tried, then the longest ago; texts of tests not done yet; passage 1 before 2 and 3; MT_1 first, then the last exam tests (Keyingi qadam takes them from the start).
   A test begun and not finished gives none (runOf) */
let MATN_ON=true;   /* 28.12.2026: on, with IELTS design's look; false = everything as before (the switch in the room, the texts on Asosiy, the first step of a new student) */
const MT_1='rp10',MT_1N=13,MT_MIN=20,mtOn=()=>MATN_ON&&xsk()==='reading'&&ui.sub2==='matn';
/* begun on this device and left: answers without a check yet, or a second try still open (test.html saveState: {A, s, two: {left}}) */
const mtBegun=(u,id,n)=>{try{const o=JSON.parse(ls.get('matn:'+u+':'+id+':'+n)||'{}')||{};return Object.keys(o.A||{}).length>0||!!(o.two&&Array.isArray(o.two.left)&&o.two.left.length)}catch(e){return false}};
function mtList(D,p){const pr=pracGet(p.user.uid),dn=doneSet(p.res.concat(OB.list(p.user.uid))),out=[];
  TESTS.forEach((x,i)=>{const T=D.tests[x.id];if(x.k!=='reading'||!T||T.n!==QN(x.id)||runOf(x.id))return;
    (T.parts||[]).forEach(q=>{const l=pr[x.id+':m'+q.p],ns=[];for(let n=q.from;n<=q.to;n++)ns.push(n);out.push({id:x.id,p:q.p,ns,topic:q.topic||tileName(x)[0],last:Array.isArray(l)?l:null,seen:dn.has(x.id),on:!dn.has(x.id)&&mtBegun(p.user.uid,x.id,q.p),o:x.id===MT_1?-999:T.n===40?-i:i})})});
  return out.sort((a,b)=>b.on-a.on||(a.last?a.last[0]:0)-(b.last?b.last[0]:0)||a.seen-b.seen||a.p-b.p||a.o-b.o)}
/* the text to offer: one begun and left, else one never tried, of a test not done yet; null: none, or the topics are not here (yet) */
const mtNext=p=>{const D=MATN_ON&&qtDoc();return D&&mtList(D,p).find(m=>m.on||!m.last&&!m.seen)||null};
const mtHref=m=>`test.html#${m.id}/mashq/${m.ns.join(',')}/matn`;
/* the first step of somebody without any result (28.12.2026, 3 MAIN PLATFORMS): one text of 20 minutes before the first test of 40 questions. MT_1's first passage, questions 1 to MT_1N, known without
   the tag file, so Asosiy's red door has it at once (home.js asNextHTML). on: begun and left on this device, or its second try still open. null: a result (also one that waits for the internet), a text tried here, a test half-done,
   or a test whose time ran out with its answers inside (mtWait): the door leads there, to hand them in (home.js asNextHTML) */
const mtWait=()=>TESTS.find(x=>{if(tileState(x.id)!=='Vaqt tugagan — topshiring')return false;if(inTahlil(x.id))return true;try{return Object.values(JSON.parse(ls.get('run:'+S.uid+':'+x.id)).A).some(v=>String(v).trim())}catch(e){return false}})||null;
const mtFirst=p=>{const u=p.user.uid,on=mtBegun(u,MT_1,1);if(!MATN_ON||p.res.length||OB.list(u).length||running()||mtWait()||!TESTS.some(t=>t.id===MT_1)||!on&&Object.keys(pracGet(u)).some(k=>/:m\d+$/.test(k)))return null;
  return {id:MT_1,p:1,ns:Array.from({length:MT_1N},(_,i)=>i+1),on};
};
const mtSwHTML=on=>`<nav class="xsw mt-sw" aria-label="To‘liq test yoki bitta matn"><a href="#/me/xona/reading"${on?'':' class="on" aria-current="page"'}><b>To‘liq test</b><small>3 matn, 60 daqiqa</small></a><a href="#/me/xona/reading/matn"${on?' class="on" aria-current="page"':''}><b>Bitta matn</b><small>1 matn, ${MT_MIN} daqiqa</small></a></nav>`;
function mtHTML(p){const D=qtDoc();if((QTD&&QTD.err)||(!D&&!p.ik&&ui.off))return errHTML('Matnlar');if(!D)return '<div class="xb-e"><div class="spin"></div>Yuklanmoqda…</div>';
  const L=mtList(D,p),nx=L[0],row=m=>{const x=TESTS.find(t=>t.id===m.id),[tt,tu]=tileName(x);return `<a class="qt-s${m===nx?' on':''}" href="${mtHref(m)}"><b>${esc(m.topic)}</b><small>${[tt,tu,m.ns.length+'\u00a0savol'].filter(Boolean).map(esc).join(', ')}</small>${m.on?'<em>Davom etmoqda</em>':m.last?`<em>Oxirgi: ${+m.last[1]} / ${+m.last[2]}</em>`:''}<i aria-hidden="true">→</i></a>`};
  return `<p class="qt-note mt-nt">Natija bandga qo‘shilmaydi. Shu matn keyin o‘z testida yana chiqadi.</p>`
    +[1,2,3].map(i=>{const V=L.filter(m=>m.p===i),d=V.filter(m=>m.last).length;if(!V.length)return '';const h=navPartName('reading',i-1),c=V.length+'\u00a0ta\u00a0matn'+(d?`\u00a0· ${d}\u00a0tasi\u00a0ishlangan`:''),l=`<div class="qt-sl">${V.map(row).join('')}</div>`;
      return V.includes(nx)?`<section class="qt-g"><h2>${h} · ${c}</h2>${l}</section>`:`<details class="qt-new"><summary>${h} · ${c}</summary>${l}</details>`}).join('')}
const mtRedraw=()=>{if(ui.stab==='xona'&&(mtOn()||qsOn())){ui.meHtml=null;drawMe()}};
/* ---- «Bitta qism» (28.12.2026, the night, 3 MAIN PLATFORMS; IELTS design's look): Part 1 of a Listening test, about 6 minutes, instead of a whole test. #/me/xona/listening/qism = the parts (shared/score.js QISM); one
   opens in the player as a practice (test.html#<id>/mashq/<numbers>/qism, qsIntro there): no attempt, no band, no km, nothing sent. The list stands without the tag file; with it each part has its topic.
   QSM_ON=false takes it away: the plates and the list (the player has its own switch, QS_ON). qsList: never tried first, then the longest ago; tests not done before done ones; the exam tests from the last one, as the
   next whole test (Keyingi qadam) is taken from the first. A test begun and not finished gives none */
let QSM_ON=true;
const qsOn=()=>QSM_ON&&xsk()==='listening'&&ui.sub2==='qism';
const qsMin=x=>Math.round((x[1]-x[0])/60);
function qsList(p){const pr=pracGet(p.user.uid),dn=doneSet(p.res.concat(OB.list(p.user.uid))),D=qtDoc(),out=[];
  TESTS.forEach((x,i)=>{const q=x.k==='listening'&&QISM[x.id];if(!q||runOf(x.id))return;const l=pr[x.id+':q1'],t=((((D&&D.tests[x.id])||{}).parts||[]).find(y=>+y.from===1)||{}).topic||'';
    out.push({id:x.id,ns:Array.from({length:q[2]},(_,j)=>j+1),name:tileName(x).filter(Boolean),topic:t,min:qsMin(q),last:Array.isArray(l)?l:null,seen:dn.has(x.id),o:QN(x.id)===40?-i:i})});
  return out.sort((a,b)=>(a.last?a.last[0]:0)-(b.last?b.last[0]:0)||a.seen-b.seen||a.o-b.o)}
const qsHref=m=>`test.html#${m.id}/mashq/${m.ns.join(',')}/qism`;
const qsSwHTML=on=>`<nav class="xsw mt-sw" aria-label="To‘liq test yoki bitta qism"><a href="#/me/xona/listening"${on?'':' class="on" aria-current="page"'}><b>To‘liq test</b><small>4 qism, ~30 daqiqa</small></a><a href="#/me/xona/listening/qism"${on?' class="on" aria-current="page"':''}><b>Bitta qism</b><small>10 savol, ~6 daqiqa</small></a></nav>`;
function qsHTML(p){const L=qsList(p),row=m=>{const N=m.topic?m.name:m.name.slice(1);return `<a class="qt-s${m===L[0]?' on':''}" href="${qsHref(m)}"><b>${esc(m.topic||m.name[0])}</b><small>${[...N,m.ns.length+'\u00a0savol','~'+m.min+'\u00a0daqiqa'].map(esc).join(', ')}</small>${m.last?`<em>Oxirgi: ${+m.last[1]} / ${+m.last[2]}</em>`:''}<i aria-hidden="true">→</i></a>`};
  return `<p class="qt-note mt-nt">Natija bandga qo‘shilmaydi. Shu qism keyin o‘z testida yana chiqadi.</p><section class="qt-g"><h2>Part 1 · ${L.length}\u00a0ta\u00a0qism</h2><div class="qt-sl">${L.map(row).join('')}</div></section>`}
/* the list of one skill's tests; its heading (#xs-<skill>) takes the focus when a tap on that skill opened the room */
function listHTML(p,cur){const done=doneSet(p.res);
  return `<div class="vtogrow"><h2 class="sech">Barcha testlar</h2>${xswHTML(cur)}</div>`+[cur].map(k=>{const g=TESTS.filter(x=>x.k===k),d=g.filter(x=>done.has(x.id)).length;
    return `<section class="ie-skill"><div class="ie-sh"><h2 class="ie-h2" id="xs-${k}" tabindex="-1">${SK[k]}</h2>${mtOn()||qsOn()?'':`<span>${d} / ${g.length} ishlangan</span>`}</div>${MATN_ON&&k==='reading'?mtSwHTML(mtOn()):QSM_ON&&k==='listening'?qsSwHTML(qsOn()):''}${mtOn()?mtHTML(p):qsOn()?qsHTML(p):qtInHTML(k)+libHTML(g,p.res)}</section>`}).join('')}

/* 23.12.2026: IELTS AI's full mock (mock.html), IELTS design's card (.xf) in the place of the line under the title. MOCK_ON: false until
   mock.html is on the site (it goes live after his yes in IELTS AI), so the card never opens a missing page. The state of the mock on this
   device is IELTS AI's own note, read only: edunest_ielts:mock:<uid> = {v: 1, L, R, W, S, done}, a section is finished when its band is there */
let MOCK_ON=false;
const MOCK_S={L:'Listening',R:'Reading',W:'Writing',S:'Speaking'};
function mockHTML(uid){const m=devGet('edunest_ielts:mock:'+uid),v=m.v===1?m:null,sc={},K=Object.keys(MOCK_S);
  if(v)K.forEach(k=>{const b=bandOk((v[k]||{}).band);if(b!=null)sc[k]=b});
  const ok=K.filter(k=>sc[k]!=null),nx=v?K.find(k=>sc[k]==null):'',ov=overall(sc),N=ok.map(k=>MOCK_S[k]);
  const s=ov!=null?`Natija tayyor: taxminiy Overall ${ov.toFixed(1)}.`:!v?'To‘rt bo‘lim ketma-ket, 2 soat 45 daqiqa. Oxirida taxminiy Overall band.'
    :!N.length?`Mock ochiq. ${MOCK_S[nx]}’dan boshlang.`:`${N.length>1?N.slice(0,-1).join(', ')+' va '+N[N.length-1]:N[0]} tugadi. ${MOCK_S[nx]}’dan davom eting.`;
  return `<a class="xf" id="mockCard" href="mock.html"><b>To‘liq IELTS mock</b><small>${s}</small><i class="xf-go" aria-hidden="true">→</i>`
    +`<span class="xf-l">${K.map(k=>`<i${sc[k]!=null?' class="ok"':k===nx?' class="on"':''}>${k}<u>${MOCK_S[k].slice(1)}</u></i>`).join('')}</span></a>`}
function xonaHTML(p){return `<section class="xona" aria-labelledby="xnH"><header class="xn-h"><h1 class="pgh" id="xnH">Imtihon xonasi</h1>${MOCK_ON?'':'<p class="muted">Listening va Reading testlari: imtihon formatida va qo‘shimcha mashq. Natija test tugashi bilan chiqadi.</p>'}</header>${MOCK_ON?mockHTML(p.user.uid):''}
  ${ltOn()?ltHTML(p):listHTML(p,xsk())+speakHTML()}</section>`}
/* once per visit (shell.js me() clears ui.xsDone): the page from the top; a tap on a skill (home menu, planet place) focuses that skill's
   heading, the switch keeps the focus on itself; a redraw with fresh data in the same visit only gives the focus back */
function xonaBind(){const k=xsk();ui.gsec=k;
  document.querySelectorAll('#view .xsw a').forEach(a=>a.addEventListener('click',()=>{ui.xsSw=a.closest('.mt-sw')?2:1}));errBind(()=>{QTG=QTD=null;mtRedraw();typSoon(P,mtRedraw)});
  const f=()=>ui.xsSwOn?$(`#view .xsw${ui.xsSwOn===2?'.mt-sw':''} a.on`):ltOn()?$('#xs-tahlil'):SK[ui.sub]?$('#xs-'+k):null;
  if(ui.xsDone){const h=f();if(h&&(!document.activeElement||document.activeElement===document.body))h.focus({preventScroll:true});return}
  ui.xsDone=1;ui.xsSwOn=ui.xsSw;ui.xsSw=0;scrollTo(0,0);
  const h=f();if(h)h.focus({preventScroll:true})}
VIEWS.xona={html:xonaHTML,bind:xonaBind,data:()=>{if(mtOn()||qsOn())typSoon(P,mtRedraw)}};

/* ================= Savol turlari: practice by question type (BIG-STEPS Part 5a, 23.12.2026) =================
   #/me/turlar/<skill> = the skill's question types; #/me/turlar/<skill>/<type> = that type's sets. A set = the questions of the type in one
   part of one test, opened in the player as a practice (test.html#<id>/mashq/<numbers>/<type>): nothing is sent, no result, no band, no
   km. The types come from IELTS materials' tag file (ielts-tags.bin, the IELTS key; no answers in it: {types: {code: {en, uz, k}}, tests:
   {id: {k, n, parts: [{p, from, to, topic}], q: {n: {t, p}}}}}), never guessed from the page. The markup and the words: IELTS design's
   (9-ielts-design/notes/2026-12-23-savol-turlari.md; the look: next/theme.css). */
const qtInHTML=k=>`<a class="qt-in" href="#/me/turlar/${k}"><i class="qt-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h10M4 18h6"/><circle cx="18" cy="16" r="3"/><path d="m20.2 18.2 1.8 1.8"/></svg></i><span><b>Savol turlari bo‘yicha mashq</b><small>Bitta turni tanlang, faqat shu savollarni ishlang</small></span><em>Bandga qo‘shilmaydi</em></a>`;
/* what to do in each type: [Reading, Listening] */
const QT_D={tfng:['Gap matndagi ma’lumotga mosmi, zidmi yoki matnda bu haqda aytilmaganmi: shuni aniqlaysiz.'],
  ynng:['Gap muallifning fikriga mosmi, zidmi yoki muallif bu haqda aytmaganmi: shuni aniqlaysiz.'],
  mcq:['Bir nechta variantdan bitta to‘g‘ri javobni tanlaysiz.','Tinglab, variantlardan bitta to‘g‘ri javobni tanlaysiz.'],
  mcq_multi:['Ro‘yxatdan ikki yoki undan ko‘p to‘g‘ri javobni tanlaysiz.','Tinglab, ro‘yxatdan ikki yoki undan ko‘p to‘g‘ri javobni tanlaysiz.'],
  headings:['Har bir paragrafga uning asosiy fikrini beradigan sarlavhani tanlaysiz.'],
  match_info:['Berilgan ma’lumot qaysi paragrafda ekanini topasiz.'],
  match_feat:['Fikr yoki faktlarni ro‘yxatdagi odam, joy yoki narsa bilan moslaysiz.','Tinglab, savollarni ro‘yxatdagi variantlar bilan moslaysiz.'],
  match_end:['Gapning boshiga matnga mos keladigan davomini topasiz.'],
  sentence:['Gapdagi bo‘sh joyni matndagi so‘zlar bilan to‘ldirasiz.','Gapdagi bo‘sh joyni eshitgan so‘zlaringiz bilan to‘ldirasiz.'],
  summary:['Qisqa matndagi bo‘sh joylarni to‘ldirasiz.','Qisqa matndagi bo‘sh joylarni eshitganingiz asosida to‘ldirasiz.'],
  note:['Qaydlardagi bo‘sh joylarni matndagi so‘zlar bilan to‘ldirasiz.','Qaydlardagi bo‘sh joylarni eshitgan so‘zlaringiz bilan to‘ldirasiz.'],
  table:['Jadvaldagi bo‘sh joylarni matndagi so‘zlar bilan to‘ldirasiz.','Jadvaldagi bo‘sh joylarni eshitgan so‘zlaringiz bilan to‘ldirasiz.'],
  form:['','Anketadagi ism, raqam va boshqa ma’lumotlarni eshitib yozasiz.'],
  flow:['Jarayon sxemasidagi bo‘sh joylarni to‘ldirasiz.','Jarayon sxemasidagi bo‘sh joylarni eshitganingiz asosida to‘ldirasiz.'],
  diagram:['Rasmdagi qismlarni matndagi so‘zlar bilan nomlaysiz.','Rasmdagi qismlarni eshitganingiz asosida nomlaysiz.'],
  map:['','Tinglab, xarita yoki rejadagi joylarni topasiz.'],
  short:['Savolga matndagi so‘zlar bilan qisqa javob yozasiz.','Savolga eshitgan so‘zlaringiz bilan qisqa javob yozasiz.']};
const qtD=(c,k)=>(QT_D[c]||[])[k==='reading'?0:1]||'';
/* a type's name as ielts.org writes it (en: the tag file's); the one type with another name in Listening: «Matching», in Reading «Matching
   features» */
const typName=(c,k,en)=>c==='match_feat'&&k==='listening'?'Matching':String(en||'');
let QTG=null,QTD=null,QTT=0;   /* this visit's tag file: the promise, then the file or {err: 1}, and when it was asked for */
const qtTags=ik=>QTG||(QTT=Date.now(),QTG=loadDoc('ielts-tags',ik));
const qtGet=ik=>qtTags(ik).then(d=>{QTD=d&&d.tests&&d.types?d:{err:1}},()=>{QTD={err:1}});
const qtDoc=()=>QTD&&QTD.tests?QTD:null;
const qtRedraw=()=>{if(ui.stab==='turlar'&&location.hash.startsWith('#/me/turlar'))drawMe()};
/* the sets of type c in skill k: {id, p: the part, ns, g, last: [when, right, questions] or null}, the best next one first: g 'done' (tests this
   student has done, the longest ago first), 'extra' (the longer practice sets), 'new' (exam tests not done yet: the last ones first, as
   Keyingi qadam takes them from the start); in each the sets never practised, then the longest ago. A test begun and not finished here
   gives none (runOf): its questions stay unseen until its end. */
const QTGR=['done','extra','new'];
function qtSets(D,k,c,p){const at={},pr=pracGet(p.user.uid),out=[];
  p.res.concat(OB.list(p.user.uid)).forEach(r=>{if(at[r.test]===undefined)at[r.test]=+r.at||0});   /* newest first: a test's latest attempt; one not sent yet is done too */
  TESTS.forEach((x,i)=>{const T=D.tests[x.id];if(x.k!==k||!T||T.n!==QN(x.id)||runOf(x.id))return;
    const by={},g=at[x.id]!==undefined?'done':QN(x.id)===40?'new':'extra';
    for(let n=1;n<=T.n;n++){const q=T.q[n];if(q&&q.t===c)(by[q.p]=by[q.p]||[]).push(n)}
    Object.keys(by).forEach(pt=>{const l=pr[x.id+':'+by[pt][0]];out.push({id:x.id,p:+pt,ns:by[pt],g,last:Array.isArray(l)?l:null,o:g==='done'?at[x.id]:g==='new'?-i:i})})});
  return out.sort((a,b)=>QTGR.indexOf(a.g)-QTGR.indexOf(b.g)||(a.last?a.last[0]:0)-(b.last?b.last[0]:0)||a.o-b.o||a.ns[0]-b.ns[0])}
/* the sets to go on with by themselves: of the tests the student has done while there are any, else the extra ones; never of a test not done
   yet. qtNext = the one to practise next: one never practised, else the longest ago */
const qtOwn=S=>{const a=S.filter(s=>s.g==='done');return a.length?a:S.filter(s=>s.g==='extra')};
const qtNext=S=>{const a=qtOwn(S);return a.find(s=>!s.last)||a.slice().sort((x,y)=>x.last[0]-y.last[0])[0]||null};
/* ---- the accuracy by question type (Part 5b) ---- over the attempts that count (data.js attFirst): {listening, reading: {n: the attempts, by:
   {type: [right, questions]}, mo: {type: [right, questions this month, right, questions last month]}}, en: {type: its name}}, the types in the
   file's order. accGet: null while the tag file or a test file is missing; kept on this device (ST+'acc:'+uid, with the attempts and the month
   it is made from), so Asosiy and Tahlil open no file for it at the next visits. Fewer than 10 answers say too little: no percentage (accLv) */
let ACC=null;
const moN=t=>{const d=new Date(+t+TZO);return d.getUTCFullYear()*12+d.getUTCMonth()};
const accPc=a=>Math.round(100*a[0]/a[1]);
const accLv=a=>!a||a[1]<10?'none':accPc(a)<60?'weak':accPc(a)<80?'mid':'good';
function accMake(D,p){const o=attAll(p.user.uid),v={en:{}},M=moN(Date.now());Object.keys(D.types).forEach(c=>{v.en[c]=D.types[c].en});
  Object.keys(SK).forEach(k=>{const by={},mo={};let n=0;
    attFirst(p,k).forEach(r=>{const w=o[attId(r)],T=D.tests[r.test],m=M-moN(r.at);if(!Array.isArray(w)||!T||T.n!==QN(r.test))return;n++;const bad=new Set(w);
      for(const q in T.q){const c=T.q[q].t,ok=bad.has(+q)?0:1,b=by[c]=by[c]||[0,0],h=mo[c]=mo[c]||[0,0,0,0];b[0]+=ok;b[1]++;if(m===0||m===1){h[2*m]+=ok;h[2*m+1]++}}});
    v[k]={n,by:Object.fromEntries(Object.keys(D.types).filter(c=>by[c]).map(c=>[c,by[c]])),mo}});
  return v}
function accGet(p){const uid=p.user.uid,D=qtDoc(),F=Object.keys(SK).map(k=>attFirst(p,k)),sig=moN(Date.now())+'|'+F.map(a=>a.map(attId).join()).join('|');
  if(ACC&&ACC.uid===uid&&ACC.sig===sig&&(!D||ACC.D===D))return ACC.v;
  if(D&&F.every(a=>a.every(r=>attAll(uid)[attId(r)]!==undefined))){const v=accMake(D,p);ACC={uid,sig,v,D};devSet(ST+'acc:'+uid,{sig,v});return v}
  const c=devGet(ST+'acc:'+uid);if(c.sig!==sig||!c.v||!c.v.listening||!c.v.reading||!c.v.en)return null;
  ACC={uid,sig,v:c.v,D:null};return c.v}
/* a skill's own numbers {n, by, mo}, also while the other skill's are not ready; null while one of its attempts is not worked out yet (its test
   file did not open): half of the answers would give wrong numbers */
const accOf=(D,p,k)=>{const v=accGet(p);if(v)return v[k];const o=attAll(p.user.uid);return attFirst(p,k).some(r=>o[attId(r)]===undefined)?null:accMake(D,p)[k]};
/* a skill's types: [{c, en, q: its questions, t: in how many tests, a: [right, questions], null (no answers yet) or undefined (not known: accOf),
   pc: right ÷ questions, null under 10 answers,
   last: this device's newest practice of it [when, right, questions] or null}], the weakest first, then those without a percentage in the
   file's order */
function qtTypes(D,k,p){const n={},A=accOf(D,p,k),last={},pr=pracGet(p.user.uid);
  Object.keys(pr).forEach(q=>{const l=pr[q];if(Array.isArray(l)&&skOf(q.split(':')[0])===k&&!(last[l[3]]&&last[l[3]][0]>=l[0]))last[l[3]]=l});
  TESTS.forEach(x=>{const T=D.tests[x.id],s=new Set();if(x.k!==k||!T||T.n!==QN(x.id))return;
    for(const q in T.q){const c=T.q[q].t;(n[c]=n[c]||[0,0])[0]++;s.add(c)}s.forEach(c=>{n[c][1]++})});
  return Object.keys(D.types).filter(c=>n[c]).map(c=>{const a=A?A.by[c]||null:undefined;return {c,en:typName(c,k,D.types[c].en),q:n[c][0],t:n[c][1],a,pc:accLv(a)==='none'?null:a[0]/a[1],last:last[c]||null}})
    .sort((x,y)=>(x.pc==null)-(y.pc==null)||(x.pc||0)-(y.pc||0))}
const qtNums=ns=>{const a=ns[0],b=ns[ns.length-1];return a===b?a+'-savol':a+'–'+b+'-savollar'};
const qtHref=(s,c)=>`test.html#${s.id}/mashq/${s.ns.join(',')}/${c}`;
/* the student's own number for a type: the bar and the percentage from 10 answers on (`more` = the text after it); under 10 the first that is
   true: this device's last practice of it (a tile's: last), the answers in tests, nothing yet; '' while they are not known */
const qtAccHTML=(a,more,last)=>accLv(a)==='none'?(last?`Oxirgi mashq: ${+last[1]} / ${+last[2]}`:a===undefined?'':a&&a[1]?`Testlarda ${a[1]} ta javob`:'Hali ishlanmagan'):`<i style="--p:${accPc(a)}%"></i><b>${accPc(a)}%</b> to‘g‘ri${more||''}`;
const qtTile=(x,i,k)=>`<a class="qt-c" href="#/me/turlar/${k}/${x.c}" data-lv="${accLv(x.a)}"><span class="qt-n">${esc(x.en)}</span><span class="qt-d">${qtD(x.c,k)}</span><span class="qt-m"><b>${x.q}</b> ta savol · ${x.t} ta testda</span><span class="qt-acc">${qtAccHTML(x.a,'',x.last)}</span>${!i&&accLv(x.a)==='weak'?'<em class="qt-tag">Eng zaif</em>':''}<span class="qt-go">Mashq qilish →</span></a>`;
function qtSetHTML(s,c,D,on){const x=TESTS.find(t=>t.id===s.id),[tt,tu]=tileName(x),pt=(D.tests[s.id].parts||[]).find(q=>q.p===s.p);
  return `<a class="qt-s${on?' on':''}" href="${qtHref(s,c)}"><b>${esc(tt)} · ${navPartName(x.k,s.p-1)}</b><small>${[tu,pt&&pt.topic,qtNums(s.ns)].filter(Boolean).map(esc).join(' · ')}</small>${s.last?`<em>Oxirgi mashq: ${+s.last[1]} / ${+s.last[2]}</em>`:''}<i aria-hidden="true">→</i></a>`}
const QT_NC='<p class="qt-note">Foizlar imtihon formatidagi testlaringizdan. Mashq natijasi bandga ham, reytingga ham qo‘shilmaydi.</p>';
const QT_FT='<p class="muted">Avval testning o‘zini ishlagan ma’qul: savollarini oldindan ko‘rsangiz, natijasi haqiqiy darajangizni ko‘rsatmaydi.</p>';   /* over the extra sets and the tests not done yet */
/* the type in the address, when it has sets in this skill; else '' (the list) */
const qtCur=(k,p)=>{const D=qtDoc(),c=ui.sub2;return D&&D.types[c]&&qtSets(D,k,c,p).length?c:''};
function turlarHTML(p){const k=xsk(),D=qtDoc(),c=qtCur(k,p);
  const wrap=(h,s,b)=>`<section class="qt ${k}" aria-labelledby="qtH"><header class="xn-h"><h1 class="pgh" id="qtH">${h}</h1><p class="muted">${s}</p></header>${b}</section>`;
  if(c){const S=qtSets(D,k,c,p),A=accOf(D,p,k),a=A&&A.by[c],nx=qtNext(S),L=(g,V)=>`<div class="qt-sl" data-g="${g}">${V.map(s=>qtSetHTML(s,c,D,s===nx)).join('')}</div>`,nw=S.filter(s=>s.g==='new');
    return wrap(esc(typName(c,k,D.types[c].en)),qtD(c,k),`<div class="qt-row">${a?`<p class="qt-acc" data-lv="${accLv(a)}">${qtAccHTML(a,` · ${a[1]} tadan ${a[0]} tasi`)}</p>`:''}${QT_NC}</div>`
      +[['done','Ishlagan testlaringizdan'],['extra','Qo‘shimcha mashqlardan']].map(([g,h])=>{const V=S.filter(s=>s.g===g);return V.length?`<section class="qt-g"><h2>${h}</h2>${g==='extra'?QT_FT:''}${L(g,V)}</section>`:''}).join('')
      +(nw.length?`<details class="qt-new"${nw.length===S.length?' open':''}><summary>Hali ishlanmagan testlardan · ${nw.length}</summary>${QT_FT}${L('new',nw)}</details>`:''))}
  /* the wrong numbers of some attempts are being worked out (attSoon): the list waits for them, else a type would say "not done yet"; not for
     files that failed before (a very weak line): it comes without the numbers */
  const wait=!D||(ATJ&&attWait(p)&&!accOf(D,p,k));
  return wrap('Savol turlari','IELTS’dagi har bir savol turini alohida mashq qiling. Savollar EDUNEST testlaridan olinadi.',
    `<div class="qt-row"><nav class="xsw" aria-label="Bo‘limlar">${Object.keys(SK).map(s=>`<a href="#/me/turlar/${s}"${s===k?' class="on" aria-current="page"':''}>${SK[s]}</a>`).join('')}</nav>${QT_NC}</div>`
    +((QTD&&QTD.err)||(!D&&!p.ik&&ui.off)?errHTML('Savol turlari')
    :wait?'<div class="xb-e"><div class="spin"></div>Yuklanmoqda…</div>':`<div class="qt-list">${qtTypes(D,k,p).map((x,i)=>qtTile(x,i,k)).join('')}</div>`))}
function turlarBind(){const k=xsk(),c=qtCur(k,P);ui.gsec=k;setBack(c?'#/me/turlar/'+k:ui.dars?'#/me/dars':'#/me/xona/'+k,c?'Savol turlari':ui.dars?'Dars':'Imtihon xonasi');
  errBind(()=>{QTG=QTD=null;qtRedraw();typSoon(P,qtRedraw)})}
/* the tag file and the wrong numbers not worked out yet, in the background, then then() (also used by Tahlil and Asosiy); a tag file that did
   not open is asked for again at a later visit */
function typSoon(p,then){if(!p||!p.ik)return;if(QTD&&QTD.err&&Date.now()-QTT>3e4)QTG=QTD=null;if(!QTD)qtGet(p.ik).then(then);attSoon(p,then)}
/* a practice opened from this app leaves a note for the player in this tab (sessionStorage ST+'qtn'): the type's name, and where the sets are
   known the ones to go on with (qtOwn: [id, numbers, the test's name]): test.html's bar and its «Keyingi test» */
function qtNote(h){const m=/^test\.html#(\w+)\/mashq\/[\d,]+\/(\w+)$/.exec(h||'');if(!m||!P)return;const D=qtDoc(),k=skOf(m[1]),c=m[2];
  if(c==='matn'){ss.set('qtn',JSON.stringify({c,en:'',S:D?mtList(D,P).slice(0,12).map(s=>[s.id,s.ns,s.topic,s.p]):[]}));return}   /* one text: the next ones by their topics */
  if(c==='qism'){ss.set('qtn',JSON.stringify({c,en:'',S:qsList(P).slice(0,12).map(s=>[s.id,s.ns,s.name.join(', ')])}));return}   /* one part: the next ones by their tests */
  ss.set('qtn',JSON.stringify({c,en:typName(c,k,((D&&D.types[c])||{}).en||((accGet(P)||{}).en||{})[c]),S:D?qtOwn(qtSets(D,k,c,P)).map(s=>[s.id,s.ns,TN(s.id)]):[]}))}
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('#view a[href*="/mashq/"]');if(a)qtNote(a.getAttribute('href'))},true);
VIEWS.turlar={html:turlarHTML,bind:turlarBind,data:()=>typSoon(P,qtRedraw),nav:'xona',back:'#/me/xona',backLabel:'Imtihon xonasi'};

/* ================= IELTS 2.0: Reyting — the race (Multi-Level's, 30.11.2026; on IELTS since 02.12.2026) =================
   "Hafta poygasi" (this week, a red running track) and "Umumiy marafon" (all time, a blue one), the "Siz" card, last week's winners and
   everyone in a list. Every number comes from api-ielts v2's board: rows {n short name, T km all time, w this week, l last week, me}, wk = this
   week's Monday 00:00 in Tashkent. Ported from the Multi-Level page with IELTS data: no levels, avatars or group (initials instead), the
   "Siz" card's button = the home's "Keyingi qadam". Ties share a place; this week, 0 km = no place yet. */
const lgRows=p=>((p.board&&p.board.rows)||[]).map(r=>({n:String(r.n||'O‘quvchi'),t:+r.T||0,w:+r.w||0,l:+r.l||0,me:!!r.me}));
function lgWeek(p){const b=p.board,rows=(b&&b.rows)||[];if(!b||!b.wk||!rows.length||!rows.every(r=>typeof r.w==='number'&&typeof r.l==='number'))return null;
  const m=dnum(tday(b.wk)),t=dnum(tday(Date.now()));if(!(m>0)||t>m+6)return null;   /* saved data from a week that has ended: wait for fresh data */
  return{m,left:Math.min(7,Math.max(1,m+7-t))}}
/* sorted by km (this week: w, all time: t), then by name; equal km = the same place; this week, 0 km = no place yet */
function lgRank(rows,k){const R=rows.map(r=>Object.assign({},r,{v:+r[k]||0})).sort((a,b)=>b.v-a.v||String(a.n).localeCompare(String(b.n)));
  R.forEach((r,i)=>{r.p=k==='w'&&!r.v?0:i&&R[i-1].v===r.v?R[i-1].p:i+1});return R}
const dmD=n=>dstr(n).slice(8,10)+'.'+dstr(n).slice(5,7);
/* the time left in this week's race: days; on its last day (Sunday) hours, as the week ends on Monday 00:00 in Tashkent */
function lgLeft(w){if(w.left>1)return 'marraga '+w.left+' kun';const ms=(w.m+7)*864e5-5*36e5-Date.now();
  return ms<36e5?'marragacha 1 soatdan kam':'marragacha '+Math.ceil(ms/36e5)+' soat'}
/* who runs on the track: the first five (more when that reaches the student: up to the one just behind them); a student further
   down sees the first three, "⋮" and their own lane between the runner just ahead and the one just behind. This week only those
   with km run; a student with 0 km this week waits at the start line in the last lane */
function lgLanes(R,wk){const me=R.find(r=>r.me),C=wk?R.filter(r=>r.v>0):R.slice(),i=me?C.indexOf(me):-1;
  if(i>=0&&i<=5)return C.slice(0,Math.max(5,i+2));
  if(i>5)return [...C.slice(0,3),null,...C.slice(i-1,i+2)];
  const L=C.slice(0,5);if(me){if(C.length>5)L.push(null);L.push(me)}return L}
/* each runner is as far from the start line as their km, the leader at the finish; the lanes keep --x:0 here, lgRun() moves them */
function lgTrack(R,k,w,tabs){const wk=k==='w',L=lgLanes(R,wk),mx=Math.max(1,...R.map(r=>r.v)),any=R.some(r=>r.v>0);
  const lane=r=>{if(!r)return '<div class="lgln lggap" aria-hidden="true"><span class="lgln-n">⋮</span></div>';const x=Math.min(1,r.v/mx);
    return `<div class="lgln${r.me?' me':''}${r.p&&r.p<=3&&r.v>0?' m'+r.p:''}" role="listitem" style="--x:0" data-x="${x.toFixed(4)}" data-key="${k}:${esc(r.n)}">
      <span class="lgln-n">${r.p||'–'}</span><span class="lgtrl" aria-hidden="true"></span><span class="lgrn">${avHTML(r.n,'xs')}</span>
      <span class="lgtg ${x>.5?'l':'r'}"><b>${r.me?'<em>Siz</em>':esc(r.n)}</b><i>${wk&&r.v?'+':''}${r.v} km</i></span></div>`};
  return `<section class="lgrc ${wk?'week':'all'}" aria-label="${wk?'Hafta poygasi':'Umumiy marafon'}">
    <div class="lgrc-h"><div class="lgrc-t"><b>${wk?'Hafta poygasi':'Umumiy marafon'}</b><small>${wk?`${dmD(w.m)} – ${dmD(w.m+6)} · ${lgLeft(w)}`:'Boshidan beri bosib o‘tilgan masofa'}</small></div>${tabs}</div>
    ${wk&&!any?'<p class="lgrc-new">🏁 Yangi hafta — yangi poyga! Hamma start chizig‘ida: birinchi kilometr sizniki bo‘lsin.</p>':''}
    <div class="lgtr" role="list">${L.map(lane).join('')}</div></section>`}
/* the runners run to their places: from the start line, or from where they stood when fresh data moves them (ui.lgX, cleared when
   the student leaves the Reyting); with "reduce motion" they stand in place at once */
function lgRun(){const L=[...document.querySelectorAll('.lgln[data-x]')],tr=$('.lgtr');if(!L.length||!tr)return;const X=ui.lgX||(ui.lgX={});
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  tr.classList.add('nt');L.forEach(e=>{const k=e.dataset.key,f=still?e.dataset.x:X[k]!=null?X[k]:'0';e.style.setProperty('--x',f);if(+f===+e.dataset.x)e.classList.add('in')});
  void tr.offsetWidth;tr.classList.remove('nt');L.forEach(e=>{X[e.dataset.key]=e.dataset.x});
  requestAnimationFrame(()=>requestAnimationFrame(()=>L.filter(e=>!e.classList.contains('in')).forEach((e,i)=>setTimeout(()=>{
    e.style.setProperty('--x',e.dataset.x);e.classList.add('run');setTimeout(()=>e.classList.add('in'),1150);setTimeout(()=>e.classList.remove('run'),1300)},i*80))))}
addEventListener('hashchange',()=>{if(!/^#\/me\/liga/.test(location.hash))ui.lgX=null});   /* back on the Reyting, the runners run from the start again */
/* a change of the student's place since their last visit on this device (kept per view; this week by its Monday) */
function lgMove(k,w,me){if(!S||!me.p)return '';const key=ST+'lgpos:'+S.uid+':'+k,wk=k==='w'?w.m:0,B=ui.lgBase||(ui.lgBase={});
  if(!(k in B)){let o=null;try{o=JSON.parse(store(key)||'null')}catch(e){}B[k]=o&&o.w===wk?+o.p||0:0}
  store(key,JSON.stringify({w:wk,p:me.p}));const d=B[k]?B[k]-me.p:0;
  return d?`<small class="lgmv ${d>0?'up':'dn'}">${d>0?'▲ '+d+' o‘ringa ko‘tarildingiz':'▼ '+(-d)+' o‘ringa tushdingiz'} — oxirgi kirganingizdan beri</small>`:''}
/* the "Siz" card: place, km, the gap to the next place (the same gap as the home's "Keyingi o‘ringa"), the next test */
function lgMe(R,k,p,w){const me=R.find(r=>r.me);if(!me)return '';const wk=k==='w',n=nextTest(p.res),st=streak(p);
  const up=R.filter(r=>r.v>me.v),tg=up.length?up[up.length-1]:null;   /* R is sorted: the last one above is the nearest */
  let msg,bar='';
  if(!me.v&&wk)msg='Bu hafta hali yugurmadingiz. Bitta testni ishlang — poygaga qo‘shilasiz!';
  else if(tg){msg=`🎯 ${tg.p}-o‘ringa chiqish uchun yana <b>${tg.v-me.v} km</b> kerak`;
    bar=`<div class="lgme-bar" role="img" aria-label="${me.v} / ${tg.v} km"><i style="width:${Math.max(3,Math.min(100,Math.round(me.v/tg.v*100)))}%"></i></div>`}
  else{const tie=R.filter(r=>!r.me&&r.v===me.v).length,nx=R.find(r=>!r.me&&r.v<me.v&&r.v>0);
    msg=!me.v?'⚡ Hali hech kim yugurmagan — birinchi bo‘ling!':tie?`🏆 1-o‘rinni yana ${tie} kishi bilan baham ko‘ryapsiz. Yana 1 km — va yolg‘iz birinchisiz!`
      :`🏆 Siz ${wk?'bu hafta':'umumiy marafonda'} 1-o‘rindasiz!${nx?` ${esc(nx.n)} sizdan <b>${me.v-nx.v} km</b> ortda.`:''}`}
  return `<section class="card lgme" aria-label="Sizning o‘rningiz"><div class="lgme-pl">${me.p?`<b>${me.p}</b><small>-o‘rin</small>`:'<b>–</b><small>o‘rin yo‘q</small>'}</div>
    <div class="lgme-tx"><span class="lgme-k">${wk?'Bu hafta':'Jami'}: <b>${me.v} km</b> · <span>${R.length} kishi ichida</span>${st.cur?` · <span>🔥 ${st.cur} kun ketma-ket</span>`:''}</span><p>${msg}</p>${bar}${lgMove(k,w,me)}</div>
    <a class="btn red lgme-go" href="${testHref(n.x.id)}">${esc(n.go)} <span aria-hidden="true">→</span></a></section>`}
function lgLast(R,w){const L=R.filter(r=>r.l>0).sort((a,b)=>b.l-a.l||String(a.n).localeCompare(String(b.n))).slice(0,3);if(!L.length)return '';
  L.forEach((r,i)=>{r.lp=i&&L[i-1].l===r.l?L[i-1].lp:i+1});const mw=L.find(r=>r.me);
  return `<section class="card lglast" aria-label="O‘tgan hafta g‘oliblari"><div class="lglast-h"><b>🏅 O‘tgan hafta g‘oliblari</b><small>${dmD(w.m-7)} – ${dmD(w.m-1)}</small></div>
    <div class="lglast-g">${L.map(r=>`<div class="lgl${r.me?' me':''}"><span class="lgl-rb m${r.lp}" aria-hidden="true"></span><span class="lgl-md m${r.lp}">${r.lp}</span>${avHTML(r.n,'sm')}<b>${esc(r.n)}${r.me?' <em>Siz</em>':''}</b><span>+${r.l} km</span></div>`).join('')}</div>
    ${mw?`<p class="lglast-me">🎉 Tabriklaymiz! O‘tgan hafta ${mw.lp}-o‘rinni egalladingiz.</p>`:''}</section>`}
function lgList(R,k){const wk=k==='w';
  return `<div class="card lglist lg2"><div class="lg2-h"><b>Barcha ishtirokchilar</b><small>${R.length} kishi</small></div>${R.map((r,i)=>`<div class="lgr${r.me?' me':''}" style="--i:${Math.min(i,24)}"><span class="lgn${r.p&&r.p<=3&&r.v>0?' m'+r.p:''}">${r.p||'–'}</span>${avHTML(r.n,'sm')}<span class="lgw"><b>${esc(r.n)}${r.me?' <em>Siz</em>':''}</b></span><span class="lgt">${wk&&r.v?'+':''}${r.v}<small> km</small></span></div>`).join('')||'<div class="empty">Hali hech kim yugurmagan.</div>'}</div>`}
/* the km rules: the same as km.ts on the server (spec: km rules). 06.12.2026 (Multi-Level §62): a bar on Reyting opens them in a pop-up */
const rulesBar=()=>`<button type="button" class="card dxato lgrb" id="lgRules"><span class="dx-ic" aria-hidden="true">📋</span><span class="dx-t"><b>Reyting qoidalari</b><small>Kilometrlar qanday yig‘iladi — qisqa qilib</small></span><span class="dx-go"><span>Ochish</span><i aria-hidden="true">→</i></span></button>`;
function rulesPop(){const L=[
    ['✅','Har bir <b>to‘g‘ri javob — 1 km</b>. Bir test ko‘pi bilan 40 km beradi.'],
    ['1️⃣','Har bir testning faqat <b>birinchi urinishi</b> hisoblanadi.'],
    ['🔁','Qayta ishlash — mashq uchun: km o‘zgarmaydi. Masalan, birinchi urinishda 31 ta to‘g‘ri → 31 km; qayta ishlab 38 ta topsangiz ham 31 km qoladi.'],
    ['⏳','Birinchi urinishda <b>kamida 20 ta savolga</b> javob berilgan bo‘lishi kerak, aks holda bu test uchun km berilmaydi.'],
    ['🏁','<b>Hafta poygasi</b> har dushanba (Toshkent vaqti bilan 00:00) yangidan boshlanadi. <b>Umumiy marafon</b> — boshidan beri yig‘ilgan kilometrlar.']];
  modal(`<h3 class="rp-h">📋 Reyting qoidalari</h3><ul class="rp-l">${L.map(([i,t])=>`<li><span aria-hidden="true">${i}</span><p>${t}</p></li>`).join('')}</ul>
    <p class="muted rp-n">Reytingda boshqa o‘quvchilar faqat ism va familiyaning birinchi harfi bilan ko‘rinadi (masalan, “Aziza T.”).</p>`,[{t:'Tushunarli',cls:'red'}]);
  const bg=[...document.querySelectorAll('.modal-bg')].pop();if(bg)bg.classList.add('mblur','mtall','mrules')}
function ligaHTML(p){
  if(!p.board)return `<h1 class="pgh">Reyting</h1>${lastFetch||ui.off?errHTML('Reyting'):'<div class="loading" style="margin-top:40px"><div class="spin"></div>Yuklanmoqda…</div>'}`;   /* 28.12.2026: with the button (and the browser's «online», shell.js errHTML) */
  const w=lgWeek(p),k=w&&store(ST+'lgv:'+S.uid)!=='t'?'w':'t',R=lgRank(lgRows(p),k);
  const tabs=w?`<div class="seg lgseg" role="tablist" aria-label="Reyting davri">${[['w','Bu hafta'],['t','Umumiy']].map(([v,l])=>`<button type="button" role="tab" data-lgv="${v}" class="${k===v?'on':''}" aria-selected="${k===v}">${l}</button>`).join('')}</div>`:'';
  return `<h1 class="pgh">Reyting</h1>
  <p class="muted lgsub">EDUNEST IELTS o‘quvchilari. Kilometrlar faqat to‘g‘ri javoblar uchun beriladi.${w?' Har dushanba yangi haftalik poyga boshlanadi.':''}</p>
  ${rulesBar()}${lgTrack(R,k,w,tabs)}${lgMe(R,k,p,w)}${k==='w'?lgLast(R,w):''}${lgList(R,k)}`}
function ligaBind(){const rt=$('#view .qt-err button');if(rt)rt.onclick=()=>{lastFetch=0;route()};const lrb=$('#lgRules');if(lrb)lrb.onclick=()=>{sfx('open');rulesPop()};
  document.querySelectorAll('#view [data-lgv]').forEach(b=>b.onclick=()=>{if(b.classList.contains('on'))return;sfx('tap');store(ST+'lgv:'+S.uid,b.dataset.lgv);ui.meHtml=null;drawMe()});
  lgRun()}
VIEWS.liga={html:ligaHTML,bind:ligaBind};

/* ================= IELTS 2.0: the "Tahlil" tab (Multi-Level's, 02.12.2026) =================
   Per skill, from the student's own results only: the band of every result in time order (a line from 2 results), the last / best /
   average band, the average right answers and minutes, the average right answers per part with the weakest part named, the next test. */
const pcCls=p=>p>=80?'g':p>=50?'y':'r';
const barHTML=pc=>`<span class="skb"><b class="${pcCls(pc)}" style="width:${Math.max(3,pc)}%"></b></span>`;
/* a day and a time in Tashkent: 02.12 · 14:05 · 02.12.2026 */
const okT=t=>!!t&&isFinite(+t);
const dmT=t=>{if(!okT(t))return '';const d=tday(+t);return d.slice(8,10)+'.'+d.slice(5,7)};
const hmT=t=>okT(t)?new Date(+t+TZO).toISOString().slice(11,16):'';
const dmyT=t=>{if(!okT(t))return '';const d=tday(+t);return d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4)};
/* 7 → "7", 7.666… → "7.7" */
const n1=v=>Math.abs(v-Math.round(v))<1e-9?String(Math.round(v)):v.toFixed(1);
const PNM={listening:'Part',reading:'Passage'};

/* a small line chart (SVG, no library; Multi-Level's, unchanged): pts = [{l:label, v:value, t:tooltip}] */
function lineChart(pts,o){o=o||{};const W=640,H=200,pl=34,pr=o.bands&&o.bands.length?46:14,pt=16,pb=28,n=pts.length;if(!n)return '';
  const min=o.min!=null?o.min:Math.min(...pts.map(p=>p.v)),max=o.max!=null?o.max:Math.max(1,...pts.map(p=>p.v));const sp=max-min||1;
  const X=i=>n===1?(pl+W-pr)/2:pl+i*(W-pl-pr)/(n-1),Y=v=>pt+(H-pt-pb)*(1-(v-min)/sp);
  const line=pts.map((p,i)=>`${i?'L':'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  const area=`${line} L${X(n-1).toFixed(1)},${H-pb} L${X(0).toFixed(1)},${H-pb} Z`;const id='lg'+Math.random().toString(36).slice(2,7);
  const grid=(o.grid||[min,min+sp/2,max]).map(v=>`<line x1="${pl}" x2="${W-pr}" y1="${Y(v)}" y2="${Y(v)}" class="cgl"/><text x="${pl-6}" y="${Y(v)+4}" text-anchor="end" class="ctx">${Math.round(v)}${o.unit||''}</text>`).join('');
  const bands=(o.bands||[]).map(([v,l])=>`<line x1="${pl}" x2="${W-pr}" y1="${Y(v)}" y2="${Y(v)}" class="cbd"/><text x="${W-pr+7}" y="${Y(v)}" dy=".35em" text-anchor="start" class="cbl">${l}</text>`).join('');
  const step=Math.max(1,Math.ceil(n/8));
  const lbl=pts.map((p,i)=>i===n-1||(i%step===0&&n-1-i>=step)?`<text x="${X(i)}" y="${H-8}" text-anchor="middle" class="ctx">${esc(p.l)}</text>`:'').join('');
  const dots=pts.map((p,i)=>`<circle cx="${X(i)}" cy="${Y(p.v)}" r="${n>24?2.5:4}" class="cdot"><title>${esc(p.l)}: ${esc(p.t||Math.round(p.v)+(o.unit||''))}</title></circle>`).join('');
  const last=pts[n-1];
  return `<svg class="lchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label||'Grafik')}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--cc)" stop-opacity=".32"/><stop offset="1" stop-color="var(--cc)" stop-opacity="0"/></linearGradient></defs>
    ${grid}${bands}<path d="${area}" fill="url(#${id})"/><path d="${line}" class="cln"/>${dots}${lbl}
    <text x="${Math.min(X(n-1),W-pr-4)}" y="${Math.max(12,Y(last.v)-10)}" text-anchor="end" class="cval">${esc(last.t||Math.round(last.v)+(o.unit||''))}</text></svg>`}
/* the band scale: up to 9, from the lowest whole band shown (at most 4) */
const bandC=(pts,label)=>{const lo=Math.max(0,Math.min(4,Math.floor(Math.min(...pts.map(p=>p.v)))));return {min:lo,max:9,grid:[lo,Math.round((lo+9)/2),9],label}};

/* one skill's results, oldest first */
const skRes=(p,k)=>p.res.filter(r=>skOf(r.test)===k).slice().sort((a,b)=>(a.at||0)-(b.at||0));
/* the average right answers per part, over the results whose part counts fit PSZ; the weakest = the lowest share (ties: all of them;
   all parts equal: none). A test whose parts have other sizes (PSZT, 02.12.2026: Reading 27 = 14 + 13 + 13) is left out here only. */
function partAvg(k,R){const Z=PSZ[k],s=Z.map(()=>0);let n=0;
  R.forEach(r=>{if(pszOf(r.test).join()!==Z.join())return;const q=Array.isArray(r.parts)?r.parts.map(Number):[];if(q.length!==Z.length||q.some((v,i)=>!(v>=0&&v<=Z[i])))return;n++;q.forEach((v,i)=>s[i]+=v)});
  if(!n)return null;
  let from=1;const rows=Z.map((z,i)=>{const x={i:i+1,from,to:from+z-1,z,avg:s[i]/n,pc:s[i]/n/z};from+=z;return x});
  const lo=Math.min(...rows.map(x=>x.pc)),hi=Math.max(...rows.map(x=>x.pc));
  rows.forEach(x=>x.weak=hi-lo>1e-9&&x.pc-lo<1e-9);
  return {n,rows}}
function partsHTML(k,d,v2){if(!d)return '';const W=d.rows.filter(x=>x.weak);
  return `<h3 class="tl-h3">${k==='reading'?'Matnlar':'Qismlar'} <small>${d.n} ta test bo‘yicha o‘rtacha to‘g‘ri javob</small></h3><div class="tlp">${d.rows.map(x=>`<div class="tlp-r${x.weak?' weak':''}"><span class="tlp-l"><b>${PNM[k]} ${x.i}${x.weak?' <i class="tlp-tag w">Eng zaif</i>':''}</b><small>${x.from}–${x.to}-savollar</small></span>${barHTML(Math.round(x.pc*100))}<em>${n1(x.avg)}<small class="of">/${x.z}</small></em></div>`).join('')}</div>
    ${W.length?`<div class="tlw"><b>Eng zaif ${W.length>1?'qismlar':'qism'}: ${W.map(x=>PNM[k]+' '+x.i).join(', ')}</b><small>O‘rtacha ${W.map(x=>n1(x.avg)+' / '+x.z).join(', ')} to‘g‘ri javob (${Math.round(W[0].pc*100)}%). Keyingi testda shu ${W.length>1?'qismlarga':'qismga'} ko‘proq e’tibor bering.</small>${v2?'<a class="btn red" href="#/me/xato">Xatolarimni ko‘rish <span aria-hidden="true">→</span></a>':''}</div>`
      :'<p class="tlw ok"><span aria-hidden="true">✓</span> Barcha qismlarda o‘rtacha natija bir xil.</p>'}
    ${d.n===1?'<p class="muted tl-note">Bu bitta test natijasi. Aniqroq xulosa uchun yana testlar ishlang.</p>':''}`}
/* the next test of this skill: an unfinished one, else the first new one (newTest: 40-question first), else the one with the lowest
   best band */
function tlNext(k,res){const run=running();if(run&&run.k===k)return {x:run,go:'Davom ettirish'};
  const done=doneNow(res),L=TESTS.filter(x=>x.k===k),x=newTest(k,done);
  if(x)return {x,go:L.some(t=>done.has(t.id))?'Keyingi test':'Boshlash'};
  return {x:L.filter(t=>bestOf(res,t.id)).sort((a,b)=>+bestOf(res,a.id).band-+bestOf(res,b.id).band)[0]||L[0],go:'Qayta ishlash'}}
const tlHead=(k,sub)=>`<div class="tls-h"><span class="dsi" aria-hidden="true">${SKI[k]}</span><div><h2>${SK[k]}</h2><small>${sub}</small></div></div>`;
const avgN=a=>a.reduce((s,v)=>s+v,0)/a.length;
function tlSkill(k,p){const R=skRes(p,k),L=TESTS.filter(x=>x.k===k),done=L.filter(x=>R.some(r=>r.test===x.id)).length,nx=tlNext(k,p.res);
  const wrap=h=>`<section class="card tls" id="tl-${k}" style="--sc:${SKC[k]}">${h}<a class="tl-ai tl-next" href="${testHref(nx.x.id)}">${nx.go}: ${esc(TN(nx.x.id))} <span aria-hidden="true">→</span></a></section>`;
  const head=tlHead(k,`${R.length} ta natija · ${done} / ${L.length} test ishlangan`);
  if(!R.length)return wrap(head+`<p class="muted tl-empty">Hali ${SK[k]} natijasi yo‘q.</p>`);
  const B=R.map(r=>+r.band||0),l=R[R.length-1],Q=R.map(r=>+r.raw*40/QN(r.test)).filter(v=>v>=0),M=R.map(r=>+r.mins).filter(v=>v>0);
  let h=head+`<div class="tls-n"><div><b>${band1(l.band)}</b><span>oxirgi</span></div><div><b>${band1(Math.max(...B))}</b><span>eng yaxshi</span></div><div><b>${avgN(B).toFixed(1)}</b><span>o‘rtacha</span></div></div>`;
  const meta=[Q.length?`✓ O‘rtacha <b>${n1(avgN(Q))} / 40</b> to‘g‘ri javob`:'',M.length?`⏱ o‘rtacha <b>${Math.round(avgN(M))} daqiqa</b>`:''].filter(Boolean);
  if(meta.length)h+=`<p class="tl-meta">${meta.join(' · ')}</p>`;
  const pts=R.filter(r=>okT(r.at)).map(r=>({l:dmT(r.at),v:+r.band||0,t:'Band '+band1(r.band)+' · '+(+r.raw||0)+'/'+QN(r.test)}));
  if(pts.length>1)h+=`<div class="cwrap" style="--cc:${SKC[k]}">${lineChart(pts,bandC(pts,SK[k]+' natijalari'))}</div>`;
  return wrap(h+partsHTML(k,partAvg(k,R),p.v2))}
/* ---- the accuracy by question type (BIG-STEPS Part 5b, 23.12.2026; the markup and the words: IELTS design's,
   notes/2026-12-23-savol-turlari.md §3) ---- the student's own answers only (xona.js accGet), the weakest first, then the types with fewer
   than 10 answers. With numbers in both skills: a Listening | Reading switch in the card, the skill with the weakest type first (ui.qaK: the
   one tapped). qaMo: this month against last month (accGet's mo), only with at least 10 answers in both; what such a badge means is said once,
   under the intro, with the first badge's own number */
const qaMo=m=>{if(!m||m[1]<10||m[3]<10)return '';const d=Math.round(100*m[0]/m[1])-Math.round(100*m[2]/m[3]);return d?`<small class="qa-mo${d<0?' dn':''}">${d>0?'+':'−'}${Math.abs(d)}%</small>`:''};
function qaHTML(p){const A=accGet(p),K=A?Object.keys(SK).filter(k=>Object.keys(A[k].by).length):[];if(!K.length)return '';
  const pc=a=>a[1]<10?9:a[0]/a[1],lo=k=>Math.min(...Object.values(A[k].by).map(pc)),k=K.includes(ui.qaK)?ui.qaK:K.slice().sort((a,b)=>lo(a)-lo(b))[0],B=A[k].by,t='mtihon formatidagi testlaringizdan. Eng zaifi birinchi.',C=Object.keys(B).sort((x,y)=>pc(B[x])-pc(B[y])),
    mo=(C.map(c=>qaMo(A[k].mo[c])).find(Boolean)||'').replace(/<[^>]+>/g,'');
  return `<section class="card qa" aria-labelledby="qaH"><h2 id="qaH">Savol turlari bo‘yicha</h2><p class="muted">${K.length>1?'I'+t:SK[k]+': i'+t}</p>${mo?`<p class="muted">${mo} kabi belgi: o‘tgan oyga nisbatan o‘zgarish.</p>`:''}${K.length>1?`<nav class="xsw" aria-label="Bo‘limlar">${K.map(s=>`<a href="#/me/tahlil/${s}" data-k="${s}"${s===k?' class="on" aria-current="true"':''}>${SK[s]}</a>`).join('')}</nav>`:''}
    <ol class="qa-l">${C.map(c=>{const a=B[c],v=accLv(a);
      return `<li><a class="qa-r" href="#/me/turlar/${k}/${c}" data-lv="${v}"><span class="qa-n">${esc(typName(c,k,(A.en||{})[c]))}${qaMo(A[k].mo[c])}</span><span class="qa-b"><i style="--p:${v==='none'?0:accPc(a)}%"></i></span><span class="qa-v"><b>${a[0]}</b> / ${a[1]}</span>${v==='none'?'<em class="qa-t">Ma’lumot kam</em>':v!=='weak'?'':a[1]>=20?'<em class="qa-t">Zaif joy</em>':'<em class="qa-t p">Zaif bo‘lishi mumkin</em>'}</a></li>`}).join('')}</ol></section>`}
/* the switch: the card alone changes, in its place */
function qaBind(){document.querySelectorAll('#view .qa .xsw a').forEach(a=>a.onclick=e=>{e.preventDefault();if(a.classList.contains('on'))return;const was=qaHTML(P);ui.qaK=a.dataset.k;const h=qaHTML(P);$('#view .qa').outerHTML=h;if(ui.meHtml)ui.meHtml=ui.meHtml.replace(was,()=>h);qaBind();const b=$('#view .qa .xsw a.on');if(b)b.focus({preventScroll:true})})}
function tahlilHTML(p){return `<h1 class="pgh">Tahlil</h1><p class="muted lgsub">Barcha raqamlar faqat sizning natijalaringizdan hisoblanadi.</p>${xatoCard(p)}${weekHTML(p)}${skillsHTML(p)}${qaHTML(p)}
  <nav class="tl-nav" aria-label="Ko‘nikmalar">${Object.keys(SK).map(k=>`<a href="#/me/tahlil/${k}" data-k="${k}" style="--sc:${SKC[k]}"><span class="dsi" aria-hidden="true">${SKI[k]}</span>${SK[k]}</a>`).join('')}</nav>
  ${Object.keys(SK).map(k=>gwHTML(p,k,k)+tlSkill(k,p)).join('')}`}
/* an element's place on the page, wherever its card is in the fade-in (.anim moves each card up 14 px) */
const topY=e=>{let y=0;for(;e;e=e.offsetParent)y+=e.offsetTop;return y};
/* a skill's place: its way to the goal, else its card, right under the top bar */
function tlGo(k){const el=$('#gw-'+k)||$('#tl-'+k);if(el)setTimeout(()=>scrollTo({top:topY(el)-$('#stBar').offsetHeight-12,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),60)}
/* #/me/tahlil/<skill> opens at that skill (not when the fresh results draw the page again under a student who has begun to scroll); its button
   again (the same address: no hashchange) scrolls there too */
function bindTahlil(){ringAnim();qaBind();if(SK[ui.sub]&&!ui.tlStay&&TLM<=(ui.tlAt||0))tlGo(ui.sub);
  document.querySelectorAll('#view .tl-nav a').forEach(a=>a.onclick=e=>{if(location.hash==='#/me/tahlil/'+a.dataset.k){e.preventDefault();tlGo(a.dataset.k)}})}
/* the numbers by question type come a moment after the page (the first visit after a new test): a student who has moved on meanwhile stays
   where they are */
let TLM=0;['wheel','touchmove','keydown'].forEach(e=>addEventListener(e,()=>{TLM=Date.now()},{passive:true}));
function tlLate(){if(ui.stab!=='tahlil'||!location.hash.startsWith('#/me/tahlil'))return;
  const top=()=>Object.fromEntries(['.dweek','.dsk','.tl-nav','#tl-listening','#tl-reading'].map(q=>[q,$('#view '+q)]).filter(x=>x[1]).map(([q,e])=>[q,topY(e)-scrollY]));
  const moved=TLM>(ui.tlAt||0),a=top(),q=Object.keys(a).filter(x=>a[x]<120).pop();ui.tlStay=moved;drawMe();ui.tlStay=false;
  if(moved&&q){const b=top()[q];if(b!=null&&Math.abs(b-a[q])>1)scrollBy({top:b-a[q],behavior:'instant'})}}
VIEWS.tahlil={html:tahlilHTML,bind:bindTahlil,data:()=>{if(attAny(P)&&!accGet(P))typSoon(P,tlLate)}};
/* ---------- Dars xonasi (#/me/dars): the page of the "Dars" tab, and everything around the one-card player (IELTS - WORK - JS, 23.12.2026,
   «5 savol · 4 daqiqa»): the room's doors, the red door for Asosiy, the guest's first five, a friend's question, and what is kept.
   The player (fx/karta.js), the ice (fx/yoriq.js) and the questions load at the first tap, their look (css/karta.css) with the view: KARTA_SRC = {karta, yoriq, css, bank} holds
   their addresses (savol/make.py writes it at the build; the visitor's page savol/ and the private page put the loaded parts into KARTA_NOW). Without either the tab stays as it was:
   it opens Asosiy (shell.js me()). KARTA_ON=false switches everything off.
   Kept on this device only: edunest_ielts:krt:<uid> = {c: {"<card>": {l step, d day it comes back, c day of the last check}}, r: {"<kind>": {ids, res, d its day}},
   d: {"<kind>": the day of the last finished round ("qadam" = of the last finished lesson)}, q: {n, t, o},
   n: {"<kind>": [[day, how many come back from that day on], …]}} (n: krtCount; q = a lesson opened: qadamTap; r = a round that is not finished; ids only, never texts; a pair in «Bir xilmi» = "=<id>"). A guest's own is krt:mehmon; it moves to the student at the
   sign-in (darsKeep). A round never touches band, km, the ranking or a test's result. ---------- */
self.KARTA_SRC=self.KARTA_SRC||{karta:new URL('js/karta.js?v=39bdfe6b0f',document.baseURI).href,yoriq:new URL('js/yoriq.js?v=1540b8d3d3',document.baseURI).href,css:new URL('css/karta.css?v=19aaf157df',document.baseURI).href,bank:new URL('js/savollar.json?v=cbdcae878b',document.baseURI).href,sfx:new URL('ovoz/sfx.js?v=2286b2ee3d',document.baseURI).href,qadam:new URL('qadam/',document.baseURI).href,joy:["l1","l2","l3","l5","l6","l7","l8","l9","l10","lp1","lp2","lp3","lp4","lp5","lp6","lp7","lp8","lp9","lp10","lp11","lp12","lp13","lp14","lp15","lp16","lp17","lp18","lp19","lp20","lp21","lp22","lp23","lp24","lp25","lp26","l27","lp28","lp29","lp30"],tuzoq:true,words:["rp3-43-2","rp5-29-3","rp6-27-1","rp2-18-1","rp7-35-2","r1-5-1","r1-21-1","r5-32-1","r6-19-3","r8-31-1","r1-14-1","r6-8-2"],lt:1};
const KARTA_ON=true,DARS_K=[['savol','5 savol','Gapni matndan tekshiring'],['juft','Parafraz','Boshqa so‘z, bir xil ma’no'],['teng','Bir xilmi, teskarimi?','Ikki iborani solishtiring']];
const KRT={},krtKey=(kind,id)=>(kind==='teng'?'=':'')+id;
const krtGet=uid=>{if(!KRT[uid]){const o=devGet(ST+'krt:'+uid);const ob=x=>x&&typeof x==='object'?x:{};KRT[uid]={c:ob(o.c),r:ob(o.r),d:ob(o.d),n:ob(o.n)};if(ob(o.q).t)KRT[uid].q=o.q}return KRT[uid]};   /* held here too: a browser that keeps nothing still remembers while the page is open */
const krtSave=uid=>devSet(ST+'krt:'+uid,krtGet(uid));
const kartaIs=()=>KARTA_ON&&!!(self.KARTA_NOW||self.KARTA_SRC);
/* the look (css/karta.css), once, as soon as the view is there: the room, the red door and the cards «Yuklanmoqda…» and «Savollar ochilmadi» need it before
   the first round. A lost line: the next tap tries again */
let KARTA_L=null,KARTA_P=null;
function kartaLook(){if(self.KARTA_NOW||!self.KARTA_SRC)return Promise.resolve();
  return KARTA_L||(KARTA_L=new Promise((ok,no)=>{const l=document.createElement('link');l.rel='stylesheet';l.href=KARTA_SRC.css;l.onload=ok;l.onerror=()=>{l.remove();KARTA_L=null;no(new Error('css'))};document.head.append(l)}))}
/* the player, the ice and the questions, once, at the first tap; a lost line: the next tap tries again */
function kartaLoad(){if(self.KARTA_NOW)return Promise.resolve(self.KARTA_NOW);const U=self.KARTA_SRC;
  return KARTA_P||(KARTA_P=Promise.all([fetchRetry(U.karta).then(()=>import(U.karta)),fetchRetry(U.yoriq).then(()=>import(U.yoriq)).catch(()=>null),fetchRetry(U.bank).then(r=>r.json()),kartaLook().catch(()=>{})])
    .then(([k,fx,bank])=>Object.assign({fx,bank},{kartaRun:k.kartaRun,kartaPick:k.kartaPick,kartaStep:k.kartaStep,kartaTrap:k.kartaTrap})).catch(e=>{KARTA_P=null;throw e}))}
/* 28.12.2026: the locked bank of word pairs (IELTS materials' ready/rounds: 1,308 pairs out of the Reading tests, with their Uzbek meaning; ielts-rounds.bin, the IELTS key). KARTA_SRC.words (savol/make.py
   WORDS) = the ids of pairs the teacher took out; not there = switched off. The two word rounds take first the pairs of the Reading tests this student has finished: words they have met, and nothing of a test
   they have not opened. Behind them, and for everybody without such a test, the open pairs. The file (440 KB) is asked for only when there is such a test, in the room already; a round waits four seconds
   for it at most (and for the key, which comes with the student's data), then it begins with the open pairs. A failed load (WORDS_F): the next round tries again. bank.apart (savol/apart.txt) = lines
   «a b c»: a never in one round with b or with c, a second answer would fit (no, fx/karta.js fits) */
let WORDS=null,WORDS_P=null,WORDS_F=false;
const wordsMe=uid=>{const p=typeof P!=='undefined'?P:null;return self.KARTA_SRC&&KARTA_SRC.words&&p&&p.user&&p.user.uid===uid&&Array.isArray(p.res)?p:null};
const wordsTests=p=>{const T=new Set(p.res.concat(typeof OB!=='undefined'?OB.list(p.user.uid):[]).map(r=>r.test));return new Set(TESTS.filter(t=>t.k==='reading'&&T.has(t.id)).map(t=>t.id))};
function wordsLoad(uid){const p=wordsMe(uid);if(WORDS||!p||!p.ik||!wordsTests(p).size)return Promise.resolve();
  return WORDS_P||(WORDS_P=Promise.resolve(loadDoc('ielts-rounds',p.ik,8000)).then(d=>{const off=new Set(KARTA_SRC.words);WORDS=d.pairs.filter(x=>x&&x.id&&x.test&&x.a&&x.b&&x.uz&&!off.has(x.id));WORDS_F=false}).catch(()=>{WORDS_F=true}).then(()=>{WORDS_P=null}))}
async function wordsWait(uid,ms=4000){if(WORDS||!wordsMe(uid)||!wordsTests(wordsMe(uid)).size)return;const nap=ms=>new Promise(r=>setTimeout(r,ms));
  for(;wordsMe(uid)&&!wordsMe(uid).ik&&ms>0&&navigator.onLine!==false;ms-=100)await nap(100);
  await Promise.race([wordsLoad(uid),nap(Math.max(ms,500))])}
/* the player's things with this student's pairs in them */
const wordsIn=(K,uid)=>{const p=WORDS&&wordsMe(uid),T=p&&wordsTests(p),L=T?WORDS.filter(x=>T.has(x.test)):[],N={};if(!L.length)return K;
  (K.bank.apart||[]).forEach(l=>{const[a,...r]=l.split(' ');r.forEach(b=>{(N[a]=N[a]||[]).push(b);(N[b]=N[b]||[]).push(a)})});
  return Object.assign({},K,{words:true,bank:Object.assign({},K.bank,{pairs:L.map(x=>({id:x.id,a:x.a,b:x.b,uz:x.uz,lvl:x.level,opp:x.opp?1:0,near:!!x.near,no:N[x.id]})).concat((K.bank.pairs||[]).map(x=>Object.assign({},x,{lvl:10+(+x.lvl||1)})))})})};
/* the days: what comes back today, what was seen. 25.12.2026: a round takes what comes back in this order: the missed ones first, the last day's before older ones, of one day in the order they were missed
   (krtPut), then the others. So nothing that is missed later that day (after «Yana 5 ta») takes the place of a card whose «ertaga» was said already */
function krtDue(uid,kind,day){const o=krtGet(uid).c,miss=[],due=[],seen={};Object.keys(o).forEach(k=>{if((k[0]==='=')!==(kind==='teng'))return;const id=k.replace(/^=/,''),x=o[k];seen[id]=x.c||0;if(x.l<4&&x.d<=day)(x.l?due:miss).push([id,x.d])});
  return {due:miss.sort((a,b)=>b[1]-a[1]).concat(due).map(x=>x[0]),seen}}
/* an answer: a missed card goes to the end of the notes, once a day */
function krtPut(s,k,x){const y=s.c[k];if(!x.l&&!(y&&!y.l&&y.d===x.d))delete s.c[k];s.c[k]=x}
/* how many of a kind come back in one round, for the words at the doors and about tomorrow. A round cannot take all that is due (one question a text, no two pairs with a common word), so it is counted
   while the questions are here (kartaPick, back), after every answer, for each day something becomes due, and kept. Not counted yet (notes of an older version): 0, not a word */
function krtCount(uid,K){const s=krtGet(uid),was=s.n||{},known=K.words||!(self.KARTA_SRC&&KARTA_SRC.words)?null:new Set((K.bank.pairs||[]).concat(K.bank.cards||[]).map(c=>c.id));s.n={};DARS_K.forEach(([kind])=>{const ids=krtDue(uid,kind,1e9).due;
    if(known&&kind!=='savol'&&was[kind]&&ids.some(id=>!known.has(id))){s.n[kind]=was[kind];return}   /* pairs of the locked bank, and it is not here: their number stays as it was counted (with WORDS off they never come again: not counted) */
    const D=[...new Set(ids.map(id=>s.c[krtKey(kind,id)].d))].sort((a,b)=>a-b);
    s.n[kind]=D.map(d=>[d,K.kartaPick(K.bank,{kind,n:5,due:krtDue(uid,kind,d).due,back:true}).length])})}
const krtBack=(uid,kind,day)=>{const L=krtGet(uid).n[kind];return Array.isArray(L)?L.reduce((k,[d,n])=>d<=day?n:k,0):0};
const krtTm=uid=>kartaIs()?DARS_K.reduce((n,[k])=>n+krtBack(uid,k,darsDay()+1),0):0;
/* a round left in the middle goes on; one of an older day only while nothing has come back since: else a new round begins, with those (what was answered is kept) */
const krtOpen=(uid,kind)=>{const r=krtGet(uid).r[kind];return r&&Array.isArray(r.ids)&&Array.isArray(r.res)&&r.res.length&&r.res.length<r.ids.length&&(r.d===darsDay()||!krtBack(uid,kind,darsDay()))?r:null};
/* a round with pairs of the locked bank (their ids begin with the test's, r1-…; the open ones: w1, o1). krtSay = the round the door may promise to go on with: not while those pairs cannot be opened */
const krtLocked=r=>!!r&&r.ids.some(id=>/^rp?\d/.test(id));
const krtSay=(uid,kind)=>{const r=krtOpen(uid,kind);return krtLocked(r)&&!(self.KARTA_SRC&&KARTA_SRC.words&&(WORDS||!WORDS_F))?null:r};
/* what a guest did today or yesterday goes with the sign-in (older answers may be somebody else's on a shared phone); the student's own days win */
function darsKeep(uid){const g=krtGet('mehmon'),o=krtGet(uid),new_=x=>x>=darsDay()-1,own=Object.keys(o.c).length;let n=0;Object.keys(g.c).forEach(k=>{if(!o.c[k]&&new_(g.c[k].c)){o.c[k]=g.c[k];n++}});
  if(n)o.n=!own&&n===Object.keys(g.c).length?g.n:{};   /* counted again at the next round */
  const D=Object.keys(g.d).filter(k=>new_(g.d[k])&&!(o.d[k]>=g.d[k]));D.forEach(k=>{o.d[k]=g.d[k]});   /* the day, also when every question was known already */
  if(n)Object.keys(g.r).forEach(k=>{if(!krtOpen(uid,k)&&krtOpen('mehmon',k))o.r[k]=g.r[k]});if(n||D.length)krtSave(uid);
  KRT.mehmon={c:{},r:{},d:{},n:{}};krtSave('mehmon');return n}
/* a round of this kind was finished today */
const darsDone=(uid,kind)=>krtGet(uid).d[kind||'savol']===darsDay();

const darsDay=()=>revDay(Date.now()),darsCalm=()=>{const l=document.documentElement.dataset.lite;return !!(self.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)||(!!l&&l!=='off')};   /* less motion, or the site's light version (app/lite.js writes "off" for full motion) */
const darsSum=res=>{const k=res.filter(x=>x==='ok').length,n=res.length;return k===n?(n===5?'Beshtasini ham topdingiz.':'Hammasini topdingiz.'):k?`${n} tadan ${k}\u00A0tasini topdingiz.`:`Bu safar ${n} ta tuzoq bilan tanishdingiz.`};
/* the small sounds of the player (shared/score.js ovoz): they load after the first card is there. The header's switch belongs to the site's older clicks (app/sound.js, off at first); «off» on
   either one makes everything quiet */
const darsSfx=()=>self.OVOZ_SRC||(self.KARTA_SRC&&KARTA_SRC.sfx)||'',darsSnd={sound:ovoz,speaker(b){ovozBtn(b,darsSfx());b.addEventListener('click',()=>setTimeout(()=>{if(typeof SND!=='undefined'&&SND.on&&self.Sfx&&!Sfx.on)SND.toggle()},0))}};
/* 24.12.2026 (fresh eyes on the live pages): whose page this is; what the underlined words do; what to do in the two word games: said once, on the first card. 25.12.2026: what the three answers
   mean (the words of Savol turlari, app/xona.js QT_D) comes first, the underlined words then wait for the second card (fx/karta.js kartaHint): the first card stays as short as it was.
   Who gets them is decided once, in darsRound (first); the front page's build changes that place by its exact words (next/front/front_page.py: its one question is no round yet) */
const DARS_BRAND='EDUNEST · IELTS READING',DARS_HINT='Tagi chizilgan so‘zni bosing: tarjimasi chiqadi.',DARS_KEY='TRUE:\u00A0matnga\u00A0mos. FALSE:\u00A0matnga\u00A0zid. NOT\u00A0GIVEN:\u00A0matnda bu\u00A0haqda\u00A0aytilmagan.',DARS_TASK={juft:'Ma’nosi bir xilini toping.',teng:'Ma’nosi bir\u00A0xilmi, teskarimi?'};
/* all right in the end, but not at the first press: said as it was, and the trap in that question gets its name (one wrong press does not prove that it was the trap) */
const darsFell=(cards,f)=>{const c=cards.filter(x=>f.includes(x.id)&&x.trapName);return c.length>1?`${c.length} tasini ikkinchi urinishda topdingiz.`:c.length?`Bittasini ikkinchi urinishda topdingiz. Undagi tuzoq: “${c[0].trapName}”.`:''};
/* 28.12.2026: the end of a round that caught somebody: the trap's name, its line, and the red button to the short lesson of this kind of question (qadam/?tur=tfng: all cards of «5 savol» are T/F/NG).
   null = nobody caught, or the switch is off (savol/make.py TUZOQ, QADAM_DOORS): the end as before */
const darsTrap=(K,cards,res,uid)=>{const t=self.KARTA_SRC&&KARTA_SRC.tuzoq?K.kartaTrap(cards,res):'',q=qadamIs();return t&&q?{trap:t,lead:res.includes('ok')?'Siz\u00A0tushgan\u00A0tuzoq:':'Shulardan\u00A0biri:',line:((cards.find(x=>x.trapName===t)||{}).trapLine||'').replace(/NOT GIVEN/g,'NOT\u00A0GIVEN'),main:['3 daqiqalik darsni ochish',()=>{if(uid)qadamTap(uid);location.href=q.u+'&tur=tfng'}]}:null};
/* the lesson is another page. Whoever comes back with the Back button finds that end again, also when the browser did not keep the page: the round is noted for this tab when it ends (trapPut) and
   looked at once, by the first round of a page that Back opened right here (trapGet); any new round forgets it. {uid, d: day, ids, res, f} */
let trapBack=(()=>{try{return (!!self.KARTA_NOW||/^#\/me\/dars\/savol/.test(location.hash))&&performance.getEntriesByType('navigation')[0].type==='back_forward'}catch(e){return false}})();
const trapPut=x=>{try{if(x)sessionStorage.setItem(ST+'tuzoq',JSON.stringify(x));else sessionStorage.removeItem(ST+'tuzoq')}catch(e){}};
const trapGet=uid=>{const on=trapBack&&self.KARTA_SRC&&KARTA_SRC.tuzoq;trapBack=false;if(!on)return null;try{const x=JSON.parse(sessionStorage.getItem(ST+'tuzoq'));return x&&x.uid===uid&&x.d===darsDay()&&Array.isArray(x.ids)&&Array.isArray(x.res)&&x.ids.length===x.res.length?x:null}catch(e){return null}};
let DARS_RUN=null;
const darsStop=()=>{if(DARS_RUN){DARS_RUN.destroy();DARS_RUN=null}document.body.classList.remove('kp-on')};
function darsErr(box,again){box.innerHTML='<div class="kp-err" role="alert"><p>Savollar ochilmadi. Internetni tekshirib, qayta urinib ko‘ring.</p><button class="kp-next" type="button">Qayta urinish</button></div>';box.querySelector('button').onclick=again}
/* one round of a student or a guest in an empty box. o = {uid, kind, who, line, onClose, end(res, cards, K) → the end's words and buttons} */
async function darsRound(box,o){const again=()=>darsRound(box,o);let K;box.innerHTML='<div class="kp-wait" role="status">Yuklanmoqda…</div>';
  try{K=await kartaLoad()}catch(e){if(box.isConnected)darsErr(box,again);return}
  if(o.kind!=='savol')await wordsWait(o.uid,krtLocked(krtOpen(o.uid,o.kind))?9000:4000);K=wordsIn(K,o.uid);   /* for a round that was left with such pairs: longer */
  if(!box.isConnected)return;
  const S0=krtGet(o.uid),day=darsDay(),first=o.kind==='savol'&&(o.who!=='user'||Object.keys(S0.c).length<2)?DARS_HINT:'',old=o.kind==='savol'?trapGet(o.uid):null,r=old||krtOpen(o.uid,o.kind);if(o.kind==='savol')trapPut();let cards=r?K.kartaPick(K.bank,{kind:o.kind,ids:r.ids}):[],at=r?r.res.length:0,res=r?r.res.slice():[];
  /* the bank did not come: the round that was left is kept as it is, and this one (open pairs) is only in the page (side); its answers are noted as always */
  let side=null;if(!r||cards.length!==r.ids.length){side=r&&!K.words&&krtLocked(r)&&wordsMe(o.uid)?{}:null;cards=K.kartaPick(K.bank,Object.assign({kind:o.kind,n:5},krtDue(o.uid,o.kind,day)));at=0;res=[];if(!side){S0.r[o.kind]={ids:cards.map(c=>c.id),res:[],d:day};krtSave(o.uid)}}
  if(!cards.length){darsErr(box,again);return}
  if(DARS_RUN)DARS_RUN.destroy();if(o.who==='user')document.body.classList.add('kp-on');   /* not before: until the question is there, the header and the menu are the way out */
  DARS_RUN=K.kartaRun(box,{cards,paras:K.bank.p||[],norm,at,res,who:o.who,line:o.line||(DARS_TASK[o.kind]?i=>i===at?DARS_TASK[o.kind]:'':undefined),brand:o.who==='user'?'':DARS_BRAND,key:first?DARS_KEY:'',hint:first,fx:K.fx,calm:darsCalm,night:o.night,onClose:o.onClose,focus:o.focus,...darsSnd,under:o.ask&&K.yoz?(c,v)=>K.yoz.yozQator(()=>K.yoz.yozSavol({gap:c.text,mine:v})):null,   /* «Bu savolda xato bormi?» (fx/yozish.js, savol/make.py YOZISH) */
    onAnswer(c,ok,tries,all){const s=krtGet(o.uid),k=krtKey(o.kind,c.id);krtPut(s,k,K.kartaStep(s.c[k],ok,darsDay()));krtCount(o.uid,K);const r=side||s.r[o.kind];if(r){r.res=all.slice();if(!ok||tries>1)r.f=(r.f||[]).concat(c.id)}if(all.length>=cards.length)s.d[o.kind]=darsDay();krtSave(o.uid);if(all.length>=cards.length&&o.uid!=='mehmon')workDays(o.uid)},
    end(all){const s=krtGet(o.uid),was=old&&at===cards.length,f=((was?old:side||s.r[o.kind])||{}).f||[];if(!was&&!side){delete s.r[o.kind];krtSave(o.uid)}const e=o.end(all,cards,K,f);if(e.trap)trapPut({uid:o.uid,d:darsDay(),ids:cards.map(c=>c.id),res:all,f});return e}})}
const darsAgain=(box,o)=>()=>darsRound(box,Object.assign({},o,{focus:true}));

/* a student: from Asosiy's red door or from the room */
function darsUser(box,kind,uid){const o={uid,kind,who:'user',night:document.body.classList.contains('dark'),onClose:()=>{location.hash='#/me/dars'},
    end:(res,L,K,f)=>{const no=L.filter((c,i)=>res[i]==='no').map(c=>c.id),back=no.length,T=back?K.kartaPick(K.bank,{kind,n:5,due:krtDue(uid,kind,darsDay()+1).due,back:true}):[],Z=kind==='savol'?darsTrap(K,L,res,uid):null;   /* the day only when tomorrow's round surely takes them all */
      if(Z)return {h:darsSum(res),...Z,p:[Z.line,`${back} tasi ${no.every(x=>T.includes(x))?'ertaga':'yana'} qaytadi.`],more:[['Yana 5 ta',darsAgain(box,o)],['Dars xonasi',()=>{location.hash='#/me/dars'}]]};
      return {h:darsSum(res),p:[back?`${back} tasi ${no.every(x=>T.includes(x))?'ertaga':'yana'} qaytadi.`:kind!=='savol'?'':f.length?darsFell(L,f):'Bu safar tuzoqqa tushmadingiz.'],main:['Yana 5 ta',darsAgain(box,o)],more:[['Dars xonasi',()=>{location.hash='#/me/dars'}]]}}};
  return darsRound(box,o)}
/* a guest's first five. o = {save(): to the sign-in, share(card, fell), uid: somebody who is signed in here: their own days, save() = home} */
function darsGuest(box,{save,share,uid}){const o={uid:uid||'mehmon',kind:'savol',who:'guest',ask:true,line:i=>i?'':'IELTS’da qaysi tuzoqqa tushasiz?',
    end:(res,cards,K,f)=>{const t=K.kartaTrap(cards,res),all=res.every(x=>x==='ok'),k=all?cards.findIndex(x=>f.includes(x.id)):res.indexOf('no'),c=cards[k<0?cards.length-1:k],Z=darsTrap(K,cards,res,uid),Y=K.yoz&&!uid?[['Ustozga yozish',e=>K.yoz.yozOch(K.yoz.yozBesh(res,t),e.currentTarget)]]:[];   /* the message stands ready in a box; the visitor sends it in Telegram */
      if(Z)return {h:darsSum(res),...Z,p:[Z.line],more:uid?[['Yana 5 ta',darsAgain(box,o)],['Do‘stimga yuborish',()=>share(c,true)],['Asosiy sahifa',save]]:[['Natijani saqlash',save],...Y,['Yana 5 ta',darsAgain(box,o)],['Do‘stimga yuborish',()=>share(c,true)]]};
      return {h:darsSum(res),p:[all?(k<0?'Bu safar tuzoqqa tushmadingiz.':darsFell(cards,f)):t?`Bu safar siz “${t}” tuzog‘iga tushdingiz.`:'',t?(cards.find(x=>x.trapName===t)||{}).trapLine:''],...(uid?{main:['Yana 5 ta',darsAgain(box,o)],more:[['Do‘stimga yuborish',()=>share(c,k>=0)],['Asosiy sahifa',save]]}:{main:['Natijani saqlash',save],more:[...Y,['Do‘stimga yuborish',()=>share(c,k>=0)],['Yana 5 ta',darsAgain(box,o)]]})}}};
  return darsRound(box,o)}
/* a friend's link (savol/#<id>): that very question; then five of their own */
async function darsFriend(box,id,{five,share,uid}){const again=()=>darsFriend(box,id,{five,share,uid}),me=uid||'mehmon';let K;try{K=await kartaLoad()}catch(e){if(box.isConnected)darsErr(box,again);return}
  if(!box.isConnected)return;const cards=K.kartaPick(K.bank,{kind:'savol',ids:[id]});if(!cards.length){five();return}
  if(DARS_RUN)DARS_RUN.destroy();
  DARS_RUN=K.kartaRun(box,{cards,paras:K.bank.p||[],norm,who:'friend',brand:DARS_BRAND,key:DARS_KEY,hint:DARS_HINT,line:'Do‘stingiz shu savolni yubordi. Topa olasizmi?',fx:K.fx,calm:darsCalm,...darsSnd,
    onAnswer(c,ok,tries){DARS_RUN.fell=!ok||tries>1;const s=krtGet(me);krtPut(s,c.id,K.kartaStep(s.c[c.id],ok,darsDay()));krtCount(me,K);krtSave(me)},tail:[['Yana 5 ta',five],['Do‘stimga yuborish',()=>share(cards[0],DARS_RUN.fell)]]})}
/* the words and the address of a question for a friend */
const darsMsg=(id,fell)=>({text:fell?'Men shu savolda tuzoqqa tushdim. Sen-chi?':'Men bu tuzoqqa tushmadim. Sen-chi?',url:new URL(self.KARTA_NOW?'./':'savol/',document.baseURI).href+'#'+encodeURIComponent(id)});
/* the phone's own share sheet; a browser without one: Telegram's share page */
async function darsShare(c,fell){const m=darsMsg(c.id,fell);if(navigator.share)try{await navigator.share(m);return}catch(e){if(e&&e.name==='AbortError')return}
  const u='https://t.me/share/url?url='+encodeURIComponent(m.url)+'&text='+encodeURIComponent(m.text);if(!self.open(u,'_blank'))location.href=u}

/* the room: rows only for what works (a kind without enough cards has no row) */
const darsRow=(uid,[k,t,s],i)=>{const r=krtSay(uid,k);return `<li${i?'':' class="kp-1"'}><a class="kp-door${i?'':' on'}" href="#/me/dars/${k}" data-k="${k}"><b>${t}</b><small>${r?`${r.res.length+1}-savoldan davom etasiz`:s}</small></a></li>`};
/* the shelf of the short Reading lessons «Qadam-baqadam» (3 MAIN PLATFORMS' own page qadam/; KARTA_SRC.qadam, savol/make.py QADAM_DOORS): one card that leads there. The page keeps its own note on
   this device, qadam-1 = {done: {"<lesson>": times}, at: [when, of the last 60 finished ones]}: how many of the eight are done */
const qadamIs=()=>{const u=self.KARTA_SRC&&KARTA_SRC.qadam;if(!u)return null;const d=devGet('qadam-1').done||{},n=['tfng','ynng','headings','info','match','gaps','choice','short'].filter(k=>d[k]).length;
  return {u:u+'?from=ielts',n,s:!n?'Ko‘ring, keyin yeching':n<8?`${n} / 8 dars tugadi`:'Hamma darslar tugadi'}};
const darsQadam=()=>{const q=qadamIs();return q?`<li><a class="kp-door" href="${q.u}" data-k="qadam"><b>Qadam-baqadam</b><small>${q.s}</small></a></li>`:''};
/* 25.12.2026: that note belongs to the phone, not to a student. So a tap on a door to the lessons keeps the moment t and how many were finished until then, n (qadamTap; the planet's door too: app/globe.js).
   Before the days are counted (data.js actDays), before the door and before the next tap, each lesson finished since that moment gives its own day (workDays; d.qadam = the last one). The note stays, however old,
   until the sign-out (qadamOut: what comes after it may be somebody else's). An old page still in the browser's cache notes no time: then the day of the tap, unless that is older than yesterday and was looked
   at since (o) */
const qadamN=()=>Object.values(devGet('qadam-1').done||{}).reduce((a,b)=>a+(+b||0),0);
const qadamAt=()=>{const a=devGet('qadam-1').at;return Array.isArray(a)?a.map(Number).filter(t=>t>0):[]};
function qadamTap(uid){qadamSeen(uid);krtGet(uid).q={n:qadamN(),t:Date.now()};krtSave(uid)}
function qadamSeen(uid){const s=krtGet(uid),q=s.q;if(!q)return;const N=qadamN(),D=darsDay(),U=qadamAt().filter(t=>t>=q.t),T=U.filter(t=>revDay(t)<=D),L=T.length?T:!U.length&&N>q.n&&!q.o&&revDay(q.t)<=D?[q.t]:[];   /* a time that has not come (the phone's date was ahead) is no day */
  if(L.length){s.d.qadam=Math.max(s.d.qadam||0,...L.map(revDay));s.q=T.length?{n:N,t:Math.max(...T)+1}:{n:N,t:Date.now(),o:1}}else if(!q.o&&revDay(q.t)<D-1)q.o=1;else return;
  krtSave(uid);new Map(L.map(t=>[revDay(t),t])).forEach(t=>workDays(uid,t))}
function qadamOut(uid){qadamSeen(uid);const s=krtGet(uid);if(s.q){delete s.q;krtSave(uid)}}
/* 26.12.2026 (the teacher: «this dars tab needs to have others too»): what else there is to learn with on the site, each as one more door of the same size; the red one spans the row (li.kp-1). A door only for what is
   there and switched on. Xatolarim says how many wait today (xPlan), Muzobod how many of its seven places are awake (globe.js muzDoor; a button: it opens the card, as on the planet). [data-k, where, name, line] */
const xatoLine=n=>n>0?`Bugun ${n} ta xato kutmoqda`:'Xato javoblaringiz bir joyda';
/* its number is worked out a moment later: a review done on another device, or the tests' files not read on this one yet */
function darsLate(){const e=P&&$('.kp-door[data-k=xato] small');if(e)e.textContent=xatoLine(xPlan(P).n);if(P&&$('.kp-room.hr'))drawMe()}
function darsMore(p){if(!VIEWS.xona)return '';   /* the trial page sinov5: this room without the rest of the site */
  const n=VIEWS.xato&&p.v2?xPlan(p).n:-1,m=typeof MUZ_ON!=='undefined'&&MUZ_ON?muzDoor().n:-1;
  return [VIEWS.turlar&&['turlar','#/me/turlar','Savol turlari','Bitta turni mashq qiling'],
    n>=0&&['xato','#/me/xato','Xatolarim',xatoLine(n)],
    joyTests().length&&['eshit','#/me/dars/eshit','Shu joyni eshitish','Xatongizni audiodan toping'],
    ltTests().length&&['ltahlil','#/me/xona/tahlil','Listening tahlili','Javobning joyi va sababi'],
    VIEWS.tahlil&&['tahlil','#/me/tahlil','Tahlil','Zaif joylaringizni ko‘ring'],
    ['bugun','bugun/','Bugungi savol','Har kuni bitta savol'],
    m>=0&&['muz','','Muzobod',!m?'Yozib shaharni uyg‘oting':m<7?`${m} / 7 joy uyg‘oq`:'Butun shahar uyg‘oq'],
    ['guide','#/guide','Listening qo‘llanmasi','Ustozning o‘z usuli']].filter(Boolean)
    .map(([k,h,t,s])=>`<li><${h?`a class="kp-door" href="${h}"`:'button class="kp-door" type="button" aria-haspopup="dialog"'} data-k="${k}"><b>${t}</b><small>${s}</small></${h?'a':'button'}></li>`).join('')}
/* «Shu joyni eshitish» (26.12.2026; the scene itself: fx/joy.js in the test page): the Listening tests that have it (KARTA_SRC.joy, savol/make.py), each with what waits there. A test that is not done leads to the
   test: nothing of its answers is shown or played */
const joyTests=()=>self.KARTA_SRC&&KARTA_SRC.joy||[],ltTests=()=>self.KARTA_SRC&&KARTA_SRC.lt?joyTests():[];   /* ltTests: those with «Listening tahlili» (the exam room's third tab, app/xona.js) */
function hearRows(p){const uid=p.user.uid,lg=revGet(uid);return joyTests().filter(id=>TESTS.some(t=>t.id===id)).map(id=>{const R=p.res.filter(r=>r.test===id),r=attRet(R)||R[0];if(!r||!ansN(r))return {id,h:'test.html#'+id,k:'new',s:'Avval testni ishlang'};
  const F=xFix(uid,r,lg),w=attAll(uid)[attId(r)],ns=Array.isArray(w)?attPl(r,w):w,all=Array.isArray(ns)?ns.length:Math.max(0,(attOk(r)?QN(id):ansN(r))-(+r.raw||0)),n=Array.isArray(ns)?ns.filter(q=>!F.has(q)).length:Math.max(0,all-F.size);
  return !all?{id,h:'',k:'ok',s:attOk(r)?'Hammasi to‘g‘ri edi':'Javob berganlaringiz to‘g‘ri edi'}:{id,h:'test.html#'+id+'/eshit',k:n?'wait':'ok',s:n?`${n} ta joy kutmoqda`:'Hammasi tuzatilgan'}})}
const hearList=p=>`<section class="kp-room hr"><h1>Shu joyni eshitish</h1><p class="hr-l">Xato javob bergan joyingizni audiodan eshitasiz, keyin o‘zingiz yozasiz.</p><ol class="hr-ts">${hearRows(p).map(x=>`<li><${x.h?`a class="hr-t ${x.k}" href="${x.h}"`:`div class="hr-t ${x.k}"`}><b>${esc(NM(x.id))}</b><small>${x.s}</small></${x.h?'a':'div'}></li>`).join('')}</ol></section>`;
const darsRoom=(p,has)=>`<section class="kp-room"><h1>Dars</h1><ul class="kp-doors">${DARS_K.filter(x=>!has||has(x[0])).map((x,i)=>darsRow(p.user.uid,x,i)).join('')}${darsQadam()}${darsMore(p)}</ul></section>`;
/* the first small step not done today, in this order (25.12.2026; before it a test of 40 questions came right after the five): the five questions, Parafraz, «Bir xilmi, teskarimi?», a lesson of
   «Qadam-baqadam» (while one of the eight is new). {h: link, b: name, s: a line, a: more attributes}; null = all done, or switched off: Asosiy shows the next test */
function darsStep(uid){if(!kartaIs())return null;qadamSeen(uid);
  const x=DARS_K.find(([k])=>!(self.KARTA_NOW&&KARTA_NOW.has&&!KARTA_NOW.has(k))&&!darsDone(uid,k));
  if(x){const [k,b,s]=x,r=krtSay(uid,k),five=k==='savol',n=krtBack(uid,k,darsDay());return {h:'#/me/dars/'+k,b:five?'5 savol · 4 daqiqa':b,s:r?`${r.res.length+1}-savoldan davom etasiz`:n?`${n} ta savol qaytdi`:five?'':s,a:''}}
  const q=qadamIs();return q&&q.n<8&&!darsDone(uid,'qadam')?{h:q.u,b:'Qadam-baqadam',s:q.s,a:' data-k="qadam"'}:null}
/* Asosiy's one red door to it, in the place and with the shape of the old «Keyingi qadam» (.as-next) */
const darsDoor=x=>`<a class="as-next kp-home" href="${x.h}"${x.a}><span class="as-nt"><b>${x.b}</b></span><small>${x.s}</small><i aria-hidden="true">→</i></a>`;
/* on a slow line the room waits for its look (three seconds at most): it never stands there bare */
function darsBare(){const r=$('.kp-room');if(!r||self.KARTA_NOW)return;const show=()=>{r.style.visibility=''};r.style.visibility='hidden';kartaLook().then(show,show);setTimeout(show,3000)}
const darsKind=()=>DARS_K.some(x=>x[0]===ui.sub)?ui.sub:'',darsHear=()=>ui.sub==='eshit'&&joyTests().length>0;
/* the player's box is the same text at every draw, so fresh data in the background never touch a running round (drawMe) */
if(kartaIs()){kartaLook().catch(()=>{});VIEWS.dars={html:p=>darsKind()?'<div class="kp-box" id="kpBox"></div>':darsHear()?hearList(p):darsRoom(p,self.KARTA_NOW&&KARTA_NOW.has),
    bind(){const k=darsKind();if(k)darsUser($('#kpBox'),k,P.user.uid);else{darsStop();darsBare();const m=$('.kp-door[data-k=muz]');if(m)m.onclick=()=>muzOpen()}if(typeof setBack==='function')setBack(k||darsHear()?'#/me/dars':null,'Dars')},
    data:()=>{if(P)wordsLoad(P.user.uid);if(attAny(P)&&!darsKind()){revSoon(P,darsLate);attSoon(P,darsLate)}}};
  addEventListener('hashchange',()=>{if(!/^#\/me\/dars\/\w/.test(location.hash))darsStop()});
  addEventListener('click',e=>{if(typeof S!=='undefined'&&S&&e.target.closest&&e.target.closest('a[data-k="qadam"]'))qadamTap(S.uid)},true)}

/* ================= IELTS 2.0: the "Profil" tab (Multi-Level's, 02.12.2026) =================
   Name, Telegram and the day the student joined, km; days of work in a row (🔥) and their calendar (25.12.2026: data.js actDays); the band of every result;
   all results, newest first, with "Qayta ishlash" and, on the latest attempt of a test when the server sent its answers (api-ielts v2),
   "Ko‘rib chiqish" (test.html#<id>/review shows the latest attempt); the email and password way in (23.12.2026: a card that comes when the
   server says whether there is an email); this device's sound and vibration; "Hisobdan chiqish".
   No avatars, levels or gifts: IELTS has none. */
const jMs=v=>{const n=typeof v==='number'?v:Date.parse(v||'');return isFinite(n)&&n>0?n:0};
/* the calendar of the days of work: the last `weeks` weeks, Monday to Sunday, this week last (Multi-Level's, by Tashkent days) */
function heatHTML(days,weeks){const set=new Set(days),now=tday(Date.now()),end=dnum(now),wd=new Date(now+'T12:00:00Z').getUTCDay(),last=end+(6-((wd+6)%7));
  const first=last-weeks*7+1,inside=days.filter(s=>{const n=dnum(s);return n>=first&&n<=end}).length;let cols='';
  for(let w=0;w<weeks;w++){let c='';for(let d=0;d<7;d++){const n=first+w*7+d,s=dstr(n);c+=`<i class="${n>end?'fu':set.has(s)?'on':''}" title="${s}"></i>`}cols+=`<span>${c}</span>`}
  return `<div class="heatw"><div class="heatl" aria-hidden="true"><span>Du</span><span></span><span>Ch</span><span></span><span>Ju</span><span></span><span>Ya</span></div><div class="heat" role="img" aria-label="Mashq kunlari: ${inside} kun">${cols}</div></div>
    <div class="heatk" aria-hidden="true"><i class="on"></i> mashq kuni</div>`}
/* the last 7 days: 🔥 on a day of work (Multi-Level's) */
function weekStrip(days){const set=new Set(days),end=dnum(tday(Date.now()));let h='';
  for(let n=end-6;n<=end;n++){const s=dstr(n),wd=new Date(s+'T12:00:00Z').getUTCDay();h+=`<span class="wk ${set.has(s)?'on':''} ${n===end?'td':''}"><i>${set.has(s)?'🔥':n===end?'·':''}</i><small>${WD[wd]}</small></span>`}
  return `<div class="wks">${h}</div>`}
/* "Ovoz va tebranish": this device's FEEL settings (Multi-Level's; keys edunest_ielts:snd / :hap). Redesign Task 21: Ovozlar is SND's
   switch (the headers' too), off until switched on, and names the site's three sounds */
function fxHTML(){const row=(id,on,t,d)=>`<label class="fxrow" data-press><span class="fxt"><b>${t}</b><small>${d}</small></span><input type="checkbox" class="fxsw" role="switch" id="${id}"${on?' checked':''}></label>`;
  return `<h2 class="sech">Ovoz va tebranish</h2><div class="card fxset">${row('fxSnd',SND.on,'🔊 Ovozlar','Muz yorilishi, kristall jarangi va tugmalar ovozi')}${FEEL.canHaptic()?row('fxHap',FEEL.get('hap'),'📳 Tebranish','Tugma bosilganda telefon yengil tebranadi'):''}</div>`}
function bindFx(){const s=$('#fxSnd'),h=$('#fxHap');
  if(s)s.onchange=()=>{if(s.checked!==SND.on)SND.toggle()};
  if(h)h.onchange=()=>{FEEL.set('hap',h.checked);if(h.checked)FEEL.haptic('success')}}
function profHTML(p){const u=p.user||{},nm=u.name||(S&&S.name)||'',R=p.res,days=actDays(p),st=streak(p),today=days.includes(tday(Date.now())),km=kmMe(p),bs=bests(R),jt=jMs(u.joined),dn=doneSet(R);
  const pts=R.filter(r=>okT(r.at)).slice().reverse().map(r=>({l:dmT(r.at),v:+r.band||0,t:TN(r.test)+' · Band '+band1(r.band)}));
  const seen=new Set(),rows=R.map(r=>{const t=TESTS.find(x=>x.id===r.test),latest=!seen.has(r.test);seen.add(r.test);
    const rev=!!(t&&latest&&p.v2&&r.ans&&typeof r.ans==='object'&&Object.keys(r.ans).length);
    return `<div class="rrow"><span class="rsc ${pcCls(Math.round((+r.raw||0)/QN(r.test)*100))}">${band1(r.band)}</span><span class="rtx"><b>${esc(TN(r.test))}</b><small>${okT(r.at)?dmyT(r.at)+' '+hmT(r.at)+' · ':''}${+r.raw||0}/${QN(r.test)} to‘g‘ri${+r.mins>0?' · '+Math.round(+r.mins)+' daqiqa':''}</small>${t?`<span class="rlk">${inTahlil(t.id)?`<a href="${testHref(t.id)}">Tahlil olami</a>`:`<a href="test.html#${t.id}">Qayta ishlash</a>${rev?`<a href="test.html#${t.id}/review">Ko‘rib chiqish</a>`:''}`}</span>`:''}</span></div>`}).join('');
  return `<section class="pfh"><span class="pfav">${avHTML(nm,'xl')}</span>
    <div class="pfn"><h1>${esc(nm)}</h1><div class="st-meta">${u.tgu?`<span>${esc(u.tgu)}</span>`:''}${jt?`<span>📅 ${dmyT(jt)} dan beri</span>`:''}</div></div>
    ${km?`<a class="pfx" href="#/me/liga" aria-label="Reyting: ${km.T} km, ${km.place}-o‘rin"><b>${km.T}</b><small>km · ${km.place}-o‘rin</small></a>`:''}</section>
  <section class="card pfs"><div class="pfsh"><div class="flame ${st.cur?'on':''}">🔥${st.cur?`<b>${st.cur}</b>`:''}</div>
    <div><h2>${st.cur?st.cur+' kun ketma-ket':'Ketma-ket kunlar'}</h2><p class="muted">${today?'Bugungi kun sanaldi ✓':WORK_T}</p>
      ${days.length?`<div class="pfst2"><span>🏅 Eng uzun: <b>${st.best} kun</b></span><span>📅 Jami: <b>${days.length} kun</b></span></div>`:''}</div></div>
    ${weekStrip(days)}</section>
  <h2 class="sech">Natijalarim</h2>
  <div class="pft">
    <div class="card"><b>${TESTS.filter(x=>dn.has(x.id)).length}<small>/${TESTS.length}</small></b><span>test ishlangan</span></div>
    <div class="card"><b>${R.length}</b><span>jami natija</span></div>
    <div class="card"><b>${bs.listening?band1(bs.listening.band):'–'}</b><span>Listening · eng yaxshi</span></div>
    <div class="card"><b>${bs.reading?band1(bs.reading.band):'–'}</b><span>Reading · eng yaxshi</span></div>
  </div>
  <div class="card pfc"><h3>Band natijalari <small>barcha testlar, vaqt bo‘yicha</small></h3>${pts.length>1?`<div class="cwrap" style="--cc:#E3101F">${lineChart(pts,bandC(pts,'Band natijalari'))}</div>`:`<p class="muted empty">${pts.length?'Yana bitta test ishlasangiz,':'Test ishlaganingiz sari'} natijalaringiz shu yerda chiziq bo‘lib chiqadi.</p>`}</div>
  <div class="card pfc"><h3>Mashq kunlari <small>oxirgi 12 hafta</small></h3>${heatHTML(days,12)}</div>
  <h2 class="sech">Barcha natijalar</h2>
  ${R.length?`<div class="card rlist">${rows}</div>`:'<div class="card sec"><p class="muted" style="margin:0">Hali natija yo‘q. Birinchi testni ishlang: natijangiz shu yerda chiqadi.</p></div>'}
  ${fxHTML()}
  <button class="btn ghost big pfmaq" id="pfMaq" type="button">✨ Maqtanish</button>
  <button class="btn ghost big pfout" id="pfOut" type="button">Hisobdan chiqish</button>`}
function bindProf(){bindFx();const m=$('#pfMaq');if(m)m.onclick=()=>filmShow(m);const b=$('#pfOut');if(b)b.onclick=()=>modal('<h3>Hisobdan chiqasizmi?</h3>',[{t:'Yo‘q'},{t:'Ha, chiqish',cls:'red',f:out}])}
/* «Email bilan kirish» (23.12.2026): an email and a password for the same account, beside Telegram. The server is asked once a visit (imget;
   ui.em = {u: the student, e: the email or ''}); no answer, or a server older than this: no card. The forms: body.html krForm, krBind; the
   markup and the texts: 9-ielts-design/notes/2026-12-23-email-kirish.md, 5 */
async function emData(){const uid=S.uid;
  if(ui.em&&ui.em.s&&ui.em.f!==ui.flow)ui.em=null;   /* a save was sent and its answer never came to this page: the server knows */
  if(!ui.em||ui.em.u!==uid){const q=ui.em={u:uid};let j=null;try{j=await cget({action:'imget',id:uid,t:S.t})}catch(e){}
    if(ui.em!==q)return;if(!j||!j.ok){ui.em=null;return}q.e=j.email||''}
  const q=ui.em,a=$('#view .fxset');if(q.e===undefined||!a||$('#krC'))return;const h=a.previousElementSibling;
  if(q.c&&q.f===ui.flow){h.before(...q.c);return}   /* fresh results drew the page again: the same card goes back, with what was typed in it */
  h.insertAdjacentHTML('beforebegin','<h2 class="sech">Email bilan kirish</h2><section class="card kr kr-p" id="krC"></section>');
  const c=h.previousElementSibling;q.c=[c.previousElementSibling,c];q.f=ui.flow;emDraw()}
/* the card: what it is for, or the email; form = the fields in the button's place. foc: the student pressed something here, the focus stays in the card */
function emDraw(form,foc){const c=$('#krC'),e=ui.em.e;
  if(!form){c.innerHTML=e?`<p class="kr-me"><b>${esc(e)}</b><span>Email va parol bilan kirish yoqilgan.</span></p><button class="btn ghost" type="button">O‘zgartirish</button>`
      :'<p>Telegram ochilmasa, saytga email va parol bilan kirasiz. Natijalaringiz shu hisobda qoladi.</p><button class="btn red" type="button">Email qo‘shish</button>';
    const b=c.querySelector('.btn');b.onclick=()=>emDraw(1);if(foc)b.focus({preventScroll:true});return}
  c.innerHTML=krForm(krMail(e)+(e?krPw('krO','Hozirgi parol','current-password')+krPw('krP','Yangi parol (o‘zgarmasa, bo‘sh qoldiring)','new-password'):krPw('krP',KR_NEW,'new-password')),
    '<div class="kr-2"><button class="btn red" type="submit">Saqlash</button><button class="btn ghost" id="krX" type="button">Bekor qilish</button></div>')+(e?krLn(['#/login/unutdim','Hozirgi parolni unutdim']):'');
  const O=$('#krO'),N=$('#krP');$('#krX').onclick=()=>{if(!c.querySelector('[aria-busy]'))emDraw(0,1)};if(e)c.querySelector('.kr-ln a').onclick=()=>{ui.krE=e};
  krBind(c.querySelector('form'),{busy:'Saqlanmoqda…',opt:e?N:null,T:{bad:'Hozirgi parol noto‘g‘ri.',taken:'Bu email boshqa hisobda ishlatilgan.'},F:{bad:'krO'},
    body:()=>{ui.em.s=1;return Object.assign({action:'imadd',id:S.uid,t:S.t,email:krV('krE'),pw:N.value||O.value},e?{old:O.value}:{})},   /* no new password: the current one stays */
    /* no new password was typed, and the server says «too short» or «too easy»: the current one is wrong (nobody has such a one). Only when it is
       the new email's own name it can be right, and a new one is needed */
    as:x=>{const v=O?O.value.toLowerCase():'',m=krV('krE').toLowerCase();return e&&!N.value&&(x==='pw'||(x==='easy'&&v!==m&&v!==m.split('@')[0]))?'bad':x},
    done:()=>{ui.em.s=0;ui.em.e=krV('krE').toLowerCase();emDraw(0,1);toast('Saqlandi. Endi email va parol bilan ham kira olasiz.')},
    /* it asks for the current password, but there was no email a moment ago: the first try was saved and only its answer was lost */
    fail:x=>{if(x)ui.em.s=0;if(x!=='bad'||e)return false;ui.em=null;c.previousElementSibling.remove();c.remove();emData();return true}});
  $('#krE').focus()}
VIEWS.profil={html:profHTML,bind:bindProf,data:emData};

/* ================= IELTS 2.0: "Xatolarim" (Multi-Level's, 02.12.2026) =================
   The wrong answers of the latest attempt of each test (xList), grouped by test: the question's own text (read from the test file), the
   student's answer and the right one. "Tuzatish kerak" / "Tuzatildi": the numbers answered right since, in the player's redo or in a
   review (xFix; edunest_ielts:fix:<uid>:<test>:<at> = JSON number[]). Right / wrong = the player's own scoring (scoreAll in shared/score.js).
   Needs the saved answers, which only api-ielts v2 sends (imy); the test files are decrypted here with the student's IELTS key. */
const DOCS={};   /* decrypted test files: this visit only, in memory */
function docOf(id,ik){if(!DOCS[id])DOCS[id]=loadDoc('ielts-'+id,ik).catch(e=>{delete DOCS[id];throw e});return DOCS[id]}
const tidy=s=>String(s==null?'':s).replace(/\s+/g,' ').trim();
/* a test part's questions, parsed once (an inert template: nothing runs or loads) */
const QTPL={};
function qRoot(doc,n){const i=doc.parts.findIndex(p=>n>=p.from&&n<=p.to);if(i<0)return null;const k=doc.id+':'+i;
  if(!QTPL[k]){const t=document.createElement('template');t.innerHTML=doc.parts[i].questions;QTPL[k]=t.content}return QTPL[k]}
const grpOfQ=(doc,n)=>(doc.groups||[]).find(g=>g.q.includes(n));
const grpBox=(doc,R,g)=>[...R.querySelectorAll('[data-grp]')].find(x=>+String(x.dataset.grp).split('-')[0]===g.q[0]);
/* a long text: the part around this question's gap */
function around(s){if(s.length<=300)return s;const i=Math.max(0,s.indexOf('____'));const a=Math.max(0,i-140),b=Math.min(s.length,a+290);return (a?'… ':'')+s.slice(a,b).trim()+(b<s.length?' …':'')}
/* an element's text with its answer boxes written as "____" (this question's own) or "…" (the others) */
function qText(el,n){const c=el.cloneNode(true);
  c.querySelectorAll('input.gap,select').forEach(x=>x.replaceWith(document.createTextNode(+x.dataset.q===n?' ____ ':' … ')));
  return ownOff(tidy(c.textContent),n)}
const wds=s=>(String(s).match(/[A-Za-z]{2,}/g)||[]).length;   /* how many real words a text has */
const lblOf=s=>s&&!s.querySelector('input,select,img')&&tidy(s.textContent).length<=90?tidy(s.textContent):'';   /* a form's label */
/* the lines just before an element, up to its group title: the question or the instruction (another question stops it; pictures,
   tables and a bare "Read the text and answer questions 11-20." line are skipped); its wrapper's lines when it has none of its own */
const PRE=/^Read the text and answer questions [\d\s–-]+\.?$/i;
function before(a){const t=[];let s=a&&a.previousElementSibling;
  while(s&&s.dataset.k!=='gtitle'&&!s.querySelector('input,select')){if(s.tagName!=='IMG'&&s.tagName!=='TABLE'&&!s.querySelector('img,table')&&wds(s.textContent)&&!PRE.test(tidy(s.textContent)))t.unshift(tidy(s.textContent));s=s.previousElementSibling}
  const r=t.filter(Boolean).join(' ');return r||!a||!a.parentElement||a.parentElement.dataset.k==='group'?r:before(a.parentElement)}
const first=s=>{const m=String(s).match(/^.{20,}?[.?!:](?=\s|$)/);return m?m[0]:String(s).slice(0,140)};   /* an instruction's first sentence */
const withQ=(q,t)=>q?q+' — '+t:t;
const lead=n=>new RegExp('^'+n+'(?!\\d|[.,:]\\d)[.)]?\\s*');   /* the question's own number at the start */
/* the card shows the number itself: it goes from the start of the words, and from before the question's own gap («better for 1 ____») */
const ownOff=(t,n)=>t.includes('____')?t.replace(lead(n),'').replace(new RegExp('(^|[\\s(])'+n+'[.)]?\\s*(?=[£$€]?\\s*____)'),'$1').trim():t;
/* a gap's or a dropdown's context: a table row (with its column's heading), else the sentence / row / list item around it, else the
   smallest block around it that says something, with a form's label before it, else the instruction of its group */
function gapCtx(el,n){const td=el.closest('td,th');
  if(td){const tr=td.closest('tr'),tb=td.closest('table'),cells=tr?[...tr.children]:[td],i=cells.indexOf(td),hr=tb&&tb.querySelector('tr'),h=hr&&hr!==tr&&hr.children[i];
    const hc=h&&(h.tagName==='TH'||hr.closest('thead'))&&!h.querySelector('input,select')?tidy(h.textContent):'',row=cells.map(c=>qText(c,n)).filter(Boolean).join(' · ');
    return (hc&&wds(hc)?hc+': ':'')+row}
  let b=el.closest('[data-k="row"],p,li');
  if(!b){b=el.parentElement;while(b&&wds(qText(b,n))<3&&!lblOf(b.previousElementSibling)&&b.parentElement&&b.parentElement.dataset.k!=='group'&&tidy(b.parentElement.textContent).length<=260)b=b.parentElement}
  if(!b)return '';let t=qText(b,n);
  if(wds(t)<3){const l=lblOf(b.previousElementSibling);if(l&&wds(l))t=l+' — '+t}
  /* a short list item: the list's own lead line ("Needs to bring warm clothes") */
  if(wds(t)<3&&b.tagName==='LI'){const h=[...b.parentElement.children].find(x=>x!==b&&!x.querySelector('input,select')&&wds(x.textContent));if(h)t=tidy(h.textContent)+' — '+t}
  if(wds(t)<3)t=withQ(first(before(b.closest('[data-k="match"],ul,ol')||b)),t);
  return t}
/* the question's own text: a "Choose TWO" set's question, a radio question's statement (with the instruction when it says little,
   e.g. "First letter."), the context of a gap or a dropdown, a table row of radios (a map's place: with the instruction);
   '' when none is found (the page then says "Savol N") */
function snippet(doc,n){const R=qRoot(doc,n);if(!R)return '';let el;
  const g=grpOfQ(doc,n),box=g&&grpBox(doc,R,g);
  if(box)return around(before(box.parentElement&&box.parentElement.dataset.k==='q'?box.parentElement:box));
  if((el=R.querySelector(`[data-k="q"][data-n="${n}"]`))){const q=el.querySelector('[data-k="qtext"]');let t=tidy(q?q.textContent:'').replace(lead(n),'');
    /* "First letter." / "Second letter.": the lines before the first of these question blocks */
    if(wds(t)<3){let f=el;while(f.previousElementSibling&&f.previousElementSibling.dataset.k==='q')f=f.previousElementSibling;t=withQ(before(f),t)}
    return around(t)}
  if((el=R.querySelector(`input.gap[data-q="${n}"],select[data-q="${n}"]`)))return around(gapCtx(el,n));
  if((el=R.querySelector(`input[type="radio"][name="q${n}"]`))){const tr=el.closest('tr'),c=tr&&tr.querySelector('td,th');if(!c)return '';
    let t=tidy(c.textContent).replace(lead(n),'');if(wds(t)<3)t=withQ(first(before(tr.closest('table')||tr)),t);return around(t)}
  return ''}
/* the text of an option (a radio's or a set's checkbox label) when it says more than the letter itself */
function optLabel(doc,n,v){const R=qRoot(doc,n);if(!R||!v)return '';const g=grpOfQ(doc,n),box=g?grpBox(doc,R,g):R;if(!box)return '';
  const inp=[...box.querySelectorAll(g?'input[type="checkbox"]':`input[type="radio"][name="q${n}"]`)].find(x=>x.value===v);const l=inp&&inp.closest('label');
  const t=tidy(l?l.textContent:'');return t&&norm(t)!==norm(v)?t:''}
/* a dropdown's key the way its option is written (Reading 2's keys are "VI", its options "vi"), as the player shows it */
function pickOpt(doc,n,v){const R=qRoot(doc,n),s=R&&R.querySelector(`select[data-q="${n}"]`);if(!s)return v;return ([...s.options].find(o=>o.value&&norm(o.value)===norm(v))||{}).value||v}
/* the wrong (or unanswered) questions of a result: [{n, yours, right, text, yoursT, rightT}]; a "Choose TWO" set: each mark it missed is
   one item (a wrong letter chosen and a right letter not chosen, in order) */
function wrongOf(doc,r){const A=Object.assign({},r.ans||{}),S=scoreAll(doc,A),out=[],seen=new Set();
  for(let n=1;n<=doc.parts[doc.parts.length-1].to;n++){if(S.ok[n])continue;const g=grpOfQ(doc,n);
    if(g){if(seen.has(g))continue;seen.add(g);const ch=String(A[g.q[0]]||'').split('').slice(0,g.q.length),bad=ch.filter(c=>!g.ans.includes(c)),miss=g.ans.filter(c=>!ch.includes(c));
      g.q.filter(q=>!S.ok[q]).forEach((q,j)=>{const y=bad[j]||'',k=miss[j]||'';out.push({n:q,yours:y,right:k,text:snippet(doc,q),yoursT:optLabel(doc,q,y),rightT:optLabel(doc,q,k)})});continue}
    const key=(doc.answers[n]||[]).map(String),R=qRoot(doc,n),pick=!!(R&&R.querySelector(`select[data-q="${n}"]`)),y=tidy(A[n]);
    out.push({n,yours:y,right:key.join(' / '),text:snippet(doc,n),yoursT:pick?'':optLabel(doc,n,y),rightT:key.map(v=>pick?pickOpt(doc,n,v):optLabel(doc,n,v)||v).join(' / ')})}
  return out.sort((a,b)=>a.n-b.n)}

/* the attempt of each test this page is about: the one whose mistakes come back (shared/score.js attRet; P.res is newest first), as in the review (data.js attBack) and the player's redo. No answers in any of
   them: the latest that had right ones (its answers were not saved: the page says so); one handed in empty has nothing to show */
function xList(p){const by={};p.res.forEach(r=>{if(TESTS.some(x=>x.id===r.test))(by[r.test]=by[r.test]||[]).push(r)});
  const s=new Set(Object.values(by).map(L=>attRet(L)||L.find(r=>+r.raw>0)));return p.res.filter(r=>s.has(r))}
const xSig=p=>p.user.uid+'|'+xList(p).map(r=>r.test+':'+r.at).join(',');
const fixKey=(uid,r)=>ST+'fix:'+uid+':'+r.test+':'+r.at;
/* the numbers of attempt r answered right since: on this device (the player's fixSave), or in a review on another one, on their day (lg: the
   days of the mistakes, revGet: the same on every device) */
function xFix(uid,r,lg){let a=[];try{a=JSON.parse(store(fixKey(uid,r))||'[]')}catch(e){}
  return new Set((Array.isArray(a)?a.map(Number):[]).concat(Object.keys(lg).filter(k=>k.split(':')[0]===r.test&&lg[k]&&lg[k].a===+r.at&&lg[k].l>0).map(k=>+k.split(':')[1])))}
/* how many mistakes are still to fix, kept for Tahlil's card (home.js xatoCard) with the attempts it was counted from (sig); not with a test file that did not open */
function xSum(uid,X){if(X.G.some(g=>g.err))return;const lg=revGet(uid);
  store(ST+'xato:s:'+uid,JSON.stringify({due:X.G.reduce((s,g)=>{const F=xFix(uid,g.r,lg);return s+(g.items||[]).filter(x=>!F.has(x.n)).length},0),at:Date.now(),sig:X.sig}))}
let XS=null;   /* {sig, G:[{r, id, items, cut, none, err}], n, busy, ready} */
/* «Bugun takrorlash» (BIG-STEPS Part 5e, 23.12.2026; the markup and the words: IELTS design's, notes/2026-12-23-xatolar-qaytadi.md): a
   mistake comes back after 1, 3, 7 and 14 days, at most REV_MAX a day (the schedule: shared/score.js revPlan; the same days on every device:
   revSync). A test's row opens today's questions in the player (test.html#<id>/takror/<numbers>): the student answers first, no question or
   right answer is shown here. At most 3 rows; the rest at the next visit. No card while no mistake has a day; sure = every attempt's mistakes
   are known: with a test file that did not open, «Bugunga xato yo‘q» could be wrong, so the card waits (the list says it, with a retry). */
const xPlan=p=>revPlan(revGet(p.user.uid),attRev(p),Date.now());
const UZM=['yanvar','fevral','mart','aprel','may','iyun','iyul','avgust','sentabr','oktabr','noyabr','dekabr'];
const dayUz=n=>{const d=new Date(n*864e5);return d.getUTCDate()+'-'+UZM[d.getUTCMonth()]};
function xkHTML(R,sure){if(!R.w.some(Boolean)||(!R.n&&!sure))return '';
  const w=`<ul class="xk-w" aria-label="Xatolaringiz qaysi bosqichda">${['1 kun','3 kun','7 kun','14 kun','Yodda'].map((l,i)=>`<li${i===4?' class="ok"':''}><b>${R.w[i]}</b><span>${l}</span></li>`).join('')}</ul>`;
  if(!R.n)return `<section class="xk none" aria-labelledby="xkH"><h2 id="xkH">Bugunga xato yo‘q</h2><p>${R.next==null?'Takrorlashdagi barcha xatolar yodda.':`Keyingisi: ${dayUz(R.next)}, ${R.nn} ta savol.`}</p>${w}</section>`;
  return `<section class="xk" aria-labelledby="xkH"><h2 id="xkH">Bugun takrorlash <b>${R.n} ta</b></h2><p>To‘g‘ri javob bergan savolingiz 3, keyin 7, keyin 14 kundan so‘ng qaytadi. Xato bo‘lsa, ertaga yana chiqadi.</p>
    <ul class="xk-l">${R.G.slice().sort((a,b)=>b.ns.length-a.ns.length).slice(0,3).map((g,i)=>`<li><a${i?'':' class="on"'} href="test.html#${g.id}/takror/${g.ns.join(',')}"><b>${esc(TN(g.id))}</b><em>${g.ns.length} ta</em><i aria-hidden="true">→</i></a></li>`).join('')}</ul>${w}</section>`}
/* on a mistake's own card: when it comes back (o: the log, R: today's plan, M: tomorrow's, L: attRev); «Navbatda» = it waits, over the day's REV_MAX;
   '' for one that does not come back (left empty, or an attempt that is not counted) */
function xdHTML(o,R,M,L,r,n){if(!L.some(g=>g.id===r.test&&g.at===+r.at&&g.ns.includes(n)))return '';const x=revItem(o,r.test,n,r.at),d=x.d-revDay(Date.now()),on=P=>P.G.some(g=>g.id===r.test&&g.ns.includes(n));
  if(x.l>=REV_D.length)return '<i class="xc-d ok">Yodda ✓</i>';
  if(on(R))return '<i class="xc-d on">Bugun</i>';
  return `<i class="xc-d">${d>1?d+' kundan keyin':on(M)?'Ertaga':'Navbatda'}</i>`}
const xHero=(a,b,c)=>`<section class="xb-hero"><h1>Xatolarim</h1><p>Har bir testning oxirgi urinishidagi xatolar: savol, sizning javobingiz va to‘g‘ri javob.</p>
  <div class="xb-st"><div><b>${a}</b><span>tuzatish kerak</span></div><div><b>${b}</b><span>tuzatildi</span></div><div><b>${c}</b><span>test</span></div></div></section>`;
/* the part (1-based) a question number is in, by that test's part sizes (02.12.2026: Reading 27 = 14 + 13 + 13) */
function partNo(id,n){const Z=pszOf(id);let f=0;for(let i=0;i<Z.length;i++){f+=Z[i];if(n<=f)return i+1}return Z.length}
/* yl: the label over the student's answer (the teacher's page says "O‘quvchi javobi"); d: xdHTML */
function xcHTML(id,x,fx,yl,d){const k=skOf(id),i=partNo(id,x.n)-1;
  const q=x.text?esc(x.text).replace('____','<span class="xc-gap" role="img" aria-label="bo‘sh joy"></span>'):`<b>Savol ${x.n}</b>`;
  return `<div class="xc${fx?' fx':''}" data-n="${x.n}"><div class="xc-h"><span class="num">${x.n}</span><span class="xc-p">${PNM[k]} ${i+1}</span>${d||''}${fx?'<i class="xc-f">✓ Tuzatildi</i>':''}</div>
    <p class="xc-q">${q}</p>
    <div class="xc-a"><p class="w"><small>${yl||'Sizning javobingiz'}</small><b>${x.yours?esc(x.yoursT||x.yours):'—'}</b>${x.yours?'':'<em class="xc-em">javob berilmagan</em>'}</p><p class="r"><small>To‘g‘ri javob</small><b>${esc(x.rightT||x.right)}</b></p></div></div>`}
function xatoHTML(p){
  if(!p.v2)return `<div class="xb" data-ready="1"><div class="xb-e"><b>Xatolar hozircha ko‘rinmaydi</b>Javoblaringiz yuklanmadi. Birozdan keyin qayta oching.</div></div>`;
  const L=xList(p);
  if(!L.length)return `<div class="xb" data-ready="1">${xHero(0,0,0)}<div class="xb-e"><b>Hali natija yo‘q</b>Birinchi testni ishlang: xatolaringiz shu yerda chiqadi — savol, javobingiz va to‘g‘ri javob.<a href="${testHref(nextTest(p.res).x.id)}">Testni boshlash</a></div></div>`;
  const X=XS&&XS.sig===xSig(p)?XS:null;
  /* data-ik: the page changes when the key arrives with the fresh data, so it is drawn (and bound: the loading starts) again */
  if(!X&&!p.ik&&ui.off)return `<div class="xb" data-ready="0">${xHero('…','…',L.length)}${errHTML('Xatolar')}</div>`;
  if(!X||!X.ready)return `<div class="xb" data-ready="0" data-ik="${p.ik?1:0}">${xHero('…','…',L.length)}<div class="xb-e"><div class="spin"></div>Xatolar tekshirilmoqda… <b id="xbN">${X?X.n:0} / ${L.length}</b></div></div>`;
  const uid=p.user.uid,tab=ui.xt==='fix'?'fix':'due',lg=revGet(uid),B=attRev(p),R=xPlan(p),M=revPlan(lg,B,Date.now()+864e5);let due=0,fix=0;
  const V=X.G.map(g=>{const F=xFix(uid,g.r,lg),its=(g.items||[]).map(x=>Object.assign({fx:F.has(x.n)},x));due+=its.filter(x=>!x.fx).length;fix+=its.filter(x=>x.fx).length;return {g,its:its.filter(x=>x.fx===(tab==='fix'))}})
    .filter(v=>v.its.length||(tab==='due'&&(v.g.err||v.g.none)));
  if(!ui.xOpen||ui.xOpen.sig!==X.sig+tab)ui.xOpen={sig:X.sig+tab,s:new Set(V.length?[V[0].g.id]:[])};
  /* «Ko‘rib chiqish» opens the newest attempt of the test, Tahlil olami the newest one with an answer: only where that is the one listed */
  const own=(id,r,has)=>attId(p.res.find(q=>q.test===id&&(!has||has(q.ans)))||r)===attId(r);
  const grp=({g,its})=>{const id=g.id,k=skOf(id),r=g.r,open=ui.xOpen.s.has(id);
    const sub=g.err?'Test faylini ochib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.':`${dmyT(r.at)} · Band ${band1(r.band)} · ${+r.raw||0}/${QN(r.test)}`;
    return `<section class="xg" data-id="${id}" style="--sc:${SKC[k]}"><button class="xg-h" type="button" aria-expanded="${open}" data-g="${id}"><span class="xg-ic">${k==='reading'?'R':'L'}${NUM(id)}</span><span class="xg-t"><b>${esc(TN(id))}</b><small>${sub}</small></span>${g.err||g.none?'':`<span class="xg-n${tab==='fix'?' z':''}">${its.length}</span>`}</button>
      <div class="xg-b"${open?'':' hidden'}>${g.err?'<button class="btn red" type="button" data-rt>Qayta urinish</button>':g.none?'<p class="xg-w">Bu urinishning javoblari saqlanmagan, shuning uchun xatolarni ko‘rsatib bo‘lmaydi.</p>'
        :(g.cut?'<p class="xg-w">Bu urinishning ba’zi javoblari saqlanmagan: ular “javob berilmagan” bo‘lib ko‘rinadi.</p>':'')+its.map(x=>xcHTML(id,x,x.fx,'',xdHTML(lg,R,M,B,r,x.n))).join('')+
        (inTahlil(id)?own(id,r,ansIn)?`<div class="xc-l"><a href="${testHref(id)}">Xatolarni Tahlil olamida ko‘rish →</a></div>`:''
          :`<div class="xc-l"><a href="test.html#${id}/redo">Faqat xatolarni qayta ishlash →</a>${own(id,r)?`<a href="test.html#${id}/review">Ko‘rib chiqish →</a>`:''}</div>`)}</div></section>`};
  return `<div class="xb" data-ready="1">${xHero(due,fix,X.G.length)}${xkHTML(R,attBack(p).every(r=>attAll(uid)[attId(r)]!==undefined))}
    <div class="xb-t" role="group" aria-label="Xatolar"><button type="button" data-t="due" aria-pressed="${tab==='due'}">Tuzatish kerak <small>${due}</small></button><button type="button" data-t="fix" aria-pressed="${tab==='fix'}">Tuzatildi <small>${fix}</small></button></div>
    ${V.length?V.map(grp).join(''):tab==='due'?'<div class="xb-e"><b>Xato yo‘q 👏</b>Barcha xatolar tuzatilgan.</div>':'<div class="xb-e"><b>Hali tuzatilgan xato yo‘q</b>Xatoni takrorlashda yoki “Faqat xatolarni qayta ishlash”da to‘g‘ri ishlasangiz, shu yerga o‘tadi.</div>'}
    <p class="xb-note">“Faqat xatolarni qayta ishlash” natijani va kilometrlarni o‘zgartirmaydi: u faqat mashq uchun.</p></div>`}
function xRedraw(){if(ui.stab==='xato'&&location.hash.startsWith('#/me/xato')){ui.meHtml=null;drawMe()}}
function bindXato(){if(!P||!P.v2)return;const uid=P.user.uid,L=xList(P);
  if(!L.length)return;
  const sig=xSig(P);
  if(XS&&XS.sig===sig&&XS.ready){xSum(uid,XS);   /* the player may have fixed some (Back brings this page from the browser's memory) */
    document.querySelectorAll('#view .xb-t [data-t]').forEach(b=>b.onclick=()=>{if(b.getAttribute('aria-pressed')==='true')return;ui.xt=b.dataset.t;xRedraw()});
    document.querySelectorAll('#view .xg-h').forEach(b=>b.onclick=()=>{const id=b.dataset.g,on=b.getAttribute('aria-expanded')!=='true';
      b.setAttribute('aria-expanded',String(on));const body=b.nextElementSibling;if(body)body.hidden=!on;if(on)ui.xOpen.s.add(id);else ui.xOpen.s.delete(id)});
    document.querySelectorAll('#view [data-rt]').forEach(b=>b.onclick=()=>{XS=null;xRedraw()});
    return}
  errBind();
  if(!P.ik||(XS&&XS.sig===sig&&XS.busy))return;   /* no key yet: me() draws again with the fresh data, or with the error card */
  const X=XS={sig,G:L.map(r=>({r,id:r.test})),n:0,busy:true,ready:false},ik=P.ik;
  Promise.all(X.G.map(g=>{const A=g.r.ans&&typeof g.r.ans==='object'?g.r.ans:{};
    const job=!Object.keys(A).length&&+g.r.raw>0?Promise.resolve(g.none=true)
      :docOf(g.id,ik).then(d=>{g.items=wrongOf(d,g.r);g.cut=isCut(g.id,scoreAll(d,A).raw,g.r.raw);attAll(uid)[attId(g.r)]=g.cut?0:g.items.map(x=>x.n);
        if(!g.cut&&!attOk(g.r))g.items=g.items.filter(x=>isAnswered(g.r.ans,x.n))})   /* a short attempt: only what was answered, not 32 empty ones */
      .catch(()=>{g.err=true});
    return job.then(()=>{X.n++;const b=$('#xbN');if(b&&XS===X)b.textContent=X.n+' / '+X.G.length})})).then(()=>{
    X.busy=false;X.ready=true;attSave(uid);if(XS!==X||!P||P.user.uid!==uid)return;   /* signed out meanwhile */
    xSum(uid,X);xRedraw()})}
/* the days another device or the server has: asked in the background, the page is drawn again only when some came (they can also say that a
   mistake is fixed) */
VIEWS.xato={html:xatoHTML,bind:bindXato,data:()=>{if(attHas(P))revSoon(P,n=>{if(!n)return;if(P&&XS&&XS.ready&&XS.sig===xSig(P))xSum(P.user.uid,XS);xRedraw()})},back:'#/me',backLabel:'Orqaga'};
/* ================= Kristallar xazinasi (redesign "Break the Ice", plan Task 20, 10.12.2026) =================
   The Kristallar tab (#/me/xazina), always dark (VIEWS night: body.st-night, where shell.js puts the dark look on and hides the theme
   switch). One tile per saved result (P.res: imy, newest first): a button with the band crystal of that moment,
   crystalSVG(scoresAt(res, r.at, ai), seedOf(uid, r.at), {hot: the result's own skill}): the student's newest band in each skill as of
   that result, the same picture the result screen drew (test.html rvDraw: the same seed, from the server's saved time); then the test's
   name, the saved band (never worked out again from the raw: the tests of 41–49 questions keep their own band) and the date in Tashkent.
   A tile's crystal is drawn when the tile comes near the screen (IntersectionObserver, 200 px ahead), so 60 tiles paint at once.
   A tile opens a dialog (with SND.chime, Task 21): the crystal in 3D (js/crystal.js, fetched only then; it fades in over the big SVG) or, in Lite, the big SVG;
   the overall band only when all four skills have one; Ulashish = the share card (app/share.js). Closing it (Escape, Yopish, a tap
   beside it, a page change) stops the 3D and gives the focus back to its tile. No results: "Hali kristall yo‘q" and "Birinchi testni
   boshlash" → the next test (nextTest). Nothing is stored: every crystal is drawn again from the saved results.
   XZ: the results drawn, the AI Speaking entries, the observer, the dialog's 3D handle, the dialog's number, and whether the
   slow-phone check (fpsProbe: the 3D's first 2 s on the page, app/lite.js) has run. */
const XZ={res:[],ai:[],io:null,h:null,n:0,probed:false};
/* the card's window: only the ice (it reaches from 73 to 229 of the picture's 300, at any band: crystal_test.mjs). The tile's place has the same shape from the start (25.12.2026) */
const XZ_VB=[0,66,240,170];
const xzHot=id=>skOf(id)==='listening'?'L':'R';
const xzBand=b=>cryBand(b)!=null?band1(b):'—';
function xzCry(r){const at=+r.at||0;return {sc:scoresAt(XZ.res,at,XZ.ai),seed:seedOf(S.uid,at),hot:xzHot(r.test)}}
function xazinaHTML(p){
  XZ.res=(p.res||[]).filter(r=>r&&r.test);XZ.ai=p.ai||[];
  const n=XZ.res.length;
  const head=`<header class="xz-h"><h1 class="pgh">Kristallar xazinasi</h1>
    <p>Har bir saqlangan natija — bitta kristall. Kristall o‘sha paytdagi bandlaringizdan o‘sadi; shu test bo‘limi qizil.</p>${n?`<p class="xz-cnt"><b>${n}</b> ta kristall</p>`:''}</header>`;
  if(!n){const x=nextTest(p.res).x;
    return head+`<div class="xz-empty"><p class="xz-eh">Hali kristall yo‘q</p><p>Birinchi testingizni ishlang: natija saqlangach, birinchi kristallingiz shu yerda o‘sadi.</p>
      <a class="btn red big" href="${x?testHref(x.id):'#/me/xona'}">Birinchi testni boshlash</a></div>`}
  return head+`<div class="xz-g">${XZ.res.map((r,i)=>{const nm=TN(r.test),b=xzBand(r.band),d=dmyT(r.at);
    return `<button class="xz-t" type="button" data-n="${i}" data-test="${esc(r.test)}" data-at="${+r.at||0}" aria-label="${esc(nm)}: band ${b}${d?', '+d:''}">`+
      `<span class="xz-c" style="aspect-ratio:${XZ_VB[2]}/${XZ_VB[3]}" aria-hidden="true"></span><span class="xz-n">${esc(nm)}</span><span class="xz-m"><b>${b}</b>${d?`<span>${d}</span>`:''}</span></button>`}).join('')}</div>`;
}
function xzDraw(b){const r=XZ.res[+b.dataset.n],c=b.querySelector('.xz-c');if(!r||!c||c.firstChild)return;
  const x=xzCry(r);c.innerHTML=crystalSVG(x.sc,x.seed,{hot:x.hot}).replace('viewBox="0 0 240 300"',`viewBox="${XZ_VB.join(' ')}"`)}
function xazinaBind(){
  if(XZ.io){XZ.io.disconnect();XZ.io=null}
  const ts=[...document.querySelectorAll('#app .xz-t')];
  ts.forEach(b=>{b.onclick=()=>xzOpen(+b.dataset.n,b)});
  if(typeof IntersectionObserver!=='function'){ts.forEach(xzDraw);return}
  const io=XZ.io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);xzDraw(e.target)}}),{rootMargin:'200px 0px'});
  ts.forEach(b=>io.observe(b));
}
function xzOpen(i,b){
  const r=XZ.res[i];if(!r)return;
  const x=xzCry(r),nm=TN(r.test),ov=overall(x.sc),d=dmyT(r.at),n=++XZ.n;
  xzStop();
  modal(`<div class="xz-dlg" data-test="${esc(r.test)}"><div class="xz-big">${crystalSVG(x.sc,x.seed,{hot:x.hot})}</div>
    <h3>${esc(nm)}</h3><p class="xz-dm">Band <b>${xzBand(r.band)}</b>${d?' · '+d:''}</p>${ov!=null?`<p class="xz-ov">Overall band <b>${ov.toFixed(1)}</b></p>`:''}
    <button class="btn red big" id="xzShare" type="button">Ulashish</button></div>`,[{t:'Yopish'}],()=>{if(n===XZ.n)xzStop();if(b&&b.isConnected)b.focus()});
  const s=$('#xzShare');if(s)s.onclick=()=>xzShare(r,x);
  SND.chime();xz3D(x,n);
}
/* the 3D, as on the result screen (test.html rv3D): over the big SVG once it is built; a lost context → Lite, and so does a slow phone
   (its first 3D on the page under 30 frames a second for 2 s; checked once, not in every dialog) */
function xz3D(x,n){
  if(LITE.on)return;
  crystalMod().then(m=>{
    const v=document.querySelector('.modal-bg .xz-big');
    if(!v||n!==XZ.n||LITE.on||XZ.h)return;
    let h;try{h=m.mountCrystal(v,x.sc,x.seed,{hot:x.hot})}catch(e){liteSwitch('lost');return}
    XZ.h=h;
    const c=v.querySelector('canvas.cry-gl'),s=v.querySelector('svg.cry');
    if(c){c.setAttribute('role','img');c.setAttribute('aria-label',s?s.getAttribute('aria-label'):'Band kristalli');c.addEventListener('webglcontextlost',()=>liteSwitch('lost'))}
    v.classList.add('gl-on');
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(c)c.classList.add('on')}));
    if(LITE.probe&&!XZ.probed){XZ.probed=true;fpsProbe(2000).then(f=>{if(f<30)liteSwitch('fps')})}
  }).catch(()=>{});   // no files: the big SVG stays
}
function xzStop(){const h=XZ.h;XZ.h=null;if(h)try{h.stop()}catch(e){}}
addEventListener('lite',()=>{xzStop();const v=document.querySelector('.xz-big');if(v)v.classList.remove('gl-on')});
addEventListener('hashchange',()=>{if(XZ.io&&!/^#\/me\/xazina/.test(location.hash)){XZ.io.disconnect();XZ.io=null}});
async function xzShare(r,x){
  const b=$('#xzShare');if(!b)return;b.disabled=true;
  try{let img=null;if(XZ.h)try{img=await XZ.h.png()}catch(e){}
    const u=(P&&P.user)||{};
    const blob=await shareCard({sc:x.sc,seed:x.seed,hot:x.hot,name:u.name||S.name,tgu:u.tgu||S.tgu,band:r.band,test:TN(r.test),img});
    await shareOut(blob,'EDUNEST-IELTS-'+String(r.test).replace(/[^a-z0-9]/gi,'')+'-kristall.png')}
  catch(e){toast('Rasm tayyorlanmadi. Qayta urinib ko‘ring.')}
  finally{b.disabled=false}
}
VIEWS.xazina={html:xazinaHTML,bind:xazinaBind,cls:'xz',night:true};
/* ===== The way into Ustoz paneli (26.12.2026). The panel is IELTS - TEACHER PANEL's: fx/panel.js (js/panel.js, a plain script, all inside one
   function; it sets self.PANEL(uid, sub)) and css/panel.css. Both come only at #/teacher…, so a student's phone never loads them. route()
   (body.html) calls teacher() at every #/teacher… address; the panel reads the page from the address and has the sign-in itself. A lost line:
   fetchRetry's tries, then a message, and «Qayta urinish» asks again for what is missing. PANEL_URL, PANEL_CSS: build.py's addresses. ===== */
const PANEL_URL=new URL('js/panel.js?v=78ada4c8c4',document.baseURI).href;
const PANEL_CSS=new URL('css/panel.css?v=88188dcb4d',document.baseURI).href;
const PNL={};   /* each file's promise: on its way or here; a lost one is taken out, so the next try asks for it again */
let pnlOn=false;
function pnlGet(u,tag,at){
  return PNL[u]||(PNL[u]=fetchRetry(u,{onBytes(){}}).then(()=>new Promise((yes,no)=>{   /* read whole first, so the tag finds it here */
    const e=Object.assign(document.createElement(tag),at),lost=()=>{e.remove();no(new Error(u))};
    e.onerror=lost;e.onload=()=>tag==='script'&&typeof self.PANEL!=='function'?lost():yes();document.head.append(e)})).catch(x=>{delete PNL[u];throw x}))}
async function teacher(uid,sub){
  const flow=ui.flow;
  if(!pnlOn){
    show('#app');$('#appSub').textContent='Ustoz paneli';
    $('#view').innerHTML='<div class="ie-wrap"><div class="ie-wait" role="status"><span class="ie-spin"></span>Yuklanmoqda…</div></div>';
    const r=await Promise.allSettled([pnlGet(PANEL_CSS,'link',{rel:'stylesheet',href:PANEL_CSS}),pnlGet(PANEL_URL,'script',{src:PANEL_URL})]);
    const all=r.every(x=>x.status==='fulfilled');if(all)pnlOn=true;
    if(flow!==ui.flow)return;   /* another page was opened meanwhile */
    if(!all){
      $('#view').innerHTML='<div class="ie-wrap"><p class="ie-err" role="alert">Ustoz paneli ochilmadi. Internetni tekshirib, qayta urinib ko‘ring.</p><button class="lp-btn" id="pnlRe" type="button">Qayta urinish</button></div>';
      $('#pnlRe').onclick=()=>teacher(uid,sub);return}
  }
  self.PANEL(uid,sub);
}
/* the front page's question (24.12.2026, IELTS design; next/front/front_page.py; only in js/app.js when that page is on). landingStart() calls frontStart() at every visit of the landing; it works once.
   The player, the ice and their look are those of «5 savol» (app/dars.js KARTA_SRC); the question stands in #lpHero[data-card]. The headline answers too: it follows the player's states */
let FRONT=false;
function frontStart(){const sec=$('#lpHero'),el=$('#lpKp'),bar=$('#lpGoBar');if(FRONT||!sec||!el)return;FRONT=true;
  const {card,p}=JSON.parse(sec.dataset.card),H=$('#lpHeadline'),Q=$('#lpSub'),Q0=Q.textContent,U=self.KARTA_SRC,more='savol/',A=el.querySelector('.q1-a'),FX={},pause=ms=>new Promise(r=>setTimeout(r,ms));
  let on=false,lost=false,busy=false,missed=false;   /* on: the player has taken the card's place; lost: its files did not come; busy: they are being fetched */
  /* a press before the player is there is kept by the card itself (front.html, data-tap: also before this file has come), and the player answers it. After 0.9 s the card says that it has the answer */
  const tap=()=>A.dataset.tap||'',say=x=>{if(Q.textContent!==x)Q.textContent=x};
  const word=(st,h,s)=>{sec.removeAttribute('data-st');void sec.offsetWidth;sec.dataset.st=st;H.textContent=h;Q.textContent=s};
  /* the pictures under the first screen wait for the player (or its loss, the first scroll, 8 s): on a slow line the question goes first. Then each comes when it is one screen away */
  const pic=i=>{if(!i.dataset.src)return;i.src=i.dataset.src;i.removeAttribute('data-src')};let seen=false,near=false;
  /* the five pictures, a row for the finger on a phone: once the visitor scrolls and one of them is here, all come, so none pops in while swiping */
  const row=()=>{if(near&&scrollY>4){removeEventListener('scroll',row);document.querySelectorAll('.q2-five img').forEach(pic)}};addEventListener('scroll',row,{passive:true});
  /* the 3D of the four blocks (app/landing.js lpStory, 1 MB) waits longer: for the question and for the visitor's first scroll. Who only answers never fetches it */
  let ice3=LP.story=true;const story=()=>{if(ice3&&(on||lost)&&scrollY>4){ice3=LP.story=false;removeEventListener('scroll',story);lpStory()}};addEventListener('scroll',story,{passive:true});
  const pics=()=>{if(seen)return;seen=true;removeEventListener('scroll',pics);const P=document.querySelectorAll('#landing img[data-src]');if(!self.IntersectionObserver)return P.forEach(pic);
    const io=new IntersectionObserver(E=>E.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);pic(e.target);if(e.target.closest('.q2-five')){near=true;row()}}}),{rootMargin:'100% 0px'});P.forEach(i=>io.observe(i))};addEventListener('scroll',pics,{passive:true});setTimeout(pics,8000);
  /* a phone with larger letters: the question grows down to the teacher's photo and name. No room for them: they step aside (the photo stands whole in the teacher's part below) */
  {const who=$('.q1-who'),box=$('#lpKp'),fit=()=>{const a=box.getBoundingClientRect(),b=who.getBoundingClientRect();who.style.visibility=b.height&&a.bottom>b.top+1&&a.left<b.right&&b.left<a.right?'hidden':''};
    if(who&&box){fit();if(self.ResizeObserver){const ro=new ResizeObserver(fit);ro.observe(box);ro.observe(who)}else addEventListener('resize',fit)}}
  /* no player and an answer waits: the five questions open, but the page goes there by itself only while the visitor is at the question (never out of the sign-in form) and only when that page has answered: a phone can call a dead line «online», and then the browser's own error page would stand here */
  let ask=false;   /* savol/ is being asked for */
  const here=()=>{const r=A.getBoundingClientRect();return LP.on&&!document.hidden&&r.height>0&&r.bottom>0&&r.top<innerHeight};
  const way=()=>{if(on||!lost||!tap()||ask)return;const no='Savol ochilmadi. Javobni yana bosing.';if(navigator.onLine===false)return say('Internet yo‘q. Ulanganda savol shu yerda ochiladi.');if(!here())return say(no);
    ask=true;say('Javobingiz olindi. Yuklanmoqda…');Promise.race([fetchRetry(more,{onBytes(){}}),new Promise((_,late)=>setTimeout(late,12000))]).then(()=>{ask=false;if(on||!lost)return;if(here())location.href=more;else say(no)},e=>{ask=false;if(!on&&lost)say(e instanceof TypeError?'Internet yo‘q. Javobni yana bosing.':no)})};
  const fail=()=>{if(on||lost)return;lost=true;pics();story();way()};
  A.addEventListener('click',way);const again=()=>{if(!lost||on)return;lost=false;if(tap())say('Javobingiz olindi. Yuklanmoqda…');load()};addEventListener('online',again);addEventListener('pageshow',e=>{if(!e.persisted)return;delete KRT.mehmon;again()});   /* back out of the browser's memory: what savol/ has added since is read from the device again (as savol/ does), or a sign-in would write the old copy over it */
  const look=n=>kartaLook().catch(e=>{if(n<2)throw e;return pause(900).then(()=>look(n-1))});
  /* the player, its look and the ice. The ice is not waited for longer than 2.5 s (coming later it freezes the standing card), the player not longer than 12 s (coming later it still takes its place) */
  let stop=0;
  function load(){if(on)return;lost=false;if(!U)return fail();clearTimeout(stop);stop=setTimeout(fail,12000);if(busy)return;busy=true;   /* a new attempt while the old one still hangs: only its 12 s begin again */
    const ice=fetchRetry(U.yoriq).then(()=>import(U.yoriq)).then(m=>{const s=el.querySelector('.kp');if(s&&!/^(ask|again)$/.test(s.dataset.st))return;Object.assign(FX,m);if(s)m.muz(s.querySelector('.kp-slab'),{seed:card.id})}).catch(()=>{});
    Promise.all([fetchRetry(U.karta).then(()=>import(U.karta)),look(3)]).then(([k])=>{clearTimeout(stop);return Promise.race([ice,pause(2500)]).then(()=>run(k))}).catch(fail).finally(()=>{clearTimeout(stop);busy=false})}
  function run(k){if(on)return;const kept=tap(),held=A.contains(document.activeElement)&&document.activeElement.dataset.v,at=v=>[...el.querySelectorAll('.kp-ans button')].find(x=>x.dataset.v===v);let early='';
    /* the answer is kept with the guest's other answers (app/dars.js), so «Yana 5 savol» does not bring this question again. How many come back (n) is counted with the questions at hand, which are not here: no number until the next round. The headline says whether one fell into the trap; the line under the ice says after every end what the trap is */
    k.kartaRun(el,{cards:[card],paras:[p],norm:s=>String(s).trim().toUpperCase(),who:'guest',fx:FX,calm:darsCalm,sound:x=>{if(SND.on)ovoz(x)},tail:[['Yana 5 savol · 4 daqiqa',()=>{location.href=more}]],text:card.trapLine?{safe:()=>(innerHeight<(innerWidth<900?640:560)?`Tuzoq: «${card.trapName}». `:'')+card.trapLine}:{},
      onAnswer(c,ok){const s=krtGet('mehmon');krtPut(s,c.id,k.kartaStep(s.c[c.id],ok,darsDay()));s.n={};krtSave('mehmon')}});
    on=true;
    /* the headline follows the player. The end: in the same frame as the reason, when the ice has broken (then the button «Yana 5 savol» stands there) */
    new MutationObserver(()=>{const r=el.querySelector('.kp'),s=r&&r.dataset.st,b=el.querySelector('.kp-next:not([hidden])');if(!s||s==='ask'||s===sec.dataset.st)return;
      if(s==='again'){missed=true;word(s,'Hali emas.','Yoritilgan joyni qayta o‘qing.')}
      else if(b&&(s==='miss'||s==='right')){word(s,card.trapName,s==='miss'?`Siz tushgan tuzoq shu. To‘g‘ri javob: ${card.k[0]}.`:missed?'Ikkinchi urinishda topdingiz. Savoldagi tuzoq shu edi.':'Topdingiz. Siz bu tuzoqqa tushmadingiz.');
        if(b.getBoundingClientRect().bottom>innerHeight)b.scrollIntoView({block:'end',behavior:darsCalm()?'auto':'smooth'})}
    }).observe(el,{subtree:true,childList:true,attributes:true,attributeFilter:['data-st','hidden']});
    /* the player takes no press in a card's first 0.3 s (in a round another button stood there): here the same answers stood there, so a press of that moment is kept too, and the keyboard stays on its answer */
    el.addEventListener('click',e=>{sec.dataset.tap='1';const x=e.target.closest('.kp-ans button');if(x)early=x.dataset.v},true);if(kept)sec.dataset.tap='1';
    if(held&&at(held))at(held).focus({preventScroll:true});
    setTimeout(()=>{const x=(early||kept)&&at(early||kept);if(x)x.click()},320);
    if(!kept)say(Q0);else if(/^(Javobingiz|Savol och|Internet)/.test(Q.textContent))say('Javobingiz olindi.');pics();story();if(SND.ice)SND.ice();   /* the sound was on already: its file comes now, before the first press (app/sound.js; it is asked for only with the switch on) */
  }
  const idle=self.requestIdleCallback?f=>requestIdleCallback(f,{timeout:900}):f=>setTimeout(f,120);idle(load);
  /* the travelling red button (phones): away where the part has its own buttons and at the teacher's certificates; away over the students' card too, whose results it would cover; it travels along over the planet: from where only the foot of the blocks is left at the top */
  if(bar&&self.IntersectionObserver){const near=new Set(),see=(m,L)=>{const io=new IntersectionObserver(E=>{E.forEach(e=>e.isIntersecting?near.add(e.target):near.delete(e.target));bar.hidden=near.size>0},{rootMargin:m});L.forEach(x=>x&&io.observe(x))};see('0px',[sec,$('#q2Card'),$('#q2Tabs'),$('#lpTeacher'),$('#lp-enroll')]);see('-25% 0px 0px 0px',[$('#lpStory .lpx-blocks')])}
  frontGlobe();frontCard();frontCert();
}
/* the students: one card, the same for everybody; nine buttons. The first one is in the page itself (front_page.py) */
function frontCard(){const K=$('#q2Card'),T=[...document.querySelectorAll('#q2Tabs button')];if(!K||!T.length)return;
  const show=b=>{const d=b.dataset,V=d.s.split(' ');T.forEach(t=>t.setAttribute('aria-pressed',t===b));$('#q2Nm').textContent=d.n;$('#q2Ov').textContent=d.o;$('#q2Dt').textContent=d.d;K.querySelectorAll('dd').forEach((e,i)=>{e.textContent=V[i]});
    K.classList.remove('in');void K.offsetWidth;K.classList.add('in')};
  T.forEach(b=>b.addEventListener('click',()=>show(b)))}
/* the teacher's certificates, large: first the picture that is here already, then the full one in its place. Escape, ✕ or a press anywhere closes */
function frontCert(){const D=$('#q2Dlg');if(!D)return;const I=D.querySelector('img');let now='';
  const open=b=>{const i=b.querySelector('img'),u=now=b.dataset.full;if(!D.showModal){location.href=u;return}I.alt=i.alt;I.src=i.naturalWidth?i.currentSrc:u;const L=new Image();L.src=u;L.decode().then(()=>{if(now===u)I.src=u}).catch(()=>{});
    document.documentElement.classList.add('cf-lock');if(LP.lenis)LP.lenis.stop();D.showModal()};
  document.querySelectorAll('.q2-mine button').forEach(b=>b.addEventListener('click',()=>open(b)));D.addEventListener('click',()=>D.close());addEventListener('hashchange',()=>{if(D.open)D.close()});
  D.addEventListener('close',()=>{now='';document.documentElement.classList.remove('cf-lock');if(LP.lenis)LP.lenis.start()})}
/* the planet: the students' own (app/globe.js: its map and its dots of land), standing still, drawn once for each width */
function frontGlobe(){const box=$('#q2Globe'),cv=box&&box.querySelector('canvas');if(!cv||!self.IntersectionObserver)return;let was=0;
  const draw=()=>{const W=cv.clientWidth,dp=Math.min(devicePixelRatio||1,2);if(!W||W===was)return;was=W;cv.width=cv.height=Math.round(W*dp);
    const c=cv.getContext('2d'),o=W/2,R=W/1.28/2*.98,rad=v=>v*Math.PI/180,lo=rad(+box.dataset.lo),la=rad(+box.dataset.la),sL=Math.sin(lo),cL=Math.cos(lo),sA=Math.sin(la),cA=Math.cos(la);c.scale(dp,dp);
    const at=(x,y,z)=>{const u=x*cL-z*sL,w=x*sL+z*cL;return[u,y*cA-w*sA,y*sA+w*cA]},disc=(r0,r,st)=>{const q=c.createRadialGradient(o,o,r0,o,o,r);st.forEach(s=>q.addColorStop(...s));c.fillStyle=q;c.beginPath();c.arc(o,o,r,0,7);c.fill()};
    disc(R*.9,R*1.27,[[0,'rgba(164,112,245,.34)'],[1,'rgba(164,112,245,0)']]);disc(0,R,[[0,'#190D48'],[.75,'#35226C'],[1,'#6345A4']]);disc(R*.7,R,[[0,'rgba(180,142,255,0)'],[1,'rgba(180,142,255,.3)']]);
    const D=geoDots(22000),s=Math.max(1.1,R/230);c.fillStyle='#BB9CFF';for(let i=0;i<D.length;i+=3){const p=at(D[i],D[i+1],D[i+2]);if(p[2]<.03)continue;c.globalAlpha=.3+.65*p[2];c.fillRect(o+p[0]*R-s/2,o-p[1]*R-s/2,s,s)}
    c.globalAlpha=1;const C=geoData().coast;let on=false;c.beginPath();for(let k=0;k<C.b.length;k++){const p=at(C.p[3*k],C.p[3*k+1],C.p[3*k+2]);if(p[2]<0){on=false;continue}const x=o+p[0]*R,y=o-p[1]*R;if(C.b[k]||!on)c.moveTo(x,y);else c.lineTo(x,y);on=true}
    c.lineJoin='round';c.strokeStyle='rgba(180,142,255,.28)';c.lineWidth=3.2;c.stroke();c.strokeStyle='rgba(236,219,255,.85)';c.lineWidth=1.1;c.stroke();c.strokeStyle='rgba(208,175,255,.55)';c.beginPath();c.arc(o,o,R,0,7);c.stroke();
    const q=Math.max(9,R*.046);c.globalCompositeOperation='lighter';box.dataset.lights.split(',').forEach((v,j)=>{const [x,y]=v.split(' ').map(n=>o+n*R),h=c.createRadialGradient(x,y,0,x,y,q);
      h.addColorStop(0,'#fff');h.addColorStop(.18,j&1?'#8FF5F2':'#E6D2FF');h.addColorStop(.42,j&1?'rgba(47,217,214,.55)':'rgba(170,110,255,.55)');h.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=h;c.beginPath();c.arc(x,y,q,0,7);c.fill()});
    c.globalCompositeOperation='source-over';box.dataset.on='1'};
  const io=new IntersectionObserver(E=>{if(!E.some(e=>e.isIntersecting))return;io.disconnect();draw();if(self.ResizeObserver)new ResizeObserver(draw).observe(box);else addEventListener('resize',draw)},{rootMargin:'600px'});io.observe(box)}

{const n=new URLSearchParams(location.search).get('tgn');if(n&&/^[0-9a-f]{24}$/.test(n))tgBack(n);else route()}
