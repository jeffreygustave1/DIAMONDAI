import {mountRoyePuppet} from "./approved-puppet.mjs?v=both-feet-glass-cadence-1";
import {ACTION_VERSION,AVATAR_ACTIONS,normalizeAvatarAction} from "./avatar-actions.mjs?v=4";
// Local animation cues only. These recognize explicit phrasing in the actual
// returned answer, not the member's emotions, the assistant's feelings, or
// evidence that an outside action succeeded. Unclear text stays neutral.
export function replyExpressionTone(answer){
 if(typeof answer!=="string")return "neutral";
 const text=answer.slice(0,420).replace(/^\s*[-*#]+\s*/gm,"").replace(/’/g,"'").trim();
 if(!text||text.includes(String.fromCharCode(96).repeat(3)))return "neutral";
 const opening=text.slice(0,220);
 if(/^(?:i(?:'m| am) sorry|sorry|unfortunately|that sounds|that's difficult|i understand how difficult|i can't confirm|i cannot confirm|i wasn't able|i couldn't|i can(?:not|'t) verify|the (?:request|response|connection|service) (?:failed|timed out|was interrupted)|no[, .]|not yet|i don't know|i don't have enough)/i.test(opening))return "careful";
 if(/^(?:great(?: news)?|wonderful|congratulations|well done|nice work|that's great|you did it|happy birthday|excellent|glad to hear|absolutely)[!,. ]/i.test(opening)&&!/\b(?:but|however|unfortunately|failed|not|no|never|isn't|aren't|wasn't|weren't|didn't|doesn't|don't|can't|cannot|couldn't|won't|error|problem)\b/i.test(opening))return "warm";
 return "neutral";
}
export function mountApprovedWorkspace({legacy,mainHost,previewHost,center,isPremium,getMemberKey,onPortrait,verifyPremium,onActionStatus=()=>{}}){
 const doc=mainHost.ownerDocument,stage=doc.createElement("div"),profile=doc.createElement("div");
 stage.className="royes-approved-background";stage.setAttribute("aria-hidden","true");
 // Keep the exact conversation canvas aligned to the visible center box,
 // not its scrolling transcript. Profile/call still reparent the same canvas.
 const conversationHost=center.parentElement;
 const updateBounds=()=>{
  const r=center.getBoundingClientRect(),host=conversationHost.getBoundingClientRect();
  if(!center.clientWidth||!center.clientHeight)return;
  const values={"--royes-stage-x":r.left-host.left+center.clientLeft,"--royes-stage-y":r.top-host.top+center.clientTop,"--royes-stage-width":center.clientWidth,"--royes-stage-height":center.clientHeight};
  for(const [key,value] of Object.entries(values))if(conversationHost.style.getPropertyValue(key)!==value+"px")conversationHost.style.setProperty(key,value+"px");
 };
 const placeBackground=()=>{
  if(stage.parentNode!==conversationHost)conversationHost.insertBefore(stage,center);
  stage.className="royes-approved-background";updateBounds();
 };
 const boundsObserver=new ResizeObserver(updateBounds);
 boundsObserver.observe(center);boundsObserver.observe(conversationHost);
 window.addEventListener("resize",updateBounds,{passive:true});
 const section=doc.createElement("section");section.className="diamond-royce-character royes-approved-panel";section.hidden=true;section.setAttribute("aria-label","Approved ROYES seated character");
 const scene=doc.createElement("div");scene.className="diamond-royce-scene";section.append(scene);
 const status=doc.createElement("p");status.className="diamond-royce-character-status";status.textContent="Original approved character · articulated 2D";section.append(status);
 let owner="",puppet=null,old=legacy,ready=false,disposed=false,textTurn=null;const preference=matchMedia("(prefers-reduced-motion: reduce)");const effects=globalThis.DiamondAnimationEffects;let motionState=effects?.state()||{mode:"device",enabled:!preference.matches,deviceReduced:preference.matches};const motionButton=doc.createElement("button");motionButton.type="button";motionButton.className="royes-motion-optin";motionButton.hidden=true;section.append(motionButton);function syncMotionButton(){motionButton.hidden=!motionState.deviceReduced||(mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true");motionButton.textContent=motionState.enabled?"Use device motion preference (pause ROYES)":"Animate ROYES on this device";motionButton.setAttribute("aria-pressed",String(motionState.enabled));}motionButton.addEventListener("click",()=>{if(!ready||!owner||member()!==owner||!motionState.deviceReduced)return;effects?.set(motionState.enabled?"device":"on")});
 const headerAvatar=mainHost.querySelector("#premiumProfileAvatar");
 const mirrors=new Map(),mirrorFrames=new Map();
 // Downsample the verified live WebGL frame into tiny head-and-shoulders
 // canvases. One renderer, one clock, no video capture or extra GPU scene.
 const visibleMirror=element=>{
  if(doc.hidden||!element?.isConnected||!element.getClientRects().length)return false;
  const r=element.getBoundingClientRect();
  return r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight;
 };
 function clearMirrors(){for(const [host,c] of mirrors){c.remove();delete host.dataset.royesLiveAvatar;}mirrors.clear();mirrorFrames.clear();}
 function mirrorFrame(source,pose){
  if(!ready||!owner||member()!==owner||doc.hidden||!source)return;
  for(const host of [previewHost,headerAvatar]){
   if(!visibleMirror(host))continue;
   let c=mirrors.get(host);
   if(!c?.isConnected){
    c=doc.createElement("canvas");c.width=c.height=96;c.className="royes-live-avatar";c.setAttribute("aria-hidden","true");host.append(c);mirrors.set(host,c);
   }
   const ctx=c.getContext("2d");if(!ctx)continue;
   ctx.clearRect(0,0,c.width,c.height);
   ctx.drawImage(source,source.width*337/1024,source.height*44/1536,source.width*358/1024,source.height*358/1536,0,0,c.width,c.height);
   host.dataset.royesLiveAvatar="true";mirrorFrames.set(host,pose.frames);
  }
 }
 // Text conversations are silent. Store only a bounded numeric presentation
 // envelope derived from the actual returned reply, not its text or audio.
 const now=()=>performance.now();
 let currentAction=null,lastAction=null;
 function actionVersion(){return ready&&owner&&member()===owner&&!doc.hidden&&motionState.enabled&&puppet?.snapshot()?.authorized===true&&visibleMirror(stage)?ACTION_VERSION:null;}
 const needsFootProof=name=>name==="tapGroundedFoot"||name==="adjustBothFeet";
 function feetVisible(name){
  const canvas=stage.querySelector("canvas");if(!canvas)return false;
  const r=canvas.getBoundingClientRect(),s=stage.getBoundingClientRect(),w=Math.min(r.width,r.height*2/3),h=w*1.5;
  const visible=(fx,fy)=>{const x=r.left+(r.width-w)/2+w*fx,y=r.top+(r.height-h)/2+h*fy;return w>=80&&x>=Math.max(0,s.left)&&x<=Math.min(innerWidth,s.right)&&y>=Math.max(0,s.top)&&y<=Math.min(innerHeight,s.bottom);};
  return visible(.26,.96)&&(name!=="adjustBothFeet"||visible(.74,.91));
 }
 function finishAction(a,status){
  delete stage.dataset.groundedAction;
  lastAction={name:a.name,status,frames:a.frames,proofPixels:a.proofPixels||0,...(a.name==="adjustBothFeet"?{crossedProofPixels:a.crossedProofPixels||0}:{})};
  currentAction=null;
  if(needsFootProof(a.name)){try{onActionStatus({...lastAction,inCall:!!a.inCall});}catch{}}
 }
 function cancelAction(){if(currentAction)finishAction(currentAction,"cancelled");}
 function startAction(packet){
  cancelAction();
  const name=packet?.version===ACTION_VERSION?normalizeAvatarAction(packet.name):null;
  if(!name)return false;
  const a={name,owner,start:now(),frames:0,peak:false,proofPixels:0,crossedProofPixels:0,proofAttempts:0,inCall:(mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true")};
  if(!actionVersion()||needsFootProof(name)&&!feetVisible(name)){if(needsFootProof(name))finishAction(a,"not-confirmed");return false;}
  currentAction=a;lastAction=null;if(needsFootProof(name))stage.dataset.groundedAction="true";return true;
 }
 function actionActivity(){
  const a=currentAction;if(!a)return null;
  if(a.owner!==member()||a.inCall!==((mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true"))){cancelAction();return null;}
  if(!actionVersion()){if(needsFootProof(a.name))finishAction(a,"not-confirmed");else cancelAction();return null;}
  const age=(now()-a.start)/1000;
  const proven=!needsFootProof(a.name)||a.proofPixels>=12&&(a.name!=="adjustBothFeet"||a.crossedProofPixels>=12);
  if(age>=AVATAR_ACTIONS[a.name]/1000){
   finishAction(a,a.peak&&a.frames>=3&&proven?"rendered":needsFootProof(a.name)?"not-confirmed":"interrupted");return null;
  }
  if(needsFootProof(a.name)&&!feetVisible(a.name)){finishAction(a,"not-confirmed");return null;}
  return {name:a.name,age,needsProof:needsFootProof(a.name)&&!proven&&a.proofAttempts<3};
 }
 function actionFrame(frame){
  if(!currentAction||currentAction.name!==frame.name)return;
  currentAction.frames++;
  if(Number.isInteger(frame.proofPixels)){currentAction.proofAttempts++;currentAction.proofPixels=Math.max(currentAction.proofPixels,frame.proofPixels);}
  if(Number.isInteger(frame.crossedProofPixels))currentAction.crossedProofPixels=Math.max(currentAction.crossedProofPixels,frame.crossedProofPixels);
  const fraction=frame.age*1000/AVATAR_ACTIONS[frame.name];if(fraction>.25&&fraction<.7)currentAction.peak=true;
 }

 function cancelTextTurn(){cancelAction();textTurn=null;puppet?.clearTextReaction?.()}
 function beginTextTurn(){
  cancelTextTurn();
  if(disposed||!owner||member()!==owner||doc.hidden||!motionState.enabled||(mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true"))return null;
  const token=Object.freeze({});textTurn={owner,token,phase:"thinking",start:now(),expires:now()+120000};
  return token;
 }
 function finishTextTurn(token){
  if(token&&textTurn?.token===token&&textTurn.phase==="thinking")cancelTextTurn();
 }
 function replyTextTurn(token,answer,packet){
  if(!motionState.enabled||!token||textTurn?.token!==token||textTurn.phase!=="thinking"||textTurn.owner!==member()||doc.hidden||(mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true"))return false;
  if(typeof answer!=="string"||!answer.trim()){cancelTextTurn();return false;}
  // Short text-guided expression. Punctuation permits tiny pauses; accents
  // vary with actual returned word lengths, not a synthetic repeating loop.
  const words=answer.slice(0,420).match(/[\p{L}\p{N}]+|[.,!?;:]/gu)||[];
  if(!words.length){cancelTextTurn();return false;}
  const cues=words.slice(0,32).map(w=>/^[.,!?;:]$/.test(w)?0:Math.min(.82,.36+.045*w.length));
  const start=now(),duration=Math.min(6500,Math.max(1100,cues.length*185+450));
  textTurn={...textTurn,phase:"reply",start,expires:start+duration,cues,tone:replyExpressionTone(answer)};
  if(packet)startAction(packet);
  return true;
 }
 function textActivity(){
  if(!textTurn)return null;
  if(textTurn.owner!==member()||doc.hidden||(mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true")){cancelTextTurn();return null;}if(now()>=textTurn.expires){textTurn=null;puppet?.clearTextReaction?.();return null;}
  if(textTurn.phase==="thinking")return {phase:now()-textTurn.start<320?"listening":"thinking",expression:0};
  const age=now()-textTurn.start,span=textTurn.expires-textTurn.start,edge=Math.min(1,age/180,(span-age)/220);
  const progress=Math.min(textTurn.cues.length-.001,age/span*textTurn.cues.length),index=Math.floor(progress),fraction=progress-index;
  return {phase:"text-reply",tone:textTurn.tone,expression:Math.max(0,edge)*textTurn.cues[index]*Math.pow(Math.sin(Math.PI*fraction),1.25)};
 }
 function visibility(){if(doc.hidden)cancelTextTurn();}
 doc.addEventListener("visibilitychange",visibility);
 const member=()=>isPremium()?String(getMemberKey()||""):"";
 function place(){
  if(!ready||!owner)return;
  if(!section.isConnected)mainHost.insertBefore(section,mainHost.querySelector(".diamond-royce-call"));
  const panel=!mainHost.hidden;section.hidden=!panel;syncMotionButton();
  if(panel){if(stage.parentNode!==scene)scene.append(stage);stage.className="royes-approved-stage"}else{placeBackground()}
 }
 function clear(){cancelAction();lastAction=null;ready=false;clearMirrors();stage.remove();section.remove();previewHost.replaceChildren();onPortrait("");}
 function sync(){
  if(disposed)return;const next=member();
  if(next!==owner){cancelTextTurn();lastAction=null;owner=next;puppet?.destroy();puppet=null;if(ready)clear();if(next){
   const expected=next;
   placeBackground();
   puppet=mountRoyePuppet(stage,{profileHost:profile,motionPreference:motionState.mode,assetPath:"/api/royes/model?character=royes&format=seated",
    getMotionState:()=>(mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true")?mainHost.dataset.inlineVoicePhase||mainHost.querySelector(".diamond-royce-call")?.dataset.phase||"idle":"idle",
    getTextActivity:textActivity,getActionActivity:actionActivity,onActionFrame:actionFrame,mirrorHosts:[previewHost,headerAvatar],onFrame:mirrorFrame,
    verifyPremium:async()=>member()===expected&&await verifyPremium(expected)&&member()===expected,
    onReady:url=>{if(member()!==expected)return;old?.destroy();old=null;ready=true;puppet?.setMotionPreference?.(motionState.mode);section.hidden=mainHost.hidden;
      const img=doc.createElement("img");img.src=url;img.alt="";previewHost.replaceChildren(img);onPortrait(url);place()},
    onRelease:()=>{if(ready){clear();}else stage.remove();}
   });
  }}
  if((mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true")&&textTurn)cancelTextTurn();
  if(currentAction&&currentAction.inCall!==((mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true")))cancelAction();
  old?.sync();
  // The existing verified fallback panel must participate in the modal layout
  // immediately, while its asynchronous renderer reconciles on the next frame.
  // Keep it hidden for guests and whenever the actual modal/call is closed.
  if(old&&!ready){const fallback=mainHost.querySelector(".diamond-royce-character:not(.royes-approved-panel)");if(fallback)fallback.hidden=!owner||mainHost.hidden;}
  place();
 }
 const unsubscribe=effects?.subscribe(value=>{motionState=value;if(!value.enabled)cancelTextTurn();puppet?.setMotionPreference?.(value.mode);syncMotionButton()});
 const observer=new MutationObserver(sync);observer.observe(mainHost,{attributes:true,attributeFilter:["hidden","data-profile-open","data-call-active","data-inline-voice-active","data-inline-voice-phase"]});
 sync();return Object.freeze({sync,actionVersion,callAction:packet=>(mainHost.dataset.inlineVoiceActive==="true"||mainHost.dataset.callActive==="true")&&startAction(packet),cancelCallAction:()=>{if(currentAction?.inCall)cancelAction()},beginTextTurn,finishTextTurn,replyTextTurn,cancelTextTurn,snapshot:()=>{const state=puppet?.snapshot();return state?{...state,avatarAction:currentAction?{name:currentAction.name,status:"rendering",frames:currentAction.frames,proofPixels:currentAction.proofPixels}:lastAction,sidebarFrame:mirrorFrames.get(previewHost)||0,profileFrame:mirrorFrames.get(headerAvatar)||0}:state},setSpeechActive:value=>puppet?.setSpeechActive(value),speechBoundary:length=>puppet?.speechBoundary(length),setSpeechAudio:audio=>puppet?.setSpeechAudio(audio),destroy(){disposed=true;unsubscribe?.();cancelTextTurn();doc.removeEventListener("visibilitychange",visibility);observer.disconnect();boundsObserver.disconnect();window.removeEventListener("resize",updateBounds);puppet?.destroy();old?.destroy();clear()}});
}
