/* Device-only speaking-speed preference. Does not alter voice identity, synthesis,
 * microphone input, account settings, approved receipts, or relay payloads. */
(function(root){
"use strict";
const KEY="diamondchat-speaking-speed-v1",DEFAULT=1,RATES=Object.freeze([.75,.9,1,1.1,1.25,1.5]);
let memory=DEFAULT,tabOnly=false;
function permitted(value){const n=typeof value==="number"?value:typeof value==="string"&&RATES.some(v=>String(v)===value)?Number(value):NaN;return RATES.includes(n)?n:null}
const normalize=value=>permitted(value)??DEFAULT;
function get(){
 if(tabOnly)return memory;
 try{memory=normalize(root.localStorage.getItem(KEY));return memory}catch{tabOnly=true;return memory}
}
function set(value){
 const n=permitted(value);if(n===null)return false;memory=n;
 try{root.localStorage.setItem(KEY,String(n));tabOnly=false}catch{tabOnly=true}
 return true;
}
const PITCH_PROPERTIES=["preservesPitch","webkitPreservesPitch","mozPreservesPitch"];
function supports(audio){try{return !!audio&&"playbackRate" in audio&&"defaultPlaybackRate" in audio&&PITCH_PROPERTIES.some(k=>k in audio)}catch{return false}}
function applyMedia(audio,requested){
 const n=normalize(requested);
 if(!audio)return DEFAULT;
 let pitch=false;
 if(supports(audio))for(const key of PITCH_PROPERTIES){try{if(key in audio){audio[key]=true;if(audio[key]===true){pitch=true;break}}}catch{}}
 const want=pitch?n:DEFAULT;
 try{audio.defaultPlaybackRate=want;audio.playbackRate=want;if(Number.isFinite(audio.playbackRate)&&Math.abs(audio.playbackRate-want)<.001)return want}catch{}
 try{audio.defaultPlaybackRate=DEFAULT;audio.playbackRate=DEFAULT}catch{}
 return DEFAULT;
}
function applyUtterance(utterance,requested=get()){
 if(!utterance)return DEFAULT;const n=normalize(requested);
 try{utterance.rate=n;if(Math.abs(utterance.rate-n)<.001)return n}catch{}
 try{utterance.rate=DEFAULT}catch{}return DEFAULT;
}
// Retain the original network budget and never shorten a timeout for fast
// playback. Only slower utterances receive a bounded extra allowance.
function timeout(base,requested=get()){
 const safe=Number.isFinite(base)&&base>0?Math.min(base,90000):90000;
 return Math.min(120000,Math.ceil(safe/Math.min(normalize(requested),1)));
}
function caption(applied,requested){
 const n=normalize(applied),want=normalize(requested);return n!==want?" · normal speed to preserve pitch":n===1?"":" · "+n+"×";
}
function mount(panel){
 const input=panel?.querySelector?.("#diamondSpeakingSpeed"),status=panel?.querySelector?.("#diamondSpeakingSpeedStatus");if(!input||!status)return null;
 let available=false;try{available=supports(panel.ownerDocument.createElement("audio"))}catch{}
 function sync(){
  input.value=String(get());input.disabled=!available;
  status.textContent=available?"Applied to the next spoken reply in this browser. This device preference is not saved to your account."+ (tabOnly?" Storage is unavailable; this choice lasts for this tab only.":""):"This browser cannot safely adjust approved-voice speed while preserving pitch. Playback stays at normal speed.";
 }
 const change=event=>{if(event.isTrusted===true&&available)set(input.value);sync()};
 const storage=event=>{if(event.key===KEY||event.key===null){tabOnly=false;sync()}};
 input.addEventListener("change",change);root.addEventListener?.("storage",storage);sync();
 return Object.freeze({sync,destroy(){input.removeEventListener("change",change);root.removeEventListener?.("storage",storage)}});
}
root.DiamondVoiceSpeed=Object.freeze({version:1,rates:RATES,get,set,normalize,supports,applyMedia,applyUtterance,timeout,caption,mount});
})(globalThis);
