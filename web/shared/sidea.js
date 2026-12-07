/* Side A (his ask): Side A is the Introspect face, the other side of the same tape. Seen from the back the Reel's
   shapes are mirrored (the Spoken reel sits on the left), the Spoken is lit, and every word still reads the right way
   round, set at the mirrored place of the line it belongs to. The engine draws the shapes; these two hooks dim the
   Unspoken for Side A and draw the words on the back picture. */
(function(){
  var DIM=[[".ru,.uqs",.28],[".exR,.exP,.rx,.tpR,.tpL,.spl",.3],[".rm-L",.28]];
  function fac(e){var f=1;if(!e.matches)return f;for(var i=0;i<DIM.length;i++)if(e.matches(DIM[i][0]))f*=DIM[i][1];return f}
  function own(e){var o=1,a=e.getAttribute&&e.getAttribute("opacity");if(a!=null&&a!=="")o*=parseFloat(a);if(e.style&&e.style.opacity!=="")o*=parseFloat(e.style.opacity);return isNaN(o)?1:o}
  /* the clone that becomes the picture: the Spoken lit, the Unspoken dimmed, as on the Introspect face */
  var PROPS=["fill","stroke","stroke-width","stroke-opacity","fill-opacity","stroke-dasharray","stroke-dashoffset","stroke-linecap","stroke-linejoin","display"];/* visibility is not copied: the Reel may sit in a hidden chapter when the page opens on I */
  window.__scBackSvg=function(clone,live){
    /* the page's own stylesheets do not reach a picture: carry each shape's ink across from the live Reel */
    var L=live?Array.prototype.filter.call(live.querySelectorAll("*"),function(e){return !(e.closest&&e.closest("text"))}):[],C=clone.querySelectorAll("*");
    var same=L.length===C.length;
    C.forEach(function(e,i){var o=own(e)*fac(e);
      if(same){var l=L[i];if(l.tagName===e.tagName){var cs=getComputedStyle(l),st="";
        PROPS.forEach(function(k){var v=cs.getPropertyValue(k);if(v&&v!=="normal")st+=k+":"+v+";"});
        if(st)e.setAttribute("style",(e.getAttribute("style")||"").replace(/(^|;)\s*opacity\s*:[^;]*/g,"$1")+";"+st)}}
      e.setAttribute("opacity",String(o))})};
  function mat(t,svg){var m=new DOMMatrix(),e=t;
    while(e&&e!==svg){if(e.transform&&e.transform.baseVal){var c=e.transform.baseVal.consolidate();if(c){var q=c.matrix;m=new DOMMatrix([q.a,q.b,q.c,q.d,q.e,q.f]).multiply(m)}}e=e.parentNode}
    return m}
  function shown(t,svg){var o=1,e=t;while(e&&e!==svg){var cs=getComputedStyle(e);if(cs.display==="none")return 0;o*=own(e)*fac(e);e=e.parentNode}return o}
  function font(cs,s){return (cs.fontStyle==="italic"?"italic ":"")+cs.fontWeight+" "+(parseFloat(cs.fontSize)*s).toFixed(2)+"px "+cs.fontFamily}
  function base(cs){var d=cs.dominantBaseline||"";return /central|middle/.test(d)?"middle":/hanging|text-before/.test(d)?"hanging":"alphabetic"}
  function ink(cs){var f=cs.fill;return /^rgb|^#/.test(f)?f:cs.color}
  window.__scBackText=function(ctx,svg,kx,ky,W,H){
    if(!svg)return;var n=0;
    ctx.save();ctx.setTransform(-kx,0,0,ky,W*kx,0);/* draw as the viewer of Side A sees it, then mirror into the picture */
    svg.querySelectorAll("text").forEach(function(t){
      var op=shown(t,svg),cs=getComputedStyle(t);op*=parseFloat(cs.fillOpacity||"1");if(!(op>.01))return;
      var str=(t.textContent||"").replace(/\s+/g," ").trim();if(!str)return;
      var M=mat(t,svg),s=Math.sqrt(Math.abs(M.a*M.d-M.b*M.c))||1,ls=(parseFloat(cs.letterSpacing)||0)*s;
      ctx.globalAlpha=Math.min(1,op);ctx.fillStyle=ink(cs);ctx.font=font(cs,s);try{ctx.letterSpacing="0px"}catch(e){}
      var tp=t.querySelector("textPath");
      if(!tp){/* a plain word: the same centre, mirrored; the line it sits on turns the other way */
        var b;try{b=t.getBBox()}catch(e){return}if(!b.width)return;
        var p=new DOMPoint(b.x+b.width/2,b.y+b.height/2).matrixTransform(M),ang=Math.atan2(M.b,M.a);
        ctx.save();ctx.translate(W-p.x,p.y);ctx.rotate(-ang);ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(str,0,0);ctx.restore();n++;return}
      var href=tp.getAttribute("href")||tp.getAttribute("xlink:href"),pe=href&&svg.querySelector(href);if(!pe||!pe.getTotalLength)return;
      var PL=pe.getTotalLength();if(!(PL>0))return;
      /* the referenced path's own transform applies in the text's space */
      var PM=M,pt=pe.transform&&pe.transform.baseVal&&pe.transform.baseVal.consolidate();if(pt){var q=pt.matrix;PM=M.multiply(new DOMMatrix([q.a,q.b,q.c,q.d,q.e,q.f]))}
      var N=Math.max(24,Math.ceil(PL/2)),Q=[];
      for(var i=0;i<=N;i++){var a=pe.getPointAtLength(PL*i/N),w=new DOMPoint(a.x,a.y).matrixTransform(PM);Q.push([W-w.x,w.y])}
      Q.reverse();/* mirrored, and run the other way so the words read left to right again */
      var cum=[0];for(i=1;i<Q.length;i++)cum.push(cum[i-1]+Math.hypot(Q[i][0]-Q[i-1][0],Q[i][1]-Q[i-1][1]));var L=cum[cum.length-1];
      var so=tp.startOffset&&tp.startOffset.baseVal,sw=0;if(so){sw=so.unitType===2?so.valueInSpecifiedUnits/100*L:so.value*s}
      var anc=getComputedStyle(tp).textAnchor||cs.textAnchor,chars=Array.from(str),adv=chars.map(function(ch){return ctx.measureText(ch).width+ls}),tw=adv.reduce(function(x,y){return x+y},0)-ls;
      var a0=anc==="middle"?sw-tw/2:anc==="end"?sw-tw:sw,st=L-(a0+tw);
      var at=function(d){if(d<=0)d=0;if(d>=L)d=L;var j=1;while(j<cum.length-1&&cum[j]<d)j++;var u=(d-cum[j-1])/((cum[j]-cum[j-1])||1);
        return [Q[j-1][0]+(Q[j][0]-Q[j-1][0])*u,Q[j-1][1]+(Q[j][1]-Q[j-1][1])*u,Math.atan2(Q[j][1]-Q[j-1][1],Q[j][0]-Q[j-1][0])]};
      var dy=0,dya=t.getAttribute("dy")||tp.getAttribute("dy");if(dya)dy=(parseFloat(dya)||0)*s;
      ctx.textAlign="center";ctx.textBaseline=base(cs);
      var pos=st;for(i=0;i<chars.length;i++){var m=pos+(adv[i]-ls)/2;if(m>=0&&m<=L){var g=at(m);ctx.save();ctx.translate(g[0],g[1]);ctx.rotate(g[2]);ctx.fillText(chars[i],0,dy);ctx.restore()}pos+=adv[i]}
      n++});
    ctx.restore();return n};
})();
