// Explicit local-only awareness requests. No model request and no source upload.
export function gameAwarenessIntent(value){
 if(typeof value!=='string'||value.length>1000)return null;
 const q=value.trim();
 if(/\bgame\.|\b(?:script|object|model)\s+(?:named|called|at)\b/i.test(q)||/^(?:how\s+(?:do|can|should|to)|why|explain|teach)\b/i.test(q))return null;
 if(/\b(?:create|add|modify|edit|fix|repair|delete|remove|publish|save|execute|run|playtest|build|write|send|upload)\b/i.test(q)&&!/(?:what game (?:am i|are we) build(?:ing)?\b|which game (?:am i|are we) build(?:ing)?\b)/i.test(q))return null;
 if(/\b(?:can you see|do you know)\s+(?:my|our|the current|the selected)\s+(?:roblox\s+)?(?:game|place|project)\b/i.test(q))return {describeTree:false};
 if(/\b(?:what|which)\s+(?:roblox\s+)?(?:game|place|project)\s+(?:(?:am i|are we|are you|is currently|is currently being)\s+)?(?:working on|open|selected|building|connected|in studio)\b/i.test(q)||
    /\b(?:do you know|can you (?:tell|see))\b[^.?!]{0,80}\b(?:what|which)\s+(?:roblox\s+)?(?:game|project|place)\b/i.test(q)||
    /\b(?:what(?:'s| is) (?:my|the|our) (?:current |selected |open )?(?:roblox )?(?:game|place|project)(?: name)?|what am i working on)\b/i.test(q))return {describeTree:false};
 if(/\b(?:show|inspect|list|describe|review|check|overview|inventory|what(?:'s| is) (?:in|inside)|what (?:scripts|models|objects|buildings) (?:are|exist))\b/i.test(q)&&
    /\b(?:my|our|the current|the selected|open|connected|studio|roblox|game|place|project|world|workspace)\b/i.test(q)&&
    /\b(?:game|place|project|studio|world|workspace|hierarchy|tree|structure|scripts|models|objects|buildings|overview)\b/i.test(q))return {describeTree:true};
 return null;
}
function text(value,max){return typeof value==='string'?value.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,max):''}
export function renderGameContext(context){
 if(!context||context.readOnly!==true||!context.game||!['Edit','Play','Playtest','Play Solo','Run','Test'].includes(context.mode))throw Error('No verified game context received.');
 const game=context.game,name=text(game.name,200),place=text(game.placeId,30),universe=text(game.universeId,30);
 if(!name||!/^(?:[1-9][0-9]{0,18}|0|local)$/.test(place)||
   (game.persistedToCloud===true?!/^[1-9][0-9]{0,18}$/.test(universe)||!/^\d+$/.test(place)||place==='0':game.persistedToCloud!==false||!['0','local'].includes(place)||game.universeId!==null))
  throw Error('The exact selected Studio game was not verified.');
 const lines=['Verified selected Studio game: '+name,'Place: '+(place==='local'||place==='0'?'unpublished local place':place),...(universe?['Universe: '+universe]:[]),'Studio mode: '+context.mode];
 if(context.scope==='identity-only'){lines.push(context.mode==='Edit'?'I verified this identity directly through the paired Studio connection. Ask for a game overview to inspect a bounded sample of scripts and models.':'I verified the selected identity. Stop the playtest before inspecting its Edit model.');return lines.join('\n')}
 if(context.scope!=='bounded-edit-tree'||!Array.isArray(context.groups)||context.groups.length!==5)throw Error('No verified bounded game inventory received.');
 lines.push('Read-only sample of the game in Edit mode (not a complete inventory):');
 let count=0,omitted=false;
 for(const group of context.groups){
  const header=text(group?.name,60);if(!header||!Array.isArray(group.items)||group.items.length>15)throw Error('Invalid game inventory.');
  lines.push(header+': '+group.items.length+' observed'+(group.limited===true?' in the bounded result':''));
  for(const item of group.items){
   if(!['Model','Script','LocalScript','ModuleScript'].includes(item?.className)||!/^game\.[A-Za-z_][A-Za-z_0-9]{0,63}(?:\.[A-Za-z_][A-Za-z_0-9]{0,63}){1,12}$/.test(item.path)||item.path.length>180)throw Error('Invalid game inventory item.');
   if(lines.join('\n').length+item.path.length>6900){omitted=true;continue}
   lines.push('  '+item.path+' ('+item.className+')');count++;
  }
 }
 lines.push('Names and classes only. No script source, properties or private logs were read or sent to AI. Nothing was edited, saved or published.');
 if(omitted)lines.push('More observed paths were omitted to fit this dock reply.');
 return lines.join('\n');
}


// Only used by the explicit preview-and-share workflow. This is intentionally
// not a host attestation, and cannot confer any local or cloud action privileges.
export function boundedStudioMetadata(context){
 renderGameContext(context);
 if(context.mode!=='Edit'||context.scope!=='bounded-edit-tree')throw Error('A fresh verified Edit overview is required.');
 const label=context.game.name.trim();
 if(!/^[A-Za-z0-9][A-Za-z0-9 _.,'()&\-]{0,99}$/.test(label))throw Error('Game name contains unsupported characters. Keep the overview local.');
 const allowed=new Set(['Workspace','ServerScriptService','ReplicatedStorage','StarterGui','StarterPlayer']);
 const observations=[],seen=new Set();
 for(const group of context.groups){
  if(!allowed.has(group.scope)||seen.has(group.scope))throw Error('Invalid game overview scope.');
  seen.add(group.scope);
  for(const item of group.items.slice(0,5)){
   if(observations.length===24)break;
   const re=/^game\.[A-Za-z_][A-Za-z_0-9]{0,63}(?:\.[A-Za-z_][A-Za-z_0-9]{0,63}){1,11}$/;
   if(item.path.length>120||!item.path.startsWith('game.'+group.scope+'.')||!re.test(item.path))continue;
   if(group.scope==='Workspace'?item.className!=='Model':!['Script','LocalScript','ModuleScript'].includes(item.className))continue;
   observations.push({service:group.scope,path:item.path,className:item.className});
  }
 }
 if(seen.size!==5)throw Error('Incomplete game overview scopes.');
 const result={label,placeScope:context.game.persistedToCloud?'persisted':'local',mode:'Edit',observations,limited:true};
 if(new TextEncoder().encode(JSON.stringify(result)).length>4800)throw Error('Game overview metadata is too large to share.');
 return result;
}

