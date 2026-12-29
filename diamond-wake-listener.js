(function(root){
"use strict";
const FOLLOW_UP_MS=7000,RECOGNITION_CYCLE_MS=60000,MAX_RAPID_RESTARTS=6,MAX_NETWORK_RESTARTS=4,CAPTURE_PROOF_MS=8000,MAX_CAPTURE_RESTARTS=2,WAKE_LOCK="diamond-awakening-foreground-mic-v1";
let installPrompt=null;root.addEventListener?.("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event});root.addEventListener?.("appinstalled",()=>{installPrompt=null});
function installedApp(){return root.navigator?.standalone===true||["standalone","window-controls-overlay"].some(mode=>root.matchMedia?.("(display-mode: "+mode+")").matches)}
function desktopBrowser(nav=root.navigator||{},match=root.matchMedia?.bind(root)){
 if(typeof match!=="function")return false;
 const ua=String(nav.userAgent||""),platform=String(nav.platform||"");
 if(nav.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|Windows Phone/i.test(ua)||Number(nav.maxTouchPoints||0)>1)return false;
 if(!/(Windows NT|Macintosh|X11|CrOS|Linux x86_64)/i.test(ua+" "+platform))return false;
 try{return match("(hover: hover) and (pointer: fine)").matches===true&&!match("(pointer: coarse)").matches}catch{return false}
}
function iosSpeech(nav=root.navigator||{}){return /iPhone|iPad|iPod/i.test(String(nav.userAgent||''))||(/Mac/.test(String(nav.platform||''))&&Number(nav.maxTouchPoints||0)>1)}
function installInstructions(){const nav=root.navigator||{};const ios=/iPhone|iPad|iPod/i.test(nav.userAgent||"")||(/Mac/.test(nav.platform||"")&&nav.maxTouchPoints>1);return ios?"Add DIAMOND as an app: in Safari, tap Share, choose Add to Home Screen, enable Open as Web App if offered, then tap Add. Open it from your Home Screen.":"Add DIAMOND as an app: use your browser’s Install app or Add to Home screen menu if offered, then open DiamondChat from your apps. If unavailable, use a browser that supports installing web apps."}
async function offerInstall(note){note(installInstructions());const prompt=installPrompt;if(!prompt)return;installPrompt=null;try{await prompt.prompt();const choice=await prompt.userChoice;if(choice?.outcome==="accepted")note("DIAMOND app added. Open it from your apps to enable voice listening.")}catch{note(installInstructions())}}
// One brand wake identity for every verified account. The actual reply
// persona is selected separately by the verified member entitlement.
function validName(value){return /^diamond$/i.test(String(value||"").trim())?"Diamond":""}
function allowedName(value){return validName(value)}
function parseWake(text,armed=false){
 const value=String(text||"").trim();if(!value)return null;
 const prefix=value.match(/^(?:(?:hey|okay|ok)[\s,.!?;:–—-]+)?diamond(?:[\s,.!?;:–—-]+|$)/i);
 if(prefix){const command=value.slice(prefix[0].length).trim();return {wake:true,command};}
 return armed?{wake:false,command:value}:null;
}
function mount({button,status,isMember,onSignIn,onActiveChange=()=>{},onCommand=async()=>{throw Error('Voice assistant unavailable.')},getMemberKey=()=>"",hasVerifiedPremium=()=>false,isInstalled=installedApp,isDesktop=desktopBrowser,install=offerInstall,onFlash=()=>{},clearFlash=()=>{},neuralPlayer=root.DiamondNeuralVoice?.play,primeAudio=root.DiamondNeuralVoice?.prepare,allowTemporaryDeviceVoice=false,onPlayback=()=>{},onMediaElement=()=>{},localSpeech=null,doc= root.document,Recognition=root.SpeechRecognition||root.webkitSpeechRecognition,synthesis=root.speechSynthesis,Utterance=root.SpeechSynthesisUtterance,schedule=(fn,ms)=>root.setTimeout(fn,ms),cancel=id=>root.clearTimeout(id),now=()=>Date.now(),lockApi=root.navigator?.locks,permissions=root.navigator?.permissions,canListen=()=>true,singleUtteranceRecognition=iosSpeech()}){
 let enabled=false,active=null,turn=null,utterance=null,neuralActive=false,neuralMedia=null,deadline=null,retryTimer=null,recognitionTimer=null,captureProofTimer=null,captureRestarts=0,rapidRestarts=0,initialPending=false,followUpOnReady=false,armed=false,timer=null,memberKey="",premiumVerified=false,hold=null,holdStart=null,suppressClick=false;
 let captureStarted=false,everStarted=false,needsGesture=false,networkRestarts=0,leaseRelease=null,leaseEpoch=0,leasePending=false,permissionStatus=null,permissionEpoch=0;const pauses=new Set();
 function environmentAllowed(){return isInstalled()||isDesktop()}
 function premiumAvailable(){return environmentAllowed()&&isMember()&&hasVerifiedPremium()===true}
 function listeningNote(){return (localSpeech?.isLocal()?"Listening on device for ":"Listening for ")+"“DIAMOND”, “Hey DIAMOND”, “OK DIAMOND”, or “Okay DIAMOND”. Tap to stop."}
 function currentIdentity(){return isMember()?String(getMemberKey()||""):""}
 function eligible(){return environmentAllowed()&&!!memberKey&&currentIdentity()===memberKey&&!doc.hidden}
 function mayCapture(){return enabled&&eligible()&&!needsGesture&&pauses.size===0&&!!leaseRelease&&permissionStatus?.state!=="denied"&&canListen()===true}
 function deviceAvailable(){return allowTemporaryDeviceVoice===true&&!!synthesis&&typeof synthesis.speak==="function"&&typeof Utterance==="function"}
 function speechAvailable(){return typeof neuralPlayer==="function"||deviceAvailable()}
 function engaged(){return enabled}
 // A long hold is informational, never a second wake-name action or
 // microphone start. Existing saved alias preferences are deliberately left
 // untouched and ignored, so no legacy per-account choice can change DIAMOND.
 function explainWake(){if(!environmentAllowed()){note(installInstructions());return}if(!engaged())note("Awakening always listens for DIAMOND. Tap to enable listening.")}
 function clearHold(){if(hold!==null){cancel(hold);hold=null}holdStart=null}
 button.addEventListener("pointerdown",event=>{if(event.button!==undefined&&event.button!==0)return;clearHold();suppressClick=false;holdStart={x:event.clientX,y:event.clientY};hold=schedule(()=>{hold=null;suppressClick=true;explainWake()},550)});
 button.addEventListener("pointermove",event=>{if(holdStart&&Math.hypot(event.clientX-holdStart.x,event.clientY-holdStart.y)>12)clearHold()});
 for(const name of ["pointerup","pointercancel","pointerleave"])button.addEventListener(name,clearHold);
 button.addEventListener("contextmenu",clearHold);
 function note(text){status.textContent=text;button.setAttribute('title',text)}
 function phase(value){button.setAttribute("data-wake-state",value);if(value==="listening")button.classList.add("diamond-wake-active");else button.classList.remove("diamond-wake-active")}
 function resetArmed(){armed=false;if(timer!==null){cancel(timer);timer=null}}
 function followUp(){
   resetArmed();armed=true;note("I’m listening for your next question (7 seconds). Tap to stop.");
   timer=schedule(()=>{resetArmed();if(mayCapture()&&captureStarted&&!turn&&!utterance)note(listeningNote())},FOLLOW_UP_MS);
 }
 function clearRecognition(){
   const old=active;active=null;captureStarted=false;
   if(recognitionTimer!==null){cancel(recognitionTimer);recognitionTimer=null}
   if(captureProofTimer!==null){cancel(captureProofTimer);captureProofTimer=null}
   if(old){old.onstart=old.onresult=old.onerror=old.onend=old.onspeechstart=old.onaudiostart=old.onsoundstart=null;try{old.abort()}catch{}}
 }
 function clearDeadline(){if(deadline!==null){cancel(deadline);deadline=null}}
 function idle(text="Tap the diamond to listen."){
   onActiveChange(false);resetArmed();button.setAttribute("aria-pressed","false");phase("off");note(text);
 }
 function cancelActivity(keepFlash=false){
   clearRecognition();resetArmed();initialPending=false;followUpOnReady=false;
   if(retryTimer!==null){cancel(retryTimer);retryTimer=null}
   const pending=turn;turn=null;neuralActive=false;if(pending)pending.abort();
   if(neuralMedia){neuralMedia=null;try{onPlayback(false);onMediaElement(null)}catch{}}
   if(utterance){utterance.onend=utterance.onerror=null;utterance=null;try{synthesis.cancel()}catch{}}
   clearDeadline();if(!keepFlash)clearFlash();
 }
 function releaseLease(){
   leaseEpoch++;leasePending=false;const free=leaseRelease;leaseRelease=null;try{free?.()}catch{}
 }
 function clearPermission(){permissionEpoch++;if(permissionStatus){try{permissionStatus.removeEventListener?.("change",permissionChanged)}catch{}permissionStatus=null}}
 function permissionChanged(){if(enabled&&permissionStatus?.state==="denied")stop("Microphone permission was revoked. Tap to enable again after changing permission.")}
 function observePermission(){
   if(typeof permissions?.query!=="function")return;
   const epoch=++permissionEpoch;try{Promise.resolve(permissions.query({name:"microphone"})).then(p=>{
     if(epoch!==permissionEpoch||!enabled)return;
     permissionStatus=p;try{p.addEventListener?.("change",permissionChanged)}catch{}permissionChanged();
   },()=>{})}catch{}
 }
 function stop(message="Listening stopped.",keepFlash=false){
   enabled=false;needsGesture=false;everStarted=false;rapidRestarts=0;networkRestarts=0;captureRestarts=0;
   cancelActivity(keepFlash);releaseLease();clearPermission();idle(message);
 }
 function requireGesture(text,{release=false}={}){
   if(!enabled)return;cancelActivity();if(release)releaseLease();needsGesture=true;phase("paused");
   note(text+" Awakening is paused. Tap the diamond to turn it off; tap again to enable.");
 }
 function pause(key,message="Awakening paused while another voice or chat action is active."){
   if(key===undefined||key===null)return;pauses.add(key);if(!enabled)return;
   cancelActivity();phase("paused");note(message+" Listening will resume when it ends. Tap the diamond to turn it off.");
 }
 function resume(key){
   if(!pauses.delete(key)||pauses.size||!enabled)return;
   if(!eligible()){if(!doc.hidden)stop();return}
   if(needsGesture){phase("paused");note("Awakening is paused. Tap the diamond to turn it off; tap again to enable.");return}
   phase("rearming");note("Resuming Awakening…");ensureLease();
 }
 function ensureLease(){
   if(!enabled||!eligible()||needsGesture||pauses.size)return;
   if(leaseRelease){startRecognition();return}
   if(leasePending)return;
   if(typeof lockApi?.request!=="function"){stop("This browser cannot safely coordinate Awakening between open tabs. Use voice typing or a supported browser.");return}
   const epoch=++leaseEpoch;leasePending=true;phase("requesting");
   try{Promise.resolve(lockApi.request(WAKE_LOCK,{mode:"exclusive",ifAvailable:true},lock=>{
     if(epoch!==leaseEpoch)return;
     leasePending=false;
     if(!lock){requireGesture("Another DIAMOND tab is already using Awakening.",{release:true});return}
     if(!enabled||!eligible()||needsGesture||pauses.size)return;
     return new Promise(resolve=>{leaseRelease=resolve;startRecognition()});
   })).catch(()=>{if(epoch===leaseEpoch){leasePending=false;requireGesture("Microphone coordination could not be verified.",{release:true})}})}
   catch{leasePending=false;requireGesture("Microphone coordination could not be verified.",{release:true})}
 }
 function retryRecognition(elapsed,kind="normal"){
   clearRecognition();
   if(!enabled)return;if(!eligible()){if(!doc.hidden)stop();return}
   if(needsGesture||pauses.size)return;
   if(kind==="capture")captureRestarts++;else if(kind==="network"){networkRestarts++;resetArmed()}else if(elapsed<2000)rapidRestarts++;else{rapidRestarts=0;networkRestarts=0}
   if(captureRestarts>MAX_CAPTURE_RESTARTS||rapidRestarts>MAX_RAPID_RESTARTS||networkRestarts>MAX_NETWORK_RESTARTS){
     requireGesture(kind==="capture"?"The browser started recognition but returned no microphone callbacks.":kind==="network"?"The speech service could not reconnect after several attempts.":"Voice recognition repeatedly ended before it could listen.",{release:true});return
   }
   if(retryTimer!==null)cancel(retryTimer);
   phase("rearming");note(kind==="capture"?"Reconnecting Awakening microphone… Tap to stop.":kind==="network"?"Reconnecting Awakening to the speech service… Tap to stop.":"Awakening is rearming… Tap to stop.");
   // A bounded backoff for abnormal endings; normal full cycles and quiet
   // recognition endings rearm without any new user message or permission loop.
   const delay=kind==="capture"?350*2**(captureRestarts-1):kind==="network"?Math.min(8000,750*2**(networkRestarts-1)):Math.min(3000,250*2**rapidRestarts);
   retryTimer=schedule(()=>{retryTimer=null;if(mayCapture())startRecognition()},delay);
 }
 function recoverReply(message){
   if(!enabled)return;cancelActivity(true);
   if(!eligible()){if(!doc.hidden)stop();return}
   if(pauses.size||needsGesture)return;
   phase("rearming");note(message+" Awakening is still enabled; say DIAMOND after it resumes. Tap to stop.");
   retryTimer=schedule(()=>{retryTimer=null;if(mayCapture())startRecognition()},750);
 }
 function startRecognition(){
   if(!mayCapture())return;
   if(active||turn||utterance||retryTimer!==null)return;
   if(localSpeech&&!localSpeech.canStart()){requireGesture("On-device speech is not ready. Open Settings → General.",{release:true});return}
   let recorder;const began=now();let followUpSpeech=false;const accepted=new Map();
   try{
     recorder=new Recognition();active=recorder;recorder.continuous=!singleUtteranceRecognition;recorder.interimResults=false;recorder.lang=root.navigator?.language||"en-US";
     if(localSpeech&&!localSpeech.configureRecorder(recorder)){localSpeech.failLocal();stop("On-device recognition could not start. No cloud fallback. Open Settings → General.");return}
     const current=()=>active===recorder&&mayCapture()&&(!localSpeech||localSpeech.canStart())&&active===recorder&&mayCapture();
     // A recognition-service start is not proof of microphone capture.
     // Require a native audio/sound/speech/result callback on every browser;
     // iOS still uses one utterance per recorder.
     const confirmCapture=()=>{
       if(!current()||captureStarted)return;
       if(captureProofTimer!==null){cancel(captureProofTimer);captureProofTimer=null}
       captureStarted=true;everStarted=true;captureRestarts=0;phase("listening");
       if(initialPending){initialPending=false;if(localSpeech?.isLocal())note(listeningNote());else{onFlash();followUp()}}
       else if(followUpOnReady){followUpOnReady=false;followUp()}
       else if(armed)note("I’m listening for your next question (up to 7 seconds). Tap to stop.");else note(listeningNote());
     };
     recorder.onstart=()=>{
       if(active!==recorder)return;if(!current()){clearRecognition();return}
       if(!captureStarted){phase("requesting");note("Checking microphone… Tap to stop.")}
     };
     recorder.onaudiostart=recorder.onsoundstart=confirmCapture;
     recorder.onspeechstart=()=>{if(current()){confirmCapture();followUpSpeech=armed}};
     recorder.onresult=event=>{
       if(active!==recorder)return;if(!current()){clearRecognition();return}
       confirmCapture();
       for(let i=event.resultIndex||0;i<event.results.length;i++){
         const result=event.results[i];if(!result.isFinal)continue;const text=String(result[0]?.transcript||"");const prior=accepted.get(i);if(prior?.text===text&&now()-prior.at<300)continue;accepted.set(i,{text,at:now()});
         const parsed=parseWake(result[0]?.transcript,armed||followUpSpeech);followUpSpeech=false;rapidRestarts=0;networkRestarts=0;
         if(!parsed)continue;
         if(parsed.wake)onFlash();
         if(parsed.command){void runCommand(parsed.command,recorder);return}
         followUp();
       }
     };
     recorder.onerror=event=>{
       if(active!==recorder)return;if(!current()){clearRecognition();return}
       if(event.error==="no-speech"){retryRecognition(now()-began);return}
       if(localSpeech?.isLocal()&&["language-not-supported","service-not-allowed","network"].includes(event.error)){localSpeech.failLocal();stop("On-device speech recognition is unavailable. No cloud fallback. Open Settings → General to check again.");return}
       if(event.error==="network"){retryRecognition(now()-began,"network");return}
       if(["aborted"].includes(event.error)){retryRecognition(now()-began);return}
       if(event.error==="not-allowed"||event.error==="service-not-allowed"){stop("Microphone permission or speech service access was denied. Check browser and device permissions, then tap to enable again.");return}
       if(event.error==="language-not-supported"){stop("Browser speech recognition does not support your selected language. Change browser language or type.");return}
       requireGesture(event.error==="audio-capture"?"Microphone audio input is unavailable. Check the selected input device.":"Voice recognition was interrupted.",{release:true});
     };
     recorder.onend=()=>{if(active===recorder)retryRecognition(now()-began,!captureStarted?"capture":"normal")};
     recorder.start();
     if(active===recorder&&!captureStarted)captureProofTimer=schedule(()=>{captureProofTimer=null;if(current()&&!captureStarted)retryRecognition(now()-began,"capture")},CAPTURE_PROOF_MS);
     if(active===recorder)recognitionTimer=schedule(()=>{if(active===recorder)retryRecognition(RECOGNITION_CYCLE_MS)},RECOGNITION_CYCLE_MS);
   }catch{requireGesture("Your browser could not restart microphone recognition. It may need a new tap.")}
 }
 function sync(){
   const available=environmentAllowed()&&isMember(),verified=premiumAvailable(),key=available?currentIdentity():"";
   localSpeech?.sync();
   if(key!==memberKey||!available||premiumVerified!==verified){if(engaged())stop();clearHold();memberKey=key;premiumVerified=verified;}
   if(!environmentAllowed()){stop("Add DIAMOND as an app on this device to enable voice listening.");return}
   if(!isMember()){stop("Sign in to use the voice wake listener.");return}
   if(!engaged())idle(Recognition?"Tap the diamond to listen for DIAMOND.":"Voice recognition is unavailable here. Type your message.");
 }
 button.addEventListener("click",event=>{
   if(suppressClick){suppressClick=false;event?.preventDefault?.();return}
   if(engaged()){stop();return}
   if(!environmentAllowed()){install(note);return}
   if(!isMember()){sync();onSignIn?.();return}
   if(doc.hidden){note("Open this page to listen.");return}
   if(pauses.size){note("Finish the active voice or chat action before enabling Awakening.");return}
   if(!Recognition){note("Voice recognition is unavailable here. Type your message.");return}
   if(!speechAvailable()){note("Spoken answers are unavailable here. Type your message.");return}
   if(!eligible()){note("Sign in with a verified account to use Awakening.");return}
   if(localSpeech&&!localSpeech.canStart()){note("Recognition mode is not ready. Check Settings → General. No microphone started.");return}
   if(event?.isTrusted===false){return}
   // Explicit visible user action, never storage or remote tab opt-in.
   if(typeof primeAudio==="function")try{primeAudio()}catch{}
   if(!enabled){
     enabled=true;initialPending=true;everStarted=false;onActiveChange(true);button.setAttribute("aria-pressed","true");observePermission()
   }
   needsGesture=false;rapidRestarts=0;networkRestarts=0;captureRestarts=0;
   note("Requesting microphone access… Tap to cancel.");phase("requesting");ensureLease();
 });
 doc.addEventListener("visibilitychange",()=>{
   if(doc.hidden){clearHold();if(engaged())requireGesture("Awakening paused because this page is hidden.",{release:true});else clearFlash()}
   else if(enabled&&needsGesture)note("Awakening is paused. Tap the diamond to turn it off; tap again to enable.");
 });
 root.addEventListener?.("pagehide",()=>{if(engaged())stop()});
 async function runCommand(command,recorder){
   if(active!==recorder||!mayCapture()||localSpeech&&!localSpeech.canStart()||active!==recorder||!mayCapture())return;
   // Stop capturing before dispatch or synthesis; never listen to our own reply.
   clearRecognition();resetArmed();clearDeadline();
   const controller=new AbortController();turn=controller;
   phase("answering");note((premiumAvailable()?"ROYES":"DIAMOND")+" is answering… Tap to stop.");
   deadline=schedule(()=>recoverReply("Voice answer timed out. No automatic retry was sent."),45000);
   try{
     const reply=await onCommand(command.slice(0,4000),{signal:controller.signal,isCurrent:()=>mayCapture()&&turn===controller&&!controller.signal.aborted});
     if(!mayCapture()||turn!==controller||controller.signal.aborted)return;
     const answer=typeof reply==="string"?reply:reply?.answer,voice=typeof reply==="object"?reply?.voice:null;
     if(typeof answer!=="string"||!answer.trim())throw Error("No answer returned.");
     clearDeadline();
     if(voice||!deviceAvailable()){
       const persona=reply?.persona;
       if(!voice||typeof neuralPlayer!=="function"||!["diamond","royes"].includes(persona)||persona==="royes"&&!premiumAvailable()){recoverReply((root.DiamondNeuralVoice?.describeError?.({code:"VOICE_RECEIPT_MISSING"})||"Approved neural voice unavailable.")+" Read the answer in chat.");return}
       neuralActive=true;const speakingRate=root.DiamondVoiceSpeed?.get()??1;let actualRate=1;note("Preparing approved DIAMOND voice… Tap to stop.");
       const still=()=>mayCapture()&&neuralActive&&turn===controller&&!controller.signal.aborted&&(persona!=="royes"||premiumAvailable());
       deadline=schedule(()=>recoverReply("Approved voice timed out. Read the answer in chat."),root.DiamondVoiceSpeed?.timeout(90000,speakingRate)??90000);
       try{const result=await neuralPlayer({voice,persona,speakingRate,onRateApplied:rate=>{actualRate=rate},signal:controller.signal,isCurrent:still,onStart:()=>{if(still()){phase("speaking");if(persona==="royes")try{onPlayback(true)}catch{}note((persona==="royes"?"ROYES":"DIAMOND")+" is speaking using the approved neural voice"+(root.DiamondVoiceSpeed?.caption(actualRate,speakingRate)||"")+". Tap to stop.")}},onAutoplayBlocked:resume=>{if(!still())throw Error("Voice session ended.");if(typeof root.DiamondNeuralVoice?.showPlaybackPrompt!=="function")throw Error("Playback control unavailable.");root.DiamondNeuralVoice.showPlaybackPrompt({status,doc,resume,still,note})},onMediaElement:(audio,previous)=>{if(persona==="royes"&&audio&&still()){neuralMedia=audio;try{onMediaElement(audio)}catch{}}else if(!audio&&neuralMedia===previous){neuralMedia=null;try{onPlayback(false);onMediaElement(null)}catch{}}}});if(!still())return;neuralActive=false;turn=null;clearDeadline();if(result?.hasMore){recoverReply("The remaining answer is in chat.");return}followUpOnReady=true;startRecognition();}
       catch(error){if(turn===controller)recoverReply((root.DiamondNeuralVoice?.describeError?.(error)||"Approved neural voice unavailable.")+" Read the answer in chat.")}
       return
     }
     const u=new Utterance(answer.slice(0,4000));u.lang=root.navigator?.language||"en-US";const femaleDevice=root.DiamondDeviceVoice?.apply(u,synthesis,u.lang)===true;utterance=u;
     u.onend=()=>{
       if(!mayCapture()||utterance!==u||turn!==controller)return;
       if(!eligible()){stop();return}
       utterance=null;turn=null;clearDeadline();followUpOnReady=true;startRecognition();
     };
     u.onerror=()=>{if(utterance===u)recoverReply("Spoken reply unavailable. Read the answer in chat.")};
     phase("speaking");note((premiumAvailable()?"ROYES":"DIAMOND")+(femaleDevice?" is speaking using a temporary female device voice.":" is speaking using the temporary default device voice (female voice unavailable).")+" Tap to stop.");synthesis.speak(u);
     if(utterance===u)deadline=schedule(()=>recoverReply("Spoken reply timed out. Read the answer in chat."),root.DiamondVoiceSpeed?.timeout(90000,u.rate)??90000);
   }catch{if(turn===controller)recoverReply("Voice answer unavailable. No automatic retry was sent.")}
 }

 sync();return {stop,sync,pause,resume,get active(){return engaged()},get listening(){return captureStarted},get paused(){return enabled&&(needsGesture||pauses.size>0)},get requested(){return enabled}};
}
root.DiamondWakeListener={mount,parseWake,validName,allowedName,installedApp,desktopBrowser,iosSpeech,installInstructions};
})(globalThis);

(function(root){
"use strict";
const KEY="diamond-awakening-recognition-mode";
const STATES=new Set(["available","downloadable","downloading","unavailable"]);
function mount({mode,notice,installButton,refreshButton,controls,onView=()=>{},onChange=()=>{},canUse=()=>false,getMemberKey=()=>"",Recognition=root.SpeechRecognition||root.webkitSpeechRecognition,doc=root.document,nav=root.navigator||{},storage,host=root}={}){
  const lang=String(nav.language||"en-US");
  if(storage===undefined)try{storage=host.localStorage}catch{}
  // Track persisted mode separately from this tab's explicit opt-in. An
  // external move to browser speech is never accepted as an in-tab grant.
  let preference="browser",storageFailed=false,storedToken=null,externalChange=false;
  try{if(!storage||typeof storage.getItem!=="function")throw Error("storage");storedToken=storage.getItem(KEY);if(storedToken==="local")preference="local";else if(storedToken!==null&&storedToken!=="browser")preference="unknown"}catch{preference="unknown";storageFailed=true}
  let state="unchecked",generation=0,identity="",installing=false,checking=false;
  const options=()=>({langs:[lang],processLocally:true});
  function key(){return canUse()&&!doc.hidden?String(getMemberKey()||""):""}
  function supported(){return typeof Recognition==="function"&&typeof Recognition.available==="function"&&typeof Recognition.install==="function"&&!!Recognition.prototype&&"processLocally" in Recognition.prototype}
  function activeLocal(){return preference==="local"}
  function canStart(){reconcileStored();return preference==="browser"||activeLocal()&&!!identity&&identity===key()&&state==="available"&&!installing&&!checking}
  function message(){
    if(preference==="unknown")return (externalChange?"Recognition preference changed in another tab. ":"Could not read the saved recognition preference. ")+"Choose a mode before listening. No microphone will start."
    if(!activeLocal())return "Browser speech service may process microphone audio. Tap Awakening to start.";
    if(!key())return "Sign in and keep DIAMOND open to configure on-device speech.";
    if(!supported())return "This browser does not support on-device speech recognition. No microphone will start in this mode. Choose another supported browser or explicitly change the mode.";
    if(installing||state==="downloading")return "Language pack downloading. Keep this page open and check again; listening will not start automatically.";
    if(checking)return "Checking the local speech language pack. No microphone is used.";
    if(state==="available")return "On-device recognition ready. Tap Awakening, then say DIAMOND. Spoken commands after the wake phrase and during the 7-second reply window send as text to chat; approved voice replies use an encrypted connection. Foreground only.";
    if(state==="downloadable")return "A browser language pack is required. Install it only if you'd like to download it. No microphone starts during installation.";
    if(state==="unavailable")return "This language is unavailable for on-device recognition here. No cloud fallback. Choose another supported browser or explicitly change the mode.";
    if(state==="error")return "On-device recognition could not be verified. Check availability again. No cloud fallback.";
    return "Check availability of the browser's on-device speech language pack. No microphone is used.";
  }
  function render(){
    const hasIdentity=!!key(),local=activeLocal();
    if(controls)controls.hidden=!hasIdentity;
    onView(preference);
    if(mode){mode.value=preference;mode.disabled=!hasIdentity}
    if(notice)notice.textContent=message()+(storageFailed?" Preference applies to this open page only.":"");
    if(installButton){installButton.hidden=!(hasIdentity&&local&&supported()&&state==="downloadable"&&!checking);installButton.disabled=installing||checking||!hasIdentity}
    if(refreshButton){refreshButton.hidden=!(hasIdentity&&local&&supported()&&state!=="available");refreshButton.disabled=installing||checking||!hasIdentity}
  }
  function clear(){generation++;state="unchecked";checking=false;installing=false;identity="";render()}
  function reconcileStored(){
    // Explicit page-only selection remains usable if storage is unavailable.
    if(storageFailed)return false;
    let next;try{next=storage.getItem(KEY)}catch{
      onChange();storageFailed=true;externalChange=false;preference="unknown";clear();return true;
    }
    if(next===storedToken)return false;
    storedToken=next;
    onChange(); // stop the current microphone/voice before adopting any mode
    externalChange=true;
    // A more-private selection propagates (no automatic mic start). Browser
    // mode or deletion in another tab requires this tab's explicit choice.
    preference=next==="local"?"local":"unknown";clear();
    if(activeLocal()&&key()&&supported())void refresh();
    return true;
  }
  async function refresh(){
    const k=key();if(!activeLocal()||!k||!supported()){state="unchecked";render();return}
    if(checking||installing)return;
    identity=k;const token=++generation;checking=true;state="unchecked";render();
    try{const value=await Recognition.available(options());if(token!==generation||key()!==k||!activeLocal())return;state=STATES.has(value)?value:"error"}
    catch{if(token===generation&&key()===k&&activeLocal())state="error"}
    finally{if(token===generation){checking=false;render()}}
  }
  function select(next){
    if(!key()||!["browser","local"].includes(next)||next===preference){render();return}
    onChange();clear();preference=next;externalChange=false;
    try{if(!storage)throw Error("storage");storage.setItem(KEY,next);storedToken=next}catch{storageFailed=true}
    render();if(activeLocal())void refresh();
  }
  async function installExplicit(){
    const k=key();if(!activeLocal()||!k||identity!==k||!supported()||state!=="downloadable"||checking||installing)return;
    const token=++generation;installing=true;render();
    // Browser language downloads are only initiated by this deliberate button.
    // Never auto-start recording after the download, regardless of its result.
    try{
      const ok=await Recognition.install(options());
      if(token!==generation||key()!==k||!activeLocal())return;
      if(ok!==true){state="error";return}
      state="unchecked";
    }catch{if(token===generation&&key()===k&&activeLocal())state="error"}
    finally{
      if(token===generation){installing=false;render();if(state==="unchecked"&&activeLocal()&&key()===k)void refresh()}
    }
  }
  function sync(){
    if(reconcileStored())return;
    if(!activeLocal()){render();return}
    const k=key();if(k!==identity){clear();if(k&&supported())void refresh();return}
    render()
  }
  function configureRecorder(recorder){
    reconcileStored();
    if(preference==="browser")return true;
    if(!canStart()||!activeLocal())return false;
    try{recorder.processLocally=true;return recorder.processLocally===true}catch{return false}
  }
  function failLocal(){
    if(!activeLocal())return;
    generation++;checking=false;installing=false;state="error";render()
  }
  mode?.addEventListener("change",event=>{if(event?.isTrusted===false){render();return}select(mode.value)});
  installButton?.addEventListener("click",event=>{if(event.isTrusted===false)return;void installExplicit()});
  refreshButton?.addEventListener("click",()=>{void refresh()});
  doc.addEventListener("visibilitychange",sync);
  host.addEventListener?.("storage",event=>{
    if(event?.isTrusted===false||event?.storageArea!==storage||event.key!==KEY&&event.key!==null)return;
    sync();
  });
  host.addEventListener?.("pagehide",clear);
  host.addEventListener?.("pageshow",sync);
  host.addEventListener?.("focus",sync);
  sync();return Object.freeze({isLocal:activeLocal,canStart,configureRecorder,failLocal,sync,message,get state(){return state}});
}
root.DiamondAwakeningLocal=Object.freeze({mount});
})(globalThis);
