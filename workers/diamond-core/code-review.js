// Bounded, conservative static structure preflight. No code execution, API
// access, network, model, or user data reads. This is NOT a Luau parser or
// runtime/behavior proof. Unsupported/ambiguous syntax is explicitly review-only.
const MAX_SOURCE=48000,MAX_ANSWER=64000,MAX_STACK=256;
export const TRUNCATION_NOTICE="*This response reached the output limit and may be incomplete. Ask to continue if needed.*";
export const STREAM_INTERRUPTED_NOTICE="*The response was interrupted before it finished. This is an incomplete draft; ask to continue or retry.*";
export const INCOMPLETE_CODE_NOTICE="**DIAMOND code review: incomplete draft.**";
const scope="structure-only; not compiled or executed";
const result=(status,code="",line=0,message="")=>({status,scope,diagnostic:code?{code,line,message}:null});
function longOpening(s,i){
 if(s[i]!=="[")return null;
 let j=i+1;while(s[j]==="=")j++;
 if(s[j]!=="[")return null;
 return {start:j+1,close:"]"+"=".repeat(j-i-1)+"]"};
}
function countNewlines(s,start,end){let n=0;for(let i=start;i<end;i++)if(s[i]==="\n")n++;return n}
const startsExpression=new Set(["=","(","[","{",",","return","and","or","not","+","-","*","/","%","^","<",">","~","..",":","until","in","while","if","elseif"]);
const obviousOmission=/^\s*(?:the\s+)?(?:rest of (?:the )?(?:code|script|implementation)(?: goes)? here|(?:remaining |rest of (?:the )?)(?:code|script|implementation) omitted|(?:code|script|implementation) omitted for brevity|insert (?:the )?rest of (?:the )?(?:code|script)|continue (?:the )?(?:code|script) here)\b/i;
export function reviewLuauStructure(source){
 if(typeof source!=="string"||!source.trim())return result("incomplete","EMPTY_SOURCE",1,"The script is empty.");
 if(source.length>MAX_SOURCE)return result("review","SIZE_LIMIT",0,"This script exceeds the bounded structural review limit.");
 const s=source.replace(/\r\n?/g,"\n");
 const delimiters=[],blocks=[];let i=0,line=1,previous="",blockCheck=true,uncertainLine=0,uncertainCode="",uncertainMessage="";
 function uncertain(code,line,message){blockCheck=false;if(!uncertainCode){uncertainCode=code;uncertainLine=line;uncertainMessage=message}}
 const push=(target,opening,closing)=>{if(target.length>=MAX_STACK)throw Error("NESTING_LIMIT");target.push({opening,closing,line})};
 const bad=(code,message,at=line)=>result("incomplete",code,at,message);
 try{
  while(i<s.length){
   const c=s[i];if(c==="\n"){line++;i++;continue}if(/\s/.test(c)){i++;continue}
   if(c==="-"&&s[i+1]==="-"){
    const start=i+2,opening=longOpening(s,start);
    if(opening){const end=s.indexOf(opening.close,opening.start);if(end<0)return bad("UNCLOSED_LONG_COMMENT","A multiline comment never closes.");line+=countNewlines(s,i,end+opening.close.length);i=end+opening.close.length;continue}
    let end=s.indexOf("\n",start);if(end<0)end=s.length;
    if(obviousOmission.test(s.slice(start,end)))return bad("OMITTED_SOURCE","A comment explicitly says that part of the script is missing.");
    i=end;continue;
   }
   if(c==='"'||c==="'"){
    const quote=c,opened=line;i++;
    let closed=false;
    while(i<s.length){
     const ch=s[i++];
     if(ch===quote){closed=true;break}
     if(ch==="\n")return bad("UNCLOSED_STRING","A quoted string reaches a new line without closing.",opened);
     if(ch==="\\"){
      if(i>=s.length)break;
      const escaped=s[i++];if(escaped==="\n")line++;
      if(escaped==="z"){while(i<s.length&&/\s/.test(s[i])){if(s[i]==="\n")line++;i++}}
     }
    }
    if(!closed)return bad("UNCLOSED_STRING","A quoted string never closes.",opened);
    previous="literal";continue;
   }
   // Backtick interpolation is real Luau syntax and may nest expressions,
   // strings and interpolation. Do not misparse it or invent a compiler pass.
   if(c==="`")return result("review","INTERPOLATION",line,"Interpolated strings require an actual Luau parser; review this draft in Studio.");
   if(c==="["){
    const opening=longOpening(s,i);
    if(opening){const end=s.indexOf(opening.close,opening.start);if(end<0)return bad("UNCLOSED_LONG_STRING","A multiline string never closes.");line+=countNewlines(s,i,end+opening.close.length);i=end+opening.close.length;previous="literal";continue}
   }
   if(c==="("||c==="["||c==="{"){push(delimiters,c,{"(":")","[":"]","{":"}"}[c]);previous=c;i++;continue}
   if(c===")"||c==="]"||c==="}"){
    const top=delimiters.pop();if(!top||top.closing!==c)return bad("MISMATCHED_DELIMITER","A closing delimiter does not match its opening delimiter.");
    previous=c;i++;continue;
   }
   if(/[A-Za-z_]/.test(c)){
    const start=i++;while(i<s.length&&/[A-Za-z0-9_]/.test(s[i]))i++;
    const word=s.slice(start,i);
    if(word==="if"&&(startsExpression.has(previous)||delimiters.length>0&&previous!=="then"&&previous!=="do")){
     // Luau if-expressions do not use an 'end'. Do not guess where an
     // expression ends: keep string/delimiter checks, mark keyword review.
     uncertain("IF_EXPRESSION",line,"An if-expression or nested expression needs real parser review; delimiter checks still ran.");
    }
    if(blockCheck){
     if(word==="function"||word==="do"||word==="if")push(blocks,word,"end");
     else if(word==="repeat")push(blocks,word,"until");
     else if(word==="end"||word==="until"){
      const top=blocks.pop();
      if(!top||top.closing!==word){
       // A user may intentionally show a partial code excerpt, but a
       // complete generated Studio replacement must not use this source.
       return bad("MISMATCHED_BLOCK","A closing "+word+" has no matching open statement.");
      }
     }
    }
    previous=word;continue;
   }
   if(c==="."&&s[i+1]==="."){previous="..";i+=2;continue}
   previous=c;i++;
  }
  if(delimiters.length){const x=delimiters.at(-1);return bad("UNCLOSED_DELIMITER","An opening delimiter never closes.",x.line)}
  if(blockCheck&&blocks.length){const x=blocks.at(-1);return bad("UNCLOSED_BLOCK","A "+x.opening+" statement is missing its closing "+x.closing+".",x.line)}
  return uncertainCode?result("review",uncertainCode,uncertainLine,uncertainMessage):result("checked");
 }catch{return result("review","NESTING_LIMIT",line,"The script exceeds the bounded structural nesting review.")}
}
// Fences are parsed without loading/rendering HTML. Preserve exact generated
// code text. Markdown repairs close presentation only when a model stops
// mid-fence; never invent source or a missing language keyword.
function scanFences(answer){
 const lines=answer.split("\n"),blocks=[];let open=null;
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(open){
   const close=line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
   if(close&&close[1][0]===open.marker[0]&&close[1].length>=open.marker.length){blocks.push({...open,closed:true,source:open.lines.join("\n")});open=null}else open.lines.push(line);
   continue;
  }
  const start=line.match(/^ {0,3}(`{3,}|~{3,})\s*([A-Za-z0-9_+-]{0,32})(?:\s+[^\r\n]*)?$/);
  if(start)open={marker:start[1],language:start[2],line:i+1,lines:[]};
 }
 if(open)blocks.push({...open,closed:false,source:open.lines.join("\n")});
 return blocks;
}
export function reviewGeneratedCode(answer){
 if(typeof answer!=="string"||!answer||answer.length>MAX_ANSWER||answer.includes(INCOMPLETE_CODE_NOTICE))return answer;
 const truncation=answer.endsWith(TRUNCATION_NOTICE)?TRUNCATION_NOTICE:answer.endsWith(STREAM_INTERRUPTED_NOTICE)?STREAM_INTERRUPTED_NOTICE:"";
 const truncated=!!truncation;
 let text=truncated?answer.slice(0,-truncation.length).trimEnd():answer;
 const fences=scanFences(text);let issue=null;
 for(const block of fences){
  if(!block.closed){issue={message:"The generated code fence never closed."};break}
  if(/^(?:lua|luau|roblox)$/i.test(block.language)){
   const reviewed=reviewLuauStructure(block.source);
   if(reviewed.status==="incomplete"){issue=reviewed.diagnostic;break}
  }
 }
 if(truncated&&fences.length&&!issue)issue={message:"The model did not finish the response; the complete replacement was not verified."};
 if(!issue)return answer;
 const last=fences.at(-1);
 if(last&&!last.closed)text+="\n"+last.marker;
 return text+(truncated?"\n\n"+truncation:"")+"\n\n"+INCOMPLETE_CODE_NOTICE+" "+issue.message+(issue.line?" (script line "+issue.line+")":"")+" File download and Studio export are disabled for this incomplete response. Request a complete corrected replacement; no code has been compiled or run.";
}
