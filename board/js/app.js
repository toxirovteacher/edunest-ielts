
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
   - Settings on this device: <ns>snd (sounds) and <ns>hap (vibration); both on unless switched off.
   - quiet(): the page says when sounds must wait (an audio track is playing, a mock exam is running); vibration still works.
   - off: no feedback at all on that page (AI Writing / AI Speaking keep exactly their own behaviour).
   ============================================================================================== */
const FEEL=(()=>{
  const TAU=Math.PI*2,nav=navigator,root=document.documentElement;
  let ns='edunest_mlb:',quiet=()=>false,off=false,amb=false,on=false,ctx=null,out=null,idle=0,sw=null,hLast=0,pt='mouse',pr=null,cand=null,tm=0,sx=0,sy=0,prep=false;
  const P={snd:true,hap:true},BUF={},LAST={};
  const rd=k=>{try{return localStorage.getItem(ns+k)}catch(e){return null}};
  const wr=(k,v)=>{try{localStorage.setItem(ns+k,v)}catch(e){}};
  const load=()=>{P.snd=rd('snd')!=='0';P.hap=rd('hap')!=='0'};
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
  const C5=523.25,E5=659.26,G5=783.99,C6=1046.5,E6=1318.51,G6=1567.98,A6=1760;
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
      const q=rng(29),sp=[2093,2637.02,3135.96,4186.01];for(let k=0;k<7;k++)note(d,r,.46+k*.11+q()*.03,sp[k%4],.07,.06,[[1,1,1]],.001)},[[73,.24],[127,.16],[181,.1],[241,.06]]]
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

  function init(o){o=o||{};if(o.ns)ns=o.ns;if(o.quiet)quiet=o.quiet;amb=!!o.ambient;load();if(o.off)setOff(true);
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
  const r=await fetch('../'+name+'.bin',{cache:'no-cache'});if(!r.ok)throw new Error('net');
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
   lost after the server saved it). The body sent is exactly the old `ires` body: no change to the server's contract.
   st: 'local' (kept here, not sent yet / no internet) · 'sending' · 'fail' (the server refused or did not answer) */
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
  /* the server already has it: only for an attempt sent before (tries > 0), and only a saved result of the same test with the same
     raw score and minutes, saved after the attempt was frozen (2 minutes' slack for the phone's clock) */
  seen(a,res){return +a.tries>0&&(res||[]).some(r=>r&&r.test===a.test&&+r.raw===+a.raw&&+r.mins===+a.mins&&+r.at>=+a.at-120000)},
  busy:{},
  /* send one attempt ONCE. No quick automatic retries: when an answer is lost after the server saved, every retry would be one more
     saved result (the server has no attempt id). A later send first checks the student's saved results (seen). Returns 'ok' | 'fail' |
     'auth' | 'busy' (already being sent) */
  async send(uid,t,a,url){
    if(this.busy[a.aid])return 'busy';this.busy[a.aid]=1;
    try{const tries=(+a.tries||0)+1;a.tries=tries;this.set(uid,a.aid,{st:'sending',tries});
      const body={action:'ires',id:uid,t,test:a.test,raw:a.raw,band:a.band,parts:a.parts,mins:a.mins,ans:a.ans};
      try{const j=await fetch(url,{method:'POST',body:JSON.stringify(body)}).then(r=>r.json());
        if(j&&j.ok){this.drop(uid,a.aid);return 'ok'}
        if(j&&j.ok===false&&/auth|token|sign/i.test(String(j.error||''))){this.set(uid,a.aid,{st:'fail'});return 'auth'}}catch(e){}
      this.set(uid,a.aid,{st:'fail'});return 'fail'}
    finally{delete this.busy[a.aid]}}
};
/* var/board.js (IELTS work's, 17.12.2026, departure-board plan 3.1 = Board P2): the split-flap engine, in both pages.
   Board.set(el, text)                         the final text at once (a Promise, already done)
   Board.flap(el, text, {stagger, steps, delay}) cycles each cell through random characters and lands on its text (a Promise)
   Board.watch(root)                           every [data-flap] inside root: blank cells now, one flap the first time it is 40 % in view
   Markup and look are IELTS design's (board.css's contract): .sf[role=text][aria-label=final] > .sf-c[aria-hidden][data-n] > .sf-t + .sf-b.
   One step: data-n = the next character, .is-flip restarted, and 140 ms later the character is written into .sf-t / .sf-b.
   - The cell count is fixed before anything moves (no layout shift) and aria-label holds the final text from the start.
   - Cells start 35 ms apart; a row lands within 900 ms of its start: the plan's 6 steps (max 8) of 140 ms do not fit that, so each
     cell takes as many steps as fit (at least one), and a long row's stagger shrinks so its last cell still has one.
   - Characters outside " A-Z0-9.:-·/" (‘ ’ o‘ g‘, lower case) snap to their value with one flip.
   - One FEEL "tick" when a row settles (FEEL's own rules for sound and vibration), never one per cell.
   - At most 120 cells flip at once: a cell over that lands at once. A hidden tab (document.hidden) and reduced motion: set at once,
     no sound. A second flap on the same element wins over the first.
   - Options (17.12, Board P3): row = the row's time when shorter than 900 ms (the hero's 1.6 s); tick:false = no tick (a caller that
     flaps several parts of one row plays Board.tick() once when they have all landed). aria-label = the text without its padding.
   - The row's time is a deadline on the clock (18.12): a step that would end after it is not started, the cell lands on its character.
     A busy phone (late timers) still lands every row in time; it only flips a little less. */
const Board=(()=>{
  const CS=' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:-·/',STEP=140,ROW=900,CAP=120;
  const rm=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}};
  const fx=()=>{try{if(typeof FEEL!=='undefined'&&FEEL&&FEEL.play)FEEL.play('tick')}catch(e){}};
  let live=0;
  const cellHTML='<span class="sf-c" aria-hidden="true" data-n=" "><span class="sf-t"> </span><span class="sf-b"> </span></span>';
  /* the element made ready for text: .sf, role, the final label, exactly one cell per character */
  function prep(el,text){
    const ch=[...String(text==null?'':text)];
    el.classList.add('sf');el.setAttribute('role','text');el.setAttribute('aria-label',ch.join('').trim());
    let C=[...el.children];
    if(C.length!==ch.length||!C.every(c=>c.classList.contains('sf-c'))){el.innerHTML=cellHTML.repeat(ch.length);C=[...el.children]}
    return {ch,C};
  }
  const unflip=c=>{if(c.classList.contains('is-flip'))c.classList.remove('is-flip')};
  const put=(c,x)=>{c.dataset.n=x;c.querySelector('.sf-t').textContent=x;c.querySelector('.sf-b').textContent=x;unflip(c)};
  function set(el,text){el.__sf=(el.__sf||0)+1;const {ch,C}=prep(el,text);C.forEach((c,i)=>put(c,ch[i]));return Promise.resolve()}
  function flap(el,text,o){
    o=o||{};
    if(rm()||document.hidden)return set(el,text);
    const tok=el.__sf=(el.__sf||0)+1,{ch,C}=prep(el,text),n=C.length;
    if(!n)return Promise.resolve();
    const steps=Math.max(1,Math.min(8,o.steps==null?6:+o.steps||0)),delay=Math.max(0,+o.delay||0);
    const RW=Math.max(STEP,Math.min(ROW,+o.row||ROW)),end=performance.now()+delay+RW;
    const stg=Math.min(o.stagger==null?35:+o.stagger,n>1?(RW-STEP)/(n-1):0);
    const one=(c,x,i)=>new Promise(done=>{
      if(el.__sf!==tok){done();return}
      const start=i*stg,fit=Math.max(1,Math.floor((RW-start)/STEP));
      const inSet=CS.includes(x),k=inSet?Math.min(steps+1,fit):1;
      const seq=[];for(let j=1;j<k;j++)seq.push(CS[1+Math.floor(Math.random()*(CS.length-1))]);seq.push(x);
      setTimeout(()=>{
        if(el.__sf!==tok){done();return}
        if(live>=CAP||document.hidden||performance.now()+STEP>end){put(c,x);done();return}
        live++;let j=0;
        const step=()=>{
          if(el.__sf!==tok||document.hidden){live--;if(el.__sf===tok)put(c,x);done();return}
          const v=seq[j];c.dataset.n=v;unflip(c);void c.offsetWidth;c.classList.add('is-flip');
          setTimeout(()=>{if(el.__sf===tok){c.querySelector('.sf-t').textContent=v;c.querySelector('.sf-b').textContent=v;unflip(c)}
            if(++j<seq.length&&el.__sf===tok&&performance.now()+STEP<=end)step();else{live--;if(el.__sf===tok)put(c,x);done()}},STEP);
        };
        step();
      },delay+start);
    });
    return Promise.all(C.map((c,i)=>one(c,ch[i],i))).then(()=>{if(el.__sf===tok&&o.tick!==false)fx()});
  }
  /* [data-flap]: blank cells of the right width now; flipped once when 40 % in view; rows seen together cascade 120 ms apart.
     An empty data-flap holding a ready .sf (the landing's gate signs) keeps its text and flips back onto it when seen. */
  function watch(root){
    root=root||document;
    const E=[...root.querySelectorAll('[data-flap]')].filter(e=>!e.__sfw);if(!E.length)return;
    const J=new Map();
    E.forEach(e=>{e.__sfw=1;let el=e,t=e.dataset.flap;
      if(!t){el=e.querySelector('.sf');if(!el)return;t=[...el.children].map(c=>{const x=c.querySelector('.sf-t');return x?x.textContent:''}).join('');if(!t)return}
      J.set(e,{el,t});
      if(rm()){set(el,t);return}
      if(el===e){const {C}=prep(el,t);C.forEach(c=>put(c,' '));el.setAttribute('aria-label',t)}});
    if(rm()||!J.size)return;
    if(typeof IntersectionObserver==='undefined'){J.forEach(j=>set(j.el,j.t));return}
    const io=new IntersectionObserver(es=>{let k=0;for(const x of es){const j=J.get(x.target);if(!j||!x.isIntersecting||x.intersectionRatio<.4)continue;io.unobserve(x.target);flap(j.el,j.t,{delay:120*k++})}},{threshold:[0,.4]});
    J.forEach((j,e)=>io.observe(e));
  }
  return {flap,set,watch,tick:fx};
})();
/* var/unlocks.js (IELTS work's, 17.12.2026; run-and-return plan section 4 = Game P3, departure-board plan 8B.0 = Board P13): the unlock
   engine, in both pages. The SAME file in /game/ and /board/ but for the UL_VAR line (unit/unlocks_test.mjs checks it).
   Unlocks are extras only: nothing on the site is ever locked behind them. Pure functions, no page; the only input is the student's
   results (p.res: test, band, raw, at, parts, auto) and the page's helpers (o = {qn, psz, sk}; left out: QN, pszOf, skOf).
   - all(res,o) → every earned unlock, oldest first (then by id): {id, kind, at, skill?, test?, band?, part?}; at = the attempt that earned it.
       t:<test>            the first attempt of a test (Game: a key on the map room; Board: a passport stamp)
       n:1|3|5|10|25|50    completed attempts reach the number
       b:<skill>:<band>    5.5 … 8.5: the first exam-format attempt of the skill at or above that band (band written 7.0)
       s:3|7|14            a run of 3 / 7 / 14 days with a test (Tashkent days, UTC+5)
       p:<skill>:<part>    the first exam-format attempt with every answer right in that part (part from 1)
       u:<skill>           the first exam-format attempt 0.5+ above the skill's previous exam-format attempt ("sakrash")
       a:<skill>           the 3rd exam-format attempt of the skill (opens its tip card)
       c:<class>           Board only: the pass class rises: biznes at 3 attempts, birinchi at 10, kapitan at 25 (passClass)
     Exam-format = 40 questions, not in EXT (= test.html's EXT), the first attempt of that test: repeats and practice sets never give a
     band, part, jump or tip card. The same history (in any order) always gives the same list.
   - newSince(res,seen,o): those whose id is not in seen (an array or a Set: ST+'seen:'+uid, the page's job).
   - line(r,res,o) → the teacher's line key for attempt r, first match wins: first · timeout (r.auto) · jump / drop (±0.5 against the
     skill's previous exam-format attempt; r itself exam-format) · perfect_part · weak_part:<skill>:<part> (the part with the most wrong
     answers, 40 %+ wrong) · band:low (< 5.5) | band:mid (5.5–6.5) | band:high (7.0+).
   - say(r,res,o) → {key, text}: one of that key's LINES, picked by a stable hash of test + at (the same on every reload).
   - LINES and TIPS hold PLACEHOLDERS "[A'zamjon yozadi: …]": the plans say he writes every line and tip himself (Game P7, Board P16);
     the pages must not show a placeholder to students (they show nothing until his words are in). tipFor(id) → the tip an unlock opens.
   - draft(t): true for a placeholder ("yozadi:" or "[A'" in it) or empty text. say() picks only among a key's written lines
     ({text:'', ready:false} while it has none) and tipFor() gives null for a tip still a placeholder: no placeholder ever reaches a
     student's screen (17.12, his "DONT … MAKE MISINFORMATION"), and each line or tip appears by itself once his words are in. */
const UL_VAR='board';
const Unlocks=(()=>{
  const EXT=['lp1','lp2','lp3','lp4','lp5','lp6','lp7','lp8','lp9','lp10','rp1','rp2','rp3','rp4','rp5','rp7','rp8','rp9','rp14'];
  const TZO=5*36e5,DAY=864e5,NS=[1,3,5,10,25,50],BANDS=[5.5,6,6.5,7,7.5,8,8.5],SS=[3,7,14];
  const CLASSES=[[25,'kapitan','Kapitan'],[10,'birinchi','Birinchi'],[3,'biznes','Biznes'],[0,'ekonom','Ekonom']];
  const LINES={
    first:["[A'zamjon yozadi: o‘quvchining birinchi testi tugadi — xush kelibsiz]","[A'zamjon yozadi: birinchi test — boshlanish shu, davom eting]"],
    timeout:["[A'zamjon yozadi: vaqt tugab qoldi — vaqtni taqsimlash haqida]","[A'zamjon yozadi: vaqt yetmadi — keyingi safar qaysi qismda tezlashish kerak]"],
    jump:["[A'zamjon yozadi: band oldingi testdan 0.5+ ko‘tarildi — maqtov]","[A'zamjon yozadi: sakrash bo‘ldi — shu usulni davom ettiring]"],
    drop:["[A'zamjon yozadi: band oldingi testdan 0.5+ tushdi — tushkunlikka tushmang]","[A'zamjon yozadi: bugun qiyin bo‘ldi — xatolarni ko‘rib chiqing]"],
    perfect_part:["[A'zamjon yozadi: bir qism 100% to‘g‘ri — toza qism]","[A'zamjon yozadi: bitta qismda xato yo‘q — shu darajani boshqa qismlarga]"],
    weak_part:["[A'zamjon yozadi: {skill} {part}-qismda eng ko‘p xato (40%+) — shu qism ustida ishlash]","[A'zamjon yozadi: {part}-qism qiyin bo‘ldi — maslahat]"],
    'band:low':["[A'zamjon yozadi: band 5.5 dan past — kichik qadamlar bilan]","[A'zamjon yozadi: past natija — har kuni bitta qism]"],
    'band:mid':["[A'zamjon yozadi: band 5.5–6.5 — o‘rta daraja, keyingi qadam]","[A'zamjon yozadi: yaxshi asos — 7.0 sari]"],
    'band:high':["[A'zamjon yozadi: band 7.0+ — yuqori natija]","[A'zamjon yozadi: zo‘r natija — barqarorlikni saqlang]"]};
  const TIPS=[
    {topic:'transcript',text:"[A'zamjon yozadi: transkript usuli (Listening)]"},
    {topic:'questions',text:"[A'zamjon yozadi: audio boshlanishidan oldin savollarni o‘qish]"},
    {topic:'tfng',text:"[A'zamjon yozadi: TRUE / FALSE / NOT GIVEN]"},
    {topic:'time',text:"[A'zamjon yozadi: Reading’da har bir passage uchun vaqt]"},
    {topic:'spelling',text:"[A'zamjon yozadi: Listening javoblarida imlo]"},
    {topic:'plural',text:"[A'zamjon yozadi: ko‘plik -s ni tekshirish]"}];
  const TIP_OF={'n:1':'transcript','n:3':'questions','n:5':'tfng','n:10':'plural','a:listening':'spelling','a:reading':'time'};
  const opt=o=>{o=o||{};const g=typeof window!=='undefined'?window:globalThis;return {qn:o.qn||g.QN,psz:o.psz||g.pszOf,sk:o.sk||g.skOf}};
  const dnum=ms=>Math.floor((ms+TZO)/DAY);
  const b1=b=>(+b).toFixed(1);
  const sorted=res=>(res||[]).filter(r=>r&&r.test&&isFinite(+r.at)).slice().sort((a,b)=>a.at-b.at||(a.test<b.test?-1:a.test>b.test?1:0));
  const examOf=(L,O)=>{const seen=new Set(),E=new Set();for(const r of L){if(!seen.has(r.test)){seen.add(r.test);if(O.qn(r.test)===40&&!EXT.includes(r.test))E.add(r)}}return E};
  const full=(r,i,O)=>{const P=O.psz(r.test)||[];return Array.isArray(r.parts)&&r.parts.length===P.length&&+r.parts[i]===P[i]};
  const passClass=n=>CLASSES.find(c=>n>=c[0])[2];
  function all(res,o){const O=opt(o),L=sorted(res),E=examOf(L,O),out=[],has=new Set();
    const add=(u)=>{if(!has.has(u.id)){has.add(u.id);out.push(u)}};
    const last={},cnt={},days=[];let run=0,prevDay=null;
    L.forEach((r,k)=>{const at=+r.at,n=k+1,s=O.sk(r.test);
      add({id:'t:'+r.test,kind:'t',at,skill:s,test:r.test});
      if(NS.includes(n))add({id:'n:'+n,kind:'n',at});
      if(UL_VAR==='board')for(const c of CLASSES)if(c[0]>0&&n===c[0])add({id:'c:'+c[1],kind:'c',at});
      const d=dnum(at);if(d!==prevDay){run=prevDay!=null&&d===prevDay+1?run+1:1;prevDay=d;if(SS.includes(run))add({id:'s:'+run,kind:'s',at})}
      if(!E.has(r))return;
      const b=+r.band;for(const B of BANDS)if(b>=B)add({id:'b:'+s+':'+b1(B),kind:'b',at,skill:s,test:r.test,band:B});
      const P=O.psz(r.test)||[];for(let i=0;i<P.length;i++)if(full(r,i,O))add({id:'p:'+s+':'+(i+1),kind:'p',at,skill:s,test:r.test,part:i+1});
      if(last[s]!=null&&b-last[s]>=.5)add({id:'u:'+s,kind:'u',at,skill:s,test:r.test,band:b});
      last[s]=b;cnt[s]=(cnt[s]||0)+1;if(cnt[s]===3)add({id:'a:'+s,kind:'a',at,skill:s});
    });
    return out.sort((a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0))}
  function newSince(res,seen,o){const S=seen instanceof Set?seen:new Set(seen||[]);return all(res,o).filter(u=>!S.has(u.id))}
  function line(r,res,o){const O=opt(o),L=sorted([...(res||[]).filter(x=>x!==r&&!(x&&r&&x.test===r.test&&+x.at===+r.at)),r]);
    const k=L.indexOf(r);if(k<=0)return 'first';
    if(r.auto)return 'timeout';
    const E=examOf(L,O),s=O.sk(r.test);
    if(E.has(r)){const pv=L.slice(0,k).filter(x=>E.has(x)&&O.sk(x.test)===s).pop();
      if(pv){const d=+r.band-(+pv.band);if(d>=.5)return 'jump';if(d<=-.5)return 'drop'}}
    const P=O.psz(r.test)||[],ok=Array.isArray(r.parts)&&r.parts.length===P.length;
    if(ok&&P.some((_,i)=>full(r,i,O)))return 'perfect_part';
    if(ok){let w=-1,wi=-1;P.forEach((n,i)=>{const x=n-(+r.parts[i]||0);if(x>w){w=x;wi=i}});if(wi>=0&&w/P[wi]>=.4)return 'weak_part:'+s+':'+(wi+1)}
    const b=+r.band;return b<5.5?'band:low':b>=7?'band:high':'band:mid'}
  const draft=t=>typeof t!=='string'||!t.trim()||/yozadi:|\[A['’‘]/.test(t);
  const hash=t=>{let h=5381;for(let i=0;i<t.length;i++)h=((h<<5)+h+t.charCodeAt(i))>>>0;return h};
  /* say(): the key's line as written; vars = what a weak_part line may name ({skill}, {part}: the page fills them once his words are in) */
  function say(r,res,o){const key=line(r,res,o),p=key.split(':'),base=p[0]==='weak_part'?'weak_part':key,V=(LINES[base]||[]).filter(t=>!draft(t));
    return {key,ready:V.length>0,text:V.length?V[hash(String(r.test)+'|'+(+r.at))%V.length]:'',vars:base==='weak_part'?{skill:p[1]==='reading'?'Reading':'Listening',part:p[2]}:{}}}
  const tipFor=id=>{const t=TIP_OF[id],x=t?TIPS.find(y=>y.topic===t):null;return x&&!draft(x.text)?x:null};
  /* 18.12.2026 (Board P14-P15): label(u,o,off) → a stamp's words {b: the big word, s: the small line, t: the caption}; off = not earned yet,
     t says how to earn it. o adds code(test) (the flight code), name(test) and date(ms) to the helpers. next(res,o) → the next unearned one
     of each series (a band per skill, the streak, the milestone, Board: the class), for the faint outlines; nothing is ever locked. */
  const SKN=s=>s==='reading'?'Reading':'Listening';
  function label(u,o,off){const q=String(u.id).split(':'),k=u.kind||q[0],sk=u.skill||q[1],n=+q[1];
    if(k==='t'){const t=u.test||q[1];return {b:o.code(t),s:o.date(+u.at),t:o.name(t)}}
    if(k==='b'){const b=b1(u.band!=null?u.band:q[2]);return {b,s:'Band',t:SKN(sk)+' '+b+(off?' ga erishing':'')}}
    if(k==='s')return {b:n+' KUN',s:'Ketma-ket',t:n+' kun ketma-ket'+(off?' test ishlang':'')};
    if(k==='n')return {b:n+' TA',s:'Test',t:n+' ta test'+(off?' ishlang':'')};
    if(k==='p')return {b:'100%',s:'Toza qism',t:SKN(sk)+' '+(u.part||+q[2])+'-qism'};
    if(k==='u')return {b:'+0.5',s:'Sakrash',t:SKN(sk)+' sakrash'};
    if(k==='a')return {b:SKN(sk)[0],s:'Maslahat',t:SKN(sk)+' maslahati'};
    if(k==='c'){const c=CLASSES.find(x=>x[1]===q[1])||CLASSES[3];return {b:c[2].toUpperCase(),s:'Sinf',t:off?c[2]+': '+c[0]+' ta test':c[2]+' sinf'}}
    return null}
  function next(res,o){const has=new Set(all(res,o).map(u=>u.id)),out=[];
    for(const sk of ['listening','reading']){const b=BANDS.find(x=>!has.has('b:'+sk+':'+b1(x)));if(b!=null)out.push({id:'b:'+sk+':'+b1(b),kind:'b',skill:sk,band:b})}
    const s=SS.find(x=>!has.has('s:'+x));if(s)out.push({id:'s:'+s,kind:'s'});
    const n=NS.find(x=>!has.has('n:'+x));if(n)out.push({id:'n:'+n,kind:'n'});
    if(UL_VAR==='board'){const c=CLASSES.slice().reverse().find(x=>x[0]>0&&!has.has('c:'+x[1]));if(c)out.push({id:'c:'+c[1],kind:'c'})}
    return out}
  return {EXT,LINES,TIPS,all,newSince,line,say,tipFor,passClass,draft,label,next};
})();

function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('on'),2600)}
async function cget(p,ms){const c=new AbortController();const tm=setTimeout(()=>c.abort(),ms||20000);try{const r=await fetch(CLOUD_URL+'?'+new URLSearchParams(p),{signal:c.signal});return await r.json()}finally{clearTimeout(tm)}}
async function cpost(b){const r=await fetch(CLOUD_URL,{method:'POST',body:JSON.stringify(b)});return r.json()}
/* the teacher's photo always in full quality (teacher.jpg); the small built-in copy only if that file fails */
const tph=i=>{i.addEventListener('error',()=>{if(i.src!==PHOTO)i.src=PHOTO});i.src='teacher.jpg'};
document.querySelectorAll('img.lg').forEach(i=>i.src=LOGO);document.querySelectorAll('img.tph').forEach(tph);

const TGI='<svg class="tgi" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.4 13.2l-4.7-1.5c-1-.3-1-1 .2-1.5L20.5 3c.9-.3 1.6.2 1.4 1.3z"/></svg>';
/* the test library (TESTS, NO, TN …) and the student's data: src/ielts/app/data.js (02.12.2026) */
/* stacking skill cards (same effect as the Multi-Level landing): each card's sticky top is lowered when the card is
   taller than the screen, so it scrolls to its bottom edge first; the covered card shrinks a little */
function stkFx(){const K=$('#lpStack');if(!K||K.dataset.fx)return;K.dataset.fx=1;const C=[...K.children];let q=0;
  const T=()=>{const m=innerWidth<=860,H=innerHeight;C.forEach((c,i)=>{const h=c.offsetHeight;if(!h)return;
    const v=Math.min((m?76:92)+i*(m?10:14),H-h-12)+'px';if(c.style.top!==v)c.style.top=v})};
  const f=()=>{q=0;T();for(let i=0;i<C.length-1;i++){if(!C[i].offsetHeight)continue;const a=C[i].getBoundingClientRect(),b=C[i+1].getBoundingClientRect();
    C[i].style.setProperty('--k',Math.max(0,Math.min(1,1-(b.top-a.top)/(C[i].offsetHeight||1))).toFixed(3))}};
  addEventListener('resize',T,{passive:true});if(window.ResizeObserver)new ResizeObserver(T).observe(K);T();
  addEventListener('scroll',()=>{if(!q&&!$('#landing').classList.contains('hide')){q=1;requestAnimationFrame(f)}},{passive:true});f()}
/* in-page links (results, certificates, enrol): smooth scroll without changing the #/ route */
document.querySelectorAll('[data-scroll]').forEach(a=>a.onclick=e=>{const t=document.getElementById(a.dataset.scroll);if(!t)return;e.preventDefault();t.scrollIntoView({behavior:'smooth'})});
/* landing menu on phones and tablets (Multi-Level 27.11.2026, on IELTS since 01.12.2026): the same links as the desktop bar;
   closes on a link, an outside tap, Esc or a page change */
{const bar=document.querySelector('#landing .lp-bar'),b=$('#lpMenu'),nav=$('#lpNav');if(bar&&b&&nav){
  const set=o=>{bar.classList.toggle('open',o);b.setAttribute('aria-expanded',String(o))},isOpen=()=>bar.classList.contains('open');
  b.onclick=e=>{e.stopPropagation();set(!isOpen())};
  nav.addEventListener('click',e=>{if(e.target.closest('a'))set(false)});
  document.addEventListener('click',e=>{if(isOpen()&&!bar.contains(e.target))set(false)});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen()){set(false);b.focus()}});
  addEventListener('hashchange',()=>set(false));
  addEventListener('resize',()=>{if(isOpen()&&innerWidth>980)set(false)},{passive:true})}}
/* skill-card screenshots (Multi-Level 27.11.2026): a magnifier on each picture; the viewer shows the whole screenshot */
function shotZoom(){const K=$('#lpStack');if(!K||K.dataset.zm)return;K.dataset.zm=1;
  K.querySelectorAll('.stk-win').forEach(w=>{const im=w.querySelector('.stk-img');if(!im)return;
    const b=document.createElement('button');b.type='button';b.className='stk-zoom';b.setAttribute('aria-label','Rasmni kattalashtirish: '+im.alt);
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8M10.5 7.5v6M7.5 10.5h6"/></svg>';
    w.appendChild(b);const open=()=>{if(!w.classList.contains('nf'))shotOpen(im,b)};b.onclick=open;im.addEventListener('click',open)})}
function shotOpen(im,back){let lb=$('#shotLb');
  if(!lb){lb=document.createElement('div');lb.id='shotLb';lb.className='shot-lb';lb.hidden=true;lb.setAttribute('role','dialog');lb.setAttribute('aria-modal','true');
    lb.innerHTML='<button type="button" class="shot-x" aria-label="Yopish"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><figure><img alt=""><figcaption></figcaption></figure>';
    document.body.appendChild(lb);
    lb.addEventListener('click',e=>{if(!e.target.closest('img'))shotClose()});
    lb.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();shotClose()}else if(e.key==='Tab'){e.preventDefault();lb.querySelector('.shot-x').focus()}});
    addEventListener('hashchange',shotClose)}
  const pic=lb.querySelector('img');pic.src=im.currentSrc||im.src;pic.alt=im.alt;pic.width=+im.getAttribute('width');pic.height=+im.getAttribute('height');
  lb.querySelector('figcaption').textContent=(im.closest('.stk-win').querySelector('.stk-bar span')||{}).textContent||'';
  lb._back=back;lb.hidden=false;document.documentElement.classList.add('shot-on');requestAnimationFrame(()=>lb.classList.add('in'));lb.querySelector('.shot-x').focus()}
function shotClose(){const lb=$('#shotLb');if(!lb||lb.hidden)return;lb.classList.remove('in');document.documentElement.classList.remove('shot-on');
  setTimeout(()=>{lb.hidden=true},180);if(lb._back)lb._back.focus({preventScroll:true})}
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
/* a page change: the student app's look (st-mode, dark) is put back on by stShow() in src/ielts/app/shell.js */
function show(id){['#landing','#guide','#app'].forEach(x=>$(x).classList.toggle('hide',x!==id));document.body.classList.remove('st-mode','dark');scrollTo(0,0)}
function out(){if(S){store(ST+'p:'+S.uid,null);store(ST+'xato:s:'+S.uid,null)}ls.set('session',null);ss.set('tk',null);S=null;P=null;location.hash='#/'}

/* ---------- /board/ P3 (IELTS work's, 17.12.2026; departure-board plan 4.1 item 2 + 3.2): the departure board JO'NASH ----------
   bdDep() fills #bdRows on IELTS design's contract (var/look.css): 3 Listening + 3 Reading rows (2 + 2 under 600 px), the newest
   Prediction tests first, then the newest others. A row: REYS L-/R- + NUM (5 cells), YO'NALISH (the .bd-dep's --bd-to cells: 22, 14
   or 10; shorter forms of the name, then cut with …), SAVOL QN (2), VAQT "<min> MIN" (6), HOLAT OCHIQ amber (6). No "coming soon" row
   (his rule; the plan's WRITING row is left out). Signed out a row links #/login/<skill>, signed in test.html#<id> (signed-in students
   are sent to #/me, so in practice the first).
   - On the first show the rows flap in 300 ms after the page, 120 ms apart, all landed by 1.6 s (.bd-dep's data-flapped = the ms it
     took); a resize across 600 / 860 px redraws them at once. Reduced motion: at once, and nothing turns.
   - Then every 8 s (window.BD_ROT) one row, round-robin, flaps to the next test of its skill that is not on the board: 5 turns at
     most, none while the tab is hidden, and never again once the board has left the screen. One tick per row (Board.tick). */
const BD={on:0,L:[],R:[],n:0,k:0,turns:0,stop:0,tm:0,rz:0,cur:{}};
const bdOrder=k=>{const a=TESTS.filter(x=>x.k===k);return a.filter(x=>x.name).reverse().concat(a.filter(x=>!x.name).reverse())};
function bdTo(t,n){const m=String(NUM(t.id)),L=t.k==='listening',K=L?'LISTENING':'READING';
  const c=t.name&&/prediction/i.test(t.name)?['PREDICTION TEST '+m,'PREDICTION '+m,'PRED. TEST '+m,'PRED. '+m]
    :[String(t.name||K+' TEST '+m).toUpperCase(),K+' TEST '+m,K+' '+m,(L?'LISTEN. ':'READ. ')+m];
  return c.find(x=>x.length<=n)||c[c.length-1].slice(0,n-1)+'…'}
function bdTx(t){return [((t.k==='listening'?'L-':'R-')+String(NUM(t.id)).padStart(2,'0')).padEnd(5),bdTo(t,BD.n).padEnd(BD.n),
  String(QN(t.id)).padStart(2),(t.min+' MIN').padEnd(6),'OCHIQ ']}
const bdIds=()=>[...BD.L.slice(0,BD.k),...BD.R.slice(0,BD.k)];
/* one row to test id: its link, then its five parts (flapped together, one tick when all have landed, or set at once) */
function bdFill(a,id,anim,delay,row){const t=TESTS.find(x=>x.id===id);if(!t)return Promise.resolve();
  a.href=S?'test.html#'+encodeURIComponent(t.id):'#/login/'+t.k;
  const tx=bdTx(t),E=[...a.children].map(c=>c.firstElementChild);E[4].dataset.tone='amber';
  if(!anim){E.forEach((e,j)=>Board.set(e,tx[j]));return Promise.resolve()}
  const tok=a.__bd=(a.__bd||0)+1;
  return Promise.all(E.map((e,j)=>Board.flap(e,tx[j],{delay,row,tick:false}))).then(()=>{if(a.__bd===tok&&a.isConnected)Board.tick()})}
/* window.BD_OFF (set before the page runs): the landing without board.js's work, for IELTS design's look suites (bhero, bland) */
function bdDep(){const box=$('#bdRows');if(window.BD_OFF||!box||typeof Board==='undefined'||typeof TESTS==='undefined')return;
  const dep=box.closest('.bd-dep'),n=+getComputedStyle(dep).getPropertyValue('--bd-to')||22,k=matchMedia('(max-width: 599px)').matches?2:3;
  if(BD.on&&n===BD.n&&k===BD.k)return;
  const first=!BD.on,rm=matchMedia('(prefers-reduced-motion: reduce)').matches,anim=first&&!rm,t0=performance.now();
  BD.n=n;BD.k=k;
  if(first){BD.on=1;BD.L=bdOrder('listening').slice(0,3).map(x=>x.id);BD.R=bdOrder('reading').slice(0,3).map(x=>x.id);
    addEventListener('resize',()=>{clearTimeout(BD.rz);BD.rz=setTimeout(()=>{if(!$('#landing').classList.contains('hide'))bdDep()},150)})}
  const ids=bdIds();
  box.innerHTML=ids.map(()=>'<a class="bd-row">'+['bd-fl','bd-to','bd-q','bd-t','bd-st'].map(c=>`<span class="${c}"><span></span></span>`).join('')+'</a>').join('');
  const P=[...box.children].map((a,i)=>bdFill(a,ids[i],anim,300+120*i,Math.min(900,1300-120*i)));
  if(first)Promise.all(P).then(()=>{dep.dataset.flapped=Math.round(performance.now()-t0);if(!rm)bdWatch(dep)})}
/* the turns start once the board is on screen and stop for good when it leaves */
function bdWatch(dep){if(typeof IntersectionObserver==='undefined')return;let seen=0;
  const io=new IntersectionObserver(es=>{const x=es[es.length-1];
    if(x.isIntersecting){if(!seen){seen=1;bdNext()}}else if(seen){BD.stop=1;clearTimeout(BD.tm);io.disconnect()}},{threshold:0});
  io.observe(dep)}
function bdNext(){if(!BD.stop&&BD.turns<5)BD.tm=setTimeout(bdTurn,window.BD_ROT||8000)}
function bdTurn(){if(BD.stop)return;if(document.hidden){bdNext();return}
  const rows=[...$('#bdRows').children];if(!rows.length)return;
  const i=BD.turns%rows.length,L=i<BD.k,arr=L?BD.L:BD.R,j=L?i:i-BD.k,sk=L?'listening':'reading',ord=bdOrder(sk),vis=new Set(bdIds());
  let c=BD.cur[sk]==null?3:BD.cur[sk],id='';
  for(let g=0;g<ord.length;g++,c++){const x=ord[c%ord.length].id;if(!vis.has(x)){id=x;break}}
  BD.cur[sk]=c+1;BD.turns++;
  if(id){arr[j]=id;bdFill(rows[i],id,true,0,900)}
  bdNext()}

/* ---------- /board/ P4 (IELTS work's, 17.12.2026; plan 4.1 items 3-5): IELTS design's three hooks on the rest of the landing ----------
   - the gate signs (#lp-skills .bd-gate[data-flap] .sf) flip once when seen (Board.watch);
   - the arrivals board KELISH: .arr-on on #lp-results .nt-grid folds the skill bars; a student row is a button that opens (.is-open,
     aria-expanded) on tap, Enter or Space; the last row (.nt-cta) stays the link to #lp-enroll;
   - the certificate stamp (.cf-stamp) lands when it is 40 % in view: .is-in, once, with one FEEL pop (reduced motion: in place, no sound). */
function bdLand(){if(window.BD_OFF||typeof Board==='undefined')return;
  const sk=$('#lp-skills');if(sk)Board.watch(sk);
  const g=$('#lp-results .nt-grid');
  if(g&&!g.classList.contains('arr-on')){g.classList.add('arr-on');
    g.querySelectorAll('.nt-c:not(.nt-cta)').forEach(r=>{r.setAttribute('role','button');r.tabIndex=0;r.setAttribute('aria-expanded','false');
      const tg=()=>{const o=r.classList.toggle('is-open');r.setAttribute('aria-expanded',o?'true':'false')};
      r.addEventListener('click',tg);r.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tg()}})})}
  const st=$('.cf-stamp');
  if(st&&!st.dataset.bdw){st.dataset.bdw=1;
    const land=()=>{st.classList.add('is-in');if(!matchMedia('(prefers-reduced-motion: reduce)').matches)try{if(typeof FEEL!=='undefined'&&FEEL&&FEEL.play)FEEL.play('pop')}catch(e){}};
    if(typeof IntersectionObserver==='undefined')land();
    else{const io=new IntersectionObserver(es=>{if(es.some(x=>x.isIntersecting&&x.intersectionRatio>=.4)){io.disconnect();land()}},{threshold:[0,.4]});io.observe(st)}}}

/* ---------- routes ---------- */
function route(){
  const h=location.hash.replace(/^#\/?/,'').split('/');
  clearTimeout(ui.poll);ui.flow++;
  if(h[0]==='guide'||h[0]==='c1'){show('#guide');document.title='Listening qo‘llanmasi · A\'zamjon Toxirov · EDUNEST IELTS';return}
  document.title='EDUNEST IELTS · A\'zamjon Toxirov';
  if(h[0]==='teacher'){let id='';try{id=h[1]==='u'?decodeURIComponent(h[2]||''):''}catch(e){id=h[2]||''}teacher(id,h[1]==='ai');return}   /* #/teacher, #/teacher/u/<uid>, #/teacher/ai */
  /* V2 (IEL-04): #/login/listening and #/login/reading keep the chosen skill through the Telegram sign-in (this tab only) */
  if(h[0]==='login'){if(SK[h[1]])ss.set('want',h[1]);S?location.replace('#/me'):login();return}
  if(h[0]==='me'){S?me(h):location.replace('#/login');return}
  if(S&&!h[0]){location.replace('#/me');return}
  show('#landing');stkFx();shotZoom();bdDep();bdLand();
}
const ui={flow:0,poll:0};
addEventListener('hashchange',route);

/* ---------- Telegram sign-in ---------- */
const STAT={wait:'Telegram’da botni oching va <b>START</b> tugmasini bosing.',contact:'Botda <b>«📱 Raqamni yuborish»</b> tugmasini bosing, so‘ng shu sahifaga qayting.',expired:'Vaqt tugadi. Qaytadan boshlang.'};
/* Board P5 (18.12.2026, IELTS work; look and markup IELTS design's, look.css "P5"): the sign-in card is a boarding pass with no name
   yet: the skill the landing's row asked for (ss.want) on it, the Telegram button in the stub, the status line in the middle part.
   The sign-in itself (tgStart / tgPoll) is unchanged. On success ciLand() flaps the first name on and tears the stub off first. */
function login(){
  show('#app');$('#appSub').textContent='IELTS platformasi';
  const w=ss.get('want'),k=SK[w]?w:'',col=k==='listening'?' style="--bp-c:var(--sk-l)"':k==='reading'?' style="--bp-c:var(--sk-r)"':'';
  $('#view').innerHTML=`<div class="ie-login ci"><div class="bp ci-pass"${col}>
    <div class="bp-main"><div class="bp-top"><span class="ci-kick">CHECK-IN</span><span class="bp-code">${k?k.toUpperCase():'IELTS'}</span></div>
      <h1>EDUNEST IELTS’ga kirish</h1><p class="ie-muted">Parol kerak emas. Telegram orqali bir marta tasdiqlaysiz — keyingi safar bir bosishda kirasiz.</p>
      <div class="bp-f ci-f"><div class="ci-who"><small>YO‘LOVCHI</small><b class="ci-nm"></b></div></div>
      <p class="ie-stat" id="tgStat" aria-live="polite" hidden></p></div>
    <div class="bp-stub ci-stub"><div id="tgBox"><button class="lp-btn ie-tgbtn ie-wide" id="tgGo" type="button">${TGI}Telegram orqali kirish</button></div></div></div>
    <ul class="ie-why"><li>Telefon raqamingiz faqat ustoz bilan bog‘lanish uchun saqlanadi.</li><li>Sizga reklama yoki spam yuborilmaydi.</li></ul>
    <a class="ie-tlink" href="#/teacher">Ustoz paneli</a></div>`;
  $('#tgGo').onclick=tgFlow;
}
/* signed in: the FIRST NAME (upper case, 10 characters at most) flaps onto the pass (600 ms), the stub tears off (300 ms), then go();
   reduced motion or a hidden tab: the name at once and go() now */
function ciLand(name,go){const nm=$('.ci-nm'),pass=$('.ci-pass');
  if(!nm||!pass||typeof Board==='undefined')return go();
  const first=String(name||'').trim().split(/\s+/)[0].toUpperCase().slice(0,10);
  let rd=false;try{rd=matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
  if(rd||document.hidden){Board.set(nm,first);pass.classList.add('is-torn');return go()}
  Board.flap(nm,first,{row:600});
  setTimeout(()=>{pass.classList.add('is-torn');setTimeout(go,300)},600)}
async function tgFlow(){
  const box=$('#tgBox'),flow=++ui.flow;box.innerHTML='<div class="ie-wait"><span class="ie-spin"></span>Tayyorlanmoqda…</div>';
  let j=null;try{j=await cpost({action:'tgStart',site:'ielts'})}catch(e){}
  if(flow!==ui.flow)return;
  if(!j||!j.ok){box.innerHTML='<p class="ie-err">Telegram bilan ulanib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.</p><button class="lp-btn ie-tgbtn ie-wide" id="tgGo" type="button">'+TGI+'Qayta urinish</button>';$('#tgGo').onclick=tgFlow;return}
  box.innerHTML=`<ol class="ie-steps"><li>Botni oching</li><li><b>START</b> ni bosing</li><li>Raqamingizni yuboring va shu sahifaga qayting</li></ol>
    <a class="lp-btn ie-tgbtn ie-wide" id="tgOpen" href="https://t.me/${esc(j.bot)}?start=${esc(j.nonce)}" target="_blank" rel="noopener">${TGI}Botni ochish</a>`;
  {const st=$('#tgStat');st.hidden=false;st.innerHTML='<span class="dot"></span><span>'+STAT.wait+'</span>'}
  const end=Date.now()+14*60e3;
  while(flow===ui.flow&&Date.now()<end){
    let r=null;try{r=await cpost({action:'tgPoll',nonce:j.nonce})}catch(e){await new Promise(z=>setTimeout(z,1500))}
    if(flow!==ui.flow)return;
    if(r&&!r.ok){if(tgAdopt())return;$('#tgStat').innerHTML='<span>'+STAT.expired+'</span>';return}
    if(r&&r.st==='done'&&r.t){S={uid:r.uid,t:r.t,name:r.user.name,tgu:r.user.tgu};ls.set('session',JSON.stringify(S));toast('Xush kelibsiz, '+S.name.split(' ')[0]+'!');ciLand(S.name,()=>{location.hash='#/me'});return}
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
  show('#app');$('#appSub').textContent='IELTS platformasi';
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
/* what to do next: an unfinished test, else the first new test of the skill with less progress, else the weakest test */
function nextTest(res){
  const run=running();if(run)return {x:run,why:'Tugallanmagan test — qolgan joyidan davom ettiring.',go:'Davom ettirish'};
  const done=new Set((res||[]).map(r=>r.test)),L=TESTS.filter(x=>x.k==='listening'),R=TESTS.filter(x=>x.k==='reading');
  /* V2 (IEL-04): the skill chosen before signing in (#/login/listening | reading): its first 40-question test not done yet */
  const w=ss.get('want');if(SK[w]){const x=TESTS.find(t=>t.k===w&&!done.has(t.id)&&QN(t.id)===40)||TESTS.find(t=>t.k===w&&!done.has(t.id));if(x)return {x,want:1,why:`Siz ${SK[w]}’ni tanladingiz — mana shu bo‘limdagi navbatdagi test.`,go:'Boshlash'}}
  const pl=L.filter(x=>done.has(x.id)).length/L.length,pr=R.filter(x=>done.has(x.id)).length/R.length;
  for(const g of (pl<=pr?[L,R]:[R,L])){const x=g.find(t=>!done.has(t.id));if(x)return {x,why:done.size?'Hali ishlanmagan test. Listening va Reading’ni navbatma-navbat ishlash eng foydali.':'Birinchi testdan boshlang: natija va sertifikat darhol chiqadi.',go:'Boshlash'}}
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
async function load(){
  const q={id:S.uid,t:S.t},ask=a=>cget(Object.assign({action:a},q)).catch(()=>null);
  const [a,b]=await Promise.all([ask('imy'),ask('iboard')]);
  let j=a;
  if(j&&j.ok===false&&j.error==='bad request')j=await ask('ime');   /* api-ielts v1 */
  if(!j)return null;
  if(j.ok===false)return j.error==='auth'?{auth:true}:null;
  const res=(j.results||[]).filter(r=>r&&r.test).slice().sort((x,y)=>(y.at||0)-(x.at||0)),prev=P&&P.user&&P.user.uid===S.uid?P:pCached();
  P={user:j.user||{uid:S.uid,name:S.name,tgu:S.tgu},ik:j.ik||null,res,
    /* the board: a refusal (the old server: 'bad request') = no race; no answer at all (network) = keep the one this device had */
    board:b&&b.ok&&Array.isArray(b.rows)?{wk:b.wk,now:b.now,rows:b.rows,last:Array.isArray(b.last)?b.last:[]}:b?null:(prev&&prev.board)||null,
    v2:!!(a&&a.ok),at:Date.now()};
  const nm=P.user.name||S.name,tg=P.user.tgu||'';if(nm!==S.name||tg!==(S.tgu||'')){S.name=nm;S.tgu=tg;ls.set('session',JSON.stringify(S))}
  pSave();return P;
}

/* ================= IELTS 2.0: the student app shell (Multi-Level's, 02.12.2026) =================
   Signed-in students get the Multi-Level top bar (brand, 🌙, 🚪), the bottom tabs and dark mode. The sign-in and teacher pages keep
   their own landing-style bar (body without .st-mode) and stay light, like the landing and the guide (they have no dark styles). */
function store(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){return null}}
const view=()=>$('#view');
function go(h,replace){if(location.hash===h){route();return}if(replace){history.replaceState(null,'',h);route()}else location.hash=h}
function setBack(parent,label){ui.parent=parent;const b=$('#backBtn');b.classList.toggle('hide',!parent);b.innerHTML=`<span class="ar">←</span>${label||'Orqaga'}`}
/* a small window with buttons (Multi-Level's) */
function modal(html,btns){closeModals();const bg=document.createElement('div');bg.className='modal-bg';
  bg.innerHTML=`<div class="card modal" role="dialog" aria-modal="true">${html}<div class="mbtns">${(btns||[]).map((b,i)=>`<button class="btn ${b.cls||'ghost'} big" data-i="${i}" type="button">${b.t}</button>`).join('')}</div></div>`;
  document.body.appendChild(bg);bg.onclick=e=>{if(e.target===bg)closeModals()};
  bg.querySelectorAll('[data-i]').forEach(x=>x.onclick=()=>{const b=btns[+x.dataset.i];closeModals();if(b.f)b.f()});
  const f=bg.querySelector('[data-i]');if(f)f.focus()}
function closeModals(){document.querySelectorAll('.modal-bg').forEach(m=>m.remove())}
addEventListener('keydown',e=>{if(e.key==='Escape'&&document.querySelector('.modal-bg'))closeModals()});
addEventListener('hashchange',closeModals);

const IC={
 test:'<svg viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2.2"/><path d="M9 3.5h6v3H9zM8.5 11h7M8.5 15h5"/></svg>',
 chart:'<svg viewBox="0 0 24 24"><path d="M4 20v-8M10 20V5M16 20v-5M21.5 20h-19"/></svg>',
 cup:'<svg viewBox="0 0 24 24"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/><path d="M12 14v4M8 21h8M9 18h6"/></svg>',
 user:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
 sound:'<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
 mute:'<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6M22 9l-5 6"/></svg>'};
/* the skills' colours and icons (Multi-Level's Listening / Reading) */
const SKC={listening:'#8B5CF6',reading:'#0EA5A4'};
const SKI={listening:'<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.6"/></svg>',
  reading:'<svg viewBox="0 0 24 24"><path d="M3 5.5c2.7-1.4 5.7-1.4 9 .6 3.3-2 6.3-2 9-.6v13c-2.7-1.4-5.7-1.4-9 .6-3.3-2-6.3-2-9-.6z"/><path d="M12 6.1v13"/></svg>'};
/* initials avatar: the first letters of the first two words (any alphabet), else the name's first sign */
const initials=n=>{const w=String(n||'').trim().split(/\s+/).filter(Boolean),f=s=>(s.replace(/[^\p{L}\p{N}]/gu,'').match(/./u)||[''])[0];
  return ((f(w[0]||'')+f(w[1]||''))||(String(n||'').trim().match(/./u)||['O'])[0]).toUpperCase()};
const avHTML=(name,cls)=>`<span class="avf frx ${cls?'z'+cls:''}" aria-hidden="true"><span class="avi">${esc(initials(name))}</span></span>`;
/* a ring (Multi-Level's): drawn empty, filled by ringAnim() after the page is on screen */
function ring(v,max,col){const r=52,c=2*Math.PI*r,p=max?Math.min(1,v/max):0;return `<svg viewBox="0 0 128 128" class="bx-ringsvg" aria-hidden="true"><circle cx="64" cy="64" r="${r}" fill="none" stroke="var(--track)" stroke-width="12"/><circle cx="64" cy="64" r="${r}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-o="${c*(1-p)}" class="bx-rg" transform="rotate(-90 64 64)"/></svg>`}
function ringAnim(){requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelectorAll('.bx-rg').forEach(e=>e.style.strokeDashoffset=e.dataset.o)))}

/* sound + vibration + press feedback: the FEEL engine (platform/feel.js), as on Multi-Level; the test player stays silent */
FEEL.init({ns:ST,ambient:true});
const SFX={tap:'tick',open:'open',lock:'deny',win:'success',grand:'celebrate',done:'success'};
function sfx(k){FEEL.play(SFX[k]||k)}

/* dark mode: the student's choice (or the device's), on the student pages only */
const darkPref=()=>{const v=store(ST+'dark');return v==='1'||(v==null&&!!(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches))};
function themeApply(){const d=document.body.classList.contains('st-mode')&&darkPref();document.body.classList.toggle('dark',d);
  const b=$('#themeToggle');if(b){b.textContent=d?'☀️':'🌙';b.setAttribute('aria-pressed',String(d))}}
function setTheme(d){store(ST+'dark',d?'1':'0');themeApply()}
$('#themeToggle').onclick=()=>{sfx('tap');setTheme(!document.body.classList.contains('dark'))};
try{const mq=matchMedia('(prefers-color-scheme: dark)');mq.addEventListener?mq.addEventListener('change',themeApply):mq.addListener(themeApply)}catch(e){}   /* older iPhones: addListener */
$('#backBtn').onclick=()=>{sfx('tap');go(ui.parent||'#/me')};
$('#brandHome').onclick=()=>go('#/me');
$('#logoutBtn').onclick=()=>modal('<h3>Hisobdan chiqasizmi?</h3>',[{t:'Yo‘q'},{t:'Ha, chiqish',cls:'red',f:out}]);

/* the tabs; each page registers itself in VIEWS: {html(P), bind(), nav (the tab it lights), cls} */
const STABS=[['home','Testlar',IC.test],['tahlil','Tahlil',IC.chart],['liga','Reyting',IC.cup],['profil','Profil',IC.user]];
const VIEWS={};
/* the Reyting tab only with a race board (api-ielts v2); the old server has none */
function stNav(tab){const T=STABS.filter(([k])=>k!=='liga'||(P&&P.board));
  return `<nav class="stnav${T.length===3?' three':''}" aria-label="Bo‘limlar">${T.map(([k,l,ic])=>`<a href="#/me${k==='home'?'':'/'+k}" class="${k===tab?'on':''}"${k===tab?' aria-current="page"':''}>${ic}<span>${l}</span>${k==='profil'&&typeof ppNew==='function'&&ppNew()?'<i class="pp-dot" aria-label="Yangi muhr"></i>':''}</a>`).join('')}</nav>`}
function stShow(){show('#app');document.body.classList.add('st-mode');themeApply()}
let lastFetch=0;
/* the phone's Back button can bring this page back from the browser's memory (no new page load): ask again at once, as a page load does */
addEventListener('pageshow',e=>{if(e.persisted&&location.hash.startsWith('#/me')){lastFetch=0;route()}});
async function me(h){
  const tab=VIEWS[h[1]]?h[1]:'home';ui.stab=tab;ui.sub=h[2]?decodeURIComponent(h[2]):'';
  stShow();setBack(VIEWS[tab].back||null,VIEWS[tab].backLabel);
  if(!P||P.user.uid!==S.uid){P=pCached();lastFetch=0}
  ui.meHtml=null;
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
  const html=`<div class="wrap st anim${V.cls?' '+V.cls:''}">${V.html(P)}</div>`+stNav(V.nav||tab);
  if(ui.meHtml===html&&view().firstElementChild)return;   /* fresh data with the same numbers: the page stays as it is */
  ui.meHtml=html;view().innerHTML=html;
  document.querySelectorAll('#view img.tph').forEach(tph);
  if(V.bind)V.bind();
}

/* ================= IELTS 2.0: the home ("Testlar" tab), Multi-Level's home with IELTS data (02.12.2026) =================
   Every number comes from the student's own saved results; the race numbers (place, km) only from the server's board (api-ielts v2):
   without a board (the old server) they show "–" and there is no race line. */
/* one test tile (the same tile as before 02.12.2026, in the list) */
/* V2 (local): the tile also says the mode (40 = exam format; more = extra practice) and the state on this device (in progress / not sent) */
/* 09.12.2026 (one flow): a test taken in Tahlil olami shows that page's exam (tRun), not this player's run state */
const tileState=id=>{if(!S)return '';if(OB.list(S.uid).some(a=>a.test===id))return 'Natija yuborilmagan';
  if(inTahlil(id)){const t=tRun(id);return t?(t.end>Date.now()?'Davom etmoqda':'Vaqt tugagan — topshiring'):''}try{const s=JSON.parse(ls.get('run:'+S.uid+':'+id)||'null');if(s&&s.A&&s.end)return s.end>Date.now()?'Davom etmoqda':'Vaqt tugagan — topshiring'}catch(e){}return ''};
/* 09.12.2026 (one flow): a test with Tahlil olami opens it (testHref) and says whether its analysis is open yet */
function tileHTML(x,res){const b=bestOf(res,x.id),q=QN(x.id),st=tileState(x.id),an=AN.includes(x.id),ao=an&&anOpen(x.id,res);return `<a class="ie-tile ie-${x.k}${b?' done':''}" href="${testHref(x.id)}">
  <span class="ie-tn${x.name?' ie-tlong':''}"><small>${SK[x.k]}${q>40?' · mashq':''}</small>${esc(NM(x.id))}</span><span class="ie-tm">${q} savol · ${x.k==='listening'?'~':''}${x.min} daqiqa${st?` · <b class="ie-tst">${st}</b>`:''}</span>
  <span class="ie-tbest">${b?`Eng yaxshi: <b>${(+b.band).toFixed(1)}</b> · ${b.raw}/${QN(x.id)}`:'Hali ishlanmagan'}</span>${an?`<span class="ie-tan${ao?' on':''}">${ao?'🔓 Tahlil olami ochiq':'🔒 Tahlil olami · test tugagach ochiladi'}</span>`:''}<span class="ie-tgo">${ao&&inTahlil(x.id)?'Tahlil olami':b?'Qayta ishlash':'Boshlash'} →</span></a>`}
const band1=v=>(+v||0).toFixed(1);
const firstName=p=>(String((p.user&&p.user.name)||(S&&S.name)||'').trim().split(/\s+/)[0])||'O‘quvchi';

/* the hero: greeting, Telegram, test days in a row, the ring (tests done of all), race place, km, best band per skill */
function heroHTML(p){
  const u=p.user||{},res=p.res,dn=doneSet(res).size,N=TESTS.length,km=kmMe(p),st=streak(res);
  const h=new Date().getHours(),hi=h<11?'Xayrli tong':h<17?'Salom':'Xayrli kech';
  const cta=!km?'':km.place===1?(km.T?'🏆 Siz poygada birinchisiz!':'⚡ Birinchi kilometrni hozir bosib o‘ting'):`🎯 Keyingi o‘ringa ${km.gap} km qoldi`;
  /* Board P6 (18.12.2026, look IELTS design's look.css "P6"): two big scores, the LATEST 40-question band per skill; homeBind flaps them */
  const sc=k=>{const r=res.filter(x=>skOf(x.test)===k&&QN(x.test)===40).sort((a,b)=>(b.at||0)-(a.at||0))[0];
    return `<a class="bd-sc" href="#/me/tahlil/${k}" style="--sc:var(--sk-${k==='listening'?'l':'r'})"><small>${SK[k]} · taxminiy</small><b class="big">${r?band1(r.band):'—'}</b>${r?'':'<span class="bd-sc-n">Birinchi testni ishlang</span>'}</a>`};
  return `<section class="sth">
    <div class="sth-top"><a class="sthav" href="#/me/profil" aria-label="Profil">${avHTML(u.name||S.name,'md')}</a><div><small>${hi},</small><h1>${esc(firstName(p))}</h1>
      <div class="st-meta">${u.tgu?`<span>${esc(u.tgu)}</span>`:''}<a class="stkc ${st.cur?'on':''}" href="#/me/profil">🔥 ${st.cur} kun</a></div></div>
      <div class="sth-ring" title="Ishlangan testlar">${ring(dn,N,'#fff')}<div><b>${dn}<i> / ${N}</i></b><small>test</small></div></div></div>
    <div class="sth-stats">
      ${km?`<a href="#/me/liga"><b>${km.place}<i>-o‘rin</i></b><span>${km.n} kishi ichida</span></a>`:'<div><b>–</b><span>reyting</span></div>'}
      <div><b>${km?km.T:'–'}</b><span>km jami</span></div>
      <div><b>${dn}<i>/${N}</i></b><span>test ishlandi</span></div></div>
    <div class="bd-big">${sc('listening')}${sc('reading')}</div>${capHTML(res[0],res)}
    ${cta?`<div class="sth-cta"><em>${cta}</em></div>`:''}
  </section>`}

/* "Keyingi reys" (Board P6): the same next-test rule as before (an unfinished test, else a new one of the skill with less progress, else
   the weakest), as a boarding pass; the flight code is the departure boards' (L-07 / R-12) */
const bdCode=x=>(x.k==='listening'?'L-':'R-')+String(NUM(x.id)).padStart(2,'0');
/* Board P14-P15 (18.12.2026, plan 8B; look: IELTS design's var/unlocks.css): the engine (var/unlocks.js) with this page's helpers; the
   stamps the student has seen revealed (ST+'seen:'+uid: a reveal plays once per device; losing it only shows a dot again); the class
   on the pass; the captain's line (only once his words are written: Unlocks.say().ready). No placeholder ever reaches the page. */
const ULX={qn:QN,psz:pszOf,sk:skOf,code:id=>{const x=TESTS.find(t=>t.id===id);return x?bdCode(x):String(id).toUpperCase()},
  name:id=>{const x=TESTS.find(t=>t.id===id);return x?(x.name||SK[x.k]+' Test '+NO(id)):String(id)},date:t=>dmT(t)};
const ppKey=()=>ST+'seen:'+(S&&S.uid);
const ppSeen=()=>{try{const a=JSON.parse(localStorage.getItem(ppKey())||'[]');return Array.isArray(a)?a:[]}catch(e){return []}};
function ppMark(ids){const s=new Set(ppSeen());ids.forEach(i=>s.add(i));try{localStorage.setItem(ppKey(),JSON.stringify([...s]))}catch(e){}}
const ppNew=()=>{try{return typeof Unlocks!=='undefined'&&!!P&&Unlocks.newSince(P.res,ppSeen(),ULX).length>0}catch(e){return false}};
const bpCls=res=>{const c=typeof Unlocks!=='undefined'?Unlocks.passClass((res||[]).length):'Ekonom';return `<span class="bp-cls" data-c="${c.toLowerCase()}">${c}</span>`};
function capHTML(r,res){if(!r||typeof Unlocks==='undefined')return '';let s=null;try{s=Unlocks.say(r,res,ULX)}catch(e){}
  if(!s||!s.ready||Unlocks.draft(s.text))return '';const v=s.vars||{},t=s.text.replace(/\{skill\}/g,v.skill||'').replace(/\{part\}/g,v.part||'');
  return `<div class="cap" role="note" aria-label="Kapitandan"><img class="cap-ph" src="${typeof PHOTO!=='undefined'?PHOTO:'img/photo.jpg'}" alt="" width="40" height="40"><div><p class="cap-k">Kapitandan</p><p class="cap-t">${esc(t)}</p></div></div>`}
function nextHTML(p){const n=nextTest(p.res),x=n.x,L=x.k==='listening',last=p.res[0];
  const lastL=last?`<p class="bp-note"><span aria-hidden="true">✓</span> Oxirgi: ${esc(TN(last.test))} · ${band1(last.band)} · ${+last.raw||0}/${QN(last.test)} · ${agoUz(last.at)}</p>`:'';
  return `<section class="bd-next" aria-label="Keyingi reys"><div class="bp bp-xl" style="--bp-c:var(--sk-${L?'l':'r'})">
    <div class="bp-main"><div class="bp-top"><span class="bd-nk">Keyingi reys</span><span class="bp-cr"><span class="bp-code">${bdCode(x)}</span>${bpCls(p.res)}</span></div>
      <div class="bp-test">${esc(TN(x.id))}</div><p class="bp-note">${esc(n.why)}</p>
      <div class="bp-f"><div><small>Savol</small><b>${QN(x.id)}</b></div><div><small>Vaqt</small><b>${L?'~':''}${x.min}</b></div><div><small>Yo‘nalish</small><b>${SK[x.k]}</b></div></div></div>
    <div class="bp-stub"><a class="lp-btn bp-go" href="${testHref(x.id)}">${esc(n.go)} <span aria-hidden="true">→</span></a>${lastL}</div></div></section>`}
/* the square's word ("Listening") gets a smaller font until it fits (Multi-Level's fitCov) */
function fitCov(){document.querySelectorAll('.dn-cov>span').forEach(t=>{const e=t.parentNode,cs=getComputedStyle(e),w=e.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
  t.style.fontSize='';let f=parseFloat(getComputedStyle(t).fontSize)||11;while(f>7&&t.offsetWidth>w+.5){f-=.5;t.style.fontSize=f+'px'}})}
addEventListener('resize',()=>{clearTimeout(ui.fc);ui.fc=setTimeout(fitCov,150)},{passive:true});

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

/* the list view ("Ro‘yxat", Board P6): one departure board per skill behind two real tabs (arrow keys, Home / End); in a panel the two
   groups as before (V2 I2-01: the 40-question exam-format mocks first, then the longer sets as extra practice). The rows are static:
   bdListFill() writes them with Board.set at the cell counts CSS gives (--bd-to, --bd-st of .bd-list), again when a resize changes them.
   HOLAT: DAVOM (amber) while tileState has words (running, time up, not sent: the words in the row's title); the best band when done
   ("QO‘NDI 6.5", green, when the cell has 10 places, else "6.5"); OCHIQ (amber) never tried. The Tahlil olami "T" on its tests only. */
function listHTML(p){const done=doneSet(p.res),sel=ui.bdTab==='R'?'R':'L',KS=[['listening','L'],['reading','R']];ui.bdRes=p.res;
  const rows=g=>`<div class="bd-dep bd-list"><div class="bd-hd" aria-hidden="true"><span class="bd-fl">Reys</span><span class="bd-to">Yo‘nalish</span><span class="bd-q">Savol</span><span class="bd-t">Vaqt</span><span class="bd-st">Holat</span><span></span></div><div class="bd-rows">`
    +g.map(x=>{const st=tileState(x.id),an=AN.includes(x.id),ao=an&&anOpen(x.id,p.res);
      return `<a class="bd-row" href="${testHref(x.id)}" data-id="${x.id}"${st?` title="${esc(st)}"`:''}><span class="bd-fl"></span><span class="bd-to"></span><span class="bd-q"></span><span class="bd-t"></span><span class="bd-st"></span>`
        +(an?`<span class="bd-an${ao?' on':''}" role="img" aria-label="Tahlil olami ${ao?'ochiq':'yopiq'}">T</span>`:'<span class="bd-an"></span>')+'</a>'}).join('')+'</div></div>';
  return `<div class="vtogrow"><h2 class="sech">Barcha testlar</h2></div><section class="bd-home"><div class="bd-tabs" role="tablist" aria-label="Ko‘nikma">`
    +KS.map(([k,K])=>{const g=TESTS.filter(x=>x.k===k),on=K===sel;
      return `<button class="bd-tab" type="button" role="tab" id="bdt${K}" aria-controls="bdp${K}" aria-selected="${on}"${on?'':' tabindex="-1"'}>${SK[k]} <small>${g.filter(x=>done.has(x.id)).length} / ${g.length}</small></button>`}).join('')+'</div>'
    +KS.map(([k,K])=>{const g=TESTS.filter(x=>x.k===k),ex=g.filter(x=>QN(x.id)===40),px=g.filter(x=>QN(x.id)!==40);
      return `<div class="bd-pane" role="tabpanel" id="bdp${K}" aria-labelledby="bdt${K}"${K===sel?'':' hidden'}><h3 class="ie-mode">Imtihon formati · 40 savol · vaqt bilan</h3>${rows(ex)}`
        +(px.length?`<h3 class="ie-mode">Qo‘shimcha mashq · ${Math.min(...px.map(x=>QN(x.id)))}–${Math.max(...px.map(x=>QN(x.id)))} savol · band rasmiy jadvalga to‘g‘ri kelmaydi</h3>${rows(px)}`:'')+'</div>'}).join('')+'</section>'}
function bdListFill(){const res=ui.bdRes||[];
  document.querySelectorAll('#view .bd-list').forEach(d=>{const cs=getComputedStyle(d),N=+cs.getPropertyValue('--bd-to')||18,M=+cs.getPropertyValue('--bd-st')||10;
    if(d.dataset.n===N+'/'+M)return;d.dataset.n=N+'/'+M;
    d.querySelectorAll('a.bd-row').forEach(a=>{const x=TESTS.find(t=>t.id===a.dataset.id);if(!x)return;const b=bestOf(res,x.id),st=tileState(x.id);
      const put=(s,v)=>{const e=a.querySelector(s);if(typeof Board!=='undefined')Board.set(e,v);else e.textContent=v.trim()};
      put('.bd-fl',bdCode(x).padEnd(5));put('.bd-to',bdTo(x,N).padEnd(N));put('.bd-q',String(QN(x.id)).padStart(2));put('.bd-t',(x.min+' MIN').padEnd(6));
      put('.bd-st',(st?'DAVOM':b?(M>=10?'QO‘NDI ':'')+band1(b.band):'OCHIQ').padEnd(M));a.querySelector('.bd-st').dataset.tone=b&&!st?'green':'amber'})})}
addEventListener('resize',()=>{clearTimeout(ui.bdrz);ui.bdrz=setTimeout(bdListFill,150)},{passive:true});
/* the tabs: a tap, ArrowLeft / ArrowRight (wrapping), Home / End; the choice stays while the page is open (ui.bdTab) */
function bdTabs(){const tabs=[...document.querySelectorAll('#view .bd-tab')];if(!tabs.length)return;
  const pick=(b,f)=>{tabs.forEach(x=>{const on=x===b,pn=document.getElementById(x.getAttribute('aria-controls'));x.setAttribute('aria-selected',on);
    if(on)x.removeAttribute('tabindex');else x.setAttribute('tabindex','-1');if(pn)pn.hidden=!on});ui.bdTab=b.id==='bdtR'?'R':'L';if(f)b.focus()};
  tabs.forEach((b,i)=>{b.onclick=()=>pick(b,false);
    b.onkeydown=e=>{const j={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[e.key];if(j==null)return;e.preventDefault();pick(tabs[(j+tabs.length)%tabs.length],true)}});
  pick(tabs[ui.bdTab==='R'?1:0],false)}

/* 06.12.2026: Speaking AI (session 8's page speaking.html; his "Yes, connect it" typed in session 5) */
const speakHTML=()=>`<a class="card dxato iesp" id="spCard" href="speaking.html"><span class="dx-ic" aria-hidden="true">🎙️</span><span class="dx-t"><b>Speaking AI</b><small>Gapiring — AI IELTS ekzaminatori kabi baholaydi</small></span><span class="dx-go"><em class="iesp-b">Part 1 · 2 · 3</em><i aria-hidden="true">→</i></span></a>`;

/* the free guide and the teacher (as on the home before 02.12.2026) */
const extrasHTML=()=>`<div class="ie-duo">
  <a class="ie-guidecard" href="#/guide"><img src="../c1-guide.png" alt="" width="96" height="120" loading="lazy"><div><small>Bepul qo‘llanma</small><b>Listening’ni 1.5 oyda 7.5–8.0 ga chiqargan usul</b><span>O‘qish →</span></div></a>
  <div class="ie-teach"><img class="tph" alt="A'zamjon Toxirov" width="68" height="68" loading="lazy" decoding="async"><div><b>A'zamjon Toxirov</b><span>C1 o‘qituvchi, EDUNEST Academy</span>
    <div class="ie-tlinks"><a href="https://t.me/teachertx" target="_blank" rel="noopener">Telegram’da yozish</a><a href="tel:+998507178400">Qo‘ng‘iroq</a></div></div></div>
</div>`;

/* 06.12.2026 (Multi-Level §62): Xatolarim, Bu hafta and Ko‘nikmalarim live on Tahlil; the home page keeps the hero, the next step and the tests */
/* V2 (IEL-01): finished attempts kept on this device that the server has not confirmed yet; flushOB() sends them after every load */
function obHTML(){if(!S)return '';const L=OB.list(S.uid);if(!L.length)return '';
  return `<section class="card v2-ob" role="status"><b>${L.length} ta natija hali ustozga yuborilmagan</b><small>Ular shu qurilmada saqlangan va internet bo‘lishi bilan avtomatik yuboriladi.</small>${L.map(a=>`<a href="${esc(testHref(a.test))}">${esc(TN(a.test))} · ${+a.raw}/${QN(a.test)} · ${a.st==='fail'?'yuborilmadi — ochib qayta yuboring':'yuborilmoqda'} →</a>`).join('')}</section>`}
async function flushOB(){if(!S||!OB.can)return;const uid=S.uid,res=(P&&P.res)||[];OB.list(uid).filter(a=>OB.seen(a,res)).forEach(a=>OB.drop(uid,a.aid));
  const L=OB.list(uid);if(!L.length)return;let sent=0;for(const a of L){const r=await OB.send(uid,S.t,a,CLOUD_URL);if(r==='ok')sent++;if(r==='auth')break}
  if(!S||S.uid!==uid)return;if(sent){toast(sent+' ta natija ustozga yuborildi ✓');lastFetch=0;route()}else{ui.meHtml=null;drawMe()}}
function homeHTML(p){return heroHTML(p)+obHTML()+nextHTML(p)+listHTML(p)+speakHTML()+extrasHTML()}
function homeBind(){ringAnim();fitCov();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitCov);
  /* Board P6: the big scores flap once per visit (later draws set them), the boards are written, the tabs work */
  if(typeof Board!=='undefined')document.querySelectorAll('#view .bd-sc b.big').forEach(e=>{const v=e.textContent.trim();if(ui.bigDone)Board.set(e,v);else Board.flap(e,v)});
  if(document.querySelector('#view .bd-sc b.big'))ui.bigDone=1;
  bdListFill();bdTabs();
  /* 18.12.2026: no planet and no Sayyora / Ro‘yxat switch here: the globe is Orbita's (/next/) alone (his «make these 5 as separate»);
     globe.js is out of this build, the hv: key (shared with /next/) is no longer read */}
VIEWS.home={html:homeHTML,bind:homeBind};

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
/* the next test of this skill: an unfinished one, else the first new one, else the one with the lowest best band */
function tlNext(k,res){const run=running();if(run&&run.k===k)return {x:run,go:'Davom ettirish'};
  const done=doneSet(res),L=TESTS.filter(x=>x.k===k),x=L.find(t=>!done.has(t.id));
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
/* "Ovoz va tebranish": this device's FEEL settings (Multi-Level's, unchanged; keys edunest_ielts:snd / :hap) */
function fxHTML(){const row=(id,on,t,d)=>`<label class="fxrow" data-press><span class="fxt"><b>${t}</b><small>${d}</small></span><input type="checkbox" class="fxsw" role="switch" id="${id}"${on?' checked':''}></label>`;
  return `<h2 class="sech">Ovoz va tebranish</h2><div class="card fxset">${row('fxSnd',FEEL.get('snd'),'🔊 Ovozlar','Tanlash, to‘g‘ri va xato javob, yutuqlar ovozi')}${FEEL.canHaptic()?row('fxHap',FEEL.get('hap'),'📳 Tebranish','Tugma bosilganda telefon yengil tebranadi'):''}</div>`}
function bindFx(){const s=$('#fxSnd'),h=$('#fxHap');
  if(s)s.onchange=()=>{FEEL.set('snd',s.checked);if(s.checked)FEEL.sound('pop')};
  if(h)h.onchange=()=>{FEEL.set('hap',h.checked);if(h.checked)FEEL.haptic('success')}}
function profHTML(p){const u=p.user||{},nm=u.name||(S&&S.name)||'',R=p.res,days=testDays(R),st=streak(R),today=days.includes(tday(Date.now())),km=kmMe(p),bs=bests(R),jt=jMs(u.joined),dn=doneSet(R);
  const pts=R.filter(r=>okT(r.at)).slice().reverse().map(r=>({l:dmT(r.at),v:+r.band||0,t:TN(r.test)+' · Band '+band1(r.band)}));
  const seen=new Set(),rows=R.map(r=>{const t=TESTS.find(x=>x.id===r.test),latest=!seen.has(r.test);seen.add(r.test);
    const rev=!!(t&&latest&&p.v2&&r.ans&&typeof r.ans==='object'&&Object.keys(r.ans).length);
    return `<div class="rrow"><span class="rsc ${pcCls(Math.round((+r.raw||0)/QN(r.test)*100))}">${band1(r.band)}</span><span class="rtx"><b>${esc(TN(r.test))}</b><small>${okT(r.at)?dmyT(r.at)+' '+hmT(r.at)+' · ':''}${+r.raw||0}/40 to‘g‘ri${+r.mins>0?' · '+Math.round(+r.mins)+' daqiqa':''}</small>${t?`<span class="rlk">${inTahlil(t.id)?`<a href="${testHref(t.id)}">Tahlil olami</a>`:`<a href="test.html#${t.id}">Qayta ishlash</a>${rev?`<a href="test.html#${t.id}/review">Ko‘rib chiqish</a>`:''}`}</span>`:''}</span></div>`}).join('');
  return `<section class="pfh"><span class="pfav">${avHTML(nm,'xl')}</span>
    <div class="pfn"><h1>${esc(nm)}</h1><div class="st-meta">${u.tgu?`<span>${esc(u.tgu)}</span>`:''}${jt?`<span>📅 ${dmyT(jt)} dan beri</span>`:''}</div></div>
    ${km?`<div class="pfx"><b>${km.T}</b><small>km · ${km.place}-o‘rin</small></div>`:''}</section>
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
  ${ppHTML(R)}
  <div class="card pfc"><h3>Band natijalari <small>barcha testlar, vaqt bo‘yicha</small></h3>${pts.length>1?`<div class="cwrap" style="--cc:#E3101F">${lineChart(pts,bandC(pts,'Band natijalari'))}</div>`:`<p class="muted empty">${pts.length?'Yana bitta test ishlasangiz,':'Test ishlaganingiz sari'} natijalaringiz shu yerda chiziq bo‘lib chiqadi.</p>`}</div>
  <div class="card pfc"><h3>Test kunlari <small>oxirgi 12 hafta</small></h3>${heatHTML(days,12)}</div>
  <h2 class="sech">Barcha natijalar</h2>
  ${R.length?`<div class="card rlist">${rows}</div>`:'<div class="card sec"><p class="muted" style="margin:0">Hali natija yo‘q. Birinchi testni ishlang: natijangiz shu yerda chiqadi.</p></div>'}
  ${fxHTML()}
  <button class="btn ghost big pfout" id="pfOut" type="button">Hisobdan chiqish</button>`}
/* Board P14 (18.12.2026, plan 8B.0.3 + 8B.1; look and markup: IELTS design's var/unlocks.css): Profil -> Pasport. Pages Reyslar (flights,
   newest first) · Band (bands, full parts, jumps) · Odatlar (streaks, milestones, the class) · Maslahatlar (only tips whose words are
   written: tipFor; a tip opens in a dialog). Earned stamps in the engine's words; the next one of each series (Unlocks.next) as a faint
   outline saying how to earn it, never a lock. Opening it marks every stamp seen (the Profil dot goes). */
function ppHTML(R){if(typeof Unlocks==='undefined')return '';let A=[],X=[];try{A=Unlocks.all(R,ULX);X=Unlocks.next(R,ULX)}catch(e){return ''}
  const li=(u,off)=>{const w=Unlocks.label(u,ULX,off);if(!w)return '';const sk=u.kind==='b'?` data-sk="${u.skill==='reading'?'r':'l'}"`:'';
    return `<li class="st${off?' is-off':''}" data-k="${u.kind}"${sk}><span class="st-i"><b>${esc(w.b)}</b><small>${esc(w.s)}</small></span><span class="st-t">${esc(w.t)}</span></li>`};
  const tips=A.filter(u=>Unlocks.tipFor(u.id)).map(u=>{const x=Unlocks.tipFor(u.id),sk=['tfng','time'].includes(x.topic)?'reading':'listening',w=Unlocks.label({id:'a:'+sk,kind:'a',skill:sk},ULX);
    return `<li class="st" data-k="a"><button class="st-i" type="button" aria-haspopup="dialog" data-tip="${esc(u.id)}"><b>${esc(w.b)}</b><small>${esc(w.s)}</small></button><span class="st-t">${esc(w.t)}</span></li>`});
  const pg=(nm,ks,newest)=>{const on=A.filter(u=>ks.includes(u.kind)),L=newest?on.slice().reverse():on,off=X.filter(u=>ks.includes(u.kind));
    return `<div class="pp-pg" role="group" aria-label="${nm}"><h3 class="pp-h">${nm} <small>${on.length}</small></h3><ul class="pp-st">${L.map(u=>li(u)).join('')}${off.map(u=>li(u,1)).join('')}</ul></div>`};
  return `<section class="pp" aria-labelledby="ppH"><div class="pp-cv"><img src="${LOGO}" alt="" width="40" height="40" loading="lazy"><h2 id="ppH">Pasport</h2><p class="pp-n"><b>${A.length}</b> muhr</p></div>`
    +pg('Reyslar','t',1)+pg('Band','bpu')+pg('Odatlar','snc')
    +(tips.length?`<div class="pp-pg" role="group" aria-label="Maslahatlar"><h3 class="pp-h">Maslahatlar <small>${tips.length}</small></h3><ul class="pp-st">${tips.join('')}</ul></div>`:'')+'</section>'}
function ppBind(){if(typeof Unlocks==='undefined'||!P)return;try{ppMark(Unlocks.all(P.res,ULX).map(u=>u.id))}catch(e){}
  document.querySelectorAll('.stnav .pp-dot').forEach(e=>e.remove());
  document.querySelectorAll('#view .pp button[data-tip]').forEach(b=>b.onclick=()=>{const x=Unlocks.tipFor(b.dataset.tip);if(x)modal(`<h3>${esc(b.closest('li').querySelector('.st-t').textContent)}</h3><p>${esc(x.text)}</p>`,[{t:'Yopish'}])})}
function bindProf(){bindFx();ppBind();const b=$('#pfOut');if(b)b.onclick=()=>modal('<h3>Hisobdan chiqasizmi?</h3>',[{t:'Yo‘q'},{t:'Ha, chiqish',cls:'red',f:out}])}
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
/* one skill column: the latest result of that skill, which test it was, and how many different tests were done */
function bandOf(u,k){const r=(u.results||[]).filter(x=>String(x.test)[0]===k[0]).sort((a,b)=>b.at-a.at);if(!r.length)return '<i>—</i>';
  const n=new Set(r.map(x=>x.test)).size;return `<b class="ie-bd sm">${(+r[0].band).toFixed(1)}</b><i>T${esc(String(NUM(r[0].test)))} ·${r[0].raw}/${QN(r[0].test)}${n>1?' · '+n+' test':''}</i>`}
function tdraw(q){
  TQ=q;const now=Date.now(),day=864e5,U=TD;
  const kp=[['Jami foydalanuvchi',U.length],['Bugun qo‘shilgan',U.filter(u=>now-u.joined<day).length],['So‘nggi 7 kunda',U.filter(u=>now-u.joined<7*day).length],['Test ishlaganlar',U.filter(u=>(u.results||[]).length).length]];
  const f=q?U.filter(u=>(u.name+' '+u.tgu+' '+u.phone).toLowerCase().includes(q.toLowerCase())):U;
  $('#view').innerHTML=`<div class="ie-wrap ie-tw"><div class="ie-thead"><h1>Foydalanuvchilar</h1><div class="ie-tact"><a class="lp-btn lp-btn-sm lp-btn-line" id="tai" href="#/teacher/ai">🎙️ AI</a><button class="lp-btn lp-btn-sm lp-btn-line" id="csv" type="button">CSV yuklab olish</button><button class="lp-btn lp-btn-sm lp-btn-line" id="tout" type="button">Chiqish</button></div></div>
    <div class="ie-kpis">${kp.map(([l,v])=>`<div class="ie-kpi"><b>${v}</b><small>${l}</small></div>`).join('')}</div>
    <input class="ie-search" id="tq" type="search" placeholder="Ism, @username yoki telefon bo‘yicha qidirish" value="${esc(q)}" aria-label="Qidirish">
    ${f.length?`<div class="ie-table" role="table"><div class="ie-tr ie-trh" role="row"><span>Ism</span><span>Telegram</span><span>Telefon</span><span>Listening</span><span>Reading</span><span>km</span><span>Bu hafta</span><span>Qo‘shilgan</span><span>Oxirgi kirish</span></div>
    ${f.map(u=>`<div class="ie-tr" role="row"><span class="nm"><a class="ie-nmb" href="#/teacher/u/${encodeURIComponent(u.uid)}" title="O‘quvchi sahifasi">${esc(u.name)}${(u.results||[]).length?` <em>${u.results.length}</em>`:''}</a></span><span>${tgLink(u)}</span>
      <span>${telLink(u)}</span><span class="dl" data-l="Listening:">${bandOf(u,'listening')}</span><span class="dl" data-l="Reading:">${bandOf(u,'reading')}</span><span class="km" data-l="Jami km:">${kmc(u,'T')}</span><span class="kw" data-l="Bu hafta km:">${kmc(u,'w')}</span><span class="dl" data-l="Qo‘shilgan:">${dt(u.joined)}</span><span class="dl" data-l="Oxirgi kirish:">${dt(u.seen)}</span></div>`).join('')}</div>`
    :`<div class="ie-empty"><b>${q?'Hech kim topilmadi':'Hali hech kim ro‘yxatdan o‘tmagan'}</b><p>${q?'Boshqa so‘z bilan qidirib ko‘ring.':'Sayt havolasini ulashing: foydalanuvchilar Telegram orqali kirgach, shu yerda paydo bo‘ladi.'}</p></div>`}</div>`;
  const tq=$('#tq');tq.oninput=()=>{const v=tq.value,pos=tq.selectionStart;tdraw(v);const n=$('#tq');n.focus();n.setSelectionRange(pos,pos)};
  $('#tout').onclick=()=>{ss.set('tk',null);location.hash='#/'};
  /* CSV: the latest result of every test (one column per test), how many times each user took a test, km (all time, this week) */
  $('#csv').onclick=()=>{const lb=(u,t)=>{const r=(u.results||[]).filter(x=>x.test===t).sort((a,b)=>b.at-a.at)[0];return r?r.band+' ('+r.raw+'/'+QN(t)+')':''};
    const rows=[['Ism','Telegram','Telefon',...TESTS.map(x=>TN(x.id)),'Testlar soni','km','Bu hafta km','Qo‘shilgan','Oxirgi kirish','Kirishlar'],
      ...TD.map(u=>[u.name,u.tgu,u.phone,...TESTS.map(x=>lb(u,x.id)),(u.results||[]).length,u.km?u.km.T:'',u.km?u.km.w:'',dt(u.joined),dt(u.seen),u.visits])];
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
    return `<div class="ie-rs" data-test="${esc(r.test)}" data-at="${+r.at}"><div class="ie-rs-h"><b class="ie-bd sm">${(+r.band).toFixed(1)}</b><span><b>${esc(TN(r.test))}</b>${tryLab(r)}<i>${r.raw}/${QN(r.test)}${r.mins?' · '+r.mins+' daq.':''} · qabul qilindi ${dt(r.at)}</i></span>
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
/* ===== AI (06.12.2026, his "Yes, connect it" typed in session 5): IELTS Speaking AI (session 8's speaking.html, api-ielts v5 iai.ts).
   The Gemini key is sent once as "aikey" (isetai); the server tests it with Google before it saves it and never sends it back: the page
   only knows "set / not set". On/off, the 4 daily limits per student, and the newest 300 checks from iail (name, part, band, time;
   the same mock id = one full mock). ===== */
const AIP={s1:'Part 1',s2:'Part 2',s3:'Part 3'},AIL=[['s1','Part 1'],['s2','Part 2'],['s3','Part 3'],['sfull','To‘liq mock']];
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
