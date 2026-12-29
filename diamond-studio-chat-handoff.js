// First-party browser transport for native ordinary Studio chat ONLY.
// No access to Premium editor tokens, Studio mutation APIs, or game data.
const ORIGIN='https://diamondchat.pages.dev',LOCAL='http://127.0.0.1:18971',PENDING='diamond-studio-chat-handoff-v1',ACTIVE='diamond-studio-chat-verified-v1';
const valid=code=>/^[a-f0-9]{48}$/.test(code||'');
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
export function extractHandoff({href,storage,replace}){
 const entry=new URL(href),m=entry.hash.match(/^#studio-chat=([a-f0-9]{48})\.(guest|signin)$/);
 if(m){const pending={code:m[1],mode:m[2]};try{storage.setItem(PENDING,JSON.stringify(pending))}catch{}entry.hash='';replace(entry.pathname+entry.search);return pending}
 try{const p=JSON.parse(storage.getItem(PENDING)||'null');return valid(p?.code)&&['guest','signin'].includes(p.mode)?p:null}catch{return null}
}
// Store only an opaque, local read-only connection receipt and conversation ID for
// verified members. No guest persistence, message history, raw grants or account identifiers.
export function restoreVerifiedStudioChat(storage){
 try{const r=JSON.parse(storage.getItem(ACTIVE)||'null');if(r&&Object.keys(r).sort().join(',')==='challenge,conversationId,mode,tier,token'&&r.mode==='signin'&&['member','premium'].includes(r.tier)&&valid(r.token)&&/^[a-f0-9]{64}$/.test(r.challenge)&&/^[a-f0-9-]{36}$/.test(r.conversationId))return r;storage.removeItem(ACTIVE)}catch{}return null
}
function retainVerified(storage,session){try{if(session?.mode==='signin'&&['member','premium'].includes(session.tier))storage.setItem(ACTIVE,JSON.stringify({mode:session.mode,tier:session.tier,token:session.token,challenge:session.challenge,conversationId:session.conversationId}));else storage.removeItem(ACTIVE)}catch{}}
async function getGrant(challenge,mode){
 const r=await fetch('/api/studio/chat-grant',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({challenge,mode}),signal:AbortSignal.timeout(15000)});
 const d=await r.json();if(!r.ok||typeof d.grant!=='string'||!['guest','member','premium'].includes(d.tier))throw Object.assign(Error(d.error||'Studio chat authorization unavailable.'),{status:r.status});return d;
}
async function local(path,body,proof,token,signal){
 let r;try{r=await fetch(LOCAL+path,{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json',...(proof?{'X-Diamond-Studio-Chat-Grant':proof}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:signal||AbortSignal.timeout(15000)})}catch{throw Error('Allow the browser’s local network connection and run the DIAMOND Studio companion.')}
 if(path.endsWith('/watch')&&r.ok)return r;
 const d=await r.json();if(!r.ok)throw Object.assign(Error(d.error||'Local Studio chat connection unavailable.'),{status:r.status,code:d.code});return d;
}
export function isPrivilegedDockRequest(text){
 return /\b(?:publish|commit|execute|run|apply|delete|remove|modify|edit|change|build|create)\b[\s\S]{0,85}\b(?:in|to|on|from)\s+(?:my|this|the|current|open)\s+(?:roblox\s+)?(?:game|studio|place|workspace|project)\b|\b(?:publish (?:the |my |this )?(?:game|place)|commit (?:the |my |this )?(?:code|script)|execute (?:the |this )?(?:lua|luau|script)|apply (?:the |this )?(?:changes|edit))\b/i.test(text);
}
async function answerTask(task,session,proof){
 if(task.conversationScopeId!==undefined){
  if(!/^[a-f0-9-]{36}$/.test(task.conversationScopeId))throw Error('Invalid local conversation scope');
  if(task.conversationScopeId!==session.conversationId){session.conversationId=task.conversationScopeId;session.history=[];try{retainVerified(sessionStorage,session)}catch{}}
 }

 if(isPrivilegedDockRequest(task.text))return 'Direct Studio changes, execution, publishing and commits require verified Premium plus the separate reviewed editor connection. I can still explain, draft or debug code in this conversation.';
 let response;
 if(session.tier==='guest'){
  response=await fetch('/api/studio/chat-guest',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({challenge:session.challenge,grant:proof.grant,message:task.text,history:session.history}),signal:AbortSignal.timeout(45000)});
 }else{
  response=await fetch('/api/chat',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedWorkspace:'member',expectedCharacter:session.tier==='premium'?'royes':'diamond',assistantSurface:'studio-chat',conversationId:session.conversationId,studioTurnId:task.id,message:task.text,responseMode:'auto',history:session.history,images:[],screenShareActive:false}),signal:AbortSignal.timeout(45000)});
 }
 const data=await response.json();if(!response.ok||typeof data.answer!=='string'||data.workspace!==(session.tier==='guest'?'guest':'member'))throw Error(data.error||'DIAMOND did not return a verified answer.');
 if(session.tier!=='guest'&&data.character!==(session.tier==='premium'?'royes':'diamond'))throw Error('Your verified account tier changed. Reconnect Studio chat.');
 const answer=data.answer.slice(0,8000);session.history=[...session.history,{role:'user',content:task.text.slice(0,2000)},{role:'assistant',content:answer.slice(0,2000)}].slice(-8);return answer;
}
function start(){
 if(location.origin!==ORIGIN||window.top!==window.self)return;
 let storage;try{storage=sessionStorage}catch{storage={getItem:()=>null,setItem(){},removeItem(){}}}
 const pending=extractHandoff({href:location.href,storage,replace:path=>history.replaceState(null,'',path)});let resumeCandidate=pending?null:restoreVerifiedStudioChat(storage);if(pending)retainVerified(storage,null);if(!pending&&!resumeCandidate)return;const mode=pending?.mode||'signin';
 const panel=document.createElement('aside');panel.id='diamondStudioChatHandoff';panel.setAttribute('role','region');panel.setAttribute('aria-label','DIAMOND Studio chat connection');
 Object.assign(panel.style,{position:'fixed',right:'16px',top:'16px',zIndex:'9999',width:'min(340px,calc(100vw - 32px))',padding:'16px',borderRadius:'16px',border:'1px solid rgba(216,183,126,.45)',background:'#181719',color:'#f4f0e7',boxShadow:'0 18px 42px #0008',font:'14px system-ui'});
 const heading=document.createElement('h2');heading.textContent='DIAMOND Studio chat';heading.style.margin='0 0 10px';heading.style.fontSize='18px';
 const state=document.createElement('p');state.setAttribute('role','status');state.textContent=mode==='guest'?'Connecting guest chat. No DIAMOND ID is required for ordinary questions.':'Checking your DIAMOND ID securely…';
 const button=text=>{const x=document.createElement('button');x.type='button';x.textContent=text;x.style.cssText='display:block;width:100%;margin:8px 0;padding:9px;border-radius:9px;border:1px solid #97815c;background:#282624;color:#f1d7a0;cursor:pointer';return x};
 const signin=button('Sign in with DIAMOND ID'),connect=button(mode==='guest'?'Connect guest chat':resumeCandidate?'Resume verified Studio chat':'Continue in Studio'),close=button('Cancel local chat connection');signin.hidden=true;connect.hidden=mode==='signin'&&!resumeCandidate;const hide=document.createElement('style');hide.textContent='#diamondStudioChatHandoff[hidden], #diamondStudioChatHandoff [hidden]{display:none !important}';const editorApprove=button('Connect reviewed editor'),editorCancel=button('Cancel editor request');editorApprove.hidden=true;editorCancel.hidden=true;panel.append(hide,heading,state,signin,connect,editorApprove,editorCancel,close);document.body.append(panel);
 let session=null,busy=false,stream=null,taskBusy=false,taskPending=false,retryTimer=null,leaseTimer=null,retryCount=0,exhausted=false,closed=false,probing=false,memberState='checking',editorRequest=null,editorBusy=false;
 // Dismiss presentation without changing the verified connection or approving a pending editor request.
 const reopen=document.createElement('button');reopen.type='button';reopen.id='diamondStudioChatStatus';reopen.textContent='◇ Studio';reopen.setAttribute('aria-label','Show Studio connection');reopen.hidden=true;
 Object.assign(reopen.style,{position:'fixed',right:'16px',top:'16px',zIndex:'9998',padding:'7px 11px',borderRadius:'18px',border:'1px solid transparent',background:'rgba(24,23,25,.78)',color:'#e9d3a6',font:'13px system-ui',cursor:'pointer'});
 const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='×';dismiss.setAttribute('aria-label','Hide Studio connection card');Object.assign(dismiss.style,{float:'right',border:'0',background:'transparent',color:'#f4f0e7',fontSize:'22px',cursor:'pointer',padding:'0 2px'});
 heading.prepend(dismiss);panel.after(reopen);
 const cardEvents=new AbortController();
 const syncPresentation=()=>{reopen.hidden=!panel.hidden||closed;reopen.style.display=reopen.hidden?'none':'inline-flex'};
 const cardObserver=new MutationObserver(syncPresentation);cardObserver.observe(panel,{attributes:true,attributeFilter:['hidden']});syncPresentation();
 function dismissPresentation(){if(closed||panel.hidden)return;panel.hidden=true;syncPresentation()}
 dismiss.onclick=dismissPresentation;
 reopen.onclick=()=>{if(!closed){panel.hidden=false;syncPresentation();dismiss.focus({preventScroll:true})}};
 document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!reopen.contains(e.target))dismissPresentation()},{signal:cardEvents.signal});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){dismissPresentation()}},{signal:cardEvents.signal});

 function clearWatch(){if(retryTimer)clearTimeout(retryTimer);if(leaseTimer)clearTimeout(leaseTimer);retryTimer=null;leaseTimer=null;const old=stream;stream=null;old?.abort()}
 function terminal(e){return e?.status===401||e?.status===403||['CHAT_EXPIRED','CHAT_NOT_LINKED','CHAT_ACCOUNT_CHANGED'].includes(e?.code)}
 function endVerified(error){clearEditorRequest();clearWatch();session=null;resumeCandidate=null;retainVerified(storage,null);state.textContent=error?.message||'Account verification ended. Reconnect from Studio.';panel.hidden=false;connect.hidden=true;signin.hidden=true;close.textContent='Close connection'}
 function scheduleWatch(current,immediate=false){if(closed||session!==current||retryTimer||exhausted)return;const delays=[1000,2000,4000,8000,15000];if(!immediate&&retryCount>=delays.length){exhausted=true;state.textContent='Connection interrupted. Return to this tab to retry the secure link. No request was repeated.';panel.hidden=false;return}retryTimer=setTimeout(()=>{retryTimer=null;void watch()},immediate?0:delays[retryCount++])}
 const stop=async()=>{closed=true;clearEditorRequest();clearWatch();const old=session||resumeCandidate;session=null;resumeCandidate=null;retainVerified(storage,null);if(old)try{await local('/dock-chat/disconnect',{},null,old.token)}catch{}try{storage.removeItem(PENDING)}catch{}cardEvents.abort();cardObserver.disconnect();reopen.remove();panel.remove()};
 close.onclick=()=>void stop();window.addEventListener('pagehide',()=>{clearWatch();if(session?.mode==='signin')resumeCandidate=restoreVerifiedStudioChat(storage);session=null});
 signin.onclick=()=>{const account=document.getElementById('accountOpen'),id=document.getElementById('diamondIdButton');if(document.getElementById('accountPanel')?.hidden)account?.click();if(id&&!id.disabled&&id.getClientRects().length)id.click();else state.textContent='Use the DIAMOND ID sign-in option on the account panel, then return to Studio.'};
 async function probeMember(){
  if(closed||session||!pending||pending.mode!=='signin'||busy||probing)return;probing=true;memberState='checking';signin.hidden=true;connect.hidden=true;state.textContent='Checking your DIAMOND ID securely…';
  try{const proof=await getGrant(await digest(pending.code),pending.mode);if(closed||session)return;if(!['member','premium'].includes(proof.tier))throw Object.assign(Error('DIAMOND ID verification is required.'),{status:401});memberState='ready';connect.textContent='Continue in Studio';connect.hidden=false;connect.disabled=false;state.textContent='DIAMOND ID verified. Continue to approve this local Studio chat connection. Direct editing stays separately reviewed.';
  }catch(e){if(closed||session)return;if(e?.status===401||e?.status===403){memberState='signin';signin.hidden=false;state.textContent='Sign in with DIAMOND ID once to continue in Studio.'}else{memberState='retry';connect.textContent='Retry verification';connect.hidden=false;connect.disabled=false;state.textContent='DIAMOND ID verification is temporarily unavailable. Your Studio connection has not been authorized.'}}finally{probing=false}
 }
 function clearEditorRequest(){editorRequest=null;editorApprove.hidden=true;editorCancel.hidden=true;editorApprove.disabled=false;editorCancel.disabled=false}
 async function checkEditorIntent(suppliedProof){
  const current=session;if(!current||current.tier!=='premium'||closed||editorBusy||editorRequest)return;
  try{const proof=suppliedProof||await getGrant(current.challenge,current.mode);if(proof.tier!=='premium'||session!==current)return;
   const result=await local('/dock-chat/editor-intent',{},proof.grant,current.token);if(session!==current||!result.intent)return;
   const i=result.intent;if(!valid(i.id)||!/^[a-f0-9]{64}$/.test(i.editorChallenge||'')||typeof i.placeName!=='string'||i.placeName.length>200)return;
   editorRequest=i;editorApprove.hidden=false;editorCancel.hidden=false;panel.hidden=false;state.textContent='Roblox Studio requests a separate reviewed editor connection for '+i.placeName+'. Approve this specific local place only. No game changes will be made.';
  }catch(e){if(terminal(e))endVerified(e)}
 }
 editorApprove.onclick=async()=>{const current=session,i=editorRequest;if(!current||!i||editorBusy||current.tier!=='premium'||typeof window.diamondStudioWorkspace?.acceptEditorHandoff!=='function')return;editorBusy=true;editorApprove.disabled=true;editorCancel.disabled=true;
  try{if(window.diamondPremiumWorkspace?.active!==true)throw Error('Verify DIAMOND ID Premium first.');const proof=await getGrant(current.challenge,current.mode);if(proof.tier!=='premium'||session!==current||editorRequest!==i)throw Error('Account or editor request changed.');
   const response=await fetch('/api/studio/editor-handoff',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({chatChallenge:current.challenge,editorChallenge:i.editorChallenge,intent:i.id}),signal:AbortSignal.timeout(15000)});
   const value=await response.json();if(!response.ok||typeof value.grant!=='string'||session!==current||editorRequest!==i)throw Error(value.error||'Editor verification unavailable.');
   const receipt=await local('/dock-chat/editor-approve',{intent:i.id,grant:value.grant},proof.grant,current.token);if(session!==current||editorRequest!==i)throw Error('Editor request changed.');
   await window.diamondStudioWorkspace.acceptEditorHandoff(receipt);clearEditorRequest();state.textContent='Reviewed editor connection approved. Return to Studio; each game action still requires separate review.';
  }catch(e){if(session===current&&editorRequest===i){try{const proof=await getGrant(current.challenge,current.mode);await local('/dock-chat/editor-cancel',{intent:i.id},proof.grant,current.token)}catch{}clearEditorRequest();state.textContent=e.message||'Reviewed editor request cancelled.'}}
  finally{editorBusy=false}
 };
 editorCancel.onclick=async()=>{const current=session,i=editorRequest;if(!current||!i||editorBusy)return;editorBusy=true;
  try{const proof=await getGrant(current.challenge,current.mode);await local('/dock-chat/editor-cancel',{intent:i.id},proof.grant,current.token)}catch{}finally{clearEditorRequest();editorBusy=false;state.textContent='Reviewed editor request cancelled. Ordinary chat remains connected.'}
 };
 async function claim(){
  const current=session;if(!current)return;if(taskBusy){taskPending=true;return}taskBusy=true;taskPending=false;
  try{
   const proof=await getGrant(current.challenge,current.mode);if(proof.tier!==current.tier)throw Object.assign(Error('Account tier changed. Reconnect from Studio.'),{code:'CHAT_ACCOUNT_CHANGED'});
   const recoverable=current.claimVersion===2;
   if(recoverable&&!current.claimId)current.claimId=crypto.randomUUID();
   const request=recoverable?{claimId:current.claimId}:{};
   let result;
   for(let attempt=0;attempt<(recoverable?3:1);attempt++){
    if(session!==current)return;
    try{const fresh=attempt===0?proof:await getGrant(current.challenge,current.mode);if(fresh.tier!==current.tier)throw Object.assign(Error('Account access changed.'),{code:'CHAT_ACCOUNT_CHANGED'});
     result=await local('/dock-chat/claim',request,fresh.grant,current.token);break
    }catch(e){if(terminal(e)||attempt===(recoverable?2:0)||session!==current)throw e;await new Promise(r=>setTimeout(r,500*(attempt+1)))}
   }
   // Drop this identity before starting inference. Reconnect after successful
   // claim will never replay the task even if a duplicate watcher event arrives.
   current.claimId=null;
   if(session!==current)return;
   if(result.staleClaim){taskPending=true;return}if(!result.task)return;
   let reply;try{reply=await answerTask(result.task,current,proof)}catch(error){reply='DIAMOND could not complete the ordinary chat turn. The reasoning service or secure connection may be temporarily unavailable. Retry the text request when connected; no game change was made.'}
   if(session!==current)return;
   const verified=await getGrant(current.challenge,current.mode);if(verified.tier!==current.tier)throw Object.assign(Error('Account access changed. Reconnect from Studio.'),{code:'CHAT_ACCOUNT_CHANGED'});
   // Deliver the original reply, never rerun its model call after a network error.
   for(let attempt=0;attempt<3;attempt++){try{const fresh=attempt===0?verified:await getGrant(current.challenge,current.mode);if(fresh.tier!==current.tier)throw Object.assign(Error('Account access changed.'),{code:'CHAT_ACCOUNT_CHANGED'});await local('/dock-chat/reply',{id:result.task.id,reply},fresh.grant,current.token);break}catch(e){if(terminal(e)||attempt===2||session!==current)throw e;await new Promise(r=>setTimeout(r,500*(attempt+1)))}}
  }catch(error){if(terminal(error)){endVerified(error)}else if(session===current){state.textContent='Connection interrupted. Recovering your existing chat; nothing will be repeated.';panel.hidden=false;if(stream)stream.abort();else scheduleWatch(current)}}
  finally{taskBusy=false;if(taskPending&&session===current){taskPending=false;queueMicrotask(()=>void claim())}}
 }
 async function watch(initialProof){
  const current=session;if(!current||stream||closed)return;const controller=new AbortController();stream=controller;let establishedAt=0,leaseRenewal=false;
  const timeout=setTimeout(()=>controller.abort(),15000);
  try{const proof=initialProof||await getGrant(current.challenge,current.mode);if(proof.tier!==current.tier)throw Object.assign(Error('Account access changed. Reconnect from Studio.'),{code:'CHAT_ACCOUNT_CHANGED'});if(session!==current)return;
   const r=await local('/dock-chat/watch',{},proof.grant,current.token,controller.signal);clearTimeout(timeout);establishedAt=Date.now();leaseTimer=setTimeout(()=>{leaseRenewal=true;controller.abort()},15*60000);
   state.textContent=current.tier==='guest'?'Guest chat connected. Keep this browser tab open.':'Verified DIAMOND ID chat connected. Direct editing remains separately reviewed.';
   const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='';try{while(!controller.signal.aborted){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});if(buffer.length>4096)throw Error('Invalid Studio chat notification');let i;while((i=buffer.indexOf('\n\n'))>=0){const event=buffer.slice(0,i).trim();buffer=buffer.slice(i+2);if(event==='data: {"type":"chat-task"}')void claim();else if(event==='data: {"type":"editor-intent"}')void checkEditorIntent();else if(event==='data: {"type":"chat-ready"}')void checkEditorIntent(proof);}}}finally{reader.releaseLock()}
  }catch(error){if(terminal(error))endVerified(error);else if(session===current&&!closed){state.textContent='Connection interrupted. Recovering the same Studio chat.';panel.hidden=false}}
  finally{clearTimeout(timeout);if(stream===controller){stream=null;if(leaseTimer)clearTimeout(leaseTimer);leaseTimer=null;if(establishedAt&&Date.now()-establishedAt>=30000)retryCount=0;scheduleWatch(current,leaseRenewal)}}
 }
 async function resume(){
  if(!resumeCandidate||busy||session||closed)return;busy=true;connect.disabled=true;const candidate=resumeCandidate;
  try{const proof=await getGrant(candidate.challenge,candidate.mode);if(proof.tier!==candidate.tier)throw Object.assign(Error('Account tier changed.'),{code:'CHAT_ACCOUNT_CHANGED'});
   // Existing companions may not know the optional keepalive route. Their watch
   // still independently verifies the same signed subject, tier and token.
   let capability;try{capability=await local('/dock-chat/keepalive',{},proof.grant,candidate.token)}catch(e){if(e.status!==404)throw e}
   session={...candidate,history:[],claimVersion:capability?.claimVersion===2?2:1};resumeCandidate=null;retainVerified(storage,session);signin.hidden=true;connect.hidden=true;close.textContent='Disconnect Studio chat';void watch(proof);
  }catch(e){if(terminal(e))endVerified(e);else{state.textContent='Could not resume yet. Press Resume to retry this same verified connection.';connect.disabled=false}}
  finally{busy=false}
 }
 async function attach(){
  if(!pending){void resume();return}if(busy||session||closed)return;if(pending.mode==='signin'&&memberState!=='ready'){void probeMember();return}busy=true;connect.disabled=true;
  try{
   const challenge=await digest(pending.code),proof=await getGrant(challenge,pending.mode);if(pending.mode==='signin'&&!['member','premium'].includes(proof.tier))throw Object.assign(Error('DIAMOND ID verification is required.'),{status:401});
   const reply=await local('/dock-chat/connect',{code:pending.code},proof.grant);
   if(typeof reply.token!=='string'||reply.tier!==proof.tier)throw Error('Unverified local chat connection.');
   session={mode:pending.mode,tier:reply.tier,token:reply.token,challenge,history:[],conversationId:crypto.randomUUID(),claimVersion:reply.claimVersion===2?2:1};retainVerified(storage,session);
   try{storage.removeItem(PENDING)}catch{}state.textContent=reply.tier==='guest'?'Guest chat connected. Keep this browser tab open while using DIAMOND in Studio.':'DIAMOND ID verified · '+(reply.tier==='premium'?'Premium':'Member')+' ordinary Studio chat. Direct editing remains a separate reviewed connection.';
   signin.hidden=true;connect.hidden=true;close.textContent='Disconnect Studio chat';void watch(proof);
   // Keep a compact status only in this explicitly opened transport tab.
   heading.style.fontSize='16px';
  }catch(e){state.textContent=e.message||'Could not connect Studio chat.';if(pending.mode==='signin'&&(e?.status===401||e?.status===403)){memberState='signin';signin.hidden=false;connect.hidden=true}else{connect.hidden=false;connect.disabled=false}}finally{busy=false}
 }
 connect.onclick=()=>void attach();
 if(pending?.mode==='guest')void attach();else if(resumeCandidate)void resume();else if(pending?.mode==='signin')void probeMember();
 window.addEventListener('diamond:authenticated',()=>{if(mode==='signin'&&!session){if(resumeCandidate)void resume();else if(pending)void probeMember()}});
 for(const event of ['focus','online','pageshow'])window.addEventListener(event,()=>{if(closed)return;if(exhausted&&session){exhausted=false;retryCount=0;void watch()}else if(resumeCandidate&&!session)void resume()});
}
if(typeof window!=='undefined')start();
