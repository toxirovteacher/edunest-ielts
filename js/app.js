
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
   with PBKDF2-SHA256, 150 000 rounds. fetchBin reports the download progress when the server sends the file's length. */
async function decrypt(buf,ik){
  if(String.fromCharCode(...buf.slice(0,4))!=='EDN1')throw new Error('bad');
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(ik),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:buf.slice(4,20),iterations:150000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(20,32)},key,buf.slice(32)));
}
async function fetchBin(name,onp){
  const r=await fetch(name+'.bin',{cache:'no-cache'});if(!r.ok)throw new Error('net');
  const total=+r.headers.get('content-length')||0;if(!r.body||!total||!onp)return new Uint8Array(await r.arrayBuffer());
  const rd=r.body.getReader();const chunks=[];let got=0;
  for(;;){const {done,value}=await rd.read();if(done)break;chunks.push(value);got+=value.length;onp(got/total)}
  const out=new Uint8Array(got);let o=0;for(const c of chunks){out.set(c,o);o+=c.length}return out;
}
/* a whole test (questions, passages, the key) as an object */
async function loadDoc(file,ik){return JSON.parse(new TextDecoder().decode(await decrypt(await fetchBin(file),ik)))}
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
  drop(uid,aid){const L=this.list(uid),x=L.find(y=>y.aid===aid);if(x&&x.via==='t')this.done(uid,aid);this.put(uid,L.filter(y=>y.aid!==aid))},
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
  seen(a,res){return !!OB.match(a,res)},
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
async function cpost(b){const r=await fetch(CLOUD_URL,{method:'POST',body:JSON.stringify(b)});return r.json()}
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
function out(){if(S){store(ST+'p:'+S.uid,null);store(ST+'xato:s:'+S.uid,null)}ls.set('session',null);ss.set('tk',null);S=null;P=null;location.hash='#/'}

/* ---------- routes ---------- */
function route(){
  const h=location.hash.replace(/^#\/?/,'').split('/');
  clearTimeout(ui.poll);ui.flow++;
  if(h[0]==='guide'||h[0]==='c1'){show('#guide');document.title='Listening qo‘llanmasi · A\'zamjon Toxirov · EDUNEST IELTS';return}
  document.title='EDUNEST IELTS · A\'zamjon Toxirov';
  if(h[0]==='teacher'){let id='';try{id=h[1]==='u'?decodeURIComponent(h[2]||''):''}catch(e){id=h[2]||''}teacher(id,h[1]==='ai'||h[1]==='lenta'?h[1]:'');return}   /* #/teacher, #/teacher/u/<uid>, #/teacher/ai, #/teacher/lenta */
  /* V2 (IEL-04): #/login/listening and #/login/reading keep the chosen skill through the Telegram sign-in (this tab only) */
  if(h[0]==='login'){if(SK[h[1]])ss.set('want',h[1]);S?location.replace('#/me'):login();return}
  if(h[0]==='me'){S?me(h):location.replace('#/login');return}
  /* the teacher page (redesign Task 8): public, the same for everyone, so it comes before the signed-in redirect */
  if(h[0]==='ustoz'){show('#ustoz');document.title='Ustoz · A\'zamjon Toxirov · EDUNEST IELTS';ustozStart();return}
  if(S&&!h[0]){location.replace('#/me');return}
  show('#landing');landingStart();
}
const ui={flow:0,poll:0};
addEventListener('hashchange',route);

/* ---------- Telegram sign-in ---------- */
const STAT={wait:'Telegram’da botni oching va <b>START</b> tugmasini bosing.',contact:'Botda <b>«📱 Raqamni yuborish»</b> tugmasini bosing, so‘ng shu sahifaga qayting.',expired:'Vaqt tugadi. Qaytadan boshlang.'};
function login(){
  show('#app');document.body.classList.add('lpx-signin');$('#appSub').textContent='IELTS platformasi';
  $('#view').innerHTML=`<div class="ie-login"><div class="ie-lcard">
    <h1>EDUNEST IELTS’ga kirish</h1><p class="ie-muted">Parol kerak emas. Telegram orqali bir marta tasdiqlaysiz — keyingi safar bir bosishda kirasiz.</p>
    <div id="tgBox"><button class="lp-btn ie-tgbtn ie-wide" id="tgGo" type="button">${TGI}Telegram orqali kirish</button></div>
    <ul class="ie-why"><li>Telefon raqamingiz faqat ustoz bilan bog‘lanish uchun saqlanadi.</li><li>Sizga reklama yoki spam yuborilmaydi.</li></ul>
    <a class="ie-tlink" href="#/teacher">Ustoz paneli</a></div></div>`;
  $('#tgGo').onclick=tgFlow;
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
    if(r&&r.st==='done'&&r.t){S={uid:r.uid,t:r.t,name:r.user.name,tgu:r.user.tgu};ls.set('session',JSON.stringify(S));toast('Xush kelibsiz, '+S.name.split(' ')[0]+'!');location.hash='#/me';return}
    if(r&&STAT[r.st])$('#tgStat').innerHTML='<span class="dot"></span><span>'+STAT[r.st]+'</span>';
    await new Promise(z=>setTimeout(z,400));
  }
  if(flow===ui.flow)$('#tgStat').innerHTML='<span>'+STAT.expired+'</span>';
}
/* the bot's "🌐 Saytga qaytish" button opens <site>/?tgn=<nonce> (06.12.2026, his "Yes, add the button"):
   finish the sign-in here, in whichever browser Telegram opened. Since api-ielts v7 (09.12.2026) a finished nonce is kept
   120 s, so both tabs can collect it; after that it is 'expired': this browser's saved session, else a gentle "go back" card. */
function tgAdopt(){let s=null;try{s=JSON.parse(ls.get('session')||'null')}catch(e){}
  if(!s||!s.t)return false;S=s;ui.flow++;tgGo('#/me');return true}
function tgGo(h){if(location.hash===h)route();else location.hash=h}
async function tgBack(n){
  history.replaceState(null,'',location.pathname+location.hash);
  if(S&&S.t){tgGo('#/me');return}
  show('#app');document.body.classList.add('lpx-signin');$('#appSub').textContent='IELTS platformasi';
  $('#view').innerHTML='<div class="ie-login"><div class="ie-lcard"><h1>EDUNEST IELTS’ga kirish</h1><div class="ie-wait"><span class="ie-spin"></span>Kirilmoqda…</div></div></div>';
  let ex=false;
  for(let i=0;i<3;i++){let r=null;try{r=await cpost({action:'tgPoll',nonce:n})}catch(e){await new Promise(z=>setTimeout(z,1500));continue}
    if(r&&r.st==='done'&&r.t){S={uid:r.uid,t:r.t,name:r.user.name,tgu:r.user.tgu};ls.set('session',JSON.stringify(S));toast('Xush kelibsiz, '+S.name.split(' ')[0]+'!');tgGo('#/me');return}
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
/* test days in a row: cur = the run that ends today (or yesterday: today is not over yet), best = the longest run */
function streak(res,now){const D=testDays(res).map(dnum),set=new Set(D),t=dnum(tday(now||Date.now()));
  let best=0,run=0,prev=null;for(const n of D){run=prev!=null&&n===prev+1?run+1:1;if(run>best)best=run;prev=n}
  let d=set.has(t)?t:t-1,cur=0;while(set.has(d)){cur++;d--}
  return {cur,best}}
/* the best result of each skill (the highest band; the same band: more right answers) */
function bests(res){const o={listening:null,reading:null};
  (res||[]).forEach(r=>{const k=skOf(r.test),b=o[k];if(!b||+r.band>+b.band||(+r.band===+b.band&&+r.raw>+b.raw))o[k]=r});return o}
const doneSet=res=>new Set((res||[]).map(r=>r.test));
/* this student in the race (api-ielts v2's board): km all time / this week / last week, the place (equal km = the same place),
   how many runners, km to the next place; null when the server sends no board (api-ielts v1) */
function kmMe(p){const R=p&&p.board&&p.board.rows;if(!R||!R.length)return null;const me=R.find(r=>r.me);if(!me)return null;
  const better=R.filter(r=>r.T>me.T);
  return {T:+me.T||0,w:+me.w||0,l:+me.l||0,place:better.length+1,n:R.length,gap:better.length?Math.min(...better.map(r=>r.T))-me.T:0,
    wplace:me.w>0?R.filter(r=>r.w>me.w).length+1:0}}

/* an unfinished test on this device (the player keeps it until its timer would have ended; 09.12.2026: also one inside Tahlil olami, tRun) */
function running(){if(!S)return null;let best=null;
  TESTS.forEach(x=>{try{const s=JSON.parse(ls.get('run:'+S.uid+':'+x.id)||'null');if(s&&s.end>Date.now()&&(!best||s.start>best.start))best={x,start:s.start}}catch(e){}
    const t=tRun(x.id);if(t&&t.end>Date.now()&&(!best||t.start>best.start))best={x,start:t.start}});return best&&best.x}
/* 09.12.2026 (one flow, his words: "the student need to do the test before entering to the tahlil olami ... the tahlil olami need to
   open only after the student finishes the test"): the Reading tests with Tahlil olami (AN: build.py copies test.html's list here) are
   taken in reading-tahlil.html#<id>, the test first, then its analysis. Only an attempt the old player (test.html) already holds on this
   device for one of them (half-done, or finished and not yet sent: oldRun, the same rule as test.html's and the loader's) is finished
   there. testHref = the link that opens a test (mode 'review' | 'redo': test.html's views of the latest saved attempt). */
const AN=['rp1','rp2','rp3','rp4','rp5','rp6','rp7','rp8','rp9','rp10','rp11','rp12','rp13','rp14','rp15','rp16','rp17','rp18','rp19','rp20','rp21','rp22','rp23','rp24','rp25','rp26','r27','rp28','rp29','rp30'];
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
  const done=new Set((res||[]).map(r=>r.test)),L=TESTS.filter(x=>x.k==='listening'),R=TESTS.filter(x=>x.k==='reading');
  /* V2 (IEL-04): the skill chosen before signing in (#/login/listening | reading): its first 40-question test not done yet */
  const w=ss.get('want');if(SK[w]){const x=TESTS.find(t=>t.k===w&&!done.has(t.id)&&QN(t.id)===40)||TESTS.find(t=>t.k===w&&!done.has(t.id));if(x)return {x,want:1,why:`Siz ${SK[w]}’ni tanladingiz — mana shu bo‘limdagi navbatdagi test.`,go:'Boshlash'}}
  const pl=L.filter(x=>done.has(x.id)).length/L.length,pr=R.filter(x=>done.has(x.id)).length/R.length;
  for(const k of (pl<=pr?['listening','reading']:['reading','listening'])){const x=newTest(k,done);if(x)return {x,why:done.size?'Hali ishlanmagan test. Listening va Reading’ni navbatma-navbat ishlash eng foydali.':'Birinchi testdan boshlang: natija va sertifikat darhol chiqadi.',go:'Boshlash'}}
  const x=TESTS.slice().sort((a,b)=>+bestOf(res,a.id).band-+bestOf(res,b.id).band)[0];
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
/* redesign Task 13: the student's target band (Maqsad on Asosiy: 5.0–9.0 in halves, or none). Saved on the server (api-ielts v10 igoal,
   edu.ielts_users.goal), so it follows the student to another phone; imy gives it back as user.goal. With no answer at all (no internet)
   it is kept on this device (ST+'goal:'+uid, the value as JSON) and shown, and sent on the next load or when the internet comes back;
   a refusal (an old server, an expired sign-in) keeps the server's goal. goalSet → true when the server saved it. */
const GOALS=[5,5.5,6,6.5,7,7.5,8,8.5,9];
const goalKey=uid=>ST+'goal:'+uid;
function goalPending(uid){const v=store(goalKey(uid));if(v==null)return undefined;try{const g=JSON.parse(v);return g===null||GOALS.includes(g)?g:undefined}catch(e){return undefined}}
function goalNow(p){const u=(p&&p.user)||{},uid=u.uid||(S&&S.uid),q=uid?goalPending(uid):undefined;if(q!==undefined)return q;
  const g=u.goal==null||u.goal===''?NaN:+u.goal;return GOALS.includes(g)?g:null}
async function goalSend(uid,t,g){let j=null;try{j=await cpost({action:'igoal',id:uid,t,goal:g})}catch(e){j=null}
  if(j&&j.ok){store(goalKey(uid),null);if(P&&P.user&&P.user.uid===uid){P.user.goal=g;pSave()}return true}
  if(j)store(goalKey(uid),null);return false}
async function goalSet(g){if(!S)return false;const uid=S.uid;store(goalKey(uid),JSON.stringify(g));return goalSend(uid,S.t,g)}
function goalFlush(){if(!S)return;const g=goalPending(S.uid);if(g!==undefined)goalSend(S.uid,S.t,g)}
addEventListener('online',goalFlush);
async function load(){
  const q={id:S.uid,t:S.t},ask=a=>cget(Object.assign({action:a},q)).catch(()=>null);
  /* redesign Task 13: + AI Speaking's entries (shared/bands.js aiBands: IELTS AI's read-only iaih, the Speaking band on Asosiy) */
  const [a,b,ai]=await Promise.all([ask('imy'),ask('iboard'),aiBands(CLOUD_URL,S.uid,S.t)]);
  let j=a;
  if(j&&j.ok===false&&j.error==='bad request')j=await ask('ime');   /* api-ielts v1 */
  if(!j)return null;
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
  const done=new Set((res||[]).map(r=>r&&r.test));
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
   SND: the site's three sounds, made in code (no sound files): crack (an ice-story block cracks: app/landing.js), chime (band9 turns the
   landing's crystal gold; a vault crystal opens: app/xazina.js) and click (the header's and the nav's buttons and links, and the app's
   own taps: shell.js sfx). Off by default: on only after the student switches it on (the header switches [data-snd]: the landing's
   #lpSnd, the app's #sndSw; Profil's "Ovozlar" is the same setting), remembered on this device (localStorage <ST>snd = '1').
   They are played by FEEL (platform/feel.js: his sound engine; sine partials and filtered noise rendered once into buffers, one output,
   the same sound within 50 ms plays once, nothing before the page's first tap). FEEL.init({snd:false}) in shell.js: its AudioContext is
   made on the first switch-on, inside that tap, and never before. Never in test.html: it has neither FEEL nor this file. */
const SND={
  get on(){return !!FEEL.get('snd')},
  toggle(){FEEL.set('snd',!FEEL.get('snd'));sndApply();if(FEEL.get('snd'))SND.click()},
  crack(){FEEL.sound('crack')},
  chime(){FEEL.sound('chime')},
  click(){FEEL.sound('click')}
};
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
/* ---- The band crystal (redesign "Break the Ice", 10.12.2026, plan Task 17) ----
   One source for both views. crystalModel(sc, seed, o) works out the crystal from the student's bands (sc = {L, R, W, S}: a band from 0
   to 9 each; anything else, or none, = that skill has no band yet) and a seed (seedOf(uid, at): the student's id and the result's time,
   never shown): four spires L, R, W, S in that order, taller for a higher band (h = 0.3 + 0.7 × band / 9), a skill with no band a short
   frozen stub (h 0.18); their widths, leans and turns and 5–9 chips of ice come from rng(seed), so the same inputs always give the same
   crystal. o.hot = the skill just tested (it glows red); o.gold = the band9 easter egg. crystalSVG draws the model (Lite, the landing's
   sample, the share card without 3D); fx/crystal.js builds it in 3D from the same model (crystalModel is a global of the page's script:
   js/app.js and js/test.js both have this file). The SVG's colours are the page's (var(--red), var(--frost)…) with the same colours as
   fallbacks, so it looks the same drawn as a picture (the share card), where the page's variables do not reach.
   CRYSTAL_URL, CRYSTAL_DEPS (build.py): js/crystal.js?v=… and the Three.js files it imports; crystalMod() fetches them whole (fetchRetry,
   where the page has it: a file cut halfway is fetched again) and imports js/crystal.js, once (again after a failure). */
const CRYSTAL_URL=new URL('js/crystal.js?v=97e9540ce7',document.baseURI).href,CRYSTAL_DEPS=['vendor/three-0.187.0/three.module.js?v=104f561458','vendor/three-0.187.0/three.core.js'];   // build.py: js/crystal.js?v=… and the Three.js files it imports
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
const CRY_LEAN={L:-.1,R:.1,W:-.32,S:.3};   // each spire's lean (radians; + = its tip to the right): the cluster fans out
/* a band: a number (or a number as text) from 0 to 9; else null */
function cryBand(v){if(typeof v==='string'&&v.trim()!=='')v=+v;return typeof v==='number'&&isFinite(v)&&v>=0&&v<=9?v:null}
function crystalModel(sc,seed,o){
  sc=sc||{};o=o||{};const r=rng(seed);
  const spires=CRY_K.map(k=>{const b=cryBand(sc[k]),stub=b===null;
    return {k,band:b,h:stub?.18:.3+.7*b/9,r:.82+r()*.3,lean:CRY_LEAN[k]+(r()-.5)*.12,turn:r()*Math.PI/3,stub,hot:!stub&&o.hot===k}});
  const n=5+Math.floor(r()*5),chips=[];
  for(let i=0;i<n;i++)chips.push({x:r()*2-1,y:r(),s:.5+r()*.5,a:r()*360});
  return {spires,chips,gold:!!o.gold};
}
/* the SVG: viewBox 240 × 300, the spires standing on a floe of ice at y = 262; each spire a hexagonal prism seen from the side (its shaded
   face .f1, its lit face .f2, the ridge between them, a pointed tip); stubs first, the glowing spire last (in front); each .cs group can
   grow (CSS scaleY from its foot: the landing, the result screen) */
function crystalSVG(sc,seed,o){
  const m=crystalModel(sc,seed,o),G=m.gold,f=n=>(+n).toFixed(1),B=262,HM=214,X={L:106,R:136,W:76,S:166};
  const col=s=>G?['#B98A2E','#E8B54A',s.stub?.45:1,s.stub?.6:1]   // [shaded face, lit face, their opacities]
    :s.hot?['var(--red,#E3101F)','var(--red-light,#FF4D57)',1,1]
    :s.stub?['var(--frost,#D6E2EC)','var(--frost,#D6E2EC)',.16,.32]
    :['var(--frost,#D6E2EC)','var(--snow,#F4F8FB)',.58,.94];
  const rank=s=>s.stub?0:s.hot?2:1;
  const sp=m.spires.slice().sort((a,b)=>rank(a)-rank(b)).map(s=>{
    const x=X[s.k],H=s.h*HM,hw=13*s.r,tl=Math.min(H*.34,hw*2.1),ys=B-H+tl,t=s.turn/(Math.PI/3),rx=x+hw*(t*1.2-.6),ax=x+(rx-x)*.45,ay=B-H,c=col(s);
    const L=f(x-hw),Rr=f(x+hw),RX=f(rx),YS=f(ys),A=f(ax)+','+f(ay);
    const out=`${L},${B} ${L},${YS} ${A} ${Rr},${YS} ${Rr},${B}`;
    return `<g transform="rotate(${f(s.lean*180/Math.PI)} ${x} ${B})"><g class="cs${s.stub?' stub':''}${s.hot?' hot':''}" data-k="${s.k}">`+
      (s.hot&&!G?`<polygon points="${out}" fill="none" stroke="var(--red,#E3101F)" stroke-width="8" stroke-opacity=".26" stroke-linejoin="round"/>`:'')+
      `<polygon class="f1" points="${L},${B} ${L},${YS} ${A} ${RX},${YS} ${RX},${B}" style="fill:${c[0]}" fill-opacity="${c[2]}"/>`+
      `<polygon class="f2" points="${RX},${B} ${RX},${YS} ${A} ${Rr},${YS} ${Rr},${B}" style="fill:${c[1]}" fill-opacity="${c[3]}"/>`+
      `<polyline points="${RX},${B} ${RX},${YS} ${A}" fill="none" stroke="#fff" stroke-opacity="${s.stub?.22:.5}" stroke-width="1"/></g></g>`;
  }).join('');
  const ch=m.chips.map(c=>{const cx=120+c.x*92,cy=266+(c.y-.5)*22,z=3+c.s*6,a=c.a*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
    const P=[[0,-z],[z*.55,0],[0,z],[-z*.55,0]].map(([u,v])=>f(cx+u*co-v*si)+','+f(cy+u*si+v*co)).join(' ');
    return `<polygon class="cc" points="${P}" style="fill:${G?'#E8B54A':'var(--snow,#F4F8FB)'}" fill-opacity="${G?.85:.62}"/>`}).join('');
  const have=m.spires.filter(s=>!s.stub);
  const label='Band kristali: '+(have.length?have.map(s=>CRY_NAME[s.k]+' '+f(s.band)).join(', '):'hali natija yo‘q');
  return `<svg viewBox="0 0 240 300" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg" class="cry${G?' gold':''}">`+
    `<polygon class="cb" points="30,266 62,251 178,251 210,266 178,281 62,281" style="fill:${G?'#E8B54A':'var(--frost,#D6E2EC)'}" fill-opacity="${G?.18:.1}" stroke="${G?'#E8B54A':'#D6E2EC'}" stroke-opacity=".28"/>`+
    sp+ch+'</svg>';
}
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
  // the crystal, standing on y = 1230
  let url=null;
  try{
    let im,w,h;
    if(o.img){im=await createImageBitmap(o.img);const s=Math.min(840/im.width,880/im.height);w=im.width*s;h=im.height*s}
    else{url=URL.createObjectURL(new Blob([crystalSVG(o.sc||{},o.seed,{hot:o.hot,gold:o.gold}).replace('<svg ','<svg width="704" height="880" ')],{type:'image/svg+xml'}));
      im=await shareImg(url);w=704;h=880}
    x.drawImage(im,540-w/2,1230-h,w,h);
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
  if(typeof tryStart==='function')tryStart();   /* upgrade U1 (13.12.2026): the try-it card fills now (demo.json is preloaded), once per page load */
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
const STORY_URL=new URL('js/story.js?v=7e6c7b2e32',document.baseURI).href,STORY_DEPS=['vendor/three-0.187.0/three.module.js?v=104f561458','vendor/three-0.187.0/three.core.js'];   // build.py: js/story.js?v=… and the Three.js files it imports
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
   lpCrystal(), once: the made-up sample (Listening 7.5, Reading 8.0; Writing and Speaking stubs) drawn at once by crystalSVG in #lpCrystal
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
  if(c){c.setAttribute('role','img');c.setAttribute('aria-label',s?s.getAttribute('aria-label'):'Band kristali')}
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
  if(!B.length)return;B.forEach(b=>{b.dataset.io='1'});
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
 gem:'<svg viewBox="0 0 24 24"><path d="M12 2.5 17.5 9 12 21.5 6.5 9z"/><path d="M6.5 9h11M12 2.5v19"/></svg>',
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
addEventListener('storage',e=>{if(e.key===ST+'snd')sndApply()});
sndApply();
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
let lastFetch=0;
/* the phone's Back button can bring this page back from the browser's memory (no new page load): ask again at once, as a page load does */
addEventListener('pageshow',e=>{if(e.persisted&&location.hash.startsWith('#/me')){lastFetch=0;route()}});
async function me(h){
  const tab=VIEWS[h[1]]?h[1]:'home';ui.stab=tab;ui.sub=h[2]?decodeURIComponent(h[2]):'';
  stShow(VIEWS[tab].night);setBack(VIEWS[tab].back||null,VIEWS[tab].backLabel);
  if(!P||P.user.uid!==S.uid){P=pCached();lastFetch=0}
  ui.meHtml=null;ui.xsDone=0;   /* Imtihon xonasi lands on the tapped skill once per visit (xona.js xonaBind) */
  if(P)drawMe();else view().innerHTML='<div class="wrap"><div class="loading" style="margin-top:60px"><div class="spin"></div>Yuklanmoqda…</div></div>';
  /* every imy / ime the server answers adds 1 to the teacher's "Kirishlar" (visits): a page load asks once, tab changes within 10 minutes reuse the data */
  if(P&&P.ik&&Date.now()-lastFetch<600000)return;
  const uid=S.uid;let r=null;try{r=await load()}catch(e){}
  if(!S||S.uid!==uid||!location.hash.startsWith('#/me'))return;
  if(r&&r.auth){toast('Qaytadan kiring');out();return}
  if(!r){if(!P){view().innerHTML=`<div class="wrap"><div class="card sec"><h3>Internet aloqasi yo‘q</h3><p class="muted">Aloqani tekshirib, qayta urinib ko‘ring.</p><button class="btn red big" id="meRetry" type="button">Qayta urinish</button></div></div>`;
    $('#meRetry').onclick=()=>{lastFetch=0;route()}}return}
  lastFetch=Date.now();drawMe();document.body.dataset.meAt=String(lastFetch);
  flushOB();
}
function drawMe(){
  if(!P)return;const tab=ui.stab,V=VIEWS[tab]||VIEWS.home;
  const html=`<div class="wrap st anim${V.cls?' '+V.cls:''}">${V.html(P)}</div>`+stNav(V.nav||NAVOF[tab]||tab);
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
const globeOpen=k=>{ui.gsec=k;sfx('open');location.hash='#/me/xona/'+k};   /* Imtihon xonasi on that skill alone (xona.js) */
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
    dots(bd,true,1.5*sc,'#BB9CFF',.3,.95);
    path(G.coast,bc,true);ctx.globalCompositeOperation='lighter';
    if(!lo){ctx.strokeStyle='rgba(180,142,255,.28)';ctx.lineWidth=3.2;ctx.stroke()}
    ctx.strokeStyle='rgba(236,219,255,.85)';ctx.lineWidth=1.1;ctx.stroke();ctx.globalCompositeOperation='source-over';
    ctx.strokeStyle='rgba(208,175,255,.55)';ctx.lineWidth=1.4;disc(Rs);ctx.stroke();
    orbits(true);
    /* the sections: a glass badge on a thin stem above its place, back to front */
    S.hit=[];const zt=GR/D;
    const pins=C.map((c,i)=>{const v=rv(c.v),b0=[v[0]*GR,v[1]*GR,v[2]*GR],q=[b0[0]*HM,b0[1]*HM,b0[2]*HM];return{i,fz:v[2],b:pj(b0),q,s:pj(q)}}).sort((a,b)=>a.q[2]-b.q[2]);
    for(const o of pins){const r=R[o.i],sel=o.i===S.sel,x=o.s[0],y=o.s[1];
      let al=Math.max(0,Math.min(1,(o.fz-zt+.1)/.28));if(S.sel>=0&&!sel)al*=1-.8*zp;if(sel)al=1;
      if(al<.03)continue;
      const pr=20*Math.min(1.25,Math.max(.8,o.s[2]/k0))*(sel?1.08:1);
      ctx.globalAlpha=al*.85;ctx.strokeStyle=r.c;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(o.b[0],o.b[1]);ctx.lineTo(x,y);ctx.stroke();
      ctx.globalCompositeOperation='lighter';
      let g=ctx.createRadialGradient(o.b[0],o.b[1],0,o.b[0],o.b[1],7);g.addColorStop(0,r.c);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(o.b[0],o.b[1],7,0,TAU);ctx.fill();
      g=ctx.createRadialGradient(x,y,pr*.7,x,y,pr*2.1);g.addColorStop(0,r.c);g.addColorStop(1,'rgba(0,0,0,0)');ctx.globalAlpha=al*.4;ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,pr*2.1,0,TAU);ctx.fill();
      ctx.globalCompositeOperation='source-over';
      if((r.open||sel)&&!RM){const ph=(t/1500+o.i*.27)%1;ctx.strokeStyle=r.c;ctx.globalAlpha=al*(1-ph)*.8;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,pr+ph*14,0,TAU);ctx.stroke()}
      ctx.globalAlpha=al;ctx.fillStyle='rgba(7,13,30,.9)';ctx.beginPath();ctx.arc(x,y,pr,0,TAU);ctx.fill();ctx.lineWidth=sel?3:2;ctx.strokeStyle=r.c;ctx.stroke();
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.font=Math.round(pr*1.02)+'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';ctx.fillText(r.e,x,y+1);
      const la=sel?1:al*Math.max(0,Math.min(1,(o.fz-zt)/.25));
      if(la>.05){const sub=r.game?'':r.d+'/'+r.n;ctx.font='700 13px Inter,system-ui,sans-serif';
        const w1=ctx.measureText(r.l).width;ctx.font='600 12px Inter,system-ui,sans-serif';const w2=ctx.measureText(sub).width,w=w1+(sub?w2+26:20),ly=Math.min(y+pr+7,H-26);
        const lx=Math.max(4,Math.min(W-4-w,x-w/2));   /* keep the whole label inside the frame */
        ctx.globalAlpha=la;ctx.fillStyle='rgba(8,13,32,.86)';pill(lx,ly,w,23,11.5);ctx.fill();
        ctx.strokeStyle=r.c;ctx.lineWidth=1.5;ctx.stroke();ctx.textAlign='left';ctx.fillStyle='#fff';ctx.font='700 13px Inter,system-ui,sans-serif';ctx.fillText(r.l,lx+10,ly+12);
        ctx.fillStyle=r.c;ctx.font='600 12px Inter,system-ui,sans-serif';ctx.fillText(sub,lx+16+w1,ly+12)}
      ctx.globalAlpha=1;
      if(al>.5)S.hit.push({i:o.i,x,y:y+6,r:pr+14})}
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
    S.hit.forEach(h=>{const q=Math.hypot(h.x-x,h.y-y);if(q<h.r&&q<bd){bd=q;best=h}});
    if(best){if(host)pick(best.i,true);else globeOpen(R[best.i].k)}else if(S.sel>=0)unpick()};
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
function asNextHTML(p){const n=navNext(p.res,goalNow(p)),x=n.x;
  return `<a class="as-next" href="${testHref(x.id)}"><span class="as-nt">Keyingi qadam: <b>${esc(TN(x.id))}</b></span><small>${esc(n.why)}</small><i aria-hidden="true">→</i></a>`}
function asBandsHTML(p){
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
function asStreakHTML(p){const st=streak(p.res);
  return `<div class="card as-st"><h2>Ketma-ket kunlar</h2><div class="as-sn">${ruN(st.cur,0)}<span>kun</span></div><small>Eng uzun seriya: ${st.best} kun</small></div>`}
/* the numbers count up (and the bars grow) once per page load; a redraw (a new goal, fresh data) shows them at once */
function asRoll(){const anim=!ui.asRolled,root=$('#view .asosiy');ui.asRolled=1;
  if(!anim&&root)root.classList.add('still');
  document.querySelectorAll('#view .asosiy [data-ru]').forEach(e=>{const to=+e.dataset.ru,dec=+e.dataset.dec||0;
    if(!anim){e.dataset.rolled='1';return}e.textContent=(0).toFixed(dec);rollUp(e,to,{dec,ms:900})})}

/* "Xatolarim": every wrong answer in one place (#/me/xato). The numbers are from the student's last visit of that page (a short summary
   on this device); before the first visit the card only says what the page is. */
const XICON='<svg viewBox="0 0 24 24"><path d="M6 3.5h10.5A2.5 2.5 0 0 1 19 6v14.5H7.5A2.5 2.5 0 0 1 5 18V4.5a1 1 0 0 1 1-1z"/><path d="M5 18a2.5 2.5 0 0 1 2.5-2.5H19"/><path d="M9.5 7.5l4 4M13.5 7.5l-4 4"/></svg>';
/* the old server (api-ielts v1) sends no saved answers: no Xatolarim then */
function xatoCard(p){if(!p.v2)return '';let s=null;try{s=JSON.parse(store(ST+'xato:s:'+p.user.uid)||'null')}catch(e){}
  const n=s?+s.due||0:null;
  return `<a class="card dxato" href="#/me/xato"><span class="dx-ic" aria-hidden="true">${XICON}</span><span class="dx-t"><b>Xatolarim</b><small>${n==null?'Listening va Reading testlaringizdagi xatolar bir joyda: savol, javobingiz va to‘g‘ri javob':n?`${n} ta xato tuzatishni kutmoqda`:'Hamma xatolar tuzatilgan 👏'}</small></span><span class="dx-go"><span>${n?'Ishlash':'Ochish'}</span><i aria-hidden="true">→</i></span></a>`}

/* "Bu hafta" (Monday to Sunday, Tashkent days) next to last week: test days, tests, minutes, km; the weekly race place */
function weekHTML(p){const res=p.res.filter(r=>r.at),km=kmMe(p),td=tday(Date.now()),tn=dnum(td),mon=tn-(new Date(td+'T12:00:00Z').getUTCDay()+6)%7;
  const inW=(at,w)=>{const n=dnum(tday(at));return n>=mon-7*w&&n<=mon-7*w+6};
  const cnt=w=>{const R=res.filter(r=>inW(r.at,w));return {days:new Set(R.map(r=>tday(r.at))).size,tests:R.length,min:R.reduce((s,r)=>s+(+r.mins||0),0)}};
  const c=cnt(0),l=cnt(1),had=res.some(r=>dnum(tday(r.at))<mon);   /* "last week" only for a student who was here before this week */
  const cmp=(x,y)=>had?`<small class="${x>y?'up':x<y?'dn':''}">o‘tgan hafta: ${y}</small>`:'';
  const days=new Set(res.map(r=>tday(r.at)));
  let cells='';for(let i=0;i<7;i++){const n=mon+i,on=days.has(dstr(n));cells+=`<span class="dw-d${on?' on':''}${n===tn?' td':''}${n>tn?' fu':''}"><i aria-hidden="true">${on?'✓':''}</i><small>${WD[(i+1)%7]}</small></span>`}
  const dd=n=>dstr(n).slice(8,10)+'.'+dstr(n).slice(5,7);
  const race=km?`<a class="dw-r" href="#/me/liga"><span>🏁 Hafta poygasi: ${km.wplace?`<b>${km.wplace}-o‘rin</b> · ${km.n} kishi ichida`:'<b>start chizig‘idasiz</b> — birinchi kilometrni bosib o‘ting'}</span><i aria-hidden="true">→</i></a>`:'';
  return `<section class="card dweek" aria-label="Bu hafta">
    <div class="dw-h"><h2>Bu hafta</h2><small>${dd(mon)} – ${dd(mon+6)}</small></div>
    <div class="dw-days" role="img" aria-label="Bu hafta ${c.days} kun test ishladingiz">${cells}</div>
    <div class="dw-n"><div><b>${c.days}<i>/7</i></b><span>test kuni</span>${cmp(c.days,l.days)}</div><div><b>${c.tests}</b><span>test ishlandi</span>${cmp(c.tests,l.tests)}</div>
      <div><b>${c.min}</b><span>daqiqa</span>${cmp(c.min,l.min)}</div><div><b>${km?km.w:'–'}</b><span>km</span>${km?cmp(km.w,km.l):''}</div></div>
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
  +`<a class="card dxato iesp iewr" id="wrCard" href="writing.html"><span class="dx-ic" aria-hidden="true">✍️</span><span class="dx-t"><b>Writing AI</b><small>Yozing — AI IELTS ekzaminatori kabi baholaydi</small></span><span class="dx-go"><em class="iesp-b">Task 1 · Task 2</em><i aria-hidden="true">→</i></span></a>`;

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
  const L=OB.list(uid);if(!L.length)return;let sent=0;for(const a of L){const r=await OB.send(uid,S.t,a,CLOUD_URL);if(r==='ok')sent++;if(r==='auth')break}
  if(!S||S.uid!==uid)return;if(sent){toast(sent+' ta natija ustozga yuborildi ✓');lastFetch=0;route()}else{ui.meHtml=null;drawMe()}}
/* Asosiy; after it, until Dars xonasi comes (Task 14), the guide card, with the teacher card (kept: the student's way to write to or call
   the teacher). The test library is Imtihon xonasi's (app/xona.js, Task 15). */
/* upgrade U4 (13.12.2026): the goal crystal (with at least one result): his crystal now (the result crystal's drawing, shared/bands.js
   scoresAt + crystal-svg.js, seeded by his newest result) and, with a goal, the same seed's crystal at the goal over it as an outline
   (the dashes: IELTS - DESIGN - CSS's theme.css on svg.as-cry-goal) */
function asCryHTML(p){const res=p.res||[];if(!res.length)return '';
  const nw=res.reduce((a,b)=>(+b.at||0)>(+a.at||0)?b:a),g=goalNow(p),seed=seedOf((p.user&&p.user.uid)||(S&&S.uid)||'',+nw.at||0);
  const now=crystalSVG(scoresAt(res,undefined,p.ai||[]),seed).replace('class="cry','class="as-cry-now cry');
  const goal=g!=null?crystalSVG({L:g,R:g,S:g},seed).replace('<svg','<svg aria-hidden="true"').replace('class="cry','class="as-cry-goal cry'):'';
  return `<section class="card as-cry" aria-labelledby="asCryH">${now}${goal}<h2 id="asCryH">Kristalingiz maqsad sari o‘smoqda</h2>
    <p>Har test kristalni o‘stiradi. Shtrix chiziqqa yetsangiz — maqsadga yetdingiz.</p>
    <p class="as-cry-leg">${g!=null?`- - - maqsad: ${g.toFixed(1)}`:'Maqsadni tanlang: kristalda maqsad chizig‘i chiqadi.'}</p></section>`}
/* upgrade U4: the weak card (navigator.js navWeak: the part where most points go, over the 3 newest results with part scores); U6: .as-wk-v
   holds the teacher's note on that part (app/voice.js voiceWeak), and is there only when that note is recorded */
const asF=v=>{const s=(Math.round(v*10)/10).toFixed(1);return s.endsWith('.0')?s.slice(0,-2):s};
function asWeakHTML(p){const w=navWeak(p.res);if(!w)return '';const v=voiceHTML(voiceWeak(w));
  const t=w.size!=null?`Oxirgi ${w.n} ta testda o‘rtacha ${asF(w.avg)} / ${w.size}. Boshqa qismlarda o‘rtacha ${asF(w.oth)} / ${w.size}.`
    :`Oxirgi ${w.n} ta testda o‘rtacha ${w.pct}%. Boshqa qismlarda o‘rtacha ${w.opct}%.`;
  return `<section class="card as-wk" aria-labelledby="asWkH"><h2 id="asWkH">Ball eng ko‘p shu yerda ketyapti</h2><p class="as-wk-part">${SK[w.k]} · ${navPartName(w.k,w.i)}</p><p class="as-wk-txt">${t}</p>${v?`<div class="as-wk-v">${v}</div>`:''}</section>`}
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
  ['K','<path d="M12 2 5 9l7 13 7-13z"/><path d="M5 9h14"/>'],
  ['Y','<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4"/>'],
  ['P','<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>']
].map(([k,d])=>[k,`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`]));
function obMenuHTML(R){const I=(k,l,h,e)=>`<a class="ob-i" data-k="${k}" href="${h}"><i class="ob-ic">${OB_IC[k]}</i><b>${l}</b>${e?`<em>${e}</em>`:''}</a>`;
  return `<nav class="ob-menu" aria-label="Bo‘limlar"><a class="ob-sp" href="speaking.html"><i class="ob-ic">${OB_IC.S}</i><b>Speaking AI</b><small>Gapiring — AI IELTS ekzaminatori kabi baholaydi</small><em>Part 1 · 2 · 3</em></a>`
    +`<a class="ob-sp ob-wr" href="writing.html"><i class="ob-ic">${OB_IC.W}</i><b>Writing AI</b><small>Yozing — AI IELTS ekzaminatori kabi baholaydi</small><em>Task 1 · Task 2</em></a>`   /* 19.12.2026 IELTS AI's writing.html */
    +I('L','Listening','#/me/xona/listening',R[0].d+'/'+R[0].n)+I('R','Reading','#/me/xona/reading',R[1].d+'/'+R[1].n)+I('X','Xatolarim','#/me/xato')+I('T','Tahlil','#/me/tahlil')
    +I('D','Dars','#/me/dars')+I('K','Kristallar','#/me/xazina')+I('Y','Reyting','#/me/liga')+I('P','Profil','#/me/profil')+'</nav>'}
function homeHTML(p){const R=globeRegions(p);ui.greg=R;   /* the planet's places and the menu's counts: the same as Imtihon xonasi's */
  return `<section class="asosiy ob" aria-label="Asosiy"><div class="ob-stage"><div class="ob-sky" aria-hidden="true"><div class="glbc"><canvas id="glbCv"></canvas></div></div>`
    +`${asHiHTML(p)}${asNextHTML(p)}${obHTML()}${obMenuHTML(R)}</div>${voiceHTML(voicePickHome(p))}${asCryHTML(p)}${asBandsHTML(p)}${asWeakHTML(p)}<div class="as-duo">${asStreakHTML(p)}</div></section>`
  +extrasHTML()}
function homeBind(){asRoll();voiceBind();   /* upgrade U6: the voice cards' buttons */
  globeInit();   /* Orbita: the planet behind the menu; a tap on a place opens it on Imtihon xonasi (globe.js globeOpen) */
  /* Maqsad: saved at once; with no internet it is kept on this device and sent later (data.js goalSet) */
  const gs=$('#asGoal');if(gs)gs.onchange=async()=>{const v=gs.value===''?null:+gs.value;gs.disabled=true;sfx('tap');
    const ok=await goalSet(v),kept=!ok&&!!S&&goalPending(S.uid)!==undefined;
    toast(ok?(v==null?'Maqsad olib tashlandi':'Maqsad saqlandi: '+v.toFixed(1)):kept?'Internet yo‘q: maqsad shu qurilmada saqlandi va internet bo‘lganda yuboriladi':'Maqsad saqlanmadi — qayta urinib ko‘ring');
    ui.meHtml=null;drawMe()}}
VIEWS.home={html:homeHTML,bind:homeBind,night:true};   /* Orbita: always the night look */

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
function tileHTML(x,res){const b=bestOf(res,x.id),q=QN(x.id),st=tileState(x.id),run=st==='Davom etmoqda'||st==='Vaqt tugagan — topshiring',an=AN.includes(x.id),ao=an&&anOpen(x.id,res),[tt,tu]=tileName(x);return `<a class="ie-tile ie-${x.k}${b?' done':''}" href="${testHref(x.id)}">
  <span class="ie-tn"><small>${SK[x.k]}${q>40?' · mashq':''}</small>${esc(tt)}</span>${tu?`<span class="ie-tname">${esc(tu)}</span>`:''}<span class="ie-tm">${q} savol · ${x.k==='listening'?'~':''}${x.min} daqiqa${st?` · <b class="ie-tst">${st}</b>`:''}</span>
  <span class="ie-tbest">${b?`Eng yaxshi: <b>${(+b.band).toFixed(1)}</b> · ${b.raw}/${QN(x.id)}`:'Yangi'}</span>${an?`<span class="ie-tan${ao?' on':''}">${ao?'🔓 Tahlil olami ochiq':'🔒 Tahlil olami · test tugagach ochiladi'}</span>`:''}<span class="ie-tgo">${run?'Davom ettirish':ao&&inTahlil(x.id)?'Tahlil olami':b?'Qayta ishlash':'Boshlash'} →</span></a>`}
/* a skill's tiles g in groups (V2 I2-01): the 40-question exam-format mocks first, then the longer sets as extra practice. The list view
   and, since 13.12.2026, the globe's panel (globe.js gpanelHTML) show the same groups */
function libHTML(g,res){const ex=g.filter(x=>QN(x.id)===40),px=g.filter(x=>QN(x.id)!==40);
  return `<h3 class="ie-mode">Imtihon formati · 40 savol · vaqt bilan</h3><div class="ie-lib">${ex.map(x=>tileHTML(x,res)).join('')}</div>${px.length?`<h3 class="ie-mode">Qo‘shimcha mashq · ${Math.min(...px.map(x=>QN(x.id)))}–${Math.max(...px.map(x=>QN(x.id)))} savol · band rasmiy jadvalga to‘g‘ri kelmaydi</h3><div class="ie-lib">${px.map(x=>tileHTML(x,res)).join('')}</div>`:''}`}
/* the skill shown: the URL's, else the one last opened, else Listening */
const xsk=()=>SK[ui.sub]?ui.sub:SK[ui.gsec]?ui.gsec:'listening';
/* the switch: two links, the shown skill marked (aria-current) */
const xswHTML=cur=>`<nav class="xsw" aria-label="Bo‘limlar">${['listening','reading'].map(k=>`<a href="#/me/xona/${k}"${k===cur?' class="on" aria-current="page"':''}>${SK[k]}</a>`).join('')}</nav>`;
/* the list of one skill's tests; its heading (#xs-<skill>) takes the focus when a tap on that skill opened the room */
function listHTML(p,cur){const done=doneSet(p.res);
  return `<div class="vtogrow"><h2 class="sech">Barcha testlar</h2>${xswHTML(cur)}</div>`+[cur].map(k=>{const g=TESTS.filter(x=>x.k===k),d=g.filter(x=>done.has(x.id)).length;
    return `<section class="ie-skill"><div class="ie-sh"><h2 class="ie-h2" id="xs-${k}" tabindex="-1">${SK[k]}</h2><span>${d} / ${g.length} ishlangan</span></div>${libHTML(g,p.res)}</section>`}).join('')}

function xonaHTML(p){return `<section class="xona" aria-labelledby="xnH"><header class="xn-h"><h1 class="pgh" id="xnH">Imtihon xonasi</h1>
  <p class="muted">Listening va Reading testlari: imtihon formatida va qo‘shimcha mashq. Natija test tugashi bilan chiqadi.</p></header>
  ${listHTML(p,xsk())}${speakHTML()}</section>`}
/* once per visit (shell.js me() clears ui.xsDone): the page from the top; a tap on a skill (home menu, planet place) focuses that skill's
   heading, the switch keeps the focus on itself; a redraw with fresh data in the same visit only gives the focus back */
function xonaBind(){const k=xsk();ui.gsec=k;
  document.querySelectorAll('#view .xsw a').forEach(a=>a.addEventListener('click',()=>{ui.xsSw=1}));
  const f=()=>ui.xsSwOn?$('#view .xsw a.on'):SK[ui.sub]?$('#xs-'+k):null;
  if(ui.xsDone){const h=f();if(h&&(!document.activeElement||document.activeElement===document.body))h.focus({preventScroll:true});return}
  ui.xsDone=1;ui.xsSwOn=ui.xsSw;ui.xsSw=0;scrollTo(0,0);
  const h=f();if(h)h.focus({preventScroll:true})}
VIEWS.xona={html:xonaHTML,bind:xonaBind};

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
function lgMe(R,k,p,w){const me=R.find(r=>r.me);if(!me)return '';const wk=k==='w',n=nextTest(p.res),st=streak(p.res);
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
  if(!p.board)return `<h1 class="pgh">Reyting</h1><div class="card sec"><p class="muted">Reyting hozir yuklanmadi. Birozdan so‘ng qayta urinib ko‘ring.</p></div>`;
  const w=lgWeek(p),k=w&&store(ST+'lgv:'+S.uid)!=='t'?'w':'t',R=lgRank(lgRows(p),k);
  const tabs=w?`<div class="seg lgseg" role="tablist" aria-label="Reyting davri">${[['w','Bu hafta'],['t','Umumiy']].map(([v,l])=>`<button type="button" role="tab" data-lgv="${v}" class="${k===v?'on':''}" aria-selected="${k===v}">${l}</button>`).join('')}</div>`:'';
  return `<h1 class="pgh">Reyting</h1>
  <p class="muted lgsub">EDUNEST IELTS o‘quvchilari. Kilometrlar faqat to‘g‘ri javoblar uchun beriladi.${w?' Har dushanba yangi haftalik poyga boshlanadi.':''}</p>
  ${rulesBar()}${lgTrack(R,k,w,tabs)}${lgMe(R,k,p,w)}${k==='w'?lgLast(R,w):''}${lgList(R,k)}`}
function ligaBind(){const lrb=$('#lgRules');if(lrb)lrb.onclick=()=>{sfx('open');rulesPop()};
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
  const done=doneSet(res),L=TESTS.filter(x=>x.k===k),x=newTest(k,done);
  if(x)return {x,go:L.some(t=>done.has(t.id))?'Keyingi test':'Boshlash'};
  return {x:L.slice().sort((a,b)=>+bestOf(res,a.id).band-+bestOf(res,b.id).band)[0],go:'Qayta ishlash'}}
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
function tahlilHTML(p){return `<h1 class="pgh">Tahlil</h1><p class="muted lgsub">Barcha raqamlar faqat sizning natijalaringizdan hisoblanadi.</p>${xatoCard(p)}${weekHTML(p)}${skillsHTML(p)}
  <nav class="tl-nav" aria-label="Ko‘nikmalar">${Object.keys(SK).map(k=>`<a href="#/me/tahlil/${k}" data-k="${k}" style="--sc:${SKC[k]}"><span class="dsi" aria-hidden="true">${SKI[k]}</span>${SK[k]}</a>`).join('')}</nav>
  ${tlSkill('listening',p)}${tlSkill('reading',p)}`}
function tlGo(k){const el=$('#tl-'+k);if(el)setTimeout(()=>el.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),60)}
/* #/me/tahlil/<skill> opens at that skill; its button again (the same address: no hashchange) scrolls there too */
function bindTahlil(){ringAnim();if(SK[ui.sub])tlGo(ui.sub);
  document.querySelectorAll('#view .tl-nav a').forEach(a=>a.onclick=e=>{if(location.hash==='#/me/tahlil/'+a.dataset.k){e.preventDefault();tlGo(a.dataset.k)}})}
VIEWS.tahlil={html:tahlilHTML,bind:bindTahlil};

/* ================= IELTS 2.0: the "Profil" tab (Multi-Level's, 02.12.2026) =================
   Name, Telegram and the day the student joined, km; test days in a row (🔥) and the calendar of test days; the band of every result;
   all results, newest first, with "Qayta ishlash" and, on the latest attempt of a test when the server sent its answers (api-ielts v2),
   "Ko‘rib chiqish" (test.html#<id>/review shows the latest attempt); this device's sound and vibration; "Hisobdan chiqish".
   No avatars, levels or gifts: IELTS has none. */
const jMs=v=>{const n=typeof v==='number'?v:Date.parse(v||'');return isFinite(n)&&n>0?n:0};
/* the calendar of test days: the last `weeks` weeks, Monday to Sunday, this week last (Multi-Level's, by Tashkent days) */
function heatHTML(days,weeks){const set=new Set(days),now=tday(Date.now()),end=dnum(now),wd=new Date(now+'T12:00:00Z').getUTCDay(),last=end+(6-((wd+6)%7));
  const first=last-weeks*7+1,inside=days.filter(s=>{const n=dnum(s);return n>=first&&n<=end}).length;let cols='';
  for(let w=0;w<weeks;w++){let c='';for(let d=0;d<7;d++){const n=first+w*7+d,s=dstr(n);c+=`<i class="${n>end?'fu':set.has(s)?'on':''}" title="${s}"></i>`}cols+=`<span>${c}</span>`}
  return `<div class="heatw"><div class="heatl" aria-hidden="true"><span>Du</span><span></span><span>Ch</span><span></span><span>Ju</span><span></span><span>Ya</span></div><div class="heat" role="img" aria-label="Test ishlangan kunlar: ${inside} kun">${cols}</div></div>
    <div class="heatk" aria-hidden="true"><i></i> test ishlanmagan <i class="on"></i> test ishlangan kun</div>`}
/* the last 7 days: 🔥 on a test day (Multi-Level's) */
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
function profHTML(p){const u=p.user||{},nm=u.name||(S&&S.name)||'',R=p.res,days=testDays(R),st=streak(R),today=days.includes(tday(Date.now())),km=kmMe(p),bs=bests(R),jt=jMs(u.joined),dn=doneSet(R);
  const pts=R.filter(r=>okT(r.at)).slice().reverse().map(r=>({l:dmT(r.at),v:+r.band||0,t:TN(r.test)+' · Band '+band1(r.band)}));
  const seen=new Set(),rows=R.map(r=>{const t=TESTS.find(x=>x.id===r.test),latest=!seen.has(r.test);seen.add(r.test);
    const rev=!!(t&&latest&&p.v2&&r.ans&&typeof r.ans==='object'&&Object.keys(r.ans).length);
    return `<div class="rrow"><span class="rsc ${pcCls(Math.round((+r.raw||0)/QN(r.test)*100))}">${band1(r.band)}</span><span class="rtx"><b>${esc(TN(r.test))}</b><small>${okT(r.at)?dmyT(r.at)+' '+hmT(r.at)+' · ':''}${+r.raw||0}/${QN(r.test)} to‘g‘ri${+r.mins>0?' · '+Math.round(+r.mins)+' daqiqa':''}</small>${t?`<span class="rlk">${inTahlil(t.id)?`<a href="${testHref(t.id)}">Tahlil olami</a>`:`<a href="test.html#${t.id}">Qayta ishlash</a>${rev?`<a href="test.html#${t.id}/review">Ko‘rib chiqish</a>`:''}`}</span>`:''}</span></div>`}).join('');
  return `<section class="pfh"><span class="pfav">${avHTML(nm,'xl')}</span>
    <div class="pfn"><h1>${esc(nm)}</h1><div class="st-meta">${u.tgu?`<span>${esc(u.tgu)}</span>`:''}${jt?`<span>📅 ${dmyT(jt)} dan beri</span>`:''}</div></div>
    ${km?`<a class="pfx" href="#/me/liga" aria-label="Reyting: ${km.T} km, ${km.place}-o‘rin"><b>${km.T}</b><small>km · ${km.place}-o‘rin</small></a>`:''}</section>
  <section class="card pfs"><div class="pfsh"><div class="flame ${st.cur?'on':''}">🔥<b>${st.cur}</b></div>
    <div><h2>${st.cur?st.cur+' kun ketma-ket':'Seriya hali yo‘q'}</h2><p class="muted">${today?'Bugun test ishladingiz ✓ Ertaga ham bitta test ishlang: seriya uzilmasin!':st.cur?'Bugun ham bitta test ishlang: seriya uzilmasin!':'Har kuni bitta test ishlang: ketma-ket kunlar shu yerda sanaladi.'}</p>
      <div class="pfst2"><span>🏅 Eng uzun: <b>${st.best} kun</b></span><span>📅 Jami: <b>${days.length} kun</b></span></div></div></div>
    ${weekStrip(days)}</section>
  <h2 class="sech">Natijalarim</h2>
  <div class="pft">
    <div class="card"><b>${TESTS.filter(x=>dn.has(x.id)).length}<small>/${TESTS.length}</small></b><span>test ishlangan</span></div>
    <div class="card"><b>${R.length}</b><span>jami natija</span></div>
    <div class="card"><b>${bs.listening?band1(bs.listening.band):'–'}</b><span>Listening · eng yaxshi</span></div>
    <div class="card"><b>${bs.reading?band1(bs.reading.band):'–'}</b><span>Reading · eng yaxshi</span></div>
  </div>
  <div class="card pfc"><h3>Band natijalari <small>barcha testlar, vaqt bo‘yicha</small></h3>${pts.length>1?`<div class="cwrap" style="--cc:#E3101F">${lineChart(pts,bandC(pts,'Band natijalari'))}</div>`:`<p class="muted empty">${pts.length?'Yana bitta test ishlasangiz,':'Test ishlaganingiz sari'} natijalaringiz shu yerda chiziq bo‘lib chiqadi.</p>`}</div>
  <div class="card pfc"><h3>Test kunlari <small>oxirgi 12 hafta</small></h3>${heatHTML(days,12)}</div>
  <h2 class="sech">Barcha natijalar</h2>
  ${R.length?`<div class="card rlist">${rows}</div>`:'<div class="card sec"><p class="muted" style="margin:0">Hali natija yo‘q. Birinchi testni ishlang: natijangiz shu yerda chiqadi.</p></div>'}
  ${fxHTML()}
  <button class="btn ghost big pfmaq" id="pfMaq" type="button">✨ Maqtanish</button>
  <button class="btn ghost big pfout" id="pfOut" type="button">Hisobdan chiqish</button>`}
function bindProf(){bindFx();const m=$('#pfMaq');if(m)m.onclick=()=>{if(window.EdunestIntro)EdunestIntro.play({mode:'show'})};const b=$('#pfOut');if(b)b.onclick=()=>modal('<h3>Hisobdan chiqasizmi?</h3>',[{t:'Yo‘q'},{t:'Ha, chiqish',cls:'red',f:out}])}
VIEWS.profil={html:profHTML,bind:bindProf};

/* ================= IELTS 2.0: "Xatolarim" (Multi-Level's, 02.12.2026) =================
   The wrong answers of the latest attempt of each test, grouped by test: the question's own text (read from the test file), the
   student's answer and the right one. "Tuzatish kerak" / "Tuzatildi": the numbers the player's redo mode marked as fixed on this device
   (edunest_ielts:fix:<uid>:<test>:<at> = JSON number[]). Right / wrong = the player's own scoring (scoreAll in shared/score.js).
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
  return tidy(c.textContent)}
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
const lead=n=>new RegExp('^'+n+'(?![\\d])[.)]?\\s*');   /* the question's own number at the start */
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
    let t=tidy(c.textContent);if(wds(t)<3)t=withQ(first(before(tr.closest('table')||tr)),t);return around(t)}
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

/* the latest attempt of each test (P.res is newest first) */
function xLatest(p){const s=new Set();return p.res.filter(r=>{if(!TESTS.some(x=>x.id===r.test)||s.has(r.test))return false;s.add(r.test);return true})}
const xSig=p=>p.user.uid+'|'+xLatest(p).map(r=>r.test+':'+r.at).join(',');
const fixKey=(uid,r)=>ST+'fix:'+uid+':'+r.test+':'+r.at;
function xFix(uid,r){try{const a=JSON.parse(store(fixKey(uid,r))||'[]');return new Set(Array.isArray(a)?a.map(Number):[])}catch(e){return new Set()}}
let XS=null;   /* {sig, G:[{r, id, items, cut, none, err}], n, busy, ready} */
const xHero=(a,b,c)=>`<section class="xb-hero"><h1>Xatolarim</h1><p>Har bir testning oxirgi urinishidagi xatolar: savol, sizning javobingiz va to‘g‘ri javob.</p>
  <div class="xb-st"><div><b>${a}</b><span>tuzatish kerak</span></div><div><b>${b}</b><span>tuzatildi</span></div><div><b>${c}</b><span>test</span></div></div></section>`;
/* the part (1-based) a question number is in, by that test's part sizes (02.12.2026: Reading 27 = 14 + 13 + 13) */
function partNo(id,n){const Z=pszOf(id);let f=0;for(let i=0;i<Z.length;i++){f+=Z[i];if(n<=f)return i+1}return Z.length}
/* yl: the label over the student's answer (the teacher's page says "O‘quvchi javobi") */
function xcHTML(id,x,fx,yl){const k=skOf(id),i=partNo(id,x.n)-1;
  const q=x.text?esc(x.text).replace('____','<span class="xc-gap" role="img" aria-label="bo‘sh joy"></span>'):`<b>Savol ${x.n}</b>`;
  return `<div class="xc${fx?' fx':''}" data-n="${x.n}"><div class="xc-h"><span class="num">${x.n}</span><span class="xc-p">${PNM[k]} ${i+1}</span>${fx?'<i class="xc-f">✓ Tuzatildi</i>':''}</div>
    <p class="xc-q">${q}</p>
    <div class="xc-a"><p class="w"><small>${yl||'Sizning javobingiz'}</small><b>${x.yours?esc(x.yoursT||x.yours):'—'}</b>${x.yours?'':'<em class="xc-em">javob berilmagan</em>'}</p><p class="r"><small>To‘g‘ri javob</small><b>${esc(x.rightT||x.right)}</b></p></div></div>`}
function xatoHTML(p){
  if(!p.v2)return `<div class="xb" data-ready="1"><div class="xb-e"><b>Xatolar hozircha ko‘rinmaydi</b>Javoblaringiz yuklanmadi. Birozdan keyin qayta oching.</div></div>`;
  const L=xLatest(p);
  if(!L.length)return `<div class="xb" data-ready="1">${xHero(0,0,0)}<div class="xb-e"><b>Hali natija yo‘q</b>Birinchi testni ishlang: xatolaringiz shu yerda chiqadi — savol, javobingiz va to‘g‘ri javob.<a href="${testHref(nextTest(p.res).x.id)}">Testni boshlash</a></div></div>`;
  const X=XS&&XS.sig===xSig(p)?XS:null;
  /* data-ik: the page changes when the key arrives with the fresh data, so it is drawn (and bound: the loading starts) again */
  if(!X||!X.ready)return `<div class="xb" data-ready="0" data-ik="${p.ik?1:0}">${xHero('…','…',L.length)}<div class="xb-e"><div class="spin"></div>Xatolar tekshirilmoqda… <b id="xbN">${X?X.n:0} / ${L.length}</b></div></div>`;
  const uid=p.user.uid,tab=ui.xt==='fix'?'fix':'due';let due=0,fix=0;
  const V=X.G.map(g=>{const F=xFix(uid,g.r),its=(g.items||[]).map(x=>Object.assign({fx:F.has(x.n)},x));due+=its.filter(x=>!x.fx).length;fix+=its.filter(x=>x.fx).length;return {g,its:its.filter(x=>x.fx===(tab==='fix'))}})
    .filter(v=>v.its.length||(tab==='due'&&(v.g.err||v.g.none)));
  if(!ui.xOpen||ui.xOpen.sig!==X.sig+tab)ui.xOpen={sig:X.sig+tab,s:new Set(V.length?[V[0].g.id]:[])};
  const grp=({g,its})=>{const id=g.id,k=skOf(id),r=g.r,open=ui.xOpen.s.has(id);
    const sub=g.err?'Test faylini ochib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.':`${dmyT(r.at)} · Band ${band1(r.band)} · ${+r.raw||0}/${QN(r.test)}`;
    return `<section class="xg" data-id="${id}" style="--sc:${SKC[k]}"><button class="xg-h" type="button" aria-expanded="${open}" data-g="${id}"><span class="xg-ic">${k==='reading'?'R':'L'}${NUM(id)}</span><span class="xg-t"><b>${esc(TN(id))}</b><small>${sub}</small></span>${g.err||g.none?'':`<span class="xg-n${tab==='fix'?' z':''}">${its.length}</span>`}</button>
      <div class="xg-b"${open?'':' hidden'}>${g.err?'<button class="btn red" type="button" data-rt>Qayta urinish</button>':g.none?'<p class="xg-w">Bu urinishning javoblari saqlanmagan, shuning uchun xatolarni ko‘rsatib bo‘lmaydi.</p>'
        :(g.cut?'<p class="xg-w">Bu urinishning ba’zi javoblari saqlanmagan: ular “javob berilmagan” bo‘lib ko‘rinadi.</p>':'')+its.map(x=>xcHTML(id,x,x.fx)).join('')+
        `<div class="xc-l">${inTahlil(id)?`<a href="${testHref(id)}">Xatolarni Tahlil olamida ko‘rish →</a>`:`<a href="test.html#${id}/redo">Faqat xatolarni qayta ishlash →</a><a href="test.html#${id}/review">Ko‘rib chiqish →</a>`}</div>`}</div></section>`};
  return `<div class="xb" data-ready="1">${xHero(due,fix,X.G.length)}
    <div class="xb-t" role="group" aria-label="Xatolar"><button type="button" data-t="due" aria-pressed="${tab==='due'}">Tuzatish kerak <small>${due}</small></button><button type="button" data-t="fix" aria-pressed="${tab==='fix'}">Tuzatildi <small>${fix}</small></button></div>
    ${V.length?V.map(grp).join(''):tab==='due'?'<div class="xb-e"><b>Xato yo‘q 👏</b>Barcha xatolar tuzatilgan.</div>':'<div class="xb-e"><b>Hali tuzatilgan xato yo‘q</b>“Faqat xatolarni qayta ishlash”ni oching: to‘g‘ri ishlagan savollaringiz shu yerga o‘tadi.</div>'}
    <p class="xb-note">“Faqat xatolarni qayta ishlash” natijani va kilometrlarni o‘zgartirmaydi: u faqat mashq uchun.</p></div>`}
function xRedraw(){if(ui.stab==='xato'&&location.hash.startsWith('#/me/xato')){ui.meHtml=null;drawMe()}}
function bindXato(){if(!P||!P.v2)return;const uid=P.user.uid,L=xLatest(P);
  if(!L.length){store(ST+'xato:s:'+uid,JSON.stringify({due:0,at:Date.now()}));return}
  const sig=xSig(P);
  if(XS&&XS.sig===sig&&XS.ready){
    document.querySelectorAll('#view .xb-t [data-t]').forEach(b=>b.onclick=()=>{if(ui.xt===b.dataset.t)return;ui.xt=b.dataset.t;xRedraw()});
    document.querySelectorAll('#view .xg-h').forEach(b=>b.onclick=()=>{const id=b.dataset.g,on=b.getAttribute('aria-expanded')!=='true';
      b.setAttribute('aria-expanded',String(on));const body=b.nextElementSibling;if(body)body.hidden=!on;if(on)ui.xOpen.s.add(id);else ui.xOpen.s.delete(id)});
    document.querySelectorAll('#view [data-rt]').forEach(b=>b.onclick=()=>{XS=null;xRedraw()});
    return}
  if(!P.ik||(XS&&XS.sig===sig&&XS.busy))return;   /* no key yet: me() draws again with the fresh data */
  const X=XS={sig,G:L.map(r=>({r,id:r.test})),n:0,busy:true,ready:false},ik=P.ik;
  Promise.all(X.G.map(g=>{const A=g.r.ans&&typeof g.r.ans==='object'?g.r.ans:{};
    const job=!Object.keys(A).length&&+g.r.raw>0?Promise.resolve(g.none=true)
      :docOf(g.id,ik).then(d=>{g.items=wrongOf(d,g.r);g.cut=scoreAll(d,A).raw<+g.r.raw}).catch(()=>{g.err=true});
    return job.then(()=>{X.n++;const b=$('#xbN');if(b&&XS===X)b.textContent=X.n+' / '+X.G.length})})).then(()=>{
    X.busy=false;X.ready=true;if(XS!==X)return;
    if(!X.G.some(g=>g.err))store(ST+'xato:s:'+uid,JSON.stringify({due:X.G.reduce((s,g)=>{const F=xFix(uid,g.r);return s+(g.items||[]).filter(x=>!F.has(x.n)).length},0),at:Date.now()}));
    xRedraw()})}
VIEWS.xato={html:xatoHTML,bind:bindXato,back:'#/me',backLabel:'Orqaga'};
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
      `<span class="xz-c" aria-hidden="true"></span><span class="xz-n">${esc(nm)}</span><span class="xz-m"><b>${b}</b>${d?`<span>${d}</span>`:''}</span></button>`}).join('')}</div>`;
}
function xzDraw(b){const r=XZ.res[+b.dataset.n],c=b.querySelector('.xz-c');if(!r||!c||c.firstChild)return;
  const x=xzCry(r);c.innerHTML=crystalSVG(x.sc,x.seed,{hot:x.hot})}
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
    if(c){c.setAttribute('role','img');c.setAttribute('aria-label',s?s.getAttribute('aria-label'):'Band kristali');c.addEventListener('webglcontextlost',()=>liteSwitch('lost'))}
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
/* ===== Ustoz paneli (IELTS 2.0, 02.12.2026; was in body.html). The users table with km (all time) and this week's km from api-ielts v2's
   ilist, search, CSV; a student's page #/teacher/u/<uid>: activity (joined, last visit, visits, test days of the last 5 weeks), every
   result with its parts, and per result "Xatolar" (idet: the saved answers + the IELTS key → the wrong ones with the right answers, the
   same cards as Xatolarim). The password stays in this tab only (sessionStorage), as before. Behind api-ielts v1: km "—", Xatolar
   "hozircha". ===== */
let TD=null,TQ='';
const TDET={};   /* idet per student: this visit only (the answers and the IELTS key stay in memory) */
function teacher(uid,ai){
  show('#app');$('#appSub').textContent='Ustoz paneli';
  const k=ss.get('tk');
  if(!k){$('#view').innerHTML=`<div class="ie-login"><div class="ie-lcard"><h1>Ustoz paneli</h1><p class="ie-muted">Ro‘yxatdan o‘tgan foydalanuvchilar va ularning kontaktlari.</p>
      <form id="tf"><label class="ie-lab" for="tp">Ustoz paroli</label><input id="tp" type="password" autocomplete="current-password" required><button class="lp-btn ie-wide" type="submit">Kirish</button></form>
      <p class="ie-err hide" id="terr">Parol noto‘g‘ri.</p><a class="ie-tlink" href="#/">← Bosh sahifa</a></div></div>`;
    $('#tf').onsubmit=async e=>{e.preventDefault();const p=$('#tp').value.trim();let j=null;try{j=await cpost({action:'tauth',key:p})}catch(x){}
      if(j&&j.ok){ss.set('tk',p);teacher(uid,ai)}else $('#terr').classList.remove('hide')};return}
  if(ai==='lenta'){tLB();return}   /* #/teacher/lenta: the Lenta bot card (17.12.2026) */
  if(ai){tAI();return}   /* #/teacher/ai: the Speaking AI box (06.12.2026) */
  if(uid&&TD){tStudent(uid);return}   /* a student's page uses the list the table loaded; the table itself always loads it fresh */
  $('#view').innerHTML='<div class="ie-wrap"><div class="ie-wait"><span class="ie-spin"></span>Yuklanmoqda…</div></div>';
  const flow=ui.flow;
  cget({action:'ilist',key:k}).then(j=>{if(flow!==ui.flow)return;if(!j.ok){ss.set('tk',null);teacher(uid);return}
    TD=j.users.sort((a,b)=>b.joined-a.joined);uid?tStudent(uid):tdraw(TQ)})
    .catch(()=>{if(flow===ui.flow)$('#view').innerHTML='<div class="ie-wrap"><p class="ie-err">Yuklab bo‘lmadi. Internetni tekshiring.</p></div>'});
}
const dt=t=>{if(!t)return '—';const d=new Date(t);return d.toLocaleDateString('uz-UZ',{day:'2-digit',month:'2-digit',year:'numeric'})+' '+d.toLocaleTimeString('uz-UZ',{hour:'2-digit',minute:'2-digit'})};
const tdate=t=>t?new Date(t).toLocaleDateString('uz-UZ',{day:'2-digit',month:'2-digit',year:'numeric'}):'—';
const phoneNice=p=>{const d=String(p||'').replace(/\D/g,'');return d.length===12?`+${d.slice(0,3)} ${d.slice(3,5)} ${d.slice(5,8)} ${d.slice(8,10)} ${d.slice(10)}`:(p||'—')};
const tgLink=u=>u.tgu?`<a href="https://t.me/${esc(u.tgu.slice(1))}" target="_blank" rel="noopener">${esc(u.tgu)}</a>`:'<i>username yo‘q</i>';
const telLink=u=>u.phone?`<a href="tel:${esc(u.phone)}">${esc(phoneNice(u.phone))}</a>`:'—';
/* km from ilist (api-ielts v2): T all time, w this week; the old server sends none: "—" */
const kmc=(u,k)=>u.km&&isFinite(u.km[k])?String(u.km[k]):'—';
/* redesign Task 16: the student's target band (api-ielts v10's goal: 5–9 in halves, or null; the old server sends none): "7.5", or "" */
const goalc=u=>{const g=u.goal==null||u.goal===''?NaN:+u.goal;return GOALS.includes(g)?g.toFixed(1):''};
/* how many times the student left the test page during this attempt (v10's lv; null = not counted: an old attempt or an old page) */
const lvLab=r=>r.lv==null||r.lv===''||!isFinite(+r.lv)?'':` <em class="ie-lv${+r.lv>0?' on':''}" title="Test vaqtida sahifadan necha marta chiqqan">Chiqishlar: ${+r.lv}</em> `;
/* one skill column: the latest result of that skill, which test it was, and how many different tests were done */
function bandOf(u,k){const r=(u.results||[]).filter(x=>String(x.test)[0]===k[0]).sort((a,b)=>b.at-a.at);if(!r.length)return '<i>—</i>';
  const n=new Set(r.map(x=>x.test)).size;return `<b class="ie-bd sm">${(+r[0].band).toFixed(1)}</b><i>T${esc(String(NUM(r[0].test)))} ·${r[0].raw}/${QN(r[0].test)}${n>1?' · '+n+' test':''}</i>`}
function tdraw(q){
  TQ=q;const now=Date.now(),day=864e5,U=TD;
  const kp=[['Jami foydalanuvchi',U.length],['Bugun qo‘shilgan',U.filter(u=>now-u.joined<day).length],['So‘nggi 7 kunda',U.filter(u=>now-u.joined<7*day).length],['Test ishlaganlar',U.filter(u=>(u.results||[]).length).length]];
  const f=q?U.filter(u=>(u.name+' '+u.tgu+' '+u.phone).toLowerCase().includes(q.toLowerCase())):U;
  $('#view').innerHTML=`<div class="ie-wrap ie-tw"><div class="ie-thead"><h1>Foydalanuvchilar</h1><div class="ie-tact"><a class="lp-btn lp-btn-sm lp-btn-line" id="tai" href="#/teacher/ai">🎙️ AI</a><a class="lp-btn lp-btn-sm lp-btn-line" id="tlb" href="#/teacher/lenta">📰 Lenta boti</a><button class="lp-btn lp-btn-sm lp-btn-line" id="csv" type="button">CSV yuklab olish</button><button class="lp-btn lp-btn-sm lp-btn-line" id="tout" type="button">Chiqish</button></div></div>
    <div class="ie-kpis">${kp.map(([l,v])=>`<div class="ie-kpi"><b>${v}</b><small>${l}</small></div>`).join('')}</div>
    <input class="ie-search" id="tq" type="search" placeholder="Ism, @username yoki telefon bo‘yicha qidirish" value="${esc(q)}" aria-label="Qidirish">
    ${f.length?`<div class="ie-table ie-ut" role="table"><div class="ie-tr ie-trh" role="row"><span>Ism</span><span>Telegram</span><span>Telefon</span><span>Listening</span><span>Reading</span><span>Maqsad</span><span>km</span><span>Bu hafta</span><span>Qo‘shilgan</span><span>Oxirgi kirish</span></div>
    ${f.map(u=>`<div class="ie-tr" role="row"><span class="nm"><a class="ie-nmb" href="#/teacher/u/${encodeURIComponent(u.uid)}" title="O‘quvchi sahifasi">${esc(u.name)}${(u.results||[]).length?` <em>${u.results.length}</em>`:''}</a></span><span>${tgLink(u)}</span>
      <span>${telLink(u)}</span><span class="dl" data-l="Listening:">${bandOf(u,'listening')}</span><span class="dl" data-l="Reading:">${bandOf(u,'reading')}</span><span class="dl gl" data-l="Maqsad:">${goalc(u)||'—'}</span><span class="km" data-l="Jami km:">${kmc(u,'T')}</span><span class="kw" data-l="Bu hafta km:">${kmc(u,'w')}</span><span class="dl" data-l="Qo‘shilgan:">${dt(u.joined)}</span><span class="dl" data-l="Oxirgi kirish:">${dt(u.seen)}</span></div>`).join('')}</div>`
    :`<div class="ie-empty"><b>${q?'Hech kim topilmadi':'Hali hech kim ro‘yxatdan o‘tmagan'}</b><p>${q?'Boshqa so‘z bilan qidirib ko‘ring.':'Sayt havolasini ulashing: foydalanuvchilar Telegram orqali kirgach, shu yerda paydo bo‘ladi.'}</p></div>`}</div>`;
  const tq=$('#tq');tq.oninput=()=>{const v=tq.value,pos=tq.selectionStart;tdraw(v);const n=$('#tq');n.focus();n.setSelectionRange(pos,pos)};
  $('#tout').onclick=()=>{ss.set('tk',null);location.hash='#/'};
  /* CSV: the latest result of every test (one column per test), how many times each user took a test, km (all time, this week);
     redesign Task 16: the target band (Maqsad) as the last column, so the old columns keep their places */
  $('#csv').onclick=()=>{const lb=(u,t)=>{const r=(u.results||[]).filter(x=>x.test===t).sort((a,b)=>b.at-a.at)[0];return r?r.band+' ('+r.raw+'/'+QN(t)+')':''};
    const rows=[['Ism','Telegram','Telefon',...TESTS.map(x=>TN(x.id)),'Testlar soni','km','Bu hafta km','Qo‘shilgan','Oxirgi kirish','Kirishlar','Maqsad'],
      ...TD.map(u=>[u.name,u.tgu,u.phone,...TESTS.map(x=>lb(u,x.id)),(u.results||[]).length,u.km?u.km.T:'',u.km?u.km.w:'',dt(u.joined),dt(u.seen),u.visits,goalc(u)])];
    const csv='﻿'+rows.map(r=>r.map(c=>'"'+String(c==null?'':c).replace(/"/g,'""')+'"').join(',')).join('\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='edunest-ielts-foydalanuvchilar.csv';a.click()};
}
/* a student's page: activity, test days, every result (newest first) with its parts; "Xatolar" opens that attempt's mistakes */
function tStudent(uid){
  const u=(TD||[]).find(x=>x.uid===uid),back='<a class="ie-back" href="#/teacher">← Foydalanuvchilar</a>';
  if(!u){$('#view').innerHTML=`<div class="ie-wrap ie-tw">${back}<div class="ie-empty"><b>O‘quvchi topilmadi</b><p>Havola eskirgan bo‘lishi mumkin. Ro‘yxatdan qayta tanlang.</p></div></div>`;return}
  const R=(u.results||[]).slice().sort((a,b)=>b.at-a.at),heat=heatHTML(testDays(R),5),nd=+((heat.match(/Test ishlangan kunlar: (\d+) kun/)||[])[1]||0);
  /* V2 (I2-04, 09.12.2026): which try each row is. The server keeps rows in the order it received them (at = its own clock), so per test
     the oldest row is the first, scored attempt and the later ones are retries; the newest of several is marked "so‘nggi". */
  const TRY={};R.slice().reverse().forEach(r=>{(TRY[r.test]=TRY[r.test]||[]).push(r)});
  const tryLab=r=>{const L=TRY[r.test]||[],i=L.indexOf(r);if(i<=0)return '<em class="ie-try first">1-urinish · baholangan</em>';
    return `<em class="ie-try">${i===L.length-1?'So‘nggi qayta urinish':'Qayta urinish'} · ${i+1}-urinish</em>`};
  const rs=r=>{const k=skOf(r.test),sz=pszOf(r.test)||[];
    return `<div class="ie-rs" data-test="${esc(r.test)}" data-at="${+r.at}"><div class="ie-rs-h"><b class="ie-bd sm">${(+r.band).toFixed(1)}</b><span><b>${esc(TN(r.test))}</b>${tryLab(r)}${lvLab(r)}<i>${r.raw}/${QN(r.test)}${r.mins?' · '+r.mins+' daq.':''} · qabul qilindi ${dt(r.at)}</i></span>
      ${+r.raw>=QN(r.test)?'<em class="ie-ok">Xatosiz ✓</em>':'<button class="lp-btn lp-btn-sm lp-btn-line ie-xbtn" type="button" aria-expanded="false">Xatolar</button>'}</div>
      <div class="ie-rs-p">${(r.parts||[]).map((n,i)=>`<span>${PNM[k]} ${i+1} <b>${n}${sz[i]!=null?'/'+sz[i]:''}</b></span>`).join('')}</div><div class="ie-rs-x hide"></div></div>`};
  $('#view').innerHTML=`<div class="ie-wrap ie-tw">${back}
    <div class="ie-thead"><h1>${esc(u.name)}</h1><div class="ie-tlinks">${tgLink(u)}${u.phone?telLink(u):''}</div></div>
    <div class="ie-kpis"><div class="ie-kpi sm" data-k="joined"><b>${tdate(u.joined)}</b><small>Qo‘shilgan</small></div>
      <div class="ie-kpi sm" data-k="seen"><b>${agoUz(u.seen)}</b><small>Oxirgi kirish · ${dt(u.seen)}</small></div>
      <div class="ie-kpi" data-k="visits"><b>${+u.visits||0}</b><small>Kirishlar</small></div>
      <div class="ie-kpi" data-k="km"><b>${kmc(u,'T')}</b><small>km${u.km?' · bu hafta '+kmc(u,'w'):''}</small></div></div>
    <div class="ie-tcard"><h3>Test kunlari <small>oxirgi 5 hafta · ${nd} kun</small></h3>${heat}</div>
    <div class="ie-sh"><h2>Natijalar</h2><span><b>${R.length}</b> ta urinish</span></div>
    ${R.length?R.map(rs).join(''):'<div class="ie-empty"><b>Hali test ishlamagan</b><p>Birinchi natijasi shu yerda chiqadi.</p></div>'}</div>`;
  document.querySelectorAll('.ie-rs .ie-xbtn').forEach(b=>b.onclick=()=>{const c=b.closest('.ie-rs'),x=c.querySelector('.ie-rs-x'),open=!x.classList.toggle('hide');
    b.setAttribute('aria-expanded',String(open));if(open&&!x.dataset.done){x.dataset.done='1';tWrong(u.uid,+c.dataset.at,c.dataset.test,x)}});
}
/* one attempt's mistakes: the saved answers from idet, scored with the test's own key (wrongOf, as Xatolarim) */
async function tWrong(uid,at,test,box){
  box.innerHTML='<div class="ie-wait"><span class="ie-spin"></span>Yuklanmoqda…</div>';
  try{
    if(!TDET[uid])TDET[uid]=cget({action:'idet',key:ss.get('tk'),uid}).then(j=>{if(!j||!j.ok)throw new Error((j&&j.error)||'idet');return j}).catch(e=>{delete TDET[uid];throw e});
    const j=await TDET[uid],r=(j.results||[]).find(x=>+x.at===at&&x.test===test);
    if(!r){box.innerHTML='<p class="ie-muted">Bu urinishning javoblari topilmadi.</p>';return}
    const d=await docOf(r.test,j.ik),L=wrongOf(d,r),cut=scoreAll(d,Object.assign({},r.ans||{})).raw<+r.raw;
    box.innerHTML=(cut?'<p class="ie-note">Bu urinishning ba’zi javoblari saqlanmagan: ular “javob berilmagan” bo‘lib ko‘rinadi.</p>':'')+
      (L.length?`<div class="ie-xl">${L.map(x=>xcHTML(r.test,x,false,'O‘quvchi javobi')).join('')}</div>`:'<p class="ie-muted">Bu urinishda xato yo‘q.</p>');
  }catch(e){const m=String(e&&e.message);
    if(m==='wrong teacher key'){ss.set('tk',null);teacher(uid);return}
    box.dataset.done='';
    box.innerHTML=m==='bad request'?'<p class="ie-muted">Xatolar hozircha ko‘rinmaydi: serverning yangi versiyasi kerak.</p>':'<p class="ie-err">Yuklab bo‘lmadi. Internetni tekshiring.</p>'}
}
/* ===== Lenta boti (17.12.2026, plan docs/superpowers/plans/2026-12-16-ielts-lenta.md, IELTS work): the teacher's OWN feed bot (a new bot
   from BotFather, never the login bot). GET ifcfg = the card's state {set, bot, code, admin, channel, views30}, never the token; POST
   isetfeed {key, token}: the server tests the token with Telegram before it saves it. The token is typed once, sent once and cleared:
   it is never kept in the page (no storage, not in the markup). ===== */
function tLB(msg){
  const back='<a class="ie-back" href="#/teacher">← Foydalanuvchilar</a>',k=ss.get('tk'),flow=ui.flow;
  $('#view').innerHTML=`<div class="ie-wrap ie-tw">${back}<div class="ie-wait"><span class="ie-spin"></span>Yuklanmoqda…</div></div>`;
  cget({action:'ifcfg',key:k}).then(j=>{if(flow!==ui.flow)return;
    if(!j||!j.ok){if(j&&j.error==='wrong teacher key'){ss.set('tk',null);teacher('','lenta');return}
      $('#view').innerHTML=`<div class="ie-wrap ie-tw">${back}<div class="ie-empty"><b>Lenta boti hozircha ulanmagan</b><p>Serverning yangi versiyasi kerak.</p></div></div>`;return}
    tLBdraw(j.cfg||{},msg)})
    .catch(()=>{if(flow===ui.flow)$('#view').innerHTML=`<div class="ie-wrap ie-tw">${back}<p class="ie-err">Yuklab bo‘lmadi. Internetni tekshiring.</p></div>`});
}
function tLBdraw(C,msg){
  const bot=String(C.bot||'').replace(/^@/,''),on=!!(C.set&&C.admin&&C.channel);
  const stp=(done,h)=>`<li${done?' class="done"':''}>${h}</li>`;
  const s2=!C.set?'<b>Botni oching va kodni yuboring.</b> <span class="ie-muted">Avval tokenni saqlang.</span>'
    :`<b>Botni oching va kodni yuboring:</b> <a href="https://t.me/${esc(bot)}" target="_blank" rel="noopener">@${esc(bot)}</a>`
      +(C.admin?' <span class="lb-ok">✓ admin</span>':C.code?` → <code id="lbCode">/start ${esc(C.code)}</code>`:'');
  $('#view').innerHTML=`<div class="ie-wrap ie-tw"><a class="ie-back" href="#/teacher">← Foydalanuvchilar</a>
    <div class="ie-thead"><h1>Lenta boti</h1><span class="ai-st ${on?'on':''}" id="lbSt">${on?'Ulangan':'Ulanmagan'}</span></div>
    ${msg?`<p class="ai-msg ${msg[0]}" id="lbMsg">${esc(msg[1])}</p>`:''}
    <div class="ai-grid">
      <form class="ie-tcard" id="lbF" autocomplete="off"><h3>Bot tokeni <small id="lbKs">${C.set?'o‘rnatilgan ✓ @'+esc(bot):'o‘rnatilmagan'}</small></h3>
        <p class="ie-muted ai-p">Token faqat serverda saqlanadi va bu yerda qayta ko‘rsatilmaydi. Saqlashdan oldin server uni Telegram bilan tekshiradi.</p>
        <input class="ai-in" id="lbTok" type="password" autocomplete="new-password" spellcheck="false" placeholder="${C.set?'Yangi token bilan almashtirish':'Tokenni shu yerga qo‘ying'}" aria-label="Lenta boti tokeni">
        <button class="lp-btn lp-btn-sm" type="submit" id="lbB">Tekshirib saqlash</button></form>
      <div class="ie-tcard"><h3>Qadamlar</h3>
        <ol class="lb-steps">
          ${stp(!!C.set,'<b>Yangi bot yarating:</b> Telegram’da @BotFather → <code>/newbot</code> → tokenni nusxalab, shu yerga qo‘ying.')}
          ${stp(!!C.admin,s2)}
          ${stp(!!C.channel,'<b>Yopiq kanal yarating,</b> botni kanalga admin qiling va kanaldagi bitta xabarni botga forward qiling.')}
        </ol>
        <p class="lb-chk" id="lbChk"><span class="${C.admin?'lb-ok':'lb-no'}">${C.admin?'✓':'—'} admin</span> <span class="${C.channel?'lb-ok':'lb-no'}">${C.channel?'✓':'—'} kanal</span></p>
        <p class="ie-muted ai-p" id="lbViews">30 kunda ${+C.views30||0} ko‘rish</p>
        <button class="lp-btn lp-btn-sm lp-btn-line" type="button" id="lbRe">Holatni yangilash</button></div>
    </div></div>`;
  $('#lbRe').onclick=()=>tLB();
  $('#lbF').onsubmit=async e=>{e.preventDefault();const inp=$('#lbTok'),v=inp.value.trim();if(!v){inp.value='';inp.focus();return}
    const b=$('#lbB');b.disabled=true;b.classList.add('ie-busy');b.textContent='Tekshirilmoqda…';inp.value='';
    let r=null;try{r=await cpost({action:'isetfeed',key:ss.get('tk'),token:v})}catch(x){}
    b.disabled=false;b.classList.remove('ie-busy');
    if(r&&r.error==='wrong teacher key'){ss.set('tk',null);teacher('','lenta');return}
    if(r&&r.ok){tLBdraw(r.cfg||{},['ok','Token tekshirildi va saqlandi. Endi botni oching va kodni yuboring.']);return}
    tLBdraw(C,['er',r&&r.error==='badtoken'?'Token noto‘g‘ri: Telegram uni qabul qilmadi. Eski token o‘zgarmadi.':'Saqlab bo‘lmadi. Internetni tekshiring.'])};
}
/* ===== AI (06.12.2026, his "Yes, connect it" typed in session 5): IELTS Speaking AI (session 8's speaking.html, api-ielts v5 iai.ts).
   The Gemini key is sent once as "aikey" (isetai); the server tests it with Google before it saves it and never sends it back: the page
   only knows "set / not set". On/off, the 6 daily limits per student (Writing w1/w2 since 19.12.2026), and the newest 300 checks from iail (name, part, band, time;
   the same mock id = one full mock). ===== */
const AIP={s1:'Part 1',s2:'Part 2',s3:'Part 3',w1:'Writing Task 1',w2:'Writing Task 2'},AIL=[['s1','Part 1'],['s2','Part 2'],['s3','Part 3'],['sfull','To‘liq mock'],['w1','Writing Task 1'],['w2','Writing Task 2']];   /* 19.12.2026 + Writing AI's w1/w2 (api-ielts: defaults 2 / 1) */
function tAI(msg){
  const back='<a class="ie-back" href="#/teacher">← Foydalanuvchilar</a>',k=ss.get('tk'),flow=ui.flow;
  $('#view').innerHTML=`<div class="ie-wrap ie-tw">${back}<div class="ie-wait"><span class="ie-spin"></span>Yuklanmoqda…</div></div>`;
  cget({action:'iail',key:k}).then(j=>{if(flow!==ui.flow)return;
    if(!j||!j.ok){if(j&&j.error==='wrong teacher key'){ss.set('tk',null);teacher('',true);return}
      $('#view').innerHTML=`<div class="ie-wrap ie-tw">${back}<div class="ie-empty"><b>AI hozircha ulanmagan</b><p>Serverning yangi versiyasi kerak.</p></div></div>`;return}
    tAIdraw(j,msg)})
    .catch(()=>{if(flow===ui.flow)$('#view').innerHTML=`<div class="ie-wrap ie-tw">${back}<p class="ie-err">Yuklab bo‘lmadi. Internetni tekshiring.</p></div>`});
}
function tAIdraw(j,msg){
  const A=j.ai||{},L=A.limits||{},C=j.checks||[],now=Date.now(),day=864e5,M={};let mn=0;
  C.forEach(c=>{if(c.mock&&!M[c.mock])M[c.mock]=++mn});
  const kp=[['Jami tekshiruv',C.length],['Oxirgi 24 soatda',C.filter(c=>now-c.at<day).length],['O‘quvchilar',new Set(C.map(c=>c.uid)).size],['To‘liq mock',mn]];
  $('#view').innerHTML=`<div class="ie-wrap ie-tw"><a class="ie-back" href="#/teacher">← Foydalanuvchilar</a>
    <div class="ie-thead"><h1>Speaking AI</h1><span class="ai-st ${A.on?'on':''}" id="aiSt">${A.on?'Yoqilgan':'O‘chirilgan'}</span></div>
    ${msg?`<p class="ai-msg ${msg[0]}" id="aiMsg">${esc(msg[1])}</p>`:''}
    <div class="ie-kpis">${kp.map(([l,v])=>`<div class="ie-kpi"><b>${v}</b><small>${l}</small></div>`).join('')}</div>
    <div class="ai-grid">
      <form class="ie-tcard" id="aiKeyF" autocomplete="off"><h3>Gemini kaliti <small id="aiKs">${A.keySet?'o‘rnatilgan ✓':'o‘rnatilmagan'}</small></h3>
        <p class="ie-muted ai-p">Kalit faqat serverda saqlanadi va bu yerda qayta ko‘rsatilmaydi. Saqlashdan oldin server uni Google bilan tekshiradi.</p>
        <input class="ai-in" id="aiKey" type="password" autocomplete="new-password" spellcheck="false" placeholder="${A.keySet?'Yangi kalit bilan almashtirish':'Kalitni shu yerga qo‘ying'}" aria-label="Gemini kaliti">
        <button class="lp-btn lp-btn-sm" type="submit" id="aiKeyB">Tekshirib saqlash</button></form>
      <form class="ie-tcard" id="azF" autocomplete="off"><h3>Azure Speech kaliti <small>talaffuz uchun, ixtiyoriy</small></h3>
        <p class="ie-muted ai-p" id="azSt">${A.azSet?'Azure: ✓ ulangan ('+esc(A.azRegion||'')+') — talaffuz haqiqiy ball bilan':'Azure: ulanmagan — talaffuzni AI o‘zi baholaydi'}</p>
        <input class="ai-in" id="azKey" type="password" autocomplete="new-password" spellcheck="false" placeholder="${A.azSet?'Yangi kalit bilan almashtirish':'Kalitni shu yerga qo‘ying'}" aria-label="Azure Speech kaliti (talaffuz uchun, ixtiyoriy)">
        <label class="ai-rg"><span>Region</span><input class="ai-in" id="azRg" type="text" autocomplete="off" spellcheck="false" placeholder="eastus" value="${esc(A.azRegion||'eastus')}" aria-label="Region"></label>
        <button class="lp-btn lp-btn-sm" type="submit" id="azB">Azure’ni saqlash</button></form>
      <div class="ie-tcard"><h3>Holati</h3>
        <label class="ai-sw"><input type="checkbox" id="aiOn" ${A.on?'checked':''} ${A.keySet?'':'disabled'}><span>O‘quvchilar uchun yoqilgan</span></label>
        <p class="ie-muted ai-p">${A.keySet?'O‘chirsangiz, o‘quvchilar sahifada “hozircha yoqilmagan” ni ko‘radi.':'Avval Gemini kalitini saqlang: kalit saqlanganda AI o‘zi yoqiladi.'}</p></div>
      <form class="ie-tcard" id="aiLimF"><h3>Kunlik limit <small>har bir o‘quvchiga, Toshkent kuni</small></h3>
        <div class="ai-lims">${AIL.map(([k,l])=>`<label><span>${l}</span><input type="number" min="0" max="50" step="1" inputmode="numeric" data-k="${k}" value="${+L[k]||0}"></label>`).join('')}</div>
        <button class="lp-btn lp-btn-sm lp-btn-line" type="submit" id="aiLimB">Limitni saqlash</button></form>
    </div>
    <div class="ie-sh"><h2>Tekshiruvlar</h2><span><b>${C.length}</b> ta · eng yangisi tepada</span></div>
    ${C.length?`<div class="ie-table ai-tbl" role="table"><div class="ie-tr ie-trh" role="row"><span>Ism</span><span>Qism</span><span>Band</span><span>Vaqt</span></div>
      ${C.map(c=>`<div class="ie-tr" role="row"><span class="nm">${esc(c.name||'—')}</span><span class="dl" data-l="Qism:">${AIP[c.kind]||esc(c.kind)}${c.mock?` <em class="ai-mk" title="Bir xil raqam = bitta to‘liq mock">Mock ${M[c.mock]}</em>`:''}</span><span class="dl" data-l="Band:"><b class="ie-bd sm">${(+c.band).toFixed(1)}</b></span><span class="dl" data-l="Vaqt:">${dt(c.at)}</span></div>`).join('')}</div>`
      :'<div class="ie-empty"><b>Hali tekshiruv yo‘q</b><p>O‘quvchilar Speaking AI’da gapirganda shu yerda chiqadi.</p></div>'}</div>`;
  const busy=(b,on)=>{b.disabled=on;b.classList.toggle('ie-busy',on)};
  const send=async(o,b)=>{if(b)busy(b,true);let r=null;try{r=await cpost(Object.assign({action:'isetai',key:ss.get('tk')},o))}catch(e){}if(b)busy(b,false);
    if(r&&r.error==='wrong teacher key'){ss.set('tk',null);teacher('',true);return null}return r};
  $('#aiKeyF').onsubmit=async e=>{e.preventDefault();const inp=$('#aiKey'),v=inp.value.trim();if(!v){inp.focus();return}
    const b=$('#aiKeyB');b.textContent='Tekshirilmoqda…';const r=await send({aikey:v},b);inp.value='';if(r===null)return;
    if(r&&r.ok)tAI(['ok',r.warn?'Kalit saqlandi. Google hozir band edi, shuning uchun to‘liq tekshirib bo‘lmadi.':'Kalit tekshirildi va saqlandi. AI yoqildi.']);
    else tAI(['er',r&&r.error==='badkey'?'Kalit noto‘g‘ri: Google uni qabul qilmadi. Eski kalit o‘zgarmadi.':'Saqlab bo‘lmadi. Internetni tekshiring.'])};
  /* Azure (api-ielts v6): azkey + azregion through isetai; an empty key removes the saved one (asked first); the key is never shown again */
  $('#azF').onsubmit=async e=>{e.preventDefault();const inp=$('#azKey'),v=inp.value.trim(),rg=$('#azRg').value.trim()||'eastus';
    if(!v&&!A.azSet){inp.focus();return}
    if(!v&&!confirm('Azure kaliti o‘chirilsinmi? Talaffuzni yana AI o‘zi baholaydi.'))return;
    const b=$('#azB');b.textContent='Tekshirilmoqda…';const r=await send({azkey:v,azregion:rg},b);inp.value='';if(r===null)return;
    if(r&&r.ok)tAI(['ok',v?'Azure kaliti tekshirildi va saqlandi.':'Azure kaliti o‘chirildi.']);
    else tAI(['er',r&&r.error==='badazkey'?'Azure kaliti noto‘g‘ri':r&&r.error==='badregion'?'Region noto‘g‘ri (masalan: eastus)':'Saqlab bo‘lmadi. Internetni tekshiring.'])};
  $('#aiOn').onchange=async e=>{const on=e.target.checked,r=await send({on},null);if(r===null)return;
    tAI(r&&r.ok?['ok',on?'AI yoqildi.':'AI o‘chirildi.']:['er','Saqlab bo‘lmadi. Internetni tekshiring.'])};
  $('#aiLimF').onsubmit=async e=>{e.preventDefault();const lim={};document.querySelectorAll('#aiLimF input[data-k]').forEach(i=>{lim[i.dataset.k]=Math.max(0,Math.min(50,Math.round(+i.value||0)))});
    const r=await send({limits:lim},$('#aiLimB'));if(r===null)return;
    tAI(r&&r.ok?['ok','Limit saqlandi.']:['er','Saqlab bo‘lmadi. Internetni tekshiring.'])};
}

{const n=new URLSearchParams(location.search).get('tgn');if(n&&/^[0-9a-f]{24}$/.test(n))tgBack(n);else route()}
