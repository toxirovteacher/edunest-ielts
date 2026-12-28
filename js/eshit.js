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
export function eshit(o){const D=document,d=o.d,sab=d.uz||d.why,E=(t,c,x)=>{const e=D.createElement(t);if(c)e.className=c;if(t==='button')e.type='button';if(x!=null)e.textContent=x;return e},calm=()=>!!(typeof o.calm==='function'?o.calm():o.calm),was=D.activeElement,nom=o.nom||o.n+'-savol';
  const root=E('div','es'),box=E('div','es-b'),x=E('button','es-x'),t=E('p','es-t'),way=E('ol','es-way'),W=E('div','es-w'),why=E('div','es-why'),mid=E('div','es-mid'),go=E('button','es-go','Tinglash'),two=E('button','es-2','Yana eshitish'),st=E('p','es-st');
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',nom+': shu joyni eshitish');x.setAttribute('aria-label','Yopish');why.setAttribute('role','status');st.setAttribute('role','status');W.lang='en';W.setAttribute('aria-hidden','true');
  t.append(E('b','',nom),E('span','',`Faqat shu ${Math.max(1,Math.round(d.at[1]-d.at[0]))} soniya`));way.append(...WAY.concat(sab?'Sabab':'Javob').map(s=>E('li','',s)));
  const inn=(r,i)=>Array.isArray(r)&&i>=r[0]&&i<=r[1],P=d.w.map((w,i)=>{const e=E('span','es-p'+(inn(d.good,i)?' good':inn(d.bad,i)?' bad':(Array.isArray(d.also)?d.also:[]).some(r=>inn(r,i))?' good':''),w[2]);e.style.setProperty('--d',Math.max(.12,w[1]-w[0]).toFixed(2));if(i&&(d.sp||[]).includes(i))W.append(E('i','es-br'));W.append(e);return e});
  mid.append(W,why);box.append(t,x,way,mid,st,go,two);root.append(box);D.body.append(root);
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
  function reason(){if(step===3)return;step=3;t0=Date.now();st.textContent='';show();ask(false);paint(1e9);why.replaceChildren(E('h3','',d.name||'Javob shu joyda edi'));if(sab)why.append(E('p','',sab));const k=E('p','es-k','Javob: ');k.append(E('b','',o.key));why.append(k);why.scrollIntoView({block:'nearest'})}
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
  function play(){rate=step===1?.75:1;stop();if(A)start();else load()}
  function to(k){step=k;show();ask(false);play()}
  /* the second tap of a quick double tap: a step that has just begun is not skipped */
  const soon=()=>busy||Date.now()-t0<700;
  go.onclick=()=>{if(soon())return;if(step===3)close();else if(tap)play();else if(step===2){stop();reason()}else to(step+1)};
  two.onclick=()=>{if(soon())return;if(lost)reason();else play()};
  /* out of sight: silence */
  const away=()=>{if(D.hidden&&on)halt()};D.addEventListener('visibilitychange',away);
  function close(){if(dead)return;stop();dead=true;if(A)HEAR.forEach(([k,f])=>A.removeEventListener(k,f));D.removeEventListener('visibilitychange',away);removeEventListener('keydown',key,true);root.remove();if(was&&was.isConnected)was.focus({preventScroll:true});if(o.onClose)o.onClose(step)}
  const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}else if(e.key==='Tab'){const F=[x,go,two].filter(b=>!b.hidden),i=F.indexOf(D.activeElement);e.preventDefault();F[(i+(e.shiftKey?F.length-1:1)+F.length)%F.length].focus()}};
  addEventListener('keydown',key,true);x.onclick=close;
  /* a tap beside the window: down and up there. Closed at the finger's touch, the rest of the tap would press what lies under it: a phone sends the click after the finger, to what is there then */
  root.addEventListener('pointerdown',e=>{dark=e.target===root&&Date.now()-born>700});root.addEventListener('pointerup',e=>{if(e.target!==root)dark=false});root.addEventListener('click',e=>{if(dark&&e.target===root)close()});
  show();go.focus({preventScroll:true});if(!calm()&&box.animate)box.animate([{transform:'translateY(40px)',opacity:0},{transform:'none',opacity:1}],{duration:260,easing:'cubic-bezier(.16,1,.3,1)'});
  to(0);return {close}}
