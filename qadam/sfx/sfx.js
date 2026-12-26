/* EDUNEST sounds: small and free. Made by our own computer; the ice is a mix of twelve: ice1 to ice6 are real, public domain recordings, crack to crack6 are ours. Sfx.play('right') · Sfx.loop('wind',true) · Sfx.on=false · Sfx.button(el). How to use: README.md
   Nothing sounds before the first press. Nothing here can break a page: without sound every call simply does nothing. */
(function(w,d){'use strict';
if(w.Sfx&&w.Sfx.play)return;
var KEY='edunest-ovoz',AC=w.AudioContext||w.webkitAudioContext,me=d.currentScript,
MAIN='tap right wrong tick join crack win start whoosh page send rec stop melt',  // loaded after the first press, in this order; the town's sounds only when they are asked for
TAKES={key:['key1','key2','key3'],crack:['ice1','ice2','ice3','ice4','ice5','ice6','crack','crack2','crack3','crack4','crack5','crack6']}, // one name, several takes: all are heard before one comes again, never the same twice in a row
ALIVE={tap:.05,tick:.03,key:.05,steps:.07,glass:.03,page:.08,crack:.06,whoosh:.06},// every time a little different, like a real thing
LATE={tick:.1,key:.1,rec:.12,stop:.12,tap:.25},                                   // a sound that is not loaded in time stays silent (seconds)
ROUND={wind:8},                                                                   // the seamless length of an endless sound
base=me&&me.src?me.src.replace(/[^\/]*$/,''):'',list=(me&&me.getAttribute('data-names'))||MAIN,
FILE=w.location.protocol==='file:',c=null,out=null,level=.9,on=true,hold=false,pressed=false,raw={},buf={},job={},last={},live=[],loops={},keys=[],bag={},was={};
try{on=w.localStorage.getItem(KEY)!=='0'}catch(e){}
function mix(a){for(var i=a.length,j,x;i>1;){j=Math.random()*i--|0;x=a[i];a[i]=a[j];a[j]=x}return a}
turns(mix(TAKES.crack));try{var m0=w.localStorage.getItem(KEY+'-muz');if(TAKES.crack.indexOf(m0)>=0)was.crack=m0;if(m0&&TAKES.crack[0].charAt(0)===m0.charAt(0))TAKES.crack.push(TAKES.crack.shift())}catch(e){}                    // a new visit begins with another crack than the last one
function turns(a){var x=a.filter(function(k){return k.charAt(0)==='i'}),y=a.filter(function(k){return k.charAt(0)!=='i'}),i;if(Math.random()<.5){i=x;x=y;y=i}a.length=0;for(i=0;i<Math.max(x.length,y.length);i++){if(x[i])a.push(x[i]);if(y[i])a.push(y[i])}return a} // real ice and our own take turns
function take(n){var t=TAKES[n],b,g,i;if(!t)return n;g=t.filter(function(k){return buf[k]||raw[k]||FILE&&base!==null});if(g.length)t.forEach(load);else{g=[t[0]];load(t[0]).then(function(){t.forEach(load)})} // only takes that are here already; none yet: the first one has the slow line for itself
  b=(bag[n]||[]).filter(function(k){return g.indexOf(k)>=0});if(!b.length){b=mix(g.slice());if(b.length>1&&b[0]===was[n])b.push(b.shift())}
  for(i=0;i<b.length&&was[n]&&b[i].charAt(0)===was[n].charAt(0);)i++;was[n]=b.splice(i<b.length?i:0,1)[0];bag[n]=b;                                  // after a real one comes one of ours, if there is one
if(n==='crack')try{w.localStorage.setItem(KEY+'-muz',was[n])}catch(e){}return was[n]}
function bytes(n){if(raw[n]){var s=atob(raw[n]),i=s.length,u=new Uint8Array(i);while(i--)u[i]=s.charCodeAt(i);return Promise.resolve(u.buffer)}
  if(base===null||FILE)return Promise.reject(0);return fetch(base+n+'.mp3').then(function(r){if(!r.ok)throw 0;return r.arrayBuffer()})}
function load(n){if(!c||buf[n])return Promise.resolve();
  return job[n]||(job[n]=bytes(n).then(function(a){return new Promise(function(ok,no){var p=c.decodeAudioData(a,ok,no);if(p&&p.catch)p.catch(no)})}).then(function(b){
    var x=b.getChannelData(0),m=0,i,k=Math.min(x.length,b.sampleRate*.055);for(i=0;i<x.length;i+=2)m=Math.max(m,Math.abs(x[i]));for(i=0;i<k&&Math.abs(x[i])<m*.008;i++); // mp3 begins with silence: skip it
    buf[n]={b:b,s:Math.max(0,i/b.sampleRate-.0015)}}).catch(function(){job[n]=0}))}
function queue(q){(function go(i){if(i<q.length)load(q[i]).then(function(){go(i+1)})})(0)}
function names(){var a=Object.keys(raw);if(a.length)return a;a=list.split(/[ ,]+/);function f(i,j){return a.reduce(function(p,n){return p.concat((TAKES[n]||[n]).slice(i,j))},[])}return f(0,2).concat(f(2))} // two takes at once, so that a slow line has a change too; the others come last
function wake(){if(!AC||!on||hold||!pressed)return;try{
  if(!c){c=new AC();out=c.createGain();var l=c.createDynamicsCompressor(),g=c.createGain();out.gain.value=level;l.threshold.value=-6;l.knee.value=0;l.ratio.value=20;l.attack.value=.002;l.release.value=.12;g.gain.value=.68;
    out.connect(l);l.connect(g);g.connect(c.destination);queue(names());for(var n in loops)turn(n)}                                          // the limiter keeps many sounds together from cracking the speaker
  if(c.state!=='running'&&!d.hidden){var p=c.resume();if(p&&p.catch)p.catch(function(){})}}catch(e){}}
function start(k,r,v,wait){var b=buf[k],s=c.createBufferSource(),g=c.createGain();s.buffer=b.b;s.playbackRate.value=r;g.gain.value=v;s.connect(g);g.connect(out);live.push(s);
  s.onended=function(){var i=live.indexOf(s);if(i>=0)live.splice(i,1);g.disconnect()};s.start(c.currentTime+wait,b.s);return wait+(b.b.duration-b.s)/r}
// play(name,{rate:1,vol:1,delay:0 seconds,take:'ice3' = exactly this one}) gives back how many seconds it will sound (0 = silent)
function play(n,o){try{o=o||{};if(!on||hold||!c||d.hidden)return 0;var k,wait=Math.max(0,+o.delay||0),now=performance.now(),at=now+wait*1000;
  if(Math.abs(at-(last[n]||-1e9))<30)return 0;last[n]=at;k=o.take||take(n);var r=(+o.rate||1)*(1+(ALIVE[n]||0)*(Math.random()-.5)),v=o.vol==null?1:Math.max(0,+o.vol||0);function late(){try{var s=(performance.now()-now)/1000;if(buf[k]&&on&&!hold&&!d.hidden&&s<wait+(LATE[n]||.45))start(k,r,v,Math.max(0,wait-s))}catch(e){}}
  function free(){if(c.state==='running')late();else{var p=c.resume();if(p&&p.then)p.then(late,function(){})}}                                    // a phone that is still locked (a finger that only scrolled): nothing is stored up for later
  if(buf[k]){if(c.state==='running')return start(k,r,v,wait);free();return 0}
  if(FILE&&base!==null&&!raw[k]){var a=new Audio(base+k+'.mp3');a.volume=Math.min(1,v*.6);a.preservesPitch=false;a.playbackRate=r;setTimeout(function(){a.play().catch(function(){})},wait*1000);return 0} // a page opened straight from the disk
  load(k).then(free)}catch(e){}return 0}
// loop(name, true | false | 0…1): comes and goes softly
function loop(n,v){(loops[n]||(loops[n]={})).v=v===true?1:Math.max(0,+v||0);try{if(c)turn(n)}catch(e){}}
function turn(n){var L=loops[n],t=c.currentTime,v=on&&!hold?L.v:0,b=buf[n];
  if(!L.s){if(!v)return;if(!b){load(n).then(function(){if(buf[n]&&!L.s)turn(n)});return}
    var s=L.s=c.createBufferSource(),g=L.g=c.createGain(),R=b.b.sampleRate,p=Math.round(.12*R),q=p+Math.round(R*(ROUND[n]||b.b.duration-.3)),x=b.b.getChannelData(0),h=Math.round(.06*R),i;
    if(!b.even){b.even=1;for(i=0;i<h&&q+i<x.length;i++)x[p+i]=x[p+i]*i/h+x[q+i]*(1-i/h)}                                                     // the end flows into the beginning, so no seam is heard
    g.gain.value=0;s.buffer=b.b;s.loop=true;s.loopStart=p/R;s.loopEnd=q/R;s.connect(g);g.connect(out);s.start(t,p/R)}
  clearTimeout(L.t);L.g.gain.cancelScheduledValues(t);L.g.gain.setValueAtTime(L.g.gain.value,t);L.g.gain.setTargetAtTime(v,t,v?.8:.45);
  if(!v)L.t=setTimeout(function(){try{L.s.stop();L.g.disconnect()}catch(e){}L.s=null},3000)}
function hush(){live.slice().forEach(function(s){try{s.stop()}catch(e){}})}
var ICON='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path data-on d="M15.5 9a4.2 4.2 0 010 6M18 6.5a7.8 7.8 0 010 11"/><path data-off d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
function paint(el){el.setAttribute('aria-pressed',on?'true':'false');[['[data-on]',on],['[data-off]',!on]].forEach(function(q){var e=el.querySelector(q[0]);if(e)e.style.display=q[1]?'':'none'})}
// button(el): any empty <button> becomes the speaker switch of the page
function button(el){if(!el)return el;if(!el.firstElementChild&&!el.textContent.trim()){el.innerHTML=ICON;if(!el.getAttribute('aria-label'))el.setAttribute('aria-label','Ovoz')}keys.push(el);paint(el);
  el.addEventListener('click',function(e){if(e.isTrusted)pressed=true;api.on=!on;if(on)play('join')});return el}
var api={play:play,loop:loop,button:button,wake:wake,
  step:function(i){return Math.pow(2,([0,2,4,7,9][i%5]+12*(Math.floor(i/5)%2))/12)},                                                      // step(0…): a rate for each student, ten notes that always fit together
  load:function(s){String(s).split(/[ ,]+/).forEach(function(n){(c?TAKES[n]||[n]:[(TAKES[n]||[n])[0]]).forEach(function(k){if(c)load(k);else if(base!==null&&!FILE&&!raw[k])try{fetch(base+k+'.mp3').catch(function(){})}catch(e){}})})}, // before the first press it only brings the files
  add:function(o){for(var n in o)raw[n]=o[n];base=null;if(c)queue(names());for(var k in loops)if(c)turn(k)},                                // sounds that are inside the page: no network at all
  quiet:function(v){hold=!!v;if(hold)hush();else wake();if(c)for(var n in loops)try{turn(n)}catch(e){}},                                              // quiet(true) while a test runs or a microphone is open: nothing can sound, the student's own choice stays
  has:function(n){return(TAKES[n]||[n]).some(function(k){return raw[k]||buf[k]})},
  last:function(n){return was[n]||''}};                                                                                                      // which take sounded last
Object.defineProperties(api,{on:{get:function(){return on},set:function(v){on=!!v;try{w.localStorage.setItem(KEY,on?'1':'0')}catch(e){}turned()}},
  volume:{get:function(){return level},set:function(v){level=Math.max(0,Math.min(3,+v||0));if(out)out.gain.value=level}},base:{get:function(){return base},set:function(v){base=v}},ctx:{get:function(){return c}},out:{get:function(){return out}}});
function turned(){if(on)wake();else hush();if(c)for(var n in loops)try{turn(n)}catch(e){}keys.forEach(paint)}
function again(){try{var v=w.localStorage.getItem(KEY);if(v!==null&&(v!=='0')!==on){on=!on;turned()}}catch(e){}}                                 // switched on another page or in another tab: this page follows (phone's Back, two tabs)
function press(e){if(!e.isTrusted||e.type==='pointerdown'&&e.pointerType==='touch')return;pressed=true;wake()}                                             // a finger counts when it leaves the glass (the rule of phones), a mouse at once
['pointerdown','touchend','keydown','click'].forEach(function(t){w.addEventListener(t,press,{capture:true,passive:true})});
d.addEventListener('visibilitychange',function(){if(!d.hidden)again();if(!c)return;try{if(d.hidden){hush();c.suspend()}else if(on)c.resume().catch(function(){})}catch(e){}});
w.addEventListener('pagehide',function(){try{hush();if(c)c.suspend()}catch(e){}});w.addEventListener('pageshow',function(){again();if(c)wake()});w.addEventListener('storage',function(e){if(e.key===KEY)again()});
try{if(w.navigator.userActivation.hasBeenActive){pressed=true;wake()}}catch(e){}                                                             // the press that brought this file counts too
w.Sfx=api;
function auto(){d.querySelectorAll('[data-ovoz]').forEach(function(e){if(keys.indexOf(e)<0)button(e)})}if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',auto);else auto() // <button data-ovoz></button> is the speaker switch by itself
})(window,document);
