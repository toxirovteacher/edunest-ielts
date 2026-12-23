/* ---------- eshit: hear that place again (IELTS - WORK - JS, the big night, 23.12.2026; the idea and the four steps: 3 MAIN PLATFORMS' demo test-copies/eshit) ----------
   A wrong Listening answer plays only its own few seconds: first the sound alone, then slower (the voice does not sound lower), then with the words, each one the moment it is
   said, then why. The ear works first; other sites show the text at once. Every word of the place is a piece of ice as long as the word lasts: blank at first, written when its
   turn comes, the answer green, the tempting words amber. No imports, no globals. o = {n: the question, d: {at: [from, to], w: [[from, to, word], …], sp: [words where another
   speaker begins], good: [first, last], bad, name, why} (seconds in the test's own audio; ielts-<id>-tw, IELTS materials), key: the right answer, said: the student's answer,
   audio(progress) → Promise<address>, calm, onPlay(on), onClose()} → {close()} */
const WAY=['Ovoz','Sekin','So‘zlar','Sabab'];
/* the state of every word at the second t (server/test/unit/eshit_test.mjs): '' not said yet | 'on' | 'now' */
export const eshitAt=(w,t)=>w.map(x=>t<x[0]-.03?'':t<x[1]+.06?'now':'on');
export function eshit(o){const D=document,d=o.d,E=(t,c,x)=>{const e=D.createElement(t);if(c)e.className=c;if(t==='button')e.type='button';if(x!=null)e.textContent=x;return e},calm=()=>!!(typeof o.calm==='function'?o.calm():o.calm),was=D.activeElement;
  const root=E('div','es'),box=E('div','es-b'),x=E('button','es-x'),t=E('p','es-t'),way=E('ol','es-way'),W=E('div','es-w'),why=E('div','es-why'),mid=E('div','es-mid'),go=E('button','es-go','Tinglash'),two=E('button','es-2','Yana eshitish'),st=E('p','es-st');
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',o.n+'-savol: shu joyni eshitish');x.setAttribute('aria-label','Yopish');why.setAttribute('role','status');st.setAttribute('role','status');W.lang='en';W.setAttribute('aria-hidden','true');
  t.append(E('b','',o.n+'-savol'),E('span','',`Faqat shu ${Math.max(1,Math.round(d.at[1]-d.at[0]))} soniya`));way.append(...WAY.map(s=>E('li','',s)));
  const inn=(r,i)=>Array.isArray(r)&&i>=r[0]&&i<=r[1],P=d.w.map((w,i)=>{const e=E('span','es-p'+(inn(d.good,i)?' good':inn(d.bad,i)?' bad':''),w[2]);e.style.setProperty('--d',Math.max(.12,w[1]-w[0]).toFixed(2));if(i&&(d.sp||[]).includes(i))W.append(E('i','es-br'));W.append(e);return e});
  mid.append(W,why);box.append(t,x,way,mid,st,go,two);root.append(box);D.body.append(root);
  let step=0,A=null,raf=0,dead=false,done=false,seq=0;const show=()=>{root.dataset.step=step;[...way.children].forEach((e,i)=>{e.className=i<step?'was':i===step?'now':'';if(i===step)e.setAttribute('aria-current','step');else e.removeAttribute('aria-current')});if(step>1)W.removeAttribute('aria-hidden')};
  const paint=s=>{const S=eshitAt(d.w,s);P.forEach((e,i)=>{e.classList.toggle('on',S[i]!=='');e.classList.toggle('now',S[i]==='now')});
    /* a long place (sixty words) on a small phone: the words move by themselves, the buttons stay */
    if(mid.scrollHeight>mid.clientHeight+2){const i=s<0?0:s>1e8?-1:S.lastIndexOf('now');if(i>=0){const e=P[i],y=e.offsetTop-mid.offsetTop;if(y<mid.scrollTop||y+e.offsetHeight*2>mid.scrollTop+mid.clientHeight)mid.scrollTop=y-8}}};
  const stop=()=>{seq++;cancelAnimationFrame(raf);if(A&&!A.paused){A.pause()}if(o.onPlay)o.onPlay(false)};
  function reason(){if(step===3)return;step=3;show();paint(1e9);why.replaceChildren(E('h3','',d.name||'Javob shu joyda edi'));if(d.why)why.append(E('p','',d.why));const k=E('p','es-k','Javob: ');k.append(E('b','',o.key));why.append(k);go.textContent='Tushundim';why.scrollIntoView({block:'nearest'})}
  /* the seconds of the place, once; the picture follows the player's own clock */
  async function play(rate){stop();const me=seq;st.textContent='';if(!A){st.textContent='Audio yuklanmoqda…';try{const u=await o.audio(p=>{if(!dead)st.textContent='Audio yuklanmoqda… '+Math.round(p*100)+'%'});if(dead||me!==seq)return;A=new Audio(u);A.preload='auto';['preservesPitch','mozPreservesPitch','webkitPreservesPitch'].forEach(k=>{if(k in A)A[k]=true});await new Promise((ok,no)=>{if(A.readyState>0)ok();else{A.addEventListener('loadedmetadata',ok,{once:true});A.addEventListener('error',()=>no(new Error('audio')),{once:true})}})}catch(e){if(!dead){A=null;st.textContent='Audio ochilmadi. Internetni tekshirib, qayta bosing.'}return}if(dead||me!==seq)return;st.textContent=''}
    paint(-1);A.playbackRate=rate;A.currentTime=d.at[0];if(A.seeking)await new Promise(r=>{A.addEventListener('seeked',r,{once:true});setTimeout(r,1500)});if(dead||me!==seq)return;
    try{await A.play()}catch(e){if(!dead&&me===seq){st.textContent='Tinglash uchun tugmani bosing.'}return}if(dead||me!==seq){return}if(o.onPlay)o.onPlay(true);
    (function f(){if(dead||me!==seq)return;const s=A.currentTime;paint(s);if(s>=d.at[1]||A.ended){A.pause();if(o.onPlay)o.onPlay(false);paint(1e9);if(step===2)reason();return}raf=requestAnimationFrame(f)})()}
  const next=['Sekinroq','So‘zlari bilan','Sababini ko‘rish'];
  function to(k){step=k;show();go.textContent=next[k];play(k===1?.75:1)}
  go.onclick=()=>{if(step===3){close();return}if(!done){done=true;to(0);two.hidden=false;return}if(step===2){stop();reason();return}to(step+1)};
  two.onclick=()=>{play(step===1?.75:1)};two.hidden=true;
  function close(){if(dead)return;stop();dead=true;removeEventListener('keydown',key,true);root.remove();if(was&&was.isConnected)was.focus({preventScroll:true});if(o.onClose)o.onClose(step)}
  const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}else if(e.key==='Tab'){const F=[x,go,two].filter(b=>!b.hidden),i=F.indexOf(D.activeElement);e.preventDefault();F[(i+(e.shiftKey?F.length-1:1)+F.length)%F.length].focus()}};
  addEventListener('keydown',key,true);x.onclick=close;root.addEventListener('pointerdown',e=>{if(e.target===root)close()});
  show();go.focus({preventScroll:true});if(!calm()&&box.animate)box.animate([{transform:'translateY(40px)',opacity:0},{transform:'none',opacity:1}],{duration:260,easing:'cubic-bezier(.16,1,.3,1)'});
  /* pressed just now: it plays at once (a browser that says no keeps the red button) */
  done=true;two.hidden=false;to(0);return {close}}
