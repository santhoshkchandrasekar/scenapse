/* Scenapse Reels for the House and the Booth.
   The spiral is the Reelview's own: r = 50 + 49·θ/2π, three turns, starting at the top,
   and a film minute is the same length of tape wherever it sits. Peach = your body (the Unspoken). Blush = words (the Spoken). Red = a Splice, the group's bodies counted together.
   All people and numbers here are made-up samples. */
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

/* ---------- films (The Conjuring, id filmx, is the Room's sample film) ---------- */
const FILMS={
 filmx:{id:"filmx",title:"The Conjuring",min:112,arcs:[45,86],scenes:[[0,"The doll"],[7,"The move"],[17,"Hide and clap"],[27,"The clocks"],[37,"The cellar"],[45,"The Warrens"],[55,"The walk-through"],[65,"The night watch"],[76,"Under the floor"],[86,"The drive back"],[94,"The exorcism"],[106,"Morning"]]},
 whiplash:{id:"whiplash",title:"Whiplash",min:107,arcs:[30,78],scenes:[[0,"Shaffer"],[9,"The band room"],[21,"Not my tempo"],[30,"Practice"],[44,"The car crash"],[58,"Expelled"],[70,"The bar"],[78,"Carnegie"],[90,"Caravan"]]},
 lalaland:{id:"lalaland",title:"La La Land",min:128,arcs:[40,92],scenes:[[0,"Another Day of Sun"],[12,"Someone in the Crowd"],[28,"Lovely Night"],[40,"Griffith"],[54,"City of Stars"],[66,"The tour"],[80,"The dinner"],[92,"The audition"],[106,"Five years later"],[114,"The epilogue"]]},
 singstreet:{id:"singstreet",title:"Sing Street",min:106,arcs:[28,76],scenes:[[0,"New school"],[10,"Raphina"],[20,"The band"],[28,"The Riddle of the Model"],[42,"Drive It Like You Stole It"],[58,"Brendan"],[70,"The prom"],[76,"The gig"],[92,"The boat"]]},
 rockon:{id:"rockon",title:"Rock On!!",min:145,arcs:[46,104],scenes:[]}
};
const sceneAt=(F,m)=>{let s=F.scenes[0];for(const c of F.scenes)if(c[0]<=m)s=c;return s};
const sceneIdx=(F,m)=>{let k=0;F.scenes.forEach((c,i)=>{if(c[0]<=m)k=i});return k};

/* a body track: one value a minute. mv = movement 0..1, pu = pulse change -1..1 */
function body(F,seed,spec){const M=F.min+1,r=rng(seed),mv=[],pu=[];for(let i=0;i<M;i++){mv.push(r()*.18);pu.push(r()<.2?-1:r()*.2)}
 (spec.mv||[]).forEach(b=>bump(mv,...b));(spec.pu||[]).forEach(b=>bump(pu,...b));(spec.still||[]).forEach(([a,b])=>{for(let i=a;i<=b&&i<M;i++){mv[i]=Math.min(mv[i],.03);if(pu[i]>.15)pu[i]=.1}});
 if(spec.room){/* the Room's own sample body, the same numbers its Reelview draws */const r2=rng(77);for(let i=0;i<M;i++){mv[i]=r2()*.18;pu[i]=r2()<.2?-1:r2()*.2}
  bump(mv,40.6,2,.8);bump(pu,40.6,2.5,.7);for(let i=17;i<25;i++){mv[i]=0;pu[i]=.1}bump(pu,99,4,.9);bump(mv,82,6,.9);bump(mv,33,3,.5);bump(mv,88,2,.6);bump(pu,88,2,.4)}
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
/* a plain spiral, for small marks: the same geometry with no body on it */
function plain(o={}){const N=o.N||180;let d="";for(let i=0;i<=N;i++){const q=pt(i/N);d+=(i?"L":"M")+f1(q[0])+" "+f1(q[1])}return `<path d="${d}" fill="none" stroke="${o.col||"currentColor"}" stroke-width="${o.w||14}" stroke-linecap="round" opacity="${o.op||1}"/>`}
/* the World's Reel: a soft band round the same spiral, as wide as the share of viewers whose body moved there */
function band(F,share,o={}){const N=o.N||360,hw=o.hw||21,a=[],b=[];for(let i=0;i<=N;i++){const u=i/N,s=at(share,u*F.min),w=1.2+hw*s;a.push(pt(u,w));b.push(pt(u,-w))}
 const d="M"+a.map(p=>f1(p[0])+" "+f1(p[1])).join("L")+"L"+b.reverse().map(p=>f1(p[0])+" "+f1(p[1])).join("L")+"Z";return `<path d="${d}" fill="${o.col||"var(--rv-pale)"}" fill-opacity="${o.op??.17}"/>`}

/* ---------- reading a Splice ---------- */
/* per-scene response: how much the body moved or the pulse rose in each scene, then compared as a shape (correlation), never as a score for a person */
function profile(F,B,peak){return F.scenes.map((c,i)=>{const a=c[0],b=i<F.scenes.length-1?F.scenes[i+1][0]:F.min;let s=0,n=0,mx=0;for(let m=a;m<b;m++){const v=B.mv[m]+.6*Math.max(0,B.pu[m]);s+=v;n++;mx=Math.max(mx,v)}return peak?mx:s/Math.max(1,n)})}
function corr(x,y){const n=x.length,mx=x.reduce((a,b)=>a+b)/n,my=y.reduce((a,b)=>a+b)/n;let sxy=0,sxx=0,syy=0;for(let i=0;i<n;i++){sxy+=(x[i]-mx)*(y[i]-my);sxx+=(x[i]-mx)**2;syy+=(y[i]-my)**2}return sxy/Math.sqrt(sxx*syy||1)}
function zs(x){const n=x.length,m=x.reduce((a,b)=>a+b)/n,s=Math.sqrt(x.reduce((a,b)=>a+(b-m)**2,0)/n)||1;return x.map(v=>(v-m)/s)}
const SIM=.55;/* starting value, untested: two Reels at or above it are counted as alike */
function wireUp(S){const F=FILMS[S.film],P=S.people;P.forEach(p=>{p.prof=profile(F,p.B);p.z=zs(p.prof);p.zp=zs(profile(F,p.B,1))});
 /* average-linkage clustering, stopping below SIM */
 let G=P.map((p,i)=>[i]);const link=(a,b)=>{let s=0;a.forEach(i=>b.forEach(j=>s+=corr(P[i].prof,P[j].prof)));return s/(a.length*b.length)};
 for(;;){let best=-2,bi=-1,bj=-1;for(let i=0;i<G.length;i++)for(let j=i+1;j<G.length;j++){const l=link(G[i],G[j]);if(l>best){best=l;bi=i;bj=j}}if(best<SIM||bi<0)break;G[bi]=G[bi].concat(G[bj]);G.splice(bj,1)}
 /* each group's strongest minute: the film reached that group there. Groups line up in film order */
 const groups=G.map(ix=>{const M=F.min;let bm=0,bv=-1;for(let m=1;m<M;m++){let s=0;ix.forEach(i=>s+=P[i].B.mv[m]+.6*Math.max(0,P[i].B.pu[m]));if(s>bv){bv=s;bm=m}}
  ix.sort((a,b)=>(P[b].you?1:0)-(P[a].you?1:0)||a-b);
  /* what the members share: the scene where they rose together most, and where they were stillest together */
  let together=null;if(ix.length>1){let up=-9,ui=0,dn=9,di=0;F.scenes.forEach((c,k)=>{const zz=ix.map(i=>P[i].z[k]),lo=Math.min(...zz),hi=Math.max(...zz);if(lo>up){up=lo;ui=k}if(hi<dn){dn=hi;di=k}});together={up:F.scenes[ui][1],dn:F.scenes[di][1],upOk:up>.4,dnOk:dn<-.4}}
  return{ix,peak:bm,scene:sceneAt(F,bm)[1],together}}).sort((a,b)=>a.peak-b.peak);
 /* where everyone met: the scene all Reels rose in, or all went quiet in */
 let up=-9,ui=0,dn=9,di=0;F.scenes.forEach((c,k)=>{if(!k)return;const lo=Math.min(...P.map(p=>p.zp[k])),hi=Math.max(...P.map(p=>p.z[k]));if(lo>up){up=lo;ui=k}if(hi<dn){dn=hi;di=k}});
 const all={up:F.scenes[ui][1],upv:up,dn:F.scenes[di][1],dnv:-dn};
 return{F,P,groups,all}}
/* ---------- sample people (made up) ---------- */
const X=FILMS.filmx;
const SPLICES=[
 {id:"filmx",film:"filmx",date:"Sat 29 Nov",place:"Riya's place",people:[
  {name:"You",you:1,B:body(X,77,{room:1}),view:"Immersed in the first Arc. Restless under the floor.",says:[{m:20,q:"I went quiet at the clapping game."},{m:80,q:"I think I was leaning the whole way through that."}]},
  {name:"Meera",B:body(X,11,{mv:[[40.6,2,.75],[33,3,.45],[79,2.5,.6],[100,5,.8]],pu:[[40.6,2.5,.6],[99,3,.85],[79,2,.35]],still:[[17,25]]}),view:"Still for hide and clap. Up at the exorcism.",says:[{m:99,q:"I saw the chair coming, and still."},{m:41,q:"That clap. Nobody had made a sound yet."}]},
  {name:"Riya",B:body(X,29,{mv:[[57,3,.5],[72.7,3,.85],[80,4,.9],[100,4,.45],[10,3,.35]],pu:[[72.7,3,.8],[81,3,.5]],still:[[87,93],[46,52]]}),view:"The shout lifts you. The cellar keeps you.",says:[{m:73,q:"When that voice shouted at Roger, I left my seat."}]},
  {name:"Arjun",B:body(X,53,{mv:[[58,3,.45],[73,3,.8],[80,4,.8],[101,3,.4]],pu:[[73,2.5,.7],[81,2,.4]],still:[[87,93],[46,52]]}),view:"Up at the shout. Easy after.",says:[{m:80,q:"I did not breathe until she was out of there."}]},
  {name:"Kabir",B:body(X,97,{mv:[[4,4,.85],[56,3,.6],[80,5,.8],[34,2,.3]],pu:[[4,3,.6],[56,2,.55],[82,3,.35]],still:[[27,36],[86,112]]}),view:"Awake early. Quiet once they drive back.",says:[{m:5,q:"The doll was the best bit, honestly."},{m:100,q:"I did not move. I think I had stopped blinking."}]}]},
 {id:"whiplash",film:"whiplash",date:"Fri 21 Nov",place:"Dorm, room 4B",people:[
  {name:"You",you:1,B:body(FILMS.whiplash,5,{mv:[[22,3,.7],[46,3,.85],[95,6,.8]],pu:[[22,3,.6],[96,6,.9]],still:[[31,40],[70,77]]}),view:"Not my tempo. Then Caravan.",says:[{m:35,q:"I did not shift once while he practised."}]},
  {name:"Dev",B:body(FILMS.whiplash,6,{mv:[[23,3,.75],[45,3,.8],[96,6,.85]],pu:[[23,3,.5],[95,6,.8]],still:[[31,40],[70,77]]}),view:"The slap, and the last ten minutes.",says:[{m:46,q:"The crash. I actually flinched."}]},
  {name:"Tara",B:body(FILMS.whiplash,8,{mv:[[21,3,.65],[47,3,.9],[94,6,.75]],pu:[[22,3,.55],[97,5,.85]],still:[[31,40],[71,77]]}),view:"Held from the crash to the drums.",says:[{m:96,q:"My hands were sweating by Caravan."}]}]},
 {id:"lalaland",film:"lalaland",date:"Sun 16 Nov",place:"Coolidge Corner",people:[
  {name:"You",you:1,B:body(FILMS.lalaland,14,{mv:[[3,3,.6],[42,3,.5],[110,5,.85]],pu:[[115,5,.9]],still:[[55,64],[93,100]]}),view:"The epilogue, and nothing else.",says:[{m:113,q:"The epilogue gets me every single time."}]},
  {name:"Zoe",B:body(FILMS.lalaland,15,{mv:[[29,4,.8],[67,4,.7],[82,4,.75]],pu:[[82,3,.7],[30,3,.5]],still:[[110,127]]}),view:"The dinner fight. Quiet for the end.",says:[{m:113,q:"I went quiet. I did not want it to end like that."},{m:82,q:"That dinner is the real ending."}]}]},
 {id:"singstreet",film:"singstreet",date:"Wed 12 Nov",place:"Home",people:[
  {name:"You",you:1,B:body(FILMS.singstreet,21,{mv:[[43,4,.8],[78,4,.75]],pu:[[44,3,.6],[94,3,.8]],still:[[58,66]]}),view:"Drive It Like You Stole It.",says:[{m:79,q:"For a second it felt like our gig."}]},
  {name:"Rohan",B:body(FILMS.singstreet,22,{mv:[[44,4,.75],[79,4,.7]],pu:[[45,3,.55],[93,3,.7]],still:[[58,66]]}),view:"The video shoot, then the boat.",says:[{m:94,q:"The boat. I wanted to go with them."}]},
  {name:"Noor",B:body(FILMS.singstreet,23,{mv:[[11,3,.7],[60,4,.8]],pu:[[11,3,.6],[61,3,.6]],still:[[90,106]]}),view:"Raphina, and Brendan's talk.",says:[{m:60,q:"Brendan is the film, for me."}]},
  {name:"Ike",B:body(FILMS.singstreet,24,{mv:[[12,3,.65],[59,4,.75]],pu:[[12,3,.5],[60,3,.55]],still:[[90,106]]}),view:"Brendan, mostly.",says:[{m:12,q:"She walks in and I was sold."}]}]}
];
return{TP,LEN,pt,tan,thAt,reel,plain,band,body,at,T,FILMS,sceneAt,sceneIdx,wireUp,SPLICES,profile,corr,rng,bump}})();

/* ---------- the World (made up), shared by the House and the Room's Explore ---------- */
const SCW=(()=>{
const T=SC.T,NUM=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve"];
const SPL=SC.SPLICES.map(S=>({S,R:SC.wireUp(S)}));
/* the World: share of shared Watches whose body moved, minute by minute (made up) */
const WORLD={
 filmx:{n:1284,b:[[40.6,2.5,.7],[42.7,2,.75],[72.7,3,.62],[79.5,5,.82],[99,4,.6],[33,3,.3]],q:[[8,16,.05],[46,54,.08],[87,93,.1],[106,112,.14]]},
 whiplash:{n:2904,b:[[22,3,.72],[46,3,.85],[60,3,.52],[95,6,.9]],q:[[31,40,.06],[70,77,.07]]},
 lalaland:{n:12410,b:[[3,3,.55],[29,4,.5],[82,4,.62],[116,5,.72]],q:[[93,100,.05]]},
 singstreet:{n:143,locked:1}};
const FLOOR=200;
function share(id){const F=SC.FILMS[id],w=WORLD[id],r=SC.rng(id.length*977+13),L=[];for(let i=0;i<=F.min;i++)L.push(.08+r()*.09);(w.b||[]).forEach(b=>SC.bump(L,...b));(w.q||[]).forEach(([a,b,v])=>{for(let i=a;i<=b&&i<L.length;i++)L[i]=Math.min(L[i],v+r()*.03)});return L}
const youIn=id=>{if(id==="filmx")return SPL[0].R.P.find(p=>p.you).B;const s=SPL.find(x=>x.S.film===id);return s?s.R.P.find(p=>p.you).B:null};
function worldRead(id){const F=SC.FILMS[id],B=youIn(id),S=share(id),M=F.min;const y=m=>B.mv[m]+.6*Math.max(0,B.pu[m]);let ym=0;for(let m=0;m<M;m++)ym=Math.max(ym,y(m));
 const rows=F.scenes.map((c,k)=>{const a=c[0],b=k<F.scenes.length-1?F.scenes[k+1][0]:M;let yp=0,wp=0,mov=0;for(let m=a;m<b;m++){yp=Math.max(yp,y(m)/ym);wp=Math.max(wp,S[m]);if(B.mv[m]>.25)mov++}return{k,name:c[1],a,b,yp,wp,mov}}).filter(r=>r.k>0);
 const pick=(f,ok)=>{let best=null,bv=-9;rows.forEach(r=>{const v=f(r);if(ok(r)&&v>bv){bv=v;best=r}});return best};
 const withR=pick(r=>Math.min(r.yp,r.wp),r=>r.yp>=.45&&r.wp>=.45),levelR=pick(r=>r.wp-r.yp,r=>r.wp>=.45&&r.yp<.32),aloneR=pick(r=>r.yp-r.wp,r=>r.yp>=.5&&r.wp<.3);
 const out=[];
 if(withR)out.push({r:withR,s:"you and the World",kind:"with"});
 if(levelR)out.push({r:levelR,s:"the World, not you",kind:"level"});
 if(aloneR)out.push({r:aloneR,s:`you, and few others${aloneR.mov>=3?` · ${aloneR.mov} min`:""}`,kind:"alone"});
 /* always three scenes: when a kind has no clear scene, the next scenes that moved the most people fill in */
 if(out.length<3){const used=new Set(out.map(o=>o.r.k));rows.filter(r=>!used.has(r.k)).sort((p,q)=>q.wp-p.wp).slice(0,3-out.length).forEach(r=>out.push({r,s:r.yp>=.45?"you and the World":r.yp<.32?"the World, not you":"the World, and you a little",kind:"more"}))}
 out.sort((p,q)=>p.r.a-q.r.a);
 const sc=s=>s.replace(/^The /,"the ");
 const own=[levelR,aloneR].filter(Boolean).sort((p,q)=>p.a-q.a).map(r=>sc(r.name));
 const ow=own.join(" and "),vr=[`At ${ow}, you go your own way.`,`${ow.charAt(0).toUpperCase()+ow.slice(1)}: there you part ways with it.`,`Off on your own at ${ow}.`][[...String(id)].reduce((a,c)=>a+c.charCodeAt(0),0)%3];
 const head=[withR?`With the World at ${sc(withR.name)}.`:`Rarely with the World.`,own.length?vr:`You stay with it almost all the way.`];
 return{F,B,S,rows:out,head}}
return{WORLD,FLOOR,SPL,share,youIn,worldRead}})();
