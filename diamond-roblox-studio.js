// DiamondChat local Studio bridge. Never send Luau or existing script content to the grant API.
import {gameAwarenessIntent,renderGameContext,boundedStudioMetadata} from './diamond-studio-game-context.js';
const endpoint='http://127.0.0.1:18971';
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const TARGET=/\b(?:roblox(?: studio)?|suncoast county rp|studio project|my roblox game)\b/i;
const ACTION=/\b(?:build|create|make|design|add|write|fix|repair|edit|update|change|modify|debug|optimi[sz]e|find|inspect|read|check|show|review|publish|delete|remove)\b/i;
const STOP=new Set('roblox studio suncoast county rp please could would can you i my me the a an in on for to with from this that it and or fix edit update change debug repair add build create make design script code system scripts project game find inspect read show check review need want existing new more current'.split(' '));
export function classifyStudioIntent(value,{mode=false}={}){
 if(typeof value!=='string')return null;const goal=value.trim();if(goal.length<5||goal.length>3500||/^(?:how|what|why|explain|teach|tell me how|can you explain)\b/i.test(goal)||!ACTION.test(goal)||(!TARGET.test(goal)&&!mode))return null;
 const lower=goal.toLowerCase(),words=goal.match(/[A-Za-z][A-Za-z0-9_]{2,30}/g)||[];
 const tokens=words.filter(x=>!STOP.has(x.toLowerCase())).slice(0,4),keywords=tokens.slice(0,3).join(' ').slice(0,80);
 const scope=/\b(?:ui|gui|hud|menu|interface)\b/i.test(goal)?'StarterGui':/\b(?:local ?script|client|camera|controls)\b/i.test(goal)?'StarterPlayer':/\b(?:module|remote event|replicated)\b/i.test(goal)?'ReplicatedStorage':'ServerScriptService';
 const script=/\b(?:script|code|luau|lua|controller|system|logic)\b/i.test(goal);
 let kind='edit';
 if(/\b(?:publish|delete)\b/i.test(goal)||/\bremove\s+(?:the\s+)?(?:script|model|building|game|place|object)\b/i.test(goal))kind='unsupported';
 else if(/\b(?:find|inspect|read|show|check|review)\b/i.test(goal)&&!/\b(?:fix|edit|update|change|modify|build|create|write)\b/i.test(goal))kind='inspect';
 else if(script&&/\b(?:new|create|write|add|make|build)\b/i.test(goal)&&!/\b(?:existing|fix|edit|update|modify|change|repair|debug)\b/i.test(goal))kind='new-script';
 else if(!script&&/\b(?:house|mansion|building|neighbou?rhood|road|street|interior|garage|apartment|city|landscape|school|shop|park|structure|floor|room)\b/i.test(goal)&&/\b(?:build|create|make|design|add)\b/i.test(goal)&&!/\b(?:fix|edit|update|existing|modify|change)\b/i.test(goal))kind='building';
 const stem=tokens.slice(0,3).map(x=>x.charAt(0).toUpperCase()+x.slice(1).replace(/[^A-Za-z0-9_]/g,'')).join('').slice(0,36)||'StudioTask';
 return {kind,goal,scope,keywords,suggestedName:'Diamond'+stem+(kind==='new-script'?'Controller':'')};
}
let queuedStudioIntent=null,studioIntentMode=false,studioWasPremium=false;
const SLOT='diamond-studio-pairing-tab-v2',CONVERSATION_SLOT='diamond-studio-conversation-v1';
const terminalCodes=new Set(['PREMIUM_LOST','SESSION_INVALID','SESSION_EXPIRED','ACCOUNT_CHANGED','GRANT_INVALID']);
const pairShape=v=>!!v&&typeof v==='object'&&Object.keys(v).length===2&&typeof v.challenge==='string'&&typeof v.token==='string'&&/^[a-f0-9]{64}$/.test(v.challenge)&&/^[a-f0-9]{48}$/.test(v.token);
export function createStudioTabPairing({storage,resume,verifyAccount,onChange=()=>{},onClear=()=>{}}){
 let candidate=null,connection=null,verifiedSeen=false,epoch=0,pending=null,accountProbe=null,checkedInitial=false;
 try{const value=JSON.parse(storage?.getItem(SLOT)||'null');if(pairShape(value))candidate={challenge:value.challenge,token:value.token};else if(value!==null)storage?.removeItem(SLOT)}catch{try{storage?.removeItem(SLOT)}catch{}}
 const clear=()=>{const changed=!!(candidate||connection||pending);epoch++;candidate=null;connection=null;pending=null;accountProbe=null;try{storage?.removeItem(SLOT)}catch{}if(changed){onClear();onChange()}};
 const accept=value=>{if(!pairShape(value))throw Error('Invalid local pairing receipt');epoch++;verifiedSeen=true;candidate={challenge:value.challenge,token:value.token};connection=candidate;try{storage?.setItem(SLOT,JSON.stringify(candidate))}catch{}onChange()};
 const reconcile=async active=>{
  if(!active){
   // Account check may be temporarily unavailable. Immediately suspend local authority,
   // preserve its scoped receipt until a fresh server check definitively rejects it.
   if(connection||pending){epoch++;connection=null;pending=null;onChange()}
   if(candidate&&!accountProbe){
    const at=epoch;
    accountProbe=(async()=>{try{const status=await verifyAccount();if(at!==epoch)return;if(status==='lost')clear()}catch{}finally{if(at===epoch)accountProbe=null}})();
   }
   return null
  }
  if(accountProbe){epoch++;accountProbe=null}
  verifiedSeen=true;
  if(connection||!candidate)return connection;
  if(pending)return pending;
  const at=epoch,target=candidate;
  pending=(async()=>{try{await resume(target);if(at===epoch&&candidate===target){connection=target;onChange()}return connection}
   catch(e){if(at===epoch&&terminalCodes.has(e?.code))clear();return null}
   finally{if(at===epoch)pending=null}})();
  return pending
 };
 return {get connection(){return connection},get hasCandidate(){return !!candidate},accept,clear,reconcile,onError(e){if(terminalCodes.has(e?.code))clear()}};
}
function runtimeStorage(){try{return window.sessionStorage}catch{return null}}
async function verifyCurrentAccount(){
 const r=await fetch('/api/auth/me?scope=premium-check',{credentials:'same-origin',cache:'no-store'});
 if(r.status===401||r.status===403)return 'lost';if(!r.ok)return null;const data=await r.json();if(data?.authenticated===false||data?.authenticated===true&&data?.entitlements?.premium===false)return 'lost';if(data?.authenticated===true&&data?.entitlements?.premium===true)return 'premium';return null
}
let tabPairing;

async function grant(challenge){
 const r=await fetch('/api/studio/grant',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({challenge}),signal:AbortSignal.timeout(15000)});
 const value=await r.json();if(!r.ok||!value.grant)throw Object.assign(Error(value.error||'Premium verification unavailable'),{code:r.status===401||r.status===403?'PREMIUM_LOST':undefined});return value.grant
}
async function local(path,body,challenge,token){
 const proof=await grant(challenge);
 let r;try{r=await fetch(endpoint+path,{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json','X-Diamond-Studio-Grant':proof,...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)})}
 catch{throw Error('Cannot reach the local Studio companion. Run it on this computer and allow your browser’s local-network connection if prompted.')}
 const result=await r.json();if(!r.ok)throw Object.assign(Error(result.error||'Studio request failed'),{code:result.code||undefined});return result
}
let dockLinkActive=false,dockWatchAbort=null,dockTaskBusy=false,dockTaskPending=false,dockConversationId=null,dockHistory=[],dockScope=null,dockRetryTimer=null,dockLeaseTimer=null,dockRetryCount=0,dockRetryExhausted=false;
function stopDockWatch(){if(dockRetryTimer)clearTimeout(dockRetryTimer);if(dockLeaseTimer)clearTimeout(dockLeaseTimer);dockRetryTimer=null;dockLeaseTimer=null;const old=dockWatchAbort;dockWatchAbort=null;if(old)old.abort();dockRetryCount=0;dockRetryExhausted=false}
function clearDockConversation(){dockConversationId=null;dockScope=null;dockHistory=[];try{runtimeStorage()?.removeItem(CONVERSATION_SLOT)}catch{}}
async function selectDockConversation(connection,selected){
 const scope=selected&&typeof selected.id==='string'?await digest(JSON.stringify([connection.challenge,selected.id,selected.placeId,selected.universeId])):null;
 if(dockConversationId&&scope&&scope===dockScope)return dockConversationId;
 dockHistory=[];dockScope=scope;dockConversationId=null;
 if(scope)try{const v=JSON.parse(runtimeStorage()?.getItem(CONVERSATION_SLOT)||'null');if(v?.scope===scope&&/^[a-f0-9-]{36}$/.test(v.id))dockConversationId=v.id}catch{}
 if(!dockConversationId)dockConversationId=crypto.randomUUID();
 if(scope)try{runtimeStorage()?.setItem(CONVERSATION_SLOT,JSON.stringify({scope,id:dockConversationId}))}catch{}
 return dockConversationId
}
function scheduleDockRetry(connection,immediate=false){
 if(dockRetryTimer||dockRetryExhausted||!dockLinkActive||tabPairing?.connection!==connection||window.diamondPremiumWorkspace?.active!==true)return;
 const delays=[1000,2000,4000,8000,15000];if(!immediate&&dockRetryCount>=delays.length){dockRetryExhausted=true;return}
 dockRetryTimer=setTimeout(()=>{dockRetryTimer=null;void startDockWatch()},immediate?0:delays[dockRetryCount++]);
}
function updateDockState(result){dockLinkActive=result?.dockLinked===true||result?.dockLinkPending===true;if(!dockLinkActive)stopDockWatch();else if(tabPairing?.connection)startDockWatch()}
async function answerDockTask(job,connection,selected){
 const contextRequest=gameAwarenessIntent(job.text);if(contextRequest){const context=await local('/game-context',contextRequest,connection.challenge,connection.token);if(tabPairing.connection!==connection||window.diamondPremiumWorkspace?.active!==true)throw Error('DIAMOND account or pairing changed.');return renderGameContext(context)}
 const intent=classifyStudioIntent(job.text,{mode:true});
 if(intent)return window.diamondStudioWorkspace.routeRequest(intent,{voice:window.diamondPremiumWorkspace?.callActive===true});
 await selectDockConversation(connection,selected);
 if(job.conversationScopeId!==undefined){
  if(!/^[a-f0-9-]{36}$/.test(job.conversationScopeId))throw Error('Invalid local conversation scope');
  if(job.conversationScopeId!==dockConversationId){dockConversationId=job.conversationScopeId;dockHistory=[];if(dockScope)try{runtimeStorage()?.setItem(CONVERSATION_SLOT,JSON.stringify({scope:dockScope,id:dockConversationId}))}catch{}}
 }

 const r=await fetch('/api/chat',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedWorkspace:'member',expectedCharacter:'royes',assistantSurface:'studio',conversationId:dockConversationId,studioTurnId:job.id,message:job.text,responseMode:'auto',history:[...dockHistory,{role:'user',content:job.text}],images:[],screenShareActive:false}),signal:AbortSignal.timeout(45000)});
 const data=await r.json();
 if(!r.ok||data.workspace!=='member'||data.character!=='royes'||typeof data.answer!=='string')throw Error('DIAMOND could not verify the Premium answer.');
 if(tabPairing.connection!==connection||window.diamondPremiumWorkspace?.active!==true)throw Error('DIAMOND account or pairing changed.');
 const answer=data.answer.slice(0,8000);dockHistory=[...dockHistory,{role:'user',content:job.text},{role:'assistant',content:answer}].slice(-8);return answer
}
async function claimDockTask(connection){
 if(!connection||tabPairing.connection!==connection||window.diamondPremiumWorkspace?.active!==true)return;if(dockTaskBusy){dockTaskPending=true;return}
 dockTaskBusy=true;dockTaskPending=false;
 try{const result=await local('/dock-claim',{},connection.challenge,connection.token);if(!result.task)return;const task=result.task;let reply;
  try{reply=await answerDockTask(task,connection,result.selected)}catch{reply='DIAMOND could not complete that request. The reasoning service or secure connection may be temporarily unavailable. Retry the text request when connected; no game change was made.'}
  if(tabPairing.connection!==connection||window.diamondPremiumWorkspace?.active!==true)return;
  // The same reply receipt is idempotent in current companions; never rerun the model.
  for(let attempt=0;attempt<3;attempt++){try{await local('/dock-reply',{id:task.id,reply},connection.challenge,connection.token);break}
   catch(e){if(terminalCodes.has(e?.code)||attempt===2)throw e;if(tabPairing.connection!==connection||window.diamondPremiumWorkspace?.active!==true)return;await new Promise(r=>setTimeout(r,500*(attempt+1)))}}
 }catch(e){tabPairing.onError(e);if(!terminalCodes.has(e?.code)&&tabPairing.connection===connection){if(dockWatchAbort)dockWatchAbort.abort();else scheduleDockRetry(connection)}}finally{dockTaskBusy=false;if(dockTaskPending&&tabPairing.connection===connection){dockTaskPending=false;queueMicrotask(()=>void claimDockTask(connection))}}
}
async function startDockWatch(){
 const connection=tabPairing?.connection;if(!dockLinkActive||dockWatchAbort||dockRetryTimer||dockRetryExhausted||!connection||window.diamondPremiumWorkspace?.active!==true)return;
 const controller=new AbortController();dockWatchAbort=controller;let leaseRenewal=false,establishedAt=0;const startTimeout=setTimeout(()=>controller.abort(),15000);
 try{
  const proof=await grant(connection.challenge);
  const response=await fetch(endpoint+'/dock-watch',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json','X-Diamond-Studio-Grant':proof,Authorization:'Bearer '+connection.token},body:'{}',signal:controller.signal});
  if(!response.ok){const d=await response.json();throw Object.assign(Error(d.error||'Dock relay unavailable'),{code:d.code})}
  clearTimeout(startTimeout);establishedAt=Date.now();dockLeaseTimer=setTimeout(()=>{leaseRenewal=true;controller.abort()},15*60000);
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  try{while(!controller.signal.aborted){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});if(buffer.length>4096)throw Error('Unexpected dock notification size');let i;while((i=buffer.indexOf('\n\n'))>=0){const event=buffer.slice(0,i).trim();buffer=buffer.slice(i+2);if(event.startsWith('data: ')){try{const d=JSON.parse(event.slice(6));if(d.type==='dock-ready'&&d.task===true)void claimDockTask(connection)}catch{}}}}}
  finally{reader.releaseLock()}
 }catch(e){if(!controller.signal.aborted)tabPairing.onError(e)}
 finally{clearTimeout(startTimeout);if(dockWatchAbort===controller){dockWatchAbort=null;if(dockLeaseTimer)clearTimeout(dockLeaseTimer);dockLeaseTimer=null;if(establishedAt&&Date.now()-establishedAt>=30000)dockRetryCount=0;scheduleDockRetry(connection,leaseRenewal)}}
}
export async function sendToStudio(source=null,intent=null){
 if(location.origin!=='https://diamondchat.pages.dev'||window.top!==window.self)throw Error('Open DIAMOND AI directly to connect Studio.');
 if(!window.diamondPremiumWorkspace?.active)throw Error('Verified Premium is required.');
 if(document.querySelector('#diamondStudioBridge')){if(intent)queuedStudioIntent=intent;return;}
 if(!intent&&queuedStudioIntent){intent=queuedStudioIntent;queuedStudioIntent=null}
 await tabPairing.reconcile(true);
 const dialog=document.createElement('dialog');dialog.id='diamondStudioBridge';dialog.setAttribute('aria-labelledby','diamondStudioTitle');
 dialog.className='studio-connection-dialog';
 const header=document.createElement('header');header.className='studio-connection-header';dialog.append(header);
 const brand=document.createElement('div');brand.className='studio-connection-brand';
 const gem=document.createElement('span');gem.setAttribute('data-diamondchat-logo-slot','');gem.className='studio-connection-gem';const logo=document.createElement('img');logo.src='/diamondchat-original.gif';logo.alt='';gem.append(logo);
 const heading=document.createElement('div');const title=document.createElement('h2');title.id='diamondStudioTitle';title.textContent=source===null?'Roblox Studio connection':'Send to Roblox Studio';
 const subtitle=document.createElement('p');subtitle.textContent='DIAMOND • Studio assistant';heading.append(title,subtitle);brand.append(gem,heading);
 const dismiss=document.createElement('button');dismiss.type='button';dismiss.className='studio-close';dismiss.setAttribute('aria-label','Close Studio connection');dismiss.textContent='×';dismiss.addEventListener('click',()=>dialog.close());header.append(brand,dismiss);
 const intro=document.createElement('p');intro.className='studio-intro';intro.textContent='Connect the local editor, choose a place, and work with DIAMOND. Verified Premium tools are enabled for this session. Every change requires a separate review; no automatic publishing.';dialog.append(intro);
 const message=document.createElement('p');message.className='studio-connection-status';message.setAttribute('role','status');message.textContent='Select Connection to get started.';dialog.append(message);
 const body=document.createElement('div');body.className='studio-sections';dialog.append(body);
 let groupBody=body;const sections=new Map();
 const group=(id,title,description,open=false)=>{const d=document.createElement('details');d.className='studio-group';d.dataset.studioGroup=id;d.open=open;const sum=document.createElement('summary');const name=document.createElement('span');name.textContent=title;const sub=document.createElement('small');sub.textContent=description;const labels=document.createElement('span');labels.append(name,sub);const chevron=document.createElement('span');chevron.className='studio-chevron';chevron.textContent='›';chevron.setAttribute('aria-hidden','true');sum.append(labels,chevron);groupBody=document.createElement('div');groupBody.className='studio-group-body';d.append(sum,groupBody);body.append(d);sections.set(id,d);return groupBody};
 const add=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;groupBody.append(el);return el};
 const connectionBody=group('connection','Connection & place','Pair, select your game, and link the editor panel.',true);
 const install=document.createElement('details');install.className='studio-install';const installSummary=document.createElement('summary');installSummary.textContent='Install or update the Windows companion';install.append(installSummary);
 const setup=document.createElement('a');setup.href='/assets/studio/DIAMOND-Studio-Companion-v1.0.13.zip';setup.download='DIAMOND-Studio-Companion-v1.0.13.zip';setup.textContent='Download Windows Studio companion (v1.0.13)';
 const setupHelp=document.createElement('p');setupHelp.textContent='Extract the ZIP on the computer running Studio. Enable Studio as an MCP server under Assistant → … → Manage MCP Servers. Run Start-DIAMOND-Studio.cmd. For the native dock, save your work and close Studio, stop the old companion only after its approved work ends, then replace DIAMOND-ROYES.rbxmx in Plugins → Plugins Folder and reopen Studio and choose Plugins → DIAMOND → DIAMOND. Keep the existing filename so a duplicate plugin is not installed.';install.append(setup,setupHelp);connectionBody.append(install);
 const input=(label,placeholder,type='text')=>{const l=add('label',label),e=document.createElement('input');e.placeholder=placeholder;e.type=type;e.autocomplete='off';e.spellcheck=false;e.style.display='block';l.append(e);return e};
 const pair=input('Local pairing code','From the companion window','password');
 const select=add('select');select.setAttribute('aria-label','Studio place');select.style.display='block';
 const taskBody=group('coding','Coding & script tools','Find scripts, ask DIAMOND, and review changes.',!!intent&&['edit','inspect','new-script','game-context'].includes(intent.kind));
 const path=input('Exact script path','game.ServerScriptService.GarageDoor');
 const goal=input('Ask DIAMOND to change this script','Describe a focused building, gameplay, or script change');goal.maxLength=3500;if(intent){goal.value=intent.goal;if(intent.kind==='new-script')path.value='game.'+intent.scope+(intent.scope==='StarterPlayer'?'.StarterPlayerScripts':'')+'.'+intent.suggestedName};goal.parentElement.className='studio-task-goal';dialog.insertBefore(goal.parentElement,body)
 const reviewBody=document.createElement('section');reviewBody.className='studio-review';reviewBody.setAttribute('aria-label','Review and approval');dialog.append(reviewBody);const reviewTitle=document.createElement('h3');reviewTitle.textContent='Review & approval';reviewBody.append(reviewTitle);groupBody=reviewBody;
 const before=add('pre'),after=add('pre');before.hidden=true;after.hidden=true;
 for(const el of [before,after])Object.assign(el.style,{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:'24vh',overflow:'auto'});
 const approval=input('One-time approval code','From the companion window','password');approval.disabled=true;groupBody=connectionBody;
 let reviewed=null,reviewedAction=null,readSnapshot=null,proposalTarget=null,proposedSource=source,newScriptPlan=null,buildingPlan=null,realConstructionAllowed=false,canEnableReal=false,enableReview=null,discoveredIntent=false,inspectedContext=false,contextDisplayed=false,reasonReview=null;
 const invalidate=()=>{reviewed=null;reviewedAction=null;enableReview=null;approval.value="";approval.disabled=true;readSnapshot=null;newScriptPlan=null;buildingPlan=null;if(proposalTarget){proposalTarget=null;proposedSource=source}};
 select.addEventListener("change",()=>{invalidate();inspectedContext=false;if(contextDisplayed){before.textContent="";before.hidden=true;contextDisplayed=false}realConstructionAllowed=false;canEnableReal=false;backupChoice.checked=false;syncPlaceControls();(select.value?choose().then(async()=>{if(intent&&['edit','inspect'].includes(intent.kind)&&!discoveredIntent){discoveredIntent=true;await discover()}if(intent?.kind==='game-context'&&!inspectedContext){inspectedContext=true;await viewGameContext(intent.context)}}):request('/clear-selection').then(placeStatus)).catch(e=>{message.textContent=e.message})});path.addEventListener("input",invalidate);
 const button=(label,run)=>{const b=add('button',label);b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await run()}catch(e){message.textContent=e.message}finally{b.disabled=false}});return b};
 const request=async(url,data={})=>{const connection=tabPairing.connection;if(!connection)throw Error('Pair this computer first');try{return await local(url,data,connection.challenge,connection.token)}catch(e){tabPairing.onError(e);throw e}};
 const connect=button('Connect / list places',async()=>{
  if(!tabPairing.connection){const value=pair.value.trim();if(!value){if(tabPairing.hasCandidate){await tabPairing.reconcile(true);if(!tabPairing.connection)throw Error('Could not resume local pairing. Ensure the companion is running, then try again.')}else throw Error('Enter the code from the companion')}else{const challenge=await digest(value);const result=await local('/pair',{code:value},challenge);tabPairing.accept({challenge,token:result.token});pair.value=''}}pair.disabled=true;
  const result=await request('/studios');select.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='Choose a Studio place';select.append(blank);for(const entry of result.studios){const op=document.createElement('option');op.value=entry.id;op.textContent=entry.name+' • '+entry.placeId;select.append(op)}select.value=result.selected?.id||'';placeStatus(result);message.textContent=result.studios.length?(result.selected?'Verified place restored. Choose an action.':'Select the exact place and enter a script path.'):'No Studio place connected. Check Studio’s green MCP indicator.';if(result.selected&&intent&&['edit','inspect'].includes(intent.kind)&&!discoveredIntent){discoveredIntent=true;await discover().catch(e=>{message.textContent=e.message})}if(result.selected&&intent?.kind==='game-context'&&!inspectedContext){inspectedContext=true;await viewGameContext(intent.context).catch(e=>{message.textContent=e.message})}
 });
 const choose=async()=>{if(!select.value)throw Error('Select a Studio place first');const r=await request('/select',{id:select.value});placeStatus(r);return r.selected};
 const viewGameContext=async(opts={describeTree:true})=>{const selected=await choose(),connection=tabPairing.connection;const context=await request('/game-context',opts);if(tabPairing.connection!==connection||select.value!==selected.id||!dialog.open)throw Error('Selected game changed; inspect again.');before.hidden=false;before.textContent=renderGameContext(context);contextDisplayed=true;message.textContent='Verified read-only game context. Nothing sent to the model.'};
 groupBody=taskBody;
 const discoveryLabel=add('label','Find a script in the selected place');const discoveryScope=document.createElement('select');for(const name of ['ServerScriptService','ReplicatedStorage','StarterPlayer','StarterGui','Workspace','ServerStorage']){const o=document.createElement('option');o.value=name;o.textContent=name;discoveryScope.append(o)}discoveryScope.value=intent?.scope||'ServerScriptService';discoveryLabel.append(discoveryScope);
 const discoveryKeywords=input('Script name keywords','Garage Door');discoveryKeywords.maxLength=80;discoveryKeywords.value=intent?.keywords||'';
 const discoveryResults=add('select');discoveryResults.setAttribute('aria-label','Discovered scripts');const emptyResult=document.createElement('option');emptyResult.value='';emptyResult.textContent='Choose a discovered script';discoveryResults.append(emptyResult);
 const discover=async()=>{await choose();const r=await request('/discover',{scope:discoveryScope.value,keywords:discoveryKeywords.value.trim()});discoveryResults.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent='Choose a discovered script';discoveryResults.append(empty);for(const entry of r.scripts){const o=document.createElement('option');o.value=entry.path;o.textContent=entry.path+' • '+entry.className;discoveryResults.append(o)}if(r.scripts.length===1){discoveryResults.value=r.scripts[0].path;path.value=r.scripts[0].path;invalidate()}message.textContent=r.scripts.length?'Found '+r.scripts.length+' matching scripts. Select one to read or draft with DIAMOND. No source changed.':'No matching scripts in this bounded service. Try different keywords or service.'};
 button('Find scripts in Studio',discover);
 discoveryResults.addEventListener('change',()=>{if(discoveryResults.value){path.value=discoveryResults.value;invalidate();message.textContent='Selected '+path.value+'. Read or draft with DIAMOND before review.'}});
 const readSelected=async()=>{await choose();if(proposalTarget){proposalTarget=null;proposedSource=source}readSnapshot=await request('/read',{path:path.value.trim()});before.hidden=false;before.textContent='SELECTED SOURCE\n'+readSnapshot.source;message.textContent='Read verified locally. Only clicking Draft with DIAMOND sends this selected source for AI analysis.';return readSnapshot};
 button('Read selected script',readSelected);
 button('Check Studio state',async()=>{await choose();const r=await request('/state');message.textContent='Studio state (read only): '+JSON.stringify(r.state).slice(0,500)});
 button('Draft with DIAMOND',async()=>{if(goal.value.trim().length<8)throw Error('Describe the specific requested change first');const snapshot=await readSelected();
  const r=await fetch('/api/studio/plan',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({path:snapshot.path,source:snapshot.source,goal:goal.value.trim()}),signal:AbortSignal.timeout(45000)});
  const value=await r.json();if(!r.ok||!value.proposal)throw Error(value.error||'DIAMOND planning unavailable.');if(value.proposal.path!==snapshot.path)throw Error('Proposed path changed.');
  proposedSource=value.proposal.source;proposalTarget=snapshot;after.hidden=false;after.textContent='DIAMOND PROPOSED SOURCE\n'+proposedSource;message.textContent=value.proposal.summary+' '+(value.review?.status==='review'?'Structural review only: this draft needs actual Luau parser review.':'Structural preflight found no obvious missing delimiters or blocks; not compiled or run.')+' Review the edit to obtain a local approval code.';
 });
 const show=p=>{reviewedAction=null;enableReview=null;reviewed=p;before.hidden=false;after.hidden=false;before.textContent='BEFORE ('+p.previousHash+')\n'+p.before;after.textContent='AFTER ('+p.newHash+')\n'+p.after;approval.disabled=false;message.textContent='Review the exact script in '+p.selected.name+' before approving. Enter the one-time code printed by your local companion.'};
 button('Review edit',async()=>{await choose();if(typeof proposedSource!=='string')throw Error('Draft with DIAMOND or choose a Luau code block first');const selectedPath=path.value.trim();if(proposalTarget&&(proposalTarget.path!==selectedPath||proposalTarget.selected.id!==select.value))throw Error('Draft again for the selected script.');if(readSnapshot&&(readSnapshot.path!==selectedPath||readSnapshot.selected.id!==select.value))throw Error('Selected place or script changed. Draft again for the new target.');show(await request('/preview',{path:selectedPath,source:proposedSource,...(readSnapshot?{expectedHash:readSnapshot.sha256}:{})}))});
 button('Apply reviewed edit',async()=>{if(!reviewed)throw Error('Review a proposed edit first');const r=await request('/apply',{id:reviewed.id,approval:approval.value});approval.value='';approval.disabled=true;reviewed=null;message.textContent=r.message;});
 const rollbackBody=group('backup','Backups & recovery','Review rollback or save a version without publishing.');
 button('Review rollback of last edit',async()=>show(await request('/rollback-preview')));
 groupBody=taskBody;
 button('Inspect game overview',()=>viewGameContext());
 const reasonQuestion=input('Ask DIAMOND about the selected game','Question for one AI reasoning turn');reasonQuestion.maxLength=1500;
 const reasonNotice=add('p','Optional: share only the displayed game label, place type, and up to 24 sampled model/script paths and classes in one verified Premium reasoning turn. No source, properties, logs or account IDs. No game action.');
 const reasonClear=()=>{reasonReview=null;reasonSend.disabled=true;};
 reasonQuestion.addEventListener('input',reasonClear);select.addEventListener('change',reasonClear);
 const captureReasonContext=async()=>{
  const selected=await choose(),connection=tabPairing.connection,context=await request('/game-context',{describeTree:true});
  if(tabPairing.connection!==connection||select.value!==selected.id||!dialog.open||
     context.game?.name!==selected.name||context.game?.placeId!==selected.placeId||context.game?.universeId!==selected.universeId||context.game?.persistedToCloud!==selected.persistedToCloud)
     throw Error('Selected Studio game changed. Capture a fresh overview.');
  return {selected,connection,metadata:boundedStudioMetadata(context)};
 };
 button('Preview context for one AI question',async()=>{
  reasonClear();const question=reasonQuestion.value.trim();if(question.length<5||question.length>1500)throw Error('Write a focused question first.');
  const capture=await captureReasonContext();
  if(reasonQuestion.value.trim()!==question)throw Error('Question changed. Preview again.');
  invalidate();reasonReview={...capture,question,expires:Date.now()+120000};
  before.hidden=false;before.textContent='SHARING ONLY THIS BOUNDED METADATA FOR ONE AI TURN (untrusted context):\n'+JSON.stringify(capture.metadata,null,2);
  contextDisplayed=true;after.hidden=true;reasonSend.disabled=false;message.textContent='Review the exact sampled metadata above. Nothing has been sent to DIAMOND yet.';
 });
 const reasonSend=add('button','Ask using this reviewed overview');reasonSend.type='button';reasonSend.addEventListener('click',async()=>{reasonSend.disabled=true;try{
  const reviewed=reasonReview;if(!reviewed||reviewed.expires<Date.now()||reasonQuestion.value.trim()!==reviewed.question){reasonClear();throw Error('Preview the exact question and metadata again.')}
  reasonClear();const fresh=await captureReasonContext();
  if(fresh.connection!==reviewed.connection||fresh.selected.id!==reviewed.selected.id||JSON.stringify(fresh.metadata)!==JSON.stringify(reviewed.metadata)||reasonQuestion.value.trim()!==reviewed.question)
   throw Error('Game overview or question changed. Preview the current metadata again.');
  if(window.diamondPremiumWorkspace?.active!==true)throw Error('Verified Premium is required.');
  const r=await fetch('/api/chat',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedWorkspace:'member',expectedCharacter:'royes',assistantSurface:'studio',conversationId:crypto.randomUUID(),message:reviewed.question,responseMode:'auto',history:[],images:[],screenShareActive:false,studioContext:fresh.metadata}),signal:AbortSignal.timeout(45000)});
  const data=await r.json();
  if(!r.ok||data.workspace!=='member'||data.character!=='royes'||typeof data.answer!=='string'||(data.studioContextUsed!==true||data.studioContextRetained!==false))throw Error(data.error||'DIAMOND could not confirm it used the reviewed game overview.');
  if(tabPairing.connection!==fresh.connection||select.value!==fresh.selected.id||window.diamondPremiumWorkspace?.active!==true||!dialog.open)throw Error('The account or selected Studio game changed.');
  after.hidden=false;after.textContent='DIAMOND REASONING — no action applied\n'+data.answer.slice(0,8000);
  message.textContent='Single-turn answer based on your reviewed game metadata. Nothing edited, executed, saved or published.';
 }catch(e){message.textContent=e.message}finally{reasonSend.disabled=true}});
 reasonSend.disabled=true;

 button('Inspect selected object',async()=>{await choose();const r=await request('/inspect',{path:path.value.trim()});before.hidden=false;before.textContent='INSPECTION\n'+JSON.stringify(r.inspection,null,2);message.textContent='Read-only Studio inspection.'});
 const testBody=group('test','Playtesting & diagnostics','Read the test console and review disposable playtests.');
 button('Read disposable test console',async()=>{await choose();const r=await request('/console');after.hidden=false;after.textContent=JSON.stringify(r.output,null,2);message.textContent='Read-only console output from disposable local place.'});
 groupBody=rollbackBody;
 const note=input('Optional Studio save version note','Save reviewed progress');note.maxLength=150;
 const showAction=async(operation,params={})=>{await choose();const p=await request('/review-action',{operation,...params});reviewed=null;enableReview=null;reviewedAction=p;
  before.hidden=false;before.textContent='REVIEW SEPARATE STUDIO ACTION\n'+p.operation+' • '+p.selected.name+' ('+p.selected.placeId+')\n'+p.warning;
  after.hidden=false;after.textContent=p.params.source||p.params.note||'No additional code or note';
  approval.disabled=false;message.textContent=p.warning+' Enter the separate local approval code to proceed.'};
 groupBody=testBody;
 button('Review execution in disposable local place',async()=>{if(typeof proposedSource!=='string')throw Error('Draft or select a complete Luau block first');await showAction('execute-disposable',{source:proposedSource})});
 button('Review start disposable playtest',()=>showAction('playtest-start'));
 button('Review stop disposable playtest',()=>showAction('playtest-stop'));
 groupBody=rollbackBody;
 button('Review save place (not publish)',()=>showAction('save-place',{note:note.value.trim()}));
 const constructionBody=group('construction','Building & creation','Plan new scripts or bounded building geometry.',!!intent&&intent.kind==='building');
 const classLabel=add('label','New script class (disposable local place only)');const scriptClass=document.createElement('select');for(const name of ['Script','LocalScript','ModuleScript']){const op=document.createElement('option');op.value=name;op.textContent=name;scriptClass.append(op)}classLabel.append(scriptClass);if(intent?.kind==='new-script')scriptClass.value=['StarterPlayer','StarterGui'].includes(intent.scope)?'LocalScript':intent.scope==='ReplicatedStorage'?'ModuleScript':'Script';
 const buildingName=input('New building or neighborhood section name','SuncoastBlockA');if(intent?.kind==='building')buildingName.value=intent.suggestedName;
 const permissionsBody=group('permissions','Permissions & security','Backups, exact place scope and separate authorization.');
 const realStatus=add('p','Real-place construction is not enabled.');realStatus.hidden=true;
 const backupLabel=add('label','I have a backup and understand collaborators may see real-place changes immediately. No automatic undo, save or publish.');backupLabel.hidden=true;const backupChoice=document.createElement('input');backupChoice.type='checkbox';backupLabel.append(backupChoice);
 const enable=button('Review enabling real-place creation',async()=>{await choose();if(!backupChoice.checked)throw Error('Acknowledge the backup and Team Create warning first');const p=await request('/review-enable-real',{backupAcknowledged:true});reviewed=null;reviewedAction=null;enableReview=p;before.hidden=false;before.textContent='REVIEW ENABLE FOR THIS EXACT PLACE\n'+p.selected.name+' • place '+p.selected.placeId+' • universe '+p.selected.universeId;after.hidden=false;after.textContent=p.warning;approval.disabled=false;message.textContent='Enter the separate local code to enable this place only.'});
 const applyEnable=button('Enable reviewed place creation',async()=>{if(!enableReview)throw Error('Review the exact place first');const r=await request('/apply-enable-real',{id:enableReview.id,approval:approval.value});enableReview=null;approval.value='';approval.disabled=true;placeStatus(r);message.textContent=r.message});
 const disable=button('Revoke real-place creation',async()=>{const r=await request('/disable-real');invalidate();placeStatus(r);message.textContent=r.message});
 const syncPlaceControls=()=>{realStatus.hidden=!canEnableReal;realStatus.textContent=realConstructionAllowed?'Reviewed construction enabled for this exact place until pairing ends or you change places.':'Real-place construction is not enabled.';backupLabel.hidden=!canEnableReal||realConstructionAllowed;enable.hidden=!canEnableReal||realConstructionAllowed;applyEnable.hidden=!canEnableReal||realConstructionAllowed;disable.hidden=!realConstructionAllowed};
 const placeStatus=r=>{canEnableReal=r.canEnableReal===true;realConstructionAllowed=r.reviewedRealConstruction===true;syncPlaceControls();updateDockState(r)};
 syncPlaceControls();
 groupBody=connectionBody;
 button('Link native DIAMOND Studio panel',async()=>{await choose();const r=await request('/dock-link');updateDockState(r);message.textContent='Open the DIAMOND editor dock and enter the separate local link code shown by your companion. Keep DIAMOND AI open, then close this review dialog.'});
 button('Unlink native DIAMOND panel',async()=>{const r=await request('/dock-unlink');updateDockState(r);message.textContent=r.message});
 groupBody=constructionBody;
 const showCreation=async(operation,plan)=>{await choose();const op=realConstructionAllowed?operation.replace('-disposable','-reviewed-real'):operation;const p=await request('/review-create',{operation:op,plan});reviewed=null;enableReview=null;reviewedAction=p;before.hidden=false;before.textContent='REVIEW NEW OBJECT\n'+p.params.path+' • '+p.selected.name+'\n'+p.warning;after.hidden=false;after.textContent=p.params.plan.source||JSON.stringify(p.params.plan,null,2);approval.disabled=false;message.textContent=p.warning+' Enter the separate local approval code to create it.'};
 button('Draft a new script with DIAMOND',async()=>{await choose();if(goal.value.trim().length<8)throw Error('Describe the new script first');const target=path.value.trim();const r=await fetch('/api/studio/plan',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({path:target,source:'',goal:goal.value.trim(),intent:'create'}),signal:AbortSignal.timeout(45000)});const value=await r.json();if(!r.ok||value.proposal?.path!==target)throw Error(value.error||'New script draft unavailable');newScriptPlan={path:target,className:scriptClass.value,source:value.proposal.source};after.hidden=false;after.textContent=newScriptPlan.source;message.textContent=value.proposal.summary+' '+(value.review?.status==='review'?'Structural review only: this draft needs actual Luau parser review.':'Structural preflight found no obvious missing delimiters or blocks; not compiled or run.')+' Review new script creation separately.'});
 if(typeof source==='string')button('Use this Luau block for a new script',()=>{newScriptPlan={path:path.value.trim(),className:scriptClass.value,source};after.hidden=false;after.textContent=source;message.textContent='Review exactly one new script in a disposable local place.'});
 button('Review new disabled script',async()=>{if(!newScriptPlan||newScriptPlan.path!==path.value.trim()||newScriptPlan.className!==scriptClass.value)throw Error('Draft a new script for this exact path and class first');await showCreation('create-script-disposable',newScriptPlan)});
 button('Plan building / neighborhood section with DIAMOND',async()=>{await choose();if(goal.value.trim().length<8)throw Error('Describe the construction first');const name=buildingName.value.trim();const r=await fetch('/api/studio/build-plan',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,goal:goal.value.trim()}),signal:AbortSignal.timeout(45000)});const value=await r.json();if(!r.ok||value.plan?.name!==name)throw Error(value.error||'Building plan unavailable');buildingPlan=value.plan;after.hidden=false;after.textContent=JSON.stringify(buildingPlan,null,2);message.textContent=buildingPlan.summary+' Review the bounded geometry separately.'});
 button('Review new building geometry',async()=>{if(!buildingPlan||buildingPlan.name!==buildingName.value.trim())throw Error('Draft an exact named building plan first');await showCreation('build-geometry-disposable',buildingPlan)});
 groupBody=reviewBody;
 button('Apply separately reviewed action',async()=>{if(!reviewedAction)throw Error('Review a separate Studio action first');const r=await request('/apply-action',{id:reviewedAction.id,approval:approval.value});approval.value='';approval.disabled=true;reviewedAction=null;after.hidden=false;after.textContent=JSON.stringify(r.outcome,null,2);message.textContent=r.message});
 const footer=document.createElement('footer');footer.className='studio-connection-footer';dialog.append(footer);groupBody=footer;
 add('p','Publishing is separate and is never enabled here. Use Studio Publish to Roblox after reviewing your changes.');
 const disconnect=button('Disconnect',async()=>{try{if(tabPairing.connection)await request('/disconnect')}finally{tabPairing.clear();if(dialog.open)dialog.close();syncStudioSettings()}});
 disconnect.className='studio-danger';button('Close',()=>dialog.close());
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();if(tabPairing.connection)connect.click()
}


export function syncStudioSettings(){
 const section=document.querySelector('#diamondStudioConnection');if(!section)return;
 const eligible=window.diamondPremiumWorkspace?.active===true;
 section.hidden=!eligible;const eligibilityNote=document.getElementById('studioEligibilityNote');if(eligibilityNote){eligibilityNote.hidden=eligible;const note=eligibilityNote.querySelector('p');if(note)note.textContent='Sign in with DIAMOND to use the assistant. Direct Studio pairing and reviewed editing currently require verified Premium.'}if(!eligible&&studioWasPremium){stopDockWatch();queuedStudioIntent=null;studioIntentMode=false;studioWasPremium=false;const dialog=document.querySelector('#diamondStudioBridge');if(dialog?.open)dialog.close()}else if(eligible)studioWasPremium=true;
 const paint=()=>{const status=section.querySelector('[role=status]');if(status)status.textContent=queuedStudioIntent?'A Studio task from your conversation is ready for review.':tabPairing?.connection?'Connected locally. Open Roblox Studio connection to continue.':tabPairing?.hasCandidate?'Saved tab pairing awaiting verified local connection.':'Not connected. Connect from the same computer running Roblox Studio.'};
 paint();tabPairing?.reconcile(eligible).then(paint).catch(()=>{});
}
export function mountStudioSettings(panel){
 if(!panel||document.querySelector('#diamondStudioConnection')){syncStudioSettings();return}
 const section=document.createElement('section');section.id='diamondStudioConnection';section.className='github-agent';section.hidden=true;
 const title=document.createElement('h4');title.textContent='Roblox Studio';const label=document.createElement('p');label.textContent='DIAMOND • Studio assistant · verified Premium tools';
 const status=document.createElement('p');status.setAttribute('role','status');const button=document.createElement('button');button.type='button';button.textContent='Connect Roblox Studio';
 button.addEventListener('click',()=>sendToStudio().catch(e=>{status.textContent=e.message}));const download=document.createElement('a');download.href='/assets/studio/DIAMOND-Studio-Companion-v1.0.13.zip';download.download='DIAMOND-Studio-Companion-v1.0.13.zip';download.textContent='Download Windows companion';const modeLabel=document.createElement('label');modeLabel.textContent='Route action requests from the main chat and calls to Studio (this tab only)';const mode=document.createElement('input');mode.type='checkbox';mode.checked=studioIntentMode;mode.addEventListener('change',()=>{studioIntentMode=mode.checked});modeLabel.append(mode);section.append(title,label,status,button,download,modeLabel);if(panel.id==="settingsConnections")panel.insertBefore(section,panel.querySelector(".settings-card"));else panel.append(section);syncStudioSettings();
}
if(typeof window!=='undefined'){tabPairing=createStudioTabPairing({storage:runtimeStorage(),resume:async pair=>{const r=await local('/resume',{},pair.challenge,pair.token);dockLinkActive=r.dockLinked===true||r.dockLinkPending===true;return r},verifyAccount:verifyCurrentAccount,onChange:()=>queueMicrotask(()=>{syncStudioSettings();if(dockLinkActive)startDockWatch()}),onClear:()=>{dockLinkActive=false;dockTaskPending=false;stopDockWatch();clearDockConversation();queuedStudioIntent=null;studioIntentMode=false;const dialog=document.querySelector('#diamondStudioBridge');if(dialog?.open)dialog.close()}});window.diamondStudioWorkspace={sync:syncStudioSettings,acceptEditorHandoff:async receipt=>{
 if(window.diamondPremiumWorkspace?.active!==true||!pairShape({challenge:receipt?.challenge,token:receipt?.token})||receipt?.pendingNative!==true||tabPairing.connection)throw Error('A fresh, verified and separate Studio editor connection is required.');
 const pair={challenge:receipt.challenge,token:receipt.token};const status=await local('/resume',{},pair.challenge,pair.token);
 if(!status.selected||status.dockLinked!==true||status.selected.name!==receipt.selected?.name||window.diamondPremiumWorkspace?.active!==true)throw Error('The exact Studio editor handoff could not be verified.');
 clearDockConversation();dockLinkActive=true;tabPairing.accept(pair);syncStudioSettings();startDockWatch();
},identify:value=>{if(window.diamondPremiumWorkspace?.active!==true)return null;const context=(studioIntentMode||TARGET.test(value))?gameAwarenessIntent(value):null;return context?{kind:'game-context',context,goal:value}:classifyStudioIntent(value,{mode:studioIntentMode})},routeRequest:async(intent,{voice=false}={})=>{if(!intent||window.diamondPremiumWorkspace?.active!==true)throw Error('Verified Premium required.');if(intent.kind==='game-context'){if(voice||document.querySelector('#diamondStudioBridge')){queuedStudioIntent=intent;syncStudioSettings();return 'I queued the read-only game overview. Open Roblox Studio in Connections to inspect the exact selected game without sending game metadata to the model.'}await sendToStudio(null,intent);return 'I opened the read-only Studio overview. Pair and select the exact game if needed; the game information stays in the local dialog. Nothing has been edited.'}if(intent.kind==='unsupported')return 'I can prepare a reviewed Studio change, but publishing or deleting existing objects needs a separate manual operation. Nothing was changed.';if(voice||document.querySelector('#diamondStudioBridge')){queuedStudioIntent=intent;syncStudioSettings();return voice?'I’ve queued that Studio task. After the call, open Roblox Studio in Connections to review the plan. Nothing has been changed.':'I’ve queued that Studio task. Close the current review and open Roblox Studio in Connections to review it. Nothing has been changed.'}await sendToStudio(null,intent);return 'I opened the Studio task for review. Choose the exact place and review the proposed change before approval. Nothing has been changed.'}};mountStudioSettings(document.getElementById('settingsConnections')||document.getElementById('panel'));for(const event of ['focus','online','pageshow'])window.addEventListener(event,()=>{if(dockRetryExhausted){dockRetryExhausted=false;dockRetryCount=0;}syncStudioSettings();if(dockLinkActive)void startDockWatch()});window.addEventListener('pagehide',stopDockWatch);}
