// Presentation-only protocol. No code, URLs, persistence or external actions.
export const ACTION_VERSION=4;
export const AVATAR_ACTIONS=Object.freeze({nod:1800,smile:2400,lean:2600,adjustHands:2400,adjustFoot:2900,shakeHead:2100,tiltHead:2400,shrug:3000,deepBreath:3800,tapFoot:2900,tapGroundedFoot:3400,adjustBothFeet:4200});
export const LEGACY_ACTIONS=Object.freeze(Object.keys(AVATAR_ACTIONS).slice(0,6));
export const validActionVersion=v=>v===1||v===2||v===3||v===ACTION_VERSION;
export function normalizeAvatarAction(value,version=ACTION_VERSION){
 return validActionVersion(version)&&typeof value==="string"&&Object.hasOwn(AVATAR_ACTIONS,value)&&(version!==1||LEGACY_ACTIONS.includes(value))&&(version>=3||value!=="tapGroundedFoot")&&(version>=4||value!=="adjustBothFeet")?value:null;
}
const groundReply="I'll try lifting and lowering the toe of my foot resting on the floor, rather than my crossed foot.";
const groundUnavailable="I can't confirm a tap of my grounded foot on this screen. The updated visible animated character is needed; I won't pretend it moved.";
const directFootTurn=m=>{
 if(!m||typeof m.content!=="string"||m.content.length>220)return false;
 const t=m.content.trim();
 if(m.role==="user")return /^(?:(?:can|could|would|will) (?:you|u) )?(?:please )?(?:tap|move|shift|adjust|lift|wiggle) (?:your |the )?(?:(?:crossed|grounded|planted) )?(?:foot|feet|toe|toes)(?: (?:on|touching|resting on) the (?:floor|ground))?[.!?]*$/i.test(t)||/^(?:no[, ]+)?(?:the |that )?(?:one|foot) (?:touching|on|resting on) the (?:floor|ground)[.!?]*$/i.test(t);
 if(m.role==="assistant")return /^(?:sorry[, ]+)?I(?:['’]ll| will) (?:try |gently |make a small movement with |adjust )?.{0,80}\b(?:foot|feet|toe)\b/i.test(t)&&!/\b(?:code|game|script|Roblox|object|NPC)\b/i.test(t);
 return false;
};
const recentFootContext=history=>Array.isArray(history)&&history.slice(-4).some(directFootTurn);
export function parseAvatarRequest(message,version=ACTION_VERSION,history=[]){
 if(typeof message!=="string"||message.length>160)return null;
 const t=message.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/^(?:(?:hey|ok|okay)\s+)?(?:diamond|royes)[,:]?\s+/,"").replace(/^(?:can|could|would|will) (?:you|u)\s+/,"").replace(/^please\s+/,"").replace(/\s+please$/,"");
 if(/^(?:control (?:yourself|your (?:own )?(?:avatar|body|movements?))|move (?:yourself|your (?:own )?body)|what (?:gestures|movements|actions) (?:can you|can u) (?:do|make))$/.test(t))return {action:null,reply:version===1?"I can choose and perform small movements in my animated seated avatar when it is visible: nodding, smiling, leaning, moving my resting hands or crossed foot, and shaking my head. I cannot yet change to a standing pose or move my chair.":"I can choose and perform small movements in my animated seated avatar when it is visible: nodding, smiling, leaning, moving my resting hands or crossed foot, shaking or tilting my head, shrugging, visibly taking a deeper breath, and gently tapping my crossed foot."+(version>=3?" I can also attempt a small toe lift on the foot on the floor.":"")+(version>=4?" I can make a coordinated movement of both feet while staying seated with my supporting heel in place.":"")+" I cannot yet change to a standing pose or move my chair."};
 if(/^(?:nod(?: your head)?|give me a nod)$/.test(t))return {action:"nod",reply:"I’ll give a small nod."};
 if(/^(?:smile(?: for me)?|give me a smile)$/.test(t))return {action:"smile",reply:"I’ll give a little smile."};
 if(/^(?:lean forward(?: a little)?|lean in(?: a little)?)$/.test(t))return {action:"lean",reply:"I'll lean forward a little."};
 if(/^(?:move|adjust|shift) (?:your )?(?:hands|arms)$/.test(t))return {action:"adjustHands",reply:"I'll make a small movement with my resting hands."};
 // Explicit both-foot requests cannot fall through to the old crossed-foot-only gesture.
 const bothContext=Array.isArray(history)&&history.slice(-4).some(m=>typeof m?.content==='string'&&m.content.length<180&&(m.role==='user'&&/^(?:(?:can|could|would|will) you )?(?:move|adjust|shift|wiggle|tap) (?:both (?:of )?(?:your )?|your )(?:feet|toes|ankles)[.!?]*$/i.test(m.content.trim())||m.role==='assistant'&&/^(?:i['’]ll|i will) try a coordinated, seated movement of both feet[, .]/i.test(m.content.trim())));
 const bothDirect=/^(?:move|adjust|shift|wiggle|tap|lift) (?:both (?:of )?(?:your )?|your both )(?:feet|toes|ankles)$/.test(t)||version>=4&&/^(?:move|adjust|shift|wiggle|tap) your feet$/.test(t);
 if(bothDirect||bothContext&&/^(?:only one foot (?:moves|moved|is moving)|both feet (?:didn\x27t|did not) move)$/.test(t.replace(/’/g,"'")))return {action:"adjustBothFeet",reply:"I'll try a coordinated, seated movement of both feet, keeping my supporting heel planted.",unavailableReply:"I can't confirm movement of both feet on this screen. The updated visible avatar is needed; I won't pretend they moved."};
 if(/^(?:move|adjust|shift) (?:your )?(?:foot|feet|ankles?)$/.test(t))return {action:"adjustFoot",reply:"I'll adjust my crossed foot a little."};
 if(/^(?:shake your head|shake your head no)$/.test(t))return {action:"shakeHead",reply:"I’ll shake my head a little."};
 if(/^(?:tilt your head|tilt your head slightly|cock your head)$/.test(t))return {action:"tiltHead",reply:"I’ll tilt my head a little."};
 if(/^(?:shrug(?: your shoulders)?|raise your shoulders)$/.test(t))return {action:"shrug",reply:"I'll give a small seated shrug."};
 if(/^(?:take a deep breath|breathe deeply|take a breath)$/.test(t))return {action:"deepBreath",reply:"I'll show a gentle, deeper breathing movement."};
 // Explicit grounded foot and a narrow adjacent correction/failed-movement
 // follow-up. Do not route unrelated “it didn't move” into avatar motion.
 const groundDirect=/^(?:(?:tap|move|lift|wiggle) (?:the |your )?(?:grounded foot|planted foot|foot (?:on|resting on|touching) the (?:floor|ground)|toe of (?:the|your) foot (?:on|touching) the (?:floor|ground))|(?:tap|move) (?:the |your )?foot (?:that's |that is )?(?:touching|on) the (?:floor|ground))$/.test(t);
 const groundCorrection=/^(?:no[, ]+)?(?:the |that )?(?:one|foot) (?:that's |that is )?(?:touching|on|resting on) the (?:floor|ground)$/.test(t);
 const failedMove=/^(?:it|that|your foot|the foot) (?:didn['’]t|did not|doesn['’]t|does not|won['’]t|will not|never) (?:even )?move$/.test(t)||/^(?:nothing moved|i (?:didn['’]t|did not) see (?:it|anything) move)$/.test(t);
 const footContext=recentFootContext(history);
 const groundedContext=Array.isArray(history)&&history.slice(-4).some(m=>directFootTurn(m)&&/grounded foot|foot (?:resting on|on|touching) the (?:floor|ground)|one touching the (?:floor|ground)/i.test(m.content));
 if(groundDirect||groundCorrection&&footContext||failedMove&&footContext&&groundedContext)return {action:"tapGroundedFoot",reply:failedMove?"Sorry, I’ll try the grounded toe tap again. I won't claim it moved unless the animation actually renders.":groundReply,unavailableReply:groundUnavailable};
 if(failedMove&&footContext)return {action:null,reply:"Thanks for telling me. I can’t verify a movement you didn't see. Tell me whether you mean my crossed foot or the one on the floor, and I'll try the right one."};
 if(/^(?:tap (?:your )?(?:foot|feet|toe|toes)|tap your crossed foot)$/.test(t))return {action:"tapFoot",reply:"I’ll gently tap my crossed foot."};
 if(/^(?:stand(?: up)?|sit(?: down)?|get up|walk(?: around)?|wave(?: at me| to me| your hand)?|move (?:your |the )?chair|(?:cross|uncross) (?:your |the )?legs|(?:move|change) (?:your |the )?surroundings)$/.test(t))return {action:null,reply:"My current on-screen character can nod, smile, lean slightly, and adjust her resting hands and feet. I can't yet stand, walk, wave, move the chair or change my seated pose. I won't pretend I did."};
 return null;
}
export const AVATAR_ACTION_CONTEXT="PRESENTATION ONLY: the verified local seated character supports small nod, smile, lean, adjustHands, adjustFoot, shakeHead, tiltHead, shrug, deepBreath, and tapFoot. When a subtle gesture naturally accompanies your answer, you may put exactly one first line [avatar:nod] (or one of the other nine exact case-sensitive names), then the actual answer on the next line. This is optional, never a completed-action receipt. Do not describe a movement as completed. Never claim she can stand, wave, walk, move the chair, or manipulate a real object. Never reproduce this marker inside code or quoted content. If no gesture is appropriate, simply answer normally.";
export function avatarActionContext(version){
 if(version===1)return AVATAR_ACTION_CONTEXT.replace(", tiltHead, shrug, deepBreath, and tapFoot","").replace("other nine","other five")+" The grounded foot is not supported on this renderer.";
 if(version===2)return AVATAR_ACTION_CONTEXT+" tapFoot moves the crossed foot only, not the grounded foot. Do not claim a grounded-foot movement.";
 const grounded=AVATAR_ACTION_CONTEXT.replace("and tapFoot.","tapFoot (crossed foot), and tapGroundedFoot (grounded toe lift).").replace("other nine","other ten")+" A requested action is an attempt; the local renderer reports whether actual pixels changed.";
 return version>=4?grounded+" adjustBothFeet is an explicitly requested local gesture only: coordinated independent toe shifts, never uncrossing or walking.":grounded;
}
export function extractAvatarAction(answer,enabled,version=ACTION_VERSION){
 if(typeof answer!=="string")return {answer:"",action:null};
 // Only a single valid leading line may carry a gesture. Do not scan code,
 // quoted data, or later lines and do not accept arbitrary action arguments.
 const m=answer.match(/^\[avatar:([^\]\r\n]{1,40})\][ \t]*\r?\n/);
 if(!m)return {answer,action:null};
 const clean=answer.slice(m[0].length).trim();
 return {answer:clean,action:enabled&&clean&&!/^\[avatar:/i.test(clean)?m[1]==="adjustBothFeet"?null:normalizeAvatarAction(m[1],version):null};
}
