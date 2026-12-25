/* Scenapse Reelview for the Review Cassette (SCReel). Built by engine/build_reel.py from the v52 engine. */
(()=>{

const P=s=>s.split(":").reduce((a,b)=>a*60+ +b,0),PALE="var(--rv-n,#B9A4A0)",RED="var(--rv-u,#FFB08E)",PEACH="var(--rv-s,#F3E3E0)",PEN="var(--rv-pen,#8d7c7f)",DARK="var(--rv-bg,#0b0506)";
const XD=window.SCREEL_DATA||null;
const S0=0,S1=XD?XD.min*60:P("1:52:00"),ARCS=XD?XD.arcs.map(a=>Math.round(a*60)):[P("0:45:00"),P("1:26:00")];
const rnd=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(77);
// made-up body: one value a minute
const M=XD?XD.mv.length:113,mv=[],pu=[];for(let i=0;i<M;i++){mv.push(XD?XD.mv[i]:rnd()*.18);pu.push(XD?XD.pu[i]:rnd()<.2?-1:rnd()*.2)}
const bump=(L,c,w,h)=>{for(let i=0;i<M;i++){const d=Math.abs(i-c)/w;if(d<1)L[i]=Math.max(L[i],h*(1-d*d))}};
if(!XD){bump(mv,40.6,2,.8);bump(pu,40.6,2.5,.7);for(let i=17;i<25;i++){mv[i]=0;pu[i]=.1}bump(pu,99,4,.9);bump(mv,82,6,.9);bump(mv,33,3,.5);bump(mv,88,2,.6);bump(pu,88,2,.4)}
const at=(L,t)=>{const x=t/60-.5,i=Math.max(0,Math.min(M-2,Math.floor(x))),f=Math.max(0,Math.min(1,x-i)),g=f*f*(3-2*f);return L[i]*(1-g)+L[i+1]*g};
const BEATS=(XD?XD.beats:[
 {t:"0:20:00",why:"still · 8 min",q:"I went quiet when the clapping game started.",v:"Hide and clap, and not a twitch.",k:"Scene view"},
 {t:"0:40:38",why:"jolt · pulse up",q:"I knew the clap was coming.",v:"First spike on your Reel.",k:"Scare view"},
 {t:"1:12:40",why:"even · film at its loudest",guess:"Saw it coming?",v:"The loudest shout; your Reel stays flat.",k:"Scare view"},
 {t:"1:22:00",why:"busy · 10 min",guess:"How long did it feel?",v:"A long wait for Lorraine to climb out.",k:"Scene view"},
 {t:"1:39:00",why:"pulse up · before the chair lifts",q:"I held my breath before the chair moved.",v:"Your heart got there first.",k:"Scene view"}]).map(b=>({...b,ts:P(b.t)}));
const SCENES=(XD?XD.scenes:[
 {t:"0:00:00",n:"The doll",v:"A doll, two nurses and a knock at the door.",r:"busy at first · then still"},
 {t:"0:07:00",n:"The move",v:"Seven Perrons, one farmhouse, and a dog that stays outside.",r:"even · small movements"},
 {t:"0:17:00",n:"Hide and clap",v:"A blindfold, three claps, and a wardrobe that answers.",r:"still · 8 min"},
 {t:"0:27:00",n:"The clocks",v:"Every clock in the house stops at 3:07.",r:"busy · at the slammed door"},
 {t:"0:37:00",n:"The cellar",v:"Carolyn, one match, and two hands behind her.",r:"jolt · pulse up"},
 {t:"0:45:00",n:"The Warrens",v:"A lecture hall, then a kitchen table and a plea.",r:"even · nothing sharp"},
 {t:"0:55:00",n:"The walk-through",v:"Lorraine walks the house and stops at the tree.",r:"even · settled"},
 {t:"1:05:00",n:"The night watch",v:"Cameras on the stairs, then a voice shouts at Roger.",r:"even · film at its loudest"},
 {t:"1:16:00",n:"Under the floor",v:"Lorraine drops into the cellar with a music box.",r:"busy · 10 min"},
 {t:"1:26:00",n:"The drive back",v:"Carolyn takes two daughters back to the house.",r:"busy · easing off"},
 {t:"1:34:00",n:"The exorcism",v:"Ed reads the rite himself, and the chair leaves the floor.",r:"pulse up · before the chair lifts"},
 {t:"1:46:00",n:"Morning",v:"Sunlight on the porch, and the music box opens once more.",r:"still · to the end"}]).map((c,i,a)=>{const ts=P(c.t),te=i<a.length-1?P(a[i+1].t):S1,b=BEATS.find(b=>b.q&&b.ts>=ts&&b.ts<te);return{...c,ts,te,q:b?b.q:"",od:c.od||[]}});
const cut=q=>q.length>30?q.slice(0,28).trimEnd()+"…":q;
// A quote near the first or last minute keeps its full length on the tape: its stretch slides inward instead of being cut short at the tape end (the letters past a short path are not drawn).
const fitQ=(a,e,lo,hi)=>{if(a<lo){e+=lo-a;a=lo}if(e>hi){a-=e-hi;e=hi}return[Math.max(lo,a),e]};
// The holder is cassette hardware, not part of the Reelview: a plain spool core in one neutral colour. The tape's inner end lies flat on its rim and is held in a clamp slot, so the core's turning shows.
// The holder is drawn as a real cassette hub: a solid ring the tape is wound on, six drive teeth round the spindle hole, and the clamp slot that holds the tape's end. The play arrow sits in that slot.
const HUB=a=>{const c="var(--rv-s,#F3E3E0)",RO=48.6,RI=30,RT=25.5,f=v=>v.toFixed(2),pt=(r,t)=>`${f(250+r*Math.cos(t))} ${f(250+r*Math.sin(t))}`;
 let hole="";for(let k=0;k<6;k++){const t0=a+Math.PI/6+k*Math.PI/3,w=.12;hole+=(k?"L":"M")+pt(RI,t0-Math.PI/6+.02)+`A${RI} ${RI} 0 0 1 `+pt(RI,t0-w)+"L"+pt(RT,t0-w*.55)+`A${RT} ${RT} 0 0 1 `+pt(RT,t0+w*.55)+"L"+pt(RI,t0+w)+`A${RI} ${RI} 0 0 1 `+pt(RI,t0+Math.PI/6-.02)}hole+="Z";
 const s0=a-.31,s1=a+.04,slot="M"+pt(RO+1,s0)+`A${RO+1} ${RO+1} 0 0 1 `+pt(RO+1,s1)+"L"+pt(RO-7,s1)+`A${RO-7} ${RO-7} 0 0 0 `+pt(RO-7,s0)+"Z";
 return `<path fill-rule="evenodd" d="M${pt(RO,0)}A${RO} ${RO} 0 1 1 ${pt(RO,Math.PI)}A${RO} ${RO} 0 1 1 ${pt(RO,0)}Z${hole}${slot}" fill="${c}" fill-opacity=".2" stroke="${c}" stroke-opacity=".5" stroke-width="1.1" stroke-linejoin="round"/>`};
function reel(id,pencil,o={}){
 const E=o.E??S1,sp=o.spoken,COL=sp?PEACH:RED,r0=50,gap=49,TURNS=3,TH=TURNS*2*Math.PI,K=4000,N=1500,rr=th=>r0+gap*th/(2*Math.PI),cum=[0];
 for(let k=1;k<=K;k++){const th=TH*k/K;cum.push(cum[k-1]+Math.hypot(rr(th),gap/(2*Math.PI))*TH/K)}
 const base=t=>{const want=(t-S0)/(S1-S0)*cum[K];if(want<0){return[-Math.PI/2+want/r0,r0]}if(want>cum[K]){const th=TH+(want-cum[K])/Math.hypot(rr(TH),gap/(2*Math.PI));return[-Math.PI/2+th,rr(th)]}
  let lo=0,hi=K;while(hi-lo>1){const m=(lo+hi)>>1;cum[m]<want?lo=m:hi=m}const th=TH*(lo+(want-cum[lo])/((cum[hi]-cum[lo])||1))/K;return[-Math.PI/2+th,rr(th)]};
 const xy=(t,ex=0)=>{const [th,r]=base(t);return[250+(r+ex)*Math.cos(th),250+(r+ex)*Math.sin(th)]};
 const inCut=t=>ARCS.some(a=>Math.abs(t-a)<32),lit=t=>BEATS.find(b=>(b.q||pencil)&&Math.abs(t-b.ts)<70);
 let qt="";const qm=[];const spans=sp&&o.engrave?BEATS.map((b,n)=>({...b,n})).filter(b=>b.q).map(b=>({n:b.n,ts:b.ts,half:(cut(b.q).length+2)*6.7/2/cum[K]*(S1-S0)+6})):[];
 let ph=0,line="",glow="",prev=null;const glowB={};const segTh=[];
 for(let i=0;i<=N;i++){const t=S0+(S1-S0)*i/N;if(t>E)break;ph+=.6;const ex=sp?0:Math.sin(ph)*10*Math.pow(at(mv,t),1.1),p=sp?0:at(pu,t),q=xy(t,ex);
  const zz=spans.find(z=>Math.abs(t-z.ts)<z.half);if(prev&&(o.raw||(!inCut(t)&&!zz))){const w=sp?1.5:p<-.35?.9:1.9+3.6*Math.max(0,p),d=`M${prev[0].toFixed(1)} ${prev[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`,b=lit(t);
   segTh.push(base(t)[0]+Math.PI/2);line+=`<path${o.raw&&zz?` class="hs" data-s="${zz.n}" style="opacity:0"`:""} d="${d}" stroke-width="${w.toFixed(1)}" opacity="${sp?.55:p<-.35?.6:b&&b.q?1:.78}"/>`;
   if(!sp&&b&&b.q)glowB[BEATS.indexOf(b)]=(glowB[BEATS.indexOf(b)]||"")+`<path d="${d}" stroke-width="${(w+9).toFixed(1)}" opacity="${(.75*(1-Math.abs(t-b.ts)/70)).toFixed(2)}"/>`}
  prev=q}
 let g=`<defs><filter id="f${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="500" height="500"><feGaussianBlur stdDeviation="5"/></filter></defs><g stroke="${COL}" fill="none" stroke-linecap="round"><g class="gl" style="display:none">${Object.keys(glowB).map(n=>`<g class="gb" data-b="${n}">${glowB[n]}</g>`).join("")}</g><g class="ln">${line}</g></g>`;
 if(sp&&!o.engrave){const step=4.4/cum[K]*(S1-S0);// the wave is drawn from the words: one bar a letter, tall for vowels, a gap for each space
  BEATS.forEach((b,n)=>{if(!b.q||b.ts>E)return;let bars="",hit="";const ch=[...b.q.toLowerCase()].filter(c=>/[a-z ]/.test(c));ch.forEach((c,k)=>{const t=b.ts+(k-(ch.length-1)/2)*step;if(inCut(t)||t<S0||t>E)return;const m=xy(t);hit+=(hit?"L":"M")+m[0].toFixed(1)+" "+m[1].toFixed(1);if(c===" ")return;const h="aeiou".includes(c)?8.5+(c.charCodeAt(0)%5)*1.3:3+(c.charCodeAt(0)%7)*.8,a=xy(t,-h),d=xy(t,h);bars+=`<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${d[0].toFixed(1)} ${d[1].toFixed(1)}"/>`});
   g+=`<g class="wv" data-n="${id}${n}" tabindex="0" role="button" aria-label="Show what was said here" stroke="${PEACH}" stroke-width="2.2" stroke-linecap="round" fill="none">${bars}<path d="${hit}" stroke="transparent" stroke-width="44" pointer-events="stroke"/></g>`})}
 else if(!sp)BEATS.forEach((b,n)=>{if(b.ts>E-60||(o.noQuotes&&b.q))return;const txt=b.q?`“${cut(b.q)}”`:o.views&&b.v?b.v:pencil?b.guess:null;if(!txt)return;
  const half=txt.length*6.6/2/cum[K]*(S1-S0)+25,[a,e]=fitQ(b.ts-half,b.ts+half,S0+2,S1-2),low=Math.sin(base((a+e)/2)[0])>0,off=low?29:20;let d="";
  for(let k=0;k<=60;k++){const t=low?e-(e-a)*k/60:a+(e-a)*k/60,q=xy(t,off);d+=(k?"L":"M")+q[0].toFixed(1)+" "+q[1].toFixed(1)}
  const pc=`<path id="q${id}${n}" d="${d}" fill="none"/><text font-family="Bricolage Grotesque" font-weight="${b.q?700:500}" ${b.q?"":'font-style="italic"'} font-size="12.5" letter-spacing=".3" fill="${b.q?PEACH:PEN}" stroke="${DARK}" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round"><textPath href="#q${id}${n}" startOffset="50%" text-anchor="middle">${txt}</textPath></text>`;const vw=o.views&&b.v?`<g class="vw" data-i="${n}" data-k="${b.q?"s":"u"}" opacity="0"><text font-family="Bricolage Grotesque" font-weight="700" font-size="13" letter-spacing=".3" fill="${b.q?PEACH:RED}" ${b.q?"":`fill-opacity=".9"`} stroke="${DARK}" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round"><textPath href="#q${id}${n}" startOffset="50%" text-anchor="middle">${b.v}</textPath></text></g>`:"";if(o.sepQuotes&&b.q)qt+=`<g class="uq" data-i="${n}" opacity="0">${pc}</g>`+vw;else if(o.views&&!b.q)qt+=`<path id="q${id}${n}" d="${d}" fill="none"/>`+vw;else g+=pc;if(o.sepQuotes&&b.q){const u=k=>low?e-(e-a)*k/60:a+(e-a)*k/60,p1=xy(u(29),off),p2=xy(u(31),off);qm.push({n,x:(p1[0]+p2[0])/2,y:(p1[1]+p2[1])/2,ang:Math.atan2(p2[1]-p1[1],p2[0]-p1[0])})}
  if(!b.q&&!o.views){const c=xy(b.ts);g+=`<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="6.5" fill="${DARK}" stroke="${PEN}" stroke-width="1.6" stroke-dasharray="2.6 2.4"/>`}});
 const L=40,lead=(tA,tB)=>{let d="";for(let k=0;k<=10;k++){const q=xy(tA+(tB-tA)*k/10);d+=(k?"L":"M")+q[0].toFixed(1)+" "+q[1].toFixed(1)}return `<path d="${d}" fill="none" stroke="${COL}" stroke-width="1.9" stroke-linecap="round"/>`},
 icon=(t,shape)=>{const a=xy(t-2),b=xy(t+2),c=xy(t);return `<g transform="translate(${c[0].toFixed(2)} ${c[1].toFixed(2)}) rotate(${(Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI).toFixed(1)})">${shape}</g>`};
 g+=`<g class="st">`+lead(S0-L,S0+20)+icon(S0-L,`<path d="M-11.5 -4.6L1 0L-11.5 4.6Z" fill="${COL}" stroke="${COL}" stroke-width="1" stroke-linejoin="round"/>`)+`</g>`+(o.raw&&!sp?ARCS.map(a=>icon(a,`<path d="M-4 -8L4 8" stroke="${PALE}" stroke-width="2.4" stroke-linecap="round"/>`)).join(""):"")+(o.raw?"":lead(E+L,E-20))+(o.raw?"":icon(E+L,`<rect x="-1" y="-4.5" width="9" height="9" rx="1.4" fill="${COL}"/>`));
 g=`<g class="hub">${HUB(base(S0-L)[0])}</g>`+g;
 let txt="";if(sp&&o.map)BEATS.forEach((b,n)=>{if(!b.q||b.ts>E)return;const t=`“${cut(b.q)}”`,half=t.length*6.7/2/cum[K]*(S1-S0)+25,[a,e]=fitQ(b.ts-half,b.ts+half,S0+2,S1-2),low=o.map(xy((a+e)/2))[1]>250,off=o.engrave?(low?4.6:-4.6):(low?33:23);let d="";
  const rev=o.flip?!low:low;for(let k=0;k<=60;k++){const u=rev?e-(e-a)*k/60:a+(e-a)*k/60,q=o.map(xy(u,off));d+=(k?"L":"M")+q[0].toFixed(1)+" "+q[1].toFixed(1)}
  txt+=`<g class="sq" data-i="${n}"><path id="s${id}${n}" d="${d}" fill="none"/><text ${o.engrave?"":`class="hq" data-n="${id}${n}"`} font-family="Bricolage Grotesque" font-weight="700" font-size="12.5" letter-spacing=".3" fill="${PEACH}" stroke="${DARK}" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round" pointer-events="none"><textPath href="#s${id}${n}" startOffset="50%" text-anchor="middle">${t}</textPath></text></g>`;{const u=k=>rev?e-(e-a)*k/60:a+(e-a)*k/60,p1=o.map(xy(u(29),off)),p2=o.map(xy(u(31),off));qm.push({n,x:(p1[0]+p2[0])/2,y:(p1[1]+p2[1])/2,ang:Math.atan2(p2[1]-p1[1],p2[0]-p1[0])})}});
 if(o.raw){const a=xy(E+L-3),b=xy(E+L),d=Math.hypot(b[0]-a[0],b[1]-a[1]);return{g,txt,qt,qm,end:xy(E+L),xy,base,cumK:cum[K],E,L,last:prev,segTh,thAt:t=>base(t)[0]+Math.PI/2}}
 return `<svg viewBox="0 0 500 500" role="img" aria-label="Spiral Reel for ${XD?XD.title:"The Conjuring"}${pencil?", with pencil guesses":", ink only"}">${g}</svg>`}
function cass(k,engrave,cross,views){const W=1060,H=500,CR=W-250,A=reel(k+"u",false,{raw:1,sepQuotes:1,views}),B=reel(k+"s",false,{raw:1,spoken:1,engrave,flip:cross?0:1,map:cross?q=>[W-q[0],500-q[1]]:q=>[W-q[0],q[1]]}),said=BEATS.map((b,n)=>({n,q:b.q})).filter(b=>b.q);
 (window.__cass=window.__cass||{})[k]={W,pts:BEATS.map(b=>A.xy(b.ts)),last:A.last,L:A.qm,R:B.qm.map(r=>({...r,th:B.thAt(BEATS[r.n].ts),half:(cut(BEATS[r.n].q).length+2)*6.9/2+14})),segTh:B.segTh,base:A.base,cumK:A.cumK};
 return `<svg id="cs${k}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cassette: the Unspoken reel and the Spoken reel on one tape"><rect class="fade" x="6" y="6" width="${W-12}" height="${H-12}" rx="44" fill="none" stroke="${RED}" stroke-opacity=".28" stroke-width="1.6"/><g class="ru">${A.g}</g><g class="uqs">${A.qt}</g><g fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path class="exR" stroke="${RED}"/><path class="exP" stroke="${PEACH}" stroke-opacity=".7"/><path class="rx" stroke="${PEACH}" stroke-opacity=".7"/><path class="tpR" stroke="${PEACH}" stroke-opacity=".7"/><path class="tpL" stroke="${RED}"/><path class="spl" stroke="${PALE}" stroke-width="2.6"/></g><g class="fade"><g transform="${cross?`translate(${CR-250} 0) rotate(180 250 250)`:`translate(${W} 0) scale(-1 1)`}"><g class="rs">${B.g}</g></g><g class="sqs">${B.txt}</g></g>${said.map(b=>`<g class="flq" data-i="${b.n}" opacity="0"><path id="fp${k}${b.n}" fill="none"/><text font-family="Bricolage Grotesque" font-weight="700" font-size="12.5" letter-spacing=".3" fill="${PEACH}" stroke="${DARK}" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round"><textPath href="#fp${k}${b.n}" startOffset="50%" text-anchor="middle">“${cut(b.q)}”</textPath></text></g>`).join("")}</svg>`}
// One tape from the Spoken hub to the Unspoken hub. Winding up moves all of it onto the Unspoken reel: the Spoken reel pays out from its outer turn,
// the tape stays on the tangent between the two reels, and the Unspoken reel takes it up as thin outer turns. Nothing is ever drawn off the line.
function pack(root,cap){const ln=root.querySelector(".ln"),out=[];if(!ln)return out;let cur=null,end="",i=0;[...ln.children].forEach(e=>{const d=e.getAttribute("d")||"",kk=[e.tagName,e.getAttribute("stroke-width"),e.getAttribute("opacity"),e.getAttribute("class"),e.dataset.s,e.getAttribute("stroke"),e.getAttribute("style")].join("|"),L=d.indexOf("L"),st=L>0?d.slice(1,L):"",one=L>0&&d.indexOf("L",L+1)<0&&d.indexOf("M",1)<0;
  if(cur&&one&&cur.k===kk&&cur.pc.length<cap){cur.pc.push(st===end?d.slice(L):d);e.remove()}else{cur={el:e,k:kk,i0:i,pc:[d],v:-1};out.push(cur)}end=one?d.slice(L+1):"";if(!one)cur.k="";i++});
 out.forEach(c=>{c.n=c.pc.length;c.full=c.pc.join("");c.el.setAttribute("d",c.full);c.v=c.n});return out}
const CAPF=h=>h.replace(/<span>([^·<]+) · ([^<]+)<\/span>/g,"<span><b>$1</b><em>$2</em></span>");
// At rest the Room's Reelview reads like a film poster, and its two layers are the poster's two critics, each quoted under its own reel.
// The Unspoken line takes no quotation marks, because nothing was said. Pick: the Beat that has both a View and the viewer's words (the strongest if several);
// without one, the strongest body View and the longest Spoken line. Strength is the pulse at the Beat. Times are h:mm of film.
const CRIT=()=>{const hm=t=>Math.floor(t/3600)+":"+String(Math.floor(t/60)%60).padStart(2,"0"),sc=b=>at(pu,b.ts),top=(L,f)=>L.slice().sort((x,y)=>f(y)-f(x))[0],
 both=BEATS.filter(b=>b.q&&b.v),u=both.length?top(both,sc):top(BEATS.filter(b=>b.v),sc),w=both.length?u:top(BEATS.filter(b=>b.q),b=>b.q.length);
 return (u&&u.v?`<div class="cq u"><i>The Unspoken</i><q>${u.v}</q><small>Your body · ${hm(u.ts)}</small></div>`:"")+(w&&w.q?`<div class="cq s"><i>The Spoken</i><q>${w.q}</q><small>You · ${hm(w.ts)}</small></div>`:"")};
const rfFoot=()=>{let top=innerHeight,fx=false,flow=0;const acts=document.querySelector("#card .rvx-acts");document.querySelectorAll("#card .rvx-acts,.sc-tabs,#wire,.ap-tabs").forEach(e=>{const r=e.getBoundingClientRect();if(r.height&&getComputedStyle(e).position==="fixed"&&r.top>innerHeight*.5){fx=true;top=Math.min(top,r.top)}});
 if(acts&&getComputedStyle(acts).position!=="fixed")flow=acts.getBoundingClientRect().height;return{top,fx,flow}};
function wire(k,cross,btn,cap,capB,thread,extra){const svg=document.getElementById("cs"+k),PKU=pack(svg.querySelector(".ru"),1e9),PKS=pack(svg.querySelector(".rs"),14),K=window.__cass[k],W=K.W,CL=250,CR=W-250,D=CR-CL,sg=cross?-1:1,$=q=>svg.querySelector(q),ru=$(".ru"),rs=$(".rs"),uqs=$(".uqs"),sqs=$(".sqs"),tpL=$(".tpL"),tpR=$(".tpR"),spl=$(".spl"),exR=$(".exR"),exP=$(".exP"),rx=$(".rx"),st=rs.querySelector(".st"),hubL=ru.querySelector(".hub"),spk=(()=>{const e=document.createElementNS("http://www.w3.org/2000/svg","g");e.setAttribute("stroke-linecap","round");svg.querySelector(".exP").parentNode.appendChild(e);return e})(),
 sq=[...svg.querySelectorAll(".sq")],uq=[...svg.querySelectorAll(".uq")],fl=[...svg.querySelectorAll(".flq")],fps=fl.map(e=>e.querySelector("path")),fade=[...svg.querySelectorAll(".fade")],vw=[...svg.querySelectorAll(".vw")],gb=[...ru.querySelectorAll(".gb")],VIEWS=vw.length>0,BIG=VIEWS&&!thread&&!!extra,NSEG=K.segTh.length,heal={},
 ez=u=>u<0?0:u>1?1:u*u*(3-2*u),io=u=>u<0?0:u>1?1:u<.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2,f=v=>v.toFixed(1);rs.querySelectorAll(".hs").forEach(e=>(heal[e.dataset.s]=heal[e.dataset.s]||[]).push(e));let wound=false,raf=0,cutAt=NSEG;
 const SPIN=8300,TURNS=3,TP=2*Math.PI,TH=TURNS*TP,G2=49,trap=u=>{const a=.16,v=1/(1-a);return u<=0?0:u>=1?1:u<a?v*u*u/(2*a):u<1-a?v*(u-a/2):1-v*(1-u)*(1-u)/(2*a)},phiAt=t=>trap(t/SPIN)*TH,
 L49=q=>50*q+49*q*q/(2*TP),i49=l=>(-50+Math.sqrt(2500+2*49/TP*Math.max(0,l)))/(49/TP),len=q=>197*q+G2*q*q/(2*TP),iLen=l=>(-197+Math.sqrt(197*197+2*G2/TP*Math.max(0,l)))/(G2/TP),
 geo=phi=>{let al=cross?.78:0,R1,R2,tr;for(let i=0;i<8;i++){R1=thread?197:197+G2*(phi+al)/TP;tr=Math.max(0,TH-phi-sg*al);R2=50+49*tr/TP;al=Math.asin(Math.min(.98,(R1-sg*R2)/D))}return{al,R1,R2,tr}},
 TR0=geo(0).tr,G=t=>{const phi=phiAt(t),g=geo(phi),nx=Math.sin(g.al),ny=-Math.cos(g.al),P1=[CL+g.R1*nx,250+g.R1*ny],P2=[CR+sg*g.R2*nx,250+sg*g.R2*ny],T=Math.hypot(P2[0]-P1[0],P2[1]-P1[1]);return{...g,phi,lphi:thread?0:phi,pay:L49(TR0)-L49(g.tr),P1,P2,T,ux:(P2[0]-P1[0])/T,uy:(P2[1]-P1[1])/T,x:thread?g.al:phi+g.al,sLen:len(phi+g.al)}},
 RP=(q,phi)=>{const r=50+49*q/TP,an=(cross?1:-1)*Math.PI/2+q+phi;return[CR+(cross?1:-1)*r*Math.cos(an),250+r*Math.sin(an)]},
 LP=(q,phi,r)=>{const an=-Math.PI/2+q-phi;return[CL+r*Math.cos(an),250+r*Math.sin(an)]},
 g0=G(0),half=g0.sLen+g0.T/2,
 route=(g,d,off,xb=0)=>{if(d>=g.T)return RP(i49(L49(g.tr)-(d-g.T)),g.phi);if(d>0)return[g.P1[0]+g.ux*d,g.P1[1]+g.uy*d];if(thread){const e=-d,ld=197*g.al;if(e<=ld)return LP(g.al-e/197,0,197);const q=i49(L49(TH)-(e-ld));return LP(q-TH,0,50+49*q/TP+off)}const e=-d,aw=Math.max(1e-3,g.x-xb),rm=197+G2*g.x/TP/2,al=rm*aw;let q,r;if(e<=al){q=aw-e/rm;r=197+G2*g.x/TP*q/aw}else{q=i49(L49(TH)-(e-al));r=50+49*q/TP;q-=TH}return LP(q,g.phi,r+off)},
 plan=K.R.slice().sort((p,q)=>q.th-p.th).map(r=>{const l=K.L.find(e=>e.n===r.n),rad=Math.hypot(l.x-CL,l.y-250);let w=Math.atan2(l.y-250,l.x-CL)+Math.PI/2-r.th;w=Math.atan2(Math.sin(w),Math.cos(w));const thH=r.th+w,offH=rad-(50+49*thH/TP),Lh=L49(TH)-L49(thH),
   ride=g=>g.T+L49(g.tr)-L49(r.th);let t0=250;while(t0<SPIN&&ride(G(t0))-G(t0).T>r.half)t0+=8;let tc=t0;while(tc<SPIN&&ride(G(tc))>G(tc).T)tc+=8;const CROSS=960,tb=tc+CROSS,xb=TP*Math.floor(G(tb).x/TP),aw=g=>thread?197*g.al:(197+G2*g.x/TP/2)*Math.max(1e-3,g.x-xb),c0=-aw(G(tb)),Dc=Math.max(900,(Lh-c0)/.63),t1=tb+Dc,
   pos=t=>{const g=G(t);if(t<tc)return[g,ride(g),0];if(t<tb){const v=(t-tc)/CROSS;return[g,g.T*(1-v*(.6+.4*v*(3-2*v))),0]}const u=Math.min(1,(t-tb)/Dc);return[g,-(aw(g)+c0+(Lh-c0)*trap(u)),offH*ez((u-.6)/.4)]},[g1,d1,o1]=pos(t1),a=route(g1,d1-3,o1,xb),b=route(g1,d1+3,o1,xb),dir=Math.cos(Math.atan2(b[1]-a[1],b[0]-a[0])-(l.ang-g1.lphi))>0?1:-1;
   return{n:r.n,t0,tb,t1,half:r.half,pos,dir,xb}}),HOLD=Math.max(SPIN,...plan.map(w=>w.t1))+250,DUR=BIG?2500:1700,END=HOLD+(thread?(VIEWS?1900:1400):DUR+800);
 // The camera is locked for the whole spin (wide enough for the fullest wrap), so both hubs stay exactly where they are, as in a real cassette. It only moves in once the spinning has stopped.
 const ZF=Math.max(1.14,(G(SPIN).R1+38)/250);let BVPR=0,bvS_=null;const QS=iLen(half),bvS=()=>{bvLay();return bvS_||3.2},bvDl=()=>Math.PI-QS-bvS()/2;
 // At rest the two reels are framed tightly: the cassette on a wide screen, the reels themselves on a phone. Wind up pulls the camera back to the locked spin frame
 // while the cassette outline fades (the first 1.4 s, when the reels have barely started to turn), so the hubs still never move during the spin itself.
 // REST: "follow" widens the view only as far as the growing Unspoken reel needs (spread over the spin), "quick" eases straight back to the spin frame in 1.4 s, "off" keeps the old wide frame.
 const REST="follow";let restVB=null;
 const inkBox=()=>{const m=svg.getScreenCTM();if(!m)return null;const inv=m.inverse();let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  svg.querySelectorAll("path,circle,ellipse,line,polyline,polygon,text,rect").forEach(e=>{if(e.closest("defs"))return;let o=1;for(let n=e;n&&n!==svg;n=n.parentNode){const a=n.getAttribute("opacity");if(a!==null&&a!=="")o*=+a;if(n.style&&n.style.display==="none")o=0}if(o<.05)return;
   const cs=getComputedStyle(e);if(cs.display==="none"||cs.visibility==="hidden"||(cs.fill==="none"&&cs.stroke==="none"))return;const r=e.getBoundingClientRect();if(!r.width&&!r.height)return;
   const a=new DOMPoint(r.left,r.top).matrixTransform(inv),b=new DOMPoint(r.right,r.bottom).matrixTransform(inv);x0=Math.min(x0,a.x,b.x);y0=Math.min(y0,a.y,b.y);x1=Math.max(x1,a.x,b.x);y1=Math.max(y1,a.y,b.y)});
  return x1>x0&&y1>y0?[x0,y0,x1,y1]:null},
  restFrame=ph=>{const wpx=svg.clientWidth;if(!wpx)return null;let R;if(svg.dataset.slot==="1")R=[0,0,W,500];else{
   if(!ph){const ol=svg.querySelector("rect.fade"),bx=ol&&getComputedStyle(ol).display==="none"?inkBox():null;if(bx){const Wd=bx[2]-bx[0]+60,H=Wd*500/W;R=[(bx[0]+bx[2])/2-Wd/2,250-H/2,Wd,H]}else{const H=500+2*22,Wd=Math.max(W+80,H*W/500);R=[W/2-Wd/2,250-H/2,Wd,H]}}
   else{const bx=inkBox();if(!bx)return null;const mx=14,my=18,sc=(wpx-2*mx)/(bx[2]-bx[0]),rw=wpx/sc;R=[(bx[0]+bx[2])/2-rw/2,bx[1]-my/sc,rw,(bx[3]-bx[1])+2*my/sc]}}
   // the two captions sit centred under their own hubs
   const sr=svg.getBoundingClientRect(),cr=cap.getBoundingClientRect();if(sr.width&&cr.width){const at=hx=>((sr.left+(hx-R[0])/R[2]*sr.width-cr.left)/cr.width*100).toFixed(2)+"%";cap.style.setProperty("--capL",at(CL));cap.style.setProperty("--capR",at(CR))}
   return R};
 /* In the cassette window (his ask): with the camera pushed in, the page's stage shows only the middle of the window, so the outer turns of both
    reels were cut off at its edges. The view is widened just enough, and moved just enough, for both reels (the Unspoken reel as it grows, the
    Spoken reel with its lines while it is still there) to sit inside the part of the window that can actually be seen. Nothing changes where
    nothing is cut: the landing sample, the cassette at rest, and the single reel at the end of the wind. */
 let clipEl;
 const slotSafe=(vb,g,z)=>{if(clipEl===undefined)clipEl=svg.closest("#stage")||null;if(!clipEl||!svg.isConnected||!svg.closest(".rvw"))return vb;
  const s=clipEl.getBoundingClientRect(),r=svg.getBoundingClientRect();if(!(r.width>40)||!(r.height>20)||r.width<r.height)return vb;
  const fa=Math.max(0,(s.left-r.left)/r.width),fb=Math.min(1,(s.right-r.left)/r.width),ga=Math.max(0,(s.top-r.top)/r.height),gb=Math.min(1,(s.bottom-r.top)/r.height);
  if(fa<.004&&fb>.996&&ga<.004&&gb>.996)return vb;if(fb-fa<.2||gb-ga<.2)return vb;
  const Rn=g.R1+30,R2=50+49*Math.max(0,g.tr)/TP+38,X0=CL-Rn,X1=Math.max(CL+Rn,(CR+R2)*(1-z)+(CL+Rn)*z),Y0=250-Rn,Y1=250+Rn,px=.012,py=.02,
   k=Math.max(1,(X1-X0)/((fb-fa-2*px)*vb[2]),(Y1-Y0)/((gb-ga-2*py)*vb[3]));
  const w=vb[2]*k,h=vb[3]*k,cl=(v,lo,hi)=>lo>hi?(lo+hi)/2:Math.max(lo,Math.min(hi,v)),
   x=cl(vb[0]+vb[2]/2-w/2,X1-(fb-px)*w,X0-(fa+px)*w),y=cl(vb[1]+vb[3]/2-h/2,Y1-(gb-py)*h,Y0-(ga+py)*h);
  return[x,y,w,h]};
 const frame=t=>{const g=G(t),{phi,ux,uy,P1,P2,x,sLen}=g,deg=(phi*180/Math.PI).toFixed(2),rem=ez((t-SPIN+400)/300),out=ez((t-SPIN+120)/600),tr=g.tr*(1-rem);
  const rE=BIG?bvDl()*io((t-HOLD)/(DUR*.5))*180/Math.PI:0,degU=(rE-phi*180/Math.PI).toFixed(2);if(thread)hubL.setAttribute("transform",`rotate(${-deg} 250 250)`);else{ru.setAttribute("transform",`rotate(${degU} 250 250)`);uqs.setAttribute("transform",`rotate(${degU} 250 250)`)}if(BIG)[exR,exP,spl,spk,bvT,exG].forEach(e=>e&&e.setAttribute("transform",`rotate(${rE.toFixed(2)} 250 250)`));rs.setAttribute("transform",`rotate(${deg} 250 250)`);sqs.setAttribute("transform",`rotate(${cross?deg:-deg} ${CR} 250)`);
  // the Spoken reel gives up its tape from the outside in
  let lo=0,hi=NSEG;while(lo<hi){const m=(lo+hi)>>1;K.segTh[m]<=tr+1e-6?lo=m+1:hi=m}if(lo!==cutAt){for(const c of PKS){const v=Math.max(0,Math.min(c.n,lo-c.i0));if(v!==c.v){c.v=v;c.el.style.display=v?"":"none";if(v)c.el.setAttribute("d",v===c.n?c.full:c.pc.slice(0,v).join(""))}}cutAt=lo}st.style.display=tr<.03||rem>.5?"none":"";
  let d="";if(tr>TH){const n=Math.ceil((tr-TH)/.05)+1;for(let i=0;i<=n;i++){const q=RP(TH+(tr-TH)*i/n,phi);d+=(i?"L":"M")+f(q[0])+" "+f(q[1])}}rx.setAttribute("d",d);
  // the same tape, taken up by the Unspoken reel: it carries on from the reel's own outer end
  const EN=thread?0:(window.__ending||1),ee=ez((t-HOLD)/DUR),melt=thread?ez((t-HOLD)/900):EN===4?ee:0,gm={},qOut=BIG?ez((t-HOLD+100)/700):0;let RV=g.R1;
  if(EN===1){const ord=plan.slice().sort((a,b)=>BEATS[b.n].ts-BEATS[a.n].ts);ord.forEach((w,i)=>{gm[w.n]=.55+.45*ez((ee-(i+.6)/(ord.length+.4))/.1)})}
  if(thread){// the Spoken tape is not wound round the Unspoken reel: it runs in at the reel's outer end and threads along the Unspoken line itself
   const al=g.al,ld=197*al,D0=197*g0.al+g0.T/2,sdist=D0-g.pay,qS=Math.max(0,Math.min(al,sdist/197)),lp=q=>{const z=LP(q,0,197);return f(z[0])+" "+f(z[1])},arcT=(q0,q1,first)=>{if(q1-q0<1e-4)return"";let p=first?`M${f(K.last[0])} ${f(K.last[1])}`:"";const n=Math.max(2,Math.ceil((q1-q0)/.05));for(let i=0;i<=n;i++)p+=(p?"L":"M")+lp(q0+(q1-q0)*i/n);return p};
   let th="";if(sdist<0){const qf=i49(L49(TH)+sdist),n=Math.max(2,Math.ceil((TH-qf)/.05));for(let i=0;i<=n;i++){const q=TH-(TH-qf)*i/n,z=LP(q-TH,0,50+49*q/TP);th+=(i?"L":"M")+f(z[0])+" "+f(z[1])}}
   const o2=ez((t-SPIN-480)/380),alE=qS+(al-qS)*(1-o2);exR.setAttribute("d",arcT(0,qS,1));exP.setAttribute("d",arcT(qS,alE)+th);exP.setAttribute("stroke-width","1.3");exP.setAttribute("stroke-opacity",".95");
   const onTape=sdist>ld,sd=sdist-ld,sp=onTape?[P1[0]+ux*sd,P1[1]+uy*sd]:LP(qS,0,197),an=-Math.PI/2+qS,vx=onTape?ux:-Math.sin(an),vy=onTape?uy:Math.cos(an),sx=.6*vx+.8*vy,sy=.6*vy-.8*vx,far=onTape?sp:P1,E2=[far[0]+(P2[0]-far[0])*(1-out),far[1]+(P2[1]-far[1])*(1-out)];
   tpL.setAttribute("d",onTape?`M${f(P1[0])} ${f(P1[1])}L${f(sp[0])} ${f(sp[1])}`:"");tpR.setAttribute("d",out<1?`M${f(far[0])} ${f(far[1])}L${f(E2[0])} ${f(E2[1])}`:"");spl.setAttribute("d",sdist>0?`M${f(sp[0]-sx*10)} ${f(sp[1]-sy*10)}L${f(sp[0]+sx*10)} ${f(sp[1]+sy*10)}`:"")}
  else{  const GM=G2*(1-melt),qs=sLen<=half?x:iLen(half),c=Math.cos(-phi),s2=Math.sin(-phi),l0=[CL+(K.last[0]-CL)*c-(K.last[1]-250)*s2,250+(K.last[0]-CL)*s2+(K.last[1]-250)*c],arc=(q0,q1,lead)=>{if(q1-q0<1e-4)return"";let p=lead?`M${f(l0[0])} ${f(l0[1])}`:"";const n=Math.max(2,Math.ceil((q1-q0)/.05));for(let i=0;i<=n;i++){const q=q0+(q1-q0)*i/n,z=LP(q,phi,197+GM*q/TP);p+=(p?"L":"M")+f(z[0])+" "+f(z[1])}return p};
  exR.setAttribute("d",arc(0,Math.min(x,qs),1));
  let pq1=x,rq=q=>197+GM*q/TP,col="var(--rv-s,#F3E3E0)",op=1;
  const MB=BIG&&EN===1,mT=MB?io((t-HOLD)/(DUR*.5)):0,pr=MB?ez((t-HOLD-DUR*.46)/(DUR*.46)):0;if(EN===1&&!BIG)pq1=x-(x-qs)*io((t-HOLD)/DUR);if(MB){const S=bvS();pq1=pr>0?qs+S*(1-pr):x-(x-qs-S)*mT}
  if(EN===3)pq1=x-(x-qs)*Math.max(0,Math.min(1,(t-HOLD)/DUR));
  if(EN===2){rq=q=>197+GM*q/TP-ee*49*(Math.floor(q/TP)+1);const m=ez(ee/.6),hx=(a,b)=>Math.round(a+(b-a)*m);col=`color-mix(in srgb,var(--rv-u,#FFB08E) ${(m*100).toFixed(1)}%,var(--rv-s,#F3E3E0))`;op=1-ez((ee-.62)/.38)}
  const arcP=(q0,q1)=>{if(q1-q0<1e-4)return"";let p="",pn=-1;const n=Math.max(2,Math.ceil((q1-q0)/.05));for(let i=0;i<=n;i++){const q=q0+(q1-q0)*i/n,tn=EN===2?Math.floor(q/TP):0,z=LP(q,phi,rq(q));p+=(i&&tn===pn?"L":"M")+f(z[0])+" "+f(z[1]);pn=tn}return p};
  exP.setAttribute("d",arcP(qs,Math.max(qs,pq1)));BVPR=pr;exP.setAttribute("stroke",col);exP.setAttribute("stroke-opacity",(.7*op+.3*(EN===2?ez(ee/.6)*op:0)).toFixed(2));
  RV=EN===1||EN===3?Math.max(197,197+G2*pq1/TP):EN===2?g.R1-ee*(g.R1-197):EN===4?197+GM*x/TP:g.R1;
  let sk="";if(EN===3&&t>HOLD&&pq1>qs+.01){const hd=LP(pq1,phi,rq(pq1));for(let i=0;i<8;i++){const a=pq1+.09*i,b=pq1+.09*(i+1);if(a>x)break;const A=LP(a,phi,rq(a)),B=LP(Math.min(b,x),phi,rq(Math.min(b,x)));sk+=`<path d="M${f(A[0])} ${f(A[1])}L${f(B[0])} ${f(B[1])}" stroke="var(--rv-hi,#FFE6D2)" stroke-width="2.2" stroke-opacity="${(.85*(1-i/8)).toFixed(2)}"/>`}
   sk+=`<circle cx="${f(hd[0])}" cy="${f(hd[1])}" r="9" fill="var(--rv-s,#F3E3E0)" opacity=".28"/><circle cx="${f(hd[0])}" cy="${f(hd[1])}" r="3.2" fill="var(--rv-hi2,#FFF6EE)"/>`}spk.innerHTML=sk;
  const sd=half-sLen,onTape=sd>0,sp=onTape?[P1[0]+ux*sd,P1[1]+uy*sd]:LP(qs,phi,197+GM*qs/TP),an=-Math.PI/2+qs-phi,vx=onTape?ux:-Math.sin(an),vy=onTape?uy:Math.cos(an),sx=.6*vx+.8*vy,sy=.6*vy-.8*vx,far=onTape?sp:P1,E2=[far[0]+(P2[0]-far[0])*(1-out),far[1]+(P2[1]-far[1])*(1-out)];
  tpL.setAttribute("d",onTape?`M${f(P1[0])} ${f(P1[1])}L${f(sp[0])} ${f(sp[1])}`:"");tpR.setAttribute("d",out<1?`M${f(far[0])} ${f(far[1])}L${f(E2[0])} ${f(E2[1])}`:"");spl.setAttribute("d",`M${f(sp[0]-sx*10)} ${f(sp[1]-sy*10)}L${f(sp[0]+sx*10)} ${f(sp[1]+sy*10)}`);}
  plan.forEach(w=>{const S=sq.find(e=>+e.dataset.i===w.n),U=uq.find(e=>+e.dataset.i===w.n),i0=fl.findIndex(e=>+e.dataset.i===w.n),off=ez((t-w.t0)/120),on=ez((t-w.t1)/220+1);
   if(t>=w.t0-20&&t<=w.t1+20){const [gg,dd,o]=w.pos(Math.min(t,w.t1));let p="";for(let i=0;i<=28;i++){const q=route(gg,dd+w.dir*w.half*(i/14-1),o,w.xb);p+=(i?"L":"M")+f(q[0])+" "+f(q[1])}fps[i0].setAttribute("d",p)}
   fl[i0].setAttribute("opacity",(off*(1-on)).toFixed(2));if(S)S.setAttribute("opacity",(1-off).toFixed(2));const vOn=VIEWS&&!BIG?ez((t-w.t1-650)/650):0;if(U){U.setAttribute("opacity",(on*(1-vOn)*(1-qOut)).toFixed(2));U.style.pointerEvents="none"}if(VIEWS){const g1=gb.find(e=>+e.dataset.b===w.n),v1=vw.find(e=>+e.dataset.i===w.n);if(g1){const gv=ez((t-w.t1+120)/600);g1.setAttribute("opacity",(BIG?0:gv*(gm[w.n]??1)).toFixed(2));if(gc[w.n])gc[w.n].setAttribute("opacity",gv.toFixed(2))}if(v1){v1.setAttribute("opacity",vOn.toFixed(2));v1.style.cursor="pointer"}}(heal[w.n]||[]).forEach(e=>e.style.opacity=(off*.55).toFixed(2))});
  [exR,exP,spl].forEach(e=>e.setAttribute("opacity",(1-melt).toFixed(2)));if(BIG){spl.setAttribute("opacity",(1-BVPR).toFixed(2));if(exG)exG.setAttribute("opacity",BVPR.toFixed(2))}if(VIEWS&&!BIG)vw.forEach(e=>{if(e.dataset.k==="u")e.setAttribute("opacity",ez((t-HOLD-(thread?300:DUR*.6))/700).toFixed(2))});bigV(BVPR);if(BIG)hubL.setAttribute("opacity",(1-ez((t-HOLD)/1100)).toFixed(2));const z=ez((t-(BIG?SPIN+750:HOLD+100))/1100),open=thread?0:ez(t/1400),Zc=BIG?ZF+(Math.max(1.14,(RV+38)/250)-ZF)*z:Math.max(1,(RV+38)/250),PH=BIG&&matchMedia("(max-width:700px)").matches,W0=PH?1300/ZF:W,cx0=W/2,cx=cx0+(250-cx0)*z;fade.forEach(e=>e.setAttribute("opacity",(1-(e.tagName==="rect"?Math.max(z,open):z)).toFixed(2)));const VW=(W0+((PH?560:W)-W0)*z)*Zc;let vb=[cx-VW/2,250-250*Zc+(BIG?8*ee:0),VW,500*Zc];if(BIG&&!thread&&REST!=="off"){if(t<=0)restVB=restFrame(PH)||restVB;if(restVB){const R=restVB;let u;if(REST==="quick")u=open;else{const Rn=g.R1+30,fr=(a,b,c)=>Math.abs(c-b)<1e-6?0:(a-b)/(c-b);u=Math.max(0,Math.min(1,Math.max(fr(250-Rn,R[0],vb[0]),fr(250-Rn,R[1],vb[1]),fr(250+Rn,R[1]+R[3],vb[1]+vb[3]))));u+=(1-u)*z}if(u<1)vb=vb.map((v,i)=>R[i]+(v-R[i])*u)}}if(svg.dataset.slot==="1")vb=slotSafe(vb,g,z);svg.setAttribute("viewBox",vb.map(v=>v.toFixed(1)).join(" "))};
 if(BIG&&!thread&&window.ResizeObserver){let lw=0;new ResizeObserver(()=>{const w=svg.clientWidth;if(!w||Math.abs(w-lw)<1)return;lw=w;if(!wound&&!btn.disabled)frame(0)}).observe(svg.parentNode)}
 const set=on=>{wound=on;btn.textContent=on?"Rewind":"Wind up";if(BIG){extra.open.style.display=on?"":"none";/* the keys' styles follow this class, not the inline style: a rule that watches a style attribute made the browser restyle the whole page whenever any inline style changed, on every frame of every animation */if(extra.open.parentNode)extra.open.parentNode.classList.toggle("op-on",!!on);if(!on)usReset()}cap.innerHTML=!on&&BIG?CRIT():CAPF(on?(BIG?`<span>Your Reelview · ${HB?HB.hint:"unspool it for a View of every scene"}</span>`:VIEWS?"<span>Your Reelview · tap a View to read your own words</span>":"<span>Your Reelview · body and words on one reel</span>"):`<span>Unspoken · what the body did</span><span>${capB}</span>`);if(HB)on?HB.wound():HB.rest()};
 btn.onclick=()=>{cancelAnimationFrame(raf);if(wound){frame(0);set(false);return}if(matchMedia("(prefers-reduced-motion:reduce)").matches){frame(END);set(true);return}
  if(HB)HB.arm();btn.disabled=true;const H=window.__wind&&window.__wind[k];if(H)H.rate=H.done?12:1;let t=0,last=performance.now();const tick=n=>{t+=Math.max(0,n-last)*((H&&H.rate)||1);last=n;frame(Math.min(t,END));if(t<END)raf=requestAnimationFrame(tick);else{btn.disabled=false;if(H){H.rate=1;H.done=1}set(true)}};raf=requestAnimationFrame(tick)};
 // The poster's key art is also its play button: at rest, a click on the Reel winds it up (the button below does the same, and keeps the keyboard path)
 if(BIG){svg.addEventListener("click",()=>{if(!wound&&!btn.disabled)btn.click()});const cur=()=>{svg.style.cursor=!wound&&!btn.disabled?"pointer":""};new MutationObserver(cur).observe(btn,{attributes:true,attributeFilter:["disabled"],childList:true,characterData:true,subtree:true});cur()}
 // First glimpse: one big View for the whole Reel, written as the Spoken tape is drawn in. Opening the Reel gives each Beat its own View.
 const NSV="http://www.w3.org/2000/svg",BVTXT=XD?(XD.head||""):"The clapping game had you before the first scare did.",BVF={"font-family":"Bricolage Grotesque","font-weight":"700","font-size":"27","letter-spacing":".2",fill:"var(--rv-s,#F3E3E0)",style:'font-variation-settings:"opsz" 28'},mk=[];let bvT=null,bvP=null,bvN=-1;
 // The View is the Reel's own outer line: its letters carry the spiral on past the red, and the Reel turns so they sit at the bottom.
 const bvLay=()=>{if(bvS_!==null||!bvT)return;const m=document.createElementNS(NSV,"text");for(const a in BVF)m.setAttribute(a,BVF[a]);m.textContent=BVTXT;svg.appendChild(m);let w=m.getComputedTextLength();m.remove();if(!(w>0))w=700;w+=6;let S=3;for(let i=0;i<8;i++)S=w/(206+G2*(QS+S/2)/TP);bvS_=S;
   let d="";const q1=QS+S,q0=QS-.12,n=Math.ceil((q1-q0)/.02);for(let i=0;i<=n;i++){const q=q1-(q1-q0)*i/n,z=LP(q,0,206+G2*q/TP);d+=(i?"L":"M")+z[0].toFixed(2)+" "+z[1].toFixed(2)}bvP.setAttribute("d",d);bvN=-1};
 // No glow (it fails on lights on). A stretch the viewer spoke about is INKED: the line swells and warms to peach, a mark made of weight that holds on any ground, and the red line warms to peach where it runs into the View.
 const gc={};let exG=null;
 if(BIG){gb.forEach(e=>{const ks=[...e.children],n=ks.length,c=document.createElementNS(NSV,"g"),mix=(a,b,u)=>Math.round(a+(b-a)*u);c.setAttribute("fill","none");c.setAttribute("class","ink");c.setAttribute("stroke-linecap","round");c.setAttribute("opacity","0");let h="";ks.forEach((k1,i)=>{const b=Math.sin(Math.PI*(i+.5)/n),u=b*b*(3-2*b);if(u<.04)return;h+=`<path d="${k1.getAttribute("d")}" stroke-width="${(1.5+3.3*u).toFixed(2)}" style="--u:${u.toFixed(3)}" stroke="color-mix(in srgb,var(--rv-s,#F3E3E0) ${(u*100).toFixed(1)}%,var(--rv-u,#FFB08E))"/>`});c.innerHTML=h;ru.insertBefore(c,ru.querySelector(".st"));gc[+e.dataset.b]=c});
  exG=document.createElementNS(NSV,"g");exG.setAttribute("class","ink");exG.setAttribute("opacity","0");const NS=20,mix=(a,b,u)=>Math.round(a+(b-a)*u);let h="";for(let i=0;i<NS;i++){let d="";for(let j=0;j<=4;j++){const q=QS*(i+j/4)/NS,z=LP(q,0,197+G2*q/TP);d+=(j?"L":"M")+f(z[0])+" "+f(z[1])}const u=Math.pow((i+.5)/NS,1.6);h+=`<path d="${d}" style="--u:${u.toFixed(3)}" stroke="color-mix(in srgb,var(--rv-s,#F3E3E0) ${(u*100).toFixed(1)}%,var(--rv-u,#FFB08E))"/>`}exG.innerHTML=h;exP.parentNode.appendChild(exG);
  bvP=document.createElementNS(NSV,"path");bvP.setAttribute("id","bv"+k);bvP.setAttribute("fill","none");svg.appendChild(bvP);
  bvT=document.createElementNS(NSV,"text");for(const a in BVF)bvT.setAttribute(a,BVF[a]);bvT.innerHTML=`<textPath href="#bv${k}" startOffset="0"></textPath>`;svg.appendChild(bvT);
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{bvS_=null;frame(wound?END:0)});
  K.pts.forEach((q,i)=>{const b=BEATS[i],e=document.createElementNS(NSV,"g");e.setAttribute("opacity","0");e.innerHTML=`<circle cx="${f(q[0])}" cy="${f(q[1])}" r="10.5" fill="var(--rv-bg,#0b0506)" stroke="${b.q?"var(--rv-s,#F3E3E0)":"var(--rv-u,#FFB08E)"}" stroke-width="1.6" ${b.q?"":`stroke-dasharray="2.6 2.4" stroke-opacity=".75"`}/><text x="${f(q[0])}" y="${f(q[1]+4)}" text-anchor="middle" font-family="Space Mono" font-weight="700" font-size="11.5" fill="${b.q?"var(--rv-s,#F3E3E0)":"var(--rv-u,#FFB08E)"}">${i+1}</text>`;ru.appendChild(e);mk.push(e)});
  extra.open.addEventListener("click",()=>{if(!wound)return;const d=!(us&&us.T>0)?1:-1;if(d>0&&HB)HB.stop();usRun(d)})}
 const expand=on=>{if(!BIG)return;mk.forEach(e=>e.setAttribute("opacity",on?"1":"0"));extra.list.classList.toggle("on",on);extra.open.textContent=on?"Close the Reel":"Open the Reel"},
 bigV=pr=>{if(!BIG||!bvT)return;bvLay();const nn=Math.round(BVTXT.length*Math.max(0,Math.min(1,pr)));if(nn!==bvN){bvN=nn;bvT.firstChild.textContent=BVTXT.slice(0,nn)}};

 // Heartbeat. While the Reel is still, the Unspoken reel beats with the viewer's own pulse. Each beat runs out through the Reel's own rings from the hub,
 // lub then dub, so the rings are the ripple. No glow: where the beat passes, the tape swells and lightens.
 // Once wound, the Reel plays the Watch back, and the beat steps aside so only one thing moves. A play arrow runs the tape from the first minute to the last,
 // the tape lights up behind it, it slows at each Beat, the hub counts the film time, a drop falls on the tape at the Beat, and the outer line, which carries
 // the View, says what happened there: the viewer's own words, or what the body did. When the playback ends, the beat comes back softly.
 // Hover the Reel (or hold it on a phone) to move the arrow yourself. On Android the phone beats in your hand while you hold it. Tap the Reel to play from there.
 // A hold counts anywhere in the cassette's window, not only on the tape: off the tape the arrow stays at its minute. The first beat lands as the hold
 // takes, the rings beat with the phone, and each pulse is long enough (30 and 18 ms) for a phone's motor to render.
 const HB=(()=>{if(!BIG||thread||matchMedia("(prefers-reduced-motion:reduce)").matches)return null;
  const RM=330,NST=64,N=1500,V0=(S1-S0)/22000,
   el=(tag,at0,par)=>{const e=document.createElementNS(NSV,tag);for(const a in at0)e.setAttribute(a,at0[a]);if(par)par.appendChild(e);return e},
   defs=svg.querySelector("defs")||svg.insertBefore(document.createElementNS(NSV,"defs"),svg.firstChild),
   gr=el("radialGradient",{id:"hbg"+k,class:"hbg",gradientUnits:"userSpaceOnUse",cx:250,cy:250,r:RM},defs),
   stops=[...Array(NST)].map((_,i)=>el("stop",{offset:(i/(NST-1)).toFixed(4),"stop-color":"var(--rv-u,#FFB08E)","stop-opacity":0},gr)),sv=new Float32Array(NST),sp=new Float32Array(NST),
   PT=[],WD=[],hm=s=>`${Math.floor(s/3600)}:${String(Math.floor(s%3600/60)).padStart(2,"0")}`,bpmAt=t=>{const p=at(pu,t);return 64+30*Math.max(0,p)-5*Math.max(0,-p)};
  // the tape, point for point as the Reel draws it: same steps, same wiggle, same weights
  const CP=[];for(let i=0;i<=N;i++){const t=S0+(S1-S0)*i/N,[an,r]=K.base(t),ex=Math.sin(.6*(i+1))*10*Math.pow(at(mv,t),1.1),p=at(pu,t);PT.push([250+(r+ex)*Math.cos(an),250+(r+ex)*Math.sin(an)]);CP.push([250+r*Math.cos(an),250+r*Math.sin(an)]);WD.push(p<-.35?.9:1.9+3.6*Math.max(0,p))}
  const LIT=`url(#hbg${k})`,G1=el("g",{class:"hb",fill:"none","stroke-linecap":"round","stroke-linejoin":"round",stroke:LIT,"pointer-events":"none"},ru);
  {let d="",cw=-1;const fl1=()=>{if(d)el("path",{d,"stroke-width":cw},G1);d=""};for(let i=1;i<=N;i++){const w=Math.round((WD[i]+2.2)*2)/2;if(w!==cw){fl1();cw=w;d=`M${f(PT[i-1][0])} ${f(PT[i-1][1])}`}d+=`L${f(PT[i][0])} ${f(PT[i][1])}`}fl1()}
  const TL=el("g",{class:"hbt",fill:"none","stroke-linecap":"butt","stroke-linejoin":"round","pointer-events":"none",opacity:0},ru),DR=el("g",{fill:"none","pointer-events":"none"},ru),HD=el("g",{opacity:0,"pointer-events":"none"},ru),hdb=el("path",{fill:"var(--rv-s,#F3E3E0)",stroke:"var(--rv-s,#F3E3E0)","stroke-linejoin":"round"},HD),
   hx=el("path",{fill:"none",stroke:LIT,"stroke-width":3.2,"stroke-linecap":"round","pointer-events":"none"},exR.parentNode),
   hv=bvT.cloneNode(true),bq=bvT.cloneNode(true),CT=el("g",{opacity:0,"pointer-events":"none"},svg),ctx=el("text",{x:250,y:250,"text-anchor":"middle","dominant-baseline":"central","font-family":"Space Mono","font-weight":700,"font-size":24,fill:"var(--rv-s,#F3E3E0)","letter-spacing":".5"},CT);
  hv.setAttribute("fill",LIT);hv.setAttribute("pointer-events","none");bq.setAttribute("opacity","0");bq.setAttribute("text-anchor","middle");bq.setAttribute("pointer-events","none");bvT.after(hv,bq);
  let idleAt=0,say=null,vV=1,vQ=0,mode="off",raf2=0,last=0,ph=.6,dubAt=-1,dubA=0,tf=S0,tfP=S0,prev="idle",waves=[],drops=[],done=new Set(),vis=true,thump=-1e4,vO=0,qO=0,qN=-1,endAt=0,buzz=false,fresh=false,minute=-1,ctCol="";
  const LINE=BEATS.map(b=>b.q?`“${b.q}”`:b.v),vib=ms=>{try{navigator.vibrate&&navigator.vibrate(ms)}catch(e){}},
   wave=(now,a)=>waves.push({t:now,a}),
   drop=(n,now)=>{say={n,t:now};const b=BEATS[n],p=PT[Math.round((b.ts-S0)/(S1-S0)*N)];for(let j=0;j<3;j++)drops.push({c:el("circle",{cx:f(p[0]),cy:f(p[1]),r:2,stroke:b.q?"var(--rv-s,#F3E3E0)":"var(--rv-u,#FFB08E)","stroke-width":1.6,opacity:0},DR),t:now+j*260})},
   beatAt=t=>{let n=-1,w=0;BEATS.forEach((b,i)=>{const v=ez((t-(b.ts-40))/30)*(1-ez((t-(b.ts+150))/40));if(v>w){w=v;n=i}});return[n,w]},
   render=now=>{
    // the beat runs out through the rings: each stop of one radial paint is the sum of the waves passing that radius
    const R0=44,R1=mode==="rest"?236:300;sv.fill(0);waves=waves.filter(w=>now-w.t<1100);
    for(const w of waves){const u=(now-w.t)/1100,R=R0+(R1-R0)*(1-(1-u)*(1-u)),A=w.a*Math.pow(1-u,.9)*Math.min(1,u/.06),s=9+15*u;for(let i=0;i<NST;i++){const x=(RM*i/(NST-1)-R)/s;if(x>-3&&x<3)sv[i]+=A*Math.exp(-x*x)}}
    for(let i=0;i<NST;i++){const v=Math.min(.95,sv[i]);if(Math.abs(v-sp[i])>.004){sp[i]=v;stops[i].setAttribute("stop-opacity",v.toFixed(3))}}
    // a drop on the tape where a Beat is: three rings, overlapping and fading
    drops=drops.filter(d=>{const u=(now-d.t)/1700;if(u>=1){d.c.remove();return false}if(u<0)return true;const e=1-(1-u)*(1-u);d.c.setAttribute("r",f(3+92*e));d.c.setAttribute("opacity",(.9*Math.pow(1-u,1.2)).toFixed(3));d.c.setAttribute("stroke-width",(2.1*(1-u)+.5).toFixed(2));return true});
    const on=mode==="play"||mode==="scrub",dt=Math.min(80,now-(render.l||now));render.l=now;vO+=((on&&!(endAt&&now>endAt)?1:0)-vO)*Math.min(1,dt/200);
    if(vO>.002){const x=(tf-S0)/(S1-S0)*N,i=Math.max(1,Math.min(N-1,Math.floor(x))),g=x-i,p=[CP[i][0]+(CP[i+1][0]-CP[i][0])*g,CP[i][1]+(CP[i+1][1]-CP[i][1])*g],ang=Math.atan2(CP[i+1][1]-CP[i-1][1],CP[i+1][0]-CP[i-1][0])*180/Math.PI;
     HD.setAttribute("transform",`translate(${f(p[0])} ${f(p[1])}) rotate(${f(ang)})`);const mm=Math.floor(tf/60);if(mm!==minute){minute=mm;ctx.textContent=hm(tf)}}
    HD.setAttribute("opacity",vO.toFixed(3));CT.setAttribute("opacity",vO.toFixed(3));
    // the outer line says what happened at the Beat under the head, then gives the line back to the View
    let n=-1;if(mode==="play"&&say&&now-say.t<3900)n=say.n;else if(mode==="scrub"){const b=beatAt(tf);if(b[1]>.5)n=b[0]}
    if(n>=0&&n===qN){vV=Math.max(0,vV-dt/220);if(!vV)vQ=Math.min(1,vQ+dt/260)}else{vQ=Math.max(0,vQ-dt/240);if(!vQ){vV=Math.min(1,vV+dt/320);if(n>=0){qN=n;bq.firstChild.textContent=LINE[n];bq.setAttribute("fill",BEATS[n].q?"var(--rv-s,#F3E3E0)":"var(--rv-u,#FFB08E)")}}}
    const qv=ez(vQ).toFixed(3),vt=ez(vV).toFixed(3);if(qv!==render.q){render.q=qv;bq.setAttribute("opacity",qv)}if(vt!==render.v){render.v=vt;bvT.setAttribute("opacity",vt);hv.setAttribute("opacity",vt)}
    const cc=vQ>.5&&qN>=0&&BEATS[qN].q?"var(--rv-s,#F3E3E0)":"var(--rv-u,#FFB08E)";if(cc!==ctCol){ctCol=cc;ctx.setAttribute("fill",cc)}
    // the tape lights up behind the arrow, peach at the arrow and fading back into the tape, so you see which way it plays
    if(vO>.002){const x=Math.round((tf-S0)/(S1-S0)*N),NJ=14;let h="";for(let j=0;j<NJ;j++){const a=Math.max(0,x-5*(j+1)),c=Math.max(0,x-5*j);if(c<=a)break;const v=1-j/NJ,u=Math.pow(v,.8),mx=(p,q)=>Math.round(p+(q-p)*u);const P=i=>{const bl=Math.max(0,1-(x-i)/12),s=bl*bl*(3-2*bl);return`${f(PT[i][0]+(CP[i][0]-PT[i][0])*s)} ${f(PT[i][1]+(CP[i][1]-PT[i][1])*s)}`};let d=`M${P(a)}`;for(let i=a+1;i<=c;i++)d+=`L${P(i)}`;h+=`<path d="${d}" stroke-width="${f(WD[c]+2.2*v)}" stroke-opacity="${Math.pow(v,1.1).toFixed(2)}" style="--u:${u.toFixed(3)}" stroke="color-mix(in srgb,var(--rv-s,#F3E3E0) ${(u*100).toFixed(1)}%,var(--rv-u,#FFB08E))"/>`}if(h!==render.h){render.h=h;TL.innerHTML=h}}TL.setAttribute("opacity",vO.toFixed(3))},
   tick=now=>{raf2=0;if(mode==="off"||!vis)return;const dt=Math.min(80,now-last);last=now;let bpm=60,amp=.45;
    if(mode==="play"){const slow=BEATS.reduce((m,b)=>m+5*Math.exp(-Math.pow((tf-b.ts)/80,2)),0);tf=Math.min(S1,tf+dt*V0/(1+slow));bpm=bpmAt(tf);amp=0;
     BEATS.forEach((b,i)=>{if(!done.has(i)&&tf>=b.ts){done.add(i);drop(i,now)}});if(tf>=S1&&!endAt)endAt=now+900;if(endAt&&now>endAt+700){endAt=0;mode="idle";idleAt=now}}
    else if(mode==="scrub"){bpm=bpmAt(tf);amp=buzz?.6:0}else if(mode==="idle"){bpm=62;amp=.5*ez((now-idleAt)/2500)}
    ph+=dt*bpm/60000;if(ph>=1){ph%=1;if(amp>.01)wave(now,amp);if(buzz)vib(30);dubAt=now+230*Math.sqrt(64/bpm);dubA=amp*.55}
    if(dubAt>0&&now>=dubAt){if(dubA>.01)wave(now,dubA);dubAt=-1;if(buzz)vib(18)}
    if(mode==='play'||mode==='scrub'||now-(tick.r||0)>31){tick.r=now;render(now)}raf2=requestAnimationFrame(tick)},
   go=()=>{if(!raf2&&mode!=="off"&&vis&&!document.hidden){last=performance.now();raf2=requestAnimationFrame(tick)}},
   clear=()=>{cancelAnimationFrame(raf2);raf2=0;waves=[];drops.forEach(d=>d.c.remove());drops=[];sv.fill(0);sp.fill(0);stops.forEach(s=>s.setAttribute("stop-opacity","0"));vO=0;qO=0;qN=-1;endAt=0;say=null;vV=1;vQ=0;render.q=render.v=render.h=null;TL.innerHTML="";TL.setAttribute("opacity","0");HD.setAttribute("opacity","0");CT.setAttribute("opacity","0");bq.setAttribute("opacity","0");bvT.setAttribute("opacity","1");hv.setAttribute("opacity","1")},
   size=()=>{const vb=(svg.getAttribute("viewBox")||"").split(/[ ,]+/).map(Number),sc=svg.clientWidth/(vb[2]||1);ctx.setAttribute("font-size",f(Math.max(22,Math.min(30,14/(sc||1)))));const L=Math.max(15,13/(sc||1)),Wd=L*.82,rr=L*.18,d=`M${f(L*.62)} 0L${f(-L*.38)} ${f(-Wd/2)}L${f(-L*.38)} ${f(Wd/2)}Z`;hdb.setAttribute("d",d);hdb.setAttribute("stroke-width",f(rr))},
   dress=()=>{hx.setAttribute("d",exR.getAttribute("d")||"");hx.setAttribute("transform",exR.getAttribute("transform")||"");[hv,bq].forEach(e=>e.setAttribute("transform",bvT.getAttribute("transform")||""));hv.firstChild.textContent=bvT.firstChild.textContent;
    let c=0;try{c=bvT.getComputedTextLength()/2}catch(e){}bq.firstChild.setAttribute("startOffset",f(c||300));size()},
   play=(t0=S0)=>{tf=t0;minute=-1;done.clear();BEATS.forEach((b,i)=>{if(b.ts<t0-1)done.add(i)});endAt=0;mode="play";ph=.6;go()};
  if(window.IntersectionObserver)new IntersectionObserver(es=>{vis=es[es.length-1].isIntersecting;if(vis)go()}).observe(svg);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)go()});
  // your own hand on the Reel: the head follows the nearest point of tape
  const near=(cx,cy)=>{const m=ru.getScreenCTM();if(!m)return -1;const p=new DOMPoint(cx,cy).matrixTransform(m.inverse());let bi=-1,bd=1e9;for(let i=0;i<=N;i+=2){const dx=PT[i][0]-p.x,dy=PT[i][1]-p.y,d=dx*dx+dy*dy;if(d<bd){bd=d;bi=i}}return bd<46*46?bi:-1},
   live=()=>mode==="play"||mode==="idle"||mode==="scrub",
   grab=i=>{if(mode!=="scrub"){prev=mode;tfP=tf;mode="scrub";endAt=0;go()}if(i>=0)tf=S0+(S1-S0)*i/N},
   let_go=()=>{if(mode!=="scrub")return;buzz=false;if(prev==="play"){tf=tfP;mode="play"}else{mode="idle";idleAt=performance.now()}};
  let hold=0,held=false,x0=0,y0=0,moved=false,quiet=false,eat=false;svg.style.webkitUserSelect=svg.style.userSelect="none";svg.style.webkitTouchCallout="none";
  svg.addEventListener("pointermove",e=>{if(e.pointerType==="mouse"){if(!live()||quiet)return;const i=near(e.clientX,e.clientY);if(i>=0)grab(i);else let_go();return}
   if(held){const i=near(e.clientX,e.clientY);if(i>=0)grab(i)}else if(hold&&Math.hypot(e.clientX-x0,e.clientY-y0)>10){clearTimeout(hold);hold=0;moved=true}});
  svg.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse"){quiet=false;let_go()}});
  svg.addEventListener("pointerdown",e=>{moved=false;eat=false;if(e.pointerType==="mouse"||!live())return;x0=e.clientX;y0=e.clientY;clearTimeout(hold);hold=setTimeout(()=>{hold=0;held=true;eat=true;buzz=true;ph=1;grab(near(x0,y0))},280)});
  const up=()=>{clearTimeout(hold);hold=0;if(held){held=false;let_go()}};svg.addEventListener("pointerup",up);svg.addEventListener("pointercancel",up);
  svg.addEventListener("touchmove",e=>{if(held)e.preventDefault()},{passive:false});svg.addEventListener("contextmenu",e=>{if(held)e.preventDefault()});
  svg.addEventListener("click",e=>{if(moved||eat||!wound||!live()||(us&&us.T>0))return;const i=near(e.clientX,e.clientY);play(i>=0?S0+(S1-S0)*i/N:S0);if(e.pointerType!=="touch"&&e.pointerType!=="pen")quiet=true});
  let own=false;try{own=window.top===window.self||!!window.top.location.href}catch(e){}
  const hint=matchMedia("(hover:hover) and (pointer:fine)").matches?"hover it to replay any minute, or unspool it":own&&"vibrate" in navigator?"hold it to feel the beat, or unspool it":"hold it to replay any minute, or unspool it";
  return{hint,rest:()=>{clear();mode="rest";hv.style.display=hx.style.display="none";svg.style.cursor="";go()},
   arm:()=>{clear();mode="off";fresh=true;svg.style.cursor=""},
   wound:()=>{clear();hv.style.display=hx.style.display="";dress();svg.style.cursor="pointer";if(fresh){fresh=false;play()}else{mode="idle";idleAt=performance.now();go()}},
   stop:()=>{clear();mode="off";hv.style.display=hx.style.display="none";svg.style.cursor=""},
   mode:()=>mode,seek:t=>{tf=t;mode="scrub";render(performance.now())},tick:now=>{tick(now)}}})();
 // Unspool. The tape comes off the wound Reel itself, in the same frame, so the picture never cuts away.
 // 1 Lift: the View peels off the outside of the Reel and straightens into the headline at the top. Its lead-in tape winds in behind it,
 //   and the Reel turns until its outer end faces the way the tape will run.
 // 2 Pay out: the Reel turns and gives up its tape in one straight line. On a phone the line runs straight down a rail on the left;
 //   on a wider screen it runs to the right. The outer turn runs downward on the Reel's right side and rightward over its top, so the tape
 //   leaves from there, the film start comes off last, and it lands first in reading order (top, or left). The Reel shrinks as it empties.
 // 3 Settle: every scene's View sits beside the tape. Tap one to read it in full and Overdub it.
 // Stable hooks for later passes: svg g.rv-tape (the tape, coil and rail are one line), g.rv-ticks, text.rv-head,
 // div.rv-tl (.v vertical or .h horizontal) holding button.rv-view[data-j] and, on a phone, the open card .bl.
 let us=null;
 const usHM=ts=>`${Math.floor(ts/3600)}:${String(Math.floor(ts%3600/60)).padStart(2,"0")}`,usEsc=x=>x.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])),
  usRom=["I","II","III","IV","V","VI"],usHome=extra.list.parentNode,usNext=extra.list.nextSibling,
  usReset=()=>{if(!us)return;cancelAnimationFrame(us.raf);us.undo();us=null;extra.open.textContent="Unspool";extra.open.disabled=false},
  usBuild=()=>{
  const host=svg.parentNode,Wpx=host.clientWidth,FL=!!window.ReelFlat,HV=Wpx<640,VERT=HV&&!FL,MG=FL?56:88,vb0=svg.getAttribute("viewBox").split(/[ ,]+/).map(Number),k0=Wpx/vb0[2],
   CUM=K.cumK,LT=40,LL=LT/(S1-S0)*CUM,sOf=t=>(t-S0)/(S1-S0)*CUM,TOT=LL+CUM,
   PH0=VERT?0:-Math.PI/2,dX=-Math.sin(PH0),dY=Math.cos(PH0),nX=Math.cos(PH0),nY=Math.sin(PH0),
   mix=(a,b,u)=>Math.round(a+(b-a)*u),inkCol=u=>`color-mix(in srgb,var(--rv-s,#F3E3E0) ${(u*100).toFixed(1)}%,var(--rv-u,#FFB08E))`,cl=(v,a,b)=>Math.max(a,Math.min(b,v)),
   TA=FL?900:1100,TB=FL?2300:2800,TC=FL?700:900,TT=TA+TB+TC,rE0=bvDl(),DEL=((PH0+Math.PI/2-rE0)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);
  // the tape, sampled exactly as the Reel draws it: same time steps, same wiggle, same weights
  const smp=[],mk1=(t,i)=>{const [an,r]=K.base(t),q={t,s:sOf(t),th:an+Math.PI/2,r,ex:0,w:1.9,op:1,u:0};
   if(i>=0){q.ex=Math.sin(FL?.6*i+.3:.6*(i+1))*10*Math.pow(at(mv,t),1.1);const p=at(pu,t),b=BEATS.find(b=>b.q&&Math.abs(t-b.ts)<70);q.w=p<-.35?.9:1.9+3.6*Math.max(0,p);q.op=p<-.35?.6:b?1:.78}return q};
  for(let j=0;j<8;j++)smp.push(mk1(S0-LT+LT*j/8,-1));
  const NS1=1500;for(let i=0;i<=NS1;i++)smp.push(mk1(S0+(S1-S0)*i/NS1,i));
  // ink where the viewer spoke, weighted the way the wound Reel weights it
  BEATS.forEach(b=>{if(!b.q)return;const ix=[];smp.forEach((q,i)=>{if(i>8&&Math.abs(q.t-b.ts)<70)ix.push(i)});ix.forEach((i,m)=>{const x=Math.sin(Math.PI*(m+.5)/ix.length),u=x*x*(3-2*x);if(u>=.04)smp[i].u=u})});
  const g=document.createElementNS(NSV,"g");g.setAttribute("class","rv-tape");g.setAttribute("fill","none");g.setAttribute("stroke-linecap","round");g.setAttribute("stroke-linejoin","round");g.style.display="none";
  g.innerHTML=`<g class="rv-line" stroke="${RED}"></g><g class="ink"></g><g class="rv-arcs" stroke="${PALE}" stroke-width="2.4"></g><g class="rv-ticks" stroke="${PALE}" stroke-opacity=".4" stroke-width="1.4" opacity="0"></g><path class="rv-arrow" fill="${RED}" stroke="${RED}" stroke-width="1" d="M-11.5 -4.6L1 0L-11.5 4.6Z"/>`;
  svg.insertBefore(g,ru.nextSibling);
  const gLine=g.children[0],gInk=g.children[1],gArc=g.children[2],gTick=g.children[3],arrow=g.children[4],CH=4,chunks=[],inks=[];
  for(let i0=0;i0<smp.length-1;i0+=CH){const i1=Math.min(smp.length-1,i0+CH);let w=0,o=0;for(let i=i0+1;i<=i1;i++){w+=smp[i].w;o+=smp[i].op}const el=document.createElementNS(NSV,"path");el.setAttribute("stroke-width",(w/(i1-i0)).toFixed(2));el.setAttribute("opacity",(o/(i1-i0)).toFixed(2));gLine.appendChild(el);chunks.push({i0,i1,el,w:w/(i1-i0)})}
  smp.forEach((q,i)=>{if(!q.u)return;const el=document.createElementNS(NSV,"path");el.setAttribute("stroke-width",(1.5+3.3*q.u).toFixed(2));el.setAttribute("stroke",inkCol(q.u));el.style.setProperty("--u",q.u.toFixed(3));gInk.appendChild(el);inks.push({i,el})});
  const arcQ=ARCS.map(a=>[a-2,a,a+2].map(t=>{const q=mk1(t,-1);q.ex=0;return q})),arcEl=ARCS.map(()=>{const el=document.createElementNS(NSV,"path");el.setAttribute("d","M-4 -8L4 8");gArc.appendChild(el);return el});
  // where the tape is when c units of it are still on the Reel, and the Reel's centre is (cx,cy)
  const thr=c=>{const [an,r]=K.base(S0+c/CUM*(S1-S0));return[an+Math.PI/2,r]},
   posAt=(c,cx,cy,G,Wd)=>{const [tc,rc]=thr(c),px=cx+rc*nX,py=cy+rc*nY;return q=>{if(q.s<=c){const a=q.th-tc+PH0,R=q.r+q.ex;return[cx+R*Math.cos(a),cy+R*Math.sin(a)]}const d=q.s-c,e=G==null?q.ex:q.ex*(1+(G-1)*ez(d/Wd));return[px+d*dX+e*nX,py+d*dY+e*nY]}};
  // ---------- the headline: the View's sentence, in two parts
  const parts=(()=>{const i=BVTXT.indexOf(". ");if(i>0)return[BVTXT.slice(0,i+1),BVTXT.slice(i+2)];
   // one sentence (what the agents write): break it at the space nearest its middle, so a phone still gets two centred lines
   const m=BVTXT.length/2;let b=-1;for(let j=BVTXT.indexOf(" ");j>0;j=BVTXT.indexOf(" ",j+1))if(b<0||Math.abs(j-m)<Math.abs(b-m))b=j;
   return b>0&&BVTXT.length>28?[BVTXT.slice(0,b),BVTXT.slice(b+1)]:[BVTXT]})(),
   meas=(txt,fs)=>{const m=document.createElementNS(NSV,"text");for(const a in BVF)m.setAttribute(a,BVF[a]);m.setAttribute("font-size",fs);m.textContent=txt;svg.appendChild(m);const w=m.getComputedTextLength();m.remove();return w>0?w:txt.length*13},
   L27=parts.map(p=>meas(p,27)),LF27=meas(BVTXT,27),A27=parts.map((p,i)=>i?LF27-L27[i]:0),SL=30,
   Fpx=HV?Math.min(21,(Wpx-40-(FL?44:0))*27/Math.max(...L27)):Math.min(28,(Wpx-80)*27/LF27),y1px=24+Fpx*.8,headB=HV&&parts.length>1?y1px+Fpx*1.24+Fpx*.3:y1px+Fpx*.3;
  // the View's own arc, as it sits on the wound Reel (it is drawn from its far end inward, and the Reel is turned by rE0)
  const q1=QS+bvS(),q0=QS-.12,arcP=[],arcL=[];{let prev=null,acc=0;for(let q=q1+.35;q>=q0-.35;q-=.002){const z=LP(q,0,206+G2*q/TP),dx=z[0]-250,dy=z[1]-250,c=Math.cos(rE0),s=Math.sin(rE0),p=[250+dx*c-dy*s,250+dx*s+dy*c];if(prev)acc+=Math.hypot(p[0]-prev[0],p[1]-prev[1]);arcP.push(p);arcL.push(acc);prev=p}}
  const l1=arcL[Math.round(.35/.002)],arcAt=l=>{const L=l1+l;let lo=0,hi=arcL.length-1;if(L<=0)return arcP[0];if(L>=arcL[hi])return arcP[hi];while(hi-lo>1){const m=(lo+hi)>>1;arcL[m]<L?lo=m:hi=m}const u=(L-arcL[lo])/((arcL[hi]-arcL[lo])||1);return[arcP[lo][0]+(arcP[hi][0]-arcP[lo][0])*u,arcP[lo][1]+(arcP[hi][1]-arcP[lo][1])*u]},HM=48;
  const heads=parts.map((txt,i)=>{const p=document.createElementNS(NSV,"path"),id=`rvh${k}${i}`;p.setAttribute("id",id);p.setAttribute("fill","none");svg.appendChild(p);
   const t=document.createElementNS(NSV,"text");for(const a in BVF)t.setAttribute(a,BVF[a]);t.setAttribute("class","rv-head");t.innerHTML=`<textPath href="#${id}" startOffset="${SL}">${usEsc(txt)}</textPath>`;svg.appendChild(t);
   const src=[];for(let j=0;j<=HM;j++)src.push(arcAt(A27[i]-SL+(L27[i]+2*SL)*j/HM));return{p,t,src,i}});
  // a straight line for each sentence: two centred lines on a phone, one line on a wider screen. kk is px per unit, top is the frame's top, xc its centre.
  let flatHead=null;const mcache=new Map(),measF=F=>{const key=F.toFixed(1);let r=mcache.get(key);if(!r){r={full:meas(BVTXT,key),L:parts.map(p=>meas(p,key))};mcache.set(key,r)}return r},
   headLine=(h,kk,top,xc)=>{const tg=flatHead&&flatHead(),g2=tg&&tg[h.i];
    /* with the flat Reel, the line lands on the flat Reel's own headline, letter for letter, so the hand-over between them cannot be seen */
    if(g2){const F=g2.fs/kk,y=top+g2.y/kk,x0=xc-Wpx/kk/2+g2.x/kk,len=g2.w/kk,out=[];for(let j=0;j<=HM;j++)out.push([x0-SL+(len+2*SL)*j/HM,y]);return{F,out}}
    const F=Fpx/kk,mf=measF(F),y=top+(HV&&h.i?y1px+Fpx*1.24:y1px)/kk,len=mf.L[h.i],x0=HV?xc-len/2:xc-mf.full/2+(h.i?mf.full-len:0),out=[];
   for(let j=0;j<=HM;j++)out.push([x0-SL+(len+2*SL)*j/HM,y]);return{F,out}},
   setHead=(h,u,line,ox,oy)=>{ox=ox||0;oy=oy||0;let d="";for(let j=0;j<=HM;j++){const a=h.src[j],b=line.out[j],ax=a[0]+ox,ay=a[1]+oy;d+=(j?"L":"M")+(ax+(b[0]-ax)*u).toFixed(2)+" "+(ay+(b[1]-ay)*u).toFixed(2)}h.p.setAttribute("d",d);h.t.setAttribute("font-size",(27+(line.F-27)*u).toFixed(2))};
  // ---------- the layout the tape lands in
  const vx=vb0[0],vy=vb0[1],xc=vx+vb0[2]/2,LY={};
  if(VERT){LY.Xr=vx+58/k0;LY.yT=vy+(headB+30)/k0;LY.cxA=xc;LY.cyA=LY.yT+197;LY.cxE=LY.Xr-50;LY.top=LY.yT+50}
  else if(FL){LY.kf=Math.min(k0,(Wpx-MG)/(CUM+2*LL));LY.Yr=vy+(headB+26)/k0;LY.cxA=xc;LY.cyA=LY.Yr+197;LY.cxE=xc-CUM/2-LL}
  else{const kf=Math.min(k0,(Wpx-88)/TOT);LY.kf=kf;LY.Yr=vy+(headB+26)/k0;LY.cxA=xc;LY.cyA=LY.Yr+197;LY.cxE=xc-TOT/2}
  const centre=c=>{const [,rc]=thr(c),u=(c+LL)/TOT,cx=LY.cxE+(LY.cxA-LY.cxE)*u;return[cx,VERT?LY.yT+rc:LY.Yr+rc,rc]};
  // ---------- every scene's View beside the tape
  const ov=document.createElement("div");ov.className="rv-tl "+(VERT?"v":"h");ov.style.visibility="hidden";host.style.position="relative";host.appendChild(ov);
  const arcN=ts=>{if(XD&&XD.arcAt){const n=XD.arcAt[ts];return n?`<em>Arc ${usRom[n-1]||n}</em>`:""}const i=[S0,...ARCS].indexOf(ts);return i<0?"":`<em>Arc ${usRom[i]}</em>`},
   item=(sc,j)=>`<span class="rv-time">${usHM(sc.ts)}</span><span class="rv-kick">${arcN(sc.ts)}${arcN(sc.ts)?" ":""}${VERT?"":`${usHM(sc.ts)} · `}${sc.n}</span><b>${sc.v}</b>${sc.q?(VERT&&document.documentElement.classList.contains("ap")?`<span class="ap-dl y"><i class="ap-av" aria-hidden="true">S</i><span class="tx"><b class="c">You</b><span class="d">${sc.q}</span></span></span>`:`<i>“${VERT?sc.q:cut(sc.q)}”</i>`):""}${sc.od.length?`<span class="rv-od">+ your overdub</span>`:""}`;
  let rf=null,rfEl=null;
  if(FL){rfEl=document.createElement("div");rfEl.style.setProperty("--rf-fs",Fpx.toFixed(2)+"px");host.appendChild(rfEl);
   rf=ReelFlat.mount(rfEl,{S1,arcs:ARCS,scenes:SCENES,beats:BEATS,mv,pu,at,head:usEsc(BVTXT),headParts:HV?parts.map(usEsc):null,fitK:CUM/(CUM+2*LL),live:!!(XD&&XD.live),loose:XD&&XD.loose||[],overdub:XD&&XD.overdub?(sc,v)=>XD.overdub(sc,v):null,
    /* what is docked at the foot of the screen (the Spool back dock, the W I R E bar): the keys clear the highest of them. Where the Spool back row follows the Reel in the page instead, the keys leave room for it too. */
    below:()=>{const F=rfFoot();return (F.fx?innerHeight-F.top+10:0)+(F.flow?Math.min(140,F.flow+34):F.fx?0:24)},
    pad:()=>{const F=rfFoot();return F.fx&&!F.flow?innerHeight-F.top+44:0},
    pinned:()=>matchMedia("(pointer:coarse)").matches||rfFoot().fx&&innerWidth<900,spool:extra.open})}
  if(FL){{const hh=rfEl.querySelector("#rf-head");if(hh)hh.style.translate="none"}let fh=null;flatHead=()=>{if(fh)return fh;const ml=[...rfEl.querySelectorAll("#rf-head .ml")];if(ml.length!==parts.length)return null;const hr=host.getBoundingClientRect();if(svg.getAnimations&&svg.getAnimations().length)return null;
    const o=ml.map(e=>{const r=document.createRange();r.selectNodeContents(e);const sv=e.querySelector("svg");if(sv)r.setStartAfter(sv);const b=r.getBoundingClientRect(),fs=parseFloat(getComputedStyle(e).fontSize)||Fpx;return{x:b.left-hr.left,w:b.width,y:b.top-hr.top+b.height/2+fs*.34,fs}});
    if(o.some(q=>!(q.w>4)))return null;fh=o;return fh}}
  const els=(FL?[]:SCENES).map((sc,j)=>{const e=document.createElement("button");e.type="button";e.className="rv-view";e.dataset.j=j;e.innerHTML=item(sc,j);ov.appendChild(e);e.addEventListener("click",()=>open===j?shut():pick(j));return e});
  const tickAt=ts=>VERT?[LY.Xr,LY.top+LL+sOf(ts)]:[LY.cxE+LL+sOf(ts),LY.Yr];
  if(!FL)gTick.innerHTML=SCENES.filter(sc=>sc.ts>S0&&!ARCS.includes(sc.ts)).map(sc=>{const [x,y]=tickAt(sc.ts);return VERT?`<path d="M${f(x-8)} ${f(y)}H${f(x+8)}"/>`:`<path d="M${f(x)} ${f(y-8)}V${f(y+8)}"/>`}).join("");
  let open=-1;const card=extra.list;
  // on a phone the two columns say what they are: the tape is the Reel, the words beside it are its Views
  const labs=VERT?["Reel","Views"].map((t,i)=>{const e=document.createElement("span");e.className="rv-lab"+(i?" rv-lab-v":" rv-lab-r");e.textContent=t;ov.appendChild(e);return e}):null;
  // the open View's stretch of tape grows to the height of the View and its card, in a frame; the rest of the tape steps back
  const zg=document.createElementNS(NSV,"g");zg.setAttribute("class","rv-zoom");g.appendChild(zg);
  const zoom=()=>{zg.innerHTML="";const on=VERT&&open>=0&&card.classList.contains("on");g.classList.toggle("rv-dimmed",on);if(!on)return;
   const sc=SCENES[open],e=els[open],y0=vy+(e.offsetTop-6)/k0,y1=vy+(card.offsetTop+card.offsetHeight+6)/k0,X=LY.Xr,hw=11/k0,pad=10/k0,Z=1.5,ix=[];
   smp.forEach((q,i)=>{if(i>=8&&q.t>=sc.ts&&q.t<=sc.te)ix.push(i)});if(ix.length<2||y1-y0<3*pad)return;
   const P=i=>{const q=smp[i];return f(X+q.ex*Z)+" "+f(y0+pad+(q.t-sc.ts)/((sc.te-sc.ts)||1)*(y1-y0-2*pad))},cid=`rvzc${k}`,rx=f(12/k0);
   let h=`<clipPath id="${cid}"><rect x="${f(X-hw)}" y="${f(y0)}" width="${f(2*hw)}" height="${f(y1-y0)}" rx="${rx}"/></clipPath><rect class="rv-zf" x="${f(X-hw)}" y="${f(y0)}" width="${f(2*hw)}" height="${f(y1-y0)}" rx="${rx}" stroke-width="${f(1.4/k0)}"/><g clip-path="url(#${cid})" stroke="${RED}">`;
   for(let a=0;a<ix.length-1;a+=3){const b=Math.min(ix.length-1,a+3);let w=0,o=0,d="M"+P(ix[a]);for(let m=a+1;m<=b;m++){d+="L"+P(ix[m]);w+=smp[ix[m]].w;o+=smp[ix[m]].op}h+=`<path d="${d}" stroke-width="${f(w/(b-a)*1.25)}" opacity="${(o/(b-a)).toFixed(2)}"/>`}
   ix.forEach((i,m)=>{const q=smp[i];if(!m||!q.u)return;h+=`<path d="M${P(ix[m-1])}L${P(i)}" stroke="${inkCol(q.u)}" stroke-width="${f((1.5+3.3*q.u)*1.25)}"/>`});
   zg.innerHTML=h+"</g>"};
  const layout=()=>{// positions in px of the final frame
   if(FL){LY.vyf=LY.Yr-rf.lineY()/LY.kf;LY.VHf=rf.height()/LY.kf;return}
   if(VERT){const left=(LY.Xr-vx)*k0+16,wd=Math.max(140,Wpx-left-12);let lim=-1e9;
    els.forEach((e,j)=>{const y=(tickAt(SCENES[j].ts)[1]-vy)*k0-8;e.style.left=left+"px";e.style.width=wd+"px";const tp=Math.max(y,lim);e.style.top=tp+"px";e.querySelector(".rv-time").style.left=(-(left-8))+"px";e.querySelector(".rv-time").style.width=(left-32)+"px";lim=tp+e.offsetHeight+14;
     // the open View's card sits right under it and the Views after it move down below the card, so it never lies over them
     if(j===open){card.style.top=(tp+e.offsetHeight+10)+"px";card.style.left=(left-2)+"px";card.style.width=(Wpx-left-6)+"px";lim=tp+e.offsetHeight+10+card.offsetHeight+22}});
    if(labs){const t0=els[0].offsetTop-34;labs[0].style.top=labs[1].style.top=t0+"px";labs[0].style.left=(LY.Xr-vx)*k0+"px";labs[1].style.left=left+"px"}
    const last=els[els.length-1],bot=Math.max(last.offsetTop+last.offsetHeight,open>=0?card.offsetTop+card.offsetHeight:0,(LY.top+TOT-vy)*k0)+28;LY.VHf=bot/k0;zoom()}
   else{const kf=LY.kf,vxf=xc-Wpx/kf/2,rows={up:[],dn:[]},rh={up:0,dn:0};
    els.forEach((e,j)=>{const side=j%2?"dn":"up";e.classList.add(side);const w=e.offsetWidth,x=(tickAt(SCENES[j].ts)[0]-vxf)*kf,l=cl(x-w/2,6,Wpx-6-w);let r=rows[side].findIndex(end=>end+12<=l);if(r<0){r=rows[side].length;rows[side].push(0)}rows[side][r]=l+w;e.dataset.row=r;e.style.left=l+"px";e.style.setProperty("--lx",(x-l).toFixed(1)+"px");rh[side]=Math.max(rh[side],e.offsetHeight)});
    const RH={up:rh.up+10,dn:rh.dn+10},need={up:0,dn:0};els.forEach(e=>{const up=e.classList.contains("up"),sd=up?"up":"dn";need[sd]=Math.max(need[sd],12+(+e.dataset.row)*RH[sd]+e.offsetHeight)});
    const railPx=headB+18+need.up;LY.vyf=LY.Yr-railPx/kf;LY.VHf=(railPx+need.dn+20)/kf;
    els.forEach(e=>{const r=+e.dataset.row,up=e.classList.contains("up"),off=12+r*RH[up?"up":"dn"];if(up)e.style.top=(railPx-off-e.offsetHeight)+"px";else e.style.top=(railPx+off)+"px";e.style.setProperty("--lh",(off-2)+"px")})}};
  // a second tap on the open View closes it, the same as Close
  const shut=()=>{open=-1;card.classList.remove("on");card.innerHTML="";els.forEach(e=>e.classList.remove("sel"));layout();fit()};
  const pick=j=>{open=j;els.forEach((e,i)=>e.classList.toggle("sel",i===j));const sc=SCENES[j];card.classList.add("on");
   card.innerHTML=`<div class="sc"><span class="kd">${sc.n} · ${usHM(sc.ts)} to ${usHM(sc.te)}</span><b>${sc.v}</b><p class="rd"${sc.lay===1?` style="opacity:.45"`:""}>${sc.r}</p>${sc.q?`<q>${sc.q}</q>`:sc.od.length?"":`<em>Nothing said here.</em>`}${sc.od.map((o,oi)=>`<p class="odl"${sc.lay===1&&oi===sc.od.length-1?` role="status"`:""}><span${sc.lay===1&&oi===sc.od.length-1?` class="lai-wait"`:""}>${sc.lay===1&&oi===sc.od.length-1?"Laying over<i></i><i></i><i></i>":"Your overdub"}</span>${usEsc(o)}</p>`).join("")}${sc.lay===2?`<p class="odl" role="alert"><span>That did not lay over</span>The View is as it was.</p>`:""}<div class="rv-cta">${(XD&&XD.live&&!sc.oid)||sc.lay===1?"":`<button type="button" class="odb btn main">${sc.lay===2?"Try again":"Overdub"}</button>`}${VERT?`<button type="button" class="rv-close btn ghost">Close</button>`:""}</div><div class="odf" hidden><textarea rows="3" placeholder="Add, correct or comment on this View"></textarea><div><button type="button" class="lay btn main">Lay it down</button><button type="button" class="cx btn ghost">Cancel</button></div></div></div>`;
   if(VERT&&card.parentNode!==ov)ov.appendChild(card);
   const fm=card.querySelector(".odf"),ta=fm.querySelector("textarea"),cta=card.querySelector(".rv-cta");if(sc.lay===2&&sc.odTry)ta.value=sc.odTry;(card.querySelector(".odb")||{}).onclick=()=>{fm.hidden=false;cta.hidden=true;ta.focus({preventScroll:true});if(VERT){layout();fit()}card.scrollIntoView({block:"nearest",behavior:"smooth"})};card.querySelector(".cx").onclick=()=>{fm.hidden=true;cta.hidden=false;if(VERT)layout()};
   const xb=card.querySelector(".rv-close");if(xb)xb.onclick=shut;
   card.querySelector(".lay").onclick=()=>{const v=ta.value.trim();if(!v){ta.focus();return}sc.od.push(v);let pr=null;if(XD&&XD.overdub)try{pr=XD.overdub(sc,v)}catch(e){}
    if(XD&&XD.live&&pr&&pr.then){sc.lay=1;sc.odTry="";pr.then(r=>{if(r!==null)return;const k=sc.od.lastIndexOf(v);if(k>=0)sc.od.splice(k,1);sc.lay=2;sc.odTry=v;els[j].innerHTML=item(sc,j);layout();fit();if(open===j)pick(j)})}
    els[j].innerHTML=item(sc,j);layout();fit();pick(j)};
   if(VERT){layout();fit();card.scrollIntoView({block:"nearest",behavior:"smooth"})}else card.scrollIntoView({block:"nearest",behavior:"smooth"})};
  const fit=()=>{if(us&&us.T>=TT)svg.setAttribute("viewBox",VERT?`${f(vx)} ${f(vy)} ${f(vb0[2])} ${f(LY.VHf)}`:`${f(xc-Wpx/LY.kf/2)} ${f(LY.vyf)} ${f(Wpx/LY.kf)} ${f(LY.VHf)}`)};
  layout();if(rf)rf.onSize(()=>{const h=LY.VHf;layout();if(Math.abs(h-LY.VHf)>.5)fit()});
  // ---------- the lead-in tape, wound in behind the View as it lifts
  const extArc=qe=>{if(qe<1e-3)return"";let p=`M${f(K.last[0])} ${f(K.last[1])}`;const n=Math.max(2,Math.ceil(qe/.05));for(let i=0;i<=n;i++){const q=qe*i/n,z=LP(q,TH,197+G2*q/TP);p+="L"+f(z[0])+" "+f(z[1])}return p},exPieces=exG?[...exG.children]:[];
  const VH0=vb0[3],botA=LY.cyA+207+24/k0;let us_kk=0,vbNow="",bk=null;
  /* the flight out of the shell: the Reel keeps the size it has in the window all the way. It drops to just under the headline, and only then gives up its tape. */
  const Hh=window.__wind&&window.__wind[k],FY=FL&&Hh&&Hh.fly||null,kz=k0*(FY?FY.s:1),yc1=headB+34+207*kz,yc0=FY?FY.y:yc1,xo0=FY?FY.x:0;
  const draw=T=>{const a=cl(T/TA,0,1),b=cl((T-TA)/TB,0,1),cS=cl((T-TA-TB)/TC,0,1),ea=io(a),eb=FL?.55*b*(1-b)*(1-b)+b*b*(3-2*b):io(b);
   bvT.style.display="none";
   // 1 Lift
   if(b<=0){g.style.display="none";ru.style.display="";const eP=FY?1:ea,rot=(rE0+DEL*ea)*180/Math.PI,cx=250+(LY.cxA-250)*eP,cy=250+(LY.cyA-250)*eP,tr=`translate(${f(cx-250)} ${f(cy-250)}) rotate(${rot.toFixed(2)} 250 250)`;
    ru.setAttribute("transform",tr);exR.setAttribute("transform",tr);if(exG)exG.setAttribute("transform",tr);exR.style.display="";if(exG)exG.style.display="";
    const qe=QS*(1-ez(a/.8));exR.setAttribute("d",extArc(qe));exPieces.forEach((e,i)=>e.style.display=QS*(i+1)/exPieces.length<=qe+1e-6?"":"none")}
   else{ru.style.display="none";exR.style.display="none";if(exG)exG.style.display="none";g.style.display=""}
   // 2 Pay out
   let cam;
   if(b>0){const c=CUM-TOT*eb,[cx,cy,rc]=centre(c),kp=us_kk||kz,tb=ez(cl(b*2.2,0,1)),Wd=46/kp,
     /* one shape all the way (his words: "they all are 3 different shapes ... no weird transition"): as the tape straightens it takes the flat Reel's own swing and weight on screen, so the line that lands is the flat Reel */
     pf=FL?posAt(c,cx,cy,1+(-1.5/kp-1)*tb,Wd):posAt(c,cx,cy),pts=smp.map(pf);
    if(FL)chunks.forEach(ch=>{const d=smp[ch.i0].s-c;const v=(ch.w*(d>0?1+(1/kp-1)*tb*ez(d/Wd):1)).toFixed(1);if(v!==ch.sw)ch.el.setAttribute("stroke-width",ch.sw=v)});
    chunks.forEach(ch=>{let d="";for(let i=ch.i0;i<=ch.i1;i++)d+=(i>ch.i0?"L":"M")+f(pts[i][0])+" "+f(pts[i][1]);ch.el.setAttribute("d",d)});
    inks.forEach(o=>{const p0=pts[o.i-1],p1=pts[o.i];o.el.setAttribute("d",`M${f(p0[0])} ${f(p0[1])}L${f(p1[0])} ${f(p1[1])}`)});
    {const p0=pts[0],p1=pts[2];arrow.setAttribute("transform",`translate(${f(p0[0])} ${f(p0[1])}) rotate(${(Math.atan2(p1[1]-p0[1],p1[0]-p0[0])*180/Math.PI).toFixed(1)})`)}
    arcQ.forEach((qq,i)=>{const A=pf(qq[0]),Bq=pf(qq[1]),C=pf(qq[2]);arcEl[i].setAttribute("transform",`translate(${f(Bq[0])} ${f(Bq[1])}) rotate(${(Math.atan2(C[1]-A[1],C[0]-A[0])*180/Math.PI).toFixed(1)})`)});
    if(VERT){const bot=Math.max(cy+rc+10,pts[pts.length-1][1])+24/k0;cam=[vx,vy,vb0[2],Math.max(VH0,botA-vy,bot-vy)]}
    else{let mnx=1e9,mxx=-1e9,mxy=-1e9;pts.forEach(p=>{if(p[0]<mnx)mnx=p[0];if(p[0]>mxx)mxx=p[0];if(p[1]>mxy)mxy=p[1]});
     const Hc=Math.max(xc-mnx,mxx-xc,1),kk=Math.min(kz,(Wpx-MG)/(2*Hc)),VW=Wpx/kk;us_kk=kk;const l0=yc1-197*kz,top=FY?LY.Yr-(l0+((LY.Yr-LY.vyf)*LY.kf-l0)*eb)/kk:vy+(LY.vyf-vy)*eb,botF=LY.vyf+LY.VHf,bot=Math.max(botA+(botF-botA)*eb,mxy+24/kk);cam=[xc-VW/2,top,VW,bot-top]}}
   else if(FY){/* the flight costs the phone almost nothing: the frame is set once where the Reel lands, and the whole picture is carried there from the window as one layer */
    cam=[LY.cxA-Wpx/2/kz,LY.cyA-yc1/kz,Wpx/kz,(yc1+207*kz+24)/kz]}
   else{cam=VERT?[vx,vy,vb0[2],Math.max(VH0,250+(LY.cyA-250)*ea+207+24/k0-vy)]:[vx,vy,vb0[2],VH0+(botA-vy-VH0)*ea]}
   if(FY){svg.style.overflow=T<TT?"visible":"";const fl=b<=0&&a<1;svg.style.transformOrigin=(Wpx/2).toFixed(1)+"px "+yc1.toFixed(1)+"px";svg.style.transform=!fl?"":bk?"translate3d("+(bk.x*(1-ea)).toFixed(2)+"px,"+((bk.y-yc1)*(1-ea)).toFixed(2)+"px,0) scale("+(1+(bk.s/FY.s-1)*(1-ea)).toFixed(4)+")":"translate3d("+(xo0*(1-ea)).toFixed(2)+"px,"+((yc0-yc1)*(1-ea)).toFixed(2)+"px,0)";svg.style.willChange=fl?"transform":""}
   if(cS>0)cam=VERT?[vx,vy,vb0[2],Math.max(cam[3],LY.VHf)]:[xc-Wpx/LY.kf/2,LY.vyf,Wpx/LY.kf,LY.VHf];
   {const vs=cam.map(v=>v.toFixed(1)).join(" ");if(vs!==vbNow)svg.setAttribute("viewBox",vbNow=vs)}
   const kk=Wpx/cam[2];heads.forEach(h=>setHead(h,io(FY?cl((a-.34-(h.i?.1:0))/.56,0,1):cl((a-(h.i?.2:0))/.8,0,1)),headLine(h,kk,cam[1],cam[0]+cam[2]/2),FY?LY.cxA-250:0,FY?LY.cyA-250:0));
   if(FL){const tg=cS>0&&flatHead&&flatHead();heads.forEach(h=>{const tp=h.t.firstChild;if(tg&&tg[h.i])tp.setAttribute("textLength",(tg[h.i].w/kk).toFixed(2));else tp.removeAttribute("textLength")})}
   // 3 Settle
   if(FL){/* the flat Reel comes up under the same line, then the line lets go: no dip between them. The Main View is the Reel's own line, lifted off it and grown into the headline. */
    const x=ez(cS*2),y=ez(cS*2-1);g.style.opacity=(1-y).toFixed(3);heads.forEach(h=>h.t.style.opacity=(1-y).toFixed(3));rf.show(x,x);return}
   gTick.setAttribute("opacity",ez(cS*2).toFixed(2));ov.style.visibility=cS>0?"visible":"hidden";els.forEach((e,j)=>e.style.opacity=ez(cS*1.7-j/els.length*.7).toFixed(2));if(cS<=0&&open>=0){open=-1;card.classList.remove("on");card.innerHTML=""}};
  const undo=()=>{if(FY){svg.style.overflow="";svg.style.transform="";svg.style.transformOrigin="";svg.style.willChange="";svg.setAttribute("viewBox",vb0.join(" "))}if(rf){rf.destroy();rfEl.remove()}g.remove();heads.forEach(h=>{h.p.remove();h.t.remove()});ov.remove();host.style.position="";if(card.parentNode!==usHome)usHome.insertBefore(card,usNext);card.classList.remove("on");card.innerHTML="";card.removeAttribute("style");
   ru.style.display="";exR.style.display="";if(exG)exG.style.display="";exPieces.forEach(e=>e.style.display="");bvT.style.display=""};
  return{T:0,raf:0,TT,draw,undo,vert:VERT,w:Wpx,layout,fit,flat:rf,fly:!!FY,vb:vb0,back:o=>{bk=o}}},
 usRun=dir=>{if(dir>0&&!us)us=usBuild();const u=us;if(!u)return;cancelAnimationFrame(u.raf);
  if(dir<0){extra.list.classList.remove("on");extra.list.innerHTML=""}
  let home=false;const fin=()=>{extra.open.disabled=false;if(dir<0){usReset();frame(END);set(true);if(home)home()}else{{const H=window.__wind&&window.__wind[k];if(H)H.unDone=1}u.fit();extra.open.textContent="Spool back";cap.innerHTML=CAPF(u.flat?"<span>Your Reelview, unspooled · play it, or tap a scene</span>":"<span>Your Reelview, unspooled · tap a View to see it, or overdub it</span>");if(u.flat){const f=u.flat;f.opened();setTimeout(()=>{if(us===u)f.fitScreen()},120)}}};
  if(matchMedia("(prefers-reduced-motion:reduce)").matches){u.T=dir>0?u.TT:0;if(dir>0)u.draw(u.T);fin();return}
  if(dir<0&&u.flat&&u.T>=u.TT&&!u.pre){u.pre=1;extra.open.disabled=true;u.flat.toWhole(()=>{if(us===u)usRun(-1)},true);return}
  const H=window.__wind&&window.__wind[k],rate=dir<0?Math.max(1,u.TT/1100):H&&H.unDone?Math.max(1,u.TT/1300):1;home=dir<0&&u.fly&&H&&H.slotRect&&H.slotNow||false;if(dir>0&&H)H.unNow=1;
  /* the quick way (every Spool back, and every Unspool after the first): not the long pay-out played fast, which cuts, but one short move of its own.
     The flat Reel, its Main View and its keys rise in as one piece on one eased clock, and sink out the same way (his words: "continuous but fast ... smooth and buttery"). */
  if(home){/* the way home is the way out, run backwards: the strip winds onto the Reel, and the Reel flies up into the window as it is now, in the small cassette */
   const hr=H.slotRect(),sr=svg.getBoundingClientRect();if(hr.width>4&&sr.width>4)u.back({s:Math.min(hr.width/u.vb[2],hr.height/u.vb[3])/(sr.width/u.vb[2]),x:hr.left+hr.width/2-(sr.left+sr.width/2),y:hr.top+hr.height/2-sr.top})}
  if(u.flat&&u.flat.el&&dir<0&&!home){extra.open.disabled=true;const el=u.flat.el,D=dir>0?520:400,t0=performance.now();
   if(dir>0){u.T=u.TT;u.draw(u.TT)}el.style.willChange="opacity,transform";
   const put=e=>{el.style.opacity=e.toFixed(3);el.style.transform="translate3d(0,"+((1-e)*26).toFixed(2)+"px,0)"};put(dir>0?0:1);
   const tick=n=>{const p=Math.min(1,Math.max(0,(n-t0)/D)),e=ez(dir>0?p:1-p);put(e);if(p<1){u.raf=requestAnimationFrame(tick);return}
    el.style.transform="";el.style.willChange="";if(dir<0){svg.style.opacity="0";u.T=0;u.draw(0)}else{el.style.opacity="1";u.draw(u.TT)}fin()};
   u.raf=requestAnimationFrame(tick);return}
  extra.open.disabled=true;u.draw(u.T);let last=0;const tick=n=>{/* a slow frame never skips the move ahead: each frame advances by its own time, at most two frames' worth */if(!last){last=n;if(dir>0&&H&&H.go)H.go()}u.T=Math.max(0,Math.min(u.TT,u.T+dir*Math.min(34,n-last)*rate));last=n;u.draw(u.T);if(dir>0?u.T<u.TT:u.T>0)u.raf=requestAnimationFrame(tick);else fin()};u.raf=requestAnimationFrame(tick)};
 // a turned phone or a resized window lays the tape out again for the new width
 let usW=0,usIW=innerWidth;addEventListener("resize",()=>{clearTimeout(usW);usW=setTimeout(()=>{if(!us||us.T<us.TT||Math.abs(svg.parentNode.clientWidth-us.w)<24)return;if(us.flat&&(innerWidth===usIW||us.flat.el.contains(document.activeElement)&&/INPUT|TEXTAREA/.test(document.activeElement.tagName)))return;usIW=innerWidth;const st=us.flat&&us.flat.state();usReset();frame(END);set(true);us=usBuild();us.T=us.TT;us.draw(us.T);us.fit();if(us.flat){const f=us.flat;f.restore(st);/* laid out again for the new size: on a short screen the page moves once more so the keys clear what is docked at the foot */f.opened();setTimeout(()=>{if(us&&us.flat===f)f.fitScreen()},120)}extra.open.textContent="Spool back"},180)});
 fade.forEach(e=>e.style.pointerEvents="none");fl.forEach(e=>e.style.pointerEvents="none");vw.forEach(e=>{if(e.dataset.k!=="s")return;e.addEventListener("click",()=>{if(!wound)return;const u=uq.find(x=>x.dataset.i===e.dataset.i),showQ=e.getAttribute("opacity")!=="0";e.setAttribute("opacity",showQ?"0":"1");u.setAttribute("opacity",showQ?"1":"0")})});
 frame(0);set(false);(window.__wind=window.__wind||{})[k]={hb:HB,us:()=>us,usBuild:()=>usBuild(),to:frame,END,plan,stop:()=>{cancelAnimationFrame(raf);btn.disabled=false;frame(0);set(false)},play:()=>{cancelAnimationFrame(raf);btn.disabled=false;wound=false;frame(0);btn.onclick()}}}
// Merge: the two tapes part at the splice and each reel winds its own half home. Then, still turning, the Spoken reel is laid onto the Unspoken reel.
// The two reels are the same spiral (mirrored in A, turned half round in B), so the Spoken line lands exactly on the Unspoken line and every quote is already at its place.
function merge(k,cross,btn,cap,capB){const svg=document.getElementById("cs"+k),K=window.__cass[k],W=K.W,MID=W/2,CR=W-250,NS="http://www.w3.org/2000/svg",$=q=>svg.querySelector(q),ru=$(".ru"),rs=$(".rs"),outer=rs.parentNode,uqs=$(".uqs"),sqs=$(".sqs"),spl=$(".spl"),
 sq=[...svg.querySelectorAll(".sq")],uq=[...svg.querySelectorAll(".uq")],vw=[...svg.querySelectorAll(".vw")],gl=ru.querySelector(".gl"),fade=[...svg.querySelectorAll(".fade")],hs=[...rs.querySelectorAll(".hs")],ez=u=>u<0?0:u>1?1:u*u*(3-2*u),f=v=>v.toFixed(1),
 trap=u=>{const a=.2,v=1/(1-a);return u<=0?0:u>=1?1:u<a?v*u*u/(2*a):u<1-a?v*(u-a/2):1-v*(1-u)*(1-u)/(2*a)},mk=(par,col)=>{const e=document.createElementNS(NS,"path");e.setAttribute("fill","none");e.setAttribute("stroke",col);e.setAttribute("stroke-width","1.9");e.setAttribute("stroke-linecap","round");e.setAttribute("stroke-linejoin","round");par.appendChild(e);return e},
 tL=mk(ru,"var(--rv-u,#FFB08E)"),tR=mk(rs,"var(--rv-s,#F3E3E0)");tR.setAttribute("stroke-opacity",".7");let wound=false,raf=0;
 const TP=2*Math.PI,TH=3*TP,SPIN=5600,NT=2,T_M0=1500,T_M1=4500,END=SPIN+1500,L49=q=>50*q+49*q*q/(2*TP),pt=q=>{const th=TH+q,r=50+49*th/TP,an=-Math.PI/2+th;return[250+r*Math.cos(an),250+r*Math.sin(an),-Math.sin(an),Math.cos(an)]},arcL=q=>L49(TH+q)-L49(TH);
 // where the tape leaves the reel at rest, so that it runs straight to the splice at the middle of the cassette
 let q0=0;if(cross){let best=1e9;for(let q=0;q<1.5;q+=.001){const P=pt(q),dx=MID-P[0],dy=250-P[1],c=Math.abs(dx*P[3]-dy*P[2]);if(dx*P[2]+dy*P[3]>0&&c<best){best=c;q0=q}}}
 const P0=pt(q0),l0=(MID-P0[0])*P0[2]+((cross?250:P0[1])-P0[1])*P0[3],LT=arcL(q0)+l0;let qE=q0;while(arcL(qE)<LT)qE+=.002;
 const tape=(q,first)=>{let d=first?`M${f(first[0])} ${f(first[1])}`:"";const n=Math.max(2,Math.ceil(q/.05));for(let i=0;i<=n;i++){const P=pt(q*i/n);d+=(d?"L":"M")+f(P[0])+" "+f(P[1])}const P=pt(q),l=Math.max(0,LT-arcL(q)-3);if(l>.5)d+=`L${f(P[0]+P[2]*l)} ${f(P[1]+P[3]*l)}`;return d};
 spl.setAttribute("d",`M${f(MID-4)} ${f((cross?250:P0[1])+9)}L${f(MID+4)} ${f((cross?250:P0[1])-9)}`);
 const frame=t=>{const R=trap(t/SPIN)*NT*TP,q=Math.min(qE,q0+R),deg=(-R*180/Math.PI).toFixed(2),m=ez((t-T_M0)/(T_M1-T_M0)),c=Math.cos(Math.PI*m),spin=`rotate(${deg} 250 250)`,
   place=cross?`translate(${((CR-250)*(1-m)).toFixed(2)} 0) rotate(${(180*(1-m)).toFixed(2)} 250 250)`:`translate(${MID} 0) scale(${(Math.abs(c)<.004?.004:c).toFixed(4)} 1) translate(${-MID} 0) translate(${W} 0) scale(-1 1)`;
  ru.setAttribute("transform",spin);rs.setAttribute("transform",spin);outer.setAttribute("transform",place);tL.setAttribute("d",tape(q,K.last));tR.setAttribute("d",tape(q));
  sqs.setAttribute("transform",cross?`translate(${(-(CR-250)*m).toFixed(2)} 0) rotate(${(+deg-180*m).toFixed(2)} ${CR} 250)`:`translate(${MID} 0) scale(${(Math.abs(c)<.004?.004:c).toFixed(4)} 1) translate(${-MID} 0) rotate(${-deg} ${CR} 250)`);
  uqs.setAttribute("transform",place+" "+spin);
  // the quotes turn to face the right way as the reel comes over: edge-on in A, at the half turn in B
  const sw=cross?ez((m-.42)/.16):ez((m-.485)/.03),land=ez((t-T_M1)/700),z=ez((t-SPIN-100)/900);
  const lit=ez((t-T_M1+150)/600),vOn=ez((t-T_M1-350)/600),uOn=ez((t-T_M1-900)/600);gl.setAttribute("opacity",lit.toFixed(2));sq.forEach(e=>e.setAttribute("opacity",(1-sw).toFixed(2)));uq.forEach(e=>{e.setAttribute("opacity",(sw*(1-vOn)).toFixed(2));e.style.pointerEvents="none"});vw.forEach(e=>{e.setAttribute("opacity",(e.dataset.k==="s"?vOn:uOn).toFixed(2));e.style.cursor=e.dataset.k==="s"?"pointer":"default"});hs.forEach(e=>e.style.opacity=(sw*.55).toFixed(2));
  spl.setAttribute("opacity",(1-ez(t/350)).toFixed(2));tL.setAttribute("opacity",(1-z).toFixed(2));
  fade.forEach(e=>e.setAttribute("opacity",(1-(e.tagName==="rect"?z:Math.max(z,land*.0))).toFixed(2)));svg.setAttribute("viewBox",`${(-280*z).toFixed(1)} 0 ${W} 500`)};
 const set=on=>{wound=on;btn.textContent=on?"Unwind":"Wind up";cap.innerHTML=on?"<span>Your Reelview · tap a View to read your own words</span>":`<span>Unspoken · what the body did</span><span>${capB}</span>`};
 btn.onclick=()=>{cancelAnimationFrame(raf);if(wound){frame(0);set(false);return}if(matchMedia("(prefers-reduced-motion:reduce)").matches){frame(END);set(true);return}
  btn.disabled=true;const st0=performance.now(),tick=n=>{const t=n-st0;frame(Math.min(t,END));if(t<END)raf=requestAnimationFrame(tick);else{btn.disabled=false;set(true)}};raf=requestAnimationFrame(tick)};
 fade.forEach(e=>e.style.pointerEvents="none");svg.querySelectorAll(".flq").forEach(e=>e.style.pointerEvents="none");
 vw.forEach(e=>{if(e.dataset.k!=="s")return;e.addEventListener("click",()=>{if(!wound)return;const u=uq.find(x=>x.dataset.i===e.dataset.i),showQ=e.getAttribute("opacity")!=="0";e.setAttribute("opacity",showQ?"0":"1");u.setAttribute("opacity",showQ?"1":"0")})});
 frame(0);set(false);(window.__wind=window.__wind||{})[k]={to:frame,END,plan:[]}}

// ---------- SCReel: the Reelview inside the 3D cassette (CONTRACT.md section 3) ----------
// At rest the Reel lives in the cassette's slot (the tape plane behind side B's window). Wind up opens the shell while the
// reels start to turn; once the shell is gone the Reel is handed to a flat box at exactly the same place on screen, so the
// v52 engine plays, unspools and scrubs in real pixels. Rewind runs the wind backwards, hands the Reel back to the slot and
// the shell closes round it. Nothing jumps: every hand-over keeps the same picture in the same place.
const SCR_BILL=XD?XD.bill:`<p class="bb"><span>Scenapse</span> <i>presents</i> <span>your Watch</span> <i>of</i> <span>&ldquo;The Conjuring&rdquo;</span></p>
<p class="bb"><i>movement<br>by</i> <span>your phone</span> <i>pulse<br>by</i> <span>your smartwatch</span> <i>words<br>by</i> <span>you</span> <i>views<br>by</i> <span>Scenapse</span></p>
<p class="bb"><span>12</span> <i>scenes</i> <span>5</span> <i>beats</i> <span>3</span> <i>arcs</i> <i>running<br>time</i> <span>1 h 52 min</span></p>
<p class="bdate">Now playing in your Room</p>
<p class="fine">A sample Reel for The Conjuring (2013). Movement and pulse are illustrative, shaped like what a phone and a smartwatch record. The Spoken lines are written examples, and scene times are approximate.</p>`;
let SCR_N=0;
window.SCReel={mount(o){
 if(SCR_N++)throw new Error("SCReel: one Reel per page");
 const c=o.cassette||null,slot=o.slot,ch=o.chapter,RM=()=>matchMedia("(prefers-reduced-motion:reduce)").matches,
  stage=o.stage||document.getElementById("stage")||(slot&&slot.closest("section"))||document.body;
 ch.classList.add("rvx");
 ch.innerHTML=`<p class="rvx-k">Your <span class="rv-tag" aria-label="REelVIEW">RE<i>el</i>VIEW</span></p>
<div class="rvx-cap" id="wcap2"></div>
<div class="rvx-acts"><button class="rvx-btn main" id="wind2" type="button">Wind up</button><button class="rvx-btn ghost" id="open2" type="button" style="display:none">Unspool</button></div>
<div class="bl" id="bl2"></div>
<div class="rvbill" aria-label="Credits">${SCR_BILL}</div>`;
 const btn=ch.querySelector("#wind2"),cap=ch.querySelector("#wcap2"),op=ch.querySelector("#open2"),bl=ch.querySelector("#bl2");
 // the Reel in the slot: 1060 x 500 px, px = SVG units
 const host=document.createElement("div");host.className="rvw";host.innerHTML=cass("x",true,true,true);slot.appendChild(host);
 const svg=host.querySelector("svg");svg.dataset.slot="1";svg.setAttribute("overflow","visible");
 // the flat box the Reel moves to once the shell has lifted away
 const box=document.createElement("div");box.className="rvbox";box.setAttribute("aria-label","Your Reelview");
 if(getComputedStyle(stage).position==="static")stage.style.position="relative";
 stage.appendChild(box);
 wire("x",true,btn,cap,"Spoken · what you said, turned round",false,{open:op,list:bl});
 const W_=window.__wind.x,engineClick=btn.onclick;
 /* ONE source for where the Reel is (his words: "I dont want any issues in this again"). state is the cassette (rest, opening, out, rewinding,
    closing) and tape is the strip ("in" the shell, "leaving", "out" on the page, "returning"). The foot row, the hold flag,
    the page lock and the keys are all set from these two, in sync() and reset(), and from nowhere else. gen counts every reset: a step still
    waiting from an earlier press (a timer, a finished animation) checks it and stops, so nothing half done comes back after the Reel went home. */
 let state="rest",active=true,stageH0=0,tape="in",gen=0;
 /* a cassette that was wound, unspooled or rewound before stays quick on later visits (his word: "on the 2nd visits ... instant but yet smooth").
    Kept per Watch on this device; the newest 80 Watches are remembered. */
 {const K="scenapse-wound",id=String((window.SCREEL_DATA&&SCREEL_DATA.id)||(location.hash.slice(1).match(/^[a-z0-9]+/i)||["x"])[0]);let m={};
  try{m=JSON.parse(localStorage.getItem(K)||"{}")||{}}catch(x){m={}}
  const v=+m[id]||0;if(v&1)W_.done=1;if(v&2)W_.unDone=1;if(v&4)W_.rwDone=1;
  setInterval(()=>{const n=(W_.done?1:0)|(W_.unDone?2:0)|(W_.rwDone?4:0);if(n===(+m[id]||0))return;delete m[id];m[id]=n;const ks=Object.keys(m);while(ks.length>80)delete m[ks.shift()];
   try{localStorage.setItem(K,JSON.stringify(m))}catch(x){}},1200)}
 // one control that changes in place: Wind up, Winding up (reels turning, the button filling), Rewind with Unspool growing out of it
 const LD=()=>window.ScenapseLoader?ScenapseLoader.html(30,"","sm"):"";
 const busy=(label,ms,back)=>{btn.innerHTML=LD()+`<span class="wnd-l">${label}</span>`;btn.classList.add("wnd-busy");btn.classList.toggle("wnd-rev",!!back);btn.classList.remove("drain");if(ms)btn.style.setProperty("--wd",ms+"ms");btn.setAttribute("aria-busy","true")};
 /* Speed up (his ask): a second key beside Winding up, only while the long wind plays. It runs the same wind four times as fast. */
 const fast=document.createElement("button");fast.type="button";fast.className="rvx-btn ghost";fast.id="fast2";fast.textContent="Speed up";fast.style.display="none";btn.after(fast);
 const fastOff=()=>{fast.style.display="none";fast.disabled=false;fast.textContent="Speed up";fast.removeAttribute("aria-pressed");W_.rate=1};
 fast.onclick=()=>{if(fast.disabled)return;W_.rate=4;fast.disabled=true;fast.setAttribute("aria-pressed","true");fast.textContent="Speeding up";try{btn.getAnimations({subtree:true}).forEach(a=>{a.playbackRate=4})}catch(x){}};
 new MutationObserver(()=>{if(btn.querySelector(".wnd-l"))return;fastOff();const was=btn.classList.contains("wnd-busy"),back=btn.classList.contains("wnd-rev");btn.classList.remove("wnd-busy","wnd-rev","drain");btn.removeAttribute("aria-busy");op.classList.remove("wnd-in");
  if(was&&!back&&op.style.display!=="none"){op.classList.remove("wnd-out");void op.offsetWidth;op.classList.add("wnd-out")}}).observe(btn,{childList:true});
 op.addEventListener("animationend",()=>op.classList.remove("wnd-out"));
 /* unspooled, the only way back is Spool back: Rewind rests (dimmed, not pressable) until the Reel is wound again */
 const unsp=()=>/Spool back/.test(op.textContent||"");
 new MutationObserver(()=>{const u=unsp()||op.classList.contains("wnd-busy");btn.classList.toggle("wnd-off",u);if(u)btn.setAttribute("aria-disabled","true");else btn.removeAttribute("aria-disabled")}).observe(op,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:["class"]});
 /* Unspool and Spool back show the same in-progress state as Wind up: the two reels, the fill, the word for what is happening */
 const opBusy=(label,ms,back,after)=>{op.innerHTML=LD()+`<span class="wnd-l">${label}</span>`;op.classList.add("wnd-busy");op.classList.toggle("wnd-rev",!!back);op.classList.toggle("drain",!!back);op.style.setProperty("--wd",ms+"ms");op.setAttribute("aria-busy","true");
  return ()=>{op.classList.remove("wnd-busy","wnd-rev","drain");op.removeAttribute("aria-busy");if(op.querySelector(".wnd-l"))op.textContent=after}};
 const lift=ms=>new Promise(res=>{if(RM()||!box.classList.contains("on"))return res();box.classList.remove("rv-drop");box.style.animationDuration=ms?ms+"ms":"";box.classList.add("rv-lift");setTimeout(()=>{box.style.animationDuration="";res()},ms||640)});
 const ease=u=>u<.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2;
 const place=()=>{const r=host.getBoundingClientRect(),s=stage.getBoundingClientRect();
  box.style.left=(r.left-s.left)+"px";box.style.top=(r.top-s.top)+"px";box.style.width=r.width+"px"};
 const fit=()=>{if(!box.classList.contains("on"))return;const need=box.offsetTop+box.offsetHeight+28;stage.style.minHeight=need>stageH0+1?need+"px":""};
 if(window.ResizeObserver)new ResizeObserver(fit).observe(box);
 addEventListener("resize",()=>{if(box.classList.contains("on"))requestAnimationFrame(()=>{stage.classList.contains("rv-below")?placeBelow():place();fit()})});
 const toBox=()=>{stageH0=stage.offsetHeight;place();box.appendChild(svg);box.classList.add("on");stage.classList.add("rv-out")};
 const toSlot=()=>{host.appendChild(svg);if(svg.style.opacity==="0"){svg.style.opacity="";if(svg.animate&&!RM())svg.animate([{opacity:0},{opacity:1}],{duration:280,easing:"ease-out"})}box.classList.remove("on");stage.classList.remove("rv-out","rv-in");stage.style.minHeight="";unBelow()};
 /* The cassette never leaves (his ask). Wind up pushes the camera in on the window so the reels are seen large; the Reel stays inside the shell.
    Unspooled, it still plays inside the window on wide screens. On phones the unspooled Reel runs down the page, so there the tape is drawn
    out below the cassette, which stays in view above it with its reels at rest. Rewind takes it all back. */
 const PH=()=>matchMedia("(max-width:640px)").matches,c3=()=>stage.querySelector("#c3d");
 const zoom=(inn,ms)=>{if(!c||!c.turnTo)return Promise.resolve();try{return Promise.resolve(c.turnTo("b",inn&&!document.documentElement.classList.contains("imm")?{frame:"window",ms:RM()?0:(ms==null?1100:ms)}:{ms:RM()?0:(ms==null?900:ms)})).catch(()=>{})}catch(e){return Promise.resolve()}};
 let ghost=null;
 const placeBelow=(k,h,gap)=>{k=k||c3();h=h||parseFloat(stage.style.getPropertyValue("--c3h"))||(k?k.offsetHeight:0);gap=gap||parseFloat(getComputedStyle(stage).getPropertyValue("--rv-gap"))||10;const pad=PH()?10:0;
  box.style.left=pad+"px";box.style.top=((k?k.offsetTop:0)+h+gap)+"px";box.style.width=(stage.clientWidth-2*pad)+"px"};
 const toBelow=()=>{const k=c3(),kb=k&&PH()&&!RM()&&window.ReelFlat&&k.animate?k.getBoundingClientRect():null;/* a first-visit tip still on screen leaves at the press, not on its usual fade: nothing sits over the Reel as it flies */document.querySelectorAll(".sc-hint").forEach(n=>{n.style.transition="opacity .16s";n.classList.remove("on")});{const cd=document.getElementById("card");if(cd)cd.classList.add("rv-seen")}stageH0=stage.offsetHeight;const h=k?k.offsetHeight:stageH0,gap=parseFloat(getComputedStyle(stage).getPropertyValue("--rv-gap"))||10;
  /* phones (his ask): the cassette turns upright, reels one over the other, and the tape runs on down the page from it */
  let hv=h;if(k&&PH()&&!document.documentElement.classList.contains("embed")){const flat=!!window.ReelFlat,w=k.offsetWidth,sc=flat?.5:Math.min(1,(innerWidth*.62)/h);hv=Math.round((flat?h:w)*sc);
   k.style.transition=RM()?"none":"transform .8s cubic-bezier(.2,.7,.2,1)";k.style.transformOrigin="50% 50%";k.style.transform="translateY("+((hv-h)/2).toFixed(1)+"px) "+(flat?"":"rotate(90deg) ")+"scale("+sc.toFixed(3)+")";stage.classList.add("rv-up");
   try{if(c&&c.setInteractive)c.setInteractive(false)}catch(e){}}
  if(k){k.style.height=h+"px";k.style.bottom="auto"}stage.style.setProperty("--c3h",hv+"px");
  placeBelow(k,hv,gap);
  /* the Reel leaves the cassette: it starts small at the window and drops to its place below before it opens out */
  const fly=!RM()&&!!window.ReelFlat&&!!svg.animate,r0=fly?svg.getBoundingClientRect():null;
  if(!RM()&&!W_.unDone&&!fly){box.style.setProperty("--rvdy",Math.round(hv*.5+gap)+"px");box.classList.remove("rv-drop");void box.offsetWidth;box.classList.add("rv-drop")}
  box.appendChild(svg);box.classList.add("on");stage.classList.add("rv-out","rv-keep","rv-below");
  /* the Reel in the window is the Reel that leaves: it starts exactly where it sat in the shell, at that size, and travels to its place below (his words: "the reel (of the same shape as it is in cassette) jumps below the view and then in the same shape" pays out). The engine draws the flight, see FY in usBuild. */
  W_.fly=null;if(fly&&r0.width>4){const r1=svg.getBoundingClientRect();if(r1.width>4){const vb=svg.viewBox.baseVal,vw=vb&&vb.width||500,vh=vb&&vb.height||500;W_.fly={s:Math.min(r0.width/vw,r0.height/vh)/(r1.width/vw),x:r0.left+r0.width/2-(r1.left+r1.width/2),y:r0.top+r0.height/2-r1.top}}}
  /* the flat Reel is the tape itself, out of the shell: the window shows two bare hubs and no tape (his word: "shouldn't the cassette have no reels after the unspool"). The older layouts keep a faint picture of the wound Reel. */
  if(!ghost&&window.ReelFlat){ghost=document.createElement("div");ghost.className="rvw-ghost bare";ghost.setAttribute("aria-hidden","true");const hub=x=>{let t="";for(let i=0;i<6;i++){const a=i*Math.PI/3,c=Math.cos(a),n=Math.sin(a);t+=`<path d="M${(x+20*c).toFixed(1)} ${(250+20*n).toFixed(1)}L${(x+30*c).toFixed(1)} ${(250+30*n).toFixed(1)}"/>`}return `<circle cx="${x}" cy="250" r="46"/><circle cx="${x}" cy="250" r="15"/>${t}`};
   ghost.innerHTML=`<svg viewBox="0 0 1060 500" fill="none" stroke="var(--rv-u,#FFB08E)" stroke-width="3" stroke-linecap="round">${hub(250)}${hub(810)}</svg>`;host.appendChild(ghost)}
  if(!ghost&&window.ReelMini&&!window.ReelFlat){ghost=document.createElement("div");ghost.className="rvw-ghost";ghost.setAttribute("aria-hidden","true");ghost.innerHTML=ReelMini.svg({film:(window.SCREEL_DATA&&SCREEL_DATA.id)||"filmx",frame:"full",focus:"both",theme:"dark",px:520});host.appendChild(ghost)}
  /* one steady move from the press (his words: "why do I see a cut instead of a steady gradual jump"): the cassette is measured where it was and where it lands, and travels between the two on one clock */
  if(kb&&kb.width>4){k.style.transition="none";const A=k.getBoundingClientRect(),tf=k.style.transform;k.style.transform="none";const L=k.getBoundingClientRect();k.style.transform=tf;
   if(A.width>4){const ox=L.left+L.width/2,oy=L.top+L.height/2,sc=kb.width/A.width,tx=kb.left+kb.width/2-ox-sc*(A.left+A.width/2-ox),ty=kb.top+kb.height/2-oy-sc*(A.top+A.height/2-oy);
    const an=k.animate([{translate:tx.toFixed(1)+"px "+ty.toFixed(1)+"px",scale:sc.toFixed(4)},{translate:"0px 0px",scale:"1"}],{duration:W_.unDone?460:900,easing:"cubic-bezier(.45,0,.25,1)"});
    /* it waits at its first frame until the Reel's own clock starts, so the two leave together even when the phone takes a moment to lay the Reel out */
    an.pause();let went=0;W_.go=()=>{if(went)return;went=1;try{an.play()}catch(e){}};setTimeout(W_.go,500)}
   setTimeout(()=>{if(stage.classList.contains("rv-up"))k.style.transition="transform .8s cubic-bezier(.2,.7,.2,1)"},1500)}
  requestAnimationFrame(fit)};
 box.addEventListener("animationend",e=>{if(e.target===box)box.classList.remove("rv-drop")});
 const unBelow=()=>{box.classList.remove("rv-drop","rv-lift");const k=c3();if(k){k.style.height="";k.style.bottom="";if(stage.classList.contains("rv-up")){k.style.transform="";setTimeout(()=>{k.style.transition="";k.style.transformOrigin=""},850);try{if(c&&c.setInteractive)c.setInteractive(state==="rest")}catch(e){}}}stage.classList.remove("rv-up");stage.style.removeProperty("--c3h");stage.classList.remove("rv-keep","rv-below");if(ghost){ghost.remove();ghost=null}};
 const usDone=()=>new Promise(res=>{const wait=()=>{const v=W_.us&&W_.us();if(!v||!(v.T>0))return res();requestAnimationFrame(wait)};requestAnimationFrame(wait)});
 /* runs before the engine's own handler on the button (capture on the chapter), so the Reel is already in its new place when the engine lays it out */
 ch.addEventListener("click",e=>{if(!e.target.closest||!e.target.closest("#open2"))return;
  /* this is the one gate for the key. A press counts only when the cassette is wound and the strip is at rest, in or out; any other press
     (still winding, mid flight, a second tap on the way) is dropped here, before the engine sees it, so the two can never disagree */
  const winding=btn.disabled||(btn.classList.contains("wnd-busy")&&!btn.classList.contains("wnd-rev"));
  if(op.disabled||winding||op.style.display==="none"||(state!=="out"&&state!=="opening")||(tape!=="in"&&tape!=="out")){e.stopImmediatePropagation();e.preventDefault();return}
  state="out";const g=gen;
  if(tape==="in"){tape="leaving";const k0=op.getBoundingClientRect();const qk=!!W_.unDone;let done=null;setTimeout(()=>{if(g!==gen||!op.disabled)return;done=opBusy("Unspooling",qk?1300:((W_.us&&W_.us()&&W_.us().TT)||2400),false,"Spool back")},0);
   /* the strip is out once the engine has laid all of it down */
   {const t0=performance.now(),w=()=>{if(g!==gen)return;const u=W_.us&&W_.us();if(op.disabled||!u||u.T<u.TT){if(performance.now()-t0>20000&&!op.disabled&&!u){tape="in";toSlot();sync();return}requestAnimationFrame(w);return}if(done)done();tape="out";sync()};requestAnimationFrame(w)}
   toBelow();sync(k0);       /* after toBelow: only then is the card's section no longer a containing block, so the key's place beside W I R E is its true one */
   zoom(false);if(!PH()||document.documentElement.classList.contains("embed"))setTimeout(()=>{if(g!==gen)return;const r=box.getBoundingClientRect();if(r.top>innerHeight*.45)scrollBy({top:r.top-innerHeight*.38,behavior:RM()?"auto":"smooth"})},700)}
  else{tape="returning";let done=null;setTimeout(()=>{if(g!==gen)return;done=opBusy("Spooling back",W_.fly?1100:760,true,"Unspool");op.disabled=true},0);
   setTimeout(()=>{if(g!==gen)return;usDone().then(()=>{if(g!==gen)return;op.disabled=true;return W_.fly?null:lift(220)}).then(()=>{if(g!==gen)return;if(box.classList.contains("on")){toSlot();stage.classList.add("rv-in");zoom(true,420)}svg.style.opacity="";op.disabled=false;if(done)done();tape="in";sync()})},60)}},true);
 /* phones: the foot row is asked for at the press, before the flat Reel exists, and let go once the Reel is back in the shell */
 /* for the engine: where the window is now, and a way to put the Reel back in it on the very frame the flight home ends */
 W_.slotRect=()=>host.getBoundingClientRect();W_.slotNow=()=>{if(svg.parentNode!==host)host.appendChild(svg)};
 const sync=from=>{const on=tape!=="in";window.__rfHold=on;const u=W_.us&&W_.us(),f=u&&u.flat;if(on){if(window.ReelFlat&&ReelFlat.footRow&&PH()&&!document.documentElement.classList.contains("embed"))ReelFlat.footRow(true,from)}else{if(f&&f.footHold)f.footHold();else if(window.ReelFlat&&ReelFlat.footRow)ReelFlat.footRow(false);if(!f)document.documentElement.classList.remove("rf-lock")}};
 /* unspooled, a tap on the cassette or a swipe down the page spools the Reel back at once (his ask) */
 const quickBack=()=>{if(state==="out"&&tape==="out"&&unsp()&&!op.disabled&&!op.classList.contains("wnd-busy"))op.click()};
 stage.addEventListener("click",e=>{if(stage.classList.contains("rv-below")&&e.target.closest&&e.target.closest("#c3d"))quickBack()});
 {let t0=null;const skip="#rf-stage,#rf-vert,.rf .keys,.rf .segs,input,textarea,#wire,.rvx-acts,.sc-bar,.st-top";
  addEventListener("touchstart",e=>{t0=null;if(e.touches.length!==1||!document.documentElement.classList.contains("rf-open")||(e.target.closest&&e.target.closest(skip)))return;t0=[e.touches[0].clientX,e.touches[0].clientY]},{passive:true});
  addEventListener("touchend",e=>{if(!t0)return;const t=e.changedTouches[0],dx=t.clientX-t0[0],dy=t.clientY-t0[1];t0=null;if(dy>56&&dy>Math.abs(dx)*1.5)quickBack()},{passive:true})}
 const spoolBack=()=>new Promise(res=>{const g=gen;let asked=false;const wait=()=>{const v=W_.us&&W_.us();if(g!==gen||!v||!(v.T>0))return res();if(!asked&&!op.disabled){asked=true;op.click()}requestAnimationFrame(wait)};wait()});
 const rewind=()=>{if(state!=="out"||tape!=="in")return;const g=gen,live=v=>{if(g!==gen)throw 0;return v};state="rewinding";btn.disabled=true;const RD=W_.rwDone?520:2600;W_.rwDone=1;busy("Rewinding",RD,true);
  spoolBack().then(()=>new Promise(res=>{live();op.disabled=true;if(W_.hb&&W_.hb.stop)W_.hb.stop();if(RM()){W_.to(0);return res()}
   btn.classList.add("drain");op.classList.remove("wnd-out");op.classList.add("wnd-in");const T0=W_.END,D=RD,st=performance.now(),tick=n=>{if(g!==gen)return res();const u=Math.min(1,(n-st)/D);W_.to(T0*(1-ease(u)));u<1?requestAnimationFrame(tick):res()};requestAnimationFrame(tick)}))
  .then(()=>{live();op.disabled=false;W_.stop();toSlot();tape="in";sync();state="closing";return zoom(false)})
  .then(()=>{live();state="rest";try{if(c&&c.setInteractive)c.setInteractive(true)}catch(x){}if(c&&c.refreshBack)c.refreshBack()}).catch(e=>{if(e!==0)throw e})};
 btn.onclick=e=>{
  if(state==="rest"){if(!active){ch.dispatchEvent(new CustomEvent("screel:open",{bubbles:true}));return}state="opening";
   // the shell lifts while the reels start to turn (they barely move in the first second), then the Reel leaves the shell
   const qk=!!W_.done,g=gen;stage.classList.add("rv-in");try{if(c&&c.setInteractive)c.setInteractive(false)}catch(x){}zoom(true,qk?450:null).then(()=>{if(g===gen&&state==="opening")state="out"});
   engineClick.call(btn,e);if(btn.disabled){busy("Winding up",Math.round(W_.END/(qk?12:1)));if(W_.END>=6000&&!qk)fast.style.display=""}return}
  if(state==="out"&&!btn.disabled&&!unsp())rewind()};
 const reset=()=>{// leaving the R chapter: the Reel goes home at once and the shell closes without a show
  const was=state;gen++;
  /* whatever was under way is over: the engine stops and takes the strip apart, both keys drop their in-progress look, the cassette lets go of its move, and everything that hangs off the Reel (foot row, hold, page lock) is set from the one state */
  W_.stop();fastOff();btn.disabled=false;btn.classList.remove("wnd-busy","wnd-rev","drain","wnd-off");btn.removeAttribute("aria-busy");btn.removeAttribute("aria-disabled");
  op.disabled=false;op.classList.remove("wnd-busy","wnd-rev","drain","wnd-in","wnd-out");op.removeAttribute("aria-busy");if(op.querySelector(".wnd-l"))op.textContent="Unspool";
  {const k=c3();if(k&&k.getAnimations)k.getAnimations().forEach(a=>{try{a.cancel()}catch(x){}})}W_.go=null;W_.fly=null;svg.style.opacity="";
  if(box.classList.contains("on")||stage.classList.contains("rv-in")||stage.classList.contains("rv-below")||svg.parentNode!==host)toSlot();
  tape="in";state="rest";sync();
  if(was!=="rest"){zoom(false,0);try{if(c&&c.setInteractive)c.setInteractive(true)}catch(x){}}};
 if(c&&c.on)c.on("face",f=>{if(f==="b"&&state==="rest"&&active)W_.to(0)});
 const api={
  activate(on){active=!!on;if(!on){reset();if(W_.hb&&W_.hb.stop)W_.hb.stop()}else if(state==="rest"){W_.to(0);if(W_.hb&&W_.hb.rest)W_.hb.rest()}},
  setLights(){},
  dispose(){reset();box.remove();host.remove();ch.innerHTML=""},
  get state(){return state},get tape(){return tape},reset
 };
 if(c&&c.refreshBack)(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(()=>setTimeout(()=>c.refreshBack(),120));
 return api}};

})();
