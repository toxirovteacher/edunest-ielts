/* ---------- «Ustozga yozish» (IELTS - TEACHER PANEL, 28.12.2026) ----------
   A student writes to the teacher: the message stands ready in a box, the student reads it, changes it and sends it in Telegram. This page sends nothing and keeps
   nothing. Two places: a quiet line under an opened explanation (yozQator) and the outlined button after the five questions, under the red «Natijani saqlash» (yozOch with yozBesh).
   No imports, no globals, no storage; loaded at the first press or with the explanation. In the message: only the test, the question's number and the student's own
   answer, never the right answer, a name, an id or a sign-in. The look: yozish.css. */

/* the address that is on the site already (body.html, lpWrite) */
export const YOZ_KIM='https://t.me/teachertx';
const line=(s,n)=>{s=String(s??'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1).trimEnd()+'…':s};

/* ---- the words ---- */
/* o = {test: 'Listening · Test 3', n: 14, mine: 'library'} or, for a card of the open five, {gap: its statement, mine} */
export function yozSavol(o){const m=line(o.mine,80),t=line(o.test,60).replace(/ · /g,' '),where=o.gap?`«5 savol»dagi savol: «${line(o.gap,160)}»`:`${t}, ${+o.n}-savol.`;
  return `Assalomu alaykum, ustoz! ${where}\n${m?`Mening javobim: ${m}.`:'Men bu savolga javob yozmaganman.'}\nShu savolda xato bormi?`}
/* res: ['ok' | 'no', …] of kartaRun, trap: the name of the trap (kartaTrap) or '' */
export function yozBesh(res,trap){const n=res.length,k=res.filter(x=>x==='ok').length,t=line(trap,60);
  const said=k===n?`${n} savolning hammasini topdim.`:k?`${n} savoldan ${k} tasini topdim${t?`, “${t}” tuzog‘iga tushdim`:''}.`:`${n} savolni ishlab ko‘rdim, hali birortasini topmadim.`;
  return `Assalomu alaykum, ustoz! ${said} ${k===n?'Endi nima qilay?':'Nimadan boshlay?'}`}
export const yozLink=text=>YOZ_KIM+'?text='+encodeURIComponent(text);

/* ---- the quiet line: a button to put under an explanation that is open; get() → the message, asked at the press ---- */
export function yozQator(get,D=document){const b=D.createElement('button');b.type='button';b.className='yz-line';b.textContent='Bu savolda xato bormi?';b.onclick=()=>yozOch(get(),b);return b}

/* where many explanations stand open at once (the review of a test): the line stands only in the box whose reason the student has just opened or pressed, and leaves
   the one before it; never beside every question */
export function yozBir(box,get){const D=box.ownerDocument,b=box.querySelector('.yz-line');if(b)return b;D.querySelectorAll('.yz-line').forEach(x=>x.remove());const n=yozQator(get,D);box.append(n);return n}

/* ---- the box ---- */
let open=null;
/* from: the button that was pressed; the focus goes back to it (Safari does not focus a pressed button) */
export function yozOch(text,from,D=document){
  if(open)return open;
  const E=(t,c,x)=>{const e=D.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e},was=from||D.activeElement;
  const d=E('dialog','yz'),h=E('h2','','Ustozga xabar'),p=E('p','yz-p','Xabar tayyor. Xohlasangiz, o‘zgartiring va Telegram’da yuboring.'),a=E('textarea','yz-t'),
    go=E('a','yz-go','Telegram’da ochish'),cp=E('button','yz-2','Nusxa olish'),x=E('button','yz-x'),st=E('p','yz-s','Telegram’da matn chiqmasa, nusxa oling va chatga qo‘ying.');
  h.id='yzH';d.setAttribute('aria-labelledby','yzH');a.setAttribute('aria-label','Xabar matni');a.rows=6;a.maxLength=600;a.value=text;cp.type=x.type='button';x.setAttribute('aria-label','Yopish');st.setAttribute('role','status');
  go.target='_blank';go.rel='noopener';   /* a real link: a browser inside an app lets it through where it stops window.open */
  const put=()=>{const v=a.value.trim();if(v){go.href=yozLink(v);go.removeAttribute('aria-disabled')}else{go.removeAttribute('href');go.setAttribute('aria-disabled','true')}cp.disabled=!v;cp.textContent='Nusxa olish'};
  const shut=()=>{if(open!==d)return;open=null;d.remove();if(was&&was.isConnected&&was.focus)was.focus({preventScroll:true})};
  a.oninput=put;x.onclick=()=>{if(d.close)d.close();shut()};   /* at once: the browser says «close» a moment later, and a quick second press would meet a box on its way out */
  d.onclose=shut;d.onclick=e=>{if(e.target===d)x.onclick()};
  d.onkeydown=e=>e.stopPropagation();   /* the keys of the page under it (Esc, arrows) are not meant here */
  cp.onclick=async()=>{const v=a.value.trim(),nav=D.defaultView.navigator;let ok=false;
    try{await nav.clipboard.writeText(v);ok=true}catch(e){a.focus();a.select();try{ok=D.execCommand('copy')}catch(e2){}}
    if(!d.isConnected)return;if(ok)cp.textContent='Nusxa olindi ✓';else{cp.textContent='Nusxa olish';a.focus();a.select()}
    st.textContent=ok?'Endi uni Telegram’da ustozga yuboring.':'Matn belgilandi: uni bosib turib, nusxa oling.'};
  put();d.append(x,h,p,a,go,cp,st);D.body.append(d);open=d;
  if(d.showModal)d.showModal();else d.setAttribute('open','');
  h.tabIndex=-1;h.focus({preventScroll:true});   /* not the text: on a phone the keyboard would cover the buttons */
  return d}
