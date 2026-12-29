/* DiamondChat foreground voice: browser dictation and explicit turn-based spoken replies. */
(function(root){
"use strict";
function createController({host=root,doc=host.document,Recognition=host.SpeechRecognition||host.webkitSpeechRecognition,synthesis=host.speechSynthesis,Utterance=host.SpeechSynthesisUtterance,consent=message=>host.confirm(message),neuralPlayer=root.DiamondNeuralVoice?.play,primeAudio=root.DiamondNeuralVoice?.prepare,allowTemporaryDeviceVoice=false,isMember=()=>false,onPlayback=()=>{},onMediaElement=()=>{},onDraft=()=>false,onStatus=()=>{},onPlaybackBlocked=null,onState=()=>{},stopWake=()=>{},schedule=(fn,ms)=>host.setTimeout(fn,ms),cancel=id=>host.clearTimeout(id)}={}){
 let listening=null,conversation=false,generation=0,utterance=null,neural=null,media=null,deadline=null,final="",voiceDraft=null;const recognitionAvailable=typeof Recognition==="function",deviceAvailable=allowTemporaryDeviceVoice===true&&!!synthesis&&typeof synthesis.speak==="function"&&typeof Utterance==="function",speechAvailable=typeof neuralPlayer==="function"||deviceAvailable;
 const state=()=>({recognitionAvailable,speechAvailable,listening:!!listening,conversation,speaking:!!utterance||!!neural});
 function render(){onState(state())}function note(text){onStatus(text)}
 function invalidateDraft(){voiceDraft=null}
 function stopSpeech(){generation++;invalidateDraft();const old=neural;neural=null;if(old){old.abort();note("Spoken reply stopped.")}if(media){media=null;try{onPlayback(false);onMediaElement(null)}catch{}}if(utterance){utterance=null;try{synthesis.cancel()}catch{}}render()}
 function endRecognition(message,keepDraft=false){const old=listening;listening=null;if(deadline!==null){cancel(deadline);deadline=null}if(old){try{old.abort()}catch{}}const text=final.trim();final="";if(keepDraft&&text){const complete=onDraft(text);if(complete===true&&conversation&&isMember())voiceDraft=text;}render();if(message)note(message)}
 function start(){
  if(listening){stop();return false}
  if(!recognitionAvailable){note("Voice typing is unavailable in this browser. You can still type.");return false}
  if(doc?.hidden){note("Keep this page visible to use the microphone.");return false}
  if(!consent("Use your microphone for voice typing? Your browser’s speech recognition service may process audio. Only the recognized text is added to your draft; nothing is automatically sent or stored as raw audio.")){note("Microphone was not enabled.");return false}
  stopWake();stopSpeech();final="";
  try{const rec=new Recognition();listening=rec;rec.continuous=false;rec.interimResults=true;rec.lang=host.navigator?.language||"en-US";
   rec.onstart=()=>{if(listening!==rec)return;if(doc?.hidden){endRecognition("Microphone stopped because the page is hidden.");return}note("Listening… tap the microphone again to stop.");render()};
   rec.onresult=e=>{if(listening!==rec||doc?.hidden)return;let chunks=[];for(let i=e.resultIndex||0;i<e.results.length;i++){const result=e.results[i];if(result.isFinal)chunks.push(String(result[0]?.transcript||"").trim());else note("Listening…")};if(chunks.length)final=(final+" "+chunks.join(" ")).trim().slice(0,24000)};
   rec.onerror=e=>{if(listening!==rec)return;const detail=e.error;endRecognition(detail==="not-allowed"||detail==="service-not-allowed"?"Microphone permission denied. You can still type.":detail==="no-speech"?"No speech recognized. Tap to try again.":"Voice recognition stopped. Tap to try again.")};
   rec.onend=()=>{if(listening!==rec)return;const heard=!!final.trim();endRecognition(heard?"Voice text added. Review your draft and send.":"Listening ended; no text recognized.",true)};
   note("Requesting microphone access…");render();rec.start();deadline=schedule(()=>{if(listening===rec){endRecognition("Voice typing stopped after 45 seconds. Review your draft.",true)}},45000);return true;
  }catch{endRecognition("Microphone could not start. Type your message.");return false}
 }
 function stop(){if(!listening)return;const old=listening;try{old.stop();note("Finishing voice draft…")}catch{endRecognition("Voice typing stopped.",true)}}
 function abort(message="Microphone stopped."){endRecognition("",false);stopSpeech();note(message)}
 function toggleConversation(){
  if(conversation){conversation=false;abort("Spoken replies off.");render();return false}
  if(!isMember()){note("Sign in to use approved spoken replies. Voice typing remains available.");return false}
  if(!recognitionAvailable||!speechAvailable){note("Two-way voice is unavailable in this browser. Use text or available voice typing.");return false}
  if(doc?.hidden){note("Open this page to use voice conversation.");return false}
  if(!consent("Enable turn-based spoken conversation? Tap the microphone, review the recognized text and explicitly send it. Generated answer text passes through an encrypted first-party connection to the approved DIAMOND voice service. Typed messages stay silent, and no other voice is substituted if approved playback is unavailable. Audio may be audible to others. This is not a continuous or phone call.")){note("Spoken replies were not enabled.");return false}
  if(typeof primeAudio==="function")try{primeAudio()}catch{}
  conversation=true;generation++;note("Spoken replies on. Tap the microphone, review your text and send.");render();return true;
 }
 function captureReply(value){const valid=conversation&&isMember()&&!doc?.hidden&&typeof value==="string"&&voiceDraft!==null&&value.trim()===voiceDraft;invalidateDraft();if(!valid&&(neural||utterance))stopSpeech();return valid?generation:null}
 function speakReply(reply,token){
  const text=typeof reply==="string"?reply:reply?.answer;
  if(token===null||token!==generation||!conversation||!isMember()||doc?.hidden||!speechAvailable||listening||typeof text!=="string"||!text.trim())return false;
  if(!deviceAvailable||reply?.voice){
   if(typeof neuralPlayer!=="function"||!reply?.voice||!["diamond","royes"].includes(reply?.persona)){note((root.DiamondNeuralVoice?.describeError?.({code:"VOICE_RECEIPT_MISSING"})||"Approved neural voice is unavailable.")+" The written answer is still visible.");return false}
   const old=neural;if(old)old.abort();
   const controller=new AbortController();neural=controller;const speakingRate=root.DiamondVoiceSpeed?.get()??1;let actualRate=1;
   const timeout=schedule(()=>{if(neural===controller){stopSpeech();note("Approved neural voice timed out. The written answer is still visible.")}},root.DiamondVoiceSpeed?.timeout(90000,speakingRate)??90000);
   const still=()=>neural===controller&&generation===token&&conversation&&isMember()&&!doc?.hidden&&!controller.signal.aborted;
   note("Preparing approved neural voice… Tap Stop voice to stop.");render();
   Promise.resolve().then(()=>neuralPlayer({voice:reply.voice,persona:reply.persona,speakingRate,onRateApplied:rate=>{actualRate=rate},signal:controller.signal,isCurrent:still,onStart:()=>{if(still()){if(reply.persona==="royes")try{onPlayback(true)}catch{}note("Speaking using the approved neural voice"+(root.DiamondVoiceSpeed?.caption(actualRate,speakingRate)||"")+". Tap Stop voice to stop.");render()}},onAutoplayBlocked:resume=>{if(!still()||typeof onPlaybackBlocked!=="function")throw Error("Playback control unavailable.");onPlaybackBlocked(resume,still)},onMediaElement:(audio,previous)=>{if(reply.persona==="royes"&&audio&&still()){media=audio;try{onMediaElement(audio)}catch{}}else if(!audio&&media===previous){media=null;try{onPlayback(false);onMediaElement(null)}catch{}}}})).then(result=>{if(still()){neural=null;note(result?.hasMore?"The rest of the answer is in chat.":"Ready for your next spoken turn.");render()}},error=>{if(still()){neural=null;note((root.DiamondNeuralVoice?.describeError?.(error)||"Approved neural voice is unavailable.")+" The written answer is still visible.");render()}}).finally(()=>cancel(timeout));return true;
  }
  if(utterance){try{synthesis.cancel()}catch{}}
  try{const u=new Utterance(text.slice(0,4000));utterance=u;u.lang=host.navigator?.language||"en-US";const femaleDevice=root.DiamondDeviceVoice?.apply(u,synthesis,u.lang)===true;
   u.onstart=()=>{if(utterance===u){note((femaleDevice?"Speaking using the temporary female device voice.":"Speaking using the temporary default device voice (female voice unavailable).")+" Tap Stop voice to stop.");render()}};
   u.onend=()=>{if(utterance===u){utterance=null;note("Ready for your next spoken turn.");render()}};
   u.onerror=()=>{if(utterance===u){utterance=null;note("Spoken reply unavailable. The written answer is still visible.");render()}};
   synthesis.speak(u);render();return true;
  }catch{utterance=null;note("Spoken reply unavailable. The written answer is still visible.");render();return false}
 }
 function reset(message="Voice stopped."){conversation=false;abort(message);render()}
 doc?.addEventListener?.("visibilitychange",()=>{if(doc.hidden)reset("Voice stopped when this page was hidden.")});
 host.addEventListener?.("pagehide",()=>reset("Voice stopped."));
 render();return {start,stop,abort,toggleConversation,captureReply,speakReply,reset,stopSpeech,invalidateDraft,state};
}
function mount({mic,talk,stopVoice,status,draft,send,stopWake=()=>{},canSend=()=>true,isMember=()=>false,host=root}){
 let insertingVoice=false;
 const vc=createController({host,isMember,stopWake,onPlayback:value=>root.diamondRoyceWorkspace?.setSpeechActive?.(value),onMediaElement:audio=>root.diamondRoyceWorkspace?.setSpeechAudio?.(audio),onStatus:text=>{status.textContent=text},onPlaybackBlocked:(resume,still)=>{if(typeof root.DiamondNeuralVoice?.showPlaybackPrompt!=="function")throw Error("Playback control unavailable.");root.DiamondNeuralVoice.showPlaybackPrompt({status,doc:host.document,resume,still})},onDraft:text=>{const empty=!draft.value.trim();insertingVoice=true;try{draft.value=(empty?"":draft.value.trim()+" ")+text;draft.dispatchEvent(new Event("input",{bubbles:true}));draft.focus();return empty&&draft.value.trim()===text}finally{insertingVoice=false}},onState:s=>{
 mic.disabled=!s.recognitionAvailable;mic.setAttribute("aria-pressed",String(s.listening));mic.title=s.recognitionAvailable?(s.listening?"Stop voice typing":"Voice typing"):"Voice typing unsupported in this browser";talk.disabled=!s.recognitionAvailable||!s.speechAvailable;talk.setAttribute("aria-pressed",String(s.conversation));talk.textContent=s.conversation?"Voice on":"Talk to Diamond";stopVoice.hidden=!s.speaking;}}); 
 draft.addEventListener("input",()=>{if(!insertingVoice)vc.invalidateDraft()});
 mic.onclick=()=>vc.state().listening?vc.stop():vc.start();talk.onclick=()=>vc.toggleConversation();stopVoice.onclick=()=>{vc.stopSpeech();status.textContent="Spoken reply stopped."};const submitDraft=()=>{if(vc.state().listening){vc.stop();status.textContent="Finish reviewing your voice draft before sending.";return}if(canSend())sendDraft()};if(send)send.onclick=submitDraft;
 // Host supplies explicit send callback separately; never called by recognition.
 if(!vc.state().recognitionAvailable)status.textContent="Voice typing is unavailable in this browser. Type your message.";else if(!vc.state().speechAvailable)status.textContent="Voice typing is available; spoken replies are unavailable here.";
 let sendDraft=()=>{};return {...vc,submitDraft,setSendCallback:fn=>{sendDraft=typeof fn==="function"?fn:()=>{}}};
}
root.DiamondVoiceComposer=Object.freeze({version:1,createController,mount});
})(globalThis);
