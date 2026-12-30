/* Shared ROYES voice helpers: Premium gate, languages, visemes. */
import {getSession,hashSecret} from "../_auth.js";

export const ROYES_VOICES=Object.freeze([
  Object.freeze({id:"thalia",label:"Thalia — warm friend (default)",lang:"en",model:"@cf/deepgram/aura-2-en",speaker:"thalia"}),
  Object.freeze({id:"andromeda",label:"Andromeda — bright and clear",lang:"en",model:"@cf/deepgram/aura-2-en",speaker:"andromeda"}),
  Object.freeze({id:"helena",label:"Helena — calm and elegant",lang:"en",model:"@cf/deepgram/aura-2-en",speaker:"helena"}),
  Object.freeze({id:"athena",label:"Athena — confident and smart",lang:"en",model:"@cf/deepgram/aura-2-en",speaker:"athena"}),
  Object.freeze({id:"sirena",label:"Sirena — Spanish / Creole voice",lang:"es",model:"@cf/deepgram/aura-2-es",speaker:"sirena"}),
  Object.freeze({id:"celeste",label:"Celeste — soft Spanish voice",lang:"es",model:"@cf/deepgram/aura-2-es",speaker:"celeste"})
]);
export const voiceById=(id)=>ROYES_VOICES.find(v=>v.id===id)||ROYES_VOICES[0];
export function voiceFor(lang,voiceId){
  const chosen=voiceById(voiceId);
  if(lang==="es"||lang==="ht")return chosen.lang==="es"?chosen:voiceById("sirena");
  return chosen.lang==="en"?chosen:ROYES_VOICES[0];
}

const HT=new Set("mwen ou nou yo se pa ki nan pou avèk avek bonjou bonswa mèsi mesi kreyòl kreyol zanmi renmen vle konnen pale tande kounye jodi demen anpil bagay fè fe ale vini rete gade manje bwè bwe dòmi domi travay lekòl lekol fanmi pitit ayiti ayisyen kòman koman ye sa a la li nouvo byen mal anpil piti gwo bèl bel lakay kay lajan tan moun fanm gason timoun".split(" "));
const ES=new Set("hola gracias por favor quiero necesito cómo como estás esta estoy bien mal hoy mañana ayer amigo amiga familia casa trabajo escuela dinero tiempo gente mujer hombre niño niña español espanol habla hablar escucha mira ven vamos tengo tienes tiene nosotros ustedes ellos ellas muy mucho poco también tambien porque cuando donde qué que sí si no de la el los las un una en y o con para".split(" "));
const EN=new Set("the and you your yours please thank thanks hello hi how are is am i we they he she it this that with for from have has want need know speak listen today tomorrow friend family home work school money time people good bad very much also because when where what yes no".split(" "));
export function detectLanguage(text){
  const words=String(text||"").toLowerCase().match(/[\p{L}']+/gu)||[];
  if(!words.length)return "en";
  let ht=0,es=0,en=0;
  for(const w of words){if(HT.has(w))ht+=2;if(ES.has(w))es+=1.4;if(EN.has(w))en+=1;}
  if(/[èòà]/.test(String(text).toLowerCase()))ht+=2;
  if(/[ñ¡¿]/.test(String(text)))es+=2;
  if(ht>=2&&ht>=es&&ht>=en)return "ht";
  if(es>=2&&es>en)return "es";
  return "en";
}
export const LANG_NAMES={en:"English",ht:"Haitian Creole (Kreyòl Ayisyen)",es:"Spanish"};

export function stripForSpeech(text){
  return String(text||"")
    .replace(/\[\[royes[^\]]*\]\]/gi," ")
    .replace(/```[\s\S]*?```/g," ")
    .replace(/`([^`]*)`/g,"$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g," ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g,"$1")
    .replace(/https?:\/\/\S+/g," ")
    .replace(/[*_#>|~]/g," ")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu," ")
    .replace(/\s+/g," ").trim();
}
export function chunkSentences(text,max=280){
  const clean=stripForSpeech(text).slice(0,2400);
  if(!clean)return [];
  const parts=clean.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g)||[clean];
  const chunks=[];let cur="";
  for(const part of parts){
    const p=part.trim();if(!p)continue;
    if(p.length>max){
      if(cur){chunks.push(cur);cur="";}
      let rest=p;
      while(rest.length>max){let cut=rest.lastIndexOf(", ",max);if(cut<80)cut=rest.lastIndexOf(" ",max);if(cut<40)cut=max;chunks.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();}
      cur=rest;continue;
    }
    if((cur+" "+p).trim().length>max){chunks.push(cur);cur=p;}else cur=(cur+" "+p).trim();
  }
  if(cur)chunks.push(cur);
  return chunks.filter(Boolean);
}

/* Viseme timeline: grapheme -> mouth shape, timed proportionally.
   Client rescales total duration to the real audio length, so shapes land
   on the exact words. Shapes: rest closed open round teeth wide. */
const SHAPES={
  rest:{open:0,round:0,wide:0,teeth:0},
  closed:{open:0,round:.1,wide:.1,teeth:0},
  open:{open:1,round:.15,wide:.35,teeth:0},
  round:{open:.45,round:1,wide:0,teeth:0},
  teeth:{open:.28,round:0,wide:.7,teeth:1},
  wide:{open:.4,round:0,wide:1,teeth:.35}
};
function shapeFor(ch,next){
  const c=ch.toLowerCase();
  if("mbp".includes(c))return "closed";
  if("ououw".includes(c)||(c==="o"))return "round";
  if("fvsz".includes(c)||(c==="t"&&next==="h"))return "teeth";
  if("eiy".includes(c)||"éè".includes(c))return "wide";
  if("aàáâ".includes(c))return "open";
  if("tdnlrkgcjx".includes(c))return "teeth";
  return "open";
}
export function visemeTimeline(text){
  const clean=stripForSpeech(text);
  const events=[];let t=0;
  const push=(shape,dur)=>{events.push({t:Math.round(t*1000)/1000,shape,...SHAPES[shape]});t+=dur;};
  push("rest",0.05);
  const tokens=clean.match(/[\p{L}']+|[^\p{L}\s]/gu)||[];
  for(const token of tokens){
    if(/^[.!?…]$/.test(token)){push("rest",0.32);continue;}
    if(/^[,;:]$/.test(token)){push("rest",0.16);continue;}
    if(!/^[\p{L}]/u.test(token)){push("rest",0.08);continue;}
    const letters=[...token];
    const per=Math.max(0.045,Math.min(0.11,0.62/Math.max(letters.length,3)));
    letters.forEach((ch,i)=>push(shapeFor(ch,letters[i+1]||""),per));
    push("rest",0.07);
  }
  push("rest",0.08);
  return {duration:Math.round(t*1000)/1000,events};
}

export async function verifiedPremium(env,session){
  if(!session?.user_id||!env.DB)return false;
  try{
    const row=await env.DB.prepare("SELECT l.sub FROM diamond_identity_links l JOIN diamond_owner_premium_grants g ON g.sub=l.sub JOIN users u ON u.id=l.user_id WHERE l.user_id=?").bind(session.user_id).first();
    return typeof row?.sub==="string"&&row.sub.length>0;
  }catch{return false;}
}
/* Dedicated voice limiter. The shared auth rateLimit() hard-caps every
   limit at 20/15min, which chunked sentence TTS exhausts in one call and
   then fails silently with 429 — that is why Royes did not talk. */
export async function voiceRateLimit(env,userId,scope,limit){
  try{
    const key=await hashSecret(scope+"|voice|"+String(userId));
    const now=new Date(),cutoff=new Date(now.getTime()-15*60*1000).toISOString(),stamp=now.toISOString();
    const row=await env.DB.prepare("INSERT INTO auth_attempts (attempt_key,count,window_started_at) VALUES (?,1,?) ON CONFLICT(attempt_key) DO UPDATE SET count=CASE WHEN window_started_at<? THEN 1 ELSE count+1 END, window_started_at=CASE WHEN window_started_at<? THEN excluded.window_started_at ELSE window_started_at END RETURNING count").bind(key,stamp,cutoff,cutoff).first();
    return (row?.count||0)<=limit;
  }catch{return true;} // never let limiter storage silence her voice
}
/* FREE-TIER GUARD (Jeffrey: Diamond fully independent, no money spending).
   Neural Aura voice is capped per member per day inside Workers AI's free
   allocation; past the cap Royes degrades to MeloTTS, then device voice.
   Voice can never run up a bill. */
export const NEURAL_CHARS_PER_DAY=6000;
export async function neuralBudget(env,userId,chars){
  try{
    const day=new Date().toISOString().slice(0,10);
    const key=await hashSecret("royes-neural-chars|"+day+"|"+String(userId));
    const row=await env.DB.prepare("INSERT INTO auth_attempts (attempt_key,count,window_started_at) VALUES (?,?,?) ON CONFLICT(attempt_key) DO UPDATE SET count=count+excluded.count RETURNING count")
      .bind(key,chars,new Date().toISOString()).first();
    return (row?.count||0)<=NEURAL_CHARS_PER_DAY;
  }catch{return false;} // storage doubt -> free path, never paid path
}
export async function requirePremium(request,env,scope,limit=240){
  const url=new URL(request.url),origin=request.headers.get("Origin"),site=request.headers.get("Sec-Fetch-Site");
  if(origin&&origin!==url.origin||site&&site!=="same-origin"&&site!=="none")return {error:Response.json({error:"Request origin is unavailable.",code:"ORIGIN"},{status:403})};
  const session=await getSession(request,env,{strict:true}).catch(()=>null);
  if(!session?.user_id)return {error:Response.json({error:"Sign in with Diamond ID, then call ROYES again.",code:"NO_SESSION"},{status:401})};
  if(!await verifiedPremium(env,session))return {error:Response.json({error:"ROYES voice requires a verified Premium account.",code:"PREMIUM_UNVERIFIED"},{status:403})};
  if(!await voiceRateLimit(env,session.user_id,scope,limit))return {error:Response.json({error:"ROYES voice hit its usage limit. Wait a few minutes and try again.",code:"RATE_LIMITED"},{status:429})};
  return {session};
}
export function base64ToBytes(b64){
  const bin=atob(b64),bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  return bytes;
}
export function bytesToBase64(bytes){
  let bin="";const chunk=0x8000;
  for(let i=0;i<bytes.length;i+=chunk)bin+=String.fromCharCode(...bytes.subarray(i,i+chunk));
  return btoa(bin);
}
