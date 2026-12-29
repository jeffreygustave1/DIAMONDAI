// Generated from functions/_clock-context.mjs (browser-only functions).
(()=>{
// Private shared browser/server clock adapter. No network calls or permission APIs.
// Existing host entitlement, signed session, and private call policies stay authoritative.
const DIRECT=/^(?:what(?:'s| is) (?:(?:the )?(?:current |local )|the )time(?: right now| here| for me)?|what time is it(?: right now| here| for me| on my device)?|(?:can|could) you tell me (?:the (?:current |local )?time|what time it is)(?: right now| here| for me)?|tell me (?:the (?:current |local )?time|what time it is)(?: right now| here| for me)?)$/i;
const PROVENANCE=/^(?:how (?:do|did|can|could) you know(?: (?:that )?it(?:'s| is))? (?:morning|afternoon|evening|night|the time|my local time)|how (?:you know|you knew)(?: (?:that )?it(?:'s| is))? (?:morning|afternoon|evening|night|the time|my local time)|how (?:do|did|can|could) you know (?:my|the|what) (?:local )?time(?: is it)?|how (?:do|did|can|could) you know the time|how (?:do|did|can|could) you (?:get|read|know|see) (?:my|the) (?:device |local |system )?(?:time|clock|time zone))$/i;
const ACCESS_EXPLICIT=/^(?:(?:how (?:do|can|could) i|can i) (?:give|grant|allow) you access to (?:my|the) (?:device |local |system )?(?:time|clock|time zone)|(?:how (?:do|can|could) i|can i) (?:enable|share|provide) (?:my|the) (?:device |local |system )?(?:time|clock|time zone)(?: with you)?|(?:do|can) you (?:have|get) access to (?:my|the) (?:device |local |system )?(?:time|clock|time zone))$/i;
const ACCESS_FOLLOWUP=/^(?:how (?:do|can|could) i (?:give|grant|allow) you access|can i (?:give|grant|allow) you access|how (?:do|can|could) i (?:enable it|allow that|give you permission)|what permission (?:do|would) you need)$/i;
function clean(value){
 if(typeof value!=="string"||value.length>200||/[\r\n\x60{}"“”]/.test(value))return "";
 return value.trim().replace(/’/g,"'").replace(/[?.!]+$/,"").trim();
}
function isClockAccessFollowup(message){return ACCESS_FOLLOWUP.test(clean(message));}
function clockIntent(message,verifiedHistory=[]){
 const q=clean(message);
 if(!q)return "";
 if(DIRECT.test(q))return "local-time";
 if(PROVENANCE.test(q))return "provenance";
 if(ACCESS_EXPLICIT.test(q))return "access-help";
 // Only the immediately preceding trusted conversation pair. No assistant
 // content alone, arbitrary context strings, old topic or browser role claims.
 if(!ACCESS_FOLLOWUP.test(q)||!Array.isArray(verifiedHistory))return "";
 const recent=verifiedHistory.slice(-3);
 const tail=recent[recent.length-1];
 if(tail?.role==="user"&&clean(tail.content)===q)recent.pop();
 const prior=recent[recent.length-2],reply=recent[recent.length-1];
 if(reply?.role!=="assistant"||prior?.role!=="user")return "";
 return DIRECT.test(clean(prior.content))||PROVENANCE.test(clean(prior.content))||ACCESS_EXPLICIT.test(clean(prior.content))?"access-help":"";
}
function validIanaZone(value){
 if(typeof value!=="string"||value.length>100||!(/^(?:UTC|[A-Za-z][A-Za-z0-9_+.-]*(?:\/[A-Za-z][A-Za-z0-9_+.-]*)+)$/).test(value))return "";
 try{return Intl.DateTimeFormat("en-US",{timeZone:value}).resolvedOptions().timeZone||""}catch{return ""}
}
function deviceClockPayload(message,{member=false,hasAttachments=false,screenShareActive=false,readZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone}={}){
 // Browser flag limits collection; it never grants server authority.
 if(member!==true||hasAttachments||screenShareActive||clockIntent(message)!=="local-time")return {};
 let zone="";try{zone=validIanaZone(readZone())}catch{}
 return zone?{deviceTimeZone:zone}:{};
}

window.DiamondClockContext=Object.freeze({deviceClockPayload});
})();
