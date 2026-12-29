/* Base DIAMOND Live: isolated call context and explicit browser speech consent. */
(function(root){
"use strict";
const MAX_CALL_MS=5*60*60*1000, VERIFY_INTERVAL_MS=5*60*1000, VERIFY_TIMEOUT_MS=10000, MAX_LISTEN_MS=45000, MAX_REPLY_MS=45000, MAX_SPEAK_MS=90000, MAX_MESSAGE=4000;
const SESSION_UNAVAILABLE="SESSION_UNAVAILABLE",secureRetry="Secure DIAMOND account verification is temporarily unavailable. Tap Retry or End.";
const temporarySessionFailure=(status,data)=>status===503&&data?.ready===false&&data?.code===SESSION_UNAVAILABLE;
const voiceLimit=data=>({limited:true,...(data?.limitScope==="account"?{limitScope:"account",...(Number.isFinite(data.retryAfterMs)&&data.retryAfterMs>0&&data.retryAfterMs<=900000?{retryAfterMs:data.retryAfterMs}:{})}:data?.limitScope==="daily"?{limitScope:"daily"}:{})});
const voiceFailure=(status,data)=>temporarySessionFailure(status,data)?{code:SESSION_UNAVAILABLE}:status===429&&data?.code==="VOICE_LIMIT"?{code:"VOICE_LIMIT",...voiceLimit(data)}:status===503&&data?.code==="VOICE_BUSY"?{code:"VOICE_BUSY"}:{};
// Call-only context is held in a bounded, short-lived closure, never in the
// chat list, a conversation ID, localStorage, or an ordinary /api/chat fallback.
// The separate server endpoint must explicitly confirm its no-persistence
// contract before this client accepts even a generated reply/voice receipt.
function createEphemeralSession({fetchImpl=root.fetch?.bind(root),getContext=()=>null,getTimeZone=()=>"",onEntitlementLost=()=>{}}={}){
 let session=null,history=[],pending=null,staged=null,generation=0;
 const context=()=>getContext()||{};
 const validContext=c=>c.eligible===true&&typeof c.memberKey==="string"&&c.memberKey.length>0;
 function end(){
  generation++;session=null;history=[];staged=null;const old=pending;pending=null;old?.abort();
 }
 function start(){
  end();const c=context();if(!validContext(c))return false;
  session={memberKey:c.memberKey,ownerEpoch:c.ownerEpoch,workspaceEpoch:c.workspaceEpoch,generation};return true;
 }
 function current(at,controller){
  const c=context();return session===at&&generation===at.generation&&pending===controller&&!controller.signal.aborted&&validContext(c)&&c.memberKey===at.memberKey&&c.ownerEpoch===at.ownerEpoch&&c.workspaceEpoch===at.workspaceEpoch;
 }
 async function checkReady({signal}={}){
  const c=context();if(!validContext(c)||signal?.aborted||typeof fetchImpl!=="function")return false;
  const currentContext=()=>{const next=context();return !signal?.aborted&&validContext(next)&&next.memberKey===c.memberKey&&next.ownerEpoch===c.ownerEpoch&&next.workspaceEpoch===c.workspaceEpoch;};
  try{
   const r=await fetchImpl("/api/base-call-ready",{method:"POST",credentials:"same-origin",redirect:"error",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({expectedWorkspace:"member",expectedCharacter:"diamond",consent:"foreground-browser-speech-v1"}),signal});
   const data=await r.json().catch(()=>null);if(!currentContext())return false;
   if(r.status===401||r.status===403){onEntitlementLost();return false}
   if(temporarySessionFailure(r.status,data))return {ready:false,sessionUnavailable:true};
   if(r.status===503&&data?.ready===false&&data?.code==="VOICE_BUSY"&&data?.retryAfterMs===4000)return {ready:false,busy:true};
   if(r.status===429&&data?.ready===false&&data?.code==="VOICE_LIMIT")return {ready:false,...voiceLimit(data)};
   return r.ok&&data?.ready===true&&data?.workspace==="member"&&data?.character==="diamond"&&data?.conversationMode==="call"&&data?.persisted===false&&Number.isFinite(data?.validForMs)&&data.validForMs>0&&data.validForMs<=5000?{ready:true,validForMs:data.validForMs}:false;
  }catch{return false}
 }
 function remember(message,answer){
  history.push({role:"user",content:message.slice(0,2000)},{role:"assistant",content:answer.slice(0,2000)});
  // Drop complete older pairs, not a single dangling assistant/user turn.
  while(history.length>16||history.reduce((sum,item)=>sum+item.content.length,0)>12000)history.splice(0,2);
 }
 // The next context remembers only a confirmed full spoken reply.
 // A generated answer that was never heard (network error, speaker off,
 // interruption, truncated playback, or hangup) is discarded.
 function discard(token){if(staged?.token===token)staged=null;}
 function heard(token){
  const item=staged,c=context();
  if(!item||item.token!==token||session!==item.at||generation!==item.at.generation||!validContext(c)||c.memberKey!==item.at.memberKey||c.ownerEpoch!==item.at.ownerEpoch||c.workspaceEpoch!==item.at.workspaceEpoch){discard(token);return false;}
  staged=null;remember(item.message,item.answer);return true;
 }
 async function sendTurn(message,{signal}={}){
  const at=session,c=context();
  staged=null;
  if(!at||!validContext(c)||pending||signal?.aborted||c.memberKey!==at.memberKey||c.ownerEpoch!==at.ownerEpoch||c.workspaceEpoch!==at.workspaceEpoch)throw Error("Call session unavailable.");
  if(typeof message!=="string"||!message.trim()||message.length>MAX_MESSAGE||typeof fetchImpl!=="function")throw Error("Invalid spoken turn.");
  const controller=new AbortController();pending=controller;
  const abort=()=>controller.abort();signal?.addEventListener("abort",abort,{once:true});
  if(signal?.aborted)abort();
  try{
   if(!current(at,controller))throw new DOMException("Call cancelled.","AbortError");
   let deviceTimeZone="";try{deviceTimeZone=String(getTimeZone(message)||"").trim()}catch{}
   const payload={expectedWorkspace:"member",expectedCharacter:"diamond",consent:"foreground-browser-speech-v1",message,history:history.map(item=>({...item}))};
   if(deviceTimeZone&&deviceTimeZone.length<=100)payload.deviceTimeZone=deviceTimeZone;
   const r=await fetchImpl("/api/base-call-turn",{method:"POST",credentials:"same-origin",redirect:"error",cache:"no-store",headers:{"content-type":"application/json"},signal:controller.signal,body:JSON.stringify(payload)});
   const data=await r.json().catch(()=>null);
   if(!current(at,controller))throw new DOMException("Call cancelled.","AbortError");
   if(!r.ok){
    if(r.status===401||r.status===403)onEntitlementLost();
    throw Object.assign(Error("Call-only reply unavailable."),{status:r.status,...voiceFailure(r.status,data)});
   }
   // No compatibility fallback: a 200 response without both explicit
   // guarantees is not a call-only reply and must never be spoken or retained.
   if(data?.conversationMode!=="call"||data?.persisted!==false||data?.workspace!=="member"||data?.character!=="diamond"){
    if(data?.workspace==="guest"||data?.character==="royes")onEntitlementLost();
    throw Object.assign(Error("Call-only service could not be verified."),{status:409});
   }
   if(data.avatarAction||typeof data.answer!=="string"||!data.answer.trim()||data.answer.length>150)throw Error("No call-only answer returned.");
   const turnToken=Object.freeze({});staged={token:turnToken,at,message:message.slice(0,2000),answer:data.answer.slice(0,2000)};
   return {answer:data.answer,voice:data.voice??null,persona:data.character,turnToken,spokenReplyLimited:data.spokenReplyLimited===true,avatarAction:null};
  }finally{
   signal?.removeEventListener("abort",abort);
   if(pending===controller)pending=null;
  }
 }
 async function sendGreeting({signal}={}){
  const at=session,c=context();if(!at||!validContext(c)||pending||signal?.aborted||c.memberKey!==at.memberKey||c.ownerEpoch!==at.ownerEpoch||c.workspaceEpoch!==at.workspaceEpoch)throw Error("Call greeting unavailable.");
  const controller=new AbortController();pending=controller;const abort=()=>controller.abort();signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted)abort();
  try{
   if(!current(at,controller))throw new DOMException("Call cancelled.","AbortError");
   const r=await fetchImpl("/api/base-call-greeting",{method:"POST",credentials:"same-origin",redirect:"error",cache:"no-store",headers:{"content-type":"application/json"},signal:controller.signal,body:JSON.stringify({expectedWorkspace:"member",expectedCharacter:"diamond",consent:"foreground-browser-speech-v1"})});
   const data=await r.json().catch(()=>null);if(!current(at,controller))throw new DOMException("Call cancelled.","AbortError");
   if(!r.ok){if(r.status===401||r.status===403)onEntitlementLost();throw Object.assign(Error("Call greeting unavailable."),{status:r.status,...voiceFailure(r.status,data)})}
   if(data?.conversationMode!=="call"||data?.persisted!==false||data?.workspace!=="member"||data?.character!=="diamond"||data?.spokenReplyLimited!==false||!data.voice||data.voice.hasMore!==false||data.voice.chunks?.length!==1)throw Object.assign(Error("Call greeting could not be verified."),{status:409});
   return data.voice;
  }finally{signal?.removeEventListener("abort",abort);if(pending===controller)pending=null}
 }
 return Object.freeze({start,end,checkReady,sendTurn,sendGreeting,heard,discard});
}

function mount({anchor,context,verifySession,getTimeZone,stopOtherVoice,onActive=()=>{},host=root}={}){
 if(!anchor||typeof context!=="function"||typeof verifySession!=="function"||typeof root.DiamondRoyceCall?.createController!=="function")return null;
 const doc=anchor.ownerDocument;
 const trigger=doc.createElement("button");trigger.type="button";trigger.className="diamond-base-live-launch";trigger.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12h1m3-4v8m4-12v16m4-15v14m4-11v8m3-4h1"/></svg>';trigger.setAttribute("aria-label","Start live voice call with DIAMOND");trigger.title="Start a private foreground DIAMOND voice call";trigger.setAttribute("aria-haspopup","dialog");trigger.hidden=true;anchor.append(trigger);
 const dialog=doc.createElement("dialog");dialog.className="diamond-base-live-dialog";dialog.setAttribute("aria-label","DIAMOND Live voice call");
 const title=doc.createElement("h2");title.textContent="DIAMOND Live";
 const disclosure=doc.createElement("p");disclosure.id="diamond-base-live-disclosure";disclosure.textContent="Start a foreground two-way voice conversation. Your browser’s speech service may process microphone audio; DIAMOND sends only final recognized text and generated replies, not raw microphone audio. Call context is temporary and not added to chat history. End or leave this visible page to stop.";
 const status=doc.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const controls=doc.createElement("div");controls.className="diamond-base-live-controls";
 const button=(label)=>{const el=doc.createElement("button");el.type="button";el.textContent=label;controls.append(el);return el};
 const start=button("Start Live"),mic=button("Mute"),speaker=button("Speaker on"),resume=button("Continue"),retry=button("Retry"),play=button("Play DIAMOND"),interrupt=button("Interrupt"),end=button("End");
 start.setAttribute("aria-describedby",disclosure.id);
 const close=button("Close");dialog.append(title,disclosure,status,controls);doc.body.append(dialog);
 const eligible=()=>context()?.eligible===true;
 const session=createEphemeralSession({getContext:context,getTimeZone,onEntitlementLost:()=>controller?.end("Verified ordinary DIAMOND account access ended.")});
 let wasActive=false,controller=null;
 const ordinary=(text)=>String(text||"").replace(/ROYES/g,"DIAMOND").replace(/verified Premium access/g,"verified DIAMOND ID member access").replace(/Premium session/g,"DIAMOND session").replace(/Tap Play DIAMOND to hear her/g,"Tap Play DIAMOND to hear the reply");
 const player=options=>root.DiamondNeuralVoice.play({...options,persona:"diamond"});
 controller=root.DiamondRoyceCall.createController({host,doc,isEligible:eligible,getMemberKey:()=>context()?.memberKey||"",canStart:()=>eligible()&&context()?.canStart===true,
  verifySession,verifyVoiceReadiness:options=>session.checkReady(options),sendGreeting:options=>session.sendGreeting(options),sendTurn:(message,options)=>session.sendTurn(message,options),
  stopOtherVoice,allowTemporaryDeviceVoice:false,neuralPlayer:typeof root.DiamondNeuralVoice?.play==="function"?player:undefined,onTurnHeard:token=>session.heard(token),onTurnDiscarded:token=>session.discard(token),
  onState:s=>{
   trigger.hidden=!s.eligible||s.active;anchor.hidden=trigger.hidden;
   if(s.active!==wasActive){wasActive=s.active;if(s.active){if(!session.start())throw Error("Call context unavailable.")}else session.end();onActive(s.active);}
   start.hidden=s.active;start.disabled=!s.supported||!s.canStart;close.hidden=s.active;disclosure.hidden=s.active;
   end.hidden=!s.active;mic.hidden=!s.active||!s.microphoneStarted;speaker.hidden=!s.active||!s.microphoneStarted;
   mic.textContent=s.muted?"Unmute":"Mute";mic.setAttribute("aria-pressed",String(s.muted));speaker.textContent=s.speaker?"Speaker on":"Speaker off";speaker.setAttribute("aria-pressed",String(s.speaker));
   resume.hidden=!s.active||s.phase!=="paused"||s.muted||!s.speaker;retry.hidden=!s.active||s.phase!=="voice-offline";play.hidden=!s.active||s.phase!=="playback-blocked";interrupt.hidden=!s.active||!["speaking","preparing-voice"].includes(s.phase);
   status.textContent=!s.supported?"Voice calls are unavailable in this browser. You can still type.":ordinary(s.note)||"Ready to check the approved voice service.";
   if(!s.eligible&&dialog.open)dialog.close();
  }});
 trigger.addEventListener("click",event=>{if(!event.isTrusted||!eligible()||doc.hidden)return;controller.sync();if(!dialog.open)dialog.showModal()});
 start.addEventListener("click",event=>{if(event.isTrusted&&dialog.open)controller.start({userGesture:true})});
 mic.addEventListener("click",event=>{if(event.isTrusted)controller.toggleMute()});speaker.addEventListener("click",event=>{if(event.isTrusted)controller.toggleSpeaker()});
 resume.addEventListener("click",event=>{if(event.isTrusted)controller.resume({userGesture:true})});retry.addEventListener("click",event=>{if(event.isTrusted)controller.retry()});play.addEventListener("click",event=>{if(event.isTrusted)controller.playBlocked({userGesture:true})});
 interrupt.addEventListener("click",event=>{if(event.isTrusted)controller.interrupt()});
 const finish=()=>{controller.end();session.end();if(dialog.open)dialog.close()};
 end.addEventListener("click",finish);close.addEventListener("click",finish);dialog.addEventListener("close",()=>{controller.end();session.end()});dialog.addEventListener("cancel",event=>{event.preventDefault();finish()});
 controller.sync();
 return Object.freeze({get active(){return controller.state().active},sync:()=>controller.sync(),end:finish,destroy(){finish();controller.destroy();dialog.remove();trigger.remove()}});
}
root.DiamondBaseLive=Object.freeze({version:1,createEphemeralSession,mount});
})(globalThis);
