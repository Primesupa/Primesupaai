(() => {
  "use strict";
  const $ = (selector, root=document) => root.querySelector(selector);
  const state = { user:null, csrf:"", view:"overview", metrics:null, users:[], tickets:[], audit:[], toastTimer:0 };
  const roles = ["SUPER_ADMIN","ADMIN","SUPPORT","ANALYST"];
  const can = {
    overview: () => !!state.user && ["SUPER_ADMIN","ADMIN","ANALYST"].includes(state.user.role),
    users: () => !!state.user && ["SUPER_ADMIN","ADMIN"].includes(state.user.role),
    manage: () => !!state.user && state.user.role==="SUPER_ADMIN",
    support: () => !!state.user && ["SUPER_ADMIN","ADMIN","SUPPORT"].includes(state.user.role),
    audit: () => !!state.user && state.user.role==="SUPER_ADMIN"
  };
  const request = async (url, options={}) => {
    const headers = new Headers(options.headers || {});
    if (options.body) { headers.set("Content-Type","application/json"); headers.set("X-CSRF-Token",state.csrf); }
    const response = await fetch(url,{...options,headers,credentials:"same-origin",cache:"no-store"});
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(data.error || "The request could not be completed.");
    return data;
  };
  const el = (tag, cls, text) => {
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(text!==undefined) node.textContent=String(text);
    return node;
  };
  const date = value => {
    if(!value) return "—";
    try{return new Intl.DateTimeFormat(undefined,{dateStyle:"medium"}).format(new Date(Number(value)));}catch(_){return "—";}
  };
  const toast = message => {
    const node=$("#adminToast");node.textContent=message;node.hidden=false;
    window.clearTimeout(state.toastTimer);state.toastTimer=window.setTimeout(()=>node.hidden=true,3200);
  };
  const setView = view => {
    const allowed = {
      overview:can.overview(),users:can.users(),roles:can.manage(),support:can.support(),audit:can.audit(),health:true
    };
    if(!allowed[view]) { toast("Your account does not have permission to open that section."); return; }
    state.view=view;
    document.querySelectorAll("[data-admin-nav]").forEach(button=>button.classList.toggle("active",button.dataset.adminNav===view));
    document.querySelectorAll(".admin-view").forEach(section=>section.hidden=section.id!=="view-"+view);
    const titles={overview:["Overview","A live view of your Primesupa platform."],users:["Users","Search accounts and manage access safely."],roles:["Roles & permissions","Review the capabilities assigned to each role."],support:["Support inbox","Review and process incoming support requests."],audit:["Audit log","Review privileged administrative actions."],health:["System health","Check service and configuration readiness."]};
    $("#adminPageTitle").textContent=titles[view][0];$("#adminPageDescription").textContent=titles[view][1];
    document.body.classList.remove("nav-open");$("#adminMobileBackdrop").hidden=true;
    if(view==="overview") loadOverview();
    if(view==="users") loadUsers();
    if(view==="support") loadTickets();
    if(view==="audit") loadAudit();
    if(view==="health") loadHealth();
  };
  const metric = (label,value,detail,icon) => {
    const card=el("article","admin-metric"),top=el("div","admin-metric-top",label);
    top.append(el("span","admin-metric-icon",icon));
    card.append(top,el("strong","",Number(value||0).toLocaleString()),el("small","",detail));
    return card;
  };
  async function loadOverview(){
    const target=$("#adminMetrics");target.replaceChildren(el("div","admin-loading-card","Loading platform metrics…"));
    try{
      const data=await request("/api/admin/overview");state.metrics=data;target.replaceChildren(
        metric("Registered accounts",data.users,"All registered users","♙"),
        metric("Privileged accounts",data.administrators,"Admin, support and analyst roles","♢"),
        metric("Active sessions",data.activeSessions,"Currently valid sessions","◉"),
        metric("Conversations",data.conversations,"Saved conversations","▤"),
        metric("Generated images",data.images,"Stored image assets","▧"),
        metric("Generated PDFs",data.pdfs,"Stored PDF documents","▤"),
        metric("Support tickets",data.supportTickets,"All submitted requests","✉")
      );
      const snapshot=$("#adminSnapshot");snapshot.replaceChildren();
      [["Accounts",data.users],["Privileged accounts",data.administrators],["Active sessions",data.activeSessions],["Conversations",data.conversations],["Images",data.images],["PDF documents",data.pdfs],["Support tickets",data.supportTickets]].forEach(([label,value])=>{
        const row=el("div","admin-snapshot-row");row.append(el("span","",label),el("b","",Number(value||0).toLocaleString()));snapshot.append(row);
      });
    }catch(error){target.replaceChildren(el("div","admin-loading-card",error.message));}
  }
  function addCell(row,value,small){
    const cell=el("td");cell.textContent=value??"—";if(small)cell.append(el("small","",small));row.append(cell);return cell;
  }
  async function loadUsers(query=""){
    const body=$("#adminUsersBody");body.replaceChildren();body.append(el("tr","", ""));body.firstChild.append(el("td","admin-empty","Loading accounts…"));body.firstChild.firstChild.colSpan=6;
    try{
      const data=await request("/api/admin/users"+(query?"?q="+encodeURIComponent(query):""));state.users=data.users||[];
      $("#adminUserCount").textContent=state.users.length+" accounts";body.replaceChildren();
      if(!state.users.length){const row=el("tr");const cell=el("td","admin-empty","No matching accounts.");cell.colSpan=6;row.append(cell);body.append(row);return;}
      state.users.forEach(user=>{
        const row=el("tr");row.dataset.userId=user.id;
        const identity=el("td");identity.append(el("b","",user.displayName||"Unnamed account"),el("small","",user.email||""));row.append(identity);
        const roleCell=el("td");roleCell.append(el("span","admin-role-pill",user.role||"USER"));row.append(roleCell);
        const statusCell=el("td");statusCell.append(el("span","admin-status "+(user.status==="SUSPENDED"?"suspended":"active"),user.status||"ACTIVE"));row.append(statusCell);
        addCell(row,user.emailVerified?"Verified":"Unverified");
        addCell(row,date(user.createdAt));
        const actions=el("td");
        if(can.manage()&&user.role!=="SUPER_ADMIN"){
          const select=el("select","admin-inline-select");select.setAttribute("aria-label","Role for "+(user.email||"account"));
          ["USER","SUPPORT","ANALYST","ADMIN"].forEach(role=>{const option=el("option","",role);option.value=role;option.selected=role===(user.role||"USER");select.append(option);});
          const save=el("button","admin-action-button","Save role");save.type="button";save.dataset.action="role";save.dataset.userId=user.id;
          const status=el("button","admin-action-button "+(user.status==="SUSPENDED"?"":"danger"),user.status==="SUSPENDED"?"Reactivate":"Suspend");status.type="button";status.dataset.action="status";status.dataset.userId=user.id;status.dataset.nextStatus=user.status==="SUSPENDED"?"ACTIVE":"SUSPENDED";
          actions.append(select,save,status);
        }else actions.textContent=user.role==="SUPER_ADMIN"?"Protected owner":(can.manage()?"—":"Read only");
        row.append(actions);body.append(row);
      });
    }catch(error){body.replaceChildren();const row=el("tr");const cell=el("td","admin-empty",error.message);cell.colSpan=6;row.append(cell);body.append(row);}
  }
  async function saveUserAction(button){
    const row=button.closest("tr"),userId=button.dataset.userId,action=button.dataset.action;
    if(!row||!userId)return;
    const payload=action==="role"?{role:$("select",row).value}:{status:button.dataset.nextStatus};
    button.disabled=true;
    try{
      await request("/api/admin/users/"+encodeURIComponent(userId)+"/"+action,{method:"POST",body:JSON.stringify(payload)});
      toast(action==="role"?"Account role updated.":"Account status updated.");
      await loadUsers($("#adminUserSearch").value.trim());
    }catch(error){toast(error.message);button.disabled=false;}
  }
  async function loadTickets(){
    const target=$("#adminTickets");target.replaceChildren(el("div","admin-empty","Loading support requests…"));
    try{
      const data=await request("/api/admin/support");state.tickets=data.tickets||[];$("#adminSupportCount").textContent=state.tickets.length+" tickets";target.replaceChildren();
      if(!state.tickets.length){target.append(el("div","admin-empty","No support requests yet."));return;}
      state.tickets.forEach(ticket=>{
        const card=el("article","admin-ticket"),head=el("div","admin-ticket-head");
        head.append(el("b","",ticket.ticketId+" · "+(ticket.subject||"Support request")),el("span","admin-status",ticket.status||"new"));
        card.append(head,el("div","admin-ticket-meta",(ticket.category||"Other")+" · "+(ticket.name||"Unknown")+" · "+(ticket.email||"")+" · "+date(ticket.createdAt)),el("p","admin-ticket-message",ticket.message||"No message supplied."));
        const actions=el("div","admin-ticket-actions"),select=el("select","admin-inline-select");
        ["new","in_progress","resolved"].forEach(status=>{const option=el("option","",status.replace("_"," "));option.value=status;option.selected=status===(ticket.status||"new");select.append(option);});
        select.setAttribute("aria-label","Status for "+ticket.ticketId);
        const save=el("button","admin-action-button","Update status");save.type="button";save.dataset.ticketId=ticket.ticketId;
        save.addEventListener("click",async()=>{save.disabled=true;try{await request("/api/admin/support/"+encodeURIComponent(ticket.ticketId)+"/status",{method:"POST",body:JSON.stringify({status:select.value})});toast("Support ticket updated.");loadTickets();}catch(error){toast(error.message);save.disabled=false;}});
        actions.append(select,save);card.append(actions);target.append(card);
      });
    }catch(error){target.replaceChildren(el("div","admin-empty",error.message));}
  }
  async function loadAudit(){
    const body=$("#adminAuditBody");body.replaceChildren();const row=el("tr"),cell=el("td","admin-empty","Loading audit events…");cell.colSpan=4;row.append(cell);body.append(row);
    try{
      const data=await request("/api/admin/audit");state.audit=data.events||[];body.replaceChildren();
      if(!state.audit.length){const empty=el("tr"),td=el("td","admin-empty","No administrative events recorded yet.");td.colSpan=4;empty.append(td);body.append(empty);return;}
      state.audit.forEach(event=>{const tr=el("tr");addCell(tr,event.action);addCell(tr,event.actorId||"—");addCell(tr,event.targetId||"—");addCell(tr,new Date(Number(event.createdAt)).toLocaleString());body.append(tr);});
    }catch(error){body.replaceChildren();const tr=el("tr"),td=el("td","admin-empty",error.message);td.colSpan=4;tr.append(td);body.append(tr);}
  }
  async function loadHealth(){
    const service=$("#adminServiceHealth"),config=$("#adminConfigHealth");service.textContent="Checking service…";config.textContent="Checking configuration…";
    try{
      const data=await request("/api/health");service.replaceChildren();
      [["Service",data.service||"Primesupa"],["Database",data.databaseReady?"Connected":"Unavailable"],["API",data.ok?"Responding":"Degraded"]].forEach(([label,value])=>{const row=el("div","admin-health-line");row.append(el("span","",label),el("b","",value));service.append(row);});
    }catch(error){service.textContent=error.message;}
    try{
      const data=await request("/api/auth/config");config.replaceChildren();
      [["Authentication",data.ready?"Ready":"Unavailable"],["Google sign-in",data.googleEnabled?"Configured":"Not configured"],["Email verification",data.emailVerificationEnabled?"Configured":"Not configured"],["Bot protection",data.captchaEnabled?"Configured":"Not configured"]].forEach(([label,value])=>{const row=el("div","admin-health-line");row.append(el("span","",label),el("b","",value));config.append(row);});
    }catch(error){config.textContent=error.message;}
  }
  async function boot(){
    try{
      const [config,session]=await Promise.all([request("/api/auth/config"),request("/api/auth/me")]);
      state.csrf=config.csrfToken||"";state.user=session.user||null;
      if(!session.authenticated||!state.user||!roles.includes(state.user.role)||state.user.status==="SUSPENDED"){window.location.replace("/");return;}
      $("#adminName").textContent=state.user.displayName||state.user.email||"Administrator";
      $("#adminRole").textContent=state.user.role.replace("_"," ");
      $("#adminAvatar").textContent=(state.user.displayName||state.user.email||"P").trim().charAt(0).toUpperCase();
      $("#adminUsersNav").hidden=!can.users();$("#adminRolesNav").hidden=!can.manage();$("#adminSupportNav").hidden=!can.support();$("#adminAuditNav").hidden=!can.audit();
      document.querySelectorAll("[data-admin-nav]").forEach(button=>button.addEventListener("click",()=>setView(button.dataset.adminNav)));
      $("#adminRefresh").addEventListener("click",()=>setView(state.view));
      $("#adminUserSearchForm").addEventListener("submit",event=>{event.preventDefault();loadUsers($("#adminUserSearch").value.trim());});
      $("#adminUsersBody").addEventListener("click",event=>{const button=event.target.closest("button[data-action]");if(button)saveUserAction(button);});
      $("#adminMobileMenu").addEventListener("click",()=>{document.body.classList.add("nav-open");$("#adminMobileBackdrop").hidden=false;});
      $("#adminMobileBackdrop").addEventListener("click",()=>{document.body.classList.remove("nav-open");$("#adminMobileBackdrop").hidden=true;});
      setView(can.overview()?"overview":can.users()?"users":can.support()?"support":"health");
    }catch(error){window.location.replace("/?admin-error="+encodeURIComponent(error.message));}
  }
  boot();
})();
