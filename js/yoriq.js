/* ---------- «Yoriq»: the ice of «5 savol · 4 daqiqa» (IELTS - DESIGN - CSS, 23.12.2026) ----------
   Loaded together with the player (fx/karta.js) and css/karta.css. No imports, no globals, nothing runs by itself; the player works without it too.
   Started from the page the teacher pressed and liked (3 MAIN PLATFORMS, test-copies/ice-crack). Its one idea: the left edge is where the ice breaks.

   muz(slab, {seed})      slab = .kp-slab: cuts it (and the three answers of «Parafraz» after it) out of ice and draws the ice. Again after a resize.
   yoriq(slab, {from, proof, mode, opp, ok, seed})  →  {ms, say, run(slow), finish()}      from = the button of the right answer
       a proof (.kp-pf)   the ice breaks from that button, along the left margin, to the sentence. Over no word, a red point at its head.
       no proof           NOT GIVEN: the red point and a light go over the whole text and find nothing. The ice stays whole.
       mode 'juft'        the right answer moves up: the piece that fits.      mode 'teng'   the two halves melt together, or tear apart (opp).
       ok: false          the answer after a second miss: calmer, no jolt, no flying ice.
       run() plays it once; finish() = the last picture at once (less motion, a tap while it runs). say = the moment for the words, ms = the end.
   besh(ol, res)          the end of a round: the five pieces come up from the water and grow together into one slab. */
const NS='http://www.w3.org/2000/svg',EDGE=6;                                   // EDGE: how deep a broken edge goes, up and down
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),eo=x=>1-Math.pow(1-cl(x),3),f1=n=>n.toFixed(1);
const D=P=>'M'+P.map(p=>f1(p[0])+' '+f1(p[1])).join('L');
const el=(n,a,p)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e};
function rng(s){let h=1779033703^s.length;for(const c of s){h=Math.imul(h^c.charCodeAt(0),3432918353);h=h<<13|h>>>19}
  return()=>{h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);return((h^=h>>>16)>>>0)/4294967296}}
/* less motion asked for, or the site's light version (app/lite.js always writes data-lite; "off" = full motion) */
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||!['off',null].includes(document.documentElement.getAttribute('data-lite'));
const isNight=e=>getComputedStyle(e).getPropertyValue('--kp-night').trim()==='1';

/* ---------- a piece of ice: its outline and what is inside ---------- */
function outline(W,H,r,top,bot){                                                // top, bot: a broken edge shared with the next piece
  const s=cl(H/200,.45,1),a=(8+r()*5)*s,b=(13+r()*8)*s,c=(12+r()*8)*s,d=(9+r()*6)*s,x=W*(.6+r()*.22),y=H*(.5+r()*.22),z=H*(.24+r()*.2),n=3.2*s;
  const T=top?top.map(p=>[p[0]*W,EDGE+p[1]]):[[a,0],[x-10,0],[x-3,n],[x+8,0],[W-b,0],[W,b*.75]],
    B=bot?bot.map(p=>[p[0]*W,H-EDGE+p[1]]).reverse():[[W,H-c],[W-c*1.15,H],[d*1.3,H],[0,H-d]];
  return[...T,...(H>90?[[W,y-9],[W-n,y],[W,y+11]]:[]),...B,...(H>90?[[0,z+9],[n,z],[0,z-10]]:[]),...(top?[]:[[0,a*1.1]])]}
function paint(cv,W,H,P,seed,night){
  const q=Math.min(2,devicePixelRatio||1),g=cv.getContext('2d'),r=rng('ice'+seed),lt=night?'186,220,240':'255,255,255',dk=night?'2,9,16':'66,106,136';
  cv.width=Math.round(W*q);cv.height=Math.round(H*q);g.scale(q,q);g.lineJoin='round';
  for(let i=0,n=Math.round(cl(H/26,4,12));i<n;i++){                             // planes that start at the edges, so the words in the middle stay calm
    const s=i%4,k=.06+r()*.88,a=s===0?[k*W,0]:s===1?[W,k*H]:s===2?[k*W,H]:[0,k*H],t=Math.atan2(H/2-a[1],W/2-a[0])+(r()-.5)*1.7,l=Math.min(H*.9,55+r()*130),w=.18+r()*.42,
      b=[a[0]+Math.cos(t-w)*l,a[1]+Math.sin(t-w)*l],m=l*(.55+r()*.7),c=[a[0]+Math.cos(t+w)*m,a[1]+Math.sin(t+w)*m],G=g.createLinearGradient(a[0],a[1],(b[0]+c[0])/2,(b[1]+c[1])/2),on=i%3!==1;
    G.addColorStop(0,`rgba(${on?lt:dk},${on?(night?.2:.95):(night?.42:.17)})`);G.addColorStop(1,`rgba(${on?lt:dk},0)`);
    g.fillStyle=G;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineTo(c[0],c[1]);g.closePath();g.fill();
    for(const[co,al,o]of[[dk,night?.7:.3,1],[lt,night?.45:1,0]]){const L=g.createLinearGradient(a[0],a[1],b[0],b[1]);L.addColorStop(0,`rgba(${co},${al})`);L.addColorStop(1,`rgba(${co},0)`);
      g.strokeStyle=L;g.lineWidth=1;g.beginPath();g.moveTo(a[0]+o,a[1]+o);g.lineTo(b[0]+o,b[1]+o);g.stroke()}}
  if(H>90)for(let k=0;k<4;k++){let x=k%2?W-7-r()*12:7+r()*12,y=H*(.16+r()*.7);  // chains of bubbles, as in lake ice
    for(let i=0,n=2+r()*4|0;i<n;i++){const R=.6+r()*r()*2.6;g.beginPath();g.arc(x,y,R,0,7);g.fillStyle=`rgba(${lt},${night?.3:.95})`;g.fill();g.strokeStyle=`rgba(${dk},${night?.6:.38})`;g.lineWidth=.6;g.stroke();x+=(r()-.5)*11;y+=4+r()*13}}
  for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1,k=(dy/n)*-.5+(-dx/n)*-.86;   // the cut edge: bright where light falls
    g.strokeStyle=k>0?`rgba(${lt},${night?.35+.5*k:1})`:`rgba(${dk},${night?.75:.2+.3*-k})`;g.lineWidth=k>0?4:3.4;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}
  if(H<90)return;
  const I=P.map(p=>[W/2+(p[0]-W/2)*(1-13/W),H/2+(p[1]-H/2)*(1-13/H)]);
  for(const[co,al,o]of[[dk,night?.35:.13,.8],[lt,night?.16:.9,0]]){g.strokeStyle=`rgba(${co},${al})`;g.lineWidth=1;g.beginPath();I.forEach((p,i)=>i?g.lineTo(p[0]+o,p[1]+o):g.moveTo(p[0]+o,p[1]+o));g.closePath();g.stroke()}}
function frost(cv,W,H,night){                                                   // small six-armed needles, drawn once
  const q=Math.min(2,devicePixelRatio||1),g=cv.getContext('2d'),r=rng('frost');cv.width=Math.round(W*q);cv.height=Math.round(H*q);g.scale(q,q);g.lineCap='round';
  for(let i=0,n=W*H/560;i<n;i++){const x=r()*W,y=r()*H,a0=r()*6.3,l=3+r()*r()*15,arms=2+(r()*4|0);
    g.strokeStyle=`rgba(${night?'190,220,238':'255,255,255'},${(night?.07:.5)+r()*(night?.17:.5)})`;g.lineWidth=.5+r()*.7;g.beginPath();
    for(let j=0;j<arms;j++){const a=a0+j*Math.PI/3,c=Math.cos(a),s=Math.sin(a);g.moveTo(x,y);g.lineTo(x+c*l,y+s*l);
      if(l>7)for(const z of[-1,1]){g.moveTo(x+c*l*.55,y+s*l*.55);g.lineTo(x+c*l*.55+Math.cos(a+z*1.05)*l*.35,y+s*l*.55+Math.sin(a+z*1.05)*l*.35)}}
    g.stroke()}}
const add1=(p,tag,cls)=>{let e=p.querySelector(':scope>'+(cls?'.'+cls:tag));if(!e){e=document.createElement(tag);if(cls)e.className=cls;e.setAttribute('aria-hidden','true');p.insertBefore(e,p.firstChild)}return e};
function carve(box,seed,top,bot){
  const face=box.querySelector('.kp-face'),side=box.querySelector('.kp-side'),W=face.offsetWidth,H=face.offsetHeight;if(!W||!H)return;
  const P=outline(W,H,rng('cut'+seed),top,bot),cp='polygon('+P.map(p=>f1(p[0])+'px '+f1(p[1])+'px').join(',')+')';
  face.style.clipPath=cp;if(side)side.style.clipPath=cp;paint(add1(face,'canvas','kp-cv'),W,H,P,seed,isNight(face))}
/* a broken edge that two pieces have in common: places across (0…1) and how far up or down */
function jag(seed){const r=rng('jag'+seed),P=[[0,(r()-.5)*4]];let x=0,s=r()<.5?-1:1;for(;;){x+=.045+r()*.06;if(x>.96)break;s=r()<.8?-s:s;P.push([x,s*(1.6+r()*4)])}P.push([1,(r()-.5)*4]);return P}
/* an answer of «Parafraz»: its words move into a face of ice with a side under it (once) */
function dress(b){if(b.querySelector('.kp-face'))return;const f=document.createElement('span'),s=document.createElement('i');f.className='kp-face';s.className='kp-side';f.append(...b.childNodes);b.append(s,f);b.classList.add('kp-pc')}
const answers=slab=>{const n=slab.nextElementSibling;return n&&n.classList.contains('kp-col')?[...n.children]:[]};
export function muz(slab,o={}){
  const seed=String(o.seed||'1'),face=slab.querySelector('.kp-face'),opts=answers(slab),J=opts.length?jag(seed):null,tx=face.querySelector('.kp-txt'),and=face.querySelector('.kp-and');slab.querySelectorAll('.kp-s').forEach(e=>e.remove());
  carve(slab,seed,null,J);opts.forEach((b,i)=>{dress(b);b.style.transform='';carve(b,seed+'b'+i,J)});
  if(tx){const v=add1(tx,'div','kp-veil');frost(add1(v,'canvas'),v.offsetWidth,v.offsetHeight,isNight(face))}
  if(and)middle(face,and,seed).at(THIN);
  const y=slab._yoriq;if(y){y.stop();answer(slab,y.o).finish()}}                                // an answered card keeps its answer

/* ---------- lines, gaps, light ---------- */
function rough(P,r,step=9,amp=1.4){const Q=[P[0]];for(let i=1;i<P.length;i++){const[a,b]=P[i-1],[c,e]=P[i],L=Math.hypot(c-a,e-b)||1,n=Math.max(1,Math.round(L/step));
    for(let k=1;k<=n;k++){const f=k/n,o=k===n?0:(r()-.5)*2*amp;Q.push([a+(c-a)*f-(e-b)/L*o,b+(e-b)*f+(c-a)/L*o])}}return Q}
function gap(P,wf,r){                                                           // a hole along P that can be drawn up to the share p: the hole, its bright edge, its dark edge
  const L=[0];for(let i=1;i<P.length;i++)L.push(L[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));const T=L[L.length-1]||1,N=P.map(()=>[.62+r()*.76,.62+r()*.76]);
  const at=p=>{const t=T*cl(p);let i=1;while(i<P.length-1&&L[i]<t)i++;const k=cl((t-L[i-1])/(L[i]-L[i-1]||1));return[P[i-1][0]+(P[i][0]-P[i-1][0])*k,P[i-1][1]+(P[i][1]-P[i-1][1])*k,i]};
  return{T,at,share:i=>L[i]/T,draw(p,open){if(p<=.004)return null;const h=at(p),Q=P.slice(0,h[2]).concat([[h[0],h[1]]]),A=[],B=[];
    for(let i=0;i<Q.length;i++){const a=Q[Math.max(0,i-1)],b=Q[Math.min(Q.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,s=i<Q.length-1?L[i]/T:p,tip=Math.min(1,.12+(p-s)*T/20),
        w=wf(s)/2*open*tip,nx=-(b[1]-a[1])/l,ny=(b[0]-a[0])/l,m=N[Math.min(i,N.length-1)];A.push([Q[i][0]+nx*w*m[0],Q[i][1]+ny*w*m[0]]);B.push([Q[i][0]-nx*w*m[1],Q[i][1]-ny*w*m[1]])}
    return{gap:D(A)+'L'+D(B.slice().reverse()).slice(1)+'Z',lit:D(A),low:D(B)}}}}
function under(x0,x1,y,r){const P=[[x0,y+(r()-.5)]];let x=x0;for(;;){x+=13+r()*20;if(x1-x<=5)break;P.push([x,y+(r()-.5)*2.4])}P.push([x1,y+(r()-.5)]);return P}
const rects=(n,rel)=>{const g=document.createRange();g.selectNodeContents(n);return[...g.getClientRects()].map(rel).filter(q=>q.r-q.l>2)};
function rows(R){const L=[];R.sort((a,b)=>a.t-b.t||a.l-b.l).forEach(q=>{const k=L.find(o=>Math.abs((o.t+o.b)/2-(q.t+q.b)/2)<7);if(k){k.l=Math.min(k.l,q.l);k.r=Math.max(k.r,q.r)}else L.push({...q})});return L}
/* the way of the red point: out of the button, along the gap over the answers, up the margin beside the words, to the height y1 */
function route(face,btn,y1,r){
  const R=face.getBoundingClientRect(),rel=q=>({l:q.left-R.left,r:q.right-R.left,t:q.top-R.top,b:q.bottom-R.top}),b=rel(btn.getBoundingClientRect()),
    st=rects(face.querySelector('.kp-q'),rel),sb=Math.max(...st.map(q=>q.b)),tl=Math.min(...rects(face.querySelector('.kp-txt p'),rel).map(q=>q.l)),mx=tl*.5,
    ax=cl(b.l+(b.r-b.l)*.34,b.l+14,b.r-14),yc=(sb+b.t)/2,x0=ax-4,x1=mx+3,d=Math.max(0,x0-x1),n=Math.max(1,Math.round(d/28)),amp=Math.max(1,Math.min(4,(b.t-sb)/2-4)),P=[[ax,b.t+1],[x0,yc+1.5]];
  for(let i=1;i<=n;i++)P.push([x0-d*i/n+(i<n?(r()-.5)*9:0),yc+(i%2?-1:1)*amp*(.4+r()*.6)]);
  const turn=P.length-1,y0=yc-8,h=Math.max(8,y0-y1),m=Math.max(1,Math.round(h/33));let s=r()<.5?-1:1;P.push([mx-1.5,y0]);
  for(let i=1;i<=m;i++){s=-s;P.push([mx+s*mx*.40*(.5+r()*.5),i<m?y0-h*i/m+(r()-.5)*9:y1])}
  return{P,turn,rel,b,sb,tl,mx,ax,yc}}
function layers(face){face.querySelectorAll('.kp-s').forEach(e=>e.remove());return['kp-wn','kp-cr','kp-sh'].map(c=>el('svg',{class:'kp-s '+c,'aria-hidden':'true'},face))}
function point(svg){const E=[[15,'#FF3B47',.3],[4.6,'#E3101F',1],[1.8,'#fff',1]].map(([r,f,k])=>[el('circle',{r,fill:f,opacity:0},svg),k]);
  return(p,o)=>E.forEach(([e,k])=>{if(p){e.setAttribute('cx',f1(p[0]));e.setAttribute('cy',f1(p[1]))}e.setAttribute('opacity',o*k)})}
const jolt=(box,t,k)=>{const j=t>60&&t<330?Math.sin((t-60)/270*Math.PI*3)*(1-(t-60)/270)*k:0;box.style.transform=j?`translateY(${f1(j*2.6)}px) rotate(${(j*.17).toFixed(3)}deg)`:''};
/* plays at(ms) up to its end */
function player(at,ms,say){let raf=0,over=false;const stop=()=>{over=true;cancelAnimationFrame(raf)},finish=()=>{stop();at(ms)};
  return{ms,say,at,stop,finish,run(slow=1){if(still()){finish();return}const t0=performance.now();(function f(now){if(over)return;const t=Math.max(0,(now-t0)/slow);at(Math.min(t,ms));if(t<ms)raf=requestAnimationFrame(f);else over=true})(t0)}}}

/* ---------- the crack ---------- */
function crack(face,o){
  const r=rng('y'+(o.seed||'1')),nt=isNight(face),box=face.parentNode,veil=face.querySelector('.kp-veil'),calm=o.ok===false,[wn,cr,sh]=layers(face),R0=face.getBoundingClientRect(),
    rel0=q=>({l:q.left-R0.left,r:q.right-R0.left,t:q.top-R0.top,b:q.bottom-R0.top}),L=rows(rects(o.proof,rel0)),
    {P:line,turn,b,tl,mx,ax,yc}=route(face,o.from,L[0].b+1.5,r),j=k=>(r()-.5)*k;
  const C=nt?{lit:'#fff',low:'rgba(120,180,210,.5)',shade:'rgba(1,7,12,.6)',fa:'rgba(190,224,242,.24)',fb:'rgba(2,9,16,.4)',g:['#EAF7FF','#A9D3EA','#6FA6C6']}
             :{lit:'#fff',low:'rgba(28,66,92,.6)',shade:'rgba(48,88,116,.32)',fa:'rgba(255,255,255,.95)',fb:'rgba(66,106,136,.26)',g:['#0B2C40','#0A2233','#03101A']};
  const id='kpg'+Math.random().toString(36).slice(2,8),gd=el('linearGradient',{id,gradientUnits:'userSpaceOnUse',x1:0,y1:L[0].t,x2:0,y2:b.t},el('defs',{},cr));
  C.g.forEach((c,i)=>el('stop',{offset:i/2,'stop-color':c},gd));
  const mk=(fill,stroke,w,p=cr)=>el('path',{fill:fill||'none',stroke:stroke||'none','stroke-width':w||0,'stroke-linejoin':'round','stroke-linecap':'round'},p),set=(e,d)=>d?e.setAttribute('d',d):e.removeAttribute('d');
  // the proof melts free: one clear window over its lines
  const win=L.map(q=>D([[q.l-5,q.t-3+j(2)],[(q.l*2+q.r)/3,q.t-4+j(2)],[(q.l+q.r*2)/3,q.t-3+j(2)],[q.r+5,q.t-4+j(2)],[q.r+7+j(2),(q.t+q.b)/2],[q.r+4,q.b+5+j(2)],[(q.l+q.r)/2,q.b+4+j(2)],[q.l-4,q.b+5+j(2)],[q.l-6+j(1.5),(q.t+q.b)/2]])+'Z').join(''),
    W=[['none','#E3101F',15],['none','#FF3B47',6],['none','var(--kp-rim)',2.6],['var(--kp-clear)','none',0]].map(([f,s,w])=>el('path',{d:win,fill:f,stroke:s,'stroke-width':w,'stroke-linejoin':'round',opacity:0},wn));
  // the crack itself: thin over the answers, wide in the margin, a point at the top
  const P=rough(line,r);let k0=0;{const c=line[turn];let best=1e9;P.forEach((p,i)=>{const d=Math.hypot(p[0]-c[0],p[1]-c[1]);if(d<best){best=d;k0=i}})}
  let s0=.3;const wide=Math.min(9.5,mx*.66),main=gap(P,s=>s<s0?2+2.4*s/s0:s<s0+.12?4.4+(wide-4.4)*(s-s0)/.12:wide-(wide-2.6)*(s-s0-.12)/(.88-s0),r);s0=main.share(k0);
  const lens=line.map(c=>{let i=0,best=1e9;P.forEach((p,n)=>{const d=Math.hypot(p[0]-c[0],p[1]-c[1]);if(d<best){best=d;i=n}});return main.share(i)});
  const fac=[],br=[],add=(p,w,at,sp)=>br.push({g:gap(rough(p,r,8,.9),()=>w,r),at,sp,e:mk('url(#'+id+')'),l:mk('',C.lit,.9)});
  for(let i=turn+1;i<line.length-1;i++){const[x,y]=line[i],lf=x<mx,z=line[i+1];
    [[-1,C.fa],[1,C.fb]].forEach(([k,f])=>{const x2=k<0?0:tl-3,h=9+r()*13;fac.push({e:el('path',{d:D([[x,y],[x2,y-h*(k<0?1:.4)],[(x+z[0])/2,(y+z[1])/2]])+'Z',fill:f,opacity:0},cr),at:lens[i]})});
    if(lf)add([[x,y],[x*.45,y-3-r()*6],[-2,y-5-r()*9]],3.6,lens[i],.12);else add([[x,y],[(x+tl)/2,y-3-r()*4],[tl-4,y-2-r()*8]],2.2,lens[i],.1)}
  add([[mx,yc-4],[mx*.4,yc+4+j(4)],[-2,yc+5+j(8)]],4.4,s0,.12);                 // the corner breaks out to the edge
  const nb=[...face.querySelectorAll('.kp-ans button')].map(e=>rel0(e.getBoundingClientRect()));                              // and down between the answers it passes
  nb.slice(1).forEach((q,i)=>{const x=(nb[i].r+q.l)/2;if(x<ax-10)add([[x,yc],[x+j(3),b.t+6],[x+j(3),b.t+16+r()*12]],2,Math.max(.02,s0*(ax-x)/Math.max(1,ax-mx)),.12)});
  const shade=mk(C.shade),body=mk('url(#'+id+')'),low=mk('',C.low,1),lit=mk('',C.lit,1.6);shade.setAttribute('transform','translate(3 2.4)');
  // a hair from the crack to the sentence, then a clear line under its words
  const U=[],ink=(d,c,w,at,sp,op=1)=>U.push({e:el('path',{d,pathLength:1,fill:'none',stroke:c,'stroke-width':w,'stroke-linejoin':'round','stroke-dasharray':'1 1','stroke-dashoffset':1,opacity:op},cr),at,sp});
  const passes=y=>{for(let k=s0;k<1;k+=.02)if(main.at(k)[1]<=y)return k;return 1};
  const near=L.some(q=>q.l-tl<8);                                               // no hair under words that are not the proof, if another line of it starts at the margin
  L.slice().reverse().forEach((q,n)=>{const y=q.b+1.5,s=passes(y),x=main.at(s)[0],at=.08+n*Math.min(.16,.37/Math.max(1,L.length-1));if(q.l-x>5&&(q.l-tl<8||!near)){const h=under(x,q.l-1,y,r);ink(D(h),'var(--kp-line)',1.5,0,.16,q.l-tl>8?.55:1)}
    const u=under(q.l,q.r,y,r);ink(D(u),'var(--kp-line)',2.4,at,.55);ink(D(u.map(p=>[p[0],p[1]+1.7])),'var(--kp-line2)',1,at,.55)});
  // thin ice breaks off the sentence, chips fly from the pressed answer
  const S=[],chips=[];if(!calm){const per=L.length>1?Math.max(2,Math.floor(6/L.length)):4;L.slice(0,3).forEach(q=>{let x=q.l-5;const w=(q.r-q.l+10)/per;for(let i=0;i<per;i++){const a=j(18),z=j(18),x1=i===per-1?q.r+5:x+w,t=q.t-3,u=q.b+5;
        S.push({e:el('path',{d:D([[x+(i?a:0),t],[x1+(i<per-1?z:0),t],[x1-(i<per-1?z:0),u],[x-(i?a:0),u]])+'Z',fill:nt?'rgba(60,92,116,.92)':'rgba(240,248,253,.95)',stroke:nt?'rgba(200,230,246,.7)':'rgba(96,136,164,.7)','stroke-width':1,opacity:0},sh),x:j(34),y:-10-r()*24,a:j(44),cx:(x+x1)/2,cy:(t+u)/2});x=x1}});
    for(let i=0;i<9;i++){const s=3+r()*4.5,a=r()*6.3;chips.push({e:el('path',{d:D([[Math.cos(a)*s,Math.sin(a)*s],[Math.cos(a+2)*s*.8,Math.sin(a+2)*s*.8],[Math.cos(a+4.1)*s,Math.sin(a+4.1)*s]])+'Z',fill:nt?'#BFDDEE':'#fff',stroke:nt?'#6E9AB6':'#86A8BF','stroke-width':.9,opacity:0},sh),vx:j(120),vy:-46-r()*66,s:j(520)})}}
  const dot=point(sh),END=1950;
  function at(t){
    o.from.classList.toggle('kp-dn',t<130);if(!calm)jolt(box,t,1);
    const p=eo((t-80)/470),q=cl((t-560)/260),open=.6+.4*eo((t-420)/300);
    if(veil)veil.style.opacity=cl((t-330)/200)*(1-.68*cl((t-1200)/700));
    const M=t>80?main.draw(p,open):null;set(body,M&&M.gap);set(shade,M&&M.gap);set(lit,M&&M.lit);set(low,M&&M.low);
    br.forEach(x=>{const g=x.g.draw(t>80?cl((p-x.at)/x.sp):0,open);set(x.e,g&&g.gap);set(x.l,g&&g.lit)});fac.forEach(x=>x.e.setAttribute('opacity',cl((p-x.at)*5)));
    dot(main.at(p),t>80&&t<900?1-cl((t-600)/260):0);
    chips.forEach(c=>{const k=(t-60)/470;c.e.setAttribute('opacity',k>0&&k<1?1-k*k:0);c.e.setAttribute('transform',`translate(${f1(ax+c.vx*k)} ${f1(b.t+c.vy*k+92*k*k)}) rotate(${f1(c.s*k)})`)});
    S.forEach(s=>{const k=eo(q);s.e.setAttribute('opacity',t<560?0:1-k);s.e.setAttribute('transform',`translate(${f1(s.x*k)} ${f1(s.y*k)}) rotate(${f1(s.a*k)} ${f1(s.cx)} ${f1(s.cy)})`)});
    const cool=cl((t-600)/800),a=cl((t-550)/70);W[0].setAttribute('opacity',a*.34*(1-cool));W[1].setAttribute('opacity',a*.85*(1-cool)*(1-cool));W[2].setAttribute('opacity',a*cl(.2+cool));W[3].setAttribute('opacity',a);
    face.classList.toggle('kp-open',t>=560);U.forEach(u=>{const k=cl((q-u.at)/u.sp);u.e.setAttribute('stroke-dashoffset',1-k);u.e.style.visibility=k?'':'hidden'});
    if(t>=END)sh.textContent=''}
  at(0);return player(at,END,640)}

/* ---------- NOT GIVEN: the light goes over the whole text, the ice stays whole ---------- */
function search(face,o){
  const r=rng('n'+(o.seed||'1')),box=face.parentNode,[wn,,sh]=layers(face),R=face.getBoundingClientRect(),tx=face.querySelector('.kp-txt').getBoundingClientRect(),top=tx.top-R.top,bot=tx.bottom-R.top,
    {P:line,turn}=route(face,o.from,top+14,r),way=gap(rough(line,r),()=>1,r),dot=point(sh),id='kpl'+Math.random().toString(36).slice(2,8),
    g=el('linearGradient',{id,x1:0,y1:0,x2:0,y2:1},el('defs',{},wn)),nt=isNight(face),END=1250;
  [[0,0],[.45,nt?.2:.58],[.55,nt?.2:.58],[1,0]].forEach(([k,a])=>el('stop',{offset:k,'stop-color':nt?'#CFE8F6':'#fff','stop-opacity':a},g));
  const lamp=el('rect',{x:0,width:R.width,height:76,fill:`url(#${id})`,opacity:0},wn);
  let s0=.3;{let i=0,best=1e9;const P=line[turn];for(let k=0;k<=1;k+=.01){const p=way.at(k),d=Math.hypot(p[0]-P[0],p[1]-P[1]);if(d<best){best=d;i=k}}s0=i}
  function at(t){
    o.from.classList.toggle('kp-dn',t<130);if(o.ok!==false)jolt(box,t,.6);
    const k=t<260?s0*eo((t-80)/180):s0+(1-s0)*cl((t-260)/700),p=way.at(k),f=cl((t-240)/80)*(1-cl((t-960)/240));
    dot(p,t>80?1-cl((t-980)/200):0);lamp.setAttribute('y',f1(cl(p[1]-38,top-30,bot-46)));lamp.setAttribute('opacity',f);
    if(t>=END){sh.textContent='';wn.textContent=''}}
  at(0);return player(at,END,760)}

/* ---------- «Parafraz»: the piece that fits ---------- */
function join(slab,o){
  const b=o.from,f=slab.querySelector('.kp-face');b.style.transform='';slab.querySelectorAll('.kp-seam').forEach(e=>e.remove());
  /* the missed (amber) pieces stand under the room of the right one, one after another with the usual gap: nothing is covered, whatever the order and however high each piece is */
  const all=[...b.parentNode.children],gap=all[1]?all[1].offsetTop-all[0].offsetTop-all[0].offsetHeight:0;let y=all[0].offsetTop+b.offsetHeight+gap;
  const down=all.filter(e=>e.classList.contains('no')).map(e=>{const h=y-e.offsetTop;y+=e.offsetHeight+gap;return [e,h]});down.forEach(([e])=>e.style.transform='');
  /* the reason comes up under the ice, over the room of the pieces that melted away */
  const fb=slab.parentNode.querySelector('.kp-fb'),free=all.filter(e=>e!==b&&!e.classList.contains('no')).reduce((n,e)=>n+e.offsetHeight+gap,0);
  const d=b.getBoundingClientRect().top-f.getBoundingClientRect().bottom+EDGE*2,W=f.offsetWidth,H=f.offsetHeight,s=el('svg',{class:'kp-s kp-seam','aria-hidden':'true'},slab),p=D(jag(String(o.seed||'1')).map(q=>[q[0]*W,H-EDGE+q[1]])),
    G=[['#E3101F',11],['#FF3B47',5],['#fff',2.2]].map(([c,w])=>el('path',{d:p,fill:'none',stroke:c,'stroke-width':w,'stroke-linejoin':'round',opacity:0},s)),END=1250,hit=430;
  function at(t){
    const k=cl((t-70)/(hit-70)),e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,n=t>hit&&t<hit+240?Math.sin((t-hit)/240*Math.PI)*(o.ok===false?1.5:3.4):0,a=t<hit?0:1;
    b.style.transform=`translateY(${f1((t<70?5:0)-d*e+n)}px)`;down.forEach(([q,h])=>q.style.transform=`translateY(${f1(h*e)}px)`);if(fb)fb.style.transform=t>=510&&free?`translateY(${f1(-free)}px)`:'';slab.style.transform=n?`translateY(${f1(n)}px)`:'';
    const c=cl((t-hit)/760);G[0].setAttribute('opacity',a*.32*(1-c));G[1].setAttribute('opacity',a*.8*(1-c)*(1-c));G[2].setAttribute('opacity',a*(1-cl((t-hit-200)/600)));if(t>=END)s.textContent=''}
  at(0);return player(at,END,520)}

/* ---------- «Bir xilmi, teskarimi?»: a thin break between the phrases; it melts together or tears ---------- */
const THIN=2.8;
function middle(face,and,seed){
  const R=face.getBoundingClientRect(),q=and.getBoundingClientRect(),W=face.offsetWidth,y=(q.top+q.bottom)/2-R.top,nt=isNight(face),r=rng('mid'+seed);face.querySelectorAll('.kp-mid').forEach(e=>e.remove());
  const s=el('svg',{class:'kp-s kp-mid','aria-hidden':'true'},face),J=[[-4,y],...jag(seed).map(p=>[p[0]*W,y+p[1]*1.5]),[W+4,y]],g=gap(rough(J,r,12,1),()=>1,r),P=rough(J,r,12,1).map(p=>p),
    mk=(f,c,w)=>el('path',{fill:f,stroke:c,'stroke-width':w,'stroke-linejoin':'round'},s),glow=[mk('none','#E3101F',12),mk('none','#FF3B47',5)],body=mk(nt?'#02070C':'#0A2233','none',0),low=mk('none',nt?'rgba(120,180,210,.5)':'rgba(28,66,92,.6)',1),lit=mk('none','#fff',1.7);
  glow.forEach(e=>{e.setAttribute('d',D(P));e.setAttribute('opacity',0)});
  const N=P.map(()=>[.7+r()*.6,.7+r()*.6]);
  return{at(w,heat=0,white=0){const A=P.map((p,i)=>[p[0],p[1]-w/2*N[i][0]]),B=P.map((p,i)=>[p[0],p[1]+w/2*N[i][1]]);body.setAttribute('d',D(A)+'L'+D(B.slice().reverse()).slice(1)+'Z');body.setAttribute('opacity',w>.15?1:0);
      lit.setAttribute('d',D(B));lit.setAttribute('opacity',Math.max(white,cl(w/2)));low.setAttribute('d',D(A));low.setAttribute('opacity',cl(w/2));glow[0].setAttribute('opacity',.3*heat);glow[1].setAttribute('opacity',.8*heat*heat)},y,W,g}}
function halves(slab,o){
  const face=slab.querySelector('.kp-face'),m=middle(face,face.querySelector('.kp-and'),String(o.seed||'1')),F=[...face.querySelectorAll('.kp-fr')],nt=isNight(face),calm=o.ok===false,r=rng('ch'+o.seed),j=k=>(r()-.5)*k;
  if(!o.opp)return player(t=>{const k=eo((t-80)/360),c=cl((t-330)/800);o.from.classList.toggle('kp-dn',t<130);m.at(THIN*(1-k),t<80?0:k*(1-c),k*(1-cl((t-500)/600)));F.forEach((e,i)=>e.style.transform=`translateY(${f1((i?-1:1)*k*5)}px)`);if(!calm)jolt(slab,t-250,.5)},1200,520);
  const chips=calm?[]:Array.from({length:14},(_,i)=>{const s=3+r()*5,a=r()*6.3;return{e:el('path',{d:D([[Math.cos(a)*s,Math.sin(a)*s],[Math.cos(a+2)*s*.8,Math.sin(a+2)*s*.8],[Math.cos(a+4.1)*s,Math.sin(a+4.1)*s]])+'Z',fill:nt?'#BFDDEE':'#fff',stroke:nt?'#6E9AB6':'#86A8BF','stroke-width':.9,opacity:0},face.querySelector('.kp-mid')),x:m.W*(i+.5)/14+j(20),vx:j(70),vy:-30-r()*46,s:j(520)}});
  return player(t=>{const k=eo((t-80)/420);o.from.classList.toggle('kp-dn',t<130);m.at(THIN+13*k);F.forEach((e,i)=>e.style.transform=`translateY(${f1((i?1:-1)*k*5)}px) rotate(${((i?1:-1)*k*.5).toFixed(2)}deg)`);if(!calm)jolt(slab,t,1);
    chips.forEach(c=>{const q=(t-90)/520;c.e.setAttribute('opacity',q>0&&q<1?1-q*q:0);c.e.setAttribute('transform',`translate(${f1(c.x+c.vx*q)} ${f1(m.y+c.vy*q+88*q*q)}) rotate(${f1(c.s*q)})`)})},1000,460)}

const answer=(slab,o)=>{const f=slab.querySelector('.kp-face');return o.mode==='juft'?join(slab,o):o.mode==='teng'?halves(slab,o):o.proof?crack(f,o):search(f,o)};
export function yoriq(slab,o){if(slab._yoriq)slab._yoriq.stop();const y=answer(slab,o);slab._yoriq={o,stop:y.stop};return y}

/* ---------- the end of a round: five pieces grow together into one slab ---------- */
export function besh(ol,res){
  const W=Math.max(240,Math.min(560,ol.clientWidth||336)),H=Math.round(cl(W*.29,84,130)),n=res.length,r=rng('besh'+res.join('')),T=9,q=()=>r()-.5;
  /* the n+1 edges from left to right: a cut side, n-1 broken ones, a cut side; each from top to bottom */
  const E=Array.from({length:n+1},(_,i)=>i===0?[[8,0],[0,9],[0,H-8],[9,H]]:i===n?[[W-10,0],[W,8],[W,H-10],[W-8,H]]:(x=>Array.from({length:5},(_,k)=>[x+(k&&k<4?(k%2?-1:1)*(3+r()*7):q()*6),H*k/4]))(W/n*i+q()*W*.03));
  const li=document.createElement('li'),id='kpf'+Math.random().toString(36).slice(2,8);li.className='kp-one';li.setAttribute('role','presentation');ol.classList.add('kp-on5');ol.append(li);
  const s=el('svg',{class:'kp-five',viewBox:`-10 -6 ${W+20} ${H+T+18}`,'aria-hidden':'true'},li),df=el('defs',{},s);
  for(const[k,c]of[['ok',['#FFFFFF','#E2F1F9','#A9CFE2']],['no',['#FFE4AE','#F9BF55','#E99C1B']]]){const g=el('linearGradient',{id:id+k,x1:0,y1:0,x2:.25,y2:1},df);c.forEach((v,i)=>el('stop',{offset:i/2,'stop-color':v},g))}
  res.forEach((v,i)=>{const P=[...E[i+1],...E[i].slice().reverse()],mx=(E[i][1][0]+E[i+1][1][0])/2,my=H/2,o=i-(n-1)/2,ok=v==='ok',
      g=el('g',{style:`--x:${f1(o*11)}px;--y:${f1(30+r()*34)}px;--r:${f1((i%2?1:-1)*(7+r()*8))}deg;--gx:${f1(o*2)}px;--d:${120+i*85}ms`},s);
    el('path',{d:D(P.map(p=>[p[0],p[1]+T]))+'Z',fill:ok?'#3F7898':'#9A6206'},g);el('path',{d:D(P)+'Z',fill:`url(#${id}${ok?'ok':'no'})`,stroke:'#fff','stroke-width':1.4,'stroke-opacity':.9,'stroke-linejoin':'round'},g);
    if(ok){const c=rough([[mx+q()*18,3],[mx-8+r()*4,H*.3],[mx+9,H*.62],[mx-3+r()*8,H-3]],r,9,1.6);el('path',{d:D(c),fill:'none',stroke:'#2B6382','stroke-width':1.5,opacity:.45},g);el('path',{d:D(c.map(p=>[p[0]+1.4,p[1]])),fill:'none',stroke:'#fff','stroke-width':1},g)}
    el('path',{d:ok?`M${f1(mx-10)} ${f1(my+1)}l7 7 13-15`:`M${f1(mx-7)} ${f1(my-7)}l14 14m0-14l-14 14`,fill:'none',stroke:ok?'#0F7A44':'#6B4100','stroke-width':4,'stroke-linecap':'round','stroke-linejoin':'round'},g)});
  if(still())s.classList.add('kp-whole');else requestAnimationFrame(()=>requestAnimationFrame(()=>s.classList.add('kp-whole')))}
