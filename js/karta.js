/* ---------- karta: the one-card player (IELTS - WORK - JS, 23.12.2026, «5 savol · 4 daqiqa») ----------
   One question on one screen, five in a round: «5 savol» (t 'tfng': a short text, a statement, three buttons; the daily question also 'gap': a sentence with ____,
   'choice': a question, 'pair': what the word `word` means here, each with two answers in the order of the file), «Parafraz» (t 'juft': a phrase,
   three answers) and «Bir xilmi, teskarimi?» (t 'teng'). The same file for the guest, the friend's link, the room «Dars» and, later, the test
   page and Tahlil olami: no globals, no imports, loaded at the first tap, never inside app.js. The page gives it the cards, the marking
   (norm of shared/score.js), the look's two calls (fx/yoriq.js: muz, yoriq) and what happens at the end; it saves nothing itself.
   A first miss lights up the words that matter and gives a second try: the same look for TRUE, FALSE and NOT GIVEN, or it would give the
   answer away. The crack runs only where a sentence proves the answer. Markup and names: notes/2026-12-23-karta-contract.md. */

/* ---- the rules, without a page (server/test/unit/karta_test.mjs) ---- */
const DAYS=[1,3,7,14],OPP='teskari',SAME='bir',TEXT=c=>/^(tfng|gap|choice|pair)$/.test(c.t);
/* is this answer right: tfng as scoreAll in shared/score.js marks it, a pair by its id */
export function kartaMark(c,v,norm){const k=c.k||[];if(v==null)return false;if(c.t==='juft'||c.t==='teng')return k.includes(v);const a=norm(v);return a!==''&&k.some(x=>norm(x)===a)}
/* the next day of a card (x = {l step, d day, c day of the last check}, null = new): found at once = it does not come back; missed = tomorrow;
   then 3, 7, 14 days, as the mistakes of the tests do (score.js revStep) */
export function kartaStep(x,ok,day){const N=DAYS.length;if(!ok)return {l:0,d:day+DAYS[0],c:day};if(!x||x.l>=N)return {l:N,d:0,c:day};if(day<x.d)return {l:x.l,d:x.d,c:day};
  const l=x.l+1;return {l,d:l<N?day+DAYS[l]:0,c:day}}
/* the trap that caught most often in a round (res: 'ok' | 'no' for each card); '' = none */
export function kartaTrap(cards,res){const n={},L=[];cards.forEach((c,i)=>{const t=c.trapName;if(res[i]!=='no'||!t)return;if(!n[t]){n[t]=0;L.push(t)}n[t]++});return L.sort((a,b)=>n[b]-n[a])[0]||''}
/* a text cut into pieces {s, pf: in the proof, h: lights up at the second try, w: the word's meaning, q: the asked word}. A word with help is marked once, where it
   stands first; the hint never cuts such a word in two */
export function kartaText(p,c){
  const W=[],rg=r=>Array.isArray(r)&&r[1]>r[0]?[Math.max(0,r[0]),Math.min(p.length,r[1])]:null,pf=rg(c.proof),h=rg(c.hint),q=rg(c.word);
  (c.help||[]).forEach(([w,uz])=>{const m=new RegExp('(^|[^A-Za-z])('+String(w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')(?![A-Za-z])','i').exec(p);if(!m)return;const a=m.index+m[1].length,b=a+m[2].length;
    if(!W.some(x=>a<x[1]&&b>x[0]))W.push([a,b,uz])});
  if(h)W.forEach(x=>{if(h[0]>x[0]&&h[0]<x[1])h[0]=x[0];if(h[1]>x[0]&&h[1]<x[1])h[1]=x[1]});
  const C=[...new Set([0,p.length].concat(...[pf,h,q].filter(Boolean),...W.map(x=>[x[0],x[1]])))].sort((a,b)=>a-b),inn=(r,a)=>!!r&&a>=r[0]&&a<r[1];
  return C.slice(0,-1).map((a,i)=>({s:p.slice(a,C[i+1]),pf:inn(pf,a),h:inn(h,a),w:(W.find(x=>inn(x,a))||[])[2]||'',q:inn(q,a)}))}

const textOf=id=>String(id).replace(/-[^-]*$/,''),mix=(L,r)=>{const a=L.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
/* what comes first: due today, then new ones (easy first), then the ones seen longest ago; equal ones in random order */
const order=(L,o,r)=>{const D=new Set(o.due||[]),S=o.seen||{},key=c=>D.has(c.id)?-1:S[c.id]==null?+c.lvl||1:1e6+ +S[c.id];return mix(L,r).map(c=>[key(c),c]).sort((a,b)=>a[0]-b[0]).map(x=>x[1])};
const cap=(a,n)=>a==='NOT GIVEN'?Math.min(2,Math.ceil(n/2)):Math.ceil(n/2);
/* five questions: one a text, all three answers, none more than three times; the easy ones first; NOT GIVEN, where nothing cracks, comes third at
   the earliest and never more than twice; never the same answer three times running */
function savol(L,n,o,r){const all=Math.min(n,new Set(L.map(c=>String(c.k[0]))).size),F=certain('savol',L,o.due,n);let best=[],top=-1;
  for(let go=0;go<60&&top<all;go++){const Q=F.concat(order(L,o,r).filter(c=>!F.includes(c))),R=[],T=new Set(),A={};
    for(const strict of [2,1,0])for(const c of Q){if(R.length>=n)break;const t=textOf(c.id),a=String(c.k[0]);if(R.includes(c)||(strict&&T.has(t))||(strict>1&&(A[a]||0)>=cap(a,n)))continue;R.push(c);T.add(t);A[a]=(A[a]||0)+1}
    const k=Object.keys(A).length;if(k>top){top=k;best=R}}
  const fair=Q=>!Q.slice(0,2).some(c=>c.k[0]==='NOT GIVEN')&&Q.every((c,i)=>i<2||c.k[0]!==Q[i-1].k[0]||c.k[0]!==Q[i-2].k[0]);
  for(let go=0;go<120;go++){const m=mix(best,r),Q=go<60?m.sort((a,b)=>(+a.lvl||1)-(+b.lvl||1)):m;if(fair(Q))return Q}return best}
/* 25.12.2026: of the cards that are due (their ids), the ones a round surely takes: in the order given, each that keeps the round's own rules with those before it (a text, an answer too often, a common
   word). kartaPick begins with exactly these, so what the home says (app/dars.js krtCount) is what comes */
function certain(kind,L,due,n){const R=[],T=new Set(),A={},U=new Set();
  for(const id of due||[]){const c=L.find(x=>x.id===id);if(!c||R.length>=n||R.includes(c))continue;
    if(kind==='savol'){const t=textOf(id),a=String(c.k[0]);if(T.has(t)||(A[a]||0)>=cap(a,n))continue;T.add(t);A[a]=(A[a]||0)+1}
    else{if(!fits(c,R,U)||(kind==='teng'&&R.filter(p=>!p.opp===!c.opp).length>=(c.opp?3:n-2)))continue;stems(c).forEach(w=>U.add(w))}
    R.push(c)}
  return R}
/* pairs that share a word (in a phrase or in the meaning) can both fit, so they never meet in one round (the rule of IELTS materials' pick.js); no = the pairs of one meaning
   without a common word (savol/apart.txt, app/dars.js wordsIn): a second answer would fit there too */
const stems=p=>new Set(((p.a+' '+p.b+' '+p.uz+' '+(p.uza||'')).toLowerCase().replace(/[\u2018\u2019'\u02bb\u02bc]/g,'').match(/[a-z]{4,}/g)||[]).map(x=>x.slice(0,5)));
const fits=(p,R,U)=>!R.some(x=>x.b.toLowerCase()===p.b.toLowerCase()||textOf(x.id)===textOf(p.id)||(p.no||[]).includes(x.id))&&![...stems(p)].some(w=>U.has(w));
export const kartaMeet=(p,q)=>fits(p,[q],stems(q));
function juftlar(L,n,o,r,R=[],U=new Set()){for(const p of order(L,o,r)){if(R.length>=n)break;if(fits(p,R,U)){R.push(p);stems(p).forEach(w=>U.add(w))}}return R}
const juftCard=(R,r)=>R.map(p=>({id:p.id,t:'juft',a:p.a,b:p.b,uz:p.uz,lvl:p.lvl,k:[p.id],...(p.near?{near:true}:{}),opts:mix([p,...mix(R.filter(q=>q!==p),r).slice(0,2)],r).map(q=>({v:q.id,b:q.b,uz:q.uz}))})),
  tengCard=R=>R.map(p=>({id:p.id,t:'teng',a:p.a,b:p.b,uz:p.uz,uza:p.uza||'',lvl:p.lvl,k:[p.opp?OPP:SAME],opts:[{v:SAME},{v:OPP}]}));
/* one round: kind 'savol' | 'juft' | 'teng'; allow(card) = may this student see it; seen = {id: when}; due = [ids that come back today];
   ids = these cards in this order (a round opened again, a friend's link; an id that is not known any more is left out) → cards;
   back = only: which of the due ones such a round takes for sure → ids */
export function kartaPick(bank,o){const r=o.rnd||Math.random,n=o.n||5,ok=o.allow||(()=>true),P=(bank.pairs||[]).filter(ok),C=(bank.cards||[]).filter(c=>(o.ids?TEXT(c):c.t==='tfng')&&ok(c)),
    by=L=>o.ids.map(id=>L.find(c=>c.id===id)).filter(Boolean);
  const L=o.kind==='savol'||!/^(juft|teng)$/.test(o.kind)?C:o.kind==='juft'?P.filter(p=>!p.opp):P.filter(p=>!p.near),F=o.ids?[]:certain(L===C?'savol':o.kind,L,o.due,n),U=new Set(L===C?[]:F.flatMap(p=>[...stems(p)]));if(o.back)return F.map(c=>c.id);
  if(o.kind==='juft'){const R=o.ids?by(P):juftlar(L,n,o,r,F,U);return R.length<3||(o.ids&&R.some((p,i)=>R.slice(0,i).some(q=>!kartaMeet(p,q))))?[]:juftCard(R,r)}   /* a saved round with two such pairs in it: not opened, a new one comes */
  if(o.kind==='teng'){if(o.ids)return tengCard(by(P));const k=Math.max(0,2+Math.floor(r()*2)-F.filter(p=>p.opp).length),R=juftlar(P.filter(p=>p.opp),Math.min(n,F.length+k),o,r,F,U);juftlar(L.filter(p=>!p.opp),n,o,r,R,U);
    return R.length<2||!R.some(p=>!p.opp)||!R.some(p=>p.opp)?[]:tengCard(mix(R,r))}
  return o.ids?by(C):savol(C,n,o,r)}

/* the small line under a card until an answer comes: o.key on the first one (what TRUE, FALSE and NOT GIVEN mean), o.hint (what the underlined words do) on the first of the two that has room for it; n: how many
   cards came before it on this page, words: this card has such words, said: said already, or a word was pressed → [text, is it the key] or null */
export const kartaHint=(o,c,n,words,said)=>!n&&o.key&&c.t==='tfng'?[o.key,true]:o.hint&&n<2&&words&&!said?[o.hint,false]:null;

/* ---- the player ---- */
export const KARTA_TEXT={again:lit=>['Hali emas.',lit?'Yoritilgan joyni qayta o‘qing.':'Matnni diqqat bilan qayta o‘qing.'],was:(v,lit)=>[`Testda: ${v.replace(' ','\u00A0')}.`,lit?'Yoritilgan joyni qayta o‘qing.':'Matnni diqqat bilan qayta o‘qing.'],ok:'Topdingiz.',safe:(t,once)=>`Bu savolda “${t}” tuzog‘i bor edi.${once?' Siz unga tushmadingiz.':''}`,miss:k=>k?`Tuzoq edi. To‘g‘risi:\u00A0${k.replace(' ','\u00A0')}.`:'Tuzoq edi.',next:'Keyingi savol',last:'Natijani ko‘rish',close:'Yopish',
  pcs:(i,n)=>`${i}-savol, jami ${n} ta`,ans:'Javoblar',same:'Bir xil',opp:'Teskari',no:uz=>['Yo‘q.',`Bu “${uz}” degani.`],right:b=>`To‘g‘risi: ${b}.`,mine:(b,uz)=>`“${b}” — “${uz}” degani.`,
  both:uz=>`Ikkalasi ham “${uz}” degani.`,near:(a,b,uz)=>`${a} ≈ ${b}: ma’nosi yaqin, “${uz}”.`,nearS:uz=>`≈ Ma’nosi yaqin: “${uz}”.`,here:'Mana to‘g‘risi.',mineS:uz=>`Siz tanlagani: “${uz}”.`,bothOf:(a,b,uz)=>`“${a}” ham, “${b}” ham “${uz}” degani.`,two:(uza,uz)=>`Biri “${uza}”, ikkinchisi “${uz}” degani.`,isOpp:'Yo‘q. Ular teskari.',isSame:'Yo‘q. Ular bir xil.'};
/* what is said after a pair (c), right or missed (x: the answer that was pressed). 28.12.2026: a pair that is only near is written with ≈, never as the same; the opposites of the locked bank have the
   meaning of their second side only (no uza). Its phrases can be long (both sides together up to 116 letters; the open ones 42): those stand on the screen already, so they are not said again */
export const kartaWhy=(c,ok,x)=>{const T=KARTA_TEXT,far=x&&x.b&&x.b.length>22,long=c.a.length+c.b.length>42;return c.t==='juft'?[ok?T.ok:c.b.length>22?T.here:T.right(c.b),ok?'':far?T.mineS(x.uz):T.mine(x.b,x.uz),c.near?(long?T.nearS(c.uz):T.near(c.a,c.b,c.uz)):ok||long?T.both(c.uz):T.bothOf(c.a,c.b,c.uz)]:
  c.k[0]===OPP?[ok?T.ok:T.isOpp,c.uza?T.two(c.uza,c.uz):T.mine(c.b,c.uz)]:[ok?T.ok:T.isSame,T.both(c.uz)]};
/* five pieces of ice, one a question; a finished one is cracked */
const ICE=['M4 8 10 1.5 20 3.5 23.5 12 18.5 22 7.5 22.5 1.5 15.5Z','M6 3 16 1.5 23 8 21.5 17.5 13.5 23.5 4 20 1.5 10.5Z','M3 5.5 12.5 1.5 22 5 23.5 15 16.5 22.5 5.5 21.5 1.5 13Z','M5 4.5 14.5 1.5 22.5 7 22 18 12 23.5 2.5 19 2 9Z','M7 2 18.5 2.5 23.5 11.5 19.5 21.5 9 23.5 1.5 17 2.5 7.5Z'],
  CK=['M12.4 2 10.5 9 14 12.5 11 17.5 12.6 22.6','M2 10.6 8.6 12.4 12 9.4 16.6 13.4 22.4 12.4','M14 2 11.4 8 14.6 12 10.4 16 11.6 22','M4 6.5 9.6 9.4 12.4 14.4 17 15.6 21 20','M20.4 5 15 9.6 13.6 14 8.6 16.4 5.4 21'];
const pcs=(D,res,now,n,big,label)=>{const o=D.createElement('ol');o.className='kp-pcs'+(big?' kp-big':'');o.setAttribute('aria-label',label);
  for(let i=0;i<n;i++){const li=D.createElement('li');li.dataset.s=res[i]||(i===now?'now':'');li.innerHTML=`<svg viewBox="0 0 25 25" aria-hidden="true"><path d="${ICE[i%5]}"/><path class="kp-ck" d="${CK[i%5]}"/></svg>`;o.append(li)}return o};

/* el: an empty box of the page. o = {cards, paras, norm, at (how many are done), res (their results), who: 'guest' | 'friend' | 'user', line (above the card: a text or i => text),
   fx: {muz, yoriq} or null, calm, night, text, onAnswer(card, ok, tries, res), end(res) → {h, p: [], main: [label, fn], more: [[label, fn], …]},
   under(card, answer): an element of the page that stands under the explanation (the first answer, when the second one was right), or nothing,
   tail: [[label, fn], …] (after the last card in place of the end), onClose, sound(name): a small sound that answers a press (tap, wrong, crack, right, page, win),
   speaker(button): makes this empty button the small speaker (shown while the question is asked)} → {destroy()} */
export function kartaRun(el,o){
  const D=el.ownerDocument,V=D.defaultView,T=Object.assign({},KARTA_TEXT,o.text||{}),cards=o.cards,n=cards.length,res=(o.res||[]).slice(0,o.at||0),fx=o.fx||{},calm=()=>!!(typeof o.calm==='function'?o.calm():o.calm);
  const E=(tag,cls,txt)=>{const e=D.createElement(tag);if(cls)e.className=cls;if(tag==='button')e.type='button';if(txt!=null)e.textContent=txt;return e},night=!!o.night,now=()=>V.performance.now();
  let i=o.at||0,root=null,slab=null,st='',t0=0,crack=null,tm=0,ro=null,tip=null,tries=0,cut=[0,0],said=false;
  const snd=x=>{if(o.sound)try{o.sound(x)}catch(e){}},mode=c=>TEXT(c)?'savol':c.t,set=s=>{st=s;root.dataset.st=s};
  const shell=()=>{V.clearTimeout(tm);if(ro)ro.disconnect();crack=tip=null;const s=E('section','kp');s.dataset.who=o.who||'user';if(night)s.dataset.night='1';s.tabIndex=-1;el.replaceChildren(s);root=s};
  const top=()=>{const t=E('div','kp-top'),x=E('button','kp-x');x.setAttribute('aria-label',T.close);x.onclick=()=>{if(o.onClose)o.onClose()};if(o.onClose)t.append(x);const s=E('div','kp-say');s.setAttribute('role','status');t.append(s);if(o.speaker){const b=E('button','kp-snd');t.append(b);o.speaker(b)}if(n>1)t.append(pcs(D,res,i,n,false,T.pcs(Math.min(i+1,n),n)));return t};

  function draw(){const c=cards[i];shell();tries=0;root.dataset.mode=mode(c);if(TEXT(c)&&!c.proof)root.dataset.ng='';
    root.append(top());const line=typeof o.line==='function'?o.line(i):o.line;if(line){root.dataset.line='';root.querySelector('.kp-say').append(...(o.brand?[E('span','kp-brand',o.brand)]:[]),E('p','kp-line',line))}
    slab=E('div','kp-slab');const f=E('div','kp-face');slab.append(E('i','kp-side'),f);f.append(E('canvas','kp-cv'));
    if(TEXT(c)){const box=E('div','kp-txt'),p=E('p');box.lang='en';let pf=null;
      kartaText(o.paras[c.p],c).forEach(x=>{const cls=[x.h?'kp-h':'',x.w?'kp-w':'',x.q?'kp-ask':''].filter(Boolean).join(' '),e=cls?E('span',cls,x.s):D.createTextNode(x.s);
        if(x.w){e.setAttribute('role','button');e.tabIndex=0;e.setAttribute('aria-expanded','false');e.dataset.uz=x.w}
        if(x.pf){if(!pf){pf=E('span','kp-pf');p.append(pf)}pf.append(e)}else p.append(e)});
      box.append(p);const q=E('p','kp-q'),[g0,g1]=c.t==='gap'?c.text.split(/_{3,}/):[c.text];q.append(g0);if(g1!=null)q.append(E('span','kp-gap','\u00A0'),g1);q.lang='en';q.id='kpQ';f.append(box,E('i','kp-gr'),q)}
    else{const a=E('p','kp-fr',c.a);a.lang='en';a.id='kpQ';f.append(a);if(c.t==='teng'){const b=E('p','kp-fr',c.b);b.lang='en';f.append(E('i','kp-and'),b)}}
    const A=E('div','kp-ans'+(c.t==='juft'?' kp-col':''));A.dataset.n=c.opts.length;if(TEXT(c)&&c.opts.some(x=>x.length>16))A.dataset.long='';A.setAttribute('role','group');A.setAttribute('aria-label',T.ans);A.setAttribute('aria-describedby','kpQ');
    c.opts.forEach(x=>{const v=typeof x==='string'?x:x.v,b=E('button','',typeof x==='string'?x:c.t==='teng'?(v===OPP?T.opp:T.same):x.b);b.dataset.v=v;if(c.t!=='teng')b.lang='en';b.onclick=e=>answer(v,b,e);A.append(b)});
    if(c.t==='juft')root.append(slab,A);else{f.append(A);root.append(slab)}
    const dk=E('div','kp-dock'),fb=E('div','kp-fb'),nx=E('button','kp-next');fb.setAttribute('role','status');nx.hidden=true;nx.onclick=next;dk.append(fb,nx);root.append(dk);
    const hi=kartaHint(o,c,i-(o.at||0),!!slab.querySelector('.kp-w'),said);if(hi){fb.append(E('p','kp-hint'+(hi[1]?' kp-key':''),hi[0]));if(!hi[1])said=true}
    set('ask');t0=now();
    root.addEventListener('click',e=>{const w=e.target.closest('.kp-w');if(w)help(w);else shut();if(crack&&!crack.done&&crack.ev!==e)crack.end()});   /* not the very press that started it */
    root.addEventListener('keydown',e=>{const w=e.target.closest&&e.target.closest('.kp-w');if(w&&(e.key==='Enter'||e.key===' ')){e.preventDefault();help(w)}else if(e.key==='Escape')shut()});
    ice();if(D.fonts&&D.fonts.status!=='loaded')D.fonts.ready.then(()=>{if(slab&&slab.isConnected)ice()});
    if(V.ResizeObserver){ro=new V.ResizeObserver(()=>{const x=f.offsetWidth,y=f.offsetHeight;if(!x||(Math.abs(x-cut[0])<1&&Math.abs(y-cut[1])<1))return;shut();if(crack&&!crack.done)crack.end();ice();if(crack)crack.again()});ro.observe(f)}
    if(c.was){const b=[...root.querySelectorAll('.kp-ans button')].find(x=>kartaMark({t:c.t,k:[c.was]},x.dataset.v,o.norm));if(b){b.classList.add('no');b.setAttribute('aria-disabled','true');tries=1;set('again');say(...T.was(c.was,!!c.hint))}}
    if(i>(o.at||0)||o.focus)root.focus({preventScroll:true})}
  /* the ice is cut for one size (cut): again when that changes, also when the page was drawn before its frame had a size (an app's window) */
  const ice=()=>{if(fx.muz)try{fx.muz(slab,{seed:cards[i].id,night})}catch(e){}const f=slab.querySelector('.kp-face');cut=[f.offsetWidth,f.offsetHeight]};

  /* the meaning of a word: one at a time, inside the slab; the next tap closes it */
  function help(w){const was=tip&&tip.w===w,h=root.querySelector('.kp-hint:not(.kp-key)');said=true;shut();if(h)h.remove();if(was)return;snd('tap');const f=slab.querySelector('.kp-face'),t=E('span','kp-tip',w.dataset.uz),R=f.getBoundingClientRect(),q=w.getClientRects()[0]||w.getBoundingClientRect();
    t.setAttribute('role','status');f.append(t);const W=t.offsetWidth,Hh=t.offsetHeight,x=Math.max(10,Math.min(q.left-R.left+q.width/2-W/2,R.width-W-10)),under=q.bottom-R.top+7,y=under+Hh<R.height-8?under:q.top-R.top-Hh-7;
    t.style.left=Math.round(x)+'px';t.style.top=Math.round(y)+'px';w.setAttribute('aria-expanded','true');tip={w,t}}
  function shut(){if(!tip)return;tip.t.remove();tip.w.setAttribute('aria-expanded','false');tip=null}

  /* a tap in the first moment of a card belongs to the button that stood there before */
  function answer(v,b,e){const c=cards[i];if((st!=='ask'&&st!=='again')||now()-t0<300||b.getAttribute('aria-disabled')==='true')return;shut();tries++;
    if(kartaMark(c,v,o.norm))return finish(true,v,e);
    b.classList.add('no');b.setAttribute('aria-disabled','true');
    if(st==='ask'&&c.opts.length>2){set('again');t0=now();snd('wrong');const x=c.opts.find(q=>q&&q.v===v);say(...(c.t==='juft'?T.no(x.uz):T.again(!!c.hint)));return}
    finish(false,v,e)}
  function say(h,...ps){delete root.dataset.line;root.querySelector('.kp-say').replaceChildren(E('h3','',h));root.querySelector('.kp-fb').replaceChildren(...ps.filter(Boolean).map(x=>typeof x==='string'?E('p','kp-why',x):x))}
  function finish(ok,v,ev){const c=cards[i],B=[...root.querySelectorAll('.kp-ans button')],right=B.find(x=>kartaMark(c,x.dataset.v,o.norm)),pf=slab.querySelector('.kp-pf');
    B.forEach(x=>{x.setAttribute('aria-disabled','true');if(x===right)x.classList.add('ok');else if(!x.classList.contains('no'))x.classList.add('off')});
    res[i]=ok?'ok':'no';set(ok?'right':'miss');const li=root.querySelectorAll('.kp-pcs li')[i];if(li)li.dataset.s=res[i];
    if(o.onAnswer)o.onAnswer(c,ok,tries,res.slice());
    let late=false;const told=()=>{if(told.y)return;told.y=1;V.clearTimeout(tm);tell(c,ok,v);t0=now();if(late)snd('right')};   /* the ice cracks, then the words come: two sounds of one press */
    if(fx.yoriq&&right){const make=()=>{try{return fx.yoriq(slab,{from:right,proof:pf,mode:mode(c),opp:c.k[0]===OPP,ok,seed:c.id,night})}catch(e){return null}};let y=make();
      if(y){crack={ev,done:false,end(){if(this.done)return;this.done=true;y.finish();told()},again(){y=make();if(y)y.finish()}};
        if(calm()){snd(ok?'right':'wrong');return crack.end()}late=ok;snd(ok?'crack':'wrong');y.run();const k=crack;tm=V.setTimeout(told,y.say||700);V.setTimeout(()=>{k.done=true},y.ms||900);return}}
    snd(ok?'right':'wrong');told()}
  function tell(c,ok,v){const nx=root.querySelector('.kp-next'),L=[];
    if(TEXT(c)){L.push(ok?T.ok:T.miss(right(c).length>12?'':right(c)),c.why);const gp=slab.querySelector('.kp-gap');if(gp){gp.textContent=right(c);gp.classList.add('on')};if(!ok&&c.trapName){const t=E('p','kp-trap');t.append(E('b','',c.trapName),' '+(c.trapLine||''));L.push(t)}else if(c.trapName)L.push(E('p','kp-safe',T.safe(c.trapName,tries===1)))}
    else L.push(...kartaWhy(c,ok,c.opts.find(q=>q.v===v)));
    say(...L);if(o.under){const w=ok&&root.querySelector('.kp-ans .no'),u=o.under(c,w?w.dataset.v:v);if(u)root.querySelector('.kp-fb').append(u)}
    if(i===n-1&&o.tail){nx.remove();o.tail.forEach(([t,f],k)=>{const b=E('button',k?'kp-2':'kp-next',t);b.onclick=f;root.querySelector('.kp-dock').append(b)})}
    else{nx.textContent=i<n-1?T.next:T.last;nx.hidden=false}
    const b=root.querySelector('.kp-next');if(b){b.focus({preventScroll:true});const q=b.getBoundingClientRect();if(q.bottom>V.innerHeight)b.scrollIntoView({block:'end',behavior:calm()?'auto':'smooth'})}}
  const right=c=>c.k[0];
  function next(){if(now()-t0<300)return;i++;if(i<n){snd('page');draw()}else end(true)}
  function end(pressed){if(pressed)snd(res.every(x=>x==='ok')?'win':'page');shell();root.dataset.st='end';const r=o.end(res.slice()),box=E('div','kp-end');box.append(pcs(D,res,-1,n,true,r.h),...(r.trap?[E('p','kp-sum',r.h+' '+r.lead),E('h2','kp-tz',r.trap)]:[E('h2','',r.h)]),...(r.p||[]).filter(Boolean).map(x=>E('p','',x)));
    const m=E('button','kp-next',r.main[0]);m.onclick=r.main[1];box.append(m);const lk=(r.more||[]).length>2?E('div','kp-lk'):null;(r.more||[]).forEach(([t,f],k)=>{const b=E('button',k?'kp-3':'kp-2',t);b.onclick=f;(k&&lk||box).append(b)});if(lk)box.append(lk);root.append(box);if(fx.besh)try{fx.besh(box.querySelector('.kp-pcs'),res,{night})}catch(e){}root.focus({preventScroll:true});root.dispatchEvent(new V.CustomEvent('karta-end',{bubbles:true}))}

  if(i<n)draw();else end();
  return {destroy(){V.clearTimeout(tm);if(ro)ro.disconnect();el.replaceChildren()}}}
