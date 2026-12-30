/* ROYES neural voice client: sentence-chunked TTS queue, viseme lip sync,
   Whisper mic recording, voice/language settings. Device TTS is fallback only. */
(function(root){
"use strict";
const VOICES=[
 {id:"thalia",label:"Thalia — warm friend",lang:"en"},
 {id:"andromeda",label:"Andromeda — bright",lang:"en"},
 {id:"helena",label:"Helena — calm",lang:"en"},
 {id:"athena",label:"Athena — confident",lang:"en"},
 {id:"sirena",label:"Sirena — Spanish/Creole",lang:"es"},
 {id:"celeste",label:"Celeste — soft Spanish",lang:"es"}
];
const store={
 get(k,d){try{return localStorage.getItem("royes-"+k)||d}catch{return d}},
 set(k,v){try{localStorage.setItem("royes-"+k,v)}catch{}}
};
let voice=store.get("voice","thalia"),language=store.get("language","auto");
const audio=new Audio();audio.preload="auto";audio.setAttribute("playsinline","");
let queue=[],playing=false,current=null,raf=0,generation=0,unlocked=false;
const listeners={viseme:new Set(),state:new Set(),status:new Set()};let lastStatus="";
function report(message,error){lastStatus=message;if(error)console.error("[ROYES voice]",message,error);emit("status",message);}
const emit=(name,value)=>{for(const fn of listeners[name])try{fn(value)}catch{}};
function detectLanguage(text){
 const words=String(text||"").toLowerCase().match(/[\p{L}']+/gu)||[];
 const ht=new Set("mwen ou nou yo se pa ki nan pou bonjou mèsi mesi kreyòl kreyol zanmi renmen vle konnen pale kounye jodi demen anpil bagay ayiti kòman koman lakay moun".split(" "));
 const es=new Set("hola gracias quiero cómo como estás estoy hoy mañana amigo familia casa trabajo español espanol habla tengo nosotros muy también tambien porque cuando donde".split(" "));
 let h=0,s=0;for(const w of words){if(ht.has(w))h+=2;if(es.has(w))s+=1.4;}
 if(/[èò]/.test(String(text).toLowerCase()))h+=2;
 if(/[ñ¡¿]/.test(String(text)))s+=2;
 return h>=2&&h>=s?"ht":s>=2?"es":"en";
}
function strip(text){return String(text||"").replace(/\[\[royes[^\]]*\]\]/gi," ").replace(/```[\s\S]*?```/g," ").replace(/[*_#>|`~]/g," ").replace(/https?:\/\/\S+/g," ").replace(/\s+/g," ").trim();}
function chunkSentences(text,max=280){
 const clean=strip(text).slice(0,2400);if(!clean)return[];
 const parts=clean.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g)||[clean];
 const chunks=[];let cur="";
 for(const part of parts){const p=part.trim();if(!p)continue;
  if(p.length>max){if(cur){chunks.push(cur);cur="";}let rest=p;while(rest.length>max){let cut=rest.lastIndexOf(", ",max);if(cut<80)cut=rest.lastIndexOf(" ",max);if(cut<40)cut=max;chunks.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();}cur=rest;continue;}
  if((cur+" "+p).trim().length>max){chunks.push(cur);cur=p;}else cur=(cur+" "+p).trim();}
 if(cur)chunks.push(cur);return chunks.filter(Boolean);
}
const SILENT_WAV="data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
function unlock(){
 // Prime the SAME <audio> element inside the tap gesture with a valid
 // silent WAV so later async play() calls are allowed (iOS Safari).
 try{const Ctx=root.AudioContext||root.webkitAudioContext;if(Ctx){const ctx=new Ctx();ctx.resume?.();const osc=ctx.createOscillator(),gain=ctx.createGain();gain.gain.value=0;osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+0.01);}}catch{}
 try{audio.muted=true;audio.src=SILENT_WAV;const p=audio.play();
  if(p?.then)p.then(()=>{unlocked=true;audio.pause();audio.muted=false;}).catch(e=>{audio.muted=false;report("Tap Call ROYES once more to enable her voice sound.",e);});
  else{unlocked=true;audio.muted=false;}
 }catch(e){audio.muted=false;report("Voice sound could not start in this browser.",e);}
 return unlocked;
}
function deviceSpeak(text,lang,onDone){
 // Last-resort audible fallback, clearly labelled — never silent failure.
 const synth=root.speechSynthesis,Utterance=root.SpeechSynthesisUtterance;
 if(!synth||!Utterance){onDone?.(false,new Error("No voice available in this browser."));return false;}
 report("Using this device's temporary voice — DIAMOND neural voice unavailable.");
 emit("state","device-voice");
 const chunks=chunkSentences(text,180);let i=0;
 const next=()=>{
  if(i>=chunks.length){emit("state","idle");onDone?.(true);return;}
  const u=new Utterance(chunks[i++]);
  u.lang=lang==="es"?"es-ES":lang==="ht"?"fr-FR":"en-US";u.rate=0.98;u.pitch=1.05;
  try{root.DiamondDeviceVoice?.apply?.(u,synth,u.lang);}catch{}
  u.onend=next;u.onerror=next;
  root.diamondRoyceWorkspace?.setSpeechActive?.(true);
  synth.speak(u);
 };
 try{synth.cancel();}catch{}
 next();return true;
}
async function fetchChunk(text,lang,signal){
 const r=await fetch("/api/royes/voice",{method:"POST",credentials:"same-origin",cache:"no-store",signal,
  headers:{"content-type":"application/json"},body:JSON.stringify({text,voice,lang})});
 if(!r.ok){const data=await r.json().catch(()=>({}));
  throw Object.assign(new Error(data.error||("Voice service error "+r.status)),{status:r.status,code:data.code,detail:data.detail});}
 let visemes=null;
 try{const h=r.headers.get("X-Royes-Visemes");if(h)visemes=JSON.parse(decodeURIComponent(escape(atob(h))));}catch{}
 const blob=await r.blob();
 if(blob.size<500||(blob.type&&!blob.type.startsWith("audio/")))throw new Error("Voice service returned no audio.");
 return {url:URL.createObjectURL(blob),visemes,text,lang,voice:r.headers.get("X-Royes-Voice"),model:r.headers.get("X-Royes-Model")};
}
function driveVisemes(item){
 cancelAnimationFrame(raf);
 const timeline=item?.visemes;
 if(!timeline?.events?.length){emit("viseme",{shape:"rest",open:0,round:0,wide:0,teeth:0});return;}
 const step=()=>{
  if(current!==item||audio.paused||audio.ended){emit("viseme",{shape:"rest",open:0,round:0,wide:0,teeth:0});return;}
  const scale=audio.duration&&isFinite(audio.duration)?timeline.duration/audio.duration:1;
  const t=audio.currentTime*scale;
  let ev=timeline.events[0];
  for(const e of timeline.events){if(e.t<=t)ev=e;else break;}
  emit("viseme",ev);
  root.diamondRoyceWorkspace?.setViseme?.(ev);
  raf=requestAnimationFrame(step);
 };
 raf=requestAnimationFrame(step);
}
async function playNext(gen,onDone){
 if(gen!==generation)return;
 const item=queue.shift();
 if(!item){playing=false;current=null;emit("state","idle");emit("viseme",{shape:"rest",open:0,round:0,wide:0,teeth:0});onDone?.(true);return;}
 current=item;playing=true;emit("state","speaking");
 try{
  const ready=item.ready||fetchChunk(item.text,item.lang,item.signal);
  const next=queue[0];
  if(next&&!next.ready)next.ready=fetchChunk(next.text,next.lang,next.signal).catch(()=>null);
  const clip=await ready;
  if(gen!==generation){if(clip?.url)URL.revokeObjectURL(clip.url);return;}
  if(!clip)throw new Error("Voice unavailable");
  Object.assign(item,clip);
  audio.src=item.url;
  root.diamondRoyceWorkspace?.setSpeechAudio?.(audio);
  report("ROYES speaking"+(item.model?" · "+item.model.split("/").pop():""));
  await audio.play();
  driveVisemes(item);
  await new Promise(resolve=>{const done=()=>{audio.removeEventListener("ended",done);audio.removeEventListener("error",done);resolve();};audio.addEventListener("ended",done);audio.addEventListener("error",done);});
  URL.revokeObjectURL(item.url);
  playNext(gen,onDone);
 }catch(error){
  if(gen!==generation)return;
  playing=false;current=null;
  const remaining=[item.text,...queue.map(q=>q.text)].join(" ");queue=[];
  report("Neural voice failed ("+(error?.code||error?.status||error?.message||"error")+"). Switching to device voice.",error);
  emit("state","error");
  if(!deviceSpeak(remaining,item.lang,(ok)=>onDone?.(ok,error)))onDone?.(false,error);
 }
}
function speak(text,{onDone}={}){
 unlock();stop();
 const gen=++generation;
 const lang=language==="auto"?detectLanguage(text):language;
 const chunks=chunkSentences(text);
 if(!chunks.length){onDone?.(false);return false;}
 const controller=new AbortController();
 queue=chunks.map(t=>({text:t,lang,signal:controller.signal,controller}));
 emit("state","loading");
 playNext(gen,onDone);
 return true;
}
function stop(){
 try{root.diamondRoyceWorkspace?.setSpeechActive?.(false)}catch{}
 generation++;queue.forEach(q=>{try{q.controller?.abort()}catch{}});queue=[];
 cancelAnimationFrame(raf);
 try{audio.pause();audio.removeAttribute("src");audio.load();}catch{}
 try{root.speechSynthesis?.cancel()}catch{}
 playing=false;current=null;
 emit("viseme",{shape:"rest",open:0,round:0,wide:0,teeth:0});
 root.diamondRoyceWorkspace?.setViseme?.({shape:"rest",open:0,round:0,wide:0,teeth:0});
 emit("state","idle");
}
async function preview(voiceId,lang){
 unlock();stop();
 const gen=++generation;
 const r=await fetch("/api/royes/voice?sample="+encodeURIComponent(voiceId)+(lang?"&lang="+lang:""),{credentials:"same-origin",cache:"no-store"});
 if(!r.ok){const data=await r.json().catch(()=>({}));
  throw Object.assign(new Error(data.error||("Preview unavailable ("+r.status+")")),{status:r.status,code:data.code,detail:data.detail});}
 const blob=await r.blob();if(gen!==generation)return;
 if(blob.size<500)throw new Error("Preview returned no audio.");
 audio.src=URL.createObjectURL(blob);
 root.diamondRoyceWorkspace?.setSpeechAudio?.(audio);
 await audio.play();
 report("Hearing "+voiceId+" · "+(r.headers.get("X-Royes-Model")||"neural voice"));
 return r.headers.get("X-Royes-Model");
}
/* Mic recording -> Whisper. Returns {text,language} or throws. */
async function recordAndTranscribe({maxMs=45000,onLevel}={}){
 const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
 try{
  const mime=["audio/webm;codecs=opus","audio/webm","audio/mp4","audio/ogg"].find(m=>root.MediaRecorder?.isTypeSupported?.(m))||"";
  const rec=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);
  const parts=[];rec.ondataavailable=e=>{if(e.data?.size)parts.push(e.data);};
  const stopped=new Promise(resolve=>{rec.onstop=resolve;});
  rec.start(250);
  // Silence detection: stop after 1.6s quiet following speech, or maxMs.
  let ctx=null,analyser=null;
  try{ctx=new (root.AudioContext||root.webkitAudioContext)();const src=ctx.createMediaStreamSource(stream);analyser=ctx.createAnalyser();analyser.fftSize=512;src.connect(analyser);}catch{}
  const started=Date.now();let heard=false,quietSince=0;
  await new Promise(resolve=>{
   const tick=()=>{
    if(rec.state!=="recording"){resolve();return;}
    let level=0;
    if(analyser){const data=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(data);let sum=0;for(const x of data)sum+=x*x;level=Math.sqrt(sum/data.length);}
    onLevel?.(level);
    if(level>0.02){heard=true;quietSince=0;}
    else if(heard&&!quietSince)quietSince=Date.now();
    if((heard&&quietSince&&Date.now()-quietSince>1600)||Date.now()-started>maxMs){try{rec.stop()}catch{}resolve();return;}
    setTimeout(tick,120);
   };tick();
  });
  if(rec.state==="recording")try{rec.stop()}catch{}
  await stopped;ctx?.close?.();
  const blob=new Blob(parts,{type:rec.mimeType||mime||"audio/webm"});
  if(blob.size<1200)throw Object.assign(new Error("No speech heard."),{code:"no-speech"});
  const r=await fetch("/api/royes/transcribe",{method:"POST",credentials:"same-origin",cache:"no-store",
   headers:{"content-type":blob.type,"X-Royes-Language":language==="auto"?"auto":language},body:blob});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(new Error(data.error||"Could not hear that."),{status:r.status});
  return data;
 }finally{stream.getTracks().forEach(t=>t.stop());}
}
function mountSettings(host){
 if(!host||host.querySelector(".royes-voice-settings"))return;
 const doc=host.ownerDocument,wrap=doc.createElement("div");wrap.className="royes-voice-settings";
 wrap.style.cssText="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0;font-size:13px";
 const langSel=doc.createElement("select");langSel.setAttribute("aria-label","ROYES language");
 for(const [v,label] of [["auto","🌐 Auto language"],["en","English"],["ht","Kreyòl Ayisyen"],["es","Español"]]){
  const o=doc.createElement("option");o.value=v;o.textContent=label;langSel.append(o);}
 langSel.value=language;
 langSel.addEventListener("change",()=>{language=langSel.value;store.set("language",language);});
 const voiceSel=doc.createElement("select");voiceSel.setAttribute("aria-label","ROYES voice");
 for(const v of VOICES){const o=doc.createElement("option");o.value=v.id;o.textContent="🎙 "+v.label;voiceSel.append(o);}
 voiceSel.value=voice;
 voiceSel.addEventListener("change",()=>{voice=voiceSel.value;store.set("voice",voice);});
 const play=doc.createElement("button");play.type="button";play.textContent="▶ Hear her voice";
 play.addEventListener("click",async()=>{play.disabled=true;play.textContent="Loading…";
  try{const model=await preview(voice,language==="ht"?"ht":undefined);
   play.textContent="▶ Hear her voice";status.textContent="✓ Voice working"+(model?" · "+model.split("/").pop():"");}
  catch(error){play.textContent="▶ Hear her voice";
   status.textContent="⚠ "+(error?.message||"Voice unavailable")+(error?.detail?" ("+error.detail+")":"")+" — trying device voice…";
   report(status.textContent,error);
   deviceSpeak("Hi, I am Royes. This is my temporary device voice while my neural voice is fixed.",language==="es"?"es":"en");}
  play.disabled=false;});
 const status=doc.createElement("span");status.className="royes-voice-status";
 status.setAttribute("role","status");status.style.cssText="flex:1 1 100%;font-size:12px;opacity:.9";
 status.textContent=lastStatus||"Tap ▶ Hear her voice to test ROYES sound.";
 on("status",m=>{status.textContent=m;});
 wrap.append(langSel,voiceSel,play,status);host.append(wrap);
}
root.DiamondRoyesVoice=Object.freeze({
 version:2,VOICES,audio,unlock,speak,stop,preview,recordAndTranscribe,mountSettings,deviceSpeak,report,
 detectLanguage,chunkSentences,
 get voice(){return voice},set voice(v){voice=v;store.set("voice",v)},
 get language(){return language},set language(v){language=v;store.set("language",v)},
 get speaking(){return playing},
 on(name,fn){listeners[name]?.add(fn);return()=>listeners[name]?.delete(fn);}
});
})(globalThis);
