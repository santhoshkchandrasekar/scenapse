/* Scenapse cassette page: the sample data the Explore chapter draws from.
   A trimmed copy of house-booth/src/reel.js (spiral geometry, the Reel, the World band, the Film X sample Splice and the
   World share). Only the Reel, the band and the sample data are kept. All people and numbers are made up. */
const SC=(()=>{
const TP=Math.PI*2,R0=50,GAP=49,TURNS=3,TH=TURNS*TP,K=1600,rr=th=>R0+GAP*th/TP;
const cum=[0];for(let k=1;k<=K;k++){const th=TH*k/K;cum.push(cum[k-1]+Math.hypot(rr(th),GAP/TP)*TH/K)}
const LEN=cum[K];
const thAt=u=>{const want=u*LEN;if(want<=0)return 0;if(want>=LEN)return TH;let lo=0,hi=K;while(hi-lo>1){const m=(lo+hi)>>1;cum[m]<want?lo=m:hi=m}return TH*(lo+(want-cum[lo])/((cum[hi]-cum[lo])||1))/K};
const pt=(u,ex=0)=>{const th=thAt(u),r=rr(th)+ex,a=-Math.PI/2+th;return[250+r*Math.cos(a),250+r*Math.sin(a)]};
const tan=u=>{const a=pt(Math.max(0,u-.002)),b=pt(Math.min(1,u+.002));return Math.atan2(b[1]-a[1],b[0]-a[0])};
const f1=v=>v.toFixed(1),f2=v=>v.toFixed(2);
const rng=s=>()=>(s=(s*16807)%2147483647)/2147483647;
const bump=(L,c,w,h)=>{for(let i=0;i<L.length;i++){const d=Math.abs(i-c)/w;if(d<1)L[i]=Math.max(L[i],h*(1-d*d))}};
const at=(L,t)=>{const x=t-.5,i=Math.max(0,Math.min(L.length-2,Math.floor(x))),f=Math.max(0,Math.min(1,x-i)),g=f*f*(3-2*f);return L[i]*(1-g)+L[i+1]*g};
const T=m=>{m=Math.max(0,Math.round(m));return Math.floor(m/60)+":"+String(m%60).padStart(2,"0")};
/* ---------- films (made up; Film X is the Room's sample film) ---------- */
const FILMS={
 filmx:{id:"filmx",title:"Film X",min:132,arcs:[32,98],scenes:[[0,"Titles"],[9,"The diner"],[19,"The look"],[32,"The road"],[41,"The argument"],[53,"The song"],[65,"The letter"],[74,"The entrance"],[82,"The chase"],[98,"The return"],[108,"The goodbye"],[123,"The reveal"]]}
};
const sceneAt=(F,m)=>{let s=F.scenes[0];for(const c of F.scenes)if(c[0]<=m)s=c;return s};
const sceneIdx=(F,m)=>{let k=0;F.scenes.forEach((c,i)=>{if(c[0]<=m)k=i});return k};

/* a body track: one value a minute. mv = movement 0..1, pu = pulse change -1..1 */
function body(F,seed,spec){const M=F.min+1,r=rng(seed),mv=[],pu=[];for(let i=0;i<M;i++){mv.push(r()*.18);pu.push(r()<.2?-1:r()*.2)}
 (spec.mv||[]).forEach(b=>bump(mv,...b));(spec.pu||[]).forEach(b=>bump(pu,...b));(spec.still||[]).forEach(([a,b])=>{for(let i=a;i<=b&&i<M;i++){mv[i]=Math.min(mv[i],.03);if(pu[i]>.15)pu[i]=.1}});
 if(spec.room){/* the Room's own Film X body, the same numbers its Reelview draws */const r2=rng(77);for(let i=0;i<M;i++){mv[i]=r2()*.18;pu[i]=r2()<.2?-1:r2()*.2}
  bump(mv,21.6,2,.8);bump(pu,21.6,2.5,.7);for(let i=55;i<63;i++){mv[i]=0;pu[i]=.1}bump(pu,127,3,.9);bump(mv,112,6,.9);bump(mv,44,3,.5);bump(mv,84,2,.6);bump(pu,84,2,.4)}
 return{mv,pu}}

/* ---------- the Reel ---------- */
/* opts: N samples, amp wiggle, ph phase per sample, wk width multiplier, col, op, ticks, start, clip [u0,u1] */
/* o.s = the screen scale the Reel is drawn at (px per unit). Given it, line weight, wiggle and marks are sized for the screen, so a small Reel stays as readable as the Room's big one */
function reel(F,B,o={}){
 const N=o.N||620,sx=o.s||0,amp=sx?Math.min(18,(o.ampPx||3.1)/sx):(o.amp??10),step=sx?TP*(LEN*sx/(o.wavePx||7))/N:(o.ph??(.6*1500/N)*(o.slow??.5)),wk=sx?(o.basePx||1.35)/(1.9*sx):(o.wk||1),col=o.col||"var(--rv-red)",clip=o.clip||[0,1],mk=sx?Math.max(1,(o.markPx||7)/(12*sx)):Math.max(1,wk*.9);
 let out="",cur=null,pts=[],ph=0;const flush=()=>{if(cur&&pts.length>1)out+=`<path d="M${pts.map(p=>f1(p[0])+" "+f1(p[1])).join("L")}" stroke-width="${f2(cur.w*wk)}" opacity="${cur.o}"/>`;pts=[]};
 for(let i=0;i<=N;i++){const u=i/N,m=u*F.min;ph+=step;if(u<clip[0]||u>clip[1]){if(cur){flush();cur=null}continue}
  const v=at(B.mv,m),p=at(B.pu,m),ex=Math.sin(ph)*amp*Math.pow(v,1.1),w=p<-.35?.9:Math.round((1.9+3.6*Math.max(0,p))*2)/2,op=p<-.35?.6:.86,q=pt(u,ex);
  if(!cur||cur.w!==w||cur.o!==op){const last=pts[pts.length-1];flush();cur={w,o:op};if(last)pts.push(last)}pts.push(q)}
 flush();
 let g=`<g fill="none" stroke="${col}" stroke-linecap="round" stroke-linejoin="round">${out}</g>`;
 if(o.ticks!==false)g+=F.arcs.map(a=>{const u=a/F.min,c=pt(u),d=tan(u)*180/Math.PI;return `<path d="M-3.5 -7L3.5 7" transform="translate(${f1(c[0])} ${f1(c[1])}) rotate(${f1(d)}) scale(${f2(sx?mk*.95:1)})" stroke="var(--rv-pale)" stroke-opacity=".8" stroke-width="${f2(sx?1.6/(sx*mk*.95):2.2*Math.max(1,wk*.8))}" stroke-linecap="round"/>`}).join("");
 if(o.start!==false){const c=pt(0),d=tan(0)*180/Math.PI;g+=`<path d="M-10 -4.6L2 0L-10 4.6Z" transform="translate(${f1(c[0])} ${f1(c[1])}) rotate(${f1(d)}) scale(${f2(mk)})" fill="${col}"/>`}
 return g}
/* the World's Reel: a soft band round the same spiral, as wide as the share of viewers whose body moved there */
function band(F,share,o={}){const N=o.N||360,hw=o.hw||21,a=[],b=[];for(let i=0;i<=N;i++){const u=i/N,s=at(share,u*F.min),w=1.2+hw*s;a.push(pt(u,w));b.push(pt(u,-w))}
 const d="M"+a.map(p=>f1(p[0])+" "+f1(p[1])).join("L")+"L"+b.reverse().map(p=>f1(p[0])+" "+f1(p[1])).join("L")+"Z";return `<path d="${d}" fill="${o.col||"var(--rv-pale)"}" fill-opacity="${o.op??.17}"/>`}

/* ---------- sample people (made up) ---------- */
const X=FILMS.filmx;
const SPLICES=[
 {id:"filmx",film:"filmx",date:"Sat 29 Nov",place:"Riya's place",people:[
  {name:"You",you:1,B:body(X,77,{room:1}),view:"Immersed in the second Arc. Restless in the third.",said:{m:58,q:"I forgot I was sitting there."}},
  {name:"Meera",B:body(X,11,{mv:[[22,2,.75],[45,3,.45],[85,2.5,.6],[111,5,.8]],pu:[[22,2.5,.6],[126,3,.85],[85,2,.35]],still:[[54,63]]}),view:"Still for the song. Up at the reveal.",said:{m:125,q:"I saw the reveal coming, and still."}},
  {name:"Riya",B:body(X,29,{mv:[[56,3,.5],[76,3,.85],[87,4,.9],[113,4,.45],[13,3,.35]],pu:[[76,3,.8],[88,3,.5]],still:[[99,107],[66,72]]}),view:"The entrance lifts you. The chase keeps you.",said:{m:76,q:"When he walked in, the whole room changed."}},
  {name:"Arjun",B:body(X,53,{mv:[[57,3,.45],[77,3,.8],[86,4,.8],[114,3,.4]],pu:[[77,2.5,.7],[87,2,.4]],still:[[99,107],[66,72]]}),view:"Up at the entrance. Easy after.",said:null},
  {name:"Kabir",B:body(X,97,{mv:[[12,4,.85],[66,3,.6],[87,5,.8],[46,2,.3]],pu:[[12,3,.6],[66,2,.55],[90,3,.35]],still:[[32,41],[98,132]]}),view:"Awake early. Quiet once they head home.",said:{m:13,q:"The diner was the best bit, honestly."}}]}
];
return{TP,LEN,pt,tan,thAt,reel,band,body,at,T,FILMS,sceneAt,sceneIdx,SPLICES,rng,bump}})();

/* ---------- the World (made up), shared by the House and the Room's Explore ---------- */
const SCW=(()=>{
const T=SC.T,NUM=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve"];
const SPL=SC.SPLICES.map(S=>({S,R:{F:SC.FILMS[S.film],P:S.people}}));
/* the World: share of shared Watches whose body moved, minute by minute (made up) */
const WORLD={
 filmx:{n:1284,b:[[22,2.5,.45],[44,3,.5],[77,3,.62],[86,6,.82],[126,3,.6],[12,3,.22]],q:[[54,62,.05],[65,73,.08],[99,107,.1],[108,122,.14]]}};
const FLOOR=200;
function share(id){const F=SC.FILMS[id],w=WORLD[id],r=SC.rng(id.length*977+13),L=[];for(let i=0;i<=F.min;i++)L.push(.08+r()*.09);(w.b||[]).forEach(b=>SC.bump(L,...b));(w.q||[]).forEach(([a,b,v])=>{for(let i=a;i<=b&&i<L.length;i++)L[i]=Math.min(L[i],v+r()*.03)});return L}
const youIn=id=>{if(id==="filmx")return SPL[0].R.P.find(p=>p.you).B;const s=SPL.find(x=>x.S.film===id);return s?s.R.P.find(p=>p.you).B:null};
function worldRead(id){const F=SC.FILMS[id],B=youIn(id),S=share(id),M=F.min;const y=m=>B.mv[m]+.6*Math.max(0,B.pu[m]);let ym=0;for(let m=0;m<M;m++)ym=Math.max(ym,y(m));
 const rows=F.scenes.map((c,k)=>{const a=c[0],b=k<F.scenes.length-1?F.scenes[k+1][0]:M;let yp=0,wp=0,mov=0;for(let m=a;m<b;m++){yp=Math.max(yp,y(m)/ym);wp=Math.max(wp,S[m]);if(B.mv[m]>.25)mov++}return{k,name:c[1],a,b,yp,wp,mov}}).filter(r=>r.k>0);
 const pick=(f,ok)=>{let best=null,bv=-9;rows.forEach(r=>{const v=f(r);if(ok(r)&&v>bv){bv=v;best=r}});return best};
 const withR=pick(r=>Math.min(r.yp,r.wp),r=>r.yp>=.45&&r.wp>=.45),levelR=pick(r=>r.wp-r.yp,r=>r.wp>=.45&&r.yp<.32),aloneR=pick(r=>r.yp-r.wp,r=>r.yp>=.5&&r.wp<.3);
 const n10=w=>Math.round(w*10),cnt=w=>w>=.5&&w<.65?"More than half":w<.2?`Only 1 in ${Math.round(1/Math.max(.05,w))}`:`${n10(w)} in 10`;
 const out=[];
 if(withR)out.push({r:withR,s:`${cnt(withR.wp)} moved. So did you.`,kind:"with"});
 if(levelR)out.push({r:levelR,s:`${cnt(levelR.wp)} moved. You stayed level.`,kind:"level"});
 if(aloneR)out.push({r:aloneR,s:`${cnt(aloneR.wp)} moved. You did${aloneR.mov>=3?`, for ${NUM[aloneR.mov]||aloneR.mov} minutes`:""}.`,kind:"alone"});
 /* always three scenes: when a kind has no clear scene, the next scenes that moved the most people fill in */
 if(out.length<3){const used=new Set(out.map(o=>o.r.k));rows.filter(r=>!used.has(r.k)).sort((p,q)=>q.wp-p.wp).slice(0,3-out.length).forEach(r=>out.push({r,s:`${cnt(r.wp)} moved. ${r.yp>=.45?"So did you.":r.yp<.32?"You stayed level.":"You moved a little."}`,kind:"more"}))}
 out.sort((p,q)=>p.r.a-q.r.a);
 const sc=s=>s.replace(/^The /,"the ");
 const own=[levelR,aloneR].filter(Boolean).sort((p,q)=>p.a-q.a).map(r=>sc(r.name));
 const head=[withR?`With the world at ${sc(withR.name)}.`:`Rarely with the world.`,own.length?`Your own way at ${own.join(" and ")}.`:`With it almost all the way.`];
 return{F,B,S,rows:out,head}}
return{WORLD,FLOOR,SPL,share,youIn,worldRead}})();
