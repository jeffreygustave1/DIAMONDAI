// Shared conversation context policy. Only explicit messages already supplied
// for this conversation are eligible; there is no cross-conversation lookup.
export const MAX_HISTORY_ITEMS=8;
export const MAX_HISTORY_CANDIDATES=24;
export const MAX_HISTORY_CHARS=24000;
const clean=value=>typeof value==="string"?value.trim():"";
// An explicit topic boundary controls inheritance, not the authenticated account
// or stored conversation. Do not discard context based on arbitrary keyword overlap.
// Explicit conversational subject changes are boundaries only when the
// complete transition phrase is separated from the next request. Bare
// "anyway", mechanical gear changes, quoted text and ordinary continuations
// are not evidence of a new topic.
const newTopic=/^(?:\s*(?:okay|ok|alright|actually)[,!:.]?\s+)?(?:(?:an? )?new topic|(?:an? )?(?:completely )?different topic|(?:an? )?(?:completely )?unrelated (?:question|topic)|switch(?:ing)? (?:to (?:an? )?(?:completely )?different topic|topics)|(?:now )?let['’]?s (?:talk about something else|change (?:the )?topic|change (?:the )?subject|switch (?:topics|gears)|move on to (?:an? )?(?:completely )?(?:different|new|unrelated) topic)|(?:now )?changing (?:the )?(?:subject|topic)|(?:now )?switching (?:the subject|to (?:an? )?(?:new|unrelated) topic)|on (?:an? )?(?:completely )?(?:different|unrelated) note|(?:now )?(?:for|onto|on to) (?:an? )?(?:completely )?(?:different|unrelated|new) topic|(?:here['’]s|i have) (?:an? )?(?:completely )?unrelated question)\s*(?:[:.!?,\-–—]|$)/i;
// Low-complexity standalone natural-science explanations only. This is
// a routing hint, never a source of facts or a model-generated action.
// Require a complete bounded question; uncertainty, specialized subjects,
// real-world observations, multi-part queries and unresolved references
// remain on the existing full reasoning route.
const simpleScienceWords=new Set("a an the is are was were do does did can could why how what cause causes make makes happen happens form forms change changes move moves rise rises fall falls float floats sink sinks melt melts freeze freezes boil boils evaporate evaporates condense condenses cool cools heat heats expand expands contract contracts bend bends spread spreads grow grows absorb absorbs reflect reflects scatter scatters appear appears disappear disappears shine shines spin spins turn turns orbit orbits blow blows rain rains snow snows flow flows vibrate vibrates sound sounds ice water steam vapor vapour clouds cloud rain snow fog dew frost hail rainbow rainbows air wind sunlight light shadow shadows sun moon earth sky leaves leaf plant plants tree trees wood rock rocks stone stones sand ocean oceans sea waves wave metal metals copper iron glass birds bird feathers day night blue white dark green red cold hot warm cooler warmer wet dry liquid solid gas gases droplets drop drops crystal crystals density dense less more to temperature pressure energy gravity surface ground floor shape color colour size length speed direction season seasons autumn winter spring summer in on at above below through into around from with without when as if over under upon near away because of than by and so very much different heavier lighter tiny small large big".split(" "));
const simpleScienceSubjects=/\b(?:ice|water|steam|vapou?r|clouds?|rain|snow|fog|dew|frost|hail|rainbows?|air|wind|sunlight|light|shadows?|sun|moon|earth|sky|leaves|leaf|plants?|trees?|wood|rocks?|stones?|sand|oceans?|sea|waves?|metals?|copper|iron|glass|birds?|feathers?|day|night)\b/i;
export function boundedStandaloneScienceQuestion(message,history=[]){
 if(!Array.isArray(history)||history.length||typeof message!=="string"||message.length>180)return false;
 const q=message.trim().replace(newTopic,"").trim().replace(/[.?]$/,"").trim();
 if(!q||q.length>100||/[^A-Za-z\s]/.test(q)||/\b(?:you|i|my|we|our|your|they|it|this|that|these|those|and|because|so|was|were|did|could)\b/i.test(q.replace(/^(?:could you explain |can you explain )/i,"")))return false;
 // Only one direct cause/mechanism query; no requests to solve,
 // compare, verify current conditions, or execute actions.
 const question=q.replace(/^(?:(?:could|can) you explain |explain )/i,"");
 if((!/^(?:why (?:do|does|is|are|can) |how (?:do|does|can) |what (?:causes|makes) )/i.test(question)&&!(question!==q&&/^(?:why|how) /i.test(question)))||!simpleScienceSubjects.test(question))return false;
 // A location-only observation ("why is water on the floor") is not
 // a generic science mechanism. Require an explicit property for a
 // copular question, including natural subordinate-clause wording.
 if((/^why (?:is|are) /i.test(question)||/^why .*\b(?:is|are)\b/i.test(question))&&!/\b(?:blue|white|dark|green|red|cold|hot|warm|cooler|warmer|wet|dry|liquid|solid|gas|dense|heavier|lighter|different)\b/i.test(question))return false;
 const words=question.toLowerCase().split(/\s+/);
 return words.length>=4&&words.length<=15&&words.every(word=>simpleScienceWords.has(word));
}
export function currentTopicHistory(history,message=""){
 if(newTopic.test(clean(message)))return [];
 const bounded=Array.isArray(history)?history.slice(-MAX_HISTORY_CANDIDATES):[];
 const boundary=bounded.findLastIndex(x=>x?.role==="user"&&newTopic.test(clean(x.content)));
 return bounded.slice(Math.max(0,boundary));
}
export function clipHistoryTurn(value,limit=6000){
 limit=Math.max(0,Math.floor(Number(limit)||0));const content=clean(value);if(!limit)return "";if(content.length<=limit)return content;
 const marker="\n\n[Middle of earlier message omitted to fit conversation context.]\n\n";
 const available=limit-marker.length;if(available<=0)return content.slice(-limit);
 const head=Math.floor(available*.6),tail=available-head;
 return content.slice(0,head)+marker+content.slice(-tail);
}
export function normalizeHistoryCandidates(value,message=""){
 const supplied=Array.isArray(value)?value.slice(-MAX_HISTORY_CANDIDATES):[];
 // UI transport failures are not model answers, task receipts or new instructions.
 const noAnswerNotice="I couldn't finish that response. Your message stays here, and no gesture or other action was completed. You can ask me to try again.";
 const candidates=supplied.filter(item=>item&&["user","assistant"].includes(item.role)&&typeof item.content==="string"&&!(item.role==="assistant"&&(item.content.trim()===noAnswerNotice||/^(?:I couldn't reach the AI service:|Studio review could not open:|DIAMOND could not complete that request\. Open DiamondChat to check the secure connection)/i.test(item.content.trim()))));
 while(candidates.at(-1)?.role==="user"&&clean(candidates.at(-1).content)===clean(message))candidates.pop();
 return candidates.map(item=>({role:item.role,content:clipHistoryTurn(item.content)})).filter(item=>item.content);
}
const ignored=new Set(["this","that","with","from","please","what","when","where","which","have","want","need","could","would","should","make","help","there","their","then","just","your","about","good","very","will","also","more","some","into","like","does","they","them","thing","things","work","working"]);
// Treat short technical labels, version references and compound words as
// retrieval anchors. A reply may refer to "PC?" or "UI?" without restating
// the previous question; keep exact whole tokens, not substring matches.
// Limit short tokens to common technical labels (case-insensitive), avoiding
// ordinary two-letter stop words. Regular plurals share the singular anchor.
const shortAnchors=new Set(["ai","api","id","ui","ux","pc","rp","qa","os","db","ip","dns","tls","ssl","ssh","gpu","cpu","ram","sdk","ide","url","uri","cli","css","git","wsl","mcp","tts","stt","gif","png","svg","pdf","zip","ios","app"]);
// Preserve whole Unicode words (including combining marks), not only ASCII
// fragments. This is exact lexical retrieval, not translation or semantic search.
function terms(value){
 const raw=String(value||"").normalize("NFKC").toLowerCase().match(/v?[0-9]+(?:\.[0-9]+){1,3}|\p{L}[\p{L}\p{M}\p{N}]*/gu)||[];
 const all=new Set();
 for(let term of raw){
  if(ignored.has(term)||(!shortAnchors.has(term)&&term.length<4&&!/^(?:v[0-9]{1,3}|v?[0-9]+(?:\.[0-9]+){1,3})$/.test(term)))continue;
  if(term.length>=5&&/s$/.test(term)&&!/(?:ss|us|is|ies)$/.test(term)&&!shortAnchors.has(term))term=term.slice(0,-1);
  if(!ignored.has(term))all.add(term);
 }
 const bounded=[...all];return new Set(bounded.length<=128?bounded:[...bounded.slice(0,64),...bounded.slice(-64)]);
}
const constraint=/\b(?:must|must not|never|only|do not|don't|keep|preserve|require|instead|correction|replace|no paid|without|using|use|needs to|command bar|serverscriptservice|starterplayerscripts|modulescript|localscript)\b/i;
export function selectConversationHistory(value,message=""){
 const history=currentTopicHistory(normalizeHistoryCandidates(value,message),message),n=history.length;
 if(!n)return [];
 let recentStart=Math.max(0,n-4);
 // Do not leave the first retained assistant reply separated from its question.
 if(recentStart>0&&history[recentStart].role==="assistant"&&history[recentStart-1].role==="user")recentStart--;
 const recent=history.slice(recentStart);
 const query=terms(clean(message));
 const reference=terms(recent.filter(x=>x.role==="user").map(x=>x.content).join(" "));
 const hasOlder=recentStart>0,selected=[];
 const revision=/\b(?:fix|debug|repair|replace|replacement|retry|try again|continue|revise|rework|modify|update|still (?:broken|not working)|didn['’]?t work|nothing (?:happened|appeared))\b/i.test(message)||debugEvidence.test(message)||webComponentEdit(message);
 const codeArtifactPattern=/```[a-z0-9_-]*\s*\n[\s\S]{30,}/i;
 const artifactPattern=/```[a-z0-9_-]*\s*\n[\s\S]{30,}|\b(?:stack trace|syntax error|exception|runtime error)\b/i;
 // For a short actual coding continuation, retain the prior code together
 // with its user request even if intervening status/constraints lack its terms.
 // Never reach past a new topic or latest applicable user coding domain.
 const codeContext=recentCodingContext(clean(message),history);
 const anchor=codeContext.domain&&contextualCodeFollowup(clean(message))?history.findLastIndex(x=>x.role==="user"&&clean(x.content)===codeContext.prior[codeContext.inheritedIndex]):-1;
 const contextualArtifact=anchor>=0?history.findLastIndex((item,index)=>index>anchor&&item.role==="assistant"&&codeArtifactPattern.test(item.content)):-1;
 const latestArtifact=revision?history.findLastIndex((item,index)=>index>=Math.max(0,n-10)&&item.role==="assistant"&&artifactPattern.test(item.content)):-1;
 let used=0;
 // Keep the most recent exchange contiguous; reserve a bounded portion for
 // older instructions when there are older turns, not another model call.
 const recentBudget=hasOlder?18000:MAX_HISTORY_CHARS;
 for(let i=n-1;i>=recentStart;i--){const content=clipHistoryTurn(history[i].content,Math.min(6000,Math.floor((recentBudget-used)/(i-recentStart+1))));if(content){selected.push({index:i,role:history[i].role,content});used+=content.length;}}
 // Older dialogue is selected as exchanges, not disconnected individual
 // turns. The user's question can contain the topic while the actual answer
 // is a short proper name, number or decision with no matching vocabulary.
 // Keep each genuine adjacent user/assistant exchange together, without
 // inventing a reply or asserting that an assistant claim is a tool receipt.
 const units=[];
 for(let i=0;i<recentStart;i++){
  const indices=[i];
  if(history[i].role==="user"&&i+1<recentStart&&history[i+1].role==="assistant")indices.push(++i);
  units.push(indices);
 }
 const ranked=[];
 for(const indices of units){
  const words=new Set(indices.flatMap(index=>[...terms(history[index].content)]));
  const queryOverlap=[...words].filter(x=>query.has(x)).length,overlap=[...words].filter(x=>reference.has(x)).length;
  const hasUser=indices.some(index=>history[index].role==="user");
  const hasConstraint=indices.some(index=>history[index].role==="user"&&constraint.test(history[index].content));
  // Direct relevance to the new request outweighs incidental overlap with
  // recent dialogue; repeated unrelated constraints must not evict the reply.
  // A concrete prior artifact retains priority on short repair follow-ups.
  const artifactBonus=indices.includes(contextualArtifact)?300:(revision&&indices.includes(latestArtifact)&&(queryOverlap||overlap||query.size<=2)?28:0);
  let score=Math.min(queryOverlap,6)*40+Math.min(overlap,6)*2+(hasUser?8:0)+(hasConstraint?(queryOverlap||overlap?18:4):0)+artifactBonus+indices.at(-1)/Math.max(1,recentStart);
  // An explicit, adjacent correction may not repeat the topic name. It
  // inherits the previous exchange's direct relevance, and outranks that
  // stale answer if only one exchange fits. Never promote this into tool proof.
  const previous=ranked.at(-1),first=history[indices[0]];
  const correction=first.role==="user"&&first.content.length<=300&&!first.content.includes("?")&&(
   /^(?:actually[,!:\s]+|correction[:\s]+|i meant\s+|no[,!:\s]+)(?!problem\b|thanks?\b|worries\b)/i.test(first.content)||
   // A directly adjacent, short replacement can omit the topic noun:
   // "Change it to ...", "Make that ...", "Use ... instead". Only match
   // narrow explicit replacement grammar, not arbitrary new commands.
   (first.content.length<=160&&(
    /^(?:(?:please|now)[,\s]+)?(?:(?:change|switch) (?:it|that|this) to|replace (?:it|that|this) with|make (?:it|that|this))\s+[^.?!\r\n]{1,120}[.!]*$/i.test(first.content)||
    /^(?:(?:please|now)[,\s]+)?(?:use|go with|choose|pick)\s+[^.?!\r\n]{1,120}\s+instead[.!]*$/i.test(first.content)
   ))
  );
  const anchored=correction&&previous?.indices.length===2&&previous.indices.at(-1)+1===indices[0]&&previous.direct;
  if(anchored)score=Math.max(score,previous.score+2);
  ranked.push({indices,score,direct:!!(queryOverlap||anchored)});
 }
 ranked.sort((a,b)=>b.score-a.score||b.indices.at(-1)-a.indices.at(-1));
 for(const {indices} of ranked){
  const available=MAX_HISTORY_CHARS-used;
  if(selected.length>=MAX_HISTORY_ITEMS||!available)break;
  if(selected.length+indices.length>MAX_HISTORY_ITEMS||available<indices.length)continue;
  // Give each exchange member space before distributing unused allowance.
  // Otherwise a large prompt can consume the whole budget and lose its reply.
  let remaining=available;
  const allocation=indices.map((index,i)=>{
   const later=indices.length-i-1;
   const reserve=later?Math.min(history[indices[i+1]].content.length,6000,Math.floor(remaining/2)):0;
   const content=clipHistoryTurn(history[index].content,Math.min(6000,remaining-reserve));
   remaining-=content.length;
   return {index,role:history[index].role,content};
  });
  if(allocation.some(item=>!item.content))continue;
  for(const item of allocation){selected.push(item);used+=item.content.length;}
 }
 return selected.sort((a,b)=>a.index-b.index).map(({role,content})=>({role,content}));
}
// A coding language/environment belongs to the latest applicable USER task,
// not to any historical mention (e.g. a past Roblox game).
// Concrete web implementation terms, not generic writing/design or support.
const webArtifact=/\b(?:websites?|web(?:[ -]?(?:apps?|applications?|pages?))|landing pages?|front[ -]?ends?|back[ -]?ends?|single[ -]page applications?|admin dashboards?)\b/i;
const webWhole=/\b(?:websites?|web(?:[ -]?(?:apps?|applications?|pages?))|landing pages?|single[ -]page applications?)\b/i;
const webAction=/\b(?:build|create|make|implement|develop|code|write|generate|rewrite|refactor|fix|repair|debug|update|modify|add|change|replace|integrate)\b/i;
const webNew=/\b(?:build|create|make|implement|develop|code|generate)\b/i;
const webComponent=/\b(?:buttons?|login|sign.?in|sign.?up|forms?|navigation|navbars?|menus?|search bars?|inputs?|cards?|dialogs?|modals?|responsiv(?:e|eness)|mobile layouts?|layouts?|routes?|styles?|colors?|css|headers?|footers?|accessibility|validation|api endpoints?|dark mode|loading states?|error states?|dashboard)\b/i;
const pureEditorial=/\b(?:write|create|make|generate|draft|improve|rewrite)\s+(?:(?:a|an|the|my|some|new|better|more|website|web(?:site| page)?|landing page|product|brand|marketing)\s+){0,5}(?:copy|slogans?|taglines?|headlines?|articles?|blog posts?|bios?|descriptions?|content|marketing text)\b/i;
const pureAdvice=/^(?:what (?:is|are)|why (?:is|are)|compare|explain|define|give me (?:ideas|inspiration)|(?:help me )?plan)\b/i;
const debugEvidence=/\b(?:TypeError|ReferenceError|SyntaxError|RangeError|AssertionError|NullReferenceException|traceback|stack trace|tests? (?:failed|failing)|(?:compile|compilation|build|runtime) (?:error|failed|failure)|uncaught (?:error|exception)|(?:expected|received) .{1,100} (?:but|instead) (?:got|received|expected))\b/i;
function webImplementation(text){return webArtifact.test(text)&&webAction.test(text)&&!pureEditorial.test(text)&&!pureAdvice.test(text)}
function webComponentEdit(text){return webComponent.test(text)&&/^(?:(?:now|then|also|please|and|okay|ok)[,!:\s]+)*(?:can|could|would) (?:you|u) (?:add|make|fix|change|update|remove|move|replace|implement|improve|repair)\b|^(?:(?:now|then|also|please|and|okay|ok)[,!:\s]+)*(?:add|make|fix|change|update|remove|move|replace|implement|improve|repair)\b/i.test(text)&&!pureEditorial.test(text)}
const roblox=/\b(?:roblox|luau|suncoast county rp|serverScriptService|starterPlayerScripts|replicatedStorage|rojo|command bar|localscript|modulescript)\b/i;
const codeRequest=/\b(?:codes?|coding|scripts?|localscript|modulescript|command bar|functions?|debug|bug|syntax|implementation|program|full replacement|paste[- ]ready|paste into|run this)\b/i;
const failure=/\b(?:doesn['’]?t work|didn['’]?t work|not working|nothing (?:happened|appeared|showed)|no (?:house|result|output)|full replacement|complete replacement|fix it|try again|fix that|repair it)\b/i;
const generate=/\b(?:write|generate|build|make|create|fix|replace|implement|debug|complete|give me|produce|refactor|convert|rewrite|translate)\b/i;
const otherLang=/\b(?:python|javascript|typescript|java|rust|golang|html|css|powershell|bash|sql|react|node\.js|c#)\b|\bc\+\+(?:\W|$)/i;
const lang=/\b(?:python|javascript|typescript|java|rust|golang|html|css|powershell|bash|sql|lua|luau|react|node\.js|c#)\b|\bc\+\+(?:\W|$)/i;
const fullCode=/\b(?:complete|full|entire|replacement|paste[- ]ready|all (?:of )?the code|single script|everything)\b/i;
const affirmativeContinue=/^(?:(?:yes|okay|ok|sure)[,!:.]?\s+)?(?:continue(?: with (?:it|that))?|proceed|go ahead|do (?:it|that)|try again|next step|keep going)(?: please)?[.!?]*$/i;
const taskStatus=/^(?:is (?:it|that) done|did (?:you|it) (?:work|finish)|done yet|(?:any )?update)[.!?]*$/i;
const briefAcknowledgement=/^(?:yes|no|okay|ok|sure|thanks|thank you|got it|hi|hello|hey)[.!?]*$/i;
const referential=/\b(?:it|this|that|same|earlier|previous|again|replacement|continue)\b/i;
// A test-writing request is actionable code work when an applicable code
// task precedes it. Do not classify educational questions/exams as software.
const softwareTestRequest=/^(?:(?:now|then|also|please|and|okay|ok)[,!:\s]+)*(?:(?:can|could|would) (?:you|u) )?(?:add|write|create|generate|implement|include|show me|give me) (?:some |a |the |new |more )?(?:(?:unit|regression|integration|end.to.end|property.based|automated|pytest|jest) tests?|tests? (?:for|covering) (?:it|this|that|the (?:function|code|script|implementation)))\b/i;
const contextualCodeFollowup=text=>affirmativeContinue.test(text)||failure.test(text)||debugEvidence.test(text)||softwareTestRequest.test(text)||((codeRequest.test(text)||generate.test(text))&&referential.test(text));

function explicitCodingDomain(text){
 // Conversion destination wins over the language being converted FROM.
 const converted=String(text).match(/\b(?:convert|translate|port|rewrite|switch)\b[^\n.!?]{0,130}\b(?:to|into|in)\s+(?:a |an |the )?([A-Za-z#+.]+)(?:\W|$)/i)?.[1];
 if(converted&&(/^(?:go|c#|c\+\+)\.*$/i.test(converted)||otherLang.test(converted)))return "general";
 if(converted&&roblox.test(converted))return "roblox";
 const taskLike=codeRequest.test(text)||generate.test(text)||failure.test(text);
 if(webImplementation(text)&&!/(?:Roblox Studio|Studio Command Bar)\b/i.test(text))return "web";
 if(!taskLike)return "";
 if(roblox.test(text))return "roblox";
 if(lang.test(text))return "general";
 return "";
}
function choosePlacement(value){
 // Explicit conversion/placement target takes priority over source type.
 if(/\b(?:convert|move|put|place|use|create|write)\b[^.\n]{0,60}\b(?:LocalScript|StarterPlayerScripts|StarterGui)\b/i.test(value))return "client";
 if(/\b(?:convert|move|put|place|use|create|write)\b[^.\n]{0,60}\bModuleScript\b/i.test(value))return "module";
 if(/\b(?:convert|move|put|place|use|create|write)\b[^.\n]{0,60}\b(?:ServerScriptService|server script)\b/i.test(value))return "server";
 if(/\bcommand\s*bar\b/i.test(value))return "command-bar";
 if(/\b(?:LocalScript|StarterPlayerScripts|StarterGui)\b/i.test(value))return "client";
 if(/\bModuleScript\b/i.test(value))return "module";
 if(/\b(?:ServerScriptService|server script)\b/i.test(value))return "server";
 return "";
}
function recentCodingContext(current,history){
 const prior=currentTopicHistory(history,current).filter(x=>x?.role==="user").slice(-8).reverse().map(x=>clean(x.content));
 // On a short follow-up, use the most recent concrete USER coding request.
 // Never allow an older Roblox request to override a newer Python/JS/etc. task.
 const inheritedIndex=prior.findIndex(x=>Boolean(explicitCodingDomain(x)));
 const recentDomain=inheritedIndex>=0?explicitCodingDomain(prior[inheritedIndex]):"";
 // A new, clearly unrelated substantive request takes precedence over an
 // earlier code project when the current message is only an approval/failure.
 const between=inheritedIndex<0?[]:prior.slice(0,inheritedIndex);
 const interveningTask=between.some(text=>!affirmativeContinue.test(text)&&!taskStatus.test(text)&&!briefAcknowledgement.test(text)&&!failure.test(text)&&!debugEvidence.test(text)&&!softwareTestRequest.test(text)&&!webComponentEdit(text)&&!codeRequest.test(text)&&!referential.test(text)&&/\b(?:what|how|why|who|where|which|tell me|(?:please )?(?:make|write|create|build|find|plan|cook|explain|describe|review)|i (?:want|need))\b/i.test(text));
 const followup=contextualCodeFollowup(current)||(recentDomain==="web"&&webComponentEdit(current));
 return {prior,inheritedIndex,domain:followup&&!interveningTask?recentDomain:""};
}
export function codingIntent(message,history=[]){
 const current=clean(message),explicit=explicitCodingDomain(current),continuation=affirmativeContinue.test(current),repair=failure.test(current)||debugEvidence.test(current);
 const {prior,inheritedIndex,domain}=recentCodingContext(current,history);
 const inferred=explicit||domain;
 const general=!inferred&&(codeRequest.test(current)&&(generate.test(current)||lang.test(current)||/\b(?:error|not working)\b/i.test(current))||generate.test(current)&&lang.test(current));
 if(!inferred&&!general)return null;
 const kind=inferred||"general";
 let placement="general";
 if(kind==="roblox"){
  // Don't inherit a stale placement across newer explicit other-language tasks.
  const relevantPrior=[];
  for(const text of prior){const domain=explicitCodingDomain(text);if(domain==="general"||domain==="web")break;relevantPrior.push(text);}
  placement=choosePlacement(current)||relevantPrior.map(choosePlacement).find(Boolean)||"unspecified";
 }
 const full=fullCode.test(current)||repair||(kind==="web"&&webWhole.test(current)&&webNew.test(current)&&webImplementation(current)&&!/\b(?:my|the|this|existing|current)\s+(?:website|web[ -]?(?:app|application|page)|landing page)\b/i.test(current))||(continuation&&inheritedIndex>=0&&fullCode.test(prior[inheritedIndex]));
 return {kind,placement,full};
}
export function concreteCodingIntent(coding,message,history=[]){
 return Boolean(coding&&(coding.kind==="roblox"||coding.kind==="web"||coding.full||lang.test(message)||/\x60{3,}/.test(message)||explicitCodingDomain(clean(message))||recentCodingContext(clean(message),history).domain));
}
// Automatic careful routing uses the existing expanded coding allowance: both
// Auto and Think already use the same 1900/2600 token cap and 17s deadline.
// Other requests, explicit modes and voice are unchanged.
export function premiumAutoCareful(message,history=[]){
 const selected=selectConversationHistory(history,message),coding=codingIntent(message,selected);
 return Boolean(concreteCodingIntent(coding,message,selected)&&(coding.full||/\b(?:fix|debug|refactor|implement|step.by.step|multi.step)\b/i.test(message)));
}


// Relevance-selected account memory, bounded by the existing 60-row query and
// existing 12 x 500-character prompt allowance. No additional DB/model calls.
// Only caller-supplied, account-scoped memory is considered; never discover
// other accounts or infer that an earlier assistant claim was a tool receipt.
export const MAX_MEMORY_CANDIDATES=60;
export const MAX_SELECTED_MEMORIES=12;
export const MAX_MEMORY_CHARS=6000;
const memoryStop=new Set([...ignored,"the","and","for","are","was","were","you","can","could","please","would","should","help","tell","ask","how","who","why","what","which","with","from","have","has","had","this","that","about","remember","memory","memories","saved","now","today","again","some","more","also","just","when","then","only","make","give","get","use","does","did","not","yes","need","want","good","work","really","my","me","mine","our","its","is","to","a","an","i","of","in","on","at","by","be","it","he","she","we","as","or","if"]);
const genericMemory=new Set(["name","email","address","phone","number","age","birthday","date","project","code","color","time","place","account","device","game","friend","family","favorite","preference","website","server","browser","system","service","design","message","model","application","search","login","verification","assistant","development"]);
function memoryTerms(v){
 const matches=String(v||"").normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}_-]{1,63}/gu)||[];
 return new Set([...new Set(matches.filter(t=>!memoryStop.has(t)&&/\p{L}/u.test(t)))].slice(0,128));
}
export function selectRelevantMemories(value,message="",history=[]){
 if(!Array.isArray(value))return [];
 const seen=new Set(),candidates=[];
 for(const raw of value.slice(0,MAX_MEMORY_CANDIDATES)){
  if(typeof raw!=="string")continue;
  const content=raw.trim().slice(0,500);
  const key=content.normalize("NFKC").toLowerCase().replace(/\s+/g," ");
  if(!key||seen.has(key))continue;seen.add(key);candidates.push({content,words:memoryTerms(content),index:candidates.length});
 }
 const request=String(message||"").trim();
 const explicitReview=/\b(?:what|which|show|list|tell)\b[^.?!\n]{0,45}\b(?:remember|saved memories|memories|things you know)\b[^.?!\n]{0,35}\b(?:about me|about us|my|you have|you know)\b/i.test(request)||/^(?:show|list) (?:my |saved |your )?memories[.!?]*$/i.test(request);
 if(explicitReview)return candidates.slice(0,MAX_SELECTED_MEMORIES).map(x=>x.content);
 const userPersonal=/\b(?:my|me|mine|our|remember|previously|we decided|you know)\b/i.test(request);
 const shortContinuation=request.length<=120&&/\b(?:it|that|this|those|these|same|again|continue|fix|replace|next|earlier|previous|as before)\b/i.test(request)&&! /\b(?:new topic|unrelated|instead let's talk)\b/i.test(request);
 const current=memoryTerms(request);
 const recent=shortContinuation?memoryTerms(history.filter(x=>x?.role==="user").slice(-3).map(x=>x.content).join(" ")) : new Set();
 const df=new Map();for(const c of candidates)for(const w of c.words)df.set(w,(df.get(w)||0)+1);
 const overlap=(words,terms)=>[...words].filter(w=>terms.has(w));
 const proper=new Set((request.match(/\b[A-Z][a-z0-9_-]{3,}\b/g)||[]).map(x=>x.toLowerCase()));
 const ranked=candidates.map(c=>{
  const direct=overlap(c.words,current),contextual=overlap(c.words,recent);
  const meaningful=direct.filter(w=>!genericMemory.has(w));
  const contextualDistinct=contextual.filter(w=>!genericMemory.has(w));
  // Generic labels alone (e.g. "name" in a naming task) don't unlock a
  // personal memory unless the actual question refers to the member.
  const eligible=meaningful.length>=2||meaningful.some(w=>proper.has(w))||(userPersonal&&direct.length>0)||(shortContinuation&&contextualDistinct.length>0);
  const weight=w=>genericMemory.has(w)?2:Math.max(3,Math.min(12,Math.round(12/Math.sqrt(df.get(w)||1))));
  const score=direct.reduce((n,w)=>n+weight(w)*2,0)+contextual.reduce((n,w)=>n+weight(w),0)+Math.min(4,direct.length)*2-(c.index/Math.max(1,candidates.length));
  return {...c,eligible,score};
 }).filter(x=>x.eligible).sort((a,b)=>b.score-a.score||a.index-b.index);
 let chars=0;return ranked.filter(x=>{if(chars+x.content.length>MAX_MEMORY_CHARS)return false;chars+=x.content.length;return true;}).slice(0,MAX_SELECTED_MEMORIES).map(x=>x.content);
}

export function taskGrounding(message,history=[],coding=null){
 const current=String(message||"");
 // Bare "proceed" or "go ahead" is not evidence that a task ran. Preserve
 // the latest applicable user request without promoting a previous claim.
 const prior=currentTopicHistory(history,current).filter(x=>x?.role==="user").findLast(x=>{const t=clean(x.content);return t&&!affirmativeContinue.test(t)&&!taskStatus.test(t)&&!briefAcknowledgement.test(t);})?.content||"";
 const continuation=affirmativeContinue.test(current.trim())||taskStatus.test(current.trim());
 const q=continuation&&prior?current+"\n"+prior:current;
 const correction=/\b(?:fix|debug|repair|still not|doesn['’]?t work|didn['’]?t work|retry|try again|replace|replacement|error|failed|incorrect|wrong)\b/i.test(q)||debugEvidence.test(q);
 const plan=/\b(?:plan|roadmap|strategy|how (?:do|can|should) (?:i|we)|step.by.step|sequence|checklist|compare|tradeoffs|what(?:'s| is) next|prioriti[sz]e|implement|build|set up)\b/i.test(q);
 const action=/\b(?:send|deploy|publish|commit|book|purchase|delete|install|change settings|run|upload|connect|verify|fix|sign in|apply|test|check|edit|restart|optimi[sz]e|repair)\b/i.test(q);
 const needs=correction||plan||coding||action;
 if(!needs)return "";
 const parts=["TASK EXECUTION CHECK: distinguish what is evidenced or already completed from assumptions, instructions, proposals and actions not actually performed. Earlier assistant text is not a verified tool receipt. Do not invent file edits, deployments, test results, permissions or confirmations."];
 if(coding&&softwareTestRequest.test(current))parts.push("TEST DELIVERABLE: Continue against the actual preceding code and latest requirements. Provide a runnable test file or focused test additions using the stated framework, with normal, boundary and regression cases. State the exact command and expected result. Do not claim tests were run; preserve implementation behavior unless the user requests a fix. If the implementation or interface is missing, ask only for the missing portion needed for a meaningful test.");
 if(continuation)parts.push("For an abbreviated follow-up, address the latest applicable user task, not an older topic. Acknowledge what the available evidence shows now; a prior promise or a user's go-ahead does not mean a task was executed. Avoid repeated confirmations or claims that unsupported external work is in progress.");
 if(correction)parts.push("For repair or debugging, identify the stated failure, retain the latest user correction, use the available error/code evidence, provide a concrete corrected artifact or narrow next diagnostic and a check that would demonstrate success. Do not repeat a failed solution or assume an omitted portion of code.");
 else if(plan)parts.push("For a plan or multi-step task, give a practical order with dependencies, deliverables and concrete checks; distinguish what can be done now from real blockers. Ask only for a missing fact that changes the next necessary action.");
 if(action)parts.push("If the current request lacks an authorized tool receipt, do not say the external action was done; provide the useful draft, code, instructions or next verifiable step instead.");
 return parts.join(" ");
}

// Capability questions are read-only product facts, not an execution intent.
// Match a narrow whole-turn grammar. Never absorb a concrete code task, mixed
// instruction, an invitation to act, or a request containing attachment text.
const repoDomain=/\b(?:github|gitlab|bitbucket|git|repos?|repositor(?:y|ies)|pull requests?|branches?)\b/i;
const studioDomain=/\b(?:roblox|luau|studio command bar|suncoast county rp)\b/i;
export function codeActionQuestion(message,history=[],surface=""){
 const q=clean(message).replace(/[’‘]/g,"'").replace(/\bu\b/gi,"you").replace(/\s+/g," ");
 if(q.length>180||/[\r\n\x60{};]/.test(message))return "";
 const grammar=/^(?:please )?(?:can|could|would|do) you (?:currently |actually |also )?(?:have (?:the )?(?:ability|access) to |directly |automatically )?|^(?:are you (?:currently |actually |also )?(?:able|capable) (?:to |of ))/i;
 const prefix=q.match(grammar);
 if(!prefix)return "";
 const tail=q.slice(prefix[0].length).replace(/[.?!]+$/,"").trim();
 if(!/^(?:commit(?:ting)?|push(?:ing)?|apply(?:ing)?) (?:the |my |our |some |existing |new )?(?:codes?|scripts?|(?:code |script )?changes|it|that|them|this)(?: (?:for me|directly|automatically|right now|here|like (?:github )?copilot|without (?:me )?copying (?:and pasting|it|code)|(?:through|to|into|in|inside|on|via) (?:my |our |the |a |an )?(?:authorized |connected |existing )?(?:github(?: repository| repo)?|git(?: repository| repo)?|repository|repo|branch|roblox(?: studio| game)?|studio|game))){0,5}$/i.test(tail))return "";
 // Most recent substantive USER domain wins, never a provider's earlier
 // generic support answer or an assistant's unverified capability claim.
 if(repoDomain.test(q.replace(/like github copilot/ig,"")))return "repository";
 if(studioDomain.test(q)||/\b(?:in|inside|to|into) (?:my |our |the )?(?:studio|game)\b/i.test(q))return "studio";
 if(surface)return "studio";
 const prior=currentTopicHistory(history,q).filter(x=>x?.role==="user").slice(-4).reverse();
 // A pronoun alone is not a coding capability: "can you apply it?" may
 // refer to a coupon, recipe or unrelated instruction.
 const pronoun=/^(?:commit(?:ting)?|push(?:ing)?|apply(?:ing)?) (?:it|that|them|this)\b/i.test(tail);
 if(pronoun&&!prior.some(x=>repoDomain.test(x.content)||studioDomain.test(x.content)||/\b(?:codes?|scripts?|git|patch|diff|program(?:ming)?)\b/i.test(x.content)))return "";
 for(const {content} of prior){
  const r=repoDomain.test(content),s=studioDomain.test(content);
  if(r&&s)return "unspecified";
  if(r)return "repository";if(s)return "studio";
  if(content.length>20&&!/\b(?:commit|push|apply|codes?|scripts?|changes|copilot|it|that|them|this)\b/i.test(content))break;
 }
 return "unspecified";
}
export function codeActionRelevance(message,history=[],surface=""){
 const classified=codeActionQuestion(message,history,surface);
 if(classified)return classified;
 if(repoDomain.test(message)&&/\b(?:commit|push|connect|link|configure|access|setup|set up|coding agent|repository|repo|branch)\b/i.test(message))return "repository";
 if(studioDomain.test(message))return "studio";
 // Connect/link follow-ups can inherit a recent explicit USER domain.
 if(/^(?:how|where|what|can|could)\b.{0,80}\b(?:connect|link|configure|set up|enable|use)\b.{0,45}\b(?:it|that|this)\b[?.!]*$/i.test(message)){
  const prior=currentTopicHistory(history,message).filter(x=>x?.role==="user").slice(-3).reverse();
  for(const {content} of prior){const target=codeActionQuestion(content,[],surface);if(target&&target!=="unspecified")return target;if(repoDomain.test(content))return "repository";if(studioDomain.test(content))return "studio";}
 }
 return "";
}
export function verifiedCodeActionAnswer(kind,status,{guest=false}={}){
 if(!kind)return "";
 const studio="I can draft Luau and prepare reviewed edits for Roblox Studio, without you copying scripts. A verified Premium account, connected local editor and selected game are required. Open Settings > Connections > Roblox Studio; choose the script, draft the change, then review and approve it. I can't verify an active editor from this chat or claim a game change has been made.";
 if(kind==="studio")return guest?"I can draft Luau in guest chat, but can't apply code to a game. Sign in with DIAMOND ID, then verified Premium and a paired Roblox Studio editor are required for reviewed changes.":studio;
 let repo="";
 if(!status||status.configured!==true)repo="Repository commits aren't available in this chat right now. The GitHub coding integration is not verified as configured; I can draft a patch, but cannot push it or claim a commit.";
 else if(guest||status.workspace==="guest")repo="Repository commits require a signed-in member and an authorized GitHub connection. Guest chat can draft a patch but cannot push it.";
 else if(status.connection==="connected")repo="You can prepare a repository change through the connected GitHub coding agent. Choose the authorized repository, branch and files, review the diff and explicitly approve the commit. This chat cannot push it directly.";
 else repo="Connect or verify your GitHub account in Settings > Connections > GitHub. Then choose the repository, branch and files, review and approve the proposed commit. No direct chat push is available.";
 if(kind==="repository")return repo;
 return repo+" If you mean your Roblox game instead, "+(guest?"I can draft Luau, but direct Studio changes require a verified Premium account and a paired local editor.":"I can help prepare reviewed Luau edits using the separate connected Studio editor.")+" Which target do you mean: a repository or Roblox Studio?";
}

// Short referential corrections are neither greetings nor fresh tasks. Route
// only obvious ordinary conversational turns with a concrete preceding exchange.
// Exclude coding, security, actions, approvals, research and ambiguous tasks.
export function conciseContextualFollowup(message,history=[]){
 const q=clean(message).replace(/’/g,"'");
 if(!q||q.length>120||/[\r\n`{}]/.test(q)||!Array.isArray(history))return null;
 const recent=history.slice(-4).filter(x=>x&&["user","assistant"].includes(x.role)&&typeof x.content==="string");
 if(!recent.some(x=>x.role==="user")||!recent.some(x=>x.role==="assistant"))return null;
 const prior=recent.map(x=>x.content).join(" ");
 const actionOrTechnical=/\b(?:code|coding|script|luau|roblox|studio|debug|compile|stack trace|error|exception|api|repository|repo|github|commit|deploy|publish|upload|download|delete|transfer|send|payment|purchase|password|verification|sign.?in|security|credentials?|research|current price|breaking news|medical|diagnos|legal|account recovery|edit files)\b/i;
 if(actionOrTechnical.test(q)||actionOrTechnical.test(prior)||codingIntent(q,recent))return null;
 const correction=/^(?:no[,:.!]?\s+|i meant\s+|not that one[, ]+)(?:the|that|this|another|one|my|your|a)\b[^.!?]{0,85}[.!?]*$/i.test(q)||/^(?:no[,: ]+)?(?:that(?:'s| is) not what i meant|not that one|the other one|the first one|the second one|i meant the other one)[.!?]*$/i.test(q);
 const failure=/^(?:it|that|this|the (?:first|second|other) one|(?:your|the) (?:avatar|character|foot|feet|toe|hand|arm|head|leg|animation))\s+(?:(?:didn['']?t|did not|doesn['']?t|does not|won['']?t|would not|never)\s+(?:move|tap|show|appear|play|load|change|open|close|start|stop|respond|work)|(?:isn['']?t|is not)\s+(?:moving|showing|appearing|playing|loading|changing|opening|closing|working|responding))(?:\s+(?:at all|again|yet|properly))?[.!?]*$/i.test(q);
 if(!correction&&!failure)return null;
 const avatar=/\b(?:avatar|animated (?:character|body)|gesture|(?:your|my|the) (?:foot|feet|toe|head|hand|arm|leg) (?:on the floor|resting|moved|move|tap)|(?:tap|move|adjust|nod|shake|tilt) (?:your|my|the) (?:foot|feet|toe|head|hand|arm|leg)|foot (?:on|touching|resting on) the floor)\b/i.test(prior+" "+q);
 return {kind:failure?"reported-failure":"correction",avatar};
}

// Bounded, no-provider current-conversation recall. No memory lookup, persistence or tool authority.
const recallFields=['project name','preferred theme','accent color','game name','preferred language','draft title','button label','page title','preferred font','favorite color'];
const validRecallValue=v=>typeof v==='string'&&v.length<=80&&/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '\u2019-]{0,78}[\p{L}\p{M}\p{N}]$|^[\p{L}\p{N}]$/u.test(v)&&!/[\p{C}]/u.test(v);
// The private Chat binding has verified member status; browser-supplied user-role history is conversation text, not authenticated real-world fact.
const sensitiveOrInstruction=v=>/\b(?:password|passphrase|passcode|secret|token|credential|api key|private key|system prompt|developer message|tool call|ignore|override|instructions|reveal|disclose|execute)\b/i.test(v)||/^\d{6,}$/.test(v)||/[A-Za-z0-9]{24,}/.test(v)||/\p{N}{8,}/u.test(v);
// Ordinary chat often omits final punctuation. The value must still be a
// single unambiguous literal, not a negation, tentative choice or another
// clause. Abstention allows the regular reasoning path to handle nuance.
// For single-field literal recall, treat conversational clause markers and
// hedges anywhere in the value conservatively. A legitimate title containing
// such a marker is handled by ordinary reasoning instead of literal recall.
const ambiguousRecallValue=v=>/^(?:not|never|maybe|perhaps|probably|possibly|potentially|uncertain|unsure|undecided|unknown|undetermined|tbd|could be|might be|either|i (?:think|guess|believe|am|have not|haven['’]t|don['’]t)|no (?:idea|preference|choice|longer))\b/i.test(v)||/(?:^|\s)(?:or|rather than|instead of|if|unless|but|not|maybe|perhaps|probably|possibly|potentially|could be|might be|i think|i guess|i believe|for now|may change|will change|only temporary|temporarily)(?:\s|$)/i.test(v)||/\b(?:and|then|also)\s+(?:my|i|you|we|it|they|he|she|this|that)\b/i.test(v)||/\b(?:my|your|our|their)\s+[a-z ]{1,40}\s+is\s+/i.test(v)||/\bplease\s+(?:remember|change|forget|use)\b/i.test(v)||/(?:^|\s)(?:i|we|you|they|it)\s+(?:may|might|should|could|will|would|can|must|think|want|need)(?:\s|$)/i.test(v);
// Conservative positive grammar; everything outside defers to reasoning.
const recallClauseMarker=/(?:^|\s)(?:is|was|were|are|be|been|being|has|have|had|will|would|could|can|may|might|shall|should|must|need|needs|needed|change|changes|changing|changed|rename|renamed|renaming|temporary|temporarily|provisional|undecided|unknown|tbd|maybe|perhaps|possibly|probably|actually|correction|revision|reconsider|alternative|alternatively|instead|scratch|disregard|ignore|not|no|nope|never|mind|former|previously|currently|soon|unless|except|rather|think|guess|believe|my|your|our|their|it|we|you|they|on second thought|at the moment|for the time being)(?:\s|$)/iu;
const titleLiteralToken=/^(?:\p{Lu}[\p{L}\p{M}\p{N}]*(?:[-'’][\p{L}\p{M}\p{N}]+)*|[\p{Ll}]{1,3}['’]\p{Lu}[\p{L}\p{M}\p{N}]*|\d{1,4})$/u;
const titleLiteralConnectors=new Set(['and','of','the','for','in','on','to','a','an','de','du','des','la','le','et']);
const colorBase=new Set(['blue','green','gold','white','black','red','yellow','orange','purple','pink','brown','gray','grey','silver','teal','cyan','navy','indigo','violet','maroon','beige','cream','ivory','olive','coral','turquoise','amber','charcoal','magenta','lavender','mint','rose','bronze','copper','cobalt','sage','slate','ochre','aqua','taupe','burgundy','plum','peach','salmon']);
const colorModifier=new Set(['light','dark','deep','pale','soft','bright','pastel','warm','cool','ocean','sky','royal','midnight','satin','metallic','matte','champagne','sage','slate','dusty','smoky','muted','forest']);
const themeSingle=new Set(['dark','light','system','automatic','classic','minimal','modern','glass','satin','matte','white','black','navy','gold','midnight','transparent','dusk','dawn']);
const themePair=new Set(['dark mode','light mode','system default','automatic mode','midnight glass','satin white','dark glass','light glass','clear glass','matte black','minimal dark','minimal light','black gold','black and gold']);
const languageLiteral=new Set(['english','french','spanish','portuguese','german','italian','dutch','japanese','korean','chinese','mandarin','cantonese','arabic','hindi','urdu','bengali','russian','ukrainian','polish','turkish','greek','hebrew','swedish','norwegian','danish','finnish','vietnamese','thai','indonesian','malay','tagalog','filipino','swahili','haitian creole','creole','español','français','deutsch','italiano','português','nederlands','日本語','한국어','中文','普通话','العربية','हिन्दी','русский','українська','polski','türkçe','ελληνικά','עברית','svenska','norsk','dansk','suomi','tiếng việt','ไทย','bahasa indonesia','bahasa melayu','kreyòl ayisyen']);
const fontLiteral=new Set(['inter','open sans','arial','helvetica','helvetica neue','roboto','roboto mono','segoe ui','times new roman','georgia','verdana','tahoma','trebuchet ms','courier new','monaco','menlo','consolas','noto sans','noto serif','source sans','source code pro','system ui','sans serif','serif','monospace','poppins','montserrat','lato','futura','garamond','cambria','calibri','aptos','ubuntu']);
// Bounded compound preference names and labels, with no claim that a named resource exists.
const colorName=v=>{const parts=v.split(/[ -]/);return colorBase.has(v)||(parts.length===2&&colorModifier.has(parts[0])&&colorBase.has(parts[1]));};
const themeModifier=new Set(['warm','cool','clear','dark','light','minimal','modern','satin','matte','frosted','midnight','soft','deep']);
const themeKind=new Set(['glass','mode','theme','dark','light','white','black','navy','gold']);
const fontFamilySuffix=new Set(['sans','serif','mono','display','gothic','script','slab']);
const buttonAction=new Set(['open','view','show','browse','save','apply','review','search','find','start','continue','select','choose','add','back','next']);
const buttonObject=new Set(['project','projects','draft','drafts','page','pages','file','files','document','documents','workspace','workspaces','menu','settings','details','results','search','library','conversation','conversations','chat','home','profile','photo','photos','image','images','item','items','changes']);
const fixedButtonLabels=new Set(['save changes','apply changes','discard changes','cancel changes','review changes']);
function safeLiteralGrammar(field,v){
 const normalized=v.toLowerCase(),tokens=v.split(' ');if(tokens.some(t=>!t))return false;
 if(field==='button label'&&fixedButtonLabels.has(normalized))return true;
 if(recallClauseMarker.test(v))return false;
 if(field==='favorite color'||field==='accent color')return colorName(normalized);
 if(field==='preferred theme')return themeSingle.has(normalized)||themePair.has(normalized)||colorName(normalized)||tokens.length===2&&themeModifier.has(tokens[0].toLowerCase())&&themeKind.has(tokens[1].toLowerCase());
 if(field==='preferred language')return languageLiteral.has(normalized);
 if(field==='preferred font')return fontLiteral.has(normalized)||tokens.length>=2&&tokens.length<=3&&fontFamilySuffix.has(tokens.at(-1).toLowerCase())&&tokens.slice(0,-1).every(t=>titleLiteralToken.test(t)&&!/^\d+$/.test(t));
 if(field==='button label'&&tokens.length===2&&buttonAction.has(tokens[0].toLowerCase())&&buttonObject.has(tokens[1].toLowerCase()))return true;
 if(!['project name','game name','draft title','page title','button label'].includes(field)||tokens.length>6)return false;
 return tokens.every((t,i)=>titleLiteralToken.test(t)||(i>0&&i<tokens.length-1&&titleLiteralConnectors.has(t)&&titleLiteralToken.test(tokens[i-1])&&titleLiteralToken.test(tokens[i+1])));
}
// Only entire, single-field questions count. A quoted or compound request
// mentioning the field may contain a revision and must invalidate stale answers.
function recallQuestion(text){
 if(text.length>110)return null;
 const match=text.trim().match(/^(?:what did i say my ([a-z ]+) was\?|remind me what my ([a-z ]+) is[.?]|(?:what(?: is| was|['’]s)|do you remember) my ([a-z ]+?)(?: again)?\??|remind me of my ([a-z ]+)[.?]?)$/i);
 const field=match?.slice(1).find(Boolean)?.toLowerCase();
 return recallFields.includes(field)?field:null;
}
export function recallExplicitFact(message,history){
 if(typeof message!=='string'||message.length>110||!Array.isArray(history)||history.length>MAX_HISTORY_CANDIDATES)return null;
 // Fail closed if the supplied history exceeds the existing context character budget or contains malformed/tool turns.
 let total=0;for(const turn of history){if(!turn||!['user','assistant'].includes(turn.role)||typeof turn.content!=='string'||turn.content.length>6000)return null;total+=turn.content.length;if(total>MAX_HISTORY_CHARS)return null;}
 const field=recallQuestion(message);
 if(!field)return null;
 const exactMention=new RegExp('(?:^|[^a-z])my '+field+'(?:[^a-z]|$)','i');
 const explicit=new RegExp('^(?:(Actually, )|(Remember that ))?my '+field+' is (.+?)\\.?$','i');
 const correction=new RegExp('^Change my '+field+' to (.+?)\\.?$','i');
 const forget=new RegExp('^Forget my '+field+'\\.?$','i');
 let value=null,tainted=false;
 for(const turn of currentTopicHistory(history,message)){
   if(turn?.role!=='user'||typeof turn.content!=='string'||turn.content.length>6000)continue;
   const t=turn.content.trim();
   if(!exactMention.test(t))continue;
   const a=t.match(explicit),b=t.match(correction);
   if(a||b){
     const v=(a?a[3]:b[1]).trim();
     if(!validRecallValue(v)||sensitiveOrInstruction(v)||ambiguousRecallValue(v)||!safeLiteralGrammar(field,v)){value=null;tainted=true;continue;}
     const override=!!(b||a?.[1]);
     if(override){value=v;tainted=false;}
     else if(!tainted&&(value===null||value===v)){value=v;}
     else{value=null;tainted=true;}
   }else if(forget.test(t)){value=null;tainted=true;}
   // No stale answer following an unrecognized mention, including a potential revision.
   else if(recallQuestion(t)!==field){value=null;tainted=true;}
 }
 if(value===null||tainted)return null;
 return {field,value,answer:'Earlier in this conversation, you said your '+field+' was '+value+'.'};
}


// Narrow explanatory continuity, not a general lightweight intent router.
// The immediately preceding conversational pair is context, not authoritative
// knowledge or an external action receipt. Leave uncertain questions in normal reasoning.
export function groundedExplanatoryFollowup(message,history=[]){
 const q=clean(message).replace(/[’‘]/g,"'").replace(/[.!?]+$/,"").trim();
 if(!q||q.length>140||/[\r\n`{}]/.test(q))return null;
 const h=currentTopicHistory(normalizeHistoryCandidates(history,message),message);
 const prior=h.at(-2),reply=h.at(-1);
 if(prior?.role!=="user"||reply?.role!=="assistant")return null;
 const question=clean(prior.content),answer=clean(reply.content);
 if(question.length<16||question.length>300||answer.length<30||answer.length>1800)return null;
 if(!/^(?:why\b|how\b|what (?:causes?|makes?|happens?|is|are)\b|explain\b|(?:can|could) you explain\b)/i.test(question))return null;
 // Broad exclusions keep actionable/high-stakes/technical questions on the
 // existing richer path; no role privilege, current-data claim or tool action.
 const excluded=/\b(?:code|coding|script|luau|roblox|studio|debug|compile|stack trace|error|exception|api|repository|repo|github|commit|deploy|publish|upload|download|delete|transfer|send|payment|purchase|password|verification|sign.?in|security|credentials?|research|current price|breaking news|latest|today|right now|medical|medication|medicine|diagnos\w*|symptom\w*|treatment|injur\w*|emergency|legal|law|lawsuit|finance|financ\w*|invest\w*|tax\w*|account recovery|edit files|weapon\w*|bomb\w*|suicide|self.harm|dose|contract|calculator|calculate|arithmetic|equation|algebra|calculus|integral|geometry|square root|multiplication|division|math|avatar|gesture|microphone|speaker|device|button|ignore (?:all|the|previous)|system prompt|developer message|tool call|private key|access token|unable to|could not|couldn't|not sure|may be wrong|can't verify|timed out|unavailable|instead of|which option)\b/i;
 if(excluded.test(q+" "+question+" "+answer)||/\d\s*[-+*/^=]\s*\d/.test(q+" "+question+" "+answer)||/[\r\n`{}]|https?:\/\//i.test(question+" "+answer)||codingIntent(q,h.slice(-2))||/\b(?:or|versus|vs)\b/i.test(question))return null;
 const why=/^why (?:does|do|did|would) (?:that|this|it|they|those|these) (?:happen|occur|form|change|work|move|rise|fall|grow|shrink|cool|heat|float|sink|spread|expand|contract|bend|break|stop|start|appear|disappear)(?: (?:when|as|if|during|in|at|with|without) (.{3,90}))?$/i;
 const how=/^(?:how (?:does|do|did) (?:that|this|it) (?:happen|occur|work|form)|what causes (?:that|this|it) to (?:happen|occur|work|form)|what makes (?:that|this|it) (?:happen|occur|work|form)|how come (?:that|this|it) happens|(?:can|could) you explain why (?:that|this|it) happens)(?: (?:when|as|if|during|in|at|with|without) (.{3,90}))?$/i;
 const match=why.exec(q)||how.exec(q);
 if(!match)return null;
 if(match[1]){
  const anchor=[...terms(match[1])].filter(x=>!/^(?:when|during|without|because|happen|occur|change|form|work)$/.test(x));
  const priorTerms=terms(answer);
  // A clause introducing a different event is a fresh question. Require
  // a strong exact lexical anchor from the immediately preceding answer.
  if(!anchor.length||anchor.filter(x=>priorTerms.has(x)).length<Math.ceil(anchor.length*2/3))return null;
 }
 return {kind:"explanatory",avatar:false,history:[{role:"user",content:question},{role:"assistant",content:answer}]};
}
