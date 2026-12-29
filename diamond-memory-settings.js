// No local/session storage or automatic inference. Keep saved-note text in the
// settings view only while the verified account and panel remain active.
export function mountMemorySettings(panel){
 const view=panel.querySelector("#settingsMemory"),tab=panel.querySelector('[data-settings-tab="memory"]');
 const form=view.querySelector("#memorySaveForm"),draft=view.querySelector("#memoryDraft"),list=view.querySelector("#memoryList"),status=view.querySelector("#memoryStatus"),more=view.querySelector("#memoryMore"),refresh=view.querySelector("#memoryRefresh");
 let eligible=false,epoch=null,openView=false,serial=0,controller=null,next=null,working=false;
 const text=(tag,value)=>{const node=document.createElement(tag);node.textContent=value;return node};
 const button=(label,action)=>{const b=text("button",label);b.type="button";b.addEventListener("click",action);return b};
 function clear(){serial++;controller?.abort();controller=null;working=false;next=null;list.replaceChildren();draft.value="";status.textContent="";more.hidden=true;enableControls();}
 function enableControls(){form.querySelector("button").disabled=!eligible||working;draft.disabled=!eligible||working;more.disabled=refresh.disabled=!eligible||working;for(const b of list.querySelectorAll("button"))b.disabled=!eligible||working;}
 function reset(){openView=false;eligible=false;epoch=null;clear();tab.disabled=true;tab.hidden=true;}
 function close(){openView=false;clear()}
 function sync(allowed,accountEpoch){
  if(epoch!==accountEpoch||eligible!==allowed){close();epoch=accountEpoch;eligible=allowed===true;}
  tab.disabled=!eligible;tab.hidden=!eligible;enableControls();
 }
 async function request(method,body,params="",append=false){
  if(!eligible||!openView||working||document.hidden)return;
  const token=++serial;controller=new AbortController();working=true;enableControls();
  status.textContent=method==="GET"?"Loading saved memories…":"Changing your saved memory…";
  try{
   const response=await fetch("/api/memories"+params,{method,credentials:"same-origin",cache:"no-store",signal:controller.signal,...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
   const data=await response.json();
   if(token!==serial||!openView||!eligible)return;
   if(response.status===401||response.status===403){reset();status.textContent="Your account session needs to be verified again.";return;}
   if(!response.ok)throw Error(data.error||"Memory storage is unavailable.");
   working=false;enableControls();
   if(method!=="GET"){
    draft.value="";status.textContent=method==="DELETE"?"Memory deleted.":"Memory saved.";
    await load(false);return;
   }
   if(!append)list.replaceChildren();
   if(!Array.isArray(data.memories))throw Error("Could not verify saved memories.");
   for(const row of data.memories)if(row&&typeof row.id==="string"&&typeof row.content==="string"&&typeof row.updated_at==="string")render(row);
   next=data.next||null;more.hidden=!next;
   status.textContent=list.children.length?"Your saved memories.":"You have no saved memories yet.";
  }catch(e){if(token!==serial||!openView)return;status.textContent=e.name==="AbortError"?"":String(e.message||"Memory storage is unavailable.")}
  finally{if(token===serial){working=false;controller=null;enableControls();}}
 }
 function load(append){const p=append&&next?"?"+new URLSearchParams(next).toString():"";return request("GET",null,p,append)}
 function render(row){
  const card=document.createElement("article");card.className="settings-card memory-note";
  const content=text("p",row.content);content.className="memory-note-text";
  const controls=document.createElement("div");controls.className="memory-actions";
  function normal(){card.replaceChildren(content,controls)}
  controls.append(button("Edit",()=>{
   if(!eligible||working)return;
   const editor=document.createElement("textarea");editor.maxLength=1800;editor.rows=3;editor.value=row.content;editor.setAttribute("aria-label","Edit saved memory");
   card.replaceChildren(editor,button("Save changes",()=>{if(editor.value.trim())request("PATCH",{id:row.id,content:editor.value,updated_at:row.updated_at})}),button("Cancel",normal));editor.focus();
  }),button("Delete",()=>{
   if(!eligible||working)return;
   const label=text("p","Delete this saved memory? Earlier chats stay unchanged.");
   card.replaceChildren(content,label,button("Delete memory",()=>request("DELETE",{id:row.id,updated_at:row.updated_at})),button("Cancel",normal));
  }));
  normal();list.append(card);
 }
 function open(){if(!eligible)return;close();openView=true;load(false)}
 form.addEventListener("submit",e=>{e.preventDefault();if(draft.value.trim())request("POST",{content:draft.value})});
 refresh.addEventListener("click",()=>load(false));more.addEventListener("click",()=>load(true));
 document.addEventListener("visibilitychange",()=>{if(document.hidden){clear()}else if(openView&&eligible&&!panel.hidden&&!view.hidden)load(false)});
 window.addEventListener("pagehide",reset);
 const hiddenObserver=new MutationObserver(()=>{if(openView&&(panel.hidden||view.hidden))close()});
 hiddenObserver.observe(panel,{attributes:true,attributeFilter:["hidden"]});hiddenObserver.observe(view,{attributes:true,attributeFilter:["hidden"]});
 return {open,close,reset,sync};
}
