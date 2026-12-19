
const CLOUD_URL = "https://tuffyskazbkbezsghgtk.supabase.co/functions/v1/api-ielts";
const LOGO=new URL('img/logo.png',document.baseURI).href;
const ST='edunest_ielts:';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
/* shared with the app (build.py fills these in): reading the test files (shared/crypt.js), scoring (shared/score.js), the highlighter (hl.js) */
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
/* var/story.js (IELTS work's; /wrapped/ plan 3.1, P2 13.12.2026): the story player, one engine for the result story, the monthly recap
   and the landing sample. In both pages, after the shared helpers.
   Story.open({screens:[{bg, html, light, sound, onShow(section, i)}], label, opener, onClose, feel}) shows the screens side by side in a modal
   dialog (the track scrolls with CSS scroll-snap: story.css, IELTS design's); Story.close(); Story.go(i), next(), prev(), now().
   - Moves: a tap on the left third of the frame goes back, anywhere else on it goes on; never a tap on a, button, input, label or
     .story-scroll (a screen's own vertical scroll, e.g. the receipt). A swipe is the track's own scroll; ←/→ keys; Esc and × close.
     No auto-advance: the student sets the pace. Next on the last screen and back on the first do nothing.
   - The first time a screen is current it gets is-in (its [data-in] children have --i for the 70 ms stagger) and its [data-count]
     numbers count up from 0 to their final value in 800 ms, ease-out ("6.5", "28", "32:10"; anything else is left as it is). The final
     value is their accessible name (role img), from the start, and its length sets --count-w (in ch: story.css keeps that min-width,
     so the line does not jump while the digits count).
   - Sound and haptic (FEEL): pop on every change of screen, or the screen's own sound (the band screen's success). {feel: FEEL.init's
     options} (the test page's result story, 13.12.2026): FEEL is on only while this story is open, switched on after the task that
     opened it (so the opening tap plays nothing) and off when it closes; without it (the home page) Story never calls FEEL.init/off.
   - Modal: focus trap, the focus goes back to the opener; the screens not shown are inert and hidden from screen readers; the track is
     polite, so a screen reader hears the new screen; "Oldingisi" / "Keyingisi" buttons for screen readers (visible when focused).
   - Reduced motion: no counting, moves at once (story.css shows [data-in] at once).
   - No network. A screen's html is the caller's own markup: escape any student data in it. */
const Story=(()=>{
  const NOTAP='a,button,input,label,select,textarea,.story-scroll';
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const reduced=()=>!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  const fx=k=>{try{if(k&&typeof FEEL!=='undefined'&&FEEL&&FEEL.play)FEEL.play(k)}catch(e){}};
  /* the left third of a w-wide frame goes back (-1), the rest goes on (1) */
  const zone=(x,w)=>w>0&&x<w/3?-1:1;
  /* the screen under a scroll position: the nearest snap, inside 0 … n-1 */
  const idx=(x,w,n)=>w>0?Math.max(0,Math.min(n-1,Math.round(x/w))):0;
  /* the text of a counting number at t (0 … 1): ease-out, never past the end, the final text exactly at t = 1 */
  function countAt(v,t){
    v=String(v==null?'':v);t=t<0?0:t>1?1:t;
    let m=v.match(/^(\d+):([0-5]\d)$/);const e=1-Math.pow(1-t,3);
    if(m){if(t>=1)return v;const to=+m[1]*60+ +m[2],n=Math.min(to,Math.floor(to*e));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
    m=v.match(/^\d+(?:\.(\d+))?$/);if(!m||t>=1)return v;
    const d=m[1]?m[1].length:0,f=Math.pow(10,d);return Math.min(+v,Math.floor(+v*e*f)/f).toFixed(d)}
  function html(o){
    const sc=o&&o.screens||[],n=sc.length;
    return '<div class="story" role="dialog" aria-modal="true" aria-label="'+esc(o&&o.label)+'" tabindex="-1" style="--story-n:'+n+'">'
      +'<div class="story-frame"><div class="story-bars" aria-hidden="true">'+sc.map((s,k)=>'<i class="story-bar" style="--i:'+k+'"></i>').join('')+'</div>'
      +'<button type="button" class="story-x" aria-label="Yopish">×</button>'
      +'<div class="story-track" aria-live="polite">'+sc.map((s,k)=>'<section class="story-s'+(s&&s.light?' story-s--light':'')
        +'" aria-roledescription="slide" aria-label="'+(k+1)+' / '+n+'" style="--story-bg:'+esc(s&&s.bg)+'">'+(s&&s.html||'')+'</section>').join('')+'</div>'
      +'<button type="button" class="story-sr story-prev">Oldingisi</button><button type="button" class="story-sr story-next">Keyingisi</button>'
      +'</div></div>'}

  let root=null,frame=null,track=null,secs=[],bars=[],scr=[],pv=null,nx=null,cur=-1,opener=null,onClose=null,lockTo=-1,lockT=0,settleT=0,END=false,feel=null;
  function count(e){
    const v=e.getAttribute('data-count');if(countAt(v,0)===v)return;
    const t0=performance.now(),f=ts=>{if(!root||!e.isConnected)return;const t=Math.min(1,(ts-t0)/800);e.textContent=countAt(v,t);if(t<1)requestAnimationFrame(f)};
    e.textContent=countAt(v,0);requestAnimationFrame(f)}
  function setCur(i,change){
    if(!root||i===cur)return;cur=i;
    secs.forEach((s,k)=>{const on=k===i;s.classList.toggle('is-now',on);s.inert=!on;if(on)s.removeAttribute('aria-hidden');else s.setAttribute('aria-hidden','true')});
    bars.forEach((b,k)=>b.classList.toggle('is-seen',k<=i));
    pv.setAttribute('aria-disabled',String(i===0));nx.setAttribute('aria-disabled',String(i===secs.length-1));
    const s=secs[i],a=document.activeElement;
    if(!a||!root.contains(a)||a.closest('[inert]'))root.focus({preventScroll:true});
    if(!s.classList.contains('is-in')){s.classList.add('is-in');if(!reduced())s.querySelectorAll('[data-count]').forEach(count)}
    fx(scr[i].sound||(change?'pop':''));
    if(typeof scr[i].onShow==='function')try{scr[i].onShow(s,i)}catch(e){}}
  function go(i){
    if(!root)return;i=Math.max(0,Math.min(secs.length-1,i|0));if(i===cur)return;
    lockTo=i;lockT=performance.now();const x=i*track.clientWidth;
    try{track.scrollTo({left:x,behavior:reduced()?'instant':'smooth'})}catch(e){track.scrollLeft=x}
    setCur(i,true)}
  const next=()=>go(cur+1),prev=()=>go(cur-1);
  /* a swipe: the screen it settles on (scrollend; without it, 150 ms after the last scroll); a move of go() is not a swipe */
  function settle(){if(root&&lockTo<0)setCur(idx(track.scrollLeft,track.clientWidth,secs.length),true)}
  function onScroll(){
    if(!root||END)return;
    if(lockTo>=0){if(Math.abs(track.scrollLeft-lockTo*track.clientWidth)<2||performance.now()-lockT>1500)lockTo=-1;else return}
    clearTimeout(settleT);settleT=setTimeout(settle,150)}
  function onEnd(){if(!root)return;lockTo=-1;clearTimeout(settleT);settle()}
  function onResize(){if(!root)return;lockTo=-1;try{track.scrollTo({left:cur*track.clientWidth,behavior:'instant'})}catch(e){track.scrollLeft=cur*track.clientWidth}}
  function onClick(e){
    const t=e.target;if(!root||!t||!t.closest)return;
    if(t.closest('.story-x'))return close();
    if(t.closest('.story-prev'))return prev();
    if(t.closest('.story-next'))return next();
    if(!frame.contains(t)||t.closest(NOTAP))return;
    const r=frame.getBoundingClientRect();if(zone(e.clientX-r.left,r.width)<0)prev();else next()}
  function trap(e){
    const f=[...root.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')].filter(x=>x.tabIndex>=0&&!x.disabled&&!x.closest('[inert]')&&x.getClientRects().length);
    const a=document.activeElement;
    if(!f.length){e.preventDefault();root.focus();return}
    const first=f[0],last=f[f.length-1];
    if(e.shiftKey?(a===first||a===root||!root.contains(a)):(a===last||!root.contains(a))){e.preventDefault();(e.shiftKey?last:first).focus()}}
  function onKey(e){
    if(!root)return;const k=e.key;
    if(k==='Escape'){e.preventDefault();e.stopPropagation();close();return}
    if(k==='Tab')return trap(e);
    if(k!=='ArrowRight'&&k!=='ArrowLeft')return;
    const t=e.target;if(t&&t.closest&&t.closest('input,textarea,select,[contenteditable="true"]'))return;
    e.preventDefault();e.stopPropagation();if(k==='ArrowRight')next();else prev()}
  function onFocus(e){if(root&&!root.contains(e.target))root.focus({preventScroll:true})}
  function open(o){
    o=o||{};const sc=(o.screens||[]).filter(Boolean);if(!sc.length)return null;
    if(root)close();
    const w=document.createElement('div');w.innerHTML=html({label:o.label,screens:sc});
    root=w.firstChild;frame=root.firstChild;track=root.querySelector('.story-track');secs=[...track.children];bars=[...root.querySelectorAll('.story-bar')];
    pv=root.querySelector('.story-prev');nx=root.querySelector('.story-next');scr=sc;cur=-1;lockTo=-1;END='onscrollend' in window;
    opener=o.opener||document.activeElement;onClose=o.onClose||null;
    secs.forEach(s=>s.querySelectorAll('[data-in]').forEach((e,k)=>e.style.setProperty('--i',k)));
    const red=reduced();
    root.querySelectorAll('[data-count]').forEach(e=>{const v=e.getAttribute('data-count');e.setAttribute('role','img');e.setAttribute('aria-label',v);
      e.style.setProperty('--count-w',v.length+'ch');if(!red&&countAt(v,0)!==v)e.textContent=countAt(v,0)});
    root.addEventListener('click',onClick);track.addEventListener('scroll',onScroll,{passive:true});track.addEventListener('scrollend',onEnd);
    addEventListener('keydown',onKey,true);document.addEventListener('focusin',onFocus);addEventListener('resize',onResize);
    document.body.appendChild(root);document.body.classList.add('story-open');
    setCur(0,false);root.focus({preventScroll:true});
    feel=o.feel||null;if(feel){const r=root,f=feel;setTimeout(()=>{if(root===r&&feel===f)try{if(typeof FEEL!=='undefined'&&FEEL){FEEL.init(f);FEEL.off(false)}}catch(e){}},0)}
    return root}
  function close(){
    if(!root)return;const r=root,op=opener,cb=onClose,f=feel;feel=null;
    if(f)try{if(typeof FEEL!=='undefined'&&FEEL)FEEL.off(true)}catch(e){}
    removeEventListener('keydown',onKey,true);document.removeEventListener('focusin',onFocus);removeEventListener('resize',onResize);clearTimeout(settleT);
    root=frame=track=pv=nx=opener=onClose=null;secs=[];bars=[];scr=[];cur=-1;lockTo=-1;
    r.remove();document.body.classList.remove('story-open');
    if(op&&op.isConnected&&op.focus)try{op.focus({preventScroll:true})}catch(e){}
    if(typeof cb==='function')try{cb()}catch(e){}}
  return {open,close,go,next,prev,now:()=>cur,_:{html,zone,idx,countAt}};
})();
/* var/cards.js (IELTS work's; /wrapped/ P3, 13.12.2026): in both pages, after story.js (build.py VAR_MODS).
   MCQ: Xatolarim's question-text helpers, moved here unchanged from app/xato.js (which now takes them from MCQ, and teacher.js through
   it), so that the test page's result story shows a mistake card the way Xatolarim does. They need the shared scoreAll and norm
   (shared/score.js) when they run, and a document (an inert template parses a test part's questions once).
   Cards: the markup of IELTS design's var/cards.css (its top comment is the contract); every text is escaped here. No network. */
const MCQ=(()=>{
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
  return {tidy,qRoot,grpOfQ,grpBox,around,wds,lblOf,before,first,withQ,lead,gapCtx,qText,snippet,optLabel,pickOpt,wrongOf};
})();
const Cards=(()=>{
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  /* a mistake card's front (plan 3.3): x = one item of MCQ.wrongOf ({n, yours, right, text, yoursT, rightT}), o = {c: the skill's colour
     (--mc-c), part: the part's name}. The question's own gap "____" is read out as "bo‘sh joy"; no answer = "—" (read out as "javob
     berilmagan"); no question text = "Savol N" (as Xatolarim). The result story shows this front only. P5 (16.12.2026), Xatolarim's
     deck: o.deck = {fixed, back (the evidence HTML, escaped by xato.js), href (the review at that question), again ("Qayta tinglash" /
     "Qayta o‘qish")}: data-n, the front's turn button "Dalilni ko‘rish", the back (inert until turned: the evidence, the review link,
     "Orqaga"), a fixed card's "TUSHUNILDI" sticker. Turning and fixing are xato.js's */
  function mc(x,o){o=o||{};const n=+x.n,k=o.deck;
    const q=x.text?esc(x.text).replace('____','<span role="img" aria-label="bo‘sh joy">____</span>'):'Savol '+n;
    const you=x.yours?esc(x.yoursT||x.yours):'—<span class="rc-sr">javob berilmagan</span>';
    return '<article class="mc'+(k&&k.fixed?' is-fixed':'')+'"'+(k?' data-n="'+n+'"':'')+' style="--mc-c:'+esc(o.c)+'"><div class="mc-in"><div class="mc-f"><div class="mc-h"><b class="mc-n">'+n+'</b><span class="mc-part">'+esc(o.part)+'</span></div>'
      +'<p class="mc-q">'+q+'</p><div class="mc-a"><p class="mc-you"><small>Sizning javobingiz</small><b>'+you+'</b></p>'
      +'<p class="mc-ok"><small>To‘g‘ri javob</small><b>'+esc(x.rightT||x.right)+'</b></p></div>'
      +(k?'<button class="mc-turn" type="button" aria-expanded="false">Dalilni ko‘rish</button></div><div class="mc-b" inert><div class="mc-ev">'+(k.back||'')+'</div>'
        +'<div class="mc-acts"><a class="mc-btn" href="'+esc(k.href)+'">'+esc(k.again)+'</a><button class="mc-btn line" type="button" data-turn>Orqaga</button></div>':'')
      +'</div></div>'+(k&&k.fixed?'<span class="w-stk mc-stk">TUSHUNILDI</span>':'')+'</article>'}
  /* the receipt (plan 3.4): o = {parts: [{label, rows: [{n, a: the student's answer, ok}], sub}], tot, band ('' = no band row), go (a
     wrong row is a button with data-q that opens the review there; false when the review cannot open)}; ✓ / ✗ with words for screen
     readers, "—" for no answer */
  function rc(o){o=o||{};let h='<div class="rc"><h3 class="rc-hd">Chek</h3>';
    (o.parts||[]).forEach(p=>{(p.rows||[]).forEach(r=>{const n=+r.n,
        b='<span class="rc-q">'+n+'</span><span class="rc-a">'+(r.a?esc(r.a):'—')+'</span><span class="rc-m" aria-hidden="true">'+(r.ok?'✓':'✗')+'</span><span class="rc-sr">'+(r.ok?'to‘g‘ri':'xato')+'</span>';
        h+=r.ok?'<div class="rc-row rc-ok">'+b+'</div>':o.go?'<button class="rc-row rc-bad" type="button" data-q="'+n+'">'+b+'</button>':'<div class="rc-row rc-bad">'+b+'</div>'});
      h+='<p class="rc-sub"><span>'+esc(p.label)+'</span><b>'+esc(p.sub)+'</b></p>'});
    h+='<p class="rc-tot"><span>Jami</span><b>'+esc(o.tot)+'</b></p>';
    if(o.band)h+='<p class="rc-tot"><span>Band</span><b>'+esc(o.band)+'</b></p>';
    return h+'</div>'}
  return {mc,rc};
})();

/* Share.card(kind, d) (plan 3.2, /wrapped/ P4, 16.12.2026): the result card as a canvas: kind 'story' 1080×1920 or 'post' 1080×1350 (the
   same blocks, scaled to its height). d: {skill 'listening'|'reading', band (a 40-question exam set) or null, raw, total, time 'mm:ss',
   strong '2-QISM', name ('' → "EDUNEST o‘quvchisi"), logo (an image src)}. Fonts first, like certificate(); a long name or a wide number
   shrinks to fit with certificate()'s loop. Share.who('Aziza Testova') = 'Aziza T.' (first name + initial). P6: kind 'oy', the monthly recap */
const Share=(()=>{
  const DEEP={listening:'#5B27BF',reading:'#0F6B6E'},SK={listening:'LISTENING',reading:'READING'};
  const img=src=>new Promise(z=>{if(!src)return z(null);const i=new Image();i.onload=()=>z(i);i.onerror=()=>z(null);i.src=src});
  function who(n){const w=String(n||'').trim().split(/\s+/).filter(Boolean);return w.length?w[0]+(w[1]?' '+w[1].charAt(0).toUpperCase()+'.':''):''}
  /* kind 'oy' (/wrapped/ P6, plan 4.7, 16.12.2026): the monthly recap, 1080×1920. d: {month 'Noyabr', year, n tests, run (the longest
     run of test days), bands {listening, reading} (a 40-question set's best, or null), name, logo} */
  async function oy(d){
    const W=1080,H=1920,L=72,M=W-144,cv=document.createElement('canvas');cv.width=W;cv.height=H;
    const x=cv.getContext('2d'),O=sz=>'700 '+Math.round(sz)+"px Oswald, 'Arial Narrow', Impact, sans-serif",I=(w,sz)=>w+' '+Math.round(sz)+'px Inter, system-ui, sans-serif';
    try{await Promise.all(['700 260px Oswald','700 96px Oswald','800 40px Inter','700 34px Inter','600 26px Inter'].map(f=>document.fonts.load(f)))}catch(e){}
    const lg=await img(d.logo);
    x.fillStyle='#0B0D14';x.fillRect(0,0,W,H);x.fillStyle=DEEP.listening;x.fillRect(0,880,W,560);
    if(lg)try{x.drawImage(lg,L,96,72,72)}catch(e){}
    x.textBaseline='middle';x.textAlign='left';x.fillStyle='#fff';x.font=I(700,34);x.fillText('EDUNEST IELTS',L+92,132);
    x.save();x.translate(W-L,250);x.rotate(-4*Math.PI/180);x.font=I(800,40);const sw=x.measureText('OY YAKUNI').width+48;
    x.fillStyle='#FFE14D';x.fillRect(-sw,-38,sw,76);x.fillStyle='#15131A';x.textAlign='right';x.fillText('OY YAKUNI',-24,2);x.restore();
    x.textBaseline='alphabetic';x.textAlign='left';x.fillStyle='#fff';
    const mo=String(d.month||'').toUpperCase();let ms=260;x.font=O(ms);while(x.measureText(mo).width>M&&ms>100){ms-=10;x.font=O(ms)}
    x.fillText(mo,L,620);x.globalAlpha=.8;x.font=O(96);x.fillText(String(d.year||''),L,760);x.globalAlpha=1;
    const col=(f,i,y)=>{const fx=L+i*Math.round(M/2);x.font=O(120);x.fillText(f[0],fx,y);x.globalAlpha=.8;x.font=I(600,26);x.fillText(f[1],fx,y+50);x.globalAlpha=1};
    [[String(+d.n||0),'TEST'],[String(+d.run||0)+' KUN','KETMA-KET']].forEach((f,i)=>col(f,i,1060));
    const bd=v=>v!=null&&isFinite(v)?(+v).toFixed(1):'–',b=d.bands||{};
    [[bd(b.listening),'LISTENING BAND'],[bd(b.reading),'READING BAND']].forEach((f,i)=>col(f,i,1300));
    const nm=d.name||'EDUNEST o‘quvchisi';let ns=72;x.font=O(ns);while(x.measureText(nm).width>M&&ns>30){ns-=4;x.font=O(ns)}
    x.fillText(nm,L,1600);
    x.font=I(600,32);x.fillText('toxirovteacher.github.io/edunest-ielts',L,H-70);
    x.globalAlpha=.7;x.font=I(600,26);x.fillText('Norasmiy mashq natijasi · rasmiy IELTS natijasi emas',L,H-24);x.globalAlpha=1;
    cv.dataset.name=nm;return cv}
  async function card(kind,d){d=d||{};if(kind==='oy')return oy(d);
    const W=1080,H=kind==='post'?1350:1920,k=H/1920,Y=v=>Math.round(v*k),L=72,M=W-144,cv=document.createElement('canvas');cv.width=W;cv.height=H;
    const x=cv.getContext('2d'),O=sz=>'700 '+Math.round(sz)+"px Oswald, 'Arial Narrow', Impact, sans-serif",I=(w,sz)=>w+' '+Math.round(sz*k)+'px Inter, system-ui, sans-serif';
    try{await Promise.all(['700 420px Oswald','700 64px Oswald','800 40px Inter','700 34px Inter','600 26px Inter'].map(f=>document.fonts.load(f)))}catch(e){}
    const lg=await img(d.logo);
    x.fillStyle=DEEP[d.skill]||DEEP.reading;x.fillRect(0,0,W,H);x.fillStyle='#0B0D14';x.fillRect(0,H-Y(120),W,Y(120));
    if(lg)try{x.drawImage(lg,L,Y(96),Y(72),Y(72))}catch(e){}
    x.textBaseline='middle';x.textAlign='left';x.fillStyle='#fff';x.font=I(700,34);x.fillText('EDUNEST IELTS',L+Y(72)+20,Y(132));
    x.save();x.translate(W-L,Y(250));x.rotate(-4*Math.PI/180);x.font=I(800,40);const sw=x.measureText('MENING NATIJAM').width+Y(48);
    x.fillStyle='#FFE14D';x.fillRect(-sw,-Y(38),sw,Y(76));x.fillStyle='#15131A';x.textAlign='right';x.fillText('MENING NATIJAM',-Y(24),Y(2));x.restore();
    x.textBaseline='alphabetic';x.textAlign='left';x.fillStyle='#fff';
    const EX=+d.total===40&&d.band!=null&&isFinite(d.band),big=EX?(+d.band).toFixed(1):d.raw+'/'+d.total;
    let bs=420*k;x.font=O(bs);while(x.measureText(big).width>M&&bs>120*k){bs-=10*k;x.font=O(bs)}
    x.fillText(big,L,Y(800));
    x.globalAlpha=.8;x.font=I(700,34);x.fillText(EX?SK[d.skill]+' BAND · TAXMINIY':'QO‘SHIMCHA MASHQ · '+d.total+' SAVOL',L,Y(880));x.globalAlpha=1;
    [[d.raw+'/'+d.total,'TO‘G‘RI'],[d.time,'VAQT'],[d.strong,'KUCHLI']].filter(f=>f[0]).forEach((f,i)=>{const fx=L+i*Math.round(M/3);
      x.font=O(64*k);x.fillText(f[0],fx,Y(1120));x.globalAlpha=.8;x.font=I(600,26);x.fillText(f[1],fx,Y(1166));x.globalAlpha=1});
    const nm=d.name||'EDUNEST o‘quvchisi';let ns=72*k;x.font=O(ns);while(x.measureText(nm).width>M&&ns>30*k){ns-=4*k;x.font=O(ns)}
    x.fillText(nm,L,Y(1420));
    x.font=I(600,32);x.fillText('toxirovteacher.github.io/edunest-ielts',L,H-Y(70));
    x.globalAlpha=.7;x.font=I(600,26);x.fillText('Norasmiy mashq natijasi · rasmiy IELTS natijasi emas',L,H-Y(24));x.globalAlpha=1;
    cv.dataset.name=nm;cv.dataset.nameSize=String(Math.round(ns));cv.dataset.nameFont=O(ns);
    return cv}
  return {card,who};
})();

/* ===== HL · text highlighter for tests and exercises (Multi-Level test player) =====
   v2 (27.11.2026 evening): works like the highlighter of the computer-delivered IELTS test, ONE colour (yellow). It replaces the
   first version (live 27.11.2026 16:51 UTC: three colours, a hint banner); highlights saved by that one are kept and turn yellow.
   - Computer: drag over the words (or double-click a word): they turn blue (selected) and a small menu with "Highlight"
     appears; a right-click on the selection opens it too. Click or right-click a highlight: "Clear" (this one) or "Clear all".
   - Phone / tablet: hold a word about 0.4 s (a short tick), slide the finger and lift it: the same menu. Tap a highlight:
     "Clear" / "Clear all". A finger that moves at once scrolls the page as always.
   - Whole words only. Dragging into the top or bottom edge scrolls the text. A highlight that touches or overlaps another
     joins it. A press anywhere else closes the menu and drops the selection (that press does nothing else).
   The page's protection is untouched: the browser's own text selection stays off and copy / the context menu stay blocked,
   so a phone never shows its Copy / Share menu. Never on inputs, dropdowns, numbers or answer buttons.
   Kept on this device per student, test and part (localStorage) and drawn again after every re-render (switching parts in a
   mock, checking answers, reloading the page). A text block whose words have changed loses its highlights.
   The page calls HL.init(options) once, HL.scan() after it re-draws something that is not a direct child of the root,
   and HL.clear() / HL.clear(prefix) when an attempt starts again. */
const HL=(()=>{
  const HOLD=380,EDGE=44;
  const SKIP0='.gapw,.pick,.fix,.num,.qm,select,option,input,textarea,button,sup,.nt,mark:not(.uh)>b',CONT0='#scr,.qs,.paper,.instr';
  let SKIP=SKIP0,CONT=CONT0;   // never inside a highlight / one text; a page can add its own with the options skip and cont (30.11.2026)
  const NOGO='input,select,textarea,button,a,label,.gapw,.pick,.fix';                                    // a press here never selects
  const isW=c=>!!c&&/[\p{L}\p{N}'’‘-]/u.test(c);
  const ls=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
  const lset=(k,v)=>{try{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){}};
  const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(36)};
  let O=null,K=null,D={},units=[],shown=[],drag=null,sel=null,menu=null,raf=0,ar=0,mr=0,eat=false,lastPT='mouse',W=0;

  /* ---- the text of a block: its text nodes in reading order, without inputs, dropdowns, numbers or answer chips ---- */
  function texts(u){const out=[],w=document.createTreeWalker(u,5,{acceptNode:n=>n.nodeType===1?(n!==u&&n.matches(SKIP)?2:3):1});let n;while((n=w.nextNode()))out.push(n);return out}
  const text=u=>texts(u).map(n=>n.data).join('');
  // places in a block's text where the words are visually apart although the texts touch: a <br>, the edge of a block
  // (e.g. the "Part 1" label above its instruction) or a skipped piece (gap, number badge). A word never runs over one.
  function breaks(u){const B=new Set();let off=0,brk=false;
    (function rec(e){for(let c=e.firstChild;c;c=c.nextSibling){
      if(c.nodeType===3){if(c.data.length){if(brk)B.add(off);brk=false;off+=c.data.length}}
      else if(c.nodeType===1){if(c.matches(SKIP)||c.tagName==='BR'){brk=true;continue}
        const d=getComputedStyle(c).display,b=d!=='inline'&&d!=='contents';if(b)brk=true;rec(c);if(b)brk=true}}})(u);
    return B}
  const cont=u=>u.closest(CONT)||u;   // one selection may run over several blocks of ONE text, never into another
  const sortR=R=>R.sort((a,b)=>a[0]-b[0]);
  function cut(R,s,e){const out=[];R.forEach(r=>{if(r[1]<=s||r[0]>=e){out.push(r);return}if(r[0]<s)out.push([r[0],s,r[2]]);if(r[1]>e)out.push([e,r[1],r[2]])});return out}
  // pieces of one block that overlap or touch become one piece (they belong to one highlight by then)
  function merge(R){sortR(R);const out=[];for(const r of R){const l=out[out.length-1];if(l&&r[0]<=l[1]){if(r[1]>l[1])l[1]=r[1]}else out.push(r.slice())}return out}

  /* ---- drawing: <mark class="uh" data-g="…"> = a highlight, <mark class="uh sel"> = the selection ---- */
  function unwrap(u){const ms=u.querySelectorAll('mark.uh');if(!ms.length)return;ms.forEach(m=>{const p=m.parentNode;while(m.firstChild)p.insertBefore(m.firstChild,m);p.removeChild(m)});u.normalize()}
  function paint(u,R){unwrap(u);
    for(const r of R){let off=0;
      for(const n of texts(u)){const L=n.data.length,a=Math.max(r[0],off),b=Math.min(r[1],off+L);
        if(a<b){let x=n;if(a>off)x=x.splitText(a-off);if(b<off+L)x.splitText(b-a);
          const m=document.createElement('mark');m.className=r[3]?'uh sel':'uh';if(r[2])m.dataset.g=r[2];x.parentNode.insertBefore(m,x);m.appendChild(x)}
        off+=L;if(off>=r[1])break}}}
  // a block with its highlights, and the selection on top of them while there is one
  function show(u,pv){const E=D[u.dataset.hu];let R=E?E.r.map(r=>r.slice()):[];if(pv){R=cut(R,pv[0],pv[1]);R.push([pv[0],pv[1],'',1])}paint(u,sortR(R))}

  /* ---- where a point falls in a block's text: an own hit test, so it works although the text cannot be selected ---- */
  const R0=document.createRange();
  function cbox(n,i){R0.setStart(n,i);R0.setEnd(n,i+1);for(const r of R0.getClientRects())if(r.width||r.height)return r;return null}
  // ch=false: the caret nearest to the point (between two letters); ch=true: the letter under the point
  // (or the next letter in reading order when the point is not on a letter)
  function inNode(n,L,x,y,lh,ch){let lo=0,hi=L;   // binary search in reading order (line by line, then left to right)
    while(lo<hi){const mid=(lo+hi)>>1;let k=mid,r=null;while(k<hi&&!(r=cbox(n,k)))k++;
      if(!r){hi=mid;continue}
      const g=lh>r.height?(lh-r.height)/2:0;   // half of the gap between two lines belongs to each line
      const v=r.bottom+g<=y?-1:r.top-g>y?1:r.right<=x?-1:r.left>x?1:0;
      if(v<0)lo=k+1;else if(v>0)hi=mid;else return !ch&&x>(r.left+r.right)/2?k+1:k}
    return lo}
  function hit(u,x,y,ch){let off=0;
    for(const n of texts(u)){const L=n.data.length;if(!L)continue;R0.selectNodeContents(n);if(!R0.getClientRects().length){off+=L;continue}
      const i=inNode(n,L,x,y,parseFloat(getComputedStyle(n.parentElement).lineHeight)||0,ch);if(i<L)return off+i;off+=L}
    return off}
  function unitFrom(t){if(t&&t.nodeType!==1)t=t.parentElement;if(!t||!t.closest||t.closest(NOGO))return null;const u=t.closest('[data-hu]');return u&&units.includes(u)?u:null}
  const unitAt=(x,y)=>unitFrom(document.elementFromPoint(x,y));

  /* ---- what a gesture covers: whole words, in one text ---- */
  // the word around letter p (a letter right after a word, like its comma, gives that word)
  function wordAt(t,p,B){if(!isW(t[p])){if(p>0&&isW(t[p-1])&&!B.has(p))p--;else return null}
    let a=p,b=p+1;while(a>0&&isW(t[a-1])&&!B.has(a))a--;while(b<t.length&&isW(t[b])&&!B.has(b))b++;return [a,b]}
  // from letter sc of block ua (where the gesture started; it is always inside the selection) to caret ec of block ub (where it is now)
  function segs(ua,sc,ub,ec){let ia=units.indexOf(ua),ib=units.indexOf(ub);if(ia<0||ib<0)return [];
    if(ia===ib&&(ec===sc||ec===sc+1)){const w=wordAt(text(ua),sc,breaks(ua));return w?[[ua,w[0],w[1]]]:[]}   // still on the first letter: its word
    let oa,ob;if(ia<ib||(ia===ib&&ec>sc)){oa=sc;ob=ec}else{[ua,ub,ia,ib]=[ub,ua,ib,ia];oa=ec;ob=sc+1}
    const C=cont(ua),out=[];
    for(let i=ia;i<=ib;i++){const u=units[i];if(cont(u)!==C)continue;const t=text(u);let s=i===ia?oa:0,e=i===ib?Math.min(ob,t.length):t.length;
      if(i===ia||i===ib){const B=breaks(u);   // whole words only
        if(i===ia)while(s>0&&isW(t[s])&&isW(t[s-1])&&!B.has(s))s--;
        if(i===ib)while(e>0&&e<t.length&&isW(t[e-1])&&isW(t[e])&&!B.has(e))e++}
      while(s<e&&/\s/.test(t[s]))s++;while(e>s&&/\s/.test(t[e-1]))e--;
      if(e>s)out.push([u,s,e])}
    return out}

  /* ---- saved highlights: {v:2,u:{<block id>:{h:<hash of its text>,r:[[start,end,highlight id],…]}}}
          (the first version saved {v:1,…,r:[[start,end,colour,highlight id],…]}: read as yellow, written as v:2 at the next change) ---- */
  function load(){D={};if(!K)return;try{const o=JSON.parse(ls(K)||'null');if(!o||!o.u||typeof o.u!=='object')return;
    if(o.v===2)D=o.u;
    else if(o.v===1){   // pieces of two marks of the first version could touch (they had colours); all yellow they look like one, so they join
      const P=Object.create(null),f=g=>{while(P[g]!==g)g=P[g]=P[P[g]];return g};
      for(const id in o.u){const E=o.u[id];if(!E||!Array.isArray(E.r))continue;
        const R=sortR(E.r.filter(r=>Array.isArray(r)).map(r=>[r[0],r[1],String(r[3]||'v1')]));let l=null;
        for(const r of R){if(!(r[2] in P))P[r[2]]=r[2];if(l&&r[0]<=l[1]){const a=f(l[2]),b=f(r[2]);if(a!==b)P[b]=a;if(r[1]>l[1])l=[l[0],r[1],l[2]]}else l=r}
        D[id]={h:E.h,r:R}}
      for(const id in D){D[id].r.forEach(r=>{r[2]=f(r[2])});D[id].r=merge(D[id].r)}}}catch(e){}}
  function save(){if(!K)return;const u={};let n=0;for(const id in D)if(D[id].r.length){u[id]=D[id];n++}lset(K,n?JSON.stringify({v:2,u}):null)}
  function repaint(ids){units.forEach(u=>{if(ids.includes(u.dataset.hu))show(u)})}
  // "Highlight": the selection turns yellow; old highlights it touches or overlaps join it (so "Clear" removes all of it)
  function commit(S){if(!S.length)return;const g=Date.now().toString(36)+Math.random().toString(36).slice(2,6),join=new Set(),ids=new Set();
    S.forEach(([u,s,e])=>{const E=D[u.dataset.hu];if(E&&E.h===hash(text(u)))E.r.forEach(r=>{if(r[0]<=e&&r[1]>=s)join.add(r[2])})});
    for(const id in D)D[id].r.forEach(r=>{if(join.has(r[2])){r[2]=g;ids.add(id)}});
    S.forEach(([u,s,e])=>{const id=u.dataset.hu,h=hash(text(u));let E=D[id];if(!E||E.h!==h)E=D[id]={h,r:[]};E.r.push([s,e,g]);ids.add(id)});
    ids.forEach(id=>{D[id].r=merge(D[id].r)});
    save();repaint([...ids])}
  function drop(g){const ids=[];for(const id in D){const E=D[id],n=E.r.length;E.r=E.r.filter(r=>r[2]!==g);if(E.r.length!==n)ids.push(id);if(!E.r.length)delete D[id]}save();repaint(ids)}
  function dropAll(){const ids=Object.keys(D);D={};save();repaint(ids)}

  /* ---- find the blocks of the page and draw their saved highlights (after every re-render) ---- */
  function scan(){if(!O||O.off)return;if(menu){menu.remove();menu=null}sel=null;if(drag)cancel();
    const k=O.key()||null;if(k!==K){K=k;load()}
    units=[];shown=[];const root=document.querySelector(O.root);
    if(K&&root){
      const c=[...root.querySelectorAll(O.units)].filter(u=>!u.closest(O.out)),set=new Set(c);
      units=c.filter(u=>{for(let p=u.parentElement;p&&p!==root;p=p.parentElement)if(set.has(p))return false;return text(u).trim()!==''});
      units.forEach((u,i)=>u.dataset.hu='m'+i);
      for(const z in O.sub||{})root.querySelectorAll(O.sub[z]).forEach((u,i)=>{u.dataset.hu=z+i;units.push(u)});
      let gone=false;
      units.forEach(u=>{const E=D[u.dataset.hu];if(!E){unwrap(u);return}const t=text(u);
        if(E.h!==hash(t)||!Array.isArray(E.r)||E.r.some(r=>!(r[0]>=0&&r[0]<r[1]&&r[1]<=t.length))){delete D[u.dataset.hu];unwrap(u);gone=true;return}
        show(u)});
      if(gone)save()}}

  /* ---- the selection (blue) and the small menu: "Highlight" on a selection, "Clear" / "Clear all" on a highlight ---- */
  function select(S){sel={S};S.forEach(([u,s,e])=>show(u,[s,e]))}
  function closeMenu(keep){if(menu){menu.remove();menu=null}if(!keep&&sel){const S=sel.S;sel=null;S.forEach(([u])=>show(u))}}
  const lim=()=>({t:(O.top?O.top():0)+6,b:innerHeight-(O.bottom?O.bottom():0)-6});   // the free screen between the bars
  // the line of the selection / highlight nearest to (x,y)
  function lineBox(ms,x,y){let best=null,bd=1e9;ms.forEach(m=>{for(const r of m.getClientRects()){if(!r.width)continue;
      const d=(y<r.top?r.top-y:y>r.bottom?y-r.bottom:0)*4+(x<r.left?r.left-x:x>r.right?x-r.right:0);if(d<bd){bd=d;best=r}}});return best}
  // computer: the menu opens at the pointer, like a right-click menu; touch: above the whole selection (below it when there is
  // no room), or above the tapped line of a highlight, where the finger does not cover it
  function openMenu(kind,x,y,touch,g){closeMenu(kind==='sel');if(kind==='sel'&&!sel)return;
    const ms=[...document.querySelectorAll(kind==='sel'?'mark.uh.sel':'mark.uh[data-g="'+g+'"]')];if(!ms.length)return;
    menu=document.createElement('div');menu.className='uhm';menu.setAttribute('role','menu');
    menu.innerHTML=kind==='sel'?'<button type="button" role="menuitem" data-a="hl"><span class="uhsw" aria-hidden="true"></span>Highlight</button>'
      :'<button type="button" role="menuitem" data-a="clr">Clear</button><button type="button" role="menuitem" data-a="all">Clear all</button>';
    menu.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
      if(b.dataset.a==='hl'){const S=sel?sel.S:[];if(menu){menu.remove();menu=null}sel=null;commit(S)}
      else{closeMenu();if(b.dataset.a==='clr')drop(g);else dropAll()}});
    document.body.appendChild(menu);
    const L=lim(),mw=menu.offsetWidth,mh=menu.offsetHeight;let left,top;
    if(touch){left=x-mw/2;const near=()=>{const r=lineBox(ms,x,y)||{top:y,bottom:y};top=r.top-mh-12;if(top<L.t)top=r.bottom+12};
      if(kind==='sel'){const rs=ms.flatMap(m=>[...m.getClientRects()].filter(r=>r.width));
        top=Math.min(...rs.map(r=>r.top))-mh-12;if(top<L.t){top=Math.max(...rs.map(r=>r.bottom))+12;if(top+mh>L.b)near()}}
      else near()}
    else{left=x+2;top=y+2;if(left+mw>innerWidth-8)left=x-mw-2;if(top+mh>L.b)top=y-mh-2}
    left=Math.max(8,Math.min(innerWidth-mw-8,left));top=Math.max(L.t,Math.min(L.b-mh,top));
    menu.style.left=Math.round(left)+'px';menu.style.top=Math.round(top)+'px';
    menu._a=ms[0];menu._r=ms[0].getBoundingClientRect();menu._p=[left,top]}
  // the menu stays next to its text while the page or the passage scrolls (hidden while it would sit under the bars)
  function follow(){mr=0;if(!menu)return;const a=menu._a;if(!a||!a.isConnected){closeMenu();return}
    const r=a.getBoundingClientRect(),L=lim(),left=menu._p[0]+r.left-menu._r.left,top=menu._p[1]+r.top-menu._r.top;
    menu.style.left=Math.round(left)+'px';menu.style.top=Math.round(top)+'px';menu.classList.toggle('hid',top<L.t||top+menu.offsetHeight>L.b)}

  /* ---- gestures ---- */
  function scroller(u){for(let p=u.parentElement;p&&p!==document.body&&p!==document.documentElement;p=p.parentElement){
      const s=getComputedStyle(p).overflowY;if((s==='auto'||s==='scroll')&&p.scrollHeight>p.clientHeight+1)return p}return null}
  function view(sc){const L=lim();if(!sc)return L;const r=sc.getBoundingClientRect();return {t:Math.max(r.top,L.t),b:Math.min(r.bottom,L.b)}}
  function begin(){closeMenu();drag.on=true;drag.sc=scroller(drag.u0);drag.oa=hit(drag.u0,drag.x0,drag.y0,true);drag.ub=drag.u0;drag.ob=hit(drag.u0,drag.x0,drag.y0);document.body.classList.add('uh-on')}
  function step(){raf=0;if(!drag||!drag.on)return;const v=view(drag.sc),x=drag.x,y=Math.min(Math.max(drag.y,v.t+3),v.b-3);
    const u=unitAt(x,y);if(u&&cont(u)===cont(drag.u0)){drag.ub=u;drag.ob=hit(u,x,y)}
    const S=segs(drag.u0,drag.oa,drag.ub,drag.ob),nw=new Set(S.map(s=>s[0]));
    shown.forEach(u=>{if(!nw.has(u))show(u)});S.forEach(([u,s,e])=>show(u,[s,e]));shown=[...nw];drag.S=S}
  const later=()=>{if(!raf)raf=requestAnimationFrame(step);if(!ar)ar=requestAnimationFrame(roll)};
  // dragging into the top or bottom edge of the text scrolls it, faster the deeper the pointer goes
  function roll(){ar=0;if(!drag||!drag.on)return;const v=view(drag.sc),y=drag.y;let d=0;
    if(y<v.t+EDGE)d=y-(v.t+EDGE);else if(y>v.b-EDGE)d=y-(v.b-EDGE);if(!d)return;
    d=Math.sign(d)*Math.min(20,Math.ceil(Math.abs(d)/EDGE*16));
    const el=drag.sc||document.scrollingElement,t0=el.scrollTop;el.scrollTop=t0+d;if(el.scrollTop===t0)return;
    step();ar=requestAnimationFrame(roll)}
  function stop(){if(raf){cancelAnimationFrame(raf);raf=0}if(ar){cancelAnimationFrame(ar);ar=0}if(drag)clearTimeout(drag.tm);document.body.classList.remove('uh-on')}
  // the selection that stays is exactly what the student saw while dragging
  function finish(){if(raf){cancelAnimationFrame(raf);raf=0;step()}else if(!drag.S)step();const S=drag.S||[];stop();shown=[];drag=null;return S}
  function cancel(){stop();const s=shown;shown=[];drag=null;s.forEach(u=>show(u))}
  // mouse: press and drag (from 5 px on); a plain click selects nothing
  function mDown(e){if(e.pointerType!=='mouse'||e.button!==0||!K)return;if(drag)cancel();const u=unitFrom(e.target);if(!u)return;
    drag={u0:u,x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,on:false};
    addEventListener('pointermove',mMove,true);addEventListener('pointerup',mUp,true);addEventListener('pointercancel',mUp,true)}
  function mMove(e){if(!drag||drag.touch)return;drag.x=e.clientX;drag.y=e.clientY;if(!drag.on){if(Math.hypot(drag.x-drag.x0,drag.y-drag.y0)<5)return;begin()}later()}
  function mUp(e){removeEventListener('pointermove',mMove,true);removeEventListener('pointerup',mUp,true);removeEventListener('pointercancel',mUp,true);
    if(!drag||drag.touch)return;if(!drag.on||e.type!=='pointerup'){cancel();return}
    drag.x=e.clientX;drag.y=e.clientY;const S=finish();eat=true;   // the click that ends a drag does nothing
    if(S.length){select(S);openMenu('sel',e.clientX,e.clientY,false)}}
  // touch: hold still for HOLD ms, then the finger selects instead of scrolling; a moving finger scrolls as always
  function tStart(e){if(!K)return;if(drag)cancel();if(e.touches.length!==1)return;const u=unitFrom(e.target);if(!u)return;const t=e.touches[0];
    drag={touch:true,u0:u,x0:t.clientX,y0:t.clientY,x:t.clientX,y:t.clientY,on:false};
    drag.tm=setTimeout(()=>{if(!drag||!drag.touch||drag.on)return;begin();step();if(typeof FEEL!=='undefined')try{FEEL.play('tick')}catch(x){}},HOLD)}
  function tMove(e){if(!drag||!drag.touch)return;const t=e.touches[0];if(!t)return;
    if(!drag.on){if(Math.hypot(t.clientX-drag.x0,t.clientY-drag.y0)>9){clearTimeout(drag.tm);drag=null}return}
    if(e.cancelable)e.preventDefault();drag.x=t.clientX;drag.y=t.clientY;later()}
  function tEnd(e){if(!drag||!drag.touch)return;clearTimeout(drag.tm);if(!drag.on){drag=null;return}if(e.cancelable)e.preventDefault();
    const x=drag.x,y=drag.y,S=finish();if(S.length){select(S);openMenu('sel',x,y,true)}}
  function tCancel(){if(drag&&drag.touch)cancel()}
  // any press outside the menu closes it and drops the selection; that press does nothing else (a press on a highlight opens its menu)
  function onDown(e){lastPT=e.pointerType||'mouse';eat=false;if(menu&&!menu.contains(e.target)&&e.button!==2){closeMenu();eat=!(e.target.closest&&e.target.closest('mark.uh[data-g]'))}}
  function onClickCap(e){if(menu&&menu.contains(e.target))return;if(eat){eat=false;e.preventDefault();e.stopPropagation()}}
  function onClick(e){if(!K)return;const t=e.target,m=t.closest&&t.closest('mark.uh[data-g]');if(!m||t.closest(NOGO))return;
    openMenu('mark',e.clientX,e.clientY,lastPT==='touch'||lastPT==='pen',m.dataset.g)}
  function onDbl(e){if(!K||e.button!==0)return;const t=e.target;if(t.closest&&t.closest('mark.uh[data-g]'))return;const u=unitFrom(t);if(!u)return;
    const c=hit(u,e.clientX,e.clientY,true),S=segs(u,c,u,c);if(!S.length)return;closeMenu();select(S);openMenu('sel',e.clientX,e.clientY,lastPT==='touch')}
  // right-click, as in the exam: on the selection → "Highlight"; on a highlight → "Clear" / "Clear all"
  function onCtx(e){if(!K)return;const t=e.target;if(t.closest&&t.closest('input,textarea'))return;e.preventDefault();if(drag)return;
    const touch=lastPT==='touch'||lastPT==='pen';
    if(sel&&t.closest&&t.closest('mark.uh.sel')){openMenu('sel',e.clientX,e.clientY,touch);return}
    const m=t.closest&&t.closest('mark.uh[data-g]');if(m&&!t.closest(NOGO)){openMenu('mark',e.clientX,e.clientY,touch,m.dataset.g);return}
    closeMenu()}

  function clear(p){if(!O||O.off)return;closeMenu();
    if(p==null){if(K){const ids=Object.keys(D);D={};lset(K,null);repaint(ids)}return}
    try{const ks=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.indexOf(p)===0)ks.push(k)}ks.forEach(k=>localStorage.removeItem(k))}catch(e){}
    if(K&&K.indexOf(p)===0){const ids=Object.keys(D);D={};repaint(ids)}}

  /* o: {ns, root, key()→storage key or null (null = no highlighting here), units (selector), sub {zone: selector},
         out (selector: blocks inside these are not used), skip (selector: more pieces never inside a highlight, like a gap),
         cont (selector: more boxes whose blocks are one text), top()→bottom edge of the bars at the top,
         bottom()→height of the bars at the bottom, off (true = engine not used on this page)} */
  function init(o){O=o;if(o.ns){lset(o.ns+'hlc',null);lset(o.ns+'hltip',null)}   // leftovers of the first version (pen colour, hint closed)
    SKIP=o.skip?SKIP0+','+o.skip:SKIP0;CONT=o.cont?CONT0+','+o.cont:CONT0;
    if(o.off)return;const root=document.querySelector(o.root);if(!root)return;W=innerWidth;
    new MutationObserver(()=>scan()).observe(root,{childList:true});
    root.addEventListener('pointerdown',mDown);
    root.addEventListener('touchstart',tStart,{passive:true});root.addEventListener('touchmove',tMove,{passive:false});
    root.addEventListener('touchend',tEnd,{passive:false});root.addEventListener('touchcancel',tCancel);
    root.addEventListener('click',onClick);root.addEventListener('dblclick',onDbl);root.addEventListener('contextmenu',onCtx);
    addEventListener('pointerdown',onDown,true);addEventListener('click',onClickCap,true);
    addEventListener('keydown',e=>{if(e.key==='Escape'){if(drag)cancel();closeMenu()}});
    addEventListener('scroll',()=>{if(menu&&!mr)mr=requestAnimationFrame(follow)},{capture:true,passive:true});
    // phones change the height while the address bar slides away: only a new width (turning the phone) closes things
    addEventListener('resize',()=>{if(innerWidth!==W){W=innerWidth;if(drag)cancel();closeMenu()}else if(menu&&!mr)mr=requestAnimationFrame(follow)});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&drag)cancel()});
    scan()}
  return {on:true,init,scan,clear};
})();

const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls={get:k=>{try{return localStorage.getItem(ST+k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(ST+k):localStorage.setItem(ST+k,v)}catch(e){}}};
const IC={full:'<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',gear:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
 prev:'<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',next:'<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',vol:'<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
 grid:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/></svg>'};
/* min = minutes shown before the test (audio + 2 min check for Listening) */
const TESTS={l1:{file:'ielts-l1',kind:'listening',min:35},l2:{file:'ielts-l2',kind:'listening',min:39},l3:{file:'ielts-l3',kind:'listening',min:41},
  l5:{file:'ielts-l5',kind:'listening',min:34},l6:{file:'ielts-l6',kind:'listening',min:30},l7:{file:'ielts-l7',kind:'listening',min:26},l8:{file:'ielts-l8',kind:'listening',min:28},
  l9:{file:'ielts-l9',kind:'listening',min:26},l10:{file:'ielts-l10',kind:'listening',min:26},
  lp1:{file:'ielts-lp1',kind:'listening',min:43,name:'December-January Prediction Test 1'},
  lp2:{file:'ielts-lp2',kind:'listening',min:45,name:'December-January Prediction Test 2'},
  lp3:{file:'ielts-lp3',kind:'listening',min:45,name:'December-January Prediction Test 3'},
  lp4:{file:'ielts-lp4',kind:'listening',min:45,name:'December-January Prediction Test 4'},
  lp5:{file:'ielts-lp5',kind:'listening',min:43,name:'December-January Prediction Test 5'},
  lp6:{file:'ielts-lp6',kind:'listening',min:46,name:'December-January Prediction Test 6'},
  lp7:{file:'ielts-lp7',kind:'listening',min:43,name:'December-January Prediction Test 7'},
  lp8:{file:'ielts-lp8',kind:'listening',min:46,name:'December-January Prediction Test 8'},
  lp9:{file:'ielts-lp9',kind:'listening',min:43,name:'December-January Prediction Test 9'},
  lp10:{file:'ielts-lp10',kind:'listening',min:44,name:'December-January Prediction Test 10'},
  lp11:{file:'ielts-lp11',kind:'listening',min:32,name:'December-January Prediction Test 11'},
  lp12:{file:'ielts-lp12',kind:'listening',min:39,name:'December-January Prediction Test 12'},
  lp13:{file:'ielts-lp13',kind:'listening',min:30,name:'December-January Prediction Test 13'},
  lp14:{file:'ielts-lp14',kind:'listening',min:26,name:'December-January Prediction Test 14'},
  lp15:{file:'ielts-lp15',kind:'listening',min:41,name:'December-January Prediction Test 15'},
  lp16:{file:'ielts-lp16',kind:'listening',min:42,name:'December-January Prediction Test 16'},
  lp17:{file:'ielts-lp17',kind:'listening',min:44,name:'December-January Prediction Test 17'},
  lp18:{file:'ielts-lp18',kind:'listening',min:44,name:'December-January Prediction Test 18'},
  lp19:{file:'ielts-lp19',kind:'listening',min:42,name:'December-January Prediction Test 19'},
  lp20:{file:'ielts-lp20',kind:'listening',min:38,name:'December-January Prediction Test 20'},
  lp21:{file:'ielts-lp21',kind:'listening',min:39,name:'December-January Prediction Test 21'},
  lp22:{file:'ielts-lp22',kind:'listening',min:28,name:'December-January Prediction Test 22'},
  lp23:{file:'ielts-lp23',kind:'listening',min:41,name:'December-January Prediction Test 23'},
  lp24:{file:'ielts-lp24',kind:'listening',min:41,name:'December-January Prediction Test 24'},
  lp25:{file:'ielts-lp25',kind:'listening',min:34,name:'December-January Prediction Test 25'},
  lp26:{file:'ielts-lp26',kind:'listening',min:32,name:'December-January Prediction Test 26'},
  l27:{file:'ielts-l27',kind:'listening',min:31,name:'December-January Prediction Test 27'},
  lp28:{file:'ielts-lp28',kind:'listening',min:32,name:'December-January Prediction Test 28'},
  lp29:{file:'ielts-lp29',kind:'listening',min:30,name:'December-January Prediction Test 29'},
  lp30:{file:'ielts-lp30',kind:'listening',min:31,name:'December-January Prediction Test 30'},
  r1:{file:'ielts-r1',kind:'reading',min:60},r2:{file:'ielts-r2',kind:'reading',min:60},r3:{file:'ielts-r3',kind:'reading',min:60},r4:{file:'ielts-r4',kind:'reading',min:60},
  r5:{file:'ielts-r5',kind:'reading',min:60},r6:{file:'ielts-r6',kind:'reading',min:60},r7:{file:'ielts-r7',kind:'reading',min:60},r8:{file:'ielts-r8',kind:'reading',min:60},
  r10:{file:'ielts-r10',kind:'reading',min:60},
  rp1:{file:'ielts-rp1',kind:'reading',min:60,name:'December-January Prediction Test 1'},
  rp2:{file:'ielts-rp2',kind:'reading',min:60,name:'December-January Prediction Test 2'},
  rp3:{file:'ielts-rp3',kind:'reading',min:60,name:'December-January Prediction Test 3'},
  rp4:{file:'ielts-rp4',kind:'reading',min:60,name:'December-January Prediction Test 4'},
  rp5:{file:'ielts-rp5',kind:'reading',min:60,name:'December-January Prediction Test 5'},
  rp6:{file:'ielts-rp6',kind:'reading',min:60,name:'December-January Prediction Test 6'},
  rp7:{file:'ielts-rp7',kind:'reading',min:60,name:'December-January Prediction Test 7'},
  rp8:{file:'ielts-rp8',kind:'reading',min:60,name:'December-January Prediction Test 8'},
  rp9:{file:'ielts-rp9',kind:'reading',min:60,name:'December-January Prediction Test 9'},
  rp10:{file:'ielts-rp10',kind:'reading',min:60,name:'December-January Prediction Test 10'},
  rp11:{file:'ielts-rp11',kind:'reading',min:60,name:'December-January Prediction Test 11'},
  rp12:{file:'ielts-rp12',kind:'reading',min:60,name:'December-January Prediction Test 12'},
  rp13:{file:'ielts-rp13',kind:'reading',min:60,name:'December-January Prediction Test 13'},
  rp14:{file:'ielts-rp14',kind:'reading',min:60,name:'December-January Prediction Test 14'},
  rp15:{file:'ielts-rp15',kind:'reading',min:60,name:'December-January Prediction Test 15'},
  rp16:{file:'ielts-rp16',kind:'reading',min:60,name:'December-January Prediction Test 16'},
  rp17:{file:'ielts-rp17',kind:'reading',min:60,name:'December-January Prediction Test 17'},
  rp18:{file:'ielts-rp18',kind:'reading',min:60,name:'December-January Prediction Test 18'},
  rp19:{file:'ielts-rp19',kind:'reading',min:60,name:'December-January Prediction Test 19'},
  rp20:{file:'ielts-rp20',kind:'reading',min:60,name:'December-January Prediction Test 20'},
  rp21:{file:'ielts-rp21',kind:'reading',min:60,name:'December-January Prediction Test 21'},
  rp22:{file:'ielts-rp22',kind:'reading',min:60,name:'December-January Prediction Test 22'},
  rp23:{file:'ielts-rp23',kind:'reading',min:60,name:'December-January Prediction Test 23'},
  rp24:{file:'ielts-rp24',kind:'reading',min:60,name:'December-January Prediction Test 24'},
  rp25:{file:'ielts-rp25',kind:'reading',min:60,name:'December-January Prediction Test 25'},
  rp26:{file:'ielts-rp26',kind:'reading',min:60,name:'December-January Prediction Test 26'},
  r27:{file:'ielts-r27',kind:'reading',min:60,name:'December-January Prediction Test 27'},
  rp28:{file:'ielts-rp28',kind:'reading',min:60,name:'December-January Prediction Test 28'},
  rp29:{file:'ielts-rp29',kind:'reading',min:60,name:'December-January Prediction Test 29'},
  rp30:{file:'ielts-rp30',kind:'reading',min:60,name:'December-January Prediction Test 30'}};
/* "Choose TWO/THREE" sets: one list of checkboxes, each correct letter = 1 mark in any order (DOC.groups: [{q:[11,12],ans:['E','C']}]) */
const GRP=()=>(DOC&&DOC.groups)||[];
const grpOf=n=>GRP().find(g=>g.q.includes(n));
/* BANDS, band(): shared/score.js */
/* the open test's number of questions (06.12.2026: the Dec–Jan Prediction tests 1–10 have 40–49) */
const QT=()=>DOC&&DOC.parts?DOC.parts[DOC.parts.length-1].to:40;
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input'))e.preventDefault()});
['copy','cut'].forEach(ev=>document.addEventListener(ev,e=>{if(!(document.activeElement&&document.activeElement.matches('input.gap')))e.preventDefault()}));

let S=null;try{S=JSON.parse(ls.get('session')||'null')}catch(e){}
/* test.html#l2 = the test; #l2/review = its latest saved attempt, read-only; #l2/redo = only that attempt's wrong questions (02.12.2026);
   #l2/cert = the certificate of its latest saved attempt (09.12.2026, one flow: Tahlil olami's "Sertifikatni olish" links here, as its
   tests never reach this player's result screen) */
const HP=location.hash.replace('#','').split('/'),TID=HP[0],MODE=['review','redo','cert','story'].includes(HP[1])?HP[1]:'';
/* V2 (local, not live): test.html#demo = the public 3-question demo (demo.json, plain, no sign-in, nothing sent or kept) */
/* V2: the public demo. 09.12.2026 his "Show it anyway": ON, knowing demo.json is a plain public file with 4 Reading 27 answers and their
   explanations (every other test's evidence stays inside its encrypted file) */
const DEMO_ON=true;const DEMO=DEMO_ON&&TID==='demo'&&!MODE;const T=DEMO?{kind:'reading',min:0}:TESTS[TID];
/* V2 (IEL-03): the sets with more than 40 questions are extra practice, not the exam format (build.py checks this list against the files) */
const EXT=['lp1','lp2','lp3','lp4','lp5','lp6','lp7','lp8','lp9','lp10','rp1','rp2','rp3','rp4','rp5','rp7','rp8','rp9','rp14'];
/* 09.12.2026: the tests with a Reading analysis ("Tahlil olami", reading-tahlil.html#<id>, made by IELTS materials). One flow (his words
   the same evening: "the student need to do the test before entering to the tahlil olami"): they are taken there, the test first, then
   its analysis; this player only finishes an attempt it already holds on this device (oldRun). This is the one list: build.py copies it
   into tahlil/reading-tahlil.html and the app (data.js) */
const AN=['rp1','rp2','rp3','rp4','rp5','rp6','rp7','rp8','rp9','rp10','rp11','rp12','rp13','rp14','rp15','rp16','rp17','rp18','rp19','rp20','rp21','rp22','rp23','rp24','rp25','rp26','r27','rp28','rp29','rp30'];
let IK=null,DOC=null,USER=null,audio=null,audioUrl=null;
/* iPhone silent mode (06.12.2026, Multi-Level's fix of 02.12, lb.html LSES): the home page's sounds set the tab's audio session to
   'ambient' (FEEL.init({ambient:true})) and WebKit keeps that for the whole tab, so with the ring switch on silent the Listening audio
   played without sound. While any audio of this page plays the tab is 'playback' (heard like a video); when none plays, the tab's own
   type comes back. No navigator.audioSession (Android, computers, older iPhones): nothing changes. */
const LSES={prev:null,
  on(){try{const s=navigator.audioSession;if(s&&s.type!=='playback'){this.prev=s.type;s.type='playback'}}catch(e){}},
  off(){try{const s=navigator.audioSession;if(s&&this.prev!=null){if(s.type==='playback')s.type=this.prev;this.prev=null}}catch(e){}}};
document.addEventListener('play',e=>{if(e.target instanceof HTMLMediaElement)LSES.on()},true);
document.addEventListener('pause',e=>{if(e.target instanceof HTMLMediaElement&&!(audio&&!audio.paused)&&![...document.querySelectorAll('audio')].some(a=>!a.paused))LSES.off()},true);
addEventListener('pagehide',()=>LSES.off());
let A={},ui={part:0,mode:'exam',start:0,end:0,tick:0,audioEnded:false,cur:0,w:{}},RESULT=null;
/* ALL = the student's saved results, newest first (api-ielts v2's imy: with their answers; the old server's ime: the newest 20, no answers);
   V2 = imy answered; FL = the flagged questions {n:1}; LAST = the attempt being reviewed / redone; OPEN = the questions open in a redo;
   RST = what happened to this result's save (V2, IEL-01: rcptHTML) */
let ALL=[],V2=false,FL={},LAST=null,OPEN=new Set(),RST='local';   /* V2: RST = what happened to this result (rcptHTML) */

function toast(m,ms){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),ms||2600)}
function screen(html){$('#exam').classList.add('hide');const s=$('#screen');s.classList.remove('hide');s.innerHTML=`<div class="card">${html}</div>`}
function brandHTML(){return `<a class="brand" href="./#/me"><img src="${LOGO}" alt="" width="40" height="40"><span>EDUNEST<small>IELTS platformasi</small></span></a>`}
function fail(h,p,link,lt){screen(`${brandHTML()}<h1>${esc(h)}</h1><p class="muted">${esc(p)}</p><a class="btn" href="${link||'./#/login'}">${esc(lt||'Kirish')}</a>`)}

/* decrypt(buf, ik), fetchBin(name, onp): shared/crypt.js */

/* ---------- boot ---------- */
async function boot(){
  if(!T){fail('Test topilmadi','Havola noto‘g‘ri. Bosh sahifadan testni tanlang.','./#/me','Bosh sahifa');return}
  if(DEMO){USER={name:'Mehmon'};try{DOC=await fetch('../demo.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return r.json()})}catch(e){fail('Demo ochilmadi','Internetni tekshirib, sahifani yangilang.','javascript:location.reload()','Qayta urinish');return}
    document.title='EDUNEST IELTS · 3 savollik demo';intro(null);return}
  /* 09.12.2026 (one flow): a test with Tahlil olami opens there (#<id>, /review and /redo alike), unless this device holds an attempt
     of it for this player (half-done, or finished and not sent): that one is finished here first. /cert stays here (openCert) */
  if(AN.includes(TID)&&MODE!=='cert'&&!(S&&oldRun())){location.replace('reading-tahlil.html#'+TID);return}
  if(!S){fail('Avval kiring','Testni ishlash uchun Telegram orqali kiring — 10 soniya.','./#/login','Telegram orqali kirish');return}
  try{sessionStorage.removeItem(ST+'want')}catch(e){}   /* V2: the skill chosen before sign-in has done its job */
  /* api-ielts v2: imy = what ime gives + every own result with its saved answers (the result screen, review, redo); the old server
     (v1) answers imy with 'bad request': then ime, as before */
  const ask=a=>fetch(CLOUD_URL+'?'+new URLSearchParams({action:a,id:S.uid,t:S.t})).then(r=>r.json()).catch(()=>null);
  let me=await ask('imy');V2=!!(me&&me.ok);
  if(me&&me.ok===false&&me.error==='bad request')me=await ask('ime');
  if(!me){/* V2 (IEL-01): no internet, but a finished attempt of this test is kept here: its result opens from this device */
    const a=OB.list(S.uid).filter(x=>x.test===TID&&x.via!=='t'&&Array.isArray(x.pt)).sort((x,y)=>(y.at||0)-(x.at||0))[0];   /* via 't' = made in Tahlil olami: its own page */
    if(a&&!MODE){USER={name:S.name||''};DOC={title:a.title||TID,parts:a.pt.map(([title,from,to])=>({title,from,to})),answers:{},shim:1};reopen(a);return}
    fail('Internet yo‘q','Ulanishni tekshirib, sahifani yangilang.','javascript:location.reload()','Qayta urinish');return}
  if(!me.ok||!me.ik){ls.set('session',null);fail('Qayta kiring','Kirish muddati tugagan. Telegram orqali qayta kiring.');return}
  IK=me.ik;USER=me.user;ALL=(me.results||[]).filter(r=>r&&r.test).sort((x,y)=>(y.at||0)-(x.at||0));
  try{DOC=JSON.parse(new TextDecoder().decode(await decrypt(await fetchBin(T.file),IK)))}catch(e){fail('Yuklanmadi','Testni ochib bo‘lmadi. Sahifani yangilang.','javascript:location.reload()','Qayta urinish');return}
  /* the number students see = the test's place among its skill in TESTS (1–9, as on the home page); the file and its id keep the pack's number;
     a test with its own name shows that name instead (02.12.2026: "December-January Prediction Test 27") */
  {const n=Object.keys(TESTS).filter(k=>TESTS[k].kind===T.kind).indexOf(TID)+1;if(n>0)DOC.title=String(DOC.title).replace(/Test \d+$/,T.name||'Test '+n)}
  document.title='EDUNEST IELTS · '+DOC.title;
  if(MODE){openSaved();return}
  /* V2 (IEL-01): a finished attempt of this test that the server has not confirmed opens its result again, never a new test.
     One the student's saved results already hold (the answer to a send was lost) is removed first. */
  OB.list(S.uid).filter(a=>a.test===TID&&OB.seen(a,ALL)).forEach(a=>OB.drop(S.uid,a.aid));
  const pend=OB.list(S.uid).filter(a=>a.test===TID&&a.via!=='t').sort((x,y)=>(y.at||0)-(x.at||0))[0];
  if(pend){reopen(pend);return}
  const saved=loadState();
  /* 09.12.2026 (one flow): nothing of this player's is left for a Tahlil olami test (its kept attempt was already saved): it goes there */
  if(AN.includes(TID)&&!saved){location.replace('reading-tahlil.html#'+TID);return}
  intro(saved);
}
/* 09.12.2026 (one flow): this device holds an attempt of this test for this player: half-done (loadState), or finished and not yet sent
   (an outbox entry not made in Tahlil olami). The same rule as the loader's and the app's (data.js oldRun) */
function oldRun(){return !!loadState()||OB.list(S.uid).some(a=>a.test===TID&&a.via!=='t')}
/* a test in progress on this device: {A, start, end, F (the flagged questions; a state saved by the old player has none)} */
const stKey=()=>'run:'+S.uid+':'+TID;
function saveState(){if(ui.mode!=='exam'||DEMO)return;ls.set(stKey(),JSON.stringify({A,start:ui.start,end:ui.end,free:ui.free?1:0,F:Object.keys(FL).map(Number).sort((x,y)=>x-y),p:ui.part,c:ui.cur}))}
/* V2 (IEL-02): a state whose time ran out while the page was closed is no longer dropped quietly: its answers are offered for submitting */
function loadState(){try{const s=JSON.parse(ls.get(stKey())||'null');if(s&&s.A&&s.end){s.expired=s.end<=Date.now();if(s.expired&&!Object.keys(s.A).some(k=>String(s.A[k]).trim()))return null;return s}}catch(e){}return null}
const hlPre=()=>ST+'hl:'+(S?S.uid:'guest')+':'+TID+':';   /* the highlights of this test on this device: + the part's number */

function intro(saved){
  if(saved&&saved.expired){expiredScreen(saved);return}
  const L=T.kind==='listening',fr=DEMO||(saved?!!saved.free:retry()),EX=QT()===40;
  const lab=DEMO?'<span class="v2-lab">Bepul demo · kirish shart emas</span>':EX?'<span class="v2-lab">Imtihon formati · 40 savol</span>':`<span class="v2-lab px">Qo‘shimcha mashq · ${QT()} savol (imtihonda 40)</span>`;
  const rules=DEMO?['Bu — haqiqiy testlardagi pleer: matn chapda, savollar o‘ngda (telefonda «Passage / Questions» tugmalari).','Javob bering va «Submit»ni bosing: natija, matndagi dalil va yangi savol ko‘rsatiladi.','Demo natijasi hech qayerga yuborilmaydi va saqlanmaydi.']:[
     ...(fr?[`<b>Qayta urinish: vaqt cheklanmagan</b> — shoshilmang. Sarflagan vaqtingiz yozib boriladi va natijada ko‘rsatiladi${firstMins()?` (1-urinish: ${firstMins()} daqiqa)`:''}. Km faqat birinchi urinishda beriladi.`]:[]),
     ...(L?['Vaqt «Testni boshlash»ni bosganingizdan keyin, audio haqiqatan eshitila boshlaganda boshlanadi. Ovoz chiqmasa — vaqt boshlanmaydi, hech narsa hisoblanmaydi.',
            'Audioni to‘xtatib bo‘lmaydi — xuddi imtihondagidek. Agar audio o‘zi uzilib qolsa (qo‘ng‘iroq, qurilma), to‘xtagan vaqt hisoblanmaydi: «Davom ettirish»ni bosasiz.',
            'Quloqchin taqing va pastdagi «Ovozni tekshirish» bilan ovozni sinab ko‘ring — bu vaqtga kirmaydi.',...(fr?[]:['Audio tugagach, javoblarni tekshirish uchun 2 daqiqa beriladi.'])]
         :[...(fr?[]:['Vaqt 60 daqiqa. Vaqt tugasa, test avtomatik topshiriladi.']),'Pastdagi raqamlar orqali istalgan savolga o‘tasiz.']),
     ...(fr?[]:['Sahifani yopsangiz ham vaqt davom etadi (imtihondagidek). Qaytganingizda javoblaringiz, qism va savol shu qurilmada tiklanadi; vaqt tugagan bo‘lsa, javoblarni topshirish taklif qilinadi.']),
     'Matnni <b>belgilash</b> (highlight) mumkin: so‘zlarni belgilang va «Highlight»ni bosing (telefonda so‘zni bosib turing, keyin suring).',
     'Savolni <b>⚑</b> bilan belgilab qo‘yishingiz mumkin: «Savollar» oynasida bo‘sh va belgilangan savollar ko‘rinadi.',
     `Natija darhol chiqadi: to‘g‘ri javoblar soni${EX?', taxminiy band':''} va har bir savolning to‘g‘ri javobi. Natija avval shu qurilmada saqlanadi, keyin ustozga yuboriladi.`];
  screen(`${brandHTML()}${lab}<h1>${esc(DOC.title)}</h1><p class="muted">${DEMO?'Haqiqiy Reading testidan olingan parcha va 3 ta savol. Telefon raqami yoki kirish shart emas.':L?'Kompyuterdagi IELTS formatida: audio faqat bir marta eshittiriladi.':'Kompyuterdagi IELTS formatida: matn va savollar yonma-yon.'}</p>
   <div class="facts">${DEMO?'<div><b>1</b><small>matn (parcha)</small></div><div><b>3</b><small>savol</small></div><div><b>∞</b><small>vaqt cheklanmagan</small></div>':`<div><b>${DOC.parts.length}</b><small>${L?'qism':'matn'}</small></div><div><b>${QT()}</b><small>savol</small></div>${fr?'<div><b>∞</b><small>vaqt cheklanmagan</small></div>':`<div><b>${L?'~'+(T.min||35):'60'}</b><small>daqiqa</small></div>`}`}</div>
   <ul class="rules">${rules.map(x=>`<li>${x}</li>`).join('')}</ul>
   ${L?'<div id="aload"><small class="muted" id="apct">Audio yuklanmoqda… 0%</small><div class="prog"><i id="abar"></i></div></div><div class="schk hide" id="schk"><button class="btn line" id="sbtn" type="button">🔊 Ovozni tekshirish</button><span>Qisqa signal chalinadi. Vaqtga kirmaydi.</span></div><p class="aerr hide" id="aerr" role="alert"></p>':''}
   <button class="btn wide" id="go" ${L?'disabled':''}>${DEMO?'Demoni boshlash':saved?'Testni davom ettirish':'Testni boshlash'}</button>
   ${saved?'<button class="btn line wide" id="restart" style="margin-top:10px">Boshidan boshlash</button>':''}
   ${DEMO?'<a class="btn line wide" href="./" style="margin-top:10px">Bosh sahifa</a>':''}`);
  $('#go').onclick=()=>L?startL(saved):start(saved);
  if(saved)$('#restart').onclick=()=>confirmRestart(saved);
  if(L)loadAudio();
}
/* V2 (IEL-02): time ran out while the page was closed: the answers are kept and offered, a restart asks first */
function expiredScreen(sv){let n=0;for(const k in sv.A)if(String(sv.A[k]).trim())n++;
  screen(`${brandHTML()}<h1>${esc(DOC.title)}</h1><p class="aerr" role="alert">Vaqt tugagan: sahifa yopiq turganda testning vaqti tugadi.</p>
   <p class="muted">Javoblaringiz shu qurilmada saqlangan (${n} ta javob). Ularni hozir topshirishingiz mumkin — natija vaqt tugagan paytdagi javoblar bo‘yicha hisoblanadi.</p>
   <button class="btn wide" id="xsub">Javoblarni topshirish</button><button class="btn line wide" id="restart" style="margin-top:10px">Boshidan boshlash</button>`);
  $('#xsub').onclick=()=>{A=sv.A||{};FL={};(Array.isArray(sv.F)?sv.F:[]).forEach(q=>{if(q>=1&&q<=QT())FL[q]=1});ui.start=sv.start;ui.end=sv.end;ui.free=!!sv.free;ui.mode='exam';submit(true)};
  $('#restart').onclick=()=>confirmRestart(sv)}
function confirmRestart(sv){let n=0;for(const k in (sv.A||{}))if(String(sv.A[k]).trim())n++;const back=document.activeElement;
  modal(`<h2>Boshidan boshlaysizmi?</h2><p class="muted">Hozirgi javoblaringiz (${n} ta) o‘chadi. «Bekor qilish»ni bossangiz, ular saqlanib qoladi.</p>
    <div class="row2"><button class="btn line" id="mNo">Bekor qilish</button><button class="btn" id="mYes">Ha, boshidan</button></div>`);
  $('#mNo').focus();$('#mNo').onclick=()=>{closeModal();if(back&&back.focus)back.focus()};$('#mYes').onclick=()=>{closeModal();ls.set(stKey(),null);intro(null)}}
/* the test's audio, decrypted on this device once (the exam, and review / redo when the student asks for it) */
async function getAudio(onp){if(!audioUrl){const raw=await decrypt(await fetchBin(DOC.audio,onp),IK);audioUrl=URL.createObjectURL(new Blob([raw],{type:'audio/mpeg'}))}return audioUrl}
async function loadAudio(){
  try{
    await getAudio(p=>{const v=Math.round(p*100),b=$('#abar'),t=$('#apct');if(b)b.style.width=v+'%';if(t)t.textContent='Audio yuklanmoqda… '+v+'%'});
    audio=new Audio(audioUrl);audio.preload='auto';audio.addEventListener('play',()=>LSES.on());audio.addEventListener('pause',()=>{if(audio.paused&&![...document.querySelectorAll('audio')].some(a=>!a.paused))LSES.off()});   /* not in the page: its own listeners */
    /* V2 (IEL-02): ready = the browser really read the file (no "ready" after a timeout any more) */
    const ok=await new Promise(r=>{let d=0;const y=v=>{if(!d){d=1;r(v)}};audio.addEventListener('loadedmetadata',()=>y(true),{once:true});audio.addEventListener('error',()=>y(false),{once:true});setTimeout(()=>y(isFinite(audio.duration)&&audio.duration>0),15000)});
    if(!$('#apct'))return;   /* the intro is gone (submitted / left): nothing to show */
    if(!ok){$('#apct').textContent='Audio tayyor emas';aerr('Audio faylini ochib bo‘lmadi. Test boshlanmadi, hech narsa hisoblanmadi — sahifani yangilang.');return}
    $('#apct').textContent='Audio tayyor ✓';$('#go').disabled=false;$('#schk').classList.remove('hide');$('#sbtn').onclick=soundCheck;
  }catch(e){const t=$('#apct');if(t)t.textContent='Audio yuklanmadi. Sahifani yangilang.'}
}
function aerr(m){const e=$('#aerr');if(!e)return;e.textContent=m;e.classList.toggle('hide',!m)}
/* V2 (IEL-02): the untimed sound check — a short tone made in the browser (no file, no download), never the test's audio */
function soundCheck(){const sp=$('#schk span');
  try{const C=window.AudioContext||window.webkitAudioContext,c=new C();LSES.on();const o=c.createOscillator(),g=c.createGain(),v=+(ls.get('vol')||0.9);
    o.frequency.value=660;g.gain.setValueAtTime(0.0001,c.currentTime);g.gain.exponentialRampToValueAtTime(Math.max(0.02,0.3*v),c.currentTime+0.05);g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+0.9);
    o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+0.95);o.onended=()=>{try{c.close()}catch(e){}LSES.off()};
    sp.textContent='Signal eshitildimi? Eshitilmasa: ovoz balandligi, quloqchin va telefonning «jim» rejimini tekshiring.'}
  catch(e){sp.textContent='Bu brauzerda signal chalib bo‘lmadi. Testni boshlaganda ovoz chiqmasa, vaqt boshlanmaydi.'}}
/* playback is real when the audio's position moves (not just when play() did not fail) */
function heard(a,ms){const t0=a.currentTime;return new Promise(r=>{let d=0;const tu=()=>{if(a.currentTime>t0+0.15)done(true)};
  const done=v=>{if(d)return;d=1;a.removeEventListener('timeupdate',tu);clearTimeout(tm);r(v)};a.addEventListener('timeupdate',tu);const tm=setTimeout(()=>done(a.currentTime>t0+0.15),ms)})}
async function startL(saved){
  const go=$('#go');if(!audio||go.disabled)return;go.disabled=true;const gt=go.textContent;go.textContent='Audio boshlanmoqda…';aerr('');
  audio.volume=+(ls.get('vol')||0.9);
  let at=0;if(saved){at=Math.max(0,(Date.now()-saved.start)/1000);if(isFinite(audio.duration)&&at>=audio.duration){start(saved,{ended:1});return}}
  try{audio.currentTime=at}catch(e){}
  LSES.on();let ok=false;try{await audio.play();ok=await heard(audio,8000)}catch(e){ok=false}
  if(!ok){try{audio.pause()}catch(e){}go.disabled=false;go.textContent=gt;
    aerr(saved?'Audio davom etmadi — ovoz chiqmadi. Qayta bosing; bo‘lmasa, sahifani yangilang.':'Audio boshlanmadi — ovoz chiqmadi. Vaqt boshlanmadi, hech narsa hisoblanmadi. Qayta bosing; bo‘lmasa, sahifani yangilang.');return}
  start(saved,{playing:1});
}

/* ---------- exam ---------- */
function start(saved,o){
  o=o||{};const L=T.kind==='listening';FL={};ui.w={};ui.mode='exam';ui.held=0;
  ui.free=DEMO||(saved?!!saved.free:retry());
  if(saved){A=saved.A||{};ui.start=saved.start;ui.end=saved.end;(Array.isArray(saved.F)?saved.F:[]).forEach(n=>{if(n>=1&&n<=QT())FL[n]=1})}
  else{A={};HL.clear(hlPre());ui.start=Date.now()-(L&&audio?audio.currentTime*1000:0);ui.end=ui.start+(ui.free?30*864e5:(L?((audio&&isFinite(audio.duration)?audio.duration:1970)+DOC.review):DOC.minutes*60)*1000)}   /* a new attempt starts without highlights */
  saveState();
  shell();showPart(saved&&saved.p>=0&&saved.p<DOC.parts.length?saved.p:0);
  if(saved&&saved.c>=1&&saved.c<=QT())goQ(saved.c);   /* V2: back to the question the student was on */
  ui.tick=setInterval(tick,500);tick();
  if(L){watchAudio();if(o.ended)ui.audioEnded=true;banner()}
}
/* the exam's frame (also for review and redo): top bar, the part's title, the passage / questions, the bottom navigator */
function shell(){
  const L=T.kind==='listening',ex=$('#exam');
  $('#screen').classList.add('hide');ex.classList.remove('hide');
  ex.innerHTML=`<div class="top">${brandHTML().replace('./#/me','javascript:void 0')}<span class="who">Test taker: <b>${esc(USER.name)}</b></span>
     <div class="timer" id="timer">--:--</div>
     <div class="tools">${L&&ui.mode==='exam'?`<label class="vol" title="Volume">${IC.vol}<input type="range" id="vol" min="0" max="1" step="0.05" value="${ls.get('vol')||0.9}" aria-label="Volume"></label>`:''}
       <button class="ib" id="optsBtn" aria-label="Options">${IC.gear}</button><button class="ib" id="fsBtn" aria-label="Full screen">${IC.full}</button></div></div>
   <div id="rbar"></div><div id="ban"></div>
   <div class="ptitle" id="ptitle"></div>
   <div class="mtabs ${L?'hide':''}" id="mtabs"><button class="on" data-v="p">Passage</button><button data-v="q">Questions</button></div>
   <div class="body ${L?'':'split'}" id="body">${L?'':'<div class="pane passage" id="pp"></div><div class="divider" id="div" role="separator" aria-label="Resize"></div>'}<div class="pane qs" id="pq"></div></div>
   <div class="nav"><div class="parts" id="parts"></div>
     <button type="button" class="tb" id="flag" aria-pressed="false"><span class="fi" aria-hidden="true">⚑</span><span>Belgilash</span></button>
     <button type="button" class="tb" id="xgrid" aria-label="Savollar">${IC.grid}<span>Savollar</span><b id="xgn"></b></button>
     <div class="arrows"><button class="ib" id="prev" aria-label="Previous">${IC.prev}</button><button class="ib" id="next" aria-label="Next">${IC.next}</button></div><button class="submit" id="sub">${ui.mode==='redo'?'Tekshirish':ui.mode==='review'?'Bosh sahifa':'Submit'}</button></div>`;
  bindTop();renderParts();
}
function bindTop(){
  $('#fsBtn').onclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{})};
  $('#optsBtn').onclick=e=>{e.stopPropagation();toggleOpts()};
  const v=$('#vol');if(v){v.oninput=()=>{if(audio)audio.volume=+v.value;ls.set('vol',v.value)}}
  $('#prev').onclick=()=>stepQ(-1);$('#next').onclick=()=>stepQ(1);
  $('#flag').onclick=flagToggle;$('#xgrid').onclick=qmap;
  $('#sub').onclick=()=>ui.mode==='review'?(DEMO?results2():location.href='./#/me'):ui.mode==='redo'?check():ui.mode==='checked'?location.href='./#/me/xato':confirmSubmit();
  $$('#mtabs button').forEach(b=>b.onclick=()=>{$$('#mtabs button').forEach(x=>x.classList.toggle('on',x===b));$('#body').classList.toggle('show-q',b.dataset.v==='q')});
  const d=$('#div');if(d){let drag=false;d.onpointerdown=e=>{drag=true;d.setPointerCapture(e.pointerId)};d.onpointerup=()=>drag=false;
    d.onpointermove=e=>{if(!drag)return;const r=$('#body').getBoundingClientRect();const p=Math.min(72,Math.max(28,(e.clientX-r.left)/r.width*100));$('#body').style.setProperty('--left',p+'%')}}
}
/* V2 (IEL-02): the interruption rule — the audio stops by itself (a call, the phone, a stall): the clock stops with it, a banner says so,
   and «Davom ettirish» plays on from the same place. Only the exam: our own pause (submit) comes after ui.mode changes. */
function watchAudio(){if(!audio)return;
  audio.onended=()=>{ui.audioEnded=true;ui.held=0;banner();saveState()};
  const stop=()=>{if(ui.mode==='exam'&&!audio.ended&&!ui.audioEnded&&!ui.held){ui.held=ui.hl=Date.now();banner();saveState()}};
  audio.onpause=stop;audio.onwaiting=stop;audio.onerror=stop;audio.onstalled=()=>{if(audio.readyState<3)stop()};
  audio.onplaying=()=>{if(ui.held){shiftHold();ui.held=0;banner();saveState()}}}
function shiftHold(){const d=Date.now()-ui.hl;ui.start+=d;ui.end+=d;ui.hl=Date.now()}
function banner(){if(T.kind!=='listening'||ui.mode!=='exam')return;
  if(ui.held){$('#ban').innerHTML='<div class="banner red" role="alert">Audio to‘xtadi — vaqt ham to‘xtatildi.<button type="button" id="resume">Davom ettirish</button></div>';
    $('#resume').onclick=()=>{LSES.on();audio.play().catch(()=>toast('Audio boshlanmadi. Yana bosing.'))};return}
  $('#ban').innerHTML=ui.audioEnded?(ui.free?'<div class="banner">Audio tugadi. Vaqt cheklanmagan: javoblaringizni tekshirib, tayyor bo‘lsangiz «Submit»ni bosing.</div>':'<div class="banner">Audio tugadi. Javoblaringizni tekshirib chiqing — test vaqt tugaganda avtomatik topshiriladi.</div>'):''}
function tick(){
  if(ui.mode!=='exam')return;
  if(ui.held){shiftHold();const t=$('#timer');t.textContent='⏸ audio to‘xtadi';t.classList.remove('warn');if((ui.hs=(ui.hs||0)+1)%10===0)saveState();return}
  if(ui.free){const el=Math.max(0,Math.round((Date.now()-ui.start)/1000)),t=$('#timer');   /* a 2nd or later try: no limit, the time spent counts up */
    t.textContent='⏱ '+mmss(el)+(T.kind==='listening'&&!ui.audioEnded?' · audio':' · cheklanmagan');t.classList.remove('warn');t.title='Vaqt cheklanmagan';return}const left=Math.max(0,Math.round((ui.end-Date.now())/1000));
  const t=$('#timer');t.textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0')+(T.kind==='listening'&&!ui.audioEnded?' · audio':'');
  t.classList.toggle('warn',left<=300);
  /* quiet reminders at 10, 5 and 1 minute left (as in the Multi-Level mock): a toast, never a sound (the audio may be playing) */
  [[600,'10 daqiqa'],[300,'5 daqiqa'],[60,'1 daqiqa']].forEach(([s,tx])=>{if(left<=s&&left>s-30&&!ui.w[s]){ui.w[s]=1;
    let bl=0;for(let q=1;q<=QT();q++)if(!answered(q))bl++;const fl=Object.keys(FL).length;
    toast(`${tx} qoldi.`+(bl?` ${bl} ta savol bo‘sh.`:'')+(fl?` ${fl} ta belgilangan savolni tekshiring.`:''),6000)}});
  if(left<=0){clearInterval(ui.tick);submit(true)}
}

/* ---------- parts + questions ---------- */
function renderParts(){
  $('#parts').innerHTML=DOC.parts.map((p,i)=>{const nums=[];for(let q=p.from;q<=p.to;q++)nums.push(q);
    return `<div class="part" data-i="${i}"><button data-p="${i}">${p.title}</button><span class="cnt" id="cnt${i}"></span><div class="nums">${nums.map(q=>`<button class="num" data-n="${q}" aria-label="Question ${q}">${q}</button>`).join('')}</div></div>`}).join('');
  $$('#parts [data-p]').forEach(b=>b.onclick=()=>showPart(+b.dataset.p));
  $$('#parts .num').forEach(b=>b.onclick=()=>goQ(+b.dataset.n));
  paintNav();
}
function showPart(i){
  ui.part=i;const p=DOC.parts[i];
  $('#ptitle').innerHTML=`<b>${T.kind==='listening'?p.title.toUpperCase():'READING '+p.title.toUpperCase()}</b><span>${p.sub?esc(p.sub)+' · ':''}Questions ${p.from}–${p.to}</span>`;
  if($('#pp')){$('#pp').innerHTML=p.passage;$('#pp').scrollTop=0}
  $('#pq').innerHTML=p.questions;$('#pq').scrollTop=0;
  $$('.part').forEach(x=>x.classList.toggle('on',+x.dataset.i===i));
  if(!(ui.cur>=p.from&&ui.cur<=p.to))ui.cur=p.from;   /* the current question (⚑ flags it) is in the part on screen */
  wire();if(ui.mode==='review'||ui.mode==='checked')mark();else if(ui.mode==='redo')lockRight();
  paintNav();setCur(ui.cur);HL.scan();
}
function wire(){
  $$('#pq input.gap').forEach(i=>{const n=i.dataset.q;i.placeholder=n;i.value=A[n]||'';
    i.oninput=()=>{A[n]=i.value;saveState();paintNav()};i.onfocus=()=>setCur(+n);
    i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();stepQ(1)}}});
  $$('#pq select[data-k=pick]').forEach(s=>{const n=s.dataset.q;s.value=A[n]||'';s.onchange=()=>{A[n]=s.value;saveState();paintNav()};s.onfocus=()=>setCur(+n)});
  $$('#pq input[type=radio]').forEach(r=>{const n=r.name.slice(1);r.checked=A[n]===r.value;r.onchange=()=>{A[n]=r.value;saveState();paintNav();setCur(+n)}});
  $$('#pq [data-grp]').forEach(box=>{const g=grpOf(+box.dataset.grp.split('-')[0]);if(!g)return;const max=g.q.length;
    const cbs=[...box.querySelectorAll('input[type=checkbox]')];const cur=String(A[g.q[0]]||'').split('');
    cbs.forEach(c=>{c.checked=cur.includes(c.value);c.onchange=()=>{let on=cbs.filter(x=>x.checked);
      if(on.length>max){c.checked=false;on=on.filter(x=>x!==c);toast(max+' tadan ortiq tanlab bo‘lmaydi')}
      const v=on.map(x=>x.value).sort().join('');g.q.forEach(q=>A[q]=v.length>=g.q.indexOf(q)+1?v:'');saveState();paintNav();setCur(g.q[0])}})});
  // the teacher's text says "Drag …" (his original pages used drag-and-drop); here those answers are dropdowns
  if($('#pq select[data-k=pick]')){const tw=document.createTreeWalker($('#pq'),NodeFilter.SHOW_TEXT);let t;const hit=new Set();
    while((t=tw.nextNode()))if(/\bdrag\b/i.test(t.nodeValue)){const e=t.parentElement.closest('p,li,div');if(e)hit.add(e)}
    hit.forEach(e=>{if(!e.querySelector('.tip'))e.insertAdjacentHTML('beforeend',' <small class="tip">(bu yerda: javobni ro‘yxatdan tanlang)</small>')})}
  if(ui.mode!=='exam'&&ui.mode!=='redo')$$('#pq input, #pq select').forEach(x=>x.disabled=true);
}
/* redo: only the wrong questions of the attempt are open; the right ones keep their answers, locked and green */
function lockRight(){
  $$('#pq input, #pq select').forEach(x=>{let ns;
    if(x.type==='checkbox'){const box=x.closest('[data-grp]'),g=box&&grpOf(+box.dataset.grp.split('-')[0]);ns=g?g.q:[]}   /* a set opens whole */
    else ns=[+(x.dataset.q||String(x.name||'').replace(/^q/,''))];
    if(ns.some(n=>OPEN.has(n)))return;
    x.disabled=true;
    if(x.matches('input.gap,select'))x.classList.add('ok-in');
    else if(x.checked){const c=x.closest('label')||x.closest('td');if(c)c.classList.add(c.tagName==='TD'?'key-cell':'key-opt')}})}
function elFor(n){const g=grpOf(n);if(g)return $(`#pq [data-grp="${g.q[0]}-${g.q[g.q.length-1]}"]`);return $(`#pq [data-q="${n}"]`)||$(`#pq [data-n="${n}"]`)||($(`#pq input[name="q${n}"]`)||{}).closest&&$(`#pq input[name="q${n}"]`).closest('tr,[data-k=q],label')}
function partOf(n){return DOC.parts.findIndex(p=>n>=p.from&&n<=p.to)}
function goQ(n,flash){const i=partOf(n);if(i!==ui.part)showPart(i);
  if(window.innerWidth<=860&&T.kind==='reading'){$$('#mtabs button')[1].click()}
  const el=elFor(n);if(el){el.scrollIntoView({behavior:'smooth',block:'center'});const f=el.matches('input,select')?el:el.querySelector('input,select');if(f&&!f.disabled&&(ui.mode==='exam'||ui.mode==='redo'))setTimeout(()=>f.focus({preventScroll:true}),250);
    if(flash){const b=el.closest('[data-k=q],[data-k=row],tr,p,li,[data-grp]')||el;b.classList.remove('xflash');void b.offsetWidth;b.classList.add('xflash');setTimeout(()=>b.classList.remove('xflash'),1900)}}
  setCur(n)}
function setCur(n){ui.cur=n;$$('.num').forEach(b=>b.classList.toggle('now',+b.dataset.n===n));flagBtn()}
function stepQ(d){const n=Math.min(QT(),Math.max(1,(ui.cur||DOC.parts[ui.part].from-(d>0?1:0))+d));goQ(n)}
const answered=n=>isAnswered(A,n);
/* a question's state in the navigator and the grid: answered / empty (exam), right / wrong (review, a checked redo), open / right (redo) */
const qState=n=>ui.mode==='exam'?(answered(n)?'an':''):ui.mode==='redo'?(OPEN.has(n)?(answered(n)?'an':''):'ok'):RESULT&&RESULT.ok?(RESULT.ok[n]?'ok':'bad'):'';
function paintNav(){
  $$('.num').forEach(b=>{const n=+b.dataset.n,s=qState(n);b.classList.toggle('ans',s==='an');b.classList.toggle('right',s==='ok');b.classList.toggle('wrong',s==='bad');b.classList.toggle('fl',ui.mode==='exam'&&!!FL[n])});
  DOC.parts.forEach((p,i)=>{let c=0,k=0;for(let q=p.from;q<=p.to;q++){if(answered(q))c++;if(qState(q)==='ok')k++}const e=$('#cnt'+i);if(e)e.textContent=ui.mode==='exam'?c+' of '+(p.to-p.from+1):k+' / '+(p.to-p.from+1)});
  const g=$('#xgn');if(g){let a=0;for(let q=1;q<=QT();q++)if(answered(q))a++;g.textContent=ui.mode==='exam'?a+'/'+QT():''}
  flagBtn()}
/* ⚑: flag / unflag the current question (kept with the test in progress) */
function flagBtn(){const b=$('#flag');if(!b)return;b.hidden=ui.mode!=='exam';const on=!!FL[ui.cur];b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
  b.setAttribute('aria-label',ui.cur?ui.cur+'-savolni '+(on?'belgilashdan olish':'belgilash'):'Savolni belgilash')}
function flagToggle(){if(ui.mode!=='exam'||!ui.cur)return;const n=ui.cur;if(FL[n])delete FL[n];else FL[n]=1;saveState();paintNav()}
/* "Savollar": all 40 numbers by part (answered / empty / flagged / current; in review right / wrong); a tap opens that question */
function qmap(){
  const ex=ui.mode==='exam',rev=!ex&&ui.mode!=='redo';let a=0,k=0;for(let q=1;q<=QT();q++){if(answered(q))a++;if(qState(q)==='ok')k++}const fl=Object.keys(FL).length;
  const cell=n=>{const s=qState(n);let c=s;if(ex&&FL[n])c+=' fl';if(n===ui.cur)c+=' now';
    return `<button type="button" class="qc ${c}" data-n="${n}" aria-label="${n}-savol: ${s==='ok'?'to‘g‘ri':s==='bad'?'xato':s==='an'?'javob berilgan':'bo‘sh'}${ex&&FL[n]?', belgilangan':''}">${n}</button>`};
  const parts=DOC.parts.map((p,i)=>{const ns=[];for(let q=p.from;q<=p.to;q++)ns.push(q);const d=ns.filter(n=>ex?answered(n):qState(n)==='ok').length;
    return `<div class="qm-p${i===ui.part?' on':''}"><b>${esc(p.title)}<em>${d}/${ns.length}</em></b><div class="qm-g">${ns.map(cell).join('')}</div></div>`}).join('');
  const d=document.createElement('div');d.className='ov qm';
  d.innerHTML=`<div class="md" role="dialog" aria-modal="true" aria-label="Savollar"><div class="qm-h"><h3>Savollar</h3><button type="button" class="qm-x" aria-label="Yopish">✕</button></div>
    <p class="qm-s">${ex?`${a} / ${QT()} javob · ${QT()-a} ta bo‘sh${fl?' · '+fl+' ta belgilangan':''}`:ui.mode==='redo'?`${OPEN.size} ta xato ochiq · ${a-(QT()-OPEN.size)>0?a-(QT()-OPEN.size):0} tasiga javob yozildi`:`✓ ${k} to‘g‘ri · ✗ ${QT()-k} xato`}</p>
    <div class="qm-l">${rev?'<span><i class="qc ok"></i>to‘g‘ri</span><span><i class="qc bad"></i>xato</span>':ui.mode==='redo'?'<span><i class="qc ok"></i>to‘g‘ri</span><span><i class="qc an"></i>javob yozildi</span><span><i class="qc"></i>bo‘sh</span>':'<span><i class="qc an"></i>javob berilgan</span><span><i class="qc"></i>bo‘sh</span><span><i class="qc fl"></i>belgilangan</span>'}</div>
    <div class="qm-b">${parts}</div><p class="qm-tip">${rev?'Raqamni bosing: o‘sha savol va to‘g‘ri javobi ochiladi.':'Raqamni bosing: o‘sha savolga o‘tasiz.'+(ex?' Savolni belgilash uchun pastdagi ⚑ tugmasini bosing.':'')}</p></div>`;
  document.body.appendChild(d);const prev=document.activeElement;
  const close=()=>{d.remove();removeEventListener('keydown',onKey,true);if(prev&&prev.focus)prev.focus({preventScroll:true})};
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();close()}};addEventListener('keydown',onKey,true);
  d.onclick=e=>{if(e.target===d)close()};d.querySelector('.qm-x').onclick=close;
  d.querySelectorAll('.qc[data-n]').forEach(b=>b.onclick=()=>{close();goQ(+b.dataset.n,true)});
  const on=d.querySelector('.qm-p.on');if(on&&on.previousElementSibling)on.scrollIntoView({block:'start'});d.querySelector('.qm-x').focus({preventScroll:true})}

/* ---------- highlighter (hl.js v2, the Multi-Level player's): the passage and the questions, Listening and Reading; kept on this
   device per student, test and part (hlPre() + the part), cleared when a new attempt starts ---------- */
HL.init({ns:ST,root:'#exam',key:()=>S&&DOC&&!$('#exam').classList.contains('hide')&&ui.mode!=='done'?hlPre()+ui.part:null,
  units:'#pp h3,#pp h4,#pp p,#pp li,#pq [data-k=gtitle],#pq p,#pq [data-k=qtext],#pq li,#pq [data-k=row],#pq [data-k=flow],#pq [data-k=mtitle],#pq [data-k=match]>div>div,#pq td,#pq th',
  out:'.reviewbar',skip:'.key,.tip,.qnum,b.qb',top:()=>{const b=$('#body');return b?b.getBoundingClientRect().top:0},
  bottom:()=>{const n=$('#exam .nav');return n?Math.max(0,innerHeight-n.getBoundingClientRect().top):0}});

/* ---------- options ---------- */
function toggleOpts(){let o=$('#opts');if(o){o.remove();return}
  o=document.createElement('div');o.className='opts';o.id='opts';const fs=ls.get('fs')||'16';const dk=document.body.classList.contains('dark');
  o.innerHTML=`<h4>Text size</h4><div class="seg">${[['14','A−'],['16','A'],['18','A+'],['21','A++']].map(([v,l])=>`<button data-fs="${v}" class="${fs===v?'on':''}">${l}</button>`).join('')}</div>
    <h4>Contrast</h4><div class="seg"><button data-c="0" class="${dk?'':'on'}">Light</button><button data-c="1" class="${dk?'on':''}">Dark</button></div>`;
  document.body.appendChild(o);o.onclick=e=>e.stopPropagation();
  o.querySelectorAll('[data-fs]').forEach(b=>b.onclick=()=>{ls.set('fs',b.dataset.fs);applyOpts();toggleOpts();toggleOpts()});
  o.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ls.set('dark',b.dataset.c);applyOpts();toggleOpts();toggleOpts()})}
document.addEventListener('click',()=>{const o=$('#opts');if(o)o.remove()});
function applyOpts(){document.documentElement.style.setProperty('--fs',(ls.get('fs')||'16')+'px');document.body.classList.toggle('dark',ls.get('dark')==='1')}
applyOpts();

/* ---------- submit + scoring ---------- */
function modal(html){const m=$('#modal');m.innerHTML=`<div class="card">${html}</div>`;m.classList.remove('hide');m.onclick=e=>{if(e.target===m)closeModal()}}
function closeModal(){$('#modal').classList.add('hide')}
function confirmSubmit(){let miss=0;for(let q=1;q<=QT();q++)if(!answered(q))miss++;
  modal(`<h2>Testni topshirasizmi?</h2><p class="muted">${miss?`<b>${miss} ta savol</b> javobsiz qoldi. Topshirgandan keyin javoblarni o‘zgartirib bo‘lmaydi.`:'Barcha savollarga javob berdingiz.'}</p>
    <div class="row2"><button class="btn line" id="mNo">Qaytish</button><button class="btn" id="mYes">Topshirish</button></div>`);
  $('#mNo').onclick=closeModal;$('#mYes').onclick=()=>{closeModal();submit(false)}}
/* norm(), isAnswered(), scoreAll(): shared/score.js */
/* 06.12.2026 (Multi-Level §51, the Booster update): a test done before = its 2nd or later try: no time limit, the time spent is recorded
   (the result's mins, as always) and shown on the result next to the first try's */
const retry=()=>ALL.some(x=>x.test===TID);
const firstMins=()=>{const f=ALL.filter(x=>x.test===TID).sort((a,b)=>(a.at||0)-(b.at||0))[0];return f&&+f.mins>0?+f.mins:0};
const mmss=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
function submit(auto){
  if(ui.mode!=='exam')return;   /* V2 (IEL-01): one submit only — a double tap, the clock and the button together */
  clearInterval(ui.tick);ui.mode='done';if(audio){audio.pause()}
  if(ui.held)shiftHold();
  const {ok,raw,parts}=scoreAll(DOC,A);
  /* an attempt submitted after its time ran out (expiredScreen) counts only up to the end of its time */
  const endT=ui.free?Date.now():Math.min(Date.now(),ui.end||Date.now());
  const b=band(T.kind,raw,QT()),mins=Math.round((endT-ui.start)/60000);
  /* km (api-ielts v2, km.ts): 1 km per right answer on a test's FIRST attempt, and only with 20+ of the 40 answered (counted as the
     server counts: a non-empty answer); prev = the latest saved result of the same skill */
  let an=0;for(let q=1;q<=40;q++)if(A[q]!=null&&String(A[q]).trim()!=='')an++;
  RESULT={raw,band:b,ok,parts,mins,auto,an,secs:Math.round((endT-ui.start)/1000),free:!!ui.free,first:!ALL.some(x=>x.test===TID),prev:ALL.find(x=>TESTS[x.test]&&TESTS[x.test].kind===T.kind)||null,F:Object.keys(FL).map(Number)};
  if(DEMO){RST='demo';results2();return}
  RESULT.story=1;   /* /wrapped/ P3: a new result opens its story once (results2 → rstory) */
  /* V2 (IEL-01): the finished attempt is frozen with its own id and kept on this device BEFORE the running state is cleared */
  const a={aid:OB.newId(S.uid,TID),test:TID,at:Date.now(),raw,band:b,parts,mins,ans:Object.assign({},A),ok:Object.keys(ok).filter(n=>ok[n]).map(Number),title:DOC.title,pt:DOC.parts.map(p=>[p.title,p.from,p.to]),secs:RESULT.secs,free:RESULT.free,first:RESULT.first,an,auto:!!auto,F:RESULT.F,st:'local',tries:0};
  RESULT.aid=a.aid;RESULT.a=a;
  const kept=OB.add(S.uid,a);
  if(kept)ls.set(stKey(),null);
  RST=kept?'local':'nostore';
  results2();sendNow();
}
/* a finished attempt the server has not confirmed (page reloaded, phone restarted): its result again, and it is sent again */
function reopen(a){A=Object.assign({},a.ans||{});const sc=DOC.shim?{ok:Object.fromEntries((a.ok||[]).map(n=>[n,true])),parts:a.parts}:scoreAll(DOC,A);ui.mode='done';FL={};(Array.isArray(a.F)?a.F:[]).forEach(n=>FL[n]=1);
  RESULT={raw:+a.raw,band:+a.band,ok:sc.ok,parts:Array.isArray(a.parts)?a.parts:sc.parts,mins:+a.mins||0,auto:!!a.auto,an:+a.an||0,secs:+a.secs||0,free:!!a.free,first:!!a.first,
    prev:ALL.find(x=>TESTS[x.test]&&TESTS[x.test].kind===T.kind)||null,F:a.F||[],aid:a.aid,a};
  RST=a.st==='fail'?'fail':'local';results2();sendNow()}
async function sendNow(){if(DEMO||!RESULT||!RESULT.a)return;
  const ns=RST==='nostore';
  if(navigator.onLine===false){RST=ns?'nostore':'local';paintSaved();return}
  RST='sending';paintSaved();
  /* sent before (a lost answer?): first ask the student's saved results — already there means done, never a second copy */
  if(+RESULT.a.tries>0){const j=await fetch(CLOUD_URL+'?'+new URLSearchParams({action:'imy',id:S.uid,t:S.t})).then(x=>x.json()).catch(()=>null);
    if(j&&j.ok&&OB.seen(RESULT.a,j.results)){OB.drop(S.uid,RESULT.a.aid);RST='ok';paintSaved();return}
    if(!j||!j.ok){RST=j&&j.error==='auth'?'auth':ns?'nostore':'fail';paintSaved();return}}
  const r=await OB.send(S.uid,S.t,RESULT.a,CLOUD_URL);if(r==='busy')return;
  RST=r==='ok'?'ok':r==='auth'?'auth':ns?'nostore':'fail';paintSaved()}
addEventListener('online',()=>{if(RESULT&&RESULT.a&&RST!=='ok'&&RST!=='sending')sendNow()});
/* the receipt: words for every state (never colour alone); "Ustozga yuborildi" only after the server's ok */
const RC={demo:['i','Demo natija','Hech qayerga yuborilmaydi va saqlanmaydi.'],
  local:['💾','Qurilmada saqlandi','Internet bo‘lishi bilan ustozga avtomatik yuboriladi. Sahifani yopsangiz ham natija yo‘qolmaydi.'],
  sending:['↻','Yuborilmoqda…','Natija shu qurilmada ham saqlangan.'],
  ok:['✓','Ustozga yuborildi','Natija profilingizga saqlandi.'],
  fail:['!','Yuborilmadi','Natija shu qurilmada saqlangan. Internetni tekshirib, qayta yuboring.'],
  auth:['!','Yuborilmadi: kirish muddati tugagan','Natija shu qurilmada saqlangan. Qayta kiring — kirgach, u avtomatik yuboriladi.'],
  nostore:['!','Qurilmaga saqlab bo‘lmadi','Brauzer xotirasi yopiq (masalan, maxfiy rejim). Natija yuborilmaguncha sahifani yopmang.']};
function rcptHTML(){const c=RC[RST]||RC.local,bad=/fail|auth|nostore/.test(RST);
  return `<div class="rcpt${RST==='ok'?' ok':bad?' fail':''}" id="saved" role="status" aria-live="polite" tabindex="-1" data-st="${RST}"><i aria-hidden="true">${c[0]}</i><span>${c[1]}<small>${c[2]}</small></span>${RST==='fail'||RST==='nostore'?'<button class="btn ink" id="resend" type="button">Qayta yuborish</button>':RST==='auth'?'<a class="btn ink" href="./#/login">Qayta kirish</a>':''}</div>`}
function paintSaved(){const s=$('#saved');if(!s)return;const f=s.contains(document.activeElement);s.outerHTML=rcptHTML();const n=$('#saved');if(f&&n)n.focus();
  const b=$('#resend');if(b)b.onclick=()=>{b.disabled=true;sendNow()};const x=$('#nxAct');if(x)x.innerHTML=nxAct();const y=$('#anAct');if(y)y.innerHTML=anAct()}
/* the next band up and how many more right answers it needs (null at the top band) */
function nextBand(k,raw){const b=band(k,raw,QT());for(let r=raw+1;r<=QT();r++){const x=band(k,r,QT());if(x>b)return {b:x,n:r-raw}}return null}
/* /wrapped/ P3: three pieces the result screen and its story (rstory) both use, so that they always say the same */
/* the change against the last result of the same skill: only between two 40-question tests ({pb, d} or null) */
function bandDiff(r){if(QT()!==40||DEMO||!r.prev||EXT.includes(r.prev.test)||r.prev.test===undefined||!isFinite(+r.prev.band))return null;
  const pb=+r.prev.band;return {pb,d:Math.round((r.band-pb)*10)/10}}
/* the result's one line of advice, by the share of right answers (pc, 0-100) */
function rmsg(pc){return pc>=80?'Kuchli natija. Qolgan xatolarni dalil bilan tahlil qiling.':pc>=60?'Yaxshi asos. Eng ko‘p xato qilingan qismdan boshlang.':pc>=40?'Xatolarni javob va dalil bilan ko‘rib chiqing — eng tez o‘sish yo‘li shu.':'Boshlanish nuqtasi shu. Har bir xatoni javob bilan birga ko‘rib chiqing.'}
/* the part with the most wrong answers (the first of equal ones): {i, t, w} */
function worstPart(wrong){return DOC.parts.map((p,i)=>({i,t:p.title,w:wrong.filter(n=>n>=p.from&&n<=p.to).length})).sort((a,b)=>b.w-a.w)[0]}
/* the result screen (as on Multi-Level): the band ring, what the next band needs, the parts (a tap opens that part's answers), the change
   against the last result of the same skill, km (api-ielts v2 only), then review / Xatolarim / certificate / home */
/* V2 (I2-03): three layers — the summary (raw x/N first; a band only where the 40-question tables apply, said to be an estimate of
   the skill, not Overall; the receipt), the parts (answered, right, flagged), then what to repair first and one next step (I2-04) */
function results2(){
  const r=RESULT,L=T.kind==='listening',N=QT(),EX=N===40&&!DEMO,SKL=L?'Listening':'Reading',pc=Math.round(r.raw/N*100);
  const wrong=[];for(let n=1;n<=N;n++)if(!r.ok[n])wrong.push(n);
  const RS=!DEMO&&typeof Story!=='undefined'&&typeof Cards!=='undefined';   /* /wrapped/ P3: the result story (rstory), never for the demo */
  const lab=DEMO?'<span class="v2-lab">Demo · 3 savol</span>':EX?'<span class="v2-lab">Imtihon formati · 40 savol</span>':`<span class="v2-lab px">Qo‘shimcha mashq · ${N} savol</span>`;
  const bd=DEMO?'':EX?`<div class="v2-bd"><b>${r.band.toFixed(1)}</b><small>${SKL} band<br>taxminiy</small></div>`:`<div class="v2-bd"><b>~${r.band.toFixed(1)}</b><small>mashq bahosi<br>rasmiy emas</small></div>`;
  const est=DEMO?'3 ta savol bilan band ball hisoblanmaydi — bu faqat pleer va tahlilni ko‘rsatish uchun.'
    :EX?`Taxminiy <b>${SKL} band</b> (40 savollik jadval bo‘yicha) — bu bitta ko‘nikma bahosi, Overall band emas va rasmiy IELTS natijasi emas.`
    :`Bu to‘plamda ${N} ta savol bor (imtihonda 40 ta). Asosiy natija — <b>${r.raw}/${N}</b>. Mashq bahosi 40 savolga moslab hisoblangan; u rasmiy band emas.`;
  /* the change against the last result: only between two 40-question tests of the same skill */
  let pv='';const bdf=bandDiff(r);if(bdf){const {pb,d}=bdf;
    pv=`<span class="pv${d>0?' up':d<0?' dn':''}">${d>0?'▲ +'+d.toFixed(1):d<0?'▼ −'+(-d).toFixed(1):'= 0'} · oldingi ${SKL}: ${pb.toFixed(1)}</span>`}
  const nb=EX?nextBand(T.kind,r.raw):null;
  const rows=DOC.parts.map((p,i)=>{const of=p.to-p.from+1,k=r.parts[i]||0,q=Math.round(k/of*100),c=q>=80?'var(--ok)':q>=50?'#D99A00':'var(--bad)';
    let an=0,fl=0;for(let n=p.from;n<=p.to;n++){if(isAnswered(A,n))an++;if((r.F||[]).includes(n))fl++}
    return `<button type="button" class="x2-pr" data-p="${i}"><span><b>${esc(p.title)}</b><small>${p.from}–${p.to} · ${an}/${of} javob berilgan${fl?` · ⚑ ${fl}`:''}</small></span><span class="x2-pb"><i style="width:${q}%;background:${c}"></i></span><em>${k}/${of}<small>${q}%</small></em></button>`}).join('');
  const km=DEMO||!V2?'':r.first?(r.an>=20?`<b>+${r.raw} km</b> Hafta poygasi va Umumiy marafonga qo‘shiladi.`:`Bu urinish uchun km berilmaydi: kamida 20 ta savolga javob berish kerak (${r.an} ta javob berildi).`):'Bu test uchun km faqat birinchi urinishda beriladi.';
  const msg=rmsg(pc);
  const n0=wrong[0],ev=n0&&evOf(n0);
  const fix=!wrong.length?'<div class="v2-fix"><h3>Xato yo‘q</h3><p>Barcha savollarga to‘g‘ri javob berdingiz.</p></div>'
    :`<div class="v2-fix"><span class="tag">Birinchi tuzatiladigan xato</span><h3>${n0}-savol</h3><p>${ev?'Javobingiz, to‘g‘ri javob, matndagi dalil va chalg‘ituvchi javob izohi bilan.':'Javobingiz va to‘g‘ri javob bilan.'+(L?' Audioni qayta tinglab, javob aytilgan joyni toping.':' Matndan javob yozilgan joyni toping.')}</p><button class="btn ink" type="button" id="fix1">${n0}-savolni ko‘rish</button></div>`;
  const nx=DEMO?'':nextStep(r,wrong);
  /* 09.12.2026: the Reading analysis of this test (AN), opened from the server's copy of the attempt: only once the server has it */
  const an=!DEMO&&V2&&AN.includes(TID)?`<div class="v2-fix"><span class="tag">Reading tahlili</span><h3>Tahlil olami</h3><p>Har bir xato alohida kartada: matndagi dalil gap, savol va matndagi so‘z juftlari, tuzoq va yana bir urinish. Oxirida — sinonim o‘yini.</p><span id="anAct">${anAct()}</span></div>`:'';
  const demoNext=!DEMO?'':`<div class="v2-fix"><span class="tag">Yangi savol · xuddi shu ko‘nikma (TRUE / FALSE / NOT GIVEN)</span><h3>Yana bitta savol</h3><p>Xatoni ko‘rib chiqqach, shu ko‘nikmani boshqa savolda sinab ko‘ring.</p><button class="btn ink" type="button" id="fresh">Yangi savolni ochish</button></div>
    <div class="v2-fix"><h3>To‘liq testni tanlang</h3><p>Kirish Telegram orqali — taxminan 10 soniya, parol kerak emas. Kirgach, tanlagan bo‘limingiz ochiladi.</p><div class="v2-pick"><a href="./#/login/listening">Listening<small>40 savollik testlar · audio bilan</small></a><a href="./#/login/reading">Reading<small>40 savollik testlar · 60 daqiqa</small></a></div></div>`;
  screen(`${brandHTML()}${lab}<h1>${esc(DOC.title)} — natija</h1>${RS?'<button class="btn line" type="button" id="rsAgain">Hikoyani qayta ko‘rish</button>':''}
    <div class="v2-hero"><div class="v2-main"><span class="v2-raw">${r.raw}<small> / ${N}</small></span><small>to‘g‘ri javob${r.auto?' · vaqt tugadi':''}</small>${pv?'<br>'+pv:''}<p class="v2-est">${est}</p></div>${bd}</div>
    ${rcptHTML()}
    <p class="x2-tm">⏱ Sarflangan vaqt: <b>${Math.floor(r.secs/60)} daqiqa ${r.secs%60} soniya</b>${r.free&&!DEMO?' · vaqt cheklanmagan urinish':''}${r.free&&!DEMO&&firstMins()?` · 1-urinish: ${firstMins()} daqiqa`:''}</p>
    ${EX?`<p class="x2-nx">${nb?`Band ${nb.b.toFixed(1)} uchun yana <b>${nb.n} ta</b> to‘g‘ri javob kerak.`:'Eng yuqori band: 9.0. Barakalla!'}</p>`:''}
    <p class="x2-msg">${msg}</p>
    ${fix}${demoNext}${an}
    <div class="x2-box"><h3>Qismlar bo‘yicha</h3>${rows}</div>
    ${nx}
    ${km?`<p class="x2-km">${km}</p>`:''}
    ${DOC.shim?'<p class="x2-msg">Javoblarni ko‘rib chiqish uchun internet kerak: internet qaytgach sahifani yangilang.</p>':''}
    <div class="row2"${DOC.shim?' hidden':''}><button class="btn ink" id="rv">Javoblarni ko‘rib chiqish</button>${V2&&!DEMO?'<a class="btn line" href="./#/me/xato">Xatolarim</a>':''}</div>
    ${DEMO?'<a class="btn line wide" href="./">Bosh sahifa</a>':`<button class="btn wide certb" id="cert">Sertifikatni olish</button><a class="btn line wide" href="./#/me">Bosh sahifa</a>`}`);
  $('#screen .card').classList.add('res');
  $('#rv').onclick=()=>review(0);const c=$('#cert');if(c)c.onclick=certificate;
  const f=$('#fix1');if(f){if(DOC.shim)f.hidden=true;else f.onclick=()=>review(partOf(n0),n0)}
  const fr=$('#fresh');if(fr)fr.onclick=fresh;
  $$('#screen .x2-pr').forEach(b=>{if(DOC.shim)b.disabled=true;else b.onclick=()=>review(+b.dataset.p)});
  paintSaved();
  /* /wrapped/ P3: "Hikoyani qayta ko‘rish", and the story by itself once per new result (submit's RESULT.story; never on the way back
     from the review or for an attempt reopened from this device) */
  const ra=$('#rsAgain');if(ra)ra.onclick=()=>rstory();
  if(r.story){r.story=0;if(RS)rstory()}
}
/* V2 (I2-04): one next step from this attempt's own evidence, said to be a suggestion from one attempt (no trend from other formats) */
function nextStep(r,wrong){
  const per=worstPart(wrong);
  const ids=Object.keys(TESTS).filter(k=>TESTS[k].kind===T.kind&&k!==TID),done=new Set(ALL.map(x=>x.test));
  const nt=ids.find(k=>!done.has(k)&&!EXT.includes(k))||ids.find(k=>!done.has(k));
  let h,p,act;
  if(!wrong.length){h='Keyingi test';p='Bu testda xato yo‘q: shu ko‘nikmada yangi test ishlang.';act=nt?`<a class="btn ink" href="test.html#${nt}">Yangi testni boshlash</a>`:''}
  else{h=`${wrong.length} ta xato ustida ishlash`;p=`Eng ko‘p xato: ${esc(per.t)} (${per.w} ta). Faqat xato savollar ochiladi, vaqt yo‘q, natija o‘zgarmaydi.`;
    act=`<span id="nxAct">${nxAct()}</span>`}
  return `<div class="v2-fix"><span class="tag">Keyingi qadam · tavsiya</span><h3>${h}</h3><p>${p}</p>${act}<span class="v2-pmeta">Tavsiya shu bitta urinishdagi xatolar asosida — umumiy darajangiz haqida xulosa emas.</span></div>`}
/* the redo opens the server's copy of the attempt: only once the server has it */
const nxAct=()=>RST==='ok'||!RESULT.a?`<a class="btn ink" href="test.html#${TID}/redo">Xatolarni qayta ishlash</a>`:'<small class="v2-pmeta">Natija ustozga yuborilgach ochiladi.</small>';
const anAct=()=>RST==='ok'||!RESULT.a?`<a class="btn ink" href="reading-tahlil.html#${TID}">Tahlil olamini ochish</a>`:'<small class="v2-pmeta">Natija ustozga yuborilgach ochiladi.</small>';
/* V2 (I2-03): the evidence of question n, from the test file itself (DOC.evid, inside the encrypted .bin; 09.12.2026: never in a public
   plain file, as the quotes and explanations give the answers away), or null */
const evOf=n=>(DOC.evid||{})[n]||null;
/* the demo's fresh question: another question of the same skill, never one of the three */
function fresh(){const f=DOC.fresh,e=f.ev||null,back=document.activeElement;
  modal(`<h2>Yangi savol</h2><p class="muted">Matn o‘sha — «Martello Towers» parchasi. Bu savol demodagi 3 ta savoldan boshqa.</p><div class="fq">${f.html}</div><div id="fres" aria-live="polite"></div>
    <div class="row2"><button class="btn line" id="mNo" type="button">Yopish</button><button class="btn" id="mYes" type="button">Tekshirish</button></div>`);
  $('#modal input').focus();$('#mNo').onclick=()=>{closeModal();if(back&&back.focus)back.focus()};
  $('#mYes').onclick=()=>{const c=$(`#modal input[name="q${f.n}"]:checked`);if(!c){toast('Javobni tanlang');return}const ok=f.ans.some(a=>norm(a)===norm(c.value));
    $('#fres').innerHTML=`<div class="evbox"><b>${ok?'✓ To‘g‘ri':'✗ Noto‘g‘ri'} — to‘g‘ri javob: ${esc(f.ans[0])}</b>${e?`<b>Dalil (matndan)</b><q>${esc(e.ev[0])}</q><b>Nega</b>${esc(e.why)}<b>Chalg‘ituvchi javob</b>${esc(e.trap)}<span class="draft">Izoh qoralama — ustoz hali tekshirmagan.</span>`:''}</div>`}}
/* ---------- /wrapped/ P3 (13.12.2026, plan 4.4): the result story ----------
   7 screens on var/story.js over the result screen: Test tugadi · the band (a practice set: its raw score) · the time · the strongest part
   · the part with the most mistakes and its first mistake card (var/cards.js) · the receipt · the next band. It opens by itself once per
   new result and again with "Hikoyani qayta ko‘rish"; ×, Esc and "Batafsil natija" close it onto the result screen, whose numbers it
   repeats (bandDiff, rmsg, worstPart, nextBand). Sound and vibration (FEEL) only while it is open: Story.open's feel option switches
   FEEL on after the tap that opened it is over (so that tap plays nothing) and off when it closes, so a tap in a test never plays
   anything (this page never starts FEEL itself: build.py refuses it) */
const RS_BG={night:'#0B0D14',cream:'#F6F1E7',listening:['#7B3FE4','#5B27BF'],reading:['#0F6B6E','#0F6B6E']};   /* [screens 4 and 7,
   screen 2 and the card]: Reading's own #178A8E is too light under small white text, so its deep colour on all three */
function rstory(){if(DEMO||!RESULT||!DOC||typeof Story==='undefined'||typeof Cards==='undefined'||typeof MCQ==='undefined')return;
  const r=RESULT,L=T.kind==='listening',N=QT(),EX=N===40,SKL=L?'Listening':'Reading',C=RS_BG[L?'listening':'reading'],pc=Math.round(r.raw/N*100);
  const wrong=[];for(let n=1;n<=N;n++)if(!r.ok[n])wrong.push(n);
  const kick=t=>`<p class="story-kick" data-in>${t}</p>`,hh=t=>`<h2 class="story-h" data-in>${t}</h2>`,pp=t=>`<p class="story-p" data-in>${t}</p>`,stk=t=>`<p data-in><span class="w-stk">${t}</span></p>`;
  const dt=new Date(r.a&&r.a.at||Date.now()),day=String(dt.getDate()).padStart(2,'0')+'.'+String(dt.getMonth()+1).padStart(2,'0')+'.'+dt.getFullYear();
  /* 2: the band and its change against the last result of the same skill; a practice set: its raw score, never a band */
  let s2;
  if(EX){const b=r.band.toFixed(1),bd=bandDiff(r);
    s2=kick(SKL+' band · taxminiy')+`<p class="story-num" data-in data-count="${b}">${b}</p>`
      +(bd?`<p data-in><span class="w-stk"><span aria-hidden="true">${bd.d>0?'▲':bd.d<0?'▼':'='}</span> ${bd.d>0?'+'+bd.d.toFixed(1):bd.d<0?'−'+(-bd.d).toFixed(1):'0'}</span></p>`+pp(`oldingi ${SKL}: ${bd.pb.toFixed(1)}`):'')}
  else s2=kick(`Qo‘shimcha mashq · ${N} savol`)+`<p class="story-num" data-in data-count="${r.raw}/${N}">${r.raw}/${N}</p>`+pp('mashq bahosi · rasmiy emas');
  /* 3: the time used against the time allowed (a retry has none) */
  const lim=(+T.min||0)*60,used=mmss(r.secs);
  let s3=kick('Vaqt')+`<p class="story-num" data-in data-count="${used}">${used}</p>`;
  if(r.free)s3+=pp('Vaqt cheklanmagan urinish');
  else if(lim>0)s3+=`<div class="rs-time" data-in role="img" aria-label="${used} / ${mmss(lim)}"><i style="width:${Math.min(100,Math.round(r.secs/lim*100))}%"></i><span>${mmss(lim)}</span></div>`;
  if(r.auto)s3+=stk('Vaqt tugadi');
  else if(!r.free&&lim>0&&lim-r.secs>=300)s3+=pp('Vaqt qoldi — javoblarni tekshirishga ishlating');
  /* 4: the part with the highest share right (the first of equal ones) */
  const best=DOC.parts.map((p,i)=>{const of=p.to-p.from+1,k=r.parts[i]||0;return {i,t:p.title,of,k,q:Math.round(k/of*100)}}).sort((a,b)=>b.q-a.q)[0];
  const s4=kick('Eng kuchli qism')+`<p class="story-num" data-in><span data-count="${best.q}">${best.q}</span><small class="story-u">%</small></p>`+hh(esc(best.t))+pp(`${best.of} tadan ${best.k} tasi to‘g‘ri`);
  /* 5: the part with the most mistakes, how many, and its first mistake as a card (the front) with the way to it in the review; no card
     without the test file (an attempt reopened offline: DOC.shim) */
  let s5,snd5='';
  if(!wrong.length){s5=hh('Xato yo‘q')+stk('Mukammal')+pp('Barcha savollarga to‘g‘ri javob berdingiz.');snd5='celebrate'}
  else{const w=worstPart(wrong),p=DOC.parts[w.i],n0=wrong.find(n=>n>=p.from&&n<=p.to);let x=null;
    if(!DOC.shim)try{x=MCQ.wrongOf(DOC,{ans:A}).find(o=>o.n===n0)||null}catch(e){x=null}
    s5=kick('Eng ko‘p xato')+hh(esc(p.title))+pp(w.w+' ta xato')
      +(x?`<div data-in>${Cards.mc(x,{c:C[1],part:p.title})}</div><p data-in><button class="mc-btn" type="button" data-rs-q="${n0}">Shu savolni ko‘rish</button></p>`:'')}
  /* 6: the receipt of every question (a "Choose TWO" set's letters on each of its questions); a wrong row opens the review there */
  const parts=DOC.parts.map((p,i)=>{const rows=[];for(let n=p.from;n<=p.to;n++){const g=MCQ.grpOfQ(DOC,n);let a=A[n];if((a==null||a==='')&&g)a=A[g.q[0]];rows.push({n,a:MCQ.tidy(a),ok:!!r.ok[n]})}
    return {label:(i+1)+'-qism',rows,sub:(r.parts[i]||0)+'/'+(p.to-p.from+1)}});
  const s6=`<div class="story-scroll">${Cards.rc({parts,tot:r.raw+'/'+N,band:EX?r.band.toFixed(1):'',go:!DOC.shim})}</div>`;
  /* 7: what the next band needs (or the top band), the result's advice and the share card (P4, plan 3.2/4.4: the story-size card at 55%,
     "Ulashish" only where navigator.share exists, "Yuklab olish", "Ismimni ko‘rsatish" off by default and not saved) */
  const nb=EX?nextBand(T.kind,r.raw):null;
  const s7=kick(EX?'Keyingi band':'Keyingi qadam')+(EX?hh(nb?`Band ${nb.b.toFixed(1)} uchun yana ${nb.n} ta to‘g‘ri javob`:'Eng yuqori band: 9.0. Barakalla!'):'')+pp(rmsg(pc))
    +`<div class="sh" data-in><div class="sh-prev"></div><div class="sh-acts">${navigator.share?'<button class="sh-btn" type="button" data-rs-share>Ulashish</button>':''}<button class="sh-btn line" type="button" data-rs-dl>Yuklab olish</button></div><label class="sh-tg"><input type="checkbox" data-rs-name>Ismimni ko‘rsatish</label></div>`
    +'<p data-in><button class="sh-btn line" type="button" data-rs-close>Batafsil natija</button></p>';
  Story.open({label:'Natija hikoyasi',opener:$('#rsAgain'),feel:{ns:ST},screens:[
    {bg:RS_BG.night,html:kick('Test tugadi')+stk(SKL)+hh(esc(DOC.title))+pp(day)+pp('Keling, natijangizni ko‘ramiz')},
    {bg:C[1],html:s2,sound:EX&&r.band>=7?'complete':'success'},{bg:RS_BG.night,html:s3},{bg:C[0],html:s4},
    {bg:RS_BG.night,html:s5,sound:snd5},{bg:RS_BG.cream,html:s6,light:true},{bg:C[0],html:s7}]});
  const st=document.querySelector('.story');if(!st)return;
  const fn=`EDUNEST-IELTS-${TID}-natija.png`;let shN=false;
  const paint=()=>Share.card('story',{skill:T.kind,band:EX?r.band:null,raw:r.raw,total:N,time:used,strong:best?(best.i+1)+'-QISM':'',name:shN?Share.who(USER.name):'',logo:LOGO})
    .then(cv=>{const b=st.querySelector('.sh-prev');if(b){cv.setAttribute('role','img');cv.setAttribute('aria-label','Mening natijam');b.replaceChildren(cv)}return cv});
  let shP=paint();
  const dl=cv=>{const a=document.createElement('a');a.href=cv.toDataURL('image/png');a.download=fn;document.body.appendChild(a);a.click();a.remove()};
  st.addEventListener('change',e=>{if(e.target.matches('[data-rs-name]')){shN=e.target.checked;shP=paint()}});
  st.addEventListener('click',async e=>{if(e.target.closest('[data-rs-dl]')){dl(await shP);return}
    if(e.target.closest('[data-rs-share]')){const cv=await shP;try{const b=await new Promise(z=>cv.toBlob(z,'image/png')),f=new File([b],fn,{type:'image/png'});
      if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f],title:'EDUNEST IELTS natijasi'});else dl(cv)}catch(er){}}});
  st.addEventListener('click',e=>{const b=e.target.closest('[data-rs-q],button.rc-bad[data-q],[data-rs-close]');if(!b)return;
    const n=+(b.dataset.rsQ||b.dataset.q||0);Story.close();if(n&&!DOC.shim)review(partOf(n),n)});
}
/* ---------- certificate (same layout as Multi-Level) ---------- */
async function certificate(){
  const r=RESULT,W=2000,H=1414,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
  try{await document.fonts.load('800 80px Onest');await document.fonts.load('500 40px Onest')}catch(e){}
  const F=(w,sz)=>`${w} ${sz}px Onest, system-ui, sans-serif`;
  x.fillStyle='#fff';x.fillRect(0,0,W,H);
  x.fillStyle='#141B2D';x.fillRect(0,0,W,26);x.fillRect(0,H-26,W,26);
  x.fillStyle='#E3101F';x.fillRect(0,26,W,10);x.fillRect(0,H-36,W,10);
  x.strokeStyle='#DCE1EA';x.lineWidth=3;x.strokeRect(70,90,W-140,H-180);
  const logo=new Image();logo.src=LOGO;await new Promise(z=>{logo.onload=z;logo.onerror=z});
  try{x.drawImage(logo,W/2-70,150,140,140)}catch(e){}
  x.textAlign='center';x.fillStyle='#E3101F';x.font=F(800,40);x.fillText('EDUNEST ACADEMY · IELTS',W/2,350);
  x.fillStyle='#141B2D';x.font=F(800,150);x.fillText('SERTIFIKAT',W/2,510);
  x.fillStyle='#5A6378';x.font=F(500,44);x.fillText('Ushbu sertifikat',W/2,610);
  let nm=USER.name||'',sz=120;x.font=F(800,sz);while(x.measureText(nm).width>W-360&&sz>60){sz-=6;x.font=F(800,sz)}
  x.fillStyle='#141B2D';x.fillText(nm,W/2,750);
  x.fillStyle='#E3101F';x.fillRect(W/2-260,785,520,6);
  x.fillStyle='#5A6378';x.font=F(500,44);x.fillText('ga',W/2,860);
  /* the test's name: 58 px, smaller when a long name would not fit the frame (02.12.2026: "December-January Prediction Test 27") */
  const tt=`“IELTS ${DOC.title}”`;let ts=58;x.font=F(800,ts);while(x.measureText(tt).width>W-360&&ts>30){ts-=2;x.font=F(800,ts)}
  x.fillStyle='#141B2D';x.fillText(tt,W/2,950);
  x.fillStyle='#5A6378';x.font=F(500,44);x.fillText('sinov testini to‘liq topshirgani uchun beriladi.',W/2,1020);
  const d=new Date(r.day||Date.now()),dt=String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear();   /* day: openCert's saved attempt; else today */
  const EXc=QT()===40,SKc=T.kind==='listening'?'Listening':'Reading';
  x.fillStyle='#141B2D';x.font=F(700,40);x.fillText((EXc?[`${SKc} band ${r.band.toFixed(1)} (taxminiy)`,`To‘g‘ri javoblar: ${r.raw} / 40`,dt]:[`To‘g‘ri javoblar: ${r.raw} / ${QT()}`,'qo‘shimcha mashq',dt]).join('   ·   '),W/2,1105);
  /* V2 (IEL-03): the certificate says what it is: unofficial, one skill, not Overall */
  x.fillStyle='#5A6378';x.font=F(600,30);x.fillText('Norasmiy mashq natijasi · rasmiy IELTS natijasi emas · Overall band emas',W/2,1160);
  x.textAlign='left';x.fillStyle='#141B2D';x.font=F(800,44);x.fillText("A'zamjon Toxirov",150,1250);
  x.fillStyle='#5A6378';x.font=F(500,34);x.fillText('C1 o‘qituvchi, EDUNEST Academy',150,1298);
  x.strokeStyle='#141B2D';x.lineWidth=3;x.beginPath();x.moveTo(150,1195);x.lineTo(620,1195);x.stroke();
  x.textAlign='right';x.fillStyle='#5A6378';x.font=F(500,34);x.fillText('Sertifikat raqami',W-150,1250);
  x.fillStyle='#141B2D';x.font=F(800,44);x.fillText(`EDN-${S.uid}-${TID.toUpperCase()}`,W-150,1298);
  const url=cv.toDataURL('image/png'),fn=`EDUNEST-IELTS-${TID}-sertifikat.png`;
  modal(`<h2>Tabriklaymiz!</h2><p class="muted" style="margin:4px 0 0">Sertifikatingiz tayyor. Uni yuklab oling yoki do‘stlaringizga ulashing.</p><img class="certimg" src="${url}" alt="Sertifikat">
    <div class="row2"><button class="btn line" id="cClose">Yopish</button>${navigator.share?'<button class="btn ink" id="cShare">Ulashish</button>':''}<button class="btn" id="cDl">Yuklab olish</button></div>`);
  $('#modal .card').classList.add('cert');
  $('#cClose').onclick=closeModal;
  $('#cDl').onclick=()=>{const a=document.createElement('a');a.href=url;a.download=fn;document.body.appendChild(a);a.click();a.remove()};
  const sh=$('#cShare');if(sh)sh.onclick=async()=>{try{const b=await (await fetch(url)).blob();const f=new File([b],fn,{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f],title:'EDUNEST IELTS sertifikati'});else $('#cDl').click()}catch(e){}};
  confetti();
}
function confetti(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const cv=document.createElement('canvas');cv.className='confetti';document.body.appendChild(cv);const W=cv.width=innerWidth*devicePixelRatio,H=cv.height=innerHeight*devicePixelRatio;const x=cv.getContext('2d');
  const cols=['#E3101F','#141B2D','#F5B700','#1FA35C','#FFFFFF'];const P=Array.from({length:120},()=>({x:W/2+(Math.random()-.5)*W*.2,y:H*.38,vx:(Math.random()-.5)*W*.022,vy:-Math.random()*H*.02-H*.006,s:(6+Math.random()*8)*devicePixelRatio,c:cols[Math.random()*cols.length|0],r:Math.random()*6,vr:(Math.random()-.5)*.3}));
  let f=0;(function tick(){x.clearRect(0,0,W,H);P.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=H*.0009;p.r+=p.vr;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);x.restore()});
    if(++f<110)requestAnimationFrame(tick);else cv.remove()})()}
/* review right after the test (part i): read-only, the right answers shown; "Natija" goes back to the result screen */
function review(i,n){
  ui.mode='review';$('#screen').classList.add('hide');$('#exam').classList.remove('hide');
  /* V2 (IEL-03): a band only for a 40-question test, never for the demo */
  $('#timer').textContent=RESULT.raw+' / '+QT()+(QT()===40&&!DEMO?' · Band '+RESULT.band.toFixed(1):'');$('#timer').classList.remove('warn');$('#ban').innerHTML='';
  $('#sub').textContent=DEMO?'Natija':'Bosh sahifa';
  $('#rbar').innerHTML=`<div class="reviewbar"><span>Ko‘rib chiqish rejimi</span>${T.kind==='listening'&&audioUrl?`<audio controls src="${audioUrl}"></audio>`:''}<button class="btn ink" id="toRes">Natija</button></div>`;
  $('#toRes').onclick=()=>{const a=$('#rbar audio');if(a)a.pause();results2()};
  showPart(i||0);if(n)goQ(n,true);
}
/* test.html#<id>/review and #<id>/redo (from Xatolarim and the home page): the student's latest saved attempt of this test, whose answers
   api-ielts v2 sends. Review = read-only with the right answers; redo = only its wrong questions open, no timer, "Tekshirish" */
function openSaved(){
  if(MODE==='cert'){openCert();return}
  const top=`${brandHTML()}<h1>${esc(DOC.title)}</h1>`,home='<a class="btn wide" href="./#/me">Bosh sahifa</a>';
  if(!V2){screen(`${top}<p class="muted">${MODE==='review'?'Javoblarni ko‘rib chiqish hozircha mavjud emas.':'Xatolar ustida ishlash hozircha mavjud emas.'}</p>${home}`);return}
  const R=ALL.find(x=>x.test===TID);
  if(!R){screen(`${top}<p class="muted">Bu testni hali ishlamagansiz.</p><a class="btn wide" href="test.html#${TID}">Testni boshlash</a>`);return}
  const ans=R.ans&&typeof R.ans==='object'?R.ans:{};
  if(!Object.keys(ans).length&&+R.raw>0){screen(`${top}<p class="muted">Bu urinishning javoblari saqlanmagan.</p>${home}`);return}
  LAST=R;A=Object.assign({},ans);const sc=scoreAll(DOC,A);
  /* /wrapped/ P8 (17.12.2026): #<id>/story (the home's "Oxirgi hikoya") = this saved attempt's result screen with its story opened,
     as reopen() rebuilds one; the server already has it (RST 'ok'), nothing is sent; the change is against the result of the same skill
     before it */
  if(MODE==='story'){const i=ALL.indexOf(R),pv=ALL.slice(i+1).find(x=>TESTS[x.test]&&TESTS[x.test].kind===T.kind)||null;
    RESULT={raw:+R.raw||0,band:+R.band||0,ok:sc.ok,parts:Array.isArray(R.parts)?R.parts:sc.parts,mins:+R.mins||0,auto:!!R.auto,an:+R.an||0,
      secs:+R.secs||Math.round((+R.mins||0)*60),free:!!R.free,first:!!R.first,prev:pv,F:[],aid:R.aid,a:R,story:1};
    ui.mode='done';RST='ok';results2();return}
  if(MODE==='review'){
    RESULT={raw:+R.raw,band:+R.band,ok:sc.ok,parts:sc.parts};ui.mode='review';shell();
    $('#timer').textContent=R.raw+' / '+QT()+(QT()===40?' · Band '+(+R.band).toFixed(1):'');
    /* answers cut when they were saved (very long ones): the missing ones show as not answered */
    savedBar('Ko‘rib chiqish',sc.raw<+R.raw?'Bu urinishning ba’zi javoblari saqlanmagan: ular “javob berilmagan” bo‘lib ko‘rinadi.':'',true);
    /* 09.12.2026: the Reading analysis of this attempt (the same newest saved attempt reading-tahlil.html opens) */
    if(AN.includes(TID))$('#rbar .reviewbar').insertAdjacentHTML('beforeend',`<a class="btn ink" href="reading-tahlil.html#${TID}">Tahlil olami</a>`);
    /* /wrapped/ P5 (16.12.2026): #<id>/review/<n> (a mistake card's "Qayta tinglash/o‘qish") opens at question n */
    const q=+HP[2]||0,qi=q?partOf(q):-1;showPart(qi>=0?qi:0);if(qi>=0)goQ(q,true);return}
  const wrong=[];for(let n=1;n<=QT();n++)if(!sc.ok[n])wrong.push(n);
  if(!wrong.length){screen(`${top}<p class="muted">Bu urinishda xato yo‘q. Barakalla!</p>${home}`);return}
  openRedo(wrong);
}
/* 09.12.2026 (one flow): test.html#<id>/cert = the certificate of the student's newest saved attempt of this test, the one the old
   result screen would have drawn (dated with that attempt's day). Tahlil olami's result screen links here once the server has the attempt;
   "Tahlil olami" leads back there */
function openCert(){
  const R=ALL.find(x=>x.test===TID);
  if(!R){screen(`${brandHTML()}<h1>${esc(DOC.title)}</h1><p class="muted">Bu testni hali ishlamagansiz.</p><a class="btn wide" href="test.html#${TID}">Testni boshlash</a>`);return}
  RESULT={raw:+R.raw||0,band:+R.band||0,day:+R.at||0};
  const d=new Date(RESULT.day||Date.now()),dt=String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear();
  screen(`${brandHTML()}<h1>${esc(DOC.title)} — sertifikat</h1><p class="muted">So‘nggi saqlangan urinish: <b>${RESULT.raw} / ${QT()}</b> to‘g‘ri${QT()===40?` · band <b>${RESULT.band.toFixed(1)}</b>`:''} · ${dt}</p>
    <button class="btn wide certb" id="cert">Sertifikatni olish</button>${AN.includes(TID)?`<a class="btn ink wide" href="reading-tahlil.html#${TID}">Tahlil olami</a>`:''}<a class="btn line wide" href="./#/me">Bosh sahifa</a>`);
  $('#cert').onclick=certificate;certificate();
}
function openRedo(wrong){
  OPEN=new Set(wrong);wrong.forEach(n=>delete A[n]);
  GRP().forEach(g=>{if(g.q.some(q=>OPEN.has(q)))g.q.forEach(q=>delete A[q])});   /* a set's letters are one list: it opens whole */
  RESULT=null;ui.mode='redo';
  if(!$('#exam .nav'))shell();else $('#sub').textContent='Tekshirish';
  $('#timer').textContent='Xatolar ustida';
  savedBar(`Faqat xatolar ochiq: ${OPEN.size} ta savol. Javob yozib, «Tekshirish»ni bosing.`,'',true);
  showPart(partOf(Math.min(...OPEN)));
}
/* the bar above a saved attempt: what this is, the test's audio on request (Listening; loaded only when asked, never played by itself;
   kept when the bar changes), Xatolarim */
function savedBar(html,note,link){const au=$('#rbar audio');
  $('#rbar').innerHTML=`<div class="reviewbar"><span>${html}</span>${T.kind==='listening'?'<button class="btn line" id="aud">Audioni yuklash</button>':''}${link?'<a class="btn line" href="./#/me/xato">Xatolarim</a>':''}${note?`<span class="rvn">${note}</span>`:''}</div>`;
  const b=$('#aud');if(!b)return;if(au){b.replaceWith(au);return}
  b.onclick=async()=>{b.disabled=true;
    try{const u=await getAudio(p=>{b.textContent='Audio yuklanmoqda… '+Math.round(p*100)+'%'});const a=document.createElement('audio');a.controls=true;a.preload='auto';a.src=u;b.replaceWith(a)}
    catch(e){b.disabled=false;b.textContent='Audio yuklanmadi — qayta urinish'}}}
/* "Tekshirish" (redo): the open questions are scored again; the ones now right are kept on this device as fixed (Xatolarim reads them).
   Nothing is sent: no new result, no km */
function check(){
  const sc=scoreAll(DOC,A),fixed=[...OPEN].filter(n=>sc.ok[n]),left=[...OPEN].filter(n=>!sc.ok[n]);
  const k=ST+'fix:'+S.uid+':'+TID+':'+LAST.at;let had=[];try{had=JSON.parse(localStorage.getItem(k)||'[]')}catch(e){}
  if(fixed.length)try{localStorage.setItem(k,JSON.stringify([...new Set([...(Array.isArray(had)?had:[]),...fixed])].sort((x,y)=>x-y)))}catch(e){}
  RESULT={ok:sc.ok};ui.mode='checked';$('#sub').textContent='Xatolarim';
  savedBar(`${fixed.length} ta xato tuzatildi`+(left.length?` · ${left.length} ta hali xato`:'. Barakalla!'),'',false);
  if(left.length){$('#rbar .reviewbar').insertAdjacentHTML('beforeend','<button class="btn ink" id="again">Qolganlarini qayta ishlash</button>');$('#again').onclick=()=>openRedo(left)}
  showPart(ui.part);
}
function mark(){
  $$('#pq input, #pq select').forEach(x=>x.disabled=true);evidence();
  GRP().forEach(g=>{const box=$(`#pq [data-grp="${g.q[0]}-${g.q[g.q.length-1]}"]`);if(!box)return;
    box.querySelectorAll('input[type=checkbox]').forEach(c=>{const l=c.closest('label');if(!l)return;
      if(g.ans.includes(c.value))l.classList.add('key-opt');else if(c.checked)l.classList.add('bad-opt')})});
  for(let n=DOC.parts[ui.part].from;n<=DOC.parts[ui.part].to;n++){
    if(grpOf(n))continue;
    /* every key counts, as the score counts it (IELTS materials' Reading 12 Q10 = ["A","B"]); a gap's or a dropdown's chip shows the first */
    const ok=RESULT.ok[n],keys=DOC.answers[n]||[],key=keys.length?keys[0]:'';
    const g=$(`#pq input.gap[data-q="${n}"], #pq select[data-k=pick][data-q="${n}"]`);
    // a dropdown shows its key the way the option is written (Reading 2 keys are "VI", its options "vi")
    const kt=g&&g.tagName==='SELECT'?(([...g.options].find(o=>o.value&&norm(o.value)===norm(key))||{}).value||key):key;
    if(g){g.classList.add(ok?'ok-in':'bad-in');if(!ok&&!g.nextElementSibling?.classList?.contains('key'))g.insertAdjacentHTML('afterend',`<span class="key">${esc(kt)}</span>`);continue}
    const radios=$$(`#pq input[name="q${n}"]`);
    radios.forEach(r=>{const cell=r.closest('label')||r.closest('td');if(!cell)return;
      if(keys.some(k=>norm(r.value)===norm(k)))cell.classList.add(cell.tagName==='TD'?'key-cell':'key-opt');
      else if(r.checked)cell.classList.add(cell.tagName==='TD'?'bad-cell':'bad-opt')});
  }
}
/* V2 (I2-03 / IEL-05): in review only (never during the test), a pilot question with evidence gets its passage text marked, why the key is
   right, why a tempting answer is wrong, and a different question of the same skill */
function evidence(){if(ui.mode!=='review'&&ui.mode!=='checked')return;const p=DOC.parts[ui.part],pp=$('#pp');
  for(let n=p.from;n<=p.to;n++){const e=evOf(n);if(!e)continue;const el=elFor(n);if(!el||el.querySelector('.evbox'))continue;
    if(pp)e.ev.forEach(t=>evMark(pp,t,n));
    const fr=e.fresh&&e.fresh!==n&&!DEMO?`<button class="btn line" type="button" data-evq="${e.fresh}">Shu ko‘nikmadagi boshqa savol: ${e.fresh}-savol</button>`:'';
    el.insertAdjacentHTML('beforeend',`<div class="evbox" data-ev="${n}"><b>Dalil (matndan)</b>${e.ev.map(t=>`<q>${esc(t)}</q>`).join(' … ')}<b>Nega «${esc((DOC.answers[n]||['']).join(' / '))}»</b>${esc(e.why)}<b>Chalg‘ituvchi javob</b>${esc(e.trap)}<br><span class="draft">Izoh qoralama — ustoz hali tekshirmagan.</span><br>${pp?`<button class="btn line" type="button" data-evgo="${n}">Matnda ko‘rsatish</button> `:''}${fr}</div>`)}
  $$('#pq [data-evgo]').forEach(b=>b.onclick=()=>{const m=pp&&pp.querySelector(`mark.ev[data-ev="${b.dataset.evgo}"]`);if(!m)return;
    const tb=$('#mtabs button[data-v="p"]');if(tb&&getComputedStyle($('#mtabs')).display!=='none')tb.click();m.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})});
  $$('#pq [data-evq]').forEach(b=>b.onclick=()=>goQ(+b.dataset.evq,true))}
function evMark(root,txt,n){if(root.querySelector(`mark.ev[data-ev="${n}"]`)&&[...root.querySelectorAll(`mark.ev[data-ev="${n}"]`)].map(m=>m.textContent).join('').includes(txt))return;
  const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const nodes=[];let all='',t;while((t=tw.nextNode())){nodes.push([t,all.length]);all+=t.nodeValue}
  const i=all.indexOf(txt);if(i<0)return;const j=i+txt.length;
  for(const [nd,o] of nodes){const a=Math.max(i,o),b=Math.min(j,o+nd.nodeValue.length);if(a>=b)continue;
    const r=document.createRange();r.setStart(nd,a-o);r.setEnd(nd,b-o);const m=document.createElement('mark');m.className='ev';m.dataset.ev=n;try{r.surroundContents(m)}catch(e){}}}
addEventListener('beforeunload',e=>{if((ui.mode==='exam'&&ui.start&&!DEMO)||RST==='nostore'){saveState();e.preventDefault();e.returnValue=''}});
addEventListener('hashchange',()=>location.reload());
boot();
