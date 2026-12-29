/* Local presentation preference only: no account, microphone or entitlement data. */
(function(root){
 "use strict";
 const key="diamond.animation.effects",legacy="diamond.royes.motion.override",choices=["device","on","off"];
 const device=root.matchMedia("(prefers-reduced-motion: reduce)"),listeners=new Set();
 const read=()=>{try{const saved=root.localStorage.getItem(key);if(choices.includes(saved))return saved;if(root.localStorage.getItem(legacy)==="1")return "on"}catch{}return "device"};
 let mode=read();
 const state=()=>Object.freeze({mode,enabled:mode==="on"||mode==="device"&&!device.matches,deviceReduced:device.matches});
 function publish(){const value=state();root.document.documentElement.dataset.diamondAnimationEffects=value.enabled?"on":"off";for(const cb of listeners)cb(value);}
 function set(value){if(!choices.includes(value))return false;mode=value;try{root.localStorage.setItem(key,value);root.localStorage.setItem(legacy,value==="on"?"1":"0")}catch{}publish();return true}
 function subscribe(cb){listeners.add(cb);cb(state());return()=>listeners.delete(cb)}
 device.addEventListener("change",publish);
 root.addEventListener("storage",event=>{if(event.key===key||event.key===legacy||event.key===null){mode=read();publish()}});
 function bind(){const field=root.document.getElementById("animationEffects"),note=root.document.getElementById("animationEffectsStatus");if(!field||!note)return;
  field.addEventListener("change",()=>set(field.value));subscribe(value=>{field.value=value.mode;note.textContent=value.enabled?"Animation effects on.":"Animation effects off. The character stays still; calls and voice audio are unchanged."+(value.deviceReduced&&value.mode==="device"?" Your device requests reduced motion; choose On to enable motion here.":"");});
 }
 root.DiamondAnimationEffects=Object.freeze({state,set,subscribe});publish();if(root.document.readyState==="loading")root.document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();
})(globalThis);
