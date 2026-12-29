// Provider-bound conservative budget. No user input, message text, account ID or
// provider credentials enter the ledger. Prices rounded UP from current official
// model price docs and context window; reserve full documented input window
// because the exact provider tokenizer/template is not independently verified.
export const COVERAGE="core-prod+core-dev+support-image+chat-owner-pilot-v1";
export const NORMAL_CAP_MILLI=8000000, PILOT_CARVEOUT_MILLI=100000, MAX_ATTEMPTS=2000;
export const MODELS=Object.freeze({
 "@cf/ibm-granite/granite-4.0-h-micro":{context:131000,inputRate:1600,outputRate:10300,maxOutput:2600},
 "@cf/zai-org/glm-4.7-flash":{context:131072,inputRate:5600,outputRate:37000,maxOutput:2600},
 "@cf/mistralai/mistral-small-3.1-24b-instruct":{context:128000,inputRate:32000,outputRate:51000,maxOutput:900}
});
export const dayAt=ms=>Math.floor(ms/86400000);
export const attemptId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).sort().join(",")===ks.sort().join(",");
const cost=(input,output,m)=>Math.ceil((input*m.inputRate+output*m.outputRate)/1000)+1000;
export function modelReservation(x){
 if(!exact(x,["attemptId","source","model","maxOutput","inputBytes","stream"])||!attemptId(x.attemptId)||!["core-prod","core-dev"].includes(x.source)||typeof x.stream!=="boolean"||!Number.isSafeInteger(x.inputBytes)||x.inputBytes<1||x.inputBytes>7000000)return null;
 const model=MODELS[x.model];if(!model||!Number.isSafeInteger(x.maxOutput)||x.maxOutput<1||x.maxOutput>model.maxOutput)return null;
 if(x.model!=="@cf/mistralai/mistral-small-3.1-24b-instruct"&&x.inputBytes>1000000)return null;
 return{...x,reservedMilli:cost(model.context,x.maxOutput,model)};
}
export function settlement(row,usage){
 if(!row||!exact(usage,["attemptId","inputTokens","outputTokens","totalTokens"])||usage.attemptId!==row.id||![usage.inputTokens,usage.outputTokens,usage.totalTokens].every(Number.isSafeInteger)||usage.inputTokens<0||usage.outputTokens<0||usage.totalTokens!==usage.inputTokens+usage.outputTokens)return null;
 const model=MODELS[row.model];if(!model||usage.inputTokens>model.context||usage.outputTokens>row.max_output)return {violation:true};
 const actual=cost(usage.inputTokens,usage.outputTokens,model);return actual>row.reserved_milli?{violation:true}:{chargedMilli:actual};
}
export function parseReceipt(raw,now=Date.now()){
 try{if(typeof raw!=="string"||raw.length>1024)return null;const x=JSON.parse(raw);
 if(!exact(x,["plan","dailyLimit","usedNeurons","checkedAt","coverage"])||x.plan!=="workers-free"||x.dailyLimit!==10000||x.coverage!==COVERAGE||!Number.isSafeInteger(x.checkedAt)||x.checkedAt>now||dayAt(x.checkedAt)!==dayAt(now)||!Number.isFinite(x.usedNeurons)||x.usedNeurons<0||x.usedNeurons>10000)return null;
 return{day:dayAt(now),checkedAt:x.checkedAt,baselineMilli:Math.ceil(x.usedNeurons*1000),fresh:now-x.checkedAt<=300000};
 }catch{return null}
}
