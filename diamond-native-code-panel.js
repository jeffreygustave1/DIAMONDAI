// UI module for the official DIAMONDCHAT Settings > Connections panel.
// Mount once in the signed Premium shell; server remains authoritative.
// No model action can call the confirmation button or supply repository paths.
export function mountNativeCodePanel(root,{active=()=>true,onAvailability=()=>{}}={}){
 const cloud='https://diamondcloud.pages.dev',origin='https://diamondchat.pages.dev';
 if(!root||location.origin!==origin)return;
 const create=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 const label=(text,input)=>{const e=create('label',text);e.append(input);return e};
 const button=(text)=>{const e=create('button',text);e.type='button';return e};
 const status=create('p','Checking DIAMOND Git availability…'),check=button('Check connection'),connect=button('Connect DIAMOND Git'),refresh=button('Find my repositories'),project=create('select'),path=create('input'),goal=create('textarea'),inspect=button('Inspect file'),draft=button('Draft with DIAMOND'),review=create('section'),authorize=button('Approve review with DIAMOND ID'),commit=button('Commit reviewed changes'),cap=create('p','Creates a separate reviewed Git branch. No merge, build, deployment or publication.');
 status.setAttribute('role','status');path.placeholder='src/app.js';path.maxLength=240;goal.maxLength=2400;goal.placeholder='Describe the change';
 const workspace=create('div');workspace.className='github-workspace';workspace.append(refresh,label('Repository',project),label('File path',path),inspect,label('Requested change',goal),draft,review,authorize,commit,cap);review.className='github-preview';root.replaceChildren(create('h3','DIAMOND Git'),status,check,connect,workspace);
 const wait=ms=>new Promise(r=>setTimeout(r,ms));let busy=false,popup,challengeId,challengeKind,inspectedJob,reviewJob,approval,context=0,closed=false,available=false,connected=false,agentReady=false,ownershipExpiresAt=0; const abort=new AbortController(); const live=()=>!closed&&active();
 const say=s=>{if(live())status.textContent=s};
 const controls=()=>{connect.hidden=!available||connected;connect.disabled=!available||connected;workspace.hidden=!connected||!agentReady;refresh.disabled=!connected||!agentReady;inspect.disabled=refresh.disabled;draft.disabled=refresh.disabled;authorize.disabled=refresh.disabled;commit.disabled=refresh.disabled};
 controls();
 const resetReview=()=>{context++;inspectedJob=reviewJob=approval=null;challengeId=challengeKind=null;popup?.close();review.replaceChildren();authorize.hidden=commit.hidden=true};
 authorize.hidden=commit.hidden=true;
 const withBusy=fn=>async()=>{if(busy||!live())return;busy=true;try{await fn()}catch(e){say(e.message||'Repository action unavailable. No success has been verified.')}finally{busy=false}};
 const api=async(action,input)=>{if(!live())throw Error('Account changed.');const r=await fetch('/api/native-code/'+action,{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',redirect:'error',cache:'no-store',body:JSON.stringify(input),signal:abort.signal});const result=await r.json();if(!live())throw Error('Account changed.');if(!r.ok)throw Object.assign(Error(result.error||'Repository action failed.'),{status:r.status});return result};
 async function result(jobId,epoch,discovering=false){
  let refreshed=false;
  for(let i=0;i<27;i++){
   await wait(i===0?1200:4000);if(!live()||epoch!==context)throw Error('Repository selection changed. Use a fresh request.');
   let r;try{r=await api('status',{jobId})}catch(e){if(!discovering&&!refreshed&&e.status===404&&Date.now()>=ownershipExpiresAt&&project.value){refreshed=true;await discover(epoch,project.value,false);continue}throw e}if(!live()||epoch!==context)throw Error('Repository selection changed.');
   if(r.status==='complete'){if(discovering)ownershipExpiresAt=Number(r.ownershipExpiresAt)||Date.now()+20000;return r.result;}
   if(['denied','failed'].includes(r.status))throw Error(r.result?.error||'Repository action was refused.');
  }
  throw Error('The result is not yet verified. Do not retry a write. Inspect the reviewed branch before continuing.');
 }
 const availability=async()=>{try{const r=await api('availability',{});if(!live())return;available=r.brokerConfigured===true;onAvailability(available);connected=r.issuerConnected===true;agentReady=r.agentRecentlySeen===true;controls();say(!available?'Repository actions are not enabled.':!connected?'Connect your trusted DIAMOND account to edit an owned repository.':!agentReady?'DIAMOND Git connected. The private repository service is offline.': 'DIAMOND Git connected. Find your repositories.')}catch(e){available=connected=agentReady=false;onAvailability(false);controls();say(e.message||'Repository actions are not enabled.')}};
 check.onclick=withBusy(availability);
 async function discover(epoch,selected='',render=true){const {jobId}=await api('enqueue',{operation:'discover',projectId:'owned-projects',body:{}});const r=await result(jobId,epoch,true);if(!Array.isArray(r.projects)||!live()||epoch!==context)throw Error('Repository list not verified.');const matches=r.projects.some(p=>p.projectId===selected);if(selected&&!matches)throw Error('Repository access is no longer verified.');if(render){project.replaceChildren(create('option','Select repository'));project.firstChild.value='';for(const p of r.projects){const option=create('option',p.name+' ('+p.baseBranch+')');option.value=p.projectId;project.append(option)}if(matches)project.value=selected}return r}
 const requireEpoch=epoch=>{if(!live()||epoch!==context)throw Error('Repository selection changed. Use a fresh request.')};
 const renewOwnership=async(epoch)=>{requireEpoch(epoch);if(!project.value)throw Error('Select a repository.');if(Date.now()+20000>=ownershipExpiresAt)await discover(epoch,project.value,false);requireEpoch(epoch)};
 function open(kind){
  // Open only from explicit click; never send a message or auto-authorize.
  if(popup&&!popup.closed)popup.close();
  popup=window.open('about:blank','DIAMONDCodeApproval','popup,width=600,height=720');
  if(!popup)throw Error('Allow the DIAMOND approval window for this request.');
  challengeKind=kind;challengeId=null;
 }
 function route(id){challengeId=id;popup.location.href=cloud+'/code-approval.html?kind='+challengeKind+'&challenge='+encodeURIComponent(id)}
 connect.onclick=withBusy(async()=>{open('bind');try{const c=await api('bind',{});route(c.challengeId);say('Authorize the DIAMOND connection in the approval window.')}catch(e){popup?.close();throw e}});
 refresh.onclick=withBusy(async()=>{resetReview();await discover(context);say('Select an owned repository and exact file.');});
 project.onchange=path.oninput=resetReview;goal.oninput=()=>{context++;reviewJob=approval=null;challengeId=challengeKind=null;popup?.close();review.replaceChildren();authorize.hidden=commit.hidden=true};
 inspect.onclick=withBusy(async()=>{resetReview();if(!project.value||!path.value.trim())throw Error('Select a repository and file path.');const epoch=context;await renewOwnership(epoch);const {jobId}=await api('enqueue',{operation:'inspect',projectId:project.value,body:{path:path.value.trim()}});const r=await result(jobId,epoch);inspectedJob=jobId;review.replaceChildren(create('h4',r.exists?'Current file':'New file'),create('pre',r.source??'(new file)'));say('Describe the desired change and draft a review.');});
 draft.onclick=withBusy(async()=>{if(!inspectedJob||goal.value.trim().length<8)throw Error('Inspect the selected file and describe the change.');const epoch=context;await renewOwnership(epoch);const {jobId}=await api('draft',{projectId:project.value,inspectionJobIds:[inspectedJob],goal:goal.value.trim()});const r=await result(jobId,epoch);reviewJob=jobId;approval=null;review.replaceChildren(create('h4',r.message),create('p','Target: '+r.branch+' · Base '+r.baseCommit));for(const c of r.changes){review.append(create('h4',c.path+' — Before'),create('pre',c.before??'(new file)'),create('h4',c.path+' — After'),create('pre',c.after))}authorize.hidden=false;commit.hidden=true;say('Review the complete changes, then approve with DIAMOND ID.');});
 authorize.onclick=withBusy(async()=>{if(!reviewJob)throw Error('Draft a review first.');const epoch=context,job=reviewJob;open('review');try{await renewOwnership(epoch);const c=await api('review-challenge',{jobId:job});requireEpoch(epoch);route(c.challengeId);say('Review the exact changes and approve using your DIAMOND Cloud passkey.')}catch(e){popup?.close();throw e}});
 const onMessage=async event=>{const v=event.data;if(!live()||event.origin!==cloud||event.source!==popup||!v||v.type!=='DIAMOND_CODE_APPROVAL'||v.kind!==challengeKind||v.challengeId!==challengeId)return;
  const id=challengeId,kind=challengeKind,epoch=context;challengeId=null;challengeKind=null;
  try{if(kind==='bind'){const r=await api('binding-status',{challengeId:id});if(!r.connected)throw Error('DIAMOND authorization not verified.');connected=true;controls();await availability()}
   else{if(!reviewJob||typeof v.issuerProof!=='string'||v.issuerProof.length>128)throw Error('Review authorization unavailable.');await renewOwnership(epoch);const proof=await api('approve',{challengeId:id,issuerProof:v.issuerProof});requireEpoch(epoch);approval=proof;commit.hidden=false;authorize.hidden=true;say('Review authorized. Click Commit reviewed changes to write the separate branch.')}
  }catch(e){say(e.message||'Authorization not verified.')}finally{popup?.close()}
 };
 window.addEventListener('message',onMessage);
 commit.onclick=withBusy(async()=>{if(!approval||!project.value)throw Error('Approve the review first.');if(!confirm('Create the reviewed branch? No merge or deployment will occur.'))return;const a=approval,selected=project.value,epoch=context;approval=null;commit.hidden=true;
  await renewOwnership(epoch);const {jobId}=await api('enqueue',{operation:'commit',projectId:selected,body:a});
  const r=await result(jobId,epoch);requireEpoch(epoch);
  if(r?.verified!==true||r.projectId!==selected||r.merged!==false||r.built!==false||r.published!==false||r.deployed!==false)throw Error('Commit outcome is not verified. Inspect the repository before retrying.');
  say('Committed '+r.commit+' on '+r.branch+'. Not merged, built, deployed or published.');
 });
 void withBusy(availability)();
 return ()=>{closed=true;abort.abort();context++;window.removeEventListener('message',onMessage);popup?.close();root.replaceChildren()};
}
