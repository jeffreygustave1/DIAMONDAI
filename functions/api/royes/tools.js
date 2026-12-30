/* ROYES tools layer: member-connected GitHub / Roblox / webhook connectors.
   Tokens are AES-GCM encrypted with ROYES_TOOLS_KEY, never returned to client.
   Every write requires a member approval card (propose -> approve). Free only. */
import {requirePremium} from "./_voice-shared.js";

const json=(o,s=200)=>Response.json(o,{status:s,headers:{"Cache-Control":"private, no-store"}});
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(env){
  if(!env.ROYES_TOOLS_KEY)throw Object.assign(Error("Tools encryption key not configured on server."),{status:503});
  const hash=await crypto.subtle.digest("SHA-256",enc.encode(env.ROYES_TOOLS_KEY));
  return crypto.subtle.importKey("raw",hash,"AES-GCM",false,["encrypt","decrypt"]);
}
async function seal(env,text){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:"AES-GCM",iv},await key(env),enc.encode(text));
  return b64(iv)+"."+b64(ct);
}
async function unseal(env,sealed){
  const [iv,ct]=String(sealed).split(".");
  return dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(iv)},await key(env),unb64(ct)));
}
async function tables(env){
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS royes_tool_connections (user_id TEXT,provider TEXT,enc_token TEXT,meta TEXT,created_at TEXT,PRIMARY KEY(user_id,provider))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS royes_tool_approvals (id TEXT PRIMARY KEY,user_id TEXT,kind TEXT,payload TEXT,status TEXT,created_at TEXT,expires_at TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS royes_tool_audit (id TEXT PRIMARY KEY,user_id TEXT,action TEXT,detail TEXT,created_at TEXT)")
  ]);
}
async function audit(env,user,action,detail){
  try{await env.DB.prepare("INSERT INTO royes_tool_audit VALUES (?,?,?,?,?)")
    .bind(crypto.randomUUID(),user,action,String(detail||"").slice(0,300),new Date().toISOString()).run();}catch{}
}
async function conn(env,user,provider){
  const row=await env.DB.prepare("SELECT enc_token,meta FROM royes_tool_connections WHERE user_id=? AND provider=?")
    .bind(user,provider).first();
  if(!row)return null;
  return {token:await unseal(env,row.enc_token),meta:JSON.parse(row.meta||"{}")};
}
async function gh(token,path,init={}){
  const r=await fetch("https://api.github.com"+path,{...init,headers:{
    Authorization:"Bearer "+token,Accept:"application/vnd.github+json",
    "X-GitHub-Api-Version":"2022-11-28","User-Agent":"Diamond-Royes",...(init.headers||{})}});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(Error("GitHub: "+(data.message||r.status)),{status:r.status});
  return data;
}
const repoOk=r=>/^[\w.-]+\/[\w.-]+$/.test(String(r||""));
const pathOk=p=>/^[\w./-]+$/.test(String(p||""))&&!String(p).includes("..");

async function execute(env,user,kind,p){
  if(kind==="github_commit"){
    const c=await conn(env,user,"github");if(!c)throw Error("GitHub not connected");
    const {repo,branch="royes/"+Date.now().toString(36),base="main",message,files}=p;
    if(!repoOk(repo)||!Array.isArray(files)||!files.length||files.length>20)throw Error("Bad commit payload");
    const ref=await gh(c.token,`/repos/${repo}/git/ref/heads/${base}`);
    try{await gh(c.token,`/repos/${repo}/git/refs`,{method:"POST",body:JSON.stringify({ref:"refs/heads/"+branch,sha:ref.object.sha})});}
    catch(e){if(!/already exists/i.test(e.message))throw e;}
    const done=[];
    for(const f of files){
      if(!pathOk(f.path)||typeof f.content!=="string"||f.content.length>200000)throw Error("Bad file "+f.path);
      let sha;try{sha=(await gh(c.token,`/repos/${repo}/contents/${f.path}?ref=${branch}`)).sha;}catch{}
      await gh(c.token,`/repos/${repo}/contents/${f.path}`,{method:"PUT",body:JSON.stringify({
        message:message||"Royes commit",branch,sha,content:b64(enc.encode(f.content))})});
      done.push(f.path);
    }
    return {branch,files:done,url:`https://github.com/${repo}/tree/${branch}`};
  }
  if(kind==="github_pr"){
    const c=await conn(env,user,"github");if(!c)throw Error("GitHub not connected");
    if(!repoOk(p.repo))throw Error("Bad repo");
    const pr=await gh(c.token,`/repos/${p.repo}/pulls`,{method:"POST",body:JSON.stringify({
      title:p.title||"Royes change",head:p.head,base:p.base||"main",body:p.body||"Opened by ROYES with member approval."})});
    return {url:pr.html_url,number:pr.number};
  }
  if(kind==="roblox_publish"){
    const c=await conn(env,user,"roblox");if(!c)throw Error("Roblox not connected");
    const {universeId,placeId,scriptName="RoyesScript",source}=p;
    if(typeof source!=="string"||!source.trim()||source.length>200000)throw Error("Bad Luau source");
    // Studio-only parts ship as a Rojo-style package the member drops into Studio.
    const pkg={
      "default.project.json":JSON.stringify({name:scriptName,tree:{$className:"DataModel",
        ServerScriptService:{$className:"ServerScriptService",[scriptName]:{$path:"src/"+scriptName+".server.lua"}}}},null,2),
      ["src/"+scriptName+".server.lua"]:source,
      "README.txt":"1) Open Roblox Studio. 2) Install Rojo plugin or paste the .server.lua into ServerScriptService. 3) Publish from Studio, or reconnect with universe/place IDs for Open Cloud place publish."
    };
    let published=null;
    if(universeId&&placeId&&p.placeFileBase64){
      const r=await fetch(`https://apis.roblox.com/universes/v1/${universeId}/places/${placeId}/versions?versionType=Published`,{
        method:"POST",headers:{"x-api-key":c.token,"Content-Type":"application/octet-stream"},
        body:unb64(p.placeFileBase64)});
      if(!r.ok)throw Error("Roblox Open Cloud publish failed: "+r.status);
      published=await r.json().catch(()=>({}));
    }
    return {package:pkg,published,note:published?"Published via Open Cloud.":"Script package ready for Studio (Open Cloud cannot inject scripts into a live place without a place file)."};
  }
  if(kind==="webhook"){
    const c=await conn(env,user,"webhook");if(!c)throw Error("Webhook not connected");
    const url=new URL(c.meta.url);
    if(url.protocol!=="https:"||/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname))throw Error("Webhook URL not allowed");
    const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json",
      ...(c.token?{Authorization:"Bearer "+c.token}:{})},body:JSON.stringify(p.payload||{})});
    return {status:r.status,body:(await r.text()).slice(0,500)};
  }
  throw Error("Unknown tool kind");
}

export async function onRequestPost({request,env}){
  const gate=await requirePremium(request,env,"royes-tools",240);
  if(gate.error)return gate.error;
  const user=gate.session.user_id;
  let body;try{body=await request.json();}catch{return json({error:"Bad JSON"},400);}
  try{
    await tables(env);
    const a=body.action;
    if(a==="status"){
      const rows=(await env.DB.prepare("SELECT provider,meta,created_at FROM royes_tool_connections WHERE user_id=?").bind(user).all()).results||[];
      const auditRows=(await env.DB.prepare("SELECT action,detail,created_at FROM royes_tool_audit WHERE user_id=? ORDER BY created_at DESC LIMIT 20").bind(user).all()).results||[];
      const pending=(await env.DB.prepare("SELECT id,kind,payload,created_at FROM royes_tool_approvals WHERE user_id=? AND status='pending' AND expires_at>? ORDER BY created_at DESC").bind(user,new Date().toISOString()).all()).results||[];
      return json({connections:rows.map(r=>({provider:r.provider,meta:JSON.parse(r.meta||"{}"),since:r.created_at})),
        audit:auditRows,pending:pending.map(r=>({id:r.id,kind:r.kind,payload:JSON.parse(r.payload),created:r.created_at}))});
    }
    if(a==="connect"){
      const {provider,token,meta={}}=body;
      if(!["github","roblox","webhook"].includes(provider))return json({error:"Unknown provider"},400);
      let safeMeta={};
      if(provider==="github"){
        if(!token)return json({error:"Paste a GitHub fine-grained token (contents + pull requests, only repos you choose)."},400);
        const me=await gh(token,"/user");safeMeta={login:me.login};
      }else if(provider==="roblox"){
        if(!token)return json({error:"Paste a Roblox Open Cloud API key."},400);
        safeMeta={universeId:String(meta.universeId||"").slice(0,30),placeId:String(meta.placeId||"").slice(0,30)};
      }else{
        const url=new URL(String(meta.url||""));
        if(url.protocol!=="https:")return json({error:"Webhook URL must be https."},400);
        safeMeta={url:url.toString(),name:String(meta.name||"Webhook").slice(0,60)};
      }
      await env.DB.prepare("INSERT OR REPLACE INTO royes_tool_connections VALUES (?,?,?,?,?)")
        .bind(user,provider,await seal(env,String(token||"")),JSON.stringify(safeMeta),new Date().toISOString()).run();
      await audit(env,user,"connect",provider);
      return json({ok:true,provider,meta:safeMeta});
    }
    if(a==="disconnect"){
      await env.DB.prepare("DELETE FROM royes_tool_connections WHERE user_id=? AND provider=?").bind(user,body.provider).run();
      await audit(env,user,"disconnect",body.provider);return json({ok:true});
    }
    if(a==="github_repos"){
      const c=await conn(env,user,"github");if(!c)return json({error:"GitHub not connected"},400);
      const repos=await gh(c.token,"/user/repos?per_page=50&sort=updated");
      return json({repos:repos.map(r=>({full_name:r.full_name,private:r.private,default_branch:r.default_branch,updated:r.updated_at}))});
    }
    if(a==="github_read"){
      const c=await conn(env,user,"github");if(!c)return json({error:"GitHub not connected"},400);
      if(!repoOk(body.repo)||!pathOk(body.path))return json({error:"Bad repo/path"},400);
      const f=await gh(c.token,`/repos/${body.repo}/contents/${body.path}${body.ref?"?ref="+encodeURIComponent(body.ref):""}`);
      return json({path:f.path,content:dec.decode(unb64(String(f.content||"").replace(/\n/g,""))).slice(0,60000)});
    }
    if(a==="propose"){
      const {kind,payload}=body;
      if(!["github_commit","github_pr","roblox_publish","webhook"].includes(kind))return json({error:"Unknown kind"},400);
      // Diff preview for commits: current file heads vs proposed.
      let preview=null;
      if(kind==="github_commit"){
        const c=await conn(env,user,"github");if(!c)return json({error:"GitHub not connected"},400);
        preview=[];
        for(const f of (payload.files||[]).slice(0,20)){
          let before="";try{const cur=await gh(c.token,`/repos/${payload.repo}/contents/${f.path}?ref=${payload.base||"main"}`);
            before=dec.decode(unb64(String(cur.content||"").replace(/\n/g,"")));}catch{}
          preview.push({path:f.path,before:before.slice(0,2000),after:String(f.content||"").slice(0,2000),isNew:!before});
        }
      }
      const id=crypto.randomUUID(),now=new Date();
      await env.DB.prepare("INSERT INTO royes_tool_approvals VALUES (?,?,?,?,?,?,?)")
        .bind(id,user,kind,JSON.stringify(payload), "pending",now.toISOString(),
          new Date(now.getTime()+30*60*1000).toISOString()).run();
      await audit(env,user,"propose",kind);
      return json({ok:true,approval:{id,kind,payload,preview}});
    }
    if(a==="approve"||a==="reject"){
      const row=await env.DB.prepare("SELECT kind,payload FROM royes_tool_approvals WHERE id=? AND user_id=? AND status='pending' AND expires_at>?")
        .bind(body.id,user,new Date().toISOString()).first();
      if(!row)return json({error:"Approval not found or expired"},404);
      await env.DB.prepare("UPDATE royes_tool_approvals SET status=? WHERE id=?")
        .bind(a==="approve"?"approved":"rejected",body.id).run();
      if(a==="reject"){await audit(env,user,"reject",row.kind);return json({ok:true,rejected:true});}
      const result=await execute(env,user,row.kind,JSON.parse(row.payload));
      await audit(env,user,"execute",row.kind+" "+JSON.stringify(result).slice(0,180));
      return json({ok:true,result});
    }
    return json({error:"Unknown action"},400);
  }catch(e){return json({error:String(e?.message||e).slice(0,300)},e?.status||500);}
}
