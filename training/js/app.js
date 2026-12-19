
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
/* var/metrics.js (IELTS work's, 17.12.2026; training-log plan section 3 = Training P2): the numbers of the training log, in both pages.
   Pure functions, no page: every input comes in (the student's results p.res and the page's helpers), nothing is stored.
   o = {qn:id=>questions, psz:id=>[part sizes], sk:id=>'listening'|'reading', now:ms, goal:{listening,reading} (default 7.0),
        wk: tests per week (default 3), pb: newPB()'s list for coach()}; left out, qn/psz/sk are the page's QN/pszOf/skOf.
   - exam(r,res): 40 questions, not in EXT (= test.html's EXT, checked by metrics_test), and the student's FIRST attempt of that test.
     Repeats and practice sets show in the log but never feed the estimate, the records or the PBs.
   - compute(res,o) → {listening, reading, week:{done,goal,start}, streak:{best}, maxWeek, last}; per skill: n (exam attempts),
     est = the median band of the last 3 (null under 3), trend {prev,d} against the 3 before (6+), status ok|yaqin|ish|kam (STATUS),
     best {band,test,at}, segs[i] {pct,test,at} (the part's highest % = right ÷ part size, the first attempt to reach it),
     fastest {secs,test,at} (the quickest test that scored at or above est).
   - Weeks start on Monday 00:00 Tashkent (UTC+5). streak.best = the longest run of days with a test; maxWeek = most tests in one week.
   - newPB(r,res,o): what r beats among every earlier exam attempt (band, then parts); a repeat or a first-ever attempt: [].
   - coach(m,o) → {k,text}: one sentence from COACH, by rules (no AI), in this order: start, pb, idle (4+ days), week (goal reached),
     more (no estimate yet), weak (a part under 60 % in the last 3), up (estimate rose), ongoal; else the weakest part.
     COACH's wording is for him to approve (plan 3.6) and IELTS design's to change. A sentence that is a placeholder ("yozadi:" or
     "[A'", or empty) is never said: coach() gives text '' and the page shows no coach line (17.12, no placeholder on a student's screen). */
const Metrics=(()=>{
  const EXT=['lp1','lp2','lp3','lp4','lp5','lp6','lp7','lp8','lp9','lp10','rp1','rp2','rp3','rp4','rp5','rp7','rp8','rp9','rp14'];
  const TZO=5*36e5,DAY=864e5,SKS=['listening','reading'],NAME={listening:'Listening',reading:'Reading'};
  const STATUS={ok:'Maqsadda',yaqin:'Yaqin',ish:'Ishlash kerak',kam:'Ma’lumot kam'};
  const COACH={
    start:'Birinchi testdan boshlang: 40 savol, imtihondagi vaqt.',
    pb:'Yangi rekord! {what}.',
    idle:'{n} kundan beri test yo‘q. Bugun bitta qisqa test yetadi.',
    week:'Haftalik maqsad bajarildi: {n} ta test. Zo‘r!',
    more:'Yana {n} ta test — va taxminiy darajangiz chiqadi.',
    weak:'Bu hafta {seg} ustida ishlang: oxirgi 3 urinishda o‘rtacha {v}%.',
    up:'{skill} ko‘tarilmoqda: +{d} oldingi 3 testga nisbatan.',
    ongoal:'{skill} maqsadda: taxminiy {est}. Shu sur’atni saqlang.'};
  const draft=t=>typeof t!=='string'||!t.trim()||/yozadi:|\[A['’‘]/.test(t);
  const fill=(k,v)=>({k,text:draft(COACH[k])?'':COACH[k].replace(/\{(\w+)\}/g,(_,x)=>v[x])});
  /* 18.12.2026: the page's QN/pszOf/skOf are top-level const (not window properties): read them by name */
  const opt=o=>{o=o||{};const g=typeof window!=='undefined'?window:globalThis;
    return {qn:o.qn||(typeof QN==='function'?QN:g.QN),psz:o.psz||(typeof pszOf==='function'?pszOf:g.pszOf),sk:o.sk||(typeof skOf==='function'?skOf:g.skOf),now:o.now==null?Date.now():o.now,
      goal:Object.assign({listening:7,reading:7},o.goal||{}),wk:+o.wk||3,pb:o.pb||[]}};
  const dnum=ms=>Math.floor((ms+TZO)/DAY);                              /* the Tashkent day number */
  const weekStart=ms=>{const d=dnum(ms);return (d-((d+3)%7))*DAY-TZO};  /* day 0 (1.1.1970) was a Thursday: (d+3)%7 = days since Monday */
  const median=a=>{const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
  const r1=x=>Math.round(x*10)/10;
  const segName=(k,i)=>NAME[k]+' '+(i+1)+(k==='reading'?'-passage':'-qism');
  /* the first attempt of each test: test id → at */
  const firsts=res=>{const f={};for(const r of res||[])if(r&&r.test&&(f[r.test]==null||+r.at<f[r.test]))f[r.test]=+r.at;return f};
  const examF=(r,f,O)=>!!r&&O.qn(r.test)===40&&!EXT.includes(r.test)&&f[r.test]===+r.at;
  function exam(r,res,o){const O=opt(o);return examF(r,firsts(res),O)}
  const pctOf=(r,i,O)=>{const P=O.psz(r.test)||[];return Array.isArray(r.parts)&&r.parts.length===P.length&&P[i]?r.parts[i]/P[i]*100:null};
  const secsOf=r=>+r.secs||(+r.mins||0)*60;
  function skill(E,k,O){
    const n=E.length,last=E.slice(-3),est=n>=3?median(last.map(r=>+r.band)):null;
    const trend=n>=6?(()=>{const prev=median(E.slice(-6,-3).map(r=>+r.band));return {prev,d:r1(est-prev)}})():null;
    const goal=+O.goal[k];const status=est==null?'kam':est>=goal?'ok':goal-est<=.5?'yaqin':'ish';
    let best=null,fastest=null;const segs=[];
    for(const r of E){
      if(!best||+r.band>best.band)best={band:+r.band,test:r.test,at:+r.at};
      const P=O.psz(r.test)||[];for(let i=0;i<P.length;i++){const p=pctOf(r,i,O);if(p==null)continue;const v=Math.round(p);
        if(!segs[i]||v>segs[i].pct)segs[i]={pct:v,test:r.test,at:+r.at}}
      const s=secsOf(r);if(est!=null&&+r.band>=est&&s>0&&(!fastest||s<fastest.secs))fastest={secs:s,test:r.test,at:+r.at};
    }
    /* the last 3 attempts' average per part (right ÷ asked), for the coach */
    const avg=[];const P0=last.length?O.psz(last[0].test)||[]:[];
    for(let i=0;i<P0.length;i++){let a=0,b=0;for(const r of last){const P=O.psz(r.test)||[];if(Array.isArray(r.parts)&&r.parts.length===P.length){a+=+r.parts[i]||0;b+=P[i]}}if(b)avg[i]=a/b*100}
    return {n,est,trend,status,best,segs,fastest,avg}}
  function compute(res,o){const O=opt(o);res=(res||[]).filter(r=>r&&r.test&&isFinite(+r.at));
    const f=firsts(res),byAt=res.slice().sort((a,b)=>a.at-b.at),out={};
    for(const k of SKS)out[k]=skill(byAt.filter(r=>O.sk(r.test)===k&&examF(r,f,O)),k,O);
    const ws=weekStart(O.now);out.week={done:res.filter(r=>+r.at>=ws&&+r.at<ws+7*DAY).length,goal:O.wk,start:ws};
    const days=[...new Set(res.map(r=>dnum(+r.at)))].sort((a,b)=>a-b);let best=0,run=0;
    days.forEach((d,i)=>{run=i&&d===days[i-1]+1?run+1:1;if(run>best)best=run});out.streak={best};
    const W={};for(const r of res){const w=weekStart(+r.at);W[w]=(W[w]||0)+1}out.maxWeek=Math.max(0,...Object.values(W));
    out.last=byAt.length?+byAt[byAt.length-1].at:null;return out}
  function newPB(r,res,o){const O=opt(o);if(!r||!r.test)return [];
    const all=(res||[]).filter(x=>x&&x.test&&x!==r),f=firsts([...all,r]);if(!examF(r,f,O))return [];
    const k=O.sk(r.test),E=all.filter(x=>+x.at<+r.at&&O.sk(x.test)===k&&examF(x,f,O));if(!E.length)return [];
    const out=[],bb=Math.max(...E.map(x=>+x.band));if(+r.band>bb)out.push({kind:'band',skill:k,v:+r.band});
    const P=O.psz(r.test)||[];
    for(let i=0;i<P.length;i++){const p=pctOf(r,i,O);if(p==null)continue;const v=Math.round(p);
      const was=E.map(x=>pctOf(x,i,O)).filter(x=>x!=null).map(Math.round);if(was.length&&v>Math.max(...was))out.push({kind:'seg',skill:k,i,v})}
    return out}
  function coach(m,o){const O=opt(o);
    if(!m||m.last==null)return fill('start',{});
    if(O.pb.length){const p=O.pb[0];return fill('pb',{what:p.kind==='seg'?segName(p.skill,p.i)+': '+p.v+'%':NAME[p.skill]+' band '+(+p.v).toFixed(1)})}
    const idle=Math.floor((O.now-m.last)/DAY);if(idle>=4)return fill('idle',{n:idle});
    const goal=o&&o.wk?+o.wk:m.week?m.week.goal:3;if(m.week&&m.week.done>=goal)return fill('week',{n:m.week.done});
    if(SKS.every(k=>m[k].est==null))return fill('more',{n:3-Math.max(...SKS.map(k=>m[k].n))});
    let w=null;for(const k of SKS)(m[k].avg||[]).forEach((v,i)=>{if(v!=null&&(!w||v<w.v))w={k,i,v}});
    const weak=()=>fill('weak',{seg:segName(w.k,w.i),v:Math.round(w.v)});
    if(w&&w.v<60)return weak();
    const up=SKS.find(k=>m[k].trend&&m[k].trend.d>0);if(up)return fill('up',{skill:NAME[up],d:m[up].trend.d.toFixed(1)});
    const on=SKS.find(k=>m[k].status==='ok');if(on)return fill('ongoal',{skill:NAME[on],est:m[on].est.toFixed(1)});
    return w?weak():fill('more',{n:3-Math.max(...SKS.map(k=>m[k].n))})}
  return {EXT,STATUS,COACH,exam,median,compute,newPB,coach,weekStart};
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
  show('#landing');stkFx();shotZoom();
}
const ui={flow:0,poll:0};
addEventListener('hashchange',route);

/* ---------- Telegram sign-in ---------- */
const STAT={wait:'Telegram’da botni oching va <b>START</b> tugmasini bosing.',contact:'Botda <b>«📱 Raqamni yuborish»</b> tugmasini bosing, so‘ng shu sahifaga qayting.',expired:'Vaqt tugadi. Qaytadan boshlang.'};
function login(){
  show('#app');$('#appSub').textContent='IELTS platformasi';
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
/* Training P1 (18.12.2026, plan 2): on /training/ the student area is dark unless the student chose light (the moon stays the toggle) */
const darkPref=()=>{const v=store(ST+'dark');return v!=='0'};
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
  return `<nav class="stnav${T.length===3?' three':''}" aria-label="Bo‘limlar">${T.map(([k,l,ic])=>`<a href="#/me${k==='home'?'':'/'+k}" class="${k===tab?'on':''}"${k===tab?' aria-current="page"':''}>${ic}<span>${l}</span></a>`).join('')}</nav>`}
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
/* Training P3 + P4 (18.12.2026, training-log plan 3, 5.2, 5.3; look and markup: IELTS design's var/look.css). Every number is Metrics'
   (var/metrics.js) over p.res. The goals live on this device: ST+'tgoal:'+uid = {listening,reading} (5.5-8.5, default 7.0; SITE &
   SERVER's name, as /next/'s goal: holds one band), ST+'wk:'+uid = tests a week (2|3|5, default 3), ST+'onb:'+uid = the goal sheet was
   shown. The last band number shown on this tab (sessionStorage tbsv:<uid>) is where the next one counts from. */
const GB=[5.5,6,6.5,7,7.5,8,8.5],WKS=[2,3,5];
const trK=k=>ST+k+':'+(S&&S.uid);
function trGoal(){let g=null;try{g=JSON.parse(store(trK('tgoal'))||'null')}catch(e){}const o={listening:7,reading:7};
  if(g&&typeof g==='object')for(const k in o)if(GB.includes(+g[k]))o[k]=+g[k];return o}
const trWk=()=>{const v=+store(trK('wk'));return WKS.includes(v)?v:3};
const trO=()=>({goal:trGoal(),wk:trWk()});
const trM=p=>Metrics.compute(p.res,trO());
const tsk=k=>k==='reading'?'r':'l';
/* the records the student set, newest first: each exam attempt's newPB (band first, then its parts) */
function trPBs(res,o){const out=[];for(const r of res){for(const x of Metrics.newPB(r,res,o))out.push({x,r})}
  return out.sort((a,b)=>+b.r.at-+a.r.at)}
const pbName=x=>x.kind==='band'?SK[x.skill]+' band':SK[x.skill]+' '+(x.i+1)+(x.skill==='reading'?'-passage':'-qism');
const pbVal=x=>x.kind==='band'?band1(x.v):x.v+'%';
function tbsHTML(k,s){const W=Metrics.STATUS[s.status],nm=SK[k],href=`#/me/tahlil/${k}`;
  if(s.est==null)return `<a class="tbs is-few" href="${href}" data-sk="${k}" data-st="kam" aria-label="${nm}, taxminiy daraja hali yo‘q, 3 tadan ${s.n} ta test"><span class="tbs-k">${nm}</span>`
    +`<span class="rg sm" role="img" aria-label="3 tadan ${s.n} ta test">${ring(s.n,3,'var(--t-'+tsk(k)+')')}<b>${s.n}<i>/3</i></b></span><span class="tbs-why">3 ta testdan keyin taxminiy daraja chiqadi</span><span class="chip" data-st="kam">${W}</span></a>`;
  const d=s.trend&&s.trend.d?s.trend.d:0,tr=d?`<span class="tbs-tr" data-d="${d>0?'up':'dn'}" aria-hidden="true">${Math.abs(d).toFixed(1)}</span>`:'';
  return `<a class="tbs" href="${href}" data-sk="${k}" data-st="${s.status}" aria-label="${nm}, taxminiy daraja ${band1(s.est)}, ${W}${d?', oldingi 3 testdan '+(d>0?'+':'−')+Math.abs(d).toFixed(1):''}"><span class="tbs-k">${nm}</span>`
    +`<span class="tbs-n"><b class="tbs-v" aria-hidden="true" data-v="${s.est}">${band1(s.est)}</b>${tr}</span><span class="chip" data-st="${s.status}">${W}</span></a>`}
function heroHTML(p){
  const u=p.user||{},res=p.res,dn=doneSet(res).size,N=TESTS.length,km=kmMe(p),st=streak(res),o=trO(),m=Metrics.compute(res,o);
  const h=new Date().getHours(),hi=h<11?'Xayrli tong':h<17?'Salom':'Xayrli kech';
  /* the coach names a record only when the newest attempt (in the last 24 h) set it */
  const last=res.slice().sort((a,b)=>+b.at-+a.at)[0],pb=last&&Date.now()-+last.at<864e5?Metrics.newPB(last,res,o):[];
  const co=Metrics.coach(m,Object.assign({},o,{pb})).text,wk=m.week,run=running(),nx=nextTest(res);
  const P3=trPBs(res,o).slice(0,3);
  return `<section class="sth tlog">
    <div class="sth-top"><a class="sthav" href="#/me/profil" aria-label="Profil">${avHTML(u.name||S.name,'md')}</a><div><small>${hi},</small><h1>${esc(firstName(p))}</h1>
      <div class="st-meta">${u.tgu?`<span>${esc(u.tgu)}</span>`:''}<a class="stkc ${st.cur?'on':''}" href="#/me/profil">🔥 ${st.cur} kun</a></div></div></div>
    <div class="tbs-row">${tbsHTML('listening',m.listening)}${tbsHTML('reading',m.reading)}</div>
    <p class="tbs-note">Taxminiy · rasmiy IELTS emas</p>
    <p class="tr-coach">${esc(co)}</p>
    <div class="tr-week"><span class="rg" role="img" aria-label="Bu hafta ${wk.done} / ${wk.goal} test">${ring(wk.done,wk.goal,wk.done>=wk.goal?'var(--t-good)':'var(--t-l)')}<b>${wk.done}<i>/${wk.goal}</i></b><small>bu hafta</small></span>
      <span class="tr-stk"><b>${st.cur}</b><small>kun ketma-ket</small></span><a class="btn red tr-next" href="${testHref(nx.x.id)}">${run?'Davom ettirish':'Keyingi test'}</a></div>
    ${P3.length?`<ul class="tr-pbs" aria-label="Oxirgi rekordlar">${P3.map(({x,r})=>`<li class="pb" data-sk="${x.skill}"><b>${pbName(x)}</b><span>${pbVal(x)}</span><small>${dmT(r.at)}</small></li>`).join('')}</ul>`:''}
    <div class="sth-stats">
      ${km?`<a href="#/me/liga"><b>${km.place}<i>-o‘rin</i></b><span>${km.n} kishi ichida</span></a>`:'<div><b>–</b><span>reyting</span></div>'}
      <div><b>${km?km.T:'–'}</b><span>km jami</span></div>
      <div><b>${dn}<i>/${N}</i></b><span>test ishlandi</span></div></div>
  </section>`}
/* the big numbers count from the last value shown on this tab (700 ms); at once when reduced, hidden or first shown */
function tbsCount(){const key='tbsv:'+(S&&S.uid);let was={};try{was=JSON.parse(ss.get(key)||'{}')||{}}catch(e){}
  const now={},rm=matchMedia('(prefers-reduced-motion: reduce)').matches||document.hidden;
  document.querySelectorAll('#view .tbs-v').forEach(b=>{const k=b.closest('.tbs').dataset.sk,to=+b.dataset.v,from=+was[k];now[k]=to;
    if(rm||!isFinite(from)||!(k in was)||from===to)return;const t0=performance.now();b.textContent=band1(from);
    const f=t=>{if(!b.isConnected)return;const x=Math.min(1,(t-t0)/700),e=1-Math.pow(1-x,3);b.textContent=(from+(to-from)*e).toFixed(1);if(x<1)requestAnimationFrame(f);else b.textContent=band1(to)};requestAnimationFrame(f)});
  ss.set(key,JSON.stringify(Object.assign(was,now)))}
/* a radio group of chips (the goal sheet and Profil): a tap or the arrow keys move the choice; the chosen one is the one in the tab order */
const optsHTML=(vals,cur,lab,fmt)=>`<div class="opts" role="radiogroup" aria-labelledby="${lab}">${vals.map(v=>`<button class="opt" type="button" role="radio" aria-checked="${v===cur}" tabindex="${v===cur?0:-1}" data-v="${v}">${fmt?fmt(v):v}</button>`).join('')}</div>`;
function optsBind(g,on){const B=[...g.querySelectorAll('.opt')],pick=(b,f)=>{B.forEach(x=>{const y=x===b;x.setAttribute('aria-checked',y);x.tabIndex=y?0:-1});if(f)b.focus();if(on)on(+b.dataset.v)};
  B.forEach((b,i)=>{b.onclick=()=>pick(b,1);b.onkeydown=e=>{const d=e.key==='ArrowRight'||e.key==='ArrowDown'?1:e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:0;if(!d)return;e.preventDefault();pick(B[(i+d+B.length)%B.length],1)}})}
const optsVal=g=>+(g.querySelector('.opt[aria-checked=true]')||{dataset:{}}).dataset.v;
/* Training P4: the goal sheet, once per device, to a signed-in student who has set no goals yet. "Keyinroq" (or Esc) closes it and
   saves nothing more; step 1 saves the band for both skills, step 2 the tests a week. The focus stays in the sheet and goes back after. */
function onbOpen(){if(!S||store(trK('onb'))||store(trK('tgoal'))||store(trK('wk'))||document.querySelector('.onb'))return;
  store(trK('onb'),'1');const back=document.activeElement;
  const step=n=>`<div class="onb-c"><p class="onb-k">${n} / 2</p><h2 id="onbH">${n===1?'Maqsadingiz qaysi band?':'Haftasiga nechta test?'}</h2>${n===1?optsHTML(GB,trGoal().listening,'onbH',band1):optsHTML(WKS,trWk(),'onbH')}
    <div class="onb-go"><button class="btn red" type="button">${n===1?'Keyingisi':'Saqlash'}</button><button class="btn line" type="button">Keyinroq</button></div></div>`;
  const d=document.createElement('div');d.className='onb';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','onbH');document.body.appendChild(d);
  const close=redraw=>{d.remove();document.removeEventListener('keydown',kd,true);if(redraw&&P){ui.meHtml=null;drawMe()}else if(back&&back.isConnected)back.focus()};
  const kd=e=>{if(e.key==='Escape'){e.preventDefault();close()}else if(e.key==='Tab'){const F=[...d.querySelectorAll('button:not([tabindex="-1"])')],i=F.indexOf(document.activeElement);
    if(e.shiftKey&&i<=0){e.preventDefault();F[F.length-1].focus()}else if(!e.shiftKey&&i===F.length-1){e.preventDefault();F[0].focus()}}};
  document.addEventListener('keydown',kd,true);
  const show=n=>{d.innerHTML=step(n);const g=d.querySelector('.opts');optsBind(g);const [go,later]=d.querySelectorAll('.onb-go>button');
    later.onclick=()=>close(n===2);
    go.onclick=()=>{if(n===1){const v=optsVal(g);store(trK('tgoal'),JSON.stringify({listening:v,reading:v}));show(2)}else{store(trK('wk'),String(optsVal(g)));close(true)}};
    g.querySelector('.opt[aria-checked=true]').focus()};
  show(1)}
/* "Keyingi qadam": the same next-test rule as before (an unfinished test, else a new one of the skill with less progress, else the weakest) */
function nextHTML(p){const n=nextTest(p.res),x=n.x,km=kmMe(p),last=p.res[0];
  const lastL=last?`<p class="dn-last"><span aria-hidden="true">✓</span> Oxirgi: <b>${esc(TN(last.test))}</b> · ${band1(last.band)} · ${+last.raw||0}/${QN(last.test)} · ${agoUz(last.at)}</p>`:'';
  return `<section class="card dnext" aria-label="Keyingi qadam">
    <div class="dn-h"><span class="dn-k">Keyingi qadam</span><span class="dn-sec">${SK[x.k]}</span></div>
    <a class="dn-main" href="${testHref(x.id)}">
      <span class="dn-cov" style="--c1:#141B2D;--c2:${SKC[x.k]}" aria-hidden="true"><span>${SK[x.k]}</span></span>
      <span class="dn-tx"><b>${esc(TN(x.id))}</b><small>${esc(n.why)}</small>
        <span class="dn-meta"><em>${QN(x.id)} savol</em><em>${x.k==='listening'?'~':''}${x.min} daqiqa</em>${km?`<em>${doneSet(p.res).has(x.id)?'qayta ishlash km bermaydi':'40 km gacha'}</em>`:''}</span></span>
      <span class="dn-go">${esc(n.go)}<i aria-hidden="true">→</i></span></a>
    ${lastL}</section>`}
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

/* the list view ("Ro‘yxat"): every test, by skill */
function listHTML(p){const done=doneSet(p.res);
  return `<div class="vtogrow"><h2 class="sech">Barcha testlar</h2></div>`+['listening','reading'].map(k=>{const g=TESTS.filter(x=>x.k===k),d=g.filter(x=>done.has(x.id)).length;
    /* V2 (I2-01): by mode — the 40-question exam-format mocks first, then the longer sets as extra practice */
    const ex=g.filter(x=>QN(x.id)===40),px=g.filter(x=>QN(x.id)!==40);
    return `<section class="ie-skill"><div class="ie-sh"><h2 class="ie-h2">${SK[k]}</h2><span>${d} / ${g.length} ishlangan</span></div><h3 class="ie-mode">Imtihon formati · 40 savol · vaqt bilan</h3><div class="ie-lib">${ex.map(x=>tileHTML(x,p.res)).join('')}</div>${px.length?`<h3 class="ie-mode">Qo‘shimcha mashq · ${Math.min(...px.map(x=>QN(x.id)))}–${Math.max(...px.map(x=>QN(x.id)))} savol · band rasmiy jadvalga to‘g‘ri kelmaydi</h3><div class="ie-lib">${px.map(x=>tileHTML(x,p.res)).join('')}</div>`:''}</section>`}).join('')}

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
function homeBind(){ringAnim();fitCov();tbsCount();onbOpen();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitCov);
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
/* Training P5 (18.12.2026, training-log plan 4.4-4.6, 5.4; look and markup: IELTS design's var/look.css): Tahlil -> "Mashg‘ulot jurnali".
   1 trend (filter chips; per skill the old numbers, the band chart with the goal as a dashed line and the same numbers as a table for
   screen readers, the old parts and weakest part, the next test), 2 segments (the last exam attempt's part as the bar, the record as the tick, "PB" where that attempt
   set it), 3 records, 4 heat map (then the old week card), 5 the log (20 a page). Everything the
   old Tahlil showed stays (xatoCard, Ko‘nikmalarim, the numbers, the parts, the next test). Numbers: Metrics (var/metrics.js). */
const tcc=k=>`var(--t-${k==='reading'?'r':'l'})`;
const mmss=r=>{const s=Math.round(+r.secs||(+r.mins||0)*60);return s>0?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):''};
function tjSkill(k,p,goal){const R=skRes(p,k),L=TESTS.filter(x=>x.k===k),done=L.filter(x=>R.some(r=>r.test===x.id)).length,nx=tlNext(k,p.res);
  const wrap=h=>`<div class="tj-sk" id="tl-${k}" data-sk="${k}">${h}<a class="tl-ai tl-next" href="${testHref(nx.x.id)}">${nx.go}: ${esc(TN(nx.x.id))} <span aria-hidden="true">→</span></a></div>`;
  const head=tlHead(k,`${R.length} ta natija · ${done} / ${L.length} test ishlangan`);
  if(!R.length)return wrap(head+`<p class="muted tl-empty">Hali ${SK[k]} natijasi yo‘q.</p>`);
  const B=R.map(r=>+r.band||0),l=R[R.length-1],Q=R.map(r=>+r.raw*40/QN(r.test)).filter(v=>v>=0),M=R.map(r=>+r.mins).filter(v=>v>0);
  let h=head+`<div class="tls-n"><div><b>${band1(l.band)}</b><span>oxirgi</span></div><div><b>${band1(Math.max(...B))}</b><span>eng yaxshi</span></div><div><b>${avgN(B).toFixed(1)}</b><span>o‘rtacha</span></div></div>`;
  const meta=[Q.length?`✓ O‘rtacha <b>${n1(avgN(Q))} / 40</b> to‘g‘ri javob`:'',M.length?`⏱ o‘rtacha <b>${Math.round(avgN(M))} daqiqa</b>`:''].filter(Boolean);
  if(meta.length)h+=`<p class="tl-meta">${meta.join(' · ')}</p>`;
  const RT=R.filter(r=>okT(r.at)),pts=RT.map(r=>({l:dmT(r.at),v:+r.band||0,t:'Band '+band1(r.band)+' · '+(+r.raw||0)+'/'+QN(r.test)}));
  if(pts.length>1){const c=bandC(pts,SK[k]+' natijalari');c.bands=[[goal,'maqsad']];
    h+=`<div class="cwrap" style="--cc:${tcc(k)}">${lineChart(pts,c)}</div><table class="sr-only"><caption>${SK[k]} natijalari</caption><thead><tr><th>Sana</th><th>Test</th><th>Band</th><th>To‘g‘ri javob</th></tr></thead><tbody>`
      +RT.map(r=>`<tr><td>${dmyT(r.at)}</td><td>${esc(TN(r.test))}</td><td>${band1(r.band)}</td><td>${+r.raw||0}/${QN(r.test)}</td></tr>`).join('')+'</tbody></table>'}
  return wrap(h+partsHTML(k,partAvg(k,R),p.v2))}
function tjSegs(k,p,o){const res=p.res,E=res.filter(r=>skOf(r.test)===k&&Metrics.exam(r,res,o)).sort((a,b)=>+a.at-+b.at),m=Metrics.compute(res,o)[k],last=E[E.length-1];
  let h=`<h2 class="sech">${SK[k]}</h2>`;
  if(!last)return h+`<p class="muted tl-empty">Hali ${SK[k]} natijasi yo‘q.</p>`;
  const Z=pszOf(last.test),nw=new Set(Metrics.newPB(last,res,o).filter(x=>x.kind==='seg').map(x=>x.i));
  h+=Z.map((z,i)=>{const v=Array.isArray(last.parts)?Math.round((+last.parts[i]||0)/z*100):0,pb=m.segs[i]?m.segs[i].pct:v;
    return `<div class="sg" data-sk="${k}" style="--v:${v};--pb:${pb}"><span class="sg-n">${i+1}-${k==='reading'?'passage':'qism'}</span><span class="sg-b" role="img" aria-label="Oxirgi ${v}%, rekord ${pb}%"><i></i></span><b class="sg-pb">${pb}%</b>${nw.has(i)?'<span class="sg-new">PB</span>':''}</div>`}).join('');
  return h}
function tjRec(p,o){const m=Metrics.compute(p.res,o),L=[];
  for(const k of ['listening','reading']){const b=m[k].best;if(b)L.push([`Eng yaxshi band · ${SK[k]}`,band1(b.band),`${dmT(b.at)} · ${NM(b.test)}`])}
  for(const k of ['listening','reading']){const f=m[k].fastest;if(f)L.push([`Eng tez test · ${SK[k]}`,mmss(f),`${dmT(f.at)} · ${NM(f.test)}`])}
  if(p.res.length){L.push(['Eng uzun seriya',m.streak.best+' kun','']);L.push(['Bir haftada eng ko‘p test',String(m.maxWeek),''])}
  return L.length?`<ul class="trec">${L.map(([a,b,c])=>`<li><span>${a}</span><b>${b}</b>${c?`<small>${esc(c)}</small>`:''}</li>`).join('')}</ul>`:'<p class="muted tl-empty">Hali natija yo‘q.</p>'}
/* the log, newest first: the newest attempt of each test opens it (its review, or Tahlil olami); an older attempt is a plain row */
function tjLog(p,o,n){const res=p.res.slice().sort((a,b)=>+b.at-+a.at),f={},seen=new Set();for(const r of res)if(f[r.test]==null||+r.at<f[r.test])f[r.test]=+r.at;
  const li=r=>{const top=!seen.has(r.test);seen.add(r.test);const px=QN(r.test)!==40||Metrics.EXT.includes(r.test),re=+r.at!==f[r.test],pb=!px&&!re&&Metrics.newPB(r,p.res,o).length>0;
    const rev=top&&!!(p.v2&&r.ans&&typeof r.ans==='object'&&Object.keys(r.ans).length);
    const c=`${pb?'<em data-c="pb">PB</em>':''}${re?'<em data-c="re">Takror</em>':''}${px?'<em data-c="px">Mashq</em>':''}`;
    const inner=`<time datetime="${okT(r.at)?new Date(+r.at).toISOString():''}">${dmT(r.at)}</time><span class="tlg-t">${esc(TN(r.test))}</span><span class="tlg-r">${+r.raw||0}/${QN(r.test)}</span><b class="tlg-b">${band1(r.band)}</b><span class="tlg-m">${mmss(r)}</span><span class="tlg-c">${c}</span>`;
    return `<li>${top?`<a href="${inTahlil(r.test)?testHref(r.test):testHref(r.test,rev?'review':undefined)}">${inner}</a>`:`<div class="tlg-a">${inner}</div>`}</li>`};
  const all=res.map(li);
  return res.length?`<ol class="tlg">${all.slice(0,n).join('')}</ol>${res.length>n?'<button class="btn line tlg-more" type="button">Yana ko‘rsatish</button>':''}`:'<p class="muted tl-empty">Hali natija yo‘q.</p>'}
function tahlilHTML(p){const o=trO();ui.tlgN=20;
  return `<h1 class="pgh">Mashg‘ulot jurnali</h1><p class="muted lgsub">Barcha raqamlar faqat sizning natijalaringizdan hisoblanadi.</p>${xatoCard(p)}${skillsHTML(p)}
  <section class="card tj" aria-label="Band natijalari"><div class="fchips" role="tablist" aria-label="Ko‘nikmalar">${[['all','Hammasi'],['listening','Listening'],['reading','Reading']].map(([f,t],i)=>`<button type="button" role="tab" data-f="${f}" aria-selected="${!i}">${t}</button>`).join('')}</div>
    ${tjSkill('listening',p,o.goal.listening)}${tjSkill('reading',p,o.goal.reading)}</section>
  <section class="card tj" aria-label="Qismlar">${tjSegs('listening',p,o)}${tjSegs('reading',p,o)}</section>
  <section class="card tj" aria-label="Rekordlar">${tjRec(p,o)}</section>
  <section class="card tj" aria-label="Test kunlari">${heatHTML(testDays(p.res),16)}</section>
  ${weekHTML(p)}
  <section class="card tj tj-log" aria-label="Natijalarim">${tjLog(p,o,ui.tlgN)}</section>`}
function tjFilter(f){document.querySelectorAll('#view .fchips button').forEach(b=>b.setAttribute('aria-selected',b.dataset.f===f));
  document.querySelectorAll('#view .tj-sk').forEach(x=>x.hidden=f!=='all'&&x.dataset.sk!==f)}
function tjMore(){const b=$('#view .tlg-more');if(!b)return;b.onclick=()=>{const n=ui.tlgN;ui.tlgN+=20;const s=$('#view .tj-log');s.innerHTML=tjLog(P,trO(),ui.tlgN);
  const r=s.querySelectorAll('.tlg>li')[n];if(r){const a=r.querySelector('a');if(a)a.focus({preventScroll:true})}tjMore()}}
function tlGo(k){const el=$('#tl-'+k);if(el)setTimeout(()=>el.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),60)}
/* #/me/tahlil/<skill> opens with that skill's chip chosen */
function bindTahlil(){ringAnim();document.querySelectorAll('#view .fchips button').forEach(b=>b.onclick=()=>tjFilter(b.dataset.f));
  if(SK[ui.sub]){tjFilter(ui.sub);tlGo(ui.sub)}tjMore()}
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
  ${trSetHTML()}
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
  <button class="btn ghost big pfout" id="pfOut" type="button">Hisobdan chiqish</button>`}
/* Training P4 (18.12.2026, plan 5.6): the goals, saved at once (the same keys as the goal sheet; a choice here also ends the sheet) */
function trSetHTML(){const g=trGoal();return `<section class="card pfc tr-set" aria-labelledby="trsH"><h2 class="sech" id="trsH">Maqsad</h2>
  <div class="set-r"><span id="gL">Listening</span>${optsHTML(GB,g.listening,'gL',band1)}</div>
  <div class="set-r"><span id="gR">Reading</span>${optsHTML(GB,g.reading,'gR',band1)}</div>
  <div class="set-r"><span id="gW">Haftalik maqsad</span>${optsHTML(WKS,trWk(),'gW')}</div></section>`}
function trSetBind(){const s=document.querySelector('#view .tr-set');if(!s)return;const [gl,gr,gw]=s.querySelectorAll('.opts');
  const sv=()=>{store(trK('tgoal'),JSON.stringify({listening:optsVal(gl),reading:optsVal(gr)}));store(trK('onb'),'1')};
  optsBind(gl,sv);optsBind(gr,sv);optsBind(gw,v=>{store(trK('wk'),String(v));store(trK('onb'),'1')})}
function bindProf(){bindFx();trSetBind();const b=$('#pfOut');if(b)b.onclick=()=>modal('<h3>Hisobdan chiqasizmi?</h3>',[{t:'Yo‘q'},{t:'Ha, chiqish',cls:'red',f:out}])}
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
