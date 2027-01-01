
const CLOUD_URL = "https://tuffyskazbkbezsghgtk.supabase.co/functions/v1/api-ielts";
const LOGO=new URL('img/logo.png',document.baseURI).href;
const ST='edunest_ielts:';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
/* shared with the app (build.py fills these in): reading the test files (shared/crypt.js), scoring (shared/score.js), the highlighter (hl.js) */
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
function fetchRetry(url,o){
  const gaps=[500,1500,3000],on=o&&o.onBytes;
  return (async()=>{
    let err=null;
    for(let i=0;i<=gaps.length;i++){
      if(i)await new Promise(r=>setTimeout(r,gaps[i-1]));
      try{
        const r=await fetch(url);
        if(!r.ok){err=new Error(url+': '+r.status);if(r.status<500&&r.status!==408&&r.status!==429)break;continue}
        if(!on||!r.body||!r.body.getReader)return r;
        const size=+r.headers.get('content-length')||0,rd=r.body.getReader(),parts=[];let n=0;
        on(0,size);
        for(;;){const x=await rd.read();if(x.done)break;parts.push(x.value);n+=x.value.length;on(n,size)}
        return new Response(new Blob(parts),{status:r.status,statusText:r.statusText,headers:r.headers});
      }catch(e){err=e}
    }
    throw err;
  })();
}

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
const HP=location.hash.replace('#','').split('/'),TID=HP[0],MODE=['review','redo','cert','mashq','takror','eshit','tahlil'].includes(HP[1])?HP[1]:'';
/* 23.12.2026 (BIG-STEPS Part 5): #<id>/mashq/<n,n,…>/<type> = practise only these questions (Savol turlari, app/xona.js; the type: for the
   way back and the practice log); #<id>/takror/<n,n,…> = today's review of these mistakes of the latest attempt (Xatolarim). Both: no result,
   no band, no km (openPractice); a review sends only the days its mistakes come back (shared/score.js revSync), a practice sends nothing */
const PTY=/^[a-z_]{2,16}$/.test(HP[3]||'')?HP[3]:'';
/* a practice opened from the app's own pages: the type's name and the sets to go on with (app/xona.js qtNote, this tab only) */
const PNT=(()=>{try{const o=JSON.parse(sessionStorage.getItem(ST+'qtn')||'null');return o&&o.c===PTY&&Array.isArray(o.S)?o:{S:[]}}catch(e){return {S:[]}}})();
const PRAC=MODE==='mashq'||MODE==='takror'?MODE:'',PNS=PRAC?[...new Set(String(HP[2]||'').split(',').map(Number).filter(n=>Number.isInteger(n)&&n>0))]:[];
/* 23.12.2026 «Bitta matn»: #<id>/mashq/<n,…>/matn = one text (app/xona.js mtList). A practice like the others, and: a clock of 20 minutes that only tells the time (it counts while the page is seen and
   never closes anything), the answers and the clock kept on this device until «Tekshirish» (mtKey), its own note in the practice log (<id>:m<passage>: a question type can start at the same number) */
const MTX=PRAC==='mashq'&&PTY==='matn',MT_S=1200;
/* 28.12.2026 «Bitta qism»: #<id>/mashq/<n,…>/qism = Part 1 of a Listening test alone (shared/score.js QISM: its seconds; app/xona.js qsList). A practice like the others, but it opens with a choice (qsIntro): «Imtihon» = heard once,
   without a stop, «Mashq» = with a player that stays inside the part; the sound starts with that press. QS_ON=false: such an address leads to the list of whole tests */
const QS_ON=true,QSM=QS_ON&&PRAC==='mashq'&&PTY==='qism'&&!!QISM[TID];
/* #<id>/mock = one step of IELTS AI's full mock (mock.html): the exam as always, also for a test with Tahlil olami and always with the
   clock (retry); its result's first button goes on with the mock */
const MOCKST=HP[1]==='mock';
/* V2 (local, not live): test.html#demo = the public 3-question demo (demo.json, plain, no sign-in, nothing sent or kept) */
/* V2: the public demo. 09.12.2026 his "Show it anyway": ON, knowing demo.json is a plain public file with 4 Reading 27 answers and their
   explanations (every other test's evidence stays inside its encrypted file) */
const DEMO_ON=true;const DEMO=DEMO_ON&&TID==='demo'&&!MODE;const T=DEMO?{kind:'reading',min:0}:TESTS[TID];
/* upgrade U2 (13.12.2026): the answer given to question 1 on the landing (app/tryit.js, sessionStorage ST+'demoq1') is read once and
   removed when the demo opens; "Demoni boshlash" then starts with it and goes on at question 2. Only TRUE / FALSE / NOT GIVEN count */
let DQ1=null;
function demoQ1(){let v=null;try{v=sessionStorage.getItem(ST+'demoq1');sessionStorage.removeItem(ST+'demoq1')}catch(e){}return ['TRUE','FALSE','NOT GIVEN'].includes(v)?v:null}
/* V2 (IEL-03): the sets with more than 40 questions are extra practice, not the exam format (build.py checks this list against the files) */
const EXT=['lp1','lp2','lp3','lp4','lp5','lp6','lp7','lp8','lp9','lp10','rp1','rp2','rp3','rp4','rp5','rp7','rp8','rp9','rp14'];
/* 09.12.2026: the tests with a Reading analysis ("Tahlil olami", reading-tahlil.html#<id>, made by IELTS materials). One flow (his words
   the same evening: "the student need to do the test before entering to the tahlil olami"): they are taken there, the test first, then
   its analysis; this player only finishes an attempt it already holds on this device (oldRun). This is the one list: build.py copies it
   into tahlil/reading-tahlil.html and the app (data.js) */
const AN=['rp1','rp2','rp3','rp4','rp5','rp6','rp7','rp8','rp9','rp10','rp11','rp12','rp13','rp14','rp15','rp16','rp17','rp18','rp19','rp20','rp21','rp22','rp23','rp24','rp25','rp26','r27','rp28','rp29','rp30','r1','r2','r3','r4','r5','r6','r7','r8','r10'];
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
/* 28.12.2026: «Qolganlarini qayta ishlash» in a practice: what was right already and what was repaired by ear (the numbers). They stand in their boxes, green and locked, as in the redo of a whole test; not counted again */
const KEEP=new Set();

function toast(m,ms){const t=$('#toast'),b=$('#exam .nav'),r=b&&b.getBoundingClientRect();t.style.bottom=r&&r.height?Math.round(innerHeight-r.top+12)+'px':'';t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),ms||2600)}
function screen(html){rvOff();$('#exam').classList.add('hide');const s=$('#screen');s.classList.remove('hide');s.innerHTML=`<div class="card">${html}</div>`}
function brandHTML(){return `<a class="brand" href="./#/me"><img src="${LOGO}" alt=""><span>EDUNEST<small>IELTS platformasi</small></span></a>`}
function fail(h,p,link,lt){screen(`${brandHTML()}<h1>${esc(h)}</h1><p class="muted">${esc(p)}</p><a class="btn" href="${link||'./#/login'}">${esc(lt||'Kirish')}</a>`)}

/* decrypt(buf, ik), fetchBin(name, onp): shared/crypt.js */

/* ---------- boot ---------- */
async function boot(){
  if(!T){fail('Test topilmadi','Havola noto‘g‘ri. Bosh sahifadan testni tanlang.','./#/me','Bosh sahifa');return}
  if(DEMO){USER={name:'Mehmon'};try{DOC=await fetch('demo.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return r.json()})}catch(e){fail('Demo ochilmadi','Internetni tekshirib, sahifani yangilang.','javascript:location.reload()','Qayta urinish');return}
    document.title='EDUNEST IELTS · 3 savollik demo';DQ1=demoQ1();intro(null);return}
  /* 09.12.2026 (one flow): a test with Tahlil olami opens there (#<id>, /review and /redo alike), unless this device holds an attempt
     of it for this player (half-done, or finished and not sent): that one is finished here first. /cert stays here (openCert) */
  if(AN.includes(TID)&&MODE!=='cert'&&!PRAC&&!MOCKST&&!(S&&oldRun())){location.replace('reading-tahlil.html#'+TID);return}
  if(!S){fail('Avval kiring','Testni ishlash uchun avval kiring — 10 soniya.','./#/login','Kirish');return}
  try{sessionStorage.removeItem(ST+'want')}catch(e){}   /* V2: the skill chosen before sign-in has done its job */
  /* api-ielts v2: imy = what ime gives + every own result with its saved answers (the result screen, review, redo); the old server
     (v1) answers imy with 'bad request': then ime, as before */
  const ask=a=>fetch(CLOUD_URL+'?'+new URLSearchParams({action:a,id:S.uid,t:S.t})).then(r=>r.json()).catch(()=>null);
  let me=await ask('imy');V2=!!(me&&me.ok);
  if(me&&me.ok===false&&me.error==='bad request')me=await ask('ime');
  const out=!!me&&me.error==='auth';   /* only this answer means an old sign-in; every other failure is the server's own and passes */
  if(!me||!out&&(!me.ok||!me.ik)){/* V2 (IEL-01): no internet (or a server that fails), but a finished attempt of this test is kept here: its result opens from this device */
    const a=OB.list(S.uid).filter(x=>x.test===TID&&x.via!=='t'&&Array.isArray(x.pt)).sort((x,y)=>(y.at||0)-(x.at||0))[0];   /* via 't' = made in Tahlil olami: its own page */
    if(a&&!MODE){USER={name:S.name||''};DOC={title:a.title||TID,parts:a.pt.map(([title,from,to])=>({title,from,to})),answers:{},shim:1};reopen(a);return}
    if(me)fail('Server javob bermadi','Birozdan keyin qayta urinib ko‘ring.','javascript:location.reload()','Qayta urinish');else fail('Internet yo‘q','Ulanishni tekshirib, sahifani yangilang.','javascript:location.reload()','Qayta urinish');return}
  if(out){ls.set('session',null);fail('Qayta kiring','Kirish muddati tugagan. Qayta kiring.');return}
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
  if(AN.includes(TID)&&!saved&&!MOCKST){location.replace('reading-tahlil.html#'+TID);return}
  if(MOCKST&&!saved&&mockGot()){location.replace('mock.html');return}
  intro(saved);
}
/* the mock running on this device (IELTS AI's edunest_ielts:mock:<uid>, read only) already has its result of this test: the way on is
   mock.html, not the same test again. mock.html's own rule (its pickUp), so the two pages never send the student back and forth: a result
   newer than base (the newest one before the step, by the server's clock); a step begun offline has no base: from its start on */
function mockGot(){const m=devGet(ST+'mock:'+S.uid),s=m.v===1&&[m.L,m.R].find(x=>x&&x.test===TID);
  return !!s&&(s.band!=null||!!s.st&&ALL.some(r=>r.test===TID&&(s.base!=null?+r.at>+s.base:+r.at>=s.st-120000)))}
/* 09.12.2026 (one flow): this device holds an attempt of this test for this player: half-done (loadState), or finished and not yet sent
   (an outbox entry not made in Tahlil olami). The same rule as the loader's and the app's (data.js oldRun) */
function oldRun(){return !!loadState()||OB.list(S.uid).some(a=>a.test===TID&&a.via!=='t')}
/* a test in progress on this device: {A, start, end, F (the flagged questions; a state saved by the old player has none)} */
const stKey=()=>'run:'+S.uid+':'+TID;
/* the second try of one text (28.12.2026, 3 MAIN PLATFORMS). The first «Tekshirish» says only which are right; the paragraph of the question is lit (mtLight), and the rest is answered again; the second one shows the
   keys, the proof in the text, the reason and the trap, from the locked notes of Tahlil olami (ielts-<id>-an, IELTS materials: MTD). The first try is the one that is noted (pracMark). Without the notes: the
   second try all the same, no light, then the keys alone. ui.two = {ns: the text's questions, left: open again (a «Choose TWO» set whole), said: {n: what was tried}, k: right at first, min, end: 1 = the keys are shown} */
const MT2_ON=true;let MTD=null;
const mtTry=()=>ui.two&&!ui.two.end?ui.two:null,pracSees=n=>OPEN.has(n)||!!mtTry()&&ui.two.ns.includes(n);
const mtP=()=>PNS.length?partOf(PNS[0])+1:0,mtKey=()=>'matn:'+S.uid+':'+TID+':'+mtP();
function saveState(){if(ui.qs){qsSave();return}if(MTX&&ui.mt&&ui.mode==='redo'){ls.set(mtKey(),JSON.stringify({A,s:Math.round(ui.mt.s),c:ui.cur,two:mtTry()||undefined}));return}if(ui.mode!=='exam'||DEMO)return;ls.set(stKey(),JSON.stringify(Object.assign({A,start:ui.start,end:ui.end,free:ui.free?1:0,lv:ui.lv||0,F:Object.keys(FL).map(Number).sort((x,y)=>x-y),p:ui.part,c:ui.cur},ui.free?{us:Math.round(ui.us||0)}:{},ui.free&&audio?{ap:Math.round(audio.currentTime*10)/10,ae:ui.audioEnded?1:0}:{})))}
/* 28.12.2026: a try without a limit («vaqt cheklanmagan, shoshilmang») does not run on while the page is closed: us = the seconds spent with the page open, ap = the place in the recording, ae = it was heard to
   its end; kept with the answers, and every five seconds (tick). A try begun before this has none of them: its time is the clock's, as it was */
const usOf=s=>s.us!=null?Math.max(0,+s.us||0):Math.max(0,(Date.now()-s.start)/1000);
/* V2 (IEL-02): a state whose time ran out while the page was closed is no longer dropped quietly: its answers are offered for submitting */
function loadState(){try{const s=JSON.parse(ls.get(stKey())||'null');if(s&&s.A&&s.end){s.expired=s.end<=Date.now();if(s.expired&&!Object.keys(s.A).some(k=>String(s.A[k]).trim()))return null;return s}}catch(e){}return null}
const hlPre=()=>ST+'hl:'+(S?S.uid:'guest')+':'+TID+':';   /* the highlights of this test on this device: + the part's number */

function intro(saved){
  if(saved&&saved.expired){expiredScreen(saved);return}
  const L=T.kind==='listening',fr=DEMO||(saved?!!saved.free:retry()),EX=QT()===40;
  const lab=DEMO?'<span class="v2-lab">Bepul demo · kirish shart emas</span>':EX?'<span class="v2-lab">Imtihon formati · 40 savol</span>':`<span class="v2-lab px">Qo‘shimcha mashq · ${QT()} savol (imtihonda 40)</span>`;
  /* 28.12.2026: no list of rules on the start screen any more, it was too much to read before a test. One sentence stays, the one that costs time when it is not known: the clock goes on when the page is
     closed; or, on a second try, how long the first one took and that it gives no km (the tile says that there is no clock). All else is said where it happens: the sound check, «Audio to‘xtadi», «Audio tugadi», the buttons, the result */
  const more=DEMO?'':fr?` <b>Qayta urinish</b>${firstMins()?` (1-urinish: ${firstMins()} daqiqa)`:''}. Km faqat birinchi urinishda beriladi.`:' Sahifani yopsangiz ham vaqt davom etadi.';
  screen(`${brandHTML()}${lab}<h1 class="st-h">${esc(DOC.title)}</h1><p class="muted">${DEMO?'Haqiqiy Reading testidan olingan parcha va 3 ta savol. Telefon raqami yoki kirish shart emas.':L?'Kompyuterdagi IELTS formatida: audio faqat bir marta eshittiriladi.':'Kompyuterdagi IELTS formatida: matn va savollar yonma-yon.'}${more}</p>
   <div class="facts">${DEMO?'<div><b>1</b><small>matn (parcha)</small></div><div><b>3</b><small>savol</small></div><div><b>∞</b><small>vaqt cheklanmagan</small></div>':`<div><b>${DOC.parts.length}</b><small>${L?'qism':'matn'}</small></div><div><b>${QT()}</b><small>savol</small></div>${fr?'<div><b>∞</b><small>vaqt cheklanmagan</small></div>':`<div><b>${L?'~'+(T.min||35):'60'}</b><small>daqiqa</small></div>`}`}</div>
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
  $('#xsub').onclick=()=>{A=sv.A||{};FL={};(Array.isArray(sv.F)?sv.F:[]).forEach(q=>{if(q>=1&&q<=QT())FL[q]=1});ui.start=sv.start;ui.end=sv.end;ui.free=!!sv.free;ui.us=usOf(sv);ui.lv=+sv.lv>0?Math.floor(+sv.lv):0;ui.mode='exam';submit(true)};   /* (Task 18: its leaves go with it) */
  $('#restart').onclick=()=>confirmRestart(sv)}
function confirmRestart(sv){let n=0;for(const k in (sv.A||{}))if(String(sv.A[k]).trim())n++;const back=document.activeElement;
  modal(`<h2>Boshidan boshlaysizmi?</h2><p class="muted">Hozirgi javoblaringiz (${n} ta) o‘chadi. «Bekor qilish»ni bossangiz, ular saqlanib qoladi.</p>
    <div class="row2"><button class="btn line" id="mNo">Bekor qilish</button><button class="btn" id="mYes">Ha, boshidan</button></div>`);
  $('#mNo').focus();$('#mNo').onclick=()=>{closeModal();if(back&&back.focus)back.focus()};$('#mYes').onclick=()=>{closeModal();ls.set(stKey(),null);intro(null)}}
/* the test's audio, decrypted on this device once (the exam, and review / redo when the student asks for it) */
let AUP=null,AUF=null;   /* one download at a time: whoever asks meanwhile waits for the same one, the newest sees its progress; after an error, or 25 s without one byte, the next asks again */
function getAudio(onp){if(audioUrl)return Promise.resolve(audioUrl);AUF=onp||AUF;
  if(!AUP)AUP=fetchBin(DOC.audio,p=>{if(AUF)AUF(p)},25000).then(b=>decrypt(b,IK)).then(raw=>audioUrl=URL.createObjectURL(new Blob([raw],{type:'audio/mpeg'}))).finally(()=>{AUP=AUF=null});
  return AUP}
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
  let at=0;if(saved){const F=!!saved.free,over=x=>isFinite(audio.duration)&&x>=audio.duration;at=F&&saved.ap!=null?Math.max(0,+saved.ap-2):Math.max(0,(Date.now()-saved.start)/1000);   /* a timed try: the recording ran on with the clock */
    if(F?saved.ae:over(at)){start(saved,{ended:1});return}if(F&&over(at))at=0}
  try{audio.currentTime=at}catch(e){}
  LSES.on();let ok=false;try{await audio.play();ok=await heard(audio,8000)}catch(e){ok=false}
  if(!ok){try{audio.pause()}catch(e){}go.disabled=false;go.textContent=gt;
    aerr(saved?'Audio davom etmadi — ovoz chiqmadi. Qayta bosing; bo‘lmasa, sahifani yangilang.':'Audio boshlanmadi — ovoz chiqmadi. Vaqt boshlanmadi, hech narsa hisoblanmadi. Qayta bosing; bo‘lmasa, sahifani yangilang.');return}
  start(saved,{playing:1});
}

/* ---------- exam ---------- */
function start(saved,o){
  o=o||{};const L=T.kind==='listening';FL={};ui.w={};ui.mode='exam';ui.held=0;ui.audioEnded=!!(L&&o.ended);if(NATIJA_ON&&!DEMO&&!MOCKST)setTimeout(()=>natijaMod().catch(()=>{}),6000);   /* the clear result's files, long before they are needed */
  ui.lv=saved&&+saved.lv>0?Math.floor(+saved.lv):0;   /* redesign Task 18: the leaves so far (a new attempt starts at 0) */
  ui.free=DEMO||(saved?!!saved.free:retry());
  if(saved){A=saved.A||{};ui.start=saved.start;ui.end=saved.end;(Array.isArray(saved.F)?saved.F:[]).forEach(n=>{if(n>=1&&n<=QT())FL[n]=1})}
  else{A={};HL.clear(hlPre());ui.start=Date.now()-(L&&audio?audio.currentTime*1000:0);ui.end=ui.start+(ui.free?30*864e5:(L?((audio&&isFinite(audio.duration)?audio.duration:1970)+DOC.review):DOC.minutes*60)*1000)}   /* a new attempt starts without highlights */
  ui.us=ui.free&&saved?usOf(saved):0;ui.tk=Date.now();
  const q2=DEMO&&!saved&&!!DQ1;if(q2){A[1]=DQ1;DQ1=null}   /* upgrade U2: the landing's answer is question 1's */
  saveState();
  shell();showPart(saved&&saved.p>=0&&saved.p<DOC.parts.length?saved.p:0);
  if(saved&&saved.c>=1&&saved.c<=QT())goQ(saved.c);   /* V2: back to the question the student was on */
  else if(q2)goQ(2);
  ui.tick=setInterval(tick,500);tick();wakeOn();   /* (Task 18: the screen stays awake while the exam runs) */
  if(L){watchAudio();banner()}
}
/* the exam's frame (also for review and redo): top bar, the part's title, the passage / questions, the bottom navigator */
function shell(){
  rvOff();const L=T.kind==='listening',ex=$('#exam');
  $('#screen').classList.add('hide');ex.classList.remove('hide');
  ex.innerHTML=`<div class="top">${brandHTML().replace('./#/me','javascript:void 0')}<span class="who">Test taker: <b>${esc(USER.name)}</b></span>
     <div class="timer" id="timer">--:--</div>
     <div class="tools">${L&&(ui.mode==='exam'||(ui.qs&&ui.qs.m==='exam'))?`<label class="vol" title="Volume">${IC.vol}<input type="range" id="vol" min="0" max="1" step="0.05" value="${ls.get('vol')||0.9}" aria-label="Volume"></label>`:''}
       <button class="ib" id="optsBtn" aria-label="Options">${IC.gear}</button><button class="ib" id="fsBtn" aria-label="Full screen">${IC.full}</button></div></div>
   <div id="rbar"></div><div id="ban"></div>
   <div class="ptitle" id="ptitle"></div>
   <div class="mtabs ${L?'hide':''}" id="mtabs"><button class="on" data-v="p">Passage</button><button data-v="q">Questions</button></div>
   <div class="body ${L?'':'split'}" id="body">${L?'':'<div class="pane passage" id="pp"></div><div class="divider" id="div" role="separator" aria-label="Resize"></div>'}<div class="pane qs" id="pq"></div></div>
   <div class="nav"><div class="parts" id="parts"></div>
     <button type="button" class="tb" id="flag" aria-pressed="false"><span class="fi" aria-hidden="true">⚑</span><span>Belgilash</span></button>
     <button type="button" class="tb" id="xgrid" aria-label="Savollar">${IC.grid}<span>Savollar</span><b id="xgn"></b></button>
     <div class="arrows"><button class="ib" id="prev" aria-label="Previous">${IC.prev}</button><button class="ib" id="next" aria-label="Next">${IC.next}</button></div><button class="submit" id="sub">${ui.mode==='redo'?'Tekshirish':ui.mode==='review'?'Bosh sahifa':'Submit'}</button></div>`;
  bindTop();renderParts();wmPP();
}
/* redesign Task 18 (spec 8.2): the watermark: the signed-in student's own name and @username, faint, behind the Reading passage (the
   exam, the review, a redo; its dark tile on Dark). Never on Listening (no passage pane), never on the public demo (no one signed in). */
function wmPP(){const e=$('#pp');if(!e||DEMO||!USER||!USER.name)return;wmark(e,USER.name,USER.tgu||'')}
function bindTop(){
  $('#fsBtn').onclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{})};
  $('#optsBtn').onclick=e=>{e.stopPropagation();toggleOpts()};
  const v=$('#vol');if(v){v.oninput=()=>{if(audio)audio.volume=+v.value;ls.set('vol',v.value)}}
  $('#prev').onclick=()=>stepQ(-1);$('#next').onclick=()=>stepQ(1);
  $('#flag').onclick=flagToggle;$('#xgrid').onclick=qmap;
  /* the button that checked becomes the way back at the same place: the second tap of a double tap (0.7 s) must not take the student away
     from the answers */
  $('#sub').onclick=()=>ui.mode==='checked'&&Date.now()-ui.chkAt<700?0:ui.mode==='review'?(DEMO?results2():location.href='./#/me'):ui.mode==='redo'?check():ui.mode==='checked'?NTR.ok?natijaBack():location.href=PRAC?pracBack()[0]:'./#/me/xato':confirmSubmit();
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
  if(ui.free){const n=Date.now();ui.us+=Math.min(2,Math.max(0,(n-ui.tk)/1000));ui.tk=n;if((ui.hs=(ui.hs||0)+1)%10===0)saveState();   /* one step at a time: a sleeping phone adds nothing */
    const el=Math.round(ui.us),t=$('#timer');   /* a 2nd or later try: no limit, the time spent counts up */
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
  if(!(ui.cur>=p.from&&ui.cur<=p.to))ui.cur=PRAC?Math.min(...[...OPEN].filter(n=>n>=p.from&&n<=p.to),p.to):p.from;   /* the current question (⚑ flags it) is in the part on screen */
  wire();if(ui.mode==='review'||ui.mode==='checked')mark();else if(ui.mode==='redo'&&!PRAC)lockRight();if(PRAC){pracHide();HEARD.forEach(lockRight);KEEP.forEach(shutRight);if(mtTry())lockRight()}if(ui.two)mtDraw();
  paintNav();setCur(ui.cur);HL.scan();eshBtns();
  if(ui.mode==='review'||$('#trp'))trpShow(i);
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
function lockRight(one){   /* one: only this question (joyHeard, shutRight) */
  $$('#pq input, #pq select').forEach(x=>{let ns;
    if(x.type==='checkbox'){const box=x.closest('[data-grp]'),g=box&&grpOf(+box.dataset.grp.split('-')[0]);ns=g?g.q:[]}   /* a set opens whole */
    else ns=[+(x.dataset.q||String(x.name||'').replace(/^q/,''))];
    if(ns.some(n=>OPEN.has(n))||(one&&!ns.includes(one)))return;
    x.disabled=true;if(ns.some(oth))return;
    if(x.matches('input.gap,select'))x.classList.add('ok-in');
    else if(x.checked){const c=x.closest('label')||x.closest('td');if(c)c.classList.add(c.tagName==='TD'?'key-cell':'key-opt')}})}
function elFor(n){const g=grpOf(n);if(g)return $(`#pq [data-grp="${g.q[0]}-${g.q[g.q.length-1]}"]`);return $(`#pq [data-q="${n}"]`)||$(`#pq [data-n="${n}"]`)||($(`#pq input[name="q${n}"]`)||{}).closest&&$(`#pq input[name="q${n}"]`).closest('tr,[data-k=q],label')}
function partOf(n){return DOC.parts.findIndex(p=>n>=p.from&&n<=p.to)}
/* among the open mistakes a red ring round option A read as «your wrong answer»: a choice gets the focus there only from a keyboard (24.12.2026) */
let KEYED=false;addEventListener('keydown',()=>{KEYED=true},true);addEventListener('pointerdown',()=>{KEYED=false},true);
function goQ(n,flash){const i=partOf(n);if(i!==ui.part)showPart(i);
  if(window.innerWidth<=860&&T.kind==='reading'){$$('#mtabs button')[1].click()}
  const el=elFor(n);if(el){el.scrollIntoView({behavior:'smooth',block:'center'});const f=el.matches('input,select')?el:el.querySelector('input,select');if(f&&!f.disabled&&(ui.mode==='exam'||ui.mode==='redo'&&(KEYED||!/radio|checkbox/.test(f.type))))setTimeout(()=>f.focus({preventScroll:true}),250);
    if(flash){const b=el.closest('[data-k=q],[data-k=row],tr,p,li,[data-grp]')||el;b.classList.remove('xflash');void b.offsetWidth;b.classList.add('xflash');setTimeout(()=>b.classList.remove('xflash'),1900)}}
  setCur(n);if(ui.mode==='review')trpTo(n)}
function setCur(n){ui.cur=n;$$('.num').forEach(b=>b.classList.toggle('now',+b.dataset.n===n));flagBtn();if(ui.two)mtLight()}
function stepQ(d){if(PRAC){const q=[...OPEN].sort((a,b)=>a-b),i=q.indexOf(ui.cur),n=q[i<0?0:Math.min(q.length-1,Math.max(0,i+d))];if(n)goQ(n);return}const n=Math.min(QT(),Math.max(1,(ui.cur||DOC.parts[ui.part].from-(d>0?1:0))+d));goQ(n)}
const answered=n=>isAnswered(A,n);
/* a question's state in the navigator and the grid: answered / empty (exam), right / wrong (review, a checked redo), open / right (redo) */
/* while three mistakes of a clear result are repaired: another mistake of that test. It stands locked, neither green nor red, and its key is not shown; the count is the result's own */
const oth=n=>!!NTR.ok&&!NTR.R.ok[n]&&!NTR.ns.includes(n),okN=n=>NTR.ok?!!NTR.R.ok[n]:qState(n)==='ok';
const qState=n=>mtTry()&&pracSees(n)&&!OPEN.has(n)?'ok':(PRAC&&!OPEN.has(n))||oth(n)?'':ui.mode==='exam'?(answered(n)?'an':''):ui.mode==='redo'?(OPEN.has(n)?(answered(n)?'an':''):'ok'):RESULT&&RESULT.ok?(RESULT.ok[n]?'ok':'bad'):'';
function paintNav(){
  $$('.num').forEach(b=>{const n=+b.dataset.n,s=qState(n);b.classList.toggle('ans',s==='an');b.classList.toggle('right',s==='ok');b.classList.toggle('wrong',s==='bad');b.classList.toggle('fl',ui.mode==='exam'&&!!FL[n]);if(PRAC)b.hidden=!pracSees(n)});
  if(PRAC)$$('#parts .part').forEach(x=>{const p=DOC.parts[+x.dataset.i];x.style.display=[...OPEN].some(n=>n>=p.from&&n<=p.to)?'':'none'});   /* .part is a flex box: [hidden] would not hide it */
  DOC.parts.forEach((p,i)=>{let c=0,k=0;for(let q=p.from;q<=p.to;q++){if(answered(q))c++;if(okN(q))k++}const e=$('#cnt'+i);if(e)e.textContent=ui.mode==='exam'?c+' of '+(p.to-p.from+1):k+' / '+(PRAC?Array.from({length:p.to-p.from+1},(_,j)=>p.from+j).filter(pracSees).length:p.to-p.from+1)});
  const g=$('#xgn');if(g){let a=0;for(let q=1;q<=QT();q++)if(answered(q))a++;g.textContent=ui.mode==='exam'?a+'/'+QT():''}
  flagBtn()}
/* ⚑: flag / unflag the current question (kept with the test in progress) */
function flagBtn(){const b=$('#flag');if(!b)return;b.hidden=ui.mode!=='exam';const on=!!FL[ui.cur];b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
  b.setAttribute('aria-label',ui.cur?ui.cur+'-savolni '+(on?'belgilashdan olish':'belgilash'):'Savolni belgilash')}
function flagToggle(){if(ui.mode!=='exam'||!ui.cur)return;const n=ui.cur;if(FL[n])delete FL[n];else FL[n]=1;saveState();paintNav()}
/* "Savollar": all 40 numbers by part (answered / empty / flagged / current; in review right / wrong); a tap opens that question */
function qmap(){
  const ex=ui.mode==='exam',rev=!ex&&ui.mode!=='redo';let a=0,k=0;for(let q=1;q<=QT();q++){if(answered(q))a++;if(okN(q))k++}const fl=Object.keys(FL).length;
  const cell=n=>{const s=qState(n);let c=s;if(ex&&FL[n])c+=' fl';if(n===ui.cur)c+=' now';
    return `<button type="button" class="qc ${c}" data-n="${n}" aria-label="${n}-savol: ${oth(n)?'hozir yopiq':s==='ok'?'to‘g‘ri':s==='bad'?'xato':s==='an'?'javob berilgan':'bo‘sh'}${ex&&FL[n]?', belgilangan':''}">${n}</button>`};
  const parts=DOC.parts.map((p,i)=>{const ns=[];for(let q=p.from;q<=p.to;q++)if(!PRAC||pracSees(q))ns.push(q);if(!ns.length)return '';const d=ns.filter(n=>ex?answered(n):okN(n)).length;
    return `<div class="qm-p${i===ui.part?' on':''}"><b>${esc(p.title)}<em>${d}/${ns.length}</em></b><div class="qm-g">${ns.map(cell).join('')}</div></div>`}).join('');
  const d=document.createElement('div');d.className='ov qm';
  d.innerHTML=`<div class="md" role="dialog" aria-modal="true" aria-label="Savollar"><div class="qm-h"><h3>Savollar</h3><button type="button" class="qm-x" aria-label="Yopish">✕</button></div>
    <p class="qm-s">${ex?`${a} / ${QT()} javob · ${QT()-a} ta bo‘sh${fl?' · '+fl+' ta belgilangan':''}`:PRAC?`${OPEN.size} ta savol`:ui.mode==='redo'?`${OPEN.size} ta xato ochiq · ${[...OPEN].filter(answered).length} tasiga javob yozildi`:NTR.ok?`✓ ${k} to‘g‘ri · ${NTR.ns.filter(n=>RESULT.ok[n]).length} ta tuzatildi`:`✓ ${k} to‘g‘ri · ✗ ${QT()-k} xato`}</p>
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
  out:'.reviewbar',skip:'.key,.tip,.qnum,b.qb,.mt-was,.mt-at',top:()=>{const b=$('#body');return b?b.getBoundingClientRect().top:0},
  bottom:()=>{const n=$('#exam .nav');return n?Math.max(0,innerHeight-n.getBoundingClientRect().top):0}});

/* ---------- options ---------- */
function toggleOpts(){let o=$('#opts');if(o){o.remove();return}
  o=document.createElement('div');o.className='opts';o.id='opts';const fs=fsNow();const dk=document.body.classList.contains('dark');
  o.innerHTML=`<h4>Text size</h4><div class="seg">${[['15','A−'],['17','A'],['19','A+'],['22','A++']].map(([v,l])=>`<button data-fs="${v}" class="${fs===v?'on':''}">${l}</button>`).join('')}</div>
    <h4>Contrast</h4><div class="seg"><button data-c="0" class="${dk?'':'on'}">Light</button><button data-c="1" class="${dk?'on':''}">Dark</button></div>`;
  document.body.appendChild(o);o.onclick=e=>e.stopPropagation();
  o.querySelectorAll('[data-fs]').forEach(b=>b.onclick=()=>{ls.set('fs',b.dataset.fs);applyOpts();toggleOpts();toggleOpts()});
  o.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ls.set('dark',b.dataset.c);applyOpts();toggleOpts();toggleOpts()})}
document.addEventListener('click',()=>{const o=$('#opts');if(o)o.remove()});
/* redesign Task 18: the text sizes A− 15 / A 17 / A+ 19 / A++ 22 px, A when nothing is saved; a size the old player saved (14, 16, 18,
   21) opens as its new step. Light / Dark also redraws the watermark's tile. */
const FS_OLD={'14':'15','16':'17','18':'19','21':'22'};
function fsNow(){const v=ls.get('fs');return FS_OLD[v]||(['15','17','19','22'].includes(v)?v:'17')}
function applyOpts(){document.documentElement.style.setProperty('--fs',fsNow()+'px');document.body.classList.toggle('dark',ls.get('dark')==='1');wmPP()}
applyOpts();

/* ---------- submit + scoring ---------- */
/* Task 22 (13.12.2026, IELTS - WORK - JS): a keyboard user goes into the dialog (its first button takes the focus, not left behind it);
   closing it gives the focus back to what had it */
let MFOC=null;
function modal(html){const m=$('#modal');MFOC=document.activeElement;m.innerHTML=`<div class="card">${html}</div>`;m.classList.remove('hide');m.onclick=e=>{if(e.target===m)closeModal()};
  const b=m.querySelector('button,[href],input,select,textarea');if(b)b.focus()}
function closeModal(){$('#modal').classList.add('hide');const f=MFOC;MFOC=null;if(f&&f.isConnected&&typeof f.focus==='function')f.focus()}
function confirmSubmit(){let miss=0;for(let q=1;q<=QT();q++)if(!answered(q))miss++;
  modal(`<h2>Testni topshirasizmi?</h2><p class="muted">${miss?`<b>${miss} ta savol</b> javobsiz qoldi. Topshirgandan keyin javoblarni o‘zgartirib bo‘lmaydi.`:'Barcha savollarga javob berdingiz.'}</p>
    <div class="row2"><button class="btn line" id="mNo">Qaytish</button><button class="btn" id="mYes">Topshirish</button></div>`);
  $('#mNo').onclick=closeModal;$('#mYes').onclick=()=>{closeModal();submit(false)}}
/* norm(), isAnswered(), scoreAll(): shared/score.js */
/* 06.12.2026 (Multi-Level §51, the Booster update): a test done before = its 2nd or later try: no time limit, the time spent is recorded
   (the result's mins, as always) and shown on the result next to the first try's */
const retry=()=>!MOCKST&&ALL.some(x=>x.test===TID);
const firstMins=()=>{const f=ALL.filter(x=>x.test===TID).sort((a,b)=>(a.at||0)-(b.at||0))[0];return f&&+f.mins>0?+f.mins:0};
const mmss=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
function submit(auto){
  if(ui.mode!=='exam')return;   /* V2 (IEL-01): one submit only — a double tap, the clock and the button together */
  clearInterval(ui.tick);ui.mode='done';wakeOff();if(audio){audio.pause()}
  if(ui.held)shiftHold();
  const {ok,raw,parts}=scoreAll(DOC,A);
  /* an attempt submitted after its time ran out (expiredScreen) counts only up to the end of its time */
  const endT=ui.free?Date.now():Math.min(Date.now(),ui.end||Date.now());
  const sec=ui.free?ui.us||0:(endT-ui.start)/1000,b=band(T.kind,raw,QT()),mins=Math.round(sec/60);
  /* km (api-ielts v2, km.ts): 1 km per right answer on a test's FIRST attempt, and only with 20+ of the 40 answered (counted as the
     server counts: a non-empty answer); prev = the latest saved result of the same skill */
  let an=0;for(let q=1;q<=40;q++)if(A[q]!=null&&String(A[q]).trim()!=='')an++;
  RESULT={raw,band:b,ok,parts,mins,auto,an,secs:Math.round(sec),free:!!ui.free,first:!ALL.some(x=>x.test===TID),prev:ALL.find(x=>TESTS[x.test]&&TESTS[x.test].kind===T.kind)||null,F:Object.keys(FL).map(Number)};
  if(DEMO){RST='demo';results2();return}
  /* V2 (IEL-01): the finished attempt is frozen with its own id and kept on this device BEFORE the running state is cleared */
  const a={aid:OB.newId(S.uid,TID),test:TID,at:Date.now(),raw,band:b,parts,mins,ans:Object.assign({},A),ok:Object.keys(ok).filter(n=>ok[n]).map(Number),title:DOC.title,pt:DOC.parts.map(p=>[p.title,p.from,p.to]),secs:RESULT.secs,free:RESULT.free,first:RESULT.first,an,auto:!!auto,F:RESULT.F,st:'local',tries:0,lv:ui.lv||0};
  RESULT.aid=a.aid;RESULT.a=a;
  const kept=OB.add(S.uid,a);if(an)workDays(S.uid,a.at);   /* 28.12.2026: today is a day of work, also when the server gets the result another day (shared/score.js) */
  if(kept)ls.set(stKey(),null);
  RST=kept?'local':'nostore';
  if(NATIJA_ON&&!MOCKST){screen('<p class="muted">Natija tayyorlanmoqda…</p>');natijaShow().catch(()=>{if(RESULT===NTR.R&&!NT){results2();rvSaved()}})}else results2();
  sendNow();
}
/* ---- the clear result (fx/natija.js, css/natija.css; the big night, 23.12.2026): forty bars of ice, one honest sentence, one red button that repairs three of the
   student's own mistakes, then how much time is left. It stands over the long result page of before, which «Batafsil» opens (results2: the band crystal, the parts, the
   certificate). When its files do not come within 2.5 s the long page is shown at once. A mistake is repaired in this player: the redo with three questions of one part
   (openRedo), then back; what is right now is kept like every redo's (fixSave: Xatolarim's «Tuzatildi»); the result itself never changes. NTR = {R: the result, A: the
   answers as they were handed in, ok(): the repair's end, bk: what failed in a repair and comes back tomorrow}. NATIJA_OFF: the page suites of the long page. ---- */
const NATIJA={js:new URL('js/natija.js?v=81615ce8d4',document.baseURI).href,css:new URL('css/natija.css?v=e5fb44af80',document.baseURI).href,karta:new URL('js/karta.js?v=39bdfe6b0f',document.baseURI).href,yoriq:new URL('js/yoriq.js?v=1540b8d3d3',document.baseURI).href,kcss:new URL('css/karta.css?v=19aaf157df',document.baseURI).href,es:new URL('js/eshit.js?v=34432b9056',document.baseURI).href,ecss:new URL('css/eshit.css?v=b4965cdbbc',document.baseURI).href,sfx:new URL('ovoz/sfx.js?v=2286b2ee3d',document.baseURI).href,joy:new URL('js/joy.js?v=bea4af4133',document.baseURI).href,jcss:new URL('css/joy.css?v=34bf7bcf9e',document.baseURI).href,lt:new URL('js/ltahlil.js?v=517166d93b',document.baseURI).href,lcss:new URL('css/ltahlil.css?v=f185f1168b',document.baseURI).href,yoz:new URL('js/yozish.js?v=da3428c723',document.baseURI).href,ycss:new URL('css/yozish.css?v=c202ab29bb',document.baseURI).href,qadam:new URL('qadam/',document.baseURI).href},NATIJA_ON=!!NATIJA&&!self.NATIJA_OFF,NTR={R:null,A:null,ok:null,bk:new Set()};let NTM=null,NT=null;
const natijaMod=()=>NTM||(NTM=Promise.all([fetchRetry(NATIJA.js).then(()=>import(NATIJA.js)),new Promise((ok,no)=>{const l=document.createElement('link');l.rel='stylesheet';l.href=NATIJA.css;l.onload=ok;l.onerror=()=>{l.remove();no(new Error('css'))};document.head.append(l)})]).then(x=>x[0]).catch(e=>{NTM=null;throw e}));
/* the sounds: only while the clear result is on screen. A running test, a repair, a review with its audio: quiet (a moment later, so the tap on the button is heard to its end) */
const ntQuiet=()=>setTimeout(()=>ovozQuiet(!NT||!!NTR.ok),300);ovozQuiet(true);
/* of these failed repairs: [how many surely come tomorrow (score.js revSure), how many come back at all] */
const ntBack=L=>[L.length?revSure(S.uid,TID,LAST.at,L,Date.now(),revDay(LAST.at)<revDay(Date.now())||ALL.some(r=>r.test!==TID&&ansN(r)&&revDay(r.at)<revDay(Date.now())),(t,at)=>{const r=attRet(ALL.filter(x=>x.test===t));return !!r&&+r.at===at}):0,L.length];
const natijaEnd=()=>{if(NT){NT.destroy();NT=null}ntQuiet()};
function natijaData(R){const N=QT(),EX=N===40,L=T.kind==='listening',st={};for(let n=1;n<=N;n++)st[n]=R.ok[n]?'o':isAnswered(NTR.A,n)?'x':'-';
  return {st,groups:DOC.parts.map((p,i)=>[p.from,p.to,L?'Part '+(i+1):(i+1)+'-matn']),kind:T.kind,n:N,raw:R.raw,free:!!R.free,prev:EX&&R.prev&&!EXT.includes(R.prev.test)&&isFinite(+R.prev.raw)?+R.prev.raw:null,next:EX?nextBand(T.kind,R.raw):null}}
/* five minutes after a Listening test (31.12.2026; it opened Reading questions before): the places still missed in this test, else the other Listening tests with mistakes left, else the guide */
const hearLeft=id=>{const r=id!==TID&&attRet(ALL.filter(x=>x.test===id));if(!r||!ansN(r))return false;let f=[];try{f=JSON.parse(localStorage.getItem(ST+'fix:'+S.uid+':'+id+':'+r.at)||'[]')}catch(e){}const g=revGet(S.uid),F=new Set((Array.isArray(f)?f.map(Number):[]).concat(Object.keys(g).filter(k=>k.split(':')[0]===id&&g[k]&&g[k].a===+r.at&&g[k].l>0).map(k=>+k.split(':')[1])));return (attOk(r)&&!EXT.includes(id)?40:ansN(r))-(+r.raw||0)>F.size};   /* also what was repaired on another device, as the list counts it (app/xato.js xFix) */
const natijaHear=(F,hear)=>F.length?[F.length>1?'Xatolaringizni eshiting':'Xatoingizni eshiting',`${F.length>1?F.length+' ta':'Bitta'} joyni audiodan eshitasiz, keyin o‘zingiz yozasiz.`,hear]:
  NATIJA.joy&&!DEMO&&JOY.some(hearLeft)?['Shu joyni eshitish','Boshqa Listening testlaringizdagi xatolarni eshitasiz.',()=>{location.href='./#/me/dars/eshit'}]:['Listening qo‘llanmasi','Ustozning o‘z usuli: Listening qanday ishlanadi.',()=>{location.href='./#/guide'}];
async function natijaShow(){const R=RESULT;Object.assign(NTR,{R,A:Object.assign({},A),ok:null,bk:new Set()});
  const m=await Promise.race([natijaMod(),new Promise((ok,no)=>setTimeout(()=>no(new Error('slow')),2500))]);if(RESULT!==R)return;
  if(joyOn()){twLoad();joyMod().catch(()=>{})}const d=natijaData(R),L=T.kind==='listening',EX=d.n===40,bd=()=>EX?(+NTR.R.band).toFixed(1):'~'+(+NTR.R.band).toFixed(1),long=()=>{natijaEnd();results2();rvSaved()};   /* rvSaved: its crystal grows from the saved result, as in Kristallar xazinasi */
  const done=new Set(ALL.map(x=>x.test).concat(TID)),nt=Object.keys(TESTS).find(k=>TESTS[k].kind===T.kind&&!done.has(k)&&!EXT.includes(k))||Object.keys(TESTS).find(k=>TESTS[k].kind===T.kind&&!done.has(k));
  NT=m.natija({title:DOC.title,d,band:bd(),bandNote:EX?'taxminiy band':'mashq bahosi',soft:m.natijaSoft(d),easy:L?['Listening qo‘llanmasi',()=>{location.href='./#/guide'}]:()=>{location.href='./#/me/dars/savol'},fix:natijaFix,back:ns=>ntBack(ns.filter(n=>NTR.bk.has(n))),
    can:joyOn()?n=>attPl({ans:NTR.A},[n]).length>0:null,hear:joyOn()?{say:n=>n>1?`Xatolaringizni eshiting · ${n}`:'Xatoingizni eshiting',go:ns=>joyOpen(x=>ns.includes(x.mark),'Natijaga qaytish',true)}:null,
    healed:()=>{const nb=EX?nextBand(T.kind,NTR.R.raw):null;return [`Test natijasi o‘zgarmaydi: ${NTR.R.raw} / ${d.n}.`].concat(nb?[`Yana ${nb.n} ta to‘g‘ri javob bo‘lsa, band ${nb.b.toFixed(1)}.`]:[])},
    time:(F,hear)=>[[5,...(L?natijaHear(F,hear):['Yana 5 ta savol','Beshta qisqa savol ochiladi. Bugunga shu ham yetadi.',()=>{location.href='./#/me/dars/savol'}])],
      [20,'Bitta savol turi','Eng ko‘p xato qilayotgan savol turingizdan mashq.',()=>{location.href='./#/me/turlar/'+T.kind}],
      ...(nt?[[+TESTS[nt].min||60,'To‘liq test',`${L?'To‘rtta qism':'Uchta matn'} va 40 ta savol. Imtihondagidek vaqt bilan.`,()=>{location.href='test.html#'+nt;if(location.pathname.endsWith('test.html'))location.reload()}]]:[])],
    links:[['Batafsil',long],...(ltIs()?[['Listening tahlili',()=>{if(OB.saved[NTR.R.aid])location.href='test.html#'+TID+'/tahlil';else toast('Natija hali yuborilmadi. Internetni tekshirib, qayta bosing.')}]]:[]),['Sertifikat',()=>{long();certificate()}]],saved:rcptHTML(),calm:()=>LITE.on||matchMedia('(prefers-reduced-motion: reduce)').matches,sound:ovoz,speaker:b=>ovozBtn(b,NATIJA.sfx)});ovozQuiet(false);   /* the sounds load now, with the result: never in a running test */
  paintSaved()}
/* ---- «hear that place again» (fx/eshit.js, css/eshit.css; the big night): a Listening test whose words and seconds are there (ielts-<id>-tw, encrypted like the test; TW, filled by the
   build) gets a button at every wrong question of the review and the redo: only its own seconds, then slower, then with the words, then why. Never in a running test ---- */
const TW=['l1','l10','l2','l27','l3','l5','l6','l7','l8','l9','lp1','lp10','lp11','lp12','lp13','lp14','lp15','lp16','lp17','lp18','lp19','lp2','lp20','lp21','lp22','lp23','lp24','lp25','lp26','lp28','lp29','lp3','lp30','lp4','lp5','lp6','lp7','lp8','lp9'],JOY=['l1','l2','l3','l5','l6','l7','l8','l9','l10','lp1','lp2','lp3','lp4','lp5','lp6','lp7','lp8','lp9','lp10','lp11','lp12','lp13','lp14','lp15','lp16','lp17','lp18','lp19','lp20','lp21','lp22','lp23','lp24','lp25','lp26','l27','lp28','lp29','lp30'];let TWD=null,TWP=null,TW2=false,ESB=false,SAID={};   /* SAID: the answers as they were when a redo or a practice opened the questions again and emptied them (never what is being written now) */
const twLoad=()=>{if(TWD||!NATIJA||DEMO||T.kind!=='listening'||!TW.includes(TID)||!IK)return Promise.resolve();if(!TWP)TWP=loadDoc('ielts-'+TID+'-tw',IK,25000).then(d=>{TWD=d&&d.q||{};TW2=!!d&&d.v===2;eshBtns()}).catch(()=>{TWP=null});return TWP};
const WCS={},winCss=(id,u)=>WCS[id]||(WCS[id]=new Promise((ok,no)=>{const l=document.createElement('link'),bad=()=>{clearTimeout(t);l.remove();delete WCS[id];no(new Error('css'))},t=setTimeout(bad,20000);l.id=id;l.rel='stylesheet';l.href=u;l.onload=()=>{clearTimeout(t);ok()};l.onerror=bad;document.head.append(l)}));   /* always waited for: without its look the window would stand behind the exam */
const winMod=(js,id,css)=>Promise.all([fetchRetry(js).then(()=>import(js)),winCss(id,css)]).then(x=>x[0]);
/* the full scene (fx/joy.js, css/joy.css; 26.12.2026) for the tests in JOY (savol/make.py: their words file also has the traps that are really said, v 2): every missed place of the attempt from the clear result
   and from the page «Dars» (#<id>/eshit), one place from the review and the redo. What the student writes there is kept like every redo's (fixSave: Xatolarim's «Tuzatildi»); the result never changes */
const joyOn=()=>!!NATIJA&&!!NATIJA.joy&&!DEMO&&JOY.includes(TID),eshMod=()=>winMod(NATIJA.es,'esCss',NATIJA.ecss),joyMod=()=>winMod(NATIJA.joy,'joyCss',NATIJA.jcss),joyLate=()=>new Promise((_,no)=>setTimeout(()=>no(new Error('late')),25000));
/* «Bu savolda xato bormi?» (fx/yozish.js, 01.01.2027): one quiet line under an opened explanation; the message to the teacher stands ready in a box. It comes with the listening windows, in the review at the first press. Not there or not in this build: no line */
let YOZ=null;const yozOn=()=>YOZ?Promise.resolve(YOZ):NATIJA&&NATIJA.yoz?winMod(NATIJA.yoz,'yozCss',NATIJA.ycss).then(m=>YOZ=m):Promise.reject(new Error('off')),yozTry=()=>Promise.race([yozOn(),new Promise(r=>setTimeout(r,4000))]).catch(()=>{}),
  yozQ=(n,said)=>YOZ.yozSavol({test:DEMO?'Namuna Reading testi':DOC.title,n,mine:said}),yozShut=()=>document.querySelectorAll('dialog.yz').forEach(d=>d.close());
/* the missed places of the answers B: {n: the place, mark: the number that is counted wrong for it (a set gives its marks to its first numbers), said} */
function joyMiss(B){const ok=scoreAll(DOC,B).ok,L=[];for(let n=1;n<=QT();n++){const g=grpOf(n);if(!g){if(!ok[n])L.push({n,mark:n,said:String(B[n]==null?'':B[n]).trim()});continue}
    if(n!==g.q[0])continue;const ch=String(B[n]||'').split('').slice(0,g.q.length),bad=ch.filter(c=>!g.ans.includes(c)),W=g.q.filter(q=>!ok[q]);setMiss(DOC,g,B[n]).forEach((q,i)=>L.push({n:q,mark:W[i]||q,said:bad[i]||''}))}return L}
/*SATR*/
/* the lines around a question, as they stand in the test (the teacher, 27.12.2026: "one or two previous and one or two after lines from that test, and this rule applies for all"; then his own example: one line before, the question, one
   line after). They are read from the part's own page, in its order, word for word; «Questions …», the instructions and the boxes of options are not lines, a heading is one. Another question's gap stays an empty gap with its number.
   In a summary (a long paragraph with gaps) every sentence is a line. A second line only where the first says nothing alone (half a sentence). satr(root, n) → {k: gap | abc | pick | table | flow, b: [lines before], me, a: [lines after], h: the columns of its table} or null.
   A line: {k, p: [words, or the number of a gap, …], lb: its label in a form of two columns, n: the numbers of a letter question, c: the cells of a row, each a list of points}. (server/test/unit/satr_test.mjs) */
const SATR_N=1,SATR_H=/\b(should|must|will|would|can|could|may|to|is|are|was|were|be|have|has|includes?|by|for|with|of|at|in|on|from|the|an?|and|or|that)\s*:?$/i;   /* how many lines on each side; half a sentence */
function satrs(R){const L=[],kd=e=>e.nodeType===1?e.getAttribute('data-k')||'':'',el=e=>e.nodeType===1,kids=e=>[...e.childNodes].filter(el),BL=/^(DIV|P|UL|OL|LI|TABLE|H\d)$/,any=(e,f)=>[...e.childNodes].some(c=>el(c)&&(f(c)||any(c,f))),
    gap=e=>e.tagName==='INPUT'&&e.getAttribute('data-q')||kd(e)==='pick'?+e.getAttribute('data-q'):0,pickOne=e=>e.tagName==='INPUT'&&/^(radio|checkbox)$/.test(e.getAttribute('type')),block=e=>any(e,c=>BL.test(c.tagName)),
    INS=/^(questions? \d|complete (the |[^.]* below\.?$)|write ([a-z](,| or) |the correct |no more|one |two |three |a number|your )|choose (the (correct|right)|one|two|three|four|five|six|seven|your)|label the |answer the questions|read the text|example$|section \d|part \d|you may |match (a letter|the) )/i;
  /* words and gaps of one line; every <br> begins a new one */
  const read=(ns,P)=>{let was=0;for(const c of ns){if(c.nodeType===3){P.push(c.nodeValue.replace(/\s+/g,' '));was=0;continue}if(!el(c)||c.tagName==='IMG')continue;if(c.tagName==='BR'){P.push(null);was=0;continue}if(was)P.push(' ');const g=gap(c);if(g)P.push(g);else if(!pickOne(c))read(c.childNodes,P);was=1}return P},
    tidy=P=>{const O=[];for(const x of P){if(typeof x==='string'&&typeof O[O.length-1]==='string')O[O.length-1]+=x;else O.push(x)}let first=P.first||0,money=P.money||0;O.forEach((x,i)=>{if(typeof x!=='number')return;   /* the number in the text is written once: beside its gap, or where the test prints it: first = at the beginning of the line, money = before the money sign */
        const a=O[i-1];if(typeof a==='string'){const s=a.replace(new RegExp('(^|[^\\w.,:])'+x+'[.)]?\\s*([$£€]?\\s*)$'),'$1$2');if(s!==a){if(/[$£€]\s*$/.test(s)&&!/[$£€]\s*$/.test(a.replace(/[$£€]\s*$/,''))&&new RegExp(x+'[.)]?\\s*[$£€]\\s*$').test(a))money=x;O[i-1]=s;return}}if(typeof O[0]==='string'){const s=O[0].replace(new RegExp('^\\s*'+x+'[.)]?\\s+'),'');if(s!==O[0]){O[0]=s;first=x}}});
      for(let i=0;i<O.length;i++)if(typeof O[i]==='string'){let s=O[i].replace(/\s+/g,' ');if(!i)s=s.replace(/^\s*(?:[•◦*●·]|[-–]\s)?\s*/,'');if(i===O.length-1)s=s.trimEnd();if(typeof O[i-1]==='number')s=s.replace(/^\s+(?=[.,;:!?)]|['’”"](\s|[.,]|$))/,'');if(typeof O[i+1]==='number')s=s.replace(/(^|[\s(])(['‘“"(])\s+$/,'$1$2').replace(/(www\.)\s+$/,'$1');O[i]=s}return Object.assign(O.filter(x=>x!==''),{first,money})},
    cut=P=>{const O=[[]];P.forEach(x=>x===null?O.push([]):O[O.length-1].push(x));return O.map(tidy).filter(p=>p.length)},say=p=>p.map(x=>typeof x==='string'?x:'').join(' ').trim(),has=p=>p.some(x=>typeof x==='number');
  /* a long paragraph with a gap: its sentences; «e.g.» and «Mr.» end nothing. The number at its beginning goes to the sentence that has the gap */
  const sent=p=>{if(!has(p)||p.reduce((a,x)=>a+(typeof x==='number'?8:x.length),0)<=90)return [p];const O=[[]];p.forEach((x,i)=>{if(typeof x==='number'){O[O.length-1].push(x);return}let a=0;
      for(const m of x.matchAll(/[.!?]["'’”)]*\s+/g)){const e=m.index+m[0].length,z=x.slice(e);if(/(^|[^\w.])(Mr|Mrs|Ms|Dr|St|No|e\.g|i\.e|approx|vs)\.$/.test(x.slice(0,m.index+1))||(z?!/^[\p{Lu}‘’“"'(]/u.test(z):typeof p[i+1]!=='number'))continue;O[O.length-1].push(x.slice(a,e).trimEnd());O.push([]);a=e}
      if(a<x.length)O[O.length-1].push(x.slice(a))});return O.length<2?[p]:O.filter(q=>q.length).map((q,i)=>Object.assign(q,{first:!i&&q.includes(p.first)?p.first:0,money:q.includes(p.money)?p.money:0}))};
  let base=0,skip=null;   /* base: where the lines of these questions begin; skip: the last words that were an instruction */
  const add=(P,k,strong,li)=>cut(P).forEach(p=>{if(!has(p))p=[say(p).replace(/(\?)\s+Choose (ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN) .*$/,'$1')];const t=say(p);if(!has(p)&&!/[a-z0-9]/i.test(t))return;if(!has(p)&&INS.test(t)){skip=p;return}const S=sent(p);if(S.length>1){S.forEach(p=>L.push({k,p}));return}L.push({k:k==='gap'&&!has(p)&&!li&&(strong||(t.split(' ').length<7&&!/[.!?]$|: \S|^[a-z(]|\d|^(If|When|While|Before|After|To) |\b([Hh]as|[Hh]ave|[Bb]orn|located)\b/.test(t)&&!SATR_H.test(t)))?'hd':k,p})});
  const ask=(p,n)=>L.push({k:'abc',n,p:tidy([say(p).replace(/^\s*\d+(\s*[-–]\s*\d+)?[.)]?\s+/,'')])});
  /* a <br> in a cell that only breaks a sentence */
  const soft=(a,b)=>typeof b==='string'&&/^\s*[a-z]/.test(b)||typeof a==='string'&&SATR_H.test(a.trim());
  const cell=c=>{const O=[],go=ns=>{let r=[];const f=()=>{cut(read(r,[]).map((x,i,P)=>x===null&&soft(P[i-1],P[i+1])?' ':x)).forEach(p=>O.push(p));r=[]};for(const x of ns)if(el(x)&&BL.test(x.tagName)){f();go(x.childNodes)}else r.push(x);f()};go(c.childNodes);return O};
  const table=t=>{let h=null;const go=e=>kids(e).forEach(r=>{if(r.tagName!=='TR'){go(r);return}const C=kids(r);if(C.every(c=>c.tagName==='TH')){h=C.map(c=>say(tidy(read(c.childNodes,[]))));if(!any(t,pickOne))L.push({k:'head',h,c:h.map(x=>[[x]])});return}
        let q=0;any(r,x=>pickOne(x)&&(q=+String(x.getAttribute('name')).replace(/\D/g,'')));if(q)L.push({k:'pick',p:tidy([...read(C[0].childNodes,[]),' ',q])});else L.push({k:'table',h,c:C.map(cell)})});go(t)};
  /* a form in two columns: label, value, label, value … */
  const two=e=>{const C=kids(e);return C.length>1&&C.length%2===0&&C.every((c,i)=>{if(c.tagName!=='DIV'||kd(c)||block(c))return false;if(i%2)return true;const p=read(c.childNodes,[]);return !has(p)&&!p.includes(null)&&/^.{1,40}$/.test(say(p).trim())})?C:null};
  const walk=(e,k)=>{let r=[];const f=()=>{if(r.length)add(read(r,[]),k);r=[]};for(const c of e.childNodes){if(!el(c)||!BL.test(c.tagName)){r.push(c);continue}f();one(c,k)}f()};
  const one=(c,k)=>{const d=kd(c);if(d==='arrow'||d==='list')return;if(d==='gtitle'){base=L.length;skip=null;return}
    if(d==='opts'){const g=String(c.getAttribute('data-grp')||'').split('-').map(Number);if(g.length<2)return;const n=[];for(let i=g[0];i<=g[1];i++)n.push(i);const l=L.length>base&&L[L.length-1],own=l&&!l.n&&l.p&&!has(l.p);if(own)L.pop();ask(own?l.p:skip||[''],n);return}
    if(d==='q'){const o=kids(c).filter(x=>kd(x)==='opts');if(o.some(x=>x.getAttribute('data-grp'))){walk(c,k);return}ask(kids(c).filter(x=>!o.includes(x)).flatMap(x=>tidy(read(x.childNodes,[]))),[+c.getAttribute('data-n')]);return}
    if(c.tagName==='TABLE'){table(c);return}if(d==='match'){kids(c).filter(x=>!any(x,y=>kd(y)==='list')).forEach(x=>walk(x,'pick'));return}
    const C=two(c);if(C){for(let i=0;i<C.length;i+=2)L.push({k:'gap',lb:say(tidy(read(C[i].childNodes,[]))),p:tidy(read(C[i+1].childNodes,[]).map(x=>x===null?' ':x))});return}
    const K=d==='flow'?'flow':k;if(block(c)){walk(c,K);return}const p=read(c.childNodes,[]),s=c.childNodes.length&&[...c.childNodes].every(x=>el(x)?x.tagName==='STRONG':!x.nodeValue.trim());add(p,d==='mtitle'||(K==='pick'&&d!=='row'&&!has(p))?'gap':K,d==='mtitle'||s||(K==='pick'&&d!=='row'),c.tagName==='LI'||/^\s*([•◦*●·]|[-–]\s)/.test(say(p)))};
  walk(R,'gap');return L}
function satr(R,n){const L=satrs(R),of=l=>(l.n||[]).concat((l.c?l.c.flat():[l.p]).flat().filter(x=>typeof x==='number')),i=L.findIndex(l=>of(l).includes(n));if(i<0)return null;
  const t=l=>l&&!l.c&&!l.lb&&!l.n&&l.p.length===1&&typeof l.p[0]==='string'?l.p[0]:'',low=l=>!!l&&!!l.p&&l.k!=='hd'&&(typeof l.p[0]==='number'||/^[a-z](?!\))/.test(l.p[0])),half=(l,x)=>!!t(l)&&l.k!=='hd'&&low(x)&&(SATR_H.test(t(l))||!low(l)&&(/:$/.test(t(l))||!/[.!?]$|: \S/.test(t(l))&&/^(is|are|was|were|has|have|can|could|will|would|may|must|should)\b/.test(x.p[0])));
  let a=Math.max(0,i-SATR_N),b=Math.min(L.length-1,i+SATR_N);if(a<i&&a&&half(L[a-1],L[a]))a--;if(b>i&&b<L.length-1&&half(L[b],L[b+1]))b++;
  return {k:L[i].k==='hd'?'gap':L[i].k,b:L.slice(a,i).filter(l=>l.k!=='head'||l.h!==L[i].h),me:L[i],a:L.slice(i+1,b+1),h:L[i].h||null}}
/* the same lines as page parts, for a window whose classes begin with z (css/joy.css: jy-): .jy-sheet[data-kind] > .jy-l (one line; .hd a heading, .far the second one; data-ln: -1 the line before, 0 the question, 1 the line after), .jy-me (the question: .jy-num + .jy-q, its gap is .jy-box; the options of a
   letter question are .jy-opts > button.jy-o), table.jy-tb with the rows tr.jy-l and tr.jy-me. Another number's gap: .jy-num + .jy-gap. Built from words only: nothing of the test's own markup comes along */
function satrEl(s,z,n,opts){const C=(t,c,...k)=>{const e=document.createElement(t);if(c)e.className=c.split(' ').map(x=>x==='hd'||x==='far'?x:z+x).join(' ');e.append(...k);return e},num=x=>C('b','num',String(x)),box=()=>C('span','box',C('span','val'),C('i','ic')),
    /* me: 1 = the question itself, its number stands at the very front; 2 = its row in a table */
    words=(p,me)=>{const front=x=>me===1&&x===n,said=x=>x===p.first||x===p.money||front(x);return (p.first&&!front(p.first)?[num(p.first),' ']:[]).concat(p.flatMap((x,i)=>{if(typeof x!=='string')return [...(said(x)?[]:[num(x),' ']),me&&x===n?box():C('i','gap')];const m=p.money&&p.money===p[i+1]&&!front(p.money)&&x.match(/[$£€]\s*$/);return m?[x.slice(0,m.index),num(p.money),' ',m[0]]:[x]}))},no=l=>l.n?[num(l.n.length>1?l.n[0]+'–'+l.n[l.n.length-1]:l.n[0]),' ']:[],lb=l=>l.lb?[C('span','lb',l.lb),' ']:[];
  const line=(l,far)=>C('p','l'+(l.k==='hd'||l.k==='head'?' hd':'')+(far?' far':''),...no(l),...lb(l),...(l.c?l.c.flat().flatMap((p,i)=>[i?' ':'',C('span','c',...words(p))]):words(l.p))),row=(l,me,far)=>C('tr',(me?'me':'l')+(far?' far':''),...l.c.flatMap((c,i)=>{const d=C('td','',...c.flatMap(p=>[C('div','',...words(p,me?2:0)),' ']));d.dataset.h=s.h&&s.h[i]||'';return [d,' ']}));
  const ln=(e,i)=>{e.dataset.ln=i;return e},S=C('div','sheet'),in_=l=>s.k==='table'&&l.k==='table'&&l.h===s.me.h,far=(l,L,i)=>L.length>SATR_N&&(L===s.b?i<L.length-SATR_N:i>=SATR_N),nr=(l,L)=>L===s.b?L.indexOf(l)-L.length:L.indexOf(l)+1;S.lang='en';S.dataset.kind=s.k;
  const rows=L=>L.filter(in_).map(l=>ln(row(l,0,far(l,L,L.indexOf(l))),nr(l,L))),out=L=>L.filter(l=>!in_(l)).map(l=>ln(line(l,far(l,L,L.indexOf(l))),nr(l,L)));S.append(...out(s.b));
  if(s.k==='table')S.append(C('table','tb',...(s.h?[C('thead','',C('tr','',...s.h.flatMap(h=>[C('th','',h),' '])))]:[]),C('tbody','',...rows(s.b),ln(row(s.me,1),0),...rows(s.a))));
  else{const O=s.k==='abc'&&opts&&opts.length?opts:null,q=C('div','q',...lb(s.me),...words(s.me.p,1),...(s.k==='abc'&&!O?[' ',box()]:[])),me=C('div','me',...(s.me.n?no(s.me):[num(n),' ']),q);
    if(O)me.append(C('div','opts',...O.map(([k,t])=>{const b=C('button','o',C('b','',k),C('span','',t||''),C('i','ic'));b.type='button';b.dataset.k=k;return b})));S.append(ln(me,0))}
  S.append(...out(s.a));return S}
/*:SATR*/
/* the options of a letter question, from the test's own page: [[letter, its words ('' on a map)], …] and the map; null: a word is written. The words stand in the matching box, or in a list of the same group that has exactly these letters in order (Predictions 20 and 22) */
function joyOpts(n){const p=DOC.parts.find(p=>n>=p.from&&n<=p.to),t=document.createElement('template'),g=grpOf(n);t.innerHTML=p.questions;const R=t.content,tx=(e,k)=>e?e.textContent.replace(/\s+/g,' ').trim().replace(new RegExp('^'+k+'(?![A-Za-z0-9])[.)]?\\s*'),''):'';
  const S=R.querySelector(`select[data-k=pick][data-q="${n}"]`),I=g?[...R.querySelectorAll(`[data-grp="${g.q[0]}-${g.q[g.q.length-1]}"] input`)]:[...R.querySelectorAll(`input[name="q${n}"]`)];if(!S&&!I.length)return null;
  const at=S||I[0],V=S?[...S.options].map(o=>o.value).filter(Boolean):[],is=(l,k)=>new RegExp('^\\s*'+k+'(?![A-Za-z0-9])').test(l.textContent),gr=S&&S.closest('[data-k=group]'),M=S&&(S.closest('[data-k=match]')||gr&&[...gr.querySelectorAll('ul,ol')].find(u=>{const L=[...u.querySelectorAll('li')];return L.length===V.length&&V.every((k,i)=>is(L[i],k))})),opts=S?V.map(k=>[k,tx(M&&[...M.querySelectorAll('li')].find(l=>is(l,k)),k)]):I.map(i=>[i.value,tx(i.closest('label'),i.value)]);
  let b=at;while(b&&!(b.matches&&b.matches('[data-k=group]')))b=b.parentElement;const im=opts.every(x=>!x[1])&&((b||R).querySelector('img')||R.querySelector('img'));return {opts,pic:im?im.getAttribute('src'):''}}
/* a question whose own line says nothing («39 ____», «25 The ____»): its words stand in the drawing of its group → the drawing's address or '' */
function joyPic(n){const p=DOC.parts.find(p=>n>=p.from&&n<=p.to),t=document.createElement('template');if(!p||!/<img/.test(p.questions))return '';t.innerHTML=p.questions;const s=satr(t.content,n);if(!s||!s.me.p||/[A-Za-z]/.test(s.me.p.filter(x=>typeof x==='string').join(' ').replace(/\b(the|an?)\b/gi,'')))return '';
  let b=t.content.querySelector(`[data-q="${n}"],[name="q${n}"]`);while(b&&!(b.matches&&b.matches('[data-k=group]')))b=b.parentElement;const i=b&&b.querySelector('img');return i?i.getAttribute('src'):''}
/* question n between its lines; null: the scene shows the question alone, as it did before */
function joySheet(n,z){const p=DOC.parts.find(p=>n>=p.from&&n<=p.to),t=document.createElement('template');if(!p)return null;t.innerHTML=p.questions;const s=satr(t.content,n);if(!s)return null;const O=s.k==='abc'?joyOpts(n):null;return satrEl(s,z||'jy-',n,O&&O.opts)}
/* ok in the words file: more ways of saying the answer (a date, a number in words) that only the scene accepts, because no mark depends on it. show: the answer well written («TY12 60S»), only if it is the same answer (norm); asis: its
   capitals stay as they are */
function joyItem({n,mark,said,no,fine}){const g=grpOf(n),K=DOC.answers[n]||[''],O=joyOpts(n),sh=!O&&TWD[n].show&&norm(TWD[n].show)===norm(K[0])?String(TWD[n].show):'',key=sh||O&&(O.opts.find(o=>norm(o[0])===norm(K[0]))||[K[0]])[0]||K[0],long=k=>{const x=O&&k&&O.opts.find(o=>norm(o[0])===norm(k));return x&&x[1]?x[0]+' · '+x[1]:k},short=k=>{const s=long(k);return s.length<=20?s:k};
  return {n,mark,fine:!!fine,no:no||(g?g.q[0]+'–'+g.q[g.q.length-1]:n),ask:TWD[n].ask||'',said,sayd:long(said),sayw:short(said),key,keyd:long(key),keyw:short(key),asis:!!sh,opts:O&&O.opts,also:g?g.ans.filter(k=>k!==key):[],sheet:()=>joySheet(n),pic:O&&O.pic||joyPic(n),right:v=>O?(g?[key]:K).some(k=>norm(k)===norm(v)):K.concat(TWD[n].ok||[]).some(k=>norm(k)===norm(v)),d:TWD[n]}}
/* two or three wrong answers of one set are told apart as the buttons of the review do it: «24–25 · 1», «24–25 · 2» */
function joyNos(L){const G={};L.forEach(x=>{const g=grpOf(x.n);if(g)(G[g.q[0]]=G[g.q[0]]||[]).push(x)});Object.values(G).forEach(S=>{if(S.length>1)S.forEach((x,i)=>{x.no=grpOf(x.n).q[0]+'–'+grpOf(x.n).q.slice(-1)[0]+' · '+(i+1)})});return L}
/* opens it with the places that pick() lets through; → {ok, seen: the numbers repaired and tried} when it is closed, null when it did not open. back: the phone's Back closes it. again: they were all repaired before.
   Its end speaks of Xatolarim only when this attempt is the one that stands there and nothing in it is only repeated */
/* pick: or a list of places of its own ({n, mark, said, fine}; «Listening tahlili»), with more = {fixed(n), fly}: mark 0 = a right answer, or one that was not missed in the attempt; it is never noted as repaired */
async function joyOpen(pick,end,back,again,more){if(ESB)return null;ESB=true;$$('audio').forEach(a=>a.pause());if(ui.qs)qsStop();const q0=OVQ;
  try{const [m]=await Promise.race([Promise.all([joyMod(),twLoad(),yozTry()]),joyLate()]);if(!TWD||!TW2)throw new Error('words');const L=(Array.isArray(pick)?joyNos(pick.filter(x=>TWD[x.n]&&TWD[x.n].w)):joyNos(joyMiss(ui.mode==='redo'?SAID:A).filter(x=>TWD[x.n]&&TWD[x.n].w)).filter(pick)).map(joyItem);if(!L.length){if(back)toast('Bu xatoning joyi audioda belgilanmagan.');return {ok:[],seen:[],none:true}}   /* (Listening 7 no. 20) */
    /* the server may confirm the result while the scene is open: its time is the attempt's name from then on (OB.drop moves what is repaired by then), so it is asked for before every note */
    const R=NTR.R||RESULT,at=()=>{const s=R&&R.aid&&OB.saved[R.aid];if(s&&+s.at>0)LAST={at:+s.at}},me=NTR.R?NTR.R.a:LAST,K=ALL.filter(x=>x.test===TID),top=attRet(NTR.R?[me,...K]:K);at();if(!LAST&&R&&R.a)LAST={at:R.a.at};
    ovozQuiet(false);if(NATIJA.sfx)ovozOn(NATIJA.sfx).catch(()=>{});
    return await new Promise(res=>{let own=back;const h=m.joy({under:q=>YOZ&&YOZ.yozQator(()=>yozQ(q.n,q.said)),title:DOC.title,list:L,audio:p=>getAudio(p),calm:()=>LITE.on||matchMedia('(prefers-reduced-motion: reduce)').matches,play:y=>y?LSES.on():LSES.off(),sound:ovoz,end,xato:!again&&!!top&&!!me&&+top.at===+me.at&&L.every(q=>q.mark),fly:more&&more.fly,fixed:q=>{at();if(LAST&&q.mark)fixSave([q.mark],[]);if(more)more.fixed(q.n)},
        onClose:(ok,seen)=>{yozShut();at();removeEventListener('popstate',pop);if(seen.length)workDays(S.uid,Date.now());if(NT&&NTR.R&&LAST)ntFail(seen.filter(q=>!ok.includes(q)).map(q=>q.mark));if(own)history.back();res({ok:ok.map(q=>q.mark),seen:seen.map(q=>q.mark)})}}),pop=()=>{own=false;h.close()};if(back){history.pushState({joy:1},'');addEventListener('popstate',pop)}})}
  catch(e){toast('Ochilmadi. Internetni tekshirib, qayta bosing.');return null}finally{ESB=false;ovozQuiet(q0)}}
/* #<id>/eshit, from the page «Dars»: what is not repaired yet (all of them again when nothing is left) */
async function openHear(){const B=['./#/me/dars/eshit','Shu joyni eshitish'],top=`${brandHTML()}<h1>${esc(DOC.title)}</h1>`,back=`<a class="btn line wide" href="${B[0]}">${B[1]}</a>`;const mine=joyMiss(A).filter(x=>attPl(LAST,[x.mark]).length);if(!mine.length){screen(`${top}<p class="muted">${attOk(LAST)?'Bu urinishda xato yo‘q. Barakalla!':'Javob bergan savollaringizda xato yo‘q.'}</p>${back}`);return}
  screen(`${top}<p class="muted">Ochilmoqda…</p>`);let F=[];try{F=JSON.parse(localStorage.getItem(ST+'fix:'+S.uid+':'+TID+':'+LAST.at)||'[]')}catch(e){}F=new Set(Array.isArray(F)?F:[]);const left=mine.some(x=>!F.has(x.mark)),my=new Set(mine.map(x=>x.n));
  const r=await joyOpen(x=>my.has(x.n)&&(!left||!F.has(x.mark)),'Tayyor',false,!left);if(r&&r.none){screen(`${top}<p class="muted">Qolgan xatoning joyi audioda belgilanmagan. Uni javoblar ichida ko‘ring.</p><a class="btn wide" href="test.html#${TID}/review">Javoblarni ko‘rish</a>${back}`);return}if(r){let o='';try{o=new URL(document.referrer).pathname}catch(e){}if(history.length>1&&o===new URL('./',location.href).pathname)history.back();else location.replace(B[0]);return}   /* closed: one step back to the page it came from, so the phone's Back never opens the scene again */
  screen(`${top}<p class="muted">Internetni tekshirib, qayta bosing.</p><button class="btn wide" id="hAgain">Qayta urinish</button>${back}`);$('#hAgain').onclick=openHear}
/* #<id>/tahlil, «Listening tahlili» (fx/ltahlil.js, css/ltahlil.css; 31.12.2026): the test's own paper with the answers of the attempt whose mistakes stand in Xatolarim, each one a button to its place */
const ltIs=()=>joyOn()&&!!NATIJA.lt;
async function openTahlil(){const B=['./#/me/xona/tahlil','Barcha testlar'],top=`${brandHTML()}<h1>${esc(DOC.title)}</h1>`;screen(`${top}<p class="muted">Ochilmoqda…</p>`);let F=[],root=null;try{F=JSON.parse(localStorage.getItem(ST+'fix:'+S.uid+':'+TID+':'+LAST.at)||'[]')}catch(e){}
  try{const [j,m]=await Promise.race([Promise.all([joyMod(),winMod(NATIJA.lt,'ltCss',NATIJA.lcss),twLoad()]),joyLate()]);if(!TWD||!TW2)throw new Error('words');ovozQuiet(false);if(NATIJA.sfx)ovozOn(NATIJA.sfx).catch(()=>{});
    root=document.createElement('main');$('#screen').classList.add('hide');document.documentElement.classList.add('lt-on');document.title='Listening tahlili · '+DOC.title;document.body.append(root);
    m.ltahlil({root,name:DOC.title,parts:DOC.parts,answers:DOC.answers,groups:DOC.groups,miss:joyMiss,q:TWD,own:A,fixed:Array.isArray(F)?F:[],kit:j.joyKit,back:B,calm:()=>LITE.on||matchMedia('(prefers-reduced-motion: reduce)').matches,sound:(n,v)=>{if(self.Sfx)self.Sfx.play(n,{vol:v})},
      play:y=>y?LSES.on():LSES.off(),audio:p=>getAudio(p),scene:(L,more)=>joyOpen(L,'Tayyor',true,false,more)})}
  catch(e){if(root)root.remove();document.documentElement.classList.remove('lt-on');screen(`${top}<p class="muted">Internetni tekshirib, qayta bosing.</p><button class="btn wide" id="ltAgain">Qayta urinish</button><a class="btn line wide" href="${B[0]}">${B[1]}</a>`);$('#ltAgain').onclick=openTahlil}}
/* a practice (Savol turlari) before its first «Tekshirish»: nothing was missed yet, and the window would tell the answer */
function eshBtns(){if(!/^(review|checked|redo)$/.test(ui.mode)||(PRAC==='mashq'&&ui.mode==='redo'&&!ui.pracOnce))return;twLoad();if(!TWD)return;{const J=joyOn()&&TW2;if(!document.getElementById(J?'joyCss':'esCss'))(J?joyMod:eshMod)().catch(()=>{})}const p=DOC.parts[ui.part];
  for(let n=p.from;n<=p.to;n++){const d=TWD[n],g0=grpOf(n);if(!d||$(`#pq [data-es="${n}"]`)||(g0?!setMiss(DOC,g0,ui.mode==='redo'?SAID[g0.q[0]]:A[g0.q[0]]).includes(n)||((PRAC||ui.mode==='redo')&&!g0.q.some(q=>OPEN.has(q)))||(g0.q.some(oth)&&!g0.q.some(q=>NTR.ns.includes(q))):(ui.mode==='redo'?!OPEN.has(n):RESULT&&RESULT.ok[n])||(PRAC&&!OPEN.has(n))||oth(n)))continue;
    /* two or more missed letters of one set: «· 1», «· 2», so they are told apart (never by the letter: the redo would give it away) */
    const mis=g0?setMiss(DOC,g0,ui.mode==='redo'?SAID[g0.q[0]]:A[g0.q[0]]).filter(q=>TWD[q]):[],no=mis.length>1?' · '+(mis.indexOf(n)+1):'',nom=g0?g0.q[0]+'–'+g0.q[g0.q.length-1]+'-savollar':n+'-savol';
    const b=document.createElement('button');b.type='button';b.className='es-btn';b.dataset.es=n;b.textContent='Shu joyni eshitish'+no;b.setAttribute('aria-label',nom+': shu joyni eshitish'+no);const g=$(`#pq input.gap[data-q="${n}"], #pq select[data-k=pick][data-q="${n}"]`),k=g&&g.nextElementSibling&&g.nextElementSibling.classList.contains('key')?g.nextElementSibling:g;
    if(k)k.insertAdjacentElement('afterend',b);else{const e=elFor(n);if(!e)continue;const tr=/^(LABEL|TR)$/.test(e.tagName)&&e.closest('tr');if(tr)b.classList.add('es-row');(tr?tr.cells[0]:e).append(b)}   /* a map's table: the button stands with the question's name (the older five have no labels: elFor gives the row) */
    /* one window at a time, whichever button is tapped; its own files may hang too: after 25 s the buttons are free again */
    b.onclick=()=>{if(ESB)return;if(joyOn()&&TW2){$$('.es-btn').forEach(x=>{x.style.opacity='.5'});b.setAttribute('aria-busy','true');joyOpen(x=>x.n===n,'Tayyor',true).then(r=>{$$('.es-btn').forEach(x=>{x.style.opacity=''});b.removeAttribute('aria-busy');if(r&&r.ok.length){b.textContent='Tuzatildi · yana eshitish';joyHeard(r.ok)}});return}const wait=v=>{ESB=v;if(v)b.setAttribute('aria-busy','true');else b.removeAttribute('aria-busy');$$('.es-btn').forEach(x=>{x.style.opacity=v?'.5':''})};wait(true);$$('audio').forEach(a=>a.pause());if(ui.qs)qsStop();const k0=(DOC.answers[n]||[''])[0],r=$$(g0?`#pq [data-grp="${g0.q[0]}-${g0.q[g0.q.length-1]}"] input`:`#pq input[name="q${n}"]`).find(i=>i.value===k0),lb=r&&r.closest('label');Promise.race([Promise.all([eshMod(),yozTry()]).then(x=>x[0]),new Promise((_,late)=>setTimeout(()=>late(new Error('late')),25000))]).then(m=>{const Q=joyItem(joyMiss(ui.mode==='redo'?SAID:A).find(x=>x.n===n)||{n,mark:n,said:String(A[n]||'')});m.eshit({under:()=>YOZ&&YOZ.yozQator(()=>yozQ(n,Q.said)),n,nom:nom+no,d,key:lb?lb.textContent.replace(/\s+/g,' ').trim():Q.asis?Q.key:k0,said:Q.said,sayd:Q.sayd,letter:Q.key,keyd:Q.keyd,pic:Q.pic,sheet:()=>joySheet(n,'es-'),audio:p=>getAudio(p),calm:()=>LITE.on||matchMedia('(prefers-reduced-motion: reduce)').matches,onPlay:y=>y?LSES.on():LSES.off()})},()=>toast('Ochilmadi. Internetni tekshirib, qayta bosing.')).finally(()=>wait(false))}}}
/* places repaired in the scene from a button of this page (their numbers: HEARD). While questions are open (a redo, a review), such a question is closed with its answer, like the right ones; of a set («Choose TWO») only when nothing of it is
   left. «Tekshirish» leaves them alone: they stay «Tuzatildi». In today's review it was not remembered, it was heard: it comes tomorrow again (as one that was wrong), never after 3 days */
const HEARD=new Set(),keyOf=n=>{const g=grpOf(n);return g?g.ans.join(''):(DOC.answers[n]||[''])[0]};
/* n (its whole set) closed with its right answer, A[n], in its box */
function shutRight(n){const g=grpOf(n);$$('#pq input, #pq select').forEach(x=>{if(!nsOf(x).includes(n))return;if(x.type==='checkbox')x.checked=g.ans.includes(x.value);else if(x.type==='radio')x.checked=norm(x.value)===norm(A[n]);else x.value=x.tagName==='SELECT'?([...x.options].find(o=>norm(o.value)===norm(A[n]))||{}).value||'':A[n]});lockRight(n)}
function joyHeard(L){L.forEach(n=>HEARD.add(n));if(PRAC==='takror'){revMark(S.uid,TID,LAST.at,L.filter(n=>PNS.includes(n)).map(n=>[n,false]),Date.now());revSync(CLOUD_URL,S.uid,S.t)}
  if(ui.mode!=='redo'){const b=$('#again');if(b&&!Object.keys(RESULT&&RESULT.ok||{}).some(n=>OPEN.has(+n)&&!RESULT.ok[n]&&!HEARD.has(+n)))b.remove();return}
  const ok=scoreAll(DOC,SAID).ok;L.forEach(n=>{const g=grpOf(n),q=g?g.q:[n];if(g&&q.some(x=>!ok[x]&&!HEARD.has(x)))return;
    q.forEach(x=>{OPEN.delete(x);A[x]=keyOf(x)});shutRight(n)});paintNav()}
/* three mistakes in this player: only they are open (a set opens whole); «Tekshirish», then back to the bars. The result on the server has its own time (OB.saved) */
function natijaFix(ns){return new Promise(ok=>{NTR.ok=ok;NTR.ns=ns;ntQuiet();const s=OB.saved[NTR.R.aid];LAST={at:s&&+s.at>0?+s.at:NTR.R.a.at};NT.hide();A=Object.assign({},NTR.A);rvOff();$('#screen').classList.add('hide');$('#exam').classList.remove('hide');openRedo(ns);goQ(Math.min(...ns))})}
function natijaBack(){const f=NTR.ok,ns=NTR.ns,sc=RESULT&&RESULT.ok||{};if(!f)return;NTR.ok=null;ovozQuiet(false);const right=ns.filter(n=>sc[n]);A=Object.assign({},NTR.A);RESULT=NTR.R;ui.mode='done';screen('<p class="muted">Natija</p>');NT.show();f(right);
  if(RST!=='ok'&&RST!=='sending')sendNow();else paintSaved()}
/* a finished attempt the server has not confirmed (page reloaded, phone restarted): its result again, and it is sent again */
function reopen(a){A=Object.assign({},a.ans||{});const sc=DOC.shim?{ok:Object.fromEntries((a.ok||[]).map(n=>[n,true])),parts:a.parts}:scoreAll(DOC,A);ui.mode='done';FL={};(Array.isArray(a.F)?a.F:[]).forEach(n=>FL[n]=1);
  RESULT={raw:+a.raw,band:+a.band,ok:sc.ok,parts:Array.isArray(a.parts)?a.parts:sc.parts,mins:+a.mins||0,auto:!!a.auto,an:+a.an||0,secs:+a.secs||0,free:!!a.free,first:!!a.first,day:+a.at||0,   /* 28.12.2026: the certificate has the day of the test, not of today */
    prev:ALL.find(x=>TESTS[x.test]&&TESTS[x.test].kind===T.kind)||null,F:a.F||[],aid:a.aid,a};
  RST=a.st==='fail'?'fail':'local';results2();sendNow()}
async function sendNow(){if(DEMO||!RESULT||!RESULT.a)return;const at=RESULT.a;   /* held: a repair on the clear result sets RESULT aside for a moment */
  const ns=RST==='nostore';
  if(navigator.onLine===false){RST=ns?'nostore':'local';paintSaved();rvSaved();return}
  RST='sending';paintSaved();
  /* sent before (a lost answer?): first ask the student's saved results — already there means done, never a second copy */
  if(+at.tries>0){const j=await fetch(CLOUD_URL+'?'+new URLSearchParams({action:'imy',id:S.uid,t:S.t})).then(x=>x.json()).catch(()=>null);
    /* Task 19: the saved result found is the server's figure (OB.saved, as its answer would have been) */
    const m=j&&j.ok?OB.match(at,j.results):null;
    if(m){OB.saved[at.aid]={raw:+m.raw,band:+m.band,parts:m.parts,at:+m.at};OB.drop(S.uid,at.aid);RST='ok';paintSaved();rvSaved();return}
    if(!j||!j.ok){RST=j&&j.error==='auth'?'auth':ns?'nostore':'fail';paintSaved();rvSaved();return}}
  const r=await OB.send(S.uid,S.t,at,CLOUD_URL);if(r==='busy')return;
  RST=r==='ok'?'ok':r==='auth'?'auth':ns?'nostore':'fail';paintSaved();rvSaved()}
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
/* upgrade U6 (13.12.2026): the teacher's note on the result screen (app/voice.js voicePickRes), right after the "first mistake" card.
   first = no earlier result at all (ALL); reached = this band at or above the goal (the one kept on this device, ST+'goal:'+uid, else
   the server's USER.goal) while the skill's band before this attempt (scoresAt of the earlier results) was below it or missing */
function resGoal(){const G=[4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9];
  try{const v=S&&S.uid?localStorage.getItem(ST+'goal:'+S.uid):null;if(v!=null){const g=JSON.parse(v);if(g===null||G.includes(g))return g}}catch(e){}
  const g=USER&&USER.goal!=null&&USER.goal!==''?+USER.goal:NaN;return G.includes(g)?g:null}
function resVoice(){const r=RESULT,at=(r.a&&r.a.at)||Date.now(),ear=ALL.filter(x=>x&&!(r.aid&&x.aid===r.aid)&&(+x.at||0)<at),
  g=resGoal(),pb=scoresAt(ear)[T.kind==='listening'?'L':'R'];
  return {first:!ear.length,reached:g!=null&&r.band>=g&&!(pb>=g),k:T.kind,parts:r.parts,sizes:DOC.parts.map(p=>p.to-p.from+1)}}
/* 16.12.2026 the demo's result (spec 2026-12-16-demo-result-design.md; his «Keep practising», «Yes, build it»): dark like the real result
   (body.rnight; no crystal, no band, nothing sent), the score counting up (b[data-count], ~0.8 s; at once under reduced motion) with one dot
   per question (ok / miss), the locked band line, the first mistake on the card with its evidence (no button to open it), ONE red
   "Yana bitta savol" (fresh()), the full test smaller, two small links. Markup: IELTS design's dm-* contract; its look is theirs. */
function demoRes(r,wrong){
  const N=QT(),n0=wrong[0],e=n0?evOf(n0):null;let dots='';for(let n=1;n<=N;n++)dots+=`<i class="${r.ok[n]?'ok':'miss'}"></i>`;
  const err=!n0?'<p class="dm-all">Uchala savolga to‘g‘ri javob — barakalla!</p>'
    :`<div class="dm-err"><p class="dm-n">${n0}-savol</p><p class="dm-you"><small>Sizning javobingiz</small>${isAnswered(A,n0)?`<b>${esc(String(A[n0]).trim())}</b>`:'<b class="none">Javob berilmagan</b>'}</p>`
     +`<p class="dm-ok"><small>To‘g‘ri javob</small><b>${esc((DOC.answers[n0]||['']).join(' / '))}</b></p>`
     +(e?`<q class="dm-ev">${esc(e.ev[0])}</q><p class="dm-why"><b>Nega:</b> ${esc(e.why)}</p>`:'')+'</div>';
  screen(`${brandHTML()}<span class="v2-lab">Demo · 3 savol</span><h1>${esc(DOC.title)} — natija</h1>
    <div class="dm"><p class="dm-score" role="img" aria-label="${N} tadan ${r.raw} tasi to‘g‘ri"><b data-count="${r.raw}">${r.raw}</b><span>/ ${N}</span></p>
    <div class="dm-dots" aria-hidden="true">${dots}</div>
    <p class="dm-lock">🔒 Band balingiz — to‘liq 40 savollik testdan keyin</p>
    ${err}
    <p class="dm-line">Xuddi shu ko‘nikma · TRUE / FALSE / NOT GIVEN</p>
    <button class="btn dm-go" type="button" id="fresh">Yana bitta savol</button>
    <div class="dm-full"><h3>To‘liq test</h3><p>Bepul · kirish 10 soniya</p><div class="v2-pick"><a href="./#/login/listening">Listening<small>40 savollik testlar · audio bilan</small></a><a href="./#/login/reading">Reading<small>40 savollik testlar · 60 daqiqa</small></a></div></div>
    <p class="dm-links"><button class="dm-link" type="button" id="rv">Javoblarni ko‘rib chiqish</button><a href="./">Bosh sahifa</a></p></div>`);
  $('#screen .card').classList.add('res');document.body.classList.add('rnight');   /* screen() took rnight away (rvOff); the next screen does again */
  $('#rv').onclick=()=>review(0);$('#fresh').onclick=fresh;
  const b=$('#screen .dm-score b[data-count]'),to=+b.dataset.count;
  if(to>0&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const t0=performance.now();b.textContent='0';
    const st=t=>{if(!b.isConnected)return;const k=Math.min(1,(t-t0)/800);b.textContent=String(Math.round(to*k));if(k<1)requestAnimationFrame(st)};requestAnimationFrame(st)}
}
function results2(){
  const r=RESULT,L=T.kind==='listening',N=QT(),EX=N===40&&!DEMO,SKL=L?'Listening':'Reading',pc=Math.round(r.raw/N*100);
  const wrong=[];for(let n=1;n<=N;n++)if(!r.ok[n])wrong.push(n);
  if(DEMO)return demoRes(r,wrong);   /* 16.12.2026: the demo's own result screen (below) */
  const lab=DEMO?'<span class="v2-lab">Demo · 3 savol</span>':EX?'<span class="v2-lab">Imtihon formati · 40 savol</span>':`<span class="v2-lab px">Qo‘shimcha mashq · ${N} savol</span>`;
  const bd=DEMO?'':EX?`<div class="v2-bd"><b>${r.band.toFixed(1)}</b><small>${SKL} band<br>taxminiy</small></div>`:`<div class="v2-bd"><b>~${r.band.toFixed(1)}</b><small>mashq bahosi<br>rasmiy emas</small></div>`;
  const est=DEMO?'3 ta savol bilan band ball hisoblanmaydi — bu faqat pleer va tahlilni ko‘rsatish uchun.'
    :EX?`Taxminiy <b>${SKL} band</b> (40 savollik jadval bo‘yicha) — bu bitta ko‘nikma bahosi, Overall band emas va rasmiy IELTS natijasi emas.`
    :`Bu to‘plamda ${N} ta savol bor (imtihonda 40 ta). Asosiy natija — <b>${r.raw}/${N}</b>. Mashq bahosi 40 savolga moslab hisoblangan; u rasmiy band emas.`;
  /* the change against the last result: only between two 40-question tests of the same skill */
  let pv='';if(EX&&r.prev&&!EXT.includes(r.prev.test)&&r.prev.test!==undefined&&isFinite(+r.prev.band)){const pb=+r.prev.band,d=Math.round((r.band-pb)*10)/10;
    pv=`<span class="pv${d>0?' up':d<0?' dn':''}">${d>0?'▲ +'+d.toFixed(1):d<0?'▼ −'+(-d).toFixed(1):'= 0'} · oldingi ${SKL}: ${pb.toFixed(1)}</span>`}
  const nb=EX?nextBand(T.kind,r.raw):null;
  const rows=DOC.parts.map((p,i)=>{const of=p.to-p.from+1,k=r.parts[i]||0,q=Math.round(k/of*100),c=q>=80?'var(--ok)':q>=50?'var(--slate)':'var(--bad)';
    let an=0,fl=0;for(let n=p.from;n<=p.to;n++){if(isAnswered(A,n))an++;if((r.F||[]).includes(n))fl++}
    return `<button type="button" class="x2-pr" data-p="${i}"><span><b>${esc(p.title)}</b><small>${p.from}–${p.to} · ${an}/${of} javob berilgan${fl?` · ⚑ ${fl}`:''}</small></span><span class="x2-pb"><i style="width:${q}%;background:${c}"></i></span><em>${k}/${of}<small>${q}%</small></em></button>`}).join('');
  const km=DEMO||!V2?'':r.first?(r.an>=20?`<b>+${Math.min(40,r.raw)} km</b> Hafta poygasi va Umumiy marafonga qo‘shiladi.`:`Bu urinish uchun km berilmaydi: kamida 20 ta savolga javob berish kerak (${r.an} ta javob berildi).`):'Bu test uchun km faqat birinchi urinishda beriladi.';
  const msg=pc>=80?'Kuchli natija. Qolgan xatolarni dalil bilan tahlil qiling.':pc>=60?'Yaxshi asos. Eng ko‘p xato qilingan qismdan boshlang.':pc>=40?'Xatolarni javob va dalil bilan ko‘rib chiqing — eng tez o‘sish yo‘li shu.':'Boshlanish nuqtasi shu. Har bir xatoni javob bilan birga ko‘rib chiqing.';
  const n0=wrong[0],ev=n0&&evOf(n0);
  const fix=!wrong.length?'<div class="v2-fix"><h3>Xato yo‘q</h3><p>Barcha savollarga to‘g‘ri javob berdingiz.</p></div>'
    :`<div class="v2-fix"><span class="tag">Birinchi tuzatiladigan xato</span><h3>${n0}-savol</h3><p>${ev?'Javobingiz, to‘g‘ri javob, matndagi dalil va chalg‘ituvchi javob izohi bilan.':'Javobingiz va to‘g‘ri javob bilan.'+(L?' Audioni qayta tinglab, javob aytilgan joyni toping.':' Matndan javob yozilgan joyni toping.')}</p><button class="btn ink" type="button" id="fix1">${n0}-savolni ko‘rish</button></div>`;
  const nx=DEMO?'':nextStep(r,wrong);
  /* 09.12.2026: the Reading analysis of this test (AN), opened from the server's copy of the attempt: only once the server has it */
  const an=!DEMO&&V2&&AN.includes(TID)?`<div class="v2-fix"><span class="tag">Reading tahlili</span><h3>Tahlil olami</h3><p>Har bir xato alohida kartada: matndagi dalil gap, savol va matndagi so‘z juftlari, tuzoq va yana bir urinish. Oxirida — sinonim o‘yini.</p><span id="anAct">${anAct()}</span></div>`:'';
  const demoNext=!DEMO?'':`<div class="v2-fix"><span class="tag">Yangi savol · xuddi shu ko‘nikma (TRUE / FALSE / NOT GIVEN)</span><h3>Yana bitta savol</h3><p>Xatoni ko‘rib chiqqach, shu ko‘nikmani boshqa savolda sinab ko‘ring.</p><button class="btn ink" type="button" id="fresh">Yangi savolni ochish</button></div>
    <div class="v2-fix"><h3>To‘liq testni tanlang</h3><p>Kirish taxminan 10 soniya. Kirgach, tanlagan bo‘limingiz ochiladi.</p><div class="v2-pick"><a href="./#/login/listening">Listening<small>40 savollik testlar · audio bilan</small></a><a href="./#/login/reading">Reading<small>40 savollik testlar · 60 daqiqa</small></a></div></div>`;
  screen(`${brandHTML()}${lab}<h1>${esc(DOC.title)} — natija</h1>
    ${MOCKST?'<a class="btn wide" id="mockGo" href="mock.html">Mockni davom ettirish →</a>':''}
    ${DEMO?'':rvHTML()}
    <div class="v2-hero"><div class="v2-main"><span class="v2-raw">${r.raw}<small> / ${N}</small></span><small>to‘g‘ri javob${r.auto?' · vaqt tugadi':''}</small>${pv?'<br>'+pv:''}<p class="v2-est">${est}</p></div>${bd}</div>
    ${rcptHTML()}
    <p class="x2-tm">⏱ Sarflangan vaqt: <b>${Math.floor(r.secs/60)} daqiqa ${r.secs%60} soniya</b>${r.free&&!DEMO?' · vaqt cheklanmagan urinish':''}${r.free&&!DEMO&&firstMins()?` · 1-urinish: ${firstMins()} daqiqa`:''}</p>
    ${EX?`<p class="x2-nx">${nb?`Band ${nb.b.toFixed(1)} uchun yana <b>${nb.n} ta</b> to‘g‘ri javob kerak.`:'Eng yuqori band: 9.0. Barakalla!'}</p>`:''}
    <p class="x2-msg">${msg}</p>
    ${fix}${DEMO?'':voiceHTML(voicePickRes(resVoice()))}${demoNext}${an}
    <div class="x2-box"><h3>Qismlar bo‘yicha</h3>${rows}</div>
    ${nx}
    ${km?`<p class="x2-km">${km}</p>`:''}
    ${DOC.shim?'<p class="x2-msg">Javoblarni ko‘rib chiqish uchun internet kerak: internet qaytgach sahifani yangilang.</p>':''}
    <div class="row2"${DOC.shim?' hidden':''}><button class="btn ink" id="rv">Javoblarni ko‘rib chiqish</button>${V2&&!DEMO?'<a class="btn line" href="./#/me/xato">Xatolarim</a>':''}</div>
    ${DEMO?'<a class="btn line wide" href="./">Bosh sahifa</a>':`<button class="btn wide certb" id="cert">Sertifikatni olish</button><a class="btn line wide" href="./#/me">Bosh sahifa</a>`}`);
  $('#screen .card').classList.add('res');
  voiceBind($('#screen'));   /* upgrade U6: the voice card's button */
  if(!DEMO)rvMount();
  $('#rv').onclick=()=>review(0);const c=$('#cert');if(c)c.onclick=certificate;
  const f=$('#fix1');if(f){if(DOC.shim)f.hidden=true;else f.onclick=()=>review(partOf(n0),n0)}
  const fr=$('#fresh');if(fr)fr.onclick=fresh;
  $$('#screen .x2-pr').forEach(b=>{if(DOC.shim)b.disabled=true;else b.onclick=()=>review(+b.dataset.p)});
  paintSaved();
}
/* ---- redesign Task 19 (10.12.2026): the result reveal (spec §4.4). Not for the demo (no student, no band).
   The screen is dark (body.rnight; rvOff takes it away: any other screen, the exam shell, the review). At its top the band crystal
   (#rCry, data-hot = L or R: the skill just tested glows red): the student's newest band in each skill as of this result (rvBands:
   scoresAt over their saved results, this result, and IELTS AI's Speaking entries, aiBands, asked at submit). Its seed is seedOf(uid,
   at), at = the saved time in the server's answer (OB.saved[aid].at, data-at); while the save goes out a frost outline holds its place,
   at most 1.5 s from the result (rvNew); with no saved time by then (no internet, "later", the old server) the attempt's finish time
   (RESULT.a.at): the vault later draws that result with its saved time, so small details may differ. Then the SVG crystal grows (1.6 s;
   reduced motion: a 0.6 s fade) and data-grown="1". Without Lite, js/crystal.js and Three.js are fetched at submit (crystalMod:
   fetchRetry, then import) and, once the SVG has grown, mountCrystal draws the same crystal over it (.gl-on), turning slowly; a lost
   context → liteSwitch('lost'), and on the 'lite' event the SVG is back. Back on the screen (from the review, or with the server's
   figure) the crystal is there at once. No overall band (#rOverall) unless all four skills have one. Ulashish (#share): shareCard (the
   3D crystal's own picture while it is on) → shareOut, EDUNEST-IELTS-<id>-kristall.png. No sound.
   The server's figure (srvFig): its answer to the send, or the saved result OB.match finds after a lost answer, replaces the page's raw,
   band and parts when they differ (the review still marks each question with this page's key). */
const RV={aid:null,t0:0,tm:0,gt:0,go:false,shown:false,at:0,ai:null,aiList:null,sc:null,seed:0,hot:'R',h:null};
function rvHTML(){
  return `<figure class="rcry${RV.shown&&RV.aid===RESULT.aid?'':' frost'}" id="rCry" data-hot="${T.kind==='listening'?'L':'R'}" data-grown="0" aria-busy="true"><div class="rcry-v"></div>
    <button class="btn line" type="button" id="share" disabled>Ulashish</button></figure>`}
function rvMount(){
  document.body.classList.add('rnight');
  if(RV.aid!==RESULT.aid)rvNew();else if(RV.shown)rvDraw(false);
}
function rvNew(){
  clearTimeout(RV.tm);clearTimeout(RV.gt);Object.assign(RV,{aid:RESULT.aid,t0:Date.now(),go:false,shown:false,at:0,aiList:null,sc:null,seed:0});
  RV.ai=aiBands(CLOUD_URL,S.uid,S.t).then(x=>{RV.aiList=x},()=>{RV.aiList=[]});
  if(!LITE.on)crystalMod().catch(()=>{});
  RV.tm=setTimeout(()=>rvGo(0),1500);
}
/* the send has an outcome: the server's figure, then the crystal's time (still sending: wait) */
function rvSaved(){
  if(DEMO||!RESULT||!RESULT.aid)return;
  const s=OB.saved[RESULT.aid];if(s)srvFig(s);
  if(RST!=='sending')rvGo(s&&+s.at>0?+s.at:0);
}
function rvGo(at){
  if(RV.go||!RESULT||RV.aid!==RESULT.aid)return;
  RV.go=true;clearTimeout(RV.tm);RV.at=+at>0?+at:+(RESULT.a&&RESULT.a.at)||Date.now();
  const aid=RV.aid,left=Math.max(0,1500-(Date.now()-RV.t0));
  Promise.race([RV.ai,new Promise(r=>setTimeout(r,left))]).then(()=>{if(RESULT&&RV.aid===aid){RV.shown=true;rvDraw(true)}});
}
function rvBands(){const at=RV.at||Date.now();return scoresAt(ALL.concat([{test:TID,band:RESULT.band,at}]),at,RV.aiList||[])}
function rvDraw(anim){
  const f=$('#rCry'),v=f&&f.querySelector('.rcry-v');if(!v||!RESULT)return;
  RV.hot=T.kind==='listening'?'L':'R';RV.sc=rvBands();RV.seed=seedOf(S.uid,RV.at);
  v.innerHTML=crystalSVG(RV.sc,RV.seed,{hot:RV.hot});
  f.classList.remove('frost');f.removeAttribute('aria-busy');f.dataset.at=String(RV.at);
  const ov=overall(RV.sc),o=$('#rOverall');if(o)o.remove();
  if(ov!=null)v.insertAdjacentHTML('afterend',`<p class="rov" id="rOverall">Overall band<b>${ov.toFixed(1)}</b></p>`);
  const b=$('#share');if(b){b.disabled=false;b.onclick=rvShare}
  const s=v.querySelector('svg.cry'),done=()=>{if($('#rCry')!==f)return;f.dataset.grown='1';rv3D()};
  clearTimeout(RV.gt);
  if(!anim||!s){done();return}
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  s.classList.add(calm?'fade':'grow');RV.gt=setTimeout(done,calm?650:1650);
}
function rv3D(){
  const off=()=>$('#screen').classList.contains('hide');   // the review or the exam is on screen: no 3D behind it
  if(LITE.on||RV.h||!RV.shown||off())return;
  crystalMod().then(m=>{
    const f=$('#rCry'),v=f&&f.querySelector('.rcry-v');
    if(!v||LITE.on||RV.h||f.dataset.grown!=='1'||off())return;
    let h;try{h=m.mountCrystal(v,RV.sc,RV.seed,{hot:RV.hot})}catch(e){liteSwitch('lost');return}
    RV.h=h;
    const c=v.querySelector('canvas.cry-gl'),s=v.querySelector('svg.cry');
    if(c){c.setAttribute('role','img');c.setAttribute('aria-label',s?s.getAttribute('aria-label'):'Band kristalli');c.addEventListener('webglcontextlost',()=>liteSwitch('lost'))}
    f.classList.add('gl-on');
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(c)c.classList.add('on')}));
    if(LITE.probe)fpsProbe(2000).then(x=>{if(x<30)liteSwitch('fps')});
  }).catch(()=>{});   // no files: the SVG stays
}
function rvOff(){document.body.classList.remove('rnight');const h=RV.h;if(h){RV.h=null;try{h.stop()}catch(e){}}}
addEventListener('lite',()=>{const h=RV.h;if(h){RV.h=null;try{h.stop()}catch(e){}}const f=$('#rCry');if(f)f.classList.remove('gl-on')});
async function rvShare(){
  const b=$('#share');if(!b||!RV.shown)return;b.disabled=true;
  try{let img=null;if(RV.h)try{img=await RV.h.png()}catch(e){}
    const blob=await shareCard({sc:RV.sc,seed:RV.seed,hot:RV.hot,name:USER&&USER.name,tgu:USER&&USER.tgu,band:RESULT.band,test:DOC.title,img});
    await shareOut(blob,'EDUNEST-IELTS-'+TID+'-kristall.png')}
  catch(e){toast('Rasm tayyorlanmadi. Qayta urinib ko‘ring.')}
  finally{b.disabled=false}
}
/* the server's figure replaces the page's when it differs; the result screen, if it is showing, is drawn again where it was */
function srvFig(s){
  let P=s.parts;if(typeof P==='string')try{P=JSON.parse(P)}catch(e){P=null}
  P=Array.isArray(P)&&P.every(x=>isFinite(+x))?P.map(Number):null;
  if(!isFinite(+s.raw)||!isFinite(+s.band)||s.raw==null||s.band==null)return;
  if(+s.raw===RESULT.raw&&+s.band===RESULT.band&&(!P||P.join()===(RESULT.parts||[]).join()))return;
  RESULT.raw=+s.raw;RESULT.band=+s.band;if(P)RESULT.parts=P;if(NT)NT.fig(RESULT.raw,(QT()===40?'':'~')+RESULT.band.toFixed(1));
  if(!$('#screen').classList.contains('hide')&&$('#rCry')){const y=scrollY;results2();scrollTo(0,y)}
}
/* the Listening review's transcript (spec §4.4: when IELTS materials hands one over): DOC.tr[i] = part i's transcript (HTML from the
   test's own encrypted file), each answer's place a <mark data-q="n">. Only in the review (never in the exam or the redo), under the
   review bar's player (#trp, scrolling by itself); a tapped question number scrolls its mark into view inside the panel and outlines it
   (.on). A test without tr (every Listening test today) shows nothing. */
function trpShow(i){
  const old=$('#trp'),h=ui.mode==='review'&&T.kind==='listening'&&DOC&&Array.isArray(DOC.tr)&&typeof DOC.tr[i]==='string'&&DOC.tr[i].trim()?DOC.tr[i]:'';
  if(!h){if(old)old.remove();return}
  const box=old||document.createElement('div');
  if(!old){box.id='trp';box.className='trp';box.setAttribute('role','region');box.setAttribute('aria-label','Transkript');box.tabIndex=0;$('#rbar').appendChild(box)}
  box.innerHTML=`<p class="trp-h">Transkript · ${esc(DOC.parts[i].title)}</p><div class="trp-b">${h}</div>`;box.scrollTop=0;
}
function trpTo(n){
  const b=$('#trp');if(!b)return;b.querySelectorAll('mark.on').forEach(m=>m.classList.remove('on'));
  const m=b.querySelector(`mark[data-q="${+n}"]`);if(!m)return;m.classList.add('on');
  const r=m.getBoundingClientRect(),c=b.getBoundingClientRect();b.scrollTop+=r.top-c.top-(b.clientHeight-r.height)/2;
}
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
/* the redo opens the server's copy of the attempt: only once the server has it. /shu = this very attempt, when it is too short to count
   (attOk): the words above say its own number of mistakes */
const nxAct=()=>RST==='ok'||!RESULT.a?`<a class="btn ink" href="test.html#${TID}/redo${RESULT.a&&!attOk(RESULT.a)?'/shu':''}">Xatolarni qayta ishlash</a>`:'<small class="v2-pmeta">Natija ustozga yuborilgach ochiladi.</small>';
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
    $('#fres').innerHTML=`<div class="evbox"><b>${ok?'✓ To‘g‘ri':'✗ Noto‘g‘ri'} — to‘g‘ri javob: ${esc(f.ans[0])}</b>${e?`<b>Dalil (matndan)</b><q>${esc(e.ev[0])}</q><b>Nega</b>${esc(e.why)}<b>Chalg‘ituvchi javob</b>${esc(e.trap)}`:''}</div>`}}
/* ---------- certificate (same layout as Multi-Level) ---------- */
async function certificate(){
  const r=RESULT,W=2000,H=1414,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
  try{await Promise.all(['800 80px Unbounded','700 40px Unbounded','500 40px Inter','600 30px Inter'].map(f=>document.fonts.load(f)))}catch(e){}
  /* redesign Task 18: the display lines (700, 800) in Unbounded, the rest in Inter (no Onest any more) */
  const F=(w,sz)=>`${w} ${sz}px ${w>=700?'Unbounded':'Inter'}, system-ui, sans-serif`;
  x.fillStyle='#fff';x.fillRect(0,0,W,H);
  x.fillStyle='#0E141B';x.fillRect(0,0,W,26);x.fillRect(0,H-26,W,26);
  x.fillStyle='#E3101F';x.fillRect(0,26,W,10);x.fillRect(0,H-36,W,10);
  x.strokeStyle='#D6E2EC';x.lineWidth=3;x.strokeRect(70,90,W-140,H-180);
  const logo=new Image();logo.src=LOGO;await new Promise(z=>{logo.onload=z;logo.onerror=z});
  try{x.drawImage(logo,W/2-70,150,140,140)}catch(e){}
  x.textAlign='center';x.fillStyle='#E3101F';x.font=F(800,40);x.fillText('EDUNEST ACADEMY · IELTS',W/2,350);
  x.fillStyle='#0E141B';x.font=F(800,150);x.fillText('SERTIFIKAT',W/2,510);
  x.fillStyle='#5B6B7F';x.font=F(500,44);x.fillText('Ushbu sertifikat',W/2,610);
  let nm=USER.name||'',sz=120;x.font=F(800,sz);while(x.measureText(nm).width>W-360&&sz>60){sz-=6;x.font=F(800,sz)}
  x.fillStyle='#0E141B';x.fillText(nm,W/2,750);
  x.fillStyle='#E3101F';x.fillRect(W/2-260,785,520,6);
  x.fillStyle='#5B6B7F';x.font=F(500,44);x.fillText('ga',W/2,860);
  /* the test's name: 58 px, smaller when a long name would not fit the frame (02.12.2026: "December-January Prediction Test 27") */
  const tt=`“IELTS ${DOC.title}”`;let ts=58;x.font=F(800,ts);while(x.measureText(tt).width>W-360&&ts>30){ts-=2;x.font=F(800,ts)}
  x.fillStyle='#0E141B';x.fillText(tt,W/2,950);
  x.fillStyle='#5B6B7F';x.font=F(500,44);x.fillText('sinov testini to‘liq topshirgani uchun beriladi.',W/2,1020);
  const d=new Date(r.day||Date.now()),dt=String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear();   /* day: openCert's saved attempt; else today */
  const EXc=QT()===40,SKc=T.kind==='listening'?'Listening':'Reading';
  x.fillStyle='#0E141B';x.font=F(700,40);x.fillText((EXc?[`${SKc} band ${r.band.toFixed(1)} (taxminiy)`,`To‘g‘ri javoblar: ${r.raw} / 40`,dt]:[`To‘g‘ri javoblar: ${r.raw} / ${QT()}`,'qo‘shimcha mashq',dt]).join('   ·   '),W/2,1105);
  /* V2 (IEL-03): the certificate says what it is: unofficial, one skill, not Overall */
  x.fillStyle='#5B6B7F';x.font=F(600,30);x.fillText('Norasmiy mashq natijasi · rasmiy IELTS natijasi emas · Overall band emas',W/2,1160);
  x.textAlign='left';x.fillStyle='#0E141B';x.font=F(800,44);x.fillText("A'zamjon Toxirov",150,1250);
  x.fillStyle='#5B6B7F';x.font=F(500,34);x.fillText('C1 o‘qituvchi, EDUNEST Academy',150,1298);
  x.strokeStyle='#0E141B';x.lineWidth=3;x.beginPath();x.moveTo(150,1195);x.lineTo(620,1195);x.stroke();
  x.textAlign='right';x.fillStyle='#5B6B7F';x.font=F(500,34);x.fillText('Sertifikat raqami',W-150,1250);
  x.fillStyle='#0E141B';x.font=F(800,44);x.fillText(`EDN-${S.uid}-${TID.toUpperCase()}`,W-150,1298);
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
  const cols=['#E3101F','#0E141B','#F5B700','#1FA35C','#FFFFFF'];const P=Array.from({length:120},()=>({x:W/2+(Math.random()-.5)*W*.2,y:H*.38,vx:(Math.random()-.5)*W*.022,vy:-Math.random()*H*.02-H*.006,s:(6+Math.random()*8)*devicePixelRatio,c:cols[Math.random()*cols.length|0],r:Math.random()*6,vr:(Math.random()-.5)*.3}));
  let f=0;(function tick(){x.clearRect(0,0,W,H);P.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=H*.0009;p.r+=p.vr;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);x.restore()});
    if(++f<110)requestAnimationFrame(tick);else cv.remove()})()}
/* review right after the test (part i): read-only, the right answers shown; "Natija" goes back to the result screen */
function review(i,n){
  rvOff();ui.mode='review';if(!$('#exam .nav'))shell();   /* a result opened again (a reload, the time ran out): the frame was not drawn yet */
  $('#screen').classList.add('hide');$('#exam').classList.remove('hide');
  /* V2 (IEL-03): a band only for a 40-question test, never for the demo */
  $('#timer').textContent=RESULT.raw+' / '+QT()+(QT()===40&&!DEMO?' · Band '+RESULT.band.toFixed(1):'');$('#timer').classList.remove('warn');$('#ban').innerHTML='';
  $('#sub').textContent=DEMO?'Natija':'Bosh sahifa';
  $('#rbar').innerHTML=`<div class="reviewbar"><span>Ko‘rib chiqish rejimi</span>${T.kind==='listening'&&audioUrl?`<audio controls src="${audioUrl}"></audio>`:''}<button class="btn ink" id="toRes">Natija</button></div>`;
  $('#toRes').onclick=()=>{const a=$('#rbar audio');if(a)a.pause();results2()};
  showPart(i||0);if(n)goQ(n,true);
}
/* test.html#<id>/review and #<id>/redo (from Xatolarim and the home page): the student's latest saved attempt of this test, whose answers
   api-ielts v2 sends. Review = read-only with the right answers; redo = only its wrong questions open, no timer, "Tekshirish" (of the
   attempt whose mistakes come back, attRet, as in Xatolarim: xato.js xList; of a short one only what was answered; redo/shu, from a result
   screen: the very latest, all of it) */
function openSaved(){
  if(MODE==='cert'){openCert();return}
  if(PRAC&&PTY==='qism'){if(QSM)qsIntro();else{location.replace('./#/me/xona/listening')}return}
  if(PRAC){openPractice(PNS);return}
  const top=`${brandHTML()}<h1>${esc(DOC.title)}</h1>`,home='<a class="btn wide" href="./#/me">Bosh sahifa</a>';
  if(!V2){screen(`${top}<p class="muted">${MODE==='review'?'Javoblarni ko‘rib chiqish hozircha mavjud emas.':'Xatolar ustida ishlash hozircha mavjud emas.'}</p>${home}`);return}
  const shu=HP[2]==='shu',R=((MODE==='redo'||MODE==='eshit'||MODE==='tahlil')&&!shu&&attRet(ALL.filter(x=>x.test===TID)))||ALL.find(x=>x.test===TID);
  if(!R){screen(`${top}<p class="muted">Bu testni hali ishlamagansiz.</p><a class="btn wide" href="test.html#${TID}">Testni boshlash</a>`);return}
  const ans=R.ans&&typeof R.ans==='object'?R.ans:{};
  if(!Object.keys(ans).length&&+R.raw>0){screen(`${top}<p class="muted">Bu urinishning javoblari saqlanmagan.</p>${home}`);return}
  LAST=R;A=Object.assign({},ans);const sc=scoreAll(DOC,A);
  if(MODE==='eshit'){if(!joyOn()){location.replace('test.html#'+TID+'/review');location.reload();return}RESULT={ok:sc.ok};ui.mode='done';openHear();return}
  if(MODE==='tahlil'){if(!ltIs()){location.replace('test.html#'+TID+'/review');return}RESULT={ok:sc.ok};ui.mode='done';openTahlil();return}   /* a new address loads the page again by itself (hashchange) */
  if(MODE==='review'){
    RESULT={raw:+R.raw,band:+R.band,ok:sc.ok,parts:sc.parts};ui.mode='review';shell();
    $('#timer').textContent=R.raw+' / '+QT()+(QT()===40?' · Band '+(+R.band).toFixed(1):'');
    /* answers cut when they were saved (very long ones): the missing ones show as not answered */
    savedBar('Ko‘rib chiqish',isCut(TID,sc.raw,R.raw)?'Bu urinishning ba’zi javoblari saqlanmagan: ular “javob berilmagan” bo‘lib ko‘rinadi.':'',true);
    /* 09.12.2026: the Reading analysis of this attempt (the same newest saved attempt reading-tahlil.html opens) */
    if(AN.includes(TID))$('#rbar .reviewbar').insertAdjacentHTML('beforeend',`<a class="btn ink" href="reading-tahlil.html#${TID}">Tahlil olami</a>`);
    showPart(0);return}
  const wrong=[],all=shu||attOk(R)||isCut(TID,sc.raw,R.raw);for(let n=1;n<=QT();n++)if(!sc.ok[n]&&(all||isAnswered(A,n)))wrong.push(n);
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
/* where a practice came from: this type's sets, or Xatolarim */
const pracBack=()=>PRAC==='takror'?['./#/me/xato','Xatolarim']:MTX?['./#/me/xona/reading/matn','Boshqa matnlar']:PTY==='qism'?['./#/me/xona/listening/qism','Boshqa qismlar']:['./#/me/turlar/'+T.kind+(PTY?'/'+PTY:''),'Savol turlari'];
/* one text's clock: seconds seen, one step at a time (a sleeping phone adds nothing) */
function mtClock(){const m=ui.mt,e=$('#timer');if(!m||ui.mode!=='redo'){clearInterval(ui.mtI);return}const now=Date.now();if(!document.hidden)m.s+=Math.min(2,(now-m.t)/1000);m.t=now;
  const l=Math.max(0,Math.ceil(MT_S-m.s)),x=l?mmss(l):'20 daqiqa o‘tdi';if(e.textContent!==x)e.textContent=x;if(!l&&!m.over){m.over=1;toast('20 daqiqa o‘tdi. Shoshilmang, sahifa yopilmaydi.',6000)}if((m.n=(m.n||0)+1)%10===0)saveState()}
/* only the questions ns are open; the blocks and the parts without any of them are hidden (pracHide, paintNav). right: stay closed with their answers (KEEP) */
function openPractice(ns,right=[]){
  const top=`${brandHTML()}<h1>${esc(DOC.title)}</h1>`,B=pracBack(),back=`<a class="btn wide" href="${B[0]}">${B[1]}</a>`;
  ns=ns.filter(n=>n<=QT());
  if(PRAC==='takror'){LAST=V2?attRet(ALL.filter(x=>x.test===TID)):null;   /* the mistakes belong to this attempt (as in Xatolarim) */
    if(!LAST){screen(`${top}<p class="muted">Bu testni hali ishlamagansiz.</p>${back}`);return}}
  if(!ns.length){screen(`${top}<p class="muted">Savollar topilmadi.</p>${back}`);return}
  /* the days of the mistakes, once: this phone's own can be old or empty (a tab left open, Xatolarim opened without an answer), and an answer
     marked from those would start a mistake's days again */
  if(PRAC==='takror'&&!ui.revIn){ui.revIn=1;revSync(CLOUD_URL,S.uid,S.t)}
  OPEN=new Set(ns);GRP().forEach(g=>{if(g.q.some(q=>OPEN.has(q)))g.q.forEach(q=>OPEN.add(q))});   /* a set opens whole */
  SAID=Object.assign({},ui.pracOnce?A:PRAC==='takror'&&LAST.ans||{});
  const had=A;A={};KEEP.clear();right.forEach(n=>{if(!OPEN.has(n)){KEEP.add(n);A[n]=HEARD.has(n)?keyOf(n):had[n]}});
  RESULT=null;ui.mode='redo';ui.cur=0;ui.two=null;let kept=null;clearInterval(ui.mtI);mtNotes();
  if(MTX&&!ui.pracOnce){try{kept=JSON.parse(ls.get(mtKey())||'null')}catch(e){}if(!kept||typeof kept.A!=='object'||!kept.A)kept=null;ui.mt={s:kept?Math.max(0,+kept.s||0):0,t:Date.now(),over:kept&&+kept.s>=MT_S};if(kept)OPEN.forEach(n=>{if(kept.A[n])A[n]=kept.A[n]})}else ui.mt=null;
  if(ui.qs&&ui.qs.A&&!ui.pracOnce)OPEN.forEach(n=>{if(ui.qs.A[n])A[n]=ui.qs.A[n]});
  const two=MT2_ON&&kept&&kept.two;if(two&&Array.isArray(two.ns)&&Array.isArray(two.left)&&two.left.length&&two.said&&two.ns.every(n=>OPEN.has(n))){ui.two=two;ui.pracOnce=1;mtSecond(OPEN.has(+kept.c)?+kept.c:0);return}
  if(!$('#exam .nav'))shell();else $('#sub').textContent='Tekshirish';
  $('#timer').textContent=PRAC==='takror'?'Takrorlash':'Mashq';if(ui.mt){mtClock();ui.mtI=setInterval(mtClock,1000)}
  const pt=DOC.parts.filter(p=>[...OPEN].some(n=>n>=p.from&&n<=p.to)).map(p=>p.title).join(', ');
  savedBar((PRAC==='takror'?`Takrorlash: ${OPEN.size} ta savol ochiq. Javob berib, «Tekshirish»ni bosing.`:MTX?`<b>Bitta matn</b>, ${OPEN.size} ta savol. ${kept&&Object.keys(A).length?'Javoblaringiz joyida.':'Natija bandga qo‘shilmaydi.'}`:ui.qs?`<b>${esc(pt)}</b>, ${OPEN.size} ta savol.${qsFree()?'':' Ovoz bir marta eshittiriladi.'}`:`Mashq: ${PNT.en?`<b>${esc(PNT.en)}</b>, `:''}${OPEN.size} ta savol. Natija bandga qo‘shilmaydi.`)
    +(T.kind==='listening'&&!ui.qs?` Audioni yuklab, ${esc(pt)} ni tinglang.`:''),'',B);if(ui.qs)qsWatch();
  const n0=Math.min(...OPEN);showPart(partOf(n0));setCur(n0);if(kept&&OPEN.has(+kept.c)&&+kept.c!==n0){goQ(+kept.c);return}
  /* a page block can mix two types (Listening): start at this set's own heading, "Questions 15-20" (the block's title, or a plain line inside
     it: Listening 5), not at the locked ones above it */
  const hn=e=>+((e.dataset.k==='gtitle'?/(\d+)/:/^\s*Questions?\s+(\d+)/i).exec(e.textContent)||[0,999])[1];
  const h=[...$$('#pq [data-k="gtitle"],#pq p')].filter(e=>hn(e)<=n0&&e.getClientRects().length).pop();if(h)h.scrollIntoView({block:'start'});
}
/* ---- «Bitta qism»: the sound of one part, from q.a to q.b, never outside it. ui.qs = {m: 'exam' | 'mashq', a, b, end: heard to its end, held: stopped by itself (a call), own: we stopped it, A: the answers kept from before} ---- */
const qsLeft=(q,t)=>Math.max(0,Math.min(Math.ceil(q.b-q.a),Math.ceil(q.b-t)));
const qsKeep=(s,a,b,now)=>{let k=null;try{k=JSON.parse(s)}catch(e){}return k&&k.A&&typeof k.A==='object'&&Object.keys(k.A).length&&now-k.at<36e5?{A:k.A,t:Math.min(b,Math.max(a,+k.t||a))}:null};   /* a page closed by the phone in the middle: an hour long the answers and the place are here */
const qsKey=()=>'qism:'+S.uid+':'+TID,qsFree=()=>{const q=ui.qs;return !!q&&(q.m!=='exam'||ui.mode!=='redo'||!!ui.pracOnce)};   /* free: the student may stop it and go back */
function qsSave(){if(ui.qs&&audio&&ui.mode==='redo'&&!ui.pracOnce)ls.set(qsKey(),JSON.stringify({A,t:Math.round(audio.currentTime*10)/10,at:Date.now()}))}
function qsStop(){if(audio&&!audio.paused){ui.qs.own=1;audio.pause()}}
function qsIntro(){const [a,b,n]=QISM[TID],k=qsKeep(ls.get(qsKey()),a,b,Date.now()),ic='<i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg></i>',er=x=>`<p class="aerr" role="alert" style="margin:18px 0 0">${x}</p>`;
  screen(`${brandHTML()}<h1 class="qm-h">Listening · ${esc(DOC.parts[0].title).replace(' ','&nbsp;')}</h1><p class="qm-sub">${esc(DOC.title.replace(/^Listening · /,''))} · ${n} savol · ~${Math.round((b-a)/60)} daqiqa</p>
<fieldset class="qm-how" aria-label="Qanday ishlaysiz?"><button type="button" id="qmE" disabled><b>Imtihon</b><small>Bir marta eshitasiz, to‘xtatib bo‘lmaydi.</small>${ic}</button><button type="button" id="qmM" disabled><b>Mashq</b><small>To‘xtatasiz, orqaga qaytarasiz, sekinlatasiz.</small>${ic}</button></fieldset>
<p class="qm-nt">${k?'Javoblaringiz joyida: ovoz to‘xtagan joyidan davom etadi.':'Bosganingiz bilan ovoz boshlanadi. Natija bandga qo‘shilmaydi.'}</p>`);
  const how=$('.qm-how'),off=v=>[$('#qmE'),$('#qmM')].forEach(x=>{x.disabled=v}),say=h=>{const o=how.previousElementSibling;if(o&&o.matches('.qm-ld,.aerr'))o.remove();if(h)how.insertAdjacentHTML('beforebegin',h)};
  const load=()=>{say('<div class="qm-ld" role="status">Audio yuklanmoqda… <span>0%</span><div class="prog"><i></i></div></div>');
    getAudio(v=>{const e=$('.qm-ld');if(!e)return;const x=Math.round(v*100)+'%';e.querySelector('span').textContent=x;e.querySelector('i').style.width=x})
    .then(u=>new Promise((ok,no)=>{const x=new Audio(u);x.preload='auto';x.addEventListener('loadedmetadata',()=>{x.currentTime=k?k.t:a;ok(x)},{once:true});x.addEventListener('error',no,{once:true});setTimeout(no,15000)}))
    .then(x=>{audio=x;x.addEventListener('play',()=>LSES.on());x.addEventListener('pause',()=>{if(x.paused&&![...document.querySelectorAll('audio')].some(y=>!y.paused))LSES.off()});say('');off(false)})
    .catch(()=>{say(er('Audio yuklanmadi. Internetni tekshirib, sahifani yangilang.'));addEventListener('online',load,{once:true})})};
  const go=m=>async()=>{if(!audio||$('#qmE').disabled)return;off(true);say('');const q=ui.qs={m,a,b,end:0,held:0,A:k&&k.A},over=!!k&&k.t>=b-1;const v=+(ls.get('vol')||0.9);audio.volume=m==='exam'||v>=.3?v:.9;   /* «Mashq» has no slider: a volume left near 0 somewhere else would make it silent with no way up */
    if(over&&m==='exam')q.end=1;
    else{if(over)audio.currentTime=a;LSES.on();let ok=false;try{await audio.play();const t=k&&!over?k.t:a;if(Math.abs(audio.currentTime-t)>3)audio.currentTime=t;ok=await heard(audio,8000)}catch(e){}   /* a phone that forgot the jump made before the press: jump again */
      if(!ok){ui.qs=null;try{audio.pause()}catch(e){}off(false);say(er('Ovoz chiqmadi. Qayta bosing; bo‘lmasa, sahifani yangilang.'));return}}
    openPractice(Array.from({length:n},(_,i)=>i+1))};
  $('#qmE').onclick=go('exam');$('#qmM').onclick=go('mashq');load()}
/* the questions are open: follow the sound */
function qsWatch(){const q=ui.qs;clearInterval(q.I);q.I=setInterval(qsTick,150);
  audio.onpause=()=>{if(!q.own&&!q.end&&!qsFree())q.held=1;q.own=0;qsBan();qsTick();qsSave()};audio.onplaying=()=>{q.held=0;qsBan();qsTick()};
  if(!qsFree()&&audio.paused&&!q.end)q.held=1;qsBan();qsTick();wakeOn()}
function qsTick(){const q=ui.qs,e=$('#timer');if(!q||!audio||!e)return;const t=audio.currentTime,fr=qsFree();
  if(t>=q.b-.05&&!audio.paused){q.end=1;qsStop();qsBan()}
  const x=ui.mode==='checked'?DOC.parts[0].title:fr?'Mashq':q.end?'Audio tugadi':q.held?'⏸ '+mmss(qsLeft(q,t)):mmss(qsLeft(q,t))+' · audio';if(e.textContent!==x)e.textContent=x;
  const g=$('#qsGo');if(g){const y=audio.paused?'Eshitish':'To‘xtatish',r=$('#qsR'),s=Math.max(0,Math.min(q.b-q.a,t-q.a));if(g.textContent!==y)g.textContent=y;if(!q.drag)r.value=s;r.setAttribute('aria-valuetext',mmss(Math.floor(s)));$('#qsT').textContent=mmss(Math.floor(s))+' / '+mmss(Math.round(q.b-q.a))}
  if((q.n=(q.n||0)+1)%14===0&&!audio.paused)qsSave()}
/* only while the exam's one hearing runs: it stopped by itself, or it is over */
function qsBan(){const q=ui.qs,b=$('#ban');if(!b)return;const x=qsFree()?'':q.held?'h':q.end?'e':'';if(b.dataset.qs===x)return;b.dataset.qs=x;
  b.innerHTML=x==='h'?'<div class="banner red" role="alert">Audio to‘xtadi.<button type="button" id="resume">Davom ettirish</button></div>':x==='e'?'<div class="banner" role="status">Audio tugadi. Javoblaringizni ko‘rib, «Tekshirish»ni bosing.</div>':'';
  if(x==='h')$('#resume').onclick=()=>{LSES.on();audio.play().catch(()=>toast('Audio boshlanmadi. Yana bosing.'))}}
/* the player in the bar: only inside the part */
function qsBar(){const q=ui.qs,b=$('#qsPl');if(!qsFree()||(ui.mode==='checked'&&joyOn())){b.remove();return}   /* checked: number 8 plays the missed places */
  b.innerHTML=`<button type="button" class="btn ink" id="qsGo">Eshitish</button><button type="button" class="btn line" id="qsBk" aria-label="5 soniya orqaga">−5 s</button><input type="range" id="qsR" min="0" max="${Math.round(q.b-q.a)}" step="1" value="0" aria-label="Ovozning joyi"><small id="qsT"></small><button type="button" class="btn line" id="qsSl" aria-pressed="${q.slow?'true':'false'}">Sekin</button>`;
  const at=t=>{audio.currentTime=Math.max(q.a,Math.min(q.b-.3,t));q.end=0;qsTick()};
  $('#qsGo').onclick=()=>{if(!audio.paused){qsStop();return}if(audio.currentTime>=q.b-.5||audio.currentTime<q.a)at(q.a);LSES.on();audio.play().catch(()=>toast('Audio boshlanmadi. Yana bosing.'))};
  $('#qsBk').onclick=()=>at(audio.currentTime-5);const r=$('#qsR');r.oninput=()=>{q.drag=1;at(q.a+ +r.value)};r.onchange=()=>{q.drag=0};
  $('#qsSl').onclick=e=>{q.slow=!q.slow;audio.playbackRate=q.slow?.85:1;e.currentTarget.setAttribute('aria-pressed',q.slow?'true':'false')};qsTick()}
/* checked: the one hearing is over, from now on the sound is free, from the part's beginning */
function qsEnd(){const q=ui.qs;qsStop();ls.set(qsKey(),null);q.end=q.held=0;q.A=null;audio.currentTime=q.a;qsBan();if(typeof wakeOff==='function')wakeOff()}
/* the missed places one after another, in number 8's scene */
function qsJoy(){const b=$('#qsJoy');b.disabled=true;joyOpen(x=>OPEN.has(x.n)&&!HEARD.has(x.mark),'Tayyor',true).then(r=>{b.disabled=false;if(!r)return;r.ok.forEach(n=>{const e=$(`#pq [data-es="${n}"]`);if(e)e.textContent='Tuzatildi · yana eshitish'});if(r.ok.length)joyHeard(r.ok);if(!RESULT||![...OPEN].some(n=>!RESULT.ok[n]&&!HEARD.has(n)))b.remove()})}
/* a set of the test that is open: its part and questions (its test's name says nothing new) */
const pracName=q=>{const p=DOC.parts.find(p=>q[0]>=p.from&&q[0]<=p.to);return (p?p.title+' · ':'')+(q.length>1?q[0]+'–'+q[q.length-1]+'-savollar':q[0]+'-savol')};
/* the set to go on with after this one: another test's before this test's other parts, in each one never practised, else the longest ago.
   Only when the practice was opened from the app (PNT); never a test the student has not done yet */
function pracNext(){const pr=pracGet(S.uid);if(MTX)return PNT.S.find(s=>Array.isArray(s)&&TESTS[s[0]]&&Array.isArray(s[1])&&s[1].length&&!(s[0]===TID&&+s[3]===mtP())&&!pr[s[0]+':m'+s[3]])||null;
  if(ui.qs)return PNT.S.find(s=>Array.isArray(s)&&TESTS[s[0]]&&Array.isArray(s[1])&&s[1].length&&s[0]!==TID&&!pr[s[0]+':q1'])||null;
  const L=PNT.S.filter(s=>Array.isArray(s)&&TESTS[s[0]]&&Array.isArray(s[1])&&s[1].length&&!(s[0]===TID&&s[1][0]===PNS[0])).map(s=>({s,l:+(pr[s[0]+':'+s[1][0]]||[0])[0]||0}));
  L.sort((x,y)=>(x.s[0]===TID)-(y.s[0]===TID)||x.l-y.l);return L.length?L[0].s:null}
/* «Tekshirish» in a practice: the open questions are scored here (with some still empty: asked first, as the answers show at once). Kept on
   this device: the set's first score (pracMark), or each mistake's next day (revMark), both in shared/score.js; the days go to the server
   too (revSync), so another device has the same ones. A mistake answered right in a review is fixed, as after the redo (fixSave) */
function checkPractice(sure){
  if(MTX&&mtTry()){mtEnd(sure);return}
  const q=[...OPEN].filter(n=>!HEARD.has(n)).sort((a,b)=>a-b),miss=q.filter(n=>!answered(n)).length,hd=HEARD.size?`Eshitib tuzatdingiz: ${HEARD.size} ta.`:'';
  if(miss&&sure!==true){modal(`<h2>Tekshirilsinmi?</h2><p class="muted"><b>${miss} ta savol</b> javobsiz qoldi. ${MTX&&MT2_ON&&q.some(answered)?'Avval faqat qaysilari to‘g‘riligi ko‘rinadi, keyin yana bir urinish bor.':'Tekshirgandan keyin to‘g‘ri javoblar ko‘rinadi.'}</p>
    <div class="row2"><button class="btn line" id="mNo">Qaytish</button><button class="btn" id="mYes">Tekshirish</button></div>`);
    $('#mNo').onclick=closeModal;$('#mYes').onclick=()=>{closeModal();checkPractice(true)};return}
  const sc=scoreAll(DOC,A),left=q.filter(n=>!sc.ok[n]),now=Date.now(),k=q.length-left.length,done=q.some(answered),seen=!!ui.pracNo,first=!ui.pracOnce||seen;ui.pracOnce=1;ui.pracNo=!done&&first;
  /* nothing answered at all: no work, no note (25.12.2026). The answers were seen then: what comes next in this opening is work, but no real check: nothing goes on to 3 days, a set's first score is 0 */
  if(!done);else if(PRAC==='takror'){const R=PNS.filter(n=>OPEN.has(n)&&!HEARD.has(n));revMark(S.uid,TID,LAST.at,R.map(n=>[n,!seen&&!!sc.ok[n]]),now);fixSave(R.filter(n=>sc.ok[n]),R.filter(n=>!sc.ok[n]));revSync(CLOUD_URL,S.uid,S.t)}
  else if(first)pracMark(S.uid,TID,MTX?'m'+mtP():ui.qs?'q1':Math.min(...OPEN,...HEARD),seen?0:k,q.length+HEARD.size,now,PTY);
  if(done)workDays(S.uid,now);   /* today is a day of work (shared/score.js) */
  const min=ui.mt?Math.max(1,Math.round(ui.mt.s/60)):0;if(ui.mt){ls.set(mtKey(),null);clearInterval(ui.mtI);$('#timer').textContent='Bitta matn'}
  if(MTX&&MT2_ON&&left.length){const L=new Set(left);GRP().forEach(g=>{if(g.q.some(n=>L.has(n)))g.q.forEach(n=>L.add(n))});const l=[...L].sort((a,b)=>a-b);ui.two={ns:q,left:l,said:Object.fromEntries(l.map(n=>[n,A[n]||''])),k,min,end:done?0:1};if(done){l.forEach(n=>delete A[n]);$('#toast').classList.remove('show');mtSecond(0);return}}   /* nothing answered at all: the answers at once, as before */
  $('#toast').classList.remove('show');RESULT={ok:sc.ok};ui.mode='checked';ui.chkAt=Date.now();$('#sub').textContent=pracBack()[1];if(ui.qs)qsEnd();
  savedBar(!q.length?hd:(!left.length?`${q.length} ta savolning hammasi to‘g‘ri. Barakalla!`:`${q.length} tadan ${k} tasi to‘g‘ri${min?`, ${min} daqiqada`:''}.`+(PRAC==='takror'&&first&&done?(k&&!seen?' To‘g‘rilari keyinroq qaytadi, xatolari':' Xatolari')+' ertaga yana chiqadi.':''))+(hd?' '+hd:''),'',false);
  const bar=$('#rbar .reviewbar'),nx=PRAC==='mashq'?pracNext():null;
  if(ui.qs&&left.length&&joyOn()){bar.insertAdjacentHTML('beforeend','<button class="btn" id="qsJoy">Xato joylarni eshitish</button>');$('#qsJoy').onclick=qsJoy}
  if(left.length){bar.insertAdjacentHTML('beforeend',`<button class="btn ${ui.qs?'line':'ink'}" id="again">Qolganlarini qayta ishlash</button>`);$('#again').onclick=()=>openPractice(left.filter(n=>!HEARD.has(n)),[...KEEP,...q.filter(n=>sc.ok[n]),...HEARD])}
  if(nx)bar.insertAdjacentHTML('beforeend',`<a class="btn ${left.length?'line':'ink'}" id="pNext" href="test.html#${nx[0]}/mashq/${nx[1].map(Number).join(',')}/${PTY}">${MTX?'<span>Keyingi matn<span class="pn-t">: '+esc(nx[2]||'')+'</span></span>':ui.qs?'Keyingi qism: '+esc(nx[2]||''):nx[0]===TID?'Keyingi mashq: '+esc(pracName(nx[1].map(Number))):'Keyingi test: '+esc(nx[2]||'')}</a>`);
  showPart(ui.part);
}
/* a practice: a block of questions with none open is hidden, and so is a question's own box; a gap of an open text that is not open
   stays in its place, locked and empty */
const nsOf=x=>{if(x.type==='checkbox'){const b=x.closest('[data-grp]'),g=b&&grpOf(+b.dataset.grp.split('-')[0]);return g?g.q:[]}return [+(x.dataset.q||String(x.name||'').replace(/^q/,''))]};
function pracHide(){
  const open=x=>nsOf(x).some(pracSees);
  $$('#pq [data-k="group"],#pq [data-k="q"]').forEach(b=>{const f=[...b.querySelectorAll('input,select')];if(f.length)b.hidden=!f.some(open)});
  $$('#pq input, #pq select').forEach(x=>{if(!open(x))x.disabled=true});
}
function openRedo(wrong){
  OPEN=new Set(wrong);SAID=Object.assign({},A);wrong.forEach(n=>delete A[n]);
  GRP().forEach(g=>{if(g.q.some(q=>OPEN.has(q)))g.q.forEach(q=>delete A[q])});   /* a set's letters are one list: it opens whole */
  RESULT=null;ui.mode='redo';
  if(!$('#exam .nav'))shell();else $('#sub').textContent='Tekshirish';
  $('#timer').textContent='Xatolar ustida';
  savedBar(`Faqat xatolar ochiq: ${OPEN.size} ta savol. Javob berib, «Tekshirish»ni bosing.`,'',true);
  showPart(partOf(Math.min(...OPEN)));
}
/* the bar above a saved attempt: what this is, the test's audio on request (Listening; loaded only when asked, never played by itself;
   kept when the bar changes), Xatolarim */
function savedBar(html,note,link){const au=$('#rbar audio');
  $('#rbar').innerHTML=`<div class="reviewbar"><span>${html}</span>${ui.qs?'<span class="qs-pl" id="qsPl"></span>':T.kind==='listening'?'<button class="btn line" id="aud">Audioni yuklash</button>':''}${link?`<a class="btn line" href="${link===true?'./#/me/xato':link[0]}">${link===true?'Xatolarim':link[1]}</a>`:''}${note?`<span class="rvn">${note}</span>`:''}</div>`;
  if(ui.qs)qsBar();const b=$('#aud');if(!b)return;if(au){b.replaceWith(au);return}
  b.onclick=async()=>{b.disabled=true;
    try{const u=await getAudio(p=>{b.textContent='Audio yuklanmoqda… '+Math.round(p*100)+'%'});const a=document.createElement('audio');a.controls=true;a.preload='auto';a.src=u;b.replaceWith(a)}
    catch(e){b.disabled=false;b.textContent='Audio yuklanmadi — qayta urinish'}}}
/* the mistakes of the latest attempt answered right since, kept on this device (Xatolarim's «Tuzatildi» reads them): the redo and a review
   add the right ones; one answered wrong in a review is taken out again (a Tahlil olami test has no redo, only reviews) */
function fixSave(right,wrong){const s=NTR.ok&&OB.saved[NTR.R.aid];if(s&&+s.at>0)LAST={at:+s.at};const k=ST+'fix:'+S.uid+':'+TID+':'+LAST.at;let had=[];try{had=JSON.parse(localStorage.getItem(k)||'[]')}catch(e){}
  if(!Array.isArray(had))had=[];const o=new Set([...had,...right]);wrong.forEach(n=>o.delete(n));
  if(right.length||had.some(n=>!o.has(n)))try{localStorage.setItem(k,JSON.stringify([...o].sort((x,y)=>x-y)))}catch(e){}}
/* a repair on the clear result (the open questions, or the listening scene): what failed again is noted (revFail: no review, today's five stay), so it is early in tomorrow's five (revPlan) and the result may say so (ntBack). Only what was answered in the
   attempt, only of the attempt whose mistakes come back (attRet), and only once the server has it: its time is the mistake's name */
function ntFail(left){if(!OB.saved[NTR.R.aid])return;const a=NTR.R.a,W=attRet([a,...ALL.filter(x=>x.test===TID)])===a?left.filter(n=>isAnswered(NTR.A,n)):[];if(W.length){revFail(S.uid,TID,LAST.at,W,Date.now());W.forEach(n=>NTR.bk.add(n))}}
/* "Tekshirish" (redo): the open questions are scored again; the ones now right are kept as fixed. Nothing is sent: no new result, no km */
function check(){
  if(PRAC){checkPractice();return}
  const sc=scoreAll(DOC,A),mine=[...OPEN].filter(n=>!HEARD.has(n)),fixed=mine.filter(n=>sc.ok[n]),left=mine.filter(n=>!sc.ok[n]);HEARD.forEach(n=>{sc.ok[n]=true});
  fixSave(fixed,[]);if([...OPEN].some(answered))workDays(S.uid,Date.now());
  if(NTR.ok)ntFail(left);
  RESULT={ok:sc.ok};ui.mode='checked';ui.chkAt=Date.now();$('#sub').textContent=NTR.ok?'Natija':'Xatolarim';
  savedBar(`${fixed.length+HEARD.size} ta xato tuzatildi`+(left.length?` · ${left.length} ta hali xato`:'. Barakalla!'),'',false);
  if(left.length){$('#rbar .reviewbar').insertAdjacentHTML('beforeend','<button class="btn ink" id="again">Qolganlarini qayta ishlash</button>');$('#again').onclick=()=>openRedo(left.filter(n=>!HEARD.has(n)))}
  if(NTR.ok){$('#rbar .reviewbar').insertAdjacentHTML('beforeend','<button class="btn" id="ntBack" type="button">Natijaga qaytish</button>');$('#ntBack').onclick=natijaBack}
  showPart(ui.part);
}
/* ---- the second try ---- */
const mtText=h=>new DOMParser().parseFromString(String(h||''),'text/html').body.textContent,mtFlat=s=>s.replace(/\s+/g,' ').trim(),mtNote=n=>MTD&&MTD.q&&MTD.q[n]||null;
/* asked for at the start, and again at the second try and at the end when they did not come (no internet for a moment) */
function mtNotes(){if(!MTX||!MT2_ON||MTD||ui.mtN||!AN.includes(TID))return;ui.mtN=1;fetchBin('ielts-'+TID+'-an').then(b=>decrypt(b,IK)).then(r=>{MTD=JSON.parse(new TextDecoder().decode(r));if(ui.two){mtDraw();mtLight()}}).catch(()=>{ui.mtN=0})}
const mtSay=()=>`<span class="mt-pf"${MTD?'':' hidden'}> Dalillar savollar ostida.</span>`;   /* shown by mtProof when they come later */
/* the paragraphs that hold the answer of n (of its whole set). Not for «Which paragraph contains …»: there the paragraph is the answer */
function mtParas(n){const g=grpOf(n),P=$$('#pp p'),o=new Set();(g?g.q:[n]).forEach(q=>{const x=mtNote(q);if(x&&x.skill!=='Matching information')(x.ev||[]).forEach(e=>{const t=mtFlat(mtText(e)),p=P.find(p=>mtFlat(p.textContent).includes(t));if(p)o.add(p)})});return [...o]}
/* where the lines of question n go: inside its own box, or after the paragraph, row or table its gap stands in (one place for all gaps of a paragraph) */
function mtAt(n){const e=elFor(n);if(!e)return null;const f=e.matches('input,select,label,tr'),b=f?e.closest('table')||e.closest('[data-k=q],[data-k=row],li,p')||e.parentElement:e,inn=b.matches('[data-k=q],li,[data-grp]');
  let a=inn?b.lastElementChild:b.nextElementSibling;if(!a||!a.matches('.mt-at')){a=document.createElement('div');a.className='mt-at';if(inn)b.append(a);else b.after(a)}return a}
/* one part has been drawn: what was tried is crossed out, the ways to the paragraphs; at the end the proofs */
function mtDraw(){const o=ui.two;$$('#pq .mt-at,#pq .mt-was').forEach(e=>e.remove());if(o.end){mtProof();return}
  const R=new Map();o.left.forEach(n=>{const g=grpOf(n),was=String(o.said[n]||'');if(g&&g.q[0]!==n)return;
    if(g){const w=was.split(''),ok=w.filter(l=>g.ans.includes(l)).length;if(ok)mtRow(R,n).say=`${ok} tasi to‘g‘ri edi.`;else $$(`#pq [data-grp="${g.q[0]}-${g.q[g.q.length-1]}"] input`).forEach(c=>{if(w.includes(c.value)){c.disabled=true;const l=c.closest('label');if(l)l.classList.add('bad-opt')}})}
    else if(was){const i=$(`#pq input.gap[data-q="${n}"],#pq select[data-k=pick][data-q="${n}"]`);
      if(i){i.insertAdjacentHTML('afterend',`<s class="mt-was" aria-label="Avvalgi javobingiz: ${esc(was)}">${esc(was)}</s>`);if(i.tagName==='SELECT')[...i.options].forEach(x=>{if(x.value===was)x.disabled=true})}
      else $$(`#pq input[name="q${n}"]`).forEach(r=>{if(r.value!==was)return;r.disabled=true;const c=r.closest('label')||r.closest('td');if(c)c.classList.add(c.tagName==='TD'?'bad-cell':'bad-opt')})}
    if(mtParas(n).length)mtRow(R,n).go.push(n)});
  R.forEach((r,a)=>{const G=r.go;a.innerHTML=`<div class="mt-row">${r.say?`<span>${r.say}</span>`:''}${G.length>1?`<span>Abzasni ko‘rsatish:</span>`:''}${G.map(n=>`<button class="btn line" type="button" data-mtgo="${n}"${G.length>1?` aria-label="${n}-savol: abzasni ko‘rsatish">${n}`:'>Abzasni ko‘rsatish'}</button>`).join('')}</div>`});
  $$('#pq [data-mtgo]').forEach(b=>b.onclick=()=>mtGo(+b.dataset.mtgo))}
const mtRow=(R,n)=>{const a=mtAt(n);if(!R.has(a))R.set(a,{go:[],say:''});return R.get(a)};
function mtLight(){const o=mtTry(),n=ui.cur;$$('#pp .mt-lit').forEach(e=>{e.classList.remove('mt-lit');delete e.dataset.mtq});if(!o||!OPEN.has(n))return;const g=grpOf(n);mtParas(n).forEach(e=>{e.classList.add('mt-lit');e.dataset.mtq=(g?g.q[0]+'–'+g.q[g.q.length-1]:n)+'-savol'+(g?'lar':'')})}
function mtGo(n){setCur(n);const p=$('#pp .mt-lit'),tb=$('#mtabs button[data-v="p"]');if(!p)return;if(tb&&getComputedStyle($('#mtabs')).display!=='none')tb.click();
  p.scrollIntoView({block:p.offsetHeight>$('#pp').clientHeight*.8?'start':'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
const mtNext=()=>{const nx=pracNext();if(nx)$('#rbar .reviewbar').insertAdjacentHTML('beforeend',`<a class="btn ink" id="pNext" href="test.html#${nx[0]}/mashq/${nx[1].map(Number).join(',')}/${PTY}"><span>Keyingi matn<span class="pn-t">: ${esc(nx[2]||'')}</span></span></a>`)};
function mtSecond(c){const o=ui.two;mtNotes();OPEN=new Set(o.left);RESULT=null;ui.mode='redo';clearInterval(ui.mtI);ui.cur=c&&OPEN.has(c)?c:o.left[0];
  if(!$('#exam .nav'))shell();else $('#sub').textContent='Tekshirish';$('#timer').textContent='2-urinish';
  savedBar(`${o.ns.length} tadan ${o.k} tasi to‘g‘ri. Qolganlarini yana o‘qing.`,'',false);
  $('#rbar .reviewbar').insertAdjacentHTML('beforeend','<button class="btn line" id="mtShow" type="button">Javoblarni ko‘rsatish</button>');$('#mtShow').onclick=()=>mtEnd(true,true);
  showPart(partOf(ui.cur));saveState();goQ(ui.cur)}
/* the second «Tekshirish», or «Javoblarni ko‘rsatish» (show): what was left empty stands again as it was answered first */
function mtEnd(sure,show){mtNotes();const o=ui.two,miss=o.left.filter(n=>!answered(n)).length;
  if(miss&&sure!==true){modal(`<h2>Tekshirilsinmi?</h2><p class="muted"><b>${miss} ta savol</b> javobsiz qoldi. Tekshirgandan keyin to‘g‘ri javoblar ko‘rinadi.</p>
    <div class="row2"><button class="btn line" id="mNo">Qaytish</button><button class="btn" id="mYes">Tekshirish</button></div>`);$('#mNo').onclick=closeModal;$('#mYes').onclick=()=>{closeModal();mtEnd(true)};return}
  if(o.left.some(answered))workDays(S.uid,Date.now());   /* the second try may be on another day than the first */
  o.left.forEach(n=>{if(!answered(n)&&o.said[n])A[n]=o.said[n]});const sc=scoreAll(DOC,A),k=o.ns.filter(n=>sc.ok[n]).length,N=o.ns.length;
  o.end=1;OPEN=new Set(o.ns);RESULT={ok:sc.ok};ui.mode='checked';ui.chkAt=Date.now();ls.set(mtKey(),null);$('#timer').textContent='Bitta matn';$('#sub').textContent=pracBack()[1];
  savedBar(k>o.k?`Ikkinchi urinishda yana ${k-o.k} tasi to‘g‘ri bo‘ldi: ${k} / ${N}.`:show?`${N} tadan ${k} tasi to‘g‘ri${o.min?`, ${o.min} daqiqada`:''}.${mtSay()}`:`Natija: ${k} / ${N}.${mtSay()}`,'',false);mtNext();
  showPart(ui.part);goQ(o.left[0])}
/* the keys are shown: at every question that went wrong the proof, the reason and the trap; the proof is marked in the text */
function mtProof(){const pp=$('#pp');if(MTD)$$('#rbar .mt-pf').forEach(e=>{e.hidden=false});ui.two.left.forEach(n=>{const x=mtNote(n),a=x&&mtAt(n);if(!a)return;const E=(x.ev||[]).map(mtText);if(pp)E.forEach(t=>evMark(pp,t,n));
    a.insertAdjacentHTML('beforeend',`<div class="evbox" data-ev="${n}"><b>${n}-savol. Dalil (matndan)</b>${E.map(t=>`<q>${esc(t)}</q>`).join(' … ')}<b>Nega «${esc((DOC.answers[n]||['']).join(' / '))}»</b>${esc(mtText(x.why))}<b>Tuzoq</b>${esc(mtText(x.trap))}<br><button class="btn line" type="button" data-evgo="${n}">Matnda ko‘rsatish</button></div>`)});evGo()}
function mark(){
  $$('#pq input, #pq select').forEach(x=>x.disabled=true);evidence();
  GRP().forEach(g=>{const box=$(`#pq [data-grp="${g.q[0]}-${g.q[g.q.length-1]}"]`);if(!box||(PRAC&&!g.q.some(q=>OPEN.has(q)))||(g.q.some(oth)&&!g.q.some(q=>NTR.ns.includes(q))))return;
    box.querySelectorAll('input[type=checkbox]').forEach(c=>{const l=c.closest('label');if(!l)return;
      if(g.ans.includes(c.value))l.classList.add('key-opt');else if(c.checked)l.classList.add('bad-opt')})});
  for(let n=DOC.parts[ui.part].from;n<=DOC.parts[ui.part].to;n++){
    if(grpOf(n)||(PRAC&&!OPEN.has(n))||oth(n))continue;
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
function evidence(){if(ui.two||(ui.mode!=='review'&&ui.mode!=='checked'))return;const p=DOC.parts[ui.part],pp=$('#pp');
  for(let n=p.from;n<=p.to;n++){const e=evOf(n);if(!e||(PRAC&&!OPEN.has(n))||oth(n))continue;const el=elFor(n);if(!el||el.querySelector('.evbox'))continue;
    if(pp)e.ev.forEach(t=>evMark(pp,t,n));
    const fr=e.fresh&&e.fresh!==n&&!DEMO&&!PRAC?`<button class="btn line" type="button" data-evq="${e.fresh}">Shu ko‘nikmadagi boshqa savol: ${e.fresh}-savol</button>`:'';
    el.insertAdjacentHTML('beforeend',`<div class="evbox" data-ev="${n}"><b>Dalil (matndan)</b>${e.ev.map(t=>`<q>${esc(t)}</q>`).join(' … ')}<b>Nega «${esc((DOC.answers[n]||['']).join(' / '))}»</b>${esc(e.why)}<b>Chalg‘ituvchi javob</b>${esc(e.trap)}<br>${pp?`<button class="btn line" type="button" data-evgo="${n}">Matnda ko‘rsatish</button> `:''}${fr}</div>`)}
  evGo();
  $$('#pq [data-evq]').forEach(b=>b.onclick=()=>goQ(+b.dataset.evq,true));
  if(NATIJA&&NATIJA.yoz)$$('#pq .evbox[data-ev]').forEach(b=>b.onclick=()=>yozOn().then(m=>{const n=+b.dataset.ev,g=grpOf(n);if(b.isConnected)m.yozBir(b,()=>yozQ(n,A[g?g.q[0]:n]))}).catch(()=>{}))}   /* the line stands in the explanation pressed last; a set's answer stands under its first number */
function evGo(){const pp=$('#pp');$$('#pq [data-evgo]').forEach(b=>b.onclick=()=>{const m=pp&&pp.querySelector(`mark.ev[data-ev="${b.dataset.evgo}"]`);if(!m)return;
    const tb=$('#mtabs button[data-v="p"]');if(tb&&getComputedStyle($('#mtabs')).display!=='none')tb.click();m.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})})}
function evMark(root,txt,n){if(root.querySelector(`mark.ev[data-ev="${n}"]`)&&[...root.querySelectorAll(`mark.ev[data-ev="${n}"]`)].map(m=>m.textContent).join('').includes(txt))return;
  const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const nodes=[];let all='',t;while((t=tw.nextNode())){nodes.push([t,all.length]);all+=t.nodeValue}
  const i=all.indexOf(txt);if(i<0)return;const j=i+txt.length;
  for(const [nd,o] of nodes){const a=Math.max(i,o),b=Math.min(j,o+nd.nodeValue.length);if(a>=b)continue;
    const r=document.createRange();r.setStart(nd,a-o);r.setEnd(nd,b-o);const m=document.createElement('mark');m.className='ev';m.dataset.ev=n;try{r.surroundContents(m)}catch(e){}}}
/* redesign Task 18 (spec 8.3): leaving the test. Each time the page is hidden while the exam runs (another tab or app, the phone's home
   screen, the tab closed or reloaded) is one leave: counted in ui.lv, kept with the test in progress (lv in the run state, so it survives
   a reload) and sent with the result (the attempt's lv: outbox → ires → edu.ielts_results.leaves). Never a lock: the clock runs on. Not
   on the start screen, the result, the review, a redo or the demo. */
/* The exam keeps the screen awake where the browser can (Screen Wake Lock): a phone's own screen lock hides the page and would count as a
   leave. The browser lets go of it whenever the page is hidden; it is asked for again on the way back, and let go at submit. Not on the
   demo (no leaves are counted there); where the browser has no wake lock nothing changes. */
let WAKE=null,WAKING=false;
const wakeNeed=()=>ui.mode==='exam'||!!(ui.qs&&ui.mode==='redo');   /* the exam, or an open part of a Listening test («Bitta qism») */
function wakeOn(){if(!wakeNeed()||DEMO||WAKING||(WAKE&&!WAKE.released))return;const w=navigator.wakeLock;if(!w||typeof w.request!=='function')return;
  WAKING=true;let r;try{r=w.request('screen')}catch(e){WAKING=false;return}
  Promise.resolve(r).then(s=>{WAKING=false;if(!wakeNeed()){Promise.resolve().then(()=>s.release()).catch(()=>{});return}WAKE=s},()=>{WAKING=false})}
function wakeOff(){const s=WAKE;WAKE=null;if(s&&!s.released)Promise.resolve().then(()=>s.release()).catch(()=>{})}
document.addEventListener('visibilitychange',()=>{if(ui.qs&&ui.mode==='redo'){if(!document.hidden)wakeOn();return}   /* a part: the phone let the lock go; no leave is counted */
  if(ui.mode!=='exam'||!ui.start||DEMO||$('#exam').classList.contains('hide'))return;if(!document.hidden){wakeOn();return}ui.lv=(ui.lv||0)+1;saveState()});
/* 28.12.2026: the same test open in two tabs. The other one handed it in (or began it anew): the run on this device is gone, so this tab stops; else it would write its older answers back and the test would stand as
   half done again */
addEventListener('storage',e=>{if(ui.mode!=='exam'||DEMO||!S||e.key!==ST+stKey()||e.newValue)return;clearInterval(ui.tick);ui.mode='done';ui.held=0;wakeOff();if(audio)audio.pause();closeModal();
  screen(`${brandHTML()}<h1>${esc(DOC.title)}</h1><p class="muted">Bu test boshqa oynada topshirildi yoki boshidan boshlandi. Shu oynadagi javoblar yuborilmaydi.</p><a class="btn wide" href="./#/me">Bosh sahifa</a>`)});
addEventListener('beforeunload',e=>{if((ui.mode==='exam'&&ui.start&&!DEMO)||RST==='nostore'){saveState();e.preventDefault();e.returnValue=''}});
addEventListener('hashchange',()=>location.reload());
boot();
