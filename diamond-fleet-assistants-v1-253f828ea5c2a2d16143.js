/* DIAMOND fleet entrypoints v1. No tokens, credentials, browser diagnostics,
 * provider calls, iframe, or private account data are transferred. The selected
 * literal site/role opens the one canonical, account-verified DIAMOND workspace.
 */
(function(root){
"use strict";
const HUB="https://diamondchat.pages.dev/";
const sites=Object.freeze({
 diamondchat:{name:"DIAMOND AI",origin:"https://diamondchat.pages.dev"},
 diamondsite:{name:"DiamondSite",origin:"https://diamondsite.pages.dev"},
 diamondlounge:{name:"Diamond Lounge",origin:"https://diamond-lounge.pages.dev"},
 diamondbot:{name:"Diamond Bot",origin:"https://diamondbot.pages.dev"},
 diamondlux:{name:"DiamondLux",origin:"https://diamondlux.pages.dev"},
 diamondcloud:{name:"DIAMONDCloud",origin:"https://diamondcloud.pages.dev"},
 diamondofficial:{name:"DIAMOND Official",origin:"https://diamondofficial.pages.dev"},
 diamondsitechat:{name:"DiamondSiteChat",origin:"https://diamondsitechat.pages.dev"}
});
const roles=Object.freeze({ai:"DIAMOND AI",support:"DIAMOND Support",watchdog:"DIAMOND Watchdog"});
const own=(o,k)=>typeof k==="string"&&Object.hasOwn(o,k);
function url(site,role){if(!own(sites,site)||!own(roles,role))return null;const u=new URL(HUB);u.searchParams.set("fleet",site);u.searchParams.set("assistant",role);return u.href;}
function entry(href){try{const u=new URL(href);if(u.origin!==new URL(HUB).origin||u.pathname!=="/"||u.searchParams.getAll("fleet").length!==1||u.searchParams.getAll("assistant").length!==1)return null;const site=u.searchParams.get("fleet"),role=u.searchParams.get("assistant");return own(sites,site)&&own(roles,role)?{site,role,name:sites[site].name}:null}catch{return null}}
function styles(doc){if(doc.getElementById("diamond-fleet-assistants-style"))return;const s=doc.createElement("style");s.id="diamond-fleet-assistants-style";s.textContent='[data-diamond-fleet-site]{max-width:100%;min-width:0;color:inherit;font:inherit}[data-diamond-fleet-site] details{display:inline-block;max-width:100%}[data-diamond-fleet-site] summary{cursor:pointer;min-height:38px;padding:7px 10px;border-radius:10px;list-style:disclosure-closed;touch-action:manipulation}[data-diamond-fleet-site] summary:focus-visible,[data-diamond-fleet-site] a:focus-visible{outline:2px solid currentColor;outline-offset:3px}[data-diamond-fleet-site] nav{display:flex;flex-wrap:wrap;gap:6px;min-width:0;padding:6px;border-radius:14px;background:var(--panel,rgba(28,25,21,.92));color:var(--text,#f4e8d3);box-shadow:0 8px 22px #0004;backdrop-filter:blur(16px)}[data-diamond-fleet-site] nav a{color:inherit;text-decoration:none;padding:8px 10px;min-height:40px;box-sizing:border-box;border-radius:9px;display:flex;flex-direction:column;justify-content:center;gap:2px}[data-diamond-fleet-site] nav a:hover{background:#b99c6226}[data-diamond-fleet-site] nav small{font-size:11px;opacity:.8}[data-diamond-fleet-site][data-fleet-floating]{position:fixed;inset-inline-start:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:30;max-width:min(210px,calc(100vw - 84px))}[data-diamond-fleet-site][data-fleet-floating] nav{display:grid;gap:2px;padding:4px}[data-diamond-fleet-site][data-fleet-floating] nav a{min-height:36px;padding:4px 8px}[data-diamond-fleet-site][data-fleet-floating] nav small{display:none}[data-diamond-fleet-site] nav a[aria-disabled=true]{opacity:.65}@media(max-width:520px){[data-diamond-fleet-site] nav a{min-height:44px}[data-diamond-fleet-site][data-fleet-floating] nav a{min-height:44px}}@media(forced-colors:active){[data-diamond-fleet-site] nav{border:1px solid CanvasText;background:Canvas;color:CanvasText}}';doc.head.append(s)}
function mount(container,host=root){
 if(!container||container.dataset.fleetMounted==="true")return false;
 const id=container.dataset.diamondFleetSite;
 if(!own(sites,id)||host.location?.origin!==sites[id].origin)return false;
 if(container.hasAttribute("data-fleet-root-only")&&!["/","/index.html"].includes(host.location.pathname))return false;
 const doc=container.ownerDocument,nav=doc.createElement("nav");
 styles(doc);nav.setAttribute("aria-label",sites[id].name+" DIAMOND assistants");
 const wanted=(container.dataset.fleetRoles||"ai support watchdog").split(/\s+/).filter(x=>own(roles,x));
 for(const role of new Set(wanted)){const a=doc.createElement("a"),small=doc.createElement("small");a.href=url(id,role);a.target="_blank";a.rel="noopener noreferrer";a.append(doc.createTextNode(roles[role]));small.textContent=role==="ai"?"Shared DIAMOND workspace":role==="support"?"Site help · member sign-in":"Site status · member sign-in";a.append(small);nav.append(a)}
 if(!nav.children.length)return false;container.replaceChildren(nav);container.dataset.fleetMounted="true";container.hidden=false;return true;
}
function start(){for(const e of root.document?.querySelectorAll("[data-diamond-fleet-site]")||[])mount(e)}
root.DiamondFleet=Object.freeze({version:"1",url,entry,mount,sites,roles});
if(root.document){if(root.document.readyState==="loading")root.document.addEventListener("DOMContentLoaded",start,{once:true});else start()}
})(globalThis);
