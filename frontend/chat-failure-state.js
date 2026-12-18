(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.PrimesupaChatFailureState=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  function create(payload){
    const stable={
      message:String(payload.message||""),
      userMessageId:String(payload.userMessageId||""),
      mode:String(payload.mode||"general"),
      history:Array.isArray(payload.history)?payload.history.slice():[],
      attachments:Array.isArray(payload.attachments)?payload.attachments.slice():[],
      chatId:payload.chatId||null
    };
    let retrying=false;
    return {
      errorText:"Primesupa couldn't answer this time.",
      beginRetry(){
        if(retrying)return null;
        retrying=true;
        return {...stable,history:stable.history.slice(),attachments:stable.attachments.slice(),reuseExistingUserMessage:true};
      },
      retryFinished(){retrying=false;}
    };
  }
  async function failThenRender(failOrb,renderErrorCard){
    try{await failOrb();}catch(_){}
    renderErrorCard();
  }
  return {create,failThenRender};
});
