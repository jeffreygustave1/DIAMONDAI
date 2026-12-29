const endpoint="https://diamond-model-budget.internal";
const reject=()=>Object.assign(new Error("MODEL_QUOTA"),{code:"MODEL_QUOTA"});
export async function reserveModelAttempt(env,model,options,signal){
 if(env.DIAMOND_MODEL_RESERVE_ENABLED!=="1")return null;
 if(signal?.aborted)throw Object.assign(Error("CLIENT_CANCELLED"),{code:"CLIENT_CANCELLED"});
 if(!env.DIAMOND_MODEL_RESERVE?.fetch||!["core-prod","core-dev"].includes(env.DIAMOND_MODEL_RESERVE_SOURCE))throw reject();
 if(!options||Object.keys(options).some(k=>!["messages","max_tokens","temperature","stream"].includes(k))||!Array.isArray(options.messages)||!Number.isSafeInteger(options.max_tokens))throw reject();
 let inputBytes;try{inputBytes=new TextEncoder().encode(JSON.stringify(options.messages)).byteLength}catch{throw reject()}
 const attemptId=crypto.randomUUID(),payload={attemptId,source:env.DIAMOND_MODEL_RESERVE_SOURCE,model,maxOutput:options.max_tokens,inputBytes,stream:options.stream===true};
 try{const r=await env.DIAMOND_MODEL_RESERVE.fetch(endpoint+"/reserve-attempt",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(1500)});if(r.status!==204)throw reject()}catch{throw reject()}
 if(signal?.aborted)throw Object.assign(Error("CLIENT_CANCELLED"),{code:"CLIENT_CANCELLED"});return attemptId;
}
export async function settleModelAttempt(env,id,result){
 if(!id||!env.DIAMOND_MODEL_RESERVE?.fetch)return false;
 const u=result?.usage;if(!u||typeof u!=="object")return false;
 const a=u.prompt_tokens,b=u.completion_tokens,c=u.total_tokens;
 if(![a,b,c].every(Number.isSafeInteger)||a<0||b<0||c!==a+b)return false;
 // Only provider-returned completed response usage. If reasoning/tool/audio or
 // other billed dimensions are separately reported and not covered, retain cap.
 if(Object.keys(u).some(k=>!["prompt_tokens","completion_tokens","total_tokens","prompt_tokens_details","completion_tokens_details"].includes(k)))return false;
 const detail=u.completion_tokens_details;
 if(detail&&(typeof detail!=="object"||Object.keys(detail).some(k=>k!=="reasoning_tokens")||!Number.isSafeInteger(detail.reasoning_tokens)||detail.reasoning_tokens<0||detail.reasoning_tokens>b))return false;
 const promptDetail=u.prompt_tokens_details;
 if(promptDetail&&(typeof promptDetail!=="object"||Object.keys(promptDetail).some(k=>k!=="cached_tokens")||!Number.isSafeInteger(promptDetail.cached_tokens)||promptDetail.cached_tokens<0||promptDetail.cached_tokens>a))return false;
 try{const r=await env.DIAMOND_MODEL_RESERVE.fetch(endpoint+"/settle-attempt",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({attemptId:id,inputTokens:a,outputTokens:b,totalTokens:c}),signal:AbortSignal.timeout(1500)});return r.status===204}catch{return false}
}

// A provider-confirmed terminal reply without validated usage retains the full
// same-day debit, but no longer needs unresolved future-day carry.
export async function completeModelAttempt(env,id){
 if(!id||!env.DIAMOND_MODEL_RESERVE?.fetch)return false;
 try{const r=await env.DIAMOND_MODEL_RESERVE.fetch(endpoint+"/complete-attempt",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({attemptId:id}),signal:AbortSignal.timeout(1500)});return r.status===204}catch{return false}
}
