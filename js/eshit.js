/* ---------- eshit: hear that place again (IELTS - WORK - JS, the big night, 23.12.2026; the idea and the four steps: 3 MAIN PLATFORMS' demo test-copies/eshit) ----------
   A wrong Listening answer plays only its own few seconds: first the sound alone, then slower (the voice does not sound lower), then with the words, each one the moment it is
   said, then why. The ear works first; other sites show the text at once. Every word of the place is a piece of ice as long as the word lasts: blank at first, written when its
   turn comes, the answer green, the tempting words amber. No imports. o = {n: the question, nom: its title when it is not «n-savol» (a set), d: {at: [from, to], w: [[from, to, word], …], sp: [words where another
   speaker begins], good: [first, last], also: [more green words, …], bad, name, uz: why, in Uzbek, why: the same in English (older files)} (seconds in the test's own audio; ielts-<id>-tw, IELTS materials), key: the right answer, said: the student's answer,
   audio(progress) → Promise<address>, calm, onPlay(on), onClose()} → {close()}
   A phone lets a page play only inside a tap: play() is called at once in the tap, never after a wait. The sound comes later than the tap that asked for it (the first time) and the
   phone says no: the same step stays and the red button says «Tinglash» (24.12.2026). A player that a tap has started once may play again by itself, so the page keeps ONE for all its questions.
   No internet: the words and the reason are there all the same, behind the second button. Most places have no reason (written answers): the last step is then «Javob» (25.12.2026) */
const WAY=['Ovoz','Sekin','So‘zlar'];
/* the state of every word at the second t (server/test/unit/eshit_test.mjs): '' not said yet | 'on' | 'now' */
export const eshitAt=(w,t)=>w.map(x=>t<x[0]-.03?'':t<x[1]+.06?'now':'on');
let EL=null,ELU='';   /* the page's one player and its address */
const EIC=k=>`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${k==='ok'?'M2.6 8.6 6.4 12.3 13.4 4.2':'M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4'}"/></svg>`;
/* o.sheet: the question between the line before and the line after (test.html satrEl, classes es-), or nothing; o.said, o.sayd: what the student gave, short and with its option; o.letter, o.keyd: the right one; o.pic: the map or the drawing whose words the question's own line does not have: under the question, large on a tap */
export function eshit(o){const D=document,d=o.d,sab=d.uz||d.why,E=(t,c,x)=>{const e=D.createElement(t);if(c)e.className=c;if(t==='button')e.type='button';if(x!=null)e.textContent=x;return e},calm=()=>!!(typeof o.calm==='function'?o.calm():o.calm),was=D.activeElement,nom=o.nom||o.n+'-savol';
  const root=E('div','es'),box=E('div','es-b'),x=E('button','es-x'),t=E('p','es-t'),way=E('ol','es-way'),W=E('div','es-w'),why=E('div','es-why'),mid=E('div','es-mid'),go=E('button','es-go','Tinglash'),two=E('button','es-2','Yana eshitish'),st=E('p','es-st');
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',nom+': shu joyni eshitish');x.setAttribute('aria-label','Yopish');why.setAttribute('role','status');st.setAttribute('role','status');W.lang='en';W.setAttribute('aria-hidden','true');
  t.append(E('b','',nom),E('span','',`Faqat shu ${Math.max(1,Math.round(d.at[1]-d.at[0]))} soniya`));way.append(...WAY.concat(sab?'Sabab':'Javob').map(s=>E('li','',s)));
  const inn=(r,i)=>Array.isArray(r)&&i>=r[0]&&i<=r[1],P=d.w.map((w,i)=>{const e=E('span','es-p'+(inn(d.good,i)?' good':inn(d.bad,i)?' bad':(Array.isArray(d.also)?d.also:[]).some(r=>inn(r,i))?' good':''),w[2]);e.style.setProperty('--d',Math.max(.12,w[1]-w[0]).toFixed(2));if(i&&(d.sp||[]).includes(i))W.append(E('i','es-br'));W.append(e);return e});
  /* a question's number and its blank (or its box) stay on one line, with the $ between them: a phone broke the line there, in every tenth question; the box leaves the number its room. A row's name that has its own colon gets no dot behind it (data-nd) (28.12.2026) */
  const tie=S=>{S.querySelectorAll('.es-l td+td,.es-l div+div,.es-c+.es-c').forEach(e=>{if(/:$/.test(e.previousElementSibling.textContent.trim()))e.dataset.nd=''});S.querySelectorAll('.es-gap,.es-box').forEach(g=>{const L=[g];let b=g.previousSibling,q=0,t='';for(;;){while(b&&b.nodeType===3&&!/[^\s$£€]/.test(b.data)){t+=b.data;L.unshift(b);b=b.previousSibling}if(b||q||!g.parentNode.matches('.es-q'))break;q=1;b=g.parentNode.previousSibling}if(!t||!b||b.nodeType!==1||!b.matches('.es-num'))return;if(g.matches('.es-box')){g.style.whiteSpace='normal';g.style.maxWidth='calc(100% - '+(b.textContent+t.trim()).length+'ch - 22px)'}if(q)return;const n=E('span');n.style.whiteSpace='nowrap';b.before(n);n.append(b,...L)})};
  const S=o.sheet&&o.sheet(),sbox=S&&S.querySelector('.es-box'),opts=S?[...S.querySelectorAll('.es-o')]:[];
  if(S)tie(S);let big=null;const shut=()=>{big.remove();big=null;pic.focus({preventScroll:true})},im=()=>{const i=E('img');i.alt='';i.src=o.pic;return i},pic=S&&o.pic?E('button','es-pic'):null;
  if(pic){pic.setAttribute('aria-label','Rasmni kattalashtirish');pic.append(im());S.append(pic);S.classList.add('es-has');pic.onclick=()=>{big=E('div','es-big');const c=E('button','es-shut');c.setAttribute('aria-label','Rasmni yopish');big.append(im(),c);big.onclick=shut;root.append(big);c.focus({preventScroll:true});big.scrollLeft=(big.scrollWidth-big.clientWidth)/2}}
  mid.append(W,why);box.append(t,x,way,...(S?[S]:[]),mid,st,go,two);root.append(box);D.body.append(root);
  /* the sheet: the student's word in the gap (or its option marked), with the reason the right one. Its options are no buttons here. A long sheet scrolls by itself to what matters */
  const line=e=>{if(e&&S.scrollHeight>S.clientHeight+2){const a=e.getBoundingClientRect(),b=S.getBoundingClientRect();if(a.top<b.top||a.bottom>b.bottom)S.scrollTop+=a.top-b.top-8}},
    sheet=ok=>{if(!S)return;const said=String(o.said||'').trim();opts.forEach(b=>{const k=b.dataset.k,m=ok&&k===o.letter?'ok':k===said.toUpperCase()?'no':'';b.tabIndex=-1;b.setAttribute('aria-disabled','true');['no','ok'].forEach(c=>b.classList.toggle(c,c===m));b.querySelector('.es-ic').innerHTML=m?EIC(m):''});
      if(sbox){sbox.className='es-box '+(ok?'ok':said?'no':'none');sbox.querySelector('.es-val').textContent=ok?o.keyd||o.key:said?o.sayd||said:'Javob yozilmagan';sbox.querySelector('.es-ic').innerHTML=ok||said?EIC(ok?'ok':'no'):''}line(ok&&opts.find(b=>b.dataset.k===o.letter)||S.querySelector('.es-me'))};
  let step=0,A=null,raf=0,dead=false,on=false,inside=false,tap=false,busy=false,lost=false,dark=false,rate=1,seq=0,t0=0;const born=Date.now();   /* on: its seconds are playing; inside: the player has arrived in them; tap: the red button plays this step; busy: the sound is loading; lost: it did not come; dark: the finger went down beside the window; t0: when this step began */
  const show=()=>{root.dataset.step=step;[...way.children].forEach((e,i)=>{e.className=i<step?'was':i===step?'now':'';if(i===step)e.setAttribute('aria-current','step');else e.removeAttribute('aria-current')});if(step>1)W.removeAttribute('aria-hidden')};
  const paint=s=>{const S=eshitAt(d.w,s);P.forEach((e,i)=>{e.classList.toggle('on',S[i]!=='');e.classList.toggle('now',S[i]==='now')});
    /* a long place (sixty words) on a small phone: the words move by themselves, the buttons stay */
    if(mid.scrollHeight>mid.clientHeight+2){const i=s<0?0:s>1e8?-1:S.lastIndexOf('now');if(i>=0){const e=P[i],y=e.offsetTop-mid.offsetTop;if(y<mid.scrollTop||y+e.offsetHeight*2>mid.scrollTop+mid.clientHeight)mid.scrollTop=y-8}}};
  const NEXT=['Sekinroq','So‘zlari bilan',sab?'Sababini ko‘rish':'Javobni ko‘rish','Tushundim'],at0=d.at[0],at1=d.at[1];
  const stop=()=>{seq++;on=false;cancelAnimationFrame(raf);if(A&&!A.paused)A.pause();if(o.onPlay)o.onPlay(false)};
  const ask=(v,no)=>{tap=v;lost=!!no;go.textContent=v?'Tinglash':NEXT[step];two.hidden=v&&!no;two.textContent=no?`So‘zlari va ${sab?'sababini':'javobini'} ko‘rish`:'Yana eshitish'},off=v=>{busy=v;[go,two].forEach(b=>{if(v)b.setAttribute('aria-disabled','true');else b.removeAttribute('aria-disabled');b.style.opacity=v?'.5':''})};
  /* stopped before its end: the same step can be heard again; under the reason every word stays readable */
  const halt=()=>{stop();t0=0;if(step<3)ask(true);else paint(1e9)};
  function reason(){if(step===3)return;step=3;t0=Date.now();st.textContent='';show();ask(false);paint(1e9);sheet(true);why.replaceChildren(E('h3','',d.name||'Javob shu joyda edi'));if(sab)why.append(E('p','',sab));const k=E('p','es-k','Javob: ');k.append(E('b','',o.key));why.append(k);const u=o.under&&o.under();if(u)why.append(u);why.scrollIntoView({block:'nearest'})}
  /* the seconds of the place, once; the picture follows the player's own clock. Until the player has arrived it still tells its old place: that paints nothing and ends nothing */
  const tick=()=>{if(dead||!on||A.seeking)return;const s=A.currentTime;if(!inside){if(s<at0-.3||s>=at1)return;inside=true}paint(s);if(s>=at1)end()};
  const end=()=>{if(dead||!on)return;stop();paint(1e9);if(step===2)reason()};
  const draw=()=>{raf=requestAnimationFrame(()=>{tick();if(on)draw()})};
  function start(){const me=seq;st.textContent='';if(tap)ask(false);paint(-1);t0=Date.now();on=true;inside=false;if(o.onPlay)o.onPlay(true);let p;
    try{A.playbackRate=rate;A.currentTime=at0;p=A.play()}catch(e){p=Promise.reject(e)}draw();
    Promise.resolve(p).catch(()=>{if(dead||me!==seq)return;paint(-1);halt();st.textContent='Tinglash uchun tugmani bosing.'})}
  /* what the player tells this window while it is open; the last one: the phone itself stopped it (a call) */
  const HEAR=[['timeupdate',tick],['ended',end],['loadedmetadata',()=>{if(on&&!inside&&Math.abs(A.currentTime-at0)>.5){A.playbackRate=rate;A.currentTime=at0}}],['pause',()=>{if(on&&A.paused&&!A.ended)halt()}]];
  async function load(){off(true);st.textContent='Audio yuklanmoqda…';
    try{const u=await o.audio(p=>{if(!dead&&busy)st.textContent='Audio yuklanmoqda… '+Math.round(p*100)+'%'});if(dead)return;if(!EL||ELU!==u){EL=new Audio(u);ELU=u}const a=EL;a.preload='auto';['preservesPitch','mozPreservesPitch','webkitPreservesPitch'].forEach(k=>{if(k in a)a[k]=true});
      /* a phone that reads nothing before a tap (saving data or battery): after 4 s the red button plays */
      await new Promise((ok,no)=>{if(a.readyState>0)return ok();a.addEventListener('loadedmetadata',ok,{once:true});a.addEventListener('error',()=>{if(EL===a)EL=null;no(new Error('audio'))},{once:true});setTimeout(ok,4000)});if(dead)return;
      A=a;HEAR.forEach(([k,f])=>a.addEventListener(k,f))}
    catch(e){if(dead)return;off(false);t0=0;if(step<3)ask(true,true);st.textContent='Audio ochilmadi. Internetni tekshirib, qayta bosing.';return}
    off(false);st.textContent='';if(D.hidden){if(step<3)ask(true);return}start()}
  function play(){rate=step===1?.85:1;stop();if(A)start();else load()}
  function to(k){step=k;show();ask(false);play()}
  /* the second tap of a quick double tap: a step that has just begun is not skipped */
  const soon=()=>busy||Date.now()-t0<700;
  go.onclick=()=>{if(soon())return;if(step===3)close();else if(tap)play();else if(step===2){stop();reason()}else to(step+1)};
  two.onclick=()=>{if(soon())return;if(lost)reason();else play()};
  /* out of sight: silence */
  const away=()=>{if(D.hidden&&on)halt()};D.addEventListener('visibilitychange',away);
  function close(){if(dead)return;stop();dead=true;if(A)HEAR.forEach(([k,f])=>A.removeEventListener(k,f));D.removeEventListener('visibilitychange',away);removeEventListener('keydown',key,true);root.remove();if(was&&was.isConnected)was.focus({preventScroll:true});if(o.onClose)o.onClose(step)}
  const key=e=>{if(D.querySelector('dialog[open]'))return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(big)shut();else close()}else if(e.key==='Tab'){if(big){e.preventDefault();return}const F=[x,pic,go,two].filter(b=>b&&!b.hidden),i=F.indexOf(D.activeElement);e.preventDefault();F[(i+(e.shiftKey?F.length-1:1)+F.length)%F.length].focus()}};
  addEventListener('keydown',key,true);x.onclick=close;
  /* a tap beside the window: down and up there. Closed at the finger's touch, the rest of the tap would press what lies under it: a phone sends the click after the finger, to what is there then */
  root.addEventListener('pointerdown',e=>{dark=e.target===root&&Date.now()-born>700});root.addEventListener('pointerup',e=>{if(e.target!==root)dark=false});root.addEventListener('click',e=>{if(dark&&e.target===root)close()});
  show();sheet(false);go.focus({preventScroll:true});if(!calm()&&box.animate)box.animate([{transform:'translateY(40px)',opacity:0},{transform:'none',opacity:1}],{duration:260,easing:'cubic-bezier(.16,1,.3,1)'});
  to(0);return {close}}
