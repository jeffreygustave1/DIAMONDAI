import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import {COVERAGE,NORMAL_CAP_MILLI,PILOT_CARVEOUT_MILLI,MAX_ATTEMPTS,dayAt,modelReservation,settlement,parseReceipt,attemptId} from './model-budget-policy.mjs';
const extensionCaps=Object.freeze({"extension-member-consent":80,"extension-member-api":160,"extension-member-revoke":48,"extension-member-prune":24,"extension-member-pilot-model":1});
const caps=Object.freeze({'chat-consent':200,'site-start':80,'site-callback':80,'site-status':300,'site-ask':80,'site-disconnect':80,'relay-exchange':80,'relay-status':300,'relay-ask':80,'site-renew':80,'relay-renew':80,'relay-revoke':100,'chat-prune':24,'site-prune':24});
export class EmbedIngressCounter extends DurableObject {
 constructor(ctx,env){super(ctx,env);ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS allowance(singleton INTEGER PRIMARY KEY CHECK(singleton=1), day INTEGER NOT NULL, n INTEGER NOT NULL)')}
 async consume(kind){
  const max=caps[kind]??extensionCaps[kind];if(!Number.isInteger(max))return false;
  const day=Math.floor(Date.now()/(kind.endsWith('-prune')?3600000:86400000));const limit=kind.endsWith('-prune')?1:max;
  const rows=this.ctx.storage.sql.exec('INSERT INTO allowance(singleton,day,n) VALUES(1,?,1) ON CONFLICT(singleton) DO UPDATE SET day=excluded.day,n=CASE WHEN allowance.day=excluded.day THEN allowance.n+1 ELSE 1 END WHERE allowance.day<>excluded.day OR allowance.n<? RETURNING n',day,limit).toArray();
  return rows.length===1;
 }
 modelTables(){
  this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS model_budget_days(day INTEGER PRIMARY KEY,baseline_milli INTEGER NOT NULL,charged_milli INTEGER NOT NULL,attempts INTEGER NOT NULL,observed_at INTEGER NOT NULL,locked INTEGER NOT NULL DEFAULT 0)");
  this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS model_budget_attempts(id TEXT PRIMARY KEY,day INTEGER NOT NULL,source TEXT NOT NULL,model TEXT NOT NULL,max_output INTEGER NOT NULL,reserved_milli INTEGER NOT NULL,charged_milli INTEGER NOT NULL,state TEXT NOT NULL)");
 }
 unresolvedCarry(day){
  // An earlier provider attempt may outlive our local deadline or UTC boundary.
  // Unknown completion must not manufacture a new allowance.
  return Number(this.ctx.storage.sql.exec("SELECT COALESCE(SUM(charged_milli),0) AS n FROM model_budget_attempts WHERE day<? AND state=? ",day,"pending").toArray()[0]?.n||0);
 }
 modelDay(receipt,now){
  const parsed=parseReceipt(receipt,now);if(!parsed)return null;
  const sql=this.ctx.storage.sql,day=dayAt(now);
  let d=sql.exec("SELECT * FROM model_budget_days WHERE day=?",day).toArray()[0];
  if(!d){if(!parsed.fresh)return null;sql.exec("INSERT INTO model_budget_days(day,baseline_milli,charged_milli,attempts,observed_at,locked) VALUES(?,?,0,0,?,0)",day,parsed.baselineMilli,parsed.checkedAt);d=sql.exec("SELECT * FROM model_budget_days WHERE day=?",day).toArray()[0]}
  // A fresh later provider observation can prove drift but cannot reset or
  // reduce ledger reservations. Never replace counters on re-attestation.
  if(parsed.fresh&&parsed.checkedAt>d.observed_at){
   const drift=parsed.baselineMilli>d.baseline_milli+d.charged_milli+this.unresolvedCarry(d.day)+PILOT_CARVEOUT_MILLI;
   sql.exec("UPDATE model_budget_days SET observed_at=?,locked=CASE WHEN ? THEN 1 ELSE locked END WHERE day=?",parsed.checkedAt,drift?1:0,day);
   d=sql.exec("SELECT * FROM model_budget_days WHERE day=?",day).toArray()[0];
  }
  return d;
 }
 reserveModel(payload,receipt,now=Date.now()){
  const r=modelReservation(payload);if(!r)return 403;
  this.modelTables();
  return this.ctx.storage.transactionSync(()=>{
   const sql=this.ctx.storage.sql,d=this.modelDay(receipt,now);if(!d||d.locked)return 503;
   if(sql.exec("SELECT id FROM model_budget_attempts WHERE id=?",r.attemptId).toArray().length)return 409;
   if(d.attempts>=MAX_ATTEMPTS||d.baseline_milli+d.charged_milli+this.unresolvedCarry(d.day)+r.reservedMilli>NORMAL_CAP_MILLI)return 429;
   sql.exec("INSERT INTO model_budget_attempts(id,day,source,model,max_output,reserved_milli,charged_milli,state) VALUES(?,?,?,?,?,?,?,?)",r.attemptId,d.day,r.source,r.model,r.maxOutput,r.reservedMilli,r.reservedMilli,"pending");
   sql.exec("UPDATE model_budget_days SET charged_milli=charged_milli+?,attempts=attempts+1 WHERE day=?",r.reservedMilli,d.day);return 204;
  });
 }
 settleModel(payload,receipt,now=Date.now()){
  if(!payload||!attemptId(payload.attemptId))return 403;this.modelTables();
  return this.ctx.storage.transactionSync(()=>{
   const sql=this.ctx.storage.sql,d=this.modelDay(receipt,now);if(!d||d.locked)return 503;
   const row=sql.exec("SELECT * FROM model_budget_attempts WHERE id=? AND day=?",payload.attemptId,d.day).toArray()[0];
   if(!row||row.state!=="pending")return 409;
   const v=settlement(row,payload);if(!v)return 403;
   if(v.violation){sql.exec("UPDATE model_budget_days SET locked=1 WHERE day=?",d.day);return 409}
   const refund=row.reserved_milli-v.chargedMilli;
   sql.exec("UPDATE model_budget_attempts SET charged_milli=?,state=? WHERE id=?",v.chargedMilli,"settled",row.id);
   sql.exec("UPDATE model_budget_days SET charged_milli=charged_milli-? WHERE day=?",refund,d.day);return 204;
  });
 }
 completeModel(payload,receipt,now=Date.now()){
  if(!payload||Object.keys(payload).join(",")!=="attemptId"||!attemptId(payload.attemptId))return 403;this.modelTables();
  return this.ctx.storage.transactionSync(()=>{const sql=this.ctx.storage.sql,d=this.modelDay(receipt,now);if(!d||d.locked)return 503;const row=sql.exec("SELECT state FROM model_budget_attempts WHERE id=? AND day=?",payload.attemptId,d.day).toArray()[0];if(!row||row.state!=="pending")return 409;sql.exec("UPDATE model_budget_attempts SET state=? WHERE id=?","completed-full",payload.attemptId);return 204;});
 }
 admitExtension(payload,receipt,now=Date.now()){
  if(!payload||Object.keys(payload).sort().join(",")!=="inputBytes,maxAttempts,mode,requestId,subject"||!attemptId(payload.requestId)||typeof payload.subject!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(payload.subject)||!["auto","fast","precise","intelligent"].includes(payload.mode)||!Number.isSafeInteger(payload.inputBytes)||payload.inputBytes<1||payload.inputBytes>64000||payload.maxAttempts!==2)return 403;
  this.modelTables();
  return this.ctx.storage.transactionSync(()=>{
   const d=this.modelDay(receipt,now);if(!d||d.locked)return 503;
   // Admission does NOT double-debit the future Core attempts. Their exact
   // charges are reserved individually immediately before each model call.
   return d.attempts<MAX_ATTEMPTS&&d.baseline_milli+d.charged_milli+this.unresolvedCarry(d.day)+250000<=NORMAL_CAP_MILLI?204:429;
  });
 }

}
const result=(status)=>new Response(null,{status,headers:{'cache-control':'no-store'}});
export class EmbedIngressEntrypoint extends WorkerEntrypoint {
 async fetch(request){
  if(this.env.DIAMOND_EMBED_INGRESS_READY!=='1')return result(503);
  const u=new URL(request.url),kind=u.pathname.slice('/consume/'.length);
  if(u.origin!=='https://diamond-embed-ingress.internal'||!u.pathname.startsWith('/consume/')||u.search||u.hash||request.method!=='POST'||Number(request.headers.get('content-length')||0)!==0||request.headers.has('cookie')||request.headers.has('origin')||!Object.hasOwn(caps,kind))return result(403);
  try{if(request.body){const reader=request.body.getReader();try{const part=await reader.read();if(!part.done){await reader.cancel();return result(403)}}finally{reader.releaseLock()}}return result(await this.env.COUNTERS.getByName(kind).consume(kind)?204:429)}catch{return result(503)}
 }
}
// Separate entrypoint in the existing namespace: no site counter borrowing.
export class ExtensionMemberIngressEntrypoint extends WorkerEntrypoint {
 async fetch(request){
  if(this.env.DIAMOND_EMBED_INGRESS_READY!=="1"||this.env.DIAMOND_EXTENSION_MEMBER_INGRESS_READY!=="1")return result(503);
  const u=new URL(request.url),action=u.pathname.slice("/consume/".length),kind="extension-member-"+action;
  if(u.origin!=="https://diamond-extension-member-ingress.internal"||!u.pathname.startsWith("/consume/")||u.search||u.hash||request.method!=="POST"||Number(request.headers.get("content-length")||0)!==0||request.headers.has("cookie")||request.headers.has("origin")||request.headers.has("authorization")||!Object.hasOwn(extensionCaps,kind))return result(403);
  try{if(request.body){const reader=request.body.getReader();try{const part=await reader.read();if(!part.done){await reader.cancel();return result(403)}}finally{reader.releaseLock()}}return result(await this.env.COUNTERS.getByName(kind).consume(kind)?204:429)}catch{return result(503)}
 }
}

// Dedicated private entrypoints; public default remains 404 and Site/extension
// ingress routes/counters are untouched. Open only after all bound AI callers
// are reviewed and the actual account-wide Free plan has fresh daily proof.
const modelGate=e=>e.DIAMOND_MODEL_RESERVE_READY==="1"&&e.DIAMOND_MODEL_RESERVE_COVERAGE_VERIFIED==="1"&&typeof e.DIAMOND_MODEL_RESERVE_RECEIPT==="string";
async function budgetRequest(request,paths){
 const u=new URL(request.url);
 if(u.origin!=="https://diamond-model-budget.internal"||!paths.includes(u.pathname)||u.search||u.hash||request.method!=="POST"||request.headers.has("cookie")||request.headers.has("origin")||request.headers.has("authorization")||!/^application\/json(?:;.*)?$/i.test(request.headers.get("content-type")||""))return null;
 const reader=request.body?.getReader();if(!reader)return null;let n=0,chunks=[];
 try{for(;;){const v=await reader.read();if(v.done)break;n+=v.value.byteLength;if(n>1024){await reader.cancel();return null}chunks.push(v.value)}}finally{reader.releaseLock()}
 try{const b=new Uint8Array(n);let i=0;for(const x of chunks){b.set(x,i);i+=x.byteLength}return {path:u.pathname,body:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(b))}}catch{return null}
}
export class ModelReserveEntrypoint extends WorkerEntrypoint {
 async fetch(request){
  if(!modelGate(this.env))return result(503);
  try{const x=await budgetRequest(request,["/reserve-attempt","/settle-attempt","/complete-attempt"]);if(!x)return result(403);const d=this.env.COUNTERS.getByName("diamond-account-model-budget-v1");return result(x.path==="/reserve-attempt"?await d.reserveModel(x.body,this.env.DIAMOND_MODEL_RESERVE_RECEIPT):x.path==="/complete-attempt"?await d.completeModel(x.body,this.env.DIAMOND_MODEL_RESERVE_RECEIPT):await d.settleModel(x.body,this.env.DIAMOND_MODEL_RESERVE_RECEIPT))}catch{return result(503)}
 }
}
export class ExtensionModelAdmissionEntrypoint extends WorkerEntrypoint {
 async fetch(request){
  if(!modelGate(this.env))return result(503);
  try{const x=await budgetRequest(request,["/reserve-extension-text"]);if(!x)return result(403);return result(await this.env.COUNTERS.getByName("diamond-account-model-budget-v1").admitExtension(x.body,this.env.DIAMOND_MODEL_RESERVE_RECEIPT))}catch{return result(503)}
 }
}
const B64=v=>btoa(String.fromCharCode(...new Uint8Array(v))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const UNB64=v=>Uint8Array.from(atob(v.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-v.length%4)%4)),c=>c.charCodeAt(0));
export async function maintain(env,send=fetch){
 if(env.DIAMOND_EMBED_INGRESS_READY!=='1'||env.DIAMOND_EMBED_MAINTENANCE_READY!=='1')return;
 for(const [host,secret] of [['diamondchat.pages.dev',env.CHAT_EMBED_MAINTENANCE_KEY],['diamondsite.pages.dev',env.SITE_EMBED_MAINTENANCE_KEY]]){
  if(typeof secret!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(secret))continue;
  const url='https://'+host+'/api/site-chat-embed-maintenance',hour=String(Math.floor(Date.now()/3600000)),key=await crypto.subtle.importKey('raw',UNB64(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig=B64(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(url+'|'+hour)));
  try{const res=await send(url,{method:'POST',redirect:'manual',headers:{'x-diamond-maintenance-hour':hour,'x-diamond-maintenance-proof':sig}});if(!res.ok)console.warn('DIAMOND embed maintenance unavailable',host,res.status)}catch{console.warn('DIAMOND embed maintenance unavailable',host)}
 }
}
export async function maintainExtension(env,send=fetch){
 if(env.DIAMOND_EMBED_INGRESS_READY!=="1"||env.DIAMOND_EXTENSION_MEMBER_INGRESS_READY!=="1"||env.DIAMOND_EXTENSION_MEMBER_MAINTENANCE_READY!=="1")return;
 const secret=env.CHAT_EMBED_MAINTENANCE_KEY;if(typeof secret!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(secret))return;
 const url="https://diamondchat.pages.dev/api/extension-member-maintenance",hour=String(Math.floor(Date.now()/3600000)),key=await crypto.subtle.importKey("raw",UNB64(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const sig=B64(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(url+"|"+hour)));
 try{const r=await send(url,{method:"POST",redirect:"manual",headers:{"x-diamond-maintenance-hour":hour,"x-diamond-maintenance-proof":sig}});if(!r.ok)console.warn("DIAMOND extension maintenance unavailable",r.status)}catch{console.warn("DIAMOND extension maintenance unavailable")}
}
export default {fetch(){return result(404)},async scheduled(_event,env){await maintain(env);await maintainExtension(env)}};
