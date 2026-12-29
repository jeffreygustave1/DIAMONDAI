/* Canonical Diamond reply renderer. Model text is untrusted; no HTML injection, execution, or network requests. */
(function(root){
"use strict";
const VERSION=5,MAX=64000,styled=new WeakSet();
function source(value){return typeof value==="string"?value.slice(0,MAX).replace(/\r\n?/g,"\n"):""}
function safeLink(value){
 if(typeof value!=="string"||value.length>1800||/[\u0000-\u0020\u007f\\]/.test(value))return null;
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||
 !/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(u.hostname)||
 /(?:^|\.)xn--|\.(?:local|localhost|internal|test|invalid|onion|example|home|lan)$/i.test(u.hostname))return null;return u.href}catch{return null}
}
function inline(value,depth=0){
 if(depth>4)return [{type:"text",text:value}];
 const tokens=[];let buffer="";
 const flush=()=>{if(buffer){tokens.push({type:"text",text:buffer});buffer=""}};
 const boundary=i=>i===0||/[\s([{:>“"']/u.test(value[i-1]);
 const endToken=(marker,from)=>{let at=value.indexOf(marker,from);while(at>=0&&at>0&&value[at-1]==="\\")at=value.indexOf(marker,at+marker.length);return at};
 for(let i=0;i<value.length;){
  const c=value[i];
  if(c==="\\"&&i+1<value.length&&/[\\*_\x60\[\]()#!]/.test(value[i+1])){buffer+=value[i+1];i+=2;continue}
  if(c==="\x60"){const end=endToken("\x60",i+1);if(end>i+1){flush();tokens.push({type:"code",text:value.slice(i+1,end)});i=end+1;continue}}
  const marker=value.startsWith("**",i)?"**":value.startsWith("__",i)?"__":null;
  if(marker&&boundary(i)&&value[i+2]&&!/\s/.test(value[i+2])){
   const end=endToken(marker,i+2);
   if(end>i+2&&!/\s/.test(value[end-1])){flush();tokens.push({type:"strong",children:inline(value.slice(i+2,end),depth+1)});i=end+2;continue}
  }
  if(c==="*"&&!value.startsWith("**",i)&&boundary(i)&&value[i+1]&&!/\s/.test(value[i+1])){
   const end=endToken("*",i+1);
   if(end>i+1&&!/\s/.test(value[end-1])&&(end+1===value.length||/[\s.,!?;:)]/.test(value[end+1]))){flush();tokens.push({type:"em",children:inline(value.slice(i+1,end),depth+1)});i=end+1;continue}
  }
  if(c==="!"&&value[i+1]==="["){const image=value.slice(i,i+2100).match(/^!\[([^\]\n]{0,200})\]\(([^()\s]{1,1800})\)/);if(image){buffer+=image[0];i+=image[0].length;continue}}
  if(c==="["&&(i===0||value[i-1]!=="!")){
   const match=value.slice(i,i+2100).match(/^\[([^\]\n]{1,200})\]\(([^()\s]{1,1800})\)/);
   if(match){const href=safeLink(match[2]);if(href){flush();tokens.push({type:"link",href,children:inline(match[1],depth+1)});i+=match[0].length;continue}buffer+=match[0];i+=match[0].length;continue}
  }
  if(value.startsWith("https://",i)&&boundary(i)){
   const match=value.slice(i,i+1800).match(/^https:\/\/[^\s<>"'\x60\[\]]+/);
   if(match){const raw=match[0].replace(/[.,!?;)]+$/,""),href=safeLink(raw);if(href){flush();tokens.push({type:"link",href,children:[{type:"text",text:raw}]});i+=raw.length;continue}}
  }
  buffer+=c;i++;
 }
 flush();return tokens;
}
function blocks(value){
 const lines=source(value).split("\n"),result=[];let i=0;
 const fence=line=>line.match(/^\s*\x60\x60\x60(?:\s*([A-Za-z0-9_+-]{1,32}))?\s*$/);
 const heading=line=>line.match(/^\s*(#{1,6})\s+(.+)$/);
 const list=line=>line.match(/^\s*(?:(\d{1,4})\.\s+|[-+*]\s+)(.+)$/);
 const special=line=>!line.trim()||fence(line)||heading(line)||list(line);
 while(i<lines.length){const line=lines[i];if(!line.trim()){i++;continue}
  const start=fence(line);if(start){const code=[];i++;while(i<lines.length&&!/^\s*\x60\x60\x60\s*$/.test(lines[i]))code.push(lines[i++]);const closed=i<lines.length;if(closed)i++;result.push({type:"codeBlock",closed,language:start[1]||"",text:code.join("\n")});continue}
  const h=heading(line);if(h){result.push({type:"heading",level:Math.max(3,Math.min(6,h[1].length+2)),children:inline(h[2])});i++;continue}
  const first=list(line);if(first){const ordered=!!first[1],items=[],start=ordered?Math.max(1,Number(first[1])):1;while(i<lines.length){const item=list(lines[i]);if(!item||!!item[1]!==ordered)break;items.push(inline(item[2]));i++}result.push({type:"list",ordered,start,items});continue}
  const paragraph=[inline(line)];i++;while(i<lines.length&&!special(lines[i]))paragraph.push(inline(lines[i++]));result.push({type:"paragraph",lines:paragraph});
 }
 return result;
}
function inlineText(tokens){return tokens.map(token=>token.children?inlineText(token.children):token.text||"").join("")}
function plainBlocks(parsed){return parsed.map(block=>{
 if(block.type==="codeBlock")return block.text;
 if(block.type==="heading")return inlineText(block.children);
 if(block.type==="list")return block.items.map((item,i)=>(block.ordered?String(block.start+i)+". ":"• ")+inlineText(item)).join("\n");
 return block.lines.map(inlineText).join("\n");
 }).join("\n\n")}
function plainText(value){return plainBlocks(blocks(value))}
function style(doc,scope){
 if(styled.has(scope))return;styled.add(scope);
 const node=doc.createElement("style");node.textContent=`
 .diamond-rendered-message{overflow-wrap:anywhere;line-height:1.55}
 .diamond-rendered-message p{margin:.3em 0 .65em;white-space:pre-wrap}
 .diamond-rendered-message> :first-child{margin-top:0}
 .diamond-rendered-message> :last-child{margin-bottom:0}
 .diamond-rendered-message h3,.diamond-rendered-message h4,.diamond-rendered-message h5,.diamond-rendered-message h6{font-size:1.05em;font-weight:700;margin:.85em 0 .38em;color:inherit}
 .diamond-rendered-message ul,.diamond-rendered-message ol{margin:.35em 0 .65em;padding-inline-start:1.55em;list-style-position:outside}
 .diamond-rendered-message li{margin:.2em 0;white-space:pre-wrap}
 .diamond-rendered-message strong{font-weight:700}
 .diamond-rendered-message code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.92em;white-space:pre-wrap;overflow-wrap:anywhere;background:rgba(170,150,110,.12);border-radius:4px;padding:.08em .24em}
 .diamond-rendered-message pre{margin:.55em 0;padding:10px 12px;border:1px solid rgba(170,150,110,.25);border-radius:10px;overflow:auto;scrollbar-width:none;background:rgba(170,150,110,.08);white-space:pre}
 .diamond-studio-draft{font:13px/1.5 system-ui;margin:6px 0 14px;white-space:normal}
 .diamond-roblox{display:flex;gap:8px;flex-wrap:wrap;max-width:440px}
 .diamond-roblox select{flex:1 1 120px;min-width:0;font:inherit;color:inherit;background:transparent;border:1px solid #b79050;border-radius:8px;padding:8px}
 .diamond-roblox option{color:#222;background:white}
 .diamond-roblox button{flex:1 1 155px}
 .diamond-roblox small{flex-basis:100%}
 .diamond-studio-draft summary{cursor:pointer;color:var(--gold,#d8b77e)}
 .diamond-studio-draft form{display:grid;gap:10px;padding:10px 0;max-width:440px;grid-template-columns:minmax(0,1fr)}
 .diamond-studio-draft :is(input,button){box-sizing:border-box;width:100%;display:block;min-height:40px;padding:8px;border-radius:8px;border:1px solid #b79050;background:transparent;color:inherit;font:inherit}
 .diamond-studio-draft button{cursor:pointer;background:#aa824522}
 .diamond-code-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:4px 0 10px}
 .diamond-code-actions button{border:1px solid rgba(170,150,110,.45);border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:.84em;padding:7px 10px;cursor:pointer}
 .diamond-code-actions button:focus-visible{outline:2px solid var(--diamond-control-focus,#b79050);outline-offset:2px}
 .diamond-code-actions span{font-size:.84em;flex-basis:100%}
 .diamond-slide-preview{display:grid;gap:8px;min-width:0;margin:.5em 0}
 .diamond-slide-preview h3,.diamond-slide-preview h4{margin:0;font-weight:700;line-height:1.3}
 .diamond-slide-preview .diamond-slide{min-width:0;border:1px solid rgba(170,150,110,.22);border-radius:9px;padding:10px;background:rgba(170,150,110,.045)}
 .diamond-slide-preview ol{margin:.4em 0 .15em}
 .diamond-slide-preview .diamond-code-actions{margin:0}
 .diamond-rendered-message pre::-webkit-scrollbar{display:none}
 .diamond-rendered-message pre code{display:block;padding:0;background:none;white-space:pre;overflow-wrap:normal}
 .diamond-rendered-message a{color:var(--gold,#d8b77e);text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}
 .diamond-rendered-message a:focus-visible{outline:2px solid var(--diamond-control-focus,#b79050);outline-offset:2px}
 `;
 (scope===doc?doc.head:scope).appendChild(node);
}
function appendInline(parent,tokens,doc){
 for(const token of tokens){
  if(token.type==="text"){parent.appendChild(doc.createTextNode(token.text));continue}
  const el=doc.createElement(token.type==="link"?"a":token.type==="strong"?"strong":token.type==="em"?"em":"code");
  if(token.type==="link"){el.href=token.href;el.target="_blank";el.rel="noopener noreferrer";el.referrerPolicy="no-referrer";el.title=token.href}
  if(token.children)appendInline(el,token.children,doc);else el.textContent=token.text||"";
  parent.appendChild(el);
 }
}
/* A downloadable artifact is literal response text, never a command or a model-supplied URL. */
const ARTIFACTS=Object.freeze({csv:["DiamondData.csv","text/csv"],json:["DiamondData.json","application/json"],md:["DiamondDocument.md","text/plain"],markdown:["DiamondDocument.md","text/plain"],text:["DiamondDocument.txt","text/plain"],txt:["DiamondDocument.txt","text/plain"],plaintext:["DiamondDocument.txt","text/plain"],python:["DiamondScript.py","text/plain"],py:["DiamondScript.py","text/plain"],javascript:["DiamondScript.js","text/plain"],js:["DiamondScript.js","text/plain"],typescript:["DiamondScript.ts","text/plain"],ts:["DiamondScript.ts","text/plain"],sql:["DiamondQuery.sql","text/plain"],java:["DiamondSource.java","text/plain"],cpp:["DiamondSource.cpp","text/plain"],rust:["DiamondSource.rs","text/plain"],go:["DiamondSource.go","text/plain"]});
function safeArtifactText(text){
 return typeof text==="string"&&text.trim().length>0&&text.length<=MAX&&new Blob([text]).size<=131072&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ufffe\uffff\ud800-\udfff]/u.test(text);
}
function safeCsv(text){
 // Strict CSV parser: quoted fields, doubled quotes, rectangular rows, bounded cells.
 let field="",state=0,columns=0,width=0,rows=0;
 const cell=()=>{
  const clean=field.trim().normalize("NFKC");
  if(/[\p{Cf}\t\r\n]/u.test(field)||/^[=+@-]/.test(clean)&&!/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(clean))return false;
  field="";state=0;return ++columns<=256;
 };
 const row=()=>{if(!cell())return false;if(!width)width=columns;if(width!==columns)return false;columns=0;return ++rows<=2000};
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(state===2){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else state=3}else field+=c;continue}
  if(c===","){if(!cell())return false;continue}
  if(c==="\n"){if(!row())return false;continue}
  if(state===3)return false;
  if(c==='"'){if(state!==0)return false;state=2;continue}
  field+=c;state=1;
 }
 if(state===2)return false;
 if(!text.endsWith("\n")||columns||state){if(!row())return false}
 return rows>0&&width>0;
}
function safeArtifact(block){
 const lang=block.language.toLowerCase(),spec=Object.hasOwn(ARTIFACTS,lang)?ARTIFACTS[lang]:null;
 if(!spec||!safeArtifactText(block.text))return null;
 if(lang==="csv"&&!safeCsv(block.text))return null;
 if(lang==="json"){try{JSON.parse(block.text)}catch{return null}}
 return spec;
}
function literalDownload(doc,text,spec,status,label){
 const button=doc.createElement("button");
 button.type="button";button.textContent=label;
 button.addEventListener("click",()=>{
  const urls=doc.defaultView.URL;let url;
  try{
   url=urls.createObjectURL(new Blob([text],{type:spec[1]+";charset=utf-8"}));
   const link=doc.createElement("a");link.href=url;link.download=spec[0];link.click();
   status.textContent="File downloaded. Review generated content before using it.";
  }catch{status.textContent="Could not download the file. Copy the content instead."}
  finally{if(url)doc.defaultView.setTimeout?.(()=>urls.revokeObjectURL(url),30000)}
 });
 return button;
}

// Native Office Open XML package with fixed part names and no macros, fields,
// executable objects, external relationships, HTML, or network requests.
// Text always passes through XML escaping. ZIP uses stored entries and CRC32.
const WORD_MIME="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const WORD_NS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const REL_NS="http://schemas.openxmlformats.org/package/2006/relationships";
const OFFICE_REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const XML_HEAD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const xmlEscape=value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const wordRun=(value,flags={})=>{
 const spec=(flags.bold?"<w:b/>":"")+(flags.italic?"<w:i/>":"")+(flags.code?'<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>':"");
 const pieces=String(value).split(/([\t\n])/).map(t=>t==="\t"?"<w:tab/>":t==="\n"?"<w:br/>":'<w:t xml:space="preserve">'+xmlEscape(t)+'</w:t>').join("");
 return "<w:r>"+(spec?"<w:rPr>"+spec+"</w:rPr>":"")+pieces+"</w:r>";
};
function wordInline(tokens,flags={}){
 return tokens.map(t=>{
  if(t.type==="strong")return wordInline(t.children||[],{...flags,bold:true});
  if(t.type==="em")return wordInline(t.children||[],{...flags,italic:true});
  if(t.type==="code")return wordRun(t.text||"",{...flags,code:true});
  if(t.type==="link"){
   const label=inlineText(t.children||[]);
   // Keep source URL visible as plain text, never an external relationship.
   return wordInline(t.children||[],flags)+(label!==t.href?wordRun(" ("+t.href+")",flags):"");
  }
  return wordRun(t.text||"",flags);
 }).join("");
}
function wordParagraph(body,style="",numberId=0){
 const properties=(style?'<w:pStyle w:val="'+style+'"/>':"")+(numberId?'<w:numPr><w:ilvl w:val="0"/><w:numId w:val="'+numberId+'"/></w:numPr>':"");
 return "<w:p>"+(properties?"<w:pPr>"+properties+"</w:pPr>":"")+body+"</w:p>";
}
function wordInput(value){
 return safeArtifactText(value)&&value.split(/\r\n|\r|\n/).length<=2000&&
 !value.includes("**DIAMOND code review: incomplete draft.**")&&
 !value.includes("*This response reached the output limit and may be incomplete. Ask to continue if needed.*");
}
function wordDocxBytes(value){
 if(!wordInput(value))throw Error("Complete bounded text is required for Word export.");
 const parsed=blocks(value);
 if(!parsed.length||parsed.some(b=>b.type==="codeBlock"&&!b.closed))throw Error("Complete text is required for Word export.");
 const paragraphs=[],numbers=[];let length=0;
 const add=paragraph=>{length+=paragraph.length;if(length>2200000||paragraphs.length>=2000)throw Error("Word document is too large.");paragraphs.push(paragraph)};
 for(const b of parsed){
  if(b.type==="heading")add(wordParagraph(wordInline(b.children),"Heading"+(b.level-2)));
  else if(b.type==="list"){
   const id=numbers.length+1;const ordered=b.ordered;
   numbers.push('<w:num w:numId="'+id+'"><w:abstractNumId w:val="'+(ordered?1:0)+'"/>'+(ordered?'<w:lvlOverride w:ilvl="0"><w:startOverride w:val="'+b.start+'"/></w:lvlOverride>':"")+"</w:num>");
   for(const item of b.items)add(wordParagraph(wordInline(item),"ListParagraph",id));
  }else if(b.type==="codeBlock"){
   for(const line of b.text.split("\n"))add(wordParagraph(wordRun(line,{code:true}),"Code"));
  }else{
   add(wordParagraph(b.lines.map(line=>wordInline(line)).join("<w:r><w:br/></w:r>")));
  }
 }
 const doc=XML_HEAD+'<w:document xmlns:w="'+WORD_NS+'"><w:body>'+paragraphs.join("")+
 '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
 const style=(id,name,extra)=>'<w:style w:type="paragraph" w:styleId="'+id+'"><w:name w:val="'+name+'"/><w:basedOn w:val="Normal"/>'+extra+'</w:style>';
 const styles=XML_HEAD+'<w:styles xmlns:w="'+WORD_NS+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'+
 '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'+
 [36,30,26,24].map((size,i)=>style("Heading"+(i+1),"heading "+(i+1),'<w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="'+i+'"/></w:pPr><w:rPr><w:b/><w:sz w:val="'+size+'"/></w:rPr>')).join("")+
 style("ListParagraph","List Paragraph",'<w:pPr><w:spacing w:after="80"/></w:pPr>')+
 style("Code","Code",'<w:pPr><w:spacing w:after="0"/><w:ind w:left="180"/></w:pPr><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/><w:sz w:val="20"/></w:rPr>')+"</w:styles>";
 const abstract=(id,ordered)=>'<w:abstractNum w:abstractNumId="'+id+'"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="'+(ordered?"decimal":"bullet")+'"/><w:lvlText w:val="'+(ordered?"%1.":"•")+'"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="720"/></w:tabs><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>';
 const numbering=XML_HEAD+'<w:numbering xmlns:w="'+WORD_NS+'">'+abstract(0,false)+abstract(1,true)+numbers.join("")+"</w:numbering>";
 const contentTypes=XML_HEAD+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>';
 const relationships=XML_HEAD+'<Relationships xmlns="'+REL_NS+'"><Relationship Id="rId1" Type="'+OFFICE_REL+'officeDocument" Target="word/document.xml"/></Relationships>';
 const documentRels=XML_HEAD+'<Relationships xmlns="'+REL_NS+'"><Relationship Id="rId1" Type="'+OFFICE_REL+'styles" Target="styles.xml"/><Relationship Id="rId2" Type="'+OFFICE_REL+'numbering" Target="numbering.xml"/></Relationships>';
 return officeZip([["[Content_Types].xml",contentTypes],["_rels/.rels",relationships],["word/document.xml",doc],["word/styles.xml",styles],["word/numbering.xml",numbering],["word/_rels/document.xml.rels",documentRels]]);
}
function officeZip(entries){
 const encoder=new TextEncoder(),crcTable=new Uint32Array(256);
 for(let i=0;i<256;i++){let x=i;for(let j=0;j<8;j++)x=x&1?0xedb88320^(x>>>1):x>>>1;crcTable[i]=x>>>0}
 const crc=bytes=>{let x=0xffffffff;for(const v of bytes)x=crcTable[(x^v)&255]^(x>>>8);return (x^0xffffffff)>>>0};
 const header=(size,signature)=>{const bytes=new Uint8Array(size),view=new DataView(bytes.buffer);view.setUint32(0,signature,true);return {bytes,view}};
 const local=[],central=[];let offset=0,centralSize=0;
 for(const [name,content] of entries){
  const file=encoder.encode(name),bytes=encoder.encode(content),checksum=crc(bytes);
  const a=header(30,0x04034b50),b=header(46,0x02014b50),l=a.view,c=b.view;
  l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint16(12,0x0021,true);l.setUint32(14,checksum,true);l.setUint32(18,bytes.length,true);l.setUint32(22,bytes.length,true);l.setUint16(26,file.length,true);
  c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,0x0021,true);c.setUint32(16,checksum,true);c.setUint32(20,bytes.length,true);c.setUint32(24,bytes.length,true);c.setUint16(28,file.length,true);c.setUint32(42,offset,true);
  local.push(a.bytes,file,bytes);central.push(b.bytes,file);
  offset+=a.bytes.length+file.length+bytes.length;centralSize+=b.bytes.length+file.length;
 }
 const z=header(22,0x06054b50);z.view.setUint16(8,entries.length,true);z.view.setUint16(10,entries.length,true);z.view.setUint32(12,centralSize,true);z.view.setUint32(16,offset,true);
 if(offset+centralSize+22>4*1024*1024)throw Error("Office document is too large.");
 const result=new Uint8Array(offset+centralSize+22);let at=0;
 for(const bytes of [...local,...central,z.bytes]){result.set(bytes,at);at+=bytes.length}
 return result;
}
function wordDownload(doc,value,status,label,filename){
 const button=doc.createElement("button");button.type="button";button.textContent=label;
 button.addEventListener("click",event=>{
  if(event.isTrusted!==true||doc.defaultView?.navigator?.userActivation?.isActive===false)return;
  const urls=doc.defaultView.URL;let url,link;
  try{
   url=urls.createObjectURL(new Blob([wordDocxBytes(value)],{type:WORD_MIME}));
   link=doc.createElement("a");link.href=url;link.download=filename;doc.body?.appendChild(link);link.click();
   status.textContent="Word document prepared. Your browser handles the download. Review generated content.";
  }catch{status.textContent="Could not prepare a complete Word document. Copy or download Markdown instead."}
  finally{link?.remove?.();if(url)doc.defaultView.setTimeout?.(()=>urls.revokeObjectURL(url),30000)}
 });
 return button;
}

// Genuine SpreadsheetML workbook for a complete, validated rectangular CSV.
// This reuses the same strict CSV eligibility; no inferred table, formula,
// external relationships, sheet links, macros, auto-run, or network requests.
const XLSX_MIME="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const SHEET_NS="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const DOC_REL_NS="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
function excelRows(value){
 if(!safeArtifactText(value))return null;
 const csv=value.replace(/\r\n?/g,"\n");
 if(!safeCsv(csv))return null;
 const rows=[];let row=[],field="",state=0,count=0;
 const cell=()=>{
  // Excel's _xNNNN_ syntax has special meaning in SpreadsheetML. Refuse
  // that ambiguous literal rather than silently change a user's exact data.
  if(field.length>32767||/_x[0-9a-f]{4}_/i.test(field)||++count>16000)return false;
  const clean=field.normalize("NFKC").trim();
  if(/^[=+@-]/.test(clean)&&!/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(clean))return false;
  row.push(field);field="";state=0;return true;
 };
 const finish=()=>{if(!cell())return false;rows.push(row);row=[];return true};
 for(let i=0;i<csv.length;i++){
  const c=csv[i];
  if(state===2){if(c==='"'){if(csv[i+1]==='"'){field+='"';i++}else state=3}else field+=c;continue}
  if(c===","){if(!cell())return null;continue}
  if(c==="\n"){if(!finish())return null;continue}
  if(state===3)return null;
  if(c==='"'){if(state!==0)return null;state=2;continue}
  field+=c;state=1;
 }
 if(state===2)return null;
 if(!csv.endsWith("\n")||row.length||state){if(!finish())return null}
 return rows.length&&rows.every(r=>r.length===rows[0].length)?rows:null;
}
function excelNumeric(value){
 // Preserve spelling as inline text unless the lexeme is a canonical,
 // finite decimal/integer reliably within Excel's 15-significant-digit
 // precision. Leading zeros, trailing decimal zeros, signs such as +,
 // scientific notation, dates, whitespace and long numbers remain strings.
 if(value.length>30||value==="-0"||!/^[-]?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/.test(value))return false;
 const digits=value.replace(/[-.]/g,"").replace(/^0+/,"");
 return digits.length<=15&&Number.isFinite(Number(value));
}
function excelColumn(index){
 let out="",n=index+1;
 while(n>0){n--;out=String.fromCharCode(65+n%26)+out;n=Math.floor(n/26)}
 return out;
}
function excelXlsxBytes(value){
 const rows=excelRows(value);if(!rows)throw Error("Complete, safe, rectangular CSV is required for Excel export.");
 const sheetRows=[];let length=0;
 for(const [ri,row] of rows.entries()){
  const r=ri+1,parts=[];
  for(const [ci,cell] of row.entries()){
   const address=excelColumn(ci)+r;
   // Untrusted values are either exact canonical numeric lexemes or escaped
   // inline strings. Never emit a formula, shared string directive or link.
   parts.push(excelNumeric(cell)?'<c r="'+address+'" t="n"><v>'+cell+'</v></c>':'<c r="'+address+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(cell)+'</t></is></c>');
  }
  const xml='<row r="'+r+'">'+parts.join("")+"</row>";length+=xml.length;
  if(length>2200000)throw Error("Excel workbook is too large.");
  sheetRows.push(xml);
 }
 const last=excelColumn(rows[0].length-1)+rows.length;
 const sheet=XML_HEAD+'<worksheet xmlns="'+SHEET_NS+'"><dimension ref="A1:'+last+'"/><sheetData>'+sheetRows.join("")+"</sheetData></worksheet>";
 const book=XML_HEAD+'<workbook xmlns="'+SHEET_NS+'" xmlns:r="'+DOC_REL_NS+'"><sheets><sheet name="DIAMOND Data" sheetId="1" r:id="rId1"/></sheets></workbook>';
 const types=XML_HEAD+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>';
 const rels=XML_HEAD+'<Relationships xmlns="'+REL_NS+'"><Relationship Id="rId1" Type="'+OFFICE_REL+'officeDocument" Target="xl/workbook.xml"/></Relationships>';
 const bookRels=XML_HEAD+'<Relationships xmlns="'+REL_NS+'"><Relationship Id="rId1" Type="'+OFFICE_REL+'worksheet" Target="worksheets/sheet1.xml"/></Relationships>';
 return officeZip([["[Content_Types].xml",types],["_rels/.rels",rels],["xl/workbook.xml",book],["xl/_rels/workbook.xml.rels",bookRels],["xl/worksheets/sheet1.xml",sheet]]);
}
function excelDownload(doc,value,status){
 const button=doc.createElement("button");button.type="button";button.textContent="Excel workbook (.xlsx)";
 button.addEventListener("click",event=>{
  if(event.isTrusted!==true||doc.defaultView?.navigator?.userActivation?.isActive===false)return;
  const urls=doc.defaultView.URL;let url,link;
  try{
   url=urls.createObjectURL(new Blob([excelXlsxBytes(value)],{type:XLSX_MIME}));
   link=doc.createElement("a");link.href=url;link.download="DiamondData.xlsx";doc.body?.appendChild(link);link.click();
   status.textContent="Excel workbook prepared. Your browser handles the download. Review generated data.";
  }catch{status.textContent="Could not prepare an exact Excel workbook. Use the CSV or review text instead."}
  finally{link?.remove?.();if(url)doc.defaultView.setTimeout?.(()=>urls.revokeObjectURL(url),30000)}
 });
 return button;
}

// Native PDF 1.4 writer: fixed page/object structure, no JavaScript, actions,
// annotations, forms, links or attachments. Standard PDF fonts retain
// selectable WinAnsi text. Other Unicode is laid out with local browser fonts
// and rendered to page images (explicitly labeled not selectable).
const PDF_MIME="application/pdf",PDF_W=612,PDF_H=792,PDF_MARGIN=54,PDF_BOTTOM=730,PDF_MAX_PAGES=24;
const PDF_CP1252=Object.freeze({0x20ac:0x80,0x201a:0x82,0x0192:0x83,0x201e:0x84,0x2026:0x85,0x2020:0x86,0x2021:0x87,0x02c6:0x88,0x2030:0x89,0x0160:0x8a,0x2039:0x8b,0x0152:0x8c,0x017d:0x8e,0x2018:0x91,0x2019:0x92,0x201c:0x93,0x201d:0x94,0x2022:0x95,0x2013:0x96,0x2014:0x97,0x02dc:0x98,0x2122:0x99,0x0161:0x9a,0x203a:0x9b,0x0153:0x9c,0x017e:0x9e,0x0178:0x9f});
function pdfWinAnsi(value){
 let hex="";
 for(const char of value){
  const code=char.codePointAt(0),n=code>=0x20&&code<=0x7e||code>=0xa0&&code<=0xff?code:PDF_CP1252[code];
  if(n===undefined)return null;hex+=n.toString(16).padStart(2,"0");
 }
 return hex;
}
function pdfInlineText(tokens){
 return tokens.map(t=>t.type==="link"?(inlineText(t.children||[])+(inlineText(t.children||[])!==t.href?" ("+t.href+")":"")):t.children?pdfInlineText(t.children):t.text||"").join("");
}
function pdfFont(style,size){return style==="code"?size+'px "Courier New", monospace':(style==="bold"?"bold ":"")+size+'px Arial, sans-serif'}
function pdfWrap(value,ctx,width,segmenter){
 const text=value.replace(/\t/g,"    "),result=[];let line="";
 const fit=s=>ctx.measureText(s).width<=width;
 const flush=()=>{result.push(line);line=""};
 for(const token of text.match(/\S+|\s+/gu)||[]){
  if(fit(line+token)){line+=token;continue}
  if(line)flush();
  if(fit(token)){line=token;continue}
  const parts=segmenter?Array.from(segmenter.segment(token),x=>x.segment):Array.from(token);
  for(const grapheme of parts){if(line&&!fit(line+grapheme))flush();line+=grapheme}
 }
 if(line||!result.length)flush();
 return result;
}
function pdfPlan(doc,value){
 if(!wordInput(value))throw Error("Complete bounded text is required for PDF export.");
 const parsed=blocks(value);
 if(!parsed.length||parsed.some(b=>b.type==="codeBlock"&&!b.closed))throw Error("Complete text is required for PDF export.");
 const ctx=doc.createElement("canvas").getContext("2d");if(!ctx)throw Error("PDF layout is unavailable.");
 let segmenter=null;try{if(typeof Intl.Segmenter==="function")segmenter=new Intl.Segmenter(undefined,{granularity:"grapheme"})}catch{}
 const pages=[];let page,y;
 function newPage(){if(pages.length>=PDF_MAX_PAGES)throw Error("PDF page limit reached.");page=[];pages.push(page);y=80}
 const gap=n=>{y+=n};
 const styles={body:{font:"body",size:11.5,step:17},code:{font:"code",size:10.5,step:15},h1:{font:"bold",size:20,step:27},h2:{font:"bold",size:17,step:23},h3:{font:"bold",size:15,step:21},h4:{font:"bold",size:13,step:19}};
 function add(text,style="body",indent=0,keep=false){
  const spec=styles[style];ctx.font=pdfFont(spec.font,spec.size);
  // Conservative 12pt right reserve accounts for standard PDF Helvetica
  // metrics versus system browser font substitution.
  const width=PDF_W-PDF_MARGIN*2-indent-12,lines=pdfWrap(text,ctx,width,segmenter);
  if(keep&&page.length&&y+(lines.length+1)*spec.step>PDF_BOTTOM)newPage();
  for(const line of lines){
   if(y+spec.step>PDF_BOTTOM)newPage();
   page.push({text:line,x:PDF_MARGIN+indent,y:y+spec.size,font:spec.font,size:spec.size,width});
   y+=spec.step;
  }
 }
 newPage();
 for(const b of parsed){
  if(b.type==="heading"){gap(7);add(pdfInlineText(b.children),"h"+(b.level-2),0,true);gap(5)}
  else if(b.type==="list"){for(const [i,item] of b.items.entries())add((b.ordered?String(b.start+i)+". ":"• ")+pdfInlineText(item),"body",10);gap(7)}
  else if(b.type==="codeBlock"){for(const line of b.text.split("\n"))add(line,"code",10);gap(9)}
  else{for(const line of b.lines)add(pdfInlineText(line));gap(7)}
 }
 if(!pages.some(p=>p.length))throw Error("No printable text.");
 return pages;
}
function pdfImagePages(doc,pages){
 const result=[];let total=0;
 for(const [i,lines] of pages.entries()){
  const canvas=doc.createElement("canvas");canvas.width=PDF_W*2;canvas.height=PDF_H*2;
  const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("PDF image rendering unavailable.");
  ctx.scale(2,2);ctx.fillStyle="#ffffff";ctx.fillRect(0,0,PDF_W,PDF_H);ctx.textBaseline="alphabetic";
  ctx.fillStyle="#5d513d";ctx.font="bold 10px Arial, sans-serif";ctx.fillText("DIAMOND AI",PDF_MARGIN,40);
  ctx.strokeStyle="#d9d4cc";ctx.lineWidth=.75;ctx.beginPath();ctx.moveTo(PDF_MARGIN,51);ctx.lineTo(PDF_W-PDF_MARGIN,51);ctx.stroke();
  ctx.fillStyle="#171717";
  for(const l of lines){ctx.font=pdfFont(l.font,l.size);ctx.fillText(l.text,l.x,l.y,l.width)}
  ctx.font="10px Arial, sans-serif";ctx.fillStyle="#696969";ctx.fillText("Page "+(i+1)+" of "+pages.length,PDF_MARGIN,760);
  const encoded=canvas.toDataURL("image/jpeg",.94);if(!encoded.startsWith("data:image/jpeg;base64,"))throw Error("PDF image encoding unavailable.");
  const bytes=Uint8Array.from(atob(encoded.slice(23)),c=>c.charCodeAt(0));total+=bytes.length;
  if(bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217||total>16*1024*1024)throw Error("PDF image exceeds size limit.");
  result.push(bytes);canvas.width=canvas.height=1;
 }
 return result;
}
function pdfFile(doc,value){
 const pages=pdfPlan(doc,value),imageBased=pages.some(p=>p.some(l=>pdfWinAnsi(l.text)===null));
 const encoder=new TextEncoder(),chunks=[],offsets=[0];let at=0;
 function append(v){const bytes=typeof v==="string"?encoder.encode(v):v;chunks.push(bytes);at+=bytes.length}
 function obj(id,parts){if(id!==offsets.length)throw Error("Invalid PDF object sequence.");offsets.push(at);append(id+" 0 obj\n");for(const v of parts)append(v);append("\nendobj\n")}
 function stream(id,dict,content){const bytes=typeof content==="string"?encoder.encode(content):content;obj(id,["<< "+dict+" /Length "+bytes.length+" >>\nstream\n",bytes,"\nendstream"])}
 const first=imageBased?3:6,stride=imageBased?3:2,ids=pages.map((_,i)=>first+i*stride);
 append("%PDF-1.4\n");append(new Uint8Array([37,0xe2,0xe3,0xcf,0xd3,10]));
 obj(1,["<< /Type /Catalog /Pages 2 0 R >>"]);
 obj(2,["<< /Type /Pages /Count "+pages.length+" /Kids ["+ids.map(i=>i+" 0 R").join(" ")+"] >>"]);
 const num=n=>Number(n).toFixed(2);
 if(!imageBased){
  for(const [i,font] of ["Helvetica","Helvetica-Bold","Courier"].entries())obj(3+i,["<< /Type /Font /Subtype /Type1 /BaseFont /"+font+" /Encoding /WinAnsiEncoding >>"]);
  const text=(value,x,y,font,size,color)=>"BT /"+font+" "+num(size)+" Tf "+color+" rg 1 0 0 1 "+num(x)+" "+num(PDF_H-y)+" Tm <"+pdfWinAnsi(value)+"> Tj ET\n";
  for(const [i,lines] of pages.entries()){
   const id=ids[i];
   obj(id,["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents "+(id+1)+" 0 R >>"]);
   let content=text("DIAMOND AI",PDF_MARGIN,40,"F2",10,"0.365 0.318 0.239")+"0.85 0.83 0.80 RG 0.75 w 54 741 m 558 741 l S\n";
   for(const l of lines)content+=text(l.text,l.x,l.y,l.font==="code"?"F3":l.font==="bold"?"F2":"F1",l.size,"0.09 0.09 0.09");
   content+=text("Page "+(i+1)+" of "+pages.length,PDF_MARGIN,760,"F1",10,"0.41 0.41 0.41");
   stream(id+1,"",content);
  }
 }else{
  const images=pdfImagePages(doc,pages);
  for(const [i,image] of images.entries()){
   const id=ids[i];obj(id,["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 "+(id+2)+" 0 R >> >> /Contents "+(id+1)+" 0 R >>"]);
   stream(id+1,"","q 612 0 0 792 0 0 cm /Im0 Do Q\n");
   stream(id+2,"/Type /XObject /Subtype /Image /Width 1224 /Height 1584 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode",image);
  }
 }
 const xref=at;append("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
 for(const offset of offsets.slice(1))append(String(offset).padStart(10,"0")+" 00000 n \n");
 append("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
 if(at>17*1024*1024)throw Error("PDF exceeds file limit.");
 const bytes=new Uint8Array(at);let off=0;for(const chunk of chunks){bytes.set(chunk,off);off+=chunk.length}
 return {bytes,imageBased,pages:pages.length};
}
function pdfDownload(doc,value,status,label,filename){
 const button=doc.createElement("button");button.type="button";button.textContent=label;
 button.addEventListener("click",event=>{
  if(event.isTrusted!==true||doc.defaultView?.navigator?.userActivation?.isActive===false)return;
  const urls=doc.defaultView.URL;let url,link;
  try{
   const result=pdfFile(doc,value);url=urls.createObjectURL(new Blob([result.bytes],{type:PDF_MIME}));
   link=doc.createElement("a");link.href=url;link.download=filename;doc.body?.appendChild(link);link.click();
   status.textContent=result.imageBased?"Image-based PDF prepared using device fonts; text is not selectable. Use Word for editable text.":"PDF with selectable text prepared. Your browser handles the download.";
  }catch{status.textContent="Could not prepare a complete PDF within the page or file limit. Download Word or Markdown instead."}
  finally{link?.remove?.();if(url)doc.defaultView.setTimeout?.(()=>urls.revokeObjectURL(url),30000)}
 });
 return button;
}
function codeActions(doc,block,incomplete=false){
 const box=doc.createElement("div"),copy=doc.createElement("button"),status=doc.createElement("span");
 box.className="diamond-code-actions";
 box.setAttribute("role","group");
 box.setAttribute("aria-label","Code block actions");
 status.setAttribute("role","status");
 copy.type="button";
 copy.textContent=incomplete?"Copy draft":"Copy code";
 copy.addEventListener("click",async()=>{
  try{
   const clipboard=doc.defaultView?.navigator?.clipboard;
   if(!clipboard?.writeText)throw new Error("Clipboard unavailable");
   await clipboard.writeText(block.text);
   status.textContent=incomplete?"Incomplete draft copied for review; do not run it.":"Code copied.";
  }catch{status.textContent="Could not copy automatically. Select the code to copy manually."}
 });
 box.appendChild(copy);
 if(!incomplete&&/^(lua|luau|roblox)$/i.test(block.language)){
  const download=doc.createElement("button");
  download.type="button";
  download.textContent="Download .luau";
  download.addEventListener("click",()=>{
   const urls=doc.defaultView.URL;
   let url;
   try{
    url=urls.createObjectURL(new Blob([block.text],{type:"text/plain;charset=utf-8"}));
    const link=doc.createElement("a");
    link.href=url;
    link.download="DiamondScript.luau";
    link.click();
    status.textContent="Luau source downloaded. Review before running in Roblox Studio.";
   }catch{status.textContent="Could not download the file. Copy the code instead."}
   finally{if(url)doc.defaultView.setTimeout?.(()=>urls.revokeObjectURL(url),30000)}
  });
  box.appendChild(download);
  if(doc.defaultView?.diamondPremiumWorkspace?.active===true&&doc.defaultView?.location?.origin==="https://diamondchat.pages.dev"){
   const studio=doc.createElement("button");studio.type="button";studio.textContent="Send to Studio";
   studio.addEventListener("click",async()=>{try{const bridge=await import("./diamond-roblox-studio.js");await bridge.sendToStudio(block.text)}catch(e){status.textContent=e.message||"Studio connection unavailable."}});
   box.appendChild(studio);
  }
 }
 if(!incomplete){
  const spec=safeArtifact(block);
  if(spec){
   box.appendChild(literalDownload(doc,block.text,spec,status,"Download "+spec[0].slice(spec[0].lastIndexOf("."))));
   if(/^(md|markdown|text|txt|plaintext)$/i.test(block.language)&&wordInput(block.text)&&!blocks(block.text).some(b=>b.type==="codeBlock"&&!b.closed)){box.appendChild(wordDownload(doc,block.text,status,"Word document (.docx)","DiamondDocument.docx"));box.appendChild(pdfDownload(doc,block.text,status,"PDF document (.pdf)","DiamondDocument.pdf"));}
   if(/^csv$/i.test(block.language)&&excelRows(block.text))box.appendChild(excelDownload(doc,block.text,status));
  }
  else if(/^(csv|json)$/i.test(block.language)&&safeArtifactText(block.text)){
   box.appendChild(literalDownload(doc,block.text,["DiamondData-review.txt","text/plain"],status,"Download as .txt"));
   status.textContent="Structured export unavailable: invalid data or unsafe spreadsheet cells. Review the text.";
  }
 }
 box.appendChild(status);
 return box;
}
function robloxDownload(doc,text){
 const box=doc.createElement("div"),kind=doc.createElement("select"),button=doc.createElement("button");
 box.className="diamond-studio-draft diamond-roblox";
 kind.setAttribute("aria-label","Roblox script type");
 const types=["Script","LocalScript","ModuleScript"];
 for(const name of types){
  const option=doc.createElement("option");
  option.value=name;option.textContent=name;kind.appendChild(option);
 }
 button.type="button";button.textContent="Download .rbxmx";
 const help=doc.createElement("small");
 help.textContent="Roblox Studio · Review before enabling or requiring the script.";
 button.addEventListener("click",()=>{
  const type=kind.value;
  if(!types.includes(type))return;
  const source=text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const disabled=type==="ModuleScript"?"":'<bool name="Disabled">true</bool>';
  const xml='<roblox version="4"><Item class="'+type+'" referent="RBX1"><Properties>'+
   '<string name="Name">Diamond'+type+'</string>'+disabled+
   '<ProtectedString name="Source">'+source+'</ProtectedString></Properties></Item></roblox>';
  const link=doc.createElement("a"),url=URL.createObjectURL(new Blob([xml],{type:"application/octet-stream"}));
  link.href=url;link.download="Diamond"+type+".rbxmx";
  link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 });
 box.append(kind,button,help);
 return box;
}
function draftControl(doc,block){
 const details=doc.createElement("details");
 details.className="diamond-studio-draft";
 const summary=doc.createElement("summary");
 summary.textContent="Prepare Studio Agent commit";
 details.appendChild(summary);
 const form=doc.createElement("form");
 const field=(labelText,initial)=>{
  const label=doc.createElement("label"),input=doc.createElement("input");
  label.textContent=labelText;
  input.value=initial;input.required=true;input.autocomplete="off";input.spellcheck=false;
  label.appendChild(input);form.appendChild(label);return input;
 };
 const path=field("Project file path",/^(lua|luau)$/i.test(block.language)?"src/Module.luau":"");
 const base=field("Current commit ID or NEW for an empty project","");
 const message=field("Commit message","");
 message.maxLength=200;path.maxLength=240;
 const button=doc.createElement("button"),status=doc.createElement("div");
 button.type="submit";button.textContent="Download draft";
 status.setAttribute("role","status");
 status.textContent="Review the code above. This saves a JSON file locally. No code is run or sent.";
 form.append(button,status);details.appendChild(form);
 form.addEventListener("submit",event=>{
  event.preventDefault();
  const name=path.value.trim(),id=base.value.trim();
  if(!name.split("/").every(p=>/^[A-Za-z0-9_.-]+$/.test(p)&&![".","..",".git","__proto__","constructor","prototype"].includes(p.toLowerCase()))){
   status.textContent="Enter a relative file path without spaces or parent folders.";return;
  }
  if(id!=="NEW"&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)){
   status.textContent="Use the head ID from Studio Agent or NEW for an empty project.";return;
  }
  if(!message.value.trim()){status.textContent="Enter a commit message.";return}
  const draft={baseCommit:id==="NEW"?null:id,message:message.value.trim(),files:[{path:name,action:"write",content:block.text}]};
  const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:"application/json"}));
  const link=doc.createElement("a");link.href=url;link.download="diamond-studio.json";
  link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  status.textContent="Draft prepared. Submit it through Studio Agent to commit.";
 });
 return details;
}
function presentationPptxBytes(deck){
 const contract=root.DiamondPresentation;if(!contract)throw Error("Presentation export unavailable.");
 return officeZip(contract.entries(deck));
}
function presentationPreview(doc,deck){
 const section=doc.createElement("section"),title=doc.createElement("h3"),status=doc.createElement("span"),controls=doc.createElement("div"),button=doc.createElement("button");
 section.className="diamond-slide-preview";section.setAttribute("aria-label","Presentation preview");
 title.textContent=deck.title+" · "+deck.slides.length+" slide"+(deck.slides.length===1?"":"s");section.append(title);
 for(const [i,slide] of deck.slides.entries()){
  const part=doc.createElement("div"),heading=doc.createElement("h4"),list=doc.createElement("ol");
  part.className="diamond-slide";heading.textContent=(i+1)+". "+slide.title;part.append(heading);
  for(const point of slide.bullets){const li=doc.createElement("li");li.textContent=point;list.append(li)}
  part.append(list);section.append(part);
 }
 controls.className="diamond-code-actions";controls.setAttribute("role","group");controls.setAttribute("aria-label","PowerPoint export");status.setAttribute("role","status");
 button.type="button";button.textContent="Download PowerPoint (.pptx)";
 button.addEventListener("click",event=>{
  if(event.isTrusted!==true||doc.defaultView?.navigator?.userActivation?.isActive===false||!section.isConnected)return;
  const urls=doc.defaultView.URL;let url;
  try{
   const data=presentationPptxBytes(deck);url=urls.createObjectURL(new Blob([data],{type:root.DiamondPresentation.MIME}));
   const a=doc.createElement("a");a.href=url;a.download="DiamondSlides.pptx";doc.body?.append(a);a.click();a.remove();
   status.textContent="Editable PowerPoint prepared. Your browser handles the download.";
  }catch{status.textContent="PowerPoint export could not be prepared. Review the slide text and try again."}
  finally{if(url)doc.defaultView.setTimeout?.(()=>urls.revokeObjectURL(url),30000)}
 });
 if(doc.defaultView?.URL?.createObjectURL){controls.append(button,status);section.append(controls)}return section;
}
function vectorPreview(doc,workflow){
 const section=doc.createElement("section"),title=doc.createElement("h3"),img=doc.createElement("img"),status=doc.createElement("span"),controls=doc.createElement("div"),button=doc.createElement("button");
 const svg=root.DiamondVector.svg(workflow);
 section.className="diamond-vector-preview";section.setAttribute("aria-label","Workflow diagram preview");
 title.textContent=workflow.title;
 img.alt=workflow.steps.map((s,i)=>(i+1)+". "+s).join("; ");
 img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
 img.style.cssText="display:block;margin:8px auto;max-width:100%;width:560px;height:auto;";
 section.append(title,img);
 controls.className="diamond-code-actions";controls.setAttribute("role","group");controls.setAttribute("aria-label","Vector export");status.setAttribute("role","status");
 button.type="button";button.textContent="Download diagram (.svg)";
 button.addEventListener("click",event=>{
  if(event.isTrusted!==true||doc.defaultView?.navigator?.userActivation?.isActive===false||!section.isConnected)return;
  const urls=doc.defaultView.URL;let url;
  try{
   url=urls.createObjectURL(new Blob([svg],{type:root.DiamondVector.MIME}));
   const a=doc.createElement("a");a.href=url;a.download="DiamondWorkflow.svg";doc.body?.append(a);a.click();a.remove();
   status.textContent="Editable SVG prepared. Your browser handles the download.";
  }catch{status.textContent="Vector export could not be prepared."}
  finally{if(url)doc.defaultView.setTimeout?.(()=>urls.revokeObjectURL(url),30000)}
 });
 if(doc.defaultView?.URL?.createObjectURL){controls.append(button,status);section.append(controls)}return section;
}
function render(container,value,options={}){
 if(!container||!container.ownerDocument)return "";
 const doc=container.ownerDocument,scope=container.getRootNode?.()||doc,parsed=blocks(value);
 const incomplete=parsed.some(block=>block.type==="codeBlock"&&!block.closed)||typeof value==="string"&&(value.includes("**DIAMOND code review: incomplete draft.**")||value.includes("*This response reached the output limit and may be incomplete. Ask to continue if needed.*"));
 const contract=root.DiamondPresentation,request=contract?.intent(options?.presentationRequest);
 const slideBlocks=parsed.filter(b=>b.type==="codeBlock"&&b.language.toLowerCase()==="diamond-slides");
 const deck=!incomplete&&request&&slideBlocks.length===1&&parsed.filter(b=>b.type==="codeBlock").length===1&&safeArtifactText(value)?contract.parse(slideBlocks[0].text,request):null;
 const vector=root.DiamondVector,vectorRequest=vector?.intent(options?.presentationRequest),vectorBlocks=parsed.filter(b=>b.type==="codeBlock"&&b.language.toLowerCase()==="diamond-workflow");
 const workflow=!incomplete&&vectorRequest&&vectorBlocks.length===1&&parsed.filter(b=>b.type==="codeBlock").length===1&&safeArtifactText(value)?vector.parse(vectorBlocks[0].text,vectorRequest):null;
 style(doc,scope);container.classList.add("diamond-rendered-message");container.replaceChildren();
 for(const block of parsed){let el;
  if(block===vectorBlocks[0]&&workflow){container.append(vectorPreview(doc,workflow));continue}
  if(block===slideBlocks[0]&&deck){container.append(presentationPreview(doc,deck));continue}
  if(block.type==="codeBlock"){el=doc.createElement("pre");const code=doc.createElement("code");if(block.language)code.dataset.language=block.language;code.textContent=block.text;el.appendChild(code)}
  else if(block.type==="heading"){el=doc.createElement("h"+block.level);appendInline(el,block.children,doc)}
  else if(block.type==="list"){el=doc.createElement(block.ordered?"ol":"ul");if(block.ordered)el.start=block.start;for(const item of block.items){const li=doc.createElement("li");appendInline(li,item,doc);el.appendChild(li)}}
  else{el=doc.createElement("p");block.lines.forEach((line,index)=>{if(index)el.appendChild(doc.createElement("br"));appendInline(el,line,doc)})}
  container.appendChild(el);
  if(block.type==="codeBlock" && block.closed && block.text.trim() && value.length<=MAX &&
     doc.defaultView?.URL?.createObjectURL && !block.text.includes("\0") && new Blob([block.text]).size<=131072){
   container.appendChild(codeActions(doc,block,incomplete));
   if(!incomplete&&/^(lua|luau|roblox)$/i.test(block.language)&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\ud800-\udfff]/u.test(block.text)){
    container.appendChild(robloxDownload(doc,block.text));
   }
   if(!incomplete&&!["diamond-slides","diamond-workflow"].includes(block.language.toLowerCase()))container.appendChild(draftControl(doc,block));
  }
 }
 if(vectorRequest&&!workflow&&vectorBlocks.length){const note=doc.createElement("p");note.textContent="Diagram export unavailable: workflow data is incomplete or invalid. Ask for a complete linear workflow.";container.append(note)}
 if(request&&!deck&&slideBlocks.length){
  const note=doc.createElement("p");note.textContent="PowerPoint export unavailable: slide data is incomplete or invalid. Ask for a complete presentation or fewer slides.";container.append(note);
 }
 if(!incomplete&&safeArtifactText(value)&&doc.defaultView?.URL?.createObjectURL){
  const box=doc.createElement("div"),status=doc.createElement("span");
  box.className="diamond-code-actions";box.setAttribute("role","group");box.setAttribute("aria-label","Reply download");
  status.setAttribute("role","status");
  // Whole replies are plain Markdown, never browser-rendered HTML.
  box.appendChild(literalDownload(doc,value,["DiamondReply.md","text/plain"],status,"Download reply (.md)"));
  if(wordInput(value)){box.appendChild(wordDownload(doc,value,status,"Download Word (.docx)","DiamondReply.docx"));box.appendChild(pdfDownload(doc,value,status,"Download PDF (.pdf)","DiamondReply.pdf"));}
  box.appendChild(status);container.appendChild(box);
 }
 return plainBlocks(parsed);
}
root.DiamondMessageRenderer=Object.freeze({version:VERSION,render,plainText,safeLink,wordDocxBytes,excelXlsxBytes,pdfFile,presentationPptxBytes});
})(globalThis);
