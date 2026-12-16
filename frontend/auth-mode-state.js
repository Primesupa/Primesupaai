(function(root){"use strict";
const api={
 modeFromHash(hash){return hash==="#signup"?"signup":"login";},
 hashForMode(mode){return mode==="signup"?"#signup":"#login";},
 isModeHash(hash){return hash==="#login"||hash==="#signup";}
};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.PrimesupaAuthMode=api;
})(typeof window!=="undefined"?window:globalThis);
