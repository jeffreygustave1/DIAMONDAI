/* ROYES neural voice. Premium-gated (existing grant, unchanged).
   POST {text, voice?, lang?} -> MP3 chunk + viseme timeline header.
   GET ?sample=<voiceId> -> fixed preview phrase (Premium-gated). */
import {requirePremium,stripForSpeech,visemeTimeline,detectLanguage,voiceFor,voiceById,ROYES_VOICES,base64ToBytes,neuralBudget} from "./_voice-shared.js";

const SAMPLES={
  en:"Hi, I am Royes. I am so happy we can finally talk like this. Tell me what we are building today, and we will get it done together.",
  es:"Hola, soy Royes. Me alegra mucho poder hablar contigo así. Cuéntame qué vamos a crear hoy y lo hacemos juntos.",
  ht:"Bonjou, mwen se Royes. Mwen kontan anpil nou ka pale konsa. Di m kisa n ap bati jodi a, epi n ap fè l ansanm."
};

async function synthesize(env,text,voice,lang,neuralAllowed=true){
  const melo={model:"@cf/myshell-ai/melotts",input:{prompt:text,lang:lang==="es"||lang==="ht"?"es":"en"}};
  const attempts=neuralAllowed?[
    {model:voice.model,input:{text,speaker:voice.speaker}},
    {model:"@cf/deepgram/aura-1",input:{text,speaker:"asteria"}},
    melo
  ]:[melo]; // free daily neural cap reached: MeloTTS, then client device voice
  let lastError=null;
  for(const attempt of attempts){
    try{
      const result=await env.AI.run(attempt.model,attempt.input,{returnRawResponse:true});
      if(result instanceof Response){
        const type=result.headers.get("content-type")||"";
        if(result.ok&&type.startsWith("audio/")){
          const buf=await result.arrayBuffer();
          if(buf.byteLength>500)return {audio:buf,model:attempt.model};
          lastError=new Error("Empty audio from "+attempt.model);continue;
        }
        // JSON body (MeloTTS shape or an error) must never be served as MP3.
        const data=await result.clone().json().catch(()=>null);
        if(data&&typeof data.audio==="string"&&data.audio.length>500){
          return {audio:base64ToBytes(data.audio).buffer,model:attempt.model};
        }
        lastError=new Error(attempt.model+" -> "+result.status+" "+String(data?.error||data?.message||type).slice(0,120));
        continue;
      }
      if(result instanceof ArrayBuffer&&result.byteLength>500)return {audio:result,model:attempt.model};
      if(result&&typeof result.audio==="string"&&result.audio.length>500){
        return {audio:base64ToBytes(result.audio).buffer,model:attempt.model};
      }
      lastError=new Error("Empty audio from "+attempt.model);
    }catch(error){lastError=error;}
  }
  throw lastError||new Error("Voice synthesis unavailable");
}

async function speakResponse(env,text,voiceId,lang,userId){
  const voice=voiceFor(lang,voiceId);
  const neuralAllowed=await neuralBudget(env,userId,text.length);
  const {audio,model}=await synthesize(env,text,voice,lang,neuralAllowed);
  const visemes=visemeTimeline(text);
  const header=btoa(unescape(encodeURIComponent(JSON.stringify(visemes))));
  return new Response(audio,{headers:{
    "Content-Type":"audio/mpeg",
    "Cache-Control":"private, no-store, max-age=0",
    "X-Royes-Voice":voice.id,
    "X-Royes-Model":model,
    "X-Royes-Language":lang,
    "X-Royes-Budget":neuralAllowed?"neural-free-tier":"free-fallback",
    "X-Royes-Visemes":header,
    "Access-Control-Expose-Headers":"X-Royes-Voice,X-Royes-Model,X-Royes-Language,X-Royes-Visemes"
  }});
}

export async function onRequestGet({request,env}){
  const gate=await requirePremium(request,env,"royes-voice-sample",120);
  if(gate.error)return gate.error;
  const url=new URL(request.url);
  if(url.searchParams.get("voices")==="1"){
    return Response.json({voices:ROYES_VOICES.map(v=>({id:v.id,label:v.label,lang:v.lang})),defaultVoice:"thalia",languages:["en","ht","es"]},{headers:{"Cache-Control":"private, no-store"}});
  }
  const voice=voiceById(url.searchParams.get("sample")||"thalia");
  const lang=voice.lang==="es"?(url.searchParams.get("lang")==="ht"?"ht":"es"):"en";
  try{return await speakResponse(env,SAMPLES[lang],voice.id,lang,gate.session.user_id);}
  catch(error){return Response.json({error:"ROYES voice is temporarily unavailable.",detail:String(error?.message||error).slice(0,200)},{status:503});}
}

export async function onRequestPost({request,env}){
  const gate=await requirePremium(request,env,"royes-voice",600);
  if(gate.error)return gate.error;
  let body={};try{body=await request.json();}catch{}
  const text=stripForSpeech(body.text).slice(0,600);
  if(!text)return Response.json({error:"Nothing to speak."},{status:400});
  const lang=["en","ht","es"].includes(body.lang)?body.lang:detectLanguage(text);
  try{return await speakResponse(env,text,body.voice,lang,gate.session.user_id);}
  catch(error){return Response.json({error:"ROYES voice is temporarily unavailable.",detail:String(error?.message||error).slice(0,160)},{status:503});}
}
