// Settings presentation; authenticated saved-note actions remain server-authoritative.
import {mountMemorySettings} from "./diamond-memory-settings.js";
import {mountResponsePreferenceSettings} from "./diamond-response-preference-settings.js";
const panel=document.getElementById('panel');
if(panel){
 const tabs=[...panel.querySelectorAll('[data-settings-tab]')],views=[...panel.querySelectorAll('[data-settings-view]')];
 let selected='general',member=false,anchor=null;
 const memory=mountMemorySettings(panel),response=mountResponsePreferenceSettings(panel),speed=window.DiamondVoiceSpeed?.mount(panel);
 function select(name,focus=false){
  const target=tabs.find(b=>b.dataset.settingsTab===name&&!b.hidden);if(!target)return false;
  if(selected==='memory'&&name!=='memory')memory.close();
  if(selected==='response'&&name!=='response')response.close();
  selected=name;
  for(const b of tabs){const current=b===target;if(current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  for(const v of views)v.hidden=v.dataset.settingsView!==name;
  if(anchor&&!panel.hidden&&typeof window.placePanel==='function')window.placePanel(panel,anchor);
  if(name==='memory')memory.open();
  if(name==='response')response.open();
  if(focus)target.focus();return true;
 }
 function sync(isMember,verified,premium,epoch,ready){
  member=isMember===true;
  for(const b of tabs)if(b.hasAttribute('data-member-settings'))b.hidden=!member;
  memory.sync(member&&ready===true,epoch);response.sync(member&&ready===true,epoch);
  document.getElementById('studioEligibilityNote').hidden=premium===true;
  document.getElementById('settingsWebsiteNote').hidden=verified===true;
  if((!member||['memory','response'].includes(selected)&&ready!==true)&&selected!=='general')select('general');
 }
 function open(trigger,section='general'){anchor=trigger;speed?.sync();select(section);}
 function close(restore=true){memory.close();response.close();if(panel.hidden)return;panel.hidden=true;if(restore)anchor?.focus();}
 for(const b of tabs)b.addEventListener('click',()=>select(b.dataset.settingsTab));
 for(const b of panel.querySelectorAll('[data-settings-jump]'))b.addEventListener('click',()=>select(b.dataset.settingsJump,true));
 document.getElementById('settingsClose').addEventListener('click',()=>close());
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close();}});
 const connectionView=document.getElementById('settingsConnections');
 const studioNote=document.getElementById('studioEligibilityNote'),websiteNote=document.getElementById('settingsWebsiteNote'),install=document.getElementById('diamondAddWebsite');
 new MutationObserver(()=>{const studio=document.getElementById('diamondStudioConnection');const hide=!!studio&&!studio.hidden;if(studioNote.hidden!==hide)studioNote.hidden=hide;}).observe(connectionView,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 new MutationObserver(()=>{websiteNote.hidden=!install.hidden;}).observe(install,{attributes:true,attributeFilter:['hidden']});
 // Asynchronously loaded preferences may grow after the panel was anchored.
 // Keep the resized panel fully in the viewport without altering other views.
 if(typeof ResizeObserver==="function")new ResizeObserver(()=>{if(selected==="response"&&!panel.hidden){const rect=panel.getBoundingClientRect();if(rect.bottom>window.innerHeight-10)panel.style.top=Math.round(Math.max(10,window.innerHeight-rect.height-10))+"px";}}).observe(panel);
 window.diamondSettings={sync,open,close,select,resetMemory:()=>{memory.reset();response.reset()}};
 window.dispatchEvent(new Event('diamond-settings-ready'));
}
