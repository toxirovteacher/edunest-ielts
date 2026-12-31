/* ---------- natija: one clear result after a test (IELTS - WORK - JS, the big night, 23.12.2026) ----------
   One picture (forty bars of ice on dark water: clear = right, amber = wrong, a ring = empty), one honest sentence, one red button that repairs up to three of the
   student's own mistakes (their bars turn clear), then 5, 20 or 60 minutes. The long page of before is one press away («Batafsil»). Somebody for whom the test was far
   too hard sees no bars and no number: kind words and five easy questions. The ice, the bars, the water and the blocks are 3 MAIN PLATFORMS' demo (test-copies/natija, _kit),
   taken over; the look: css/natija.css. No imports, no globals; the page loads it when a test is handed in (test.html, tahlil/edn.js) and gives it the data; it saves nothing. */
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),eo=x=>1-Math.pow(1-cl(x),3),f1=n=>n.toFixed(1);

/* ---- the rules, without a page (server/test/unit/natija_test.mjs). d = {st: {n: 'o' right | 'x' wrong | '-' empty}, groups: [[from, to], …], kind, n, raw, prev: the right
   answers of the last 40-question test of this skill, next: {b: the next band, n: right answers to it}} ---- */
const to=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i),cnt=(d,L,k)=>L.filter(q=>d.st[q]===k).length;
/* one sentence, only what the answers show; the first that is true */
export function natijaSay(d){const N=d.n,L=to(1,N),e=cnt(d,L,'-'),an=N-e,rd=d.kind==='reading',G=d.groups.map(([a,z],i)=>({i,s:z-a+1,o:cnt(d,to(a,z),'o')}));
  if(d.raw===N)return 'Hammasi to‘g‘ri: bitta ham xato yo‘q.';
  if(an<N/2)return an?`${an} ta savolga javob berdingiz, ${d.raw?d.raw+' tasi to‘g‘ri':'hozircha to‘g‘risi yo‘q'}.`:'Bu safar javob yozilmagan.';
  const why=d.free?'.':rd?': vaqt yetmagan bo‘lishi mumkin.':': audiodan orqada qolgan bo‘lishingiz mumkin.';   /* free: a try without a clock, so no reason is guessed */let q0=N;while(q0&&d.st[q0]==='-')q0--;
  if(N-q0>=8)return `${q0}-savoldan keyin javob yo‘q${why}`;
  let best=0,at=0;for(let q=10;q<=N-8;q+=5){const A=to(q+1,N),z=cnt(d,A,'-')/A.length,b=(e-cnt(d,A,'-'))/q;if(z>=.5&&b<=.12&&z-b>best+.001){best=z-b;at=q}}
  if(at)return `${at}-savoldan keyin javob kam${why}`;
  if(d.prev!=null&&d.raw-d.prev>=2)return `O‘tgan safargidan ${d.raw-d.prev} ta ko‘p to‘g‘ri javob.`;
  const w=G.slice().sort((a,b)=>a.o/a.s-b.o/b.s)[0],R=G.filter(g=>g!==w),av=R.reduce((s,g)=>s+g.o,0)/R.reduce((s,g)=>s+g.s,0);
  if(R.length&&w.s-w.o>=4&&av-w.o/w.s>=.3)return `Eng qiyini ${rd?`${w.i+1}-matn`:`Part ${w.i+1}`} bo‘ldi: ${w.o} / ${w.s}.`;
  if(d.next&&d.next.n<=3)return `Band ${(+d.next.b).toFixed(1)} uchun ${d.next.n} ta to‘g‘ri javob yetmadi.`;
  return d.raw/N>=.6?`Yaxshi natija: ${N-d.raw} ta savol qoldi.`:d.raw?`${d.raw} ta to‘g‘ri javobingiz bor. Shulardan boshlaymiz.`:'Bu safar to‘g‘ri javob topilmadi. Osonidan boshlaymiz.'}
/* far too hard: tried (a third of it answered), but no more than one right answer in eight */
export const natijaSoft=d=>d.n-cnt(d,to(1,d.n),'-')>=d.n*.3&&d.raw<=d.n/8;
/* the mistakes the red button repairs: up to three, in order; of one part when it has three (one text, one piece of audio), wrong answers before empty ones.
   can(n) = this question can be repaired here */
export function natijaThree(d,can){const W=to(1,d.n).filter(q=>d.st[q]!=='o'&&(!can||can(q))),x=q=>d.st[q]==='x'?0:1,by=d.groups.map(([a,z])=>W.filter(q=>q>=a&&q<=z)),
  P=by.filter(L=>L.length>=3).sort((a,b)=>b.filter(q=>!x(q)).length-a.filter(q=>!x(q)).length)[0];
  return (P||W).slice().sort((a,b)=>x(a)-x(b)||a-b).slice(0,3).sort((a,b)=>a-b)}
/* a repair card for the one-card player (fx/karta.js) from question q of a Reading analysis (ielts-<id>-an): TRUE / FALSE / NOT GIVEN and YES / NO / NOT GIVEN only.
   The text = the sentences that hold the answer, was = the student's own wrong answer (it stands there as already tried) → {card, para} | null */
/* the lesson «Qadam-baqadam» (3 MAIN PLATFORMS' page qadam/) for the Reading type that was answered wrong most often, twice at least; as often: the earlier one. Empty answers do not count:
   that is the time, not the type. D = the analysis with its own names of the types; matching sentence endings has no lesson. {t: the page's ?tur=, name} or null */
const TUR={'TRUE / FALSE / NOT GIVEN':'tfng','YES / NO / NOT GIVEN':'ynng','Matching headings':'headings','Matching information':'info','Matching features':'match','Classification':'match','Multiple choice':'choice','Short answer':'short'};
['Summary','Sentence','Note','Table','Flow-chart'].forEach(x=>{TUR[x+' completion']='gaps'});TUR['Diagram labelling']='gaps';
export function natijaTur(D,st){const c={};to(1,Object.keys(st).length).forEach(n=>{const s=st[n]==='x'&&D&&D.q&&D.q[n]&&D.q[n].skill;if(TUR[s])c[s]=(c[s]||0)+1});
  const s=Object.keys(c).reduce((a,k)=>c[k]>=2&&(!a||c[k]>c[a])?k:a,'');return s?{t:TUR[s],name:{tfng:'True, False, Not Given',ynng:'Yes, No, Not Given'}[TUR[s]]||s}:null}
const plain=s=>String(s||'').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;|\u00a0/g,' ').replace(/&([lr])squo;/g,(m,a)=>a==='l'?'‘':'’').replace(/&([lr])dquo;/g,(m,a)=>a==='l'?'“':'”').replace(/&[mn]dash;/g,'–').replace(/&\w+;/g,' ').replace(/\s+/g,' ').trim();
export function natijaCard(D,q,was,id){const x=D&&D.q&&D.q[q],key=((D&&D.key||{})[q]||[])[0],O=((x&&x.opts)||[]).map(o=>o[0]);
  if(!x||!key||!Array.isArray(x.ev)||!x.ev.length||!/^(TRUE,FALSE|YES,NO),NOT GIVEN$/.test(O.join())||!O.includes(key))return null;
  const ev=x.ev.map(plain),para=ev.reduce((a,b)=>a?a+(/[.!?][”"’')\]]*$/.test(a)?' ':' … ')+b:b,''),low=para.toLowerCase();let hint=null;
  for(const p of x.pairs||[]){const w=plain(p&&p[1]),i=w?low.indexOf(w.toLowerCase()):-1;if(i>=0&&w.length<para.length*.7){hint=[i,i+w.length];break}}
  const tr=trapOf(x.tt,key,O[0]==='YES');
  return {para,card:{id:id+'-'+q,t:'tfng',p:0,text:plain(x.text),opts:O,k:[key],proof:key==='NOT GIVEN'?null:[0,para.length],hint,why:plain(x.why),tt:x.tt||'',trapName:tr?tr[0]:'',trapLine:tr?tr[1]:'',help:[],lvl:1,was:was&&was!==key&&O.includes(was)?was:undefined}}}
/* the traps' names and lines, as in savol/savollar.json (IELTS materials), so one trap has one name everywhere. The words depend on the right answer (T, F, N): what is true of FALSE must never
   stand on a NOT GIVEN statement; no line for an answer = no trap on the card, the reason alone */
const NAME={scope:{'*':['Kichik so‘z, katta farq','«all», «only», «most», «more than» kabi kichik so‘zlar javobni o‘zgartiradi.']},
  echo:{F:['Tanish so‘z, boshqa ma’no','Savoldagi so‘z matnda bor, lekin matn boshqa narsani aytadi.'],N:['Tanish so‘z bor, javob yo‘q','Savoldagi ba’zi so‘zlar matnda bor, lekin savolning javobi yo‘q.']},
  ngf:{'*':['FALSE yoki NOT GIVEN','FALSE — matn teskarisini aytadi. NOT GIVEN — matn bu haqda gapirmaydi.']},para:{T:['Boshqa so‘z, bir xil ma’no','Matnda xuddi shu ma’no boshqa so‘zlar bilan aytilgan.']},
  place:{T:['To‘g‘ri mavzu, boshqa gap','Tanish so‘z bir gapda, javob esa boshqa gapda.'],F:['To‘g‘ri mavzu, boshqa gap','Tanish so‘z bir gapda, javob esa boshqa gapda.']}};
function trapOf(tt,key,yn){const o=NAME[tt],k=key==='NOT GIVEN'?'N':/^(TRUE|YES)$/.test(key)?'T':'F',w=o&&(o[k]||o['*']);return w?yn?w.map(s=>s.replace(/FALSE/g,'NO')):w:null}

/* ---------- ice (the kit) ---------- */
function rng(s){let h=1779033703^s.length;for(const c of s){h=Math.imul(h^c.charCodeAt(0),3432918353);h=h<<13|h>>>19}
  return()=>{h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);return((h^=h>>>16)>>>0)/4294967296}}
function outline(W,H,r){const a=9+r()*6,b=14+r()*9,c=12+r()*9,d=9+r()*7,x=W*(.6+r()*.22),y=H*(.5+r()*.22),z=H*(.24+r()*.2);
  return[[a,0],[x-10,0],[x-3,3.4],[x+8,0],[W-b,0],[W,b*.75],[W,y-9],[W-3.4,y],[W,y+11],[W,H-c],[W-c*1.15,H],[d*1.3,H],[0,H-d],[0,z+9],[3,z],[0,z-10],[0,a*1.1]]}
function ice(cv,W,H,P,seed,night){
  const q=Math.min(2,devicePixelRatio||1),g=cv.getContext('2d'),r=rng('ice'+seed),lt=night?'186,220,240':'255,255,255',dk=night?'2,9,16':'66,106,136';
  cv.width=Math.round(W*q);cv.height=Math.round(H*q);g.scale(q,q);g.lineJoin='round';
  // planes that start at the edges, so the words in the middle stay calm
  for(let i=0;i<11;i++){const s=i%4,k=.06+r()*.88,a=s===0?[k*W,0]:s===1?[W,k*H]:s===2?[k*W,H]:[0,k*H],t=Math.atan2(H/2-a[1],W/2-a[0])+(r()-.5)*1.7,l=55+r()*130,w=.18+r()*.42,
      b=[a[0]+Math.cos(t-w)*l,a[1]+Math.sin(t-w)*l],m=l*(.55+r()*.7),c=[a[0]+Math.cos(t+w)*m,a[1]+Math.sin(t+w)*m],G=g.createLinearGradient(a[0],a[1],(b[0]+c[0])/2,(b[1]+c[1])/2),on=i%3!==1;
    G.addColorStop(0,`rgba(${on?lt:dk},${on?(night?.2:.95):(night?.42:.17)})`);G.addColorStop(1,`rgba(${on?lt:dk},0)`);
    g.fillStyle=G;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineTo(c[0],c[1]);g.closePath();g.fill();
    const L=g.createLinearGradient(a[0],a[1],b[0],b[1]);L.addColorStop(0,`rgba(${dk},${night?.7:.3})`);L.addColorStop(1,`rgba(${dk},0)`);
    g.strokeStyle=L;g.lineWidth=1;g.beginPath();g.moveTo(a[0]+1,a[1]+1);g.lineTo(b[0]+1,b[1]+1);g.stroke();
    const M=g.createLinearGradient(a[0],a[1],b[0],b[1]);M.addColorStop(0,`rgba(${lt},${night?.45:1})`);M.addColorStop(1,`rgba(${lt},0)`);
    g.strokeStyle=M;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}
  // chains of bubbles, as in lake ice
  for(let k=0;k<4;k++){let x=k%2?W-7-r()*12:7+r()*12,y=H*(.16+r()*.7);for(let i=0,n=2+r()*4|0;i<n;i++){const R=.6+r()*r()*2.6;g.beginPath();g.arc(x,y,R,0,7);g.fillStyle=`rgba(${lt},${night?.3:.95})`;g.fill();
      g.strokeStyle=`rgba(${dk},${night?.6:.38})`;g.lineWidth=.6;g.stroke();x+=(r()-.5)*11;y+=4+r()*13}}
  // the cut edge: bright where light falls, blue where it does not
  for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1,k=(dy/n)*-.5+(-dx/n)*-.86;
    g.strokeStyle=k>0?`rgba(${lt},${night?.35+.5*k:1})`:`rgba(${dk},${night?.75:.2+.3*-k})`;g.lineWidth=k>0?4:3.4;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}
  const I=P.map(p=>[W/2+(p[0]-W/2)*(1-13/W),H/2+(p[1]-H/2)*(1-13/H)]);
  g.strokeStyle=`rgba(${dk},${night?.35:.13})`;g.lineWidth=1;g.beginPath();I.forEach((p,i)=>i?g.lineTo(p[0]+.8,p[1]+.8):g.moveTo(p[0]+.8,p[1]+.8));g.closePath();g.stroke();
  g.strokeStyle=`rgba(${lt},${night?.16:.9})`;g.beginPath();I.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.stroke()}

/* ---------- one bar: clear ice, amber (missed), or only its outline on the water ---------- */
const back=x=>{x=cl(x)-1;return 1+2.1*x*x*x+1.1*x*x},io=x=>{x=cl(x);return x*x*(3-2*x)};
const sheet=(w,h,q)=>{const c=document.createElement('canvas');c.width=Math.ceil(w*q);c.height=Math.ceil(h*q);const g=c.getContext('2d');g.scale(q,q);return[c,g]};
const poly=(g,P)=>{g.beginPath();P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath()};
const grad=(g,a,b,S)=>{const G=g.createLinearGradient(0,a,0,b);S.forEach((c,i)=>G.addColorStop(i/(S.length-1),c));return G};
const seg=(g,a,b,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()};
/* a sawn block of ice seen from its corner, always wider than high: a flat slanted top, two sides, one broken corner. Never a pillar, never a point (the teacher's word, 24.12.2026) */
const BLK=(w,h,r)=>{const a=h*(.2+r()*.12),b=h*(.22+r()*.12),x=w*(.15+r()*.09),z=w*(.74+r()*.1),s=h*r()*.07,k=[w*(.42+r()*.2),h*(.43+r()*.09)],L=r()<.5,c=w*(.09+r()*.05);
  /* top = the sawn face; O = the outline; k = the near corner of the top; the broken corner is on the left or on the right side of the top */
  return{k,L,a,b,top:[[0,a],[x,s],[z,h*.07-s],[w,b],k],O:L?[[0,a+h*.2],[c,a*.72],[x+c,s],[z,h*.07-s],[w,b],[w,h],[0,h]]:[[0,a],[x,s],[z-c,h*.07-s],[w-c,b*.72],[w,b+h*.2],[w,h],[0,h]],kb:k[0]+(r()-.5)*w*.08}};
function clearBar(g,w,h,r,q){           // clear ice, lit from the left; its foot goes dark in the water
  const B=BLK(w,h,r),{k,kb,O,a,b}=B;
  g.save();g.shadowColor='rgba(146,216,248,.6)';g.shadowBlur=w*.4*q;poly(g,O);g.fillStyle='#9CC9E0';g.fill();g.restore();
  g.save();poly(g,O);g.clip();
  poly(g,[[0,a],k,[kb,h],[0,h]]);g.fillStyle=grad(g,a,h,['#E4F4FC','#B5D9EA','#76ABC8','#3B7591']);g.fill();
  poly(g,[[w,b],k,[kb,h],[w,h]]);g.fillStyle=grad(g,b,h,['#A9D2E6','#6FA8C5','#3E7A99','#1B455D']);g.fill();
  /* what is seen inside clear ice */
  for(let i=0;i<4;i++){const l=i%2,u=l?0:w,y=h*(.42+r()*.34),z=k[0]+(l?-1:1)*w*r()*.2,t=h*(.12+r()*.2);poly(g,[[u,y],[z,y+t*(r()-.2)],[u,y+t]]);g.fillStyle=i%3?`rgba(255,255,255,${.16+r()*.26})`:`rgba(14,54,80,${.14+r()*.14})`;g.fill()}
  poly(g,B.top);const T=g.createLinearGradient(0,0,w,h*.4);T.addColorStop(0,'#FFFFFF');T.addColorStop(1,'#D3EBF6');g.fillStyle=T;g.fill();
  const m=w*(.22+r()*.3),e0=w*(.16+r()*.2);poly(g,[[m,h*(.1+r()*.05)],[m+e0,h*(.08+r()*.06)],[m+e0*r(),h*(.2+r()*.12)]]);g.fillStyle='rgba(140,196,222,.22)';g.fill();
  if(B.L){poly(g,[O[0],O[1],[w*.2,a+h*.1]]);g.fillStyle='rgba(255,255,255,.75)';g.fill()}else{poly(g,[O[3],O[4],[w*.8,b+h*.1]]);g.fillStyle='rgba(236,248,255,.6)';g.fill()}
  g.lineCap=g.lineJoin='round';const e=Math.max(.8,w*.035);seg(g,[0,a],k,'rgba(255,255,255,.95)',e);seg(g,k,[w,b],'rgba(255,255,255,.8)',e);seg(g,k,[kb,h*.92],'rgba(255,255,255,.5)',e);
  poly(g,O);g.strokeStyle=grad(g,0,h,['rgba(255,255,255,1)','rgba(235,248,255,.7)','rgba(160,210,232,.15)']);g.lineWidth=1.4;g.stroke();
  g.restore();foot(g,w,h)}
const CR=(w,h)=>[[w*.24,h*.12],[w*.35,h*.27],[w*.41,h*.3],[w*.47,h*.52],[w*.58,h*.6],[w*.62,h*.8],[w*.71,h]];
function amberBar(g,w,h,r,q){           // the same block, lower, amber, cracked through from the top to the water
  const B=BLK(w,h,r),{k,kb,O,a,b}=B;
  g.save();g.shadowColor='rgba(245,158,11,.42)';g.shadowBlur=w*.34*q;poly(g,O);g.fillStyle='#D98A14';g.fill();g.restore();
  g.save();poly(g,O);g.clip();
  poly(g,[[0,a],k,[kb,h],[0,h]]);g.fillStyle=grad(g,a,h,['#FFC65C','#F59E0B','#B56D06','#6B3F05']);g.fill();
  poly(g,[[w,b],k,[kb,h],[w,h]]);g.fillStyle=grad(g,b,h,['#E8940F','#B66E08','#764507','#3B2204']);g.fill();
  poly(g,B.top);g.fillStyle=grad(g,0,h*.45,['#FFF0CF','#FFD27A']);g.fill();
  const C=CR(w,h),d=w*.05,run=(o,c,l)=>{g.beginPath();C.forEach((p,i)=>i?g.lineTo(p[0]+o,p[1]):g.moveTo(p[0]+o,p[1]));g.strokeStyle=c;g.lineWidth=l;g.stroke()};g.lineJoin=g.lineCap='round';
  run(d*.9,'rgba(255,240,208,.8)',Math.max(.7,w*.03));run(0,'#241302',Math.max(1.2,w*.045));seg(g,C[4],[w*.74,h*.52],'#241302',Math.max(.8,w*.026));
  poly(g,O);g.strokeStyle=grad(g,0,h,['rgba(255,247,226,.95)','rgba(255,214,138,.5)','rgba(120,70,8,.1)']);g.lineWidth=1.3;g.stroke();
  g.restore();foot(g,w,h)}
function foot(g,w,h){const G=g.createLinearGradient(0,h*.8,0,h);G.addColorStop(0,'rgba(6,18,28,0)');G.addColorStop(1,'rgba(6,18,28,.72)');g.save();g.globalCompositeOperation='source-atop';g.fillStyle=G;g.fillRect(-9,h*.8,w+18,h*.2+1);g.restore()}
const ring=(w,d)=>[[-w/2,0],[-w*.27,-d],[w*.29,-d*.94],[w/2,.2],[w*.25,d],[-w*.3,d*.96]];
function outlineOnWater(g,x,y,w,a){const d=w*.17;g.save();g.translate(x,y);poly(g,ring(w,d));g.fillStyle=`rgba(6,16,25,${.5*a})`;g.fill();g.lineJoin='round';g.lineWidth=1.15;g.strokeStyle=`rgba(206,226,240,${.62*a})`;g.stroke();g.restore()}
/* a painted bar with its broken mirror picture in the water; m = room for the light around it */
function sprite(paint,w,h,seed,q,k=.44){const m=Math.ceil(w*.62)+3,[c,g]=sheet(w+2*m,h+m,q);g.translate(m,m);paint(g,w,h,rng(seed),q);
  const mh=h*k,[c2,g2]=sheet(w+2*m,mh+m,q),wr=rng(seed+'w'),ph=wr()*6.3,fq=.5*Math.pow(16/w,.62),am=Math.max(1,w/22);
  for(let y=0;y<mh;y++){const sy=(m+h-y/k-1/k)*q;if(sy<0)break;g2.globalAlpha=.46*Math.pow(1-y/mh,1.5);g2.drawImage(c,0,sy,c.width,Math.max(1,q/k),am*(Math.sin(y*fq+ph)*Math.min(2.4,.15+y*.05)+Math.sin(y*fq*2.3+ph*2)*.3),y,w+2*m,1.12)}
  g2.globalCompositeOperation='destination-out';g2.globalAlpha=1;for(let y=5+wr()*5;y<mh;y+=4+wr()*8){const l=w*(.3+wr()*.8);g2.fillStyle=`rgba(0,0,0,${.22+.4*y/mh})`;g2.fillRect(m+(w-l)*wr(),y,l,.7+wr()*.8)}
  return{c,c2,w,h,m,mh,q}}
/* the bar stands with its foot at (x, y); up = the share that has come out of the water */
function stand(g,s,x,y,up,al=1){const o=(1-up)*(s.h+3);if(o>s.h+s.m||al<=0)return;g.globalAlpha=al;const W=s.w+2*s.m,vis=s.h+s.m-Math.max(0,o);
  if(vis>0)g.drawImage(s.c,0,0,s.c.width,Math.min(s.c.height,vis*s.q),x-W/2,y-s.h-s.m+o,W,Math.min(s.c.height/s.q,vis));
  const ro=(1-up)*s.mh,rv=s.mh-Math.max(0,ro);if(rv>1){g.drawImage(s.c2,0,Math.max(0,ro)*s.q,s.c2.width,rv*s.q,x-W/2,y,W,rv)}g.globalAlpha=1}

/* ---------- night water: painted once behind everything ---------- */
function water(cv,hz){const W=cv.offsetWidth,H=cv.offsetHeight,q=Math.min(2,devicePixelRatio||1),g=cv.getContext('2d'),r=rng('water');cv.width=W*q;cv.height=H*q;g.scale(q,q);
  let G=g.createLinearGradient(0,hz,0,H);G.addColorStop(0,'rgba(20,56,76,.5)');G.addColorStop(.28,'rgba(10,26,38,.72)');G.addColorStop(1,'rgba(6,11,17,.94)');g.fillStyle=G;g.fillRect(0,hz,W,H-hz);
  // far ice on the horizon
  let x=-10;const P=[[-10,hz]];while(x<W+10){P.push([x,hz-3-r()*r()*11]);x+=9+r()*26}P.push([W+10,hz]);poly(g,P);G=g.createLinearGradient(0,hz-18,0,hz);G.addColorStop(0,'rgba(132,190,216,.5)');G.addColorStop(1,'rgba(36,82,106,.32)');g.fillStyle=G;g.fill();
  g.strokeStyle='rgba(206,236,250,.34)';g.lineWidth=.9;g.beginPath();P.slice(1,-1).forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();
  g.save();g.translate(W/2,hz);g.scale(1,.12);G=g.createRadialGradient(0,0,0,0,0,W*.62);G.addColorStop(0,'rgba(196,236,252,.5)');G.addColorStop(1,'rgba(120,190,220,0)');g.fillStyle=G;g.fillRect(-W,0,2*W,W);g.restore();
  g.lineCap='round';for(let i=0;i<190;i++){const d=Math.pow(r(),1.5),y=hz+2+d*(H-hz),s=W*(.16+.62*d),X=W/2+(r()+r()-1)*s,l=(5+r()*30)*(.4+d*1.2),low=1-.82*cl((y/H-.52)/.16);g.strokeStyle=`rgba(178,224,245,${((.05+.24*r())*(1-.78*d)*low).toFixed(3)})`;g.lineWidth=.6+d*.9;g.beginPath();g.moveTo(X-l/2,y);g.quadraticCurveTo(X,y+(r()-.5)*1.6,X+l/2,y);g.stroke()}}

/* one piece of the result is a sawn block, always wider than high (at most 0.8): thin pillars, and one alone in a weak part, looked wrong (the teacher, 24.12.2026; drawing and sizes: IELTS design).
   25.12.2026: nor may two of them that stand together (all the others empty) read as one upright shape. The second line of a part stands half a piece to the side, like bricks, and the two lines with their
   mirror are never higher than 1.2 of the width of two such pieces; between two parts there is as much air as a block is high.
   room = the width beside the labels, rh = a part's height, most = the longest part's questions, keep = this many lines (Bars: those of the first drawing) → {p: from piece to piece, w, tall: the highest,
   ln: lines for one part: two when the rows are tall (a phone), gap: the air between the two} */
export function barSize(room,rh,most,big,keep){const n=big?most:Math.max(10,most),ln=big?1:keep||(rh>2.6*room/n?2:1),per=Math.ceil(n/ln),p=big?Math.min(64,room/n):room/(ln>1?Math.max(per,n-per+.5):per),w=p*(big?.82:.88),gap=ln>1?Math.min(rh*.075,w*.3):0;
  return{p,w,ln,gap,tall:Math.min(w*.8,big?rh*.64:ln>1?Math.min((rh-gap)/3,(1.2*(w+p/2)-gap)/2.44):rh/2)}}
/* the light at an empty place (its middle at 0, 0; the hole is .92 w wide): low and wide on the water, never a column under the hole */
export const holeLight=w=>({x:-.86*w,y:-.14*w,w:1.72*w,h:.44*w});
/* ---------- the bars: groups [[1,13],…], st = {n:'o' right | 'x' missed | '-' empty}; big = the five bars of the easy round ---------- */
function Bars(cv,groups,st,big){
  const S={ln:0,wd:0,t:-1,wait:0,heal:null,fixed:new Set(),glint:-99,rows:[]},RISE=big?640:430,STEP=big?230:24.6;let g,W,H,q,B=[],glow,ghost,raf=0;
  S.size=()=>{W=cv.offsetWidth;H=cv.offsetHeight;if(!W||!H)return;q=Math.min(2.5,devicePixelRatio||1);cv.width=Math.round(W*q);cv.height=Math.round(H*q);g=cv.getContext('2d');B=[];S.rows=[];
    const n=groups.length,rh=H/n,left=big?0:12,lab=big?0:W<600?86:98,most=Math.max(...groups.map(([a,z])=>z-a+1)),{p,w,tall,ln,gap}=barSize(W-left-lab,rh,most,big,Math.abs(W-S.wd)<20?S.ln:0);let k=0;S.ln=ln;S.wd=W;   /* the same width (or a scroll bar's difference): the lines stay, only the size follows the height */
    groups.forEach(([a,z],j)=>{const c=z-a+1,per=ln>1?Math.ceil(Math.max(10,most)/2):c,base=l=>rh*j+(ln>1?rh*.8-(l?0:tall+gap):rh*(big?.8:.75)),x0=big?(W-c*p)/2:left;S.rows.push({y:ln>1?(base(0)-tall+base(1))/2+16:base(0),x:x0+p*Math.max(Math.min(c,per),c>per?c-per+.5:0)});   /* two lines: the label stands in the middle of them */
      for(let i=a;i<=z;i++){const r=rng('bar'+i+(big?'b':'')),s=st[i],h=tall*(.88+.12*r()),l=Math.floor((i-a)/per),y=base(l),b={n:i,j,s,x:x0+p*(i-a-l*per+(l?1:.5)),y,w,h,at:k++*STEP,d:[0,1,2].map(()=>[(r()-.5)*w*2.6,-46-r()*62,.7+r()*.8])};
        if(s==='o'||s==='x')b.ice=sprite(clearBar,w,h,'c'+i,q,big?.32:ln>1&&!l?.2:.44);if(s==='x')b.amb=sprite(amberBar,w,tall*(.7+.08*r()),'a'+i,q);B.push(b)}});
    S.end=B[B.length-1].at+RISE;cv.dataset.r=Math.round(Math.max(...S.rows.map(r=>r.x)));const[c2,u]=sheet(64,64,1),R=u.createRadialGradient(32,32,0,32,32,32);R.addColorStop(0,'rgba(214,242,255,.9)');R.addColorStop(1,'rgba(150,215,245,0)');u.fillStyle=R;u.fillRect(0,0,64,64);glow=c2;const[c3,v]=sheet(64,64,1),V=v.createRadialGradient(32,32,0,32,32,32);V.addColorStop(0,'rgba(176,228,250,.62)');V.addColorStop(.35,'rgba(120,192,226,.34)');V.addColorStop(1,'rgba(90,160,196,0)');v.fillStyle=V;v.fillRect(0,0,64,64);ghost=c3;S.paint()};
  const wave=(x,y,w,k,a)=>{if(k<=0||k>=1)return;const e=eo(k);g.strokeStyle=`rgba(200,234,250,${(a*(1-k)).toFixed(3)})`;g.lineWidth=1.2;g.beginPath();g.ellipse(x,y,w*(.5+1.5*e),w*(.14+.4*e),0,0,7);g.stroke()},
    drops=(b,ms)=>{const k=ms/520;if(k<=0||k>=1)return;const s=ms/1000;g.fillStyle=`rgba(226,245,255,${(.95*(1-k)).toFixed(3)})`;b.d.forEach(([vx,vy,r])=>{const y=vy*s+190*s*s*2;if(y<2){g.beginPath();g.arc(b.x+vx*s*2.2+(vx>0?1:-1)*b.w*.4,b.y+y,r*(big?1.8:1),0,7);g.fill()}})},
    flash=(x,y,R,a)=>{if(a<=0)return;g.save();g.globalCompositeOperation='lighter';g.globalAlpha=a;g.drawImage(glow,x-R,y-R*.8,2*R,1.6*R);g.restore()},
    seam=(b,a,hot)=>{const h=b.amb.h,C=CR(b.w,h);g.save();g.translate(b.x-b.w/2,b.y-h);g.lineJoin='round';g.lineCap='round';g.beginPath();C.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));
      if(hot>0){g.strokeStyle=`rgba(255,255,255,${.4*hot})`;g.lineWidth=b.w*.4;g.stroke()}g.strokeStyle=`rgba(255,255,255,${a})`;g.lineWidth=Math.max(1.1,b.w*.05)+hot*1.2;g.stroke();g.restore()};
  S.paint=()=>{if(!g)return;g.setTransform(q,0,0,q,0,0);g.clearRect(0,0,W,H);const soft=S.gone?0:S.calm>0?1-cl((S.calm-150)/750):1,tp=S.calm>0?S.calm:S.t>=0&&!big?S.t:-1;
    if(tp>=0)for(let i=0;i<(S.calm>0?5:2);i++){const k=(tp-i*(S.calm>0?170:120))/(S.calm>0?1100:760);if(k>0&&k<1){const e=eo(k);g.strokeStyle=`rgba(190,230,248,${(.42*(1-k)).toFixed(3)})`;g.lineWidth=1.6-k;g.beginPath();g.ellipse(W/2,H+34,W*(.12+.75*e),H*(.05+.95*e)*(S.calm>0?.8:.95),0,Math.PI,2*Math.PI);g.stroke()}}
    if(tp>=0){g.globalCompositeOperation='destination-out';g.fillStyle=grad(g,H-80,H,['rgba(0,0,0,0)','rgba(0,0,0,1)']);g.fillRect(0,H-80,W,80);g.globalCompositeOperation='source-over'}
    for(const b of B){const ms=S.t-b.at,u=S.t<0?0:ms/RISE,H0=S.heal&&S.heal.n===b.n?S.heal.u:-1;
      const a=soft*(b.s==='-'?1:1-cl(u*2))*(big&&S.t<0?S.wait:1),dim=S.t<0?1:1-cl(ms/300);
      if(a*dim>.01){g.globalAlpha=a*dim;const l=holeLight(b.w);g.drawImage(ghost,b.x+l.x,b.y+l.y,l.w,l.h);g.globalAlpha=1}if(a>.01)outlineOnWater(g,b.x,b.y,b.w*.92,a);
      if(b.s==='-'||u<=0)continue;wave(b.x,b.y,b.w,(ms-50)/720,.62);
      if(b.s==='o'){stand(g,b.ice,b.x,b.y,back(u));flash(b.x,b.y,b.w*1.5,.5*(1-cl(ms/420)))}
      else if(H0>=0){const e2=io((H0-.2)/.34),e3=back((H0-.3)/.5),f=b.amb.h/b.ice.h;if(e2>0)stand(g,b.ice,b.x,b.y,f+(1-f)*(H0<.3?0:e3),e2);if(e2<1)stand(g,b.amb,b.x,b.y,1,1-e2);
        seam(b,cl(H0/.18)*(1-.5*cl((H0-.6)/.4)),cl(H0/.2)*(1-cl((H0-.42)/.3)));flash(b.x,b.y-b.h*.45,b.w*3.2,.62*cl(H0/.25)*(1-cl((H0-.4)/.45)));wave(b.x,b.y,b.w*1.2,(H0-.3)/.5,.9);wave(b.x,b.y,b.w*1.2,(H0-.42)/.5,.6);drops(b,(H0-.3)*1500)}
      else if(S.fixed.has(b.n)){stand(g,b.ice,b.x,b.y,1);seam(b,.5,0)}else stand(g,b.amb,b.x,b.y,back(u));
      if(b.s==='o')drops(b,ms-70);
      const gl=.6*Math.max(0,1-Math.abs(b.x-S.glint)/(b.w*2.4));if(gl>0&&(b.s==='o'||S.fixed.has(b.n))){g.globalCompositeOperation='lighter';stand(g,b.ice,b.x,b.y,1,gl);g.globalCompositeOperation='source-over'}}};
  S.seen=t=>B.filter(b=>b.s==='o'&&b.at+140<=t).length;S.rowDone=(j,t)=>{const l=B.filter(b=>b.j===j).pop();return t>=l.at+260};S.box=n=>B.find(b=>b.n===n);S.W=()=>W;S.H=()=>H;
  S.run=(ms,f,end)=>{cancelAnimationFrame(raf);const t0=performance.now();(function k(now){const t=Math.max(0,now-t0);f(Math.min(t,ms));S.paint();if(t<ms)raf=requestAnimationFrame(k);else end&&end()})(t0)};
  S.stop=()=>cancelAnimationFrame(raf);
  return S}

/* ---------- how much time next: three blocks of ice, each as thick as its time ---------- */
function thick(cv,T,seed){const w=cv.offsetWidth,h=cv.offsetHeight,q=Math.min(2,devicePixelRatio||1),g=cv.getContext('2d'),fh=h-T-3,P=outline(w,fh,rng('blk'+seed)),r=rng('side'+seed);cv.width=Math.round(w*q);cv.height=Math.round(h*q);g.scale(q,q);
  const C=[[172,214,234],[96,152,182],[38,88,114],[15,45,63]],mix=t=>{const i=Math.min(2,Math.floor(t*3)),k=t*3-i;return'rgb('+C[i].map((c,j)=>Math.round(c+(C[i+1][j]-c)*k)).join(',')+')'};
  for(let d=T;d>=0;d--){g.save();g.translate(0,d);poly(g,P);g.fillStyle=mix(Math.min(1,d/Math.max(T,14)));g.fill();g.restore()}
  // the cut side: layers, planes and bubbles of thick ice
  g.save();g.beginPath();g.rect(0,fh-22,w,T+26);g.clip();for(let i=0,x=6;x<w-10;i++){const n=16+r()*46,y=fh-2;g.beginPath();g.moveTo(x,y);g.lineTo(x+n,y);g.lineTo(x+n*(.5+r()*.6),y+T*(.6+r()*.4));g.closePath();g.fillStyle=i%2?`rgba(235,249,255,${.1+r()*.2})`:`rgba(8,34,50,${.1+r()*.16})`;g.globalCompositeOperation='source-atop';g.fill();x+=n*.7}
  for(let i=0;i<T*.9;i++){g.beginPath();g.arc(w*(.04+r()*.92),fh+2+r()*(T-4),.6+r()*r()*1.9,0,7);g.fillStyle='rgba(240,250,255,.6)';g.fill()}g.restore();
  const c2=document.createElement('canvas');ice(c2,w,fh,P,'b'+seed,false);g.save();poly(g,P);g.clip();g.fillStyle=grad(g,0,fh,['#FCFEFF','#EAF5FB','#CFE6F2','#B2D3E3']);g.fillRect(0,0,w,fh);g.drawImage(c2,0,0,w,fh);
  const V=g.createRadialGradient(w*.4,fh/2,10,w*.4,fh/2,w*.46);V.addColorStop(0,'rgba(246,251,254,.8)');V.addColorStop(1,'rgba(246,251,254,0)');g.fillStyle=V;g.fillRect(0,0,w,fh);g.restore()}
/* the same block in the shade, for the two that were not chosen */
function shade(cv,src){const g=cv.getContext('2d');cv.width=src.width;cv.height=src.height;g.drawImage(src,0,0);g.globalCompositeOperation='multiply';g.fillStyle='#7599B0';g.fillRect(0,0,cv.width,cv.height);g.globalCompositeOperation='destination-in';g.drawImage(src,0,0)}

/* ---------- the page ----------
   o = {title, d (above, + groups' third item = the part's name), band: '6.5' | '', bandNote, soft, easy(): the five easy questions, can(n) = this question can be repaired here,
        fix(ns) → Promise<[numbers that are right now]>, hear: {say(n), go(ns) → Promise<{ok, seen}>} in its place for a Listening test with its places (fx/joy.js), other: [label, fn] in the place of the repair when nothing can be repaired here, healed(k) → the lines under «k ta xato tuzatildi»,
        time: [[minutes, title, line, go()], …], or a function of (the places to hear in five minutes, how to open them) that gives them; easy: go() or [label, go()], links: [[label, fn], …], saved: the receipt's HTML, calm, sound(name), speaker(button)} → {fig(raw, band), saved(html), hide(), show(), destroy()} */
const SHARD=['M4 8 10 1.5 20 3.5 23.5 12 18.5 22 7.5 22.5 1.5 15.5Z'];
export function natija(o){const D=document,V=self,calm=()=>!!(typeof o.calm==='function'?o.calm():o.calm),snd=n=>{if(o.sound)try{o.sound(n)}catch(e){}},E=(t,c,h)=>{const e=D.createElement(t);if(c)e.className=c;if(t==='button')e.type='button';if(h!=null)e.innerHTML=h;return e};
  let d=o.d,band=o.band||'',stage='',fixed=new Set(),tried=new Set(),SC=null,T=[],ACT=null,t0=0,dead=false,wide=0,hidden=false,still=false;   /* still: the ice has risen */
  const root=E('div','nt'),scr=E('div','nt-scr'),sea=E('canvas','nt-sea'),res=E('section','nt-res'),oth=E('section','nt-oth');root.tabIndex=-1;root.setAttribute('role','region');root.setAttribute('aria-label',o.title+' — natija');sea.setAttribute('aria-hidden','true');oth.hidden=true;
  res.innerHTML=`<div class="nt-hd"><div class="nt-ask nt-off"><h1></h1><p></p></div><div class="nt-num nt-off"><p><b>0</b><i>/ ${d.n}</i></p><span>to‘g‘ri javob</span></div><div class="nt-band nt-off"><div class="nt-bs"></div><div class="nt-bf"><canvas aria-hidden="true"></canvas><b></b><span></span></div></div></div>
    <div class="nt-pool"><canvas class="nt-bars" role="img"></canvas><div class="nt-lbs"></div></div><div class="nt-talk" role="status"></div><button class="nt-red nt-off" type="button"></button><div class="nt-links nt-off"></div><div class="nt-sv">${o.saved||''}</div>`;
  scr.append(sea,res,oth);root.append(scr);D.body.append(root);D.documentElement.classList.add('nt-on');
  const $=s=>res.querySelector(s),ask=$('.nt-ask'),num=$('.nt-num'),bnd=$('.nt-band'),pool=$('.nt-bars'),lbs=$('.nt-lbs'),talk=$('.nt-talk'),red=$('.nt-red'),links=$('.nt-links');
  const later=(f,ms)=>T.push(setTimeout(()=>{if(!dead)f()},calm()?0:ms)),show=(e,on)=>e.classList.toggle('nt-off',!on),free=()=>performance.now()>=t0,hold=ms=>{t0=performance.now()+ms};
  const come=(e,ms=360,y=12)=>{show(e,true);if(!calm()&&e.animate)e.animate([{opacity:0,transform:`translateY(${y}px)`},{opacity:1,transform:'none'}],{duration:ms,easing:'cubic-bezier(.2,.9,.3,1)'})},say=h=>{talk.innerHTML=h;come(talk)};
  function button(t,f){red.textContent=t;ACT=f}
  red.onclick=()=>{if(!free()||!ACT)return;const f=ACT;ACT=null;hold(450);snd('tap');f()};
  /* the ice is measured with the room it really gets: the line to a lesson, a second line of links, the box of a failed save, the phone's own bar all take it from the pool. During the rise nothing is
     measured again: the numbers come one after another */
  function fit(){if(!SC||!still||dead||hidden||res.hidden||!pool.offsetHeight||pool.offsetHeight===SC.H())return;SC.size();if(stage==='res')labels(true)}
  function fill(L){links.replaceChildren(...(o.lesson&&stage==='res'?[[o.lesson[0],o.lesson[1],'nt-les']]:[]).concat(L).map(([t,f,c])=>{const b=E('button',c||'',t);b.onclick=()=>{if(free()){hold(400);snd('tap');f()}};return b}))}
  function quiet(L){fill(L);if(o.speaker){const b=E('button','nt-snd');links.append(b);o.speaker(b)}come(links);fit()}
  function plate(){const w=bnd.offsetWidth,h=bnd.offsetHeight;if(!w)return;const P=outline(w,h,rng('band')),c='polygon('+P.map(p=>f1(p[0])+'px '+f1(p[1])+'px').join(',')+')';bnd.querySelector('.nt-bf').style.clipPath=bnd.querySelector('.nt-bs').style.clipPath=c;ice(bnd.querySelector('canvas'),w,h,P,'band',false)}
  function labels(all){lbs.innerHTML='';d.groups.forEach(([a,z,name],j)=>{const L=to(a,z),n=cnt(d,L,'o'),e=E('div','nt-lb');e.style.top=SC.rows[j].y+4+'px';e.append(E('span','',name||`${j+1}-qism`),E('b',all?'':'nt-off',L.every(q=>d.st[q]==='-')?'bo‘sh':n+' / '+L.length));lbs.append(e)})}
  const told=()=>{const L=to(1,d.n),x=L.filter(q=>d.st[q]==='x');return `${d.n} ta savol: ${d.raw} ta to‘g‘ri, ${x.length} ta xato, ${cnt(d,L,'-')} ta bo‘sh.${x.length?' Xato savollar: '+x.join(', ')+'.':''}`};
  const three=()=>o.hear?to(1,d.n).filter(n=>d.st[n]!=='o'&&!fixed.has(n)&&(!o.can||o.can(n))):natijaThree(d,n=>!tried.has(n)&&(!o.can||o.can(n)));   /* hear: every missed place, one after another (fx/joy.js) */
  /* after a Listening test (o.hear) five minutes stay with Listening (31.12.2026, the teacher): up to five missed places, the untried ones first. nope: the recording has no such place */
  const nope=new Set(),five=()=>{if(!o.hear)return [];const W=three().filter(n=>!nope.has(n));return [...W.filter(n=>!tried.has(n)),...W.filter(n=>tried.has(n))].slice(0,5)};
  const home=()=>{const k=tried.size,L=o.links.slice(),W=three(),F=five();
    if(stage==='soft'&&!(k&&o.hear)){if(F.length)button(`${F.length} ta joyni eshitish · 5 daqiqa`,()=>repair(F));else if(Array.isArray(o.easy))button(...o.easy);else button('5 ta oson savol · 4 daqiqa',o.easy)}
    else if(!k&&W.length)button(o.hear?o.hear.say(W.length):`${W.length} ta xatoni tuzatish · 4 daqiqa`,()=>repair(W));
    else if(!k&&d.raw<d.n&&o.other)button(...o.other);
    else{button('Davom etish',time);if(stage==='soft'){if(F.length)L.unshift([`Yana ${F.length} ta joy`,()=>repair(F)])}else if(k&&W.length)L.unshift([o.hear?'Qolganlarini eshitish':'Yana xato tuzatish',()=>repair(W)])}
    come(red);quiet(L);hold(200);red.focus({preventScroll:true})};
  /* the bars rise: the clear ones are counted, the parts get their numbers, then the band and the sentence */
  function rise(){stage='res';hold(1e5);pool.setAttribute('aria-label',told());bnd.querySelector('b').textContent=band;bnd.querySelector('span').textContent=o.bandNote||'taxminiy band';fill(o.links);SC=Bars(pool,d.groups,d.st);SC.size();labels();const B=num.querySelector('b'),L=[...lbs.children],line=()=>say(`<p class="nt-on1">${natijaSay(d)}</p>`);
    const f=t=>{SC.t=t;B.textContent=SC.seen(t);L.forEach((l,j)=>{if(SC.rowDone(j,t))show(l.lastChild,true)})},end=()=>{f(SC.end+900);B.textContent=d.raw;show(num,true);if(band)show(bnd,true);if(!talk.innerHTML)line();still=true;home()};
    if(calm()){f(9999);SC.paint();end();return}let b=0;later(()=>come(num,260,6),80);SC.run(SC.end+700,t=>{f(t);if(!b&&t>SC.end-120){b=1;if(band){come(bnd,520,-30)}later(line,380)}},end)}
  /* far too hard: calm water, kind words, five easy questions */
  function soft(){stage='soft';hold(1e5);pool.setAttribute('aria-label','Tinch suv');ask.querySelector('h1').textContent='Bu test hali og‘ir ekan';ask.querySelector('p').textContent=o.hear?'Bu ayb emas. Bir nechta joydan boshlaymiz.':'Bu ayb emas. Osonidan boshlaymiz.';come(ask);const five={1:'o',2:'o',3:'o',4:'o',5:'o'};SC=Bars(pool,[[1,5]],five,true);SC.size();SC.wait=1;SC.paint();still=true;home()}
  /* the red button: the page's own way to repair these three; then their bars turn clear */
  function repair(ns){hold(1e5);Promise.resolve(o.hear?o.hear.go(ns):o.fix(ns)).then(r=>{if(dead)return;const ok=o.hear?r&&r.ok:r,seen=o.hear?r?r.seen:[]:ns;if(!seen.length){if(r&&r.none)ns.forEach(n=>nope.add(n));home();return}seen.forEach(n=>tried.add(n));show(red,false);show(links,false);heal((ok||[]).filter(n=>ns.includes(n)&&!fixed.has(n)),seen)},()=>{if(!dead)home()})}
  /* none was repaired: o.back (the page knows) = [how many surely come back tomorrow, how many come back at all]; the day is said only where it is sure, nothing is promised when none does */
  const back=ns=>{const [k,m]=o.back?o.back(ns):[0,0],n=k||m;return !n?[]:[(n<ns.length?`${n} tasi`:`Bu xato${n>1?'lar':''}`)+(k?' ertaga':'')+' yana uchraydi.']};
  function heal(L,ns){const words=()=>say(`<h2>${L.length?`${fixed.size} ta xato tuzatildi`:'Bu safar tuzatilmadi'}</h2>`+(!L.length?back(ns):stage==='soft'?[]:o.healed(fixed.size)).map(x=>`<p>${x}</p>`).join(''));
    if(!L.length||calm()||stage==='soft'){L.forEach(n=>{fixed.add(n);SC.fixed.add(n)});SC.paint();words();home();return}
    let i=0;const ms=L.length>3?Math.max(260,3300/L.length):1100;talk.innerHTML='';const one=()=>{if(dead)return;if(i>=L.length){words();home();return}const n=L[i++];fixed.add(n);snd('melt');SC.run(ms,t=>{SC.heal={n,u:t/ms}},()=>{SC.heal=null;SC.fixed.add(n);SC.paint();one()})};later(one,260)}
  /* how much time next: three blocks of ice, as thick as their time; the red button opens the chosen one */
  function time(){const was=stage,F=five(),up=()=>{oth.hidden=true;res.hidden=false;if(o.hear)stage=was;lay()},TM=typeof o.time==='function'?o.time(F,()=>{up();repair(F)}):o.time;stage='time';res.hidden=true;oth.hidden=false;scr.scrollTop=root.scrollTop=0;const Z=[[10,25,45],[12,32,60],[8,18,30]],K=[[84,100,124],[97,126,168],[70,82,100]],z=innerHeight>=745?1:innerHeight<600?2:0;
    oth.innerHTML='<h2 class="nt-ttl">Hozir qancha vaqtingiz bor?</h2><div class="nt-blks"></div><div class="nt-opn" role="status"></div>';const B=oth.querySelector('.nt-blks'),op=oth.querySelector('.nt-opn');
    TM.forEach(([m,t,line,go],i)=>{const e=E('button','nt-blk','<canvas aria-hidden="true"></canvas><canvas class="nt-dm" aria-hidden="true"></canvas>');e.append(E('b','',`${m} daqiqa`),E('span','',t));e.setAttribute('aria-pressed','false');e.style.height=K[z][i]+'px';B.append(e);
      e.onclick=()=>{if(!free()||e.getAttribute('aria-pressed')==='true')return;hold(200);snd('tap');B.classList.add('nt-one');[...B.children].forEach(x=>x.setAttribute('aria-pressed',x===e));const r=E('button','nt-red','Boshlash');r.onclick=()=>{if(free()){hold(900);snd('tap');go()}};op.replaceChildren(E('p','',line),r);r.scrollIntoView({block:'nearest'})};
      thick(e.children[0],Z[z][i],i);shade(e.children[1],e.children[0])});
    const b=E('button','nt-bk','Natijaga qaytish');b.onclick=()=>{if(!free())return;hold(300);up();home()};oth.append(b);hold(260);oth.querySelector('.nt-blk').focus({preventScroll:true})}
  function lay(){if(dead||hidden)return;water(sea,120);plate();if(SC&&!res.hidden){SC.size();if(stage==='res')labels(true)}if(stage==='time'&&!oth.hidden)[...oth.querySelectorAll('.nt-blk')].forEach((e,i)=>{thick(e.children[0],(innerHeight>=745?[12,32,60]:innerHeight<600?[8,18,30]:[10,25,45])[i],i);shade(e.children[1],e.children[0])})}
  const ro=V.ResizeObserver?new V.ResizeObserver(()=>{const w=scr.clientWidth;if(w&&w!==wide){const first=!wide;wide=w;if(!first)lay()}else fit()}):null;
  Promise.race([D.fonts?Promise.all(['600 15px Inter','700 17px Unbounded'].map(f=>D.fonts.load(f).catch(()=>0))):0,new Promise(r=>setTimeout(r,900))]).then(()=>{if(dead)return;wide=scr.clientWidth;if(ro){ro.observe(scr);ro.observe(pool)}water(sea,120);plate();root.focus({preventScroll:true});o.soft?soft():rise()});
  return {root,
    /* the server's own figure replaces the page's when it differs */
    fig(raw,b){d.raw=raw;band=b;num.querySelector('b').textContent=raw;bnd.querySelector('b').textContent=b;bnd.classList.toggle('nt-off',!b||bnd.classList.contains('nt-off'));fit()},
    saved(h){$('.nt-sv').innerHTML=h;fit()},
    hide(){hidden=true;root.hidden=true;D.documentElement.classList.remove('nt-on')},show(){hidden=false;root.hidden=false;D.documentElement.classList.add('nt-on');lay()},
    destroy(){dead=true;T.forEach(clearTimeout);if(SC)SC.stop();if(ro)ro.disconnect();root.remove();D.documentElement.classList.remove('nt-on')}}}
