/* Native linear workflow graphic; fixed local drawing commands. */
(function(root){
"use strict";
const MAX=8,MIME="image/svg+xml",LANG="diamond-workflow";
function intent(value){
 if(typeof value!=="string"||value.length>4000)return false;
 const normalized=value.trim().replace(/\s+/g," ");
 return /^(?:(?:please|can you|could you|would you|i want you to) +)*(?:create|make|build|prepare|generate|draft|design|draw) +(?:(?:me|us|a|an|the|editable|downloadable|simple|native|new) +){0,6}(?:linear flowchart|process diagram|workflow diagram)(?=$|[ ,.!?:-])/i.test(normalized)&&!/\b(?:no|without|not)\s+(?:an?\s+)?(?:svg|file|download)|\b(?:branches?|branching|decision tree|swimlanes?|loop|tutorial|generator|app|script)\b/i.test(normalized);
}
function prompt(request){return request?"EXPLICIT LINEAR WORKFLOW DIAGRAM REQUEST: Provide a complete original linear process of 2–8 sequential steps only; no branching or decisions. Return exactly one fenced block labeled diamond-workflow containing strict JSON with exactly title (max 64 characters) and steps (array of 2–8 plain-text strings, each up to 64 characters). No HTML, SVG, markdown inside strings, URL or code. Do not claim a file was created. The browser can render and export the editable vector graphic only when this data is complete and valid. If a linear workflow cannot accurately represent the subject, explain instead.":""}
function strictJSON(input){
 if(typeof input!=="string"||input.length>16000||new TextEncoder().encode(input).byteLength>32000)throw Error("Invalid slide data");
 let i=0;
 const ws=()=>{while(/[\x20\r\n\t]/.test(input[i]||""))i++};
 function str(){
  ws();if(input[i]!=='"')throw Error("String required");
  const start=i++;while(i<input.length){
   const ch=input[i++];if(ch==='"')return JSON.parse(input.slice(start,i));
   if(ch==='\\'){if(i>=input.length)throw Error("Invalid escape");i++}
  }
  throw Error("Unclosed string");
 }
 function value(depth){
  if(depth>5)throw Error("Slide data nesting");ws();const ch=input[i];
  if(ch==='"')return str();
  if(ch==='{'){
   i++;ws();const d=Object.create(null),keys=new Set();if(input[i]==='}'){i++;return d}
   while(true){const k=str();if(keys.has(k)||keys.size>=4)throw Error("Duplicate or too many keys");keys.add(k);ws();if(input[i++]!==':')throw Error("Colon required");d[k]=value(depth+1);ws();if(input[i]==='}'){i++;return d}if(input[i++]!==',')throw Error("Comma required")}
  }
  if(ch==='['){
   i++;ws();const a=[];if(input[i]===']'){i++;return a}
   while(true){if(a.length>=MAX)throw Error("Too many items");a.push(value(depth+1));ws();if(input[i]===']'){i++;return a}if(input[i++]!==',')throw Error("Comma required")}
  }
  throw Error("Only strings, objects and arrays permitted");
 }
 const d=value(0);ws();if(i!==input.length)throw Error("Trailing data");return d;
}

const bad=/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufffe\uffff\ud800-\udfff]/u;
function clean(s){return typeof s==="string"&&s.trim()===s&&s.length>0&&[...s].length<=64&&!bad.test(s)&&!/[<>]|(?:https?:|data:|javascript:)/i.test(s)}
function validate(obj){
 if(!obj||typeof obj!=="object"||Object.keys(obj).length!==2||!Object.hasOwn(obj,"title")||!Object.hasOwn(obj,"steps")||!clean(obj.title)||!Array.isArray(obj.steps)||obj.steps.length<2||obj.steps.length>MAX||!obj.steps.every(clean))return null;
 return Object.freeze({title:obj.title,steps:Object.freeze([...obj.steps])});
}
function parse(s,request){if(!request)return null;try{return validate(strictJSON(s))}catch{return null}}
const esc=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
function lines(s){let result=[],line="";for(const word of s.split(" ")){if([...word].length>18){if(line)result.push(line);line="";let chars=[...word];while(chars.length>18)result.push(chars.splice(0,18).join(""));line=chars.join("");continue}if(line&&[...line+" "+word].length>18){result.push(line);line=""}line+=(line?" ":"")+word}if(line)result.push(line);return result}
function svg(value){
 const d=validate(value);if(!d)throw Error("Complete workflow required");
 const title=lines(d.title),height=115+title.length*26+d.steps.length*132;
 let out='<svg xmlns="http://www.w3.org/2000/svg" width="560" height="'+height+'" viewBox="0 0 560 '+height+'" role="img"><title>'+esc(d.title)+'</title><desc>'+esc(d.steps.map((s,i)=>(i+1)+". "+s).join("; "))+'</desc><rect width="560" height="'+height+'" rx="26" fill="#eff5f8"/>';
 const text=(x,y,s,size,color,weight=400)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="'+size+'" font-weight="'+weight+'" fill="'+color+'">'+esc(s)+'</text>';
 title.forEach((s,i)=>out+=text(280,48+i*26,s,24,"#16364b",700));
 const start=44+title.length*26;
 d.steps.forEach((s,i)=>{const y=start+i*132;out+='<rect x="30" y="'+y+'" width="500" height="112" rx="16" fill="#ffffff" stroke="#7895a7" stroke-width="1.5"/><circle cx="63" cy="'+(y+56)+'" r="18" fill="#236783"/>'+text(63,y+62,String(i+1),17,"#ffffff",700);const t=lines(s);t.forEach((l,j)=>out+=text(296,y+56-(t.length-1)*10+j*20+6,l,18,"#16364b",600));if(i<d.steps.length-1)out+='<path d="M280 '+(y+112)+' v 16 m -5 -5 l 5 5 5 -5" fill="none" stroke="#236783" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';});
 return out+"</svg>";
}
root.DiamondVector=Object.freeze({intent,prompt,parse,svg,MIME,LANG});
})(globalThis);
