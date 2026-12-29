// Explicit member-owned enum settings. Never write on slider/select change;
// acknowledge only a server-confirmed save and clear drafts on account change.
export function mountResponsePreferenceSettings(panel){
 const view=panel.querySelector("#settingsResponsePreferences"),tab=panel.querySelector('[data-settings-tab="response"]'),form=view.querySelector("#responsePreferenceControls"),status=view.querySelector("#responsePreferenceStatus"),refresh=view.querySelector("#responsePreferenceRefresh");
 const fields={length:view.querySelector("#responseLength"),format:view.querySelector("#responseFormat"),tone:view.querySelector("#responseTone")};
 const lengths=["","concise","balanced","detailed"],label=v=>v?v[0].toUpperCase()+v.slice(1):"Automatic";
 let eligible=false,epoch=null,openView=false,available=false,saved={},serial=0,working=false,controller=null;
 const selected=key=>key==="length"?lengths[Number(fields.length.value)]||null:fields[key].value||null;
 function syncButtons(){
  form.disabled=!available||working;
  for(const key of Object.keys(fields)){
   const current=saved[key]||null,choice=selected(key),card=fields[key].closest("[data-response-field]");
   card.querySelector("[data-saved-value]").textContent=current?"Saved across chats: "+label(current):"No preference saved";
   card.querySelector("[data-pref-save]").disabled=!available||working||choice===null||choice===current;
   card.querySelector("[data-pref-clear]").disabled=!available||working||current===null;
  }
  const length=label(selected("length"));view.querySelector("#responseLengthValue").textContent=length;fields.length.setAttribute("aria-valuetext",length);
  refresh.disabled=!eligible||working;
 }
 function setFields(values){
  saved={};for(const key of Object.keys(fields)){const value=typeof values?.[key]==="string"?values[key]:null;if(value)saved[key]=value;fields[key].value=key==="length"?String(Math.max(0,lengths.indexOf(value))):(value||"");}syncButtons();
 }
 function clear(){
  serial++;controller?.abort();controller=null;working=false;available=false;form.hidden=true;status.textContent="";setFields({});
 }
 function close(){openView=false;clear()}
 function reset(){close();eligible=false;epoch=null;tab.hidden=true;tab.disabled=true;syncButtons()}
 function sync(allowed,accountEpoch){
  if(epoch!==accountEpoch||eligible!==allowed){close();epoch=accountEpoch;eligible=allowed===true;}
  tab.hidden=!eligible;tab.disabled=!eligible;syncButtons();
 }
 async function request(body=null){
  if(!eligible||!openView||working||document.hidden)return;
  const priorSaved={...saved},unsaved=Object.fromEntries(Object.keys(fields).filter(key=>selected(key)!==(priorSaved[key]||null)).map(key=>[key,selected(key)]));
  const token=++serial;controller=new AbortController();working=true;syncButtons();status.textContent=body?"Saving your chosen preference…":"Checking your saved preferences…";
  try{
   const response=await fetch("/api/response-preferences",{method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",signal:controller.signal,...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
   const data=await response.json();if(token!==serial||!openView||!eligible)return;
   if(response.status===401||response.status===403){reset();status.textContent="Your account session needs verification again.";return;}
   if(!response.ok){const message=data.error||"Reply preferences are unavailable.";if(response.status===409){available=false;form.hidden=true;setFields({});}throw Error(message);}
   available=data.available===true;form.hidden=!available;
   if(!available){setFields({});status.textContent=data.state==="paused"?"Saved reply preferences are paused. Nothing was changed.":"Saved reply preferences are not yet enabled for this account.";return;}
   if(!data.preferences||typeof data.preferences!=="object")throw Error("Could not verify your saved preferences.");
   setFields(data.preferences);
   if(body)for(const [key,value] of Object.entries(unsaved))if(key!==body.key)fields[key].value=key==="length"?String(Math.max(0,lengths.indexOf(value))):(value||"");
   syncButtons();status.textContent=body?(body.value===null?"Saved preference cleared.":"Preference saved across chats."):"Choose a preference, then select Save to apply it across chats.";
  }catch(error){if(token===serial&&openView){available=false;form.hidden=true;setFields({});status.textContent=error.name==="AbortError"?"":String(error.message||"Reply preferences are unavailable.");}}
  finally{if(token===serial){working=false;controller=null;syncButtons();}}
 }
 for(const key of Object.keys(fields)){
  fields[key].addEventListener("input",syncButtons);
  fields[key].addEventListener("change",syncButtons);
  view.querySelector('[data-pref-save="'+key+'"]').addEventListener("click",()=>{const value=selected(key);if(available&&value&&value!==(saved[key]||null))request({key,value,expected:saved[key]||null})});
  view.querySelector('[data-pref-clear="'+key+'"]').addEventListener("click",()=>{if(available&&saved[key])request({key,value:null,expected:saved[key]})});
 }
 refresh.addEventListener("click",()=>request());
 function open(){if(!eligible)return;close();openView=true;request()}
 document.addEventListener("visibilitychange",()=>{if(document.hidden)clear();else if(openView&&eligible&&!panel.hidden&&!view.hidden)request()});
 window.addEventListener("pagehide",reset);
 const observer=new MutationObserver(()=>{if(openView&&(panel.hidden||view.hidden))close()});observer.observe(panel,{attributes:true,attributeFilter:["hidden"]});observer.observe(view,{attributes:true,attributeFilter:["hidden"]});
 return {open,close,reset,sync};
}
