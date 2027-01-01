/* ---------- ltahlil: «Listening tahlili», the analysis of one Listening test (IELTS - SITE & SERVER, 31.12.2026) ----------
   The test's own paper on a sheet of ice with the student's answers, each one a button: the ice cracks there, then the full scene (fx/joy.js) plays that place and says why. The teacher's approved private page
   (6-ielts-materials/work/listening-tahlil-all/page.html), with the student's own answers in the place of a sample. Opened by test.html#<id>/tahlil; the look: css/ltahlil.css, everything under .lt.
   No imports, no globals. ltahlil({root, name, parts, answers, groups, miss(B) → the missed places of the answers B (test.html joyMiss), q: the words file, own: the student's answers, fixed: [the marks repaired before], kit: joyKit,
   back: [address, words], calm(), sound(name, how strong), play(on), audio(progress) → Promise<address>, scene([{n, mark, said, fine}], {fixed(n), fly(selector, share)}) → Promise}) */

/* one part of the paper: what stands in every answer's place, and is it right exactly as the test itself marks it. mark: the number that is counted wrong for it (0: right) */
export function tahlilRows(p,B,{answers,groups,miss}){const M=new Map(miss(B).map(x=>[x.n,x])),R=[];
  for(let n=p.from;n<=p.to;n++){const x=M.get(n),set=(groups||[]).some(g=>g.q.includes(n));
    R.push(x?{n,said:String(x.said||'').trim(),ok:false,mark:x.mark}:{n,said:set?answers[n][0]:String(B[n]==null?'':B[n]).trim(),ok:true,mark:0})}
  return R}
/* where each part stands in the recording, in seconds: from a moment after the last answer before it to four seconds after its own last one. e 0: to the end of the recording */
export function tahlilTimes(parts,q){let end=0;const r=x=>Math.round(x*10)/10;
  return parts.map(p=>{const z=Object.keys(q).filter(n=>+n>=p.from&&+n<=p.to&&q[n].at).map(n=>q[n].at[1]),b=z.length?Math.max(...z):0,t={s:end?r(end+1.5):0,e:b?r(b+4):0};end=Math.max(end,b);return t})}

const svg=(v,d,c)=>`<svg viewBox="0 0 ${v} ${v}"${c?` class="${c}"`:''} aria-hidden="true"><path d="${d}"/></svg>`;
const TICK=svg(16,'M2.6 8.6 6.4 12.3 13.4 4.2'),CROSS=svg(16,'M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4'),PLAY=svg(24,'M7 4l14 8-14 8z'),STOP=svg(24,'M6 4h4v16H6zM14 4h4v16h-4z');
const mm=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'),same=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();

export function ltahlil(o){const doc=document,{cl,eo,f1,rng,el,outline,ice,rough,way,gap}=o.kit,X={answers:o.answers,groups:o.groups||[],miss:o.miss},TM=tahlilTimes(o.parts,o.q),still=()=>!!o.calm();
  const E=(t,c,x)=>{const e=doc.createElement(t);if(c)e.className=c;if(t==='button')e.type='button';if(x!=null)e.textContent=x;return e},root=o.root,grpOf=n=>X.groups.find(g=>g.q.includes(n)),can=n=>!!(o.q[n]&&o.q[n].w),key=n=>o.answers[n][0];
  root.classList.add('lt');root.innerHTML=`<div class="lt-main"><section class="lt-l"><div class="lt-top"><div class="lt-logo">EDUNEST</div><a class="lt-all"></a></div><p class="lt-test"></p><h1 class="lt-h" aria-live="polite"></h1><p class="lt-lead"></p><div class="lt-tabs"></div>
    <div class="lt-play" hidden><button type="button" class="lt-pb"></button><div class="lt-bar" role="slider" tabindex="0" aria-label="Audiodagi joy" aria-valuemin="0"><i></i></div><span class="lt-sec"></span></div><p class="lt-note" role="status"></p>
    <div class="lt-go"><button type="button" class="lt-red"></button><button type="button" class="lt-quiet"></button></div><button type="button" class="lt-link lt-every">Hammasini tahlil qilish</button><button type="button" class="lt-link lt-mine">Javoblarimga qaytish</button></section>
    <section class="lt-sheet" lang="en"><div class="lt-side"></div><div class="lt-face"><canvas></canvas></div><svg class="lt-cracks" aria-hidden="true"></svg><div class="lt-pad"></div></section></div>`;
  const $=c=>root.querySelector('.lt-'+c),H=$('h'),lead=$('lead'),tabs=$('tabs'),red=$('red'),quiet=$('quiet'),every=$('every'),mine=$('mine'),sheet=$('sheet'),pad=$('pad'),bar=$('bar'),pb=$('pb'),sec=$('sec'),note=$('note');
  $('all').href=o.back[0];$('all').textContent=o.back[1];$('test').textContent=o.name;

  /* ---- the answers. A: what stands on the paper now; FIX: the numbers repaired; MARK: for a place missed in the attempt, its number in Xatolarim; F: those repaired before or here. MODE of a part: own (the attempt), solve, new (solved again here) ---- */
  const MARK={},F=new Set(o.fixed||[]);o.parts.forEach(p=>tahlilRows(p,o.own,X).forEach(r=>{MARK[r.n]=r.mark}));
  let A={},FIX=new Set(),MODE=o.parts.map(()=>'own'),PT=0,OPEN=false,BUSY=false;
  const rows=()=>tahlilRows(o.parts[PT],A,X),nums=i=>{const p=o.parts[i],L=[];for(let n=p.from;n<=p.to;n++)L.push(n);return L};
  function repair(n,i=PT){const r=tahlilRows(o.parts[i],A,X).find(r=>r.n===n);if(!r||r.ok)return;FIX.add(n);const g=grpOf(n);if(!g){A[n]=key(n);return}
    const f=g.q[0],v=String(A[f]||'');A[f]=r.said?v.replace(r.said,key(n)):v+key(n)}
  const put=(i,from)=>nums(i).forEach(n=>{FIX.delete(n);if(from[n]!=null)A[n]=from[n];else delete A[n]}),own=(i,fixed)=>{put(i,o.own);if(fixed)nums(i).forEach(n=>{if(MARK[n]&&F.has(MARK[n]))repair(n,i)})};
  o.parts.forEach((p,i)=>own(i,true));
  const turn=(m,f)=>{f();MODE[PT]=m;draw();scrollTo(0,0)},back=()=>turn('own',()=>own(PT,true)),again=()=>turn('own',()=>own(PT,false)),solve=()=>turn('solve',()=>put(PT,{}));

  /* ---- the paper ---- */
  const btn=r=>{const b=E('button','lt-gap '+(r.ok?'ok':'no'));b.dataset.n=r.n;b.innerHTML=`<b>${r.n}</b><span></span>${r.ok?TICK:CROSS}`;b.children[1].textContent=r.said||'—';b.setAttribute('aria-label',`${r.n}: ${r.said||'javob yozilmagan'}, ${r.ok?'to‘g‘ri':'xato'}.${can(r.n)?' Shu joyni eshitish':''}`);b.lang='uz';
    if(can(r.n))b.onclick=()=>open([r.n]);else{b.disabled=true;b.title='Bu javobning joyi audioda belgilanmagan'}return b};
  function paper(solving,R){const p=o.parts[PT],t=doc.createElement('template');t.innerHTML=p.questions;const c=t.content,all=q=>[...c.querySelectorAll(q)],at=n=>R.find(r=>r.n===n);
    /* the words of the tests as they are printed, without what stands twice here: the button shows the number itself; a star alone on its line is a lost list mark */
    const texts=()=>{const w=doc.createTreeWalker(c,4),L=[];let x;while(x=w.nextNode())if(x.data.trim())L.push(x);return L},prev=i=>texts().filter(x=>x.compareDocumentPosition(i)&4).pop(),drop=x=>{let e=x.parentNode;x.remove();while(e&&e!==c&&!e.textContent.trim()&&!e.querySelector('input,select,img,button')&&!/^(TD|TH)$/.test(e.tagName)){const u=e.parentNode;e.remove();e=u}};
    texts().forEach(x=>{if(x.data.trim()==='*')drop(x)});
    all('table').forEach(x=>{const w=E('div','lt-tw');x.replaceWith(w);w.append(x)});
    all('input.gap,input[data-q],select[data-q]').forEach(i=>{const n=+i.dataset.q;const l=prev(i),own=!!l&&l.data.trim()===String(n);if(!solving){if(own)drop(l);const b=btn(at(n));i.replaceWith(b);if(b.nextSibling&&b.nextSibling.textContent.trim())b.parentNode.classList&&b.parentNode.classList.add('lt-run');return}
      i.className='lt-in';i.removeAttribute('style');if(!own&&i.tagName==='INPUT')i.placeholder=n;else i.removeAttribute('placeholder');i.value=A[n]||'';if(!i.getAttribute('aria-label'))i.setAttribute('aria-label',n+'-savol');i.autocomplete='off';i.setAttribute('autocapitalize','off');i.spellcheck=false;i.oninput=i.onchange=()=>{A[n]=i.value}});
    const N={};all('input[type=radio]').forEach(i=>(N[i.name]=N[i.name]||[]).push(i));
    Object.values(N).forEach(I=>{const n=+I[0].name.replace(/\D/g,'');if(solving){I.forEach(i=>{i.name='lt'+i.name;i.checked=i.value===A[n];i.onchange=()=>{A[n]=i.value}});return}
      const r=at(n),row=I[0].closest('tr'),q=I[0].closest('[data-k=q]'),b=btn(r);I.forEach(i=>{const l=i.closest('label')||i.parentElement,on=same(i.value,r.said);if(on)l.classList.add(r.ok?'lt-ok':'lt-no');if(row)i.replaceWith(E('span','',on&&!l.textContent.trim()?i.value:''));else i.remove()});
      if(row)row.cells[0].append(' ',b);else if(q){const z=q.querySelector('[data-k=opts]');z?z.before(b):q.append(b)}});
    all('[data-grp]').forEach(e=>{const g=grpOf(+e.dataset.grp.split('-')[0]);if(!g)return;const I=[...e.querySelectorAll('input')],f=g.q[0];
      if(solving){I.forEach(i=>{i.checked=String(A[f]||'').includes(i.value);i.onchange=()=>{const v=I.filter(x=>x.checked).map(x=>x.value);if(v.length>g.q.length){i.checked=false;return}A[f]=v.join('')}});return}
      I.forEach(i=>{if(String(A[f]||'').includes(i.value))(i.closest('label')||i.parentElement).classList.add(g.ans.includes(i.value)?'lt-ok':'lt-no');i.remove()});const w=E('div','lt-set');w.append(...g.q.map(n=>btn(at(n))));e.before(w)});
    pad.replaceChildren(E('h2','',p.sub||p.title),c);dress(1)}
  const set=(b,t,f)=>{b.textContent=t;b.hidden=!t;b.onclick=f||null};
  function draw(){const m=MODE[PT],solving=m==='solve',R=rows(),miss=R.filter(r=>!r.ok),bad=miss.filter(r=>can(r.n)),empty=miss.filter(r=>!r.said).length,f=R.filter(r=>FIX.has(r.n)).length,L=nums(PT),focus=tabs.contains(doc.activeElement);
    au.pause();note.textContent='';$('play').hidden=!solving;every.hidden=solving;mine.hidden=true;red.disabled=false;
    tabs.replaceChildren(...o.parts.map((p,i)=>{const b=E('button','','Part '+(i+1));b.setAttribute('aria-pressed',i===PT);b.onclick=()=>{if(BUSY||OPEN)return;PT=i;draw();scrollTo(0,0)};return b}));if(focus)tabs.children[PT].focus({preventScroll:true});paper(solving,R);
    if(solving){H.textContent='Tinglang va yozing';lead.textContent=`${L[0]}–${L[L.length-1]}-savollar. Audio shu qismdan boshlanadi.`;set(red,'Tekshirish',()=>{o.sound('crack',1);turn('new',()=>{})});set(quiet,'Javoblarimga qaytish',back);bring();return}
    if(!miss.length){H.textContent=f?'Hammasi tuzatildi':`${R.length} tadan ${R.length} ta`;lead.textContent=f?`${f} ta xato tuzatildi.`:'Istalgan javobni bosing va joyini eshiting.';set(red,'O‘zim yechaman',solve);m==='new'?set(quiet,'Javoblarimga qaytish',back):set(quiet,f?'Boshidan ko‘rish':'',again);return}
    H.textContent='Xatolaringizni eshiting';lead.textContent=f?`${f} ta xato tuzatildi, ${miss.length} tasi qoldi.`:[R.length-miss.length+' ta to‘g‘ri'].concat(miss.length-empty?miss.length-empty+' ta xato':[],empty?empty+' ta javobsiz':[]).join(', ')+'.';mine.hidden=m!=='new';mine.onclick=back;
    if(!bad.length){H.textContent='Bitta xato qoldi';lead.textContent='Bu xatoning joyi audioda belgilanmagan.';set(red,'O‘zim yechaman',solve);set(quiet,'');return}
    set(red,bad.length>1?`${bad.length} ta xatoni eshitish`:'Xatoni eshitish',()=>open(bad.map(r=>r.n)));set(quiet,'O‘zim yechaman',solve)}
  every.onclick=()=>open(nums(PT).filter(can));

  /* ---- the part's own sound, for solving it again ---- */
  const au=new Audio();let URLA='',getting=null;au.preload='auto';
  const span=()=>{const t=TM[PT],z=isFinite(au.duration)?au.duration:0;return [t.s,t.e||z||t.s+1]},seek=t=>{const f=()=>{au.currentTime=t;tick()};au.readyState>0?f():au.addEventListener('loadedmetadata',f,{once:true})};
  const tick=()=>{const [s,e]=span(),t=cl(au.currentTime-s,0,e-s);bar.firstChild.style.width=cl(t/(e-s))*100+'%';bar.setAttribute('aria-valuemax',Math.round(e-s));bar.setAttribute('aria-valuenow',Math.round(t));bar.setAttribute('aria-valuetext',mm(t));if(!getting)sec.textContent=mm(t);if(!au.paused&&au.currentTime>e+3)au.pause()};
  const face=()=>{pb.innerHTML=au.paused?PLAY:STOP;pb.setAttribute('aria-label',au.paused?'Audioni tinglash':'To‘xtatib turish')};
  function bring(){face();const [s]=span();if(URLA){seek(s);return Promise.resolve(true)}if(getting)return getting;sec.textContent='0%';
    getting=o.audio(p=>{if(getting)sec.textContent=Math.round(cl(p)*100)+'%'}).then(u=>{getting=null;URLA=au.src=u;seek(span()[0]);tick();note.textContent='';return true},()=>{getting=null;sec.textContent='';note.textContent='Audio yuklanmadi. Internetni tekshirib, ▶ tugmasini bosing.';return false});return getting}
  pb.onclick=()=>{if(!URLA){bring();return}au.paused?au.play().catch(()=>{}):au.pause()};au.onplay=()=>{face();o.play(true)};au.onpause=()=>{face();o.play(false)};au.ontimeupdate=tick;
  bar.onclick=e=>{const b=bar.getBoundingClientRect(),[s,z]=span();if(URLA)seek(s+(z-s)*cl((e.clientX-b.left)/b.width))};bar.onkeydown=e=>{const d={ArrowLeft:-5,ArrowRight:5}[e.key],[s,z]=span();if(!d||!URLA)return;e.preventDefault();seek(cl(au.currentTime+d,s,z))};

  /* ---- the ice (3 MAIN PLATFORMS' trial page, test-copies/tahlil-part1): the slab, cut and drawn for its size ---- */
  let SZ='';function dress(all){const W=sheet.offsetWidth,h=sheet.offsetHeight,g=W+'x'+h;if(!W||(!all&&g===SZ))return;$('cracks').replaceChildren();if(g===SZ)return;SZ=g;const P=outline(W,h,rng('varaq')),c='polygon('+P.map(q=>f1(q[0])+'px '+f1(q[1])+'px').join(',')+')',f=$('face');f.style.clipPath=$('side').style.clipPath=c;ice(f.firstChild,W,h,P,'varaq')}
  if(self.ResizeObserver)new ResizeObserver(()=>{if(!BUSY)dress()}).observe(sheet);
  function shards(x,y,n=16,far=1){if(still())return;for(let i=0;i<n;i++){const e=E('i','lt-shard'),z=7+Math.random()*19,a=Math.random()*6.3,d=(60+Math.random()*170)*far;e.style.cssText=`left:${x-z/2}px;top:${y-z/2}px;width:${z}px;height:${z}px;clip-path:polygon(${[0,1,2,3].map(k=>{const t=k*1.57+Math.random();return 50+50*Math.cos(t)+'% '+(50+50*Math.sin(t))+'%'}).join(',')})`;doc.body.append(e);
    e.animate([{transform:'none',opacity:1},{opacity:1,offset:.5},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d+90*far}px) rotate(${Math.random()*500-250}deg)`,opacity:0}],{duration:650+Math.random()*500,easing:'cubic-bezier(.15,.7,.5,1)'}).onfinish=()=>e.remove()}}
  /* a wrong answer breaks in two, between its number and its word: no letter is cut */
  function split(b,r){const R=b.getBoundingClientRect(),B=pad.getBoundingClientRect(),n=b.querySelector('b').getBoundingClientRect(),w=b.querySelector('span').getBoundingClientRect(),x=(n.right+w.left)/2-R.left,h=R.height,c=[[x+1.5,-6],[x-2.5,h*.3],[x+2.5,h*.62],[x-1.5,h+6]],pg=a=>'polygon('+a.map(q=>f1(q[0])+'px '+f1(q[1])+'px').join(',')+')';
    [[[-8,-6],...c,[-8,h+6]],[[R.width+8,-6],...c,[R.width+8,h+6]]].forEach((a,i)=>{const e=E('i','lt-half'),k=b.cloneNode(true);k.tabIndex=-1;k.setAttribute('aria-hidden','true');e.style.cssText=`left:${R.left-B.left}px;top:${R.top-B.top}px;width:${R.width}px;height:${h}px;clip-path:${pg(a)}`;e.append(k);pad.append(e);e.animate([{transform:'none'},{transform:i?`translate(${5+r()*3}px,${3+r()*3}px) rotate(${1.4+r()*1.6}deg)`:`translate(${-4-r()*2}px,${1+r()*2}px) rotate(${-3-r()*3}deg)`}],{duration:240,easing:'cubic-bezier(.1,.8,.3,1)',fill:'forwards'})});b.style.visibility='hidden'}
  /* the ice cracks from its edge through every place in tg and out again, with side cracks, pieces and the sound of real ice; then the way goes on */
  function crackIce(tg,then){o.sound('crack',1);if(still()||!tg.length){then();return}BUSY=true;const s=$('cracks'),B=sheet.getBoundingClientRect(),W=B.width,Z=B.height,r=rng('y'+performance.now()),many=tg.length>1;s.replaceChildren();
    const P=tg.map(t=>{const q=t.getBoundingClientRect();return[cl(q.left+q.width/2-B.left,10,W-10),cl(q.top+q.height/2-B.top,8,Z-8)]}),line=[[cl(P[0][0]+(r()-.5)*W*.5,26,W-26),0]],go=(x,y)=>{const a=line[line.length-1];line.push(...way(a[0],a[1],x,y,r).slice(1))};P.forEach(q=>go(...q));{const z=P[P.length-1];many||z[1]>Z*.6?go(cl(z[0]+(r()-.5)*200,14,W-14),Z):go(z[0]<W/2?W:0,cl(z[1]+(r()-.3)*170,20,Z-20))}
    const Q=rough(line,r,11,2),M=gap(Q,10,3,r),sh=P.map(p=>{let i=0,m=1e9;Q.forEach((q,k)=>{const d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<m){m=d;i=k}});return M.L[i]/M.T}),mk=()=>['crs','crk','crl'].map(c=>el('path',{class:'lt-'+c},s)),pen=(e,d)=>{if(d){e[0].setAttribute('d',d.lit);e[1].setAttribute('d',d.gap);e[2].setAttribute('d',d.lit)}},S=[];
    P.forEach((p,i)=>{const n=many?4:7,t0=r()*6.3;for(let k=0;k<n;k++){const t=t0+k*6.283/n+(r()-.5)*.7,l=80+r()*Math.min(W*.45,240);S.push({i,g:gap(rough(way(p[0],p[1],cl(p[0]+Math.cos(t)*l,0,W),cl(p[1]+Math.sin(t)*l,0,Z),r),r,11,1.7),4.6,.5,r),e:mk()})}});const mE=mk(),D=many?940:420,ez=many?x=>1-Math.pow(1-cl(x),1.7):eo,t0=performance.now(),hit=[],done=[];
    sheet.animate([{transform:'none'},{transform:'translate(4px,-3px)'},{transform:'translate(-4px,2px)'},{transform:'translate(3px,2px)'},{transform:'translate(-1px,-1px)'},{transform:'none'}],{duration:many?420:300});
    const at=now=>{const p=ez((now-t0)/D);pen(mE,M.draw(p));P.forEach((q,i)=>{if(!done[i]&&p>=sh[i]-.004){done[i]=1;hit[i]=now;if(tg[i].classList.contains('no'))split(tg[i],r);shards(B.left+q[0],B.top+q[1],many?10:18,many?.8:1);if(i===2)o.sound('crack',.8);if(i&&i===P.length-1)o.sound('crack',1)}});S.forEach(z=>{if(hit[z.i])pen(z.e,z.g.draw(eo((now-hit[z.i])/300)))});if(now-t0<D+(many?300:260))requestAnimationFrame(at);else{BUSY=false;then()}};requestAnimationFrame(at)}

  /* ---- to the scene and back. mark: only a place that was missed in the attempt itself is «Tuzatildi» in Xatolarim, never one that is wrong only in a second try here ---- */
  function open(L){if(OPEN||BUSY||!L.length)return;au.pause();const tg=L.map(n=>pad.querySelector(`.lt-gap[data-n="${n}"]`)).filter(e=>{const b=e&&e.getBoundingClientRect();return b&&b.bottom>0&&b.top<innerHeight}).slice(0,6);
    crackIce(tg,()=>{OPEN=true;const R=rows(),was=L[0],end=()=>{OPEN=false;draw();const b=pad.querySelector(`.lt-gap[data-n="${was}"]`);if(b)b.focus({preventScroll:true})};
      Promise.resolve(o.scene(L.map(n=>{const r=R.find(r=>r.n===n);return {n,mark:r.ok?0:MARK[n]||0,said:r.said,fine:r.ok}}),{fixed:n=>{if(MARK[n])F.add(MARK[n]);repair(n)},fly:(q,k)=>{const e=doc.querySelector(q),b=e&&e.getBoundingClientRect();if(b&&b.width)shards(b.left+b.width*k,b.top+b.height*.5,14,.8)}})).then(end,end)})}
  draw();return {draw}}
