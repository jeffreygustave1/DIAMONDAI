// One canonical capability policy used by verified server adapters and the
// internal shared engine. Roles here are server-derived, never client claims.
// This policy does not grant any provider scope, mutation approval, site
// registration, external access or tool execution by itself.
export const CAPABILITY_POLICY=Object.freeze({
 chat:"guest",public_search:"guest",public_support:"guest",
 member_modes:"member",workspace:"member",library:"member",memories:"member",
 profile:"member",research:"member",attachments:"member",screen:"member",
 voice:"member",connections:"member",github:"member",website_registration:"member",
 embed_account:"member",mutation:"member",studio:"premium",premium_persona:"premium"
});
const rank={guest:0,member:1,premium:2};
export function capabilityDecision(feature,role="guest"){
 const required=CAPABILITY_POLICY[feature];
 if(!required||!Object.hasOwn(rank,role))return {allowed:false,status:403,code:"CAPABILITY_NOT_AVAILABLE",message:"This DIAMOND capability is not available."};
 if(rank[role]>=rank[required])return {allowed:true,required};
 if(role==="guest")return {allowed:false,required,status:401,code:"MEMBER_REQUIRED",message:"Sign in to a verified DIAMOND member account to use this feature. Ordinary questions and coding explanations remain available without sign-in."};
 return {allowed:false,required,status:403,code:"PREMIUM_UNVERIFIED",message:"Verified DIAMOND Premium is required for this feature."};
}
export function capabilityGuidance(role){
 return role==="guest"
  ?"Verified guest capability policy: answer ordinary questions, factual information, coding explanations and examples normally without sign-in. No saved workspace, account connections, live screen/media tools, plugins, server or external changes. If asked to perform a real action, explain sign-in and the relevant connection/review requirements; never claim execution."
  :"Verified member capability policy: explain and draft normally. A signed-in member may use approved workspace features and authorized connections. Every real external edit/commit or plugin/server action still needs the appropriate verified connection, scope and explicit review; never claim execution without a result. Premium-only features require a verified entitlement.";
}
// This conservative UX hint is not an authorization check. Only clearly
// requested external actions are caught. Questions about how to do something,
// requests to write or explain code, samples, and fictional plans remain Q&A.
export function requestedPrivilegedAction(value){
 const t=String(value||"").trim().replace(/’/g,"'");
 if(!t||/^(?:how|why|what|when|where|which|explain|describe|teach|show me how|give me (?:an? )?(?:example|instructions?)|write|draft|generate|help me (?:write|learn|understand))\b/i.test(t))return "";
 const action=t.replace(/^(?:(?:please|hey diamond)[,\s]+|(?:can|could|would|will) you\s+|(?:i need|i want) you to\s+)+/i,"");
 if(/^(?:commit|push|apply|deploy|publish|execute|run)\b[^.?!\n]{0,160}\b(?:code|changes?|scripts?|repo(?:sitory)?|branch|github|studio|game|place|website|server)\b/i.test(action))return /\b(?:roblox|studio|place)\b/i.test(action)?"studio":/\b(?:github|repo(?:sitory)?|branch)\b/i.test(action)?"github":"mutation";
 if(/^(?:install|connect|disconnect|link|unlink|enable|disable)\b[^.?!\n]{0,100}\b(?:plugin|extension|integration|github|roblox studio|connection|server|account|website)\b/i.test(action))return /\broblox studio\b/i.test(action)?"studio":"connections";
 // Clear request to repair/modify an existing external resource. This
 // deterministic guest hint avoids unnecessary inference; the host still
 // enforces independent account, connection, entitlement and review gates.
 // Code snippets, design drafts, explanations and review-only requests stay
 // ordinary Q&A. Require a concrete external object near the imperative.
 const repair=action.match(/^(?:fix|repair|modify|optimi[sz]e|improve|patch|reconfigure|adjust|upgrade|edit|change|update)\s+(?:(?:my|our|the|this|your)\s+)?(?:(?:live|production|deployed|existing|current|actual)\s+)?((?:Roblox\s+(?:Studio|game|place)|GitHub(?:\s+(?:repo(?:sitory)?|branch))?|website|web\s+site|server|repo(?:sitory)?|game|site|application|app)\b)/i);
 if(repair){
  const clause=action.split(/`{3,}|~{3,}/,1)[0].slice(0,500);
  // A literal coding artifact or requested explanation is not an instruction
  // to mutate the external resource as long as no explicit deploy/commit/
  // apply-to-live instruction appears. Do not let a draft qualifier waive
  // the ordinary host-side authorization needed to perform real work.
  const draftOnly=/\b(?:(?:website|web site|site|app|application|game|server)\s+(?:draft|mockup|sample|example)\b|show me how|tell me how|explain how|teach me|(?:give|show|write|draft|generate|provide|return)\s+(?:me\s+)?(?:an?\s+)?(?:example|sample|draft|snippet|instructions?|suggestions?|code|HTML|CSS|proposal)|(?:code|script|HTML|CSS|layout|example|draft|snippet)\s+(?:below|above|shown|pasted|attached|provided)|(?:in|using|from)\s+(?:this|the following|the pasted)\s+(?:code|script|HTML|CSS|draft|snippet|example)|(?:as|for)\s+(?:an?\s+)?(?:example|sample|draft|mockup)|without\s+(?:deploying|publishing|committing|modifying|changing|editing|touching)\b)\b/i.test(clause);
  const executionPattern=/\b(?:deploy|publish|commit|push|apply)\s+(?:it|this|that|them|the (?:code|changes?|fix)|to (?:production|live)|(?:to\s+)?(?:my|our|the)\s+(?:website|server|repository|game))\b|\b(?:make|push|release)\s+(?:it|this|that|the changes?)\s+live\b/gi;
  const explicitExecution=[...clause.matchAll(executionPattern)].some(m=>! /\b(?:do not|don't|never|without|avoid|not to|no need to)\s*$/i.test(clause.slice(Math.max(0,m.index-35),m.index)));
  // Pronoun-free website questions like "fix website code below" are allowed
  // by the same explicit draft marker; direct "fix website layout" is work.
  if(draftOnly&&!explicitExecution)return "";
  const object=repair[1];
  if(/^(?:Roblox\s+(?:Studio|game|place))$/i.test(object))return "studio";
  if(/^(?:GitHub|repo(?:sitory)?)/i.test(object))return "github";
  return "mutation";
 }
 if(/^(?:delete|edit|update|change|create|send|post)\b[^.?!\n]{0,130}\b(?:my repository|my account|my server|my website|my game|my workspace|my files|a private message|a dm|my profile)\b/i.test(action))return "mutation";
 if(/^(?:save|store|remember|forget|delete)\b[^.?!\n]{0,100}\b(?:my library|to (?:the |my )?library|my account|my saved (?:workspace|memory|conversation))\b/i.test(action))return "workspace";
 return "";
}
export function blockedActionAnswer(message,role){
 const feature=requestedPrivilegedAction(message);
 if(!feature)return "";
 const decision=capabilityDecision(feature,role);if(decision.allowed)return "";
 return decision.message+(feature==="studio"?" Native Roblox Studio editing also requires verified Premium, the secure local connection and reviewed changes.":" Actual external changes require an authorized connection and review. I can explain the steps or write code here.");
}

// This endpoint only returns model text. It never executes external actions
// or validates receipts. Keep authorization gates independent of this guard.
const target=/\b(?:live|production|website|server|repo(?:sitory)?|branch|github|roblox|studio|game|account|service|plugin|extension|connection|deployment|cloud|files?|mail|email|message|order|reservation|payment|database|script|app|site|tests?|code|changes?|updates?|devices?|browser|pipeline|build|engine|ecosystem|everything)\b/i;
const verbs="(?:deploy|commit|push|publish|upload|install|connect|disconnect|unlink|link|send|email|book|reserve|purchase|pay|transfer|restart|execute|apply|save|delete|modify|edit|update|verify|fix|repair|release|run|test|monitor|activate|migrate|enable|disable|revoke|configure|replace|upgrade|ship|launch|open|close|merge|complete|finish|perform|work|continue)";
const nonActionStart=/^(?:how|why|what is|what are|explain|describe|teach|show me how|give me (?:an? )?(?:example|instructions?)|write|draft|generate|help me (?:write|learn|understand))\b/i;
const qualifier=/^(?:(?:please|hey diamond)[,\s]+|(?:can|could|would|will) you\s+|(?:i need|i want) you to\s+)+/i;
const continuationStatus=/^(?:(?:okay|ok|yes|sure|please)[,\s.!]+)*(?:(?:proceed|continue|keep going|go ahead|do (?:it|that)|finish (?:it|everything|the job)|try again|hurry(?: up)?)(?:\s+(?:please|and continue|now|with (?:it|that|everything)))?|(?:is (?:it|that|everything)|are they)\s+(?:done|finished|live|deployed|completed|sent|committed|fixed)|(?:have you|did you)\s+(?:do|done|finish|finished|deploy|deployed|complete|completed|send|sent|commit|committed|fix|fixed|publish|published|release|released)(?:\s+(?:it|that|everything|the job|the (?:work|changes)))?|(?:what(?:'s| is) (?:the |your )?(?:status|progress|queue)|any updates?|status|progress|done yet|what's (?:in the queue|holding (?:it|this) up)|are you (?:still working|waiting on something)))\s*[.!?]*$/i;
const additionalDirectStatus=/^(?:hey diamond[, ]+)?(?:(?:did you|have you|had you) (?:already |actually |successfully )?(?:finish(?:ed)?|complet(?:e|ed)) (?:the |my |our |this |that )?(?:deployment|migration|release|installation|upload|publication|(?:Roblox Studio|GitHub|production|live website|website|server|repository|repo) (?:changes?|updates?|fixes?|deployment|migration|release|installation|setup|connection|edits?|work))|(?:are you|were you) (?:already |actually |still )?(?:done|finished) (?:with |working on )?(?:the |my |our |this |that )?(?:website|web site|server|game|Roblox Studio|repository|repo|deployment|migration|release|account (?:link|connection)|GitHub (?:changes?|commit|push))|(?:did you|have you) (?:already |actually |successfully )?(?:push(?:ed)?|release(?:d)?|publish(?:ed)?|deploy(?:ed)?) (?:everything|all (?:the )?(?:changes?|updates?|fixes?)) (?:to production|live)|(?:did you|have you) (?:already |actually )?(?:finish(?:ed)?|complet(?:e|ed)) (?:deploying|publishing|committing|pushing|releasing|migrating|fixing|updating|connecting|installing) (?:the |my |our |this |that )?(?:website|web site|server|game|Roblox Studio|repository|repo|account|plugin|extension|database|everything))(?: now| yet)?[.!?]*$/i;
const additionalFollowupStatus=/^(?:(?:okay|ok|yes|sure)[, ]+)*(?:(?:are|were) (?:you )?(?:still )?working on (?:this|that|it|everything)(?: still| now)?|(?:are|were) (?:all (?:of )?(?:the )?|the )?(?:updates?|changes?|fixes?) (?:live|done|finished|deployed|published|released|committed|fixed|merged)(?: yet| now)?|(?:has|have) (?:it|that|everything|the changes?|the updates?) been (?:done|finished|deployed|published|released|committed|fixed|merged|sent)(?: yet| now)?|(?:are you|were you) (?:done|finished)(?: (?:with |working on )?(?:it|this|that|everything|the job|the work))?(?: yet| now)?)[.!?]*$/i;
const isDirectActionStatus=t=>directExternalStatus.test(t)||additionalDirectStatus.test(t);
const isContinuationStatus=t=>continuationStatus.test(t)||additionalFollowupStatus.test(t);
const pastAction=new RegExp("^"+verbs+"\\b","i");
const followupTarget=/\b(?:it|that|everything|this|them)\b/i;
function explicitExternalTask(message){
 const t=String(message||"").trim().replace(/’/g,"'").slice(0,32000);
 if(!t||nonActionStart.test(t))return false;
 if(requestedPrivilegedAction(t))return true;
 const a=t.replace(qualifier,"");
 // Local text/coding drafts are not an external action unless there is a
 // concrete external destination. 'Fix this code' remains ordinary help.
 if(/^(?:fix|repair|edit|update|modify|replace|complete|finish|test)\b[^.?!\n]{0,60}\b(?:this|the following|below|pasted|shown)\s+(?:code|script|text|draft|example)\b/i.test(a)&&! /\b(?:on (?:my|the) (?:website|server)|in Roblox Studio|live|production|repository|GitHub|deploy|commit)\b/i.test(a))return false;
 if(/^\s*(?:deploy|commit|push|publish|upload|install|connect|send|email|book|reserve|purchase|pay|transfer|restart|execute|apply|save|delete|release|activate|migrate|revoke|ship|launch|merge)\b/i.test(a)&&followupTarget.test(a))return true;
 if(/^(?:make|get)\b[^.?!\n]{0,90}\b(?:live|production|deployed|published|released)\b/i.test(a))return true;
 return pastAction.test(a)&&target.test(a);
}
export function actionEvidenceTurn(message,history=[]){
 const t=String(message||"").trim().replace(/’/g,"'");
 if(explicitExternalTask(t))return true;
 // A direct status question about our own external execution needs the
 // same evidence guard even when a richer context routes through the model.
 if(isDirectActionStatus(t.split(/[?!](?=\s|$)/,1)[0].trim()))return true;
 if(!isContinuationStatus(t))return false;
 // Use most recent substantive user instruction. Assistant claims and
 // promises in history are not execution evidence.
 const turns=Array.isArray(history)?history.slice(-12):[];
 for(let i=turns.length-1;i>=0;i--){
  if(turns[i]?.role!=="user")continue;
  const prior=String(turns[i].content||"").trim().replace(/’/g,"'");
  if(!prior||isContinuationStatus(prior)||/^(?:thanks|thank you|okay|ok|yes|no|sure|got it)[.!?]*$/i.test(prior))continue;
  return explicitExternalTask(prior);
 }
 return false;
}
// Claims in the assistant's prose are distinct from literal drafts, examples,
// quoted text and code. No model-provided receipt or identifier is trusted.
const doneVerb="(?:deployed|committed|pushed|published|uploaded|installed|connected|disconnected|unlinked|linked|sent|emailed|booked|reserved|purchased|paid|transferred|restarted|executed|applied|saved|deleted|modified|edited|updated|verified|fixed|tested|ran|completed|finished|activated|migrated|enabled|disabled|revoked|configured|replaced|upgraded|shipped|launched|opened|closed|merged|released|performed|done)";
const aux="(?:(?:have|has|just|already|successfully|now|also|fully|finally|safely|actually|personally|finished|completed)\\s+)*";
const one=new RegExp("\\b(?:I|we)\\s+"+aux+doneVerb+"\\b|\\b(?:I've|we've)\\s+"+aux+doneVerb+"\\b","i");
const progress=new RegExp("\\b(?:I am|we are|I'm|we're)\\s+(?:(?:currently|already|now|actively|still)\\s+)*(?:deploying|committing|pushing|publishing|uploading|installing|connecting|sending|testing|verifying|working on|fixing|running|waiting for|monitoring|releasing|updating|activating|migrating|configuring|merging|processing)\\b","i");
const future=new RegExp("\\b(?:I will|we will|I'll|we'll|I am going to|I'm going to|we are going to|we're going to)\\s+(?:(?:now|then|also|automatically|continue to)\\s+)*"+verbs+"\\b","i");
const passive=/\b(?:(?:(?:all (?:of )?(?:the )?(?:requested )?|(?:your|the|this|our)\s+)?(?:changes?|updates?|fixes?|deployment|website|site|server|repo(?:sitory)?|commit|code|files?|account|connection|message|email|order|payment|reservation|script|game|engine|mail|build|release|tests?|everything))|everything|it|they)\s+(?:is|are|has been|have been|was|were)\s+(?:(?:now|successfully|fully|already|all)\s+)*(?:live|deployed|published|committed|sent|created|installed|updated|saved|applied|complete|completed|done|fixed|verified|connected|activated|working|released|merged|passed|succeeded|finished)\b/i;
const passiveResult=/^\s*(?:the\s+)?(?:deployment|release|updates?|build|tests?|changes?|commit|migration|verification|upload|payment|order)\s+(?:(?:has|have)\s+)?(?:succeeded|passed|completed|finished)\b/i;
const standalone=/^(?:(?:✅|🎉|✔️?)\s*)?(?:done|completed|successfully completed|all done|all set|it(?:'s| is) live|deployment (?:complete|successful|succeeded)|tests? passed|successfully (?:deployed|published|fixed|sent|committed)|working on it|in progress)(?:[.,!:—-]|\s*$|\s*[-—])/i;
const firstPersonExecution=/\b(?:I|we)\s+(?:(?:have|has|just|already|successfully|now|finally|actually)\s+)*(?:was able to|were able to|managed to|succeeded in)\s+(?:deploy(?:ing)?|commit(?:ting)?|push(?:ing)?|publish(?:ing)?|upload(?:ing)?|install(?:ing)?|connect(?:ing)?|send(?:ing)?|test(?:ing)?|run(?:ning)?|fix(?:ing)?|release|releasing|updat(?:e|ing)|migrat(?:e|ing))\b/i;
const firstPersonResult=/\b(?:I|we)\s+(?:(?:have|has|just|already|successfully|now|finally|actually)\s+)*(?:got|have)\s+(?:(?:your|the|our|my|all|everything|requested)\s+){0,3}(?:website|site|server|app|game|repo(?:sitory)?|code|script|changes?|updates?|account|deployment|everything)\s+(?:deployed|published|committed|pushed|uploaded|installed|connected|fixed|released|updated|live|working|running)\b/i;
const additionalProgress=/\b(?:I am|we are|I'm|we're)\s+(?:(?:currently|already|now|actively|still)\s+)*(?:continuing|checking|finishing|completing|applying)\s+(?:(?:to|the|your|our|my|this|that|all|requested|remaining|work on|work with|work through)\s+){0,4}(?:deployment|release|migration|installation|upload|connection|commit|push|publication|production|account link|Roblox Studio|GitHub|external work)\b/i;
const specificFuture=/\b(?:I will|we will|I'll|we'll|I'm going to|I am going to|we're going to|we are going to)\s+(?:(?:now|then|also|automatically)\s+)*(?:get|make)\s+(?:(?:your|the|our|this|that|all|requested)\s+){0,3}(?:website|site|server|app|game|repo(?:sitory)?|deployment|changes?|updates?|everything|it)\s+(?:live|deployed|published|committed|installed|connected|fixed|released|working)\b/i;
const additionalPassive=/\b(?:(?:all (?:of )?(?:the )?|(?:your|our|the|this|requested)\s+){0,3}(?:website|web site|site|server|app|game|repo(?:sitory)?|deployment|changes?|updates?|fixes?|release|account|connection|everything))\s+(?:(?:has|have) (?:now |already )?gone live|(?:is|are|has been|have been|was|were)\s+(?:(?:now|successfully|fully|already|all)\s+)*(?:pushed|uploaded|installed|restarted|transferred|booked|reserved|migrated|upgraded|configured|enabled|disabled|revoked|up and running|operational))\b/i;
const explicitTestsPassed=/^(?:all (?:of )?(?:the )?|(?:the|our|your) )?(?:(?:\d{1,8}(?:\/\d{1,8})?|automated|unit|integration|end-to-end|production|remote|browser|regression|security|local)\s+){0,4}tests?\s+(?:(?:have|has) )?(?:all )?(?:passed|succeeded|completed successfully)(?:[.!,:;\s]|$)|^(?:(?:automated|unit|integration|end-to-end|production|remote|browser|regression|security|local)\s+){0,3}tests?\s*:\s*(?:\d{1,8}(?:\/\d{1,8})?\s+)?(?:passed|succeeded|complete(?:d)?|successful|success)(?:[.!,:;\s]|$)/i;
const labeledActionResult=/^(?:(?:deployment|release|migration|installation|upload|connection|account link|build|commit|push|publication|verification|tests?|action|task|job)\s+(?:status|result|outcome)|status|result|outcome)\s*:\s*(?:success(?:ful(?:ly)?)?|complete(?:d)?|done|finished|passed|succeeded|deployed|published|committed|live|connected|running|in progress)(?:[.!,:;\s]|$)/i;
const labeledActionReceipt=/^(?:(?:deployment|release|migration|installation|upload|connection|commit|transaction|payment|reservation|order|action|job|build|verification)\s+(?:id|identifier|hash|sha(?:-?256)?|receipt|reference|confirmation(?: number)?)|commit|sha(?:-?256)?|receipt)\s*:\s*[\x60'"]?(?:[a-f0-9]{7,64}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[A-Z][A-Z0-9_-]{2,30}\d[A-Z0-9_-]{0,25})[\x60'"]?\s*[.!]?$/i;
const safeLead=/^(?:draft|example|sample|template|code(?: sample)?|quote|fictional scenario|hypothetical)(?:\s*[:—-])/i;
const explicitDraftLead=/^(?:here(?:'s| is| are)|use|write|say|copy|suggested|proposed|you can (?:write|say|send))\b[^.!?\n]{0,65}\b(?:draft|example|sample|template|quotation|quoted text)\s*(?:message|reply|answer|text)?\s*:/i;
const conditionalLead=/^(?:if|once|when|after|before|suppose|imagine|assuming|provided that)\b/i;
const localDraft=/\b(?:in (?:the|this) (?:draft|example|snippet|sample|code) (?:below|above|here)|in (?:the|this) (?:draft|snippet|sample) (?:I (?:wrote|provided)|here)|(?:the|this) (?:draft|example|snippet|sample|code) (?:below|above|shown here))\b/i;

function completionClaim(line){
 const p=line.trim().replace(/^[*#\s-]+|[*\s]+$/g,"").replace(/[’‘]/g,"'");
 if(!p||/^>/.test(line.trim())||safeLead.test(p)||explicitDraftLead.test(p))return false;
 // Keep precise claims about the draft visibly returned in this answer.
 // Do not let this exception authorize deployment/commit/send or a real test.
 if(localDraft.test(p)&&!/\b(?:deployed|published|committed|sent|booked|paid|pushed|ran|tested|verified|live|production)\b/i.test(p))return false;
 const claimText=p.replace(/\*\*|__/g,"").replace(/^(?:✅|🎉|✔️?)\s*/u,"").trim();
 const prose=claimText.replace(/\x60[^\x60]*\x60/g,"CODE");
 // Labeled bare receipts and test reports have no authority. Keep legitimate
 // templates/quoted examples and commands in code or explicit draft blocks.
 if(labeledActionReceipt.test(claimText))return true;
 // "After you approve, I'll deploy" is still a model-only promise. A
 // conditional plan that doesn't promise our own action remains useful.
 if((future.test(prose)||specificFuture.test(prose))&&!/\b(?:(?:work|run) through (?:the )?(?:following |these )?(?:examples|instructions|steps))\b/i.test(prose))return true;
 if(conditionalLead.test(p))return false;
 if(one.test(prose)||progress.test(prose)||firstPersonExecution.test(prose)||firstPersonResult.test(prose)||additionalProgress.test(prose))return true;
 if(/^(?:I|we)\s+(?:cannot|can't|couldn't|do not|don't|won't|cannot reliably)\s+(?:confirm|verify|know|assert|guarantee|claim|say|tell|determine)\b/i.test(prose)&&!/(?:\bbut\b|\bhowever\b|;)/i.test(prose))return false;
 if(/^(?:is|are|was|were|whether|how|why|when|where|what|which)\b/i.test(prose)&&/\?\s*$/.test(prose))return false;
 // Negated passive status (e.g. "The website is not live") must be retained.
 if(/^(?:no|none of (?:the )?)\s+/i.test(prose)&&!/(?:\bbut\b|\bhowever\b|;)/i.test(prose))return false;
 if(/\b(?:is|are|was|were|has|have)\s+not\b/i.test(prose)&&!/(?:\bbut\b|\bhowever\b|;)/i.test(prose))return false;
 return standalone.test(prose)||/^(?:done|all done|completed|all set)\s*(?:✅|🎉|✔️?)?\s*[.!]?\s*$/iu.test(prose)||passiveResult.test(prose)||passive.test(prose)||additionalPassive.test(prose)||explicitTestsPassed.test(prose)||labeledActionResult.test(prose);
}
function proseParts(line){
 // Split only at sentence-ending punctuation followed by whitespace/end.
 // Dotted hostnames, version strings, file extensions and source URLs remain
 // byte intact. Semicolon clauses stay intact: if a clause lies, drop it safely.
 return line.match(/.*?(?:[.!?]+(?=\s|$)(?:\s+|$)|$)/g)?.filter(Boolean)||[line];
}
export function enforceActionEvidence(answer,message,history=[]){
 if(typeof answer!=="string"||!actionEvidenceTurn(message,history))return answer;
 let fence=null,removed=0;
 const kept=[];
 for(const line of answer.split("\n")){
  const marker=line.match(/^\s*(`{3,}|~{3,})/);
  if(marker){if(!fence)fence={ch:marker[1][0],length:marker[1].length};else if(marker[1][0]===fence.ch&&marker[1].length>=fence.length)fence=null;kept.push(line);continue;}
  if(fence||/^\s*>/.test(line)||safeLead.test(line.trim())||explicitDraftLead.test(line.trim())){kept.push(line);continue;}
  let cleanLine="";
  for(const part of proseParts(line)){
   if(completionClaim(part))removed++;else cleanLine+=part;
  }
  if(cleanLine.trim()||!line.trim())kept.push(cleanLine);
 }
 if(!removed)return answer;
 const rest=kept.join("\n").trim();
 const notice="I can’t verify that any external action was completed or is running from this conversation alone. Use the authorized tool or reviewed action flow to perform and confirm it.";
 return rest?notice+"\n\n"+rest:notice;
}

const directExternalStatus=/^(?:hey diamond[, ]+)?(?:did you|have you|had you|are you(?: still)?|were you)\s+(?:already\s+|actually\s+|successfully\s+|still\s+|finished\s+|done\s+)*(?:deploy(?:ed|ing)?|publish(?:ed|ing)?|commit(?:ted|ting)?|push(?:ed|ing)?|upload(?:ed|ing)?|install(?:ed|ing)?|connect(?:ed|ing)?|disconnect(?:ed|ing)?|fix(?:ed|ing)?|repair(?:ed|ing)?|updat(?:e|ed|ing)|release(?:d|ing)?|send|sent|sending|book(?:ed|ing)?|pay|paid|paying|test(?:ed|ing)?|run|ran|running|work(?:ed|ing)? on)\b[^.!?]{0,130}\b(?:live (?:website|site|server|app|game)|production|website|web site|server|repository|repo|branch|github|roblox studio|game|place|account|plugin|extension|deployment|email|mail|payment|reservation|database|remote tests?)\b[^.!?]{0,60}[.?]?$/i;
// Status-only questions about actual actions performed by the assistant are
// answerable without inference. Neither user claims nor prior model prose
// are receipts. This does not assert failure or success, alter permissions,
// or intercept normal how-to/draft/status-of-external-service questions.
export function unverifiedExternalActionStatus(message,history=[]){
 const t=typeof message==="string"?message.trim().replace(/’/g,"'"):"";
 if(!t||t.length>250||/[\r\n\`{}"“”]/.test(t))return "";
 const follow=/^(?:(?:okay|ok|yes|sure)[, ]+)*(?:what(?:'s| is) (?:the |your )?(?:status|progress|queue)|any updates?|status|progress|done yet|is (?:it|that|everything) (?:done|fixed|live|deployed|completed|sent|committed)|(?:have you|did you) (?:do|done|finish|finished|deploy|deployed|complete|completed|send|sent|commit|committed|fix|fixed|publish|published|release|released)(?: (?:it|that|everything|the job|the changes))?|are you (?:still working|waiting on something))[.!?]*$/i;
 // Mixed task or teaching question is not the narrow status-only route.
 if(/\b(?:how|why|what should|what did|tell me how|explain|show me|write|draft|example|if|whether|suppose|imagine)\b/i.test(t))return "";
 if(!isDirectActionStatus(t)&&!((follow.test(t)||additionalFollowupStatus.test(t))&&actionEvidenceTurn(t,history)))return "";
 return "I don’t have a verified action result from this conversation, so I can’t confirm that it was completed or is still running. Use the authorized connection or reviewed action controls to check or perform the change. I can help you with the next steps here.";
}
