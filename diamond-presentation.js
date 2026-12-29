/* DIAMOND native text-only slide contract. No URL, executable content, or model calls. */
(function(root){
"use strict";
const MAX=12,LANG="diamond-slides",MIME="application/vnd.openxmlformats-officedocument.presentationml.presentation";
function intent(value){
 if(typeof value!=="string"||value.length>4000)return null;
 const s=value.trim().replace(/\s+/g," ");
 if(!s||/^(?:do not|don['’]t|never|how (?:do|can|should|to)|what|why|when|where|explain|describe|show me how)\b/i.test(s))return null;
 const lead="(?:(?:hey (?:diamond|royes)[,:! ]+|please +|(?:can|could|would|will) you +|i (?:need|want|would like) you to +)*)(?:create|make|build|prepare|generate|draft|design|write|produce|give me)";
 const modifiers="(?:(?:me|us|a|an|the|my|our|new|editable|native|downloadable|professional|short|simple|brief|detailed|[0-9]{1,3}[- ]slide|[0-9]{1,3}) +){0,7}";
 const noun="(?:powerpoint(?: +(?:presentation|deck|slides))?|pptx(?: +(?:file|deck|presentation))?|slide deck|presentation|slides)";
 const match=new RegExp("^"+lead+" +"+modifiers+noun+"(?=$|[ ,.!?:-])","i").exec(s)||new RegExp("^(?:please +)?i (?:need|want|would like) +"+modifiers+noun+"(?=$|[ ,.!?:-])","i").exec(s);
 if(!match)return null;
 const tail=s.slice(match[0].length);
 if(/^\s*(?:tips|skills|tutorial|instructions|advice|help|examples? of|templates? to|guidelines|app|website|generator|exporter|parser|api|code|script)\b/i.test(tail)||/\b(?:no|without|not(?: an?)?)\s+(?:a\s+)?(?:pptx|powerpoint|download(?:able)?(?: file)?|file)\b|\b(?:outline only|just (?:an? )?(?:outline|text))\b/i.test(tail))return null;
 const m=s.match(/\b([0-9]{1,3})\s*(?:-\s*slide\b|slides\b)/i),count=m?Number(m[1]):null;
 return Object.freeze({count,unsupported:count!==null&&(count<1||count>MAX)});
}
function prompt(request){
 if(!request)return "";
 if(request.unsupported)return "The member explicitly requested a slide presentation outside the local export range. Explain that one editable PowerPoint can contain 1–12 slides in this workflow; offer to split into smaller decks or ask for a smaller count. Do not claim that a file was created.";
 return "EXPLICIT PRESENTATION REQUEST: Provide original, accurate slide content for DiamondChat's local editable PowerPoint export. Return exactly one complete fenced block labeled diamond-slides containing strict JSON with exactly the keys title and slides. The slides array contains "+(request.count?"exactly "+request.count:"3–5, at most 12")+" slide objects in order (cover included if useful), each with exactly title (max 72 characters) and bullets (1–5 strings, max 110 characters each). Deck title max 100 characters. Keep points concise, plain text, no markup, no attachments, no URL, no code, no other fenced blocks. Example structure only: "+JSON.stringify({title:"Project plan",slides:[{title:"Purpose",bullets:["Explain the outcome","Set the next step"]}]})+". Do not say a file already exists, was saved, sent or opened. The browser can make a real PPTX only if the block is complete and valid; the member must choose Download.";
}
// A small JSON subset for this fixed schema. Reject duplicates and all
// primitive types except strings. Limit depth/length before allocating.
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
const clean=(v,n)=>typeof v==="string"&&v.trim()===v&&v.length>0&&[...v].length<=n&&!bad.test(v);
const parts=(v,keys)=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function validate(d,request){
 if(!request||request.unsupported||!parts(d,["title","slides"])||!clean(d.title,100)||!Array.isArray(d.slides)||d.slides.length<1||d.slides.length>MAX||(request.count!==null&&d.slides.length!==request.count))return null;
 if(!d.slides.every(s=>parts(s,["title","bullets"])&&clean(s.title,72)&&Array.isArray(s.bullets)&&s.bullets.length>=1&&s.bullets.length<=5&&s.bullets.every(b=>clean(b,110))))return null;
 return Object.freeze({title:d.title,slides:Object.freeze(d.slides.map(s=>Object.freeze({title:s.title,bullets:Object.freeze([...s.bullets])})))});
}
function parse(input,request){try{return validate(strictJSON(input),request)}catch{return null}}
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',REL="http://schemas.openxmlformats.org/package/2006/relationships",OFF="http://schemas.openxmlformats.org/officeDocument/2006/relationships",A="http://schemas.openxmlformats.org/drawingml/2006/main",P="http://schemas.openxmlformats.org/presentationml/2006/main";
const esc=v=>String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const NS='xmlns:a="'+A+'" xmlns:r="'+OFF+'" xmlns:p="'+P+'"';
const GROUP='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const MAP='<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>';
function rels(items){return '<Relationships xmlns="'+REL+'">'+items.map(([id,kind,target])=>'<Relationship Id="rId'+id+'" Type="'+(kind==="core-properties"?REL+"/metadata":OFF)+"/"+kind+'" Target="'+target+'"/>').join("")+"</Relationships>"}
function shape(i,label,text,x,y,cx,cy,size,bold=false,color="172638"){
 return '<p:sp><p:nvSpPr><p:cNvPr id="'+i+'" name="'+label+'"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr marL="0" indent="0"/><a:r><a:rPr lang="en-US" sz="'+size+'" b="'+(bold?1:0)+'"><a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t xml:space="preserve">'+esc(text)+'</a:t></a:r><a:endParaRPr lang="en-US" sz="'+size+'"/></a:p></p:txBody></p:sp>';
}
function theme(){
 const colors=[["dk1","172638"],["lt1","FFFFFF"],["dk2","243C53"],["lt2","F3F6F8"],["accent1","216F86"],["accent2","577CA1"],["accent3","8EABBC"],["accent4","547D59"],["accent5","9B784D"],["accent6","785D91"],["hlink","216F86"],["folHlink","785D91"]];
 const clr=colors.map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join("");
 const fonts=["majorFont","minorFont"].map(k=>'<a:'+k+'><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:'+k+'>').join("");
 const fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>',line='<a:ln w="9525">'+fill+'<a:prstDash val="solid"/></a:ln>';
 return '<a:theme xmlns:a="'+A+'" name="DIAMOND"><a:themeElements><a:clrScheme name="DIAMOND">'+clr+'</a:clrScheme><a:fontScheme name="Arial">'+fonts+'</a:fontScheme><a:fmtScheme name="DIAMOND"><a:fillStyleLst>'+fill.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+line.repeat(3)+'</a:lnStyleLst><a:effectStyleLst>'+'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+fill.repeat(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
}
function entries(value){
 const deck=validate(value,{count:null,unsupported:false});if(!deck)throw Error("Complete bounded slides required");
 const n=deck.slides.length,main="application/vnd.openxmlformats-officedocument.presentationml.",overrides=[["ppt/presentation.xml",main+"presentation.main+xml"],["ppt/slideMasters/slideMaster1.xml",main+"slideMaster+xml"],["ppt/slideLayouts/slideLayout1.xml",main+"slideLayout+xml"],["ppt/theme/theme1.xml","application/vnd.openxmlformats-officedocument.theme+xml"],["docProps/core.xml","application/vnd.openxmlformats-package.core-properties+xml"]];
 const parts=[["_rels/.rels",rels([[1,"officeDocument","ppt/presentation.xml"],[2,"core-properties","docProps/core.xml"]])]];
 parts.push(["docProps/core.xml",'<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>'+esc(deck.title)+'</dc:title></cp:coreProperties>']);
 const ids=deck.slides.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join("");
 parts.push(["ppt/presentation.xml",'<p:presentation '+NS+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+ids+'</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>']);
 parts.push(["ppt/_rels/presentation.xml.rels",rels([[1,"slideMaster","slideMasters/slideMaster1.xml"],...deck.slides.map((_,i)=>[i+2,"slide","slides/slide"+(i+1)+".xml"])])]);
 parts.push(["ppt/slideMasters/slideMaster1.xml",'<p:sldMaster '+NS+'><p:cSld><p:spTree>'+GROUP+'</p:spTree></p:cSld>'+MAP+'<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>']);
 parts.push(["ppt/slideMasters/_rels/slideMaster1.xml.rels",rels([[1,"slideLayout","../slideLayouts/slideLayout1.xml"],[2,"theme","../theme/theme1.xml"]])]);
 parts.push(["ppt/slideLayouts/slideLayout1.xml",'<p:sldLayout '+NS+' type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>'+GROUP+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>']);
 parts.push(["ppt/slideLayouts/_rels/slideLayout1.xml.rels",rels([[1,"slideMaster","../slideMasters/slideMaster1.xml"]])],["ppt/theme/theme1.xml",theme()]);
 deck.slides.forEach((s,index)=>{
  const i=index+1;let shapes=shape(2,"Title",s.title,646000,460000,10900000,1080000,[...s.title].length>45?2400:3200,true);
  s.bullets.forEach((b,j)=>{shapes+=shape(3+j,"Point "+(j+1),String(j+1).padStart(2,"0")+"  "+b,790000,1650000+j*880000,10600000,800000,[...b].length>80?1700:2200)});
  shapes+=shape(8,"Footer",String(i).padStart(2,"0")+" / "+String(n).padStart(2,"0"),10200000,6350000,1200000,300000,1000,false,"557289");
  const path="ppt/slides/slide"+i+".xml";
  parts.push([path,'<p:sld '+NS+'><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="F3F6F8"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>'+GROUP+shapes+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>']);
  parts.push(["ppt/slides/_rels/slide"+i+".xml.rels",rels([[1,"slideLayout","../slideLayouts/slideLayout1.xml"]])]);overrides.push([path,main+"slide+xml"]);
 });
 parts.push(["[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+overrides.map(([p,m])=>'<Override PartName="/'+p+'" ContentType="'+m+'"/>').join("")+"</Types>"]);
 return parts.map(([p,x])=>[p,XML+x]);
}
root.DiamondPresentation=Object.freeze({intent,prompt,parse,entries,LANG,MIME});
})(globalThis);
