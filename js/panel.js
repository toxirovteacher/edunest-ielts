/* ===== Ustoz paneli 3 (IELTS - TEACHER PANEL, 26.12.2026; design 1, the teacher's "Build this one"). A plain script (not a module), loaded
   with css/panel.css only at #/teacher by app/teacher.js, which then calls self.PANEL(uid, sub). Everything else stays inside this function.
   The page is read from the address:
     #/teacher            Bugun: who needs the teacher, one ice card at a time
     #/teacher/list       O‘quvchilar      #/teacher/u/<uid>  one student
     #/teacher/kun        Kun savoli (tgbot's IELTS row; nothing is connected or switched on by itself)
     #/teacher/set        Sozlamalar (the old #/teacher/ai and #/teacher/lenta open their part of it)
   From the site: $ esc ss ls ui show cget cpost CLOUD_URL TESTS TN QN GOALS PNM pszOf skOf partNo tday dnum agoUz overall docOf wrongOf scoreAll isCut.
   Server: tauth, ilist, idet, iail, isetai, ifcfg, isetfeed (api-ielts) and kun… (tgbot), all as they are.
   The password stays in this tab (sessionStorage 'tk'). The list, answers and the IELTS key stay in memory. Tokens and keys that are typed are
   sent once and cleared. «Ko‘rdim» and «message opened» are kept in this browser only: localStorage edunest_ielts:panel:seen = {uid: [what, when, 1 = message]}.
   Body class upn-on: on while the panel is open, off at any other address. ===== */
(()=>{
const KUN_API=CLOUD_URL.replace(/[^/]+$/,'tgbot'),IBOT_API=CLOUD_URL.replace(/[^/]+$/,'ieltsbot');   /* ieltsbot (28.12.2026): the teacher's answer helper in Telegram, a function of its own */
const DAY=864e5,MAXD=7,NEWD=3,SKL=[['L','Listening'],['R','Reading'],['W','Writing'],['S','Speaking']];
const AIN={s1:'Speaking Part 1',s2:'Speaking Part 2',s3:'Speaking Part 3',w1:'Writing Task 1',w2:'Writing Task 2',sfull:'To‘liq Speaking mock'};
const N={U:null,A:null,at:0,mail:null,f:'all',q:'',n:40,det:{},kun:null,kerr:'',kl:{open:false,link:'',found:null,err:''},fb:undefined,ib:undefined,il:'',lim:null,all:false,open:''};
let busy=false,token=0;
const LENTA=false;   /* build.py's switch LENTA (28.12.2026): false = the row «Lenta boti» rests and nothing asks for the bot; the old address #/teacher/lenta opens Sozlamalar */

/* ---------- small things ---------- */
const all=q=>[...document.querySelectorAll(q)],b1=n=>(+n).toFixed(1),pad=n=>String(n).padStart(2,'0'),V=()=>$('#view');
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||!['off',null].includes(document.documentElement.getAttribute('data-lite'));
const date=t=>{if(!t)return '—';const d=new Date(+t+5*36e5);return pad(d.getUTCDate())+'.'+pad(d.getUTCMonth()+1)+'.'+d.getUTCFullYear()};
const when=t=>{if(!t)return '—';const d=new Date(+t+5*36e5);return date(t)+' '+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())};
const goalOf=u=>{const g=u.goal==null||u.goal===''?NaN:+u.goal;return GOALS.includes(g)?g:null};
const first=u=>String(u.name||'').trim().split(/\s+/)[0]||'O‘quvchi';
const phone=p=>{const d=String(p||'').replace(/\D/g,'');return d.length===12?`+${d.slice(0,3)} ${d.slice(3,5)} ${d.slice(5,8)} ${d.slice(8,10)} ${d.slice(10)}`:String(p||'')};
const sk1=id=>skOf(id)==='reading'?'R':'L';
const tn=id=>TN(id).replace(' · ',' ');
const uh=u=>'#/teacher/u/'+encodeURIComponent(u.uid);
const page=()=>{const h=location.hash.replace(/^#\/?/,'').split('/'),p=h[1]||'';if(p==='u'){let id=h[2]||'';try{id=decodeURIComponent(id)}catch(e){}return ['u',id]}
  return p==='ai'||p==='lenta'?['set',p]:[['list','kun','set'].includes(p)?p:'bugun','']};
let sayT;const say=t=>{const e=$('#upSay');if(!e)return;e.textContent=t;e.hidden=false;clearTimeout(sayT);sayT=setTimeout(()=>{e.hidden=true},3600)};
const wrongKey=j=>!!j&&j.error==='wrong teacher key';
function signOut(){ss.set('tk',null);Object.assign(N,{U:null,A:null,at:0,det:{},kun:null,kerr:'',fb:undefined,ib:undefined,il:'',lim:null,q:'',f:'all',kl:{open:false,link:'',found:null,err:''}})}
const NET='Yuklab bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.';

const here=()=>/^#\/?teacher(\/|$)/.test(location.hash);
addEventListener('hashchange',()=>{if(!here())document.body.classList.remove('upn-on')});

/* ---------- what is known about one student ---------- */
const resOf=u=>u._r||(u._r=(u.results||[]).filter(r=>r&&r.test).slice().sort((a,b)=>b.at-a.at));
const aiOf=u=>N.A&&N.A.checks?N.A.checks.filter(c=>c.uid===u.uid):[];                                  /* newest first; the server keeps the newest 300 */
const last=(u,k)=>k==='L'||k==='R'?resOf(u).find(r=>sk1(r.test)===k):aiOf(u).find(c=>String(c.kind)[0]===k.toLowerCase());
const before=(u,r)=>resOf(u).find(x=>x.at<r.at&&sk1(x.test)===sk1(r.test));
const pct=b=>Math.max(4,Math.min(100,(b-3)/6*100));
function weak(R){                                                                                       /* right answers per part over these results, the weakest first */
  const T={};R.forEach(r=>{const z=pszOf(r.test)||[],k=skOf(r.test);(r.parts||[]).forEach((n,i)=>{if(!z[i])return;const o=T[k+i]||(T[k+i]={k,i,n:0,of:0});o.n+=+n||0;o.of+=z[i]})});
  return Object.values(T).map(o=>Object.assign(o,{p:o.n/o.of*100,name:`${o.k==='listening'?'Listening':'Reading'} ${PNM[o.k]} ${o.i+1}`})).sort((a,b)=>a.p-b.p)}
const bd=b=>`<span class="up-bd">${b1(b)}</span>`;
const goalLine=g=>g?`<div class="up-goal" style="bottom:${pct(g)}%"><em>Maqsad ${b1(g)}</em></div>`:'';
function cols(u){const g=goalOf(u),L=SKL.map(([k,n])=>[n,last(u,k)]);
  return `<div class="up-cols" role="img" aria-label="${L.map(([n,x])=>`${n}: ${x?b1(x.band):'hali yo‘q'}`).join(', ')}${g?`. Maqsad: ${b1(g)}`:''}">
  ${L.map(([n,x])=>`<div class="up-col${x?'':' no'}"><i${x?` style="height:${pct(x.band)}%"`:''}></i><b>${x?b1(x.band):'hali yo‘q'}</b><span>${n}</span></div>`).join('')}${goalLine(g)}</div>`}
const mini=u=>{const g=goalOf(u);return `<span class="up-mini" aria-hidden="true">${SKL.map(([k])=>{const x=last(u,k);return x?`<i style="height:${pct(x.band)}%"></i>`:'<i class="no"></i>'}).join('')}${g?`<u style="bottom:${pct(g)}%"></u>`:''}</span>`};
function resRow(u,r,who){const p=before(u,r),up=p&&+r.band>+p.band,L=resOf(u).filter(x=>x.test===r.test),i=L.length-L.indexOf(r);
  return `<span><b class="t">${esc(who?u.name:tn(r.test))}</b><small>${who?esc(tn(r.test))+', ':''}${+r.raw||0}/${QN(r.test)}, ${agoUz(+r.at)}${!who&&r.mins?`, ${+r.mins} daqiqa`:''}${i>1?`, ${i}-urinish`:''}${up?`<br><span class="up-up">oldingisi ${b1(p.band)} edi, o‘sdi</span>`:''}</small></span>${bd(r.band)}`}

/* ---------- who needs the teacher today ---------- */
const SEEN='panel:seen',seenAll=()=>{try{const o=JSON.parse(ls.get(SEEN)||'{}');return o&&typeof o==='object'&&!Array.isArray(o)?o:{}}catch(e){return {}}};
const seenSet=o=>ls.set(SEEN,JSON.stringify(o));
/* the small step the messages ask for: the site's five questions (savol/), each with one trap; no sign-in needed */
const FIVE=new URL('savol/',document.baseURI).href,TRAP='Har savolda bitta tuzoq bor. Qaysi biri ushlab qolsa, menga yozib yuboring, birga ko‘ramiz.';
function cards(){
  const now=Date.now(),T=[];
  for(const u of N.U){
    const R=resOf(u),r=R[0],g=goalOf(u),f=first(u),w=weak(R)[0],age=r?now-r.at:Infinity,away=Math.floor((now-(+u.seen||+u.joined))/DAY),joined=Math.floor((now-u.joined)/DAY);
    if(!r){if(joined>=1)T.push({o:2,u,sig:'none',why:`${joined} kun oldin qo‘shilgan. Birinchi qadamga taklif qiling: 5 savol, 4 daqiqa.`,
      msg:`Assalomu alaykum, ${f}! Siz uchun kichik bir narsa bor: 5 ta savol, taxminan 4 daqiqa.\n${FIVE}\n${TRAP}`});continue}
    const lp=weak([r])[0],nm=tn(r.test);
    if(age<3*DAY&&g&&+r.band>=g)T.push({o:0,u,sig:'r'+r.at,why:`${nm}: ${b1(r.band)}. Maqsadi ${b1(g)} edi, yetdi!`,
      msg:`${f}, tabriklayman! ${nm} natijangiz ${b1(r.band)}: maqsadingizga yetdingiz.${w?` Endi ${w.name} ustida ishlaymiz.`:''}`});
    else if(away>=5&&away<=21)T.push({o:1,u,sig:'away',why:`${away} kundan beri kirmadi. Oxirgi ishi: ${nm}, ${b1(r.band)}.`,
      msg:`Assalomu alaykum, ${f}! ${nm} dan keyin davom etish uchun kichik bir qadam bor: 5 ta savol, taxminan 4 daqiqa.\n${FIVE}\n${TRAP}`});
    else if(age<3*DAY&&lp&&lp.p<50)T.push({o:3,u,sig:'r'+r.at,why:`${nm} testida ${PNM[lp.k]} ${lp.i+1} qiyin bo‘ldi: ${lp.n}/${lp.of}.`,
      msg:`${f}, ${nm} natijangizni ko‘rdim: ${b1(r.band)}. Hamma testlaringizda eng qiyin joyingiz ${w.name}. Xatolaringizni bir ko‘rib chiqing, keyin birga gaplashamiz.`});
  }
  return T.sort((a,b)=>a.o-b.o||(a.o===2?b.u.joined-a.u.joined:b.u.seen-a.u.seen))}
/* seen {uid:[what, when, 1 = the message was opened to send]}: the same thing is not shown again; «away» and «no test» come back after a week,
   after a message only after 30 days. Students without a test come NEWD a day, the newest first */
const mark=(c,sent)=>{const S=seenAll(),old=Date.now()-60*DAY;Object.keys(S).forEach(k=>{if(!S[k]||S[k][1]<old)delete S[k]});S[c.u.uid]=sent?[c.sig,Date.now(),1]:[c.sig,Date.now()];seenSet(S)};
function deck(){const S=seenAll(),now=Date.now(),t0=tday(now),done=c=>{const s=S[c.u.uid];return !!s&&s[0]===c.sig&&(c.sig[0]==='r'||now-s[1]<(s[2]?30:7)*DAY)};
  const C=cards(),D=C.filter(c=>done(c)&&tday(S[c.u.uid][1])===t0),did=D.length;let fresh=NEWD-D.filter(c=>c.o===2).length;
  const L=C.filter(c=>!done(c)&&(c.o!==2||fresh-->0)).slice(0,Math.max(0,MAXD-did));
  return {L,did,back:D.some(c=>!S[c.u.uid][2])}}
function deckHTML(){const {L,did,back}=deck(),t=L[0];
  if(!t)return `<div class="up-calm"><h2>${did?'Bugun hammani ko‘rdingiz':'Hozir hammasi joyida'}</h2><p>Yangi natija kelsa yoki kimdir to‘xtab qolsa, shu yerda chiqadi.</p>${back?'<button class="up-lnk" type="button" data-a="again">Ro‘yxatni qayta ochish</button>':''}</div>`;
  return `<div class="up-deck${L.length>1?' more':''}${L.length>2?' most':''}"><article class="up-slab"><h2>${esc(t.u.name)}</h2><p class="up-why">${esc(t.why)}</p>
    <div class="up-row"><button class="up-btn red" type="button" data-a="write" data-u="${esc(t.u.uid)}">Xabar yozish</button><button class="up-btn" type="button" data-a="seen" data-u="${esc(t.u.uid)}">Ko‘rdim</button></div>
    <a class="up-lnk" href="${uh(t.u)}">Natijalarini ochish</a></article></div>`}
const h1Today=()=>{const n=deck().L.length;return n?`Bugun ${n} o‘quvchiga qarang`:'Bugun'};
/* the reset mails do not go out: what Brevo said (0 = nothing) and what to do about it */
const mailBad=n=>n==null?'':`<p class="up-warn" role="alert">Parol tiklash xatlari ketmayapti (${n?'Brevo: '+n:'Brevo javob bermadi'}).${n===401?' Emailingizga Brevo’dan kelgan xatni oching.':n===402||n===429?' Bugungi xatlar soni tugagan: ertaga yana ketadi.':n===400?' Yuboruvchi email yoki o‘quvchining emaili xato bo‘lishi mumkin.':''}</p>`;
function pBugun(){
  const R=N.U.flatMap(u=>resOf(u).slice(0,5).map(r=>({u,r}))).sort((a,b)=>b.r.at-a.r.at).slice(0,5),now=Date.now();
  let W=N.U.flatMap(u=>['L','R'].map(k=>last(u,k)).filter(r=>r&&now-r.at<30*DAY));const mon=W.length>0;if(!mon)W=N.U.flatMap(u=>['L','R'].map(k=>last(u,k)).filter(Boolean));W=weak(W).slice(0,3);
  if(!N.U.length)return `<div class="up-head"><h1>Bugun</h1></div>${mailBad(N.mail)}<div class="up-calm"><h2>Hali hech kim qo‘shilmagan</h2><p>Sayt havolasini ulashing: o‘quvchilar kirgach, shu yerda chiqadi.</p></div>`;
  return `<div class="up-head"><h1 id="upH">${h1Today()}</h1></div>${mailBad(N.mail)}<div class="up-two"><div id="upDeck">${deckHTML()}</div><div>
    ${W.length?`<section class="up-sec"><h2>Keyingi darsda</h2><p class="up-sm">O‘quvchilaringizning ${mon?'oxirgi 30 kundagi':'oxirgi'} testlarida eng qiyin joylar, to‘g‘ri javoblar foizi.</p>
      <div class="up-parts">${W.map((w,i)=>`<div class="up-bar lg${i?'':' low'}"><span>${w.name}</span><i><i style="width:${w.p}%"></i></i><span>${Math.round(w.p)}%</span></div>`).join('')}</div></section>`:''}
    <section class="up-sec"><h2>Yangi natijalar</h2>${R.length?`<ul class="up-list">${R.map(({u,r})=>`<li><a class="up-stu" href="${uh(u)}">${resRow(u,r,true)}</a></li>`).join('')}</ul>`:'<p>Hali natija yo‘q.</p>'}</section></div></div>`}

/* ---------- students ---------- */
const FIL=[['all','Hammasi',()=>true],['away','To‘xtaganlar',u=>Date.now()-u.seen>=5*DAY],['near','Maqsadga yaqin',u=>{const g=goalOf(u);return !!g&&['L','R'].some(k=>{const r=last(u,k);return r&&g-r.band<=.5})}],['none','Test ishlamagan',u=>!resOf(u).length]];
const found=()=>{const f=FIL.find(x=>x[0]===N.f)[2],q=N.q.trim().toLowerCase();
  return N.U.filter(u=>f(u)&&(!q||[u.name,u.tgu,u.phone,phone(u.phone),u.email].join(' ').toLowerCase().includes(q))).sort((a,b)=>(+b.seen||0)-(+a.seen||0))};
function rowsHTML(L){
  if(!L.length)return `<div class="up-calm"><h2>Hech kim topilmadi</h2><p>${N.q?'Boshqa so‘z yozing':'Boshqa bo‘limni tanlang'} yoki «Hammasi» ni bosing.</p></div>`;
  return `<ul class="up-list duo">${L.slice(0,N.n).map(u=>{const g=goalOf(u);return `<li><a class="up-stu" href="${uh(u)}"><span><b>${esc(u.name)}</b><small>${g?'Maqsad '+b1(g):'Maqsad tanlanmagan'}<br>${u.seen?agoUz(+u.seen)+' kirgan':'hali kirmagan'}</small></span>${mini(u)}</a></li>`}).join('')}</ul>${L.length>N.n?`<button class="up-btn wide up-gap" type="button" data-a="more">Yana ${Math.min(40,L.length-N.n)} tasini ko‘rsatish</button>`:''}`}
function rows(){const L=found();$('#upRows').innerHTML=rowsHTML(L);$('#upN').textContent=L.length+' ta'}
function pList(){const L=found();return `<div class="up-head"><h1>O‘quvchilar</h1><span class="up-sm" id="upN" role="status">${L.length} ta</span></div>
  <input class="up-in" id="upQ" type="search" autocomplete="off" placeholder="Ism, @username, telefon, email" aria-label="Qidirish" value="${esc(N.q)}">
  <div class="up-chips" role="group" aria-label="Saralash">${FIL.map(([k,n])=>`<button type="button" data-a="fil" data-f="${k}" aria-pressed="${N.f===k}">${n}</button>`).join('')}</div>
  <p class="up-sm up-key">Ustunlar: Listening, Reading, Writing, Speaking. Oq chiziq: maqsad.</p><div id="upRows">${rowsHTML(L)}</div>`}

function pStudent(id){
  const u=N.U.find(x=>x.uid===id),back='<a class="up-lnk" href="#/teacher/list">Hamma o‘quvchilar</a>';
  if(!u)return `${back}<div class="up-calm"><h2>O‘quvchi topilmadi</h2><p>Havola eskirgan bo‘lishi mumkin. Ro‘yxatdan qayta tanlang.</p></div>`;
  const R=resOf(u),A=aiOf(u),w=weak(R)[0],B={};SKL.forEach(([k])=>{const x=last(u,k);if(x)B[k]=+x.band});
  const avg=overall(B),on=new Set([...R.map(r=>r.at),...A.map(c=>c.at)].map(t=>dnum(tday(+t)))),end=dnum(tday(Date.now())),days=Array.from({length:35},(_,i)=>on.has(end-34+i));
  const con=[u.tgu?`<a href="https://t.me/${esc(u.tgu.replace(/^@/,''))}" target="_blank" rel="noopener">${esc(u.tgu)}</a>`:'',u.phone?`<a href="tel:${esc(u.phone)}">${esc(phone(u.phone))}</a>`:'',u.email?`<a href="mailto:${esc(u.email)}">${esc(u.email)}</a>`:''].filter(Boolean);
  const km=u.km&&isFinite(u.km.T)?`${+u.km.T} km, bu hafta ${+u.km.w||0} km`:'';
  return `${back}<div class="up-two"><div><h1>${esc(u.name)}</h1><p class="up-sm">${u.seen?agoUz(+u.seen)+' kirgan':'hali kirmagan'}, ${date(u.joined)} da qo‘shilgan</p>
    ${cols(u)}
    <p>${avg!=null?`To‘rttasining o‘rtachasi hozir <b>${b1(avg)}</b>. `:''}${w?`Eng qiyin joyi: <b>${w.name}</b>, ${Math.round(w.p)}% to‘g‘ri.`:'Birinchi testdan keyin qiyin joylari shu yerda chiqadi.'}</p>
    <button class="up-btn red wide up-gap" type="button" data-a="write" data-u="${esc(u.uid)}">Xabar yozish</button>
    <p class="up-con">${con.join('')||'Kontakti yo‘q.'}</p>
    <section class="up-sec"><h2>Ishlagan kunlari</h2><p class="up-sm">Oxirgi 5 hafta, oxirgi katak bugun.</p><div class="up-days" role="img" aria-label="Oxirgi 5 haftada ${days.filter(Boolean).length} kun ishlagan">${days.map(x=>`<i${x?' class="on"':''}></i>`).join('')}</div>
      <p class="up-sm up-gap">Saytga ${+u.visits||0} marta kirgan${km?', '+km:''}.</p></section></div>
  <div><section class="up-sec"><h2>Test natijalari</h2>${R.length?`<ul class="up-list">${R.map((r,i)=>{const z=pszOf(r.test)||[],k=skOf(r.test),miss=QN(r.test)-(+r.raw||0);
      return `<li class="up-res"><div class="h">${resRow(u,r)}</div><div class="up-parts">${(r.parts||[]).map((n,j)=>{const p=z[j]?n/z[j]*100:0;return `<div class="up-bar${p<50?' low':''}"><span>${PNM[k]} ${j+1}</span><i><i style="width:${Math.min(100,p)}%"></i></i><span>${+n||0}${z[j]?'/'+z[j]:''}</span></div>`}).join('')}</div>
      ${miss>0?`<button class="up-lnk" type="button" data-a="wrong" data-u="${esc(u.uid)}" data-t="${esc(r.test)}" data-at="${+r.at}" aria-expanded="false">${miss} ta xatosini ko‘rish</button><div class="up-wrs" hidden></div>`:'<p class="up-up">Xatosiz ishlagan.</p>'}</li>`}).join('')}</ul>`:'<p>Hali test ishlamagan.</p>'}</section>
    ${A.length?`<section class="up-sec"><h2>AI tekshirgan ishlari</h2><ul class="up-list">${A.slice(0,20).map(c=>`<li class="up-stu sm"><span><b>${esc(AIN[c.kind]||c.kind)}</b><small>${agoUz(+c.at)}${c.mock?', to‘liq mock ichida':''}</small></span>${bd(c.band)}</li>`).join('')}</ul></section>`:''}</div></div>`}
/* one attempt's mistakes: the saved answers (idet) and the test's own key (wrongOf, as the student's Xatolarim) */
async function wrong(b){
  const x=b.nextElementSibling,u=N.U.find(v=>v.uid===b.dataset.u),r=resOf(u).find(v=>v.test===b.dataset.t&&+v.at===+b.dataset.at);if(!r)return;x.hidden=!x.hidden;b.setAttribute('aria-expanded',String(!x.hidden));
  if(x.hidden||x.dataset.done)return;x.dataset.done='1';x.innerHTML='<p class="up-wait">Yuklanmoqda…</p>';
  try{
    if(!N.det[u.uid])N.det[u.uid]=cget({action:'idet',key:ss.get('tk'),uid:u.uid}).then(j=>{if(!j||!j.ok)throw new Error((j&&j.error)||'idet');return j}).catch(e=>{delete N.det[u.uid];throw e});
    const j=await N.det[u.uid],a=(j.results||[]).find(v=>+v.at===+r.at&&v.test===r.test);
    if(!a){x.innerHTML='<p>Bu urinishning javoblari topilmadi.</p>';return}
    const d=await docOf(a.test,j.ik),L=wrongOf(d,a),cut=isCut(a.test,scoreAll(d,Object.assign({},a.ans||{})).raw,a.raw),k=skOf(a.test);
    x.innerHTML=(cut?'<p class="up-sm">Bu urinishning ba’zi javoblari saqlanmagan: ular «javob bermagan» bo‘lib ko‘rinadi.</p>':'')+(L.length?L.map(w=>`<div class="up-wr"><p><b>${PNM[k]} ${partNo(a.test,w.n)}, ${w.n}-savol.</b> ${w.text?esc(w.text).replace('____','<span class="up-blank" role="img" aria-label="bo‘sh joy"></span>'):''}</p>
      <dl><dt>Javobi</dt><dd class="no">${w.yours?esc(w.yoursT||w.yours):'javob bermagan'}</dd><dt>To‘g‘risi</dt><dd class="ok">${esc(w.rightT||w.right)}</dd></dl></div>`).join(''):'<p>Bu urinishda xato yo‘q.</p>');
  }catch(e){x.dataset.done='';if(String(e&&e.message)==='wrong teacher key'){signOut();teacher();return}x.innerHTML=`<p class="up-err" role="alert">${NET}</p>`}}

/* ---------- Kun savoli: tgbot's IELTS row (kun, kunlink, kunset, kuncut, kuntest). Only the teacher's own press connects or switches it on ---------- */
const KERR={kinvite:'Bu taklif havolasi. Guruhdagi bitta xabarni bosib turing va «Copy Link» ni tanlang.',klink:'Bu xabar havolasi emas. Guruhdagi xabarni bosib turib, «Copy Link» ni tanlang.',knobot:'Bot bu guruhda yo‘q. Avval botni guruhga qo‘shing.',kchannel:'Bu kanal. Guruh kerak.',
  kmute:'Botga bu guruhda yozish mumkin emas. Guruh sozlamalarida yozishga ruxsat bering.',knotyours:'Siz bu guruhda yo‘qsiz. O‘z guruhingizdagi xabar havolasini qo‘ying.',kquiet:'Bu tinch soat. Boshqa soatni tanlang.',knolink:'Avval guruhni ulang.',kpage:'Savollar sahifasi hozir ochilmayapti. Birozdan keyin urinib ko‘ring.',
  noteacher:'Bot hali sizni tanimaydi. Multi-Level panelidagi «Telegram xabarlar» bo‘limida o‘zingizni ulang.',busy:'Telegram hozir band. Birozdan keyin urinib ko‘ring.',net:'Telegram javob bermadi. Birozdan keyin urinib ko‘ring.','no bot':'Bot hozir sozlanmagan.','wrong teacher key':'Bu parol Kun savoli uchun to‘g‘ri kelmadi.',wait:'Oldingi ish hali tugamadi. Biroz kuting.'};
/* why the last question is not there; 'net' = Telegram gave no answer, so it may be in the group all the same */
const KLAST={net:'Telegram javob bermadi, guruhni tekshiring',kpage:'yuborilmadi, savollar sahifasi ochilmadi',nogrp:'yuborilmadi, bot guruhda yo‘q',mute:'yuborilmadi, bot guruhda yoza olmaydi',busy:'yuborilmadi, Telegram band edi'};
const kErr=j=>j&&j.error==='ktaken'?`Bu Telegram guruhi boshqa guruhga ulangan${j.by?' ('+j.by+')':''}.`:(j&&KERR[j.error])||'Bajarib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.';
const kRow=()=>N.kun&&(N.kun.groups||[]).find(r=>r.g==='IELTS');
const quietH=(h,q)=>{const [a,b]=q||[0,0];return a===b?false:a<b?h>=a&&h<b:h>=a||h<b};
const kDay=d=>{const t=tday(Date.now());return d===t?'bugun':d===tday(Date.now()+DAY)?'ertaga':d.slice(8,10)+'.'+d.slice(5,7)};
async function kDo(action,b){
  if(busy)return {ok:false,error:'wait'};busy=true;let j=null;const c=new AbortController(),t=setTimeout(()=>c.abort(),45000);   /* kunlink and kuntest can take 35 s on the server */
  if(page()[0]==='kun'&&N.kun)all('.up-main button,.up-main select,.up-main input').forEach(x=>{x.disabled=true});
  try{j=await (await fetch(KUN_API,{method:'POST',body:JSON.stringify(Object.assign({action,key:ss.get('tk')},b)),signal:c.signal})).json()}catch(e){}
  clearTimeout(t);busy=false;if(j&&j.ok&&j.groups){N.kun=j;N.kerr=''}else if(!N.kun)N.kerr=kErr(j);return j}
/* a change. No answer (null) does not mean it was not saved: the state is read again, and is() tells from it whether the change is there.
   When that gets no answer either, the page shows no switch at all, only «Qayta urinish». Returns '' (done) or what to say */
async function kPut(action,b,is){
  const j=await kDo(action,b);if(j)return j.ok?'':kErr(j);
  const s=await kDo('kun');if(s&&s.ok)return is(kRow()||{})?'':'Javob kelmadi. Ekranda hozirgi holat.';
  N.kun=null;N.kerr='Javob kelmadi, o‘zgarish saqlangan bo‘lishi ham mumkin. Internetni tekshirib, holatni qayta yuklang.';return N.kerr}
/* the message as Telegram shows it: these four tags, all else is text */
const tgHtml=t=>String(t||'').replace(/\n*(<\/?blockquote>)\n*/g,'$1').split(/(<\/?(?:b|i|u|blockquote)>)/).map((x,i)=>i%2?x:esc(x.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'))).join('');
function pKun(){
  const h='<div class="up-head"><h1>Kun savoli</h1></div>',r=kRow(),K=N.kl;
  if(!N.kun)return h+(N.kerr?`<p class="up-err" role="alert">${esc(N.kerr)}</p><button class="up-btn up-gap" type="button" data-a="kload">Qayta urinish</button>`:'<p class="up-wait">Yuklanmoqda…</p>');
  if(!r)return h+'<p>IELTS guruhi uchun joy serverda topilmadi.</p>';
  const bot=String(N.kun.bot||'edunest_sefr_bot').replace(/^@/,'');let m;
  if(!r.linked&&!K.open)m=`<h2>Guruh ochsangiz, savol tayyor</h2><p>Hozir IELTS guruhi ulanmagan, shuning uchun bot hech qayerga yozmaydi. Guruh ochganingizda uni shu yerdan ulaysiz.</p><button class="up-btn up-gap" type="button" data-a="kopen">Telegram guruhini ulash</button>`;
  else if(!r.linked&&K.found)m=`<h2>«${esc(K.found.title||'Nomsiz guruh')}» topildi</h2><p>${K.found.n?+K.found.n+' a’zo. ':''}Kun savoli shu guruhga yozilsinmi? Ulangandan keyin ham savol o‘zi ketmaydi: o‘zingiz yoqasiz.</p><div class="up-row up-gap"><button class="up-btn red" type="button" data-a="kyes">Ha, shu guruh</button><button class="up-btn" type="button" data-a="kno">Boshqasi</button></div>`;
  else if(!r.linked)m=`<h2>Uch qadam</h2><ol class="up-steps"><li>Botni Telegram guruhingizga qo‘shing: <a href="https://t.me/${esc(bot)}?startgroup=true" target="_blank" rel="noopener">@${esc(bot)}</a></li><li>Guruhdagi istalgan xabarni bosib turing va «Copy Link» ni tanlang.</li><li>Havolani shu yerga qo‘ying:</li></ol>
    <form id="upKF" novalidate><input class="up-in" id="upKL" type="url" inputmode="url" autocomplete="off" placeholder="https://t.me/c/…" aria-label="Xabar havolasi" value="${esc(K.link)}">${K.err?`<p class="up-err" role="alert">${esc(K.err)}</p>`:''}
    <div class="up-row up-gap"><button class="up-btn red" type="submit">Tekshirish</button><button class="up-btn" type="button" data-a="kstop">Bekor qilish</button></div></form><p class="up-sm up-gap">«Copy Link» yo‘qmi? Guruh sozlamalarida «Chat history for new members» ni «Visible» qiling.</p>`;
  else{const q=N.kun.quiet,H=Array.from({length:24},(_,i)=>i).filter(x=>x===r.h||!quietH(x,q)),l=r.last;
    const st=!r.on?'Hozir o‘chiq, hech narsa yuborilmaydi':!N.kun.on?'Bot xabarlari umuman o‘chirilgan, savol ham ketmaydi':!N.kun.page?'Savollar sahifasi ochilmayapti, savol ketmaydi':quietH(r.h,q)?'Bu soat tinch vaqtga to‘g‘ri keladi, boshqasini tanlang':r.next?`Keyingi savol: ${kDay(r.next.day)} ${pad(r.next.h)}:00`:'Yoqilgan';
    m=`<h2>${esc(r.title||'Telegram guruhi')}</h2><button class="up-sw" type="button" role="switch" aria-checked="${!!r.on}" data-a="kon"><span><b>Har kuni savol yuborilsin</b><small>${st}</small></span><i></i></button>
    <label class="up-sw"><span><b>Soati</b><small>Tinch soatlarda bot yozmaydi</small></span><select class="up-in" id="upKH">${H.map(x=>`<option value="${x}"${x===r.h?' selected':''}>${pad(x)}:00</option>`).join('')}</select></label>
    ${l?`<p class="up-sm">Oxirgisi: ${when(l.at)}, ${l.ok?'yuborildi':KLAST[l.err]||'yuborilmadi'}.</p>`:''}<button class="up-lnk" type="button" data-a="kcut">Guruhni uzish</button>`}
  return `${h}<div class="up-two"><div>${m}</div><div>${r.q?`<section class="up-sec"><h2>${r.linked?'Guruhda shunday ko‘rinadi':'Savol shunday ko‘rinadi'}</h2><p class="up-sm">Har kuni bitta kichik savol. Hech kimning ismi yozilmaydi.</p>
    <div class="up-tg">${r.q.pic?`<img src="${esc(r.q.pic)}" alt="${esc(r.q.title)}" loading="lazy">`:''}<div>${tgHtml(r.q.text)}</div><span>Javob berish</span></div><button class="up-btn up-gap" type="button" data-a="ktest">Menga namuna yuborish</button></section>`:'<p>Savollar sahifasi hozir ochilmayapti.</p>'}</div></div>`}

/* ---------- settings ---------- */
const limKeys=['s1','s2','s3','sfull','w1','w2'];
function pSet(open){
  const A=N.A&&N.A.ai,F=N.fb,I=N.ib,C=(N.A&&N.A.checks)||[],L=N.lim||(A&&A.limits)||{},is=k=>(N.open||open||'')===k?' open':'';
  const fbot=F?String(F.bot||'').replace(/^@/,''):'',fon=!!(F&&F.set&&F.admin&&F.channel);
  const sum=(t,s)=>`<summary><span><b>${t}</b><small>${s}</small></span></summary>`;
  const no='<p>Yuklab bo‘lmadi. Internetni tekshiring.</p><button class="up-btn" type="button" data-a="reload">Qayta urinish</button>';
  return `<div class="up-head"><h1>Sozlamalar</h1></div><div class="up-setl">
  <details class="up-set" data-k="ai"${is('ai')}>${sum('AI tekshiruv',!A?'holati yuklanmadi':A.on?'Speaking va Writing, yoqilgan':'o‘chirilgan')}<div>${!A?no:`
    <button class="up-sw" type="button" role="switch" aria-checked="${!!A.on}" data-a="ai"${A.keySet?'':' disabled'}><span><b>O‘quvchilar uchun yoqilgan</b>${A.keySet?'':'<small>Avval «Kalitlar» da Gemini kalitini saqlang</small>'}</span><i></i></button>
    <h3>Bir o‘quvchiga kunlik limit</h3>${limKeys.map(k=>`<div class="up-lim"><span>${AIN[k]}</span><span class="stp"><button type="button" data-a="lim" data-k="${k}" data-d="-1" aria-label="${AIN[k]}: kamaytirish">−</button><b id="upL-${k}">${+L[k]||0}</b><button type="button" data-a="lim" data-k="${k}" data-d="1" aria-label="${AIN[k]}: ko‘paytirish">+</button></span></div>`).join('')}
    <button class="up-btn red wide" type="button" id="upLS" data-a="limsave"${N.lim?'':' hidden'}>Limitni saqlash</button>
    <h3>Oxirgi tekshiruvlar</h3>${C.length?`<ul class="up-list">${C.slice(0,N.all?300:5).map(c=>`<li><a class="up-stu sm" href="${uh(c)}"><span><b>${esc(c.name||'—')}</b><small>${esc(AIN[c.kind]||c.kind)}${c.mock?', to‘liq mock ichida':''}, ${agoUz(+c.at)}</small></span>${bd(c.band)}</a></li>`).join('')}</ul>${C.length>5&&!N.all?`<button class="up-lnk" type="button" data-a="aiall">Hammasini ko‘rish (${C.length})</button>`:''}`:'<p>Hali tekshiruv yo‘q.</p>'}`}</div></details>
  ${!LENTA?'':`<details class="up-set" data-k="lenta"${is('lenta')}>${sum('Lenta boti',F===undefined?'yuklanmoqda':F===null?'holati yuklanmadi':fon?'ulangan':'ulanmagan')}<div>${!F?(F===null?no:'<p class="up-wait">Yuklanmoqda…</p>'):`
    <ol class="up-steps"><li><b>Yangi bot yarating.</b> Telegram’da @BotFather ga /newbot yozing, tokenni nusxalab shu yerga qo‘ying.${F.set?` <span class="up-up">Tayyor: @${esc(fbot)}</span>`:''}</li>
      <li><b>Botni oching va kodni yuboring.</b> ${!F.set?'Avval tokenni saqlang.':F.admin?'<span class="up-up">Tayyor</span>':`<a href="https://t.me/${esc(fbot)}" target="_blank" rel="noopener">@${esc(fbot)}</a>${F.code?` ga <code>/start ${esc(F.code)}</code>`:''}`}</li>
      <li><b>Yopiq kanal yarating,</b> botni admin qiling va kanaldagi bitta xabarni botga forward qiling.${F.channel?' <span class="up-up">Tayyor</span>':''}</li></ol>
    <p class="up-sm">Lenta 30 kunda ${+F.views30||0} marta ko‘rilgan.</p>
    <form data-f="feed" autocomplete="off"><input class="up-in" type="password" autocomplete="new-password" spellcheck="false" placeholder="${F.set?'Yangi token bilan almashtirish':'Bot tokeni'}" aria-label="Lenta boti tokeni"><button class="up-btn wide" type="submit">Tekshirib saqlash</button></form>
    <button class="up-lnk" type="button" data-a="fbre">Holatni yangilash</button>`}</div></details>`}
  <details class="up-set" data-k="ibot"${is('ibot')}>${sum('IELTS boti',I===undefined?'yuklanmoqda':I===null?'holati yuklanmadi':!I.set?'ulanmagan':I.owner?'ulangan':'Telegramingiz hali ulanmagan')}<div>${!I?(I===null?'<p>Yuklab bo‘lmadi. Internetni tekshiring.</p><button class="up-btn" type="button" data-a="ibre">Qayta urinish</button>':'<p class="up-wait">Yuklanmoqda…</p>'):`
    <p>O‘quvchining xabarini botga yuborasiz, bot javobni tayyorlab, o‘quvchi uchun bitta savol ham tanlab beradi.</p>
    ${!I.set?'':I.owner?`<p><a href="https://t.me/${esc(I.bot)}" target="_blank" rel="noopener">@${esc(I.bot)}</a> tayyor javoblarni faqat sizga beradi.</p>`:N.il?`<a class="up-btn red wide" href="${esc(N.il)}" target="_blank" rel="noopener">Telegramda ochish</a><p class="up-sm">Botda «Start»ni bosing. Havola 10 daqiqa ishlaydi.</p><button class="up-lnk" type="button" data-a="ibre">Holatni yangilash</button>`:'<button class="up-btn red wide" type="button" data-a="iblink">Telegramimni ulash</button>'}
    <form data-f="ibot" autocomplete="off"><h3>${I.set?'Tokenni almashtirish':'Bot tokeni'}</h3><p class="up-sm">@BotFather bergan token. Faqat serverda saqlanadi, qayta ko‘rsatilmaydi.</p><input class="up-in" type="password" autocomplete="new-password" spellcheck="false" placeholder="Tokenni shu yerga qo‘ying" aria-label="IELTS boti tokeni"><button class="up-btn wide" type="submit">Tekshirib saqlash</button></form>
    ${!I.set?'':`${I.owner?'<button class="up-lnk" type="button" data-a="iblink">Boshqa Telegramni ulash</button> ':''}<button class="up-lnk" type="button" data-a="iboff">Botni uzish</button>`}`}</div></details>
  <details class="up-set" data-k="keys"${is('keys')}>${sum('Kalitlar',!A?'holati yuklanmadi':`Gemini ${A.keySet?'o‘rnatilgan':'o‘rnatilmagan'}, Azure ${A.azSet?'o‘rnatilgan':'o‘rnatilmagan'}`)}<div>${!A?no:`
    <p class="up-sm">Kalit faqat serverda saqlanadi va qayta ko‘rsatilmaydi. Saqlashdan oldin server uni tekshiradi.</p>
    <form data-f="gem" autocomplete="off"><h3>Gemini kaliti</h3><input class="up-in" type="password" autocomplete="new-password" spellcheck="false" placeholder="${A.keySet?'Yangi kalit bilan almashtirish':'Kalitni shu yerga qo‘ying'}" aria-label="Gemini kaliti"><button class="up-btn wide" type="submit">Tekshirib saqlash</button></form>
    <form data-f="az" autocomplete="off"><h3>Azure Speech kaliti</h3><p class="up-sm">Talaffuz uchun, ixtiyoriy. Usiz talaffuzni AI o‘zi baholaydi.</p><input class="up-in" type="password" autocomplete="new-password" spellcheck="false" placeholder="${A.azSet?'Yangi kalit bilan almashtirish':'Kalitni shu yerga qo‘ying'}" aria-label="Azure Speech kaliti">
      <label class="up-rg"><span>Region</span><input class="up-in" name="rg" type="text" autocomplete="off" spellcheck="false" value="${esc(A.azRegion||'eastus')}"></label><button class="up-btn wide" type="submit">Azure kalitini saqlash</button>${A.azSet?'<button class="up-lnk" type="button" data-a="azcut">Azure kalitini o‘chirish</button>':''}</form>`}</div></details>
  <details class="up-set" data-k="csv"${is('csv')}>${sum('Ro‘yxatni yuklab olish','Excel uchun CSV: ism, kontakt, hamma natija')}<div><button class="up-btn wide" type="button" data-a="csv">CSV yuklab olish</button></div></details>
  </div><button class="up-btn up-gap" type="button" data-a="out">Paneldan chiqish</button>`}
async function setAI(o,b){
  if(busy)return null;busy=true;if(b)b.disabled=true;let r=null;try{r=await cpost(Object.assign({action:'isetai',key:ss.get('tk')},o),60000)}catch(e){}busy=false;if(b)b.disabled=false;
  if(wrongKey(r)){signOut();teacher();return null}if(r&&r.ok&&r.ai&&N.A)N.A.ai=r.ai;return r||{}}
const SAVE='Saqlab bo‘lmadi. Internetni tekshiring.';
async function loadFeed(){let j=null;try{j=await cget({action:'ifcfg',key:ss.get('tk')})}catch(e){}N.fb=j&&j.ok?j.cfg||{}:null;if(page()[0]==='set'&&!typing())draw()}
/* ieltsbot: every answer brings the state; the token is sent once, the link stays in memory only */
async function iCall(o){let j=null;try{const c=new AbortController(),t=setTimeout(()=>c.abort(),30000);j=await(await fetch(IBOT_API,{method:'POST',body:JSON.stringify(Object.assign({key:ss.get('tk')},o)),signal:c.signal})).json();clearTimeout(t)}catch(e){}if(j&&j.cfg)N.ib=j.cfg;return j}
async function loadIbot(){const j=await iCall({action:'bcfg'});if(!(j&&j.ok))N.ib=null;N.il='';if(page()[0]==='set'&&!typing())draw()}
async function iDo(o,b){if(busy)return null;busy=true;if(b)b.disabled=true;const j=await iCall(o);busy=false;if(b)b.disabled=false;if(wrongKey(j)){signOut();teacher();return null}return j||{}}
const typing=()=>all('.up-main input').some(i=>i.type==='password'&&i.value);
async function onForm(f){
  const i=f.querySelector('input'),v=i.value.trim(),b=f.querySelector('[type=submit]'),k=f.dataset.f;if(!v){i.focus();return}if(busy)return;i.value='';let r;
  if(k==='ibot'){say('Tekshirilmoqda…');r=await iDo({action:'bset',token:v},b);if(!r)return;if(r.ok)N.il='';keep('ibot');
    say(r.ok?(N.ib.owner?'Token saqlandi.':'Token saqlandi. Endi Telegramingizni ulang.'):r.error==='badtoken'?'Telegram bu tokenni qabul qilmadi. Hech narsa o‘zgarmadi.':r.error==='otherbot'?'Bu boshqa botning tokeni. @teachertxbot tokenini qo‘ying.':SAVE);return}
  if(k==='feed'){busy=true;b.disabled=true;say('Tekshirilmoqda…');r=null;try{r=await cpost({action:'isetfeed',key:ss.get('tk'),token:v},60000)}catch(e){}busy=false;b.disabled=false;if(wrongKey(r)){signOut();teacher();return}
    if(r&&r.ok)N.fb=r.cfg||{};keep('lenta');say(r&&r.ok?'Token saqlandi. Endi botni oching va kodni yuboring.':r&&r.error==='badtoken'?'Telegram bu tokenni qabul qilmadi. Eskisi o‘zgarmadi.':SAVE);return}
  say('Tekshirilmoqda…');r=await setAI(k==='gem'?{aikey:v}:{azkey:v,azregion:f.elements.rg.value.trim()||'eastus'},b);if(!r)return;keep('keys');
  say(r.ok?(r.warn?'Kalit saqlandi. Google band edi, to‘liq tekshirib bo‘lmadi.':'Kalit tekshirildi va saqlandi.'):r.error==='badkey'?'Google bu kalitni qabul qilmadi. Eskisi o‘zgarmadi.':r.error==='badazkey'?'Azure bu kalitni qabul qilmadi. Eskisi o‘zgarmadi.':r.error==='badregion'?'Region noto‘g‘ri (masalan: eastus).':SAVE)}
const keep=k=>{N.open=k;if(page()[0]==='set')draw()};
/* the latest result of every test (one column each), contacts, km, goal, email; a name that begins with = + - @ gets an apostrophe (Excel) */
function csv(){
  const lb=(u,t)=>{const r=resOf(u).find(x=>x.test===t);return r?r.band+' ('+r.raw+'/'+QN(t)+')':''},safe=s=>String(s||'').replace(/^(?=[=+\-@])/,"'");
  const R=[['Ism','Telegram','Telefon',...TESTS.map(x=>TN(x.id)),'Testlar soni','km','Bu hafta km','Qo‘shilgan','Oxirgi kirish','Kirishlar','Maqsad','Email'],
    ...N.U.map(u=>[safe(u.name),u.tgu,u.phone,...TESTS.map(x=>lb(u,x.id)),resOf(u).length,u.km?u.km.T:'',u.km?u.km.w:'',when(u.joined),when(u.seen),u.visits,goalOf(u)?b1(goalOf(u)):'',safe(u.email)])];
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+R.map(r=>r.map(c=>'"'+String(c==null?'':c).replace(/"/g,'""')+'"').join(',')).join('\n')],{type:'text/csv'}));a.download='edunest-ielts-oquvchilar.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5e3)}

/* ---------- the message sheet: the text is ready, the teacher changes it and sends it himself ---------- */
function write(uid){
  const u=N.U.find(x=>x.uid===uid),c=cards().find(x=>x.u===u),d=$('#upDlg');if(!u)return;
  const how=u.tgu?'Telegramda ochish':u.email?'Emailda ochish':'Matnni nusxalash';
  d.innerHTML=`<div><h2>${esc(first(u))} uchun xabar</h2><p class="up-sm">Matn tayyor. O‘zingizcha o‘zgartiring, yuborishni o‘zingiz bosasiz.</p><textarea class="up-in" id="upMsg" rows="${c&&c.msg.includes(FIVE)?10:6}" aria-label="Xabar matni">${esc(c?c.msg:`Assalomu alaykum, ${first(u)}! `)}</textarea>
    <button class="up-btn red wide" type="button" data-a="send" data-u="${esc(uid)}">${how}</button><button class="up-btn wide" type="button" data-a="close">Yopish</button></div>`;d.showModal()}
async function send(uid){
  const u=N.U.find(x=>x.uid===uid),m=$('#upMsg').value.trim(),q=encodeURIComponent(m);let ok=true;
  const copy=(()=>{try{return navigator.clipboard.writeText(m)}catch(e){return Promise.reject(e)}})();                       /* asked for before the new tab takes the focus */
  if(u.tgu)open('https://t.me/'+encodeURIComponent(u.tgu.replace(/^@/,''))+'?text='+q,'_blank','noopener');else if(u.email)location.href='mailto:'+encodeURIComponent(u.email).replace('%40','@')+'?subject='+encodeURIComponent('EDUNEST IELTS')+'&body='+q;
  try{await copy}catch(e){ok=false}
  if(!u.tgu&&!u.email&&!ok){say('Nusxalab bo‘lmadi. Matnni o‘zingiz belgilab nusxalang.');return}
  $('#upDlg').close();say(ok?'Matn nusxalandi. Kerak bo‘lsa, chatga qo‘ying.':'Ochildi. Yuborishni o‘zingiz bosasiz.');
  const c=cards().find(x=>x.u===u);if(page()[0]==='bugun'&&deck().L[0]&&deck().L[0].u===u&&!busy)done(uid,1);else if(c)mark(c,1)}

/* a yes or no in the panel's own look (some browsers block confirm()): true only for the red button */
let askR=null;const answer=v=>{const f=askR;askR=null;if(f)f(v)};
const ask=(h,p,yes)=>new Promise(ok=>{const d=$('#upDlg');askR=ok;d.innerHTML=`<div><h2>${esc(h)}</h2><p>${esc(p)}</p><button class="up-btn red wide" type="button" data-a="yes">${esc(yes)}</button><button class="up-btn wide" type="button" data-a="close">Bekor qilish</button></div>`;
  d.onclose=()=>{if(!d.open)answer(false)};d.showModal()});   /* Esc; a late word of the box before this one finds this one open */

/* ---------- «Ko‘rdim»: the ice of this card cracks from its left edge, thin and branching, and falls; the next student stands there ---------- */
function done(uid,sent){
  if(busy)return;const c=deck().L.find(x=>x.u.uid===uid);if(!c)return;
  const next=()=>{busy=false;mark(c,sent);if($('#upDeck')){$('#upDeck').innerHTML=deckHTML();$('#upH').textContent=h1Today();const f=$('#upDeck .up-btn,#upDeck .up-lnk');if(f)f.focus({preventScroll:true})}};
  const s=$('#upDeck .up-slab');if(!s||calm()){next();return}
  busy=true;const me=++token,W=s.offsetWidth,H=s.offsetHeight,rnd=(a,b)=>a+Math.random()*(b-a),M=[[0,H*rnd(.5,.62)]];
  for(let x=0,up=1;x<W;){x=Math.min(W,x+rnd(9,26));up=Math.random()<.78?-up:up;const y=M[M.length-1][1];M.push([x,Math.max(H*.32,Math.min(H*.7,y+up*rnd(2,9)-H*.006))])}
  const P=L=>'M'+L.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L'),br=[];
  for(let i=3;i<M.length-2;i+=Math.round(rnd(3,6))){let [x,y]=M[i],a=(br.length%2?1:-1)*rnd(.5,1.1);const B=[[x,y]],n=Math.round(rnd(3,7));for(let k=0;k<n;k++){a+=rnd(-.35,.35);const l=rnd(7,17)*(1-k/n*.5);x+=Math.cos(a)*l;y+=Math.sin(a)*l;B.push([x,y])}br.push([B,x/W])}
  s.insertAdjacentHTML('beforeend',`<svg class="up-crk" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="d" pathLength="1" d="${P(M)}"/><path class="l" pathLength="1" d="${P(M.map(p=>[p[0]+.8,p[1]+1.4]))}"/>${br.map(([B,t])=>`<path class="b" pathLength="1" style="animation-delay:${Math.round(t*190)}ms" d="${P(B)}"/>`).join('')}</svg>`);
  setTimeout(()=>{if(me!==token||!s.isConnected){busy=false;return}
    const d=s.parentNode,at=L=>L.map(p=>p[0].toFixed(1)+'px '+p[1].toFixed(1)+'px').join(','),hs=[`polygon(0 0,100% 0,${at(M.slice().reverse())})`,`polygon(${at(M)},100% 100%,0 100%)`].map(cp=>{const h=document.createElement('div'),k=s.cloneNode(true);h.className='up-half';h.style.clipPath=cp;h.inert=true;h.append(k);d.append(h);return h});
    s.style.visibility='hidden';void d.offsetWidth;hs[0].style.cssText+=';transform:translate(-26px,250px) rotate(-9deg);opacity:0';hs[1].style.cssText+=';transform:translate(20px,330px) rotate(7deg);opacity:0';
    setTimeout(()=>{if(me===token)next();else busy=false},620)},430)}

/* ---------- what each button does ---------- */
const ACT={
  seen:d=>done(d.u),again:()=>{const S=seenAll(),t=tday(Date.now());Object.keys(S).forEach(k=>{if(tday(S[k][1])===t&&!S[k][2])delete S[k]});seenSet(S);draw()},
  write:d=>write(d.u),send:d=>send(d.u),hush:()=>{$('#upSay').hidden=true},close:()=>{$('#upDlg').close();answer(false)},yes:()=>{$('#upDlg').close();answer(true)},
  fil:d=>{N.f=d.f;N.n=40;all('.up-chips button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.f===N.f)));rows()},more:()=>{N.n+=40;rows()},wrong:(d,b)=>wrong(b),
  reload:()=>{N.at=0;N.fb=N.ib=undefined;teacher()},out:()=>{signOut();document.body.classList.remove('upn-on');location.hash='#/'},csv,
  ai:async(d,b)=>{const on=!N.A.ai.on,r=await setAI({on},b);if(!r)return;keep('ai');say(r.ok?(on?'AI yoqildi':'AI o‘chirildi'):SAVE)},
  lim:d=>{if(!N.lim)N.lim=Object.assign({},N.A.ai.limits);N.lim[d.k]=Math.max(0,Math.min(50,(+N.lim[d.k]||0)+ +d.d));$('#upL-'+d.k).textContent=N.lim[d.k];$('#upLS').hidden=false},
  limsave:async(d,b)=>{const r=await setAI({limits:N.lim},b);if(!r)return;if(r.ok){N.lim=null;keep('ai')}say(r.ok?'Limit saqlandi':SAVE)},aiall:()=>{N.all=true;keep('ai')},
  azcut:async(d,b)=>{if(!await ask('Azure kaliti o‘chirilsinmi?','Talaffuzni yana AI o‘zi baholaydi.','O‘chirish'))return;const r=await setAI({azkey:''},b);if(!r)return;keep('keys');say(r.ok?'Azure kaliti o‘chirildi':SAVE)},
  fbre:()=>{N.open='lenta';loadFeed()},ibre:()=>{N.open='ibot';loadIbot()},
  iblink:async(d,b)=>{const r=await iDo({action:'blink'},b);if(!r)return;if(!r.ok){say(SAVE);return}N.il=/^https:\/\/t\.me\//.test(r.link)?r.link:'';if(N.ib)N.ib.owner=false;keep('ibot')},
  iboff:async(d,b)=>{if(!await ask('Bot uzilsinmi?','Bot javob bermay qoladi. Qayta ulash uchun token yana kerak bo‘ladi.','Uzish'))return;const r=await iDo({action:'boff'},b);if(!r)return;N.il='';keep('ibot');say(r.ok?'Bot uzildi':SAVE)},
  kload:()=>{N.kerr='';draw();loadKun()},kopen:()=>{N.kl.open=true;draw();$('#upKL').focus()},kstop:()=>{N.kl={open:false,link:'',found:null,err:''};draw()},kno:()=>{N.kl.found=null;N.kl.link='';draw();$('#upKL').focus()},
  kyes:async()=>{const e=await kPut('kunlink',{g:'IELTS',link:N.kl.link,yes:true},r=>r.linked);if(!e)N.kl={open:false,link:'',found:null,err:''};else{N.kl.found=null;N.kl.err=e}kdraw();if(!e)say('Ulandi. Soatini tanlab, o‘zingiz yoqing.')},
  kon:async()=>{const r=kRow(),on=!r.on;if(on&&!await ask('Har kuni savol yozilsinmi?',`«${r.title}» guruhiga, soat ${pad(r.h)}:00 da. Istalgan payt o‘chirasiz.`,'Yoqish'))return;const e=await kPut('kunset',{g:'IELTS',on},x=>!!x.on===on);kdraw();say(e||(on?'Yoqildi':'O‘chirildi'))},
  kcut:async()=>{if(!await ask('Guruh uzilsinmi?','Savol yuborilmay qoladi. Keyin yana ulashingiz mumkin.','Guruhni uzish'))return;const e=await kPut('kuncut',{g:'IELTS'},x=>!x.linked);kdraw();say(e||'Guruh uzildi')},
  ktest:async()=>{const r=kRow(),j=await kDo('kuntest',{g:'IELTS',q:(r.q||{}).q});kdraw();say(!j?'Javob kelmadi. Telegramingizni qarang, namuna borgan bo‘lishi mumkin.':!j.ok?kErr(j):j.sent?'Namuna Telegramingizga yuborildi':['blocked','no'].includes(j.why)?'Namuna yuborilmadi. Botni ochib, Start ni bosing.':['busy','net'].includes(j.why)?KERR[j.why]:'Namuna yuborilmadi. Birozdan keyin urinib ko‘ring.')}};
const kdraw=()=>{if(page()[0]==='kun')draw()};
async function loadKun(){await kDo('kun');kdraw()}

/* ---------- draw ---------- */
const NAV=[['bugun','','Bugun','<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>'],
  ['list','/list','O‘quvchilar','<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5a3.200 3.200 0 0 1 0 6.200M18 14.500c2 .8 3.200 2.600 3.500 5.500"/>'],
  ['kun','/kun','Kun savoli','<path d="M4 4h16v12H11l-5 4v-4H4z"/><path d="M10 8.200a2 2 0 1 1 2.600 2c-.5.200-.6.500-.6 1M12 13.300v.100"/>'],
  ['set','/set','Sozlamalar','<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>']];
function frame(inner){const p=page()[0],t=p==='u'?'list':p;
  V().innerHTML=`<div class="upn"><nav class="up-nav" aria-label="Ustoz paneli">${NAV.map(([k,h,n,d])=>`<a href="#/teacher${h}"${k===t?' aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>${n}</a>`).join('')}</nav><div class="up-main">${inner}</div><dialog id="upDlg"></dialog><p class="up-say" id="upSay" role="status" data-a="hush" hidden></p></div>`;bind()}
function draw(){const [p,x]=page();token++;busy=false;
  if(p==='set'){const o=all('.up-set[open]').map(e=>e.dataset.k);if(o.length&&!N.open&&!x)N.open=o[0]}
  frame(p==='u'?pStudent(x):p==='list'?pList():p==='kun'?pKun():p==='set'?pSet(x):pBugun());N.open=''}
function bind(){const r=$('.upn');
  r.onclick=e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled&&ACT[b.dataset.a])ACT[b.dataset.a](b.dataset,b)};
  r.oninput=e=>{if(e.target.id==='upQ'){N.q=e.target.value;N.n=40;rows()}else if(e.target.id==='upKL')N.kl.link=e.target.value};
  r.onchange=async e=>{if(e.target.id!=='upKH')return;const h=+e.target.value,x=await kPut('kunset',{g:'IELTS',h},r=>+r.h===h);kdraw();say(x||'Soat saqlandi')};
  r.onsubmit=async e=>{e.preventDefault();const f=e.target;
    if(f.id==='upLogin')return login(f);if(f.dataset.f)return onForm(f);
    if(f.id==='upKF'){const link=$('#upKL').value.trim();N.kl.link=link;N.kl.err='';if(!link){N.kl.err=KERR.klink;kdraw();return}const j=await kDo('kunlink',{g:'IELTS',link});if(j&&j.ok)N.kl.found=j.found||{};else N.kl.err=kErr(j);kdraw()}}}
const pLogin=()=>{V().innerHTML=`<div class="upn in"><form class="up-login" id="upLogin"><h1>Ustoz paneli</h1><p>O‘quvchilaringizning natijalari va bugun kimga qarash kerakligi.</p>
  <label for="upP">Ustoz paroli</label><input class="up-in" id="upP" type="password" autocomplete="current-password" required><p class="up-err" id="upE" role="alert" hidden></p><button class="up-btn red wide" type="submit">Kirish</button><a class="up-lnk" href="#/">Bosh sahifa</a></form></div>`;bind()};
async function login(f){const i=$('#upP'),b=f.querySelector('[type=submit]'),e=$('#upE'),v=i.value.trim();if(!v||b.disabled)return;b.disabled=true;e.hidden=true;let j=null;try{j=await cpost({action:'tauth',key:v},20000)}catch(x){}b.disabled=false;
  if(j&&j.ok){ss.set('tk',v);teacher();return}e.textContent=j?'Parol noto‘g‘ri.':'Internetga ulanib bo‘lmadi. Qayta urinib ko‘ring.';e.hidden=false;i.select()}

/* ---------- the way in: app/teacher.js calls it at every #/teacher… address ---------- */
self.PANEL=teacher;
async function teacher(){
  if(!here())return;                                                                                    /* a late answer after the panel was left draws nothing */
  const flow=ui.flow;show('#app');document.body.classList.add('upn-on');$('#appSub').textContent='Ustoz paneli';document.title='Ustoz paneli · EDUNEST IELTS';token++;busy=false;
  const k=ss.get('tk');if(!k){pLogin();return}
  const after=()=>{const p=page()[0];if(p==='kun'&&!N.kun&&!N.kerr)loadKun();if(LENTA&&p==='set'&&N.fb===undefined)loadFeed();if(p==='set'&&N.ib===undefined)loadIbot()};
  const fresh=N.U&&Date.now()-N.at<60e3;if(fresh){draw();after();return}
  const had=!!N.U;if(had){draw();after()}else frame('<p class="up-wait" role="status">Yuklanmoqda…</p>');                     /* an older list is shown at once, the new one comes over it */
  const [j,a]=await Promise.all([cget({action:'ilist',key:k}).catch(()=>null),cget({action:'iail',key:k}).catch(()=>null)]);
  if(wrongKey(j)){signOut();if(flow===ui.flow)teacher();return}
  if(!j||!j.ok){if(flow!==ui.flow)return;if(N.U){say(NET);return}frame(`<div class="up-calm"><h2>Yuklab bo‘lmadi</h2><p>Internetni tekshirib, qayta urinib ko‘ring.</p><button class="up-btn up-gap" type="button" data-a="reload">Qayta urinish</button></div>`);return}
  N.U=j.users||[];N.mail=j.mailbad==null?null:+j.mailbad;if(a&&a.ok)N.A=a;N.at=Date.now();N.det={};
  if(flow!==ui.flow){return}
  if(had&&(busy||$('#upDlg')&&$('#upDlg').open||typing()||all('.up-wrs:not([hidden])').length||document.activeElement&&document.activeElement.matches('.up-in')))return;   /* the teacher is in the middle of something: the new list waits for the next page */
  const y=scrollY;draw();if(had)scrollTo(0,y);if(!had)after()}
})();
