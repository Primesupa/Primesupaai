(() => {
  "use strict";
  const data = window.PRIMESUPA_HELP_CONTENT || {collections:[],articles:[],releaseNotes:[]};
  const main = document.querySelector("#helpPageContent");
  const results = document.querySelector("#helpSearchResults");
  const search = document.querySelector("#helpSearchInput");
  const titleMeta = document.querySelector('meta[name="description"]');
  const bySlug = new Map(data.articles.map(article => [article.slug, article]));
  const collections = new Map(data.collections.map(collection => [collection.slug, collection]));
  const el = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined && value !== null) node.textContent = String(value);
    return node;
  };
  const link = (href, label, className) => {
    const node = el("a", className, label); node.href = href; return node;
  };
  const articleUrl = article => "/help/article/" + encodeURIComponent(article.slug);
  const collectionUrl = collection => "/help/" + encodeURIComponent(collection.slug);
  const textFor = article => [article.title, article.summary, collections.get(article.collection)?.title || "", ...(article.blocks || []).flatMap(block => [block.text || "", block.code || "", ...(block.items || []).map(item => typeof item === "string" ? item : item.label || "")])].join(" ").toLowerCase();
  const readingMinutes = article => Math.max(2, Math.ceil(textFor(article).split(/\s+/).length / 180));
  const setTitle = (title, description) => {
    document.title = title + " — Primesupa Help Center";
    if (titleMeta) titleMeta.content = description || "Find practical guides and answers for using Primesupa.";
  };
  const breadcrumbs = entries => {
    const nav = el("nav","help-breadcrumbs"); nav.setAttribute("aria-label","Breadcrumb");
    entries.forEach((entry,index) => { if(index) nav.append(el("span","","/")); nav.append(entry.href ? link(entry.href,entry.label) : el("span","",entry.label)); });
    return nav;
  };
  const renderCollections = () => {
    setTitle("Help Center","Find answers and practical guides for using Primesupa.");
    main.replaceChildren();
    const heading=el("div","help-section-heading");const copy=el("div");
    copy.append(el("h2","","Browse by topic"),el("p","","Explore guides by feature or account task."));heading.append(copy);main.append(heading);
    const grid=el("div","help-collection-grid");
    data.collections.forEach(collection=>{
      const count=data.articles.filter(article=>article.collection===collection.slug).length;
      const card=link(collectionUrl(collection),"","help-collection-card");
      card.append(el("span","help-collection-icon",collection.icon));
      const body=el("span","help-collection-copy");body.append(el("strong","",collection.title),el("p","",collection.description),el("small","",count+" articles"));
      card.append(body);grid.append(card);
    });
    main.append(grid);
  };
  const articleCard = article => {
    const card=link(articleUrl(article),"","help-article-link");
    const top=el("div","help-article-link-top");
    top.append(el("span","help-article-link-label","GUIDE"),el("span","help-article-link-time",readingMinutes(article)+" min read"));
    card.append(top,el("strong","",article.title),el("span","help-article-link-summary",article.summary));
    const footer=el("span","help-article-link-footer","Read guide");
    footer.append(el("span","","↗"));card.append(footer);return card;
  };
  const renderCollection = slug => {
    const collection=collections.get(slug); if(!collection){renderNotFound();return;}
    setTitle(collection.title,collection.description);main.replaceChildren();
    const articles=data.articles.filter(article=>article.collection===slug);
    main.append(breadcrumbs([{label:"Help Center",href:"/help"},{label:collection.title}]));
    const intro=el("div","help-collection-intro");
    intro.append(el("span","help-collection-kicker","HELP COLLECTION · "+articles.length+" GUIDES"));
    intro.append(el("h1","help-page-title",collection.title),el("p","help-page-summary",collection.description));
    intro.append(el("p","help-collection-hint","Choose a guide below to see the complete walkthrough, examples and practical tips."));
    main.append(intro);
    const list=el("div","help-article-list");articles.forEach(article=>list.append(articleCard(article)));main.append(list);
  };
  const renderBlock = (block,index,toc) => {
    if(block.type==="heading"){
      const id="section-"+index;const heading=el("h2","",block.text);heading.id=id;toc.push({id,label:block.text});return heading;
    }
    if(block.type==="paragraph")return el("p","",block.text);
    if(block.type==="code"){
      const pre=el("pre","help-code-block"),code=el("code","",block.code||block.text||"");
      if(block.language)code.classList.add("language-"+String(block.language).replace(/[^a-z0-9_-]/gi,""));
      pre.append(code);return pre;
    }
    if(block.type==="note")return el("aside","help-article-note",block.text);
    if(block.type==="list"||block.type==="steps"){
      const list=el(block.type==="steps"?"ol":"ul");
      (block.items||[]).forEach(item=>list.append(el("li","",item)));return list;
    }
    if(block.type==="links"){
      const group=el("div","help-article-links");
      (block.items||[]).forEach(item=>group.append(link(item.href,item.label)));return group;
    }
    return null;
  };
  const renderArticle = slug => {
    const article=bySlug.get(slug);if(!article){renderNotFound();return;}
    const collection=collections.get(article.collection);setTitle(article.title,article.summary);main.replaceChildren();
    main.append(breadcrumbs([{label:"Help Center",href:"/help"},{label:collection?.title||"Help",href:collection?collectionUrl(collection):"/help"},{label:article.title}]));
    main.append(el("h1","help-page-title",article.title),el("p","help-page-summary",article.summary),el("p","help-updated","Updated "+article.updated));
    const layout=el("div","help-article-layout"),body=el("article","help-article-body"),toc=[];
    (article.blocks||[]).forEach((block,index)=>{const node=renderBlock(block,index,toc);if(node)body.append(node);});
    if(!toc.length){const heading=el("h2","","Overview");heading.id="section-overview";body.prepend(heading);toc.push({id:heading.id,label:"Overview"});}
    const nav=el("nav","help-toc");nav.setAttribute("aria-label","On this page");nav.append(el("strong","","On this page"));
    toc.forEach(item=>{const a=link("#"+item.id,item.label);nav.append(a);});
    const mobile=el("details","help-mobile-toc");mobile.append(el("summary","","On this page"));
    const mobileLinks=el("div","help-toc-links");toc.forEach(item=>mobileLinks.append(link("#"+item.id,item.label)));mobile.append(mobileLinks);
    const sidebar=el("aside");sidebar.append(nav);
    layout.append(body,sidebar);main.append(mobile,layout);
    const index=data.articles.findIndex(item=>item.slug===slug),previous=data.articles[index-1],next=data.articles[index+1];
    const pager=el("nav","help-article-nav");pager.setAttribute("aria-label","Article navigation");
    if(previous){const a=link(articleUrl(previous),"");a.append(el("small","","Previous"),el("strong","",previous.title));pager.append(a);}else pager.append(el("span"));
    if(next){const a=link(articleUrl(next),"");a.append(el("small","","Next"),el("strong","",next.title));pager.append(a);}
    body.append(pager);
    const helpful=el("section","help-helpful");helpful.append(el("strong","","Was this helpful?"));
    const yes=el("button","","Yes"),no=el("button","","No"),thanks=el("p","help-thanks","");thanks.hidden=true;
    const respond=()=>{yes.disabled=true;no.disabled=true;thanks.hidden=false;thanks.textContent="Thanks for your feedback. Your response is not tracked or stored.";};
    yes.addEventListener("click",respond);no.addEventListener("click",respond);helpful.append(yes,no,thanks);body.append(helpful);
  };
  const renderReleaseNotes = () => {
    setTitle("Release notes","Explore Primesupa product updates, improvements and new capabilities.");
    main.replaceChildren();
    main.append(breadcrumbs([{label:"Help Center",href:"/help"},{label:"Release notes"}]));
    const intro=el("div","help-release-intro");
    intro.append(el("span","help-collection-kicker","PRODUCT UPDATES"));
    intro.append(el("h1","help-page-title","Release notes"),el("p","help-page-summary","A clear history of what is new, what has improved and how each change helps you get more from Primesupa."));
    main.append(intro);
    if(!data.releaseNotes?.length){main.append(el("div","help-empty","Release notes will appear here."));return;}
    const list=el("div","help-release-list");
    [...data.releaseNotes].sort((a,b)=>String(b.date).localeCompare(String(a.date))).forEach((entry,index)=>{
      const item=el("article","help-release-item");
      const date=new Date(String(entry.date)+"T12:00:00");
      const dateLabel=Number.isNaN(date.getTime())?entry.date:new Intl.DateTimeFormat(undefined,{day:"numeric",month:"long",year:"numeric"}).format(date);
      const header=el("div","help-release-card-header");
      const meta=el("div","help-release-meta");
      meta.append(el("span","help-release-date",dateLabel),el("span","help-release-category",entry.category||"Product update"));
      header.append(meta);
      if(index===0)header.append(el("span","help-release-latest","LATEST UPDATE"));
      item.append(header,el("h2","",entry.title),el("p","help-release-summary",entry.summary||entry.items?.[0]||"A Primesupa product update."));
      const bullets=el("ul","help-release-points");
      (entry.items||[]).forEach(value=>bullets.append(el("li","",value)));
      item.append(bullets);
      if(entry.helpLink)item.append(link(entry.helpLink,"Explore the guide ↗","help-release-guide"));
      list.append(item);
    });
    main.append(list);
  };
  const renderContact = () => {
    setTitle("Contact support","Send a message to the Primesupa support team.");
    main.replaceChildren();main.append(breadcrumbs([{label:"Help Center",href:"/help"},{label:"Contact support"}]),el("h1","help-page-title","Contact support"),el("p","help-page-summary","Tell us what happened. Include enough detail for us to understand and investigate the issue."));
    const card=el("section","help-contact-intro");card.append(el("p","","You do not need to sign in to contact support. Signed-in account details are filled in automatically."));
    const form=el("form","help-contact-form");
    const addField=(labelText,control)=>{const wrap=el("div","help-form-field");const label=el("label","",labelText);label.htmlFor=control.id;wrap.append(label,control);control.required=true;form.append(wrap);return control;};
    const name=el("input","");name.id="supportName";name.name="name";name.type="text";name.maxLength=100;name.autocomplete="name";addField("Name",name);
    const email=el("input","");email.id="supportEmail";email.name="email";email.type="email";email.maxLength=254;email.autocomplete="email";addField("Email",email);
    const category=el("select","");category.id="supportCategory";category.name="category";
    const placeholder=el("option","","Choose a category");placeholder.value="";placeholder.disabled=true;placeholder.selected=true;category.append(placeholder);
    ["Account and sign-in","Chat and conversations","Image Studio","PDFs and files","UML Studio","Memory and personalization","Usage and limits","Privacy or data request","Bug report","Feature request","Other"].forEach(value=>{const option=el("option","",value);option.value=value;category.append(option);});
    addField("Category",category);
    const subject=el("input","");subject.id="supportSubject";subject.name="subject";subject.type="text";subject.minLength=3;subject.maxLength=160;addField("Subject",subject);
    const message=el("textarea","");message.id="supportMessage";message.name="message";message.rows=8;message.minLength=20;message.maxLength=4000;addField("Message",message);
    const count=el("p","help-character-count","0 / 4000");count.setAttribute("aria-live","polite");message.addEventListener("input",()=>{count.textContent=message.value.length+" / 4000";});form.append(count);
    const technicalWrap=el("label","help-technical-option");const technical=el("input","");technical.type="checkbox";technical.name="includeTechnicalDetails";technicalWrap.append(technical,el("span","","Include technical details (browser and app version) to help us fix this"));form.append(technicalWrap);
    const honeypot=el("input","help-honeypot");honeypot.type="text";honeypot.name="website";honeypot.autocomplete="off";honeypot.tabIndex=-1;honeypot.setAttribute("aria-hidden","true");form.append(honeypot);
    const captchaBox=el("div","help-captcha");captchaBox.hidden=true;form.append(captchaBox);
    const status=el("p","help-form-status","");status.setAttribute("role","status");status.setAttribute("aria-live","polite");form.append(status);
    const submit=el("button","help-submit","Send message");submit.type="submit";submit.disabled=true;form.append(submit);
    card.append(form);main.append(card);
    let config=null,signedIn=false,captchaToken="",widgetId=null;
    const loadTurnstile=async()=>{
      if(!config?.captchaEnabled||!config?.turnstileSiteKey){status.textContent="The security check is not configured. Please try again later.";submit.disabled=true;return;}
      captchaBox.hidden=false;
      try{
        if(!window.turnstile){
          await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";script.async=true;script.defer=true;script.onload=resolve;script.onerror=()=>reject(new Error("Security check could not load."));document.head.append(script);});
        }
        widgetId=window.turnstile.render(captchaBox,{sitekey:config.turnstileSiteKey,callback:token=>{captchaToken=token;status.textContent="";submit.disabled=false;},"expired-callback":()=>{captchaToken="";submit.disabled=true;status.textContent="Please complete the security check again.";},"error-callback":()=>{captchaToken="";status.textContent="The security check could not be completed. Refresh and try again.";submit.disabled=true;}});
      }catch(error){status.textContent=error.message||"The security check could not load.";submit.disabled=true;}
    };
    (async()=>{
      try{
        const configResponse=await fetch("/api/auth/config",{credentials:"same-origin",cache:"no-store"});
        config=await configResponse.json().catch(()=>({}));
        if(!configResponse.ok||!config.ready||!config.csrfToken)throw new Error("The support form is temporarily unavailable. Please try again later.");
        const meResponse=await fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"});
        const me=await meResponse.json().catch(()=>({}));
        signedIn=Boolean(me.authenticated&&me.user);
        if(signedIn){name.value=me.user.displayName||"";email.value=me.user.email||"";email.readOnly=true;email.setAttribute("aria-readonly","true");submit.disabled=false;}
        else await loadTurnstile();
      }catch(error){status.textContent=error.message||"The support form is temporarily unavailable.";submit.disabled=true;}
    })();
    form.addEventListener("submit",async event=>{
      event.preventDefault();status.textContent="";
      if(!form.reportValidity())return;
      if(!signedIn&&!captchaToken){status.textContent="Complete the security check before sending your request.";return;}
      submit.disabled=true;submit.textContent="Sending…";
      const payload={name:name.value,email:email.value,category:category.value,subject:subject.value,message:message.value,
        includeTechnicalDetails:technical.checked,website:honeypot.value,captchaToken};
      try{
        const response=await fetch("/api/support",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRF-Token":config.csrfToken},body:JSON.stringify(payload)});
        const result=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(result.message||result.error||"Your message could not be sent. Please try again.");
        card.replaceChildren(el("p","help-eyebrow","PRIMESUPA SUPPORT"),el("h2","","Your message has been received"),el("p","","Ticket ID: "+result.ticketId),el("p","",result.message||"We'll reply to your email."),link("/help","Back to Help Center"));
      }catch(error){status.textContent=error.message||"Your message could not be sent. Please try again.";submit.disabled=!signedIn;submit.textContent="Send message";if(!signedIn&&widgetId!==null&&window.turnstile){try{window.turnstile.reset(widgetId);captchaToken="";submit.disabled=true;}catch(_){}}}
    });
  };
  const renderNotFound = () => {setTitle("Page not found","The requested Help Center page could not be found.");main.replaceChildren();main.append(el("h1","help-page-title","We couldn't find that page."),el("p","help-page-summary","Try browsing the Help Center or searching for an answer."),link("/help","Return to Help Center"));};
  const performSearch = query => {
    const value=query.trim().toLowerCase();results.replaceChildren();if(!value){results.hidden=true;return;}
    const matches=data.articles.filter(article=>textFor(article).includes(value)).slice(0,12);
    results.hidden=false;
    const heading=el("h2","",matches.length?"Search results":"No results found");results.append(heading);
    if(matches.length){const list=el("div","help-article-list");matches.forEach(article=>list.append(articleCard(article)));results.append(list);}
    else{const empty=el("div","help-empty");empty.append(el("strong","","Try another search"),el("p","","We couldn't find an article matching that phrase."),link("/help/contact","Contact support"));results.append(empty);}
  };
  let debounce=null;
  search?.addEventListener("input",()=>{clearTimeout(debounce);debounce=setTimeout(()=>performSearch(search.value),180);});
  search?.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();performSearch(search.value);}});
  document.querySelector("#helpYear").textContent=String(new Date().getFullYear());
  const themeButton=document.querySelector("#helpThemeToggle");
  themeButton?.addEventListener("click",()=>{const next=document.documentElement.dataset.theme==="dark"?"light":"dark";document.documentElement.dataset.theme=next;try{localStorage.setItem("primesupa-theme",next);}catch(_){};const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=next==="dark"?"#000000":"#fafaf8";});
  window.addEventListener("storage",event=>{if(event.key==="primesupa-theme"&&(event.newValue==="dark"||event.newValue==="light"))document.documentElement.dataset.theme=event.newValue;});
  const path=decodeURIComponent(location.pathname).replace(/\/+$/,"")||"/help";
  if(path==="/help"||path==="/help.html")renderCollections();
  else if(path==="/help/release-notes")renderReleaseNotes();
  else if(path==="/help/contact")renderContact();
  else if(path.startsWith("/help/article/"))renderArticle(path.slice("/help/article/".length));
  else if(path.startsWith("/help/"))renderCollection(path.slice("/help/".length));
  else renderNotFound();
})();
