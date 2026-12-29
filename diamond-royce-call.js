/* Premium ROYES foreground browser voice call. Browser speech services, not PSTN or background recording. */
(function(root){
"use strict";
const MAX_CALL_MS=5*60*60*1000, VERIFY_INTERVAL_MS=5*60*1000, VERIFY_TIMEOUT_MS=10000, MAX_LISTEN_MS=45000, MAX_REPLY_MS=45000, MAX_SPEAK_MS=90000, MAX_MESSAGE=4000, CAPTURE_PROOF_MS=8000, CAPTURE_PROOF_RETRIES=2;
const SESSION_UNAVAILABLE="SESSION_UNAVAILABLE",secureRetry="Secure DIAMOND account verification is temporarily unavailable. Tap Retry or End.";
const temporarySessionFailure=(status,data)=>status===503&&data?.ready===false&&data?.code===SESSION_UNAVAILABLE;
const voiceLimit=data=>({limited:true,...(data?.limitScope==="account"?{limitScope:"account",...(Number.isFinite(data.retryAfterMs)&&data.retryAfterMs>0&&data.retryAfterMs<=900000?{retryAfterMs:data.retryAfterMs}:{})}:data?.limitScope==="daily"?{limitScope:"daily"}:{})});
const voiceFailure=(status,data)=>temporarySessionFailure(status,data)?{code:SESSION_UNAVAILABLE}:status===429&&data?.code==="VOICE_LIMIT"?{code:"VOICE_LIMIT",...voiceLimit(data)}:status===503&&data?.code==="VOICE_BUSY"?{code:"VOICE_BUSY"}:{};
// Call-only context is held in a bounded, short-lived closure, never in the
// chat list, a conversation ID, localStorage, or an ordinary /api/chat fallback.
// The separate server endpoint must explicitly confirm its no-persistence
// contract before this client accepts even a generated reply/voice receipt.
function createEphemeralSession({fetchImpl=root.fetch?.bind(root),getContext=()=>null,getTimeZone=()=>"",getAvatarActionVersion=()=>null,onEntitlementLost=()=>{}}={}){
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
   const r=await fetchImpl("/api/call-ready",{method:"POST",credentials:"same-origin",redirect:"error",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({expectedWorkspace:"member",expectedCharacter:"royes"}),signal});
   const data=await r.json().catch(()=>null);if(!currentContext())return false;
   if(r.status===401||r.status===403){onEntitlementLost();return false}
   if(temporarySessionFailure(r.status,data))return {ready:false,sessionUnavailable:true};
   if(r.status===503&&data?.ready===false&&data?.code==="VOICE_BUSY"&&data?.retryAfterMs===4000)return {ready:false,busy:true};
   if(r.status===429&&data?.ready===false&&data?.code==="VOICE_LIMIT")return {ready:false,...voiceLimit(data)};
   return r.ok&&data?.ready===true&&data?.workspace==="member"&&data?.character==="royes"&&data?.conversationMode==="call"&&data?.persisted===false&&Number.isFinite(data?.validForMs)&&data.validForMs>0&&data.validForMs<=5000?{ready:true,validForMs:data.validForMs}:false;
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
   const payload={expectedWorkspace:"member",expectedCharacter:"royes",message,history:history.map(item=>({...item}))};
   if(deviceTimeZone&&deviceTimeZone.length<=100)payload.deviceTimeZone=deviceTimeZone;
   const avatarVersion=getAvatarActionVersion();if(avatarVersion===1||avatarVersion===2||avatarVersion===3||avatarVersion===4)payload.avatarActionVersion=avatarVersion;
   const r=await fetchImpl("/api/call-turn",{method:"POST",credentials:"same-origin",redirect:"error",cache:"no-store",headers:{"content-type":"application/json"},signal:controller.signal,body:JSON.stringify(payload)});
   const data=await r.json().catch(()=>null);
   if(!current(at,controller))throw new DOMException("Call cancelled.","AbortError");
   if(!r.ok){
    if(r.status===401||r.status===403)onEntitlementLost();
    throw Object.assign(Error("Call-only reply unavailable."),{status:r.status,...voiceFailure(r.status,data)});
   }
   // No compatibility fallback: a 200 response without both explicit
   // guarantees is not a call-only reply and must never be spoken or retained.
   if(data?.conversationMode!=="call"||data?.persisted!==false||data?.workspace!=="member"||data?.character!=="royes"){
    if(data?.workspace==="guest"||data?.character==="diamond")onEntitlementLost();
    throw Object.assign(Error("Call-only service could not be verified."),{status:409});
   }
   if(typeof data.answer!=="string"||!data.answer.trim()||data.answer.length>16000)throw Error("No call-only answer returned.");
   const turnToken=Object.freeze({});staged={token:turnToken,at,message:message.slice(0,2000),answer:data.answer.slice(0,2000)};
   return {answer:data.answer,voice:data.voice??null,persona:data.character,turnToken,spokenReplyLimited:data.spokenReplyLimited===true,avatarAction:data.avatarAction??null};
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
   const r=await fetchImpl("/api/call-greeting",{method:"POST",credentials:"same-origin",redirect:"error",cache:"no-store",headers:{"content-type":"application/json"},signal:controller.signal,body:JSON.stringify({expectedWorkspace:"member",expectedCharacter:"royes"})});
   const data=await r.json().catch(()=>null);if(!current(at,controller))throw new DOMException("Call cancelled.","AbortError");
   if(!r.ok){if(r.status===401||r.status===403)onEntitlementLost();throw Object.assign(Error("Call greeting unavailable."),{status:r.status,...voiceFailure(r.status,data)})}
   if(data?.conversationMode!=="call"||data?.persisted!==false||data?.workspace!=="member"||data?.character!=="royes"||data?.spokenReplyLimited!==false||!data.voice||data.voice.hasMore!==false||data.voice.chunks?.length!==1)throw Object.assign(Error("Call greeting could not be verified."),{status:409});
   return data.voice;
  }finally{signal?.removeEventListener("abort",abort);if(pending===controller)pending=null}
 }
 return Object.freeze({start,end,checkReady,sendTurn,sendGreeting,heard,discard});
}
function createController({host=root,doc=host.document,Recognition=host.SpeechRecognition||host.webkitSpeechRecognition,synthesis=host.speechSynthesis,Utterance=host.SpeechSynthesisUtterance,isEligible=()=>false,getMemberKey=()=>"",canStart=()=>true,verifySession=null,verifyVoiceReadiness=null,neuralPlayer=root.DiamondNeuralVoice?.play,primeAudio=root.DiamondNeuralVoice?.prepare,allowTemporaryDeviceVoice=false,autoRearmEmpty=false,recoverReplyTimeout=false,directLiveMode=()=>false,directPhoneMode=()=>false,serverValidatedTurn=false,selectAudioOutput=root.DiamondNeuralVoice?.selectOutput,getAudioOutputState=root.DiamondNeuralVoice?.outputState,validateAudioOutput=root.DiamondNeuralVoice?.validateOutput,releaseAudioOutput=root.DiamondNeuralVoice?.releaseOutput,drainOnMute=false,persistVisibleIntent=false,onMediaElement=()=>{},sendGreeting=null,sendTurn=async()=>{throw Error("ROYES is unavailable.")},stopOtherVoice=()=>{},onState=()=>{},onPlayback=()=>{},onSpeechBoundary=()=>{},onTurnHeard=()=>{},onTurnDiscarded=()=>{},onAvatarAction=()=>{},onAvatarCancel=()=>{},schedule=(fn,ms)=>host.setTimeout(fn,ms),clear=id=>host.clearTimeout(id)}={}){
 const supported=typeof Recognition==="function"&&typeof neuralPlayer==="function"&&typeof verifyVoiceReadiness==="function";
 let textFocus=false,textToken=null,textShouldResume=false;let audioRoute="system",audioChoicePending=false;let active=false,session=0,member="",blockedMember="",muted=false,speaker=true,phase="idle",note="",recognition=null,speech=null,neuralSpeech=null,neuralMedia=null,resumePlayback=null,turnToken=null,turnLimited=false,request=null,requestSubmitted=false,callTimer=null,listenTimer=null,replyTimer=null,speechTimer=null,verifyTimer=null,verifyTimeout=null,verifying=null,readyExpires=-Infinity,readyMember="",readinessPending=null,readyRetryTimer=null,microphoneStarted=false,greetingAttempted=false,initialPermissionGranted=false,emptyRestarts=0,rearmTimer=null,drainRecognition=null,drainTimer=null,pendingSpoken=false,captureConfirmed=false,visibilityPaused=false,awaitingCaptureProof=false,captureProofRetries=0,captureProofBlocked=false,captureProofTimer=null;
 const entitled=()=>isEligible()===true&&String(getMemberKey()||"")!=="";
 const valid=()=>active&&entitled()&&String(getMemberKey()||"")===member&&!doc?.hidden;
 const state=()=>Object.freeze({supported,active,muted,speaker,textFocus,textPending:!!textToken,audioRoute:directPhoneMode()?audioRoute:"system",phase,note,microphoneStarted,eligible:entitled(),canStart:canStart()===true&&String(getMemberKey()||"")!==blockedMember});
 const render=()=>onState(state());
 function update(next,message){phase=next;note=message;render()}
 function clearCaptureProof(){if(captureProofTimer!==null){clear(captureProofTimer);captureProofTimer=null}}
 function stopRecognition(){clearCaptureProof();drainRecognition=null;if(drainTimer!==null){clear(drainTimer);drainTimer=null}if(rearmTimer!==null){clear(rearmTimer);rearmTimer=null}const rec=recognition;recognition=null;if(listenTimer!==null){clear(listenTimer);listenTimer=null}if(rec){rec.onstart=rec.onresult=rec.onerror=rec.onend=rec.onaudiostart=rec.onsoundstart=rec.onspeechstart=null;try{rec.abort()}catch{}}}
 function discardTurn(){const token=turnToken;turnToken=null;turnLimited=false;if(token!==null)try{onTurnDiscarded(token)}catch{}}
 function heardTurn(){const token=turnToken;turnToken=null;turnLimited=false;if(token!==null)try{onTurnHeard(token)}catch{}}
 function stopSpeech({keepAvatar=false}={}){if(!keepAvatar)try{onAvatarCancel()}catch{}resumePlayback=null;discardTurn();const pending=neuralSpeech;neuralSpeech=null;if(pending)pending.abort();if(neuralMedia){neuralMedia=null;try{onMediaElement(null)}catch{}}const u=speech;speech=null;try{onPlayback(false)}catch{}if(speechTimer!==null){clear(speechTimer);speechTimer=null}if(u){u.onstart=u.onend=u.onerror=u.onboundary=null;try{synthesis.cancel()}catch{}}}
 function stopRequest(){const controller=request;request=null;requestSubmitted=false;pendingSpoken=false;if(replyTimer!==null){clear(replyTimer);replyTimer=null}if(controller)controller.abort()}
 const now=()=>host.performance?.now?.()??Date.now();
 const freshReady=()=>readyMember===String(getMemberKey()||"")&&now()<readyExpires;
 function clearReadiness(){if(readyRetryTimer!==null){clear(readyRetryTimer);readyRetryTimer=null}readyExpires=-Infinity;readyMember="";const pending=readinessPending;readinessPending=null;pending?.controller.abort();}
 async function requestReady({force=false,signal}={}){
  if(!entitled()||doc?.hidden||signal?.aborted)return false;
  if(!force&&freshReady())return true;
  const owner=String(getMemberKey());
  if(!force&&readinessPending?.owner===owner)return readinessPending.promise;
  clearReadiness();
  const controller=new AbortController(),abort=()=>controller.abort();
  signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted)abort();
  const pending={owner,controller,promise:null};readinessPending=pending;const started=now();
  let timer;
  pending.promise=(async()=>{
   try{
    const timeout=new Promise(resolve=>{timer=schedule(()=>{controller.abort();resolve(false)},VERIFY_TIMEOUT_MS)});
    const ok=await Promise.race([Promise.resolve().then(()=>verifyVoiceReadiness({signal:controller.signal})).catch(()=>false),timeout]);
    if(readinessPending!==pending||controller.signal.aborted||!entitled()||doc?.hidden||String(getMemberKey())!==owner)return false;
    if(ok?.busy===true)return "busy";if(ok?.limited===true)return ok;if(ok?.sessionUnavailable===true)return "session-unavailable";
    if(ok?.ready===true&&Number.isFinite(ok.validForMs)&&ok.validForMs>0&&ok.validForMs<=5000&&now()<started+ok.validForMs){readyMember=owner;readyExpires=started+ok.validForMs;return true}
    return false;
   }finally{if(timer!==undefined)clear(timer);signal?.removeEventListener("abort",abort);if(readinessPending===pending)readinessPending=null}
  })();
  return pending.promise;
 }
 function prepare(){if(!active&&supported&&entitled()&&!doc?.hidden)void requestReady();return supported&&entitled()}
 function limitMessage(detail){const ms=detail?.retryAfterMs;if(detail?.limitScope==="account"){const n=Number.isFinite(ms)&&ms>0&&ms<=900000?Math.max(1,Math.ceil(ms/60000)):null;return "Voice reached its account limit. "+(n!==null?"Try again in about "+n+" minute"+(n===1?"":"s")+".":"Try again within 15 minutes.")+" You can still type or end the call."}if(detail?.limitScope==="daily")return "DIAMOND's daily approved voice limit has been reached. It resets at midnight UTC (00:00 UTC). You can still type.";return "Voice reached its usage limit. You can still type. Tap Retry later or End."}
 function voiceOffline(message="ROYES voice is offline. Tap Retry or End."){if(!ensure())return;clearReadiness();stopRecognition();stopSpeech();stopRequest();update("voice-offline",message)}
 function waitForReady({force=false,retryOnce=false,attempt=0}={}){
  if(!ensure()||muted||!speaker)return false;
  const current=session;update("checking-voice","Checking approved ROYES voice…");
  void requestReady({force}).then(ok=>{
   if(current!==session||!ensure()||muted||!speaker)return;
   if(ok!==true){
    if(ok?.limited===true){voiceOffline(limitMessage(ok));return}
    // Fresh connector but no offer: wait boundedly through its next poll.
    // A genuine offline result still fails closed; no microphone while busy.
    if((ok==="busy"&&attempt<3)||((!ok&&retryOnce||ok==="session-unavailable")&&attempt===0)){const wait=ok==="busy"?[2000,4000,6000][attempt]:1500;update("checking-voice",ok==="session-unavailable"?"Secure DIAMOND account verification is reconnecting…":"ROYES voice is connecting…");readyRetryTimer=schedule(()=>{readyRetryTimer=null;if(current===session&&ensure()&&!muted&&speaker)waitForReady({force:true,attempt:attempt+1})},wait);return}
    voiceOffline(ok==="session-unavailable"?secureRetry:ok==="busy"?"ROYES voice is busy right now. Tap Retry or End.":"ROYES voice is offline. Tap Retry or End.");return
   }
   // Initial capture always retains a fresh, explicit browser user gesture.
   // A profile preflight normally makes the first Call click sufficient;
   // an asynchronous readiness result cannot grant microphone permission.
   if(!microphoneStarted&&!initialPermissionGranted&&(greetingAttempted||typeof sendGreeting!=="function")){update("paused","ROYES voice is ready. Tap the microphone to start listening.");return}
   listen();
  });
  return false;
 }
 function stopVerification(){
  if(verifyTimer!==null){clear(verifyTimer);verifyTimer=null}
  if(verifyTimeout!==null){clear(verifyTimeout);verifyTimeout=null}
  const check=verifying;verifying=null;if(check)check.abort();
 }
 function scheduleVerification(){
  if(typeof verifySession!=="function"||!ensure())return;
  verifyTimer=schedule(()=>{verifyTimer=null;void checkSession()},VERIFY_INTERVAL_MS);
 }
 async function checkSession(){
  if(!ensure()||typeof verifySession!=="function"||verifying)return;
  const current=session,check=new AbortController();verifying=check;
  verifyTimeout=schedule(()=>{if(verifying===check)end("Secure call verification timed out. Start a new call to reconnect.")},VERIFY_TIMEOUT_MS);
  try{
   const stillValid=await verifySession({signal:check.signal});
   if(verifying!==check||current!==session||!active)return;
   if(stillValid!==true){blockedMember=member;end("Your verified Premium session ended. Sign in again before calling.");return}
   if(!ensure())return;
   stopVerification();scheduleVerification();
  }catch{if(verifying===check&&current===session)end("The secure connection could not be verified. Start a new call to reconnect.")}
 }
 function end(message="Call ended."){
  const wasActive=active;active=false;textFocus=false;textToken=null;textShouldResume=false;audioRoute="system";audioChoicePending=false;session++;member="";muted=false;speaker=true;microphoneStarted=false;greetingAttempted=false;initialPermissionGranted=false;emptyRestarts=0;captureConfirmed=false;visibilityPaused=false;awaitingCaptureProof=false;captureProofRetries=0;captureProofBlocked=false;clearReadiness();
  if(callTimer!==null){clear(callTimer);callTimer=null}stopRecognition();stopSpeech();stopRequest();stopVerification();if(wasActive&&directPhoneMode())try{releaseAudioOutput?.()}catch{}
  update("idle",wasActive?message:note);
 }
 function ensure(){if(valid())return true;if(active&&visibilityPaused&&doc?.hidden&&entitled()&&String(getMemberKey())===member)return false;if(active)end("Call ended because this page or Premium session changed.");return false}
 function pause(message){if(!ensure())return;stopRecognition();update(muted?"muted":"paused",muted?"Microphone muted.":message)}
 function rearmEmpty(message,started,elapsed=0){
  if(!ensure())return;stopRecognition();
  if(persistVisibleIntent&&elapsed>=2000)emptyRestarts=0;
  if(autoRearmEmpty&&started&&microphoneStarted&&!muted&&speaker&&emptyRestarts<(persistVisibleIntent?3:1)){emptyRestarts++;const at=session;update("connecting","Listening again… No speech was sent.");rearmTimer=schedule(()=>{rearmTimer=null;if(at===session&&ensure()&&!muted&&speaker)listen()},350*2**(emptyRestarts-1));return}
  pause(message);
 }
 // A recognizer can report start after media playback yet never deliver any
 // audio, result, error or end callbacks (notably observed on some WebKit
 // implementations). Require a native capture signal, then bound fresh
 // retries; never replay prior audio or dispatch a model request from this path.
 function recoverCaptureProof(){
  if(!ensure()||muted||!speaker||!awaitingCaptureProof)return;stopRecognition();
  if(captureProofRetries>=CAPTURE_PROOF_RETRIES){captureProofBlocked=true;pause("Microphone could not reconnect after audio playback. Tap the microphone to resume.");return}
  captureProofRetries++;const at=session;update("connecting","Reconnecting microphone after audio playback…");
  rearmTimer=schedule(()=>{rearmTimer=null;if(at===session&&ensure()&&!muted&&speaker&&awaitingCaptureProof)listen()},350*2**(captureProofRetries-1));
 }
 function nextTurn({afterGreeting=false}={}){if(!ensure())return false;if(muted){update("muted","Microphone muted.");return false}if(directLiveMode()&&(textFocus||textToken)){textShouldResume=true;update("text-entry","Microphone paused while typing or waiting for a typed reply.");return false}if(!speaker){pause("Spoken replies are off. Turn playback on to resume.");return false}if(afterGreeting&&!freshReady())return waitForReady({retryOnce:true});return listen()}
 function listen({userGesture=false}={}){
  if(!ensure()||muted||!speaker||recognition||rearmTimer!==null||request||speech||neuralSpeech)return false;if(directLiveMode()&&(textFocus||textToken)){textShouldResume=true;update("text-entry","Microphone paused while typing or waiting for a typed reply.");return false}
  if(captureProofBlocked){pause("Microphone could not reconnect after audio playback. Tap the microphone to resume.");return false}
  if(!((directLiveMode()===true||directPhoneMode()===true)&&(microphoneStarted||userGesture===true&&host.navigator?.userActivation?.isActive!==false))&&!freshReady())return waitForReady();
  if(!greetingAttempted&&typeof sendGreeting==="function"&&(!directPhoneMode()||captureConfirmed)){if(!freshReady())return waitForReady();void greet();return false}
  if(!microphoneStarted&&!initialPermissionGranted&&(userGesture!==true||host.navigator?.userActivation?.isActive===false)){update("paused","ROYES voice is ready. Tap the microphone to start listening.");return false}
  const wasStarted=microphoneStarted;
  let rec,recognitionStarted=false,startedAt=0,draining=false,lastInterim="",lastInterimIndex=-1,stableInterim="",stableIndex=-1;const current=session,final=new Map();
  try{
   rec=new Recognition();recognition=rec;rec.continuous=false;rec.interimResults=true;rec.lang=host.navigator?.language||"en-US";
   const currentRec=()=>recognition===rec&&current===session&&ensure()&&(!muted||draining);
   const finalText=()=>[...final.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1]).filter(Boolean).join(" ").trim();
   const finishDrain=()=>{if(!draining||recognition!==rec||current!==session||!ensure())return;draining=false;let text=finalText();if(stableInterim&&stableIndex>=0&&!final.has(stableIndex))text=(text+" "+stableInterim).trim();stopRecognition();if(text&&text.length<=MAX_MESSAGE){emptyRestarts=0;void submit(text,{beforeMute:true})}else if(muted)update("muted",text?"Microphone muted. Buffered speech was too long; nothing was sent.":"Microphone muted. The browser returned no complete buffered speech.");else nextTurn()};
   drainRecognition=()=>{if(!drainOnMute||recognition!==rec||current!==session||!recognitionStarted||typeof rec.stop!=="function")return false;draining=true;clearCaptureProof();if(listenTimer!==null){clear(listenTimer);listenTimer=null}update("muted","Microphone muted · finishing buffered speech");drainTimer=schedule(finishDrain,1200);try{rec.stop()}catch{finishDrain()}return true};
   const confirmCapture=()=>{if(!currentRec()||draining)return;clearCaptureProof();awaitingCaptureProof=false;captureProofRetries=0;captureProofBlocked=false;captureConfirmed=true;if(directPhoneMode()&&!greetingAttempted&&typeof sendGreeting==="function"){stopRecognition();waitForReady();return}update("listening","Listening… Speak to ROYES.")};
   rec.onstart=()=>{if(currentRec()&&!draining){recognitionStarted=true;startedAt=now();if(awaitingCaptureProof)update("connecting","Checking microphone after audio playback…");else if(directPhoneMode()&&!greetingAttempted&&typeof sendGreeting==="function")update("connecting","Connecting your microphone…");else confirmCapture()}};
   rec.onaudiostart=rec.onsoundstart=rec.onspeechstart=confirmCapture;
   rec.onresult=event=>{
    if(!currentRec())return;if(!draining)confirmCapture();if(!currentRec())return;
    let interim="",interimIndex=-1;for(let i=event.resultIndex||0;i<event.results.length;i++){const item=event.results[i],value=String(item?.[0]?.transcript||"").trim();if(item?.isFinal)final.set(i,value);else if(!draining&&value){interim=value;interimIndex=i}}
    if(!draining){stableInterim=interim&&interim===lastInterim&&interimIndex===lastInterimIndex?interim:"";stableIndex=stableInterim?interimIndex:-1;lastInterim=interim;lastInterimIndex=interimIndex;if(!final.size)update("listening","Listening…")}
   };
   rec.onerror=event=>{
    if(!currentRec())return;
    const denied=["not-allowed","service-not-allowed","audio-capture"].includes(event.error);
    if(denied){end("Microphone permission or access is unavailable. Check browser settings, or use text.");return}
    if(draining){finishDrain();return}
    if(awaitingCaptureProof)confirmCapture();
    if(event.error==="no-speech"||(persistVisibleIntent&&event.error==="network")){rearmEmpty("Speech recognition paused. Tap Continue when ready.",recognitionStarted,event.error==="network"?0:now()-startedAt);return}
    pause(event.error==="network"?"Speech recognition lost its connection. Nothing was sent. Tap Continue to reconnect.":"Microphone stopped. Tap Continue to try again.");
   };
   rec.onend=()=>{
    if(!currentRec())return;
    if(draining){finishDrain();return}if(awaitingCaptureProof)confirmCapture();const text=finalText();
    stopRecognition();
    if(!text){rearmEmpty("No speech heard. Tap Continue when ready.",recognitionStarted,now()-startedAt);return}
    if(text.length>MAX_MESSAGE){pause("That spoken turn was too long. Tap Continue and try a shorter message.");return}
    emptyRestarts=0;void submit(text);
   };
   if(!microphoneStarted&&typeof sendGreeting!=="function"&&typeof primeAudio==="function")try{primeAudio()}catch{}
   update("connecting","Requesting microphone access…");microphoneStarted=true;rec.start();
   if(persistVisibleIntent&&awaitingCaptureProof&&recognition===rec)captureProofTimer=schedule(()=>{captureProofTimer=null;if(currentRec()&&!draining&&awaitingCaptureProof)recoverCaptureProof()},CAPTURE_PROOF_MS);
   // Bound each utterance. Timeout discards partial speech rather than sending it.
   if(recognition===rec)listenTimer=schedule(()=>{if(recognition===rec){if(persistVisibleIntent&&recognitionStarted)rearmEmpty("Listening paused. Tap Continue.",true,now()-startedAt);else pause("Listening timed out. Tap Continue when ready.")}},MAX_LISTEN_MS);
   return true;
  }catch{microphoneStarted=wasStarted;stopRecognition();pause("Microphone could not start. Tap Continue to try again.");return false}
 }
 async function submit(text,{beforeMute=false}={}){
  if(!ensure()||directLiveMode()&&(textFocus||textToken)||muted&&!(drainOnMute&&beforeMute)||!speaker||request||speech||neuralSpeech)return;
  const current=session,controller=new AbortController();request=controller;requestSubmitted=false;pendingSpoken=true;
  update("checking-voice","Checking approved ROYES voice…");
  replyTimer=schedule(()=>{if(request===controller&&current===session){recoverReplyTimeout?voiceOffline(requestSubmitted?"ROYES did not reply in time. Your spoken turn will not be replayed. Tap Retry or End.":"Voice connection timed out before sending. Tap Retry or End."):end("ROYES did not reply in time. The call ended; start a new call to retry.")}},MAX_REPLY_MS);
  try{
   // The same-origin call-turn endpoint authenticates and checks relay availability before Core.
   // Only the pinned production Live Voice adapter opts into avoiding the redundant client RTT.
   const ready=directLiveMode()===true&&serverValidatedTurn===true?true:await requestReady({force:true,signal:controller.signal});
   if(request!==controller||current!==session||!ensure())return;
   if(muted&&!drainOnMute){stopRequest();update("muted","Microphone muted.");return}
   if(ready!==true){voiceOffline(ready==="session-unavailable"?"Secure DIAMOND account verification is temporarily unavailable. No spoken turn was sent. Tap Retry or End.":ready?.limited===true?limitMessage(ready):ready==="busy"?"ROYES voice is temporarily busy. Tap Retry or End.":undefined);return}
   update("thinking","Connected · preparing spoken reply");requestSubmitted=true;
   const reply=await sendTurn(text,{signal:controller.signal});
   const answer=typeof reply==="string"?reply:reply?.answer,voice=typeof reply==="object"?reply?.voice:null;
   if(request!==controller||current!==session||!ensure())return;
   // The relay offer may have been consumed by this receipt. Never restart capture against its prior readiness.
   clearReadiness();
   if(replyTimer!==null){clear(replyTimer);replyTimer=null}request=null;requestSubmitted=false;pendingSpoken=false;turnToken=typeof reply==="object"&&reply?.turnToken?reply.turnToken:null;turnLimited=typeof reply==="object"&&reply?.spokenReplyLimited===true;
   if(typeof answer!=="string"||!answer.trim()){discardTurn();pause("No spoken reply was returned. Tap Continue or use text.");return}
   if(!speaker){discardTurn();nextTurn();return}
   if(voice)void speakNeural(voice,"reply",reply?.avatarAction);else{discardTurn();voiceOffline()}
  }catch(error){
   if(request!==controller||current!==session||!active)return;
   if(replyTimer!==null){clear(replyTimer);replyTimer=null}request=null;requestSubmitted=false;pendingSpoken=false;
   if(!ensure())return;
   if(error?.status===401||error?.status===403||error?.status===409){end("Call ended because the secure call-only service could not be verified. Start a new call when ready.");return}
   if(error?.status===503||error?.status===429){voiceOffline(error?.status===503&&error?.code===SESSION_UNAVAILABLE?"Secure DIAMOND account verification is temporarily unavailable. Your spoken turn will not be replayed. Tap Retry or End.":error?.code==="VOICE_BUSY"?"Approved voice is temporarily busy. No spoken turn will be replayed. Tap Retry or End.":error?.status===429?limitMessage(error):"ROYES voice is offline. Tap Retry or End.");return}
   pause("ROYES could not respond in this call. Tap Continue to try again.");
  }
 }
 async function greet(){
  if(!ensure()||muted||!speaker||request||neuralSpeech||greetingAttempted||!freshReady())return;
  // A greeting is issued at most once per call, even if cancellation or a
  // lost response makes its outcome unknown. No greeting enters history.
  greetingAttempted=true;const current=session,controller=new AbortController();request=controller;requestSubmitted=true;
  update("preparing-voice","Connecting ROYES…");replyTimer=schedule(()=>{if(request===controller&&current===session)voiceOffline()},MAX_REPLY_MS);
  try{
   const voice=await sendGreeting({signal:controller.signal});
   if(request!==controller||current!==session||!ensure())return;
   if(replyTimer!==null){clear(replyTimer);replyTimer=null}request=null;requestSubmitted=false;clearReadiness();
   if(!speaker){pause("Spoken replies are off. Turn playback on to resume.");return}
   if(!voice){voiceOffline();return}void speakNeural(voice,"greeting");
  }catch(error){if(request!==controller||current!==session||!ensure())return;stopRequest();clearReadiness();if(error?.status===401||error?.status===403||error?.status===409){end("Call ended because the secure greeting could not be verified.");return}voiceOffline(error?.status===503&&error?.code===SESSION_UNAVAILABLE?secureRetry:error?.code==="VOICE_BUSY"?"Approved voice is temporarily busy. Tap Retry or End.":error?.status===429?limitMessage(error):undefined)}
 }
 async function speakNeural(voice,purpose="reply",avatarAction=null){
  if(!ensure()||!speaker){nextTurn();return}
  const current=session,controller=new AbortController();neuralSpeech=controller;let gestureStarted=false;const speakingRate=root.DiamondVoiceSpeed?.get()??1;let actualRate=1;
  const still=()=>neuralSpeech===controller&&current===session&&speaker&&ensure()&&!controller.signal.aborted;
  update("preparing-voice","Connected · preparing approved ROYES voice");
  speechTimer=schedule(()=>{if(neuralSpeech===controller){stopSpeech();voiceOffline("ROYES voice playback timed out. Tap Retry or End.")}},root.DiamondVoiceSpeed?.timeout(MAX_SPEAK_MS,speakingRate)??MAX_SPEAK_MS);
  try{
   const result=await neuralPlayer({voice,persona:"royes",speakingRate,onRateApplied:rate=>{actualRate=rate},signal:controller.signal,isCurrent:still,onStart:()=>{if(still()){resumePlayback=null;if(!gestureStarted&&avatarAction){gestureStarted=true;try{onAvatarAction(avatarAction)}catch{}}try{onPlayback(true)}catch{}update("speaking","ROYES is speaking · approved neural voice"+(root.DiamondVoiceSpeed?.caption(actualRate,speakingRate)||""))}},onAutoplayBlocked:resume=>{if(still()&&typeof resume==="function"){resumePlayback=resume;try{onPlayback(false)}catch{}update("playback-blocked","Your browser blocked sound. Tap Play ROYES to hear her.")}},onMediaElement:(audio,previous)=>{if(audio&&still()){neuralMedia=audio;try{onMediaElement(audio)}catch{}}else if(!audio&&neuralMedia===previous){neuralMedia=null;try{onPlayback(false);onMediaElement(null)}catch{}}}});
   if(!still())return;if(result?.hasMore===false&&!turnLimited){if(purpose==="reply")heardTurn();stopSpeech({keepAvatar:true});if(persistVisibleIntent){awaitingCaptureProof=true;captureProofRetries=0;captureProofBlocked=false}nextTurn({afterGreeting:purpose==="greeting"})}else{stopSpeech();pause("The spoken reply could not finish within its voice limit. No transcript was saved. Tap Continue for a shorter follow-up.")}
  }catch(error){if(neuralSpeech!==controller||current!==session||!ensure())return;stopSpeech();if(error?.status===403){end("Call ended because your approved voice session could not be verified.");return}if(error?.code==="PLAYBACK_BLOCKED"||error?.code==="PLAYBACK_ERROR"){clearReadiness();pause("Approved audio could not play on this device. Tap Continue for a new spoken turn.");return}if(error?.code==="VOICE_BUSY"){voiceOffline("Approved voice is temporarily busy. No reply will be replayed. Tap Retry or End.");return}if(error?.status===429){voiceOffline(limitMessage(error));return}voiceOffline()}
 }
 function start({userGesture=false}={}){
  if(active)return false;
  // Only an explicit trusted Call action may start capture. The browser's
  // microphone permission remains native, and Recognition.start runs in the
  // same click stack (no dialogue, await, background listener or auto-start).
  if(userGesture!==true||host.navigator?.userActivation?.isActive===false){update("idle","Tap Call ROYES to start your foreground call.");return false;}
  if(!entitled()){update("idle","ROYES calls require verified Premium access.");return false}
  if(!supported){update("idle","Voice calls are unavailable in this browser. You can still type to ROYES.");return false}
  if(doc?.hidden){update("idle","Keep this page visible to use a ROYES call.");return false}
  if(canStart()!==true){update("idle","Wait for the current typed request to finish before starting a call.");return false}
  const requestedMember=String(getMemberKey());
  if(blockedMember===requestedMember){update("idle","Your verified Premium session ended. Sign in again before calling.");return false}
  // Recheck entitlement and ownership before opening any microphone activity.
  if(!entitled()||String(getMemberKey())!==requestedMember||doc?.hidden||canStart()!==true)return false;
  try{stopOtherVoice()}catch{update("idle","Other voice activity could not stop. Close it before starting this call.");return false}
  active=true;textFocus=false;textToken=null;textShouldResume=false;audioRoute="system";audioChoicePending=false;member=requestedMember;session++;muted=false;speaker=true;microphoneStarted=false;greetingAttempted=false;initialPermissionGranted=false;emptyRestarts=0;captureConfirmed=false;visibilityPaused=false;awaitingCaptureProof=false;captureProofRetries=0;captureProofBlocked=false;
  // Prime audio in the explicit Call click. Shared phone starts native
  // capture in that same click; after recognition begins, it stops capture
  // before the greeting, then resumes without a redundant confirmation.
  if(directLiveMode()===true){
   // Inline voice starts the native recognizer in the ORIGINAL trusted click.
   // No greeting or preflight can consume that gesture. The required signed
   // readiness check still happens before every recognized turn is sent.
   greetingAttempted=true;callTimer=schedule(()=>end("Live voice ended after five hours."),MAX_CALL_MS);scheduleVerification();
   update("connecting","Starting live voice…");listen({userGesture:true});
   if(active&&typeof primeAudio==="function")try{primeAudio()}catch{}
   return active;
  }
  if(typeof sendGreeting==="function"&&!directPhoneMode()){
   if(typeof primeAudio==="function")try{primeAudio()}catch{}
   const started=session;try{Promise.resolve(host.navigator?.permissions?.query?.({name:"microphone"})).then(p=>{if(active&&session===started&&p?.state==="granted")initialPermissionGranted=true}).catch(()=>{})}catch{}
  }
  callTimer=schedule(()=>end("Call ended after five hours. Start a new call when ready."),MAX_CALL_MS);scheduleVerification();
  update("connecting","Starting your ROYES call…");listen({userGesture:true});if(directPhoneMode()&&active&&typeof primeAudio==="function")try{primeAudio()}catch{}return active;
 }
 function toggleMute(){
  if(!ensure())return false;muted=!muted;
  if(muted){const drained=drainRecognition?.()===true;if(!drained)stopRecognition();if(readyRetryTimer!==null){clear(readyRetryTimer);readyRetryTimer=null}if(request&&!requestSubmitted&&!(drainOnMute&&pendingSpoken))stopRequest();if(!drained&&!request&&!speech&&!neuralSpeech)update("muted","Microphone muted.");else render()}
  else if(!request&&!speech&&!neuralSpeech){captureProofRetries=0;captureProofBlocked=false;nextTurn()}else render();return muted;
 }
 function toggleSpeaker(){
  if(!ensure())return false;speaker=!speaker;
  if(!speaker){clearReadiness();stopRecognition();stopSpeech();stopRequest();pause("Spoken replies are off. Turn playback on to resume.")}else if(!muted){captureProofBlocked=false;captureProofRetries=0;nextTurn()}else render();return speaker;
 }
 // Text entry holds only this foreground Live Voice microphone; it does not
 // end the session or change the user's mute preference. A typed send is a
 // separate saved-chat operation and can explicitly interrupt unfinished voice.
 function textIsHealthy(){return !["paused","voice-offline","playback-blocked","idle","muted"].includes(phase)}
 function releaseTextHold(){if(!active||!directLiveMode()||doc?.hidden||textFocus||textToken)return false;const resume=textShouldResume;textShouldResume=false;if(muted){if(!request&&!speech&&!neuralSpeech)update("muted","Microphone muted.");return false}if(resume&&!request&&!speech&&!neuralSpeech&&!(["voice-offline","playback-blocked","paused"].includes(phase)))return nextTurn();return false}
 function setTextFocus(value){if(!active||!directLiveMode())return false;if(value){if(textFocus)return true;textFocus=true;if(!muted&&textIsHealthy()){textShouldResume=true;stopRecognition();if(!request&&!speech&&!neuralSpeech)update("text-entry","Microphone paused while typing.");else render()}else render();return true}textFocus=false;render();releaseTextHold();return true}
 function beginTypedTurn(){if(!ensure()||!directLiveMode()||textToken)return null;const token=Object.freeze({});textToken=token;const interrupted=!!(request||speech||neuralSpeech);if(!muted&&textIsHealthy()||interrupted&&!muted)textShouldResume=true;stopRecognition();if(interrupted){stopRequest();stopSpeech();clearReadiness()}if(muted)update("muted","Microphone muted. Typed message is separate.");else if(textShouldResume)update("text-entry",interrupted?"Spoken reply interrupted by your typed message. Microphone paused.":"Microphone paused while waiting for your typed reply.");else render();return token}
 function finishTypedTurn(token){if(!token||textToken!==token)return false;textToken=null;render();releaseTextHold();return true}
 function interrupt(){if(!ensure()||!speech&&!neuralSpeech)return false;stopSpeech();if(muted){nextTurn();return false}nextTurn();return true}
 function resume({userGesture=false}={}){if(!ensure()||muted||!speaker||phase!=="paused")return false;if(userGesture){emptyRestarts=0;captureProofRetries=0;captureProofBlocked=false}return listen({userGesture})}
 function retry({userGesture=false}={}){if(!ensure()||textToken||phase!=="voice-offline")return false;if(visibilityPaused){void resumeVisible();return true}if(directPhoneMode()&&muted){update("muted","Microphone muted.");return false}muted=false;speaker=true;emptyRestarts=0;captureProofRetries=0;captureProofBlocked=false;if((directLiveMode()===true||directPhoneMode()===true)&&userGesture===true&&host.navigator?.userActivation?.isActive!==false){const result=listen({userGesture:true});if(active&&typeof primeAudio==="function")try{primeAudio();if(directPhoneMode()){audioRoute="system";render()}}catch{}return result}if(typeof primeAudio==="function")try{primeAudio()}catch{}return waitForReady({force:true})}
 function playBlocked({userGesture=false}={}){if(!ensure()||phase!=="playback-blocked"||!speaker||userGesture!==true||host.navigator?.userActivation?.isActive===false||typeof resumePlayback!=="function")return false;const fn=resumePlayback;resumePlayback=null;update("preparing-voice","Playing approved ROYES voice…");return fn()===true}
 async function chooseAudio({userGesture=false}={}){if(!ensure()||audioChoicePending||userGesture!==true||host.navigator?.userActivation?.isActive===false)return "";const at=session,current=()=>active&&at===session&&valid();if(typeof selectAudioOutput!=="function")return "Audio uses your device’s selected output. Change the route in your device controls.";audioChoicePending=true;try{const changed=await selectAudioOutput({isCurrent:current});if(!current())return "";const next=getAudioOutputState?.();if(["system","selected","unknown"].includes(next))audioRoute=next;render();return changed?(audioRoute==="selected"?"Audio output selected for this call.":"Audio follows your device’s selected output."):audioRoute==="unknown"?"Audio output could not be confirmed. Choose an output again.":"Audio uses your device’s selected output. Change the route in your device controls."}catch{return current()?"Audio selection was not changed. Your existing device output remains in use.":""}finally{if(at===session)audioChoicePending=false}}
 async function refreshAudioRoute(){if(!active||!directPhoneMode()||audioRoute==="system"||audioChoicePending||!valid())return;const at=session,current=()=>active&&at===session&&valid();audioRoute="unknown";render();const next=await validateAudioOutput?.({isCurrent:current});if(!current())return;if(["system","selected","unknown"].includes(next))audioRoute=next;render()}
 host.navigator?.mediaDevices?.addEventListener?.("devicechange",refreshAudioRoute);

 function sync(){if(blockedMember&&String(getMemberKey()||"")!==blockedMember)blockedMember="";if(active&&!valid()&&!(visibilityPaused&&doc?.hidden&&entitled()&&String(getMemberKey())===member))end("Call ended because this page or Premium session changed.");else render()}
 async function resumeVisible(){
  if(!active||!visibilityPaused||doc?.hidden||!entitled()||String(getMemberKey())!==member||verifying)return;
  const at=session,check=new AbortController();verifying=check;update("checking-voice","Secure voice is reconnecting…");
  verifyTimeout=schedule(()=>{if(verifying===check){stopVerification();update("voice-offline","Secure verification timed out. Tap the microphone to reconnect.")}},VERIFY_TIMEOUT_MS);
  try{const ok=typeof verifySession==="function"&&await verifySession({signal:check.signal});if(verifying!==check||at!==session||!active||doc?.hidden)return;stopVerification();if(ok!==true){end("Your verified Premium session ended. Sign in again before calling.");return}visibilityPaused=false;scheduleVerification();void refreshAudioRoute();if(muted)update("muted","Microphone muted.");else if(captureConfirmed)nextTurn();else pause("Voice paused. Tap Continue to start your microphone.")}
  catch{if(verifying===check&&at===session){stopVerification();update("voice-offline","Secure verification is temporarily unavailable. Tap the microphone to reconnect.")}}
 }
 function visibility(){if(doc?.hidden){if(active&&persistVisibleIntent){visibilityPaused=true;clearReadiness();stopRecognition();stopSpeech();stopRequest();stopVerification();update("paused","Voice paused while this page is hidden. Microphone off.");}else if(active)end("Call ended when this page became hidden.");else clearReadiness()}else if(active&&visibilityPaused)void resumeVisible()}
 function pageHide(){if(active)end("Call ended when you left the page.");else clearReadiness()}
 doc?.addEventListener?.("visibilitychange",visibility);host.addEventListener?.("pagehide",pageHide);
 function destroy(){end();doc?.removeEventListener?.("visibilitychange",visibility);host.removeEventListener?.("pagehide",pageHide);host.navigator?.mediaDevices?.removeEventListener?.("devicechange",refreshAudioRoute)}
 return Object.freeze({prepare,start,end,toggleMute,toggleSpeaker,chooseAudio,setTextFocus,beginTypedTurn,finishTypedTurn,interrupt,resume,retry,playBlocked,sync,destroy,state});
}
function mount({dialog,anchor,isEligible,getMemberKey,canStart,verifySession,verifyVoiceReadiness,sendGreeting,sendTurn,stopOtherVoice,onActive=()=>{},onPlayback=()=>{},onSpeechBoundary=()=>{},onMediaElement=()=>{},onTurnHeard=()=>{},onTurnDiscarded=()=>{},onAvatarAction=()=>{},onAvatarCancel=()=>{},allowTemporaryDeviceVoice=false,host=root,sharedController=null,registerSharedRender=null,onSharedStart=null}){
 if(!dialog||(!sharedController&&typeof sendTurn!=="function"))return null;
 const doc=dialog.ownerDocument,form=anchor||dialog.querySelector("#diamondPersonaForm");if(!form)return null;
 const section=doc.createElement("section");section.className="diamond-royce-call";section.hidden=true;section.setAttribute("aria-label","ROYES voice call");
 const toolbar=doc.createElement("div");toolbar.className="diamond-royce-call-toolbar";
 function button(label){const el=doc.createElement("button");el.type="button";el.textContent=label;return el}
 const start=button("☎ Call ROYES"),mic=button("Mute"),speaker=button("Speaker on"),resume=button("Continue"),retry=button("Retry"),playBlocked=button("Play ROYES"),interrupt=button("Interrupt"),hangup=button("Hang up");
 start.className="diamond-royce-call-start";hangup.className="diamond-royce-call-end";
 // Keep accessible action names and transport handlers while presenting the
 // three large phone controls in their natural left-to-right order.
 function phoneControl(el,name,paths,role){
  el.classList.add("diamond-royce-phone-control","diamond-royce-phone-"+role);
  const face=doc.createElement("span");face.className="diamond-royce-phone-face";face.setAttribute("aria-hidden","true");
  const svg=doc.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","2");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");
  paths.forEach(({d,fill,className})=>{const path=doc.createElementNS("http://www.w3.org/2000/svg","path");path.setAttribute("d",d);if(fill)path.setAttribute("fill",fill);if(className)path.setAttribute("class",className);svg.append(path)});
  face.append(svg);const label=doc.createElement("span");label.className="diamond-royce-phone-label";label.textContent=name;
  el.replaceChildren(face,label);return label;
 }
 const speakerLabel=phoneControl(speaker,sharedController?"Audio":"Speaker",[{d:"M3 9h4l5-4v14l-5-4H3z",fill:"currentColor"},{d:"M16 8q4 4 0 8M19 5q7 7 0 14"}],"speaker");
 const micLabel=phoneControl(mic,"Mute",[{d:"M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5 11v1a7 7 0 0 0 14 0v-1M12 19v3"},{d:"M4 3l16 18",className:"diamond-royce-mute-slash"}],"mute");
 phoneControl(hangup,"End",[{d:"M3 15v-2a3 3 0 0 1 1-2c4-4 12-4 16 0a3 3 0 0 1 1 2v2c0 2-4 2-5 1l-1-3H9l-1 3c-1 1-5 1-5-1z",fill:"currentColor"}],"end");hangup.setAttribute("aria-label","Hang up");
 const elapsed=doc.createElement("p");elapsed.className="diamond-royce-call-timer";elapsed.setAttribute("role","timer");elapsed.setAttribute("aria-live","off");elapsed.hidden=true;elapsed.textContent="0:00";
 let startedAt=null,tickId=null;
 const now=()=>host.performance?.now?.()??Date.now();
 function tick(){const secs=Math.max(0,Math.floor((now()-startedAt)/1000));const hours=Math.floor(secs/3600),minutes=Math.floor(secs%3600/60),seconds=String(secs%60).padStart(2,"0");elapsed.textContent=hours?hours+":"+String(minutes).padStart(2,"0")+":"+seconds:minutes+":"+seconds}
 function updateTimer(active){
  if(active&&startedAt===null){startedAt=now();tick();tickId=host.setInterval(tick,250)}
  if(!active&&startedAt!==null){host.clearInterval(tickId);startedAt=null;tickId=null;elapsed.textContent="0:00"}
  elapsed.hidden=!active;
 }
 mic.setAttribute("aria-label","Mute microphone");speaker.setAttribute("aria-label",sharedController?"Audio output":"Spoken reply playback");speaker.title=sharedController?"Choose audio output where supported; otherwise use device controls.":"Controls spoken replies, not your phone or computer's physical speaker routing.";
 interrupt.title="Stop the current spoken reply and listen for your next turn.";
 const helpers=doc.createElement("div");helpers.className="diamond-royce-call-helpers";helpers.append(resume,retry,playBlocked,interrupt);
 for(const b of [start,speaker,hangup,mic])toolbar.append(b);
 const disclosure=doc.createElement("p");disclosure.className="diamond-royce-call-disclosure";disclosure.id="diamond-royce-call-disclosure";
 disclosure.textContent="Your browser speech service may process your microphone. Call turns are separate from typed chat and are not added to chat history. DIAMOND sends generated reply text through an encrypted first-party connection to the approved voice service; no raw audio is recorded. Mute stops the mic; Audio uses the device’s selected output. Hang up or leave to end.";
 const privacyDetails=doc.createElement("details");privacyDetails.className="diamond-royce-call-privacy";
 const summary=doc.createElement("summary");summary.textContent="Call privacy and limits";
 const details=doc.createElement("p");details.className="diamond-royce-call-privacy-copy";
 details.textContent="Selecting Call ROYES requests microphone access in your browser. After access is established, an introductory greeting plays when available without overlapping the microphone. Final recognized turns and generated replies are processed for this call, separately from typed conversations. Call context includes only fully spoken turns and is discarded when the call ends; no transcript is added to your chat history or used as saved conversation memory. Your browser speech service may process microphone audio; DIAMOND does not record raw microphone audio. Generated answer text passes through an encrypted first-party connection to the approved native voice service. If unavailable or limited, the call tells you without saving a written reply or substituting a voice. Mute stops microphone capture and discards unsent turns. Audio can select an output only where the browser supports it; otherwise sound uses your device’s selected route. This is a foreground browser call: Hang up, leaving this page, losing visibility, or losing verified Premium access ends it. Calls can remain open for up to five hours, subject to secure account checks, browser availability, and service usage limits.";
 privacyDetails.append(summary,details);start.setAttribute("aria-describedby",disclosure.id);
 const status=doc.createElement("p");status.className="diamond-royce-call-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 section.append(disclosure,privacyDetails,elapsed,status,helpers,toolbar);dialog.insertBefore(section,form);
 const renderPhone=s=>{
  section.hidden=!s.eligible;section.dataset.phase=s.phase;section.dataset.active=String(s.active);updateTimer(s.active);
  disclosure.hidden=s.active;privacyDetails.hidden=!!sharedController&&s.active;
  start.hidden=s.active;start.disabled=!s.supported||!s.canStart;start.title=!s.supported?"This browser does not support two-way speech.":"Start a foreground voice call";
  for(const b of [mic,speaker])b.hidden=!s.active||(!sharedController&&(s.phase==="voice-offline"||s.phase==="checking-voice"&&!s.microphoneStarted));hangup.hidden=!s.active;
  const recovery=!!sharedController&&!s.muted&&["paused","voice-offline","playback-blocked"].includes(s.phase);micLabel.textContent=recovery?"Mic":s.muted?"Unmute":"Mute";mic.setAttribute("aria-label",recovery?(s.phase==="playback-blocked"?"Play approved reply with microphone":"Reconnect microphone"):s.muted?"Unmute microphone":"Mute microphone");mic.setAttribute("aria-pressed",String(s.muted));
  speakerLabel.textContent=sharedController?"Audio":"Speaker";if(sharedController){speaker.dataset.outputSelected=String(s.active&&s.audioRoute==="selected");speaker.title=s.audioRoute==="selected"?"Audio output selected for this call. Choose another output.":s.audioRoute==="unknown"?"Selected audio output is unavailable or unconfirmed. Choose an output again.":"Audio follows your device’s selected output. Choose an output where supported.";speaker.setAttribute("aria-description",speaker.title)}else speaker.setAttribute("aria-pressed",String(s.speaker));
  resume.hidden=!!sharedController||!s.active||s.phase!=="paused"||s.muted||!s.speaker;retry.hidden=!!sharedController||!s.active||s.phase!=="voice-offline";
  playBlocked.hidden=!!sharedController||!s.active||s.phase!=="playback-blocked"||!s.speaker;interrupt.hidden=!!sharedController||!s.active||!["speaking","preparing-voice"].includes(s.phase);helpers.hidden=resume.hidden&&retry.hidden&&playBlocked.hidden&&interrupt.hidden;
  status.textContent=s.active&&s.audioRoute==="unknown"&&sharedController?"Selected audio output is unavailable or unconfirmed. Tap Audio.":!s.supported?"Voice calls are unavailable in this browser. You can still type.":(sharedController?String(s.note||"").replace(/Tap Continue|Tap Retry|Tap Play ROYES/g,"Tap the microphone"):s.note)||"Voice call · Approved neural voice when available";
  onActive(s.active);
 };
 const controller=sharedController||createController({host,doc,isEligible,getMemberKey,canStart,verifySession,verifyVoiceReadiness,sendGreeting,sendTurn,stopOtherVoice,onPlayback,onSpeechBoundary,onMediaElement,onTurnHeard,onTurnDiscarded,onAvatarAction,onAvatarCancel,allowTemporaryDeviceVoice,onState:renderPhone});
 if(sharedController)registerSharedRender?.(renderPhone);
 start.addEventListener("click",event=>{if(event.isTrusted&&(sharedController?onSharedStart?.(event):controller.start({userGesture:true}))&&event.detail===0)hangup.focus({preventScroll:true})});mic.addEventListener("click",event=>{if(!event.isTrusted)return;const s=controller.state();if(sharedController&&!s.muted&&s.phase==="voice-offline")controller.retry({userGesture:true});else if(sharedController&&!s.muted&&s.phase==="playback-blocked")controller.playBlocked({userGesture:true});else if(sharedController&&!s.muted&&s.phase==="paused")controller.resume({userGesture:true});else controller.toggleMute()});speaker.addEventListener("click",async event=>{if(!event.isTrusted)return;if(!sharedController){controller.toggleSpeaker();return}const message=await controller.chooseAudio({userGesture:true});if(message&&controller.state().active)status.textContent=message});resume.addEventListener("click",event=>{if(event.isTrusted)controller.resume({userGesture:true})});retry.addEventListener("click",event=>{if(event.isTrusted)controller.retry()});playBlocked.addEventListener("click",event=>{if(event.isTrusted)controller.playBlocked({userGesture:true})});interrupt.addEventListener("click",controller.interrupt);hangup.addEventListener("click",()=>controller.end());
 if(!sharedController)controller.sync();return controller;
}
root.DiamondRoyceCall=Object.freeze({version:6,createEphemeralSession,createController,mount});
})(globalThis);
