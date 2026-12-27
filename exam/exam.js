/* EDUNEST IELTS · an exam by link (27.12.2026): one sitting, Listening (the teacher plays the recording in the room) → Reading (60 min)
   → Writing Task 1 (20 min). Not part of the platform and not linked from it: its own folder (exam/), its own server function (exam),
   its own keys on the device (edunest_exam:). No answer key exists here or on the server and no mark is shown: the answers go to the
   teacher's Telegram, who checks them. The look, the highlighter and the watermark are the test player's own (js/test.js, 26.12.2026).
   Sources and the builder: the project folder edunest-ielts/exam-build (never in this repository: it is public). */
(()=>{'use strict';
const API='https://tuffyskazbkbezsghgtk.supabase.co/functions/v1/exam';
const Q0=new URLSearchParams(location.search),EID=/^[a-z0-9]{1,20}$/.test(Q0.get('e')||'')?Q0.get('e'):'e1',TEST=Q0.get('test')==='1';
/* ?phone=1: the page as a phone shows it, on a computer (for checking) */
if(Q0.get('phone')==='1'){Q0.delete('phone');document.body.innerHTML='<iframe title="Telefon" style="display:block;margin:0 auto;width:390px;height:100vh;border:0;border-left:1px solid #ccc;border-right:1px solid #ccc" src="?'+Q0+'"></iframe>';return}
/* ?s=l | r | w: only that section, by its own link (27.12.2026, his "give me the links for the listening, for the reading, for the writing") */
const ONE={l:'L',r:'R',w:'W'}[Q0.get('s')]||'',SN={L:'Listening',R:'Reading',W:'Writing Task 1'};
const ST='edunest_exam:'+EID+(ONE?':'+ONE:'')+(TEST?':test':'')+':',LOGO='../img/logo.png';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mem={};   /* a device that refuses to keep anything: the exam still runs from memory */
const ls={get:k=>{try{const v=localStorage.getItem(ST+k);return v==null?(mem[k]==null?null:mem[k]):v}catch(e){return mem[k]==null?null:mem[k]}},
  set:(k,v)=>{if(v==null)delete mem[k];else mem[k]=v;try{v==null?localStorage.removeItem(ST+k):localStorage.setItem(ST+k,v);return true}catch(e){return false}}};
const IC={gear:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',full:'<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',prev:'<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',next:'<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',grid:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/></svg>'};
const MIN=60000;
let DOC=null,R=null,K='',D=null,tk=0,shown='';   /* R = this student's exam on this device; K = 'L' | 'R'; D = DOC[K] */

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

/* ---------- the exam kept on this device ---------- */
const uuid=()=>{try{return crypto.randomUUID()}catch(e){const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)}};
const save=()=>{if(R)ls.set('run',JSON.stringify(R))};
function load(){try{const o=JSON.parse(ls.get('run')||'null');return o&&o.v===1&&o.sid&&o.A?o:null}catch(e){return null}}
const fresh=(name,grp)=>({v:1,sid:uuid(),name,grp,step:ONE&&ONE!=='L'?ONE+'0':'L',A:{L:{},R:{}},F:{L:{},R:{}},W:'',t0:Date.now(),t1:0,Re:0,We:0,lv:0,part:0,cur:0});
const EXAM=()=>!!R&&/^[LRW]$/.test(R.step)&&!$('#exam').classList.contains('hide');

/* ---------- small screens, dialogs ---------- */
function toast(m,ms){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),ms||2600)}
const brand=()=>`<div class="brand"><img src="${LOGO}" alt=""><span>EDUNEST<small>IELTS imtihoni</small></span></div>${TEST?'<p class="tst">SINOV · TEST</p>':''}`;
function screen(html){clearInterval(tk);$('#exam').classList.add('hide');$('#exam').innerHTML='';const s=$('#screen');s.classList.remove('hide');s.innerHTML=`<div class="card">${brand()}${html}</div>`;scrollTo(0,0)}
let MF=null;
function modal(h,p,no,yes,fn){const m=$('#modal');MF=document.activeElement;m.innerHTML=`<div class="card" role="dialog" aria-modal="true"><h2>${h}</h2><p class="muted">${p}</p><div class="row2"><button class="btn line" id="mNo" type="button">${no}</button><button class="btn" id="mYes" type="button">${yes}</button></div></div>`;
  m.classList.remove('hide');m.onclick=e=>{if(e.target===m)unmodal()};$('#mNo').onclick=unmodal;$('#mYes').onclick=()=>{unmodal();fn()};$('#mNo').focus()}
function unmodal(){$('#modal').classList.add('hide');const f=MF;MF=null;if(f&&f.isConnected&&f.focus)f.focus()}
const timed=(p,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);return p(c.signal).finally(()=>clearTimeout(t))};
const post=(b,ms)=>timed(s=>fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({e:EID},b)),signal:s}).then(r=>r.json()),ms||25000);

/* ---------- start ---------- */
async function boot(){
  R=load();
  if(R&&R.step==='done'){doneScreen();return}
  if(R&&R.step==='send'){sendScreen();return}
  screen('<div class="spin"></div><p class="muted" style="text-align:center">Imtihon yuklanmoqda…</p>');
  let o=null;
  try{o=await timed(s=>fetch(API+'?action=open&e='+EID,{signal:s,cache:'no-store'}).then(r=>r.json()),20000)}catch(e){}
  if(o&&!o.ok&&o.error==='closed'&&!R){screen('<h1>Imtihon yopiq</h1><p class="muted">Bu imtihon hozir ochiq emas. Ustozingizdan so‘rang.</p>');return}
  if(o&&!o.ok&&o.error==='exam'){screen('<h1>Havola noto‘g‘ri</h1><p class="muted">Havolani ustozingizdan qayta so‘rang.</p>');return}
  if(o&&o.k){try{DOC=JSON.parse(new TextDecoder().decode(await decrypt(await fetchBin(EID),o.k)))}catch(e){}}
  if(!DOC){screen('<h1>Ochilmadi</h1><p class="muted">Internetni tekshiring va qayta urinib ko‘ring.'+(R?' Javoblaringiz shu qurilmada turibdi.':'')+'</p><button class="btn wide" id="again" type="button">Qayta urinish</button>');$('#again').onclick=()=>boot();return}
  R?resume():intro();
}
function intro(){
  const F={L:'<div><b>40</b><small>Listening savoli</small></div>',R:'<div><b>60</b><small>daqiqa Reading</small></div>',W:'<div><b>20</b><small>daqiqa Writing</small></div>'};
  screen(`<h1>${ONE?'IELTS '+SN[ONE]:'IELTS Exam'}</h1><p class="muted">${ONE?{L:'4 qism, 40 ta savol.',R:'3 ta matn, 40 ta savol, 60 daqiqa.',W:'Bitta topshiriq, 20 daqiqa, kamida 150 so‘z.'}[ONE]:'Listening, Reading va Writing Task 1. Hammasi bir o‘tirishda.'}</p>
   ${ONE?'':`<div class="facts">${F.L+F.R+F.W}</div>`}
   <form id="f" novalidate><label class="fl" for="nm">Ism va familiyangiz</label><input class="fi0" id="nm" maxlength="60" autocomplete="name" placeholder="Masalan: Ali Valiyev">
   <label class="fl" for="gr">Guruhingiz</label><input class="fi0" id="gr" maxlength="40" autocomplete="off" placeholder="Bilmasangiz, bo‘sh qoldiring">
   <p class="aerr hide" id="err" role="alert"></p>
   <ul class="rules">${!ONE||ONE==='L'?'<li><b>Listening:</b> audioni ustoz karnaydan qo‘yadi. Siz eshitib, javobni shu yerga yozasiz.</li>':''}${ONE?'':'<li>Bo‘limni tugatsangiz, unga qaytib bo‘lmaydi.</li>'}<li>Javoblaringiz yozilgan zahoti shu qurilmada saqlanadi.</li><li>Oxirida <b>«Topshirish»</b>ni bosing. Javoblar ustozga boradi.</li></ul>
   <button class="btn wide" id="go">${ONE&&ONE!=='L'?'Davom etish':'Imtihonni boshlash'}</button></form>`);
  $('#f').onsubmit=e=>{e.preventDefault();const n=$('#nm').value.replace(/\s+/g,' ').trim(),g=$('#gr').value.replace(/\s+/g,' ').trim(),er=$('#err');
    if(n.length<3||!/\p{L}{2}/u.test(n)){er.textContent='Ism va familiyangizni yozing.';er.classList.remove('hide');$('#nm').focus();return}
    HL.clear(ST+'hl:');R=fresh(n,g);Object.assign(R.A.R,(DOC.R&&DOC.R.fixed)||{});save();go()};
}
const STEP={L:'Listening',R:'Reading',W:'Writing',R0:'Reading',W0:'Writing'};
function resume(){
  if(ONE&&R.step==='R'&&R.Re<=Date.now()){finish(true);return}
  if(R.step==='R'&&R.Re<=Date.now()){R.step='W0';R.late=1;save()}
  if(R.step==='W'&&R.We<=Date.now()){finish(true);return}
  screen(`<h1>Davom ettirasizmi?</h1><p class="muted"><b>${esc(R.name)}</b>, siz ${STEP[R.step]} bo‘limidasiz. Javoblaringiz joyida.</p>
   <button class="btn wide" id="go" type="button">Davom ettirish</button><button class="lnk" id="oth" type="button">Men boshqa o‘quvchiman</button>`);
  $('#go').onclick=go;$('#oth').onclick=other;
}
function other(){const un=R.step!=='done';modal('Yangi o‘quvchi?',un?`<b>${esc(R.name)}</b>ning imtihoni shu qurilmadan o‘chadi. Faqat u bu yerda davom ettirmasa bosing.`:`<b>${esc(R.name)}</b>ning javoblari yuborilgan. Endi boshqa o‘quvchi boshlaydi.`,'Qaytish','Ha, yangi o‘quvchi',()=>{autosave(true);HL.clear(ST+'hl:');ls.set('run',null);R=null;boot()})}
function go(){R.step==='W'?writing():/0$/.test(R.step)?gate():part()}
/* between two sections: the clock starts only when the student presses the button */
function gate(){const r=R.step==='R0',late=R.late;
  screen(`${ONE?'':`<p class="okl">✓ ${r?'Listening':'Reading'} saqlandi${late?' (vaqt tugadi)':''}</p>`}<h1>${r?'Reading':'Writing Task 1'}</h1>
   <p class="muted">${r?'3 ta matn, 40 ta savol.':'Bitta topshiriq: diagrammani tasvirlab yozing, kamida 150 so‘z.'} Vaqt: <b>${r?DOC.R.min:DOC.W.min} daqiqa</b>. Vaqt tugmani bosganingizda boshlanadi.</p>
   <button class="btn wide" id="go" type="button">${r?'Readingni boshlash':'Writingni boshlash'}</button>`);
  $('#go').onclick=()=>{R.late=0;if(r){R.step='R';R.Re=Date.now()+DOC.R.min*MIN;R.part=0;R.cur=1}else{R.step='W';R.We=Date.now()+DOC.W.min*MIN}save();go()};
}

/* ---------- Listening and Reading: the test player's frame ---------- */
const A=()=>R.A[K],F=()=>R.F[K],ans=n=>String(A()[n]||'').trim()!=='',QT=40;
const top_=(tools)=>`<div class="top">${brand()}<span class="who"><b>${esc(R.name)}</b></span><div class="timer" id="timer"></div><div class="tools">${tools||''}<button class="ib" id="optsBtn" type="button" aria-label="Sozlamalar">${IC.gear}</button><button class="ib" id="fsBtn" type="button" aria-label="To‘liq ekran">${IC.full}</button></div></div>`;
function frame(html){$('#screen').classList.add('hide');const x=$('#exam');x.classList.remove('hide');x.innerHTML=html;
  $('#fsBtn').onclick=()=>{const d=document;d.fullscreenElement?d.exitFullscreen():d.documentElement.requestFullscreen&&d.documentElement.requestFullscreen().catch(()=>{})};
  if(!document.documentElement.requestFullscreen)$('#fsBtn').hidden=true;
  $('#optsBtn').onclick=e=>{e.stopPropagation();opts()};
  clearInterval(tk);tk=setInterval(tick,500);wakeOn()}
function part(){
  K=R.step;D=DOC[K];const L=K==='L';
  frame(`${top_()}<div class="ptitle" id="ptitle"></div>
   <div class="mtabs ${L?'hide':''}" id="mtabs"><button class="on" data-v="p" type="button">Passage</button><button data-v="q" type="button">Questions</button></div>
   <div class="body ${L?'':'split'}" id="body">${L?'':'<div class="pane passage" id="pp"></div><div class="divider" id="div" role="separator" aria-label="Resize"></div>'}<div class="pane qs" id="pq"></div></div>
   <div class="nav"><div class="parts" id="parts"></div><button type="button" class="tb" id="flag" aria-pressed="false"><span class="fi" aria-hidden="true">⚑</span><span>Belgilash</span></button>
     <button type="button" class="tb" id="xgrid" aria-label="Savollar">${IC.grid}<span>Savollar</span><b id="xgn"></b></button>
     <div class="arrows"><button class="ib" id="prev" type="button" aria-label="Oldingi savol">${IC.prev}</button><button class="ib" id="next" type="button" aria-label="Keyingi savol">${IC.next}</button></div><button class="submit" id="sub" type="button">${ONE?'Topshirish':'Tugatish'}</button></div>`);
  $('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);$('#flag').onclick=()=>{const n=R.cur;if(F()[n])delete F()[n];else F()[n]=1;save();paint()};
  $('#xgrid').onclick=qmap;$('#sub').onclick=endPart;
  $$('#mtabs button').forEach(b=>b.onclick=()=>tab(b.dataset.v));
  const d=$('#div');if(d){let on=false;d.onpointerdown=e=>{on=true;d.setPointerCapture(e.pointerId)};d.onpointerup=()=>on=false;
    d.onpointermove=e=>{if(!on)return;const r=$('#body').getBoundingClientRect();$('#body').style.setProperty('--left',Math.min(72,Math.max(28,(e.clientX-r.left)/r.width*100))+'%')}}
  $('#parts').innerHTML=D.parts.map((p,i)=>{const N=[];for(let q=p.from;q<=p.to;q++)N.push(q);
    return `<div class="part" data-i="${i}"><button data-p="${i}" type="button">${p.title}</button><span class="cnt" id="cnt${i}"></span><div class="nums">${N.map(q=>`<button class="num" type="button" data-n="${q}" aria-label="Question ${q}">${q}</button>`).join('')}</div></div>`}).join('');
  $$('#parts [data-p]').forEach(b=>b.onclick=()=>{show(+b.dataset.p)});$$('#parts .num').forEach(b=>b.onclick=()=>goQ(+b.dataset.n));
  const c=R.cur;show(R.part>=0&&R.part<D.parts.length?R.part:0);if(c>1)setTimeout(()=>{if(EXAM())goQ(c,false,true)},60);
  tick();
}
const tab=v=>{$$('#mtabs button').forEach(x=>x.classList.toggle('on',x.dataset.v===v));$('#body').classList.toggle('show-q',v==='q')};
const partOf=n=>D.parts.findIndex(p=>n>=p.from&&n<=p.to);
function show(i){const p=D.parts[i],was=shown;R.part=i;shown=K+i;
  $('#ptitle').innerHTML=`<b>${K==='L'?'LISTENING '+p.title.toUpperCase():'READING '+p.title.toUpperCase()}</b><span>${p.sub?esc(p.sub)+' · ':''}Questions ${p.from}–${p.to}</span>`;
  if($('#pp')){$('#pp').innerHTML=p.passage;$('#pp').scrollTop=0;wmark($('#pp'),R.name,'');if(was!==shown)tab('p')}
  $('#pq').innerHTML=p.questions;$('#pq').scrollTop=0;
  $$('.part').forEach(x=>x.classList.toggle('on',+x.dataset.i===i));
  if(!(R.cur>=p.from&&R.cur<=p.to))R.cur=p.from;
  $$('#pq input.gap').forEach(x=>{const n=x.dataset.q;x.maxLength=80;x.value=A()[n]||'';x.oninput=()=>{A()[n]=x.value;save();paint()};x.onfocus=()=>setCur(+n);
    x.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();step(1)}}});
  $$('#pq select[data-q]').forEach(x=>{const n=x.dataset.q;x.value=A()[n]||'';x.onchange=()=>{A()[n]=x.value;save();paint()};x.onfocus=()=>setCur(+n)});
  $$('#pq input[type=radio]').forEach(x=>{const n=x.name.slice(1);x.checked=A()[n]===x.value;x.onchange=()=>{A()[n]=x.value;save();setCur(+n);paint()}});
  const mp=$('#pq .map');if(mp)mp.onclick=()=>zoom(mp.innerHTML);
  save();paint();setCur(R.cur);HL.scan()}
const elFor=n=>$(`#pq [data-q="${n}"]`)||(($(`#pq input[name="q${n}"]`)||{closest:()=>null}).closest('[data-k=q]'));
function goQ(n,flash,quiet){const i=partOf(n);if(i<0)return;if(i!==R.part)show(i);if(innerWidth<=860&&K==='R'&&!(quiet&&n===D.parts[i].from))tab('q');
  const el=elFor(n);if(el){el.scrollIntoView({behavior:quiet?'auto':'smooth',block:'center'});
    if(!quiet&&el.matches('input.gap'))setTimeout(()=>el.focus({preventScroll:true}),250);
    if(flash){const b=el.closest('[data-k=q],[data-k=row],tr,p,li')||el;b.classList.add('xflash');setTimeout(()=>b.classList.remove('xflash'),1900)}}
  setCur(n);save()}
const step=d=>goQ(Math.min(QT,Math.max(1,(R.cur||1)+d)));
function setCur(n){R.cur=n;$$('.num').forEach(b=>b.classList.toggle('now',+b.dataset.n===n));flag()}
function flag(){const b=$('#flag');if(!b)return;const on=!!F()[R.cur];b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',R.cur+'-savolni belgilash')}
const count=()=>{let a=0;for(let q=1;q<=QT;q++)if(ans(q))a++;return a};
function paint(){$$('.num').forEach(b=>{const n=+b.dataset.n;b.classList.toggle('ans',ans(n));b.classList.toggle('fl',!!F()[n])});
  D.parts.forEach((p,i)=>{let c=0;for(let q=p.from;q<=p.to;q++)if(ans(q))c++;$('#cnt'+i).textContent=c+' of '+(p.to-p.from+1)});$('#xgn').textContent=count()+'/'+QT;flag()}
function qmap(){
  const a=count(),fl=Object.keys(F()).length,cell=n=>`<button type="button" class="qc${ans(n)?' an':''}${F()[n]?' fl':''}${n===R.cur?' now':''}" data-n="${n}" aria-label="${n}-savol: ${ans(n)?'javob berilgan':'bo‘sh'}">${n}</button>`;
  const d=document.createElement('div');d.className='ov qm';
  d.innerHTML=`<div class="md" role="dialog" aria-modal="true" aria-label="Savollar"><div class="qm-h"><h3>Savollar</h3><button type="button" class="qm-x" aria-label="Yopish">✕</button></div>
   <p class="qm-s">${a} / ${QT} javob · ${QT-a} ta bo‘sh${fl?' · '+fl+' ta belgilangan':''}</p><div class="qm-l"><span><i class="qc an"></i>javob berilgan</span><span><i class="qc"></i>bo‘sh</span><span><i class="qc fl"></i>belgilangan</span></div>
   <div class="qm-b">${D.parts.map((p,i)=>{const N=[];for(let q=p.from;q<=p.to;q++)N.push(q);return `<div class="qm-p${i===R.part?' on':''}"><b>${p.title}<em>${N.filter(ans).length}/${N.length}</em></b><div class="qm-g">${N.map(cell).join('')}</div></div>`}).join('')}</div>
   <p class="qm-tip">Raqamni bosing: o‘sha savolga o‘tasiz.</p></div>`;
  document.body.appendChild(d);const x=()=>d.remove();d.onclick=e=>{if(e.target===d)x()};d.querySelector('.qm-x').onclick=x;
  d.querySelectorAll('.qc[data-n]').forEach(b=>b.onclick=()=>{x();goQ(+b.dataset.n,true)})}
function endPart(){const m=QT-count(),L=K==='L';
  if(ONE){modal('Topshirasizmi?',(m?`<b>${m} ta savol</b> javobsiz qoldi. `:'Barcha savollarga javob berdingiz. ')+(L?'Audio tugagan bo‘lsagina bosing. ':'')+'Keyin javoblarni o‘zgartirib bo‘lmaydi.','Qaytish','Topshirish',()=>finish(false));return}
  modal(L?'Listening tugadimi?':'Readingni tugatasizmi?',(m?`<b>${m} ta savol</b> javobsiz qoldi. `:'Barcha savollarga javob berdingiz. ')+(L?'Audio tugagan bo‘lsagina bosing. ':'')+'Keyin bu bo‘limga qaytib bo‘lmaydi.','Qaytish','Ha, tugatdim',()=>closePart(false))}
function closePart(late){if(ONE){finish(late);return}$$('.ov').forEach(x=>x.remove());unmodal();R.step=K==='L'?'R0':'W0';R.late=late?1:0;R.part=0;R.cur=0;save();autosave(true);gate()}

/* ---------- Writing ---------- */
const wc=t=>(String(t||'').match(/[\p{L}\p{N}'’‘-]+/gu)||[]).length;
function writing(){const w=DOC.W;K='';
  frame(`${top_()}<div class="ptitle wt"><b>WRITING TASK 1</b><span class="wn" id="wn"></span></div>
   <div class="body split wr" id="body"><div class="pane passage" id="pp"><p class="gi">${esc(w.intro)}</p><div class="tk"><p>${esc(w.prompt)}</p><p>${esc(w.end)}</p></div><p class="gi">${esc(w.write)}</p><button class="pic" id="pic" type="button" aria-label="Rasmni kattalashtirish"><img src="${w.img}" alt="${esc(w.alt)}"><small>Kattalashtirish uchun rasmni bosing</small></button></div>
   <div class="divider" id="div"></div><div class="pane qs" id="pq"><textarea id="tx" class="tx" maxlength="12000" spellcheck="false" autocorrect="off" autocapitalize="sentences" autocomplete="off" placeholder="Shu yerga ingliz tilida yozing…" aria-label="Writing Task 1"></textarea></div></div>
   <div class="nav"><span class="sv">Yozganingiz saqlanib boradi</span><button class="submit" id="sub" type="button">Topshirish</button></div>`);
  const tx=$('#tx'),upd=()=>{const n=wc(tx.value),e=$('#wn');e.textContent=n+' / '+w.minw+' so‘z'+(n>=w.minw?' ✓':'');e.classList.toggle('ok',n>=w.minw);if(innerWidth<=860){const p=$('#body'),y=p.scrollTop;tx.style.height='auto';tx.style.height=Math.max(260,tx.scrollHeight+30)+'px';p.scrollTop=y}else tx.style.height=''};
  tx.value=R.W;tx.oninput=()=>{R.W=tx.value;save();upd()};addEventListener('resize',()=>{if(tx.isConnected)upd()});upd();
  $('#pic').onclick=()=>zoom(`<img src="${w.img}" alt="">`);
  const d=$('#div');let on=false;d.onpointerdown=e=>{on=true;d.setPointerCapture(e.pointerId)};d.onpointerup=()=>on=false;
  d.onpointermove=e=>{if(!on)return;const r=$('#body').getBoundingClientRect();$('#body').style.setProperty('--left',Math.min(72,Math.max(28,(e.clientX-r.left)/r.width*100))+'%')};
  $('#sub').onclick=()=>{const n=wc(R.W);modal('Imtihonni topshirasizmi?',(n<w.minw?`Siz <b>${n} so‘z</b> yozdingiz, kamida ${w.minw} kerak. `:`Siz ${n} so‘z yozdingiz. `)+'Topshirgandan keyin hech narsani o‘zgartirib bo‘lmaydi.','Qaytish','Topshirish',()=>finish(false))};
  tick()}
function zoom(h){const d=document.createElement('div');d.className='ov zm';d.innerHTML=`<div class="zmw">${h}</div><button type="button" class="qm-x" aria-label="Yopish">✕</button>`;document.body.appendChild(d);
  d.querySelector('.qm-x').onclick=()=>d.remove();d.onclick=e=>{if(e.target===d)d.remove()}}

/* ---------- the clock ---------- */
let warned={};
function tick(){const t=$('#timer');if(!t||!R)return;
  if(R.step==='L'){t.textContent='Listening';t.classList.add('nt');return}
  const end=R.step==='R'?R.Re:R.We,left=Math.max(0,Math.round((end-Date.now())/1000));
  t.textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');t.classList.toggle('warn',left<=300);
  [[600,'10 daqiqa'],[300,'5 daqiqa'],[60,'1 daqiqa']].forEach(([s,x])=>{const k=R.step+s;if(left<=s&&left>s-30&&!warned[k]){warned[k]=1;toast(x+' qoldi.',5000)}});
  if(left<=0){clearInterval(tk);R.step==='R'?closePart(true):finish(true)}}

/* ---------- sending ---------- */
const arr=o=>{const a=[];for(let q=1;q<=QT;q++)a.push(String(o[q]||'').trim().slice(0,120));return a};
const pack=fin=>({action:'submit',fin:!!fin,sid:R.sid,name:R.name,grp:R.grp,L:arr(R.A.L),R:arr(R.A.R),W:R.W,part:ONE,lv:R.lv,t0:R.t0,t1:R.t1||Date.now(),step:R.step,test:TEST});
/* a quiet copy on the server once a minute and after each section: a phone that dies takes nothing with it */
let last='';
function autosave(now){if(!R||/^(send|done)$/.test(R.step))return;const b=pack(false),k=JSON.stringify([b.sid,b.L,b.R,b.W,b.step]);if(k===last)return;last=k;post(b,15000).then(j=>{if(!j||!j.ok)last=''}).catch(()=>{last=''})}
setInterval(()=>autosave(),60000);
function finish(late){$$('.ov').forEach(x=>x.remove());unmodal();clearInterval(tk);wakeOff();R.step='send';R.t1=Math.min(Date.now(),R.We||R.Re&&ONE&&R.Re||Date.now());R.late=late?1:0;save();sendScreen()}
let busy=false,tries=0,rt=0;
function sendScreen(){
  screen(`<h1>Javoblar yuborilmoqda…</h1><div id="sb"><div class="spin"></div></div>`);
  tries=0;send()}
function sendFail(){const b=$('#sb');if(!b)return;b.previousElementSibling.textContent='Hali yuborilmadi';
  b.innerHTML=`<p class="aerr" role="alert">Internet yo‘q yoki sekin. Javoblaringiz shu qurilmada turibdi.</p><p class="muted"><b>Bu sahifani yopmang.</b> Internet kelishi bilan o‘zi yuboriladi.</p>
   <button class="btn wide" id="rs" type="button">Hozir qayta yuborish</button><button class="lnk" id="cp" type="button">Javoblarimni nusxalash</button>`;
  $('#rs').onclick=()=>{$('#rs').disabled=true;$('#rs').textContent='Yuborilmoqda…';clearTimeout(rt);send()};
  $('#cp').onclick=async()=>{const p=pack(true),t=`${R.name}${R.grp?' · '+R.grp:''}`+[['L','LISTENING',p.L],['R','READING',p.R],['W','WRITING TASK 1',p.W]].filter(x=>!ONE||x[0]===ONE).map(x=>'\n\n'+x[1]+'\n'+(Array.isArray(x[2])?x[2].map((v,i)=>(i+1)+'. '+(v||'—')).join('\n'):x[2])).join('');
    try{await navigator.clipboard.writeText(t);toast('Nusxalandi. Uni ustozga Telegramda yuborishingiz mumkin.',5000)}catch(e){toast('Nusxalab bo‘lmadi. Sahifani ochiq qoldiring.',4000)}}}
async function send(){if(busy||!R||R.step!=='send')return;busy=true;let j=null;
  try{j=await post(pack(true),30000)}catch(e){}
  busy=false;if(!R||R.step!=='send')return;
  if(j&&j.ok){R.step='done';R.at=Date.now();save();doneScreen();return}
  tries++;sendFail();clearTimeout(rt);rt=setTimeout(send,Math.min(30000,3000*2**Math.min(tries-1,4)))}
addEventListener('online',()=>{if(R&&R.step==='send'){clearTimeout(rt);send()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&R&&R.step==='send'){clearTimeout(rt);send()}});
function doneScreen(){const d=new Date(R.at||R.t1);
  screen(`<div class="big">✓</div><h1 style="text-align:center">Javoblaringiz yuborildi</h1><p class="muted" style="text-align:center"><b>${esc(R.name)}</b>, imtihon tugadi (${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}). Ustozingiz tekshirib, natijangizni o‘zi aytadi.</p><button class="lnk" id="oth" type="button">Boshqa o‘quvchi topshiradi</button>`);
  $('#oth').onclick=other}

/* ---------- the page ---------- */
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()});
['copy','cut'].forEach(v=>document.addEventListener(v,e=>{const a=document.activeElement;if(!(a&&a.matches('input,textarea')))e.preventDefault()}));
HL.init({ns:ST,root:'#exam',key:()=>EXAM()&&/^[LR]$/.test(K)?ST+'hl:'+K+R.part:null,units:'#pp h3,#pp p,#pq [data-k=gtitle],#pq p,#pq [data-k=qtext],#pq li,#pq [data-k=row],#pq td,#pq th',
  out:'.nav',skip:'.qnum,.bonus,.map',top:()=>{const b=$('#body');return b?b.getBoundingClientRect().top:0},bottom:()=>{const n=$('#exam .nav');return n?Math.max(0,innerHeight-n.getBoundingClientRect().top):0}});
const fsz=()=>{const v=ls.get('fs');return ['15','17','19','22'].includes(v)?v:'17'};
function look(){document.documentElement.style.setProperty('--fs',fsz()+'px');document.body.classList.toggle('dark',ls.get('dark')==='1');if($('#pp')&&K==='R'&&R)wmark($('#pp'),R.name,'')}
function opts(){let o=$('#opts');if(o){o.remove();return}o=document.createElement('div');o.className='opts';o.id='opts';const f=fsz(),k=document.body.classList.contains('dark');
  o.innerHTML=`<h4>Harf o‘lchami</h4><div class="seg">${[['15','A−'],['17','A'],['19','A+'],['22','A++']].map(([v,l])=>`<button type="button" data-fs="${v}" class="${f===v?'on':''}">${l}</button>`).join('')}</div><h4>Ko‘rinish</h4><div class="seg"><button type="button" data-c="0" class="${k?'':'on'}">Yorug‘</button><button type="button" data-c="1" class="${k?'on':''}">Qorong‘i</button></div>`;
  document.body.appendChild(o);o.onclick=e=>{e.stopPropagation();const b=e.target.closest('button');if(!b)return;if(b.dataset.fs)ls.set('fs',b.dataset.fs);else ls.set('dark',b.dataset.c);look();opts();opts()}}
document.addEventListener('click',()=>{const o=$('#opts');if(o)o.remove()});
look();
/* leaving the page while a section runs is counted (as in the platform's tests) and told to the teacher; nothing is locked */
document.addEventListener('visibilitychange',()=>{if(!EXAM())return;if(!document.hidden){wakeOn();return}R.lv=(R.lv||0)+1;save()});
addEventListener('beforeunload',e=>{if(EXAM()||(R&&R.step==='send')){save();e.preventDefault();e.returnValue=''}});
let WK=null;
function wakeOn(){if(!EXAM()||(WK&&!WK.released))return;try{navigator.wakeLock.request('screen').then(s=>{WK=s},()=>{})}catch(e){}}
function wakeOff(){const s=WK;WK=null;try{if(s&&!s.released)s.release().catch(()=>{})}catch(e){}}
boot();
})();
