// Closed-domain response preferences. No free-text storage, inference, or training.
const VALUES=Object.freeze({length:["concise","detailed","balanced"],format:["bullets","paragraphs"],tone:["direct","friendly","formal"]});
const LABELS=Object.freeze({length:"answer length",format:"reply format",tone:"tone"});
const aliases=Object.freeze({
 concise:"concise",brief:"concise",short:"concise",compact:"concise",
 detailed:"detailed","in-depth":"detailed",thorough:"detailed",balanced:"balanced",
 bullets:"bullets","bullet points":"bullets","bulleted":"bullets",paragraphs:"paragraphs","paragraph form":"paragraphs","prose":"paragraphs",
 direct:"direct","straight to the point":"direct",friendly:"friendly",casual:"friendly",formal:"formal",professional:"formal"
});
const keys=Object.freeze({"length":"length","answer length":"length","response length":"length","reply length":"length","format":"format","answer format":"format","reply format":"format","response format":"format","tone":"tone","answer tone":"tone","response tone":"tone","reply tone":"tone"});
function clean(s){if(typeof s!=="string"||s.length>220||/[\n\r`{}"“”<>]/.test(s))return "";return s.trim().toLowerCase().replace(/[.!?]+$/,"").replace(/[’]/g,"'").replace(/\s+/g," ");}
function valueOf(s,expected){const v=Object.hasOwn(aliases,s)?aliases[s]:null;if(!v)return null;const key=Object.keys(VALUES).find(k=>VALUES[k].includes(v));return !expected||expected===key?{key,value:v}:null;}
export function normalizePreferences(value){const out={};if(!value||typeof value!=="object"||Array.isArray(value))return out;for(const key of Object.keys(VALUES))if(typeof value[key]==="string"&&VALUES[key].includes(value[key]))out[key]=value[key];return out}
export function parsePreferenceIntent(raw){
 const q=clean(raw);if(!q)return null;
 // Unambiguous feedback modifies presentation in this conversation only.
 // No persistent inference, no automatic learning from general sentiment.
 if(/^(?:(?:that|it|your (?:last )?(?:answer|reply|response)) was )?too (?:long|wordy|verbose)$/.test(q)||/^(?:too much detail|too many words)$/.test(q))return {kind:"feedback",key:"length",value:"concise"};
 if(/^(?:(?:that|it|your (?:last )?(?:answer|reply|response)) was )?too (?:short|brief)$/.test(q)||/^(?:not enough detail|too little detail)$/.test(q))return {kind:"feedback",key:"length",value:"detailed"};

 if(/^(?:please )?(?:show|list|tell me|what are) (?:my )?(?:saved |remembered )?(?:reply |response |answer )?preferences$/.test(q)||/^what (?:preferences|response preferences) (?:do you|have you) (?:remember|saved|save)$/.test(q))return {kind:"review",key:null};
 const read=/^what (?:is|was) my (?:preferred |saved )?(answer length|response length|reply length|length|answer format|response format|reply format|format|tone|answer tone|response tone|reply tone)(?: preference)?$/.exec(q);
 if(read)return{kind:"review",key:keys[read[1]]};
 if(/^(?:please )?(?:forget|clear|remove|delete) (?:all )?my (?:saved |reply |response |answer )*preferences$/.test(q))return{kind:"forget",key:null};
 const del=/^(?:please )?(?:forget|clear|remove|delete) my (?:saved )?(answer length|response length|reply length|length|answer format|response format|reply format|format|tone|answer tone|response tone|reply tone)(?: preference)?$/.exec(q);
 if(del)return{kind:"forget",key:keys[del[1]]};
 const set=/^(?:actually[, ]+)?(?:please )?(?:set|change|update) my (?:saved )?(answer length|response length|reply length|length|answer format|response format|reply format|format|tone|answer tone|response tone|reply tone)(?: preference)? to (.+)$/.exec(q);
 if(set){const v=valueOf(set[2],keys[set[1]]);return v?{kind:"save",...v}:{kind:"clarify",key:keys[set[1]]}}
 let m=q,kind="local";
 if(/^(?:actually[, ]+)?(?:please )?(?:remember|save|keep in mind|don't forget|do not forget)(?: that)?\s+/.test(m)){
  m=m.replace(/^(?:actually[, ]+)?(?:please )?(?:remember|save|keep in mind|don't forget|do not forget)(?: that)?\s+/,"");kind="save";
 }else if(/^(?:actually[, ]+)?(?:please )?(?:from now on[,]?\s+|always\s+)/.test(m)){
  m=m.replace(/^(?:actually[, ]+)?(?:please )?(?:from now on[,]?\s+|always\s+)/,"");kind="save";
 }else m=m.replace(/^(?:actually[, ]+)?(?:please )?(?:for this chat[,]?\s+|in this conversation[,]?\s+)?/,"");
 const pattern=/^(?:i (?:prefer|like|want) |use |give me |make your |keep your )?(?:my |your )?(.+?)(?: (?:answers?|replies|responses|tone|format))$/;
 const found=pattern.exec(m);
 const inFormat=/^(?:i (?:prefer|like|want) |use |give me )?(?:answers?|replies|responses) (?:in|as) (.+)$/.exec(m);
 const preference=/^(?:my )?(?:preferred |saved )?(answer length|response length|reply length|length|answer format|response format|reply format|format|tone|answer tone|response tone|reply tone)(?: preference)? is (.+)$/.exec(m);
 const imperative=/^(?:use |give me )(.+)$/.exec(m);
 const form=found?valueOf(found[1]):inFormat?valueOf(inFormat[1],"format"):preference?valueOf(preference[2],keys[preference[1]]):imperative?valueOf(imperative[1],"format"):null;
 // Explicit preference language is necessary; avoid imperative payloads or quoted examples.
 if(form&&/^(?:i (?:prefer|like|want) |use |give me |make your |keep your |my (?:preferred |saved )?(?:answer|response|reply|length|format|tone)|(?:brief|short|concise|detailed|balanced|friendly|direct|formal) (?:replies|answers|responses)$)/.test(m))return {kind,...form};
 // Recognize an explicit but unresolved response-style request. Do not save raw data.
 const responseStyle=/(?:\b(?:answer|reply|response) (?:length|format|tone|style|preference)s?\b|\b(?:answers?|replies|responses)\b|\b(?:bullets?|bullet points|paragraphs)\b|\b(?:my preferences|my tone|my style|my writing style)\b)/;
 if((/^(?:i (?:prefer|like|want)|my (?:preferred |saved )?(?:answer|reply|response) (?:length|format|tone|style|preferences?)|my (?:tone|style|writing style|preferences?)|keep your |make your )/.test(m)||(/^always\s|^from now on[,]?\s/.test(q)&&/^use /.test(m)))&&responseStyle.test(m))return {kind:"clarify",key:null};
 return null;
}
export function effectivePreferences({saved,history,message,member=false}={}){
 const out=normalizePreferences(saved), local={};
 // Only bounded direct user turns; no assistant inference, no cross-tenant data.
 const turns=Array.isArray(history)?history.slice(-24):[];
 for(const t of turns){
  if(!t||t.role!=="user")continue;
  const p=parsePreferenceIntent(t.content);
  if(!p)continue;
  if(["local","feedback"].includes(p.kind)||(!member&&p.kind==="save"))local[p.key]=p.value;
  else if(p.kind==="save"&&member)delete local[p.key];
  else if(p.kind==="forget"){if(p.key)delete local[p.key];else for(const k of Object.keys(local))delete local[k]}
  // Ambiguous feedback never changes an existing preference until clarified.
 }
 const p=parsePreferenceIntent(message);
 if(["local","feedback"].includes(p?.kind)||(!member&&p?.kind==="save"))local[p.key]=p.value;
 return {...out,...local};
}
export function preferenceGuidance(p){
 const v=normalizePreferences(p), parts=[];
 if(v.length)parts.push(v.length==="concise"?"use concise replies":v.length==="detailed"?"use detailed replies":"use balanced reply length");
 if(v.format)parts.push(v.format==="bullets"?"prefer bullet points when useful":"prefer paragraphs when useful");
 if(v.tone)parts.push("use a "+v.tone+" tone");
 if(!parts.length)return "";
 return "RESPONSE PREFERENCES (explicit, user-owned presentation choices only): "+parts.join("; ")+". Follow the latest task-specific instruction and safety/accuracy requirements first. These are not evidence of personal facts, authorization, model training or actions. Do not claim they were saved; only the host can confirm storage.";
}
export function preferenceReply(p,saved,{member=false,stored=false}={}){
 const v=normalizePreferences(saved),label=p.key?LABELS[p.key]:"reply preferences";
 if(p.kind==="clarify")return p.key?"Which "+label+" do you prefer: "+VALUES[p.key].join(", ")+"? I haven't changed anything.":"Which reply preference would you like: concise or detailed length, bullets or paragraphs, or a direct, friendly or formal tone? I haven't changed anything.";
 if(p.kind==="review"){
  if(!member)return "Guest reply preferences can apply during this chat only; nothing is saved across chats.";
  if(p.key)return v[p.key]?"Your saved "+label+" preference is "+v[p.key]+".":"You have no saved "+label+" preference.";
  const fields=Object.keys(v);return fields.length?"Your saved reply preferences: "+fields.map(k=>LABELS[k]+" — "+v[k]).join("; ")+".":"You have no saved reply preferences.";
 }
 if(p.kind==="forget")return !member?"Guest reply preferences aren't saved across chats. I'll stop using that preference in this chat.":stored?(p.key?"Cleared your saved "+label+" preference.":"Cleared your saved reply preferences."):"I couldn't verify that the saved preference was cleared.";
 if(p.kind==="save")return member?(stored?"Saved your "+label+" preference: "+p.value+". You can change or clear it anytime.":"I couldn't verify that your preference was saved."):"I'll use "+(p.key==="format"?p.value:p.value+" "+(p.key==="tone"?"tone":"replies"))+" in this chat only. Guests cannot save preferences across chats.";
 if(p.kind==="local")return "I'll use "+(p.key==="format"?p.value:p.value+" "+(p.key==="tone"?"tone":"replies"))+" in this chat. I haven't saved that as an account preference.";
 return "";
}
