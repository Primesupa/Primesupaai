(() => {
  "use strict";
  const $ = (selector, root=document) => root.querySelector(selector);
  const state = { user:null, csrf:"", view:"overview", metrics:null, users:[], tickets:[], audit:[], selectedUser:null, toastTimer:0 };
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
        const details=el("button","admin-action-button","Details");details.type="button";details.dataset.action="details";details.dataset.userId=user.id;actions.append(details);
        if(can.manage()&&user.role!=="SUPER_ADMIN"){
          const select=el("select","admin-inline-select");select.setAttribute("aria-label","Role for "+(user.email||"account"));
          ["USER","SUPPORT","ANALYST","ADMIN"].forEach(role=>{const option=el("option","",role);option.value=role;option.selected=role===(user.role||"USER");select.append(option);});
          const save=el("button","admin-action-button","Save role");save.type="button";save.dataset.action="role";save.dataset.userId=user.id;
          const status=el("button","admin-action-button "+(user.status==="SUSPENDED"?"":"danger"),user.status==="SUSPENDED"?"Reactivate":"Suspend");status.type="button";status.dataset.action="status";status.dataset.userId=user.id;status.dataset.nextStatus=user.status==="SUSPENDED"?"ACTIVE":"SUSPENDED";
          actions.append(select,save,status);
        }else actions.append(el("span","",user.role==="SUPER_ADMIN"?"Protected owner":(can.manage()?"—":"Read only")));
        row.append(actions);body.append(row);
      });
    }catch(error){body.replaceChildren();const row=el("tr");const cell=el("td","admin-empty",error.message);cell.colSpan=6;row.append(cell);body.append(row);}
  }
  async function openUserDetails(userId){
    const panel=$("#adminUserDetails");panel.hidden=false;panel.replaceChildren(el("div","admin-loading-card","Loading account details…"));
    try{
      const data=await request("/api/admin/users/"+encodeURIComponent(userId));state.selectedUser=data;
      const user=data,heading=el("div","admin-user-details-heading"),headingText=el("div");
      headingText.append(el("h3","","Account details"),el("p","",user.email||""));
      const close=el("button","admin-action-button","Close");close.type="button";close.addEventListener("click",()=>{panel.hidden=true;panel.replaceChildren();state.selectedUser=null;});
      heading.append(headingText,close);
      const summary=el("div","admin-user-summary");
      [[ "Display name",user.displayName||"Unnamed account" ],["Role",user.role],["Status",user.status],
       ["Email verification",user.emailVerified?"Verified":"Not verified"],["Joined",date(user.createdAt)],
       ["Last profile update",date(user.updatedAt)],["Active sessions",Number(user.activeSessions||0).toLocaleString()]].forEach(([label,value])=>{
        const item=el("div","admin-user-summary-item");item.append(el("small","",label),el("b","",value));summary.append(item);
      });
      const quotaTitle=el("div","admin-quota-heading");quotaTitle.append(el("h4","","Usage & quotas"),
        el("p","",can.manage()&&user.role!=="SUPER_ADMIN"?"Adjust limits for this account. Changes apply to new requests immediately.":"Current usage and effective limits."));
      const quotaGrid=el("div","admin-quota-grid");
      const labels={image:"Image generation",pdf:"PDF generation",pdf_upload:"PDF uploads",transcribe:"Voice transcription"};
      Object.entries(user.quotas||{}).forEach(([kind,q])=>{
        const card=el("article","admin-quota-card"),top=el("div","admin-quota-card-top");
        top.append(el("b","",labels[kind]||kind),el("span","",q.windowMinutes===1?"Per minute":"Per hour"));
        const usage=el("p","admin-quota-usage",Number(q.windowUsed||0)+" / "+q.windowLimit+" in current window · "+Number(q.dailyUsed||0)+" / "+(q.dailyLimit===0?"No daily cap":q.dailyLimit)+" today");
        card.append(top,usage);
        if(can.manage()&&user.role!=="SUPER_ADMIN"){
          const controls=el("div","admin-quota-controls");
          const windowLabel=el("label","");windowLabel.append(el("span","","Window limit"));
          const windowInput=el("input","admin-quota-input");windowInput.type="number";windowInput.min="1";windowInput.max="500";windowInput.value=String(q.windowLimit);windowInput.setAttribute("aria-label",labels[kind]+" window limit");
          const dailyLabel=el("label","");dailyLabel.append(el("span","","Daily limit"));
          const dailyInput=el("input","admin-quota-input");dailyInput.type="number";dailyInput.min="0";dailyInput.max="5000";dailyInput.value=String(q.dailyLimit);dailyInput.setAttribute("aria-label",labels[kind]+" daily limit");
          windowLabel.append(windowInput);dailyLabel.append(dailyInput);
          const save=el("button","admin-action-button","Save limits");save.type="button";save.dataset.action="quota";save.dataset.kind=kind;save.dataset.userId=userId;
          controls.append(windowLabel,dailyLabel,save);card.append(controls);
        }
        quotaGrid.append(card);
      });
      panel.replaceChildren(heading,summary,quotaTitle,quotaGrid);
      panel.scrollIntoView({behavior:"smooth",block:"nearest"});
    }catch(error){panel.replaceChildren(el("div","admin-empty",error.message));}
  }
  async function saveQuota(button){
    const row=button.closest(".admin-quota-card"),inputs=row?row.querySelectorAll("input"):[],windowLimit=Number(inputs[0]?.value),dailyLimit=Number(inputs[1]?.value);
    if(!row||!Number.isInteger(windowLimit)||windowLimit<1||windowLimit>500||!Number.isInteger(dailyLimit)||dailyLimit<0||dailyLimit>5000){toast("Enter a window limit from 1 to 500 and a daily limit from 0 to 5000.");return;}
    button.disabled=true;
    try{
      await request("/api/admin/users/"+encodeURIComponent(button.dataset.userId)+"/quotas",{method:"POST",body:JSON.stringify({kind:button.dataset.kind,windowLimit,dailyLimit})});
      toast("Account quota updated and audited.");await openUserDetails(button.dataset.userId);
    }catch(error){toast(error.message);button.disabled=false;}
  }
  async function saveUserAction(button){
    const userId=button.dataset.userId,action=button.dataset.action;
    if(action==="details"){await openUserDetails(userId);return;}
    if(action==="quota"){await saveQuota(button);return;}
    const row=button.closest("tr");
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
        const statusLabels={new:"Open",in_progress:"In progress",waiting_for_user:"Waiting for user",resolved:"Resolved",closed:"Closed"};
        Object.entries(statusLabels).forEach(([status,label])=>{const option=el("option","",label);option.value=status;option.selected=status===(ticket.status||"new");select.append(option);});
        select.setAttribute("aria-label","Status for "+ticket.ticketId);
        const save=el("button","admin-action-button","Update status");save.type="button";save.dataset.ticketId=ticket.ticketId;
        save.addEventListener("click",async()=>{save.disabled=true;try{const result=await request("/api/admin/support/"+encodeURIComponent(ticket.ticketId)+"/status",{method:"POST",body:JSON.stringify({status:select.value})});toast(result.emailNoticeDelayed?"Ticket updated; the email notification is delayed.":result.emailNoticeSent?"Ticket updated and requester notified.":result.statusChanged===false?"Ticket status is unchanged.":"Support ticket updated.");await loadTickets();}catch(error){toast(error.message);save.disabled=false;}});
        const replyToggle=el("button","admin-action-button","Reply by email");replyToggle.type="button";
        const composer=el("form","admin-ticket-reply");composer.hidden=true;
        const recipient=el("div","admin-ticket-reply-recipient","To: "+(ticket.email||"No requester email"));
        const textarea=el("textarea","admin-ticket-reply-input");textarea.rows=5;textarea.maxLength=8000;textarea.required=true;
        textarea.placeholder="Write a message to the requester…";textarea.setAttribute("aria-label","Email reply for "+ticket.ticketId);
        const composerFooter=el("div","admin-ticket-reply-footer"),hint=el("small","admin-ticket-reply-hint","Sent from Primesupa Support. Maximum 8,000 characters.");
        const send=el("button","admin-action-button admin-reply-send","Send email");send.type="submit";send.disabled=!ticket.email;
        const cancel=el("button","admin-action-button","Cancel");cancel.type="button";
        cancel.addEventListener("click",()=>{composer.hidden=true;textarea.value="";replyToggle.focus();});
        composerFooter.append(hint,cancel,send);composer.append(recipient,textarea,composerFooter);
        replyToggle.disabled=!ticket.email;
        replyToggle.title=ticket.email?"Send an email reply to "+ticket.email:"This ticket has no requester email address";
        replyToggle.addEventListener("click",()=>{composer.hidden=!composer.hidden;if(!composer.hidden)textarea.focus();});
        composer.addEventListener("submit",async event=>{
          event.preventDefault();
          const message=textarea.value.trim();
          if(!message){textarea.focus();return;}
          send.disabled=true;replyToggle.disabled=true;
          try{
            await request("/api/admin/support/"+encodeURIComponent(ticket.ticketId)+"/reply",{method:"POST",body:JSON.stringify({message})});
            toast("Email sent to "+ticket.email+".");textarea.value="";composer.hidden=true;
            await loadTickets();
          }catch(error){toast(error.message);send.disabled=false;replyToggle.disabled=false;}
        });
        actions.append(replyToggle,select,save);card.append(actions,composer);target.append(card);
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
