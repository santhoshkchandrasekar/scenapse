/* ===== The SpliceReel: everyone's Watch added onto one Reel. Needs reel.js (SC).
   It is the Room's own Reel (the same spiral, the same length, a minute in the same place), drawn from the group instead of
   one body: the fray is how many of you moved, the weight is how many pulses rose. Everyone is read against their own calm,
   so one restless viewer cannot take it over. Every Beat is a row of beads on the tape, one for each of you who had it.
   Every number here comes from the sample Splices in reel.js. ===== */
const SPR=(()=>{
const TP=Math.PI*2,f1=v=>v.toFixed(1),f2=v=>v.toFixed(2);
const sm=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const pct=(a,q)=>{const o=[...a].sort((x,y)=>x-y);return o[Math.min(o.length-1,Math.floor(o.length*q))]};
const smooth=L=>{const K=[1,2,3,2,1];return L.map((v,i)=>{let a=0,n=0;K.forEach((k,j)=>{const q=L[i+j-2];if(q!=null){a+=q*k;n+=k}});return a/n})};
/* one track read against its own calm and its own peaks, 0..1 */
const own=L=>{const lo=pct(L,.35),hi=pct(L,.97)||1;return L.map(v=>sm((v-lo)/((hi-lo)||1)))};

function model(R){const F=R.F,M=F.min,P=R.P,n=P.length;
 const mv=P.map(p=>own(smooth(p.B.mv.map(v=>v||0)))),pu=P.map(p=>own(smooth(p.B.pu.map(v=>Math.max(0,v||0)))));
 /* the share of you who were up, minute by minute */
 const share=T=>{const out=[];for(let m=0;m<=M;m++){let s=0;T.forEach(L=>s+=sm((L[m]-.3)/.45));out.push(s/n)}return out};
 const B={mv:share(mv),pu:share(pu)};
 /* each person's Beats: their strongest Beats, at least five minutes apart */
 const beats=[];P.forEach((p,i)=>{const L=mv[i].map((v,m)=>Math.max(v,pu[i][m]*.9)),pk=[];
  for(let m=1;m<M;m++)if(L[m]>=(R.thr||.5)&&L[m]>=L[m-1]&&L[m]>L[m+1])pk.push({m,v:L[m]});
  pk.sort((a,b)=>b.v-a.v);const keep=[];pk.forEach(q=>{if(keep.every(k=>Math.abs(k.m-q.m)>=5))keep.push(q)});keep.forEach(q=>beats.push({...q,i}))});
 /* one Beat for several of you when they fall within three minutes of each other */
 beats.sort((a,b)=>a.m-b.m);const cl=[];
 beats.forEach(b=>{const c=[...cl].reverse().find(c=>Math.abs(c.m-b.m)<=3&&!c.who.includes(b.i));
  if(c){c.who.push(b.i);c.ms.push(b.m);c.m=c.ms.reduce((x,y)=>x+y)/c.ms.length}else cl.push({m:b.m,ms:[b.m],who:[b.i]})});
 cl.forEach(c=>{c.m=Math.round(c.m);c.scene=SC.sceneAt(F,c.m)[1]});
 return{F,M,R,P,n,B,mv,pu,beats:cl}}

/* the cassette hub the Reel is wound on, as the Room draws it */
const HUB=a=>{const RO=48.6,RI=30,RT=25.5,pt=(r,t)=>`${f2(250+r*Math.cos(t))} ${f2(250+r*Math.sin(t))}`;
 let hole="";for(let k=0;k<6;k++){const t0=a+Math.PI/6+k*Math.PI/3,w=.12;hole+=(k?"L":"M")+pt(RI,t0-Math.PI/6+.02)+`A${RI} ${RI} 0 0 1 `+pt(RI,t0-w)+"L"+pt(RT,t0-w*.55)+`A${RT} ${RT} 0 0 1 `+pt(RT,t0+w*.55)+"L"+pt(RI,t0+w)+`A${RI} ${RI} 0 0 1 `+pt(RI,t0+Math.PI/6-.02)}hole+="Z";
 const s0=a-.31,s1=a+.04,slot="M"+pt(RO+1,s0)+`A${RO+1} ${RO+1} 0 0 1 `+pt(RO+1,s1)+"L"+pt(RO-7,s1)+`A${RO-7} ${RO-7} 0 0 0 `+pt(RO-7,s0)+"Z";
 return`<path class="hub" fill-rule="evenodd" d="M${pt(RO,0)}A${RO} ${RO} 0 1 1 ${pt(RO,Math.PI)}A${RO} ${RO} 0 1 1 ${pt(RO,0)}Z${hole}${slot}"/>`};

/* the Reel, 500 x 500, centre 250. o.names(i) gives a viewer's name for the ripple's caption */
function draw(md,o={}){const {M,B}=md,N=1500,amp=o.amp||10,gap=o.ring||3.8;
 /* the group's line: the Room's own fray and weight, from the shares */
 /* the thread runs taut through a Beat's beads, so they sit cleanly on it; the fray carries on either side */
 const per=SC.LEN/M,step=o.step||9.6,spans=o.noBeads?[]:md.beats.map(c=>({m:c.m,h:((c.who.length-1)/2*step+5)/per}));
 const damp=m=>{let d=1;spans.forEach(z=>{const x=sm((z.h+.7-Math.abs(m-z.m))/.7);d=Math.min(d,1-.88*x)});return d};
 let line="",ph=0,cur=null,pts=[];const flush=()=>{if(pts.length>1)line+=`<path d="M${pts.map(p=>f1(p[0])+" "+f1(p[1])).join("L")}" stroke-width="${cur}"/>`;pts=[]};
 for(let i=0;i<=N;i++){const u=i/N,m=u*M;ph+=.6;const v=SC.at(B.mv,m),p=SC.at(B.pu,m),ex=Math.sin(ph)*amp*Math.pow(Math.max(0,v),1.1)*damp(m),w=(Math.round((1.9+3.6*Math.max(0,p))*2)/2).toFixed(1),q=SC.pt(u,ex);
  if(cur!==w){const last=pts[pts.length-1];flush();cur=w;if(last)pts.push(last)}pts.push(q)}
 flush();
 /* the tape's lead in and lead out, the start arrow and the end block, as in the Room */
 const L=12,R0=50,G=49,TH=3*TP,rr=th=>R0+G*th/TP,ds=Math.hypot(rr(TH),G/TP);
 const head=d=>{const a=-Math.PI/2+d/R0;return[250+R0*Math.cos(a),250+R0*Math.sin(a)]},tail=d=>{const th=TH+d/ds,a=-Math.PI/2+th;return[250+rr(th)*Math.cos(a),250+rr(th)*Math.sin(a)]};
 let hl="",tl="";for(let k=0;k<=10;k++){const a=head(-L+L*k/10),b=tail(L*k/10);hl+=(k?"L":"M")+f1(a[0])+" "+f1(a[1]);tl+=(k?"L":"M")+f1(b[0])+" "+f1(b[1])}
 const h0=head(-L),h1=head(-L+1),t0=tail(L),t1=tail(L-1),ah=Math.atan2(h1[1]-h0[1],h1[0]-h0[0])*180/Math.PI,at=Math.atan2(t0[1]-t1[1],t0[0]-t1[0])*180/Math.PI;
 const ends=`<path class="ld" d="${hl}"/><path class="mk" d="M-11.5 -4.6L1 0L-11.5 4.6Z" transform="translate(${f1(h0[0])} ${f1(h0[1])}) rotate(${f1(ah)})"/>`+(o.noTail?"":`<path class="ld" d="${tl}"/><rect class="mk" x="-1" y="-4.5" width="9" height="9" rx="1.4" transform="translate(${f1(t0[0])} ${f1(t0[1])}) rotate(${f1(at)})"/>`);
 /* the Beats: beads threaded on the tape, one for each of you who had it, so a Beat four of you shared is four beads. Yours is red */
 const nm=o.names||(i=>md.P[i].you?"You":md.P[i].name),off=o.off||0;
 const rip=o.noBeads?"":md.beats.map(c=>{const k=c.who.length,who=[...c.who].sort((a,b)=>(md.P[b].you?1:0)-(md.P[a].you?1:0));let g="";
  who.forEach((i,j)=>{const m=c.m+(j-(k-1)/2)*step/per,q=SC.pt(Math.max(0,Math.min(1,m/M)),off);g+=`<circle class="hd${md.P[i].you?" you":""}" cx="${f1(q[0])}" cy="${f1(q[1])}" r="${o.dot||3.7}"/>`});
  const names=k===md.n?"all "+md.n+" of you":who.map(nm).join(", ");
  return`<g class="bt" data-n="${k}"><title>${SC.T(c.m)} ${c.scene}: ${names}</title>${g}</g>`}).join("");
 return`<g class="hubg">${HUB(-Math.PI/2-L/R0)}</g><g class="bl">${line}</g>${ends}<g class="rips">${rip}</g>`}

return{model,draw,HUB}})();
