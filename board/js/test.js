
const CLOUD_URL = "https://tuffyskazbkbezsghgtk.supabase.co/functions/v1/api-ielts";
const LOGO=new URL('img/logo.png',document.baseURI).href;
const ST='edunest_ielts:';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
/* shared with the app (build.py fills these in): reading the test files (shared/crypt.js), scoring (shared/score.js), the highlighter (hl.js) */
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
const HP=location.hash.replace('#','').split('/'),TID=HP[0],MODE=['review','redo','cert'].includes(HP[1])?HP[1]:'';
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
  screen(`${brandHTML()}${gateHTML()}${lab}<h1>${esc(DOC.title)}</h1><p class="muted">${DEMO?'Haqiqiy Reading testidan olingan parcha va 3 ta savol. Telefon raqami yoki kirish shart emas.':L?'Kompyuterdagi IELTS formatida: audio faqat bir marta eshittiriladi.':'Kompyuterdagi IELTS formatida: matn va savollar yonma-yon.'}</p>
   <div class="facts">${DEMO?'<div><b>1</b><small>matn (parcha)</small></div><div><b>3</b><small>savol</small></div><div><b>∞</b><small>vaqt cheklanmagan</small></div>':`<div><b>${DOC.parts.length}</b><small>${L?'qism':'matn'}</small></div><div><b>${QT()}</b><small>savol</small></div>${fr?'<div><b>∞</b><small>vaqt cheklanmagan</small></div>':`<div><b>${L?'~'+(T.min||35):'60'}</b><small>daqiqa</small></div>`}`}</div>
   <ul class="rules">${rules.map(x=>`<li>${x}</li>`).join('')}</ul>
   ${L?'<div id="aload"><small class="muted" id="apct">Audio yuklanmoqda… 0%</small><div class="prog"><i id="abar"></i></div></div><div class="schk hide" id="schk"><button class="btn line" id="sbtn" type="button">🔊 Ovozni tekshirish</button><span>Qisqa signal chalinadi. Vaqtga kirmaydi.</span></div><p class="aerr hide" id="aerr" role="alert"></p>':''}
   <button class="btn wide" id="go" ${L?'disabled':''}>${DEMO?'Demoni boshlash':saved?'Testni davom ettirish':'Testni boshlash'}</button>
   ${saved?'<button class="btn line wide" id="restart" style="margin-top:10px">Boshidan boshlash</button>':''}
   ${DEMO?'<a class="btn line wide" href="./" style="margin-top:10px">Bosh sahifa</a>':''}`);
  $('#go').onclick=()=>L?startL(saved):start(saved);gateFill();
  if(saved)$('#restart').onclick=()=>confirmRestart(saved);
  if(L)loadAudio();
}
/* V2 (IEL-02): time ran out while the page was closed: the answers are kept and offered, a restart asks first */
/* Board P7 (18.12.2026, look IELTS design's, the P7 block above): the gate strip after the brand on the lobby and the expired screen.
   GATE L|R, REYS = the home's and the landing's flight code (a named test's number, else its place among its skill's tests), the test's
   name in capitals cut to --gate-to cells. The three flap together once (600 ms); a later lobby, reduced motion: Board.set. No demo. */
let GATE_DONE=0;
const gateFl=()=>{const n=T.name?(String(T.name).match(/\d+$/)||[''])[0]:Object.keys(TESTS).filter(k=>TESTS[k].kind===T.kind).indexOf(TID)+1;
  return (T.kind==='listening'?'L':'R')+'-'+String(n).padStart(2,'0')};
function gateHTML(){if(DEMO||!T)return '';const K=T.kind==='listening'?'L':'R',fl=gateFl();
  return `<div class="gate" role="group" aria-label="Gate ${K}, reys ${fl}, ${esc(DOC.title)}"><p class="gate-r"><span class="gate-k">Gate</span><span class="gate-g">${K}</span><span class="gate-k">Reys</span><span class="gate-fl">${fl}</span></p><span class="gate-to">${esc(String(DOC.title).toUpperCase())}</span></div>`}
function gateFill(){const g=document.querySelector('#screen .gate');if(!g||typeof Board==='undefined')return;
  const n=+getComputedStyle(g).getPropertyValue('--gate-to')||24,s=[...String(DOC.title).toUpperCase()],to=s.length>n?s.slice(0,n-1).join('')+'…':s.join('');
  const V=[['.gate-g',T.kind==='listening'?'L':'R'],['.gate-fl',gateFl()],['.gate-to',to]];
  if(GATE_DONE){V.forEach(([q,v])=>Board.set(g.querySelector(q),v));return}
  GATE_DONE=1;Promise.all(V.map(([q,v])=>Board.flap(g.querySelector(q),v,{row:600,tick:false}))).then(()=>Board.tick())}
function expiredScreen(sv){let n=0;for(const k in sv.A)if(String(sv.A[k]).trim())n++;
  screen(`${brandHTML()}${gateHTML()}<h1>${esc(DOC.title)}</h1><p class="aerr" role="alert">Vaqt tugagan: sahifa yopiq turganda testning vaqti tugadi.</p>
   <p class="muted">Javoblaringiz shu qurilmada saqlangan (${n} ta javob). Ularni hozir topshirishingiz mumkin — natija vaqt tugagan paytdagi javoblar bo‘yicha hisoblanadi.</p>
   <button class="btn wide" id="xsub">Javoblarni topshirish</button><button class="btn line wide" id="restart" style="margin-top:10px">Boshidan boshlash</button>`);gateFill();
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
/* the result screen (as on Multi-Level): the band ring, what the next band needs, the parts (a tap opens that part's answers), the change
   against the last result of the same skill, km (api-ielts v2 only), then review / Xatolarim / certificate / home */
/* V2 (I2-03): three layers — the summary (raw x/N first; a band only where the 40-question tables apply, said to be an estimate of
   the skill, not Overall; the receipt), the parts (answered, right, flagged), then what to repair first and one next step (I2-04) */
function results2(){
  const r=RESULT,L=T.kind==='listening',N=QT(),EX=N===40&&!DEMO,SKL=L?'Listening':'Reading',pc=Math.round(r.raw/N*100);
  const wrong=[];for(let n=1;n<=N;n++)if(!r.ok[n])wrong.push(n);
  const lab=DEMO?'<span class="v2-lab">Demo · 3 savol</span>':EX?'<span class="v2-lab">Imtihon formati · 40 savol</span>':`<span class="v2-lab px">Qo‘shimcha mashq · ${N} savol</span>`;
  const est=DEMO?'3 ta savol bilan band ball hisoblanmaydi — bu faqat pleer va tahlilni ko‘rsatish uchun.'
    :EX?`Taxminiy <b>${SKL} band</b> (40 savollik jadval bo‘yicha) — bu bitta ko‘nikma bahosi, Overall band emas va rasmiy IELTS natijasi emas.`
    :`Bu to‘plamda ${N} ta savol bor (imtihonda 40 ta). Asosiy natija — <b>${r.raw}/${N}</b>. Mashq bahosi 40 savolga moslab hisoblangan; u rasmiy band emas.`;
  /* the change against the last result: only between two 40-question tests of the same skill */
  let pv='';if(EX&&r.prev&&!EXT.includes(r.prev.test)&&r.prev.test!==undefined&&isFinite(+r.prev.band)){const pb=+r.prev.band,d=Math.round((r.band-pb)*10)/10;
    pv={c:'pv '+(d>0?'up':d<0?'dn':'eq'),t:`${d>0?'▲ +'+d.toFixed(1):d<0?'▼ −'+(-d).toFixed(1):'= 0'} · oldingi ${SKL}: ${pb.toFixed(1)}`,d}}
  const nb=EX?nextBand(T.kind,r.raw):null;
  const rows=DOC.parts.map((p,i)=>{const of=p.to-p.from+1,k=r.parts[i]||0,q=Math.round(k/of*100),c=q>=80?'var(--ok)':q>=50?'#D99A00':'var(--bad)';
    let an=0,fl=0;for(let n=p.from;n<=p.to;n++){if(isAnswered(A,n))an++;if((r.F||[]).includes(n))fl++}
    return `<button type="button" class="x2-pr" data-p="${i}"><span><b>${esc(p.title)}</b><small>${p.from}–${p.to} · ${an}/${of} javob berilgan${fl?` · ⚑ ${fl}`:''}</small></span><span class="x2-pb"><i style="width:${q}%;background:${c}"></i></span><em>${k}/${of}<small>${q}%</small></em></button>`}).join('');
  const km=DEMO||!V2?'':r.first?(r.an>=20?`<b>+${r.raw} km</b> Hafta poygasi va Umumiy marafonga qo‘shiladi.`:`Bu urinish uchun km berilmaydi: kamida 20 ta savolga javob berish kerak (${r.an} ta javob berildi).`):'Bu test uchun km faqat birinchi urinishda beriladi.';
  const msg=pc>=80?'Kuchli natija. Qolgan xatolarni dalil bilan tahlil qiling.':pc>=60?'Yaxshi asos. Eng ko‘p xato qilingan qismdan boshlang.':pc>=40?'Xatolarni javob va dalil bilan ko‘rib chiqing — eng tez o‘sish yo‘li shu.':'Boshlanish nuqtasi shu. Har bir xatoni javob bilan birga ko‘rib chiqing.';
  const n0=wrong[0],ev=n0&&evOf(n0);
  const fix=!wrong.length?'<div class="v2-fix"><h3>Xato yo‘q</h3><p>Barcha savollarga to‘g‘ri javob berdingiz.</p></div>'
    :`<div class="v2-fix"><span class="tag">Birinchi tuzatiladigan xato</span><h3>${n0}-savol</h3><p>${ev?'Javobingiz, to‘g‘ri javob, matndagi dalil va chalg‘ituvchi javob izohi bilan.':'Javobingiz va to‘g‘ri javob bilan.'+(L?' Audioni qayta tinglab, javob aytilgan joyni toping.':' Matndan javob yozilgan joyni toping.')}</p><button class="btn ink" type="button" id="fix1">${n0}-savolni ko‘rish</button></div>`;
  const nx=DEMO?'':nextStep(r,wrong);
  /* 09.12.2026: the Reading analysis of this test (AN), opened from the server's copy of the attempt: only once the server has it */
  const an=!DEMO&&V2&&AN.includes(TID)?`<div class="v2-fix"><span class="tag">Reading tahlili</span><h3>Tahlil olami</h3><p>Har bir xato alohida kartada: matndagi dalil gap, savol va matndagi so‘z juftlari, tuzoq va yana bir urinish. Oxirida — sinonim o‘yini.</p><span id="anAct">${anAct()}</span></div>`:'';
  const demoNext=!DEMO?'':`<div class="v2-fix"><span class="tag">Yangi savol · xuddi shu ko‘nikma (TRUE / FALSE / NOT GIVEN)</span><h3>Yana bitta savol</h3><p>Xatoni ko‘rib chiqqach, shu ko‘nikmani boshqa savolda sinab ko‘ring.</p><button class="btn ink" type="button" id="fresh">Yangi savolni ochish</button></div>
    <div class="v2-fix"><h3>To‘liq testni tanlang</h3><p>Kirish Telegram orqali — taxminan 10 soniya, parol kerak emas. Kirgach, tanlagan bo‘limingiz ochiladi.</p><div class="v2-pick"><a href="./#/login/listening">Listening<small>40 savollik testlar · audio bilan</small></a><a href="./#/login/reading">Reading<small>40 savollik testlar · 60 daqiqa</small></a></div></div>`;
  /* Board P8 (18.12.2026, plan 4.8; look: IELTS design's "Board P8" block): the QO‘NISH panel in place of .v2-hero, the time and the
     next-band line moved in; landFill() flaps it */
  const tm=`⏱ ${Math.floor(r.secs/60)} daqiqa ${r.secs%60} soniya${r.free&&!DEMO?' · vaqt cheklanmagan urinish':''}${r.free&&!DEMO&&firstMins()?` · 1-urinish: ${firstMins()} daqiqa`:''}`;
  const land=`<section class="land" data-sk="${L?'l':'r'}" data-mode="${DEMO?'demo':EX?'ex':'px'}" aria-label="Natija: ${EX?SKL+' band '+r.band.toFixed(1):r.raw+'/'+N+' to‘g‘ri javob'}">
    <p class="land-k">Qo‘nish</p><p class="land-r1"><span class="land-fl"></span><span class="land-st" data-tone="green"></span></p><span class="land-to"></span>
    <p class="land-raw"><span class="land-rw"></span><small>to‘g‘ri javob${r.auto?' · vaqt tugadi':''}</small></p>
    ${EX?`<div class="land-big"><span class="land-bd"></span><small>${SKL} band · taxminiy</small></div>`:''}
    <ul class="land-mt">${pv?`<li class="${pv.c}">${pv.t}</li>`:''}${!EX&&!DEMO?`<li>~${r.band.toFixed(1)} · mashq bahosi, rasmiy emas</li>`:''}${EX?`<li>${nb?`Band ${nb.b.toFixed(1)} uchun yana <b>${nb.n} ta</b> to‘g‘ri javob kerak.`:'Eng yuqori band: 9.0. Barakalla!'}</li>`:''}<li>${tm}</li></ul>
    <p class="land-est">${est}</p>
    <p class="land-go">${DEMO?'':'<button class="btn ink" type="button" id="story">Natija hikoyasi</button>'}<button class="btn line" type="button" id="more">Batafsil</button></p></section>`;
  screen(`${brandHTML()}${lab}<h1>${esc(DOC.title)} — natija</h1>
    ${land}${capR()}${rvHTML()}
    ${rcptHTML()}
    <p class="x2-msg">${msg}</p>
    ${fix}${demoNext}${an}
    <div class="x2-box"><h3>Qismlar bo‘yicha</h3>${rows}</div>
    ${nx}
    ${km?`<p class="x2-km">${km}</p>`:''}
    ${DOC.shim?'<p class="x2-msg">Javoblarni ko‘rib chiqish uchun internet kerak: internet qaytgach sahifani yangilang.</p>':''}
    <div class="row2"${DOC.shim?' hidden':''}><button class="btn ink" id="rv">Javoblarni ko‘rib chiqish</button>${V2&&!DEMO?'<a class="btn line" href="./#/me/xato">Xatolarim</a>':''}</div>
    ${DEMO?'<a class="btn line wide" href="./">Bosh sahifa</a>':`<button class="btn wide certb" id="cert">Sertifikatni olish</button><a class="btn line wide" href="./#/me">Bosh sahifa</a>`}`);
  $('#screen .card').classList.add('res');
  landFill(EX,pv);rvRun(EX);
  $('#more').onclick=()=>{const s=$('#saved');if(!s)return;s.scrollIntoView({behavior:landRm()?'auto':'smooth',block:'start'});s.focus({preventScroll:true})};
  const so=$('#story');if(so)so.onclick=()=>styOpen();
  $('#rv').onclick=()=>review(0);const c=$('#cert');if(c)c.onclick=certificate;
  const f=$('#fix1');if(f){if(DOC.shim)f.hidden=true;else f.onclick=()=>review(partOf(n0),n0)}
  const fr=$('#fresh');if(fr)fr.onclick=fresh;
  $$('#screen .x2-pr').forEach(b=>{if(DOC.shim)b.disabled=true;else b.onclick=()=>review(+b.dataset.p)});
  paintSaved();
}
/* Board P8: the panel's flaps. The flight line (code, QO‘NDI, the name cut to --land-to) together in 600 ms with one tick, the raw 200 ms
   later, the band 300 ms after the raw (40-question sets; elsewhere the raw is the big number): the band is in place 1.1 s after the
   screen. Reduced motion, a hidden tab and every later drawing of this result's screen (back from the review): Board.set. The confetti
   once per result, on a 40-question set whose band is at least the last 40-question band of the skill (or the skill's first). The test
   page never starts FEEL, so the board stays silent here. */
const landRm=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}};
function landFill(EX,pv){const l=$('#screen .land'),r=RESULT;if(!l||typeof Board==='undefined')return;
  const n=+getComputedStyle(l).getPropertyValue('--land-to')||22,s=[...String(DOC.title).toUpperCase()],to=s.length>n?s.slice(0,n-1).join('')+'…':s.join('');
  const q=k=>l.querySelector(k),fl=DEMO?'DEMO':gateFl();
  const V=[['.land-fl',fl,0],['.land-st','QO‘NDI',0],['.land-to',to,0],['.land-rw',r.raw+'/'+QT(),200]].concat(EX?[['.land-bd',r.band.toFixed(1),500]]:[]);
  if(r.landed||landRm()||document.hidden){V.forEach(([k,v])=>Board.set(q(k),v));r.landed=1;return}
  r.landed=1;
  Promise.all(V.slice(0,3).map(([k,v])=>Board.flap(q(k),v,{row:600,tick:false}))).then(()=>Board.tick());
  V.slice(3).forEach(([k,v,d])=>Board.flap(q(k),v,{row:600,delay:d}));
  if(EX&&(!pv||pv.d>=0))setTimeout(()=>{if(l.isConnected)confetti()},1100)}
/* Board P9 (18.12.2026, plan 4.9; look: IELTS design's "Board P9" block): "Natija hikoyasi", 5 screens over the result; the student sets
   the pace. The engine is the /wrapped/ story player's (var/story.js) with Board's names: a tap on the left third of the track goes back,
   elsewhere on it goes on (never on a, button, input, label); a swipe is the track's own scroll-snap; ←/→; Esc and × close. The first
   time a screen is current it gets .is-in (its parts rise in: CSS) and its .sty-big / .sty-rt b numbers count up from 0 in 700 ms
   (ease-out; their final value is their accessible name from the start). Bars: .is-on up to the current screen. Modal: focus trap, the
   screens not shown are inert, the focus goes back to "Natija hikoyasi". Reduced motion: moves at once, no counting. No network: every
   number is in RESULT, DOC and T; the card (P10) is drawn on this page. */
const Sty=(()=>{
  const NOTAP='a,button,input,label,select,textarea';
  const rm=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}};
  /* a counting number's text at t (0 … 1): "92%", "9", "6.5"; anything else as it is */
  function countAt(v,t){const m=String(v).match(/^(\d+)(?:\.(\d+))?(%?)$/);if(!m||t>=1)return String(v);
    const d=m[2]?m[2].length:0,f=Math.pow(10,d),x=parseFloat(m[1]+(m[2]?'.'+m[2]:'')),e=1-Math.pow(1-Math.max(0,t),3);
    return Math.min(x,Math.floor(x*e*f)/f).toFixed(d)+m[3]}
  let root=null,track=null,secs=[],bars=[],scr=[],cur=-1,opener=null,lockTo=-1,lockT=0,settleT=0,END=false;
  function count(e){const v=e.getAttribute('aria-label');if(countAt(v,0)===v)return;const t0=performance.now();
    const f=ts=>{if(!root||!e.isConnected)return;const t=Math.min(1,(ts-t0)/700);e.textContent=countAt(v,t);if(t<1)requestAnimationFrame(f)};e.textContent=countAt(v,0);requestAnimationFrame(f)}
  function show(i){
    if(!root||i===cur)return;cur=i;
    secs.forEach((s,k)=>{const on=k===i;s.inert=!on;if(on)s.removeAttribute('aria-hidden');else s.setAttribute('aria-hidden','true')});
    bars.forEach((b,k)=>b.classList.toggle('is-on',k<=i));
    const a=document.activeElement;if(!a||!root.contains(a)||a.closest('[inert]'))root.focus({preventScroll:true});
    const s=secs[i];if(!s.classList.contains('is-in')){s.classList.add('is-in');if(!rm())s.querySelectorAll('.sty-big,.sty-rt>b').forEach(count);
      if(scr[i]&&typeof scr[i].onShow==='function')try{scr[i].onShow(s)}catch(e){}}}
  function go(i){if(!root)return;i=Math.max(0,Math.min(secs.length-1,i|0));if(i===cur)return;
    lockTo=i;lockT=performance.now();const x=i*track.clientWidth;try{track.scrollTo({left:x,behavior:rm()?'instant':'smooth'})}catch(e){track.scrollLeft=x}show(i)}
  const next=()=>go(cur+1),prev=()=>go(cur-1);
  function settle(){if(root&&lockTo<0){const w=track.clientWidth;show(w>0?Math.max(0,Math.min(secs.length-1,Math.round(track.scrollLeft/w))):0)}}
  function onScroll(){if(!root||END)return;
    if(lockTo>=0){if(Math.abs(track.scrollLeft-lockTo*track.clientWidth)<2||performance.now()-lockT>1500)lockTo=-1;else return}
    clearTimeout(settleT);settleT=setTimeout(settle,150)}
  function onEnd(){if(!root)return;lockTo=-1;clearTimeout(settleT);settle()}
  function onResize(){if(!root)return;lockTo=-1;try{track.scrollTo({left:cur*track.clientWidth,behavior:'instant'})}catch(e){track.scrollLeft=cur*track.clientWidth}}
  function onClick(e){const t=e.target;if(!root||!t||!t.closest)return;
    if(t.closest('.sty-x'))return close();
    if(!track.contains(t)||t.closest(NOTAP))return;
    const r=track.getBoundingClientRect();if(e.clientX-r.left<r.width/3)prev();else next()}
  function trap(e){const f=[...root.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')].filter(x=>x.tabIndex>=0&&!x.disabled&&!x.closest('[inert]')&&x.getClientRects().length);
    const a=document.activeElement;if(!f.length){e.preventDefault();root.focus();return}
    const first=f[0],last=f[f.length-1];
    if(e.shiftKey?(a===first||a===root||!root.contains(a)):(a===last||!root.contains(a))){e.preventDefault();(e.shiftKey?last:first).focus()}}
  function onKey(e){if(!root)return;const k=e.key;
    if(k==='Escape'){e.preventDefault();e.stopPropagation();close();return}
    if(k==='Tab')return trap(e);
    if(k!=='ArrowRight'&&k!=='ArrowLeft')return;
    e.preventDefault();e.stopPropagation();if(k==='ArrowRight')next();else prev()}
  function onFocus(e){if(root&&!root.contains(e.target))root.focus({preventScroll:true})}
  /* o = {sk:'l'|'r', screens:[{bg:'sk'|'night', html, onShow(section)}], opener} */
  function open(o){if(root)close();scr=o.screens;
    const w=document.createElement('div');
    w.innerHTML=`<div class="sty" role="dialog" aria-modal="true" aria-label="Natija hikoyasi" data-sk="${o.sk}" tabindex="-1"><div class="sty-bars" aria-hidden="true">${scr.map(()=>'<i></i>').join('')}</div>`
      +`<button class="sty-x" type="button" aria-label="Yopish">×</button><div class="sty-track" aria-live="polite">`
      +scr.map((s,k)=>`<section class="sty-s" data-bg="${s.bg}" aria-label="${k+1} / ${scr.length}">${s.html}</section>`).join('')+'</div></div>';
    root=w.firstChild;track=root.querySelector('.sty-track');secs=[...track.children];bars=[...root.querySelectorAll('.sty-bars>i')];cur=-1;lockTo=-1;END='onscrollend' in window;
    opener=o.opener||document.activeElement;
    root.querySelectorAll('.sty-big,.sty-rt>b').forEach(e=>{const v=e.textContent.trim();e.setAttribute('role','img');e.setAttribute('aria-label',v)});
    root.addEventListener('click',onClick);track.addEventListener('scroll',onScroll,{passive:true});track.addEventListener('scrollend',onEnd);
    addEventListener('keydown',onKey,true);document.addEventListener('focusin',onFocus);addEventListener('resize',onResize);
    document.body.appendChild(root);document.body.classList.add('sty-open');show(0);root.focus({preventScroll:true});return root}
  /* back: false when the caller moves the focus itself (the review) */
  function close(back){if(!root)return;const r=root,op=opener;
    removeEventListener('keydown',onKey,true);document.removeEventListener('focusin',onFocus);removeEventListener('resize',onResize);clearTimeout(settleT);
    root=track=opener=null;secs=[];bars=[];scr=[];cur=-1;lockTo=-1;r.remove();document.body.classList.remove('sty-open');
    if(back===false)return;const f=op&&op.isConnected?op:$('#story');if(f&&f.focus)try{f.focus({preventScroll:true})}catch(e){}}
  return {open,close,go,next,prev,now:()=>cur,root:()=>root,_:{countAt}};
})();
const STY_PLANE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" transform="rotate(90 12 12)"/></svg>';
const styDay=r=>{const d=new Date(r.day||r.a&&r.a.at||Date.now());return String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear()};
/* the 5 screens from this result (plan 4.9): the flight, the strongest part, where the most mistakes are (its first one opens in the
   review; none: "Xato yo‘q"), the next band (a practice set: its raw score), the share card */
function styOpen(){if(DEMO||!RESULT||!DOC||!T)return;
  const r=RESULT,L=T.kind==='listening',N=QT(),EX=N===40,SKL=L?'Listening':'Reading';
  const wrong=[];for(let n=1;n<=N;n++)if(!r.ok[n])wrong.push(n);
  const K=t=>`<p class="sty-k">${t}</p>`,H=t=>`<h2 class="sty-h">${t}</h2>`,P=t=>`<p class="sty-t">${t}</p>`,BIG=v=>`<p class="sty-big">${v}</p>`;
  const tw=s=>`${Math.floor(s/60)} daqiqa ${s%60} soniya`,lim=(+T.min||0)*60,day=styDay(r);
  let s1=K('Sizning reysingiz')+H(esc(DOC.title));
  if(r.free)s1+=P(`${day} · ${tw(r.secs)} · vaqt cheklanmagan urinish`);
  else if(lim>0)s1+=P(`${day} · ${tw(r.secs)} / ${T.min} daqiqa${r.auto?' · vaqt tugadi':''}`)
    +`<div class="sty-tm${r.auto?' is-out':''}" role="img" aria-label="${tw(r.secs)} / ${T.min} daqiqa"><i style="--p:${Math.min(100,Math.round(r.secs/lim*100))}"></i></div>`;
  else s1+=P(`${day} · ${tw(r.secs)}`);
  const best=DOC.parts.map((p,i)=>{const of=p.to-p.from+1,k=r.parts[i]||0;return {t:p.title,of,k,q:Math.round(k/of*100)}}).sort((a,b)=>b.q-a.q)[0];
  const s2=K('Eng kuchli qism')+BIG(best.q+'%')+H(esc(best.t))+P(`${best.of} tadan ${best.k} tasi to‘g‘ri`);
  let s3,on3=null;
  if(!wrong.length){s3=K('Eng ko‘p xato shu yerda')+H('Xato yo‘q')+P('Barcha savollarga to‘g‘ri javob berdingiz. Barakalla!');on3=()=>confetti()}
  else{const per=DOC.parts.map((p,i)=>({i,t:p.title,w:wrong.filter(n=>n>=p.from&&n<=p.to).length})).sort((a,b)=>b.w-a.w)[0],pt=DOC.parts[per.i],n0=wrong.find(n=>n>=pt.from&&n<=pt.to);
    s3=K('Eng ko‘p xato shu yerda')+BIG(String(per.w))+H(esc(per.t))+P(`Birinchi xato: ${n0}-savol`)
      +(DOC.shim?'':`<p class="sty-go"><button class="btn ink" type="button" data-sty-q="${n0}">Shu savolni ko‘rish</button></p>`)}
  const nb=EX?nextBand(T.kind,r.raw):null;
  const s4=EX?(nb?K('Keyingi band')+`<div class="sty-rt" role="img" aria-label="Band ${r.band.toFixed(1)} dan ${nb.b.toFixed(1)} ga"><b>${r.band.toFixed(1)}</b><i></i>${STY_PLANE}<b>${nb.b.toFixed(1)}</b></div>`+P(`Band ${nb.b.toFixed(1)} uchun yana ${nb.n} ta to‘g‘ri javob`)
      :K('Keyingi band')+BIG('9.0')+P('Eng yuqori band: 9.0. Barakalla!'))
    :K('Asosiy natija')+BIG(`${r.raw}/${N}`)+P(`Qo‘shimcha mashq · ~${r.band.toFixed(1)} mashq bahosi, rasmiy emas`);
  const s5=K('Qo‘nish kartasi')+'<div class="sty-card"><img alt="Qo‘nish kartasi"></div><label class="sty-sw"><input type="checkbox" checked> Ismimni ko‘rsatish</label>'
    +`<p class="sty-go">${navigator.share?'<button class="btn ink" type="button" data-sty-share>Ulashish</button>':''}<button class="btn ink" type="button" data-sty-dl>Yuklab olish</button><button class="btn line" type="button" data-sty-x>Yopish</button></p>`;
  const rv=rvList(),s6=rv.fresh?[{bg:'night',html:K('Yangi muhrlar')+`<ul class="pp-st">${rv.show.map(stLi).join('')}</ul>`}]:[];   /* Board P15: only when something is new */
  const root=Sty.open({sk:L?'l':'r',opener:$('#story'),screens:[{bg:'sk',html:s1},{bg:'night',html:s2},{bg:'sk',html:s3,onShow:on3},{bg:'night',html:s4}].concat(s6,[{bg:'sk',html:s5}])});
  const card={url:'',n:0},sw=root.querySelector('.sty-sw input'),img=root.querySelector('.sty-card img');
  const paint=()=>{const k=++card.n;styCard(sw.checked).then(cv=>{if(k!==card.n||!img.isConnected)return;card.url=cv.toDataURL('image/png');img.src=card.url})};
  paint();sw.addEventListener('change',paint);
  const fn=`EDUNEST-IELTS-${TID}-qonish-kartasi.png`,dl=()=>{if(!card.url)return;const a=document.createElement('a');a.href=card.url;a.download=fn;document.body.appendChild(a);a.click();a.remove()};
  root.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-sty-x'))Sty.close();
    else if(b.dataset.styQ){const n=+b.dataset.styQ;Sty.close(false);review(partOf(n),n)}
    else if(b.hasAttribute('data-sty-dl'))dl();
    else if(b.hasAttribute('data-sty-share')&&card.url){try{const bl=await (await fetch(card.url)).blob(),f=new File([bl],fn,{type:'image/png'});
      if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f],title:'EDUNEST IELTS · Qo‘nish kartasi'});else dl()}catch(x){}}})}
/* Board P10 (18.12.2026, plan 4.10): "Qo‘nish kartasi", 1080x1920, drawn to IELTS design's spec (mockups\board-p10\card-spec.md):
   the pass panel with the skill bar, the passenger (first name + the surname's initial; the switch off: "EDUNEST O‘QUVCHISI"), the
   test, the big band (a practice set: its raw), TO‘G‘RI / VAQT / SANA, the perforation, the flight code and QO‘NDI, the site and the
   honesty line. Long names and titles shrink as in certificate(). Nothing below y 1720 (the story apps' buttons). No card for the demo. */
const styName=n=>{const w=String(n||'').trim().split(/\s+/).filter(Boolean);return w.length?(w[0]+(w[1]?' '+w[1][0]+'.':'')).toUpperCase():'EDUNEST O‘QUVCHISI'};
async function styCard(show){const r=RESULT,W=1080,H=1920,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
  try{await Promise.all(['600 360px Oswald','600 40px Inter','400 28px Inter'].map(f=>document.fonts.load(f)))}catch(e){}
  const EX=QT()===40&&!DEMO,L=T.kind==='listening',C={night:'#0B1020',panel:'#121A2C',text:'#F4F1E8',dim:'#8A93A8',line:'#3A4560',green:'#34C46A',red:'#E3101F'};
  const D=n=>`600 ${n}px Oswald, Impact, sans-serif`,B=n=>`600 ${n}px Inter, system-ui, sans-serif`,R=n=>`400 ${n}px Inter, system-ui, sans-serif`;
  const put=(t,X,Y,f,c,a)=>{x.font=f;x.fillStyle=c;x.textAlign=a||'left';x.fillText(t,X,Y)};
  const fit=(t,F,from,to,step,max)=>{let n=from;x.font=F(n);while(x.measureText(t).width>max&&n>to){n-=step;x.font=F(n)}return F(n)};
  const rr=(X,Y,w,h,q)=>{x.beginPath();x.moveTo(X+q,Y);x.arcTo(X+w,Y,X+w,Y+h,q);x.arcTo(X+w,Y+h,X,Y+h,q);x.arcTo(X,Y+h,X,Y,q);x.arcTo(X,Y,X+w,Y,q);x.closePath()};
  x.textBaseline='alphabetic';
  x.fillStyle=C.night;x.fillRect(0,0,W,H);x.fillStyle=C.red;x.fillRect(0,0,W,12);
  const lg=new Image();lg.src=LOGO;await new Promise(z=>{lg.onload=z;lg.onerror=z});try{x.drawImage(lg,72,96,96,96)}catch(e){}
  put('EDUNEST IELTS · QO‘NISH KARTASI',192,160,D(40),C.text);
  rr(40,240,1000,1480,36);x.fillStyle=C.panel;x.fill();x.save();x.clip();x.fillStyle=L?'#7B3FE4':'#178A8E';x.fillRect(40,240,1000,16);x.restore();
  const ls=v=>{if('letterSpacing' in x)x.letterSpacing=v};
  ls('3px');put('YO‘LOVCHI',96,330,B(28),C.dim);ls('0px');
  const nm=show?styName(USER&&USER.name):'EDUNEST O‘QUVCHISI';put(nm,96,422,fit(nm,D,72,44,4,888),C.text);
  const tt=String(DOC.title);put(tt,96,490,fit(tt,B,40,28,2,888),C.text);
  const big=EX?r.band.toFixed(1):r.raw+'/'+QT();put(big,540,900,fit(big,D,360,120,8,888),'#FFFFFF','center');
  put(EX?(L?'LISTENING':'READING')+' BAND · TAXMINIY':'TO‘G‘RI JAVOB · QO‘SHIMCHA MASHQ',540,980,B(36),C.dim,'center');
  ['TO‘G‘RI','VAQT','SANA'].forEach((t,i)=>put(t,96+296*i,1110,B(28),C.dim));
  [r.raw+'/'+QT(),mmss(r.secs||0),styDay(r)].forEach((t,i)=>put(t,96+296*i,1184,D(56),C.text));
  x.fillStyle=C.line;for(let X=96;X<984;X+=40)x.fillRect(X,1268,Math.min(22,984-X),4);
  x.fillStyle=C.night;[40,1040].forEach(X=>{x.beginPath();x.arc(X,1270,36,0,Math.PI*2);x.fill()});
  put(gateFl(),96,1450,D(120),C.text);put('QO‘NDI',984,1430,D(56),C.green,'right');
  {const v=rvList();if(v.cls)put(v.cls.toUpperCase()+' · '+v.n+' MUHR',984,1490,B(28),C.dim,'right')}   /* Board P15, card-spec row 16b */
  put('toxirovteacher.github.io/edunest-ielts',96,1580,B(34),C.text);
  put('Norasmiy mashq natijasi · rasmiy IELTS natijasi emas',96,1640,R(28),C.dim);
  return cv}
/* Board P15 (18.12.2026, plan 8B.0 + 8B.2; look and markup: IELTS design's var/unlocks.css): the unlock engine on this page. ULO = the
   engine's helpers here (the index page has QN/pszOf/skOf; this page has TESTS and EXT): only "is it a 40-question test" matters to the
   engine, and the practice sets (EXT) are the only tests that are not; PSZ40 = the exam-format tests whose parts are not the usual sizes
   (data.js PSZT without the practice sets). pages/bpp.mjs checks ULO against data.js for every test. code/name/date give a stamp its words (the home's flight codes). */
const PSZ40={r27:[14,13,13],rp19:[14,13,13],rp23:[13,14,13],rp24:[14,13,13],rp25:[14,13,13],rp26:[14,13,13]};
const ULO={qn:id=>EXT.includes(id)?-1:40,psz:id=>PSZ40[id]||(ULO.sk(id)==='reading'?[13,13,14]:[10,10,10,10]),
  sk:id=>TESTS[id]?TESTS[id].kind:String(id)[0]==='r'?'reading':'listening',
  code:id=>{const x=TESTS[id],k=ULO.sk(id),n=x&&x.name?(String(x.name).match(/\d+$/)||[''])[0]:Object.keys(TESTS).filter(q=>TESTS[q].kind===k).indexOf(id)+1;return (k==='listening'?'L':'R')+'-'+String(n).padStart(2,'0')},
  name:id=>{const x=TESTS[id];return x&&x.name?x.name:(ULO.sk(id)==='reading'?'Reading':'Listening')+' Test '+(+ULO.code(id).slice(2))},
  date:t=>{const d=new Date(+t+5*36e5).toISOString();return d.slice(8,10)+'.'+d.slice(5,7)}};
/* this attempt as a result, and the student's results with it (once: the server's copy of it may already be in ALL) */
const styAtt=()=>{const a=RESULT&&RESULT.a;return a?{test:a.test,band:+a.band,raw:+a.raw,at:+a.at,parts:a.parts,auto:!!RESULT.auto}:null};
const styRes=()=>{const a=styAtt();return a?ALL.filter(x=>!(x.test===a.test&&+x.at===a.at)).concat([a]):ALL.slice()};
const rvKey=()=>ST+'seen:'+(S&&S.uid);
const rvSeen=()=>{try{const a=JSON.parse(localStorage.getItem(rvKey())||'[]');return Array.isArray(a)?a:[]}catch(e){return []}};
function rvMark(ids){const s=new Set(rvSeen());ids.forEach(i=>s.add(i));try{localStorage.setItem(rvKey(),JSON.stringify([...s]))}catch(e){}}
/* what this result reveals (worked out once per result): the stamps THIS attempt earned and this device has not seen (at most 5; they
   are marked seen at once, so a reveal plays once per device); none = the flight's own stamp under "Bu reys pasportingizga qo'shildi".
   Older unseen stamps wait for the passport (the dot on Profil). The demo earns nothing. */
function rvList(){const r=RESULT;if(r.rv)return r.rv;const a=styAtt();if(DEMO||!a||typeof Unlocks==='undefined')return r.rv={show:[],fresh:false,cls:'',n:0};
  let A=[];try{A=Unlocks.all(styRes(),ULO)}catch(e){}
  const seen=new Set(rvSeen()),nw=A.filter(u=>u.at===a.at&&!seen.has(u.id)).slice(0,5),t=A.find(u=>u.id==='t:'+a.test);
  if(nw.length)rvMark(nw.map(u=>u.id));
  return r.rv={show:nw.length?nw:t?[t]:[],fresh:nw.length>0,cls:Unlocks.passClass(styRes().length),n:A.length}}
const stLi=u=>{const w=Unlocks.label(u,ULO);if(!w)return '';return `<li class="st" data-k="${u.kind}"${u.kind==='b'?` data-sk="${u.skill==='reading'?'r':'l'}"`:''}><span class="st-i"><b>${esc(w.b)}</b><small>${esc(w.s)}</small></span><span class="st-t">${esc(w.t)}</span></li>`};
function rvHTML(){const v=rvList();if(!v.show.length)return '';
  return `<div class="rv" aria-live="polite"><div class="rv-pg"><p class="rv-h">${v.fresh?'Yangi muhrlar':'Bu reys pasportingizga qo‘shildi'}</p><ul class="pp-st">${v.show.map(stLi).join('')}</ul><button class="btn ink" type="button">Pasportni ochish</button></div></div>`}
/* the captain's line (8B.0.4): only once his words for this key are written (Unlocks.say().ready); never a placeholder */
function capR(){const a=styAtt();if(DEMO||!a||typeof Unlocks==='undefined')return '';let s=null;try{s=Unlocks.say(a,styRes(),ULO)}catch(e){}
  if(!s||!s.ready||Unlocks.draft(s.text))return '';const v=s.vars||{},t=s.text.replace(/\{skill\}/g,v.skill||'').replace(/\{part\}/g,v.part||'');
  return `<div class="cap" role="note" aria-label="Kapitandan"><img class="cap-ph" src="img/photo.jpg" alt="" width="40" height="40"><div><p class="cap-k">Kapitandan</p><p class="cap-t">${esc(t)}</p></div></div>`}
/* the reveal: once the band has landed (1.1 s; a practice set's raw 0.8 s) and the captain has slid in (0.3 s), the passport page slides
   up, then the stamps land 400 ms apart. Reduced motion, a hidden tab and every later drawing of this result: all at once. */
function rvRun(EX){const rv=$('#screen .rv');if(!rv)return;const b=rv.querySelector('.rv-pg>button');if(b)b.onclick=()=>{location.href='./#/me/profil'};
  const S=[...rv.querySelectorAll('li.st')],all=()=>{rv.classList.add('is-in');S.forEach(x=>x.classList.add('is-in'))};
  if(RESULT.rvDone||landRm()||document.hidden){RESULT.rvDone=1;return all()}
  RESULT.rvDone=1;setTimeout(()=>{if(!rv.isConnected)return;rv.classList.add('is-in');S.forEach((x,i)=>setTimeout(()=>{if(rv.isConnected)x.classList.add('is-in')},400*(i+1)))},EX?1400:1100)}
/* V2 (I2-04): one next step from this attempt's own evidence, said to be a suggestion from one attempt (no trend from other formats) */
function nextStep(r,wrong){
  const per=DOC.parts.map((p,i)=>({i,t:p.title,w:wrong.filter(n=>n>=p.from&&n<=p.to).length})).sort((a,b)=>b.w-a.w)[0];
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
  if(MODE==='review'){
    RESULT={raw:+R.raw,band:+R.band,ok:sc.ok,parts:sc.parts};ui.mode='review';shell();
    $('#timer').textContent=R.raw+' / '+QT()+(QT()===40?' · Band '+(+R.band).toFixed(1):'');
    /* answers cut when they were saved (very long ones): the missing ones show as not answered */
    savedBar('Ko‘rib chiqish',sc.raw<+R.raw?'Bu urinishning ba’zi javoblari saqlanmagan: ular “javob berilmagan” bo‘lib ko‘rinadi.':'',true);
    /* 09.12.2026: the Reading analysis of this attempt (the same newest saved attempt reading-tahlil.html opens) */
    if(AN.includes(TID))$('#rbar .reviewbar').insertAdjacentHTML('beforeend',`<a class="btn ink" href="reading-tahlil.html#${TID}">Tahlil olami</a>`);
    showPart(0);return}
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
