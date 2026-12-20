(function(root,factory){
  const api=factory(root);
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.PrimesupaDesktopSignIn=api;
  if(root&&root.document&&typeof root.document.addEventListener==="function"){
    const start=()=>api.init(root);
    if(root.document.readyState==="loading")root.document.addEventListener("DOMContentLoaded",start);
    else start();
  }
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const STORAGE_KEY="primesupa_desktop_handoff";
  const MAX_AGE_MS=15*60*1000;
  const CHALLENGE=/^[A-Za-z0-9_-]{43}$/;
  const STATE=/^[A-Za-z0-9_-]{22}$/;
  const CODE=/^[A-Za-z0-9_-]{43}$/;
  const PROVIDERS=["google","github","discord","email"];

  // The desktop shell advertises browser sign-in support in its user agent.
  function isDesktopApp(userAgent){return /PrimesupaBrowserSignIn\/1/.test(String(userAgent||""));}

  // Parses ?desktop_signin=1&challenge=...&state=... from the page the desktop app opened in the browser.
  function parseHandoff(search){
    let params;
    try{params=new URLSearchParams(String(search||""));}catch{return null;}
    if(params.get("desktop_signin")!=="1")return null;
    const challenge=params.get("challenge")||"",state=params.get("state")||"";
    const provider=(params.get("provider")||"").toLowerCase();
    if(!CHALLENGE.test(challenge)||!STATE.test(state))return null;
    return {challenge,state,provider:PROVIDERS.includes(provider)?provider:""};
  }

  function buildLink(code,state){
    if(!CODE.test(String(code||""))||!STATE.test(String(state||"")))return "";
    return "primesupa://signin?code="+code+"&state="+state;
  }

  function savePending(storage,handoff,now){
    try{storage.setItem(STORAGE_KEY,JSON.stringify({challenge:handoff.challenge,state:handoff.state,at:now}));}catch{}
  }

  function clearPending(storage){try{storage.removeItem(STORAGE_KEY);}catch{}}

  function readPending(storage,now){
    try{
      const raw=JSON.parse(storage.getItem(STORAGE_KEY)||"null");
      if(!raw||!CHALLENGE.test(raw.challenge||"")||!STATE.test(raw.state||"")||!(now-Number(raw.at)<MAX_AGE_MS)||now<Number(raw.at))return null;
      return {challenge:raw.challenge,state:raw.state};
    }catch{return null;}
  }

  function readCsrf(doc){
    const part=String(doc.cookie||"").split("; ").find(item=>item.startsWith("primesupa_csrf="));
    return part?part.split("=").slice(1).join("="):"";
  }

  function el(doc,tag,className,text){
    const node=doc.createElement(tag);
    if(className)node.className=className;
    if(text!==undefined)node.textContent=text;
    return node;
  }

  // Desktop app: the same layout as the browser sign-in; every choice continues in the default browser.
  function mountDesktopPanel(win){
    const doc=win.document;
    doc.documentElement.classList.add("is-desktop-app");
    const card=doc.getElementById("authCard");
    if(!card||doc.getElementById("desktopSignIn"))return;
    const heading=doc.getElementById("authHeading"),intro=doc.getElementById("authIntro");
    const copy=()=>{
      if(heading&&heading.textContent!=="Login to Primesupa")heading.textContent="Login to Primesupa";
      const text="Continue with a provider, or use your email in your browser.";
      if(intro&&intro.textContent!==text)intro.textContent=text;
    };
    copy();
    if(win.MutationObserver)[heading,intro].forEach(node=>{if(node)new win.MutationObserver(copy).observe(node,{childList:true,characterData:true,subtree:true});});

    const panel=el(doc,"div","desktop-signin");
    panel.id="desktopSignIn";
    panel.setAttribute("role","group");
    panel.setAttribute("aria-label","Sign in options");
    const status=el(doc,"p","desktop-signin-status","");
    status.id="desktopSignInStatus";
    status.setAttribute("role","status");
    status.setAttribute("aria-live","polite");
    const launch=provider=>{
      status.textContent="Opening your browser… finish signing in there and you'll return here automatically.";
      win.location.href="primesupa://start-signin?provider="+provider;
    };

    const actions=el(doc,"div","auth-actions");
    const email=el(doc,"button","auth-submit","Continue with email");
    email.id="desktopSignInButton";
    email.type="button";
    email.addEventListener("click",()=>launch("email"));
    actions.appendChild(email);

    const divider=el(doc,"div","auth-divider");
    divider.appendChild(el(doc,"span","","or"));

    const googleWrap=el(doc,"div","google-signin");
    const google=el(doc,"button","google-custom-button");
    google.type="button";
    google.setAttribute("aria-label","Continue with Google");
    const googleIcon=doc.querySelector("#googleSignIn svg");
    if(googleIcon)google.appendChild(googleIcon.cloneNode(true));
    google.appendChild(el(doc,"span","","Continue with Google"));
    google.addEventListener("click",()=>launch("google"));
    googleWrap.appendChild(google);

    const others=el(doc,"div","oauth-providers");
    const buttons={google:google};
    ["github","discord"].forEach(provider=>{
      const button=el(doc,"button","oauth-provider-button");
      button.type="button";
      button.setAttribute("aria-label","Continue with "+(provider==="github"?"GitHub":"Discord"));
      const icon=doc.querySelector('[data-oauth-provider="'+provider+'"] svg');
      if(icon)button.appendChild(icon.cloneNode(true));
      button.appendChild(el(doc,"span","",provider==="github"?"GitHub":"Discord"));
      button.addEventListener("click",()=>launch(provider));
      buttons[provider]=button;
      others.appendChild(button);
    });

    panel.append(actions,divider,googleWrap,others,status);
    const anchor=card.querySelector(".auth-card-heading");
    card.insertBefore(panel,anchor?anchor.nextSibling:card.firstChild);

    // "Create an account" has no form to show here, so it continues in the browser too.
    doc.addEventListener("click",event=>{
      const target=event.target&&event.target.closest?event.target.closest("#authSwitch"):null;
      if(!target)return;
      event.preventDefault();event.stopImmediatePropagation();launch("email");
    },true);

    // Hide providers this server has not configured; show everything if the check fails.
    win.fetch("/api/auth/config",{credentials:"same-origin"}).then(r=>r.ok?r.json():null).then(config=>{
      if(!config)return;
      if(config.googleEnabled===false)googleWrap.hidden=true;
      if(config.githubEnabled===false)buttons.github.hidden=true;
      if(config.discordEnabled===false)buttons.discord.hidden=true;
      if(config.githubEnabled===false&&config.discordEnabled===false)others.hidden=true;
      if(config.googleEnabled===false&&config.githubEnabled===false&&config.discordEnabled===false)divider.hidden=true;
    }).catch(()=>{});
  }

  // Browser: once signed in, ask before handing the account to the desktop app.
  function showConfirmDialog(win,user,pending){
    const doc=win.document;
    if(doc.getElementById("desktopHandoff"))return;
    const overlay=el(doc,"div","dsi-overlay");
    overlay.id="desktopHandoff";
    const card=el(doc,"section","dsi-card");
    card.setAttribute("role","dialog");
    card.setAttribute("aria-modal","true");
    card.setAttribute("aria-labelledby","dsiTitle");
    const title=el(doc,"h2","dsi-title","Open Primesupa desktop?");
    title.id="dsiTitle";
    const email=String(user&&user.email||"your account");
    const body=el(doc,"p","dsi-body","You are signed in as "+email+". Continue to sign in to the Primesupa desktop app with this account.");
    const note=el(doc,"p","dsi-note","Only continue if you just chose Continue in browser inside the Primesupa app on your computer.");
    const status=el(doc,"p","dsi-status","");
    status.setAttribute("role","status");
    status.setAttribute("aria-live","polite");
    const actions=el(doc,"div","dsi-actions");
    const cancel=el(doc,"button","dsi-secondary","Cancel");
    cancel.type="button";
    const go=el(doc,"button","dsi-primary","Continue to desktop app");
    go.type="button";
    actions.append(cancel,go);
    card.append(title,body,note,status,actions);
    overlay.appendChild(card);
    doc.body.appendChild(overlay);
    go.focus();

    const close=()=>{clearPending(win.sessionStorage);overlay.remove();};
    cancel.addEventListener("click",close);
    overlay.addEventListener("keydown",event=>{if(event.key==="Escape")close();});
    go.addEventListener("click",async()=>{
      go.disabled=true;cancel.disabled=true;
      status.textContent="Opening Primesupa desktop…";
      try{
        let csrf=readCsrf(doc);
        if(!csrf){await win.fetch("/api/auth/config",{credentials:"same-origin"});csrf=readCsrf(doc);}
        const response=await win.fetch("/api/auth/desktop/authorize",{
          method:"POST",credentials:"same-origin",
          headers:{"Content-Type":"application/json","X-CSRF-Token":csrf},
          body:JSON.stringify({challenge:pending.challenge})
        });
        const data=await response.json().catch(()=>({}));
        const link=response.ok?buildLink(data.code,pending.state):"";
        if(!link)throw new Error(data.error||"Desktop sign-in could not be started.");
        clearPending(win.sessionStorage);
        title.textContent="Return to Primesupa";
        body.textContent="Your computer should now open Primesupa and sign you in. You can close this tab.";
        note.remove();status.textContent="";actions.remove();
        win.location.href=link;
      }catch(error){
        status.textContent=String(error&&error.message||"Desktop sign-in could not be started. Try again from the app.");
        go.disabled=false;cancel.disabled=false;
      }
    });
  }

  function waitForSignIn(win,pending){
    const started=Date.now();
    const poll=async()=>{
      if(Date.now()-started>MAX_AGE_MS){clearPending(win.sessionStorage);return;}
      if(win.document.hidden){win.setTimeout(poll,3000);return;}
      try{
        const response=await win.fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"});
        const data=response.ok?await response.json().catch(()=>null):null;
        if(data&&data.user){showConfirmDialog(win,data.user,pending);return;}
      }catch{}
      win.setTimeout(poll,2500);
    };
    poll();
  }

  function init(win){
    if(!win||!win.document||!win.location)return;
    if(/PrimesupaFrameless\/1/.test(String(win.navigator&&win.navigator.userAgent||"")))win.document.documentElement.classList.add("is-frameless-desktop");
    if(isDesktopApp(win.navigator&&win.navigator.userAgent)){mountDesktopPanel(win);return;}
    const handoff=parseHandoff(win.location.search);
    if(handoff){
      savePending(win.sessionStorage,handoff,Date.now());
      try{
        const url=new URL(win.location.href);
        ["desktop_signin","challenge","state","provider"].forEach(name=>url.searchParams.delete(name));
        win.history.replaceState(null,"",url.pathname+url.search+url.hash);
      }catch{}
    }
    const pending=readPending(win.sessionStorage,Date.now());
    if(pending)waitForSignIn(win,pending);
    if(handoff&&(handoff.provider==="github"||handoff.provider==="discord"))jumpToProvider(win,handoff.provider);
  }

  // GitHub and Discord have a redirect flow, so the browser can go straight to the provider.
  async function jumpToProvider(win,provider){
    try{
      const me=await win.fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"});
      const data=me.ok?await me.json().catch(()=>null):null;
      if(data&&data.user)return;
      const configResponse=await win.fetch("/api/auth/config",{credentials:"same-origin"});
      const config=configResponse.ok?await configResponse.json().catch(()=>null):null;
      if(config&&config[provider+"Enabled"]===true)win.location.href="/api/auth/"+provider+"/start";
    }catch{}
  }

  return {STORAGE_KEY,isDesktopApp,parseHandoff,buildLink,savePending,readPending,clearPending,readCsrf,init};
});
