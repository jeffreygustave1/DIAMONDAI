/* ROYES tools panel: connect GitHub/Roblox/webhook, approval cards with diff
   preview, audit log. Tokens go straight to the server over HTTPS, encrypted
   there, never stored in the browser. */
(function(root){
"use strict";
async function api(body){
  const r=await fetch("/api/royes/tools",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(d.error||("Tools error "+r.status));
  return d;
}
function el(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
function mount(host){
  if(!host||host.querySelector(".royes-tools"))return;
  const box=el("details",null,"royes-tools");
  box.append(el("summary","🛠 ROYES tools — GitHub · Roblox · Webhooks"));
  const status=el("p","Connect an app and ROYES can commit code for you — every write needs your approval card first.","royes-tools-status");
  box.append(status);
  const say=m=>{status.textContent=m;};
  // --- connect cards ---
  const forms={};
  function connectForm(provider,title,fields){
    const f=el("form",null,"royes-tools-form");f.append(el("strong",title));
    const inputs={};
    for(const [name,label,type] of fields){
      const i=el("input");i.name=name;i.placeholder=label;i.type=type||"text";i.autocomplete="off";
      inputs[name]=i;f.append(i);
    }
    const b=el("button","Connect");b.type="submit";f.append(b);
    const d=el("button","Disconnect");d.type="button";f.append(d);
    d.onclick=async()=>{try{await api({action:"disconnect",provider});say(provider+" disconnected.");refresh();}catch(e){say(e.message);}};
    f.onsubmit=async ev=>{ev.preventDefault();
      try{
        const meta={};for(const k of Object.keys(inputs))if(k!=="token")meta[k]=inputs[k].value.trim();
        const r=await api({action:"connect",provider,token:inputs.token?.value.trim(),meta});
        if(inputs.token)inputs.token.value="";
        say("Connected "+provider+(r.meta?.login?" as "+r.meta.login:"")+" ✓");refresh();
      }catch(e){say("⚠ "+e.message);}
    };
    forms[provider]=f;box.append(f);return f;
  }
  connectForm("github","GitHub (fine-grained token: Contents + Pull requests, only your chosen repos)",
    [["token","GitHub token (stored encrypted, never shown again)","password"]]);
  connectForm("roblox","Roblox Open Cloud",
    [["token","Open Cloud API key","password"],["universeId","Universe ID (optional)"],["placeId","Place ID (optional)"]]);
  connectForm("webhook","Webhook / REST app",
    [["name","App name"],["url","https://… webhook URL"],["token","Bearer token (optional)","password"]]);
  // --- GitHub commit proposer ---
  const gh=el("form",null,"royes-tools-form");gh.append(el("strong","Ask ROYES to commit to GitHub"));
  const repo=el("input");repo.placeholder="owner/repo";const path=el("input");path.placeholder="path/to/file.lua";
  const msg=el("input");msg.placeholder="Commit message";const content=el("textarea");content.placeholder="File content…";content.rows=5;
  const reposBtn=el("button","List my repos");reposBtn.type="button";
  const repoList=el("div",null,"royes-tools-repos");
  reposBtn.onclick=async()=>{try{const d=await api({action:"github_repos"});
    repoList.replaceChildren(...d.repos.map(r=>{const b=el("button",r.full_name+(r.private?" 🔒":""));b.type="button";
      b.onclick=()=>{repo.value=r.full_name;};return b;}));
    say(d.repos.length+" repos — tap one.");}catch(e){say("⚠ "+e.message);}};
  const propose=el("button","Preview commit → approval card");propose.type="submit";
  gh.append(reposBtn,repoList,repo,path,msg,content,propose);box.append(gh);
  gh.onsubmit=async ev=>{ev.preventDefault();
    try{const d=await api({action:"propose",kind:"github_commit",payload:{
      repo:repo.value.trim(),message:msg.value.trim()||"Royes commit",
      files:[{path:path.value.trim(),content:content.value}]}});
      say("Approval card ready — review the diff below.");showApproval(d.approval);
    }catch(e){say("⚠ "+e.message);}};
  // --- Roblox script proposer ---
  const rb=el("form",null,"royes-tools-form");rb.append(el("strong","Roblox Luau script package"));
  const scriptName=el("input");scriptName.placeholder="Script name";scriptName.value="RoyesScript";
  const source=el("textarea");source.placeholder="-- Luau source…";source.rows=5;
  const rbBtn=el("button","Preview → approval card");rbBtn.type="submit";
  rb.append(scriptName,source,rbBtn);box.append(rb);
  rb.onsubmit=async ev=>{ev.preventDefault();
    try{const d=await api({action:"propose",kind:"roblox_publish",payload:{
      scriptName:scriptName.value.trim()||"RoyesScript",source:source.value}});
      say("Approval card ready.");showApproval(d.approval);
    }catch(e){say("⚠ "+e.message);}};
  // --- approvals + audit ---
  const approvals=el("div",null,"royes-tools-approvals");box.append(approvals);
  const auditBox=el("div",null,"royes-tools-audit");box.append(auditBox);
  function showApproval(a){
    const card=el("div",null,"royes-tools-card");
    card.append(el("strong","Approval needed: "+a.kind.replace(/_/g," ")));
    if(a.preview)for(const f of a.preview){
      card.append(el("p",(f.isNew?"New file: ":"Change: ")+f.path));
      const diff=el("pre",null,"royes-tools-diff");
      diff.textContent=(f.before?"- "+f.before.slice(0,600)+"\n":"")+"+ "+f.after.slice(0,600);
      card.append(diff);
    }else card.append(el("pre",JSON.stringify(a.payload,null,1).slice(0,800),"royes-tools-diff"));
    const ok=el("button","✓ Approve & run"),no=el("button","✕ Reject");
    ok.onclick=async()=>{ok.disabled=true;say("ROYES is running it…");
      try{const d=await api({action:"approve",id:a.id});
        say("Done ✓ "+JSON.stringify(d.result).slice(0,220));
        if(d.result?.package)downloadPackage(d.result.package);
        card.remove();refresh();
      }catch(e){say("⚠ "+e.message);ok.disabled=false;}};
    no.onclick=async()=>{try{await api({action:"reject",id:a.id});card.remove();say("Rejected — nothing ran.");}catch(e){say(e.message);}};
    card.append(ok,no);approvals.prepend(card);
  }
  function downloadPackage(pkg){
    for(const [name,text] of Object.entries(pkg)){
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([text],{type:"text/plain"}));
      a.download=name.split("/").pop();a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    }
  }
  async function refresh(){
    try{const d=await api({action:"status"});
      const names=d.connections.map(c=>c.provider+(c.meta?.login?" ("+c.meta.login+")":""));
      say(names.length?"Connected: "+names.join(", "):"No apps connected yet.");
      approvals.replaceChildren();for(const a of d.pending)showApproval(a);
      auditBox.replaceChildren(el("strong","Recent tool activity"),
        ...d.audit.slice(0,8).map(x=>el("p","• "+x.action+" — "+x.detail)));
    }catch(e){/* not premium / not signed in: stay quiet */}
  }
  host.append(box);refresh();
  return {refresh,api};
}
function autoMount(){
  const tryMount=()=>{const s=document.querySelector(".diamond-royce-call");if(s)mount(s);};
  new MutationObserver(tryMount).observe(document.body,{childList:true,subtree:true});tryMount();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",autoMount);else autoMount();
root.DiamondRoyesTools=Object.freeze({mount,api});
})(globalThis);
