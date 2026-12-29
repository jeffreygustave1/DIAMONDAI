import {mountNativeCodePanel} from '/diamond-native-code-panel.js?v=2';
const panel=document.getElementById('panel'),host=document.getElementById('settingsConnections');
if(panel&&host&&location.origin==='https://diamondchat.pages.dev'){
 const root=document.createElement('section');root.className='github-agent native-code-agent';root.id='diamondNativeCode';root.hidden=true;host.prepend(root);
 let eligible=false,key=-1,teardown=null;
 function visible(){return !panel.hidden&&!host.hidden&&host.closest('[data-settings-view]')?.hidden!==true}
 function show(){if(!eligible||!visible()||teardown)return;const epoch=key;teardown=mountNativeCodePanel(root,{active:()=>eligible&&key===epoch,onAvailability:available=>{if(eligible&&key===epoch)root.hidden=!available;if(!available&&eligible&&key===epoch)queueMicrotask(()=>{if(eligible&&key===epoch){teardown?.();teardown=null;root.replaceChildren();root.hidden=true}})}})}
 function clear(){teardown?.();teardown=null;root.replaceChildren();root.hidden=true}
 function sync(next,epoch){const value=next===true;if(key!==epoch||eligible!==value){clear();key=epoch;eligible=value}show()}
 new MutationObserver(show).observe(panel,{attributes:true,attributeFilter:['hidden']});
 new MutationObserver(show).observe(host.closest('[data-settings-view]')||host,{attributes:true,attributeFilter:['hidden']});
 window.diamondNativeCodeWorkspace={sync};
 window.dispatchEvent(new Event('diamond-native-code-ready'));
}
