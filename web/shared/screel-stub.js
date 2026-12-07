/* SCReel stub: a no-op with the CONTRACT section 3 shape. The Room thread's engine/reelview.js replaces it. */
(function(){
"use strict";
if(window.SCReel)return;
window.SCReel={
  stub:true,
  mount:function(o){
    return{
      activate:function(on){},
      setLights:function(on){},
      dispose:function(){}
    };
  }
};
})();
