// Deterministic, read-only exact arithmetic capability. No eval, arbitrary
// code, model, network, filesystem, account data, or conversation lookup.
// Only a wholly recognized current-turn expression can take this route.
const MAX_INPUT=180,MAX_TOKENS=64,MAX_DIGITS=32,MAX_BITS=384,MAX_EXPONENT=24,MAX_DEPTH=12;
const abs=x=>x<0n?-x:x;
const gcd=(a,b)=>{a=abs(a);b=abs(b);while(b){const c=a%b;a=b;b=c}return a||1n};
class MathDomainError extends Error{}
function bounded(x){if(abs(x).toString(2).length>MAX_BITS)throw new RangeError("calculation limit");return x}
function rational(n,d=1n){if(d===0n)throw new MathDomainError("Division by zero is undefined.");if(d<0n){n=-n;d=-d}const g=gcd(n,d);return {n:bounded(n/g),d:bounded(d/g)}}
function add(a,b){return rational(a.n*b.d+b.n*a.d,a.d*b.d)}
function sub(a,b){return rational(a.n*b.d-b.n*a.d,a.d*b.d)}
function mul(a,b){return rational(a.n*b.n,a.d*b.d)}
function div(a,b){return rational(a.n*b.d,a.d*b.n)}
const neg=a=>({n:-a.n,d:a.d});
function pow(a,b){if(b.d!==1n||abs(b.n)>BigInt(MAX_EXPONENT))throw new RangeError("unsupported exponent");if(a.n===0n&&b.n===0n)throw new MathDomainError("0 raised to 0 is indeterminate without an agreed convention.");let out=rational(1n),base=b.n<0n?rational(a.d,a.n):a,n=abs(b.n);while(n){if(n&1n)out=mul(out,base);n>>=1n;if(n)base=mul(base,base)}return out}
const NUMBER=String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d*)?|\.\d+)`;
function decimal(value){
 const raw=String(value).replace(/,/g,""),match=raw.match(/^([+-]?)(\d*)(?:\.(\d*))?$/);
 if(!match||(!match[2]&&!match[3])||(match[2]+(match[3]||"")).length>MAX_DIGITS)throw new RangeError("unsupported digits");
 const frac=match[3]||"",n=BigInt((match[2]||"0")+frac)*(match[1]==="-"?-1n:1n);
 return rational(n,10n**BigInt(frac.length));
}
function exactText(value){
 if(value.d===1n)return String(value.n);
 // Finite decimals are emitted exactly; repeating results retain the exact
 // rational and a clearly marked rounded decimal, not a floating-point guess.
 let remaining=value.d,two=0,five=0;
 while(remaining%2n===0n){remaining/=2n;two++}
 while(remaining%5n===0n){remaining/=5n;five++}
 const places=Math.max(two,five);
 const decimalAt=(n,d,p,round)=>{
  const negative=n<0n,scale=10n**BigInt(p),x=abs(n)*scale;
  let q=x/d;if(round&&((x%d)*2n>=d))q++;
  const digits=String(q).padStart(p+1,"0"),formatted=p?digits.slice(0,-p)+"."+digits.slice(-p).replace(/0+$/,""):digits;
  return (negative&&q!==0n?"-":"")+formatted.replace(/\.$/,"");
 };
 if(remaining===1n&&places<=32)return decimalAt(value.n,value.d,places,false);
 return String(value.n)+"/"+String(value.d)+" (≈ "+decimalAt(value.n,value.d,10,true)+")";
}
function tokens(text){
 const cleaned=text.replace(/[×·]/g,"*").replace(/÷/g,"/").replace(/−/g,"-")
  // ASCII x/X is multiplication only between numeric/parenthesized operands.
  // No variable names, hex literals, identifiers or arbitrary words.
  .replace(/(?<=[0-9.)])\s*[xX]\s*(?=[+\-.(0-9])/g,"*")
  .replace(/\bmultiplied by\b|\btimes\b/gi,"*").replace(/\bdivided by\b|\bover\b/gi,"/")
  .replace(/\bplus\b/gi,"+").replace(/\bminus\b/gi,"-").replace(/\bto the power of\b/gi,"^");
 const lex=new RegExp(`(?:${NUMBER}|[+\\-*/^()])`,"y"),out=[];
 let i=0;while(i<cleaned.length){if(/\s/.test(cleaned[i])){i++;continue}lex.lastIndex=i;const m=lex.exec(cleaned);if(!m||out.length>=MAX_TOKENS)throw new SyntaxError("unsupported expression");out.push(m[0]);i=lex.lastIndex}
 return out;
}
function evaluate(input){
 const t=tokens(input);let i=0;
 function limit(depth){if(depth>MAX_DEPTH)throw new RangeError("expression nesting")}
 function atom(depth){limit(depth);const x=t[i++];if(x==="("){const a=expr(depth+1);if(t[i++]!==")")throw new SyntaxError("missing closing parenthesis");return a}if(!x||!/^[\d.]/.test(x))throw new SyntaxError("expected a number");return decimal(x)}
 function power(depth){limit(depth);let a=atom(depth);if(t[i]==="^"){i++;a=pow(a,unary(depth+1))}return a}
 function unary(depth){limit(depth);if(t[i]==="+"){i++;return unary(depth+1)}if(t[i]==="-"){i++;return neg(unary(depth+1))}return power(depth)}
 function product(depth){let a=unary(depth);while(t[i]==="*"||t[i]==="/"){const op=t[i++],b=unary(depth);a=op==="*"?mul(a,b):div(a,b)}return a}
 function expr(depth){let a=product(depth);while(t[i]==="+"||t[i]==="-"){const op=t[i++],b=product(depth);a=op==="+"?add(a,b):sub(a,b)}return a}
 const value=expr(0);if(i!==t.length||t.length<3)throw new SyntaxError("incomplete expression");return value;
}

// Exact defined unit factors (base metre, gram, second, byte); ambiguous
// units, currency exchange, contextual game units and cross-dimension requests
// are deliberately not interpreted as verified conversions.
const UNITS=new Map();
function unit(dim,label,factor,aliases){const v={dim,label,factor:decimal(factor)};for(const alias of aliases.split("|"))UNITS.set(alias,v)}
unit("length","m","1","m|meter|meters|metre|metres");
unit("length","mm","0.001","mm|millimeter|millimeters|millimetre|millimetres");
unit("length","cm","0.01","cm|centimeter|centimeters|centimetre|centimetres");
unit("length","km","1000","km|kilometer|kilometers|kilometre|kilometres");
unit("length","in","0.0254","in|inch|inches");
unit("length","ft","0.3048","ft|foot|feet");
unit("length","yd","0.9144","yd|yard|yards");
unit("length","mi","1609.344","mi|mile|miles");
unit("mass","g","1","g|gram|grams");
unit("mass","kg","1000","kg|kilogram|kilograms");
unit("mass","mg","0.001","mg|milligram|milligrams");
unit("mass","lb","453.59237","lb|lbs|pound|pounds");
unit("time","s","1","s|sec|second|seconds");
unit("time","min","60","min|minute|minutes");
unit("time","h","3600","h|hr|hour|hours");
unit("time","day","86400","day|days");
unit("storage","B","1","byte|bytes");
unit("storage","kB","1000","kilobyte|kilobytes");
unit("storage","MB","1000000","megabyte|megabytes");
unit("storage","GB","1000000000","gigabyte|gigabytes");
unit("storage","KiB","1024","kibibyte|kibibytes|kib");
unit("storage","MiB","1048576","mebibyte|mebibytes|mib");
unit("storage","GiB","1073741824","gibibyte|gibibytes|gib");
const TEMPS=new Map([["c", "C"],["°c","C"],["celsius","C"],["f","F"],["°f","F"],["fahrenheit","F"],["k","K"],["kelvin","K"]]);
function unitOf(raw){const u=raw.trim(),abbreviations=new Map([["B",UNITS.get("byte")],["kB",UNITS.get("kilobyte")],["MB",UNITS.get("megabyte")],["GB",UNITS.get("gigabyte")]]);return abbreviations.get(u)||UNITS.get(u.toLowerCase())}
function temperature(a,from,to){
 let c=from==="F"?mul(sub(a,decimal("32")),rational(5n,9n)):from==="K"?sub(a,decimal("273.15")):a;
 if(add(c,decimal("273.15")).n<0n)throw new MathDomainError("That temperature is below absolute zero.");
 return to==="F"?add(mul(c,rational(9n,5n)),decimal("32")):to==="K"?add(c,decimal("273.15")):c;
}
function outcome(value,{unit="",kind="arithmetic"}={}){const answer=exactText(value)+(unit?(unit==="%"?"":" ")+unit:"");return {answer,kind}}
const signed=String.raw`[+-]?${NUMBER}`;
function pattern(source){return new RegExp(source,"i")}
const percent=pattern(`^(${signed})\\s*(?:%|percent)\\s+of\\s+(${signed})$`);
const relation=pattern(`^what percent(?:age)? is\\s+(${signed})\\s+of\\s+(${signed})$`);
const inverseRelation=pattern(`^what percent(?:age)? of\\s+(${signed})\\s+is\\s+(${signed})$`);
const percentChange=pattern(`^(increase|decrease)\\s+(${signed})\\s+by\\s+(${signed})\\s*(?:%|percent)$`);
const conversion=pattern(`^(?:convert\\s+|how many\\s+([a-z°]+)\\s+(?:are|is)\\s+in\\s+|)(${signed})\\s*([a-z°]+)(?:\\s+(?:to|in|into)\\s+([a-z°]+))?$`);
function calculateStandalone(message,capture){
 const finish=(value,options)=>{capture?.(value,options);return outcome(value,options)};
 if(typeof message!=="string")return null;
 let q=message.trim();if(!q||q.length>MAX_INPUT||/[\r\n`{};]/.test(q))return null;
 // A single terminal equals is a conventional calculator request; equations
 // and assignments remain outside this exact arithmetic route.
 const terminalEquals=q.endsWith("=");if(terminalEquals)q=q.slice(0,-1).trim();if(q.includes("="))return null;
 // Only a narrow set of harmless formatting requests can be stripped.
 const trailing=/(?:[?.!]\s+|,\s*)(?:give|show|provide|return) (?:me )?only (?:the )?(?:answer|result)[.!?]?$/i;
 const only=trailing.test(q)||/\bjust the answer[.!?]?$/i.test(q);
 q=q.replace(trailing,"").replace(/(?:[,.!?]\s+|\s+)just the answer[.!?]?$/i,"").trim().replace(/[?!]+$/,"").replace(/\.$/,"");
 // Permit one terminal politeness marker and one exactness marker; the
 // entire remaining expression must still match the bounded grammar below.
 // Never strip arbitrary explanations, rounding instructions or extra tasks.
 q=q.replace(/(?:,\s*|\s+)please$/i,"").trim();
 q=q.replace(/(?:,\s*|\s+)exactly$/i,"").trim();
 const requested=/^(?:(?:please\s+)?(?:calculate|compute|solve|evaluate|what(?:'s| is| exactly is)|how much is)|(?:can|could|would) you\s+(?:please\s+)?(?:calculate|compute|solve|evaluate))\s+/i;
 const explicit=requested.test(q);q=q.replace(requested,"").trim();
 if(explicit)q=q.replace(/^exactly\s+/i,"").trim();
 try{
  let m;
  if((m=q.match(percent)))return finish(mul(div(decimal(m[1]),decimal("100")),decimal(m[2])),{only,kind:"percent"});
  if((m=q.match(relation)))return finish(mul(div(decimal(m[1]),decimal(m[2])),decimal("100")),{only,unit:"%",kind:"percent"});
  if((m=q.match(inverseRelation)))return finish(mul(div(decimal(m[2]),decimal(m[1])),decimal("100")),{only,unit:"%",kind:"percent"});
  if((m=q.match(percentChange))){const amount=decimal(m[2]),fraction=div(decimal(m[3]),decimal("100"));return finish(mul(amount,m[1].toLowerCase()==="increase"?add(decimal("1"),fraction):sub(decimal("1"),fraction)),{only,kind:"percent"});}
  if((m=q.match(conversion))&&(m[1]||m[4])&&(!m[1]||!m[4])){
   const from=m[3],to=m[1]||m[4],a=decimal(m[2]),tf=TEMPS.get(from.toLowerCase()),tt=TEMPS.get(to.toLowerCase());
   if(tf&&tt)return finish(temperature(a,tf,tt),{only,unit:tt==="K"?"K":"°"+tt,kind:"unit"});
   const f=unitOf(from),t=unitOf(to);if(f&&t&&f.dim===t.dim)return finish(div(mul(a,f.factor),t.factor),{only,unit:t.label,kind:"unit"});
   return null;
  }
  // Bare dates, identifiers, ranges, fractions, code, amounts without an
  // operation and any non-whitelisted word are not calculator requests.
  if(/\b0[xX][0-9a-fA-F]+\b/.test(q))return null; // hex/address, not multiplication
  const asciiMultiply=/(?<=[0-9.)])\s*[xX]\s*(?=[+\-.(0-9])/.test(q);
  const spacedOperation=/\s[-/]\s/.test(q);
  if(!explicit&&!terminalEquals&&!asciiMultiply&&!spacedOperation&&!/[+*×÷^·]|\btimes\b|\bmultiplied by\b|\bdivided by\b|\bplus\b|\bminus\b/i.test(q))return null;
  if(/^\d{1,4}\s*[-/]\s*\d{1,2}\s*[-/]\s*\d{1,4}$/.test(q)||/\*\*|\/\/|--/.test(q))return null;
  return finish(evaluate(q),{only,kind:"arithmetic"});
 }catch(e){if(e instanceof MathDomainError)return {answer:e.message,kind:"domain-error"};return null}
}

// Local chained arithmetic only. No remembered value or assistant-provided
// number is trusted: re-evaluate each user operation from the last contiguous
// arithmetic anchor, checking the visible assistant answer at every step.
// Unsupported, stale or ambiguous references abstain rather than guessing.
export function verifiedCalculation(message){return calculateStandalone(message)}
const reference="(?:that|it|the result)";
const followupPatterns=[
 [pattern(`^add\\s+(${signed})\\s+to\\s+${reference}$`),add],
 [pattern(`^subtract\\s+(${signed})\\s+from\\s+${reference}$`),sub],
 [pattern(`^multiply\\s+${reference}\\s+by\\s+(${signed})$`),mul],
 [pattern(`^divide\\s+${reference}\\s+by\\s+(${signed})$`),div],
 [pattern(`^(?:what is|what's)\\s+${reference}\\s+plus\\s+(${signed})$`),add],
 [pattern(`^(?:what is|what's)\\s+${reference}\\s+minus\\s+(${signed})$`),sub],
 [pattern(`^(?:what is|what's)\\s+${reference}\\s+times\\s+(${signed})$`),mul],
 [pattern(`^(?:what is|what's)\\s+${reference}\\s+divided by\\s+(${signed})$`),div],
];
function followupOperation(message){
 if(typeof message!=="string"||message.length>MAX_INPUT||/[\r\n`{};]/.test(message))return null;
 const q=message.trim().replace(/^(?:please|then|now)\s+/i,"").replace(/[?!]+$/,"").replace(/\.$/,"").trim();
 for(const [re,operation] of followupPatterns){
  const m=q.match(re);if(m)return {operation,operand:decimal(m[1])};
 }
 return null;
}
export function verifiedCalculationFollowup(message,history){
 if(!Array.isArray(history)||history.length===0||history.length>24)return null;
 try{
  const current=followupOperation(message);if(!current)return null;
  let end=history.length-1;
  // Some adapters echo the current user message. Never skip other turns,
  // scrub invalid roles, or use ranked history (which can omit interruptions).
  if(history[end]?.role==="user"&&typeof history[end].content==="string"&&history[end].content.trim()===message.trim())end--;
  const encountered=[];let value=null;
  for(let pairs=0;pairs<4&&end>=1;pairs++,end-=2){
   const assistant=history[end],user=history[end-1];
   if(assistant?.role!=="assistant"||user?.role!=="user"||typeof assistant.content!=="string"||typeof user.content!=="string"||assistant.content.length>512||user.content.length>MAX_INPUT)return null;
   const shown=assistant.content.trim();
   const direct=calculateStandalone(user.content,(v,opt)=>{if(opt?.kind==="arithmetic")value=v});
   if(direct?.kind==="arithmetic"&&value!==null){
    if(shown!==direct.answer)return null;
    break;
   }
   if(direct!==null)return null; // percent/unit/domain errors are outside this chain
   const step=followupOperation(user.content);if(!step)return null;
   encountered.push({step,shown});
  }
  if(value===null)return null;
  for(const {step,shown} of encountered.reverse()){
   value=step.operation(value,step.operand);
   if(exactText(value)!==shown)return null;
  }
  try{return outcome(current.operation(value,current.operand),{kind:"arithmetic-follow-up"})}
  catch(error){if(error instanceof MathDomainError)return {answer:error.message,kind:"domain-error"};return null}
 }catch{return null}
}
