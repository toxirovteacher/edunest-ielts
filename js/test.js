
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
  const r=await fetch(name+'.bin',{cache:'no-cache'});if(!r.ok)throw new Error('net');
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
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'');
const isAnswered=(A,n)=>String((A||{})[n]||'').trim()!=='';
function scoreAll(doc,A){
  A=A||{};const ok={};let raw=0;const N=doc.parts[doc.parts.length-1].to;
  for(let q=1;q<=N;q++)ok[q]=isAnswered(A,q)&&(doc.answers[q]||[]).some(a=>norm(a)===norm(A[q]));
  (doc.groups||[]).forEach(g=>{const ch=String(A[g.q[0]]||'').split('').slice(0,g.q.length);const k=ch.filter(c=>g.ans.includes(c)).length;g.q.forEach((q,i)=>ok[q]=i<k)});
  for(let q=1;q<=N;q++)if(ok[q])raw++;
  return {ok,raw,parts:doc.parts.map(p=>{let c=0;for(let q=p.from;q<=p.to;q++)if(ok[q])c++;return c})};
}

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
  r27:{file:'ielts-r27',kind:'reading',min:60,name:'December-January Prediction Test 27'}};
/* "Choose TWO/THREE" sets: one list of checkboxes, each correct letter = 1 mark in any order (DOC.groups: [{q:[11,12],ans:['E','C']}]) */
const GRP=()=>(DOC&&DOC.groups)||[];
const grpOf=n=>GRP().find(g=>g.q.includes(n));
/* BANDS, band(): shared/score.js */
/* the open test's number of questions (06.12.2026: the Dec–Jan Prediction tests 1–10 have 40–49) */
const QT=()=>DOC&&DOC.parts?DOC.parts[DOC.parts.length-1].to:40;
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input'))e.preventDefault()});
['copy','cut'].forEach(ev=>document.addEventListener(ev,e=>{if(!(document.activeElement&&document.activeElement.matches('input.gap')))e.preventDefault()}));

let S=null;try{S=JSON.parse(ls.get('session')||'null')}catch(e){}
/* test.html#l2 = the test; #l2/review = its latest saved attempt, read-only; #l2/redo = only that attempt's wrong questions (02.12.2026) */
const HP=location.hash.replace('#','').split('/'),TID=HP[0],MODE=HP[1]==='review'||HP[1]==='redo'?HP[1]:'';const T=TESTS[TID];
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
   SAVED = this result's save: 0 sending, 1 saved, -1 failed */
let ALL=[],V2=false,FL={},LAST=null,OPEN=new Set(),SAVED=0;

function toast(m,ms){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),ms||2600)}
function screen(html){$('#exam').classList.add('hide');const s=$('#screen');s.classList.remove('hide');s.innerHTML=`<div class="card">${html}</div>`}
function brandHTML(){return `<a class="brand" href="./#/me"><img src="${LOGO}" alt=""><span>EDUNEST<small>IELTS platformasi</small></span></a>`}
function fail(h,p,link,lt){screen(`${brandHTML()}<h1>${esc(h)}</h1><p class="muted">${esc(p)}</p><a class="btn" href="${link||'./#/login'}">${esc(lt||'Kirish')}</a>`)}

/* decrypt(buf, ik), fetchBin(name, onp): shared/crypt.js */

/* ---------- boot ---------- */
async function boot(){
  if(!T){fail('Test topilmadi','Havola noto‘g‘ri. Bosh sahifadan testni tanlang.','./#/me','Bosh sahifa');return}
  if(!S){fail('Avval kiring','Testni ishlash uchun Telegram orqali kiring — 10 soniya.','./#/login','Telegram orqali kirish');return}
  /* api-ielts v2: imy = what ime gives + every own result with its saved answers (the result screen, review, redo); the old server
     (v1) answers imy with 'bad request': then ime, as before */
  const ask=a=>fetch(CLOUD_URL+'?'+new URLSearchParams({action:a,id:S.uid,t:S.t})).then(r=>r.json()).catch(()=>null);
  let me=await ask('imy');V2=!!(me&&me.ok);
  if(me&&me.ok===false&&me.error==='bad request')me=await ask('ime');
  if(!me){fail('Internet yo‘q','Ulanishni tekshirib, sahifani yangilang.','javascript:location.reload()','Qayta urinish');return}
  if(!me.ok||!me.ik){ls.set('session',null);fail('Qayta kiring','Kirish muddati tugagan. Telegram orqali qayta kiring.');return}
  IK=me.ik;USER=me.user;ALL=(me.results||[]).filter(r=>r&&r.test).sort((x,y)=>(y.at||0)-(x.at||0));
  try{DOC=JSON.parse(new TextDecoder().decode(await decrypt(await fetchBin(T.file),IK)))}catch(e){fail('Yuklanmadi','Testni ochib bo‘lmadi. Sahifani yangilang.','javascript:location.reload()','Qayta urinish');return}
  /* the number students see = the test's place among its skill in TESTS (1–9, as on the home page); the file and its id keep the pack's number;
     a test with its own name shows that name instead (02.12.2026: "December-January Prediction Test 27") */
  {const n=Object.keys(TESTS).filter(k=>TESTS[k].kind===T.kind).indexOf(TID)+1;if(n>0)DOC.title=String(DOC.title).replace(/Test \d+$/,T.name||'Test '+n)}
  document.title='EDUNEST IELTS · '+DOC.title;
  if(MODE){openSaved();return}
  const saved=loadState();
  intro(saved);
}
/* a test in progress on this device: {A, start, end, F (the flagged questions; a state saved by the old player has none)} */
const stKey=()=>'run:'+S.uid+':'+TID;
function saveState(){if(ui.mode!=='exam')return;ls.set(stKey(),JSON.stringify({A,start:ui.start,end:ui.end,free:ui.free?1:0,F:Object.keys(FL).map(Number).sort((x,y)=>x-y)}))}
function loadState(){try{const s=JSON.parse(ls.get(stKey())||'null');if(s&&s.end>Date.now())return s}catch(e){}return null}
const hlPre=()=>ST+'hl:'+S.uid+':'+TID+':';   /* the highlights of this test on this device: + the part's number */

function intro(saved){
  const L=T.kind==='listening',fr=saved?!!saved.free:retry();
  screen(`${brandHTML()}<h1>${esc(DOC.title)}</h1><p class="muted">${L?'Kompyuterdagi IELTS formatida: audio faqat bir marta eshittiriladi.':'Kompyuterdagi IELTS formatida: matn va savollar yonma-yon.'}</p>
   <div class="facts"><div><b>${DOC.parts.length}</b><small>${L?'qism':'matn'}</small></div><div><b>${QT()}</b><small>savol</small></div>${fr?'<div><b>∞</b><small>vaqt cheklanmagan</small></div>':`<div><b>${L?'~'+(T.min||35):'60'}</b><small>daqiqa</small></div>`}</div>
   <ul class="rules">${fr?`<li><b>Qayta urinish: vaqt cheklanmagan</b> — shoshilmang. Sarflagan vaqtingiz yozib boriladi va natijada ko‘rsatiladi${firstMins()?` (1-urinish: ${firstMins()} daqiqa)`:''}. Km faqat birinchi urinishda beriladi.</li>`:''}${L?'<li>Audio boshlangach to‘xtatib bo‘lmaydi — xuddi imtihondagidek.</li><li>Quloqchin taqing va ovoz balandligini tekshiring.</li>'+(fr?'':'<li>Audio tugagach, javoblarni tekshirish uchun 2 daqiqa beriladi.</li>')
     :(fr?'':'<li>Vaqt 60 daqiqa. Vaqt tugasa, test avtomatik topshiriladi.</li>')+'<li>Pastdagi raqamlar orqali istalgan savolga o‘tasiz.</li>'}
     <li>Matnni <b>belgilash</b> (highlight) mumkin: so‘zlarni belgilang va «Highlight»ni bosing (telefonda so‘zni bosib turing, keyin suring).</li>
     <li>Savolni <b>⚑</b> bilan belgilab qo‘yishingiz mumkin: «Savollar» oynasida bo‘sh va belgilangan savollar ko‘rinadi.</li>
     <li>Natija darhol chiqadi: band ball, sertifikat va har bir savolning to‘g‘ri javobi.</li></ul>
   ${L?'<div id="aload"><small class="muted" id="apct">Audio yuklanmoqda… 0%</small><div class="prog"><i id="abar"></i></div></div>':''}
   <button class="btn wide" id="go" ${L?'disabled':''}>${saved?'Testni davom ettirish':'Testni boshlash'}</button>
   ${saved?'<button class="btn line wide" id="restart" style="margin-top:10px">Boshidan boshlash</button>':''}`);
  $('#go').onclick=()=>start(saved);
  if(saved)$('#restart').onclick=()=>{ls.set(stKey(),null);start(null)};
  if(L)loadAudio();
}
/* the test's audio, decrypted on this device once (the exam, and review / redo when the student asks for it) */
async function getAudio(onp){if(!audioUrl){const raw=await decrypt(await fetchBin(DOC.audio,onp),IK);audioUrl=URL.createObjectURL(new Blob([raw],{type:'audio/mpeg'}))}return audioUrl}
async function loadAudio(){
  try{
    await getAudio(p=>{const v=Math.round(p*100);$('#abar').style.width=v+'%';$('#apct').textContent='Audio yuklanmoqda… '+v+'%'});
    audio=new Audio(audioUrl);audio.preload='auto';audio.addEventListener('play',()=>LSES.on());audio.addEventListener('pause',()=>{if(audio.paused&&![...document.querySelectorAll('audio')].some(a=>!a.paused))LSES.off()});   /* not in the page: its own listeners */
    await new Promise(r=>{audio.addEventListener('loadedmetadata',r,{once:true});setTimeout(r,4000)});
    $('#apct').textContent='Audio tayyor ✓';$('#go').disabled=false;
  }catch(e){$('#apct').textContent='Audio yuklanmadi. Sahifani yangilang.'}
}

/* ---------- exam ---------- */
function start(saved){
  const L=T.kind==='listening';FL={};ui.w={};ui.mode='exam';
  ui.free=saved?!!saved.free:retry();
  if(saved){A=saved.A||{};ui.start=saved.start;ui.end=saved.end;(Array.isArray(saved.F)?saved.F:[]).forEach(n=>{if(n>=1&&n<=QT())FL[n]=1})}
  else{A={};HL.clear(hlPre());ui.start=Date.now();ui.end=ui.start+(ui.free?30*864e5:(L?((audio&&isFinite(audio.duration)?audio.duration:1970)+DOC.review):DOC.minutes*60)*1000)}   /* a new attempt starts without highlights */
  saveState();
  shell();showPart(0);
  ui.tick=setInterval(tick,500);tick();
  if(L)playAudio();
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
  $('#sub').onclick=()=>ui.mode==='review'?location.href='./#/me':ui.mode==='redo'?check():ui.mode==='checked'?location.href='./#/me/xato':confirmSubmit();
  $$('#mtabs button').forEach(b=>b.onclick=()=>{$$('#mtabs button').forEach(x=>x.classList.toggle('on',x===b));$('#body').classList.toggle('show-q',b.dataset.v==='q')});
  const d=$('#div');if(d){let drag=false;d.onpointerdown=e=>{drag=true;d.setPointerCapture(e.pointerId)};d.onpointerup=()=>drag=false;
    d.onpointermove=e=>{if(!drag)return;const r=$('#body').getBoundingClientRect();const p=Math.min(72,Math.max(28,(e.clientX-r.left)/r.width*100));$('#body').style.setProperty('--left',p+'%')}}
}
function playAudio(){
  if(!audio)return;audio.volume=+($('#vol')?$('#vol').value:0.9);
  const el=(Date.now()-ui.start)/1000;
  if(el>0.5&&isFinite(audio.duration)){if(el>=audio.duration){ui.audioEnded=true;banner();return}audio.currentTime=el}
  audio.onended=()=>{ui.audioEnded=true;banner()};
  LSES.on();audio.play().catch(()=>{$('#ban').innerHTML='<div class="banner red" id="tap">Audioni boshlash uchun shu yerni bosing</div>';$('#tap').onclick=()=>{LSES.on();audio.play();$('#ban').innerHTML=''}});
  banner();
}
function banner(){if(T.kind!=='listening'||ui.mode!=='exam')return;$('#ban').innerHTML=ui.audioEnded?(ui.free?'<div class="banner">Audio tugadi. Vaqt cheklanmagan: javoblaringizni tekshirib, tayyor bo‘lsangiz «Submit»ni bosing.</div>':'<div class="banner">Audio tugadi. Javoblaringizni tekshirib chiqing — test vaqt tugaganda avtomatik topshiriladi.</div>'):''}
function tick(){
  if(ui.mode!=='exam')return;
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
  clearInterval(ui.tick);ui.mode='done';if(audio){audio.pause()}
  const {ok,raw,parts}=scoreAll(DOC,A);
  const b=band(T.kind,raw,QT()),mins=Math.round((Date.now()-ui.start)/60000);
  /* km (api-ielts v2, km.ts): 1 km per right answer on a test's FIRST attempt, and only with 20+ of the 40 answered (counted as the
     server counts: a non-empty answer); prev = the latest saved result of the same skill */
  let an=0;for(let q=1;q<=40;q++)if(A[q]!=null&&String(A[q]).trim()!=='')an++;
  RESULT={raw,band:b,ok,parts,mins,auto,an,secs:Math.round((Date.now()-ui.start)/1000),free:!!ui.free,first:!ALL.some(x=>x.test===TID),prev:ALL.find(x=>TESTS[x.test]&&TESTS[x.test].kind===T.kind)||null};
  ls.set(stKey(),null);SAVED=0;
  results2();save();
}
async function save(){const body={action:'ires',id:S.uid,t:S.t,test:TID,raw:RESULT.raw,band:RESULT.band,parts:RESULT.parts,mins:RESULT.mins,ans:A};
  for(let i=0;i<3;i++){try{const j=await fetch(CLOUD_URL,{method:'POST',body:JSON.stringify(body)}).then(r=>r.json());if(j.ok){SAVED=1;paintSaved();return}}catch(e){}await new Promise(r=>setTimeout(r,1500))}
  SAVED=-1;paintSaved()}
const savedTx=()=>SAVED>0?'Natija profilingizga saqlandi ✓':SAVED<0?'Natijani saqlab bo‘lmadi — internetni tekshiring.':'Natija saqlanmoqda…';
function paintSaved(){const s=$('#saved');if(s){s.textContent=savedTx();s.classList.toggle('bad',SAVED<0)}}
/* the next band up and how many more right answers it needs (null at the top band) */
function nextBand(k,raw){const b=band(k,raw,QT());for(let r=raw+1;r<=QT();r++){const x=band(k,r,QT());if(x>b)return {b:x,n:r-raw}}return null}
/* the result screen (as on Multi-Level): the band ring, what the next band needs, the parts (a tap opens that part's answers), the change
   against the last result of the same skill, km (api-ielts v2 only), then review / Xatolarim / certificate / home */
function results2(){
  const r=RESULT,L=T.kind==='listening',nx=nextBand(T.kind,r.raw);
  const msg=r.band>=7.5?'Ajoyib natija! Bu daraja ko‘plab universitetlar talabidan yuqori.':r.band>=6.5?'Yaxshi natija. Xatolarni tahlil qilsangiz, keyingi bosqichga yaqinsiz.':r.band>=5.5?'Yomon emas. Xatolaringizni javoblar bilan birga ko‘rib chiqing.':'Boshlanish nuqtasi shu. Xatolarni tahlil qilish — eng tez o‘sish yo‘li.';
  let pv='';if(r.prev&&isFinite(+r.prev.band)){const pb=+r.prev.band,d=Math.round((r.band-pb)*10)/10;
    pv=`<span class="pv${d>0?' up':d<0?' dn':''}">${d>0?'▲ +'+d.toFixed(1):d<0?'▼ −'+(-d).toFixed(1):'= 0'} · oldingi ${L?'Listening':'Reading'}: ${pb.toFixed(1)}</span>`}
  const rows=DOC.parts.map((p,i)=>{const of=p.to-p.from+1,k=r.parts[i]||0,pc=Math.round(k/of*100),c=pc>=80?'var(--ok)':pc>=50?'#D99A00':'var(--bad)';
    return `<button type="button" class="x2-pr" data-p="${i}"><span><b>${esc(p.title)}</b><small>${p.from}–${p.to}-savollar</small></span><span class="x2-pb"><i style="width:${pc}%;background:${c}"></i></span><em>${k}/${of}<small>${pc}%</small></em></button>`}).join('');
  const km=!V2?'':r.first?(r.an>=20?`<b>+${r.raw} km</b> Hafta poygasi va Umumiy marafonga qo‘shiladi.`:`Bu urinish uchun km berilmaydi: kamida 20 ta savolga javob berish kerak (${r.an} ta javob berildi).`):'Bu test uchun km faqat birinchi urinishda beriladi.';
  screen(`${brandHTML()}<h1>${esc(DOC.title)} — natija</h1>
    <div class="x2-hero"><div class="x2-ring" style="--p:${Math.round(r.band/9*100)}"><div><b>${r.band.toFixed(1)}</b><small>Band</small></div></div>
      <div class="x2-lv"><b>${r.raw} / ${QT()}</b><small>to‘g‘ri javob${r.auto?' · vaqt tugadi':''}</small>${pv}</div></div>
    <p class="x2-tm">⏱ Sarflangan vaqt: <b>${Math.floor(r.secs/60)} daqiqa ${r.secs%60} soniya</b>${r.free?' · vaqt cheklanmagan urinish':''}${r.free&&firstMins()?` · 1-urinish: ${firstMins()} daqiqa`:''}</p>
    <p class="x2-nx">${nx?`Band ${nx.b.toFixed(1)} uchun yana <b>${nx.n} ta</b> to‘g‘ri javob kerak.`:'Eng yuqori band: 9.0. Barakalla!'}</p>
    <p class="x2-msg">${msg}</p>
    <div class="x2-box"><h3>Qismlar bo‘yicha</h3>${rows}</div>
    ${km?`<p class="x2-km">${km}</p>`:''}
    <p class="saved${SAVED<0?' bad':''}" id="saved">${savedTx()}</p>
    <div class="row2"><button class="btn ink" id="rv">Javoblarni ko‘rib chiqish</button>${V2?'<a class="btn line" href="./#/me/xato">Xatolarim</a>':''}</div>
    <button class="btn wide certb" id="cert">Sertifikatni olish</button>
    <a class="btn line wide" href="./#/me">Bosh sahifa</a>
    ${L?'<p class="muted" style="font-size:14px;margin-top:14px">Maslahat: ko‘rib chiqishda audioni qayta tinglab, xato qilgan joylaringizni toping — bepul qo‘llanmadagi usul aynan shu.</p>':''}`);
  $('#screen .card').classList.add('res');
  $('#rv').onclick=()=>review(0);$('#cert').onclick=certificate;
  $$('#screen .x2-pr').forEach(b=>b.onclick=()=>review(+b.dataset.p));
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
  const d=new Date(),dt=String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear();
  x.fillStyle='#141B2D';x.font=F(700,40);x.fillText([`Band ${r.band.toFixed(1)}`,`To‘g‘ri javoblar: ${r.raw} / ${QT()}`,dt].join('   ·   '),W/2,1105);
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
function review(i){
  ui.mode='review';$('#screen').classList.add('hide');$('#exam').classList.remove('hide');
  $('#timer').textContent=RESULT.raw+' / '+QT()+' · Band '+RESULT.band.toFixed(1);$('#timer').classList.remove('warn');$('#ban').innerHTML='';
  $('#sub').textContent='Bosh sahifa';
  $('#rbar').innerHTML=`<div class="reviewbar"><span>Ko‘rib chiqish rejimi</span>${T.kind==='listening'&&audioUrl?`<audio controls src="${audioUrl}"></audio>`:''}<button class="btn ink" id="toRes">Natija</button></div>`;
  $('#toRes').onclick=()=>{const a=$('#rbar audio');if(a)a.pause();results2()};
  showPart(i||0);
}
/* test.html#<id>/review and #<id>/redo (from Xatolarim and the home page): the student's latest saved attempt of this test, whose answers
   api-ielts v2 sends. Review = read-only with the right answers; redo = only its wrong questions open, no timer, "Tekshirish" */
function openSaved(){
  const top=`${brandHTML()}<h1>${esc(DOC.title)}</h1>`,home='<a class="btn wide" href="./#/me">Bosh sahifa</a>';
  if(!V2){screen(`${top}<p class="muted">${MODE==='review'?'Javoblarni ko‘rib chiqish hozircha mavjud emas.':'Xatolar ustida ishlash hozircha mavjud emas.'}</p>${home}`);return}
  const R=ALL.find(x=>x.test===TID);
  if(!R){screen(`${top}<p class="muted">Bu testni hali ishlamagansiz.</p><a class="btn wide" href="test.html#${TID}">Testni boshlash</a>`);return}
  const ans=R.ans&&typeof R.ans==='object'?R.ans:{};
  if(!Object.keys(ans).length&&+R.raw>0){screen(`${top}<p class="muted">Bu urinishning javoblari saqlanmagan.</p>${home}`);return}
  LAST=R;A=Object.assign({},ans);const sc=scoreAll(DOC,A);
  if(MODE==='review'){
    RESULT={raw:+R.raw,band:+R.band,ok:sc.ok,parts:sc.parts};ui.mode='review';shell();
    $('#timer').textContent=R.raw+' / '+QT()+' · Band '+(+R.band).toFixed(1);
    /* answers cut when they were saved (very long ones): the missing ones show as not answered */
    savedBar('Ko‘rib chiqish',sc.raw<+R.raw?'Bu urinishning ba’zi javoblari saqlanmagan: ular “javob berilmagan” bo‘lib ko‘rinadi.':'',true);
    showPart(0);return}
  const wrong=[];for(let n=1;n<=QT();n++)if(!sc.ok[n])wrong.push(n);
  if(!wrong.length){screen(`${top}<p class="muted">Bu urinishda xato yo‘q. Barakalla!</p>${home}`);return}
  openRedo(wrong);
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
  $$('#pq input, #pq select').forEach(x=>x.disabled=true);
  GRP().forEach(g=>{const box=$(`#pq [data-grp="${g.q[0]}-${g.q[g.q.length-1]}"]`);if(!box)return;
    box.querySelectorAll('input[type=checkbox]').forEach(c=>{const l=c.closest('label');if(!l)return;
      if(g.ans.includes(c.value))l.classList.add('key-opt');else if(c.checked)l.classList.add('bad-opt')})});
  for(let n=DOC.parts[ui.part].from;n<=DOC.parts[ui.part].to;n++){
    if(grpOf(n))continue;
    const ok=RESULT.ok[n],key=DOC.answers[n][0];
    const g=$(`#pq input.gap[data-q="${n}"], #pq select[data-k=pick][data-q="${n}"]`);
    // a dropdown shows its key the way the option is written (Reading 2 keys are "VI", its options "vi")
    const kt=g&&g.tagName==='SELECT'?(([...g.options].find(o=>o.value&&norm(o.value)===norm(key))||{}).value||key):key;
    if(g){g.classList.add(ok?'ok-in':'bad-in');if(!ok&&!g.nextElementSibling?.classList?.contains('key'))g.insertAdjacentHTML('afterend',`<span class="key">${esc(kt)}</span>`);continue}
    const radios=$$(`#pq input[name="q${n}"]`);
    radios.forEach(r=>{const cell=r.closest('label')||r.closest('td');if(!cell)return;
      if(norm(r.value)===norm(key))cell.classList.add(cell.tagName==='TD'?'key-cell':'key-opt');
      else if(r.checked)cell.classList.add(cell.tagName==='TD'?'bad-cell':'bad-opt')});
  }
}
addEventListener('beforeunload',e=>{if(ui.mode==='exam'&&ui.start){saveState();e.preventDefault();e.returnValue=''}});
addEventListener('hashchange',()=>location.reload());
boot();
