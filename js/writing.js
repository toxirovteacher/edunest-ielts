
/* ================= EDUNEST IELTS · Writing AI (IELTS AI, 19.12.2026) =================
 * IELTS Academic Writing: Task 1 (a chart, table or process: 150+ words, 20 min), Task 2 (an essay: 250+ words, 40 min) or the full
 * 60-minute test (both). The student writes here; the text goes to api-ielts ("iaiw"), which asks Google Gemini with the IELTS
 * examiner instructions and returns the band, the four criteria and the feedback. The text is kept as a draft on this phone until it
 * is checked. In the full test Task 1 is checked while Task 2 is written. No sound and no vibration. */
const CLOUD_URL="https://tuffyskazbkbezsghgtk.supabase.co/functions/v1/api-ielts";
const ST='edunest_ielts:';
const BANK={"t1":[{"id":"t1-01","type":"line","title":"Uyda kompyuter","prompt":"The line graph below shows the percentage of households with a home computer in three countries between 1995 and 2020.","unit":"% of households","x":["1995","2000","2005","2010","2015","2020"],"series":[{"n":"Country A","v":[18,35,56,72,81,86]},{"n":"Country B","v":[8,15,30,52,70,83]},{"n":"Country C","v":[2,4,9,20,38,55]}]},{"id":"t1-02","type":"bar","title":"Bo‘sh vaqt","prompt":"The bar chart below shows the average number of hours per week that people in four age groups in one country spent on four leisure activities.","unit":"hours per week","x":["16–24","25–44","45–64","65+"],"series":[{"n":"Watching TV","v":[9,11,15,22]},{"n":"Social media","v":[18,10,5,2]},{"n":"Sport and exercise","v":[6,4,3,2]},{"n":"Reading","v":[3,3,5,8]}]},{"id":"t1-03","type":"pie","title":"Uydagi energiya","prompt":"The pie charts below show how energy was used in homes in one country in 1990 and 2020.","unit":"%","pies":[{"n":"1990","parts":[["Heating",58],["Water heating",20],["Appliances",10],["Lighting",7],["Cooking",5]]},{"n":"2020","parts":[["Heating",45],["Water heating",17],["Appliances",24],["Lighting",4],["Cooking",10]]}]},{"id":"t1-04","type":"table","title":"Muzey tashriflari","prompt":"The table below shows the number of visitors to five museums in one city in 2010, 2015 and 2020.","unit":"visitors (millions)","cols":["Museum","2010","2015","2020"],"rows":[["Science Museum",2.1,2.8,1.4],["History Museum",3.4,3.1,1.9],["Art Gallery",1.2,1.9,1.1],["Children’s Museum",0.6,1.3,0.9],["Transport Museum",0.8,0.7,0.5]]},{"id":"t1-05","type":"process","title":"Shisha qayta ishlash","prompt":"The diagram below shows how glass bottles are recycled.","steps":["Used bottles are collected from homes and bottle banks","Lorries take the bottles to a recycling plant","The glass is sorted by colour: clear, green and brown","The glass is washed to remove labels and dirt","Machines crush the glass into small pieces","The pieces are melted in a furnace at a very high temperature","The hot liquid glass is poured into moulds to make new bottles","The new bottles are filled and delivered to shops"]},{"id":"t1-06","type":"bar","title":"Chet elda o‘qish","prompt":"The bar chart below shows the number of students from one country who were studying abroad in five regions of the world in 2005 and 2020.","unit":"students (thousands)","x":["Europe","North America","Asia","Oceania","Middle East"],"series":[{"n":"2005","v":[12,9,4,3,2]},{"n":"2020","v":[18,11,15,6,7]}]},{"id":"t1-07","type":"line","title":"Ishga qatnov","prompt":"The line graph below shows the number of journeys to work made by four types of transport in one city between 1970 and 2020.","unit":"journeys per year (millions)","x":["1970","1980","1990","2000","2010","2020"],"series":[{"n":"Car","v":[20,34,45,52,50,44]},{"n":"Bus","v":[38,30,24,20,22,25]},{"n":"Bicycle","v":[15,9,6,5,9,16]},{"n":"Train","v":[10,11,12,15,19,23]}]},{"id":"t1-08","type":"pie","title":"Universitet byudjeti","prompt":"The pie chart below shows how one university spent its budget in one year.","unit":"%","pies":[{"n":"Spending","parts":[["Staff salaries",52],["Buildings and maintenance",15],["Research",12],["Library and IT",9],["Student services",8],["Other",4]]}]},{"id":"t1-09","type":"table","title":"Suv iste’moli","prompt":"The table below shows the average amount of water used per person per day for different purposes in three towns.","unit":"litres per person per day","cols":["Purpose","Town A","Town B","Town C"],"rows":[["Showers and baths",55,40,70],["Toilet",30,25,35],["Washing clothes",20,15,28],["Kitchen and drinking",12,10,15],["Garden",25,5,40],["Total",142,95,188]]},{"id":"t1-10","type":"process","title":"Apelsin sharbati","prompt":"The diagram below shows how orange juice is produced.","steps":["Oranges are picked by hand or by machine","Lorries take the fruit to the factory","The oranges are washed and sorted, and damaged fruit is removed","Machines squeeze the oranges to extract the juice","The juice is filtered to remove seeds and pulp; the peel is dried and sold as animal feed","The juice is heated briefly to make it safe and keep it fresh for longer","The juice is poured into cartons and bottles","The cartons are kept cold and delivered to shops"]},{"id":"t1-11","type":"bar","title":"Kitob savdosi","prompt":"The bar chart below shows sales of printed books, e-books and audiobooks in one country between 2014 and 2024.","unit":"copies sold (millions)","x":["2014","2016","2018","2020","2022","2024"],"series":[{"n":"Printed books","v":[180,172,165,170,160,152]},{"n":"E-books","v":[40,52,58,75,70,68]},{"n":"Audiobooks","v":[5,9,15,28,40,55]}]},{"id":"t1-12","type":"line","title":"Keksalar ulushi","prompt":"The line graph below shows the percentage of the population aged 65 and over in three regions from 1960 to 2020, with projections for 2040.","unit":"% of the population","x":["1960","1980","2000","2020","2040*"],"note":"* projected","series":[{"n":"Region A","v":[10,13,16,21,27]},{"n":"Region B","v":[5,6,8,12,18]},{"n":"Region C","v":[3,3,4,6,10]}]}],"t2":[{"id":"t2-01","type":"opinion","title":"Bepul universitet","prompt":"Some people believe that university education should be free for all students. To what extent do you agree or disagree?"},{"id":"t2-02","type":"advdis","title":"Uzoq umr","prompt":"In many countries, people are now living longer than ever before. Do the advantages of this development outweigh the disadvantages?"},{"id":"t2-03","type":"discuss","title":"Chet tilini qachon boshlash","prompt":"Some people think that children should start learning a foreign language at primary school, while others think they should wait until secondary school. Discuss both views and give your own opinion."},{"id":"t2-04","type":"problem","title":"Shahar tirbandligi","prompt":"Traffic congestion is becoming a serious problem in many cities. What are the main causes of this problem, and what measures could be taken to solve it?"},{"id":"t2-05","type":"opinion","title":"Uydan ishlash","prompt":"Many people now work from home using modern technology. Is this a positive or negative development?"},{"id":"t2-06","type":"discuss","title":"Maktabning maqsadi","prompt":"Some people say that the main purpose of schools is to prepare young people for work. Others believe that schools should help children become good members of society. Discuss both views and give your own opinion."},{"id":"t2-07","type":"opinion","title":"Jamoat transporti","prompt":"Governments should spend more money on public transport than on building new roads. To what extent do you agree or disagree?"},{"id":"t2-08","type":"problem","title":"Ijtimoiy tarmoqlar","prompt":"More and more young people spend several hours a day on social media. What problems can this cause, and how can they be reduced?"},{"id":"t2-09","type":"opinion","title":"Sportchilar maoshi","prompt":"Some people think that famous sports stars are paid far too much money. To what extent do you agree or disagree?"},{"id":"t2-10","type":"advdis","title":"Gap year","prompt":"In some countries, many young people take a year off between finishing school and starting university. What are the advantages and disadvantages of this?"},{"id":"t2-11","type":"discuss","title":"Tabiatni asrash kimning ishi","prompt":"Some people believe that protecting the environment is mainly the responsibility of governments, while others think that individuals should take action. Discuss both views and give your own opinion."},{"id":"t2-12","type":"two","title":"Onlayn xarid","prompt":"Many people now prefer to shop online rather than in shops. Why is this the case? Is it a positive or negative trend?"},{"id":"t2-13","type":"opinion","title":"Majburiy ko‘ngillilik","prompt":"Some people believe that unpaid community service should be a compulsory part of high school education. To what extent do you agree or disagree?"},{"id":"t2-14","type":"opinion","title":"Mamlakatni bilish","prompt":"It is often said that the best way to learn about another country is to live there. To what extent do you agree or disagree?"},{"id":"t2-15","type":"two","title":"Fast food","prompt":"Fast food is becoming more and more popular around the world. What are the reasons for this, and what effects does it have on people’s health?"},{"id":"t2-16","type":"discuss","title":"Bepul muzeylar","prompt":"Some people think that museums and art galleries should be free for everyone, while others believe that visitors should pay. Discuss both views and give your own opinion."},{"id":"t2-17","type":"problem","title":"Oila bilan vaqt","prompt":"Nowadays many people spend less time with their families than in the past. Why is this happening, and what can be done about it?"},{"id":"t2-18","type":"opinion","title":"Xavfli sport turlari","prompt":"Some people think that governments should ban dangerous sports. To what extent do you agree or disagree?"},{"id":"t2-19","type":"problem","title":"Ko‘chirish va texnologiya","prompt":"Technology has made it easier for students to cheat in exams and homework. What problems does this cause, and what can schools do to prevent it?"},{"id":"t2-20","type":"opinion","title":"Koinot tadqiqotlari","prompt":"Some people say that space exploration is a waste of money and that the money should be spent on solving problems on Earth. To what extent do you agree or disagree?"},{"id":"t2-21","type":"advdis","title":"Eski binolar","prompt":"In many cities, old buildings are being replaced by modern ones. Do the advantages of this outweigh the disadvantages?"},{"id":"t2-22","type":"opinion","title":"Bolaga hamma narsani berish","prompt":"Some parents give their children everything they ask for and allow them to do whatever they want. Is this a good or bad way to raise children?"},{"id":"t2-23","type":"opinion","title":"Amaliy ko‘nikmalar","prompt":"Some people believe that practical skills, such as cooking and managing money, are more important for young people than academic subjects. To what extent do you agree or disagree?"},{"id":"t2-24","type":"two","title":"Qo‘lda yozish","prompt":"As more people use computers and phones, the skill of handwriting is being lost. Is this a problem? Should children still learn to write by hand?"}]};
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls={get:k=>{try{return localStorage.getItem(ST+k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(ST+k):localStorage.setItem(ST+k,v)}catch(e){}}};
if(ls.get('dark')==='1')document.body.classList.add('dark');
let S=null;try{S=JSON.parse(ls.get('session')||'null')}catch(e){}
let Q=null;          /* the day's state from the server: {on, lim:{…, w1, w2}, used:{…}} */
let HIST=[];         /* the student's Writing checks, newest first: {type:'w1'|'w2', r, at} */
let RUN=null;        /* the test being written: {mode, tasks:[{task, b}], texts, k, t0, tk:[start of each task], res, err, sending} */
const MODES={
  full:{n:'To‘liq Writing testi',min:60},
  '1':{n:'Task 1',d:'Grafik, jadval yoki jarayon · 150+ so‘z',k:'w1',min:20},
  '2':{n:'Task 2',d:'Esse · 250+ so‘z',k:'w2',min:40}};
const MINW={'1':150,'2':250};
const CRIT=[['ta','Task Achievement','Vazifa'],['cc','Coherence & Cohesion','Izchillik'],['lr','Lexical Resource','Lug‘at'],['gra','Range & Accuracy','Grammatika']];
const critEn=(k,task)=>k==='ta'&&task==='2'?'Task Response':CRIT.find(c=>c[0]===k)[1];
const T2TYPE={opinion:'Fikr bildirish',discuss:'Ikki fikrni muhokama',advdis:'Afzallik va kamchilik',problem:'Muammo va yechim',two:'Ikki savol'};
const MTYPE={grammar:'grammatika',vocabulary:'lug‘at',spelling:'imlo',punctuation:'tinish belgisi',cohesion:'bog‘lanish',task:'vazifa'};
const T1END='Summarise the information by selecting and reporting the main features, and make comparisons where relevant.';
const T1ENDP='Summarise the information by selecting and reporting the main features.';
const T2END='Give reasons for your answer and include any relevant examples from your own knowledge or experience.';

function toast(m,ms){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),ms||2600)}
function view(html){const a=$('#app');a.innerHTML=html;a.classList.remove('fx');void a.offsetWidth;a.classList.add('fx');scrollTo(0,0)}
function backTo(fn){const b=$('#backBtn'),h=$('#homeBtn');if(fn){b.classList.remove('hide');h.classList.add('hide');b.onclick=fn}else{b.classList.add('hide');h.classList.remove('hide');b.onclick=null}}
const api=(a,ms,x)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms||20000);return fetch(CLOUD_URL+'?'+new URLSearchParams(Object.assign({action:a,id:S.uid,t:S.t},x||{})),{signal:c.signal}).then(r=>r.json()).catch(()=>null).finally(()=>clearTimeout(t))};
function ieltsRound(v){const f=Math.floor(v),d=v-f;return d<.25?f:d<.75?f+.5:f+1}
const fmtBand=b=>(Math.round(b*2)/2).toFixed(b%1?1:0);
const mmss=s=>{const neg=s<0;s=Math.abs(Math.floor(s));return (neg?'−':'')+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const wcount=t=>(String(t||'').match(/[A-Za-z0-9'’-]+/g)||[]).length;   /* the same count as the server */
const fullPrompt=(task,b)=>task==='1'?b.prompt+'\n\n'+(b.type==='process'?T1ENDP:T1END)+'\n\nWrite at least 150 words.':b.prompt+'\n\n'+T2END+'\n\nWrite at least 250 words.';
/* the Writing band of the whole test: Task 2 counts twice as much as Task 1 (as in IELTS), rounded to the nearest half band */
const fullBand=(b1,b2)=>ieltsRound((b1+2*b2)/3);

/* ---------------- start ---------------- */
async function boot(){
  backTo(null);
  if(!S||!S.uid||!S.t){view(`<h1>IELTS Writing AI</h1><div class="card"><p>Writing AI’dan foydalanish uchun avval akkauntingizga kiring.</p><div class="btns"><a class="btn" href="./#/login">Kirish</a></div></div>`);return}
  const [q,h]=await Promise.all([api('iaiq'),api('iaih',20000,{k:'w'})]);
  if(!q){view(`<h1>IELTS Writing AI</h1><div class="card"><p>Internet yo‘q yoki server javob bermadi.</p><div class="btns"><button class="btn" onclick="boot()">Qayta urinish</button></div></div>`);return}
  if(q.ok===false&&q.error==='auth'){ls.set('session',null);view(`<h1>IELTS Writing AI</h1><div class="card"><p>Kirish muddati tugagan. Qayta kiring.</p><div class="btns"><a class="btn" href="./#/login">Kirish</a></div></div>`);return}
  Q=q.ok?q:{on:false,lim:{},used:{}};
  HIST=h&&h.ok?(h.checks||[]).filter(c=>c&&c.r&&/^w[12]$/.test(c.type)):[];
  home();
}
function leftOf(k){const l=(Q.lim||{})[k],u=(Q.used||{})[k]||0;return l==null?null:Math.max(0,l-u)}
/* one draft per student (wr:draft:<uid>). A draft of the older page (wr:draft) does not say whose it is: it is shown as before, never written over, and removed when it is finished or deleted */
const DRAFT=()=>'wr:draft:'+S.uid;
function readDraft(k){let d=null;try{d=JSON.parse(ls.get(k)||'null')}catch(e){}return d&&d.mode&&Array.isArray(d.tasks)&&Date.now()-d.t0<48*3600000?d:null}
/* an own draft without words does not hide the older page's essay (unless it is that essay, erased by the student) */
function draft(){const d=readDraft(DRAFT()),o=readDraft('wr:draft'),n=d=>d.texts.some(t=>wcount(t));return d&&o&&d.t0!==o.t0&&!n(d)&&n(o)?o:d||o}
const wipe=t0=>[DRAFT(),'wr:draft'].forEach(k=>{const d=readDraft(k);if(d&&d.t0===t0)ls.set(k,null)});
function home(){
  backTo(null);RUN=null;clearInterval(TICK);
  const off=!Q.on,l1=leftOf('w1'),l2=leftOf('w2'),fullOff=off||l1===0||l2===0,d=draft();
  const tile=id=>{const m=MODES[id],left=leftOf(m.k),dis=off||left===0;
    return `<button class="mode tile" type="button" data-m="${id}"${dis?' disabled':''}><i class="ic">T${id}</i><b>${m.n} · ${m.min} daq</b><small>${m.d}</small><span class="left">${left==null?'':`<i>${left}</i> qoldi`}</span></button>`};
  const hist=HIST.slice(0,12).map((c,i)=>{const r=c.r||{};
    return `<button class="hrow" type="button" data-h="${i}"><span class="bd">${r.band!=null?fmtBand(r.band):'–'}</span><span><b>Task ${esc(r.task||c.type.slice(1))}${r.topic?' · '+esc(r.topic):''}</b><small>${new Date(c.at).toLocaleString('uz-UZ',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})} · ${+r.words||0} so‘z</small></span></button>`}).join('');
  view(`<div class="hero"><div class="k">AI ekzaminator · Academic</div><h1>IELTS Writing</h1>
      <p>Vazifani yozing — AI band, 4 mezon bo‘yicha baho, xatolaringiz va yaxshilangan variantni beradi.</p>
      <div class="row"><div class="chip"><b>60</b><small>daqiqa</small></div><div class="chip"><b>2</b><small>vazifa</small></div><div class="chip"><b>${l1==null?'–':l1+' · '+l2}</b><small>bugun qoldi</small></div></div>
      <button class="mode big" type="button" data-m="full"${fullOff?' disabled':''}>▶&nbsp; To‘liq testni boshlash (60 daqiqa)</button></div>
    ${off?`<div class="note warn">Writing AI hozircha yoqilmagan. Ustoz yoqqanidan keyin shu yerda ishlaydi.</div>`:''}
    ${d?`<div class="card"><h2>Tugallanmagan yozuv</h2><p class="muted" style="margin:0">${esc(MODES[d.mode].n)} · ${d.texts.map(t=>wcount(t)).join(' + ')} so‘z yozilgan</p><div class="btns"><button class="btn" id="cont">Davom ettirish</button><button class="btn line" id="drop">O‘chirish</button></div></div>`:''}
    <div class="parts">${tile('1')}${tile('2')}</div>
    ${hist?`<div class="card"><h2>Natijalarim</h2><div class="hist">${hist}</div></div>`:''}
    <div class="card"><h2>Maslahatlar</h2><ul class="tips"><li>Task 1: avval umumiy xulosa (overview) yozing, keyin asosiy raqamlarni solishtiring. O‘z fikringizni yozmang.</li><li>Task 2: savolning hamma qismiga javob bering va fikringizni boshidan oxirigacha aniq ayting.</li><li>Xatboshilarni (paragraph) bo‘sh qator bilan ajrating.</li><li>Yozganingiz shu telefonda saqlanib turadi — internet uzilsa ham yo‘qolmaydi.</li></ul></div>`);
  document.querySelectorAll('.mode').forEach(b=>b.onclick=()=>{if(!b.disabled)start(b.dataset.m)});
  document.querySelectorAll('.hrow').forEach(b=>b.onclick=()=>{const i=+b.dataset.h,c=HIST[i],prev=HIST.slice(i+1).find(x=>x.type===c.type);showResult([c.r],()=>home(),prev&&prev.r)});
  const ct=$('#cont');if(ct)ct.onclick=()=>resume(d);
  const dr=$('#drop');if(dr)dr.onclick=()=>{if(confirm('Yozganingiz o‘chirilsinmi?')){wipe(d.t0);home()}};
}

/* ---------------- the tasks (a task is not repeated until the student has seen all of that kind) ---------------- */
function pick(list,key){
  const k='wr:seen:'+key;let seen=[];try{seen=JSON.parse(ls.get(k)||'[]')}catch(e){}if(!Array.isArray(seen))seen=[];
  let fresh=list.filter(x=>seen.indexOf(x.id)<0);if(!fresh.length){seen=[];fresh=list}
  const x=fresh[Math.floor(Math.random()*fresh.length)];ls.set(k,JSON.stringify(seen.concat([x.id])));return x;
}
function start(mode){
  const d=readDraft(DRAFT()),n=d?d.texts.reduce((a,t)=>a+wcount(t),0):0;
  if(n&&!confirm(`Tugallanmagan yozuvingiz bor (${n} so‘z). Yangi test boshlasangiz, u o‘chadi. Boshlaysizmi?`))return;
  if(n)wipe(d.t0);   /* the older page's copy too */
  const tasks=mode==='full'?[{task:'1',b:pick(BANK.t1,'1')},{task:'2',b:pick(BANK.t2,'2')}]:[{task:mode,b:pick(BANK['t'+mode],mode)}];
  RUN={mode,tasks,texts:tasks.map(()=>''),k:0,t0:Date.now(),tk:[Date.now()],tries:[],at:[],res:tasks.map(()=>null),err:tasks.map(()=>''),sending:tasks.map(()=>false)};
  save();write();
}
function resume(d){
  const find=(task,id)=>BANK['t'+task].find(x=>x.id===id);
  const tasks=d.tasks.map(x=>({task:x.task,b:find(x.task,x.id)}));
  if(tasks.some(x=>!x.b)){wipe(d.t0);home();return}
  RUN={mode:d.mode,tasks,texts:d.texts.slice(0,tasks.length),k:Math.min(d.k||0,tasks.length-1),t0:d.t0,tk:d.tk||[d.t0],tries:(d.tries||[]).map(a=>(a||[]).map(x=>({...x,l:1}))),at:[],res:tasks.map(()=>null),err:tasks.map(()=>''),sending:tasks.map(()=>false)};
  while(RUN.texts.length<tasks.length)RUN.texts.push('');
  /* a task already sent before the student left: its saved check is taken from the history, so it is not checked (and counted) twice */
  const same=(a,b)=>String(a||'').replace(/\s+/g,' ').trim()===String(b||'').replace(/\s+/g,' ').trim();
  RUN.tasks.forEach((t,j)=>{if(j<RUN.k){const c=HIST.find(c=>c.r&&c.r.task===t.task&&c.r.tid===t.b.id&&same(c.r.text,RUN.texts[j]));if(c){RUN.res[j]=c.r;RUN.at[j]=c.at}}});
  write();
}
function save(){if(!RUN)return;ls.set(DRAFT(),JSON.stringify({mode:RUN.mode,tasks:RUN.tasks.map(x=>({task:x.task,id:x.b.id})),texts:RUN.texts,k:RUN.k,t0:RUN.t0,tk:RUN.tk,tries:RUN.tries}))}

/* ---------------- the charts of Task 1: drawn from the bank's figures; the same figures go to the examiner as text ---------------- */
const COL=['var(--s1)','var(--s2)','var(--s3)','var(--s4)','var(--s5)','var(--s6)'];
const num=v=>String(v);
function scale(m){const r=(m||1)/5,p=Math.pow(10,Math.floor(Math.log10(r))),f=r/p,st=(f<=1?1:f<=2?2:f<=5?5:10)*p;return {max:Math.ceil(m/st)*st,n:Math.ceil(m/st)}}
function legend(names){return `<div class="leg">${names.map((n,i)=>`<span><i style="background:${COL[i]}"></i>${esc(n)}</span>`).join('')}</div>`}
function dataTable(b){
  if(b.type==='table')return '';
  if(b.type==='pie'){const cats=b.pies[0].parts.map(p=>p[0]);
    return `<table class="dtab"><tr><th></th>${b.pies.map(p=>`<th>${esc(p.n)}</th>`).join('')}</tr>${cats.map((c,i)=>`<tr><td><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${COL[i]};margin-right:6px"></span>${esc(c)}</td>${b.pies.map(p=>`<td>${num(p.parts[i][1])}%</td>`).join('')}</tr>`).join('')}</table>`}
  return `<table class="dtab"><tr><th></th>${b.x.map(x=>`<th>${esc(x)}</th>`).join('')}</tr>${b.series.map(s=>`<tr><td>${esc(s.n)}</td>${s.v.map(v=>`<td>${num(v)}</td>`).join('')}</tr>`).join('')}</table>`;
}
function svgAxes(W,H,L,R,T,B,max,ticks){
  let g='';
  for(let i=0;i<=ticks;i++){const v=max/ticks*i,y=T+(H-T-B)*(1-i/ticks);g+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="var(--grid)" stroke-width="1"/><text x="${L-5}" y="${y+3.5}" text-anchor="end">${+v.toFixed(2)}</text>`}
  return g;
}
function lineSvg(b){
  const W=340,H=220,L=36,R=12,T=10,B=26,sc=scale(Math.max(...b.series.flatMap(s=>s.v))),max=sc.max,n=b.x.length;
  const X=i=>L+(W-L-R)*(n===1?.5:i/(n-1)),Y=v=>T+(H-T-B)*(1-v/max);
  let g=svgAxes(W,H,L,R,T,B,max,sc.n);
  b.x.forEach((x,i)=>{g+=`<text x="${X(i)}" y="${H-8}" text-anchor="middle">${esc(x)}</text>`});
  b.series.forEach((s,j)=>{g+=`<polyline fill="none" stroke="${COL[j]}" stroke-width="2" stroke-linejoin="round" points="${s.v.map((v,i)=>X(i)+','+Y(v)).join(' ')}"/>`;
    s.v.forEach((v,i)=>{g+=`<circle cx="${X(i)}" cy="${Y(v)}" r="4" fill="${COL[j]}" stroke="var(--paper)" stroke-width="2"><title>${esc(s.n)} · ${esc(b.x[i])}: ${v}</title></circle>`})});
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(b.prompt)}">${g}</svg>`;
}
function barSvg(b){
  const W=340,H=220,L=36,R=6,T=10,B=26,sc=scale(Math.max(...b.series.flatMap(s=>s.v))),max=sc.max,n=b.x.length,m=b.series.length;
  const gw=(W-L-R)/n,bw=Math.min(18,(gw-8)/m-2),Y=v=>T+(H-T-B)*(1-v/max);
  let g=svgAxes(W,H,L,R,T,B,max,sc.n);
  b.x.forEach((x,i)=>{const cx=L+gw*(i+.5);g+=`<text x="${cx}" y="${H-8}" text-anchor="middle">${esc(x)}</text>`;
    b.series.forEach((s,j)=>{const x0=cx-(m*(bw+2)-2)/2+j*(bw+2),y=Y(s.v[i]),h=Math.max(0,H-B-y);
      g+=`<path d="M${x0},${H-B}V${y+Math.min(4,h)}q0,-4 4,-4h${bw-8}q4,0 4,4V${H-B}Z" fill="${COL[j]}"><title>${esc(s.n)} · ${esc(x)}: ${s.v[i]}</title></path>`})});
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(b.prompt)}">${g}</svg>`;
}
function pieSvg(p){
  const r=70,c=80;let a=-Math.PI/2,g='';
  p.parts.forEach(([n,v],i)=>{const a2=a+v/100*Math.PI*2,big=a2-a>Math.PI?1:0;
    g+=`<path d="M${c},${c}L${c+r*Math.cos(a)},${c+r*Math.sin(a)}A${r},${r} 0 ${big} 1 ${c+r*Math.cos(a2)},${c+r*Math.sin(a2)}Z" fill="${COL[i]}" stroke="var(--paper)" stroke-width="2"><title>${esc(n)}: ${v}%</title></path>`;
    if(v>=8){const m=(a+a2)/2;g+=`<text class="v" x="${c+r*.62*Math.cos(m)}" y="${c+r*.62*Math.sin(m)+4}" text-anchor="middle" style="fill:${i===0||i===5?'#fff':'#0E141B'};font-size:12px">${v}%</text>`}
    a=a2});
  return `<svg viewBox="0 0 160 160" role="img" aria-label="${esc(p.n)}">${g}</svg>`;
}
function chartHtml(b){
  if(b.type==='process')return `<div class="chart"><div class="proc">${b.steps.map((s,i)=>(i?'<span class="ar">↓</span>':'')+`<div><i>${i+1}</i><span>${esc(s)}</span></div>`).join('')}</div></div>`;
  if(b.type==='table')return `<div class="chart"><div class="unit">${esc(b.unit)}</div><table><tr>${b.cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr>${b.rows.map(r=>`<tr>${r.map((v,i)=>i?`<td>${num(v)}</td>`:`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>`;
  if(b.type==='pie')return `<div class="chart"><div class="pies">${b.pies.map(p=>`<div>${b.pies.length>1?`<b>${esc(p.n)}</b>`:''}${pieSvg(p)}</div>`).join('')}</div>${dataTable(b)}</div>`;
  return `<div class="chart"><div class="unit">${esc(b.unit)}</div>${legend(b.series.map(s=>s.n))}${b.type==='line'?lineSvg(b):barSvg(b)}${b.note?`<div class="note2">${esc(b.note)}</div>`:''}<details><summary>Raqamlar jadvali</summary>${dataTable(b)}</details></div>`;
}
/* the figures as text, for the examiner (it must know the real data to judge accuracy) */
function dataText(b){
  if(b.type==='process')return 'Process diagram, '+b.steps.length+' stages:\n'+b.steps.map((s,i)=>(i+1)+'. '+s).join('\n');
  if(b.type==='table')return 'Table. Unit: '+b.unit+'\n'+[b.cols].concat(b.rows).map(r=>r.join(' | ')).join('\n');
  if(b.type==='pie')return (b.pies.length>1?'Pie charts':'Pie chart')+' (% of the total):\n'+b.pies.map(p=>p.n+': '+p.parts.map(x=>x[0]+' '+x[1]+'%').join(', ')).join('\n');
  return (b.type==='line'?'Line graph':'Bar chart')+'. Unit: '+b.unit+'\nCategories: '+b.x.join(', ')+'\n'+b.series.map(s=>s.n+': '+s.v.join(', ')).join('\n')+(b.note?'\nNote: '+b.note:'');
}

/* ---------------- writing ---------------- */
let TICK=null,SAVE=null;
function write(){
  const R=RUN,T=R.tasks[R.k],b=T.b,lim=MODES[R.mode].min*60,last=R.k===R.tasks.length-1,minw=MINW[T.task];
  backTo(()=>{save();if(confirm('Chiqasizmi? Yozganingiz qoralama sifatida saqlanadi.'))home()});
  const lab=(R.mode==='full'?`Task ${T.task} · ${R.k+1}/2`:`Task ${T.task}`)+' · '+MODES[R.mode].min+' daqiqa';
  view(`<div class="bar1"><div class="tm" id="tm">0:00</div><div class="lb"><small>${lab}</small><div class="tl"><i id="tl"></i></div></div></div>
    <div class="card task"><div class="k">Writing Task ${T.task}${T.task==='2'&&T2TYPE[b.type]?' · '+T2TYPE[b.type]:''}</div><p class="pr">${esc(fullPrompt(T.task,b))}</p>${T.task==='1'?chartHtml(b):''}</div>
    <textarea class="pad" id="tx" spellcheck="false" autocorrect="off" autocomplete="off" placeholder="Shu yerga ingliz tilida yozing…" aria-label="Matningiz">${esc(R.texts[R.k])}</textarea>
    <div class="wc"><span class="n" id="wn">0</span><span id="wl"></span><span class="sv" id="sv"></span></div>
    <div class="btns"><button class="btn" id="go">${last?'Topshirish va tekshirish':'Task 2 ga o‘tish →'}</button>${R.texts[R.k].trim()?'':`<button class="btn line" id="other">Boshqa vazifa</button>`}</div>`);
  const tx=$('#tx'),upd=()=>{const n=wcount(tx.value);$('#wn').textContent=n;const w=$('#wl');w.className=n>=minw?'okc':'lo';w.textContent=n>=minw?'so‘z ✓':`so‘z · kamida ${minw}`};
  upd();
  tx.oninput=()=>{R.texts[R.k]=tx.value;upd();clearTimeout(SAVE);SAVE=setTimeout(()=>{save();const s=$('#sv');if(s)s.textContent='saqlandi'},600);const o=$('#other');if(o&&tx.value.trim())o.remove()};
  const tick=()=>{const used=(Date.now()-R.t0)/1000,left=lim-used,t=$('#tm'),l=$('#tl');if(!t)return clearInterval(TICK);
    t.textContent=left>=0?mmss(left):'Vaqt tugadi';t.classList.toggle('over',left<0);l.style.width=Math.min(100,used/lim*100)+'%'};
  clearInterval(TICK);tick();TICK=setInterval(tick,1000);
  const o=$('#other');if(o)o.onclick=()=>{T.b=pick(BANK['t'+T.task],T.task);save();write()};
  $('#go').onclick=()=>{
    const n=wcount(R.texts[R.k]);
    if(n<20){toast('Avval matn yozing (kamida 20 so‘z).',3000);return}
    if(n<minw&&!confirm(`Task ${T.task} uchun kamida ${minw} so‘z kerak (sizda ${n}). Haqiqiy imtihonda bu bandni pasaytiradi. Baribir ${last?'topshirasizmi':'o‘tasizmi'}?`))return;
    save();send(R.k);
    if(!last){R.k++;R.tk[R.k]=Date.now();save();write();return}
    R.tasks.forEach((t,j)=>{if(j<R.k&&!R.res[j]&&!R.sending[j])send(j)});   /* an earlier task not checked yet (the student left and came back) */
    clearInterval(TICK);waitAll();
  };
}

/* ---------------- checking ---------------- */
/* the same essay? Extra spaces and blank lines do not count; another word, sign or paragraph does */
const plain=t=>String(t||'').split(/[\r\n]+/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n');
async function send(j){
  const R=RUN,T=R.tasks[j];R.sending[j]=true;R.err[j]='';R.st=R.st||[];R.st[j]=Date.now();render();
  /* 25.12.2026: one attempt = one number (s), kept in the draft with the question (q) and the text (t) it was sent with: after a lost answer or a
     closed page (l) the saved check is found by it. The same essay again goes with its number and exactly its first text, a changed one gets a new number */
  const X=R.tries[j]=R.tries[j]||[];let x=X.find(x=>x.q===T.b.id&&plain(x.t)===plain(R.texts[j]));
  if(!x){X.push(x={s:'a'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),q:T.b.id,t:R.texts[j]});X.splice(0,X.length-5);save()}
  const sec=Math.round(((j+1<R.tasks.length&&R.tk[j+1]?R.tk[j+1]:Date.now())-(R.tk[j]||R.t0))/1000);
  const body={action:'iaiw',id:S.uid,t:S.t,task:T.task,tid:T.b.id,title:T.b.title,prompt:fullPrompt(T.task,T.b),data:T.task==='1'?dataText(T.b):'',text:x.t,sec,sid:x.s};
  let r=x.l?await savedTwin(R,T,x):null;if(RUN!==R)return;   /* the history first */
  if(!r)try{const c=new AbortController(),t=setTimeout(()=>c.abort(),170000);
    r=await fetch(CLOUD_URL,{method:'POST',body:JSON.stringify(body),signal:c.signal}).then(x=>x.json());clearTimeout(t)}
  catch(e){x.l=1;r=await savedTwin(R,T,x)||{ok:false,error:'net'}}
  if(r&&!r.ok&&r.error==='limit')r=await savedTwin(R,T,x,true)||r;   /* perhaps the limit was reached by this very essay */
  if(RUN!==R)return;
  R.sending[j]=false;
  if(r&&r.ok){R.res[j]=r.r;R.at[j]=r.at;if(Q&&r.used)Q.used=r.used}else R.err[j]=(r&&r.error)||'fail';
  render();
}
/* a lost answer on a phone network although the server saved the check: the history is asked once */
async function savedTwin(R,T,x,any){   /* any = also a check of the same essay with another number or none (a draft of the older page), made since this essay was begun */
  const [h,q]=await Promise.all([api('iaih',20000,{k:'w'}),api('iaiq')]);if(!h||!h.ok)return null;
  const L=(h.checks||[]).filter(c=>c.r&&c.r.task===T.task),same=c=>c.r.tid===T.b.id&&plain(c.r.text)===plain(x.t);
  const c=L.find(c=>c.r.sid===x.s)||L.find(c=>!c.r.sid&&same(c)&&Date.now()-c.at<6*3600000)||(any&&L.find(c=>same(c)&&c.at>R.t0-6*3600000));
  return c?{ok:true,r:c.r,at:c.at,used:q&&q.ok?q.used:null}:null;
}
const ERR={net:'Internet uzildi. Matningiz telefonda saqlangan — qayta yuboring.',busy:'AI hozir band. Bir daqiqadan so‘ng qayta yuboring.',
  limit:'Bugungi limit tugadi. Matningiz saqlangan — ertaga yuboring.',off:'Writing AI hozircha o‘chirilgan.',short:'Matn juda qisqa (kamida 20 so‘z).',
  long:'Matn juda uzun.',type:'Vazifa topilmadi. Sahifani yangilang.',auth:'Kirish muddati tugagan. Qayta kiring.',fail:'Tekshirib bo‘lmadi. Qayta yuboring.'};
const TIPS=['Task 1 da «Overall, …» bilan boshlanadigan umumiy xulosa bandni eng ko‘p ko‘taradi.','Task 2 da har xatboshi bitta asosiy fikr + sabab + misoldan iborat bo‘lsin.',
  '«increase» o‘rniga «rise», «grow», «climb» kabi so‘zlarni almashtirib ishlating.','Imtihonda Task 2 ikki baravar ko‘p hisoblanadi: unga 40 daqiqa ajrating.','Yozib bo‘lgach 2–3 daqiqa qoldirib, artikl va fe’l zamonlarini tekshiring.'];
function waitAll(){RUN.waiting=true;RUN.tip=TIPS[Math.floor(Math.random()*TIPS.length)];render();
  const run=RUN,iv=setInterval(()=>{if(RUN!==run||!RUN.waiting)return clearInterval(iv);const o=$('#orb');if(o)paintOrb(o)},400)}
function pct(){const R=RUN;return Math.round(R.tasks.reduce((a,t,j)=>a+(R.res[j]?1:R.sending[j]?Math.min(.9,(Date.now()-R.st[j])/40000):0),0)/R.tasks.length*100)}
function paintOrb(o){const p=pct();o.style.setProperty('--p',p);o.firstChild.textContent=p+'%'}
function render(){
  const R=RUN;if(!R||!R.waiting)return;
  if(R.res.every(Boolean)){wipe(R.t0);const rs=R.res.slice();
    HIST=HIST.filter(x=>!rs.some((r,j)=>x.r&&x.r.sid?r.sid===x.r.sid:x.type==='w'+r.task&&x.at===R.at[j]));   /* a check found in the history is listed once and not compared with itself */
    const prev=rs.length===1?HIST.find(x=>x.type==='w'+rs[0].task&&(!R.at[0]||x.at<R.at[0])):null;
    rs.forEach((r,j)=>HIST.unshift({type:'w'+r.task,r,at:R.at[j]||Date.now()}));RUN=null;showResult(rs,()=>home(),prev&&prev.r);return}
  backTo(()=>{if(R.sending.some(Boolean)&&!confirm('Tekshiruv hali tugamadi. Chiqasizmi? Matningiz saqlanadi.'))return;home()});
  const bad=R.err.some(Boolean);
  view(`<div class="ck"><div class="orb" id="orb"><div></div></div><h2>${bad?'Tekshiruvda muammo':'AI matningizni o‘qiyapti'}</h2><p>${bad?'Quyidagi xabarni o‘qing.':'Odatda 30–60 soniya. Sahifani yopmang.'}</p></div>
    <div class="steps">${R.tasks.map((t,j)=>`<div class="${R.res[j]?'ok':R.sending[j]?'run':R.err[j]?'err':'wait'}"><i>${R.res[j]?'✓':R.err[j]?'!':R.sending[j]?'●':j+1}</i><span>Task ${t.task} · ${R.res[j]?'baholandi':R.sending[j]?'AI o‘qimoqda va baholamoqda…':R.err[j]?esc(ERR[R.err[j]]||ERR.fail):'navbatda'}</span></div>`).join('')}</div>
    ${R.err.some(e=>e&&e!=='limit'&&e!=='off'&&e!=='type')?'<div class="btns"><button class="btn" id="retry">Qayta yuborish</button></div>':''}
    ${R.err.some(e=>e==='limit'||e==='off'||e==='type')?'<div class="btns"><button class="btn line" id="leave">Bosh sahifa</button></div>':''}
    ${bad?'':`<div class="tipc"><b>Bilasizmi?</b> ${esc(R.tip||TIPS[0])}</div>`}`);
  paintOrb($('#orb'));
  const rb=$('#retry');if(rb)rb.onclick=()=>R.tasks.forEach((t,j)=>{if(R.err[j]&&!R.res[j])send(j)});
  const lb=$('#leave');if(lb)lb.onclick=()=>home();
}

/* ---------------- the result ---------------- */
function showResult(rs,back,prev){
  backTo(back);clearInterval(TICK);
  const full=rs.length===2,r0=rs[0],band=full?fullBand(rs[0].band,rs[1].band):+r0.band||0;
  let diff='';if(!full&&prev&&prev.band!=null){const d=band-prev.band;diff=d>0?`<span class="up g">▲ +${fmtBand(d)} oldingi natijadan</span>`:d<0?`<span class="up r">▼ −${fmtBand(-d)} oldingi natijadan</span>`:`<span class="up">Oldingi natija bilan bir xil</span>`}
  const head=`<div class="res"><div class="k">${full?'To‘liq Writing testi':'Writing Task '+esc(r0.task)} · natija</div>
      <div class="big" style="--p:${band/9*100}"><div><span><b>${fmtBand(band)}</b><small>${full?'WRITING BAND':'TASK BAND'}</small></span></div></div>
      ${full?`<div class="two"><span>Task 1 · ${fmtBand(rs[0].band)}</span><span>Task 2 · ${fmtBand(rs[1].band)}</span></div>`:diff}
      ${!full&&r0.topic?`<p class="tp">${esc(r0.topic)} · ${+r0.words||0} so‘z</p>`:''}<span class="tag">Taxminiy baho · AI</span></div>`;
  if(!full){view(head+taskBody(r0));return}
  view(head+`<div class="tabs">${rs.map((r,j)=>`<button type="button" data-t="${j}"${j?'':' class="on"'}>Task ${esc(r.task)} · ${fmtBand(r.band)}</button>`).join('')}</div><div id="pb">${taskBody(rs[0],1)}</div>`);
  document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x===b));$('#pb').innerHTML=taskBody(rs[+b.dataset.t],1)});
}
/* finds a phrase in a paragraph, ignoring case and the spaces and punctuation between its words */
function findIn(p,phrase){const ws=String(phrase).match(/[A-Za-z0-9'’]+/g);if(!ws)return null;
  const m=new RegExp(ws.map(w=>w.replace(/[’']/g,"['’]")).join("[^A-Za-z0-9'’]+"),'i').exec(p);return m?[m.index,m.index+m[0].length]:null}
function markText(r){
  const paras=String(r.text||'').split(/\n\s*\n|\n/).map(x=>x.trim()).filter(Boolean),ms=r.mistakes||[],vs=r.vocab||[],used={};
  return paras.map((p,i)=>{const hits=[];
    ms.forEach((m,j)=>{if(used['m'+j])return;const h=findIn(p,m.original);if(h&&!hits.some(x=>h[0]<x[1]&&x[0]<h[1])){hits.push([h[0],h[1],'mk',j+1]);used['m'+j]=1}});
    vs.forEach((v,j)=>{if(used['v'+j])return;const h=findIn(p,v.from);if(h&&!hits.some(x=>h[0]<x[1]&&x[0]<h[1])){hits.push([h[0],h[1],'vk',0]);used['v'+j]=1}});
    hits.sort((a,b)=>a[0]-b[0]);let out='',at=0;
    hits.forEach(([a,b,c,n])=>{out+=esc(p.slice(at,a))+`<mark class="${c}">${esc(p.slice(a,b))}${n?`<sup>${n}</sup>`:''}</mark>`;at=b});out+=esc(p.slice(at));
    const pc=(r.paras_uz||[])[i];return `<p>${out}</p>${pc?`<div class="pc">${esc(pc)}</div>`:''}`}).join('');
}
function taskBody(r,inFull){
  const li=a=>(a||[]).map(x=>`<li>${esc(x)}</li>`).join('');
  const crit=`<div class="crit">${CRIT.map(([k,,uz])=>{const v=(r.scores||{})[k]||0;
    return `<div class="c"><div class="r" style="--p:${v/9*100};--c:${v>=7?'var(--ok)':'var(--red)'}"><span>${v}</span></div><div><b>${uz}</b><small>${critEn(k,r.task)}</small></div></div>`}).join('')}</div>`;
  const nb=Math.min(9,Math.floor(+r.band||0)+1),st=(r.steps_uz||[]).filter(x=>x&&x.t).slice(0,3);
  const next=st.length?`<div class="card next"><h2>Band ${nb} uchun ${st.length} ta qadam</h2>${st.map((x,j)=>`<div><i>${j+1}</i><div><b>${esc(x.t)}</b>${x.d?`<small>${esc(x.d)}</small>`:''}</div></div>`).join('')}</div>`:'';
  const cms=CRIT.map(([k,,uz])=>{const c=(r.criteria_uz||{})[k];return c?`<div><b>${uz} · ${(r.scores||{})[k]||0}</b>${esc(c)}</div>`:''}).join('');
  const ms=(r.mistakes||[]).map((m,j)=>`<div><sup>${j+1}</sup> <s>${esc(m.original)}</s> → <ins>${esc(m.correction)}</ins><em>${esc(MTYPE[m.type]||m.type)}</em><small>${esc(m.explain_uz)}</small></div>`).join('');
  const vs=(r.vocab||[]).map(v=>`<div><s style="text-decoration:none;color:var(--ink2)">${esc(v.from)}</s> → <ins>${esc(v.to)}</ins><small>${esc(v.why_uz)}</small></div>`).join('');
  const b=BANK['t'+r.task]&&BANK['t'+r.task].find(x=>x.id===r.tid);
  const short=(+r.words||0)<(+r.min||MINW[r.task]);
  return `${crit}${next}
    ${r.summary_uz?`<div class="card"><h2>Ekzaminator xulosasi</h2><p style="margin:0">${esc(r.summary_uz)}</p>${short?`<div class="note warn">Matn ${+r.words||0} so‘z — kamida ${+r.min||MINW[r.task]} kerak. Shuning uchun «Vazifa» bahosi 5 dan oshmaydi.</div>`:''}</div>`:''}
    ${cms?`<div class="card"><h2>Mezonlar bo‘yicha izoh</h2><div class="cms">${cms}</div></div>`:''}
    ${(r.strengths_uz||[]).length?`<div class="card"><h2>Yaxshi tomonlar</h2><ul class="li">${li(r.strengths_uz)}</ul></div>`:''}
    <div class="card mytext"><h2>Matningiz</h2>${ms||vs?`<p class="muted" style="background:none;padding:0 0 10px;font-size:13.5px"><mark class="mk">sariq</mark> — xato (raqami pastda), <mark class="vk">ko‘k</mark> — kuchliroq so‘z bilan almashtirsa bo‘ladi</p>`:''}${markText(r)}</div>
    ${ms?`<div class="card"><h2>Xatolar</h2><div class="mis">${ms}</div></div>`:''}
    ${vs?`<div class="card"><h2>Kuchliroq so‘zlar</h2><div class="mis">${vs}</div></div>`:''}
    ${r.better?`<div class="card"><details class="dt"><summary>Yaxshilangan variant (taxminan band ${nb})</summary><div class="better">${esc(r.better)}</div></details></div>`:''}
    ${r.plan_uz?`<div class="card"><h2>Shu hafta nima qilish kerak</h2><p style="margin:0">${esc(r.plan_uz)}</p></div>`:''}
    ${b?`<div class="card task"><details class="dt"><summary>Vazifa matni</summary><p class="pr">${esc(fullPrompt(r.task,b))}</p>${r.task==='1'?chartHtml(b):''}</details></div>`:''}
    <div class="btns" style="margin-top:16px"><button class="btn ink" onclick="home()">Bosh sahifa</button><button class="btn" onclick="again('${r.task==='1'?'1':'2'}')">Yana yozish</button></div>`;
}
function again(m){const md=MODES[m];if(!md||!Q||!Q.on||leftOf(md.k)===0){toast('Bugungi limit tugadi — ertaga yana urinib ko‘ring.',3500);home();return}start(m)}
boot();
