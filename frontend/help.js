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
  const textFor = article => [article.title, article.summary, ...(article.blocks || []).flatMap(block => [block.text || "", ...(block.items || []).map(item => typeof item === "string" ? item : item.label || "")])].join(" ").toLowerCase();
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
    card.append(el("strong","",article.title),el("span","",article.summary));return card;
  };
  const renderCollection = slug => {
    const collection=collections.get(slug); if(!collection){renderNotFound();return;}
    setTitle(collection.title,collection.description);main.replaceChildren();
    const articles=data.articles.filter(article=>article.collection===slug);
    main.append(breadcrumbs([{label:"Help Center",href:"/help"},{label:collection.title}]));
    const title=el("h1","help-page-title",collection.title);main.append(title,el("p","help-page-summary",collection.description));
    const list=el("div","help-article-list");articles.forEach(article=>list.append(articleCard(article)));main.append(list);
  };
  const renderBlock = (block,index,toc) => {
    if(block.type==="heading"){
      const id="section-"+index;const heading=el("h2","",block.text);heading.id=id;toc.push({id,label:block.text});return heading;
    }
    if(block.type==="paragraph")return el("p","",block.text);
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
    setTitle("Release notes","See what's new in Primesupa.");
    main.replaceChildren();main.append(breadcrumbs([{label:"Help Center",href:"/help"},{label:"Release notes"}]),el("h1","help-page-title","Release notes"),el("p","help-page-summary","Product improvements and new features, listed from newest to oldest."));
    if(!data.releaseNotes?.length){main.append(el("div","help-empty","Release notes will appear here."));return;}
    const list=el("div","help-release-list");
    [...data.releaseNotes].sort((a,b)=>String(b.date).localeCompare(String(a.date))).forEach(entry=>{
      const item=el("article","help-release-item");item.append(el("span","help-release-date",entry.date),el("h2","",entry.title));
      const bullets=el("ul");(entry.items||[]).forEach(value=>bullets.append(el("li","",value)));item.append(bullets);list.append(item);
    });main.append(list);
  };
  const renderContact = () => {
    setTitle("Contact support","Get help with your Primesupa account or a product issue.");
    main.replaceChildren();main.append(breadcrumbs([{label:"Help Center",href:"/help"},{label:"Contact support"}]),el("h1","help-page-title","Contact support"),el("p","help-page-summary","Tell us what happened and our team can help."));
    const card=el("section","help-contact-intro");card.append(el("p","","Use the support form to send a message about your account, a feature or a problem. You can also browse the Help Center while you wait."));
    card.append(link("/help","Browse help articles"));main.append(card);
  };
  const renderNotFound = () => {setTitle("Page not found","The requested Help Center page could not be found.");main.replaceChildren();main.append(el("h1","help-page-title","We couldn't find that page."),el("p","help-page-summary","Try browsing the Help Center or searching for an answer."),link("/help","Return to Help Center"));};
  const performSearch = query => {
    const value=query.trim().toLowerCase();results.replaceChildren();if(!value){results.hidden=true;return;}
    const matches=data.articles.filter(article=>textFor(article).includes(value)).slice(0,12);
    results.hidden=false;results.append(el("div","help-section-heading","",""));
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
