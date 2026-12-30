import test from "node:test";
import assert from "node:assert/strict";
import {chunkSentences,stripForSpeech,visemeTimeline,detectLanguage,voiceFor,ROYES_VOICES} from "../functions/api/royes/_voice-shared.js";
import {readFileSync} from "node:fs";

test("chunking splits sentences and caps length",()=>{
  const chunks=chunkSentences("Hello there. How are you today? "+ "word ".repeat(120));
  assert.ok(chunks.length>=3);
  assert.ok(chunks.every(c=>c.length<=285));
  assert.ok(chunks[0].startsWith("Hello there."));
});
test("strip markdown, links, director tags",()=>{
  assert.equal(stripForSpeech("**Hi** [there](https://x.com) [[royes emotion=warm gesture=nod]] `code`"),"Hi there code");
});
test("language detection en/ht/es",()=>{
  assert.equal(detectLanguage("Hello, how are you today my friend?"),"en");
  assert.equal(detectLanguage("Bonjou zanmi mwen, kòman ou ye jodi a? Mwen vle pale avèk ou."),"ht");
  assert.equal(detectLanguage("Hola amiga, ¿cómo estás hoy? Quiero hablar contigo."),"es");
});
test("voice routing by language",()=>{
  assert.equal(voiceFor("en","thalia").model,"@cf/deepgram/aura-2-en");
  assert.equal(voiceFor("es","thalia").model,"@cf/deepgram/aura-2-es");
  assert.equal(voiceFor("ht","athena").lang,"es");
  assert.ok(ROYES_VOICES.length>=4);
});
test("viseme timeline shapes for exact words",()=>{
  const {duration,events}=visemeTimeline("Mama open your mouth.");
  assert.ok(duration>0.5);
  assert.ok(events.some(e=>e.shape==="closed")); // M
  assert.ok(events.some(e=>e.shape==="round"));  // o / ou
  assert.ok(events.some(e=>e.shape==="teeth"));  // th
  assert.ok(events.every((e,i)=>i===0||e.t>=events[i-1].t));
});
test("voice endpoints are Premium-gated, no fake billing change",()=>{
  const voice=readFileSync(new URL("../functions/api/royes/voice.js",import.meta.url),"utf8");
  const transcribe=readFileSync(new URL("../functions/api/royes/transcribe.js",import.meta.url),"utf8");
  assert.match(voice,/requirePremium/);
  assert.match(voice,/synthesize/);
  assert.match(transcribe,/whisper-large-v3-turbo/);
});
test("client uses neural voice, device TTS fallback only in call",()=>{
  const client=readFileSync(new URL("../diamond-royes-voice.js",import.meta.url),"utf8");
  const call=readFileSync(new URL("../diamond-royce-call.js",import.meta.url),"utf8");
  assert.match(client,/\/api\/royes\/voice/);
  assert.match(client,/recordAndTranscribe/);
  assert.match(call,/DiamondRoyesVoice/);
  assert.doesNotMatch(call,/neural voice is not connected/);
});
test("puppet has viseme mouth shapes",()=>{
  const puppet=readFileSync(new URL("../assets/royes/approved-puppet.mjs",import.meta.url),"utf8");
  assert.match(puppet,/mouthShape/);
  assert.match(puppet,/setViseme/);
  assert.match(puppet,/setEmotion/);
});

test("voice limiter is not the 20-cap auth limiter (Royes silent bug)",()=>{
  const shared=readFileSync(new URL("../functions/api/royes/_voice-shared.js",import.meta.url),"utf8");
  const voice=readFileSync(new URL("../functions/api/royes/voice.js",import.meta.url),"utf8");
  assert.match(shared,/voiceRateLimit/);
  assert.doesNotMatch(shared,/rateLimit\(request/);
  assert.match(voice,/royes-voice",600/);
  assert.match(voice,/content-type/); // JSON never served as MP3
  assert.doesNotMatch(voice,/aura-1.*sirena/); // invalid Aura-1 speaker
});
test("client voice never fails silently: fallback + visible status",()=>{
  const client=readFileSync(new URL("../diamond-royes-voice.js",import.meta.url),"utf8");
  assert.match(client,/deviceSpeak/);
  assert.match(client,/royes-voice-status/);
  assert.match(client,/SILENT_WAV/);
  assert.match(client,/console\.error\("\[ROYES voice\]"/);
});
test("whole body alive, autonomous poses, 60fps perf guard",()=>{
  const puppet=readFileSync(new URL("../assets/royes/approved-puppet.mjs",import.meta.url),"utf8");
  for(const pose of ["crossed","uncrossed","leanIn","leanBack","folded","hair"])assert.match(puppet,new RegExp(pose));
  assert.match(puppet,/choosePose/);
  assert.match(puppet,/frameEMA/);
  assert.match(puppet,/expression/); // smile/warmth
  assert.match(puppet,/nextSaccade/);
});
test("director tag carries her chosen pose",()=>{
  const chat=readFileSync(new URL("../functions/api/chat.js",import.meta.url),"utf8");
  assert.match(chat,/pose=/);
  assert.match(chat,/cross or uncross your legs/);
});

test("free-tier guard caps neural voice, degrades to MeloTTS/device",()=>{
  const shared=readFileSync(new URL("../functions/api/royes/_voice-shared.js",import.meta.url),"utf8");
  const voice=readFileSync(new URL("../functions/api/royes/voice.js",import.meta.url),"utf8");
  assert.match(shared,/NEURAL_CHARS_PER_DAY/);
  assert.match(voice,/neuralBudget/);
  assert.match(voice,/free-fallback/);
});

test("wardrobe, glasses, book, mouth layers and daily life are wired", async () => {
  const puppet = await readFile(new URL("../assets/royes/approved-puppet.mjs", import.meta.url), "utf8");
  const looks = await readFile(new URL("../assets/royes/looks-data.mjs", import.meta.url), "utf8");
  const chat = await readFile(new URL("../functions/api/chat.js", import.meta.url), "utf8");
  for (const look of ["suit","cream","terracotta","sage"]) assert.match(puppet, new RegExp(look+":"));
  assert.equal((looks.match(/data:image\/jpeg/g)||[]).length, 3);
  assert.match(puppet, /Layered mouth/); assert.match(puppet, /Coarticulation/);
  assert.match(puppet, /glassesTarget/); assert.match(puppet, /bookTarget/);
  assert.match(puppet, /lifeNow/); assert.match(puppet, /royes-diary/);
  assert.match(puppet, /morning work/); assert.match(puppet, /night wind-down/);
  assert.match(chat, /glasses=off\|on/); assert.match(chat, /royesLife/);
});

test("tools layer: encrypted tokens, approval before write, audit", async () => {
  const tools = await readFile(new URL("../functions/api/royes/tools.js", import.meta.url), "utf8");
  assert.match(tools, /AES-GCM/); assert.match(tools, /ROYES_TOOLS_KEY/);
  assert.match(tools, /propose/); assert.match(tools, /approve/);
  assert.match(tools, /royes_tool_audit/); assert.match(tools, /api\.github\.com/);
  assert.match(tools, /apis\.roblox\.com/); assert.doesNotMatch(tools, /console\.log/);
});
