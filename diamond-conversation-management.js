/* Owner-scoped conversation menu. Guest changes remain in this open workspace only. */
(function(root){
 "use strict";
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const label=(action,c)=>({pin:c.pinned_at?"Unpin":"Pin",rename:"Rename","project-assign":"Add to project",lock:"Lock chat · unavailable",archive:c.archived_at?"Move out of archive":"Archive",trash:"Delete",restore:"Restore conversation"}[action]);
 function mount({history,getState,refresh,onLocal,onRemote,openChat,notice}){
  let mode="active",enabled=false,projects=[],projectFilter="",menu=null,dialog=null,pressed=null,suppress=null;
  const toolbar=el("div",undefined,"diamond-conversation-toolbar");toolbar.setAttribute("aria-label","Conversation folders");
  const tabs={};for(const [key,text]of [["active","Recent"],["archived","Archive"],["trash","Trash"]]){
   const tab=el("button",text);tab.type="button";tab.addEventListener("click",()=>{mode=key;closeMenu(false);render()});tabs[key]=tab;toolbar.append(tab)
  }history.before(toolbar);
  const filter=el("select",undefined,"diamond-conversation-project-filter");filter.setAttribute("aria-label","Filter conversations by project");filter.onchange=()=>{projectFilter=filter.value;render()};history.before(filter);
  const state=()=>getState();
  const same=(before)=>{const now=state();return before.epoch===now.epoch&&before.member===now.member};
  const rowFor=id=>state().chats.find(c=>c.id===id);
  const allowed=c=>c&&!String(c.id).startsWith("studio:")&&!state().busy;
  const remote=()=>state().member&&enabled;
  function updateTabs(){toolbar.hidden=state().member?!enabled:(mode==="active"&&!state().chats.some(c=>c.archived_at||c.trashed_at));filter.hidden=!enabled||!projects.length||mode==="trash";for(const [key,tab]of Object.entries(tabs))tab.setAttribute("aria-pressed",String(key===mode))}
  function render(){
   closeMenu(false);const s=state();updateTabs();
   const rows=s.chats.filter(c=>(mode==="trash"?!!c.trashed_at:mode==="archived"?!!c.archived_at&&!c.trashed_at:!c.archived_at&&!c.trashed_at)&&(mode==="trash"||!projectFilter||c.project_id===projectFilter));
   rows.reverse().sort((a,b)=>mode==="active"?(Number(!!b.pinned_at)-Number(!!a.pinned_at)||String(b.pinned_at||"").localeCompare(String(a.pinned_at||""))||String(b.updated_at||"").localeCompare(String(a.updated_at||""))):String(mode==="trash"?b.trashed_at||"":b.archived_at||"").localeCompare(String(mode==="trash"?a.trashed_at||"":a.archived_at||"")));
   const frag=document.createDocumentFragment();
   for(const c of rows){
    const row=el("div",undefined,"diamond-conversation-row");
    const title=el("button",c.title+(String(c.id).startsWith("studio:")?" · Studio history":""),s.current?.id===c.id?"active":"");
    title.type="button";title.dataset.chat=c.id;
    if(c.pinned_at&&mode==="active"){const pin=el("span","◆","diamond-conversation-pin");pin.setAttribute("aria-label","Pinned");title.prepend(pin," ")}
    if(c.project_name){const badge=el("small",c.project_name,"diamond-conversation-project");title.append(badge)}
    if(mode!=="active")title.disabled=true;
    title.addEventListener("click",e=>{if(suppress?.id===c.id&&Date.now()<suppress.until){e.preventDefault();return}openChat(c.id)});
    row.append(title);
    if(!String(c.id).startsWith("studio:")&&(!s.member||enabled)){
     const more=el("button","⋯","diamond-conversation-more");
     more.type="button";more.dataset.conversationMenu=c.id;more.setAttribute("aria-label","More actions for "+c.title);more.setAttribute("aria-haspopup","menu");more.setAttribute("aria-expanded","false");
     more.addEventListener("click",()=>show(c.id,more));row.append(more);
     row.addEventListener("contextmenu",e=>{e.preventDefault();clearPress();show(c.id,more)});
     row.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||e.key==="F10"&&e.shiftKey){e.preventDefault();show(c.id,more)}});
     title.addEventListener("pointerdown",e=>{if(e.pointerType!=="touch"||e.isPrimary===false||e.button!==0)return;clearPress();const x=e.clientX,y=e.clientY,id=e.pointerId;pressed={x,y,id,timer:setTimeout(()=>{pressed=null;suppress={id:c.id,until:Date.now()+1000};show(c.id,more)},500)}});
     title.addEventListener("pointermove",e=>{if(pressed&&pressed.id===e.pointerId&&Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y)>9)clearPress()});
     for(const event of ["pointerup","pointercancel","pointerleave"])title.addEventListener(event,clearPress);
    }frag.append(row);
   }
   if(!rows.length){const empty=el("p",mode==="trash"?"Trash is empty.":mode==="archived"?"No archived conversations.":"No conversations yet.","diamond-conversation-empty");frag.append(empty)}
   history.replaceChildren(frag);
  }
  function clearPress(){if(pressed)clearTimeout(pressed.timer);pressed=null}
  function closeMenu(focus=true){if(!menu)return;const {node,anchor}=menu;menu=null;anchor.setAttribute("aria-expanded","false");node.remove();if(focus&&anchor.isConnected)anchor.focus({preventScroll:true})}
  function show(id,anchor){
   const c=rowFor(id),s=state();if(!c)return;if(s.busy){notice("Wait for the current reply before managing conversations.");return}
   closeMenu(false);clearPress();
   const node=el("div",undefined,"diamond-conversation-menu");node.setAttribute("role","menu");node.setAttribute("aria-label","Conversation actions");anchor.setAttribute("aria-expanded","true");
   const items=c.trashed_at?["restore"]:["pin","rename","project-assign","lock","archive","trash"];
   for(const action of items){
    const button=el("button",label(action,c));button.type="button";button.setAttribute("role","menuitem");button.dataset.action=action;
    if(action==="trash")button.classList.add("diamond-conversation-danger");
    const disabled=action==="lock"||action==="project-assign"&&!remote()||s.member&&!enabled||action==="pin"&&!!c.archived_at;
    if(disabled){button.setAttribute("aria-disabled","true");button.title=action==="lock"?"Secure chat lock requires verified device reauthentication and is not available yet.":action==="project-assign"?"Sign in and enable saved workspace management to add a project.":"This action is not available for this conversation."}
    button.addEventListener("click",()=>{if(disabled){notice(button.title);return}closeMenu(false);act(action,id,anchor)});
    node.append(button)
   }
   if(!s.member)node.append(el("small","Changes last only in this open guest workspace.","diamond-conversation-note"));
   if(s.member&&!enabled)node.append(el("small","Saved conversation controls are not available yet.","diamond-conversation-note"));
   document.body.append(node);const a=anchor.getBoundingClientRect(),w=node.offsetWidth,h=node.offsetHeight;node.style.left=Math.max(8,Math.min(innerWidth-w-8,a.right-w))+"px";node.style.top=Math.max(8,Math.min(innerHeight-h-8,a.bottom+5))+"px";menu={node,anchor,id};node.querySelector("button")?.focus({preventScroll:true});
   node.addEventListener("keydown",e=>{const buttons=[...node.querySelectorAll("button")],i=buttons.indexOf(document.activeElement);if(e.key==="Escape"){e.preventDefault();closeMenu();return}if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){e.preventDefault();const j=e.key==="Home"?0:e.key==="End"?buttons.length-1:(i+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length;buttons[j].focus()}if(e.key==="Tab")closeMenu(false)})
  }
  document.addEventListener("pointerdown",e=>{if(menu&&!menu.node.contains(e.target)&&!menu.anchor.contains(e.target))closeMenu(false)},true);
  document.addEventListener("scroll",()=>{clearPress();closeMenu(false)},true);root.addEventListener("resize",()=>{clearPress();closeMenu(false)});
  function ask({title,copy,input,choices,initialProject,confirm="Save",danger=false}){
   return new Promise(resolve=>{
    const d=el("dialog",undefined,"diamond-conversation-dialog");dialog=d;d.setAttribute("aria-label",title);
    const f=el("form");f.method="dialog";f.append(el("h2",title));if(copy)f.append(el("p",copy));
    const controls={};if(choices){const lbl=el("label","Existing project");const select=el("select");select.name="project";select.append(new Option("No project",""));for(const p of choices)select.append(new Option(p.name,p.id));select.value=initialProject||"";lbl.append(select);f.append(lbl);controls.project=select}
    if(input){const lbl=el("label",input.label);const box=el("input");box.name="name";box.type="text";box.maxLength=72;box.value=input.value||"";box.autocomplete="off";box.required=!!input.required;lbl.append(box);f.append(lbl);controls.name=box}
    const row=el("div",undefined,"diamond-conversation-dialog-actions"),cancel=el("button","Cancel"),ok=el("button",confirm);cancel.type="button";ok.type="submit";if(danger)ok.classList.add("diamond-conversation-danger");row.append(cancel,ok);f.append(row);
    let settled=false;const finish=result=>{if(settled)return;settled=true;if(dialog===d)dialog=null;if(d.open)d.close();d.remove();resolve(result)};
    // Settle the requested action when the explicit submit/cancel happens;
    // do not depend on an animation-frame-delayed dialog close event.
    d.cancelConversationDialog=()=>finish(null);
    cancel.onclick=d.cancelConversationDialog;
    f.onsubmit=e=>{e.preventDefault();if(!f.reportValidity())return;finish({name:controls.name?.value.trim()||"",projectId:controls.project?.value||null})};
    d.addEventListener("cancel",e=>{e.preventDefault();finish(null)});d.addEventListener("close",()=>finish(null),{once:true});
    d.append(f);document.body.append(d);d.showModal();(controls.name||controls.project||cancel).focus()
   })
  }
  async function post(before,payload){
   const r=await fetch("/api/conversation-management",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
   if(!same(before))throw Error("Workspace changed.");
   let data={};try{data=await r.json()}catch{}
   if(!r.ok)throw Error(data.error||"The conversation action could not be saved.");
   return data
  }
  async function act(action,id,anchor){
   const before=state(),c=rowFor(id);if(!allowed(c))return;
   let payload={action,id};
   if(action==="pin"&&c.pinned_at)payload.action="unpin";
   if(action==="archive"&&c.archived_at)payload.action="unarchive";
   if(action==="rename"){
    const v=await ask({title:"Rename conversation",input:{label:"Conversation name",value:c.title,required:true}});if(!v||!v.name)return;payload.title=v.name
   }
   if(action==="trash"){
    const v=await ask({title:"Delete conversation?",copy:"“"+c.title+"” will move to Trash. You can restore it later.",confirm:"Move to Trash",danger:true});if(!v)return;payload.confirmId=id
   }
   if(action==="project-assign"){
    const v=await ask({title:"Add to project",copy:"Choose an existing project or enter a new project name.",choices:projects,initialProject:c.project_id,input:{label:"New project name (optional)"},confirm:"Add to project"});if(!v)return;if(!same(before))return;
    try{if(v.name){const result=await post(before,{action:"project-create",name:v.name});if(!result.project?.id)throw Error("Project was not created.");payload.projectId=result.project.id}else payload.projectId=v.projectId}catch(e){if(same(before))notice(e.message);return}
   }
   if(!same(before)||state().busy||!rowFor(id))return;
   try{
    if(before.member){if(!enabled)throw Error("Saved conversation controls are not available.");const result=await post(before,payload);if(!same(before))return;if(result.conversation)onRemote(id,result.conversation);await refresh();
    }else{
     const now=new Date().toISOString(),patch=payload.action==="pin"?{pinned_at:now}:payload.action==="unpin"?{pinned_at:null}:payload.action==="rename"?{title:payload.title}:payload.action==="archive"?{archived_at:now,pinned_at:null}:payload.action==="unarchive"?{archived_at:null}:payload.action==="trash"?{trashed_at:now}:payload.action==="restore"?{trashed_at:null}:null;
     if(!patch)throw Error("This action needs a signed-in workspace.");onLocal(id,patch);
    }
    if(same(before)){notice(payload.action==="trash"?"Conversation moved to Trash.":payload.action==="restore"?"Conversation restored.":"Conversation updated.");render()}
   }catch(e){if(same(before))notice(e.message)}finally{if(same(before)&&anchor.isConnected)anchor.focus({preventScroll:true})}
  }
  return {
    render,
    setRemote(data){enabled=data?.management?.enabled===true;projects=enabled&&Array.isArray(data.projects)?data.projects:[];if(!projects.some(p=>p.id===projectFilter))projectFilter="";filter.replaceChildren(new Option("All projects",""),...projects.map(p=>new Option(p.name,p.id)));filter.value=projectFilter;updateTabs()},
    reset(){enabled=false;projects=[];projectFilter="";filter.replaceChildren(new Option("All projects",""));mode="active";clearPress();closeMenu(false);dialog?.cancelConversationDialog?.();updateTabs()},
    get activeView(){return mode}
  }
 }
 root.DiamondConversationManagement={mount};
})(window);
