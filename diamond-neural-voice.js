/* Approved stock neural playback. Only server-issued generated-reply receipts; no raw microphone or user speech. */
(function(root){
"use strict";
const MAX_WAVE=1500000,MAX_CHUNKS=3;
// A 10ms silent, local PCM frame used only during an explicit user activation.
// It unlocks the *same* media element later used by the actual neural waveform;
// no microphone, external request, audible greeting, or background playback.
function silentFrame(){const count=240,buffer=new ArrayBuffer(44+count*2),a=new Uint8Array(buffer),d=new DataView(buffer);const put=(i,x)=>{for(let n=0;n<x.length;n++)a[i+n]=x.charCodeAt(n)};put(0,"RIFF");d.setUint32(4,a.length-8,true);put(8,"WAVE");put(12,"fmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,24000,true);d.setUint32(28,48000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);put(36,"data");d.setUint32(40,count*2,true);return "data:audio/wav;base64,"+btoa(String.fromCharCode(...a));}
function validVoice(v){return !!v&&Array.isArray(v.chunks)&&v.chunks.length>0&&v.chunks.length<=MAX_CHUNKS&&v.chunks.every(c=>c&&Object.keys(c).sort().join(",")==="receipt,text"&&typeof c.text==="string"&&c.text.length>0&&c.text.length<=150&&typeof c.receipt==="string"&&c.receipt.length>0&&c.receipt.length<=800)}
async function readWave(response){
 if(response.headers.get("Content-Type")!=="audio/wav")throw Error("Approved voice response could not be verified.");
 const n=response.headers.get("Content-Length");if(n!==null&&(!/^\d+$/.test(n)||Number(n)>MAX_WAVE))throw Error("Approved voice response is too large.");
 const reader=response.body?.getReader();if(!reader)throw Error("Approved voice response was empty.");const parts=[];let size=0;
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>MAX_WAVE){await reader.cancel();throw Error("Approved voice response is too large.")}parts.push(r.value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let off=0;for(const p of parts){bytes.set(p,off);off+=p.length}
 if(size<44||String.fromCharCode(...bytes.subarray(0,4))!=="RIFF"||String.fromCharCode(...bytes.subarray(8,12))!=="WAVE")throw Error("Invalid approved voice response.");
 return new Blob([bytes],{type:"audio/wav"});
}
// Fixed, non-sensitive diagnostics; never surface server body, receipt, or text.
function describeError(error){
 if(error?.code==="VOICE_RECEIPT_MISSING")return "Approved neural voice unavailable: no verified voice authorization was issued for this reply.";
 if(error?.code==="NETWORK_ERROR")return "Approved voice connection was interrupted. Check your connection and try a new spoken turn.";
 if(error?.code==="VOICE_RESPONSE_INVALID")return "Approved voice response could not be verified.";
 if(error?.code==="PLAYBACK_BLOCKED")return "Your browser prevented approved audio playback.";
 if(error?.code==="PLAYBACK_ERROR")return "Approved audio could not play on this device.";
 if(error?.status===401||error?.status===403)return "Approved voice authorization expired or was denied. Start a new spoken turn.";
 if(error?.status===429)return "Approved voice is busy or has reached its usage limit. Try later.";
 if(error?.status===503)return "Approved voice service could not complete this request. Try a new spoken turn later.";
 return "Approved neural voice unavailable.";
}
// An actual new tap on this button may resume ONLY the already fetched,
// authorized waveform. The player's own userActivation/current checks still
// apply; no request, receipt reuse, automatic retry or substitute voice.
function showPlaybackPrompt({status,doc=root.document,resume,still=()=>true,note=text=>{status.textContent=text}}){
 if(!status||typeof status.appendChild!=="function"||typeof doc?.createElement!=="function"||typeof resume!=="function"||!still())throw Error("Playback control unavailable.");
 note("Your browser blocked approved audio. Tap Play voice to hear the reply.");
 const play=doc.createElement("button");play.type="button";play.className="diamond-approved-play";play.textContent="Play voice";
 play.onclick=()=>{if(still()&&resume()===true){play.disabled=true;note("Starting approved voice…");}};
 status.appendChild(play);return play;
}
function createPlayer({host=root,fetchImpl=host.fetch?.bind(host),makeAudio=()=>new host.Audio(),url=host.URL}={}){
 let active=false,prepared=null,priming=null,selectedSink=null,routeVerified=false,routeSerial=0,selecting=false;
 function prepare(){
  if(active||priming)return false;
  try{
   // A fresh element per explicit session so prior account/audio graphs do not
   // survive the next click. Subsequent reply chunks/turns reuse this element.
   const audio=makeAudio();prepared=audio;selectedSink=null;routeVerified=false;routeSerial++;selecting=false;audio.preload="auto";audio.src=silentFrame();
   const done=()=>{if(prepared===audio&&!active){try{audio.pause()}catch{}}};
   const pending=Promise.resolve(audio.play()).then(done,()=>{}).finally(()=>{if(priming===pending)priming=null});
   priming=pending;return true;
  }catch{prepared=null;priming=null;return false}
 }
 async function play({voice,persona,signal,isCurrent=()=>true,onStart=()=>{},onMediaElement=()=>{},onAutoplayBlocked=null,speakingRate,onRateApplied=()=>{}}){
  if(!["diamond","royes"].includes(persona)||!validVoice(voice)||typeof fetchImpl!=="function")throw Object.assign(Error("Approved neural voice is unavailable."),{code:"VOICE_RECEIPT_MISSING"});
  const current=()=>!signal?.aborted&&isCurrent()===true;
  if(!current())throw new DOMException("Voice cancelled.","AbortError");
  if(active)throw Error("Approved voice playback is busy.");
  const requested=root.DiamondVoiceSpeed?.normalize(speakingRate===undefined?root.DiamondVoiceSpeed.get():speakingRate)??1;
  active=true;
  try{
  if(priming)await Promise.race([priming,new Promise(resolve=>host.setTimeout(resolve,500))]);
  if(!current())throw new DOMException("Voice cancelled.","AbortError");
  const audio=prepared||makeAudio();if(!prepared){selectedSink=null;routeVerified=false;routeSerial++}prepared=audio;try{audio.pause()}catch{}
  const applyRate=()=>{const applied=root.DiamondVoiceSpeed?.applyMedia(audio,requested)??1;try{onRateApplied(applied,requested)}catch{}};
  for(const chunk of voice.chunks){
   if(!current())throw new DOMException("Voice cancelled.","AbortError");
   let response;try{response=await fetchImpl("/api/neural-voice",{method:"POST",credentials:"same-origin",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify({persona,text:chunk.text,receipt:chunk.receipt}),signal});}catch(error){if(!current()||error?.name==="AbortError")throw new DOMException("Voice cancelled.","AbortError");throw Object.assign(Error("Approved voice connection was interrupted."),{code:"NETWORK_ERROR"});}
   if(!response.ok){let detail={};if(response.status===429){const data=await response.json().catch(()=>null);if(data?.code==="VOICE_LIMIT"){detail={code:"VOICE_LIMIT",...(data.limitScope==="account"||data.limitScope==="daily"?{limitScope:data.limitScope}:{})}}else if(data?.code==="VOICE_BUSY")detail={code:"VOICE_BUSY"}}throw Object.assign(Error("Approved neural voice is unavailable."),{status:response.status,...detail});}
   let wave;try{wave=await readWave(response)}catch(error){if(!current()||error?.name==="AbortError")throw new DOMException("Voice cancelled.","AbortError");throw Object.assign(Error("Approved voice response could not be verified."),{code:"VOICE_RESPONSE_INVALID"});}if(!current())throw new DOMException("Voice cancelled.","AbortError");
   const src=url.createObjectURL(wave);
   try{try{onMediaElement(audio)}catch{}await new Promise((resolve,reject)=>{
    let finished=false,started=false;
    const done=(error)=>{if(finished)return;finished=true;cleanup();error?reject(error):resolve()};
    const begin=()=>{if(started||finished||!current())return;started=true;onStart()};
    const ended=()=>done(),error=()=>done(Object.assign(Error("Approved voice playback unavailable."),{code:"PLAYBACK_ERROR"})),abort=()=>done(new DOMException("Voice cancelled.","AbortError"));
    function cleanup(){signal?.removeEventListener("abort",abort);for(const [name,fn] of [["playing",begin],["ended",ended],["error",error]])audio.removeEventListener(name,fn)}
    for(const [name,fn] of [["playing",begin],["ended",ended],["error",error]])audio.addEventListener(name,fn);
    signal?.addEventListener("abort",abort,{once:true});
    if(!current()){abort();return}
    // A browser may reject delayed playback after the original gesture.
    // Retain only this already-authorized in-memory waveform; a trusted
    // foreground caller may resume the same element without another receipt
    // or network call. No autonomous replay, background audio or fallback.
    let attempts=0,waiting=false;
    function playError(e){
     if(finished||!current()){abort();return}
     if(e?.name==="NotAllowedError"&&typeof onAutoplayBlocked==="function"&&attempts<2){
      waiting=true;
      try{onAutoplayBlocked(()=>{
       if(!waiting||finished||!current()||host.navigator?.userActivation?.isActive===false)return false;
       waiting=false;attempts++;try{applyRate();Promise.resolve(audio.play()).then(begin,playError)}catch(x){playError(x)}return true;
      });return}catch{}
     }
     done(Object.assign(Error("Approved voice playback unavailable."),{code:e?.name==="NotAllowedError"?"PLAYBACK_BLOCKED":"PLAYBACK_ERROR"}));
    }
    try{audio.preload="auto";audio.src=src;applyRate();Promise.resolve(audio.play()).then(begin,playError)}catch(e){playError(e)}
   })}finally{try{audio.pause();audio.removeAttribute("src");audio.load();root.DiamondVoiceSpeed?.applyMedia(audio,1)}catch{}url.revokeObjectURL(src);try{onMediaElement(null,audio)}catch{}}
  }
  return {hasMore:voice.hasMore===true};
  }finally{active=false}
 }
 // Output identifiers remain only in this live media player's closure. The
 // UI receives a generic state, never labels/IDs or inferred physical routing.
 function outputState(){if(selectedSink===null)return "system";if(selectedSink==="")return prepared?.sinkId===""||prepared?.sinkId==="default"?"system":"unknown";return routeVerified&&prepared?.sinkId===selectedSink?"selected":"unknown"}
 async function selectOutput({isCurrent=()=>true}={}){const audio=prepared,devices=host.navigator?.mediaDevices;if(selecting||!audio||typeof audio.setSinkId!=="function"||typeof devices?.selectAudioOutput!=="function"||host.navigator?.userActivation?.isActive===false||!isCurrent())return false;const at=++routeSerial;selecting=true;try{const chosen=await devices.selectAudioOutput();if(!isCurrent()||prepared!==audio||at!==routeSerial||typeof chosen?.deviceId!=="string"||chosen.kind&&chosen.kind!=="audiooutput")return false;const id=chosen.deviceId==="default"?"":chosen.deviceId;await audio.setSinkId(id);if(!isCurrent()||prepared!==audio||at!==routeSerial)return false;selectedSink=id;routeVerified=audio.sinkId===id||id===""&&audio.sinkId==="default";return routeVerified}finally{if(at===routeSerial)selecting=false}}
 async function validateOutput({isCurrent=()=>true}={}){const audio=prepared,id=selectedSink,at=routeSerial;if(!id||!isCurrent()||selecting)return outputState();routeVerified=false;try{const devices=await host.navigator?.mediaDevices?.enumerateDevices?.();if(isCurrent()&&audio===prepared&&at===routeSerial&&id===selectedSink)routeVerified=audio?.sinkId===id&&Array.isArray(devices)&&devices.some(d=>d.kind==="audiooutput"&&d.deviceId===id)}catch{}return outputState()}

 function releaseOutput(){if(selectedSink!==null||selecting){prepared=null;selectedSink=null;routeVerified=false;routeSerial++;selecting=false}}
 return Object.freeze({prepare,play,selectOutput,outputState,validateOutput,releaseOutput});
}
const foreground=createPlayer();
root.DiamondNeuralVoice=Object.freeze({createPlayer,describeError,showPlaybackPrompt,prepare:()=>foreground.prepare(),play:options=>foreground.play(options),selectOutput:options=>foreground.selectOutput(options),outputState:()=>foreground.outputState(),validateOutput:options=>foreground.validateOutput(options),releaseOutput:()=>foreground.releaseOutput()});
})(globalThis);
