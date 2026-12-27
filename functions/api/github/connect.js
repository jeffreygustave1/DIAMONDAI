import {sameOrigin} from "../auth/_shared.js";
import {currentMember,encryptGithubToken,ensureGithubTables,githubErrorResponse,githubFetch,githubTokenStorageConfigured} from "./_shared.js";

function json(data,status=200){
  return Response.json(data,{status,headers:{"cache-control":"no-store"}});
}

export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  try{
    const {userId}=await currentMember(request,env);
    if(!githubTokenStorageConfigured(env))return json({error:"GitHub connection storage is unavailable."},503);
    const body=await request.json().catch(()=>null);
    const token=typeof body?.token==="string"?body.token.trim():"";
    if(!/^github_pat_[A-Za-z0-9_]{30,180}$/.test(token))return json({error:"Enter a GitHub fine-grained personal access token."},400);
    const user=await githubFetch(token,"/user");
    if(!user.id||!user.login)return json({error:"GitHub did not verify this token."},401);
    const encrypted=await encryptGithubToken(token,env.GITHUB_TOKEN_ENCRYPTION_KEY);
    await ensureGithubTables(env);
    await env.DB.prepare("INSERT INTO github_connections (user_id,github_id,login,encrypted_token,connected_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET github_id=excluded.github_id,login=excluded.login,encrypted_token=excluded.encrypted_token,connected_at=excluded.connected_at")
      .bind(userId,String(user.id),String(user.login).slice(0,100),"pat-"+encrypted,new Date().toISOString()).run();
    return json({ok:true});
  }catch(error){return githubErrorResponse(error)}
}
