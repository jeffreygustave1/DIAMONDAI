/* ROYES hearing: Whisper STT (iPhone/Firefox friendly, en/ht/es).
   POST raw audio bytes, header X-Royes-Language: en|ht|es|auto. */
import {requirePremium,detectLanguage,bytesToBase64} from "./_voice-shared.js";

export async function onRequestPost({request,env}){
  const gate=await requirePremium(request,env,"royes-transcribe",240);
  if(gate.error)return gate.error;
  const buf=await request.arrayBuffer().catch(()=>null);
  if(!buf||buf.byteLength<1200)return Response.json({error:"No speech heard."},{status:400});
  if(buf.byteLength>8*1024*1024)return Response.json({error:"That recording was too long."},{status:413});
  const hint=request.headers.get("X-Royes-Language");
  const input={audio:bytesToBase64(new Uint8Array(buf)),task:"transcribe",vad_filter:true,
    initial_prompt:"Royes, Diamond, DiamondSite, Diamond Cloud, Jeffrey, Haiti, Ayiti, Kreyòl, Haitian Creole, español."};
  if(["en","ht","es"].includes(hint))input.language=hint;
  try{
    const result=await env.AI.run("@cf/openai/whisper-large-v3-turbo",input);
    const text=String(result?.text||"").trim();
    if(!text)return Response.json({error:"No speech heard."},{status:422});
    return Response.json({text,language:["en","ht","es"].includes(hint)?hint:detectLanguage(text)},{headers:{"Cache-Control":"private, no-store"}});
  }catch(error){
    return Response.json({error:"ROYES could not hear that clearly. Try again.",detail:String(error?.message||error).slice(0,160)},{status:503});
  }
}
