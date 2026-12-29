/* Standalone member-only help. User wording stays on the device; only a fixed topic is submitted. */
(function(root){
"use strict";
const TOPICS={general:"Something else",signin:"Sign-in or trusted device",voice:"Voice or Awakening",animation:"Animation effects",chat:"Slow or failed AI reply",history:"Conversation history",projects:"Projects and saved notes",extension:"Browser extension",connection:"Connections and coding",website:"Website not working",issue:"Issue summary",status:"Service status"};
const ERRORS={"none":"Not specified","timeout":"Timeout or no response","voice-unavailable":"Voice unavailable","signin-repeat":"Repeated sign-in/device prompt","permission":"Permission denied","not-found":"Page or conversation unavailable","display":"Display or layout issue","other":"Other visible error"};
function classify(value){const t=String(value||"").toLowerCase();const rules=[["status",/\b(?:service status|check status|engine status|is (?:the )?(?:engine|ai) down)\b/],["signin",/\b(?:sign[ -]?in|log[ -]?in|trusted device|verification code|save (?:my |this )?device|password)\b/],["voice",/\b(?:voice|microphone|wake word|awakening|listening|speaker)\b/],["animation",/\b(?:animation|animations|motion|animate)\b/],["history",/\b(?:history|conversation missing|archiv\w+|lost chat|old chats?)\b/],["projects",/\b(?:project|projects|saved notes|memories|memory)\b/],["extension",/\b(?:extension|browser add-on)\b/],["connection",/\b(?:connection|connect|github|roblox|studio|commit)\b/],["chat",/\b(?:slow|timeout|timed out|failed reply|answer|response|reply|ai not responding)\b/],["website",/\b(?:website|site|page|layout|screen)\b/],["issue",/\b(?:report|ticket|summar\w+)\b/]];
 const matches=rules.filter(([,pattern])=>pattern.test(t));return matches.length===1?matches[0][0]:"general";
}
function mount({button,isMember,getMemberKey}){
 if(!button)return null;
 const doc=button.ownerDocument,dialog=doc.createElement("dialog");dialog.className="diamond-member-support";dialog.setAttribute("aria-label","DIAMOND SUPPORT");
 dialog.innerHTML='<header><h2>DIAMOND SUPPORT</h2><button type="button" data-close>Close</button></header><p data-context aria-live="polite"></p><p>Member help for DIAMOND websites and AI. Your typed question stays on this device; only the selected help topic is checked. Never enter passwords or verification codes.</p><div data-topics></div><form data-ask><label>Describe the issue<input maxlength="400" autocomplete="off" data-question></label><button>Get help</button></form><p data-answer aria-live="polite"></p><button type="button" data-report>Prepare issue summary</button><section data-summary hidden><p>Review your local report. Nothing is submitted or saved.</p><label>Category<select data-category></select></label><label>Visible error<select data-error></select></label><pre data-preview></pre><button type="button" data-copy>Copy summary</button><p data-copy-status aria-live="polite"></p></section>';
 const style=doc.createElement("style");style.textContent='.diamond-member-support{width:min(540px,calc(100vw - 30px));max-height:85vh;overflow:auto;background:var(--panel,#171513);color:var(--text,#ede2cf);border:1px solid #b79050;border-radius:18px;padding:18px;font:14px/1.5 system-ui;box-sizing:border-box}.diamond-member-support::backdrop{background:#0009}.diamond-member-support header,.diamond-member-support form{display:flex;gap:10px;align-items:center;justify-content:space-between}.diamond-member-support button,.diamond-member-support select,.diamond-member-support input{box-sizing:border-box;min-height:42px;border:1px solid #99834a;border-radius:8px;padding:8px;color:inherit;background:var(--bg,#151413);font:inherit}.diamond-member-support button{cursor:pointer}.diamond-member-support [data-topics]{display:flex;flex-wrap:wrap;gap:6px}.diamond-member-support label{display:block;margin:8px 0}.diamond-member-support form label{min-width:0;flex:1}.diamond-member-support input,.diamond-member-support select{display:block;width:100%}.diamond-member-support pre{white-space:pre-wrap;overflow-wrap:anywhere}.diamond-member-support [hidden]{display:none!important}';
 doc.head.append(style);doc.body.append(dialog);
 const el=n=>dialog.querySelector("[data-"+n+"]");
 const eligible=()=>isMember()===true&&Boolean(getMemberKey());let key="",epoch=0,controller=null,topic="general",health=null,site="diamondchat",watchdog=null;const sites=root.DiamondFleet?.sites||{};const validSite=value=>typeof value==="string"&&Object.hasOwn(sites,value)||value==="diamondchat";const siteName=value=>sites[value]?.name||"DIAMOND AI";
 function abort(){epoch++;controller?.abort();controller=null}
 function reset(){abort();topic="general";health=null;site="diamondchat";watchdog=null;el("context").textContent="Member help for DIAMOND AI.";el("question").value="";el("answer").textContent="Choose a topic or describe the problem.";el("summary").hidden=true;el("category").value="general";el("error").value="none";el("preview").textContent="";el("copy-status").textContent=""}
 function close(){reset();if(dialog.open)dialog.close()}
 function sync(){const next=eligible()?String(getMemberKey()):"";if(next!==key){close();key=next;}if(!next&&dialog.open)close()}
 function open({targetSite="diamondchat",diagnostic=null}={}){
  sync();if(!eligible()||!validSite(targetSite))return false;reset();site=targetSite;
  if(diagnostic?.site===site&&["reachable","recovered","needs-review"].includes(diagnostic.state)&&typeof diagnostic.checkedAt==="string"&&diagnostic.checkedAt.length<=40&&Number.isFinite(Date.parse(diagnostic.checkedAt)))watchdog={state:diagnostic.state,at:diagnostic.checkedAt};
  el("context").textContent="Member help for "+siteName(site)+(watchdog?". Watchdog public reachability: "+watchdog.state+" at "+watchdog.at+". No software repair or ticket verified.":"")+".";
  if(!dialog.open)dialog.showModal();
  if(watchdog){topic="website";el("answer").textContent="Watchdog supplied only the selected site and public reachability result. Choose Website not working for safe troubleshooting or Prepare issue summary for review."}
  return true;
 }
 async function ask(value){
  sync();if(!eligible()||!dialog.open||!Object.hasOwn(TOPICS,value))return;
  abort();controller=new AbortController();const stamp=epoch,expected=key;topic=value;el("answer").textContent="Checking…";el("summary").hidden=true;el("question").value="";
  try{const r=await root.fetch("/api/member-support",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({topic:value,...(site!=="diamondchat"?{site}:{})}),signal:controller.signal,cache:"no-store"});const d=await r.json();if(epoch!==stamp||key!==expected||!eligible()||!dialog.open)return;
   if(!r.ok)throw Error(d.error||"Support unavailable.");if(typeof d.answer!=="string"||d.topic!==value||d.ticketSubmitted!==false||(site!=="diamondchat"&&d.site!==site))throw Error("Could not verify this support response.");
   if(value==="status"&&["responded","unavailable"].includes(d.health)&&Number.isFinite(Date.parse(d.checkedAt)))health={state:d.health,at:d.checkedAt};
   el("answer").textContent=d.answer;
  }catch(e){if(epoch===stamp&&key===expected&&eligible()&&dialog.open)el("answer").textContent=e.name==="AbortError"?"":String(e.message||"Support unavailable. No ticket was submitted.").slice(0,300);}
 }
 function report(){const category=el("category").value,error=el("error").value;if(!Object.hasOwn(TOPICS,category)||!Object.hasOwn(ERRORS,error))return;el("preview").textContent= "DIAMOND SUPPORT — local issue summary\nWebsite: "+siteName(site)+"\nCategory: "+TOPICS[category]+"\nVisible error: "+ERRORS[error]+(watchdog?"\nWatchdog public reachability: "+watchdog.state+" ("+watchdog.at+")":"")+(health?"\nEngine endpoint: "+health.state+" ("+health.at+")":"\nEngine endpoint: not checked")+"\nNot submitted. No account details, typed questions or logs included.";}
 for(const [value,label] of Object.entries(TOPICS)){if(value==="issue"||value==="general")continue;const b=doc.createElement("button");b.type="button";b.textContent=label;b.onclick=()=>void ask(value);el("topics").append(b)}
 for(const [value,label] of Object.entries(TOPICS)){if(value==="status"||value==="issue")continue;const o=doc.createElement("option");o.value=value;o.textContent=label;el("category").append(o)}
 for(const [value,label] of Object.entries(ERRORS)){const o=doc.createElement("option");o.value=value;o.textContent=label;el("error").append(o)}
 el("ask").onsubmit=e=>{e.preventDefault();if(el("question").value.trim())void ask(classify(el("question").value))};
 el("report").onclick=()=>{if(!eligible()||!dialog.open)return;el("category").value=["status","issue"].includes(topic)?"general":topic;el("summary").hidden=false;el("copy-status").textContent="";report()};
 el("category").onchange=el("error").onchange=report;
 el("copy").onclick=async()=>{if(!eligible()||!dialog.open)return;const expected=key;try{await root.navigator.clipboard.writeText(el("preview").textContent);if(key===expected&&eligible()&&dialog.open)el("copy-status").textContent="Copied locally; no issue submitted."}catch{if(key===expected&&eligible()&&dialog.open)el("copy-status").textContent="Clipboard unavailable. Select the summary to copy it."}};
 el("close").onclick=close;dialog.addEventListener("cancel",e=>{e.preventDefault();close()});dialog.addEventListener("close",reset);
 button.addEventListener("click",()=>open());
 root.addEventListener("pagehide",close);sync();return Object.freeze({sync,close,open});
}
root.DiamondMemberSupport=Object.freeze({mount,classify});
})(globalThis);
