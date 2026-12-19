(function(root){"use strict";
const api={
 modeFromHash(hash){return hash==="#signup"?"signup":"login";},
 hashForMode(mode){return mode==="signup"?"#signup":"#login";},
 isModeHash(hash){return hash==="#login"||hash==="#signup";},
 shouldCloseForOutsideTarget(isOpen,isInsideDrawer,isToggle){return Boolean(isOpen&&!isInsideDrawer&&!isToggle);},
 shouldCloseForEscape(key,isOpen){return Boolean(isOpen&&key==="Escape");},
 shouldCloseForSwipe(startX,startY,endX,endY){const dx=Number(startX)-Number(endX),dy=Number(startY)-Number(endY);return dx>60&&Math.abs(dx)>Math.abs(dy);}
};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.PrimesupaAuthMode=api;
if(root)root.PrimesupaMobileDrawer=api;
})(typeof window!=="undefined"?window:globalThis);
